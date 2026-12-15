import { notFound } from "next/navigation";
import { q, one } from "../../../../lib/db";
import { usd, fmtDate, fmtTime, cfg } from "../../../../lib/util";
import { mdToHtml, scheduleLine } from "../../../../lib/contract";
import Pill from "../../../../components/Pill";
import CopyLink from "../../../../components/CopyLink";
import { sendAgreementAction, voidAgreement } from "../../actions";

export const dynamic = "force-dynamic";

export default async function AgreementDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await one<any>(`select a.*, c.company, c.contact_name, c.email from agreements a join clients c on c.id=a.client_id where a.id=$1`, [Number(id)]);
  if (!a) notFound();
  const invs = await q<any>(`select * from invoices where agreement_id=$1 order by issue_date`, [a.id]);
  const events = await q<any>(`select * from events where entity='agreement' and entity_id=$1 order by at`, [a.id]);
  const total = a.schedule.reduce((s: number, x: any) => s + x.amount_cents, 0);
  const link = `${cfg.appUrl}/sign/${a.token}`;

  return (
    <div className="stack">
      <div className="head">
        <div>
          <div className="row"><div className="eyebrow">Agreement #{a.id}</div><Pill s={a.status} /></div>
          <h1 style={{ marginTop: 6 }}>{a.title}</h1>
          <div className="muted" style={{ marginTop: 6 }}>{a.company} · {a.contact_name} · {a.email}</div>
        </div>
        <div className="row">
          {a.status === "signed" ? (
            <a className="btn" href={`/api/agreements/${a.id}/pdf`}>Download signed PDF</a>
          ) : a.status === "void" ? null : (
            <>
              <a className="btn ghost" href={`/admin/agreements/${a.id}/edit`}>Edit</a>
              <a className="btn ghost" href={link} target="_blank">Preview as client</a>
              <CopyLink url={link} label="Copy signing link" />
              <form action={sendAgreementAction}><input type="hidden" name="id" value={a.id} />
                <button className="btn">{a.status === "draft" ? "Send for signature" : "Resend email"}</button></form>
            </>
          )}
        </div>
      </div>

      <div className="grid" style={{ gridTemplateColumns: "minmax(0,1.6fr) minmax(0,1fr)", alignItems: "start" }}>
        <div className="card doc" style={{ padding: "34px 40px" }} dangerouslySetInnerHTML={{ __html: mdToHtml(a.body) }} />
        <div className="stack">
          <div className="card rule">
            <div className="eyebrow">Value</div>
            <div className="inv-total" style={{ fontSize: 32 }}>{usd(total)}</div>
            <ul style={{ paddingLeft: 18, margin: "10px 0 0", fontSize: 13.5 }}>
              {a.schedule.map((s: any, i: number) => <li key={i}>{scheduleLine(s)}</li>)}
            </ul>
          </div>
          {a.status === "signed" ? (
            <div className="card">
              <h3>Signed</h3>
              <p className="small" style={{ margin: "8px 0 0" }}>
                {a.signer_name}, {a.signer_title}<br />{fmtTime(a.signed_at)}<br />
                <span className="muted">Verified email {a.signer_email} · IP {a.signer_ip}</span><br />
                <span className="muted" style={{ wordBreak: "break-all" }}>PDF SHA-256 {a.pdf_sha256}</span>
              </p>
            </div>
          ) : null}
          {invs.length ? (
            <div className="card tablecard">
              <div style={{ padding: "10px 12px 2px" }}><h3>Invoices</h3></div>
              <table className="t"><tbody>
                {invs.map((i) => (
                  <tr key={i.id}><td><a href={`/admin/invoices/${i.id}`}>{i.number}</a><div className="small muted">Due {fmtDate(i.due_date)}</div></td>
                    <td><Pill s={i.status} /></td><td className="r num">{usd(i.subtotal_cents)}</td></tr>
                ))}
              </tbody></table>
            </div>
          ) : null}
          {a.internal_notes ? <div className="card"><h3>Internal notes</h3><p className="small" style={{ whiteSpace: "pre-wrap" }}>{a.internal_notes}</p></div> : null}
          <div className="card">
            <h3 style={{ marginBottom: 8 }}>Audit trail</h3>
            <ul className="timeline">
              {events.map((e) => (
                <li key={e.id}><strong style={{ color: "var(--ink)" }}>{e.type.replace(/_/g, " ")}</strong>{e.detail ? `, ${e.detail}` : ""}
                  <div className="small muted">{fmtTime(e.at)}{e.ip ? ` · IP ${e.ip}` : ""}</div></li>
              ))}
            </ul>
          </div>
          {!["signed", "void"].includes(a.status) ? (
            <form action={voidAgreement}><input type="hidden" name="id" value={a.id} /><button className="btn danger sm">Void this agreement</button></form>
          ) : null}
        </div>
      </div>
    </div>
  );
}
