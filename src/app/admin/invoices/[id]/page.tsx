import { notFound } from "next/navigation";
import { q, one } from "../../../../lib/db";
import { usd, fmtDate, fmtTime, cfg, todayISO, isoDate } from "../../../../lib/util";
import Pill from "../../../../components/Pill";
import CopyLink from "../../../../components/CopyLink";
import { sendInvoiceAction, markPaidManual, voidInvoice } from "../../actions";

export const dynamic = "force-dynamic";

export default async function InvoiceDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const i = await one<any>(`select i.*, c.company, c.contact_name, c.email, a.title as agreement_title from invoices i join clients c on c.id=i.client_id left join agreements a on a.id=i.agreement_id where i.id=$1`, [Number(id)]);
  if (!i) notFound();
  const events = await q<any>(`select * from events where entity='invoice' and entity_id=$1 order by at`, [i.id]);
  const late = i.status === "open" && isoDate(i.due_date) < todayISO();
  const link = `${cfg.appUrl}/pay/${i.token}`;
  return (
    <div className="stack">
      <div className="head">
        <div>
          <div className="row"><div className="eyebrow">Invoice</div><Pill s={late ? "overdue" : i.status} /></div>
          <h1 style={{ marginTop: 6 }}>{i.number}</h1>
          <div className="muted" style={{ marginTop: 6 }}>{i.company} · {i.email}{i.agreement_title ? <> · from <a href={`/admin/agreements/${i.agreement_id}`}>{i.agreement_title}</a></> : null}</div>
        </div>
        <div className="row">
          <a className="btn ghost" href={link} target="_blank">View as client</a>
          <CopyLink url={link} label="Copy pay link" />
          {["draft", "scheduled"].includes(i.status) ? <form action={sendInvoiceAction}><input type="hidden" name="id" value={i.id} /><button className="btn">Send now</button></form> : null}
          {i.status === "open" ? <form action={sendInvoiceAction}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="remind" value="1" /><button className="btn">Send reminder</button></form> : null}
        </div>
      </div>
      <div className="grid" style={{ gridTemplateColumns: "minmax(0,1.6fr) minmax(0,1fr)", alignItems: "start" }}>
        <div className="card">
          <table className="t">
            <thead><tr><th>Item</th><th className="r">Amount</th></tr></thead>
            <tbody>
              {i.items.map((it: any, k: number) => <tr key={k}><td>{it.description}</td><td className="r num">{usd(it.amount_cents)}</td></tr>)}
              {i.fee_cents ? <tr><td className="muted">Card processing fee ({cfg.cardFeePct}%), paid by client</td><td className="r num">{usd(i.fee_cents)}</td></tr> : null}
              <tr><td><strong>{i.status === "paid" ? "Paid" : "Total due"}</strong></td><td className="r num"><strong>{usd(i.status === "paid" ? i.paid_cents : i.subtotal_cents)}</strong></td></tr>
            </tbody>
          </table>
          <div className="grid g3" style={{ marginTop: 18 }}>
            <div><div className="small muted">Issued</div><strong>{fmtDate(i.issue_date)}</strong></div>
            <div><div className="small muted">Due</div><strong>{fmtDate(i.due_date)}</strong></div>
            <div><div className="small muted">Paid</div><strong>{i.paid_at ? `${fmtDate(i.paid_at)} by ${i.method}` : "Not yet"}</strong></div>
          </div>
          {i.memo ? <p className="small" style={{ marginTop: 16, whiteSpace: "pre-wrap" }}>{i.memo}</p> : null}
        </div>
        <div className="stack">
          <div className="card">
            <h3 style={{ marginBottom: 8 }}>History</h3>
            <ul className="timeline">{events.map((e) => <li key={e.id}><strong style={{ color: "var(--ink)" }}>{e.type.replace(/_/g, " ")}</strong>{e.detail ? `, ${e.detail}` : ""}<div className="small muted">{fmtTime(e.at)}</div></li>)}</ul>
          </div>
          {["open", "draft", "scheduled"].includes(i.status) ? (
            <div className="card stack">
              <h3>Paid another way?</h3>
              <form action={markPaidManual} className="row">
                <input type="hidden" name="id" value={i.id} />
                <select className="i" name="method" style={{ maxWidth: 160 }}><option value="check">Check</option><option value="wire">Wire</option><option value="other">Other</option></select>
                <button className="btn ghost sm">Mark paid</button>
              </form>
              <form action={voidInvoice}><input type="hidden" name="id" value={i.id} /><button className="btn danger sm">Void invoice</button></form>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
