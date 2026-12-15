import { q } from "../../../lib/db";
import { fmtTime } from "../../../lib/util";
export default async function Outbox({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const sp = await searchParams;
  const rows = await q<any>(`select id, to_email, subject, status, error, at from outbox order by at desc limit 100`);
  const sel = sp.id ? (await q<any>(`select * from outbox where id=$1`, [Number(sp.id)]))[0] : null;
  return (
    <div className="stack">
      <div><div className="eyebrow">Email log</div><h1 style={{ marginTop: 6 }}>Every email the portal sent</h1></div>
      <div className="grid" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1.2fr)", alignItems: "start" }}>
        <div className="card tablecard">{rows.length === 0 ? <div className="empty">No emails yet.</div> :
          <table className="t"><tbody>{rows.map((r) => (
            <tr key={r.id}><td><a href={`/admin/outbox?id=${r.id}`}>{r.subject}</a><div className="small muted">{r.to_email} · {fmtTime(r.at)}</div></td>
              <td className="r"><span className={`pill ${r.status === "sent" ? "paid" : r.status === "failed" ? "failed" : "draft"}`}>{r.status}</span></td></tr>))}</tbody></table>}
        </div>
        {sel ? <div className="card" style={{ padding: 0, overflow: "hidden" }}><iframe srcDoc={sel.html} style={{ width: "100%", height: 640, border: 0 }} /></div> : <div className="muted small">Pick an email to preview it.</div>}
      </div>
    </div>
  );
}
