import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { q, one, logEvent } from "../../../../../lib/db";
import { sha256, reqMeta } from "../../../../../lib/util";
import { emailLayout, sendEmail } from "../../../../../lib/email";

export async function POST(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const a = await one<any>(`select a.*, c.email, c.contact_name from agreements a join clients c on c.id=a.client_id where a.token=$1`, [token]);
  if (!a || !["sent", "viewed"].includes(a.status)) return NextResponse.json({ error: "This agreement can't be signed right now." }, { status: 400 });
  if (a.otp_expires && new Date(a.otp_expires).getTime() - 9 * 60_000 > Date.now())
    return NextResponse.json({ error: "A code was just sent. Give it a minute before asking for another." }, { status: 429 });
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  await q(`update agreements set otp_hash=$2, otp_expires=now() + interval '10 minutes', otp_attempts=0 where id=$1`, [a.id, sha256(`${a.id}:${code}`)]);
  await sendEmail({
    to: a.email,
    subject: `Your signing code: ${code}`,
    html: emailLayout({ heading: "Your signing code", body: `<p>Use this code to sign <strong>${a.title}</strong>:</p><p style="font-family:'Bricolage Grotesque',Arial;font-size:34px;font-weight:700;letter-spacing:0.2em;color:#1A2640;margin:10px 0">${code}</p><p>It expires in 10 minutes. If you didn't ask for this, you can ignore it.</p>` }),
  });
  await logEvent("agreement", a.id, "verification_code_sent", `One-time code emailed to ${a.email}`, await reqMeta());
  return NextResponse.json({ ok: true });
}
