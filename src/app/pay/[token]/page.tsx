import { notFound } from "next/navigation";
import { q, one, logEvent } from "../../../lib/db";
import { usd, fmtDate, cfg, reqMeta, todayISO, isoDate } from "../../../lib/util";
import Brand from "../../../components/Brand";
import PayClient from "../../../components/PayClient";

export const dynamic = "force-dynamic";

export default async function PayPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ welcome?: string; ach?: string }> }) {
  const { token } = await params;
  const sp = await searchParams;
  const i = await one<any>(`select i.*, c.company, c.contact_name, c.email, c.address from invoices i join clients c on c.id=i.client_id where i.token=$1`, [token]);
  if (!i || ["draft", "void"].includes(i.status)) notFound();
  if (!i.viewed_at) {
    await q(`update invoices set viewed_at=now() where id=$1`, [i.id]);
    await logEvent("invoice", i.id, "viewed", undefined, await reqMeta());
  }
  const late = i.status === "open" && isoDate(i.due_date) < todayISO();
  const paid = i.status === "paid";

  return (
    <>
      <header className="bar noprint"><div className="wrap"><Brand href="#" /></div></header>
      <section className="hero">
        <div className="narrow row between" style={{ alignItems: "flex-end" }}>
          <div>
            <div className="eyebrow">Invoice {i.number}</div>
            <h1>{paid ? "Paid. Thank you." : i.status === "processing" ? "Payment on its way" : `${usd(i.subtotal_cents)} due ${fmtDate(i.due_date)}`}</h1>
            <div className="meta">For {i.company}{late ? " · This invoice is past due" : ""}</div>
          </div>
        </div>
      </section>
      <main className="narrow lift stack" style={{ paddingBottom: 40 }}>
        {sp.welcome ? <div className="notice">Thanks for signing. A copy of the agreement is in your inbox. Here's your first invoice.</div> : null}
        <div className="card rule">
          <div className="grid g3" style={{ marginBottom: 22 }}>
            <div><div className="eyebrow dark">From</div><div style={{ marginTop: 6, fontSize: 14 }}><strong style={{ color: "var(--ink)" }}>{cfg.dba}</strong><br />{cfg.legalName}<br />{cfg.address}</div></div>
            <div><div className="eyebrow dark">Bill to</div><div style={{ marginTop: 6, fontSize: 14 }}><strong style={{ color: "var(--ink)" }}>{i.company}</strong><br />{i.contact_name}{i.address ? <><br />{i.address}</> : null}</div></div>
            <div><div className="eyebrow dark">Details</div><div style={{ marginTop: 6, fontSize: 14 }}>Issued {fmtDate(i.issue_date)}<br />Due {fmtDate(i.due_date)}<br />{i.number}</div></div>
          </div>
          <table className="t">
            <thead><tr><th>Description</th><th className="r">Amount</th></tr></thead>
            <tbody>
              {i.items.map((it: any, k: number) => <tr key={k}><td>{it.description}</td><td className="r num">{usd(it.amount_cents)}</td></tr>)}
              {paid && i.fee_cents ? <tr><td className="muted">Credit card processing fee ({cfg.cardFeePct}%)</td><td className="r num">{usd(i.fee_cents)}</td></tr> : null}
              <tr><td><strong>{paid ? "Total paid" : "Amount due"}</strong></td><td className="r num"><strong style={{ fontSize: 18 }}>{usd(paid ? i.paid_cents : i.subtotal_cents)}</strong></td></tr>
            </tbody>
          </table>
          {i.memo ? <p className="small" style={{ marginTop: 16, whiteSpace: "pre-wrap" }}>{i.memo}</p> : null}
        </div>

        {paid ? (
          <div className="card stack">
            <h3>Receipt</h3>
            <p style={{ margin: 0 }}>Paid {fmtDate(i.paid_at)} by {i.method === "ach" ? "bank transfer (ACH)" : i.method === "card" ? `${i.card_funding || ""} card`.trim() : i.method}.</p>
            <div className="noprint"><button className="btn ghost" id="print">Print or save as PDF</button></div>
          </div>
        ) : i.status === "processing" ? (
          <div className="card stack">
            <h3>Your bank payment is in progress</h3>
            <p style={{ margin: 0 }}>ACH transfers usually take about 4 business days to clear. You'll get a receipt by email once it lands. Nothing else to do.</p>
          </div>
        ) : i.status === "scheduled" ? (
          <div className="card">This invoice opens on {fmtDate(i.issue_date)}.</div>
        ) : (
          <PayClient token={i.token} subtotal={i.subtotal_cents} feePct={cfg.cardFeePct} stripeKey={process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || ""} demo={cfg.demoPayments} achReturn={sp.ach} />
        )}
      </main>
      <footer className="foot">Questions about this invoice? Just reply to the email it came in. · {cfg.legalName}, dba {cfg.dba}</footer>
      <script dangerouslySetInnerHTML={{ __html: `document.getElementById('print')?.addEventListener('click',()=>window.print())` }} />
    </>
  );
}
