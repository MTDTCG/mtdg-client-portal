import { NextResponse } from "next/server";
import { one, logEvent } from "../../../../../lib/db";
import { cfg, reqMeta } from "../../../../../lib/util";
import { stripe } from "../../../../../lib/stripe";
import { cardFee } from "../../../../../lib/fees";
import { markInvoicePaid } from "../../../../../lib/flows";

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { ctoken, total } = await req.json();
  const i = await one<any>(`select i.*, c.email from invoices i join clients c on c.id=i.client_id where i.token=$1`, [token]);
  if (!i || i.status !== "open") return NextResponse.json({ error: "This invoice isn't open for payment." }, { status: 400 });
  try {
    const s = stripe();
    const ct = await s.confirmationTokens.retrieve(String(ctoken));
    const funding = ct.payment_method_preview?.card?.funding || "unknown";
    const fee = cardFee(i.subtotal_cents, funding);
    const amount = i.subtotal_cents + fee;
    // never charge a different total than the one the client saw
    if (Number(total) !== amount) return NextResponse.json({ error: "The total changed. Please review it again.", requote: true }, { status: 409 });
    const pi = await s.paymentIntents.create({
      amount, currency: "usd", confirm: true, confirmation_token: String(ctoken),
      allowed_payment_method_types: ["card"], receipt_email: i.email, description: `Invoice ${i.number}`,
      metadata: { invoice_id: String(i.id), number: i.number, method: "card", subtotal: String(i.subtotal_cents), fee: String(fee), funding },
      return_url: `${cfg.appUrl}/pay/${token}`,
    }, { idempotencyKey: `inv-${i.id}-${ctoken}` });
    await logEvent("invoice", i.id, "card_payment_attempt", `${funding} card, ${fee ? "fee applied" : "no fee"}`, await reqMeta());
    if (pi.status === "succeeded") {
      await markInvoicePaid(i.id, { method: "card", paid_cents: amount, fee_cents: fee, ref: pi.id, funding });
      return NextResponse.json({ status: "succeeded" });
    }
    if (pi.status === "requires_action") return NextResponse.json({ status: "requires_action", clientSecret: pi.client_secret });
    return NextResponse.json({ status: pi.status });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "The card was declined." }, { status: 402 });
  }
}
