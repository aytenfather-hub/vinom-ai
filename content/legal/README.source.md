# VINOM Legal Pack — implementation notes

Files: 01_terms.md, 02_acceptable_use.md, 03_privacy.md, 04_cookies.md (English = governing version).

## Placeholders to fill (do NOT invent values; ask the owner if unknown)
- [[LAST_UPDATED]] → the publish date.
- [[SUPPORT_EMAIL]], [[PRIVACY_EMAIL]], [[ABUSE_EMAIL]], [[LEGAL_EMAIL]] → working mailboxes on vinomai.com (can be one mailbox). Do not touch DNS/Hostinger Mail; tell the owner if none exist.
- [[CONFIRM ...]] → check against the real product (credit expiry/rollover, free-plan commercial use and watermark, adult content = not allowed, provider list, analytics tool). Remove the bracket after confirming.
- [[ICO_LINE]] → keep hidden until the owner confirms the ICO registration is active.
- Cookie table → replace with the real cookies/storage keys found by auditing the site.

## Product changes the texts promise (must exist before go-live)
1. Checkout: unticked checkbox, required: "I want immediate access and I understand I lose my 14-day right to cancel once I start using my credits." Store consent + timestamp per order; repeat it in the order email.
2. Pre-purchase box for subscriptions: price, billing period, auto-renewal, next renewal date, how to cancel.
3. Cancel subscription from Account → Billing in ≤ the number of steps used to subscribe. Renewal reminder email for yearly plans and before any trial converts.
4. Failed generation → credits auto-returned (server side).
5. Credit cost shown before confirming each generation.
6. Order records + credit notes in the account (no tax line from us; Stripe, as merchant of record, issues the official receipt and handles tax).
7. "Report" button on content + abuse mailbox; human review/appeal path.
8. Account → Settings: download my data, delete my account.
9. Cookie banner: "Accept all" / "Reject all" equal size and colour + "Manage"; nothing optional pre-ticked; no optional cookies before choice; "Cookie settings" link in footer; consent logged 6 months.
10. AI disclosure: C2PA/metadata or visible "AI" label on outputs where available; don't strip provider watermarks.
11. Legal pages: /legal/terms, /legal/acceptable-use, /legal/privacy, /legal/cookies, AR + EN, linked in footer and on signup ("By signing up you agree to the Terms and Privacy Policy") and at checkout.

## Lawyer review flags (mark these in the report)
- Terms 5.4 credit expiry; 7 cancellation flow; 8 refund policy; 9.1 assignment of output rights; 16.3 liability cap £100 / 12 months; 17 indemnity; 20 governing law for EU consumers.
- Privacy: provider list and transfer mechanism per provider; retention periods.
- Online Safety Act: if users can share/publish outputs to other users (public gallery/feed), the service may be a user-to-user service → written illegal-content risk assessment + reporting/complaints duties.
- EU AI Act Art. 50 marking of synthetic content for EU users.
