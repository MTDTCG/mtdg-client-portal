"use client";
import { useEffect, useRef, useState } from "react";

export default function SignPanel({ token, defaultName, defaultTitle, maskedEmail, company }: {
  token: string; defaultName: string; defaultTitle: string; maskedEmail: string; company: string;
}) {
  const [name, setName] = useState(defaultName);
  const [title, setTitle] = useState(defaultTitle);
  const [mode, setMode] = useState<"typed" | "drawn">("typed");
  const [consent, setConsent] = useState(false);
  const [agree, setAgree] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [drawn, setDrawn] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = canvas.current; if (!c || mode !== "drawn") return;
    const r = c.getBoundingClientRect(); const dpr = window.devicePixelRatio || 1;
    c.width = r.width * dpr; c.height = r.height * dpr;
    const ctx = c.getContext("2d")!; ctx.scale(dpr, dpr);
    ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#1D2E52";
    let down = false;
    const pos = (e: PointerEvent) => { const b = c.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    const d = (e: PointerEvent) => { down = true; c.setPointerCapture(e.pointerId); const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); };
    const m = (e: PointerEvent) => { if (!down) return; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); setDrawn(true); };
    const u = () => { down = false; };
    c.addEventListener("pointerdown", d); c.addEventListener("pointermove", m); c.addEventListener("pointerup", u);
    return () => { c.removeEventListener("pointerdown", d); c.removeEventListener("pointermove", m); c.removeEventListener("pointerup", u); };
  }, [mode]);

  const clear = () => { const c = canvas.current; if (c) { c.getContext("2d")!.clearRect(0, 0, c.width, c.height); setDrawn(false); } };
  const ready = name.trim().length > 1 && title.trim() && consent && agree && (mode === "typed" || drawn);

  async function sendCode() {
    setBusy(true); setErr("");
    const r = await fetch(`/api/sign/${token}/code`, { method: "POST" });
    setBusy(false);
    if (r.ok) setCodeSent(true); else setErr((await r.json()).error || "Couldn't send the code.");
  }
  async function sign() {
    setBusy(true); setErr("");
    const sigData = mode === "drawn" ? canvas.current!.toDataURL("image/png") : name.trim();
    const r = await fetch(`/api/sign/${token}/complete`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, title, code, consent, agree, sigType: mode, sigData }),
    });
    const j = await r.json();
    if (!r.ok) { setBusy(false); setErr(j.error || "Something went wrong."); return; }
    window.location.href = j.next;
  }

  return (
    <div className="card rule stack" id="sign">
      <div><div className="eyebrow">Sign for {company}</div><h2 style={{ marginTop: 6 }}>Sign the agreement</h2></div>
      <div className="grid g2">
        <div><label className="f">Your full legal name</label><input className="i" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div><label className="f">Your title</label><input className="i" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="CEO" /></div>
      </div>
      <div>
        <div className="row between" style={{ marginBottom: 8 }}>
          <label className="f" style={{ margin: 0 }}>Signature</label>
          <div className="seg">
            <label><input type="radio" checked={mode === "typed"} onChange={() => setMode("typed")} /><span>Type</span></label>
            <label><input type="radio" checked={mode === "drawn"} onChange={() => setMode("drawn")} /><span>Draw</span></label>
          </div>
        </div>
        {mode === "typed" ? <div className="typed-sig">{name}</div> : (
          <div><canvas ref={canvas} className="sigpad" /><button type="button" className="linkbtn small" onClick={clear}>Clear</button></div>
        )}
      </div>
      <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>I agree to use electronic records and signatures for this agreement, and I understand my electronic signature is legally binding, just like a handwritten one. I can download a copy of the signed agreement after signing.</span></label>
      <label className="check"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        <span>I've read the agreement above, and I'm authorized to sign it on behalf of {company}.</span></label>

      {!codeSent ? (
        <div className="stack">
          <p className="small muted" style={{ margin: 0 }}>To confirm it's you, we'll email a 6-digit code to {maskedEmail}.</p>
          <div><button className="btn" disabled={!ready || busy} onClick={sendCode}>{busy ? "Sending..." : "Email me a code"}</button></div>
        </div>
      ) : (
        <div className="stack">
          <div className="notice small">We sent a code to {maskedEmail}. It's good for 10 minutes. <button className="linkbtn" onClick={sendCode} disabled={busy}>Send a new one</button></div>
          <div className="row" style={{ alignItems: "flex-end" }}>
            <div style={{ width: 180 }}><label className="f">6-digit code</label><input className="i num" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} style={{ fontSize: 20, letterSpacing: "0.2em" }} /></div>
            <button className="btn" disabled={!ready || code.length !== 6 || busy} onClick={sign}>{busy ? "Signing..." : "Sign agreement"}</button>
          </div>
        </div>
      )}
      {err ? <div className="err">{err}</div> : null}
    </div>
  );
}
