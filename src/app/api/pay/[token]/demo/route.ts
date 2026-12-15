import { NextResponse } from "next/server";
import { one } from "../../../../../lib/db";
import { cfg } from "../../../../../lib/util";
import { cardFee } from "../../../../../lib/fees";
import { markInvoicePaid, markInvoiceProcessing } from "../../../../../lib/flows";

/** Only works when Stripe is NOT configured. Simulates payments for testing. */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!cfg.demoPayments) return NextResponse.json({ error: "Demo payments are off." }, { status: 403 });
  const { token } = await params;
  const b = await req.json();
  const i = await one<any>(`select * from invoices where token=$1`, [token]);
  if (!i) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (b.method === "ach") { await markInvoiceProcessing(i.id, "ach", "demo"); return NextResponse.json({ ok: true }); }
  if (b.method === "ach_clear") { await markInvoicePaid(i.id, { method: "ach", paid_cents: i.subtotal_cents, fee_cents: 0 }); return NextResponse.json({ ok: true }); }
  const fee = cardFee(i.subtotal_cents, b.funding);
  await markInvoicePaid(i.id, { method: "card", paid_cents: i.subtotal_cents + fee, fee_cents: fee, funding: b.funding, ref: "demo" });
  return NextResponse.json({ ok: true });
}
