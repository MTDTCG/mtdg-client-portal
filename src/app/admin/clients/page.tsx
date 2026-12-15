import { q } from "../../../lib/db";
import { createClient } from "../actions";
import { usd } from "../../../lib/util";

export default async function Clients({ searchParams }: { searchParams: Promise<{ back?: string }> }) {
  const sp = await searchParams;
  const rows = await q<any>(`select c.*,
    (select coalesce(sum(subtotal_cents),0)::int from invoices i where i.client_id=c.id and i.status in ('open','processing')) as owed,
    (select coalesce(sum(paid_cents),0)::int from invoices i where i.client_id=c.id and i.status='paid') as paid
    from clients c order by c.company`);
  return (
    <div className="grid" style={{ gridTemplateColumns: "minmax(0,1.6fr) minmax(0,1fr)", alignItems: "start" }}>
      <div className="stack">
        <div className="eyebrow">Clients</div>
        <div className="card tablecard">
          {rows.length === 0 ? <div className="empty">No clients yet. Add your first one on the right.</div> : (
            <table className="t">
              <thead><tr><th>Company</th><th>Contact</th><th className="r">Owed</th><th className="r">Paid to date</th></tr></thead>
              <tbody>{rows.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.company}</strong></td>
                  <td>{c.contact_name}<div className="small muted">{c.email}</div></td>
                  <td className="r num">{usd(c.owed)}</td>
                  <td className="r num">{usd(c.paid)}</td>
                </tr>))}
              </tbody>
            </table>
          )}
        </div>
      </div>
      <form action={createClient} className="card rule stack">
        <h3>Add a client</h3>
        <input type="hidden" name="back" value={sp.back || ""} />
        <div><label className="f">Company (legal name)</label><input className="i" name="company" required /></div>
        <div className="grid g2">
          <div><label className="f">Contact name</label><input className="i" name="contact_name" required /></div>
          <div><label className="f">Title</label><input className="i" name="contact_title" placeholder="CEO" /></div>
        </div>
        <div><label className="f">Email</label><input className="i" type="email" name="email" required /><div className="hint">Signing links and invoices go here.</div></div>
        <div><label className="f">Business address</label><input className="i" name="address" /><div className="hint">Printed on the contract. Helps if you ever need to enforce it.</div></div>
        <div><label className="f">Notes (only you see these)</label><textarea className="i" name="notes" style={{ minHeight: 70 }} /></div>
        <button className="btn">Save client</button>
      </form>
    </div>
  );
}
