"use client";
import { useMemo, useState } from "react";

type C = { id: number; company: string; contact_name: string };
const money = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const cents = (v: string) => Math.round((parseFloat(v.replace(/[$,\s]/g, "")) || 0) * 100);
const addMonths = (iso: string, n: number) => {
  const d = new Date(iso + "T12:00:00Z"); const day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last)); return d.toISOString().slice(0, 10);
};
const nice = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

const SCOPE_RETAINER = `Ongoing fractional DTC growth leadership across the five DTC pillars (Brand, Content, Amplification, Conversion, Retention), including:
- Monthly growth plan and priorities, built from the DTC Growth Operating System
- Paid media strategy and oversight across Meta and Google, with weekly performance reads
- Creative direction: concepts, hooks and testing roadmap
- Site conversion and retention (email/SMS) recommendations
- A weekly working session and async support by email or Slack`;

export default function AgreementForm({ clients, action, initial, today, defaultClient }: {
  clients: C[]; action: (fd: FormData) => void; initial?: any; today: string; defaultClient?: number;
}) {
  const [kind, setKind] = useState<"retainer" | "project">(initial?.kind || "retainer");
  const [fee, setFee] = useState(initial ? String(initial.fee_cents / 100) : "");
  const [term, setTerm] = useState(String(initial?.term_months || 3));
  const [start, setStart] = useState(initial?.start_date || today);
  const [deposit, setDeposit] = useState(initial?.kind === "project" ? String((initial.schedule?.[0]?.label === "Deposit" ? initial.schedule[0].amount_cents : 0) / 100) : "");
  const [balanceDate, setBalanceDate] = useState(initial?.schedule?.[1]?.when && initial.schedule[1].when !== "signing" ? initial.schedule[1].when : "");
  const [net, setNet] = useState(String(initial?.payment_terms_days || 15));

  const schedule = useMemo(() => {
    const f = cents(fee), n = Math.max(1, parseInt(term) || 1), nd = parseInt(net) || 0;
    if (!f) return [];
    if (kind === "retainer") return Array.from({ length: n }, (_, i) => ({ label: `Month ${i + 1} of ${n}`, amt: f, when: i === 0 ? "At signing, due on receipt" : `Sends ${nice(addMonths(start, i))}, due in ${nd} days` }));
    const d = Math.min(cents(deposit), f), out = [];
    if (d > 0) out.push({ label: "Deposit", amt: d, when: "At signing, due on receipt" });
    if (f - d > 0) out.push({ label: d > 0 ? "Balance" : "Project fee", amt: f - d, when: d > 0 && balanceDate ? `Sends ${nice(balanceDate)}, due in ${nd} days` : "At signing, due on receipt" });
    return out;
  }, [kind, fee, term, start, deposit, balanceDate, net]);
  const total = schedule.reduce((s, x) => s + x.amt, 0);

  return (
    <form action={action} className="grid" style={{ gridTemplateColumns: "minmax(0,1.5fr) minmax(0,1fr)", alignItems: "start" }}>
      {initial?.id ? <input type="hidden" name="id" value={initial.id} /> : null}
      <div className="stack">
        <div className="card stack">
          <div className="row between">
            <h3>Client and type</h3>
            <a className="small" href="/admin/clients?back=/admin/agreements/new">+ New client</a>
          </div>
          <div className="grid g2">
            <div>
              <label className="f">Client</label>
              <select className="i" name="client_id" required defaultValue={initial?.client_id || defaultClient || ""}>
                <option value="" disabled>Choose a client</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.company} ({c.contact_name})</option>)}
              </select>
            </div>
            <div>
              <label className="f">Agreement type</label>
              <div className="seg">
                <label><input type="radio" name="kind" value="retainer" checked={kind === "retainer"} onChange={() => setKind("retainer")} /><span>Monthly retainer</span></label>
                <label><input type="radio" name="kind" value="project" checked={kind === "project"} onChange={() => setKind("project")} /><span>Project</span></label>
              </div>
            </div>
          </div>
          <div>
            <label className="f">Title</label>
            <input className="i" name="title" defaultValue={initial?.title || ""} placeholder={kind === "retainer" ? `${term}-Month Growth Retainer` : "DTC Growth Audit"} />
          </div>
        </div>

        <div className="card stack">
          <h3>Fees and schedule</h3>
          {kind === "retainer" ? (
            <div className="grid g3">
              <div><label className="f">Monthly fee</label><input className="i" name="fee" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="6,500" required /></div>
              <div><label className="f">Term (months)</label><input className="i" name="term_months" type="number" min={1} max={36} value={term} onChange={(e) => setTerm(e.target.value)} /></div>
              <div><label className="f">Start date</label><input className="i" name="start_date" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></div>
            </div>
          ) : (
            <div className="grid g2">
              <div><label className="f">Total project fee</label><input className="i" name="fee" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="12,000" required /></div>
              <div><label className="f">Start date</label><input className="i" name="start_date" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></div>
              <div><label className="f">Deposit due at signing</label><input className="i" name="deposit" inputMode="decimal" value={deposit} onChange={(e) => setDeposit(e.target.value)} placeholder="6,000" /><div className="hint">Leave blank to bill the full fee at signing.</div></div>
              <div><label className="f">Balance invoice date</label><input className="i" name="balance_date" type="date" value={balanceDate} onChange={(e) => setBalanceDate(e.target.value)} /></div>
            </div>
          )}
          <div style={{ maxWidth: 220 }}>
            <label className="f">Payment terms (days)</label>
            <input className="i" name="payment_terms_days" type="number" min={0} max={90} value={net} onChange={(e) => setNet(e.target.value)} />
            <div className="hint">The first invoice is always due on receipt.</div>
          </div>
        </div>

        <div className="card stack">
          <h3>Scope of work</h3>
          <div>
            <textarea className="i" name="scope" style={{ minHeight: 190 }} defaultValue={initial?.scope ?? (kind === "retainer" ? SCOPE_RETAINER : "")} placeholder="What you'll deliver. Start lines with - for bullets." />
            <div className="hint">This goes into the contract word for word. Lines starting with "- " become bullets.</div>
          </div>
          <div>
            <label className="f">Notes for the client</label>
            <textarea className="i" name="client_instructions" style={{ minHeight: 80 }} defaultValue={initial?.client_instructions || ""} placeholder="e.g. Month 1 kicks off once the first invoice is paid. ACH is easiest and has no fee." />
            <div className="hint">Shows on the signing page and on every invoice from this agreement.</div>
          </div>
          <div>
            <label className="f">Additional terms (optional)</label>
            <textarea className="i" name="extra_terms" style={{ minHeight: 70 }} defaultValue={initial?.extra_terms || ""} placeholder="Anything specific to this deal, like ad spend paid directly by Client." />
          </div>
          <div>
            <label className="f">Internal notes (only you see these)</label>
            <textarea className="i" name="internal_notes" style={{ minHeight: 60 }} defaultValue={initial?.internal_notes || ""} />
          </div>
        </div>
      </div>

      <div className="card rule stack" style={{ position: "sticky", top: 20 }}>
        <div className="eyebrow">Payment schedule</div>
        <div className="inv-total" style={{ fontSize: 34 }}>{money(total)}</div>
        <div className="small muted">{kind === "retainer" ? `${term} months at ${money(cents(fee))}` : "Project total"}</div>
        {schedule.length ? (
          <table className="t"><tbody>
            {schedule.map((s, i) => (
              <tr key={i}><td><strong>{s.label}</strong><div className="small muted">{s.when}</div></td><td className="r num">{money(s.amt)}</td></tr>
            ))}
          </tbody></table>
        ) : <div className="small muted">Enter a fee to see the schedule.</div>}
        <div className="notice small">When the client signs, the first invoice goes out automatically. The rest send themselves on their dates.</div>
        <button className="btn" name="then" value="send">Save and send for signature</button>
        <button className="btn ghost" name="then" value="draft">Save draft and preview</button>
      </div>
    </form>
  );
}
