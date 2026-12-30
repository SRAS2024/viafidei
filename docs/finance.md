# Finances (the admin console)

https://etviafidei.com/admin/finance: donations, refunds, card disputes, deposits, reports and the
finance audit log. For Admins and the Super Admin; a Support Admin sees none of it
(`finance.read`, `finance.refund`, `finance.report` in `src/lib/admin/permissions.ts`).

## Where the figures come from

- **The site's own records** (`Donation`, `DonationRefund`, kept true to Stripe every ten minutes by
  `src/lib/give/reconcile.ts`): the lists, every sum, the files. Sums are made in one place,
  `src/lib/finance/totals.ts`, and the Dashboard uses it too.
- **Stripe, as a page is drawn** (`src/lib/finance/stripe-live.ts`): the balance, the deposits, the
  disputes' deadlines, and who a donor is, because the site keeps no name, email address or card
  number. A page waits six seconds at most and then says "Stripe did not answer" and shows the rest.
  Nothing read this way is stored or logged.

Amounts are whole cents, written by placing the point between digits (`money.ts`), never divided.
Days, months and years are Eastern (`periods.ts`), and so are the times on these pages.

Net = charged − Stripe's fee − refunded − held or lost in disputes. Stripe's fee is known some
minutes after a donation; until then the pages say how many are missing. Two things Stripe takes are
not in it, because Stripe bills them apart from the donation: 7¢ of fraud screening for each payment
tried, and the fee for a dispute.

A donor is searched for by name, email address or receipt number by reading the newest 500 payments
at Stripe (of the chosen dates), because Stripe cannot be asked for a name. An exact email address
also matches the digest kept with the donation, and a pasted id (`pi_`, `ch_`, `re_`, or the
donation's own) needs no Stripe at all.

## Refunds

Only for mistakes and fraud (the donation agreement). `src/lib/finance/refund.ts`:

1. **Email me a code**: six digits to the admin's own address, for that donation, in that sign-in.
   Ten minutes, five tries, one refund; five codes in 15 minutes (`refund-code.ts`, `RefundCode`).
2. **Refund**: the reason, all or part, the code, and a confirmation. Not completed, disputed and
   fully refunded donations are refused, and so is more than what remains.

Never twice. A refund's one key is the id of the code that confirmed it. In one transaction, with
the donation's row locked, the code is used up and the refund and its audit row are stored; only
then is Stripe asked, with that key as `Idempotency-Key: viafidei-refund:<key>` and in the refund's
metadata. The button pressed twice is the same code, so the same refund. With no final answer (none
in 15 seconds, a 5xx, 409 or 429, or a reply that cannot be read) the same request goes once more; if
there is still none, the refund stays "waiting", the page says the outcome is not known yet, and
offers **Check the refund again**. That looks for the key among the donation's refunds at Stripe
(which forgets idempotency keys after a day) and sends the same refund again only when it is not
there. The ten-minute check settles it too, if Stripe has it. One waiting refund a donation, by a
partial unique index.

A refund made in the Stripe Dashboard shows up within ten minutes, marked as made in Stripe. A
refund for fraud also puts the card on Stripe's block list. Stripe keeps its fee on every refund.

## Card disputes, deposits, reports

- Disputes are answered in Stripe; the pages say by when and link there.
- A deposit's contents come from Stripe's balance transactions. Stripe does not say what is in a
  deposit somebody started by hand.
- Files (`/api/admin/finance/donations/csv`, `/api/admin/finance/reports/csv`) hold no donor's name
  or address. A cell that would start a formula in a spreadsheet is kept as text (`csv.ts`).

## The audit log

`FinanceAuditEvent`: codes sent and refused, refunds asked for and what became of them, files
downloaded, and what the ten-minute check settled by itself. Rows are only added: a database trigger
refuses a change, and a deletion before seven years; `pruneOldGiftRecords` deletes them after that,
with the donations. What cannot be written there does not happen.

## Tables

Migration `0204_finance_desk`: `RefundCode`, `FinanceAuditEvent`, `DonationRefund.requestedBy` and
the index that allows one waiting refund. Until 2026-12-29 the Averentium Console read and refunded
donations over a signed address, `/api/averentium/*`; it is gone, `ConsoleRequestNonce` is unused,
and `VIAFIDEI_CONSOLE_SECRET` can be deleted on Railway.
