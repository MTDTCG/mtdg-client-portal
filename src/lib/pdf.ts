import "server-only";
import { PDFDocument, StandardFonts, rgb, PDFFont, PDFPage, PDFImage } from "pdf-lib";
import fs from "node:fs";
import path from "node:path";
import { cfg, fmtTime } from "./util";

const NAVY = rgb(0x1d / 255, 0x2e / 255, 0x52 / 255);
const APRICOT = rgb(0xf4 / 255, 0xa2 / 255, 0x61 / 255);
const INK = rgb(0x1a / 255, 0x26 / 255, 0x40 / 255);
const BODY = rgb(0x33 / 255, 0x41 / 255, 0x55 / 255);
const MUTED = rgb(0x52 / 255, 0x60 / 255, 0x73 / 255);
const CLOUD = rgb(0xf1 / 255, 0xf5 / 255, 0xf9 / 255);
const MIST = rgb(0xee / 255, 0xf2 / 255, 0xf6 / 255);

const W = 612, H = 792, M = 60;

// pdf-lib standard fonts only support WinAnsi; strip anything else
const clean = (s: string) =>
  s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-")
   .replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "");

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const words = clean(text).split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? cur + " " + w : w;
    if (font.widthOfTextAtSize(t, size) > width && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

export type SignedInfo = {
  agreementId: number;
  bodyMd: string;
  bodySha: string;
  clientCompany: string;
  signerName: string; signerTitle: string; signerEmail: string;
  signatureType: string; signatureData: string; // typed name or PNG data URL
  signedAt: Date; providerSignedAt: Date;
  events: { type: string; detail: string | null; ip: string | null; ua: string | null; at: any }[];
};

export async function buildSignedPdf(s: SignedInfo): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(clean(s.bodyMd.split("\n")[0].replace(/^# /, "")));
  doc.setAuthor(`${cfg.legalName} dba ${cfg.dba}`);
  doc.setSubject(`Agreement #${s.agreementId}`);
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ital = await doc.embedFont(StandardFonts.HelveticaOblique);
  let logo: PDFImage | null = null;
  try { logo = await doc.embedPng(fs.readFileSync(path.join(process.cwd(), "public", "logo-white.png"))); } catch {}
  const TINT = rgb(0xf2 / 255, 0xf5 / 255, 0xf8 / 255);

  let page!: PDFPage, y = 0, n = 0;
  const newPage = () => {
    page = doc.addPage([W, H]); n++;
    page.drawRectangle({ x: 0, y: H - 44, width: W, height: 44, color: NAVY });
    page.drawRectangle({ x: 0, y: H - 47, width: W, height: 3, color: APRICOT });
    let tx = M;
    if (logo) { const h = 26, w = (logo.width / logo.height) * h; page.drawImage(logo, { x: M, y: H - 35, width: w, height: h }); tx = M + w + 8; }
    page.drawText(clean(cfg.dba), { x: tx, y: H - 27, size: 12, font: bold, color: CLOUD });
    page.drawText(`Agreement #${s.agreementId}`, { x: W - M - reg.widthOfTextAtSize(`Agreement #${s.agreementId}`, 9), y: H - 27, size: 9, font: reg, color: CLOUD });
    page.drawText(`Page ${n}`, { x: W - M - 30, y: 30, size: 8, font: reg, color: MUTED });
    page.drawText(clean(`Document fingerprint (SHA-256): ${s.bodySha}`), { x: M, y: 30, size: 6.5, font: reg, color: MUTED });
    y = H - 80;
  };
  const need = (h: number) => { if (y - h < 60) newPage(); };
  const para = (t: string, font = reg, size = 10, color = BODY, indent = 0, gap = 6) => {
    const lines = wrap(t, font, size, W - 2 * M - indent);
    for (const l of lines) { need(size + 4); page.drawText(l, { x: M + indent, y, size, font, color }); y -= size + 4; }
    y -= gap;
  };

  newPage();
  for (const raw of s.bodyMd.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("# ")) { para(line.slice(2), bold, 18, INK, 0, 10); }
    else if (line.startsWith("## ")) { y -= 6; need(60); para(line.slice(3), bold, 11.5, INK, 0, 4); }
    else if (line.startsWith("> ")) {
      const lines = wrap(line.slice(2), reg, 9.5, W - 2 * M - 24);
      const h = 14 + lines.length * 13 + 6;
      need(h + 4);
      page.drawRectangle({ x: M, y: y - h + 12, width: W - 2 * M, height: h, color: TINT });
      page.drawRectangle({ x: M, y: y - h + 12, width: 2.5, height: h, color: APRICOT });
      page.drawText("IN SHORT", { x: M + 12, y: y, size: 7, font: bold, color: MUTED });
      y -= 13;
      for (const l of lines) { page.drawText(l, { x: M + 12, y, size: 9.5, font: reg, color: INK }); y -= 13; }
      y -= 10;
    }
    else if (line.startsWith("### ")) { para(line.slice(4), bold, 10, INK, 0, 2); }
    else if (line.startsWith("- ")) {
      const lines = wrap(line.slice(2), reg, 10, W - 2 * M - 14);
      lines.forEach((l, i) => { need(14); if (i === 0) page.drawText("-", { x: M + 4, y, size: 10, font: reg, color: APRICOT }); page.drawText(l, { x: M + 14, y, size: 10, font: reg, color: BODY }); y -= 14; });
      y -= 2;
    } else para(line.replace(/\*\*/g, ""));
  }

  // signature blocks
  y -= 10; need(190);
  page.drawText("Signatures", { x: M, y, size: 11.5, font: bold, color: INK }); y -= 22;
  const colW = (W - 2 * M - 20) / 2;
  const top = y;
  const block = async (x: number, who: string, name: string, title: string, when: Date, sig: () => Promise<void>) => {
    page.drawText(clean(who), { x, y: top, size: 8.5, font: bold, color: MUTED });
    await sig();
    page.drawLine({ start: { x, y: top - 58 }, end: { x: x + colW, y: top - 58 }, thickness: 0.8, color: INK });
    page.drawText(clean(name), { x, y: top - 72, size: 10, font: bold, color: INK });
    page.drawText(clean(title), { x, y: top - 85, size: 9, font: reg, color: BODY });
    page.drawText(clean(`Signed ${fmtTime(when)}`), { x, y: top - 98, size: 8, font: reg, color: MUTED });
  };
  await block(M, `CONSULTANT: ${cfg.legalName} dba ${cfg.dba}`, cfg.signerName, cfg.signerTitle, s.providerSignedAt, async () => {
    page.drawText(clean(`/s/ ${cfg.signerName}`), { x: M, y: top - 48, size: 16, font: ital, color: NAVY });
  });
  await block(M + colW + 20, `CLIENT: ${s.clientCompany}`, s.signerName, s.signerTitle, s.signedAt, async () => {
    const x = M + colW + 20;
    if (s.signatureType === "drawn" && s.signatureData.startsWith("data:image/png;base64,")) {
      const png = await doc.embedPng(Buffer.from(s.signatureData.split(",")[1], "base64"));
      const scale = Math.min(colW / png.width, 40 / png.height);
      page.drawImage(png, { x, y: top - 54, width: png.width * scale, height: png.height * scale });
    } else {
      page.drawText(clean(`/s/ ${s.signatureData}`), { x, y: top - 48, size: 16, font: ital, color: NAVY });
    }
  });
  y = top - 120;

  // certificate page
  newPage();
  para("Signature Certificate", bold, 18, INK, 0, 4);
  para("This page records how and when this Agreement was signed electronically.", reg, 10, MUTED, 0, 12);
  const kv = (k: string, v: string) => {
    need(16);
    page.drawText(clean(k), { x: M, y, size: 9, font: bold, color: INK });
    const lines = wrap(v, reg, 9, W - 2 * M - 150);
    lines.forEach((l, i) => { if (i) { y -= 12; need(12); } page.drawText(l, { x: M + 150, y, size: 9, font: reg, color: BODY }); });
    y -= 16;
  };
  kv("Agreement", `#${s.agreementId}`);
  kv("Document fingerprint", `SHA-256 ${s.bodySha} (computed from the exact agreement text shown to the signer)`);
  kv("Client signer", `${s.signerName}, ${s.signerTitle}, ${s.clientCompany}`);
  kv("Signer email", `${s.signerEmail} (verified with a one-time code sent to this address)`);
  kv("Signature method", s.signatureType === "drawn" ? "Drawn signature" : "Typed signature");
  kv("Client signed", fmtTime(s.signedAt));
  kv("Consultant signed", `${cfg.signerName}, ${fmtTime(s.providerSignedAt)}`);
  y -= 6;
  page.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: 20, color: MIST });
  page.drawText("Audit trail", { x: M + 8, y: y + 2, size: 9.5, font: bold, color: INK }); y -= 24;
  for (const e of s.events) {
    const line = `${fmtTime(e.at)}  ${e.type.replace(/_/g, " ")}${e.detail ? ` - ${e.detail}` : ""}`;
    para(line, reg, 8.5, BODY, 0, 0);
    if (e.ip || e.ua) para(`IP ${e.ip ?? "-"} · ${e.ua ?? ""}`, reg, 7, MUTED, 10, 4);
  }
  y -= 8;
  para("Both parties agreed to sign electronically under E-SIGN and UETA. The signer affirmatively consented to electronic records and signatures before signing, confirmed control of the email address above with a one-time code, and applied the signature shown. Any change to the agreement text would change the document fingerprint above.", ital, 8.5, MUTED, 0, 0);

  return doc.save();
}
