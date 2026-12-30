# Via Fidei Agreement: how it is versioned, shown, accepted, translated and re-accepted

> **What runs (version 2026-12-30, with the apps from 1.4).** One document, one version, one hash per
> language; members meet it as two pages and agree to it with one control.
>
> - Text: `docs/legal/via-fidei-agreement.<locale>.md`, English governing. Code:
>   `src/lib/legal/agreement.ts` (version, effective date, material, what changed in each language,
>   earlier versions), `src/lib/legal/agreement-text.generated.ts` (made from the Markdown by
>   `scripts/legal/build-agreement-text.mjs`; a test fails if they differ), `acceptance.ts` (records
>   and standing), `markdown.ts` (parts and sections with the anchors `terms-of-use`,
>   `privacy-policy`, `giving`, `section-N`, and before each section an alias named like its English
>   heading, e.g. `38-deleting-your-account`), `pages.ts` (which parts each page shows), `changes.ts`
>   (what a member is told about an update).
> - Versions so far: `2026-12-04` (the first published, material), `2026-12-06` (non-material: the
>   exact path to delete an account in sections 16 and 38), `2026-12-12` (material: agreeing to the
>   Terms & Conditions is agreeing to the Privacy Policy, members are told of every update, and the
>   Privacy Policy names the age question, saved readings, the prayer streak, what the apps keep on the
>   device and the mailbox that emails to support stay in), `2026-12-30` (material: a history of
>   sign-ups and logins, each login kept 400 days even after logging out, with new uses; Via Fidei's own
>   support desk; the record of what Averentium did to an account; and, not in the summary because the
>   apps show it, what Averentium can look up at Stripe about a gift).
> - Pages: `/terms` (the opening, Part 1 and Part 3), `/privacy` (Part 2), `/agreement` (the complete
>   text), `/agreement/{version}` (every published version). Footer: "Terms" and "Privacy".
> - The one control, "I Agree with Terms & Conditions", on `/register` (the acceptance is recorded in
>   the account's transaction), on `/agreement/accept` and in the apps from 1.4 (§4). Member pages
>   under /profile (not Settings) send a member who has not accepted to `/agreement/accept`, and
>   sign-in always passes through it.
> - API: `GET /api/v1/agreement?locale=`, `POST /api/v1/agreement/accept`, `agreement` on `/me`, login
>   and register; register requires `agreement`. Account writes answer 403 `agreement_required` until
>   the member has accepted (docs/api-v1.md §7.5 lists them). The website's own writes to saved items,
>   the journal, goals, milestones and the photo are refused the same way (`agreementWriteRefusal` in
>   `src/lib/legal/web-gate.ts`: 403 `agreement_required`, or a plain form sent to the page).
> - The apps never mention giving (owner, 2026-12-04): asked with the apps' `X-Client` header,
>   `GET /api/v1/agreement` leaves the key point about gifts out of `screen.keyPoints` (by its id
>   `gifts`, `src/lib/legal/key-points.ts`) and marks Part 3 `websiteOnly` with `websiteOnlyNote`; the
>   apps fold Part 3 closed under that note. The text and its hashes are unchanged.
> - Tables: `AgreementVersion` and `AgreementAcceptance` (migration 0187), `LegalOptOut` (migration
>   0188). Admin: `/admin/agreement`.

The text is `docs/legal/via-fidei-agreement.en.md` (English, governing) and its 11 translations. This
file is the written rule for whoever changes the text, the pages, the control or the notices. Help's
equivalent, which this followed, is `docs/legal/assent-process.md` and `web/src/lib/legal/*` in the
Help repo.

## 1. Before the Agreement is published (privacy-truth gates)

The text describes the product as it is on the day a version takes effect. Nothing goes out before
what it says is true, or the text changes first.

1. **Retention sweeps, every day**, by the web server itself (`src/lib/data/retention-timer.ts`,
   rules in `retention.ts`), as section 37 says: error logs 90 days, security records 1 year, request
   counters, expired sign-ins and links, agreement records and opt-outs 5 years after the account is
   deleted, unfinished gifts 30 days, gift records 7 years, the days of a prayer streak 60 days
   after it ended, support conversations 3 years after their last activity, and the history of logins
   400 days, but only for a member who has accepted 2026-12-30 or a later version. Of everyone else a
   login leaves the history when it ends: when they log out, or after 14 days on the website and 60 in
   an app, as the versions before it say (`pruneOldSignIns` in `src/lib/accounts/sign-ins.ts`).
2. **Location rounding.** The website and both apps round latitude and longitude to 2 decimals before
   they ask for the nearest parishes ("Use my location", and "Parishes near me" in the apps), and the
   apps send no Authorization header on those public calls (section 31(l)).
3. **No raw address or typed email in error-log text** where a hash will do. The login brute-force
   summary in `src/app/api/auth/login/route.ts` writes the address and the typed email into
   `ErrorLog.message`; section 31(g) says so, and the 90-day sweep is the limit.
4. **`/account-deletion` and Settings wording** (`src/lib/i18n/dictionaries/account.ts`): what is
   erased and what is kept, in all 12 languages, matches sections 37 and 38.
5. **Backups.** Railway Postgres backups are kept 90 days or less (section 37). Off-platform copies
   are deleted when no longer needed, or kept under the same 90-day rule.
6. **Hosting facts, for the owner to confirm** (sections 35(a) and 43): that the Railway service region
   and the Resend sending region are in the United States, that the data processing terms of Railway,
   Resend and Google Workspace are signed or accepted, and that each provider's Data Privacy Framework
   status is recorded.
7. **Gift records** hold only the fields in section 31(i): the card's brand, never its last four
   digits. The admin console reads those, and the name and email address given with the payment, from
   Stripe while it draws a page, and stores none of them.
8. **Footer and pages.** The footer shows "© {year} Averentium LLC" and links Give, Support, Sources,
   Terms and Privacy. `/terms` shows the opening, Part 1 and Part 3, and `/privacy` shows Part 2; each
   links to the other in the line under its title. `/agreement` shows the complete text, and
   `/agreement/{version}` serves every published version permanently. These addresses are in the app
   stores' consoles, in installed apps and in the words of earlier versions, so they keep working:
   `/privacy`, `/privacy#section-38`, `/privacy#38-deleting-your-account`, `/agreement`,
   `/agreement#giving`, `/agreement#section-21`.
9. **robots.txt** carries the machine-readable text-and-data-mining reservation of section 11(f).
10. **Remote push, analytics and crash SDKs** stay out of the apps
    (`docs/legal/store-privacy-answers.md`, preconditions 2 to 4).
11. **The mailbox of support@averentium.com** (Google Workspace; sections 31(h), 35(a) and 37) receives
    every email written to that address. What is no longer needed to answer it, or as a record, is
    deleted there too, by a retention rule of the mailbox or by hand.
12. **Via Fidei's own support desk** (sections 14, 31(h), 35(b) and 37) is open (docs/support.md), the
    mail room sorts the emails to support@averentium.com between it and the desk for Averentium's other
    services (docs/support-inbound.md), and the tickets the Averentium Console had for Via Fidei are
    copied over and removed there. An email that never mentions Via Fidei reaches the other desk, and
    what it asks counts all the same: an arbitration opt-out is recorded at /admin/agreement with the
    day it came in, and a Notice of Dispute or a request about an account, its data or a gift is dealt
    with from there.

What the text says that has to be live with it:

| Agreement         | What makes it true                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2                 | The one control with exactly the words section 2 quotes, on the website and in the apps from 1.4; `consents` with both values (§4).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 3(e), 23, 31(j)   | Every version is told to members: the acceptance page for a material one, the one-time notice for any other (§6).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 5(c), 31(e)       | **Log out of every device** in the website's Settings and in the apps' Profile settings. There is no list of devices, and the text promises none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 6(b)              | The apps say of a text that it was translated by machine; the website's pages do not. The text says that such a text is not always marked, and promises no mark.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 31(a), 33(a), 40  | The age question at sign-up is used once and neither stored nor logged (§4, "Age").                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 31(c), 37, 38, 39 | The days prayed: `UserPrayerDay` (migration 0197) keeps the date and nothing else; the daily sweep deletes the days of a streak 60 days after it ended; **Erase prayer streak** is in the apps under Profile, then Profile settings; deletion takes them along.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 31(d)             | A photo is drawn anew before it is kept: on the website by the browser (`src/lib/media/image-optimizer.ts`), in the apps on the device and once more by the server (`src/lib/media/profile-photo.ts`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 31(e), 33(g), 37  | Since 2026-12-30: the history of sign-ups and logins is `MemberSignIn` (migration 0201), without a network address, and goes with the account; `User.firstAppSignInAt` is the time of the first login in an app. The emails leave out the links to the apps for whoever has one (`src/lib/email/app-badges.ts`). How long: above, 1.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 31(f), 37         | The request counters hold the network address, the account's identifier and a fingerprint of a typed email address, never the address itself (`privateKeyPart` in `src/lib/security/rate-limit.ts`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 31(f), 37, 38     | Since 2026-12-30: what admins do to an account (put it on hold, log it out, delete it), with the reason and the note, is `MemberAction` (migration 0203). It names the account by its id alone, stays when the account is deleted, and loses its note then. The right to do it is in 5(d), 13 and 16(b).                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 31(h), 35(a), 37  | An email written to support@averentium.com stays in the mailbox (above, 11) and goes to one of the two desks (above, 12).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 31(i), 47(a)      | Since 2026-12-30: the console finds the gifts made with a receipt address by its keyed fingerprint (`riskHash` in `src/lib/give/risk.ts`), and reads the donor's name and email address and the card's last four digits at Stripe (above, 7).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 31(j)             | An account's emails are the welcome, the confirmation and the password reset (`src/lib/email/send.ts`), and no other. Replying is one of the ways to stop announcements, so a reply to any email reaches support@averentium.com (`replyToAddress` in `src/lib/config.ts`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 31(n)             | The apps from 1.4: what a member wrote, changed or prayed and the account does not have yet stays on the device when the login ends, out of sight of whoever logs in there next. When the member logs in there again, it is sent, and what was typed and not saved is back in its form, unsent. When another member logs in, the favorites, the reminders, the marks of prayed prayers, the list of past notifications and the settings about the person (the Church, My Parish, the prayer language, the voice and speed) are put away in the same way, and come back; the app's language, its look and the downloads stay. Deleting the account in the app removes it all. Apps 1.0 to 1.3.1 do not do this, so the paragraph says itself that it applies from version 1.4. |
| 32                | Every cookie and every item of browser storage the website uses is named there (§8, the storage test).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

## 2. Versions and storage

- `AGREEMENT_VERSION` is an ISO date, the day the version goes live, and `AGREEMENT_EFFECTIVE_DATE` is
  the same day. If a deploy slips to another day, both move before any server starts with them (for
  2026-12-30 also `SIGN_IN_LOG_AGREEMENT` in `src/lib/accounts/sign-ins.ts`; a test holds it to a
  version that exists), and the 12 hashes in `published-versions.test.ts` with them. The
  Markdown carries `{{VERSION}}` and `{{EFFECTIVE_DATE}}`; the code fills them in, the date in the
  text's own language.
- Canonical text: the Markdown with both filled in, normalised to Unicode NFC with LF line endings and
  no trailing spaces. `sha256` = SHA-256 of its UTF-8 bytes, lowercase hex. Every translation has its
  own hash; an acceptance always names the English one.
- `AgreementVersion { version, locale, title, body, sha256, englishSha256, effectiveAt, material,
changeSummary, createdAt }`, unique `(version, locale)`: one row per language, each with its own
  words, its own hash and what changed in its own language. Rows are insert-only: triggers refuse
  UPDATE and DELETE.
- Each server start (`runStartupTasks`), and each acceptance before it is recorded, writes the current
  version's missing rows and compares every language's stored hash with the code's. From the first
  start on, the version's words, its material flag and its summaries are fixed. **If one language's
  words then differ, `legal.agreement.text_changed_without_new_version` is logged as critical and every
  acceptance is refused, in every language: no one can create an account.** The words never change
  without a new version. A local or test database that stored a draft of the current version refuses
  in the same way until it is made anew.
- `tests/legal/published-versions.test.ts` lists every version with its hashes in all 12 languages, so
  a change to a published text fails before it is deployed.
- `AgreementAcceptance { userId (plain text, no foreign key, so it outlives the account), version,
sha256 (English), shownLocale, shownSha256, locale, consents ({"agreement":true,"faith":true}),
method ("web-signup" | "web-signin" | "app-signup" | "app-signin"), platform ("web" | "ios" |
"android"), appVersion, ipHmac, acceptedAt, accountDeletedAt }`. Insert-only, except that it may gain
  `accountDeletedAt`; deletable only 5 years after that.
- `ipHmac` = HMAC-SHA256 of the client's network address with an HKDF key of purpose `legal-ip` from
  `src/lib/security/keys.ts`. A plain SHA-256 of an IPv4 address can be reversed by trying all
  addresses; a keyed hash cannot without the key.
- `LegalOptOut { kind ("arbitration"), userId?, emailHmac (purpose `legal-email`; the address is never
  stored), version, receivedAt, firstAcceptedAt?, ticketRef?, recordedBy, createdAt,
accountDeletedAt? }`. Append-only except `accountDeletedAt`; purged 5 years after the account is
  deleted (or after receipt with no account). An opt-out arrives by email to support@averentium.com
  and becomes a ticket at Via Fidei's desk or, when it does not mention Via Fidei, at the other one
  (§1, 12); an admin records it at /admin/agreement (form "Record opt-out"), which says whether it
  came within 30 days of the first acceptance, and confirms it to the member by email from that desk.
- Admin console: the versions (read-only, each linked to its page), acceptances per member, opt-outs.

## 3. Where it is shown

| Moment                                        | Website                                                                                                                                                                                                                                                                                                       | Apps from 1.4                                                                                                                                                                                                                 |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Creating an account                           | `/register`: the one control directly above **Create account**. The account and the acceptance are written in one transaction.                                                                                                                                                                                | The same on the one sign-up page. `POST /api/v1/auth/register` requires `agreement: { version, sha256, shownLocale?, consents }` and refuses a version that is not current with 409 `agreement_outdated`.                     |
| A member whose acceptance does not count here | `/agreement/accept` at the next sign-in or member page. One acceptance, made anywhere, is enough on the website. A member who has never accepted any version is told what changed only by a material one; otherwise the page just asks: "To keep using your account, please agree to the Terms & Conditions." | The acceptance page once on each platform, whether or not the member accepted on the website (owner: "the first time on the app").                                                                                            |
| A new **material** version                    | `/agreement/accept`: "The Terms & Conditions were updated", **What changed** (the summary of every version since the one the member accepted), the one control, **Continue**, Log out, Delete my account instead.                                                                                             | One page: what changed, the one control, **Continue**, Not now, Delete my account instead. Until then the app reads and prays as usual and keeps the member's changes waiting.                                                |
| A new version that is **not material**        | Once, at the top of Profile: the same title, the day, what changed, **Read the Terms & Conditions**, **OK** (§6).                                                                                                                                                                                             | Once, as the phone's own alert at launch or after sign-in: the same title, what changed, Read, OK; never over a prayer (§6).                                                                                                  |
| Reading the text                              | Footer: Terms, Privacy. The control's link opens `/terms` in a new tab.                                                                                                                                                                                                                                       | The control's link opens the app's own Terms & Conditions over the form; the Privacy Policy is linked at its top. Signed in: Profile, then Account management. Works signed out and offline once saved, never in the browser. |
| A visitor's gift                              | A line above the pay button says that giving accepts the Agreement, Part 3 and section 21 included, with a link to `/terms#giving`. The gift's record and date show which version applied (section 31(k)).                                                                                                    | No gifts, no Give page and no link to one (owner, 2026-11-28).                                                                                                                                                                |

Until a member accepts, the writes that would keep something new are refused (above, "API"), so
nothing that may show their faith is kept before they consent. Public reading, signing out, changing
the password and **deleting the account always work**, whatever the member has or has not accepted
(Apple 5.1.1(v), Google account deletion, GDPR). So does removing what was kept: a favorite, a saved
reading, a journal entry, the photo, the days prayed.

## 4. The one control

The owner's rule (2026-12-11): the sign-up page says nothing about agreements except **I Agree with
Terms & Conditions**. What agreeing means is in the Terms & Conditions themselves.

- **Words.** One visible line: an empty checkbox and the sentence "I Agree with Terms & Conditions", in
  the reader's language (dictionary `terms.check`; the link's words are in square brackets there, since
  the link stands first in Latin and Korean and in the middle in German). Section 2 of the Agreement
  quotes the sentence in every language, so it cannot change without a new version.
- **Nothing stands beside it**: no privacy line, no key points, no second box, no "The English text
  governs", no lead. All of that is in the text, whose opening lists the points that matter most.
- **One box gives both consents.** The acceptance records `consents: {"agreement": true, "faith":
true}`, as it always has. The one box may stand for both because the accepted text says so: agreeing
  covers the whole Agreement with its Privacy Policy, and is the explicit consent to keep what a member
  saves and the days they pray, which may show their faith (sections 2, 29 and 36). If those sections
  ever stop saying it, the box no longer gives it.
- **The box starts empty**, always: never checked beforehand, never remembered, and emptied again when
  the text turns out to have changed (409 `agreement_outdated`).
- **Two stops for a screen reader.** First the checkbox, whose name is exactly the whole sentence. Then
  the link "Terms & Conditions", which opens the text (the website: a new tab, and the link says so;
  the apps: their own page over the form, with what was typed kept and the cursor back on the link
  afterwards) and never checks the box. The words around the link belong to the box's name and are not
  read twice. Pressing anywhere on the line except the link checks the box.
- **The button stays enabled.** Pressed with the box empty, it keeps the person there, says "Check this
  box to continue." beside the box, and puts the cursor on the box. A disabled button is skipped or
  read as dimmed with no reason.
- **What was agreed to is what was shown.** The form carries the version and the English hash of the
  text it linked to, and the server refuses any other with 409 `agreement_outdated`: the box is emptied
  and the member is asked again.
- **The parent's box** (ages 13 to 17, sign-up only) is separate, above it, and never stands for it: "My
  parent or guardian has reviewed the Terms & Conditions and agrees to them with me." (section 4(b)).
- **Accessibility**: native checkboxes (web `<input type="checkbox">`; the apps' `checkbox` role with
  its state), the largest text size without clipping, no meaning by colour alone, Reduce Motion
  respected. Verify with the accessibility tree (WebKit AX, Accessibility Inspector, TalkBack).
- **Afterwards** the acceptance page says "You agreed to the Terms & Conditions." and goes where the
  person was going. A repeated post of the same acceptance records nothing more.

**The apps 1.2 to 1.3.1** are built with two boxes and the list of key points and take every word of
them from the API (`screen.agreementCheckbox`, `screen.faithCheckbox`, `screen.keyPoints` and the rest
of `screen`). They send the same body, so their acceptances are the same. Their two sentences therefore
say together what the one control stands for: that agreeing to the Agreement is agreeing to its Privacy
Policy, and the consent to keep what a member saves and the days they pray. Those fields stay, in every
language, for as long as such an app is in use; the one control is beside them in `screen.terms`.

**Age** (account creation only; as the owner decided on 2026-12-04): a neutral question, "Month and
year of birth", with no hint of the limit. Under 13 no account is made, and the refusal says only what
is true where it is said: on the website "Via Fidei accounts are for people 13 and older. You can still
use Via Fidei without an account."; the apps need an account since 1.2, so from 1.4 they leave the
second sentence out. 13 to 17: the parent's box appears, announced as it appears ("Because you are
under 18, a parent or guardian must agree too. Check the box below."). Nothing about the age is stored
or logged: not the month or year, not that the check passed, not the box, not a refusal, and no device
memory of a refusal. After an under-13 refusal the form keeps nothing the person typed. Age is counted
in whole years from the server's UTC year and month, a birthday in the current month not yet reached
(`src/lib/auth/age-gate.ts`); the website's form and `POST /api/v1/auth/register` share that code
(docs/api-v1.md §7.2, "Age"). On the website the page's own script refuses each case in its own words
before anything is sent; a post that goes around the page is sent back to
`/register?error=birth_date_required` whichever way it was refused, so the address, which the hosting
provider's request log keeps, never shows an age. The apps' API answers each refusal with its own
`error.reason` in the response body, which no log keeps. Sections 31(a), 33(a), 36 and 40 describe
exactly this; a change here changes the text first.

## 5. Translations

- Languages: the 12 site locales (en, es, fr, it, de, pt, pl, la, tl, vi, ko, zh; zh is Simplified).
- Legal text is never machine-translated with the site's OPUS-MT engine (and Korean has no model).
- Each translation is a careful legal translation of the English, with the same numbered parts and
  sections, the same paragraphs, lists, tables and figures, product and company names unchanged, and a
  bold first paragraph saying the English version governs (section 26). Part headings use the
  language's own word ("Parte 1.", "제1부.", "第1部分."); anchors are the same in every language.
- The two pages' names and the control's sentence are the ones the pages show, in every language (a
  sentence may need them in another case). `tests/legal/agreement-words.test.ts` holds each text to
  them, and `tests/legal/agreement-parity.test.ts` holds each text to the English: parts, section
  numbers, the shape of every section, links, email addresses, every digit-figure, cookie names, the
  version tokens once, the governing-English paragraph first, and nothing left in English.
- The names, buttons and paths that the text quotes are the ones the website and the apps show in that
  language: My Parish, "Parishes near me" and "Use my location", Profile, Profile settings and Settings,
  Log out of every device, Delete account, Pray along, and the Give, Sources and Support pages. Where the
  website and the apps have different paths, the text gives both. A button or a page can therefore get
  another name only together with a new version; `agreement-words.test.ts` fails when the two part.
- What changed (`AGREEMENT_CHANGE_SUMMARIES`) is written in every language with the text. It is one
  short paragraph, and since the apps show it too, it never mentions giving. (The summary of 2026-12-06
  was stored in English in every row; its translations are in the website's dictionary.)
- Markdown: headings `#` and `##`, paragraphs, `- ` lists, pipe tables, `---`, `**bold**` and bare
  links are all that the website and the installed apps can read. Two underscores at the start of a
  word become bold, so Stripe's cookies are named `stripe_mid` and `stripe_sid` without the two that
  stand before them.
- The translations of 2026-12-12, and the passages that changed in 2026-12-30, were read a second time
  sentence by sentence as a critical native reader would. No person has reviewed them; a fluent lawyer
  in each jurisdiction should. English governs to the extent the law allows (section 26). For a
  language without a text of its own (none today) the pages and the API show the English and say that
  it is shown in English.
- Pages: /terms, /privacy, /agreement and /agreement/{version} show the reader's own text; `?text=en`
  shows the governing English, and each view links to the other. `GET /api/v1/agreement?locale=`
  returns that locale's `body`, `shownSha256`, outline and `changeSummary`, with `sha256` always the
  English one that an acceptance must name.
- The acceptance records `shownLocale` and `shownSha256`, so the record shows exactly which words the
  person saw.

## 6. Re-acceptance on change, and telling members

**Every version is told to every member** (sections 3(e) and 23). A version is one of two kinds, for
good, and each kind has its own way of telling:

- **Material** (`AGREEMENT_MATERIAL = true`): any change to the person's rights or obligations, to
  section 21, to liability, to giving, or to what information is collected or how it is used (new data
  type, new recipient, longer retention, new purpose). Everyone is asked again before using account
  features (section 23(a)): once on the website, and once in an app on each platform. The acceptance
  page is the notice; nothing else is sent or shown.
- **Not material** (`false`): corrections, clarifications, contact details. No one is asked: an
  acceptance of an earlier version keeps counting while every version since it is non-material
  (`versionsStillAccepted`), and the first material version after it ends that. Members are told once:
  - on the website, at the top of Profile: "The Terms & Conditions were updated", the day, what
    changed, **Read the Terms & Conditions**, **OK**. Once per version, for each account, in each
    browser (local storage, under a digest of the account's id; section 32 names it). Reading or OK
    ends it. It never takes the place of the page and never takes the focus by itself.
  - in the apps from 1.4, as the phone's own alert, at launch or after sign-in: the same title, what
    changed, **Read**, **OK**. Once per version, for each account, on that device. Never over a prayer:
    it waits until the member is on a tab.
  - A member who has been told and goes on using the account agrees to the new version, its Privacy
    Policy included (section 23(b)). That is not recorded: the acceptance on file stays the one of the
    earlier version.

**The rule.** No version goes out without its notice, since section 23 promises it to every member:

1. If a page or an app can no longer show the notice, no version goes out until it can.
2. The apps 1.2 to 1.3.1 were built before the notice and show only the acceptance page. A member who
   uses nothing but such an app is told of a non-material version only once they update the app or open
   the website, and section 23(b) begins for them only then. While many such apps are in use, prefer to
   keep small corrections for the next material version.
3. **No email goes to members about a version without the owner's yes, each time** (his standing rule).
   Section 31(j) allows one ("may send you notices of updates"); it promises none.
4. The list above decides which kind a version is, never how much trouble the acceptance page would be.
   In doubt, it is material.
5. What changed is always told: `AGREEMENT_CHANGE_SUMMARIES` may be null only for a first version.

A change to section 21 also starts a 30-day window to reject that change (section 23(d)). The desk
records such a rejection in `LegalOptOut` with the kind `arbitration-change`; the form at
/admin/agreement records only `arbitration` today, so it gains that choice before section 21 changes.

**Steps for a new version:**

1. Edit the English text, then the 11 others in the same places.
2. In `agreement.ts`, together: `AGREEMENT_VERSION` and `AGREEMENT_EFFECTIVE_DATE` (the day it goes
   live), `AGREEMENT_MATERIAL`, `AGREEMENT_CHANGE_SUMMARIES` in 12 languages, and the replaced version,
   with its material flag, first in `AGREEMENT_EARLIER_VERSIONS`.
3. `node scripts/legal/build-agreement-text.mjs`, then prettier on
   `src/lib/legal/agreement-text.generated.ts`.
4. In `tests/legal/published-versions.test.ts`, put the new version first with its hashes (the failing
   test prints them). Never touch the versions below it.
5. If the website keeps something new in the browser, name it in section 32 and in
   `tests/legal/agreement-browser-storage.test.ts`. If the stores' answers change, change
   `docs/legal/store-privacy-answers.md` and the consoles with it.
6. Deploy the text and whatever it describes together, the website before the apps.
7. Afterwards: `/agreement/{the replaced version}` answers with its old words in all 12 languages, and
   `GET /api/v1/agreement?locale=` names the new version in each.

## 7. Account deletion and the records

`deleteAccount` (`src/lib/auth/account.ts`), an administrator's deletion and the daily sweep (for an
account removed some other way) set `accountDeletedAt` on the account's `AgreementAcceptance` and
`LegalOptOut` rows, the first two inside the deletion's own transaction. Neither row holds the member's
name, email address or network address, only keyed fingerprints of the last two. The daily sweep deletes
both kinds 5 years later (1,830 days, a little past any 5 calendar years, so the database's own guard
always agrees).

## 8. Tests that hold this

- `tests/legal/published-versions.test.ts`: every version's words by hash, in every language; which
  versions were material.
- `tests/legal/agreement.test.ts`: the generated text equals the Markdown, no token is left, the hash
  is of the normalised words, every anchor; who is asked again for the current version; what changed in
  every language; what a server start stores.
- `tests/legal/agreement-parity.test.ts` and `agreement-words.test.ts`: §5.
- `tests/legal/agreement-browser-storage.test.ts`: section 32 names every cookie the code sets, and
  every file that uses the browser's storage is one it describes.
- `tests/legal/agreement-standing.test.ts`: whose acceptance still counts, with simulated versions of
  both kinds.
- `tests/legal/earlier-versions-page.test.tsx` and `tests/integration/agreement-versions.test.ts`: an
  earlier version is served with its stored words only; the database refuses a change to it.
- `tests/startup/auto-seed-agreement.test.ts`, `tests/api/agreement-web.test.ts`,
  `tests/api/agreement-web-writes.test.ts`, `tests/api-v1/agreement-week.test.ts`: stored at start;
  writes refused until accepted; deletion and signing out always allowed; a version that is not current
  refused.
- The control, the pages and the notice: `tests/components/AgreementConsent.test.tsx`,
  `AgreementAcceptForm.test.tsx`, `RegisterForm.test.tsx`, `TermsAndPrivacyPages.test.tsx`,
  `TermsUpdateNotice.test.tsx`, `tests/legal/pages.test.ts`, `terms-changes.test.ts`,
  `terms-notice-store.test.ts`, and in a browser `e2e/agreement.spec.ts`.
- The sweep: `tests/integration/agreement-retention.test.ts`, `member-sign-ins.test.ts` (the 400
  days of a login, and the shorter time of whoever has not accepted them) and the retention tests.
