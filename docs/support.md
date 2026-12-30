# Support

Via Fidei has its own support desk. A request from the website, an app or an email becomes a
ticket in Via Fidei's database (`SupportTicket` and the tables beside it, migration
`0202_support_desk`), called by its letter and number (`V12`), and is answered from
`/admin/support`. The code is `src/lib/support/`. Until 2026-12-29 requests were handed, signed,
to the Averentium Console; its tickets are copied over once (below).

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
word of it, so the same request is filed once and has the
number it was given the first time, however often it comes; changed words are a new request. A request that was
counted is not counted again (`supportCounted`); the same one may come 30 times an hour
(`supportAgain`).

Email comes in at a door of its own:

| Door                        | Who                                | Guards                                                                                                             |
| --------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `POST /api/support/inbound` | the Averentium Console's mail room | signed with `MAILROOM_SECRET`, 4 MB, each email once, 20 an hour per sender, 300 an hour (docs/support-inbound.md) |

## From a request to a ticket

`submitSupportRequest` (`outbox.ts`) files the request with `fileRequest` (`intake.ts`), in one
transaction: the member's row is held, the request's id is claimed (`SupportClaim`,
`request:<id>`), and the ticket, its number and its first message are written. Then `announce`:
the ticket is given to an available admin, the administrator (`ADMIN_EMAIL`) gets a notice with a
link and nothing the person wrote, and the person gets a confirmation in their language. A
blocked sender is answered as if all went well, and nothing of theirs is kept.

A request that cannot be filed at that moment is kept, encrypted, in `SupportOutbox`, and the
person is told it was received. The web server's minute timer (`outbox-timer.ts`, started in
`src/instrumentation.ts`) and `POST /api/internal/cleanup` file it later under the same id, dated
when it was sent, after 1, 2, 4 ... 60 minutes. After 30 days, or when it can no longer be read
(`SESSION_SECRET` changed), it is given up, recorded in the error log and emailed to the
administrator, at most 10 such emails a day; neither has a word of the request.

**The desk opens once.** While the table `SupportDesk` has no row, requests wait in the outbox and
the mail room is answered 503 (it sends again). The migration opens the desk by itself only on a
database with no member. On one with members it opens with the import, so no ticket here can take a
number the console has given out. Your own local database: `npx tsx
scripts/support/import-console-tickets.ts --open`.

## Copying the console's tickets

```sh
CONSOLE_HANDOVER_URL=https://<the console>/api/handover/v1 MAILROOM_SECRET=... DATABASE_URL=... \
  npx tsx scripts/support/import-console-tickets.ts
```

It shows counts and changes nothing; `--apply` copies. The console's own server hands the tickets
over (signed with `MAILROOM_SECRET`; its `docs/mail-room.md`, "The tickets move"), so its database
is never opened to the internet; `CONSOLE_DATABASE_URL` in place of the first two reads the
database itself, where it can be reached. Either way it is only read, in one read-only
transaction, and the copy is one transaction here. Tickets, their messages, replies,
notes and events keep their ids, numbers, Message-IDs and times; tickets in Spam, who they block
and the numbers they freed come too, and the count goes on after the console's last number. A
ticket of a member whose account no longer exists is left behind. If a number is another ticket's
here already, the copied one gets a new number and says so in its conversation.

Run it right after the release that brings the desk, and once more when the console's mail room has
been switched to Via Fidei: the second run adds only what reached the console in between. A ticket
moved into or out of Spam in the console between the two runs is not moved here.

## Numbers, lists and who gets a ticket

- `V1`, `V2` ... in order; the lowest number a move to Spam has freed is used first. Spam has a
  count of its own, `S1`, `S2` ...
- Lists: Queue (every Active ticket), Mine (the admin's own open ones), Escalated, Closed, History,
  Spam.
- A new ticket goes to the available admin with the fewest open ones, never to one with ten; a tie
  goes to whoever got one longest ago. Nobody available: it stays in the Queue unassigned.
- A reply closes an Active ticket and leaves an Escalated one as it is. When the person writes
  again a Closed ticket opens and is given out again.
- Notes are changed only by their author or the Super Admin; what they said before is kept.
- Moving a ticket to Spam blocks its address, and the member's account if it has one, until no
  ticket of theirs is in Spam.

## Email

From `Via Fidei Support <support@etviafidei.com>`, answers to `support@averentium.com`, in Via
Fidei's email design and the person's language (`email-strings.ts`, 12 languages). Every email has
a Message-ID of the desk's own, `<viafidei.<24 base64url>@etviafidei.com>`, which an answer names
and so joins its ticket. An answer that names none joins by the number in its subject, when it comes
from the ticket's own address. A reply is written down before it is sent; one that fails stays in the
conversation as not sent and can be sent again, with the same Message-ID and idempotency key.

Files: an admin can attach five to a reply or note, 10 MB each and 25 MB together (pictures, PDF,
text, CSV, Word, Excel), checked by their bytes, stored in Postgres, pictures without their
metadata. They are not checked for viruses. Of the files a person's email brought, only the names
and sizes are kept.

## The console's routes

All under `/api/admin/support`, through `gateAdminApiCall` with `support.read` or
`support.write`. JSON in, `{ ok: true, done, message, ... }` or `{ ok: false, code, error }` out
(`outcomes.ts`); a plain form is sent back to its page with `?done=` or `?error=`. `[number]` is
`V12`, `S2` or the ticket's id, which is what the console's pages send, since a number can change.

| Route                                          | Body                                                             |
| ---------------------------------------------- | ---------------------------------------------------------------- |
| `POST tickets/[number]/reply`                  | `{ body, requestKey }` (a uuid for each press of the button)     |
| `POST tickets/[number]/replies/[itemId]/retry` | none                                                             |
| `POST tickets/[number]/notes`                  | `{ body, requestKey }`                                           |
| `POST tickets/[number]/notes/[itemId]`         | `{ action: "edit", body, was }` or `{ action: "delete" }`        |
| `POST tickets/[number]/status`                 | `{ status: "active" \| "escalated" \| "closed" }`                |
| `POST tickets/[number]/assign`                 | `{ assignee: "<admin id>" }`, or `""` for nobody                 |
| `POST tickets/[number]/spam`                   | `{ action: "spam" \| "unspam" }`                                 |
| `POST tickets/[number]/draft`                  | `{ kind: "reply" \| "note", action: "save" \| "discard", body }` |
| `POST tickets/[number]/attachments`            | multipart: `kind`, `file`                                        |
| `GET`, `DELETE attachments/[id]`               | the file; taking one off a draft                                 |
| `POST availability`                            | `{ available: true \| false }`                                   |
| `POST search`                                  | `{ q }`: a name, an address, a subject or a number               |

A reply and a retry also answer `itemId`, `delivery`, `recipient` (masked), `status` and
`statusChanged`, so the page can say what became of the email. The same `requestKey` with the
same words is answered with what was already sent; with other words it is refused (`sent_before`).

Pages read with `loadTicket`, `listTickets`, `listSpam`, `listCounts` and `ticketsForMember`.

## The console's pages

`/admin/support` is the Queue; `/mine`, `/escalated`, `/closed`, `/history` and `/spam` under it are
the other lists, and `/admin/support/V12` (or `S2` in Spam) is a ticket. All of them ask for
`support.read`. The area has its own sidebar with the count of each list, the search and the
Availability switch (`src/components/admin/support/shell/`); the ticket page is
`src/components/admin/support/ticket/`.

- The links between these pages load a whole page, so the counts are never behind.
- On a ticket, `r` replies, `n` adds a note, `a` assigns and `s` sets the status. The keys are off
  while typing, and each admin can turn them off under "Keyboard shortcuts".
- Drafts are saved as they are typed. The lists, Move to Spam, Not spam and Availability also work
  without JavaScript; the rest of a ticket and the search need it.
- Move to Spam blocks the sender, and Not spam lets them write again.

## What is kept, and what is erased

- Deleting an account (Settings, `DELETE /api/v1/me`, or an admin's) erases the member's tickets,
  with everything on them, and their waiting requests, in the deletion's own transaction.
- A ticket goes three years after its last activity, one in Spam three years after the move;
  claims go after 30 days (`retention.ts`, run by `POST /api/internal/cleanup`).
- The admin audit log records what was done to which ticket, never what anybody wrote.

## Variables (Railway service `viafidei`)

| Name                       | What                                                                                                       |
| -------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `MAILROOM_SECRET`          | `whsec_` + base64 of at least 24 random bytes, the same on the console. Without it the inbound door is 404 |
| `MAILROOM_SECRET_PREVIOUS` | the old one, only while a new one is rolled out                                                            |
| `ADMIN_EMAIL`              | who gets the notice of a new ticket                                                                        |

`VIAFIDEI_SUPPORT_SECRET`, `AVERENTIUM_SUPPORT_URL` and `HELP_SUPPORT_URL` are no longer read.
