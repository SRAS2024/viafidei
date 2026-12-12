# Support requests (Via Fidei → Averentium's support desk)

Via Fidei has no support desk of its own. Requests are answered by Averentium's desk (the
Help server's admin Support desk); Via Fidei hands each request to it, signed, server to
server. A browser or an app never talks to the desk.

## Doors

| Door                                  | Who                      | Guards                                                                                                                                                         |
| ------------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/support` page → `POST /api/support` | the website              | Origin/Referer (CSRF), trap field `homepage`, signed form-time note (`support-form` key, 5 s minimum, 24 h maximum, spent once), script proof, then the limits |
| `POST /api/v1/support` (JSON)         | the iOS and Android apps | optional `Authorization: Bearer` (a member; a token it cannot resolve is a visitor), 32 KB body, then the limits                                               |

Limits (`RATE_POLICIES`): 5 an hour per connection (per account for a member), 5 an hour
per address (keyed by an HMAC, never the address), 200 a day for the whole site, one per
copy of the web form. A signed-in member's name, address and language come from the
account, never from what was typed.

An app that never got the answer sends the request again with the same `clientId`
(docs/api-v1.md §7.13). `supportRequestId` makes the request's id from that and from every
word of it, so the same request is kept once here and filed once at the desk, which answers
with the number it gave the first time; changed words are a new request. A request that was
counted is not counted again (`supportCounted`); the same one may come 30 times an hour
(`supportAgain`).

## Outbox (nothing is lost)

`src/lib/support/outbox.ts`, table `SupportOutbox` (migration `0180_support_outbox`).
Every request is stored (body encrypted at rest) before it is sent, then sent at once.
The row is deleted the moment the desk accepts it. When the desk is unreachable, or not
yet set up on this server, the person is told the request was received and the row is
sent again by the web server's own minute timer (`outbox-timer.ts`, started in
`src/instrumentation.ts`) and by `POST /api/internal/cleanup`, backing off 1, 2, 4 … 60
minutes, always with the same `webhook-id` and the same bytes. After 30 days (or when the
desk refuses it as invalid, or it can no longer be read after a secret change) a request
is given up, deleted, recorded in the error log and emailed to the administrator as a
Critical Failure (no content in either: the reason, the attempts, when it was sent and
the member's account id, if any), at most 10 such emails a day
(`RATE_POLICIES.supportLostAlerts`; any more are in the error log). An erase is never
given up (see below).

Account deletion (the member's own from Settings or `DELETE /api/v1/me`, and an admin's
`DELETE /api/admin/users/:id`) goes through `eraseAccountRecords`, which queues the erase
inside the deletion's own transaction (`queueSupportErase`): the member's waiting requests
here are withdrawn, and two erase rows are written, so the erase commits with the deletion
or not at all. The first is sent right after the commit (`sendQueuedSupportErase`); the
second is due 10 minutes later, for a request that was already on its way to the desk.
Erase rows hold only the account id: the drain rebuilds their body from it and never gives
them up for age or a refusal. One that is a day overdue, or refused, is recorded as a
critical error and emailed to the administrator by the drain itself (a Critical Failure
email with the deleted account's id, so its conversations can be erased at the desk by
hand), once per member: the row is then marked `reported:`, and the deletion's other erase
row, finding it marked, is not reported again. An email that could not be sent is tried
again with the row's next attempt. Nothing else emails these: the notification scheduler
that once emailed critical errors was removed in May 2026, and the error log is read only
in the monthly report. Since 2026-12-05; before, the erase was written after the commit and
could be lost by a restart or a failed insert.

## The signed call (contract with Help's `POST /api/support/viafidei`)

Variables on the `viafidei` Railway service: `VIAFIDEI_SUPPORT_SECRET` (`whsec_` +
base64 of at least 24 random bytes; Help holds the same value under the same name) and
`HELP_SUPPORT_URL` (the full ticket URL; the erase URL is that plus `/erase`). Since 2026-11-28 the
desk is the Averentium Console's: `AVERENTIUM_SUPPORT_URL` (`https://<console>/api/support/viafidei`)
is read first, and `HELP_SUPPORT_URL` only while it is unset.

Headers: `content-type: application/json; charset=utf-8`, `webhook-id` (the request's
nonce, a UUID, the same on every retry), `webhook-timestamp` (unix seconds of this
attempt), `webhook-signature: v1,<base64 HMAC-SHA256(key, "<id>.<timestamp>.<raw body>")>`
where key is the base64-decoded part after `whsec_`.

Bodies are Help's documented shape (`viaFideiRequestSchema` / `viaFideiEraseSchema` in
Help's `web/src/lib/support/partner/viafidei.ts`). Both are STRICT: an unknown or
missing key is refused with 400 and the request is lost, so send exactly these keys.

Ticket body: `{ v: 1, channel: "site"|"ios"|"android", name, email, subject, message,
locale, member: { id: <User.id> } | null, client: { ip: <IPv4/IPv6> | null, userAgent:
<≤512 chars> | null } }` (an address Help could not parse goes as `null`).
Erase body: `{ v: 1, member: { id: <User.id> } }`.
The exact JSON is pinned in `tests/support/contract.test.ts` and, with the same strings,
in Help's `web/tests/support-viafidei-contract.test.ts`; change both together.

Answers: 201 `{ number, label }` / 200 `{ duplicate: true, number, label }` (a retry of a filed
id answers the same number). `label` is the number with Via Fidei's letter, `"V3"`: it is what
the person is told; without one, `number` is. Neither: the person is thanked without a number · the erase answers 200 `{ deleted: <count> }` · 400
`{ error: "invalid", field }` (dropped) · 429 (the person is told to try later; from the
outbox, retried) · anything else, including 401, 404, 409, 5xx, a network failure or a 10 s timeout: retried.
