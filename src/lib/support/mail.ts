import { cleanText } from "./markup";

/**
 * Whether the headers say a machine sent it (RFC 3834 and the conventions
 * around it): `Auto-Submitted` other than `no`, the `X-Autoreply` and
 * `X-Autorespond` family, `X-Auto-Response-Suppress` set to suppress all or
 * out-of-office, `Precedence: bulk/junk/list/auto_reply`, a mailing list's
 * `List-Id` or `List-Unsubscribe`, a bounce's empty `Return-Path`, and
 * mail from a mailer-daemon or postmaster.
 */
export function isAutomatic(
  headers: Readonly<Record<string, string>>,
  fromAddress: string,
): boolean {
  const get = (name: string) => (headers[name.toLowerCase()] ?? "").trim().toLowerCase();
  const submitted = get("auto-submitted");
  if (submitted !== "" && submitted !== "no") return true;
  if (get("x-autoreply") !== "" || get("x-autorespond") !== "" || get("x-autoresponder") !== "")
    return true;
  if (/\b(all|oof|autoreply)\b/.test(get("x-auto-response-suppress"))) return true;
  if (/^(bulk|junk|list|auto_reply|auto-reply)$/.test(get("precedence"))) return true;
  if (get("list-id") !== "" || get("list-unsubscribe") !== "") return true;
  if (get("return-path") === "<>") return true;
  if (get("x-failed-recipients") !== "") return true;
  const local = fromAddress.toLowerCase().split("@")[0] ?? "";
  return /^(mailer-daemon|postmaster|no-?reply|do-?not-?reply)$/.test(local);
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  "#39": "'",
};

/**
 * How much of a received body is read at all. The stored text is cut to
 * `MAX_MESSAGE_LENGTH` (50,000 characters) anyway, so nothing a person
 * would read is lost; what this bounds is the work a stranger's email can
 * make the server do. The mail room cuts it to the same
 * length before it is sent here (docs/support-inbound.md).
 */
export const MAX_BODY_INPUT = 256_000;

/** Elements whose content is never text: dropped with everything inside them. */
const DROPPED: ReadonlySet<string> = new Set(["script", "style", "head", "title"]);

/** Elements whose end is a line break in the text. */
const BLOCK_ENDS: ReadonlySet<string> = new Set([
  "p",
  "div",
  "li",
  "tr",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "blockquote",
  "table",
  "section",
  "article",
]);

/** The end tag that closes each dropped element, found case-insensitively from a position. */
const CLOSERS: Readonly<Record<string, RegExp>> = Object.fromEntries(
  [...DROPPED].map((name) => [name, new RegExp(`</${name}(?![A-Za-z0-9])`, "gi")]),
);

/** A tag's name, read at one position only (sticky) and never longer than 16 characters. */
const TAG_NAME = /([A-Za-z][A-Za-z0-9]{0,15})/y;

function isNameEnd(code: number): boolean {
  // Whitespace, `/`, `>` or the end of the input (`charCodeAt` past the end is NaN) ends a tag name.
  return Number.isNaN(code) || code === 0x2f || code === 0x3e || isSpace(code);
}

function isSpace(code: number): boolean {
  return code === 0x20 || (code >= 0x09 && code <= 0x0d);
}

/**
 * Where the tag that starts at `from` ends: the index of its closing `>`,
 * skipping a `>` inside a quoted attribute value, or -1 when it never ends.
 * One pass over the characters, never back.
 */
function tagEnd(html: string, from: number): number {
  let i = from;
  while (i < html.length) {
    const code = html.charCodeAt(i);
    if (code === 0x3e) return i;
    if (code === 0x3d) {
      // `=`: a value follows, perhaps quoted.
      let j = i + 1;
      while (j < html.length && isSpace(html.charCodeAt(j))) j += 1;
      const quote = html[j];
      if (quote === '"' || quote === "'") {
        const close = html.indexOf(quote, j + 1);
        if (close === -1) return -1;
        i = close + 1;
        continue;
      }
      i = j;
      continue;
    }
    i += 1;
  }
  return -1;
}

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8}|#39);/gi, (match, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower.startsWith("#x")) {
      const code = parseInt(lower.slice(2), 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : "";
    }
    if (lower.startsWith("#")) {
      const code = parseInt(lower.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : "";
    }
    return ENTITIES[lower] ?? match;
  });
}

/**
 * HTML as plain text: comments, scripts, styles and the head dropped, line
 * breaks where blocks end, a bullet for each list item, every other tag
 * removed, the common entities decoded. The result is text; nothing of the
 * markup survives to be interpreted.
 *
 * One scan from the start to the end, never back: each `<` is looked at
 * once, and whatever it opens is skipped by searching forward from it. An
 * opener that is never closed (`<!--`, `<style`, a tag with no `>`) drops
 * the rest of the input rather than being searched for again from every
 * later `<`, so the time is linear in the length whatever the email holds —
 * a stranger's message cannot hold the server's one thread for minutes.
 * The input is cut to `MAX_BODY_INPUT` first.
 *
 * A `<` that opens nothing (`a < b`, `<<`) is kept as the text it is.
 * Entities are decoded in the text between tags only, after the tags are
 * gone, so a decoded `&lt;` is never read as markup.
 */
export function htmlToText(html: string): string {
  const source = html.length > MAX_BODY_INPUT ? html.slice(0, MAX_BODY_INPUT) : html;
  const out: string[] = [];
  const text = (from: number, to: number) => {
    if (to > from) out.push(decodeEntities(source.slice(from, to)));
  };
  let i = 0;
  while (i < source.length) {
    const open = source.indexOf("<", i);
    if (open === -1) {
      text(i, source.length);
      break;
    }
    text(i, open);
    const next = source.charCodeAt(open + 1);

    if (source.startsWith("<!--", open)) {
      const close = source.indexOf("-->", open + 4);
      if (close === -1) break;
      i = close + 3;
      continue;
    }

    const closing = next === 0x2f; // '/'
    TAG_NAME.lastIndex = open + (closing ? 2 : 1);
    const named = TAG_NAME.exec(source);
    if (named === null) {
      if (next === 0x21 || next === 0x3f || closing) {
        // `<!DOCTYPE …>`, `<?xml …?>`, `</ …>`: markup with no name of use, up to its `>`.
        const close = source.indexOf(">", open + 1);
        if (close === -1) break;
        i = close + 1;
        continue;
      }
      // A `<` that opens nothing is text.
      out.push("<");
      i = open + 1;
      continue;
    }

    const raw = named[1] as string;
    const name = isNameEnd(source.charCodeAt(TAG_NAME.lastIndex)) ? raw.toLowerCase() : "";
    const end = tagEnd(source, TAG_NAME.lastIndex);
    if (end === -1) break;
    i = end + 1;

    if (!closing && DROPPED.has(name)) {
      const closer = CLOSERS[name] as RegExp;
      closer.lastIndex = i;
      const found = closer.exec(source);
      if (found === null) break;
      const after = source.indexOf(">", found.index + found[0].length);
      if (after === -1) break;
      i = after + 1;
      continue;
    }
    if (name === "br" || (closing && BLOCK_ENDS.has(name))) out.push("\n");
    else if (!closing && name === "li") out.push("• ");
  }

  return cleanText(out.join(""))
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** The message's text: its text part, or its HTML turned into text. Each read no further than `MAX_BODY_INPUT`. */
export function bodyText(email: { text: string; html: string }): string {
  const text = cleanText(
    email.text.length > MAX_BODY_INPUT ? email.text.slice(0, MAX_BODY_INPUT) : email.text,
  ).trim();
  if (text !== "") return text;
  const html =
    email.html.length > MAX_BODY_INPUT ? email.html.slice(0, MAX_BODY_INPUT) : email.html;
  return html.trim() === "" ? "" : htmlToText(html);
}

/**
 * The text with the quoted earlier mail taken off the end, for showing in
 * the conversation (the whole text is stored too). Cut at the first line
 * that starts the quote — "On … wrote:" (also wrapped over two lines),
 * "-----Original Message-----", an Outlook header block — or at a trailing
 * run of `>` lines. When cutting would leave nothing, nothing is cut.
 */
export function stripQuoted(text: string): string {
  const lines = text.split("\n");
  let cut = -1;
  for (let i = 0; i < lines.length; i += 1) {
    const line = (lines[i] ?? "").trim();
    const joined = `${line} ${(lines[i + 1] ?? "").trim()}`.trim();
    if (
      /^On\b.{1,300}\bwrote:$/i.test(line) ||
      (/^On\b/i.test(line) && /\bwrote:$/i.test(joined) && joined.length < 400)
    ) {
      cut = i;
      break;
    }
    if (/^-{2,}\s*Original Message\s*-{2,}$/i.test(line) || /^_{10,}$/.test(line)) {
      cut = i;
      break;
    }
    if (/^From:\s.+/i.test(line) && /^(Sent|Date):\s.+/i.test((lines[i + 1] ?? "").trim())) {
      cut = i;
      break;
    }
  }
  let kept = cut === -1 ? lines : lines.slice(0, cut);
  // A trailing block of quoted lines.
  let end = kept.length;
  while (
    end > 0 &&
    ((kept[end - 1] ?? "").trim() === "" || (kept[end - 1] ?? "").trimStart().startsWith(">"))
  )
    end -= 1;
  if (end < kept.length && kept.slice(end).some((line) => line.trimStart().startsWith(">")))
    kept = kept.slice(0, end);
  const result = kept.join("\n").trim();
  return result === "" ? text.trim() : result;
}
