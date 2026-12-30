import { randomBytes } from "node:crypto";

import { withoutTokens } from "./labels";
import { cleanText, isPlainEmailAddress } from "./markup";

/**
 * Everything the Support desk reads out of, or writes into, an email
 * header, held to a shape before it is used: addresses, Message-IDs, the
 * subject with its ticket number, and the threading headers of a reply.
 *
 * Header injection is the danger at this edge — a CR or LF inside a value
 * would let whoever wrote it add headers (a Bcc, a second body) to a message
 * sent in Via Fidei's name. So nothing here passes a value through: an address is
 * matched against a strict pattern and returned lowercased, a Message-ID is
 * matched as one `<…>` token of printable ASCII, a subject has every control
 * character removed, and the lists are capped in count and length.
 *
 * Threading is the other danger: a received email joins a ticket only when
 * its In-Reply-To or References names the Message-ID of a reply the desk
 * sent (`newMessageId`: random, so only somebody who received that reply can
 * name it). The `[#n]` in a reply's subject is for people to read; it is
 * never what joins an email to a ticket.
 */

/** A Message-ID, In-Reply-To or References entry: one `<left@right>` token of printable ASCII. */
const MESSAGE_ID = /^<[\x21-\x3b\x3d\x3f-\x7e]{1,250}@[\x21-\x3b\x3d\x3f-\x7e]{1,250}>$/;
/** The longest single Message-ID kept (the column is 255). */
const MAX_MESSAGE_ID = 255;
/** The most References entries kept or sent: the newest. */
export const MAX_REFERENCES = 20;

/** An address lowercased for comparing and sending, or null when it is not exactly one valid address. */
export function normaliseAddress(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (/[\r\n]/.test(trimmed)) return null;
  return isPlainEmailAddress(trimmed) ? trimmed.toLowerCase() : null;
}

/** An address with all but its first character and its domain hidden, for an audit row or an outcome line. */
export function maskAddress(address: string): string {
  const at = address.lastIndexOf("@");
  if (at <= 0) return "•••";
  return `${address.slice(0, 1)}•••${address.slice(at)}`;
}

/**
 * A `From:` header as a mailbox: the display name (cleaned, at most 120
 * characters, empty when there was none) and the address (normalised), or
 * null when it does not hold exactly one valid address.
 */
export function parseMailbox(
  value: string | null | undefined,
): { name: string; address: string } | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\r\n]+/g, " ").trim();
  if (text.length === 0 || text.length > 600) return null;
  const angled = /^(.*)<([^<>]+)>\s*$/.exec(text);
  const rawAddress = angled ? (angled[2] ?? "") : text;
  const address = normaliseAddress(rawAddress);
  if (address === null) return null;
  let name = angled ? (angled[1] ?? "").trim() : "";
  if (name.startsWith('"') && name.endsWith('"') && name.length >= 2)
    name = name.slice(1, -1).replace(/\\(.)/g, "$1");
  name = cleanText(name).replace(/\s+/g, " ").trim().slice(0, 120);
  return { name, address };
}

/** One Message-ID, validated, or null. */
export function messageIdOf(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length > MAX_MESSAGE_ID) return null;
  return MESSAGE_ID.test(trimmed) ? trimmed : null;
}

/**
 * The Message-IDs in an In-Reply-To or References header, in order, each
 * validated; anything that is not a `<…>` token is dropped. Capped at the
 * newest `max`.
 */
export function messageIdsOf(value: string | null | undefined, max = MAX_REFERENCES): string[] {
  if (typeof value !== "string" || value.length === 0) return [];
  const found = value.slice(0, 20_000).match(/<[^<>\s]{1,600}>/g) ?? [];
  const valid: string[] = [];
  for (const token of found) {
    const id = messageIdOf(token);
    if (id !== null && !valid.includes(id)) valid.push(id);
  }
  return valid.slice(-max);
}

/** The threading headers a reply carries, validated; null fields are left out of the message. */
export interface ThreadingHeaders {
  /** The reply's own Message-ID (`newMessageId`); absent on a message that is not a desk reply. */
  messageId?: string | null;
  inReplyTo: string | null;
  references: string[];
}

/** The domain a reply's Message-ID is written under when the sender's cannot be read. */
const FALLBACK_MESSAGE_ID_DOMAIN = "etviafidei.com";

/**
 * A new Message-ID for one email the desk sends: `<viafidei.<random>@<domain>>`,
 * 144 random bits (24 base64url characters), so it cannot be guessed — only
 * somebody who received the reply can name it in an answer, which is what
 * lets an answer join the ticket (`./inbound.ts`). The
 * domain is the sender's (`support@etviafidei.com` → `etviafidei.com`); a
 * sender that is not exactly one plain address, or whose domain is not a
 * plain host name, gets `etviafidei.com`, so the result always passes
 * `messageIdOf`.
 */
export function newMessageId(senderAddress: string, random: Uint8Array = randomBytes(18)): string {
  const address = normaliseAddress(senderAddress) ?? "";
  const domain = address.slice(address.lastIndexOf("@") + 1);
  const host =
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(domain)
      ? domain
      : FALLBACK_MESSAGE_ID_DOMAIN;
  return `<viafidei.${Buffer.from(random).toString("base64url")}@${host}>`;
}

/**
 * Whether a Message-ID is one of the desk's: `<viafidei.<24 base64url>@host>`, or
 * `<console.…@host>`, which Averentium's console wrote for Via Fidei until 2026-12-29.
 */
export function isDeskMessageId(id: string): boolean {
  return /^<(?:viafidei|console)\.[A-Za-z0-9_-]{24}@[a-z0-9.-]{1,253}>$/.test(id);
}

/**
 * A Message-ID as a provider reports it (Resend's `message_id`, with or
 * without its angle brackets), validated, or null.
 */
export function reportedMessageId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return messageIdOf(trimmed.startsWith("<") ? trimmed : `<${trimmed}>`);
}

/**
 * The In-Reply-To and References of a reply to `parent` (the customer's
 * newest emailed message): In-Reply-To its Message-ID, References its own
 * References followed by its Message-ID, the newest `MAX_REFERENCES`.
 */
export function replyThreading(
  parent: { messageId: string | null; references: string | null } | null,
): ThreadingHeaders {
  if (parent === null) return { inReplyTo: null, references: [] };
  const own = messageIdOf(parent.messageId);
  const earlier = messageIdsOf(parent.references);
  const references =
    own === null ? earlier : [...earlier.filter((id) => id !== own), own].slice(-MAX_REFERENCES);
  return { inReplyTo: own, references };
}

/**
 * The headers as Resend takes them (`{ 'Message-ID': …, 'In-Reply-To': …,
 * References: … }`), or null when there are none. Every value is
 * re-validated here, at the last moment, so nothing that reaches the
 * provider can carry a line break.
 */
export function threadingHeaderFields(
  threading: ThreadingHeaders | null | undefined,
): Record<string, string> | null {
  if (!threading) return null;
  const out: Record<string, string> = {};
  const own = messageIdOf(threading.messageId);
  if (own !== null) out["Message-ID"] = own;
  const inReplyTo = messageIdOf(threading.inReplyTo);
  if (inReplyTo !== null) out["In-Reply-To"] = inReplyTo;
  const references = threading.references
    .map((id) => messageIdOf(id))
    .filter((id): id is string => id !== null)
    .slice(-MAX_REFERENCES);
  if (references.length > 0) out["References"] = references.join(" ");
  return Object.keys(out).length === 0 ? null : out;
}

/* ------------------------------------------------------------------------ */
/* Subjects and ticket numbers                                               */
/* ------------------------------------------------------------------------ */

/** A subject as it may be stored and shown: one line, no control characters, at most 200 characters. */
export function cleanSubject(value: string | null | undefined): string {
  if (typeof value !== "string") return "";
  return cleanText(value).replace(/\s+/g, " ").trim().slice(0, 200);
}

/** The `[#V3]` token a reply's subject carries (`code`: lib/support/labels.ts). */
export function ticketToken(code: string): string {
  return `[#${code}]`;
}

/**
 * The subject of a reply: `Re: <subject> [#V3]`. An existing `Re:` is not
 * doubled and an existing `[#3]` or `[#V3]` not repeated; a ticket with no subject reads
 * `Re: Your message [#V3]` (or the product's own words, `fallback`:
 * "Your message to Via Fidei", in the requester's language).
 */
export function replySubject(subject: string, code: string, fallback = "Your message"): string {
  const token = ticketToken(code);
  let base = withoutTokens(cleanSubject(subject));
  base = base.replace(/^(?:re|aw|sv|antw)\s*:\s*/i, "").trim();
  if (base === "") base = cleanSubject(fallback) || "Your message";
  // Leave room for "Re: " and the token inside the 200 characters a subject may be.
  const room = 200 - "Re: ".length - token.length - 1;
  return `Re: ${base.slice(0, room)} ${token}`;
}

/** A subject with its reply prefixes and ticket token taken off, for a new ticket filed from an email. */
export function subjectForNewTicket(subject: string | null | undefined): string {
  let base = cleanSubject(subject);
  for (let i = 0; i < 5; i += 1) {
    const next = base.replace(/^(?:re|fw|fwd|aw|sv|antw)\s*:\s*/i, "");
    if (next === base) break;
    base = next;
  }
  return withoutTokens(base);
}
