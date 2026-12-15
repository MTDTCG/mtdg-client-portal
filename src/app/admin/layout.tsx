import { redirect } from "next/navigation";
import { isAdmin, cfg } from "../../lib/util";
import Brand from "../../components/Brand";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAdmin())) redirect("/login");
  return (
    <>
      <header className="bar">
        <div className="wrap">
          <Brand />
          <nav className="nav">
            <a href="/admin">Dashboard</a>
            <a href="/admin/agreements">Agreements</a>
            <a href="/admin/invoices">Invoices</a>
            <a href="/admin/clients">Clients</a>
            <a href="/admin/outbox">Email log</a>
          </nav>
          <div className="spacer" />
          <a className="btn sm" href="/admin/agreements/new">New agreement</a>
        </div>
      </header>
      {!cfg.stripeOn || !process.env.RESEND_API_KEY ? (
        <div className="wrap" style={{ marginTop: 16 }}>
          <div className="notice demo small">
            <strong>Demo mode.</strong>{" "}
            {!cfg.stripeOn ? "Stripe isn't connected, so the pay page simulates payments. " : ""}
            {!process.env.RESEND_API_KEY ? "Email isn't connected, so messages are held in the Email log instead of sent." : ""}
          </div>
        </div>
      ) : null}
      <main className="page"><div className="wrap">{children}</div></main>
    </>
  );
}
