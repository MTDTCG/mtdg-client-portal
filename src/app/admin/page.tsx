import { q } from "../../lib/db";
import { usd, fmtDate, fmtTime, todayISO, isoDate } from "../../lib/util";
import Pill from "../../components/Pill";
import { runDailyAction, sendInvoiceAction } from "./actions";
import CopyLink from "../../components/CopyLink";
import { cfg } from "../../lib/util";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const today = todayISO();
  const invs = await q<any>(`select i.*, c.company from invoices i join clients c on c.id=i.client_id where i.status in ('open','processing','scheduled','paid') order by i.due_date asc`);
  const open = invs.filter((i) => i.status === "open");
  const overdue = open.filter((i) => isoDate(i.due_date) < today);
  const notDue = open.filter((i) => isoDate(i.due_date) >= today);
  const processing = invs.filter((i) => i.status === "processing");
  const monthStart = today.slice(0, 8) + "01";
  const paidMonth = invs.filter((i) => i.status === "paid" && i.paid_at && new Date(i.paid_at).toISOString().slice(0, 10) >= monthStart);
  const scheduled = invs.filter((i) => i.status === "scheduled").slice(0, 8);
  const unsigned = await q<any>(`select a.*, c.company from agreements a join clients c on c.id=a.client_id where a.status in ('sent','viewed') order by a.sent_at asc`);
  const activity = await q<any>(`select e.*, coalesce(a.title, i.number) as label, coalesce(ca.company, ci.company) as company
    from events e
    left join agreements a on e.entity='agreement' and a.id=e.entity_id left join clients ca on ca.id=a.client_id
    left join invoices i on e.entity='invoice' and i.id=e.entity_id left join clients ci on ci.id=i.client_id
    where e.entity <> 'client' order by e.at desc limit 12`);
  const sum = (a: any[]) => a.reduce((s, i) => s + i.subtotal_cents, 0);
  const daysLate = (d: any) => Math.round((Date.parse(today) - Date.parse(isoDate(d))) / 86400000);

  return (
    <div className="stack">
      <div className="head">
        <div>
          <div className="eyebrow">Dashboard</div>
          <h1 style={{ marginTop: 6 }}>Where the money stands</h1>
        </div>
        <form action={runDailyAction}><button className="btn ghost sm" title="Runs automatically every morning">Run reminders now</button></form>
      </div>

      <div className="grid g4">
        <div className={`card stat ${overdue.length ? "alert" : ""}`}>
          <div className="label">Overdue</div>
          <div className="value">{usd(sum(overdue))}</div>
          <div className="sub">{overdue.length} invoice{overdue.length === 1 ? "" : "s"}</div>
        </div>
        <div className="card stat">
          <div className="label">Open, not yet due</div>
          <div className="value">{usd(sum(notDue))}</div>
          <div className="sub">{notDue.length} invoice{notDue.length === 1 ? "" : "s"}</div>
        </div>
        <div className="card stat">
          <div className="label">ACH in transit</div>
          <div className="value">{usd(sum(processing))}</div>
          <div className="sub">Clears in about 4 business days</div>
        </div>
        <div className="card stat">
          <div className="label">Collected this month</div>
          <div className="value">{usd(paidMonth.reduce((s, i) => s + i.paid_cents, 0))}</div>
          <div className="sub">{paidMonth.length} payment{paidMonth.length === 1 ? "" : "s"}</div>
        </div>
      </div>

      <div className="card tablecard">
        <div className="row between" style={{ padding: "12px 12px 4px" }}>
          <h3>Invoices that need to be paid</h3>
          <a href="/admin/invoices/new" className="small">New invoice</a>
        </div>
        {[...overdue, ...notDue, ...processing].length === 0 ? <div className="empty">Nothing outstanding. Nice.</div> : (
          <table className="t">
            <thead><tr><th>Invoice</th><th>Client</th><th>Due</th><th>Status</th><th className="r">Amount</th><th className="r"></th></tr></thead>
            <tbody>
              {[...overdue, ...notDue, ...processing].map((i) => {
                const late = i.status === "open" && isoDate(i.due_date) < today;
                return (
                  <tr key={i.id}>
                    <td><a href={`/admin/invoices/${i.id}`}>{i.number}</a></td>
                    <td>{i.company}</td>
                    <td>{fmtDate(i.due_date)}{late ? <span className="small" style={{ color: "var(--bad)", marginLeft: 8 }}>{daysLate(i.due_date)}d late</span> : null}</td>
                    <td><Pill s={late ? "overdue" : i.status} /></td>
                    <td className="r num">{usd(i.subtotal_cents)}</td>
                    <td className="r">
                      <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
                        <CopyLink url={`${cfg.appUrl}/pay/${i.token}`} />
                        {late ? (
                          <form action={sendInvoiceAction}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="remind" value="1" /><button className="btn ghost sm">Nudge</button></form>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <div className="grid g2">
        <div className="card tablecard">
          <div style={{ padding: "12px 12px 4px" }}><h3>Waiting on a signature</h3></div>
          {unsigned.length === 0 ? <div className="empty">No agreements out for signature.</div> : (
            <table className="t"><tbody>
              {unsigned.map((a) => (
                <tr key={a.id}>
                  <td><a href={`/admin/agreements/${a.id}`}>{a.title}</a><div className="small muted">{a.company}</div></td>
                  <td><Pill s={a.status} /></td>
                  <td className="r small muted">Sent {fmtDate(a.sent_at)}</td>
                </tr>
              ))}
            </tbody></table>
          )}
        </div>
        <div className="card tablecard">
          <div style={{ padding: "12px 12px 4px" }}><h3>Coming up</h3></div>
          {scheduled.length === 0 ? <div className="empty">No scheduled invoices.</div> : (
            <table className="t"><tbody>
              {scheduled.map((i) => (
                <tr key={i.id}>
                  <td><a href={`/admin/invoices/${i.id}`}>{i.number}</a><div className="small muted">{i.company}</div></td>
                  <td className="small muted">Sends {fmtDate(i.issue_date)}</td>
                  <td className="r num">{usd(i.subtotal_cents)}</td>
                </tr>
              ))}
            </tbody></table>
          )}
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 10 }}>Recent activity</h3>
        {activity.length === 0 ? <div className="muted small">Nothing yet. Start with a new agreement.</div> : (
          <ul className="timeline">
            {activity.map((e) => (
              <li key={e.id}>
                <strong style={{ color: "var(--ink)" }}>{e.company ? `${e.company} · ` : ""}{e.label}</strong>{" "}
                <span>{e.type.replace(/_/g, " ")}</span>{e.detail ? <span className="muted">, {e.detail}</span> : null}
                <div className="small muted">{fmtTime(e.at)}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
