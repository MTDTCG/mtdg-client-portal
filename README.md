# Mind the DTC Gap client portal

Contracts, e-signatures, invoices and payments in one place, branded in the Crisp Slate palette.

## What it does

1. **Agreements.** Pick a client and choose a monthly retainer (fee, term, start date) or a project (total fee, deposit, balance date). Write the scope and save. The contract fills in from the template, and the payment schedule builds itself.
2. **Signing.** The client gets a private link. They review the agreement, type or draw a signature, check the e-sign consent box, and confirm with a 6-digit code sent to their email. You countersign automatically when you send.
3. **Sealed record.** On signing, the portal creates a PDF with both signatures and a certificate page. The certificate has a SHA-256 fingerprint of the agreement text plus a full audit trail (timestamps, IP address, browser). Both of you get the PDF by email.
4. **Invoices.** The first invoice goes out the moment they sign. Later invoices send themselves on their scheduled dates. You can also create one-off invoices.
5. **Payment.** The client pays by bank transfer (ACH, no fee) or by card. Before they pay, the portal checks whether the card is credit or debit. Credit cards get a 3% fee shown as its own line, and debit and prepaid cards get no fee.
6. **Tracking.** The dashboard shows Overdue, Open, ACH in transit and Collected this month. You get an email whenever something is signed, a bank payment starts, a payment lands or a payment fails. Clients get reminder emails at 1, 7 and 14 days overdue.

## One-time setup (about 45 minutes)

### 1. Stripe (payments)
1. Create an account at stripe.com under **Canon Collective LLC**, using your EIN and business bank account.
2. Go to Settings > Payment methods. Turn on **Cards** and **ACH Direct Debit**.
3. Go to Developers > API keys. Copy the **Publishable key** and the **Secret key**.
4. Go to Developers > Webhooks > Add endpoint and enter `https://YOUR-PORTAL-URL/api/stripe/webhook`. Select these events:
   - `checkout.session.completed`
   - `checkout.session.async_payment_succeeded`
   - `checkout.session.async_payment_failed`
   - `payment_intent.succeeded`
   - `payment_intent.payment_failed`

   Copy the **Signing secret**.
5. **Surcharge notice:** Visa requires notice at least 30 days before you start surcharging credit cards. Ask Stripe support to register your surcharge, or leave `CARD_FEE_PERCENT=0` until it's done.

### 2. Resend (email)
1. Create an account at resend.com.
2. Go to Domains > Add domain. Use a sending subdomain such as `send.mindthedtcgap.com`, so your main inbox reputation stays clean.
3. Add the DNS records Resend shows you wherever mindthedtcgap.com's DNS is managed.
4. Create an API key.

### 3. Vercel (hosting) and database
1. Put this folder in a GitHub repo, then import it at vercel.com > Add New > Project.
2. In the project, go to Storage > Create > **Neon Postgres** (the free tier is plenty). This adds `DATABASE_URL` automatically.
3. Go to Settings > Environment Variables and add everything from `.env.example`.
4. Optional: Settings > Domains > add `billing.mindthedtcgap.com`.
5. Deploy. The daily reminder job is already scheduled in `vercel.json` (8am Pacific).

## Run it on your computer

```
npm install
ADMIN_PASSWORD=demo npm run dev
```

Open http://localhost:3000. With no Stripe or Resend keys, the portal runs in **demo mode**. Payments are simulated, and emails are held in the Email log instead of being sent.

## Safety settings on the live site
When the portal runs on the live site (not your computer), it refuses to cut corners:
- Login is refused until `ADMIN_PASSWORD` is set to at least 12 characters.
- Sessions won't start until `SESSION_SECRET` is set to at least 16 random characters.
- The daily reminder job only runs with `CRON_SECRET` set.
- Simulated "demo" payments are switched off, even if Stripe isn't connected yet.
- The credit card fee defaults to 0%. Set `CARD_FEE_PERCENT=3` only after your surcharge notice is registered.

## Before you rely on it
- Have your attorney read the contract template once. It's in `src/lib/contract.ts`.
- Do one real $1 test end to end in Stripe live mode before sending the first real client agreement.
