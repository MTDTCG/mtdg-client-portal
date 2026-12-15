import { q } from "../../../lib/db";
import { usd, fmtDate, todayISO, isoDate } from "../../../lib/util";
import Pill from "../../../components/Pill";

export default async function Invoices() {
  const rows = await q<any>(`select i.*, c.company from invoices i join clients c on c.id=i.client_id order by i.issue_date desc, i.id desc`);
  const today = todayISO();
  return (
    <div className="stack">
      <div className="head"><div><div className="eyebrow">Invoices</div><h1 style={{ marginTop: 6 }}>Every invoice</h1></div>
        <a className="btn" href="/admin/invoices/new">New invoice</a></div>
      <div className="card tablecard">
        {rows.length === 0 ? <div className="empty">No invoices yet. They're created automatically when a client signs, or you can make one by hand.</div> : (
          <table className="t">
            <thead><tr><th>Invoice</th><th>Client</th><th>Issued</th><th>Due</th><th>Status</th><th>Paid by</th><th className="r">Amount</th></tr></thead>
            <tbody>{rows.map((i) => {
              const late = i.status === "open" && isoDate(i.due_date) < today;
              return (
                <tr key={i.id}>
                  <td><a href={`/admin/invoices/${i.id}`}>{i.number}</a></td>
                  <td>{i.company}</td>
                  <td className="small">{fmtDate(i.issue_date)}</td>
                  <td className="small">{fmtDate(i.due_date)}</td>
                  <td><Pill s={late ? "overdue" : i.status} /></td>
                  <td className="small muted">{i.method ? `${i.method}${i.card_funding ? ` (${i.card_funding})` : ""}` : ""}</td>
                  <td className="r num">{usd(i.subtotal_cents)}</td>
                </tr>);
            })}</tbody>
          </table>
        )}
      </div>
    </div>
  );
}
