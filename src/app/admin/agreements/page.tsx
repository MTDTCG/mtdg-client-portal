import { q } from "../../../lib/db";
import { usd, fmtDate } from "../../../lib/util";
import Pill from "../../../components/Pill";

export default async function Agreements() {
  const rows = await q<any>(`select a.*, c.company from agreements a join clients c on c.id=a.client_id order by a.created_at desc`);
  return (
    <div className="stack">
      <div className="head"><div><div className="eyebrow">Agreements</div><h1 style={{ marginTop: 6 }}>Proposals and contracts</h1></div>
        <a className="btn" href="/admin/agreements/new">New agreement</a></div>
      <div className="card tablecard">
        {rows.length === 0 ? <div className="empty">No agreements yet.</div> : (
          <table className="t">
            <thead><tr><th>Agreement</th><th>Client</th><th>Type</th><th>Status</th><th>Signed</th><th className="r">Value</th></tr></thead>
            <tbody>{rows.map((a) => (
              <tr key={a.id}>
                <td><a href={`/admin/agreements/${a.id}`}>{a.title}</a></td>
                <td>{a.company}</td>
                <td className="small">{a.kind === "retainer" ? `${a.term_months}-month retainer` : "Project"}</td>
                <td><Pill s={a.status} /></td>
                <td className="small muted">{fmtDate(a.signed_at)}</td>
                <td className="r num">{usd((a.schedule || []).reduce((s: number, x: any) => s + x.amount_cents, 0))}</td>
              </tr>))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
