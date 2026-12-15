import { NextResponse } from "next/server";
import { one } from "../../../../../lib/db";
import { stripe } from "../../../../../lib/stripe";
import { cardFee } from "../../../../../lib/fees";

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { ctoken } = await req.json();
  const i = await one<any>(`select * from invoices where token=$1`, [token]);
  if (!i || i.status !== "open") return NextResponse.json({ error: "This invoice isn't open for payment." }, { status: 400 });
  try {
    const ct = await stripe().confirmationTokens.retrieve(String(ctoken));
    const funding = ct.payment_method_preview?.card?.funding || "unknown";
    const fee = cardFee(i.subtotal_cents, funding);
    return NextResponse.json({ funding, fee, total: i.subtotal_cents + fee });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Couldn't read that card." }, { status: 400 });
  }
}
