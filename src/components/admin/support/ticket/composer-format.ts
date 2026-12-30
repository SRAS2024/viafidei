/**
 * What the composer's formatting toolbar does to the text: it writes the
 * Support desk's restricted markup (`lib/support/markup.ts`) into a plain
 * textarea — `**bold**`, `*italic*`, lines starting `- ` or `1. `, and
 * `[text](https://…)` — which the server parses and renders, escaped, in the
 * conversation and in the email. A textarea rather than a rich editor
 * because VoiceOver reads and edits one reliably everywhere, and what is
 * typed is exactly what is sent.
 *
 * Each function takes the text and its selection and returns the new text
 * and the new selection; nothing here touches the DOM, so the tests hold
 * the rules directly.
 */

import { safeHref } from "@/lib/support/markup";

export interface TextEdit {
  value: string;
  /** Selection start and end, as `textarea.selectionStart` / `selectionEnd`. */
  start: number;
  end: number;
}

/** A list marker at the start of a line: `- `, `* `, `• `, `1. `, `1) `. */
const LIST_MARKER = /^(\s{0,3}(?:[-*•]|\d{1,3}[.)])\s+)/;

function clampEdit(edit: TextEdit): TextEdit {
  const length = edit.value.length;
  const start = Math.max(0, Math.min(edit.start, length));
  const end = Math.max(start, Math.min(edit.end, length));
  return { value: edit.value, start, end };
}

/**
 * Bold or italic. With nothing selected, a placeholder is written between
 * the markers and selected, so typing replaces it. With a selection, each
 * line of it is wrapped on its own (markers cannot span a line or a list
 * item), around its words only: spaces and a list marker stay outside.
 */
export function applyInline(input: TextEdit, marker: "**" | "*", placeholder: string): TextEdit {
  const edit = clampEdit(input);
  const { value, start, end } = edit;
  if (start === end) {
    const inserted = `${marker}${placeholder}${marker}`;
    return {
      value: value.slice(0, start) + inserted + value.slice(end),
      start: start + marker.length,
      end: start + marker.length + placeholder.length,
    };
  }
  const atLineStart = start === 0 || value[start - 1] === "\n";
  const lines = value
    .slice(start, end)
    .split("\n")
    .map((line, index) => {
      const listMarker = index > 0 || atLineStart ? (LIST_MARKER.exec(line)?.[1] ?? "") : "";
      const rest = line.slice(listMarker.length);
      const match = /^(\s*)(.*?)(\s*)$/s.exec(rest);
      const lead = match?.[1] ?? "";
      const core = match?.[2] ?? "";
      const trail = match?.[3] ?? "";
      return core === ""
        ? { text: line, before: line.length, core: "" }
        : {
            text: `${listMarker}${lead}${marker}${core}${marker}${trail}`,
            before: listMarker.length + lead.length + marker.length,
            core,
          };
    });
  const wrapped = lines.map((line) => line.text).join("\n");
  const next = value.slice(0, start) + wrapped + value.slice(end);
  // One line: the words stay selected, inside the markers. Several: the whole block.
  const only = lines.length === 1 ? lines[0] : undefined;
  if (only !== undefined && only.core !== "")
    return { value: next, start: start + only.before, end: start + only.before + only.core.length };
  return { value: next, start, end: start + wrapped.length };
}

/**
 * A bulleted or numbered list from the lines the selection touches (or the
 * line the caret is on). A line that already starts with a list marker gets
 * the new one instead; blank lines inside the selection are left alone. On
 * an empty line, just the marker is written. The caret goes to the end.
 */
export function applyList(input: TextEdit, ordered: boolean): TextEdit {
  const edit = clampEdit(input);
  const { value, start } = edit;
  // A selection that ends just after a line break does not take in the next line.
  const end = edit.end > start && value[edit.end - 1] === "\n" ? edit.end - 1 : edit.end;
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  const nextBreak = value.indexOf("\n", end);
  const lineEnd = nextBreak === -1 ? value.length : nextBreak;
  const lines = value.slice(lineStart, lineEnd).split("\n");
  let number = 0;
  const listed = lines
    .map((line) => {
      const content = line.replace(LIST_MARKER, "");
      if (content.trim() === "" && lines.length > 1) return line;
      number += 1;
      return `${ordered ? `${number}.` : "-"} ${content.trimStart()}`;
    })
    .join("\n");
  const caret = lineStart + listed.length;
  return {
    value: value.slice(0, lineStart) + listed + value.slice(lineEnd),
    start: caret,
    end: caret,
  };
}

/** Link text with the characters that would end or nest a link escaped, on one line. */
export function escapeLinkText(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\\[\]]/g, (char) => `\\${char}`);
}

/**
 * `[text](href)` in place of the selection, the caret after it. `href` must
 * already be one `safeHref` accepted; parentheses in it are percent-encoded
 * so the markup's `)` cannot end it early. Empty text uses the address.
 */
export function insertLink(input: TextEdit, text: string, href: string): TextEdit {
  const edit = clampEdit(input);
  const address = href.replace(/\(/g, "%28").replace(/\)/g, "%29");
  const label = escapeLinkText(text) || escapeLinkText(href.replace(/^mailto:/i, ""));
  const inserted = `[${label}](${address})`;
  const caret = edit.start + inserted.length;
  return {
    value: edit.value.slice(0, edit.start) + inserted + edit.value.slice(edit.end),
    start: caret,
    end: caret,
  };
}

/**
 * The address typed into the Link dialog, as a link the markup keeps, or
 * null: an email address becomes `mailto:`, an address with no scheme gets
 * `https://`, and then the server's own rule (`safeHref`) decides — only
 * `https:` and `mailto:` are ever links.
 */
export function linkAddress(typed: string): string | null {
  const value = typed.trim();
  if (value === "") return null;
  if (/^[^\s@:/]+@[^\s@:/]+\.[^\s@:/]+$/.test(value)) return safeHref(`mailto:${value}`);
  if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) return safeHref(`https://${value}`);
  return safeHref(value);
}
