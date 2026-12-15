import { notFound } from "next/navigation";
import { q, one, logEvent } from "../../../lib/db";
import { usd0 as usd, fmtDate, fmtTime, cfg, reqMeta, isoDate } from "../../../lib/util";
import { mdToHtml, tocFromMd, readingMinutes, type ScheduleItem } from "../../../lib/contract";
import Brand from "../../../components/Brand";
import SignPanel from "../../../components/SignPanel";

export const dynamic = "force-dynamic";

function parseScope(scope: string) {
  const lines = scope.split("\n").map((l) => l.trim()).filter(Boolean);
  const intro = lines.filter((l) => !l.startsWith("- ")).join(" ").replace(/,?\s*(including|such as|like)?\s*:\s*$/i, ".").trim();
  const items = lines.filter((l) => l.startsWith("- ")).map((l) => l.slice(2));
  return { intro, items };
}

function steps(a: any): { when: string; title: string; text: string }[] {
  const s: ScheduleItem[] = a.schedule;
  const out = [{ when: "Today", title: "You sign", text: "Review, sign online, and you're in. Takes about two minutes." }];
  if (s[0]?.when === "signing") out.push({ when: "Right after", title: "First invoice", text: `${usd(s[0].amount_cents)} lands in your inbox with a secure pay link.` });
  out.push({ when: fmtDate(a.start_date), title: "Kickoff", text: "We get to work on the plan." });
  const later = s.filter((x) => x.when !== "signing");
  if (later.length) {
    const last = later[later.length - 1];
    out.push({
      when: later.length > 1 ? `${fmtDate(later[0].when)} on` : fmtDate(last.when),
      title: later.length > 1 ? "Monthly invoices" : last.label,
      text: later.length > 1 ? `${later.length} more invoices of ${usd(later[0].amount_cents)}, sent automatically on schedule.` : `${usd(last.amount_cents)}, sent automatically.`,
    });
  }
  return out;
}

export default async function SignPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const a = await one<any>(`select a.*, c.company, c.contact_name, c.contact_title, c.email from agreements a join clients c on c.id=a.client_id where a.token=$1`, [token]);
  if (!a || a.status === "void") notFound();
  if (a.status === "sent") {
    const m = await reqMeta();
    await q(`update agreements set status='viewed', viewed_at=now() where id=$1 and status='sent'`, [a.id]);
    await logEvent("agreement", a.id, "viewed", `Opened by ${a.email}'s link`, m);
  }
  const total = a.schedule.reduce((s: number, x: any) => s + x.amount_cents, 0);
  const first = a.schedule[0];
  const firstInv = a.status === "signed" ? await one<any>(`select token from invoices where agreement_id=$1 and status in ('open','processing','paid') order by issue_date limit 1`, [a.id]) : null;
  const masked = a.email.replace(/^(.)(.*)(@.*)$/, (_: string, x: string, y: string, z: string) => x + "•".repeat(Math.min(6, y.length)) + z);
  const scope = parseScope(a.scope);
  const toc = tocFromMd(a.body);
  const signed = a.status === "signed";
  a.start_date = isoDate(a.start_date);

  return (
    <>
      <header className="bar"><div className="wrap"><Brand href="#" /></div></header>
      <section className="hero">
        <div className="narrow">
          <div className="eyebrow">Proposal for {a.company}</div>
          <h1>{a.title}</h1>
          <p className="lede">{scope.intro || "Here's the plan, the investment and the fine print, all in one place."}</p>
          <div className="meta">Prepared by {cfg.signerName}, {cfg.dba} · Starts {fmtDate(a.start_date)} · About {readingMinutes(a.body)} min read</div>
          {!signed && a.status !== "draft" ? <div className="row" style={{ marginTop: 22 }}><a className="btn" href="#sign">Review and sign</a><a href="#agreement" className="navlink">Read the full agreement</a></div> : null}
        </div>
      </section>

      <main className="narrow lift stack" style={{ paddingBottom: 16 }}>
        <div className="card rule">
          <div className="grid g4 glance">
            <div><div className="eyebrow dark">Investment</div><div className="big">{usd(total)}</div>
              <div className="small muted">{a.kind === "retainer" ? `${usd(a.fee_cents)} a month` : "Project total"}</div></div>
            <div><div className="eyebrow dark">Term</div><div className="big">{a.kind === "retainer" ? `${a.term_months} mo` : "Project"}</div>
              <div className="small muted">{a.kind === "retainer" ? "Then month to month" : "Until delivered"}</div></div>
            <div><div className="eyebrow dark">Due at signing</div><div className="big">{usd(first?.when === "signing" ? first.amount_cents : 0)}</div>
              <div className="small muted">Invoice comes right after</div></div>
            <div><div className="eyebrow dark">Pay by</div><div className="big" style={{ fontSize: 22, paddingTop: 6 }}>Bank, free</div>
              <div className="small muted">{cfg.cardFeePct ? `Credit cards add ${cfg.cardFeePct}%` : "Cards accepted, no fee"}</div></div>
          </div>
          {a.client_instructions ? <div className="notice" style={{ marginTop: 20, whiteSpace: "pre-wrap" }}>{a.client_instructions}</div> : null}
        </div>

        {scope.items.length ? (
          <section className="block">
            <div className="eyebrow">What you get</div>
            <h2>The work, at a glance</h2>
            <div className="grid g2 gets">
              {scope.items.map((it, i) => (
                <div key={i} className="get"><span className="num-a">{String(i + 1).padStart(2, "0")}</span><p>{it}</p></div>
              ))}
            </div>
          </section>
        ) : null}

        <section className="block">
          <div className="eyebrow">How it works from here</div>
          <h2>From signature to kickoff</h2>
          <ol className="flow">
            {steps(a).map((s, i) => (
              <li key={i}><span className="num-a">{String(i + 1).padStart(2, "0")}</span><div className="when">{s.when}</div><strong>{s.title}</strong><p>{s.text}</p></li>
            ))}
          </ol>
        </section>
      </main>

      <div className="docwrap" id="agreement">
        <aside className="toc">
          <div className="eyebrow dark">The agreement</div>
          <ol>{toc.map((t) => <li key={t.id}><a href={`#${t.id}`}><span>{t.num}</span>{t.title}</a></li>)}</ol>
          {!signed && a.status !== "draft" ? <a className="btn sm" href="#sign" style={{ marginTop: 14 }}>Go to signature</a> : null}
        </aside>
        <div className="stack">
          <div className="docintro">
            <div className="eyebrow">The fine print</div>
            <h2>Plain English first, full terms after</h2>
            <p className="muted">Each section opens with a short summary in plain English. The full legal terms follow right under it.</p>
          </div>
          <article className="card doc" dangerouslySetInnerHTML={{ __html: mdToHtml(a.body) }} />
          <div className="card">
            <div className="eyebrow dark">Consultant signature</div>
            <div className="row between" style={{ marginTop: 8 }}>
              <div className="typed-sig" style={{ borderBottom: 0, fontSize: 40 }}>{cfg.signerName}</div>
              <div className="small muted" style={{ textAlign: "right" }}>{cfg.signerName}, {cfg.signerTitle}<br />{cfg.legalName}<br />{a.provider_signed_at ? `Signed ${fmtTime(a.provider_signed_at)}` : "Signs when sent"}</div>
            </div>
          </div>
          {signed ? (
            <div className="card rule stack">
              <h2>Signed. Let's get to work.</h2>
              <p style={{ margin: 0 }}>{a.signer_name} signed on {fmtTime(a.signed_at)}. A copy of the signed agreement went to {masked}.</p>
              <div className="row">
                <a className="btn ghost" href={`/api/doc/${a.token}/pdf`}>Download signed PDF</a>
                {firstInv ? <a className="btn" href={`/pay/${firstInv.token}`}>View your first invoice</a> : null}
              </div>
            </div>
          ) : a.status === "draft" ? (
            <div className="notice">Preview only. This agreement hasn't been sent yet, so it can't be signed.</div>
          ) : (
            <SignPanel token={a.token} defaultName={a.contact_name} defaultTitle={a.contact_title || ""} maskedEmail={masked} company={a.company} />
          )}
        </div>
      </div>
      <footer className="foot">{cfg.legalName}, dba {cfg.dba} · {cfg.address}</footer>
    </>
  );
}
