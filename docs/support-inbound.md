# Email for the support desk: `POST /api/support/inbound`

etviafidei.com receives no mail. People write to support@averentium.com, whose mail room (the
`averentium-console` service) reads every message once and passes Via Fidei's here, signed. This
page is the contract between the two. The code is `src/lib/support/inbound.ts`; the vectors below
are `tests/support/fixtures/inbound-vectors.json`, checked by `tests/support/inbound-contract.test.ts`.

## What the mail room passes on

A received email is Via Fidei's when, in this order:

1. `In-Reply-To` or `References` names a Message-ID the desk wrote: `<viafidei.<24 base64url>@host>`,
   or `<console.<24 base64url>@host>` for what the Averentium Console sent before 2026-12-29;
2. or it is addressed to the support inbox and its subject carries one of Via Fidei's ticket numbers
   (`#V12`), since a mail service may have put a Message-ID of its own in place of the desk's, or
   starts, after any `Re:` or `Fwd:`, with `Via Fidei:`;
3. or it is addressed to the support inbox and names Via Fidei anywhere in its subject or text, or one
   of its addresses, and is no answer to Help's desk.

Everything else is Help's, byte for byte, as before. The mail room never passes on mail from
support@etviafidei.com, notifications@etviafidei.com or its own addresses (they are dropped here too).
The rule itself is `docs/mail-room.md` in the Averentium Console's repository, and section 31(h) of
the Agreement tells members of it: change them together.

## Request

`POST https://etviafidei.com/api/support/inbound`, `content-type: application/json`, at most 4 MB.

Signed the Standard Webhooks way with `MAILROOM_SECRET` (`whsec_` + base64 of at least 24 random
bytes, the same value on both services; `MAILROOM_SECRET_PREVIOUS` is also accepted here while a new
one is rolled out):

| Header              | Value                                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------- |
| `webhook-id`        | 1 to 128 of `A-Z a-z 0-9 _ . : -`. The id of Resend's own delivery (`svix-id`), the same on every retry |
| `webhook-timestamp` | Unix seconds when this attempt was signed; within 5 minutes of now                                      |
| `webhook-signature` | `v1,` + base64(HMAC-SHA256(key, `<id>.<timestamp>.<raw body>`)), key = the bytes after `whsec_`         |

The body has exactly these keys; an unknown or missing one is refused with 400:

```ts
{
  v: 1,
  email: {
    id: string,                 // Resend's id of the received email, 1 to 100 of A-Z a-z 0-9 _ -
    from: string,               // the From header: "Emma Dawson <emma@example.com>"
    to: string[],
    cc: string[],
    subject: string,
    text: string,               // "" when there is none
    html: string,               // "" when there is none
    headers: { [lowercase name]: string },   // repeated headers joined with ", "
    messageId: string | null,   // with its angle brackets
    attachments: { name: string, type: string, size: number }[],  // names only, never the bytes
  }
}
```

The mail room cuts `text` and `html` to 256,000 characters each and a header to 20,000 before it
signs. Anything longer is cut here, not refused. `headers` must at least carry, when the email has
them: `in-reply-to`, `references`, `auto-submitted`, `x-autoreply`, `x-autorespond`,
`x-autoresponder`, `x-auto-response-suppress`, `precedence`, `list-id`, `list-unsubscribe`,
`return-path` and `x-failed-recipients` (they say whether a person or a machine wrote it).

## Answers

| Status                                    | Body                                                  | What the mail room does                                                   |
| ----------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------- |
| 200                                       | `{ ok: true, outcome }`                               | Done. Never send it again                                                 |
| 400                                       | `{ error: "invalid" }`                                | Final: the message itself is wrong. Log it and tell the owner             |
| 401                                       | `{ error: "unauthorized" }`                           | The secrets or the clocks differ. Release the claim, answer Resend 503    |
| 404                                       | none                                                  | `MAILROOM_SECRET` is not set here. Release the claim, answer Resend 503   |
| 409                                       | `{ error: "busy" }`                                   | The same message is being filed now. Release the claim, answer Resend 503 |
| 413                                       | `{ error: "too_large" }`                              | Final, as 400                                                             |
| 503                                       | `{ error: "not_open" }` or `{ error: "unavailable" }` | Release the claim, answer Resend 503                                      |
| any other 5xx, or no answer in 15 seconds |                                                       | Release the claim, answer Resend 503                                      |

`outcome` is one of `filed` (a new ticket), `answer_added` (joined its ticket), `duplicate`,
`automatic`, `own`, `no_sender`, `dropped_blocked`, `rate_sender` and `rate_all`. The last six are
kept nowhere, on purpose. Nothing a person wrote is ever in an answer.

A message is filed once: by `webhook-id` (a retry is answered `duplicate`) and by `email.id`, so the
same email in two deliveries is one message too.

## Test vectors

`MAILROOM_SECRET=whsec_dmlhLWZpZGVpLW1haWwtcm9vbS10ZXN0LWtleS0zMmI=` (a test key, used nowhere else). The clock for both is
`1798588800` seconds. The body is the exact line, with no line break after it.

### An answer to a ticket

```text
webhook-id: msg_2testAnswerToTicket
webhook-timestamp: 1798588800
webhook-signature: v1,nUmyuV77QQoM1VysRIlYYi7S7E1SQXU9PMj3a5qKSb8=
```

<!-- prettier-ignore -->
```json
{"v":1,"email":{"id":"4ef9a417-02e9-4d39-ad75-9611e0fcc33c","from":"Emma Dawson <emma@example.com>","to":["support@averentium.com"],"cc":[],"subject":"Re: We received your request #V5","text":"Thank you, that helped.\n\nOn Tue, Dec 29, 2026 Via Fidei Support wrote:\n> Hello","html":"","headers":{"in-reply-to":"<viafidei.AAAAAAAAAAAAAAAAAAAAAAAA@etviafidei.com>","references":"<viafidei.AAAAAAAAAAAAAAAAAAAAAAAA@etviafidei.com>"},"messageId":"<answer-1@example.com>","attachments":[]}}
```

### A new request

```text
webhook-id: msg_2testNewRequest
webhook-timestamp: 1798588800
webhook-signature: v1,SNf089P/kIVoP4IGqRvEhLemp4wLRylEa4/B1tu9FAQ=
```

<!-- prettier-ignore -->
```json
{"v":1,"email":{"id":"9c1fd6a2-6d6a-4a0a-8c7a-0a2c0f7b1111","from":"marcus@example.com","to":["support@averentium.com"],"cc":[],"subject":"Via Fidei: The rosary page – ¡gracias!","text":"","html":"<p>Good morning.</p><p>A question about the rosary.</p>","headers":{},"messageId":"<new-1@example.com>","attachments":[{"name":"photo.jpg","type":"image/jpeg","size":48213}]}}
```
