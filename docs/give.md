# Gifts on /give

Via Fidei takes one-time gifts on https://etviafidei.com/give into the separate **"Via Fidei"**
Stripe account (acct_1Ugx0bGwJl4vCVuJ; owner, 2026-11-28 "Separate deposits"; public name and
statement descriptor "VIA FIDEI", Radar for Fraud Teams on), through its own server (owner, 2026-11-28: "just a donation page where people can give
any donation"). Help is not involved, and Averentium LLC's own Stripe account
(acct_1UIvZZ9CzTLaGQD4) is Help's: never use its keys here. Nothing about giving appears in the apps.

## The page

- `src/app/give/page.tsx` + `GiveForm.tsx`, 12 languages (`src/lib/i18n/dictionaries/give.ts`).
- The owner's message word for word; quick amounts $10, $25 (chosen), $50, $100 and "Other amount"
  (US$1 to US$10,000, `src/lib/give/config.ts`).
- Above it, while the fee is on, the owner's notice "Card processing fees are automatically added to
  your gift so Via Fidei receives the full amount." with a **Remove** button (described by the
  notice; it unchecks the fee and moves the focus to the fee line, and the new total is announced).
  The fee stays removable: a mandatory card fee would be a surcharge (not allowed on debit cards or
  in several states).
- The card-fee line is a checkbox that starts checked: "Add $1.13 so Via Fidei receives your full
  $25.00" ("Add the card fee so Via Fidei receives your full gift" while a typed amount is
  unfinished, so it never names an amount the donor did not choose). It covers every fee Stripe
  takes for a gift (owner, 2026-11-28: "All fees should be included in a given donation"): the
  standard US card price, 2.9% + 30¢, plus Radar for Fraud Teams' 7¢ per screened transaction
  (`CARD_FEE` in `src/lib/give/config.ts`, worked in `src/lib/give/fee.ts`): the smallest total
  that leaves the whole gift after both ($1 → $1.41, $10 → $10.68, $25 → $26.13, $100 → $103.37).
  The total is a polite live region; the wallet sheet is always given the total on the page
  (`elements.update({ amount })`), so the choice is made before any sheet opens.
- Stripe Express Checkout Element (Apple Pay button type `support`, Google Pay `plain`; Link,
  PayPal, Amazon Pay, Klarna `never`) above the Payment Element for cards (Apple Pay, Google Pay
  and Link `never` there, `paymentMethodOrder: ['card']`). Both in deferred mode,
  `paymentMethodTypes: ['card']`, `paymentMethodCreation: 'manual'`. All of it lives in
  `src/lib/give/elements-options.ts`. Cards only is decided in code, not in the Stripe account:
  the Via Fidei account turns Link (and the Link-powered "Bank ($5 back)" and Klarna tabs) on by
  default, and the live page showed them until 2026-11-28. The page also refuses to send any
  PaymentMethod whose type is not `card` (the server refuses it as `not_a_card` anyway).
- Optional email for Stripe's receipt (`receipt_email`); only a keyed digest is kept.
- Under the card: "Via Fidei is provided by Averentium LLC. Gifts are not tax-deductible." and the
  Stripe security line.
- Errors are one generic sentence per outcome (declined, retry, rate, paused, unavailable,
  offline), never Stripe's message or decline code.
- `/give/thank-you?gift=<id>` asks Stripe for that gift's own PaymentIntent server-side and says
  thank you (succeeded), "being processed", or "could not be confirmed". Its heading takes the focus.

## The server

1. The page turns the card or wallet into a PaymentMethod (`stripe.createPaymentMethod`) and posts
   `POST /api/give/intent` JSON `{giftCents, coverFee, email?, paymentMethod, radarSession?,
formToken, formProof, website}`.
2. `src/lib/give/intent.ts`: guard (below), `GET /v1/payment_methods/:id` (must be a card; its
   fingerprint is checked against the card block), a `Donation` row, then **one** call that creates
   and confirms the PaymentIntent:
   `amount` (the server's total), `currency=usd`, `payment_method_types[]=card`,
   `confirmation_method=manual`, `payment_method`, `confirm=true`, `use_stripe_sdk=true`,
   `description="Gift to Via Fidei"`, `receipt_email` (no `statement_descriptor_suffix`: the
   account's own descriptor is already "VIA FIDEI"),
   `radar_options[session]`, `payment_method_options[card][request_three_d_secure]=automatic`,
   metadata `{product:'viafidei', kind:'donation', giftCents, feeCents, coverFee, locale,
donationId}`, Idempotency-Key `viafidei-give:<donationId>`.
3. Answers: succeeded / processing (to the thank-you page), requires_action (the client secret, only
   then; the page runs `stripe.handleNextAction` and posts `POST /api/give/confirm {donationId}`;
   the server then confirms with `POST /v1/payment_intents/:id/confirm`, Idempotency-Key
   `viafidei-give-confirm:<pi>`), or declined. Because of `confirmation_method=manual` only the
   server's key can confirm, so a client secret handed out for 3-D Secure can never attach and try
   another card. A failed attempt's PaymentIntent is cancelled at once; the row gets `reconciledAt`
   only once Stripe confirms the cancel, so an unconfirmed cancel is retried (timer and page). A
   second 3-D Secure step after the server's confirm is cancelled, not offered.
4. No webhook. `src/lib/give/reconcile.ts` runs every 10 minutes from the web server
   (`src/instrumentation.ts`): open gifts by their PaymentIntent (or by `donationId` metadata
   through the Search API after a timeout), PaymentIntents tagged `product:'viafidei'` of the last
   3 days, charges of the last 3 days (Stripe fee and net from the balance transaction, failed
   attempts for the guard), refunds and disputes of the last 7 days (a Dashboard refund shows up
   too). Any gift PaymentIntent seen in `requires_payment_method` is cancelled at once, whatever its
   age, and a 3-D Secure step left 30 minutes too; failed rows with no `reconciledAt` are retried.
   A list or search Stripe refuses (a restricted key missing a permission: 403) is logged as
   `give.reconcile.stripe_list_failed {path, status}`.

Tables (migration `0181_donations`): `Donation`, `DonationRefund`, `GiftRiskEvent`
(`ConsoleRequestNonce` is unused since 0204). Never a card number, an address or an email: Stripe's ids, amounts,
statuses, the method and brand, and HMAC digests (HKDF "give-risk" key from SESSION_SECRET).

## Card-testing protection

| Layer        | Rule                                                                                                                                                                                                                                                                                                                                                                                                          | Where                       |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| Page         | signed form-time note (2 s min, 24 h max, one gift per note), page-script proof, trap field                                                                                                                                                                                                                                                                                                                   | `form-guard.ts`             |
| Origin       | only this site's pages may post (`/api/give/` in the CSRF list)                                                                                                                                                                                                                                                                                                                                               | `member-origin.ts`          |
| Per source   | IP as Railway's edge saw it (`getEdgeClientIp`: rightmost public X-Forwarded-For hop, else X-Real-IP; never the leftmost entry, which a proxy that appends would leave client-written (Railway's edge today replaces the header, so both agree); IPv6 as /64), email (plus-tags, Gmail dots folded), device (vf_dev_id cookie, else UA on the /24): 5 an hour, 10 a day; the /24 or /48: 20 an hour, 60 a day | `risk.ts`                   |
| Site ceiling | 200 gifts started an hour, counted from `Donation`; over it or unreadable → every gift refused ("paused"), ADMIN_EMAIL emailed once a day                                                                                                                                                                                                                                                                     | `risk.ts`, `alerts.ts`      |
| Velocity     | 3 failed payments in 24 h from one IP, email or card fingerprint → blocked 24 h (a block row is written at the third)                                                                                                                                                                                                                                                                                         | `risk.ts`                   |
| Card         | the card's fingerprint is checked before any charge                                                                                                                                                                                                                                                                                                                                                           | `intent.ts`                 |
| Small bursts | more than 3 gifts under US$5 a day from one IP, email or device → refused                                                                                                                                                                                                                                                                                                                                     | `risk.ts`                   |
| Minimum      | US$1                                                                                                                                                                                                                                                                                                                                                                                                          | `config.ts`                 |
| Generic      | no decline code, message or rule name ever reaches the page                                                                                                                                                                                                                                                                                                                                                   | routes                      |
| Flag         | a success from a source or card with failures today is `riskFlag` (console)                                                                                                                                                                                                                                                                                                                                   | `intent.ts`                 |
| Alerts       | ≥10 failed gifts in an hour, or the ceiling → one email a day per kind                                                                                                                                                                                                                                                                                                                                        | `alerts.ts`                 |
| Secret       | `confirmation_method=manual`: a 3-D Secure client secret can never confirm another card; failed PaymentIntents cancelled (retried until Stripe confirms)                                                                                                                                                                                                                                                      | `intent.ts`, `reconcile.ts` |
| 3-D Secure   | whenever the bank asks; Radar session from Stripe.js                                                                                                                                                                                                                                                                                                                                                          | `intent.ts`                 |

### Radar rules the owner can add (Stripe Dashboard → Radar → Rules; custom rules need Radar for Fraud Teams)

Claude did not change Stripe. The editor checks each rule when it is saved; `::product::` reads the
payment's `product` metadata, which every gift carries as `viafidei`.
The "Request 3D Secure if … < 5" rule is safe only because gifts use `confirmation_method=manual`
(a handed-out client secret cannot try another card); keep that if the rule is added.

```
Block if ::product:: = 'viafidei' and :declined_charges_per_ip_address_hourly: >= 3
Block if ::product:: = 'viafidei' and :declined_charges_per_card_number_daily: >= 3
Block if ::product:: = 'viafidei' and :card_count_for_ip_address_daily: >= 3
Block if ::product:: = 'viafidei' and :card_count_for_email_daily: >= 3
Block if ::product:: = 'viafidei' and :amount_in_usd: < 5 and :total_charges_per_ip_address_daily: >= 3
Request 3D Secure if ::product:: = 'viafidei' and :amount_in_usd: < 5
Review if ::product:: = 'viafidei' and :risk_level: = 'elevated'
```

## Security headers

`src/middleware.ts`: only `/give` and `/give/thank-you` get `script-src … https://js.stripe.com
https://*.js.stripe.com`, `frame-src https://js.stripe.com https://*.js.stripe.com
https://hooks.stripe.com`, `connect-src 'self' https://api.stripe.com https://m.stripe.network
https://r.stripe.com` and `Permissions-Policy: … payment=(self "https://js.stripe.com")`. The nonce
CSP stays; every other page, admin pages included, is unchanged (`payment=()`).
A document keeps the policy it was loaded with, so `/give` must always be loaded afresh: reached
by a move inside the site (a Next.js `<Link>` or `router.push`) from any other page, it keeps
that page's policy, the browser refuses Stripe.js, and the page used to say "Something went
wrong. Please reload the page and try again." with nothing wrong (2026-12-05: the footer's Give
link was a `<Link>`). Links to `/give` are plain `<a>` elements (`fullLoad` in
`src/lib/footer-links.ts`, the thank-you page), and the form reloads the page once if the
document was loaded at another page all the same (`src/lib/give/paths.ts`). The form says
"Something went wrong" only when no gift can be made: Stripe.js refused or unreachable, no
publishable key, or no card form; the Apple Pay / Google Pay buttons fail quietly (their group
stays hidden and the card form takes the gift).
`/.well-known/apple-developer-merchantid-domain-association` serves Stripe's published file (SHA-256
pinned in `tests/give/apple-pay-and-headers.test.ts`). `scripts/stripe-register-domain.mjs`
registers etviafidei.com and www.etviafidei.com as payment method domains.

## Links

- Footer "Give" → `/give` (a plain link that loads the page afresh, see above), hidden when the
  page was opened from the apps: an app opens web pages
  with `?app=1`; the middleware keeps the marker in the `vf_app` session cookie and passes
  `x-vf-app: 1` to the Footer.
- Every Via Fidei email (`src/lib/email/layout.ts`, all templates, HTML and text) ends with "Support
  our mission" → https://etviafidei.com/give in the email's language.

## The admin console

Donations are read, and refunded, at https://etviafidei.com/admin/finance (docs/finance.md).

## Environment (Railway service `viafidei`)

`STRIPE_SECRET_KEY` and `STRIPE_PUBLISHABLE_KEY` are **already set** (2026-11-28) to the Via Fidei
account's restricted key ("Via Fidei website (Railway viafidei)", One-time payments template) and
its pk_live: never replace them, and never with Averentium LLC's (Help's) keys. The code needs
these permissions on that restricted key: PaymentIntents read + write (create, confirm, cancel,
search), PaymentMethods read, Charges read, Refunds read + write, Disputes read; for Finances also
Balance, Payouts and Balance transactions read; and, only for `scripts/stripe-register-domain.mjs`,
Payment method domains write. Then the existing `ADMIN_EMAIL`, `RESEND_API_KEY` and `SESSION_SECRET`.
