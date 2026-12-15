import "server-only";
import { q } from "./db";
import { cfg } from "./util";

export function emailLayout(o: { heading: string; body: string; cta?: { label: string; url: string }; foot?: string }) {
  return `<!doctype html><html><body style="margin:0;background:#F9FAFB;font-family:'DM Sans',Arial,sans-serif;color:#334155">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#F9FAFB;padding:32px 12px"><tr><td align="center">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#FFFFFF;border:1px solid rgba(26,38,64,0.1);border-radius:12px;overflow:hidden">
<tr><td style="background:#1D2E52;padding:18px 28px;color:#F1F5F9;font-family:'Bricolage Grotesque',Arial,sans-serif;font-weight:700;font-size:18px;letter-spacing:-0.01em"><img src="${cfg.appUrl}/logo-white.png" width="34" height="29" alt="" style="vertical-align:middle;margin-right:10px;border:0">${cfg.dba}</td></tr>
<tr><td style="height:3px;background:#F4A261"></td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 14px;font-family:'Bricolage Grotesque',Arial,sans-serif;font-size:22px;line-height:1.2;color:#1A2640">${o.heading}</h1>
<div style="font-size:15px;line-height:1.6">${o.body}</div>
${o.cta ? `<p style="margin:24px 0 6px"><a href="${o.cta.url}" style="display:inline-block;background:#F4A261;color:#1A2640;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:6px">${o.cta.label}</a></p>
<p style="font-size:12px;color:#526073;margin:8px 0 0">Or paste this link into your browser:<br><a href="${o.cta.url}" style="color:#2456C7;word-break:break-all">${o.cta.url}</a></p>` : ""}
</td></tr>
<tr><td style="padding:16px 28px;border-top:1px solid #EEF2F6;font-size:12px;color:#526073">${o.foot ?? `${cfg.legalName}, dba ${cfg.dba} · ${cfg.address}`}</td></tr>
</table></td></tr></table></body></html>`;
}

export async function sendEmail(o: {
  to: string; subject: string; html: string;
  attachments?: { filename: string; content: Buffer }[];
}) {
  if (!o.to) return;
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    await q(`insert into outbox(to_email, subject, html, status) values ($1,$2,$3,'held (no email key)')`, [o.to, o.subject, o.html]);
    return;
  }
  try {
    const { Resend } = await import("resend");
    const r = await new Resend(key).emails.send({
      from: process.env.EMAIL_FROM || `${cfg.signerName} <billing@example.com>`,
      replyTo: process.env.EMAIL_REPLY_TO || undefined,
      to: o.to, subject: o.subject, html: o.html,
      attachments: o.attachments?.map((a) => ({ filename: a.filename, content: a.content })),
    });
    const err = (r as any).error;
    await q(`insert into outbox(to_email, subject, html, status, error) values ($1,$2,$3,$4,$5)`, [
      o.to, o.subject, o.html, err ? "failed" : "sent", err ? JSON.stringify(err) : null,
    ]);
  } catch (e: any) {
    await q(`insert into outbox(to_email, subject, html, status, error) values ($1,$2,$3,'failed',$4)`, [o.to, o.subject, o.html, String(e?.message || e)]);
  }
}

export const notifyMe = (subject: string, html: string) =>
  cfg.notifyEmail ? sendEmail({ to: cfg.notifyEmail, subject, html }) : Promise.resolve();
