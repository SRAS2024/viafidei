# Via Fidei Agreement: how it is versioned, shown, accepted, translated and re-accepted

> **Built (agreement lane, branch claude/vf-agreement-2026-11-28).** Where the build differs from
> the plan below, the build is what runs:
>
> - Tables: `AgreementVersion` and `AgreementAcceptance` (migration 0187, append-only triggers in a
>   guarded block; an acceptance may only gain `accountDeletedAt`, and is deletable only 5 years
>   after it). `LegalOptOut` is not built yet (arbitration opt-outs arrive by email to the desk;
>   the desk keeps them until a structured hand-off is added). The age question (section 4) is
>   built on `/register` and `POST /api/v1/auth/register` (branch claude/vf-app-readiness-2026-12-05;
>   §4 below, "Age").
> - Apps (owner, 2026-12-04): `GET /api/v1/agreement` asked with the apps' `X-Client` header leaves
>   the key point about gifts out of `screen.keyPoints` (by its id `gifts`,
>   `src/lib/legal/key-points.ts`) and marks Part 3 `websiteOnly` with `websiteOnlyNote`; the apps
>   fold Part 3 closed under that note. The text and its hashes are unchanged (docs/api-v1.md §7.5).
> - Code: `src/lib/legal/agreement.ts` (version `2026-12-06`, effective `2026-12-06`,
>   non-material: sections 16 and 38 name the apps' exact path to delete an account; the first
>   published version, `2026-12-04`, was material; text from
>   `src/lib/legal/agreement-text.generated.ts`, generated from the Markdown by
>   `scripts/legal/build-agreement-text.mjs`; a test fails if they differ), `acceptance.ts`,
>   `markdown.ts` (parts/sections with anchors `terms-of-use`, `privacy-policy`, `giving`,
>   `section-N`, and before each section an alias named like its English heading, e.g.
>   `38-deleting-your-account`).
> - Re-acceptance (§6, built 2026-12-06): an acceptance counts while it is of the current
>   version, or of an earlier one with every version since non-material
>   (`versionsStillAccepted` in `acceptance.ts`). The earlier versions are those listed in
>   `AGREEMENT_EARLIER_VERSIONS` (agreement.ts; when the version moves, the replaced one goes
>   first there) and those with a stored English row; a version is material if either says so.
>   Each server start stores the current version's rows (`runStartupTasks`), as §2 says.
> - Website: `/agreement`, `/agreement/{version}`, `/privacy` (Part 2), footer link "Agreement",
>   both boxes on `/register` (recorded in the account's transaction), the acceptance screen
>   `/agreement/accept` after sign-in (Accept, Log out, Delete my account instead), member pages
>   under /profile (not Settings) send an unaccepted member there. Admin: `/admin/agreement`.
> - API: `GET /api/v1/agreement?locale=`, `POST /api/v1/agreement/accept` (not `/me/agreement`),
>   `agreement` on `/me`, login and register; register requires `agreement`; 403
>   `agreement_required` on `PATCH /me`, `PATCH /me/settings`, `PUT /me/favorites/…`,
>   `PUT /me/photo`, `POST /me/journal`, `PATCH /me/journal/{id}` and `PUT /me/readings/{date}`
>   (docs/api-v1.md §7.5). The website's own writes to saved items, the journal, goals,
>   milestones and the photo are refused the same way until it is accepted (`agreementWriteRefusal`
>   in `src/lib/legal/web-gate.ts`: 403 `agreement_required`, or a plain form sent to the screen),
>   and sign-in always passes through the screen.
> - Gates in §1 done in code: 1 (daily sweep in the web server, `src/lib/data/retention-timer.ts`),
>   2 (website rounding), 4 (`account.deletion.kept` in 12 languages), 8, 9 (robots.txt AI
>   crawlers). Still for the owner/orchestrator: 3 (optional), 5, 6, 7 (give lane), 10 (apps).

The text is `docs/legal/via-fidei-agreement.en.md` (English, governing). This file is the build
contract for the lanes that implement it (api part 3 for the tables and API, apps for the screens,
web for the site). Migration range for this work: 0187-0189 (CONVENTIONS.md). Help's equivalent,
which this follows, is `docs/legal/assent-process.md` and `web/src/lib/legal/*` in the Help repo.

## 1. Before the Agreement is published (privacy-truth gates)

Part 2 describes the system as it will be when these are done. Publish only after every item is
merged and live, or change the text first.

1. **Retention sweeps, scheduled daily** (the cleanup route `/api/internal/cleanup` has no caller in
   the repo; give it one: a Railway cron or the web server's own timer, like the support outbox timer):
   - `pruneOldErrorLogs(90)` (exists in `src/lib/data/error-log.ts`, never called);
   - `SecurityEvent` rows older than 365 days (no sweep exists; `BannedDevice.securityEventId` is
     `SetNull`, so blocks survive);
   - `RateLimitBucket` rows with `resetAt` in the past (exists, today only by 0.5% chance per request);
   - expired `Session`, `AppSession`, reset and verification tokens (exists for most; add AppSession);
   - `LegalAcceptance`/`LegalOptOut` rows whose account was deleted more than 5 years ago.
2. **Location rounding.** Web `ParishLocator` and both apps round latitude/longitude to 2 decimals
   before calling `/api/parishes/near` or `/api/v1/parishes/near` (and any region lookup), and the
   apps send no Authorization header on those public calls (section 31(l); store answers precondition 1).
3. **No raw address or typed email in error-log text.** The login brute-force summary in
   `src/app/api/auth/login/route.ts` writes the IP and the typed email into `ErrorLog.message`.
   Either hash them (preferred) or leave the 90-day sweep as the only limit (section 31(g) allows
   either; hashing is better data minimisation).
4. **`/account-deletion` and Settings wording** (api lane, `src/lib/i18n/dictionaries/account.ts`,
   key `account.deletion.kept`): today it says nothing is kept except a deletion record. Change it in
   all 12 languages to match section 38: agreement records, gift records, security records and logs
   until they expire, and backups until replaced.
5. **Backups.** Confirm Railway Postgres backup settings and set retention to 90 days or less
   (section 37). Off-platform copies (for example `~/Developer/via-fidei-backups/` from the November
   bot clean-up) are deleted when no longer needed, or kept under the same 90-day rule.
6. **Hosting facts.** Confirm the Railway service region is in the United States and the Resend
   sending region is us-east-1; sign Railway's and Resend's data processing agreements; record each
   provider's Data Privacy Framework status (section 43).
7. **Gift records** (give-support lane): store only the fields in section 31(i); no card brand or
   last four digits unless section 31(i) is changed first.
8. **Footer and pages:** footer shows "© {year} Averentium LLC" and links Agreement, Privacy, Sources,
   Support, Give. `/agreement` renders the whole Agreement; `/privacy` renders Part 2 (replace the
   current plain-language page); `/agreement/{version}` serves every published version permanently.
9. **robots.txt**: add a machine-readable text-and-data-mining reservation (for example disallow
   GPTBot, CCBot, Google-Extended, ClaudeBot, PerplexityBot, Applebot-Extended), matching section 11(f).
10. **Remote push, analytics and crash SDKs** stay out of the apps (store answers preconditions 2-4).

## 2. Versions and storage

- `LEGAL_AGREEMENT_VERSION`: an ISO date string, for example `2026-12-15`. The Markdown carries
  `{{VERSION}}` and `{{EFFECTIVE_DATE}}`; the build replaces both, and a unit test fails if either
  token survives in any served text or if the version in code and the served text differ.
- Canonical text: the English Markdown, normalised to Unicode NFC with LF line endings and no trailing
  spaces. `sha256` = SHA-256 of its UTF-8 bytes, lowercase hex. Every translation has its own hash.
- Migration 0187 `legal_agreement_versions` (`@idempotent-recoverable`):
  `LegalDocumentVersion { id, version, locale, title, body, sha256, effectiveAt, material Boolean,
changeSummary String?, englishSha256, createdAt }`, unique `(version, locale)`. Rows are
  insert-only: a trigger refuses UPDATE and DELETE (as Help's `legal_document_versions`).
- On server start, insert any missing version/locale rows from code; if a stored row at the current
  version has a different hash from the code, raise a critical admin alert and refuse acceptances of
  that version until the version moves (Help's rule: words never change without a new version).
- Migration 0188 `legal_acceptances`:
  `LegalAcceptance { id, userId String? (plain text, no FK, so it survives deletion),
giftReference String?, version, englishSha256, shownLocale, shownSha256, consents Json
({"agreement":true,"faith":true}), method ("web-signup"|"web-signin"|"app-signup"|"app-signin"|
"reaccept"|"gift"), platform ("web"|"ios"|"android"), appVersion String?, ipHmac String?,
documentsOpened Json? (which links were opened, with times), noticeShown String? (version of the
change summary shown), acceptedAt, accountDeletedAt DateTime? }`. Insert-only except
  `accountDeletedAt` (set by `deleteAccount`) and the 5-year purge.
- `LegalOptOut { id, kind ("arbitration"), userId?, emailHmac (HMAC-SHA256, purpose `legal-email`; the
address is never stored), version, receivedAt, firstAcceptedAt?, ticketRef?, recordedBy, createdAt,
accountDeletedAt? }` (migration 0188, built). Append-only by trigger except `accountDeletedAt`; purged
  5 years after the account is deleted (or after receipt with no account). An opt-out arrives by email
  to support@averentium.com and becomes an Averentium Console ticket; an admin records it from the
  ticket at /admin/agreement (form "Record opt-out"), which says whether it came within 30 days of the
  first acceptance, and confirms it to the member by email from the desk. A signed console action that
  records it without the Via Fidei admin page is a later step.
- `ipHmac` = HMAC-SHA256 of the client IP with an HKDF key of purpose `legal-ip` from
  `src/lib/security/keys.ts`. A plain SHA-256 of an IPv4 address can be reversed by trying all
  addresses; a keyed hash cannot without the key.
- Admin console: Agreement versions (read-only), acceptances per member (with the exact text by
  version), opt-outs; downloadable as JSON for a custodian of records.

## 3. Where it is shown

| Moment                             | Website                                                                                                                                                                                                                                                                          | Apps                                                                                                                                                                                                                                                                  |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Creating an account                | On `/register`, after the details and before "Create account": the agreement block below. The account is created and the acceptance recorded in one transaction.                                                                                                                 | Sign-up flow, after details, before the account is created: the Agreement screen. `POST /api/v1/auth/register` requires `agreement:{version, sha256, shownLocale, shownSha256, consents}` and refuses a stale version with `409 {error:{code:"agreement_outdated"}}`. |
| First sign-in on a platform        | If the member has no acceptance of the current version: a full-page Agreement screen right after sign-in.                                                                                                                                                                        | First sign-in in the app, whether or not the member accepted on the website: the Agreement screen once (owner's request: "the first time on the app"). Later sign-ins on that platform skip it while the version is current.                                          |
| Existing members (once, at launch) | Next sign-in, or next page view while signed in: the Agreement screen.                                                                                                                                                                                                           | Same.                                                                                                                                                                                                                                                                 |
| New material version               | Re-acceptance screen with "What changed" first.                                                                                                                                                                                                                                  | Same.                                                                                                                                                                                                                                                                 |
| Visitor giving                     | Sign-in-wrap line directly above the pay button: "By giving, you agree to the Via Fidei Agreement, including Part 3 (Giving) and the arbitration agreement in section 21." with a link. The acceptance is recorded against the gift (`giftReference` = Stripe PaymentIntent id). | Apps: no gifts, no Give screen and no link to /give (owner, 2026-11-28).                                                                                                                                                                                              |

Until a member accepts the current version, member API writes (`/api/v1/me/*` except DELETE and
`/me/agreement`, and the website's `/api/{profile,saved,journal,goals,milestones,settings}`) answer
`403 {error:{code:"agreement_required", version, url}}`. Public reading, signing out and **account
deletion always work** (Apple 5.1.1(v), Google account deletion, GDPR).

API (api part 3): `GET /api/v1/agreement?lang=` -> `{version, effectiveDate, sha256, locale, shownSha256,
title, body (Markdown), sections:[{id, number, heading}], material, changeSummary}`;
`POST /api/v1/me/agreement {version, sha256, shownLocale, shownSha256, consents, documentsOpened}` ->
`204`; `GET /api/v1/me` includes `agreement:{required:boolean, version, accepted:{version, at}|null}`.

## 4. The screen (clickwrap)

One screen, one button. English wording below; each locale shows its translation of these words plus
"The English text of the Agreement governs."

- Heading (level 1): "Via Fidei Agreement"
- Lead: "Please read and accept the Via Fidei Agreement to continue. It includes the Terms of Use,
  the Privacy Policy and the terms for giving."
- Key points (a list, the same five bullets as the top of the Agreement, shortened):
  - "Disputes are settled by individual arbitration, not in court, and class actions are waived.
    You can opt out within 30 days by emailing support@averentium.com (section 21)."
  - "Via Fidei is not an official Church publication. Confirm Mass times and parish details with
    your parish."
  - "Gifts go to Averentium LLC, are not tax-deductible, and are final except for errors or fraud."
  - "Your information is not sold and there is no advertising."
  - "Illegal use, such as hacking, bots, scraping or fraud, ends your access without warning."
- Link (button role on web, opens a full-text screen in the app, not an external browser):
  "Read the Via Fidei Agreement". The full-text screen uses real headings (one per Part, one per
  section) so VoiceOver's rotor and TalkBack's heading navigation move section by section, and ends
  with "Back".
- Checkbox 1: "I agree to the Via Fidei Agreement, including the arbitration agreement and class
  action waiver in section 21, and I acknowledge its Privacy Policy."
- Checkbox 2 (account creation and first sign-in only; not shown for visitor gifts): "I consent to
  Via Fidei keeping the favorites, journal entries, goals and milestones I save, which may show my
  faith, as the Privacy Policy describes. I can withdraw this by deleting them or my account."
- Age (account creation only; built as the owner decided on 2026-12-04): a neutral question,
  "Month and year of birth" (a month to choose and a four-digit year to type), with no hint of the
  limit, and the note "Used only to confirm your age. It is not saved." Under 13: "Via Fidei
  accounts are for people 13 and older. You can still use Via Fidei without an account." 13 to 17:
  a box appears, announced as it appears ("Because you are under 18, a parent or guardian must agree
  too. Check the box below."): "My parent or guardian has reviewed the Via Fidei Agreement and agrees
  to it with me." (Agreement section 4(b)). Nothing about the age is stored or logged: not the month
  or year, not that the check passed, not the box, not a refusal, and no device memory of a refusal
  (the earlier plan's 24-hour refusal memory was dropped with the owner's "nothing is stored").
  After an under-13 refusal the form keeps nothing the person typed. Age is counted in whole years
  from the server's UTC year and month, a birthday in the current month not yet reached
  (`src/lib/auth/age-gate.ts`); the website's form and `POST /api/v1/auth/register` share that code
  (docs/api-v1.md §7.2, "Age"). On the website the page's own script refuses each case in its own
  words before anything is sent (it counts from the server's year and month, which only move
  forward before the post arrives); a post that goes around the page is sent back to
  `/register?error=birth_date_required` whichever way it was refused, so the address, which the
  hosting provider's request log keeps, never shows an age. The apps' API answers each refusal
  with its own `error.reason` in the response body, which no log keeps.
- Button: "Agree and continue" (re-acceptance: "Agree and continue" too; Help uses "Confirm", but one
  label is simpler to learn by ear).
- Boxes start unchecked. The button stays enabled; pressing it with a box unchecked keeps focus on
  the screen, moves focus to the first unchecked box and announces "Check the boxes to continue."
  (A disabled button is skipped or read as dimmed with no reason.)
- Accessibility: native checkboxes (web `<input type="checkbox">` with `<label>`; iOS
  `accessibilityRole="checkbox"` with `accessibilityState={{checked}}`; Android the same through
  React Native). Focus starts on the heading. Dynamic Type / font scale to the largest size without
  clipping; Reduce Motion respected; no meaning by colour alone. Verify with the accessibility tree
  (WebKit AX, Accessibility Inspector, TalkBack), as CONVENTIONS.md requires.
- After acceptance, announce "Agreement accepted." and continue to where the person was going.

## 5. Translations

- Languages: the 12 site locales (en, es, fr, it, de, pt, pl, la, tl, vi, ko, zh).
- Legal text is never machine-translated with the site's OPUS-MT engine (and Korean has no model).
- Built (2026-11-28): every site locale has its own text, `docs/legal/via-fidei-agreement.<locale>.md`
  (es fr it de pt pl la tl vi ko zh; zh is Simplified), drafted as a careful legal translation of the
  English with the same numbered parts and sections, product and company names unchanged, and a bold
  first paragraph saying the English version governs (section 26). Part headings use the language's
  own word ("Parte 1.", "제1부.", "第1部分."); anchors stay `terms-of-use` / `privacy-policy` /
  `giving` / `section-N` in every language. The effective date prints in the text's language.
  `tests/legal/agreement-parity.test.ts` holds each one to the English: same parts and section
  numbers, same paragraph/list/table shape per section (list item counts, table size), same links and
  email addresses, every digit-figure the English gives, cookie names, the version tokens once, and
  the governing-English paragraph first.
- Gate before publishing: a fluent human (ideally a lawyer in that jurisdiction) reviews each
  translation. These were not reviewed by a person. To fall back to English for a locale, delete its
  `.md` and rerun `scripts/legal/build-agreement-text.mjs`; the pages and API then show English with
  the "shown in English" line, as before.
- Pages: /agreement, /agreement/{version} and /privacy show the reader's own text; `?text=en` shows the
  governing English, and each view links to the other (`agreement.readEnglish`,
  `agreement.readTranslation`). `GET /api/v1/agreement?locale=` returns that locale's `body`,
  `shownSha256` and outline, with `sha256` always the English one that an acceptance must name.
- Each translation is its own `LegalDocumentVersion` row with its own hash and `englishSha256`
  pointing at the English text it translates. A translation never changes without a new version.
- The acceptance records `shownLocale` and `shownSha256`, so the record shows exactly which words the
  person saw.

## 6. Re-acceptance on change

- Material change (new version with `material=true` and a `changeSummary`): any change to the
  person's rights or obligations, to section 21, to liability, to giving, or to what information is
  collected or how it is used (new data type, new recipient, longer retention, new purpose).
  Everyone is asked again before using account features, as section 23(a) says.
- Non-material change (`material=false`): corrections, clarifications, contact details. Published
  with a new version; no re-acceptance; the footer link shows the new version. An acceptance of an
  earlier version keeps counting while every version since it is non-material; the first material
  version after it ends that. The apps still show the screen once on a platform where the member
  has never accepted any version that counts.
- Emailing members about a new version needs the owner's yes each time (owner's standing rule:
  never email members without the owner's yes). Without an email, the in-app and website screens are
  the notice, and the acceptance records `noticeShown`.
- A change to section 21 also starts a 30-day window to reject that change (section 23(d)); the
  desk records it as `LegalOptOut kind="arbitration-change"`.
- Before editing the English text for a new version, capture the published version's words (they
  are already in `LegalDocumentVersion`); bump `LEGAL_AGREEMENT_VERSION`; update every translation or
  fall back to English for that locale as section 5 says. In the build: set `AGREEMENT_VERSION`,
  `AGREEMENT_EFFECTIVE_DATE`, `AGREEMENT_MATERIAL` and `AGREEMENT_CHANGE_SUMMARY` together, and put
  the replaced version (with its material flag) first in `AGREEMENT_EARLIER_VERSIONS`.

## 7. Account deletion and the records

`deleteAccount` (api lane, `src/lib/auth/account.ts`) additionally sets
`LegalAcceptance.accountDeletedAt` and clears `LegalOptOut.email` for that user, in the same
transaction. The 5-year purge deletes both kinds of row 5 years after `accountDeletedAt`.

## 8. Tests to add with the build

- Token test (no `{{VERSION}}`/`{{EFFECTIVE_DATE}}` left; version in code equals served text).
- Hash test (served body hashes to the stored `sha256`; NFC and LF normalisation pinned).
- Gate tests: member writes refused until acceptance; deletion and sign-out always allowed; stale
  version refused with `agreement_outdated`.
- Screen tests: aria/accessibility snapshot of the Agreement screen in web (Playwright, chromium and
  webkit) and RN (testing-library), including the focus move and announcement on a missing box.
- Retention sweep tests for each rule in section 1.1.
