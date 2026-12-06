# Card marks on /give

The accepted card networks' own marks, self-hosted because the site's security policy allows
images only from the site itself (src/middleware.ts).

- Source: https://github.com/aaronfagan/svg-credit-card-payment-icons, commit
  `6dd023ae32415ed7b01bf809f15a25613a52098c` (fetched 2026-12-06 as plain files; nothing from
  the package was run).
- Licence: Apache License 2.0 (the `LICENSE` file beside these files is the repository's own).
  The networks' trademarks and marks remain their owners'; they are shown only to say which
  cards this page accepts.
- Files: `visa`, `mastercard`, `discover`, `diners`, `jcb`, `unionpay` are the set's `logo/`
  marks (the mark on a transparent ground, drawn on a white plate by `.vf-give-brand` in
  `src/app/globals.css`); `amex` is the set's `flat/` file, American Express's own blue box.
  Each was rendered and looked at before it was committed; none is edited.
- The row is drawn by `GiveForm.tsx` (`CARD_BRANDS`) and has one accessible name, the
  `give.card.brands` word in all 12 languages (`src/lib/i18n/dictionaries/give.ts`).
- Accepted networks match what Stripe takes for this account with no brand filter
  (`src/lib/give/elements-options.ts`): Visa, Mastercard, American Express, Discover, Diners
  Club, JCB and UnionPay.
