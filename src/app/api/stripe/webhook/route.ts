import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { stripe } from "../../../../lib/stripe";
import { markInvoicePaid, markInvoiceProcessing, markInvoiceFailed } from "../../../../lib/flows";

export async function POST(req: Request) {
  const sig = req.headers.get("stripe-signature") || "";
  const raw = await req.text();
  let ev: Stripe.Event;
  try {
    ev = stripe().webhooks.constructEvent(raw, sig, process.env.STRIPE_WEBHOOK_SECRET || "");
  } catch (e: any) {
    return NextResponse.json({ error: `Bad signature: ${e.message}` }, { status: 400 });
  }
  const obj: any = ev.data.object;
  const id = Number(obj?.metadata?.invoice_id || 0);
  if (!id) return NextResponse.json({ ok: true, skipped: true });

  switch (ev.type) {
    case "checkout.session.completed":
      if (obj.payment_status === "paid") await markInvoicePaid(id, { method: "ach", paid_cents: obj.amount_total, fee_cents: 0, ref: obj.payment_intent });
      else await markInvoiceProcessing(id, "ach", obj.payment_intent);
      break;
    case "checkout.session.async_payment_succeeded":
      await markInvoicePaid(id, { method: "ach", paid_cents: obj.amount_total, fee_cents: 0, ref: obj.payment_intent });
      break;
    case "checkout.session.async_payment_failed":
      await markInvoiceFailed(id, "The bank transfer didn't go through");
      break;
    case "payment_intent.succeeded":
      if (obj.metadata?.method === "card")
        await markInvoicePaid(id, { method: "card", paid_cents: obj.amount_received, fee_cents: Number(obj.metadata.fee || 0), ref: obj.id, funding: obj.metadata.funding });
      break;
    case "payment_intent.payment_failed":
      if (obj.metadata?.method === "card") await markInvoiceFailed(id, obj.last_payment_error?.message || "Card payment failed");
      break;
  }
  return NextResponse.json({ ok: true });
}
