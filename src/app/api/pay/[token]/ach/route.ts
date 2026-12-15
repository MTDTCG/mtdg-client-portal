import { NextResponse } from "next/server";
import { one, logEvent } from "../../../../../lib/db";
import { cfg } from "../../../../../lib/util";
import { stripe } from "../../../../../lib/stripe";

export async function POST(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const i = await one<any>(`select i.*, c.email, c.company from invoices i join clients c on c.id=i.client_id where i.token=$1`, [token]);
  if (!i || i.status !== "open") return NextResponse.json({ error: "This invoice isn't open for payment." }, { status: 400 });
  try {
    const s = await stripe().checkout.sessions.create({
      mode: "payment",
      allowed_payment_method_types: ["us_bank_account"],
      customer_email: i.email,
      line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: i.subtotal_cents, product_data: { name: `Invoice ${i.number}`, description: `${cfg.dba} · ${i.company}` } } }],
      payment_intent_data: { metadata: { invoice_id: String(i.id), number: i.number, method: "ach" }, description: `Invoice ${i.number}` },
      metadata: { invoice_id: String(i.id), method: "ach" },
      success_url: `${cfg.appUrl}/pay/${token}?ach=done`,
      cancel_url: `${cfg.appUrl}/pay/${token}?ach=cancel`,
    });
    await logEvent("invoice", i.id, "ach_checkout_opened");
    return NextResponse.json({ url: s.url });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Couldn't start the bank payment." }, { status: 500 });
  }
}
