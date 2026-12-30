# Via Fidei API v1 (contract for the iOS and Android apps)

Status: **contract v1.0, 2026-11-28.** Part 1 (read API, pray-along, offline) and part 2 (§7:
accounts, sessions, favorites, settings) are implemented on branch `claude/vf-api-2026-11-28`.
Anything not written here is not promised.

The apps talk only to `https://etviafidei.com/api/v1/*`. The website's own JSON routes
(`/api/prayers`, `/api/readings`, …) are internal to the website and may change without notice.

---

## 1. Rules that apply to every endpoint

### 1.1 Transport

- HTTPS only, JSON (`application/json; charset=utf-8`), UTF-8, dates as ISO 8601
  (`2026-11-28` for civil dates, `2026-11-28T14:03:11.000Z` for instants).
- All part-1 endpoints are `GET` (and `HEAD`) and need no account. Part-2 bodies are JSON
  (`Content-Type: application/json`, at most 16 KB); anything else is a 400. The exceptions
  are the journal (§7.8: JSON up to 640 KB, over it 413), goals and milestones (§7.11, §7.12: up
  to 128 KB, over it 413), a saved reading and the prayer days (§7.9, §7.10: over 16 KB is a
  413), a support request (§7.13: up to 32 KB, over it 413) and the profile photo
  (`PUT /me/photo`, §7.7): an image of up to 350 KB, sent as the body itself or as JSON
  `{ dataUrl }` (that body up to 720,896 bytes).
- The API never sets or reads cookies (the website's device cookie is not sent on `/api/v1`).
  A signed-in request carries `Authorization: Bearer <accessToken>` (§7); with that header a
  public endpoint's answer is `private` (never stored by a shared cache) and `Vary` names
  `Authorization`.
- Unknown query parameters are ignored. A parameter with an invalid value is a 400 (§1.5),
  except `page` / `pageSize`, which are clamped.
- Send `User-Agent: ViaFidei/<version> (<ios|android>; <os version>)` and
  `X-Client: viafidei-ios/<build>` or `viafidei-android/<build>` (used for diagnostics,
  per-client rate-limit tuning, and to give the apps their own Agreement screen, §7.5). An
  answer that differs by `X-Client` names it in `Vary`.

### 1.2 Language

- `lang` query parameter: one of `en es fr it de pt pl la tl vi ko zh` (the 12 site
  languages). Without it, `Accept-Language` is negotiated; without that, `en`.
- Every answer that holds words for a reader carries `Content-Language` and
  `Vary: Accept-Language`. An error carries neither: it is the same in every language (§1.5).
- Content is stored in English (prayers' Latin and Greek are stored as received texts).
  For es fr it de pt pl tl vi zh the server returns the machine translation where it has one
  and English where it does not yet; Korean has no machine-translation model and gets
  English; Latin readers get the received Latin where a prayer has it and English otherwise.
  **The API always says which is which** (§3.3); an app must show the flag, never hide it.
- Asking for a page in a language it is not translated into yet asks the translator for it:
  what readers open is what gets translated. What an app fetches ahead of its reader (its
  library, offline copies, the lists it keeps up to date) must not ask: send
  `X-VF-Prefetch: 1` on those requests, on any endpoint (item, list, search, today, offline
  bundle). The answer is the same, in the same language, with whatever is translated already;
  only the asking is left out, to the reader who opens the page (that request, without the
  header, asks as before). Any other value, or none, is an ordinary request.
- Parish names are never translated; names in a script the reader does not read come
  transliterated with the original beside them (`titleOriginal`).
- Person names (saints, popes, doctors) are never machine-translated.

### 1.3 Identity, URLs, share links

- Every item has a stable `id` (opaque string, today a cuid; never parse it), a `type`
  (§2) and a `slug`. `id` survives title changes; `slug` is the public URL key and is also
  stable. Store `id` for favorites and offline copies, and keep `type`+`slug` beside it.
- `url` is the canonical public page (`https://etviafidei.com/prayers/hail-mary`); use it
  for Share. Universal links / App Links on that host open the app at the same item.
- `GET /api/v1/items/by-id/{id}` resolves an id; `GET /api/v1/items/{type}/{slug}` a slug.
- **Old slugs keep working.** When an item's slug changes (renamed, or a duplicate merged
  into the row kept), the old slug is remembered. Asking for it answers
  `308 Permanent Redirect` to the same endpoint with the current slug (`Location` is a
  same-origin path, query kept) and the body `{ "moved": { "id", "type", "slug" } }`; an
  app updates any stored slug. A merged duplicate answers 308 to the row kept, not 410,
  by slug and by id alike (`/items/by-id/{id}` of a duplicate answers 308 to
  `/items/by-id/{keptId}`): an app replaces the stored `id`, `type` and `slug` with `moved`'s.
- **Moved items are followed as the website's pages follow them.** The slug routes
  (`/items/{type}/{slug}`, `/items/{type}/{slug}/offline`, `/parishes/{slug}`) answer the same
  `308` with `{ "moved": { "id", "type", "slug" } }` when the slug is:
  - an old slug (above);
  - nearly right: typed in capitals or carried off with the end of a sentence (a full stop,
    comma, bracket, quotation mark or space): `/items/prayer/Hail-Mary.` →
    `/items/prayer/hail-mary`;
  - the slug of an item now filed under another kind (a re-filed item keeps its slug):
    `/items/prayer/the-holy-rosary` → `/items/devotion/the-holy-rosary`. The `Location`
    names the new type and `moved.type` says it: an app compares `type` as well as `slug`
    and updates both. Another kind's old slugs are followed too. A withdrawn item whose slug
    is live under another kind is moved, not withdrawn.

  `Location` is always the same endpoint (the `/offline` bundle stays a bundle), query kept.
  Parishes never cross kinds: a parish slug only ever leads to a parish (a merged or
  successor parish, above), and no other kind's slug leads into the parish directory.

- **A missing item is never redirected.** A slug that names nothing, after all of the above,
  answers a real `404` with the error body `{ "error": { "code": "not_found", … } }`; a
  withdrawn item that nothing took the place of answers `410` `withdrawn` (§1.5). Only those
  two bodies mean the item is gone: any other 404 (a proxy's page, no JSON) is the service
  being unavailable, so keep the saved copy and try again. A nearly right slug that leads to
  nothing live is refused as before (`400 invalid_request`).
- **Stable links:** `https://etviafidei.com/i/{id}` answers 308 to the item's current page,
  however its slug changes; use it in notifications and anywhere only the id is known.
- **Universal links / App Links:** `https://etviafidei.com/.well-known/apple-app-site-association`
  claims every detail route (`/prayers/*`, `/saints/*`, `/our-lady/*`, `/devotions/*`,
  `/novenas/*`, `/guides/*`, `/sacraments/*`, `/spiritual-life/*`, `/liturgy-history/*`,
  `/popes/*`, `/doctors/*`, `/rites/*`, `/parishes/*`, `/i/*`) for
  `9PS2WKDYU3.com.averentium.viafidei`, and excludes `/download*`, `/api/*`, `/admin*` and
  `/saints/today*`; it also lists the app under `webcredentials` (password AutoFill). It claims
  the verification email's "Verify email" link too (§7.6): `/verify-email` with a `token` query
  item, the component `{ "/": "/verify-email", "?": { "token": "?*" } }` (the page without a
  token, the website's own code form, stays in the browser), and `/verify-email` in the legacy
  `paths`. The server's `APP_LINKS_VERIFY_EMAIL=0` takes that one claim away again.
  `/.well-known/assetlinks.json` names `com.averentium.viafidei` with the SHA-256 fingerprints of
  the four certificates it is signed with: Google Play's app signing key, the same post-quantum,
  the one before it, and the upload key. They are public and stand in the code
  (`src/lib/app-links.ts`); the server's `ANDROID_APP_PACKAGE` and
  `ANDROID_APP_SHA256_FINGERPRINTS` take their place when they are set. A build signed with any
  other certificate opens no links. The file has no per-path entries: the paths an Android app
  opens are the ones its own `autoVerify` intent filter lists, so that filter lists
  `{ scheme: "https", host: "etviafidei.com", path: "/verify-email" }` beside the detail
  routes' `pathPrefix` entries. That filter cannot leave a path out, so on Android
  `/saints/today` comes to the app as well, which opens its first page for it. Both files are
  JSON, served directly (no redirect, no cookie).
- The website's detail pages answer a real `404` for a missing item and `308` for an old
  slug, so link checkers and the apps' share sheets can rely on the status. (For an item
  filed under another kind they answer `307`, the API `308`; both are cached for minutes
  only, so should an item of the asked kind ever take that slug, it is found again.)

### 1.4 Caching and conditional requests

- Every 200 carries a strong `ETag`. Send it back as `If-None-Match`; an unchanged
  resource answers `304 Not Modified` with no body (it still counts against the rate limit).
- `Cache-Control` per endpoint:

| Endpoint group                                  | Cache-Control                                                    |
| ----------------------------------------------- | ---------------------------------------------------------------- |
| catalog, section lists, history, items, bundles | `public, max-age=60, s-maxage=300, stale-while-revalidate=600`   |
| search                                          | `public, max-age=30, s-maxage=60, stale-while-revalidate=300`    |
| today, readings                                 | `public, max-age=300, s-maxage=600, stale-while-revalidate=3600` |
| parishes near                                   | `private, max-age=60` (coordinates are personal)                 |
| changes                                         | `no-cache` (always revalidate; ETag still applies)               |
| pray-along playlist                             | `private, no-store`                                              |
| clip audio with matching `?v=`                  | `public, max-age=31536000, immutable`                            |
| a member's profile photo (`/photos/{key}`)      | `private, max-age=31536000, immutable` (§7.7)                    |
| everything signed in (part 2)                   | `private, no-store`                                              |

The server itself keeps a public answer (one asked for without an `Authorization` header) for a
moment and gives the same to the next who asks for the same address in the same language: 60
seconds, search 30, the pray-along playlist 2; parishes near and changes not at all. What is
published, changed or withdrawn empties it at once. An answer fetched ahead (`X-VF-Prefetch: 1`,
§1.2) is kept apart from the others, so a reader's own request still asks for what is missing.
For the same reason such an answer comes with `Cache-Control: private, no-store` where the table
says `public`, so no cache on its way (the phone's own URL cache included) hands it to the
reader's own request; its body and `ETag` are the same as without the header.

### 1.5 Errors

Every error has the same body and a real HTTP status (the website's "soft 404" never
applies to the API):

```json
{ "error": { "code": "not_found", "message": "No published prayer has this slug." } }
```

| Status | `code`            | When                                                                                                                                                                            |
| ------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400    | `invalid_request` | a parameter failed validation; `error.issues: [{ path, message }]` lists which                                                                                                  |
| 308    | (none)            | an old, nearly right or re-filed slug: `Location` and `{ moved: { id, type, slug } }` (§1.3); never for a missing item                                                          |
| 401    | `unauthorized`    | no, expired or revoked token (`error.reason`: `missing_token`, `invalid_token`); `WWW-Authenticate: Bearer`                                                                     |
| 403    | `forbidden`       | refused on purpose, `error.reason` says why (registration, §7)                                                                                                                  |
| 404    | `not_found`       | unknown type, slug, id, section, or no audio exists for this text                                                                                                               |
| 409    | `conflict`        | email already registered (`error.reason: "email_taken"`), a finished goal (`completed`, §7.11), an id in use (`id_taken`, §1.8), newer words (`changed_elsewhere`, §7.8)        |
| 410    | `withdrawn`       | the item existed and was withdrawn; `error.id` is its id. Delete offline copies. A parish may add `error.reason` (§4.4)                                                         |
| 413    | `too_large`       | a photo over 350 KB (JSON body over 720,896 bytes), a journal entry over 640 KB, a goal or milestone over 128 KB, saved readings and prayer days over 16 KB; `error.limitBytes` |
| 422    | `unprocessable`   | well-formed but refused; `error.reason` (`weak_password`, `placeholder_name`, `unsupported_type`, …)                                                                            |
| 429    | `rate_limited`    | `error.retryAfter` (seconds) and the `Retry-After` header                                                                                                                       |
| 500    | `server_error`    | unexpected; retry with backoff                                                                                                                                                  |
| 503    | `unavailable`     | a dependency is down; `Retry-After` when known                                                                                                                                  |

`message` is English and for logs only. Apps show their own localized words for each `code`.

### 1.6 Rate limits

Counted per client IP for anonymous calls (an IPv6 /64 is one) and per account once signed in (a
valid bearer token; a signed-in call is never keyed by IP, so many members behind one
carrier NAT do not share a budget). The limits are the same either way.

An answer counted by a read's limit, one of the first five rows (`api…` and `prayAlong`),
carries that row's `X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset` (epoch
seconds). The other rows (signing in and up, and what a member writes) are counted without
these headers. Every 429 carries `Retry-After` in whole seconds, whichever row refused, and the
same number as `error.retryAfter`.

- **Reads** (`api…` and `prayAlong`) read "N at once, then M / min": a caller may ask for N in
  one go and gets M of them back each minute, evenly, until it has N again.
  `X-RateLimit-Limit` is N. One that is refused is told a moment of its own, at most 30 seconds
  away, so a crowd that has to wait comes back one after the other and not all together.
- **Everything else** is a fixed window that begins with the first one counted: N in the window,
  and `Retry-After` is its end.

| Policy                 | Limit                           | Keyed by         | Endpoints                                                                                                                                               |
| ---------------------- | ------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apiRead`              | 12,000 at once, then 600 / min  | IP, or account   | catalog, lists, items, history, today, readings, changes, a parish; `/me`, `/me/settings`, `/me/sessions`, all `GET /me/…` reads, refresh, logout       |
| `apiSearch`            | 3,000 at once, then 60 / min    | IP, or account   | search; the parish directory (`/parishes`, `/sections/parishes/items`), every page of which is looked up among all the parishes                         |
| `apiNear`              | 1,500 at once, then 30 / min    | IP, or account   | parishes near                                                                                                                                           |
| `apiBundle`            | 1,500 at once, then 60 / min    | IP, or account   | offline bundles                                                                                                                                         |
| `prayAlong`            | 6,000 at once, then 120 / min   | IP, or account   | pray-along playlist                                                                                                                                     |
| `login`                | 5 / 15 min                      | IP + address     | `POST /auth/login`                                                                                                                                      |
| `loginAccount`         | 30 wrong passwords / 15 min     | address (any IP) | `POST /auth/login`                                                                                                                                      |
| `appRegistrationToken` | 900 / hour                      | IP               | `POST /auth/registration-token`                                                                                                                         |
| `appRegister`          | 60 / hour                       | IP               | `POST /auth/register`: tries that made no account (one that makes an account gives its own back; a request refused for its answers takes none, §7.2)    |
| `appRegisterDaily`     | 300 accounts / day              | IP               | `POST /auth/register`: past it 429 `daily_limit`                                                                                                        |
| `appRegisterSiteDaily` | 20,000 accounts / day           | the apps         | `POST /auth/register`: past it 429 `daily_limit`                                                                                                        |
| `appWelcomeDaily`      | 60 emails / day                 | IP               | `POST /auth/register`: past it the account is made without its email (`verificationEmailSent: false`, §7.6)                                             |
| `appWelcomeSiteDaily`  | 300 emails / day                | the apps         | `POST /auth/register`: the same, for every app together                                                                                                 |
| `passwordReset`        | 20 / hour                       | IP               | `POST /auth/forgot-password`                                                                                                                            |
| `accountSecurity`      | 10 / 15 min                     | account          | `POST /me/password`, `DELETE /me`                                                                                                                       |
| `savedItem`            | 60 / min                        | account          | `PUT` / `DELETE` of `/me/favorites/{type}/{slug}` and `/me/readings/{date}`; `PATCH /me/prayer-days` (one count for all three)                          |
| `mediaUpload`          | 10 / min                        | account          | `PUT` / `DELETE /me/photo`, with the website's own photo changes (one count per account); each also counts against `apiRead`                            |
| `userWrite`            | 30 / min                        | account          | `POST`, `PATCH` and `DELETE` under `/me/journal`, with the website's own journal changes (one count per account)                                        |
| `goalWrite`            | 60 / min                        | account          | `POST`, `PATCH` and `DELETE` under `/me/goals`, and apart from them under `/me/milestones`, each with the website's own changes (one count per account) |
| clip audio             | not limited (immutable, cached) |                  | `/api/pray-along/clip/*`                                                                                                                                |

The email-verification endpoints' own limits (the code, Resend, the link) are in §7.6, and
those of the reset emails at the end of this section.

**Why the reads are this wide.** One address can be a parish hall whose people open the app
together, or a phone carrier's. There is no cache in front of the server, so every read of theirs
arrives here. "At once" is room for them, "a minute" is what a program is held to that goes on and
on:

| Policy      | At once, it holds                                                                                                                           |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `apiRead`   | 700 people who open the app in the same minute (up to 16 reads each: today, 11 pages of prayers, the catalog, a prayer, the login, a photo) |
| `apiSearch` | 500 people who each type one name (a request for each pause in the typing)                                                                  |
| `apiNear`   | 500 people who press "near me" together and look at three pages                                                                             |
| `apiBundle` | 500 people who each keep three things for offline, or one new phone that fetches hundreds of favorites                                      |
| `prayAlong` | 500 people who wait half a minute for the same prayer's clips (the player asks every 2.5 seconds)                                           |

These limits guard the server's time and nothing else, so they are counted in its memory and start
anew when it is deployed. Two things keep them affordable: what is the same for everybody is made
once and kept a moment (§1.4), and one caller's answers are made a few at a time (at most six),
with everybody else served in between. Measured on 12 December 2026: a production build and its
database on one Mac (M5 Pro); production's processor is taken to be about three times slower.

| What                                                                                 | Before 1.4                                                    | From 1.4                                              |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------- | ----------------------------------------------------- |
| Counting one read                                                                    | a write to the disk, 3 ms; one address's reads waited in line | in memory, no wait                                    |
| One prayer, 50 people of one address asking at once                                  | 310 answers a second                                          | 2,400 answers a second                                |
| A page of 100 prayers in Spanish, asked for by many at once                          | 75 answers a second                                           | 2,600 answers a second                                |
| 700 people of one address open the app within a minute, then search, pray and listen | refused from the 43rd person on                               | 15,500 requests, all answered, 95 in 100 within 13 ms |
| Four other people's wait (median) while one address sends 100 requests at a time     | 294 ms                                                        | 75 ms                                                 |
| A program that asks for something new as fast as it can                              | 600 answers a minute                                          | 12,000 in the first half minute, then 600 a minute    |

While that program used up its 12,000, and while it asked for 50 heavy pages at once, four other
people waited 25 ms at most (median).

The sign-up rows (`app…`) are wide on purpose: the apps open only with an account, and one
address can hold many people (a parish that announces the app is one Wi-Fi, and a phone carrier
puts thousands behind one address). What has to be held is the email a new account sends to
whatever address it was given, so the emails are held more tightly than the accounts: past
their allowance (these, or one mailbox's day, `emailVerificationMailboxDaily` in §7.6) the
account is made all the same, without the email, and the app offers Resend. Nobody is refused
because others signed up there within the hour: the hour holds only the tries that made no
account. In these rows an IP is the address the edge saw, an IPv6 /64 counted as one, and a day
is the 24 hours after the first one counted. They are the apps' own: the website's form keeps
its tighter limits, and neither uses up the other's.

What holds the reset emails themselves never shows in an answer: `POST /auth/forgot-password`
says 202 `{ sent: true }` whatever these hold, as it does for an address with no account.

| Policy                             | Limit             | Keyed by          | Reset emails                                                                                                                 |
| ---------------------------------- | ----------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `passwordResetAddress`             | 3 emails / 15 min | address (any IP)  | to any account; only while a link that still works is in the inbox, and never an install that has signed in to the account   |
| `passwordResetUnverified`          | 5 emails / day    | mailbox and IP    | to an address nobody has verified; the installs that have signed in to the account have five of their own, whatever their IP |
| `passwordResetUnverifiedMailbox`   | 20 emails / day   | mailbox (any IP)  | to an address nobody has verified, from all other devices together                                                           |
| `passwordResetUnverifiedNetwork`   | 30 emails / day   | IP                | to any addresses nobody has verified                                                                                         |
| `passwordResetUnverifiedSiteDaily` | 200 emails / day  | the whole service | to all addresses nobody has verified                                                                                         |

The last four are there because anybody can sign up with somebody else's address; a member who
has verified theirs meets none of them. A mailbox is the inbox an address is delivered to:
`maria+app@` is `maria@`, and Gmail ignores dots.

Back off on 429 by `Retry-After`; never retry a 4xx other than 429 unchanged.

### 1.7 Pagination

`page` (1-based, default 1) and `pageSize` (default 30, max 100; history default 60). Lists
answer:

```json
"page": { "number": 2, "size": 30, "total": 1028, "count": 35 }
```

`count` is the number of pages. Read on until it, and never work the pages out from `total`: a
page of the journal can hold fewer than `pageSize` entries, where they are long (§7.8). Order and
filters are exactly the website's. Unlike the website, a page past the end answers an empty
`items` array (so infinite scroll stops) rather than repeating the last page.

### 1.8 Sending a request again

On a bad connection an app cannot tell a request that never arrived from one whose answer was
lost. So every change to goals, their steps, milestones and journal entries can be sent again,
exactly as it was, and nothing is done twice.

- **Creating.** The app makes the new row's `id` itself, once for each form and before the first
  try: 20 to 40 lower-case letters and digits, starting with a letter (a `c`, then a UUID in
  lower case without its hyphens, will do). `POST /me/goals`, `POST /me/goals/{id}/checklist` and
  `POST /me/journal` take it. A try whose `id` is already the member's own makes nothing: it
  answers **200** where the first answered 201, with the row **as it stands now**, whatever the
  body says. If the member changed the form between two tries, compare the answer with it and send
  the difference as a `PATCH`. An `id` that already belongs to anything else is `409 conflict`
  with `error.reason: "id_taken"`: make another. Without an `id` the server makes one, and a
  second try makes a second row. A milestone is told apart by its `slug` instead (§7.12).
- **Changing** a goal, a step or an entry to the same thing, and finishing, archiving or restoring
  a goal, answer the same the second time. A goal keeps the day it was first finished. That holds
  with `baseUpdatedAt` too (§7.8): words that are there already are a 200, whatever their version.
- **Deleting** answers 204 whether or not the row was there, or was the member's.

Two requests that cross (a double press, a phone and a browser) are taken one after the other;
each answer shows what the ones before it left.

A support request can be sent again too, with an id of its own kind (`clientId`, §7.13).

---

## 2. Types and sections

### 2.1 Item types (`type`)

| `type`               | Web page                        | Notes                                            |
| -------------------- | ------------------------------- | ------------------------------------------------ |
| `prayer`             | `/prayers/{slug}`               | litanies are prayers with `prayerType: "litany"` |
| `saint`              | `/saints/{slug}`                |                                                  |
| `marian-title`       | `/our-lady/{slug}`              |                                                  |
| `apparition`         | `/our-lady/{slug}`              |                                                  |
| `pope`               | `/popes/{slug}`                 |                                                  |
| `doctor`             | `/doctors/{slug}`               |                                                  |
| `novena`             | `/novenas/{slug}`               |                                                  |
| `devotion`           | `/devotions/{slug}`             |                                                  |
| `guide`              | `/guides/{slug}`                | Rosary and chaplet guides included               |
| `sacrament`          | `/sacraments/{slug}`            |                                                  |
| `spiritual-practice` | `/spiritual-life/{slug}`        |                                                  |
| `church-document`    | `/liturgy-history/{slug}`       |                                                  |
| `liturgical`         | `/liturgy-history/{slug}`       |                                                  |
| `rite`               | `/rites/{slug}`                 |                                                  |
| `parish`             | `/parishes/{slug}`              | always through the parish presenter (§6)         |
| `history-event`      | `/history#history-event-{slug}` | not a page of its own; listed by §4.3            |

### 2.2 Sections (`section`)

What the website's navigation offers, in its order: `prayers`, `litanies`, `saints`,
`our-lady`, `doctors`, `popes`, `sacraments`, `parishes`, `spiritual-life`, `guides`,
`liturgy`, `rites`, `history`, `church-documents`, `devotions`, `novenas`.

---

## 3. Shared shapes

### 3.1 Item summary (every list and search row)

```jsonc
{
  "id": "cmabc123…",
  "type": "prayer",
  "slug": "hail-mary",
  "title": "Hail Mary", // in the reader's language where translated
  "subtitle": "Marian prayer", // may be "" ; never a label like "Title:"
  "excerpt": "…", // optional: the summary the website's card shows (guides, devotions, novenas, …)
  "meta": ["Marian"], // optional: the card's short facts, in the website's words
  "url": "https://etviafidei.com/prayers/hail-mary",
  "translated": false, // true when the title or excerpt is a machine translation
}
```

Search rows add `typeLabel` ("Guide", "Litany", …) and `tier` (§4.5). Parish rows are the
parish summary of §6.1 instead.

### 3.2 Item detail envelope

```jsonc
{
  "id": "…",
  "type": "saint",
  "slug": "saint-agnes-of-rome",
  "title": "Saint Agnes of Rome",
  "subtitle": "Virgin and Martyr",
  "version": 7, // increments on edits through the editorial pipeline; the ETag is what tells a change
  "updatedAt": "2026-11-20T10:01:02.000Z",
  "url": "https://etviafidei.com/saints/saint-agnes-of-rome",
  "share": { "url": "…", "title": "Saint Agnes of Rome" },
  "language": {
    "requested": "es", // the language asked for
    "shown": "es", // "es" once any of the text is translated, else "en" (each part's own: §5)
    "machineTranslated": true, // some text is a machine translation (false when the editors wrote all of it)
    "pending": 3, // units still waiting for the translator (shown in English meanwhile)
  },
  "body": {
    /* type-specific, §5 */
  },
  "related": [
    {
      "id": "…",
      "type": "apparition",
      "slug": "lourdes",
      "title": "Lourdes",
      "url": "…",
      "relation": "apparition",
    },
  ],
  "prayAlong": { "kind": "prayer", "slug": "hail-mary" }, // null when the item has no audio
  "credit": null, // or the licence credit below
  "notices": [], // licence and copyright notices beyond `credit` (1.3), often empty: below
  "canonical": { "slug": "…" }, // only on a saint published twice: the record the lists show
}
```

`language.shown` speaks for the page as a whole: the reader's language once any of it is
translated, which may be the title alone. What each part is in is said beside it (§5): every
section's `lang`, each novena day's `lang` and the lede's `ledeLang`. Read a part aloud, and set
its `accessibilityLanguage` / `xml:lang`, by those, never by `language.shown`: a French reader's
Baptism page has its title in French and its teaching still in English while that waits for the
translator.

`credit`, when present, must be shown at the foot of the item: it is the licence's own
condition.

```jsonc
{
  "source": "wikipedia", // or "catholic-encyclopedia-1913" | "roman-martyrology-1916" (Church documents, parishes)
  "text": "Text from Wikipedia (Agnes of Rome), CC BY-SA 4.0",
  "work": "Wikipedia",
  "title": "Agnes of Rome",
  "url": "https://en.wikipedia.org/wiki/Agnes_of_Rome",
  "license": "CC BY-SA 4.0",
  "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
}
```

`notices` (1.3) are the other lines a licence or a permission asks to stand on the item's
own page, the same lines the website prints at the page's foot, in order. Show each one as a
small credit line under `credit` (a link when `url` is not null, opening in the browser), and
when `licenseUrl` is not null link the licence's name to it too, as the website does.
Items no longer link to their own sources (§4.12); these lines are what must stay.

```jsonc
"notices": [
  {
    // Text reworded from a Wikipedia article: an adaptation under CC BY-SA 4.0. In the
    // request's language ("Adaptado de Wikipedia (Pope Urban III), CC BY-SA 4.0").
    "text": "Adapted from Wikipedia (Pope Urban III), CC BY-SA 4.0",
    "url": "https://en.wikipedia.org/wiki/Pope_Urban_III", // the article; its history names the authors
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/", // the licence it names
    "lang": "en", // the language `text` is in
  },
  {
    // A source's own credit, in its own words (English): ICEL's on the Creeds and the
    // Confiteor, on their pages and on every page that shows one of them in full.
    "text": "Excerpts from the English translation of The Roman Missal © 2010, International Commission on English in the Liturgy Corporation. All rights reserved.",
    "url": null, // a link only where the credit asks for one (OpenStreetMap's copyright page)
    "licenseUrl": null, // a credit names no licence
    "lang": "en",
  },
]
```

Never in `notices`: what `credit` already says (Wikipedia text quoted word for word, a
public-domain text), and OpenStreetMap on a parish whose body carries `attribution`.

Never returned, anywhere: `_meta`, provenance, citations, verification state, checksums,
authority levels, derived columns, cross-reference slug lists (they come resolved, as
`related` links or embedded prayers), novena day meditations and intention prompts, a
devotion's indulgence source.

### 3.3 Prayer text (`PrayerText`) and language variants

A prayer anywhere in the API (its own page, a guide's prayers, a novena's, a devotion's)
has one shape:

```jsonc
{
  "slug": "hail-mary",
  "title": "Hail Mary",
  "titleTranslated": false,
  "url": "https://etviafidei.com/prayers/hail-mary",
  "shown": "en", // code of the variant to show first (a Latin reader: "la" where received Latin exists)
  "variants": [
    {
      "code": "en", // en, la, el, or the reader's language when the vernacular is translated
      "label": "English",
      "lang": "en", // BCP-47 tag the text is written in: set accessibilityLanguage / xml:lang to it
      "status": "received", // "received": the stored text in this language (curated English, received Latin/Greek)
      // "machine":  a machine translation (vernacular MT, or a machine Latin/Greek fill)
      "preserve": false, // true for Latin/Greek: never auto-translate
      "text": "Hail Mary, full of grace, …",
      "stanzas": [
        {
          "lines": [
            { "kind": "spoken", "runs": [{ "text": "Hail Mary, full of grace,", "role": "text" }] },
          ],
        },
      ],
    },
    {
      "code": "la",
      "label": "Latin",
      "lang": "la",
      "status": "received",
      "preserve": true,
      "text": "Ave Maria, …",
      "stanzas": [],
    },
  ],
}
```

- `stanzas` is the server's typed parse of `text` (line `kind`: `spoken | versicle | response |
rubric | note | heading`; run `role`: `text | response | rubric | note | symbol | separator`;
  optional `marker` such as "V." / "R." with `markerHangs`, `continuation`, `prose`). Render it;
  fall back to `text`.
- Rubrics and notes are instructions, not words to say; style them so and let VoiceOver /
  TalkBack read them as such.
- `status: "machine"` must be visible to the reader (for example "Machine translation") and
  announced with the text.

### 3.4 Text blocks, mentions and embedded prayers

Reading text arrives as `Block[]`:

```jsonc
[
  {
    "kind": "text",
    "text": "Make the Sign of the Cross.",
    "mentions": [{ "slug": "sign-of-the-cross", "start": 9, "end": 26 }],
  },
  {
    "kind": "spoken",
    "lines": ["You expired, Jesus, but the source of life gushed forth for souls…"],
  },
]
```

`text` blocks are instructions; `spoken` blocks are words the reader says (set them as
prayer). `mentions` are UTF-16 offsets of a prayer named in the text: make that range a
button that opens the prayer in place (from the item's `prayers`), as the website does.

Guides, novenas, devotions, spiritual practices and Marian titles carry `prayers:
PrayerText[]` (resolved server-side: the listed prayers plus the building-block prayers the
text names, in the order they are prayed), `prayersOrdered` (true when that is the order of
praying) and `prayersHeading` ("Prayers of this guide"). Each prayer is an accordion.

---

## 4. Read endpoints (part 1)

### 4.1 `GET /api/v1/catalog`

The sections, their filters and counts, as the website shows them.

```jsonc
{
  "sections": [
    {
      "key": "prayers",
      "title": "Prayers", // in the reader's language
      "url": "https://etviafidei.com/prayers",
      "types": ["prayer"],
      "count": 1028,
      "searchable": true,
      "defaultFilter": null,
      "filters": [{ "key": "marian", "label": "Marian", "count": 103 }],
    },
    {
      "key": "our-lady",
      "types": ["marian-title", "apparition"],
      "defaultFilter": "titles",
      "filters": [
        { "key": "titles", "label": "Marian Titles", "count": 61 },
        { "key": "apparitions", "label": "Apparitions", "count": 52 },
        { "key": "all", "label": "All", "count": 113 },
      ],
    },
    {
      "key": "history",
      "types": ["history-event", "church-document"],
      "filters": [{ "key": "councils", "label": "Councils", "count": 69 }],
    },
  ],
}
```

Filters with no items are left out, as the website's chips are. Filter labels are the
website's chip words, in the reader's language: Our Lady's, the prayers' (the dictionaries'
`prayers.category.<key>`), history's (`history.theme.<key>`) and, since 1.4, every other
section's (`src/lib/content-shared/filter-labels.ts`, mostly `filter.<section>.<key>`). A
prayer's category on its card (`meta`) and its item's `categoryLabel` are in that language
too. An app names a filter by its `key`; the label is there to be shown as it is.

### 4.2 `GET /api/v1/sections/{section}/items`

Query: `filter`, `q` (trimmed to 100 characters and 8 words), `page`, `pageSize`.

- Same order as the website (the owner's display orders for prayers, saints, popes, Marian
  titles and apparitions; liturgy by season; sacraments in the Catechism's order; others by
  title), the same filter keys as the catalog, and the same search: exact title first, then
  title starts with the phrase, then phrase at a word start, all words in the title, card
  facts, then prose. Saints and parishes are paged and searched in SQL as on the website.
- `our-lady`: default filter `titles`; a search without a filter looks through both
  (`all`). Under `all` titles come first, then apparitions; each row has its `type`.
- `parishes`: `filter` = `parish | cathedral | basilica | shrine | chapel`; rows are §6.1.
- `history`: answers the timeline rows of §4.3 (filter = theme).
- An unknown section is 404.

```jsonc
{
  "section": "prayers",
  "filter": null,
  "q": "",
  "items": [
    /* §3.1 */
  ],
  "page": { "number": 1, "size": 30, "total": 1028, "count": 35 },
}
```

### 4.3 `GET /api/v1/history/events`

Query: `theme` (`all beginnings councils doctrine saints schisms marian modern`), `era`,
`q`, `order` (`oldest|newest`), `year` (jump: the page holding that year's event), `page`,
`pageSize` (default 60). The 1,427-event spine merged with the published Church documents,
as /history shows it. History is not machine-translated: every row says `"lang": "en"`.

```jsonc
{
  "theme": "councils",
  "era": null,
  "items": [
    {
      "slug": "council-of-nicaea",
      "type": "history-event",
      "title": "First Council of Nicaea",
      "year": 325,
      "dateLabel": "325",
      "precision": "year", // day | year | circa
      "era": "councils-empire",
      "eraLabel": "…",
      "kind": "council",
      "kindLabel": "Council",
      "tags": [],
      "location": "Nicaea",
      "context": "…",
      "significance": "…",
      "excerpt": null,
      "document": { "url": "https://etviafidei.com/liturgy-history/…" }, // or null
      "fullTextUrl": null,
      "links": [{ "label": "…", "url": "https://etviafidei.com/popes/…", "external": false }],
      "url": "https://etviafidei.com/history?event=council-of-nicaea#history-event-council-of-nicaea",
      "lang": "en",
    },
  ],
  "page": { "number": 1, "size": 60, "total": 69, "count": 2 },
  "eraCounts": { "apostolic": 31 },
  "themeCounts": { "all": 1528, "councils": 69 },
  "eras": [{ "key": "apostolic", "label": "…", "from": 33, "to": 100, "count": 120 }],
}
```

### 4.4 `GET /api/v1/items/{type}/{slug}` and `GET /api/v1/items/by-id/{id}`

The item detail (§3.2) with the type's body (§5). 308 to the item's current address for an
old, nearly right or re-filed slug (§1.3: the new `type` in `Location` and `moved` when the
item is now another kind). 404 `not_found` for an unknown type or for a slug nothing means
(never redirected), 400 for a malformed slug that leads to nothing, 410 `withdrawn` (with
`error.id` and `error.type`) for an item that was published and withdrawn and has no new
address. A parish withdrawn on official evidence also carries
`error.reason`: `closed`, `not_in_communion` (e.g. a chapel of the Society of Saint Pius X),
`not_catholic` or `duplicate`; it is absent when no reason is recorded, and an app shows a
generic "no longer listed" for any value it does not know. A withdrawn parish whose place
another parish took answers 308 to that parish (as a merged duplicate, §1.3), never 410.
Query: `lang`, `weekday` (0 = Sunday … 6; the
reader's weekday, which picks today's Rosary mysteries; default the server's UTC weekday).

### 4.5 `GET /api/v1/search`

Query: `q` (required), `types` (comma list of §2.1 types; default all), `page`, `pageSize`.
One ranked list across every type, parishes included. `tier` 0 is an exact title, read
as a name: case, accents and punctuation aside ("our lady of fatima" is "Our Lady of
Fátima", "apostles creed" is "Apostles' Creed"), "St." and "Saint" as one word, without a
leading "The"/"A" or "Saint"/"Blessed"/"Venerable"/"Pope" ("angelus" is "The Angelus",
"thomas aquinas" is "Saint Thomas Aquinas"), the name before a bracket or (after an
honorific) a comma, or the other name in a bracket ("salve regina"). The saint a name
means counts as exact too: the first saint of the saint list whose name, as the saint is
known, holds the words ("mark" is Saint Mark the Evangelist, "benedict" Saint Benedict of
Nursia, "francis" Saint Francis of Assisi, "mary" the Blessed Virgin Mary); it leads the
other exact titles ("mark": Saint Mark the Evangelist, then Pope Mark). 1 is a title that
starts with the query (after such words), 2 a title holding the query's words, 3 any
other match. Order, as on the website: the site's own pages first, then the parishes,
each part with its tier-0 rows first ("st joseph" is Saint Joseph, then the Litany,
novenas and prayers of Saint Joseph, then the churches called St Joseph, then the
churches whose names hold the words). Within each part: the saints the saint list names
in its order, then the nearest title (the shortest holding the words), a title opening
with the words, full-text relevance, title. A tier-0 parish can therefore come after
tier-1 to 3 pages of the site, on a later page of results. A query nothing matches is
tried once more for a typo, by title likeness (`aquinas` misspelled `aquinis` finds
Aquinas only where no title holds the word as typed).

```jsonc
{
  "q": "rosary",
  "items": [{ /* §3.1 or §6.1 */ "typeLabel": "Guide", "tier": 2 }],
  "page": {
    /* §1.7 */
  },
  "indexed": true,
}
```

### 4.6 `GET /api/v1/today`

Query: `date` (civil date; default today in `tz`), `tz` (IANA zone, default
`America/New_York`), `church` (default `roman`), `country` (ISO 3166-1 alpha-2), `diocese`
(slug), `lang`.

```jsonc
{
  "date": "2026-11-28",
  "calendar": {
    "church": "roman",
    "country": "US",
    "diocese": null,
    "dioceseApplied": false,
    "available": true,
    "id": "roman-us", // the calendar actually used
    "name": "Roman Calendar for the United States", // in the reader's language
    "note": null,
    "message": null,
  },
  "day": {
    "date": "2026-11-28",
    "season": "ordinary",
    "seasonLabel": "Ordinary Time",
    "celebration": "Saturday of the 34th Week in Ordinary Time",
    "rank": "WEEKDAY",
    "rankLabel": "Weekday",
    "color": "green",
    "colorOptions": ["green"],
    "colorLabel": "Green",
    "sundayCycle": "A",
    "weekdayCycle": "II",
    "weekOfSeason": 34,
    "isSunday": false,
    "holyDayOfObligation": false,
    "obligationLabel": null,
    "lang": "en", // the calendar's labels are English today
  },
  "readings": {
    /* §4.7 readings */
  },
  "saints": [
    /* §3.1 saint summaries for the feast, foundational figures first */
  ],
  "prayerOfTheDay": {
    /* §3.1 prayer summary */
  },
}
```

**Calendars other than the Roman.** Only `church=roman` answers a whole day (see "Calendars"
below for what other Churches get): with `country` absent (and no `tz`), `US` or `VI` (the
Diocese of St. Thomas keeps the USCCB calendar), the Roman Calendar for the United States;
a country whose own calendar Via Fidei computes, that calendar (§4.7 "National calendars");
with another country, or a `tz` that names no country, the General Roman Calendar, said so in
`calendar.note`. Every other Church answers 200 with:

```jsonc
{
  "date": "…",
  "calendar": {
    "church": "byzantine",
    "country": "US",
    "available": false,
    "id": null,
    "name": null,
    "note": null,
    "message": "Byzantine is a family of Churches. Choose your Byzantine Catholic Church to see its calendar.",
    "diocese": null,
    "dioceseApplied": false,
    "levels": [],
    "reason": "choose-church", // or "not-yet", "orthodox-easter-region" (§4.7 Calendars)
    "officialCalendar": null,
    "regionSource": "chosen",
  },
  "pascha": null, // a Church's own Pascha where its source confirms the year
  "day": null,
  "readings": null,
  "saints": [], // the saints of the day are kept by Roman feast dates, so none are given
  "prayerOfTheDay": {
    /* the site's own rotation, the same for everyone */
  },
}
```

Roman data is never returned under another Church's name. `diocese` is accepted and echoed
and changes nothing yet (`dioceseApplied: false`). `church` accepts `roman byzantine maronite
chaldean coptic syro-malabar syro-malankara armenian ethiopic eritrean melkite ukrainian
ruthenian romanian greek italo-albanian hungarian slovak bulgarian croatian-serbian
macedonian albanian belarusian russian syriac`; anything else is 400, as is a date outside
1970-01-01…2099-12-31 or an unknown time zone. `GET /api/v1/churches` (§4.13) lists these
values with their names and whether each is computed. `calendar.message` and `calendar.note` are in
the reader's language (all 12).

### 4.7 `GET /api/v1/readings`

Query: `date` (required), `mass` (`vigil|day`), `variant` (`[a-z][a-z-]{0,39}`), `ascension`
(`thursday`), `church`, `country`, `tz`, `diocese` (as §4.6).

```jsonc
{
  "date": "2026-11-28",
  "calendar": { /* as §4.6 */ },
  "readings": {
    // null when the calendar is not available
    "date": "2026-11-28",
    "title": "Saturday of the 34th Week in Ordinary Time",
    "dateLine": "Saturday, November 28, 2026",
    "massNote": null,
    "lectionaryNumber": "508",
    "lectionaryLabel": "…",
    "sections": [{ "kind": "first", "label": "Reading 1", "citation": "Rv 22:1-7", "body": "…" | null, "overlaid": false }],
    "masses": [{ "variant": "vigil", "label": "…", "isActive": false, "url": "https://etviafidei.com/liturgy/readings?…" }],
    "formularies": [],
    "isVigil": false,
    "hasText": true,
    "url": "https://etviafidei.com/liturgy/readings?date=2026-11-28",
    "eveningUrl": null,
    "sourceUrl": "…",
    "sourceName": "…",
    "attribution": { /* the Lectionary / Douay-Rheims note the page shows */ },
    "language": { "shown": "en" },
  },
}
```

Readings are English (Douay-Rheims text where it is verified, the citation alone otherwise).

#### Calendars (calendars lane, December 2026)

**Eastern day frame (`frame`).** `/today` and each day of `/readings/week` carry `frame`: null, or,
for an Eastern Church where `levels` has `"frame"`, the frame of that date checked against the
Church's own calendar. It is the frame only: `saintsIncluded` and `readingsIncluded` are false, and
`frame.message` says so in the request's language. `calendar.message` stays "not yet available"
on every endpoint, so an app that does not show frames (and `/readings`, which carries none) never
claims one. Shape: `{message, date, pascha` (the Pascha whose cycle the date is in)`, season,
seasonLabel, commemorations: [{key, name, rank` (`"pascha"`, `"great-feast"`, `"feast"`,
`"sunday"`, `"day"`)`, cycle` (`"movable"` or `"fixed"`)`, obligation` (true on a day of obligation in that Church, from its own calendar or law)`}], fast` (`{key, name, voluntary?}` or
null)`, labels: {season, fast, voluntary}` (the season and fast in the request's language, and
"kept voluntarily, not an obligation" where `fast.voluntary`)`, labelsLang, tone, matinsGospel`
(Sundays, 1-8 and 1-11, or null)`, fixedStyle` (`"new"`, or `"old"` = the fixed cycle kept by the
Julian calendar)`, fixedDate` (`{month, day}` in that style)`, source` (the Church's calendar of
that date's own year)`, lang: "en"}`. The commemoration names, `seasonLabel` and `fast.name` are
English (the Church's English calendar's, or the Metropolia of Pittsburgh's where the Church
has none). A null `tone`, `matinsGospel` or `fast`, or a Sunday without its count after
Pentecost, means Via Fidei does not give it for that Church yet (or the calendar does not
print it that day), never that the Church has none.

Byzantine seasons: `"after-pentecost"` (the Sunday of Zacchaeus included), `"triodion"` (from
the Publican and the Pharisee), `"great-fast"`, `"lazarus-palm"` (Lazarus Saturday and Palm
Sunday), `"holy-week"`, `"bright-week"`, `"pentecostarion"`. Byzantine fasts: `"great-fast"`
(Clean Monday to Holy and Great Saturday), `"apostles-fast"`, `"dormition-fast"`,
`"nativity-fast"`, `"fast-day"` (a single day of fast and abstinence).

| Church           | Region                                                                                                      | Dates                    | Usage                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Checked against                                                                                                                                                                                                                                                             |
| ---------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ruthenian        | US                                                                                                          | 2005-2027                | new style, Gregorian Pascha; Zacchaeus (counted, giving way to Theophany's Sundays); tones and Matins Gospels (Thomas Sunday in Tone 1; a feast of the Lord on a Sunday takes the tone, the Gospel and the count); no count beside the fixed cycle's named Sundays but the first six Councils'; single fast days 5 January and 14 September (on the Friday when the vigil falls at the weekend); the Apostles', Dormition and Nativity Fasts voluntary; the First All-Souls' Saturday and the Great Canon moved as MCI moves them                                                                                                                                                                                                                                                                                                                                            | MCI's calendar of each year 2005-2027 (1,124 Sundays, their named Sundays, fasts and Royal Hours; 41 MCI misprints listed with reasons)                                                                                                                                     |
| Ukrainian (UGCC) | UA                                                                                                          | 2023-2030                | new style from 1 Sep 2023 (old before), Julian Pascha; Zacchaeus (uncounted); tones and Matins Gospels kept on Sunday feasts; Thomas Sunday as Antipascha (Gospel only); vigils named on a Sunday; the count beside the fixed Sundays                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | the UGCC's calendars for Sept-Dec 2023, 2024, 2025 and 2026 (174 Sundays); the Synod's decision (February 2023) for January-August 2023 and 2027-2030, which `source` then names. The feasts of 19-31 August 2023 (old style) fell in the change of style and are on no day |
| Hungarian        | HU                                                                                                          | 2020-09-01 to 2027-08-31 | new style, Gregorian Pascha; Zacchaeus kept beside Theophany's Sundays; the tone on every Sunday but Palm Sunday, Pascha and the Exaltation (Pentecost in Tone 7); the four penitential seasons; no Matins Gospel and no count yet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | the Hajdúdorog ordo of each liturgical year 2020/21-2026/27 (365 Sundays; season starts)                                                                                                                                                                                    |
| Romanian         | RO                                                                                                          | 2025-2026                | new style, Julian Pascha; Zacchaeus (in 2025 a week earlier, with the Canaanite Woman before the Publican); Sundays not counted; the Great Fast to Holy Saturday; a fast beginning on a Saturday begun on the Friday; no tones or Gospels yet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | the Church's calendar of each year (bru.ro): Pascha, every fast's first and last day, 58 named Sundays                                                                                                                                                                      |
| Syro-Malabar     | every country (in EG/ET/ER/GR/CY/JO/PS/IL/TR `reason` is `"orthodox-easter-region"`; not an unknown region) | 2025-11-30 to 2027-11-27 | East Syriac: nine seasons (`annunciation`, `nativity`, `denha`, `great-fast`, `resurrection`, `apostles`, `kaitha`, `elijah-cross-moses`, `dedication`) with their Sundays; the Feasts of Our Lord of the Table of Feasts as great feasts (Christmas, Holy Name, Denha, the Presentation, Palm Sunday, Pesaha, Passion Friday, Easter, the Ascension, Pentecost, the Holy Trinity, the Body and Blood, the Sacred Heart, the Transfiguration, the Exaltation, Christ the King); the Important Feasts that are days of obligation (Peter and Paul, Dukhrana of St Thomas, the Assumption), kept on the Saturday before when they fall on a Sunday; the days of obligation marked; fasts `three-days-fast`, `great-fast`, `fifteen-days-fast`, `eight-days-fast`, `twenty-five-days-fast` (1-25 December) ("advisable": voluntary, but the Vibhoodi Monday and Passion Friday) | the Commission for Liturgy's calendar 2025-2026 (all 57 Sundays, the fasts, Appendices I-II), then its rules and Easter table for 2026-2027                                                                                                                                 |
| Maronite         | US                                                                                                          | 2026-11-01 to 2028-01-08 | seasons `church`, `announcement-birth`, `epiphany`, `great-lent` (to Hosanna Sunday), `passion-week`, `resurrection` (to Pentecost), `after-pentecost`, `holy-cross`; the Statute 97 holy days marked; fasts `great-lent`, `christmas-fast`, `fast-of-our-lady`, `fast-of-the-apostles` (never on a Sunday; Lent and the Apostles' not on a holy day; voluntary, but the fast of Ash Monday and Great Friday and abstinence on the Fridays of Lent) and `friday-abstinence` (every other Friday, voluntary; not at Christmastide, in the Fifty Days or on a holy day)                                                                                                                                                                                                                                                                                                        | the Eparchy of Saint Maron's Ordo 2026-2027 (its 62 Sundays, checked against these names) and Statutes 97-104                                                                                                                                                               |

Every other Church and region: `frame` is null.

Every calendar answer (`/today`, `/readings`, `/readings/week`) now also carries, in `calendar`:
`levels` (what Via Fidei has verified for this Church and region: `"day"`, `"readings"`, `"frame"`, `"paschal"`),
`reason` (`"choose-church"` for the Byzantine family, `"orthodox-easter-region"` where the Catholic
Church keeps Easter on the Orthodox date, `"not-yet"`), `officialCalendar` (`{publisher, title, url}`
of the Church's own calendar, or null) and `regionSource` (`"chosen"` = `?country`, `"timeZone"` =
from `?tz`, `"unknown"` = a `?tz` that names no country (the General Roman Calendar, never the US),
`"default"` = neither given). A `country` the calendar does not know (`ZZ`, `UK`) or a `tz` the
platform does not know is a 400 on every calendar route; `XK` (Kosovo) is accepted. `/today` and `/readings/week` add `pascha` (`{date, paschalion, source}` or
null): only where the Church's own source confirms that year. Another Church is never answered with
Roman data. Where the Latin Church gets the General Roman Calendar (`note` says so; a country
without its own calendar in Via Fidei, below), `holyDayOfObligation`/`obligationLabel` are null
(each country sets its own); its readings take their evening Masses and names from the General
calendar, carry no United States notes,
`readings.framing.isHolyDayOfObligation` is null, and `sourceUrl`/`sourceName` (and
`framing.sourceUrl`) are null when USCCB's page for that date is another day.

#### National calendars (calendars lane, December 2026)

The Latin Church's own calendar of a bishops' conference answers where Via Fidei computes it
(`calendar.id`; `calendar.officialCalendar` names the source, also in `/api/v1/calendars`):

| `country`                                         | `calendar.id`  | Source                                                                       |
| ------------------------------------------------- | -------------- | ---------------------------------------------------------------------------- |
| `CA`                                              | `roman-ca`     | CCCB, Ordo 2026-2027 and Ordo Pastoral Notes (Proper Calendar)               |
| `GB-ENG`, `IM`, `JE`, `GG` (and `GB` from a `tz`) | `roman-gb-eng` | CBCEW Liturgy Office, National Calendar for England                          |
| `GB-WLS`                                          | `roman-gb-wls` | CBCEW Liturgy Office, National Calendar for Wales                            |
| `IE`, `GB-NIR` (and `tz=Europe/Belfast`)          | `roman-ie`     | ICBC, National Proper for Ireland (2009)                                     |
| `AU`                                              | `roman-au`     | ACBC National Liturgical Council; the calendar as Liturgy Brisbane prints it |
| `NZ`                                              | `roman-nz`     | NZCBC National Calendar 2027 (rules also from 2024-2026); holy days (1998)   |
| `PH`                                              | `roman-ph`     | CBCP complementary norms (transfers, holy days)                              |

- `country` takes ISO 3166-1 alpha-2 codes and the United Kingdom's nations `GB-ENG`, `GB-WLS`,
  `GB-SCT`, `GB-NIR` (a time zone gives only `GB`, answered as England with a `note` saying
  Wales, Scotland and Northern Ireland keep their own). Scotland's calendar is not yet in: it
  gets the General Roman Calendar. The Isle of Man, Jersey and Guernsey belong to English
  dioceses.
- Each keeps its conference's transfers (Epiphany, Ascension, Corpus Christi on Sunday or not;
  in England and Wales Sts Peter and Paul, the Assumption and All Saints move to the Sunday next
  to a Saturday or Monday, and All Souls then to Monday 3 November) and the solemnities, feasts
  and obligatory memorials its official source ranks (optional memorials are not modelled, as for
  the United States). Not yet complete, said in `calendar.note`: the Philippines (the Santo Niño
  on the third Sunday of January and the Immaculate Conception as Patroness are in; its other
  proper days are not), Australia (Australia Day and Anzac Day are not) and New Zealand (Saint
  Peter Chanel, a feast moved to Monday when 28 April is a Sunday, and the Assumption as its
  patronal feast are in; the rest of its proper calendar is in the NZ Ordo, not online). New
  Zealand keeps the Epiphany on the Sunday from 2 to 8 January (Universal Norms 7), the Ascension
  and the Body and Blood of Christ on Sundays, and two weekday holy days, Christmas and the
  Assumption (the bishops' statement of 1998: "whenever they fall, including Saturdays and
  Mondays"). From 2015 the Assumption on a Saturday or a Monday has been moved to the Sunday next
  to it, announced year by year (2015, 2016 and 2022 by secondary reports of the bishops'
  conference; 2026 in the National Calendar), except 2020, when it was kept on the Saturday; it
  stays on 15 August before 2015 and in 2020.
- `holyDayOfObligation` and `obligationLabel` are that country's (only the General Roman
  Calendar has them null). With `GB` from a time zone alone (the nation unknown),
  `holyDayOfObligation` is null and `obligationLabel` reads "Holy day of obligation in England and
  Wales" on those days. A holy day kept on another day than its own (the Immaculate Conception
  on Monday 9 December) carries no obligation there (Dicastery for Divine Worship, Note Prot. n.
  51/25, no. 7); this holds for every calendar, the United States' included.
- `/api/v1/calendars` gives the Latin Church's `calendar`, `calendarName` and `calendarNote`.
- A national solemnity or feast whose readings are proper to that country's Lectionary has
  `readings.sections: []` and `readings.massNote` "The readings of this celebration are proper to
  this country's Lectionary and are not yet in Via Fidei." Never another day's readings.
- The website's readings page names the calendar with `?calendar=ca`, `gb-eng`, `gb-wls`, `ie`, `au`,
  `nz`, `ph` (`general` for the General Roman Calendar).

In the United States, January 1, August 15 and November 1 carry `obligationLabel` "Holy day of
obligation (except in the Diocese of Honolulu)". With a Hawaii `tz` (`Pacific/Honolulu`,
`US/Hawaii`) those three days have `holyDayOfObligation: false` (and
`framing.isHolyDayOfObligation: false`, a vigil's included) and the label "Not a holy day of
obligation in the Diocese of Honolulu": its holy days of obligation are the Immaculate
Conception and Christmas only (Office of Worship, "2026 Liturgical Notes for the Diocese of
Honolulu", 6 November 2025, Miscellaneous Notes 1,
<https://www.catholichawaii.org/media/652056/2026-liturgical-notes-for-the-diocese-of-honolulu.pdf>).

`GET /api/v1/calendars?country=&tz=` — every Church grouped by tradition, names in `?lang`, and for
the region its `calendar` (the computed calendar that answers, e.g. `"roman-general"`, or null),
`levels`, `reason`, `officialCalendar`; the `byzantine` entry has `chooseFrom` (the 14
Byzantine Churches, the region's most likely first). Apps read their Church list here.

`GET /api/v1/readings/week`: see §4.14.

### 4.8 Parishes

- `GET /api/v1/parishes?q=&filter=&page=&pageSize=`: the directory searched by name, town,
  region or postal code, in the website's order. Rows are §6.1.
- `GET /api/v1/parishes/near?lat=&lon=&radiusKm=&limit=&offset=`: `lat` −90…90, `lon`
  −180…180, `radiusKm` 1–800 (default 80), `limit` 1–50 (default 25), `offset` 0 or more
  (default 0). Widens like the website (asked → 240 km → 800 km → nearest anywhere) and says
  so:
  `{ "items": [/* §6.1 + distanceKm, distanceMiles */], "total": 63, "offset": 0, "hasMore": true, "requestedRadiusKm": 10, "radiusKm": 240, "widened": true }`
  (`radiusKm: null` = anywhere). Rate-limited `apiNear`, `private` cache, never logged with
  an identity.
  - `total` is how many parishes there are within `radiusKm`, not how many rows were sent: around
    a city that is hundreds. Say it as that, or say "the 25 nearest" of the rows shown.
  - `hasMore` says that there are more after these rows. Ask for them with the same `lat`, `lon`
    and `radiusKm` (the one that was asked for, not the one that answered) and `offset` = the
    number of rows already shown. The order is by distance, and between two parishes at the same
    distance always the same, so no parish comes twice and none is left out. An `offset` past the
    last one answers no rows and the true `total`; it never looks in a wider circle.
- `GET /api/v1/parishes/{slug}`: the parish detail; identical to `/api/v1/items/parish/{slug}`,
  moves included (§1.3): a nearly right slug, an old one or a withdrawn parish's successor
  answers 308 to `/api/v1/parishes/{slug}` of the parish, never to another kind of item.

### 4.9 `GET /api/v1/changes`

Query: `since` (an ISO instant, or the `next` cursor of the previous call; omitted = from the
beginning), `types` (comma list), `limit` (1–1000, default 500).

```jsonc
{
  "changes": [
    {
      "id": "…",
      "type": "prayer",
      "slug": "hail-mary",
      "version": 4,
      "status": "published",
      "updatedAt": "…",
    },
    {
      "id": "…",
      "type": "saint",
      "slug": "…",
      "version": 2,
      "status": "withdrawn",
      "updatedAt": "…",
    },
    {
      "id": "…",
      "type": "parish",
      "slug": "…",
      "version": 3,
      "status": "moved", // a duplicate merged into another item
      "movedTo": { "id": "…", "type": "parish", "slug": "…" },
      "updatedAt": "…",
    },
  ],
  "next": "2026-11-28T10:00:00.000Z~cmabc…", // pass as since=
  "hasMore": false,
  "until": "2026-11-28T10:00:00.000Z",
}
```

Ordered by `updatedAt` then `id`, so paging never skips or repeats a row. Parishes are
included only when `types` names `parish` (there are 270,000).

- The feed lists rows whose record changed. `withdrawn` means delete the copy (and show a
  favorite of it as no longer available); `moved` means the item was merged into
  `movedTo`: move the favorite and the offline copy there (fetch it by its id).
- A listed row (or a different `version` or `updatedAt` than the copy's) means re-fetch it.
  The reverse does not hold: a copy can go stale without its row being listed, when a
  translation arrives or when the server changes how a page is built. So the copy's `ETag`
  is the truth: keep it, and revalidate with `If-None-Match` (a 304 costs nothing) when the
  app starts after an update, at least once a week, and, for a copy whose
  `language.pending` is above 0, whenever it is opened online until it reaches 0.

### 4.10 `GET /api/v1/items/{type}/{slug}/offline`

Everything an item needs offline. Query: `lang`, `voice` (`female|male`, default female),
`rate` (`1|1.25|1.5`, default 1), `chosen` (`la|el`), `set` (`joyful|sorrowful|glorious|luminous`,
for a Rosary guide; default all four), `weekday`.

```jsonc
{
  "item": {
    /* §3.2 detail */
  },
  "prayers": [
    /* every PrayerText the item shows, its own included, each with all its variants */
  ],
  "audio": [
    // one playlist per pray-along target the item offers: a prayer one, a novena one per day,
    // a Rosary guide one per set, another guide one; playlist null when that target has no audio
    {
      "target": { "kind": "novena", "slug": "…", "day": 1 },
      "playlist": {
        /* §4.11 */
      },
    },
  ],
  "clips": [
    { "url": "https://etviafidei.com/api/pray-along/clip/45b3…?v=mwp81lto", "ready": true },
  ],
  "voice": "female",
  "rate": 1,
}
```

- The bundle's `ETag` is its version: re-fetch with `If-None-Match` to learn whether anything
  inside changed.
- `clips` is the distinct list of every clip URL. Only `ready: true` clips carry `?v=`:
  download those (immutable). Re-fetch the bundle later for the rest.
- Each `playlist` is exactly §4.11's answer, each clip's `part` included. With `chosen`, the
  playlists are in that prayer language: a reader who prays in Latin or Greek fetches the
  bundle once with it and once without, to have both offline.
- `rate` does not change the audio; it is echoed so the app plays at that speed.

### 4.11 `GET /api/v1/pray-along`

Query: `kind` (`prayer|novena|rosary|guide`), `slug` (all but `rosary`), `day` (novena,
1-based, required for a novena), `set`, `chosen`, `lang`, `voice`, `rate`.
Cookies are never read. In part 2 an `Authorization: Bearer` token supplies the member's
saved voice and speed when the parameters are absent.

- `chosen` is the reader's prayer language: a code of two or three lower-case letters (`la`
  for Latin, `el` for Greek, or a vernacular such as `es`); anything else is a 400. Send it
  whenever the reader picked one (the apps' `prayerLanguage`). A language the text lacks is
  said in the reader's own (`lang`), so sending it is always safe.

```jsonc
{
  "title": "El Santo Rosario", // lock-screen title, in the reader's language
  "album": null, // the novena's name for a novena day; else null
  "lang": "es",
  "voice": "female",
  "rate": 1,
  "total": 41,
  "ready": 41,
  "missing": 0,
  "items": [
    {
      "type": "clip",
      "url": "https://etviafidei.com/api/pray-along/clip/…?v=…",
      "ready": true,
      "part": 0,
    },
    { "type": "pause", "ms": 3000, "reason": "intention" },
    { "type": "pause", "ms": 1100 },
    {
      "type": "clip",
      "url": "https://etviafidei.com/api/pray-along/clip/…",
      "ready": false,
      "part": 1,
    },
  ],
}
```

- `part` (on clips): the part of the prayer the clip belongs to, numbered 0, 1, 2, … in the
  order said: the opening Sign of the Cross, then each prayer, announcement or bead as it comes.
  A text's parts are numbered alike in every language. When the reader changes the prayer
  language while praying, ask again with the new `chosen`, then go on at the first clip of the
  part being said (the next clip's `part`, or the last one's at the end), as the website's
  player does: keep praying the old words until the new playlist is in, and start the new one
  from its beginning when the two playlists' highest `part` differ or a clip carries none
  (an answer made before parts were numbered). Pauses carry no part.
- Honour every `pause.ms` exactly, the 3,000 ms intention pause in particular (the website
  rounds it down; apps must not).
- A clip with `ready: false` has no `?v=`: poll the playlist every 2.5 s (at most 120 s of
  waiting) and play what becomes ready; accept a poll only if `items.length` is unchanged.
- `missing: true` on a clip, or `missing > 0`: this text cannot be prayed aloud. Say so.
- 404 `not_found`: this item has no audio at all (not "not ready").
- 429: wait `Retry-After`, then continue; it is not a failure of the audio.
- Clip audio: `GET /api/pray-along/clip/{key}?v={version}`: AAC-LC in MP4, mono 24 kHz, Range
  requests, `ETag`, immutable with a matching `v`; 404 `{"status":"pending"}` while not made.

### 4.12 Sources: `GET /api/v1/sources` and `GET /api/v1/items/by-id/{id}/sources`

The same data as the website's `/sources` and `/sources/for/<id>` (content lane). Cache group `content`, ETag, `lang`.

- `GET /api/v1/sources?letter=R&page=2` → `{letter, page, pages, total, letters:[{letter, count}], items:[ApiSource]}`.
  50 per page; `letter` is A–Z or `#` (titles in other scripts, digits); out-of-range pages clamp to the last.
- `GET /api/v1/items/by-id/{id}/sources` → `{id, uses:[{role, roleLabel, source: ApiSource, pages:[url], article}]}`.
  `role` is `quoted` | `adapted` | `facts` | `location`; `article` (Wikipedia texts only) is
  `{title, url, historyUrl}`. It stays available, but from 1.3 nothing links to it: the
  licence lines an item's page owes come with the item itself, as `credit` and `notices` (§3.2).
- `ApiSource` = `{key, title, titleLang, author, edition, publisher, year, url, licence:{key, label, url}, credit, note}`.
  `credit`, when present, is the exact line the provider asks for (shown as written, in English).
- The app shows a "Sources" row in Profile's Settings (Help and about), the site-wide list; from 1.3 an item has no
  "Sources" link of its own (the owner: the site-wide Sources is enough), only the credit lines of `credit` and
  `notices` at its foot. Readings keep their own source lines. Parish screens also show "© OpenStreetMap
  contributors" linked to https://www.openstreetmap.org/copyright wherever parish data is shown, offline bundles
  included (ODbL).

### 4.13 `GET /api/v1/churches`

Query: `lang`. Every value `church=` accepts on `/today` and `/readings` (§4.6), in that
order, so an app reads the list instead of carrying its own copy.

```jsonc
{
  "default": "roman", // what /today and /readings use when `church` is absent
  "churches": [
    {
      "id": "roman",
      "name": "Roman (Latin)",
      "nameLang": "en",
      "available": true,
      "family": false,
    },
    {
      "id": "byzantine",
      "name": "Byzantine",
      "nameLang": "en",
      "available": false,
      "family": true,
    },
    { "id": "maronite", "name": "Maronite", "nameLang": "en", "available": false, "family": false },
    // … 25 in all
  ],
}
```

- `available` is what `/today` answers for that Church with no `country`: `true` only for
  `roman` today (the Roman calendars). It turns `true` for another Church the day its calendar
  ships, with no app change; an app that shows the list should still render whatever
  `/today` says (`calendar.available`, `calendar.message`).
- `name` is in the reader's language where the dictionaries have it, else English;
  `nameLang` says which.
- `family: true` marks `byzantine`, the rite family kept as a choice (the Churches sui
  iuris are the other 24).
- Cache group `daily`; rate policy `apiRead`.

---

### 4.14 `GET /api/v1/readings/week`

A week of the day's readings, for the apps' daily reading reminder (it downloads one week at a
time while the switch is on, and keeps nothing in Saved).

Query: `start=YYYY-MM-DD` (optional; the first of 7 days; without it the week starts today in
`tz`; the last day must be on or before 2099-12-31, else 400), `church`, `country`, `tz`,
`diocese` as in §4.6, `lang` (§1.2). Rate limit `apiRead`.

```jsonc
{
  "start": "2026-11-29",
  "end": "2026-12-05",
  "calendar": {
    "church": "roman",
    "country": "US",
    "available": true,
    "id": "roman-us",
    "name": "…",
    "note": null,
    "message": null,
    "diocese": null,
    "dioceseApplied": false,
    "levels": ["day", "readings", "paschal"],
    "reason": null,
    "officialCalendar": null,
    "regionSource": "chosen",
  },
  // The Pascha of start's year; source is { publisher, title, url } or null.
  "pascha": {
    "date": "2026-04-05",
    "paschalion": "gregorian",
    "source": { "publisher": "…", "title": "…", "url": "…" },
  },
  "days": [
    {
      "date": "2026-11-29",
      "day": {
        /* §4.6 day: season, celebration, rank, color, isSunday, … */
      },
      "readings": {
        /* §4.7 readings (the day's own Mass), or null */
      },
    },
    /* … 7 days in order … */
  ],
  "complete": true,
}
```

- `days` always lists the seven dates. `day` is null for a Church whose calendar Via Fidei has not
  verified, and `readings` is null where its readings are not verified (`calendar.levels` lacks
  `"readings"`) or the day could not be loaded. Another Church is never answered with Roman
  days or readings: show `calendar.message` instead (§4.7 Calendars).
- `pascha` is the Church's Pascha for the year of `start`, or null unless its own source confirms
  that year (§4.7 Calendars).
- `readings.hasText` says whether the full text is in the answer (`sections[].body`); when it is
  false the day carries the references (`sections[].citation`) and `readings.url` (the website's
  page for that day). Show the references and open the link; never invent the text.
- `complete` is true when every day has its full text. A request that names `start` and gets
  such a week is sent with
  `Cache-Control: public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800`
  and a strong ETag (send `If-None-Match` to get `304`). Without `start` the answer means
  "from today" and keeps the daily cache, as does any incomplete week (§1.4 daily group); fetch
  it again the next day to pick up text that has arrived.
- Outside the United States the Latin Church gets the country's own calendar where Via Fidei
  computes it (§4.7 National calendars), else the General Roman Calendar (`calendar.note` says
  so), with the readings shaped as in §4.7 Calendars.
- Signed-in requests (`Authorization` sent) are answered `private` as everywhere (§1.4).

## 5. Type bodies (`body` of §3.2)

Every page-like type shares one shape, the website's detail page in order:

```jsonc
{
  // the small line over the title, in the reader's language ("Doctora de la Iglesia" for a
  // woman), or null: also where that language has no word true of the person ("Blessed")
  "eyebrow": "Bishop · Doctor of the Church",
  "lede": "…", // the summary under the title when no section repeats it, or null
  "ledeLang": "en", // the language the lede is in ("en" until it is translated); null with no lede
  "facts": [
    {
      "label": "Feast day",
      "value": "January 28",
      "valueLang": "en",
      "links": [
        /* optional related items */
      ],
    },
  ],
  "sections": [
    {
      "id": "background",
      "heading": null,
      "headingLang": "en",
      "lang": "en", // the language of the section's own words (its heading's is headingLang)
      "content": {
        "kind": "blocks",
        "blocks": [
          /* §3.4 */
        ],
      },
    },
  ],
}
```

A fact's `label` is in the reader's language. `valueLang` says which language its `value` is in:
`en` for what is told from the stored record (a date, a place, a patronage), and the reader's own
for the values that are translated (a practice's tradition and when it is kept, when a novena is
kept, the visionaries), `en` again while such a translation is pending.

A section's `lang` says which language its words are in, judged section by section as the
website's page marks each one: the reader's own once that section is translated, `en` while it
is still the stored English (a page can hold both, its title translated and a long section
waiting for the translator), and `la` for a text in Latin (a sacrament's form as the Church
keeps it), which must not be read in an English or French voice; on the Latin site that is
`la` too, and English there is `en`. The `days` of a novena are judged one by one as well: each
day carries its own `lang`, since a novena whose first days are translated keeps the rest in
English. `ledeLang` says the same of the lede. On the English site all of them are `en`.

`content.kind` is one of:

| kind          | shape                                                                                                                                                                                                                       |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `blocks`      | `{ blocks: Block[] }` (§3.4)                                                                                                                                                                                                |
| `list`        | `{ items: string[], ordered: boolean }`                                                                                                                                                                                     |
| `pairs`       | `{ pairs: [{ label, value }] }` (a sacrament's matter then form)                                                                                                                                                            |
| `disclosures` | `{ items: [{ eyebrow, title, body: Block[], lang, prayAlong?, authorizedTextUrl? }], dayTitlesAreIntentions? }`: accordions (novena days, each in its own `lang`; the two novena fields are described under `novena` below) |
| `steps`       | `{ steps: [{ order, title, body: Block[] }] }`: open, numbered steps (guides, a liturgical rite's order)                                                                                                                    |

Fact labels and headings are in the reader's language where the dictionaries have them
(`headingLang` says which); fact values are the stored record's words (English today).

| `type`               | Sections (in order) and extra fields                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `prayer`             | Not the shared shape: `{ prayerType, isLitany, category, categoryLabel, prayer: PrayerText (each variant also has mentions), namedPrayers: PrayerText[] }`. The page is the title then the prayer; nothing else is shown.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `saint`              | `biography`, `background` (unheaded). Facts: patronage, feast day, born, died. Extra: `name`, `status` (`saint \| blessed \| venerable \| servant-of-god`), `feastDay: { month, day } \| null`, `patronages[]`. No canonization row; no "fuller biography" pointer.                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `pope`               | `background`. Facts: pontificate and the rest of the pope's page.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `doctor`             | `background`. Eyebrow: the role with "Doctor of the Church". `related`: the saint's page.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `rite`               | `history`, `background`. Facts: family, region, faithful.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `sacrament`          | `theologicalOverview`, `institution`, `matterAndForm` (pairs: matter, form), `minister`, `recipient`, `effects`, `preparation`. Eyebrow: the Catechism's group.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `marian-title`       | `origin`, `theologicalSignificance`, `iconographyNotes` ("Iconography"). Facts include the linked apparition. Extra: `prayers` (unordered).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `apparition`         | `background`, `messageHighlights`. Facts: status, place, year, feast, visionaries, "Under the title". Extra: `visionaries[]`, `approvedStatus`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `novena`             | `purpose`, `intentions`, `days` (disclosures, each with `prayAlong: { kind: "novena", slug, day }` and `authorizedTextUrl`: the https page where those who hold the day's received text publish it, or null; a button beside the day that leaves the app, as on the website: "Authorized text"), `background`. The `days` content also carries `dayTitlesAreIntentions` (boolean): when true (the Divine Mercy Novena) each day's `title` is that day's intention; show it inside the open day under an "Intention" heading, apart from the day's prayers under a "Prayers of the day" heading, as the website does. Facts: begins / ends. Extra: `prayers`. Day meditations and intention prompts are never sent. |
| `devotion`           | `howToPractice` / `practiceInstructions` ("How to practice"), `practiceText` ("Prayer", spoken), `background`. Facts: duration. Extra: `prayers`, `guide` (the step-by-step guide link, or null).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `guide`              | See §5.1.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `spiritual-practice` | `instructions` ("How to practice"), `background`. Facts: tradition, duration, when. Extra: `prayers`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `church-document`    | `bodyExcerpt` (when readable), `keyThemes`. Facts: date, type, issued by. Extra: `documentType`, `fullTextUrl` (the official text; a button that leaves the app).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `liturgical`         | `body` (steps when the text is an order of service), `associatedReadings` ("Readings"). Facts: rank, date, season, related saints. Extra: `kind`, `sequenceLead`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `parish`             | §6.2.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

### 5.1 Guides

```jsonc
{
  "kind": "rosary",
  "eyebrow": "Rosary",
  "lede": "Pray the Rosary step by step.",
  "ledeLang": "en",
  "stepCount": 7,
  "durationMinutes": 20,
  "durationLabel": "About 20 minutes",
  "sections": [
    // each with headingLang and its own lang, as in §5
    { "id": "guide-intro", "heading": null, "lang": "en", "content": { "kind": "blocks" } },
    { "id": "guide-what-you-need", "heading": "What you need", "content": { "kind": "list" } },
    { "id": "guide-when", "heading": "When to pray it", "content": { "kind": "blocks" } },
    { "id": "guide-steps", "heading": "Steps", "content": { "kind": "steps" } },
    { "id": "guide-tips", "heading": "Tips", "content": { "kind": "list" } },
  ],
  "outline": [
    // the page's structure, for compact "jump to" links near the top
    { "id": "guide-steps", "title": "Steps" },
    { "id": "guide-mysteries", "title": "The Mysteries" },
    { "id": "guide-prayers", "title": "Prayers of this guide" },
  ],
  "rosary": {
    // only for Rosary guides
    "todaySet": "glorious", // by `weekday`
    "lang": "en",
    "sets": [
      {
        "key": "joyful",
        "name": "The Joyful Mysteries",
        "days": "Monday and Saturday",
        "mysteries": [
          {
            "number": 1,
            "name": "The Annunciation",
            "scripture": "Luke 1:26-38",
            "fruit": "Humility",
          },
        ],
        "prayAlong": { "kind": "guide", "slug": "how-to-pray-the-rosary", "set": "joyful" },
      },
    ],
  },
  "prayers": [
    /* PrayerText: "Prayers of this guide", each an accordion, in the order prayed */
  ],
  "prayersOrdered": true,
  "prayersHeading": "Prayers of this guide",
}
```

Steps are open, not accordions; a prayer a step names opens in place through `mentions`. A
Rosary guide's `prayAlong` names today's set; other guides pray their prayers in order.

---

## 6. Parishes (one presenter)

Every parish that leaves the server through the API (list rows, near-me rows, search rows,
detail, offline; favorites in part 2) passes through ONE presenter, `presentParish`
(`src/lib/api-v1/present/parish.ts`). A field the parish verification lane withholds
disappears from every endpoint by changing that one file.

### 6.1 Parish summary

```jsonc
{
  "id": "…",
  "type": "parish",
  "slug": "…",
  "title": "Myeongdong Daeseongdang", // transliterated where the script is not the reader's
  "titleOriginal": "명동대성당", // the name as written, or null
  "designation": "cathedral",
  "designationLabel": "Cathedral",
  "place": "Seoul",
  "country": "South Korea", // in the reader's language
  "countryCode": "KR",
  "url": "https://etviafidei.com/parishes/…",
  "location": { "lat": 37.5633, "lon": 126.9873 }, // or null
}
```

### 6.2 Parish detail (`body`)

```jsonc
{
  "name": "Blessed Trinity Catholic Church",
  "nameOriginal": null,
  "nameLang": null, // set when the name is in a script with its own language (ko, ja, zh, …)
  "designation": "parish",
  "designationLabel": "Parish",
  "addressLines": ["10472 Beach Boulevard", "Jacksonville, Florida 32246", "United States"],
  "addressLang": null,
  "location": { "lat": 30.2869, "lon": -81.5389 },
  "directions": {
    "query": "30.2869,-81.5389", // coordinates first, the address when there are none
    "appleMapsUrl": "https://maps.apple.com/?ll=30.2869,-81.5389&q=…",
    "googleMapsUrl": "https://www.google.com/maps/search/?api=1&query=…",
  },
  "attribution": {
    "text": "Map data © OpenStreetMap contributors",
    "url": "https://www.openstreetmap.org/copyright",
  },
  "website": {
    "url": "https://www.blessedtrinity.org/",
    "host": "www.blessedtrinity.org",
    "secure": true,
  }, // or null
}
```

The API shows what the website's parish page shows. Phone, diocese and Mass / confession
times are not sent until each is confirmed against an official source (they will be added,
additively, by the parishes lane). `attribution` is present on every parish that came from
OpenStreetMap and must be shown.

`website` (apps 1.1, December 2026) is the parish's own website, sent only when its address
is confirmed (`website` in the parish's `verifiedFields`, the gate of every confirmed detail;
an unconfirmed one is `null`, as is a stored value that is not an http(s) address). `url` is
absolute (a bare `www.parish.org` reads as https), `host` is its lowercase host (punycode for
a name in another script), and `secure` is false for an http-only site. The apps' Parish tab
shows the site inside the app, locked to that site, and opens an http-only one in the
browser. Detail answers only (`/parishes/{slug}`, `/items/parish/{slug}`, offline); list,
near-me and search rows never carry it.

A website is confirmed either by an official directory or by a scheduled check that keeps
reading the parish websites on file. It confirms one when a page of that site shows the
parish's own address (house number, street and town or postal code) and at least one more
sign agrees (its phone number, its name in the headings, its diocese, a map pin, or an email
at the site's domain). So `website` turns
from `null` to a value over time, for thousands of parishes; each such change moves the
parish's `updatedAt`, so it arrives through the change feed like any other edit. A
confirmed website is never withdrawn by the worker on its own (a later check that fails
is put to the owner), so the apps need not expect one to disappear unannounced. See
docs/operations/parish-website-check.md.

A website whose domain is later taken over (spam), parked, or redirected to a site that does
not name the parish is hidden again, whoever confirmed it: `website` turns back to `null`,
with `updatedAt` moved. It comes back on its own when a later check finds the site healthy.

`designationLabel` is in the requested language ("Parroquia", "Bazylika mniejsza", "堂区"),
and `country` is the country's name in that language. A parish detail's `subtitle` is built
in that language too: its designation, town and country, and its diocese when confirmed.
Its `language.shown` is the requested language. The parish's name is a proper name and
stays as written; a name in another script is transliterated, as before.

---

## 7. Accounts, sessions, favorites, settings (part 2)

All under `/api/v1`, JSON bodies. 🔒 = needs `Authorization: Bearer <accessToken>`; without
a valid one the answer is `401` with `error.reason` `missing_token` or `invalid_token` (then
refresh once, and sign in again if that fails). Cookies are never read or set here, so these
endpoints need no CSRF protection; the website's own cookie routes check `Origin` instead.

### 7.1 Tokens and device sessions

- Tokens are opaque random strings (256 bits, never JWTs): access `vfa_…`, refresh `vfr_…`.
  The server stores only their SHA-256, in one revocable session row per signed-in device.
- `tokens` = `{ accessToken, accessTokenExpiresAt, refreshToken, refreshTokenExpiresAt }`.
  Access tokens last **1 hour**; refresh tokens **60 days**, renewed by every refresh.
- Every refresh replaces **both** tokens. If its answer does not arrive, **ask again with the
  same refresh token**, after a second or after weeks, and as often as it takes: the replaced
  token is granted a pair again for as long as the pair that replaced it has **never been
  used** (no call with its access token, no refresh with its refresh token). There is no
  time limit but the sixty days. Each such answer takes the place of the unused pair before
  it, whose access token then answers 401; an app whose two requests reached the server in
  the wrong order simply refreshes once more with the refresh token it has.
- Once the new pair has been used, the replaced token is a copy: two hold one token. Presenting
  it ends the device's session, and both must sign in again. So does presenting the refresh
  token of a pair that was replaced unused, once a newer pair has been used. The first call
  with a new access token, on 🔒 and public endpoints alike, is what counts as its use, and
  the server writes it down before it answers. So **write a new pair to the Keychain /
  Keystore before the first call with it**: an app that used a pair and then lost it has only
  a copy left.
- **401 from `POST /auth/refresh` is final**: sign out (invalid, expired and reused tokens are
  answered alike, reason `invalid_token`). Anything else (no network, 429, 503) ends nothing:
  keep the tokens and ask again.
- Store tokens in the Keychain / Android Keystore only. Send the access token on 🔒 calls
  and, optionally, on public ones (pray-along then uses the member's voice and speed).
- `device` = `{ name?: string (≤ 80 shown), platform: "ios" | "android", installId?: string }`;
  the name is what the member sees in their device list ("Emma's iPhone"). `installId` is a
  random id (16–128 of `A–Z a–z 0–9 _ -`) the app makes once per install and keeps in the
  Keychain / Keystore; send it on every login and register (see below).

### 7.2 Endpoints

| Method + path                           | Body / query                                                                                                                                                                   | Success                                                                                                                | Errors (`error.reason`)                                                                                                                                                                                                                                                                         |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /auth/registration-token`         | —                                                                                                                                                                              | 201 `{ token, challenge, notBefore, expiresAt }`                                                                       | 429                                                                                                                                                                                                                                                                                             |
| `POST /auth/register`                   | `{ email, password, firstName, lastName, language?, registrationToken, attestation?: { platform, token?, keyId? }, device, agreement, birthMonth, birthYear, parentConsent? }` | 201 `{ user, tokens, agreement, verificationEmailSent }`; the welcome email with link and code (§7.6)                  | 400 (`birth_date_required` / `age_too_young` / `parent_consent_required`, see Age below); 403 `too_fast` / `registration_token_invalid` / `registration_token_used`; 409 `email_taken`; 422 `weak_password` / `placeholder_name`; 429 (`daily_limit` once the day's accounts are used up, §1.6) |
| `POST /auth/login`                      | `{ email, password, device }`                                                                                                                                                  | 200 `{ user, tokens }`                                                                                                 | 401 `invalid_credentials` (the same, in the same time, for an unknown address); 429 (`account_locked`: see below); 403 `account_locked` with `held: true` (see below)                                                                                                                           |
| `POST /auth/refresh`                    | `{ refreshToken }`                                                                                                                                                             | 200 `{ tokens }`                                                                                                       | 401 `invalid_token` (sign out); 503 (ask again)                                                                                                                                                                                                                                                 |
| `POST /auth/logout` 🔒                  | —                                                                                                                                                                              | 204; this device's session ends on the server                                                                          |                                                                                                                                                                                                                                                                                                 |
| `POST /auth/logout-all` 🔒              | —                                                                                                                                                                              | 204; every app session and every website sign-in end (this device too)                                                 |                                                                                                                                                                                                                                                                                                 |
| `POST /auth/forgot-password`            | `{ email, device? }` (the same device object as at sign-in: an install that has signed in to the account before is held less, §1.6)                                            | 202 `{ sent: true }` always (no enumeration); the email links to the website's reset page                              | 400, 429                                                                                                                                                                                                                                                                                        |
| `POST /auth/verify-email` 🔒            | `{ code }`: the 6 digits from the email (`"123 456"` and full-width digits read the same)                                                                                      | 200 `{ user }`, `emailVerified: true` (also when verified already)                                                     | 400 `invalid_code` (+ `triesLeft`) / `expired` / `too_many_tries` (§7.6); 429                                                                                                                                                                                                                   |
| `POST /auth/resend-verification` 🔒     | —                                                                                                                                                                              | 202 `{ sent: true, email }`: a new email (new link and code) in the account's language                                 | 409 `already_verified`; 429; 503 `email_not_sent`                                                                                                                                                                                                                                               |
| `POST /auth/verify-email-link`          | `{ token }` from an incoming `https://etviafidei.com/verify-email?token=…` (no sign-in needed)                                                                                 | 200 `{ verified: true }` (+ `user` with a valid bearer of the same member)                                             | 400 `invalid_link` / `expired` / `used` (§7.6); 429                                                                                                                                                                                                                                             |
| `GET /me` 🔒                            | —                                                                                                                                                                              | `{ user }`                                                                                                             |                                                                                                                                                                                                                                                                                                 |
| `PATCH /me` 🔒                          | `{ firstName?, lastName?, language? }`                                                                                                                                         | 200 `{ user }`                                                                                                         | 400; 422 `placeholder_name`                                                                                                                                                                                                                                                                     |
| `POST /me/password` 🔒                  | `{ currentPassword, newPassword }`                                                                                                                                             | 204; every other session (apps and browsers) ends, this one stays                                                      | 401 `wrong_password`; 422 `weak_password`; 429                                                                                                                                                                                                                                                  |
| `DELETE /me` 🔒                         | `{ currentPassword }`                                                                                                                                                          | 204; the account and everything that is the member's erased at once (§7.4)                                             | 401 `wrong_password`; 429                                                                                                                                                                                                                                                                       |
| `GET /me/sessions` 🔒                   | —                                                                                                                                                                              | `{ sessions: [{ id, device, platform: "ios"\|"android"\|"web", createdAt, lastUsedAt, current }] }`, most recent first |                                                                                                                                                                                                                                                                                                 |
| `DELETE /me/sessions/{id}` 🔒           | —                                                                                                                                                                              | 204 (an app or a browser of this member's)                                                                             | 404                                                                                                                                                                                                                                                                                             |
| `GET /me/favorites` 🔒                  | `?type=&page=&pageSize=` (default 50, max 100)                                                                                                                                 | `{ items: [{ favoriteId, savedAt, item: Summary }], page }`, newest first                                              | 400                                                                                                                                                                                                                                                                                             |
| `PUT /me/favorites/{type}/{slug}` 🔒    | —                                                                                                                                                                              | 200 `{ favoriteId, savedAt }` (idempotent; an old slug saves the item it now means)                                    | 404; 429                                                                                                                                                                                                                                                                                        |
| `DELETE /me/favorites/{type}/{slug}` 🔒 | —                                                                                                                                                                              | 204 (idempotent)                                                                                                       | 429                                                                                                                                                                                                                                                                                             |
| `GET /me/journal` 🔒                    | `?page=&pageSize=&goalId=` (default 50, max 100)                                                                                                                               | 200 `{ items: [JournalEntry], page }`, by `date` newest first, then newest created first (§7.8: pages can be short)    | 400                                                                                                                                                                                                                                                                                             |
| `GET /me/journal/{id}` 🔒               | —                                                                                                                                                                              | 200 `{ entry }`                                                                                                        | 404 `not_found` (unknown, or another member's)                                                                                                                                                                                                                                                  |
| `POST /me/journal` 🔒                   | `{ id?, title, body?, date?, goalId? }` (§7.8)                                                                                                                                 | 201 `{ entry }`; 200 when `id` was used before (§1.8)                                                                  | 400 `invalid_request` + `issues`; 403 `agreement_required`; 404 (`goalId`); 409 `id_taken`; 413 `too_large`; 429                                                                                                                                                                                |
| `PATCH /me/journal/{id}` 🔒             | any of `{ title, body, date }`, with `baseUpdatedAt?` (§7.8)                                                                                                                   | 200 `{ entry }`                                                                                                        | 400; 403 `agreement_required`; 404; 409 `changed_elsewhere` + `entry`; 413; 429                                                                                                                                                                                                                 |
| `DELETE /me/journal/{id}` 🔒            | —                                                                                                                                                                              | 204 (idempotent: an unknown or another member's id deletes nothing and also answers 204)                               | 429                                                                                                                                                                                                                                                                                             |
| `GET /me/readings` 🔒                   | `?page=&pageSize=` (default 50, max 100)                                                                                                                                       | 200 `{ items: [{ savedId, savedAt, date, church, mass, variant, title }], page }`, newest saved first (§7.9)           | 400                                                                                                                                                                                                                                                                                             |
| `PUT /me/readings/{date}` 🔒            | `?church=&mass=&variant=`, body `{ title }` (§7.9)                                                                                                                             | 200 `{ savedId, savedAt }` (idempotent; saving again updates the title)                                                | 400; 403 `agreement_required`; 413; 429                                                                                                                                                                                                                                                         |
| `DELETE /me/readings/{date}` 🔒         | `?church=&mass=&variant=`                                                                                                                                                      | 204 (idempotent)                                                                                                       | 400; 429                                                                                                                                                                                                                                                                                        |
| `GET /me/prayer-days` 🔒                | —                                                                                                                                                                              | 200 `{ days: ["YYYY-MM-DD", …] }`: every day kept, newest first (§7.10)                                                |                                                                                                                                                                                                                                                                                                 |
| `PATCH /me/prayer-days` 🔒              | `{ clear?, remove?, add? }` (§7.10)                                                                                                                                            | 200 `{ days }`: every day kept afterwards (idempotent)                                                                 | 400; 403 `agreement_required` (only with `add`); 413; 429                                                                                                                                                                                                                                       |
| `/me/goals`, `/me/goals/{id}`, … 🔒     | the eleven goals endpoints, in §7.11                                                                                                                                           | a member's goals and their steps                                                                                       | §7.11                                                                                                                                                                                                                                                                                           |
| `/me/milestones`, … 🔒                  | the three milestones endpoints, in §7.12                                                                                                                                       | a member's milestones                                                                                                  | §7.12                                                                                                                                                                                                                                                                                           |
| `GET /me/settings` 🔒                   | —                                                                                                                                                                              | `Settings` (§7.3)                                                                                                      |                                                                                                                                                                                                                                                                                                 |
| `PATCH /me/settings` 🔒                 | any subset of `Settings`, `myParish` as `{ id }` or `null`, `myParishWithdrawn` only as `null` (dismiss)                                                                       | 200 `Settings`                                                                                                         | 400 (unknown field or value); 422 (no published parish has that id)                                                                                                                                                                                                                             |
| `PUT /me/photo` 🔒                      | the photo: its bytes as the body (`Content-Type: image/jpeg`, …), or `{ dataUrl }` (§7.7)                                                                                      | 200 `{ user }` with the new `photoUrl`; the photo it replaces is deleted                                               | 400 (`empty`, bad JSON or data URL); 403 `agreement_required`; 413 `too_large`; 422 `unsupported_type` / `heic_unsupported` / `too_many_pixels` / `invalid_image`; 429; 503 `busy` / `photo_unavailable`                                                                                        |
| `DELETE /me/photo` 🔒                   | —                                                                                                                                                                              | 200 `{ user }`, `photoUrl: null` (also when there was none); the photo is deleted                                      | 429                                                                                                                                                                                                                                                                                             |
| `GET /photos/{key}`                     | — (no token: the address `photoUrl` gives)                                                                                                                                     | the photo (`image/jpeg`), §7.7                                                                                         | 404                                                                                                                                                                                                                                                                                             |
| `GET /pray-along` with 🔒               | as §4.11                                                                                                                                                                       | `voice` / `rate` the request leaves out are the member's saved ones                                                    |                                                                                                                                                                                                                                                                                                 |
| `POST /support`                         | `{ name, email, subject, message, locale?, channel }`, 🔒 optional (§7.13)                                                                                                     | 201 or 202; its answers are its own (§7.13)                                                                            |

`user` = `{ id, email, emailVerified, firstName, lastName, language, createdAt, photoUrl }`.
`photoUrl` is the profile photo's address (§7.7), or `null` when the member has none (show the
initials). Every endpoint that answers `user` sends it (`/me`, `PATCH /me`, `/auth/login`,
`/auth/verify-email`, `/auth/verify-email-link`, `/me/photo`); after `/auth/register` it is `null`.

Registration: ask for a registration token when the sign-up screen opens and send it back
with the form. It is refused sooner than 3 seconds after it was issued (`notBefore`; ask
again or wait), after 30 minutes, or a second time. The server makes no check of the device:
`attestation` is a place in the request for one, nothing looks at it, no limit depends on it,
and an app need not send it (`src/lib/auth/app-attestation.ts`).

What sign-up counts, in the order it is counted (the numbers are in §1.6): a request refused
for its own answers (a 400, a 422, an old Agreement, a registration token that is not good)
takes nothing, not even the token, so the same one may come back with the corrected answer;
then one of the connection's hourly tries and the token, which is all that `email_taken`
costs; then, only for an account that is about to be made, a place in the day of the
connection and of the apps together, given back when no account comes of it. An account that is
made gives its hourly try back, so the people of one hall never use up each other's. When a
day's places are used up the answer is 429 with the reason `daily_limit`, and `Retry-After` is
the true wait.

Age (owner, 2026-12-04; Agreement section 4; the website's form asks the same): the
sign-up sends `birthMonth` (an integer 1 to 12) and `birthYear` (a four-digit integer), and
`parentConsent: true` when a parent or guardian agrees. Age is counted from the server's
year and month in UTC, a birthday in the current month counting as not yet reached:
`age = currentYear - birthYear - (birthMonth >= currentMonth ? 1 : 0)`. The refusals are
`400` with `code: "invalid_request"` and their own `reason`, checked right after the body is
read, before the Agreement, the registration note or any daily cap is spent, so the app can
correct the answer and send the same request again:

```json
{ "error": { "code": "invalid_request", "message": "…", "reason": "age_too_young" } }
```

| `error.reason`            | When                                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------------ |
| `birth_date_required`     | either is missing, not an integer (`"5"` is not), out of range, or a month that has not come yet |
| `age_too_young`           | under 13 (no account, whatever else is sent)                                                     |
| `parent_consent_required` | 13 to 17 and `parentConsent` is not exactly `true`; an adult's `parentConsent` is ignored        |

The month, the year and the box are never stored (not with the account, not with the
Agreement record) and never logged; neither is a refusal. Show the parent's box when the
answer gives 13 to 17, and also whenever the server answers `parent_consent_required` (at the
turn of a month the phone's date and the server's can differ).

Sign-in: only wrong passwords count against an account's `loginAccount` limit. While an
account is at it, only installs that have signed in to it before (by `device.installId`)
may sign in; any other gets 429 `account_locked` with `Retry-After`. Say that the account is
held for a few minutes after many wrong passwords, and offer "Forgot password": a reset
ends the hold at once.

An account that an admin has put on hold answers the right password with 403 `forbidden`,
`held: true` and `reason: "account_locked"`. Show `error.message`: with `held: true` it is one
sentence in the reader's language that names support's address. (`account_locked` is the one
reason the apps to 1.5.1 know that says the account is held. They offer "Forgot password"
beside it, and the website's reset page ends on the same sentence.) Holding an account ends all
its sessions at once, so an app that was logged in gets 401 `invalid_token` from its next
refresh and logs out. Nothing the member saved is removed.

Favorites cover every type of §2.1. Each is kept by the item's `id`, so a renamed slug never
loses it (the list answers with the current slug), and a favorite of a duplicate merged into
another item moves to the item kept.

A favorite whose item was withdrawn, with nothing taking its place, stays in the list with
`withdrawn: { reason }` (`reason` as §4.4 for a parish, else `null`) and the item's last
summary. An app shows it as "no longer listed" and lets the member remove it; it does not drop
it silently.

### 7.3 Settings

```json
{
  "language": "es",
  "prayerLanguage": "la",
  "theme": "system",
  "audioVoice": "female",
  "audioRate": 1.25,
  "myParish": { "…": "a parish Summary (§6.1)" },
  "myParishWithdrawn": null
}
```

- `language`: the interface language (one of the 12; the same as `PATCH /me` `language`).
- `prayerLanguage`: the prayer language chosen on a prayer (`la`, `el`, `en`, `es`, `it`,
  `fr`, `pt`, `de`, `pl`), or `null` for the reader's own language. The website's chips read
  and save the same value for a signed-in member.
- `theme`: `light` | `dark` | `system` (the website honours light and dark; `system` is the
  apps' "Same as phone").
- `audioVoice`: `female` | `male`; `audioRate`: `1` | `1.25` | `1.5`.
- `myParish`: the member's parish, kept by id (and its slug at the time), shown as a parish
  summary, or `null`. A parish no longer published reads as `null`; one whose place another
  parish took reads as that parish.
- `myParishWithdrawn`: `null`, or `{ id, name, nameOriginal, reason }` when the member's parish
  was withdrawn and nothing took its place (`reason` as §4.4, or `null`). The app says "Your
  parish, <name>, is no longer listed" and asks them to choose again. It stays until the member
  chooses a parish (`PATCH myParish: { id }`) or dismisses it (`PATCH myParishWithdrawn: null`);
  a `PATCH myParish: null` does not clear it. Dismissing also clears a `myParish` that still
  points at the withdrawn parish. If the parish is restored or another takes its place, it reads
  as `myParish` again. `PATCH myParish: null` then clears it like any parish. Apps send `myParish` in a PATCH only when the
  member changed it.
- `church`: the Church whose calendar the member chose (a value of `/api/v1/calendars`; the
  old `syroMalabar`/`syroMalankara` spellings are accepted on PATCH), or `null` if never chosen.
  `country`: the country they chose for it, or `null` for automatic (from the time zone; the
  location is never used for it).
  Kept in their own record (CalendarPreference); a PATCH stores only the fields it names.
  Reminders stay on the device for now.

### 7.4 Deleting an account

`DELETE /me` (and the website's Settings → Account → Delete account) erases at once: the
account with the name and email address, journal entries, goals and their checklists,
milestones, the days prayed (the prayer streak, §7.10), favorites, saved readings, settings and
profile photo, set on the website or in an app (unless another account uses the same image),
every app and website session, outstanding reset and verification links, the member's name,
address and connection details in the audit log, and the member's Via Fidei support
conversations. Only a record that an account was deleted, by
its id, is kept. The public explanation, required by Google
Play, is `https://etviafidei.com/account-deletion`; apps lead there as that page and the
Agreement (sections 16(a) and 38) say: Profile, Account management, Delete account, confirm,
password.

---

### 7.5 The Via Fidei Agreement

One agreement (Terms of Use, Privacy Policy, Giving; English governs) is accepted with the
Agreement screen (docs/legal/implementation.md §4): at sign-up, and once on each platform at the
first sign-in there, and again when a new material version is published. A non-material version
(a correction or clarification, `material: false`) asks no one again: an acceptance of an earlier
version keeps counting while every version since it is non-material (implementation.md §6).

It is one stored, hashed text, which members meet as two pages: the **Terms & Conditions** (the
opening, Part 1 and Part 3, `termsUrl`) and the **Privacy Policy** (Part 2, `privacyUrl`). `url` is
the complete text. Section 2 of it says that agreeing to the Terms & Conditions is also agreeing to
the Privacy Policy, and is the explicit consent to keep what a member saves. So one control is
enough: an empty checkbox, **"I Agree with Terms & Conditions"**, whose words are in
`screen.terms` (below).

`GET /api/v1/agreement?locale=xx` (or `lang`; public, `content` cache, ETag):

```jsonc
{
  "version": "2026-12-30", "effectiveDate": "2026-12-30",
  "sha256": "…64 hex…",            // of the governing English text: what an acceptance names
  "locale": "en", "requestedLocale": "en", "translated": false,
  "shownSha256": "…",              // of the text shown (the language's own, else the English)
  "title": "Via Fidei Agreement", "material": true, // true: everyone accepts it again
  "changeSummary": "…",            // what changed, in one line, in the language of the text shown; or null
  "changes": [                     // since 1.4: every version so far, newest first, in the same language
    { "version": "2026-12-30", "effectiveDate": "2026-12-30", "material": true, "changeSummary": "…" },
    { "version": "2026-12-12", "effectiveDate": "2026-12-12", "material": true, "changeSummary": "…" },
    { "version": "2026-12-06", "effectiveDate": "2026-12-06", "material": false, "changeSummary": "…" },
    { "version": "2026-12-04", "effectiveDate": "2026-12-04", "material": true, "changeSummary": null }
  ],
  "url": "https://etviafidei.com/agreement", "privacyUrl": "https://etviafidei.com/privacy",
  "termsUrl": "https://etviafidei.com/terms",        // since 1.4
  "screen": { "title": "…", "lead": "…", "keyPointsHeading": "…", "keyPoints": ["…"], "read": "…",
              "agreementCheckbox": "…", "faithCheckbox": "…", "englishGoverns": "…",
              "englishShown": "…" | null, "missing": "…", "submit": "Agree and continue", "accepted": "…",
              "terms": {           // since 1.4: the one control
                "title": "Terms & Conditions", "privacyTitle": "Privacy Policy",
                "checkbox": "I Agree with Terms & Conditions",
                "checkboxParts": { "before": "I Agree with ", "link": "Terms & Conditions", "after": "" },
                "missing": "Check this box to continue.",
                "updatedTitle": "The Terms & Conditions were updated", "changesHeading": "What changed",
                "submit": "Continue", "accepted": "You agreed to the Terms & Conditions." } },
  "sections": [{ "id": "terms-of-use", "number": 1, "heading": "Part 1. Terms of Use", "name": "Terms of Use",
                 "sections": [{ "id": "section-1", "number": 1, "heading": "1. About this Agreement" }] }],
  "body": "# Via Fidei Agreement\n…"   // the exact Markdown hashed; left out with ?body=none
}
```

The full-text screen renders `body` with one heading per part and per section (VoiceOver rotor /
TalkBack headings), not in an external browser. The screen's words come in the reader's language
in `screen`.

**The one control** (the website and the apps from 1.4) is `screen.terms`. `checkbox` is the
checkbox's whole accessible name; `checkboxParts` is the same sentence around its link (joined, the
three parts are exactly `checkbox`), because the link stands first in Korean and Latin, in the
middle in German and last in English. The link opens the Terms & Conditions; it is its own stop for
a screen reader and never checks the box. Pressing the button with the box empty says `missing` next
to the box and moves to it. A member who must agree again sees `updatedTitle`, then
`changesHeading` with everything that changed (below), then the same control and `submit`. The
acceptance is sent exactly as before: **the one box is both consents, so send
`consents: { "agreement": true, "faith": true }`** once it is checked.

**What changed** is told at every update (section 23 of the Agreement), and all of it: the
entries of `changes` whose `version` is after the one the member agreed to last
(`lastAccepted.version` in `/me`, below), newest first, each with its `effectiveDate` when there
is more than one; an entry without a `changeSummary` is left out. `changeSummary` alone is the
newest version's, and says nothing of a material version that a small one has followed. A member
who never agreed to any version (`lastAccepted: null`) is told of the newest `material` one and
what came after it. `changes[0]` is the version in force. While the server cannot read the
earlier versions, `changes` holds that one alone and the answer is `private, no-store`.

**The two boxes** of the apps 1.2 to 1.3.1 take every one of their words from the other fields of
`screen`, and send the same body. So those fields stay, in every language, for as long as such an
app is in use: add beside them, remove none.

**Asked by an app** (its `X-Client: viafidei-ios/<build>` or `viafidei-android/<build>` header,
§1.1), the answer follows the owner's rule that the apps never mention giving (2026-12-04):

- `screen.keyPoints` leaves out the key point about gifts ("Gifts go to Averentium LLC, …"),
  chosen by its stable id `gifts` where the points are defined (`src/lib/legal/key-points.ts`),
  never by its words or its place. Four points remain, in their usual order.
- Each top-level entry of `sections` (one per part) carries `websiteOnly: boolean`, `true` only for
  Part 3 (`id: "giving"`), and, when `true`, `websiteOnlyNote` in the reader's language ("Applies
  only to gifts made on the website"). Show Part 3 folded closed under its heading and that note;
  it stays in the text, which is what an acceptance agrees to.

```jsonc
"sections": [
  { "id": "terms-of-use", "number": 1, "heading": "Part 1. Terms of Use", "name": "Terms of Use", "sections": […], "websiteOnly": false },
  { "id": "privacy-policy", "number": 2, …, "websiteOnly": false },
  { "id": "giving", "number": 3, "heading": "Part 3. Giving", "name": "Giving", "sections": […],
    "websiteOnly": true, "websiteOnlyNote": "Applies only to gifts made on the website" }
]
```

Everything else is the same for both: the version, the effective date, `sha256`, `shownSha256`,
`body` (the Agreement's own words, including its opening list of key points) and the rest of
`screen`. Without the marker (the website, a browser, anyone else) the answer is exactly as above,
with no `websiteOnly`. The answer names `X-Client` in `Vary`
(`Vary: Accept-Language, Authorization, X-Client`), and each variant has its own `ETag`.

`POST /api/v1/agreement/accept` (Bearer; `apiRead`):
`{ "version", "sha256", "shownLocale"?: "en", "consents": { "agreement": true, "faith": true }, "appVersion"?: "1.0.0 (12)" }`
-> `200 { "agreement": <as in /me> }`. A version or hash that is not current: `409`
`{ error: { code: "conflict", reason: "agreement_outdated", version, sha256 } }` (fetch the
Agreement again, empty the box, and show it). A consent not `true`: `400`. Sent again because its
answer was lost, or twice at once, it answers the same and records nothing more: one record for
each version on each platform. The record keeps the version, both
hashes, the languages, the platform (from the device session), the app version, the consents and
a keyed fingerprint of the address, never the address (Agreement section 31(k)).

`GET /api/v1/me` and the `POST /auth/login` and `/auth/register` answers carry
`agreement: { required, version, sha256, accepted: { version, at, platform } | null, lastAccepted: { version, at, platform } | null, acceptedOnThisPlatform, url }`.
`version` and `sha256` are the current ones, what a new acceptance names. `accepted` is the newest
acceptance that still holds, on any platform: of the current version, or of an earlier one while
every version since is non-material (its `version` then names that earlier one). `lastAccepted`
(since 1.4) is the last version the member ever agreed to, whether or not it still holds: after a
material version `accepted` is `null` and `lastAccepted` still says from where to tell what
changed. `null`: they never agreed to any.
`required` is true until such an acceptance has been made in an app of this platform (the
owner's rule: the screen shows the first time on the app, whether or not the website was used).
Show the Agreement screen whenever `required` is true. When it is false and `accepted.version` is
not `version`, a non-material version has been published since: tell the member once on that device
(`screen.terms.updatedTitle`, the effective date and what changed since `accepted.version`, with a
way to read the Terms & Conditions and OK), and ask for nothing. The website does so on Profile.

`POST /api/v1/auth/register` requires `agreement: { version, sha256, shownLocale?, consents }`
(same rules; a stale one is refused with `409 agreement_outdated` before the registration note is
spent; the month and year of birth are checked just before it, §7.2 Age). The account and the acceptance are created in one transaction. `device.appVersion` is
optional and kept on the record.

Until `required` is false, account writes answer `403 { error: { code: "forbidden", reason: "agreement_required", version, sha256, url } }`:
`PATCH /me`, `PATCH /me/settings`, `PUT /me/favorites/{type}/{slug}`, `PUT /me/photo`,
`POST /me/journal`, `PATCH /me/journal/{id}`, `PUT /me/readings/{date}`, `PATCH /me/prayer-days`
when it adds a day, and every `POST` and `PATCH` under `/me/goals` and `/me/milestones`. Reading,
signing out, removing a favorite, the photo, a journal entry, a saved reading, prayer days, a
goal, a step or a milestone, changing the password and deleting the account always work.

### 7.6 Verifying the email address

Owner, 2026-12-05: at sign-up the member is sent a verification email, and the app says so. The
email (in the account's language, in the shared Via Fidei design) carries a **"Verify email"**
button, the link `https://etviafidei.com/verify-email?token=…`, and under it **"Or enter this
code: 123 456"**. Either way verifies the address. Both last **24 hours**; each email has its
own link and code, and every email still within its 24 hours works. Verifying is **never
required**: signing in, the content and every account feature work without it (App Review must
never meet a verification wall). `user.emailVerified` says where the member stands.

| Method + path                    | Auth   | Body        | Success                                                                              |
| -------------------------------- | ------ | ----------- | ------------------------------------------------------------------------------------ |
| `POST /auth/verify-email`        | Bearer | `{ code }`  | 200 `{ user }` (`emailVerified: true`), also when the address was verified already   |
| `POST /auth/resend-verification` | Bearer | none        | 202 `{ sent: true, email }`                                                          |
| `POST /auth/verify-email-link`   | none   | `{ token }` | 200 `{ verified: true }`, plus `user` when a valid bearer of the same member is sent |

Errors are `400` with `code: "invalid_request"` and a `reason`:

```json
{ "error": { "code": "invalid_request", "message": "…", "reason": "invalid_code", "triesLeft": 3 } }
```

| Endpoint                  | `error.reason`   | When                                                                                                       |
| ------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------- |
| `/auth/verify-email`      | `invalid_code`   | the code is not right, or is not six digits (no try taken); `triesLeft` = tries the live codes still allow |
| `/auth/verify-email`      | `expired`        | no code of the account is within its 24 hours (or the account has none: emails from before codes)          |
| `/auth/verify-email`      | `too_many_tries` | every live code has had its 5 tries; the code no longer works, **the link in the same email still does**   |
| `/auth/verify-email-link` | `invalid_link`   | no such link (mistyped, cut short, or removed after its 24 hours)                                          |
| `/auth/verify-email-link` | `expired`        | the link is past its 24 hours and the address is not verified                                              |
| `/auth/verify-email-link` | `used`           | the link was used but the address is not verified (not expected; say so and offer Resend)                  |

Others: `401` without a valid bearer (the code and Resend); `409 already_verified` (Resend);
`503 email_not_sent` (Resend: the email could not be sent; try again later); `429 rate_limited`
with `Retry-After` for each limit below. A right code from any of the account's emails still
within its 24 hours verifies the address and ends every other link and code of the account. A
link used before, or past its 24 hours, for an address that is verified anyway answers `200`.

| Limit                                                               | Keyed by                | Endpoints (the website's own form and page share the same counts)                             |
| ------------------------------------------------------------------- | ----------------------- | --------------------------------------------------------------------------------------------- |
| `emailCodeAccount` 10 / 15 min and `emailCodeAccountDaily` 20 / day | account                 | `POST /auth/verify-email`: real tries only (six digits with a live code left), right or wrong |
| `emailCodeNetwork` 600 / 15 min                                     | IP (an IPv6 /64 as one) | `POST /auth/verify-email`: every request, malformed ones included                             |
| `emailVerification` 5 / hour and `emailVerificationDaily` 10 / day  | account                 | `POST /auth/resend-verification`                                                              |
| `emailVerificationMailboxDaily` 30 / day                            | mailbox (§1.6)          | `POST /auth/resend-verification`, with the emails the apps' new accounts send by themselves   |
| `emailVerificationNetwork` 60 / hour                                | IP (an IPv6 /64 as one) | `POST /auth/resend-verification`                                                              |
| `emailVerificationSiteDaily` 500 / day                              | the whole service       | `POST /auth/resend-verification`                                                              |
| `emailVerificationLink` 600 / hour                                  | IP (an IPv6 /64 as one) | `POST /auth/verify-email-link`                                                                |

Each code also stops after **5 tries** of its own (taken before the comparison, so requests sent
together cannot get more); the link in the same email keeps working. Check that the code is six
digits before sending it, as the website does: a malformed code takes no try at a code and none
from the account, but it does count against the connection's limit. A Resend that any of its
limits refuses takes nothing from the others, and `Retry-After` says when it will be let through.

**The screen after `POST /auth/register`** (201):

- Title "Verify email" (`site:auth.verify.title`).
- When `verificationEmailSent` is `true`: "We have sent a verification email to <user.email>.
  Open it and select Verify email, or enter the 6-digit code below." (`site:auth.verify.code.sent`,
  `{email}` = `user.email`). When it is `false`: `site:auth.verify.code.notSent`, and Resend is
  the way on. It is `false` when the email could not be sent, and when the day's automatic
  emails are used up (§1.6): the account is made and signed in as always, and no link or code
  exists until the member asks with Resend, which has an allowance of its own. So after a
  `false` never say that an email was sent until a Resend has answered 202, also when the screen
  is opened again later from the profile.
- Opened later, when every email has run out (the code answers `expired`), lead with
  `site:auth.verify.code.leadExpired` instead ("Your verification email has expired or could not
  be sent. Select Resend verification email to get a new link and code.").
- One code field: label "6-digit code" (`site:auth.verify.code.label`), number pad; in React
  Native `textContentType="oneTimeCode"` (iOS offers the code from Mail) and
  `autoComplete="sms-otp"` on Android; a "Verify" button (`site:auth.verify.code.submit`) sends
  `POST /auth/verify-email { code }`. Do not submit on its own when the sixth digit is typed.
- "Resend verification email" (`site:auth.verify.resend`) sends `POST /auth/resend-verification`;
  on 202 say `site:auth.verify.code.resent` (`{email}` = the answer's `email`) as a polite
  announcement (iOS `.announcement`, Android live region).
- "Not now" (`site:auth.verify.code.later`) goes on into the app. Offer the same screen later
  from the profile while `emailVerified` is false ("Enter the 6-digit code",
  `site:auth.verify.code.enterCode`).
- Success: "Your email is verified. Thank you!" (`site:auth.verify.success`), announced and
  focused, then "Continue" (`site:auth.verify.code.continue`). Keep the answer's `user`.
- A refusal of the code itself (`invalid_code`, or not six digits) is written under the field and
  takes the screen reader back to it: the field says it with its own name, and nothing is
  announced besides. Any other refusal stands directly above Verify and is announced once:
  `invalid_code` → `site:auth.verify.code.wrong`, or when `triesLeft` is 2 or fewer
  `site:auth.verify.code.wrongLeft.<plural category>` with `{count}` = `triesLeft` ("That code is
  not right. You have 2 tries left."); `site:auth.verify.code.format` before sending when it is
  not six digits; `expired` → `site:auth.verify.code.expired`;
  `too_many_tries` → `site:auth.verify.code.tooManyTries`; 429 → `site:auth.verify.code.rateLimited`;
  Resend 429 → `site:auth.verify.resendRateLimited`, 503 → `site:auth.verify.resendDeliveryFailed`.

The words are the website's, in all twelve languages, through the apps' site-dictionary sync
(keys `site:auth.verify.*`).

**The "Verify email" link** opens the app when it is installed (§1.3), and otherwise the
website's page, which verifies it in the browser. The app is opened with
`https://etviafidei.com/verify-email?token=<token>`:

1. Route `/verify-email` to the verification screen and keep its `token` query item (only that
   one); a `/verify-email` link without a token opens the code screen if signed in, else Today.
2. Send `POST /auth/verify-email-link { token }`. No sign-in is needed (the link is the proof);
   send the bearer when signed in, and the answer then includes the member's `user`.
3. 200 `{ verified: true }`: "Your email is verified. Thank you!" (`site:auth.verify.success`).
4. 400: `invalid_link` → `site:auth.verify.invalidToken`; `expired` → `site:auth.verify.expiredToken`;
   signed in, where Resend stands under it, the apps name that button instead (their own word); `used` → `site:auth.verify.usedToken`. 429 →
   `site:auth.verify.code.rateLimited`.

Never write the incoming URL (it holds the token) to crash reports, analytics or logs.

A phone learns of a claim from the two files of §1.3: iOS when the app is installed or updated,
and from Apple's own copy, renewed within about a day; Android when the app is installed or
updated. Every build that can be installed (TestFlight, internal testing and the stores, from
1.0.0 (1) on) has the page. A build without it would open on its first page and verify nothing,
and on that phone the link would never reach the browser: so an app keeps `/verify-email` for
as long as the link is claimed.

Still to check on a real iPhone: whether Mail's one-time-code AutoFill offers the code in the
spaced form the email shows ("123 456").

### 7.7 Profile photo

The Profile tab shows and changes the account's photo, the same photo the website's profile
shows (one account, one photo: a change in an app is on the website at once, and the other way
round). It is kept exactly as the website keeps its own (`POST /api/profile/avatar`): one
image, stored in the database with the account, replaced and deleted the same way, with the same
audit records (`profile.avatar.set` and `profile.avatar.clear`, marked `via: "app:ios"` or
`"app:android"`) and one shared limit per account.

**`photoUrl`** (in `user`) is an absolute https address on the server that answered,
`https://etviafidei.com/api/v1/photos/<id>.<signature>`, or `null`. It loads **without a token
or cookie**, so an image view can show it directly; the signed address is the key, and only the
member is given it, so never log it, share it or put it in a crash report. The answer is the
image (`image/jpeg` for a photo set in an app or with the website's picker; one sent to the
website another way may be `image/png` or `image/webp`) with
`Cache-Control: private, max-age=31536000, immutable`, an `ETag` (send `If-None-Match`: 304)
and `Cross-Origin-Resource-Policy: same-origin`; it counts against `apiRead` (§1.6) like any
other request. An address always names the same image: a new photo gets a new address. A photo that
is removed or replaced, or whose account is deleted, answers `404` at once, unless another
account shows the very same image (two members who upload byte-for-byte the same picture share
one stored photo, and so one address, which answers until neither shows it); drop the cached
image when `photoUrl` changes or turns `null`. A member who chose an image from the site's own
library on the website gets that image's own https address.

**`PUT /me/photo`** 🔒 (needs the accepted Agreement, like every account write) sets the photo.
Send either

- the image itself as the body, with any `Content-Type` but JSON or multipart (`image/jpeg`,
  `image/png`, `image/webp`, `image/heic` or `application/octet-stream`), or
- `Content-Type: application/json` with `{ "dataUrl": "data:image/jpeg;base64,…" }`, the shape
  the website's own picker sends. Whitespace and line breaks in the base64 are ignored and do
  not count toward the limit, which is on the image decoded from it; the JSON body itself may
  be up to 720,896 bytes (the website's own limit for this body), and a longer one is refused
  without being read.

The server never trusts the `Content-Type` or the data URL's label: what the photo is, is read
from its bytes. It then

1. takes **JPEG, PNG, WebP or HEIC/HEIF** of at most **350 KB** (358,400 bytes of image, the
   website's own limit; a larger image body is refused without being read). Not AVIF: an AV1
   picture in a HEIF file is refused before it is decoded, whatever brands the file carries;
2. reads the picture's size from its header before decoding anything, and refuses one of more
   than **25 megapixels**;
3. decodes it (the first frame of an animated WebP), turns it the right way up (EXIF
   orientation), cuts the centred square, scales it to **512 × 512** (a smaller picture is not
   scaled up), puts any transparency on white, and
4. writes a new sRGB **JPEG** (quality 85, lowered in steps to 50 to keep it under 200 KB) from
   the pixels alone: **no EXIF, GPS position, camera, date, XMP, IPTC or ICC profile** of the
   original is kept;
5. stores it in place of the old photo, which is deleted at once (unless another account shows
   the same image), and answers `200 { "user": { …, "photoUrl": "https://…" } }`.

HEIC: the server reads HEIF, but its image library has no HEVC decoder, and an iPhone's HEIC is
HEVC, so such a photo answers `422 heic_unsupported`. **The apps send JPEG**: pick with
`preferredAssetRepresentationMode: "compatible"` (iOS hands over a JPEG), then make the square
and scale it on the device as the website's picker does (expo-image-manipulator: crop the centred
square, resize to 512 × 512, save as JPEG at 0.82 with `base64: true`, about 60–140 KB) and send
`{ dataUrl: "data:image/jpeg;base64," + base64 }`. The server still does all of the above to it.

**`DELETE /me/photo`** 🔒 removes the photo and deletes it (unless another account shows the same
image), and answers `200 { "user": { …, "photoUrl": null } }`, also when there was no photo. It
works before the Agreement is accepted, like deleting the account.

| Status | `error.code`      | `error.reason`       | When                                                                                        |
| ------ | ----------------- | -------------------- | ------------------------------------------------------------------------------------------- |
| 400    | `invalid_request` | `empty`              | no photo in the body                                                                        |
| 400    | `invalid_request` | (none; `issues`)     | the JSON is not valid, has other fields, or `dataUrl` is not a base64 data URL; multipart   |
| 401    | `unauthorized`    | `missing_token` …    | no valid access token (§7)                                                                  |
| 403    | `forbidden`       | `agreement_required` | `PUT` only: the current Agreement is not accepted on this platform (§7.5)                   |
| 413    | `too_large`       | `too_large`          | an image over 350 KB, or a JSON body over 720,896 bytes; `error.limitBytes: 358400`         |
| 422    | `unprocessable`   | `unsupported_type`   | the bytes are not JPEG, PNG, WebP or HEIC/HEIF, whatever the label (GIF, any AVIF, SVG, …)  |
| 422    | `unprocessable`   | `heic_unsupported`   | an HEVC HEIC (send JPEG, above)                                                             |
| 422    | `unprocessable`   | `too_many_pixels`    | more than 25 megapixels                                                                     |
| 422    | `unprocessable`   | `invalid_image`      | the image cannot be read (cut short, damaged, or not what it begins as)                     |
| 429    | `rate_limited`    |                      | `mediaUpload`: 10 photo changes a minute per account, the website's included; `Retry-After` |
| 503    | `unavailable`     | `busy`               | many photos are being made at this moment; `Retry-After: 5`                                 |
| 503    | `unavailable`     | `photo_unavailable`  | photos cannot be made on the server right now; try later                                    |

The app shows its own words for these (the website's are `site:profile.avatar.saving`, `.saved`,
`.error`, `.unsupported` for `unsupported_type`, `heic_unsupported` and `invalid_image`, and
`.tooLarge` for 413 and `too_many_pixels`). Deleting the account (§7.4) deletes the photo with
everything else, wherever it was set.

### 7.8 Journals

The member's journal, the same entries as the website's Profile > Journal (one account, one
journal: an entry written in an app is on the website at once, and the other way round). All
routes are 🔒; none is ever cached.

`JournalEntry` = `{ id, title, body, date, createdAt, updatedAt, isFavorite, goalId }`.

- `title`, `body`: plain text. Formatting is Markdown-style marks typed into the text, exactly
  the marks the website's editor inserts (`**bold**`, `_italic_`, `## ` heading, `> ` quote,
  `- ` bullet, `1. ` numbered), so the text reads the same everywhere.
- `date`: `"YYYY-MM-DD"`, a calendar date with no time zone. It is the date the member gave the
  entry (the apps' "Date", today by default; the website sends the writer's own day with every new
  entry), or, for an entry that has none (made on the website before 1.4, or sent without `date`),
  the UTC date of `createdAt`. The website shows and sorts by this same date everywhere: the
  journal, the printed entry, a goal's entries and Completed Goals.
- `isFavorite` is the website's Favorite mark. The API shows it and never changes it.
- `goalId` is the goal the entry was written with (§7.11), or `null`. It is given when the entry
  is created and never changed; deleting the goal keeps the entry and makes it `null`.
- `updatedAt` is the time of this version of its words: it moves, always to a later time than
  before, when the title, text or date is changed, and not when the entry is marked a Favorite.

**List.** `GET /me/journal?page=&pageSize=` answers `{ items, page }` (`page` as §1.7) ordered by
`date` newest first, then by `createdAt` newest first. With `&goalId={id}` it lists one goal's
entries only (none when that goal is not the member's own).

An entry can be very long, so a page also ends where its entries come to about 1 MB of text: it
then holds fewer than `pageSize`, and the next page begins with the entry after them. An everyday
journal never comes near that. `page.count` counts the pages as they are, for the `pageSize` that
was asked for, so read on until `page.count` and keep to one `pageSize` while doing so.

**Create.** `POST /me/journal` with `{ id?, title, body?, date?, goalId? }`, answered
`201 { entry }`, or `200 { entry }` when the member's own entry has that `id` already (§1.8). A
`goalId` that is not one of the member's own goals is `404 not_found`, and nothing is saved; a
goal deleted in the very moment of saving leaves the entry saved without it. Writes need the
Agreement (`403 agreement_required`) and share the website's journal limit: 30 writes a minute per
account (`userWrite`, key `journal:<id>`), then `429` with `Retry-After`.

**Change.** `PATCH /me/journal/{id}` with any of `{ title, body, date }` (at least one), answered
`200 { entry }`. Fields not sent are left as they are. Another member's id is `404 not_found`, as
is an id that does not exist.

**Newer words.** An entry can be open on the website and on a phone at once, or a change can wait
on a phone that has no internet. So send `baseUpdatedAt` with it, the `updatedAt` of the version
the change was made on, exactly as the API gave it. When the entry has a newer version by then,
nothing is saved, and the answer is that version:

```json
{
  "error": {
    "code": "conflict",
    "reason": "changed_elsewhere",
    "message": "There is a newer version than the one this change was made on.",
    "entry": { "id": "c0f1e2d3…", "title": "…", "updatedAt": "2026-12-12T09:05:00.000Z" }
  }
}
```

`entry` is the whole `JournalEntry`, as `GET` gives it. Where the two changes do not touch the
same field, send yours again with the `updatedAt` of that one, and both stay. Where they do, ask
the member. Words that are there already are no change, so the same request sent again after an
answer that was lost is a `200` with the entry as it stands. Looking and saving are one step: no
other change comes between them. Without `baseUpdatedAt` the last write wins, as it does for the
versions of the apps that do not send it.

**Delete.** `DELETE /me/journal/{id}` answers `204` whether or not the entry existed, and never
deletes another member's entry. Like removing a favorite it works before the Agreement is
accepted.

| Field   | Rule (a `400 invalid_request` with `error.issues: [{ path, message }]` when broken)                            |
| ------- | -------------------------------------------------------------------------------------------------------------- |
| `title` | required; trimmed; 1 to 200 characters                                                                         |
| `body`  | at most 100,000 characters; may be empty                                                                       |
| `date`  | a real calendar date, `1970-01-01` to `2099-12-31`; optional                                                   |
| both    | cleaned as the website cleans them: CRLF becomes LF, NUL characters and half-emoji are removed before counting |

**Size.** A journal request body may be up to **640 KB** (the website's limit: an entry within
its field limits always fits, even full of characters JSON writes as six bytes). Above that:
`413 too_large` with `error.limitBytes`, whether the length is declared or only found by
reading. The body must be `application/json`.

### 7.9 Saved readings

The day's readings a member saved (Saved > Readings in the apps). Only the reference and the
title are kept, never the readings' text; the app opens the saved day with `GET /readings`. The
automatic week of readings an app downloads for offline is not saved readings and never appears
here. Deleting the account (§7.4) deletes them.

A reading is named as `GET /readings` names it: `{date}` in the path (`YYYY-MM-DD`, 1970 to
2099), `church` (a value of `/calendars`, default `roman`; send the one the app sends to
`GET /readings`), `mass` (`vigil` or `day`, optional) and `variant` (a formulary key,
optional). Each of the four is part of the identity: the same day under another Church, or
the vigil and the day Mass, are separate saved readings. Validation is the same as
`GET /readings`: `400 invalid_request` with `issues`.

- `GET /me/readings?page=&pageSize=` answers `{ items, page }`, newest saved first. An item is
  `{ savedId, savedAt, date: "YYYY-MM-DD", church, mass: string | null, variant: string | null, title }`.
- `PUT /me/readings/{date}?church=&mass=&variant=` with `{ title }` (what the day was called,
  "Second Sunday of Advent"; at most 200 characters; trimmed; missing is empty) answers
  `200 { savedId, savedAt }`. It is idempotent: saving again keeps the one row and its
  `savedAt`, and brings the title up to date. Needs the Agreement (`403 agreement_required`);
  the `savedItem` limit (60 a minute per account, shared with favorites) gives `429`. A body over
  16 KB is `413 too_large`.
- `DELETE /me/readings/{date}?church=&mass=&variant=` answers `204` whether or not it was saved,
  and works before the Agreement is accepted.

### 7.10 Prayer days

The days a member prayed, for the apps' prayer streak: one calendar date for each day, and
nothing else (not what was prayed, nor when, nor where). The server keeps the dates so that the
streak follows the account to a new phone; **the app works out the number**. Both routes are 🔒,
and neither answer is ever cached.

- `GET /me/prayer-days` answers `{ "days": ["2026-12-11", "2026-12-10"] }`: every day kept, newest
  first, each once, with no pages.
- `PATCH /me/prayer-days` with `{ clear?: true, remove?: ["YYYY-MM-DD"], add?: ["YYYY-MM-DD"] }`
  does what is sent in that order, whatever order the body has: every day cleared, then days
  removed, then days added, all of it or none of it. It answers `200 { days }`, every day kept
  afterwards. Sending the same change again does no harm, so an app repeats it after a lost answer.

A day is the date on the member's own phone when they prayed, with no time zone. `remove` and
`add` take at most 400 dates each, each a real date from `1970-01-01` to `2099-12-31` (else
`400 invalid_request` with `issues`, and nothing is changed). A date to add that is later than
today everywhere on earth (a phone with a wrong clock), or more than 400 days ago, is left out
without an error, so it never stops the others. Removing a date that is not kept does nothing.
The dates travel only in the body, never in an address.

Writes have the `savedItem` limit, 60 a minute per account, one count with favorites and saved
readings; over it `429`. A body over 16 KB is `413 too_large`. Adding a day needs the Agreement:
`403 agreement_required`, and nothing of that request is done, so while `required` is true (§7.5)
send `clear` and `remove` without `add`, which always work.

**Kept for** as long as the streak runs, however long that is: the days of a streak are deleted,
all together, once its last day is more than 60 days ago (the server's daily clean-up). Days an
app kept to itself for that long, offline, can therefore reach a server that no longer has the
days before them. Send every day of the running streak the phone knows, not only the new one,
whenever the answer lacks any of them. Deleting the account (§7.4) deletes every day.

### 7.11 Goals

The member's goals, the same ones as the website's Profile > Goals (one account, one list: what
is changed in an app is on the website at once, and the other way round). All routes are 🔒; none
is ever cached.

```jsonc
// Goal
{
  "id": "c0f1e2d3…",
  "title": "Pray the Rosary every day",
  "description": "After dinner", // or null
  "status": "active", // "active" | "archived" | "completed"
  "dueDate": "2026-12-25", // a calendar date with no time zone, or null
  "completedAt": null, // when it was finished, for a completed goal
  "checklist": [{ "id": "c4b5a6…", "label": "Find the beads", "isCompleted": false }],
  "createdAt": "2026-12-12T09:00:00.000Z",
  "updatedAt": "2026-12-12T09:00:00.000Z", // the latest change to the goal or to a step it still has
}
```

Whether an active goal is overdue is for the app to say, as the website's page does: it is once
the whole of its due day has passed on the phone's own calendar, and not before.

| Method + path                              | Body / query                                                                              | Success                                                                                 |
| ------------------------------------------ | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `GET /me/goals`                            | `?list=current\|completed&page=&pageSize=` (default `current`, 50 to a page, at most 100) | 200 `{ items: [Goal], page, counts: { active, archived, completed } }`                  |
| `GET /me/goals/{id}`                       | —                                                                                         | 200 `{ goal }`                                                                          |
| `POST /me/goals`                           | `{ id?, title, description?, dueDate?, checklist?: [{ label }], completed? }`             | 201 `{ goal, milestone }`; 200 when `id` was used before (§1.8)                         |
| `PATCH /me/goals/{id}`                     | any of `{ title, description, dueDate }`, `null` clears the last two; `baseUpdatedAt?`    | 200 `{ goal }`                                                                          |
| `POST /me/goals/{id}/complete`             | —                                                                                         | 200 `{ goal, milestone }`; `milestone` (§7.12) is `null` when the member has removed it |
| `POST /me/goals/{id}/archive`              | —                                                                                         | 200 `{ goal }`                                                                          |
| `POST /me/goals/{id}/restore`              | —                                                                                         | 200 `{ goal }`                                                                          |
| `DELETE /me/goals/{id}`                    | —                                                                                         | 204                                                                                     |
| `POST /me/goals/{id}/checklist`            | `{ id?, label }`                                                                          | 201 `{ item, goal }`; 200 when `id` was used before                                     |
| `PATCH /me/goals/{id}/checklist/{itemId}`  | any of `{ label, isCompleted }`                                                           | 200 `{ item, goal }`                                                                    |
| `DELETE /me/goals/{id}/checklist/{itemId}` | —                                                                                         | 204                                                                                     |

Every answer with a `goal` carries all of it as the change left it, its steps included.

**The two lists.** `current` is the active goals and the archived ones together, what was changed
last first; `completed` is the finished ones, the latest finished first. A goal moves up when its
own words, date or status change, not when a step does, though `updatedAt` then moves. `counts` is
of all the member's goals, whichever list was asked for.

**Creating.** `checklist` is the steps to begin with. With `completed: true` the goal is one the
member had finished already: it is made and finished at once. `milestone` is the one a finished
goal earned, and `null` for any other. Sent again (§1.8) with `completed: true`, the request also
finishes a goal whose first try stopped half way.

**Changing.** Only the fields sent are changed. Send only what the member changed, so that a change
made meanwhile on the website is not undone. There is no status here: a goal is finished, archived
and restored by the endpoints for it, and one that sends nothing else is a 400.

With `baseUpdatedAt`, the `updatedAt` of the version the change was made on, newer words are never
overwritten, as with a journal entry (§7.8): the answer is then `409 conflict` with
`error.reason: "changed_elsewhere"` and the whole goal as it stands in `error.goal`. A newer
version is one whose title, description, due date or status was changed since; a step that was
added, ticked or removed is none. Words that are there already are a `200`, also where the goal
has been finished meanwhile; any other change to a finished goal is `completed`, as below.

**Finishing** gives the goal its `completedAt` and records its milestone (`tier: "personal"`,
`slug: "goal-<goal id>"`, the goal's title and description). Done again it changes nothing: the
same day and the same milestone, and one the member has since removed is not made anew. An archived
goal can be finished too. A finished goal is a record: changing, archiving or restoring it, and
adding, ticking or rewording a step of it, are `409 conflict` with `error.reason: "completed"`.
Deleting it, or a step of it, always works.

**Archiving** puts an active goal away, and **restoring** makes it active again. Either one done
again answers the same.

**Steps** keep the order of `checklist`; a new one goes last.

**Deleting** a goal deletes its steps. Its milestone and its journal entries stay, with their
`goalId` now `null`.

| Field         | Rule (a `400 invalid_request` with `error.issues: [{ path, message }]` when broken) |
| ------------- | ----------------------------------------------------------------------------------- |
| `title`       | required to create; trimmed; 1 to 200 characters                                    |
| `description` | trimmed; at most 4,000 characters; empty or `null` is none                          |
| `dueDate`     | a real calendar date, `1970-01-01` to `2099-12-31`; `null` is none                  |
| `checklist`   | at most 50 steps when a goal is created; steps added later are not counted          |
| `label`       | a step's text; trimmed; 1 to 200 characters                                         |
| `id`          | §1.8                                                                                |

Text is cleaned as the journal's is (§7.8) before it is counted.

A goal or step that is unknown, or another member's, is `404 not_found` either way. Writes are
limited to 60 a minute per account, one count with the website's own (`goalWrite`, key
`goals:<id>`), then `429` with `Retry-After`. A body over 128 KB is `413 too_large`. Every `POST`
and `PATCH` needs the Agreement (`403 agreement_required`); reading and deleting do not. They are
checked in that order: the token, the Agreement, the limit, the body, and last the goal.

### 7.12 Milestones

The sacraments and the other milestones a member has recorded, the same ones as the website's
Profile > Milestones. All routes are 🔒; none is ever cached.

`Milestone` = `{ id, tier, slug, title, description, goalId, createdAt }`.

- `tier`: `"sacrament"`, `"spiritual"` or `"personal"`.
- `slug`: which milestone it is; a member has each slug once. The presets are below. A finished
  goal's is `goal-<goal id>` (§7.11), and one of the member's own is `personal-…`.
- `title`: for a preset, the website's English name, whatever the language asked for; an app shows
  its own name for the slug in the reader's language. For any other, the member's own words.
- `description`: the member's own words, or `null`.
- `goalId`: the finished goal that earned it, or `null` (also once that goal is deleted).

| `tier`      | `slug` of each preset, in the website's order                                                                                                                             |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sacrament` | `baptism`, `confirmation`, `first-communion`, `reconciliation`, `anointing`, `holy-orders`, `holy-orders-deacon`, `holy-orders-priest`, `holy-orders-bishop`, `matrimony` |
| `spiritual` | `pilgrimage`, `consecration-mary`, `retreat`, `rosary-daily`, `scripture-reading`, `divine-mercy`                                                                         |

- `reconciliation` is shown as First Confession (its stored title stays "First Reconciliation").
- Holy Orders is recorded by the order received: `holy-orders-deacon`, `holy-orders-priest` or
  `holy-orders-bishop`, titled "Holy Orders (Deacon)", "(Priest)" and "(Bishop)". `holy-orders`,
  with no order, is still accepted and listed (the 1.4 apps send it), but the website no longer
  offers it. A member may hold more than one of the four for a while, as when an order is changed
  offline; wherever one Holy Orders is shown, show the highest: bishop, then priest, then deacon,
  then `holy-orders`.

**List.** `GET /me/milestones?page=&pageSize=` (50 to a page, at most 100) answers
`{ items: [Milestone], page }`: the sacraments, then the spiritual ones, then the personal ones,
the latest recorded first in each.

**Record.** `POST /me/milestones` answers `201 { milestone }`, or `200 { milestone }` with the one
that is there when the member has recorded that `slug` before.

- A preset: `{ tier: "sacrament" | "spiritual", slug }`, the slug being one of that tier's; anything
  else sent is ignored.
- The member's own: `{ tier: "personal", slug, title, description? }`. The `slug` is `personal-` and
  then 1 to 100 letters, digits, `-` or `_` that the app makes once for each form, so that a request
  sent again records one milestone (§1.8). `title` and `description` follow the rules of a goal's.

A slug that begins with `goal-` is refused (400): those are recorded by finishing a goal.

**Remove.** `DELETE /me/milestones/{id}` answers `204` whether or not it was there. The goal that
earned it stays finished.

The limits and the errors are a goal's, with a count of their own (`goalWrite`, key
`milestones:<id>`).

### 7.13 Support requests

`POST /support` files a message with Via Fidei's support desk, with or without an account
(docs/support.md says what becomes of it):

```json
{
  "name": "Emma Dawson",
  "email": "emma@example.com",
  "subject": "The calendar",
  "message": "The feast of my diocese is missing.",
  "locale": "en",
  "channel": "ios",
  "clientId": "c0f1e2d3c4b5a69788796a5b4c3d2e1f0"
}
```

- `name` up to 120 characters, `email` up to 200, `subject` up to 200 and `message` 2 to 5,000
  (it keeps its line breaks). `channel` is `ios` or `android`. `locale` is the language to be
  answered in; without it, `Accept-Language` decides.
- The bearer token is optional. With a valid one the name, the address and the language are the
  account's, and the ones sent are ignored. One that has ended does not fail the request: it is
  then a visitor's, and needs the name and the address. So an app sends a signed-in member's too.
- `clientId` (optional) is the app's own id for this request: 16 to 64 of `A–Z a–z 0–9 _ -`,
  made once and kept until an answer has come. Sent again with the same `clientId` and the same
  name, address, subject and message, because the first answer was lost (§1.8), it is the same
  request: the desk files it once, the answer is 201 with the number it had or 202 while it
  still waits, and it takes nothing more of the limits below. With any of those words changed it
  is a new request, so nothing a member has corrected is dropped. Without a `clientId`, or with
  one of another shape (it is left out, never refused), a second try is a second request.

The answer has a shape of its own, not §1.5's:

| Status | Body                                              | Meaning                                                                                                         |
| ------ | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 201    | `{ ok: true, outcome: "filed", number?, label? }` | the desk has it, under this number, when the desk gave one (below)                                              |
| 202    | `{ ok: true, outcome: "queued" }`                 | it is kept, and reaches the desk as soon as the desk can be reached                                             |
| 400    | `{ ok: false, outcome: "invalid", field }`        | `field` is the first of `name`, `email`, `subject`, `message` that is wrong (absent: the body is not an object) |
| 413    | `{ ok: false, outcome: "too_large" }`             | the message is too long                                                                                         |
| 429    | `{ ok: false, outcome: "rate" }`                  | 5 an hour from one account (a visitor: one connection), and 5 an hour for one address                           |
| 429    | `{ ok: false, outcome: "busy" }`                  | the whole site's 200 for today are used                                                                         |
| 503    | `{ ok: false, outcome: "server" }`                | nothing was kept: send it again later                                                                           |

The number carries its app's letter, as in every email about the request: `V3`. An app whose
`User-Agent` (§1) says 1.4 or later gets `number: "V3"`, text to show as it is. Every other request
gets `number: 3`, a JSON number, because the apps before 1.4 show nothing else, and beside it
`label: "V3"`. A number without a letter (from a desk that gives none) is a JSON number for all.
Without a `number`, say only that the request was received.

Both 429s say in `Retry-After` when the limit that refused starts again.

## 8. Versioning

- Additive changes (new fields, new types, new filters, new sections) happen without notice;
  apps must ignore what they do not know.
- Removing or changing a field's meaning needs `/api/v2`; v1 then keeps working for at least
  12 months after the apps that use it are updated.
- `GET /api/v1/` answers `{ "version": "1.0", "docs": "https://github.com/SRAS2024/viafidei/blob/main/docs/api-v1.md" }`.
