import { NextResponse } from "next/server";
import { q, one, logEvent } from "../../../../../lib/db";
import { sha256, reqMeta, cfg, fmtTime } from "../../../../../lib/util";
import { buildSignedPdf } from "../../../../../lib/pdf";
import { emailLayout, sendEmail, notifyMe } from "../../../../../lib/email";
import { invoicesFromSchedule } from "../../../../../lib/flows";

export const maxDuration = 30;

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const b = await req.json().catch(() => ({}));
  const m = await reqMeta();
  const a = await one<any>(`select a.*, c.company, c.email, c.contact_name from agreements a join clients c on c.id=a.client_id where a.token=$1`, [token]);
  if (!a || !["sent", "viewed"].includes(a.status)) return NextResponse.json({ error: "This agreement can't be signed right now." }, { status: 400 });

  const name = String(b.name || "").trim(), title = String(b.title || "").trim();
  if (name.length < 2 || !title) return NextResponse.json({ error: "Add your full name and title." }, { status: 400 });
  if (!b.consent || !b.agree) return NextResponse.json({ error: "Please check both boxes to sign." }, { status: 400 });
  const sigType = b.sigType === "drawn" ? "drawn" : "typed";
  const sigData = String(b.sigData || "");
  if (sigType === "drawn" && (!sigData.startsWith("data:image/png;base64,") || sigData.length > 400_000))
    return NextResponse.json({ error: "Please draw your signature again." }, { status: 400 });

  // one-time code check
  if (!a.otp_hash || !a.otp_expires || new Date(a.otp_expires) < new Date())
    return NextResponse.json({ error: "That code expired. Send yourself a new one." }, { status: 400 });
  if (a.otp_attempts >= 5) return NextResponse.json({ error: "Too many tries. Send yourself a new code." }, { status: 429 });
  if (sha256(`${a.id}:${String(b.code || "")}`) !== a.otp_hash) {
    await q(`update agreements set otp_attempts = otp_attempts + 1 where id=$1`, [a.id]);
    return NextResponse.json({ error: "That code doesn't match. Check your email and try again." }, { status: 400 });
  }
  // integrity: the text being signed must match what was fingerprinted
  if (sha256(a.body) !== a.body_sha256) return NextResponse.json({ error: "This agreement changed. Please reload the page." }, { status: 409 });

  await logEvent("agreement", a.id, "email_verified", `Code confirmed for ${a.email}`, m);
  await logEvent("agreement", a.id, "consented_to_electronic_signature", "Checked E-SIGN consent and authority to sign", m);
  const signedAt = new Date();
  const upd = await q(`update agreements set status='signed', signed_at=$2, signer_name=$3, signer_title=$4, signer_email=$5, signature_type=$6, signature_data=$7,
    signer_ip=$8, signer_ua=$9, consent_at=$2, email_verified_at=$2, otp_hash=null where id=$1 and status in ('sent','viewed') returning id`,
    [a.id, signedAt, name, title, a.email, sigType, sigData, m.ip, m.ua]);
  if (!upd.length) return NextResponse.json({ error: "Already signed." }, { status: 409 });
  await logEvent("agreement", a.id, "client_signed", `${name}, ${title} (${sigType} signature)`, m);

  const events = await q<any>(`select * from events where entity='agreement' and entity_id=$1 order by at`, [a.id]);
  const pdf = await buildSignedPdf({
    agreementId: a.id, bodyMd: a.body, bodySha: a.body_sha256, clientCompany: a.company,
    signerName: name, signerTitle: title, signerEmail: a.email, signatureType: sigType, signatureData: sigData,
    signedAt, providerSignedAt: new Date(a.provider_signed_at || a.sent_at), events,
  });
  const pdfSha = sha256(pdf);
  await q(`update agreements set pdf=$2, pdf_sha256=$3 where id=$1`, [a.id, Buffer.from(pdf), pdfSha]);
  await logEvent("agreement", a.id, "completed", `Signed PDF sealed, SHA-256 ${pdfSha.slice(0, 16)}...`);

  const filename = `${a.title.replace(/[^\w\- ]+/g, "")} - ${a.company.replace(/[^\w\- ]+/g, "")} (signed).pdf`;
  await sendEmail({
    to: a.email, subject: `Signed: ${a.title}`,
    attachments: [{ filename, content: Buffer.from(pdf) }],
    html: emailLayout({ heading: "You're all set", body: `<p>Hi ${a.contact_name.split(" ")[0]},</p><p>Thanks for signing <strong>${a.title}</strong>. Your signed copy is attached. Your first invoice is on its way in a separate email.</p><p>Looking forward to it.</p>` }),
  });
  await notifyMe(`Signed: ${a.company}, ${a.title}`,
    emailLayout({ heading: `${a.company} signed`, body: `<p>${name} (${title}) signed <strong>${a.title}</strong> on ${fmtTime(signedAt)}. The first invoice went out automatically.</p>`, cta: { label: "Open agreement", url: `${cfg.appUrl}/admin/agreements/${a.id}` } }));

  await invoicesFromSchedule(a.id);
  const first = await one<any>(`select token from invoices where agreement_id=$1 and status='open' order by issue_date limit 1`, [a.id]);
  return NextResponse.json({ ok: true, next: first ? `/pay/${first.token}?welcome=1` : `/sign/${token}` });
}
