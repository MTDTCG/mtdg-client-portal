import "server-only";
import { cfg, usd, fmtDate } from "./util";

export type ScheduleItem = { label: string; amount_cents: number; when: string; due_days: number };

export function buildSchedule(opts: {
  kind: "retainer" | "project";
  fee_cents: number; // monthly fee for retainer, total for project
  term_months: number;
  start_date: string;
  deposit_cents: number;
  balance_date: string;
  net_days: number;
  addMonths: (iso: string, n: number) => string;
}): ScheduleItem[] {
  if (opts.kind === "retainer") {
    const out: ScheduleItem[] = [];
    for (let i = 0; i < opts.term_months; i++) {
      out.push({
        label: `Month ${i + 1} of ${opts.term_months}`,
        amount_cents: opts.fee_cents,
        when: i === 0 ? "signing" : opts.addMonths(opts.start_date, i),
        due_days: i === 0 ? 0 : opts.net_days,
      });
    }
    return out;
  }
  const dep = Math.min(opts.deposit_cents, opts.fee_cents);
  const out: ScheduleItem[] = [];
  if (dep > 0) out.push({ label: "Deposit", amount_cents: dep, when: "signing", due_days: 0 });
  if (opts.fee_cents - dep > 0)
    out.push({
      label: dep > 0 ? "Balance" : "Project fee",
      amount_cents: opts.fee_cents - dep,
      when: dep > 0 ? opts.balance_date || "signing" : "signing",
      due_days: dep > 0 ? opts.net_days : 0,
    });
  return out;
}

export const scheduleLine = (s: ScheduleItem) =>
  `${s.label}: ${usd(s.amount_cents)}, invoiced ${s.when === "signing" ? "at signing and due on receipt" : `on ${fmtDate(s.when)} and due ${s.due_days === 0 ? "on receipt" : `within ${s.due_days} days`}`}`;

export function renderContract(a: {
  title: string; kind: string; term_months: number | null; start_date: string | null;
  fee_cents: number; schedule: ScheduleItem[]; payment_terms_days: number;
  scope: string; extra_terms: string;
}, client: { company: string; contact_name: string; address?: string | null }) {
  const total = a.schedule.reduce((s, x) => s + x.amount_cents, 0);
  const isRetainer = a.kind === "retainer";
  const termText = isRetainer
    ? `This Agreement begins on ${fmtDate(a.start_date)} and runs for an initial term of ${a.term_months} month${a.term_months === 1 ? "" : "s"} (the "Initial Term"). The Initial Term is a minimum commitment. After the Initial Term, this Agreement continues month to month at the same monthly fee until either party gives the other 30 days' written notice.`
    : `This Agreement begins on ${fmtDate(a.start_date)} and ends when the Services in the Scope of Work are complete and all fees are paid.`;

  const n = a.term_months || 0;
  return `# ${a.title}

This Consulting Services Agreement (the "Agreement") is between ${cfg.legalName}, doing business as ${cfg.dba} ("Consultant"), and ${client.company}${client.address ? `, located at ${client.address}` : ""} ("Client"). It takes effect on the date Client signs it (the "Effective Date").

## 1. Services
> I do the work described in the Scope of Work. If we want to add or change something, we agree on it first in writing, and email counts.
Consultant will provide the services described in the Scope of Work below (the "Services"). Any change to the Services must be agreed in writing, and email is enough. Added work may change the fees.

### Scope of Work
${a.scope.trim() || "As described in the proposal."}

## 2. Term
> ${isRetainer ? `We're committing to ${n} month${n === 1 ? "" : "s"} together. After that it rolls month to month until either of us gives 30 days' notice.` : "This runs from kickoff until the work is done and paid for."}
${termText}

## 3. Fees and Payment Schedule
> Every invoice arrives by email with a secure pay link. The first one is due when you sign, and the rest follow the schedule below.
Client will pay Consultant ${usd(total)} under the schedule below${isRetainer ? ` (${usd(a.fee_cents)} per month)` : ""}. Consultant will send each invoice by email with a secure payment link. Unless the schedule says otherwise, each invoice is due within ${a.payment_terms_days} days of its issue date.
${a.schedule.map((s) => `- ${scheduleLine(s)}`).join("\n")}

## 4. Payment Methods
${cfg.cardFeePct ? `> Bank transfer (ACH) is free. Credit cards add ${cfg.cardFeePct}%, and you'll see the exact total before you pay. Debit cards have no fee.
Client may pay by ACH bank transfer at no added cost. Client may also pay by credit card, in which case a card processing fee of ${cfg.cardFeePct}% of the invoice amount is added. The fee applies to credit cards only, is shown to Client before payment, and does not exceed Consultant's cost of card acceptance. No fee applies to debit cards.` : `> Pay by bank transfer (ACH) or card. Neither adds a fee.
Client may pay by ACH bank transfer or by card at no added cost.`}

## 5. Late Payment
> Pay on time and none of this applies. If an invoice slips, a late charge starts after 10 days and work can pause after 15.
Any amount not paid within 10 days after its due date accrues a late charge of 1.5% per month, or the highest rate allowed by law if lower, until paid. If any invoice is more than 15 days past due, Consultant may pause the Services until the account is current, and any affected timelines move out accordingly. Client will pay Consultant's reasonable costs of collecting past-due amounts, including collection agency fees, attorneys' fees and court costs.

## 6. Termination
> ${isRetainer ? "Either of us can end things if the other breaks the deal and doesn't fix it within 15 days. Ending early by choice means the rest of the initial term is still owed." : "Either of us can end things if the other breaks the deal and doesn't fix it within 15 days. Work done up to that point still gets paid."}
Either party may end this Agreement if the other materially breaches it and does not cure the breach within 15 days after written notice.${isRetainer ? " If Client ends this Agreement before the end of the Initial Term for any reason other than Consultant's uncured material breach, the fees for the rest of the Initial Term remain due." : ""} On any termination, Client will pay for all Services performed through the termination date. Deposits are non-refundable once work has started.

## 7. Client Responsibilities
> Great work needs access to your accounts, data and people. Delays on your side don't pause payments.
Client will give Consultant timely access to the accounts, data, people and approvals needed to perform the Services. Delays caused by Client do not change Client's payment obligations.

## 8. Intellectual Property
> Once you've paid in full, the work I make for you is yours. My frameworks and tools stay mine, and you can keep using them inside your deliverables.
When Client has paid all fees in full, Client owns the final deliverables Consultant creates specifically for Client under this Agreement. Consultant keeps ownership of its pre-existing and general materials, including its frameworks, methods, templates, tools and know-how, such as the DTC Growth Operating System. Consultant grants Client a non-exclusive, perpetual license to use any of those materials that are included in the deliverables, for Client's internal business purposes.

## 9. Confidentiality
> What we share stays between us, during the work and for two years after.
Each party will keep the other party's non-public business information confidential and use it only to perform or receive the Services. This does not apply to information that is public, already known to the receiving party, or required to be disclosed by law. This obligation lasts for 2 years after this Agreement ends.

## 10. Independent Contractor
> I run my own business and handle my own taxes, tools and methods.
Consultant is an independent contractor and not an employee, partner or agent of Client. Consultant is responsible for its own taxes, tools and methods.

## 11. No Guarantee of Results
> I'll bring everything I've got, but nobody can honestly promise a specific revenue number or ROAS.
Marketing and sales results depend on many factors outside Consultant's control, including Client's product, pricing, budget, operations and the market. Consultant will perform the Services professionally and in good faith but does not guarantee any specific revenue, return on ad spend or other result.

## 12. Limitation of Liability
> Neither of us is on the hook for indirect losses, and claims are capped at three months of fees.
Neither party is liable to the other for indirect, incidental, special or consequential damages, including lost profits. Except for Client's obligation to pay fees, each party's total liability under this Agreement is limited to the fees Client paid to Consultant in the 3 months before the claim arose.

## 13. Governing Law and Disputes
> ${cfg.state} law applies, and any dispute gets handled in ${cfg.county} County.
${cfg.state} law governs this Agreement. Any lawsuit related to this Agreement will be brought in the state or federal courts located in ${cfg.county} County, ${cfg.state}, and both parties consent to those courts. In any action to enforce this Agreement, the prevailing party may recover its reasonable attorneys' fees and costs.

## 14. Electronic Signatures and Records
> Signing online is just as binding as pen on paper.
The parties agree to do business electronically. Each party's electronic signature on this Agreement is legally binding and has the same effect as a handwritten signature under the federal Electronic Signatures in Global and National Commerce Act (E-SIGN) and the Uniform Electronic Transactions Act as adopted in ${cfg.state}. An electronic copy of the signed Agreement is an original for all purposes.

## 15. General
> This document is the whole deal. Changes need both of us to agree in writing.
This Agreement, including the Scope of Work, is the entire agreement between the parties on this subject and replaces any earlier discussions. Changes must be in writing and agreed by both parties. If any part of this Agreement is found unenforceable, the rest stays in effect. Notices may be sent by email to the addresses the parties use for this Agreement. Neither party may assign this Agreement without the other's written consent, except Consultant may assign its right to receive payment. The headings and "In short" summaries are included only to make this Agreement easier to read. If a summary ever differs from the full terms, the full terms control.
${a.extra_terms.trim() ? `\n## 16. Additional Terms\n${a.extra_terms.trim()}\n` : ""}`;
}

export type TocItem = { id: string; num: string; title: string };
export function tocFromMd(md: string): TocItem[] {
  return md.split("\n").filter((l) => /^## \d+\./.test(l)).map((l) => {
    const m = l.match(/^## (\d+)\.\s*(.+)$/)!;
    return { id: `s-${m[1]}`, num: m[1].padStart(2, "0"), title: m[2] };
  });
}
export const readingMinutes = (md: string) => Math.max(1, Math.round(md.split(/\s+/).length / 220));

/* tiny markdown -> html (headings, bullets, paragraphs, bold, "In short" callouts) */
export function mdToHtml(md: string) {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const inline = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  const out: string[] = [];
  let list: string[] = [];
  let open = false;
  const flush = () => { if (list.length) { out.push(`<ul>${list.join("")}</ul>`); list = []; } };
  for (const raw of md.split("\n")) {
    const line = raw.trimEnd();
    if (/^- /.test(line)) { list.push(`<li>${inline(line.slice(2))}</li>`); continue; }
    flush();
    if (!line.trim()) continue;
    const sec = line.match(/^## (\d+)\.\s*(.+)$/);
    if (sec) {
      if (open) out.push("</section>");
      out.push(`<section class="clause" id="s-${sec[1]}"><h3><span class="secnum">${sec[1].padStart(2, "0")}</span>${inline(sec[2])}</h3>`);
      open = true;
    } else if (line.startsWith("> ")) out.push(`<div class="inshort"><span>In short</span><p>${inline(line.slice(2))}</p></div>`);
    else if (line.startsWith("### ")) out.push(`<h4>${inline(line.slice(4))}</h4>`);
    else if (line.startsWith("## ")) out.push(`<h3>${inline(line.slice(3))}</h3>`);
    else if (line.startsWith("# ")) out.push(`<h2>${inline(line.slice(2))}</h2>`);
    else out.push(`<p>${inline(line)}</p>`);
  }
  flush();
  if (open) out.push("</section>");
  return out.join("\n");
}
