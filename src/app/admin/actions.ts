"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { q, one, logEvent } from "../../lib/db";
import { isAdmin, token, toCents, todayISO, addMonths, sha256, usd } from "../../lib/util";
import { buildSchedule, renderContract } from "../../lib/contract";
import { createInvoice, sendAgreement, sendInvoice, markInvoicePaid, runDaily } from "../../lib/flows";

async function guard() { if (!(await isAdmin())) redirect("/login"); }
const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function createClient(fd: FormData) {
  await guard();
  const c = await one<any>(
    `insert into clients(company, contact_name, contact_title, email, address, notes) values ($1,$2,$3,$4,$5,$6) returning id`,
    [s(fd, "company"), s(fd, "contact_name"), s(fd, "contact_title"), s(fd, "email").toLowerCase(), s(fd, "address"), s(fd, "notes")]
  );
  await logEvent("client", c.id, "created");
  const back = s(fd, "back");
  redirect(back ? `${back}${back.includes("?") ? "&" : "?"}client=${c.id}` : "/admin/clients");
}

export async function saveAgreement(fd: FormData) {
  await guard();
  const id = Number(fd.get("id") || 0);
  const kind = (s(fd, "kind") || "retainer") as "retainer" | "project";
  const start = s(fd, "start_date") || todayISO();
  const net = Number(s(fd, "payment_terms_days") || 15);
  const term = Math.max(1, Number(s(fd, "term_months") || 3));
  const fee = toCents(fd.get("fee"));
  const schedule = buildSchedule({
    kind, fee_cents: fee, term_months: term, start_date: start,
    deposit_cents: toCents(fd.get("deposit")), balance_date: s(fd, "balance_date"), net_days: net, addMonths,
  });
  const client = await one<any>(`select * from clients where id=$1`, [Number(fd.get("client_id"))]);
  if (!client) throw new Error("Pick a client");
  const rec = {
    title: s(fd, "title") || (kind === "retainer" ? `${term}-Month Growth Retainer` : "Project Agreement"),
    kind, term_months: kind === "retainer" ? term : null, start_date: start, fee_cents: fee, schedule,
    payment_terms_days: net, scope: s(fd, "scope"), extra_terms: s(fd, "extra_terms"),
  };
  const body = renderContract(rec, client);
  const vals = [client.id, rec.title, kind, rec.term_months, start, fee, JSON.stringify(schedule), net, rec.scope, rec.extra_terms,
    s(fd, "client_instructions"), s(fd, "internal_notes"), body, sha256(body)];
  let aid = id;
  if (id) {
    const cur = await one<any>(`select status from agreements where id=$1`, [id]);
    if (cur?.status === "signed") throw new Error("Signed agreements can't be edited");
    await q(`update agreements set client_id=$1,title=$2,kind=$3,term_months=$4,start_date=$5,fee_cents=$6,schedule=$7,payment_terms_days=$8,scope=$9,extra_terms=$10,client_instructions=$11,internal_notes=$12,body=$13,body_sha256=$14 where id=$15`, [...vals, id]);
    await logEvent("agreement", id, "edited");
  } else {
    const a = await one<any>(`insert into agreements(client_id,title,kind,term_months,start_date,fee_cents,schedule,payment_terms_days,scope,extra_terms,client_instructions,internal_notes,body,body_sha256,token)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning id`, [...vals, token()]);
    aid = a.id;
    await logEvent("agreement", aid, "created", `${rec.title} for ${client.company}, ${usd(schedule.reduce((x, y) => x + y.amount_cents, 0))}`);
  }
  if (s(fd, "then") === "send") await sendAgreement(aid);
  redirect(`/admin/agreements/${aid}`);
}

export async function sendAgreementAction(fd: FormData) {
  await guard();
  const id = Number(fd.get("id"));
  await sendAgreement(id);
  revalidatePath(`/admin/agreements/${id}`);
}
export async function voidAgreement(fd: FormData) {
  await guard();
  const id = Number(fd.get("id"));
  await q(`update agreements set status='void' where id=$1 and status<>'signed'`, [id]);
  await logEvent("agreement", id, "voided");
  revalidatePath(`/admin/agreements/${id}`);
}

export async function saveInvoice(fd: FormData) {
  await guard();
  const descs = fd.getAll("desc").map(String);
  const amts = fd.getAll("amount");
  const items = descs.map((d, i) => ({ description: d.trim(), amount_cents: toCents(amts[i]) })).filter((x) => x.description && x.amount_cents > 0);
  if (!items.length) throw new Error("Add at least one line item");
  const issue = s(fd, "issue_date") || todayISO();
  const inv = await createInvoice({
    client_id: Number(fd.get("client_id")), agreement_id: Number(fd.get("agreement_id")) || null,
    issue_date: issue, due_days: Number(s(fd, "due_days") || 15), items, memo: s(fd, "memo"),
    status: issue > todayISO() ? "scheduled" : "draft",
  });
  if (s(fd, "then") === "send" && issue <= todayISO()) await sendInvoice(inv.id);
  redirect(`/admin/invoices/${inv.id}`);
}

export async function sendInvoiceAction(fd: FormData) {
  await guard();
  const id = Number(fd.get("id"));
  const remind = s(fd, "remind");
  await sendInvoice(id, remind ? { reminder: "Just a friendly heads-up." } : {});
  revalidatePath(`/admin/invoices/${id}`); revalidatePath("/admin");
}
export async function markPaidManual(fd: FormData) {
  await guard();
  const id = Number(fd.get("id"));
  const inv = await one<any>(`select subtotal_cents from invoices where id=$1`, [id]);
  await markInvoicePaid(id, { method: s(fd, "method") || "check", paid_cents: inv.subtotal_cents, fee_cents: 0 });
  revalidatePath(`/admin/invoices/${id}`);
}
export async function voidInvoice(fd: FormData) {
  await guard();
  const id = Number(fd.get("id"));
  await q(`update invoices set status='void' where id=$1 and status not in ('paid','processing')`, [id]);
  await logEvent("invoice", id, "voided");
  revalidatePath(`/admin/invoices/${id}`);
}
export async function runDailyAction() {
  await guard();
  await runDaily();
  revalidatePath("/admin");
}
