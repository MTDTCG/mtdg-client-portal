"use client";
import { useState } from "react";
type C = { id: number; company: string };
const money = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const cents = (v: string) => Math.round((parseFloat(v.replace(/[$,\s]/g, "")) || 0) * 100);

export default function InvoiceForm({ clients, action, today }: { clients: C[]; action: (fd: FormData) => void; today: string }) {
  const [lines, setLines] = useState([{ d: "", a: "" }]);
  const total = lines.reduce((s, l) => s + cents(l.a), 0);
  return (
    <form action={action} className="grid" style={{ gridTemplateColumns: "minmax(0,1.5fr) minmax(0,1fr)", alignItems: "start" }}>
      <div className="card stack">
        <div className="grid g3">
          <div><label className="f">Client</label>
            <select className="i" name="client_id" required defaultValue=""><option value="" disabled>Choose</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.company}</option>)}</select></div>
          <div><label className="f">Issue date</label><input className="i" type="date" name="issue_date" defaultValue={today} /><div className="hint">A future date schedules it.</div></div>
          <div><label className="f">Due in (days)</label><input className="i" type="number" name="due_days" defaultValue={15} min={0} /></div>
        </div>
        <div>
          <label className="f">Line items</label>
          {lines.map((l, i) => (
            <div key={i} className="row" style={{ marginBottom: 8, flexWrap: "nowrap" }}>
              <input className="i" name="desc" placeholder="Description" value={l.d} onChange={(e) => setLines(lines.map((x, j) => j === i ? { ...x, d: e.target.value } : x))} />
              <input className="i" name="amount" placeholder="Amount" inputMode="decimal" style={{ maxWidth: 150 }} value={l.a} onChange={(e) => setLines(lines.map((x, j) => j === i ? { ...x, a: e.target.value } : x))} />
              {lines.length > 1 ? <button type="button" className="linkbtn small" onClick={() => setLines(lines.filter((_, j) => j !== i))}>Remove</button> : null}
            </div>
          ))}
          <button type="button" className="linkbtn small" onClick={() => setLines([...lines, { d: "", a: "" }])}>+ Add line</button>
        </div>
        <div><label className="f">Note to client</label><textarea className="i" name="memo" style={{ minHeight: 70 }} /></div>
      </div>
      <div className="card rule stack">
        <div className="eyebrow">Total</div>
        <div className="inv-total">{money(total)}</div>
        <button className="btn" name="then" value="send">Create and email</button>
        <button className="btn ghost" name="then" value="draft">Save as draft</button>
      </div>
    </form>
  );
}
