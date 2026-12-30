/**
 * The Support desk's restricted markup: what the reply and note composer's
 * toolbar writes, and the only formatting a reply or a note can carry.
 *
 * It is a small subset of Markdown, parsed here into a tree of a handful of
 * node types and never into HTML a browser parses. The console renders the
 * tree as React elements (escaped by React); the reply email renders it with
 * `renderMarkupHtml`, which escapes every character of text and every
 * attribute it writes. Nothing a person types can therefore become a tag, an
 * attribute or a script anywhere: there is no path from this source to
 * `dangerouslySetInnerHTML`, and none is needed.
 *
 * The syntax, and nothing else:
 *
 *   **bold**          *italic* or _italic_
 *   [text](https://example.com)   [text](mailto:someone@example.com)
 *   - item / * item   a bulleted list (one item per line)
 *   1. item           a numbered list
 *   a blank line      a new paragraph; a single line break stays a line break
 *   \*  \_  \[  \]  \\  a literal character
 *
 * A link is kept only when its address is `https:` (a valid URL with a host
 * and no user name or password, at most 2,048 characters) or `mailto:` one
 * valid address; anything else — `javascript:`, `data:`, `http:`, a relative
 * path — is shown as the text the person typed, brackets and all. Bold and
 * italic nest at most three deep, and a link's text cannot hold a link. The
 * source is capped (`MAX_MARKUP_LENGTH`) and parsed in time linear in its
 * length, so a pathological run of asterisks costs nothing.
 *
 * Control characters (other than line breaks and tabs) and the Unicode
 * direction overrides, which can make text read differently from what it
 * is, are removed before anything else.
 */

/** The longest reply or note the composer takes, in characters. */
export const MAX_MARKUP_LENGTH = 20_000;

/** How deep bold and italic may nest inside each other. */
const MAX_DEPTH = 3;

/** The longest link address kept as a link. */
const MAX_HREF_LENGTH = 2048;

export type MarkupInline =
  | { type: "text"; text: string }
  | { type: "bold"; children: MarkupInline[] }
  | { type: "italic"; children: MarkupInline[] }
  | { type: "link"; href: string; children: MarkupInline[] }
  | { type: "break" };

export type MarkupBlock =
  | { type: "paragraph"; children: MarkupInline[] }
  | { type: "list"; ordered: boolean; items: MarkupInline[][] };

/** The characters a backslash makes literal. */
const ESCAPABLE = new Set(["\\", "*", "_", "[", "]", "(", ")", "-", "#", "."]);

/**
 * Remove what must never reach a reader: C0 controls except tab and line
 * feed, DEL, C1 controls, and the bidirectional overrides and isolates.
 * Carriage returns become line feeds.
 */
export function cleanText(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f‎‏‪-‮⁦-⁩]/g, "");
}

/** One valid email address, or null: the same shape `mailto:` links and recipients are held to. */
export function isPlainEmailAddress(value: string): boolean {
  if (value.length < 3 || value.length > 254) return false;
  const at = value.lastIndexOf("@");
  if (at < 1 || at > 64) return false;
  return /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/.test(
    value,
  );
}

/**
 * A link address the markup keeps, normalised, or null. `https:` with a host
 * and no credentials, or `mailto:` exactly one address (no query: a
 * `?body=` or `?cc=` would write the reader's email for them).
 */
export function safeHref(raw: string): string | null {
  const value = raw.trim();
  if (value.length === 0 || value.length > MAX_HREF_LENGTH) return null;
  if (/[\u0000- \u007f-\u009f<>"'`\\]/.test(value)) return null;
  if (/^mailto:/i.test(value)) {
    const address = value.slice("mailto:".length);
    return isPlainEmailAddress(address) ? `mailto:${address}` : null;
  }
  if (!/^https:\/\//i.test(value)) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (
    url.protocol !== "https:" ||
    url.hostname === "" ||
    url.username !== "" ||
    url.password !== ""
  )
    return null;
  const href = url.toString();
  return href.length <= MAX_HREF_LENGTH ? href : null;
}

/* ------------------------------------------------------------------------ */
/* Inline                                                                    */
/* ------------------------------------------------------------------------ */

const isWordChar = (char: string | undefined): boolean =>
  char !== undefined && /[\p{L}\p{N}]/u.test(char);
const isSpace = (char: string | undefined): boolean => char === undefined || /\s/.test(char);

interface InlineState {
  /** Per delimiter, the first position from which a search for its closer already failed. */
  failedFrom: Map<string, number>;
}

/**
 * The position of the delimiter that closes one opened at `from - delimiter.length`,
 * or -1. A closer is not escaped, is preceded by a non-space, and (for `_`)
 * is not inside a word, so `snake_case_name` stays as it is. A search that
 * fails is remembered: every later search for the same delimiter from that
 * point on would fail too, which is what keeps the parse linear.
 */
function findCloser(
  src: string,
  delimiter: string,
  from: number,
  end: number,
  state: InlineState,
): number {
  const failed = state.failedFrom.get(`${delimiter}:${end}`);
  if (failed !== undefined && from >= failed) return -1;
  let i = from;
  while (i < end) {
    const char = src[i];
    if (char === "\\") {
      i += 2;
      continue;
    }
    if (src.startsWith(delimiter, i) && i + delimiter.length <= end) {
      const before = src[i - 1];
      const after = src[i + delimiter.length];
      const single = delimiter.length === 1;
      // A single `*` must not be half of a `**`.
      const partOfDouble = single && delimiter === "*" && (after === "*" || before === "*");
      const wordBoundaryOk = delimiter !== "_" || !isWordChar(after);
      if (i > from && !isSpace(before) && !partOfDouble && wordBoundaryOk) return i;
    }
    i += 1;
  }
  state.failedFrom.set(`${delimiter}:${end}`, Math.min(failed ?? Number.POSITIVE_INFINITY, from));
  return -1;
}

/** `[text](href)` starting at `start`, or null. The text may not span a line or hold brackets of its own. */
function matchLink(
  src: string,
  start: number,
  end: number,
): { text: string; href: string; next: number } | null {
  let i = start + 1;
  let text = "";
  while (i < end) {
    const char = src[i] as string;
    if (char === "\\" && i + 1 < end) {
      text += char + (src[i + 1] as string);
      i += 2;
      continue;
    }
    if (char === "]") break;
    if (char === "[" || char === "\n") return null;
    text += char;
    i += 1;
  }
  if (src[i] !== "]" || src[i + 1] !== "(" || text.trim() === "") return null;
  // Looked for only as far as the longest address kept, so a run of
  // unclosed `[x](` costs a bounded scan each.
  const window = src.slice(i + 2, Math.min(end, i + 2 + MAX_HREF_LENGTH + 1));
  const offset = window.indexOf(")");
  if (offset === -1) return null;
  const close = i + 2 + offset;
  const raw = src.slice(i + 2, close);
  if (raw.includes("\n")) return null;
  const href = safeHref(raw);
  if (href === null) return null;
  return { text, href, next: close + 1 };
}

function pushText(out: MarkupInline[], text: string): void {
  if (text === "") return;
  const last = out[out.length - 1];
  if (last !== undefined && last.type === "text") last.text += text;
  else out.push({ type: "text", text });
}

function parseInline(
  src: string,
  depth: number,
  allowLinks: boolean,
  state: InlineState,
): MarkupInline[] {
  const out: MarkupInline[] = [];
  const end = src.length;
  let buffer = "";
  const flush = () => {
    pushText(out, buffer);
    buffer = "";
  };
  let i = 0;
  while (i < end) {
    const char = src[i] as string;
    if (char === "\\" && i + 1 < end && ESCAPABLE.has(src[i + 1] as string)) {
      buffer += src[i + 1];
      i += 2;
      continue;
    }
    if (char === "\n") {
      flush();
      out.push({ type: "break" });
      i += 1;
      continue;
    }
    if (depth < MAX_DEPTH && src.startsWith("**", i) && !isSpace(src[i + 2])) {
      const close = findCloser(src, "**", i + 2, end, state);
      if (close !== -1) {
        flush();
        out.push({
          type: "bold",
          children: parseInline(src.slice(i + 2, close), depth + 1, allowLinks, freshState()),
        });
        i = close + 2;
        continue;
      }
    }
    if (
      depth < MAX_DEPTH &&
      (char === "*" || char === "_") &&
      src[i + 1] !== char &&
      !isSpace(src[i + 1])
    ) {
      // An underscore opens only at the start of a word.
      const opens = char === "*" || !isWordChar(src[i - 1]);
      const close = opens ? findCloser(src, char, i + 1, end, state) : -1;
      if (close !== -1) {
        flush();
        out.push({
          type: "italic",
          children: parseInline(src.slice(i + 1, close), depth + 1, allowLinks, freshState()),
        });
        i = close + 1;
        continue;
      }
    }
    if (allowLinks && char === "[") {
      const link = matchLink(src, i, end);
      if (link !== null) {
        flush();
        const children = parseInline(link.text, depth + 1, false, freshState());
        out.push({
          type: "link",
          href: link.href,
          children: children.length > 0 ? children : [{ type: "text", text: link.href }],
        });
        i = link.next;
        continue;
      }
    }
    buffer += char;
    i += 1;
  }
  flush();
  return out;
}

function freshState(): InlineState {
  return { failedFrom: new Map() };
}

/* ------------------------------------------------------------------------ */
/* Blocks                                                                    */
/* ------------------------------------------------------------------------ */

const BULLET = /^ {0,3}[-*•]\s+(.*)$/;
const NUMBERED = /^ {0,3}\d{1,3}[.)]\s+(.*)$/;

/**
 * Parse the source into blocks. Longer than `MAX_MARKUP_LENGTH` is cut
 * there; the routes refuse it before it gets this far.
 */
export function parseMarkup(source: string): MarkupBlock[] {
  const text = cleanText(source).slice(0, MAX_MARKUP_LENGTH);
  const blocks: MarkupBlock[] = [];
  const state: { paragraph: string[]; list: { ordered: boolean; items: string[] } | null } = {
    paragraph: [],
    list: null,
  };

  const endParagraph = () => {
    const joined = state.paragraph.join("\n").trim();
    if (joined !== "")
      blocks.push({ type: "paragraph", children: parseInline(joined, 0, true, freshState()) });
    state.paragraph = [];
  };
  const endList = () => {
    const list = state.list;
    if (list !== null && list.items.length > 0) {
      blocks.push({
        type: "list",
        ordered: list.ordered,
        items: list.items.map((item) => parseInline(item.trim(), 0, true, freshState())),
      });
    }
    state.list = null;
  };

  for (const line of text.split("\n")) {
    if (line.trim() === "") {
      endParagraph();
      endList();
      continue;
    }
    const bullet = BULLET.exec(line);
    const numbered = bullet === null ? NUMBERED.exec(line) : null;
    const item = bullet ?? numbered;
    if (item !== null && (item[1] ?? "").trim() !== "") {
      endParagraph();
      const ordered = numbered !== null;
      if (state.list === null || state.list.ordered !== ordered) {
        endList();
        state.list = { ordered, items: [] };
      }
      state.list.items.push(item[1] ?? "");
      continue;
    }
    endList();
    state.paragraph.push(line);
  }
  endParagraph();
  endList();
  return blocks;
}

/**
 * Plain text as blocks, with no markup read at all: a customer's message,
 * shown paragraph by paragraph with its line breaks, and nothing in it
 * treated as formatting.
 */
export function plainTextBlocks(value: string): MarkupBlock[] {
  return cleanText(value)
    .split(/\n[ \t]*\n+/)
    .map((paragraph) => paragraph.replace(/^\n+|\n+$/g, ""))
    .filter((paragraph) => paragraph.trim() !== "")
    .map((paragraph) => {
      const children: MarkupInline[] = [];
      paragraph.split("\n").forEach((line, index) => {
        if (index > 0) children.push({ type: "break" });
        pushText(children, line);
      });
      return { type: "paragraph" as const, children };
    });
}

/* ------------------------------------------------------------------------ */
/* Rendering                                                                 */
/* ------------------------------------------------------------------------ */

function inlineText(nodes: readonly MarkupInline[]): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case "text":
          return node.text;
        case "break":
          return "\n";
        case "bold":
        case "italic":
          return inlineText(node.children);
        case "link": {
          const label = inlineText(node.children);
          const target = node.href.startsWith("mailto:")
            ? node.href.slice("mailto:".length)
            : node.href;
          return label === target || label === node.href ? target : `${label} (${target})`;
        }
      }
    })
    .join("");
}

/** The blocks as plain text: the email's text part, the list preview, the notes' search text. */
export function markupToText(blocks: readonly MarkupBlock[]): string {
  return blocks
    .map((block) => {
      if (block.type === "paragraph") return inlineText(block.children);
      return block.items
        .map((item, index) => `${block.ordered ? `${index + 1}.` : "•"} ${inlineText(item)}`)
        .join("\n");
    })
    .join("\n\n")
    .trim();
}

/** Every character that means something in HTML, escaped (the same set as the email shell's `escapeHtml`). */
function escape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface MarkupHtmlStyle {
  paragraph: string;
  list: string;
  listItem: string;
  link: string;
}

function inlineHtml(nodes: readonly MarkupInline[], style: MarkupHtmlStyle): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case "text":
          return escape(node.text);
        case "break":
          return "<br>";
        case "bold":
          return `<strong>${inlineHtml(node.children, style)}</strong>`;
        case "italic":
          return `<em>${inlineHtml(node.children, style)}</em>`;
        case "link":
          return `<a href="${escape(node.href)}" style="${escape(style.link)}">${inlineHtml(node.children, style)}</a>`;
      }
    })
    .join("");
}

/**
 * The blocks as HTML for an email body. Every text node and attribute is
 * escaped here, and the only tags written are p, br, strong, em, ul, ol, li
 * and a (with an href `safeHref` already accepted), each with the inline
 * style the caller gives.
 */
export function renderMarkupHtml(blocks: readonly MarkupBlock[], style: MarkupHtmlStyle): string {
  return blocks
    .map((block) => {
      if (block.type === "paragraph")
        return `<p style="${escape(style.paragraph)}">${inlineHtml(block.children, style)}</p>`;
      const tag = block.ordered ? "ol" : "ul";
      const items = block.items
        .map((item) => `<li style="${escape(style.listItem)}">${inlineHtml(item, style)}</li>`)
        .join("");
      return `<${tag} style="${escape(style.list)}">${items}</${tag}>`;
    })
    .join("\n");
}

/** True when the source holds no text at all once parsed (only spaces, or only empty markup). */
export function isBlankMarkup(source: string): boolean {
  return markupToText(parseMarkup(source)).trim() === "";
}
