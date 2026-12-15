# Client portal go-live checklist

**Who does what:** 🟢 Claude can do it · 🟠 Jamie has to do it (an account, a signature, or a secret key) · 🔵 we do it together

Rough timeline: about 2 to 3 hours of hands-on time, spread over 1 to 2 weeks. Most of the wait is Stripe verifying the business and DNS records settling. The 30-day surcharge notice only holds up the card fee. It does not hold up launch.

---

## Phase 0: Code fixes (done)
- [x] 🟢 Live site refuses login until a real admin password (12+ characters) is set
- [x] 🟢 Live site refuses to start sessions without a session secret (16+ characters)
- [x] 🟢 Simulated "demo" payments are off on the live site, even before Stripe is connected
- [x] 🟢 Daily reminder job only runs with its secret set
- [x] 🟢 Credit card fee now defaults to 0%, and the contract, emails and pay page read correctly at 0%
- [x] 🟢 Wrong password attempts are slowed down
- [x] 🟢 Dashboard dates now use Pacific time (Dec 14 no longer shows as Dec 15)
- [x] 🟢 Retested the full flow in demo mode and in live mode

## Phase 1: Start now (these take the longest)
1. 🟠 **Attorney review of the contract template.** It lives in `src/lib/contract.ts`. Claude can export it as a clean Word or PDF file for your attorney.
2. 🟠 **Open the Stripe account** under Canon Collective LLC with your EIN and business bank account. Verification can take a few days.
3. 🟠 **In Stripe, turn on Cards and ACH Direct Debit** (Settings > Payment methods).
4. 🟠 **Surcharge notice (optional, only for the 3% credit card fee).** File the merchant surcharge notice with Visa (and Mastercard) at least 30 days before charging the fee. Stripe support can help. A few states restrict surcharges, so confirm with your attorney for where your clients are. Until then, leave `CARD_FEE_PERCENT=0`.

## Phase 2: Email
5. 🟠 **Create a Resend account** (resend.com).
6. 🔵 **Add the sending domain** `send.mindthedtcgap.com` in Resend. Claude will walk you through adding the DNS records wherever mindthedtcgap.com's DNS is managed. You make the change.
7. 🟠 **Create a Resend API key.** Paste it straight into Vercel in step 12, not into chat.

## Phase 3: Code and hosting
8. 🟢 **Create a private GitHub repo and push the code.** It goes under your account (MTDTCG), and Claude needs your go-ahead first.
9. 🟠 **Create or confirm your Vercel account** and connect it to GitHub. Note: Vercel's free Hobby plan is for non-commercial use, so plan on the Pro plan (about $20 a month) for a business tool.
10. 🔵 **Import the repo into Vercel.** Claude can do this through the Vercel connector once you approve.
11. 🟠 **Add the Neon Postgres database** in the Vercel project (Storage > Create > Neon). The free tier is enough. This click needs you, because it accepts Neon's terms.
12. 🔵 **Add the environment variables.** Claude generates the random secrets and sets the non-secret settings. You paste in the Stripe and Resend keys yourself:
    - 🟢 `APP_URL`, `SESSION_SECRET`, `CRON_SECRET`, the business details, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `NOTIFY_EMAIL`, and `CARD_FEE_PERCENT=0`
    - 🟠 `ADMIN_PASSWORD` (choose your own, 12+ characters), `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` and `RESEND_API_KEY`
    - Use Stripe **test** keys first.
13. 🟢 **Deploy** and confirm the site loads and you can log in.
14. 🔵 **Custom domain** `billing.mindthedtcgap.com`. Claude adds it in Vercel, and you add one DNS record at your DNS provider.
15. 🟠 **Stripe webhook.** In Stripe (Developers > Webhooks), add `https://billing.mindthedtcgap.com/api/stripe/webhook` with these 5 events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `payment_intent.succeeded`, `payment_intent.payment_failed`. Paste the signing secret into Vercel as `STRIPE_WEBHOOK_SECRET`. Claude then redeploys 🟢.

## Phase 4: Testing (Stripe test mode)
16. 🔵 **Run the full flow with yourself as the client.** Use a second email address you can check. Confirm:
    - The signing email arrives (check spam) and the code works
    - The signed PDF arrives in both inboxes
    - The first invoice email arrives
17. 🔵 **Test the payments:**
    - A test credit card and a test debit card (confirm the fee line once the fee is on)
    - A test ACH payment. Confirm the invoice moves to "ACH in transit" and then to "Paid"
    - A failed test card. Confirm you get the "payment failed" email
18. 🟢 **Check the daily job.** Hit "Run reminders now" and confirm scheduled invoices and overdue reminders behave.

## Phase 5: Go live
19. 🟠 **Swap in the Stripe live keys** (secret key, publishable key and a live-mode webhook secret). Claude redeploys 🟢.
20. 🟠 **Run a real $1 payment end to end,** then refund it in Stripe.
21. 🟠 **Send your first real agreement.**
22. 🟠 **Turn on the card fee** (`CARD_FEE_PERCENT=3`), but only once the surcharge notice from step 4 has cleared 30 days.

## Later (nice to have, not blocking)
- 🟢 Upgrade to Next.js 16 to clear a security advisory in a styling tool it uses. The risk is low, because it only touches the app's own stylesheets.
- 🟢 Number scheduled invoices by the year they're issued (today a January 2027 invoice reads "2026")
- 🟢 A stronger login lockout, or a passkey or Google sign-in
- 🟠 Turn on database backups in Neon
