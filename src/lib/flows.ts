import "server-only";
import { q, one, logEvent, nextCounter } from "./db";
import { cfg, token, usd, fmtDate, todayISO, addDays, isoDate } from "./util";
import { emailLayout, sendEmail, notifyMe } from "./email";
import type { ScheduleItem } from "./contract";

export async function newInvoiceNumber() {
  const yr = todayISO().slice(0, 4);
  const n = await nextCounter(`inv-${yr}`);
  return `MTDG-${yr}-${String(n).padStart(3, "0")}`;
}

export async function createInvoice(o: {
  client_id: number; agreement_id?: number | null; issue_date: string; due_days: number;
  items: { description: string; amount_cents: number }[]; memo?: string; status?: string;
}) {
  const number = await newInvoiceNumber();
  const subtotal = o.items.reduce((s, i) => s + i.amount_cents, 0);
  const inv = await one<any>(
    `insert into invoices(number, client_id, agreement_id, token, issue_date, due_date, status, items, subtotal_cents, memo)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning *`,
    [number, o.client_id, o.agreement_id ?? null, token(), o.issue_date, addDays(o.issue_date, o.due_days),
     o.status ?? "draft", JSON.stringify(o.items), subtotal, o.memo ?? ""]
  );
  await logEvent("invoice", inv.id, "created", `${number} for ${usd(subtotal)}`);
  return inv;
}

export async function sendInvoice(id: number, opts: { reminder?: string } = {}) {
  const inv = await one<any>(`select i.*, c.company, c.contact_name, c.email from invoices i join clients c on c.id=i.client_id where i.id=$1`, [id]);
  if (!inv || ["paid", "void"].includes(inv.status)) return;
  const url = `${cfg.appUrl}/pay/${inv.token}`;
  const first = inv.contact_name.split(" ")[0];
  const reminder = opts.reminder;
  await sendEmail({
    to: inv.email,
    subject: reminder
      ? `Reminder: invoice ${inv.number} for ${usd(inv.subtotal_cents)} is past due`
      : `Invoice ${inv.number} from ${cfg.dba}: ${usd(inv.subtotal_cents)}`,
    html: emailLayout({
      heading: reminder ? `Invoice ${inv.number} is past due` : `Invoice ${inv.number}`,
      body: reminder
        ? `<p>Hi ${first},</p><p>A quick note that invoice ${inv.number} for <strong>${usd(inv.subtotal_cents)}</strong> was due on ${fmtDate(inv.due_date)} and is still open. ${reminder}</p><p>You can pay by bank transfer (no fee) or card from the link below. If it's already on the way, thanks, and you can ignore this.</p>`
        : `<p>Hi ${first},</p><p>Here's invoice ${inv.number} for <strong>${usd(inv.subtotal_cents)}</strong>, due ${fmtDate(inv.due_date)}.</p><p>${cfg.cardFeePct ? `Bank transfer (ACH) has no fee. Credit cards add a ${cfg.cardFeePct}% processing fee, and debit cards have none.` : "You can pay by bank transfer (ACH) or card, with no fee either way."}</p>`,
      cta: { label: reminder ? "Pay invoice" : "View and pay invoice", url },
    }),
  });
  if (!reminder) {
    await q(`update invoices set status = case when status in ('draft','scheduled') then 'open' else status end, sent_at = coalesce(sent_at, now()) where id=$1`, [id]);
    await logEvent("invoice", id, "sent", `Emailed to ${inv.email}`);
  } else {
    await logEvent("invoice", id, "reminder_sent", reminder);
  }
}

export async function sendAgreement(id: number) {
  const a = await one<any>(`select a.*, c.company, c.contact_name, c.email from agreements a join clients c on c.id=a.client_id where a.id=$1`, [id]);
  if (!a || a.status === "signed") return;
  const url = `${cfg.appUrl}/sign/${a.token}`;
  await q(`update agreements set status = case when status='draft' then 'sent' else status end, sent_at=now(), provider_signed_at=coalesce(provider_signed_at, now()) where id=$1`, [id]);
  await logEvent("agreement", id, "consultant_signed", `${cfg.signerName} applied signature and sent for signature`);
  await sendEmail({
    to: a.email,
    subject: `${a.title}: ready for your signature`,
    html: emailLayout({
      heading: a.title,
      body: `<p>Hi ${a.contact_name.split(" ")[0]},</p><p>Your agreement with ${cfg.dba} is ready. Take a look at the scope, schedule and terms, then sign online. It takes about two minutes.</p>${a.client_instructions ? `<p>${a.client_instructions.replace(/\n/g, "<br>")}</p>` : ""}<p>This link is just for you, so please don't forward it.</p>`,
      cta: { label: "Review and sign", url },
    }),
  });
  await logEvent("agreement", id, "sent", `Signing link emailed to ${a.email}`);
}

/** After signing: create invoices from schedule; send the ones due now. */
export async function invoicesFromSchedule(agreementId: number) {
  const a = await one<any>(`select * from agreements where id=$1`, [agreementId]);
  if (!a) return;
  const existing = await one<any>(`select count(*)::int as n from invoices where agreement_id=$1`, [agreementId]);
  if (existing && existing.n > 0) return;
  const today = todayISO();
  const sched: ScheduleItem[] = a.schedule;
  for (const s of sched) {
    const issue = s.when === "signing" ? today : isoDate(s.when);
    const now = issue <= today;
    const inv = await createInvoice({
      client_id: a.client_id, agreement_id: a.id, issue_date: issue, due_days: s.due_days,
      items: [{ description: `${a.title}: ${s.label}`, amount_cents: s.amount_cents }],
      memo: a.client_instructions || "", status: now ? "open" : "scheduled",
    });
    if (now) await sendInvoice(inv.id);
  }
}

export async function markInvoicePaid(id: number, o: { method: string; paid_cents: number; fee_cents?: number; ref?: string; funding?: string | null }) {
  const inv = await one<any>(`select i.*, c.company from invoices i join clients c on c.id=i.client_id where i.id=$1`, [id]);
  if (!inv || inv.status === "paid") return;
  await q(`update invoices set status='paid', paid_at=now(), method=$2, paid_cents=$3, fee_cents=coalesce($4, fee_cents), stripe_ref=coalesce($5, stripe_ref), card_funding=coalesce($6, card_funding) where id=$1`,
    [id, o.method, o.paid_cents, o.fee_cents ?? null, o.ref ?? null, o.funding ?? null]);
  await logEvent("invoice", id, "paid", `${usd(o.paid_cents)} by ${o.method}${o.fee_cents ? ` (incl. ${usd(o.fee_cents)} card fee)` : ""}`);
  await notifyMe(`Paid: ${inv.number} from ${inv.company} (${usd(o.paid_cents)})`,
    emailLayout({ heading: `${inv.company} paid ${inv.number}`, body: `<p>${usd(o.paid_cents)} by ${o.method}${o.fee_cents ? `, including a ${usd(o.fee_cents)} card fee` : ""}.</p>`, cta: { label: "Open dashboard", url: `${cfg.appUrl}/admin` } }));
}

export async function markInvoiceProcessing(id: number, method: string, ref?: string) {
  const inv = await one<any>(`select i.*, c.company from invoices i join clients c on c.id=i.client_id where i.id=$1`, [id]);
  if (!inv || ["paid", "processing"].includes(inv.status)) return;
  await q(`update invoices set status='processing', processing_at=now(), method=$2, stripe_ref=coalesce($3, stripe_ref) where id=$1`, [id, method, ref ?? null]);
  await logEvent("invoice", id, "payment_started", `${method === "ach" ? "Bank transfer (ACH)" : method} started, waiting for the bank to clear it`);
  await notifyMe(`ACH started: ${inv.number} from ${inv.company}`,
    emailLayout({ heading: `${inv.company} started a bank payment`, body: `<p>${inv.number} for ${usd(inv.subtotal_cents)} is in transit. ACH usually clears in about 4 business days. You'll get another email when it lands.</p>` }));
}

export async function markInvoiceFailed(id: number, why: string) {
  await q(`update invoices set status='open', processing_at=null where id=$1 and status<>'paid'`, [id]);
  await logEvent("invoice", id, "payment_failed", why);
  const inv = await one<any>(`select i.*, c.company from invoices i join clients c on c.id=i.client_id where i.id=$1`, [id]);
  if (inv) await notifyMe(`Payment failed: ${inv.number} from ${inv.company}`, emailLayout({ heading: "A payment failed", body: `<p>${inv.number}: ${why}. The invoice is open again.</p>` }));
}

/** Daily job: issue scheduled invoices, send overdue reminders on days 1, 7, 14. */
export async function runDaily() {
  const today = todayISO();
  const due = await q<any>(`select id from invoices where status='scheduled' and issue_date <= $1`, [today]);
  for (const d of due) await sendInvoice(d.id);
  const overdue = await q<any>(`select id, due_date, reminders from invoices where status='open' and due_date < $1`, [today]);
  let reminders = 0;
  for (const inv of overdue) {
    const days = Math.round((Date.parse(today) - Date.parse(isoDate(inv.due_date))) / 86400000);
    const sent: number[] = inv.reminders || [];
    const step = [14, 7, 1].find((s) => days >= s && !sent.includes(s));
    if (step === undefined) continue;
    const msg = step === 1 ? "" : step === 7 ? "Just making sure this didn't get buried." : "Please let me know if anything is holding this up.";
    await sendInvoice(inv.id, { reminder: msg || "Just a friendly heads-up." });
    await q(`update invoices set reminders = $2 where id=$1`, [inv.id, JSON.stringify([...sent, step])]);
    reminders++;
  }
  return { issued: due.length, reminders };
}
