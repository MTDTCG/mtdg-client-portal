"use client";
import { useMemo, useState } from "react";
import { loadStripe } from "@stripe/stripe-js/pure";
import type { Stripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";

const money = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
type Quote = { funding: string; fee: number; total: number; ctoken: string };

function Breakdown({ subtotal, q, feePct }: { subtotal: number; q: { funding: string; fee: number; total: number }; feePct: number }) {
  return (
    <div style={{ margin: "14px 0" }}>
      <div className="feeline"><span>Invoice</span><span className="num">{money(subtotal)}</span></div>
      <div className="feeline"><span>{q.fee ? `Credit card processing fee (${feePct}%)` : `${q.funding === "debit" ? "Debit" : q.funding === "prepaid" ? "Prepaid" : "Card"} card, no fee`}</span><span className="num">{money(q.fee)}</span></div>
      <div className="feeline total"><span>You pay</span><span className="num">{money(q.total)}</span></div>
    </div>
  );
}

function CardForm({ token, subtotal, feePct }: { token: string; subtotal: number; feePct: number }) {
  const stripe = useStripe(); const elements = useElements();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");

  async function review() {
    if (!stripe || !elements) return;
    setBusy(true); setErr("");
    const { error: se } = await elements.submit();
    if (se) { setBusy(false); setErr(se.message || ""); return; }
    const { error, confirmationToken } = await stripe.createConfirmationToken({ elements });
    if (error) { setBusy(false); setErr(error.message || ""); return; }
    const r = await fetch(`/api/pay/${token}/quote`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ctoken: confirmationToken.id }) });
    const j = await r.json(); setBusy(false);
    if (!r.ok) { setErr(j.error); return; }
    elements.update({ amount: j.total });
    setQuote({ ...j, ctoken: confirmationToken.id });
  }
  async function pay() {
    if (!stripe || !quote) return;
    setBusy(true); setErr("");
    const r = await fetch(`/api/pay/${token}/card`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ctoken: quote.ctoken, total: quote.total }) });
    const j = await r.json();
    if (!r.ok) { setBusy(false); setErr(j.error); if (j.requote) setQuote(null); return; }
    if (j.status === "requires_action") {
      const { error } = await stripe.handleNextAction({ clientSecret: j.clientSecret });
      if (error) { setBusy(false); setErr(error.message || "Your bank didn't approve the payment."); return; }
    }
    window.location.reload();
  }

  return (
    <div>
      <div style={{ display: quote ? "none" : "block" }}><PaymentElement options={{ layout: "tabs", wallets: { applePay: "never", googlePay: "never" } }} /></div>
      {quote ? (
        <>
          <Breakdown subtotal={subtotal} q={quote} feePct={feePct} />
          <div className="row"><button className="btn" disabled={busy} onClick={pay}>{busy ? "Processing..." : `Pay ${money(quote.total)}`}</button>
            <button className="linkbtn small" onClick={() => setQuote(null)}>Use a different card</button></div>
        </>
      ) : (
        <div style={{ marginTop: 14 }}><button className="btn" disabled={busy || !stripe} onClick={review}>{busy ? "Checking card..." : "Review total"}</button></div>
      )}
      {err ? <div className="err" style={{ marginTop: 10 }}>{err}</div> : null}
    </div>
  );
}

function DemoCard({ token, subtotal, feePct }: { token: string; subtotal: number; feePct: number }) {
  const [funding, setFunding] = useState("credit");
  const [reviewed, setReviewed] = useState(false);
  const fee = funding === "credit" ? Math.round(subtotal * feePct / 100) : 0;
  async function pay() { await fetch(`/api/pay/${token}/demo`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ method: "card", funding }) }); window.location.reload(); }
  return (
    <div>
      {!reviewed ? (
        <>
          <label className="f">Demo: pretend the card is a</label>
          <div className="seg" style={{ marginBottom: 14 }}>
            {["credit", "debit"].map((f) => <label key={f}><input type="radio" checked={funding === f} onChange={() => setFunding(f)} /><span>{f} card</span></label>)}
          </div>
          <div><button className="btn" onClick={() => setReviewed(true)}>Review total</button></div>
        </>
      ) : (
        <>
          <Breakdown subtotal={subtotal} q={{ funding, fee, total: subtotal + fee }} feePct={feePct} />
          <div className="row"><button className="btn" onClick={pay}>Pay {money(subtotal + fee)}</button><button className="linkbtn small" onClick={() => setReviewed(false)}>Back</button></div>
        </>
      )}
    </div>
  );
}

export default function PayClient({ token, subtotal, feePct, stripeKey, demo, achReturn }: {
  token: string; subtotal: number; feePct: number; stripeKey: string; demo: boolean; achReturn?: string;
}) {
  const [pick, setPick] = useState<"ach" | "card" | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const stripePromise = useMemo<Promise<Stripe | null> | null>(() => (!demo && stripeKey ? loadStripe(stripeKey) : null), [demo, stripeKey]);

  async function ach() {
    setBusy(true); setErr("");
    if (demo) { await fetch(`/api/pay/${token}/demo`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ method: "ach" }) }); window.location.reload(); return; }
    const r = await fetch(`/api/pay/${token}/ach`, { method: "POST" });
    const j = await r.json();
    if (!r.ok) { setBusy(false); setErr(j.error); return; }
    window.location.href = j.url;
  }

  return (
    <div className="stack">
      {demo ? <div className="notice demo small"><strong>Demo mode:</strong> Stripe isn't connected yet, so no real money moves. The buttons simulate what happens.</div> : null}
      {achReturn === "cancel" ? <div className="notice small">No problem, nothing was charged. Pick a way to pay whenever you're ready.</div> : null}
      <div className="eyebrow dark">How would you like to pay?</div>
      <div className={`payopt ${pick === "ach" ? "pick" : ""}`}>
        <div className="row between">
          <div><h3>Bank transfer (ACH)</h3><div className="small muted" style={{ marginTop: 4 }}>No fee. Connect your bank securely through Stripe. Clears in about 4 business days.</div></div>
          <span className="pill paid">Recommended</span>
        </div>
        <div style={{ marginTop: 14 }}><button className="btn" disabled={busy} onClick={() => { setPick("ach"); ach(); }}>{busy && pick === "ach" ? "Opening..." : `Pay ${money(subtotal)} by bank`}</button></div>
      </div>
      <div className={`payopt ${pick === "card" ? "pick" : ""}`}>
        <div className="row between">
          <div><h3>Card</h3><div className="small muted" style={{ marginTop: 4 }}>{feePct ? `Credit cards add a ${feePct}% processing fee. Debit cards have no fee. You'll see the exact total before you pay.` : "No fee for cards."}</div></div>
          {pick !== "card" ? <button className="btn ghost sm" onClick={() => setPick("card")}>Pay by card</button> : null}
        </div>
        {pick === "card" ? (
          <div style={{ marginTop: 16 }}>
            {demo ? <DemoCard token={token} subtotal={subtotal} feePct={feePct} /> : stripePromise ? (
              <Elements stripe={stripePromise} options={{
                mode: "payment", amount: subtotal, currency: "usd", allowedPaymentMethodTypes: ["card"],
                appearance: { theme: "stripe", variables: { colorPrimary: "#1D2E52", colorText: "#1A2640", fontFamily: "DM Sans, system-ui, sans-serif", borderRadius: "8px" } },
              }}><CardForm token={token} subtotal={subtotal} feePct={feePct} /></Elements>
            ) : <div className="err">Card payments aren't set up yet.</div>}
          </div>
        ) : null}
      </div>
      {err ? <div className="err">{err}</div> : null}
    </div>
  );
}
