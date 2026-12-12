/**
 * Journals (1.3, J1): what the app shares with the website's journal. The text is the same
 * plain text with the same few marks (**bold**, _italic_, "## " heading, "> " quote, "- " and
 * "1. " list items), so an entry reads the same in both places. Ported from the website's
 * JournalEditor.tsx (the toolbar), limits.ts and download/render-entry.ts (the reading rules).
 */
import { civilDate, fromCivil, inRange } from "@/screens/time";
import type { Waits } from "@/waiting/model";

/** The longest a title and a body may be (the website's limits.ts; the server refuses more). */
export const JOURNAL_TITLE_MAX = 200;
export const JOURNAL_BODY_MAX = 100_000;

/** One journal as the server keeps it (docs/api-v1.md §7, "Journals"). */
export type JournalEntry = {
  id: string;
  title: string;
  body: string;
  /** The day the entry is dated, "YYYY-MM-DD". */
  date: string;
  createdAt: string;
  updatedAt: string;
  isFavorite: boolean;
  /** The member's goal it was written for (1.4); null, or absent on an older server, for none. */
  goalId?: string | null;
};

/** What the member writes: the three fields. */
export type JournalFields = { title: string; body: string; date: string };

/** A journal as this phone shows it: as the account has it, with what waits here put over it. */
export type JournalHere = JournalEntry & { waits?: Waits };

/** An entry's words, and an entry with other words (src/waiting/send.ts). */
export const JOURNAL_WORDS = {
  of: ({ title, body, date }: JournalFields): JournalFields => ({ title, body, date }),
  on: (entry: JournalEntry, words: JournalFields): JournalEntry => ({
    ...entry,
    ...JOURNAL_WORDS.of(words),
  }),
};

/** Today, where the member is (the local calendar day, not UTC). */
export function todayDate(now: Date = new Date()): string {
  return civilDate(now);
}

/** Pure and tested: a real calendar day the journal covers (1970-2099). */
export function validJournalDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    civilDate(fromCivil(value)) === value &&
    inRange(value)
  );
}

/**
 * Text as the journal keeps it (the website's storableJournalText): line endings are LF, no
 * NUL, no half of an emoji (the server refuses those outright).
 */
export function storableJournalText(value: string): string {
  const text = value.replace(/\r\n?/g, "\n").replaceAll("\0", "");
  return typeof text.toWellFormed === "function" ? text.toWellFormed() : text;
}

/** What is written, as the journal keeps it. */
export const storableFields = ({ title, body, date }: JournalFields): JournalFields => ({
  title: storableJournalText(title).trim(),
  body: storableJournalText(body),
  date,
});

/** Pure and tested: newest date first, then the newest written. */
export function sortJournals<E extends JournalEntry>(entries: readonly E[]): E[] {
  return [...entries].sort((a, b) =>
    a.date === b.date
      ? b.createdAt < a.createdAt
        ? -1
        : b.createdAt > a.createdAt
          ? 1
          : 0
      : a.date < b.date
        ? 1
        : -1,
  );
}

export type JournalProblems = {
  title: "required" | "tooLong" | null;
  body: "tooLong" | null;
};

/** Pure and tested: what stops a save. A title is required; both fields have their limits. */
export function journalProblems(fields: Pick<JournalFields, "title" | "body">): JournalProblems {
  const title = storableJournalText(fields.title).trim();
  return {
    title: !title ? "required" : title.length > JOURNAL_TITLE_MAX ? "tooLong" : null,
    body: storableJournalText(fields.body).length > JOURNAL_BODY_MAX ? "tooLong" : null,
  };
}

// --- The toolbar ---------------------------------------------------------------------------

/** The six marks of the website's toolbar, in its order. */
export const FORMATS = ["bold", "italic", "heading", "quote", "bullet", "numbered"] as const;
export type Format = (typeof FORMATS)[number];

/** What each button writes (the website's TOOLBAR: insertBefore, insertAfter). */
const MARKS: Record<Format, { before: string; after: string }> = {
  bold: { before: "**", after: "**" },
  italic: { before: "_", after: "_" },
  heading: { before: "\n## ", after: "\n" },
  quote: { before: "\n> ", after: "\n" },
  bullet: { before: "\n- ", after: "" },
  numbered: { before: "\n1. ", after: "" },
};

export type Selection = { start: number; end: number };

/**
 * Pure and tested: `text` with a button's marks around the selection, and where the caret goes
 * (after the selected words, before the closing mark, as the website's wrapSelection). The line
 * marks start a new line; where the caret is already at the start of one, no empty line is added
 * (the entry reads the same, and a mark at the very top does not leave a blank first line).
 */
export function applyFormat(
  text: string,
  selection: Selection,
  format: Format,
): { text: string; selection: Selection } {
  const start = Math.max(0, Math.min(selection.start, text.length));
  const end = Math.max(start, Math.min(selection.end, text.length));
  const { before: rawBefore, after } = MARKS[format];
  const atLineStart = start === 0 || text[start - 1] === "\n";
  const before = rawBefore.startsWith("\n") && atLineStart ? rawBefore.slice(1) : rawBefore;
  const selected = text.slice(start, end);
  const caret = start + before.length + selected.length;
  return {
    text: text.slice(0, start) + before + selected + after + text.slice(end),
    selection: { start: caret, end: caret },
  };
}

// --- Reading -------------------------------------------------------------------------------

/** A run of words, with the marks that apply to it. */
export type Run = { text: string; bold?: boolean; italic?: boolean };

/**
 * Bold, then italic, within one line. An underscore counts only at a word's edge, so
 * "snake_case_name" stays as typed; a pair with nothing between them stays as typed too.
 */
const BOLD = /\*\*(\S(?:.*?\S)??)\*\*/g;
const ITALIC = /(^|[^\p{L}\p{N}_])_(\S(?:.*?\S)??)_(?![\p{L}\p{N}_])/gu;

function italicRuns(text: string, bold: boolean): Run[] {
  const out: Run[] = [];
  const push = (t: string, italic: boolean) => {
    if (t) out.push({ text: t, ...(bold ? { bold } : {}), ...(italic ? { italic } : {}) });
  };
  let at = 0;
  for (const m of text.matchAll(ITALIC)) {
    const lead = m[1] ?? "";
    const from = m.index + lead.length;
    push(text.slice(at, from), false);
    push(m[2] ?? "", true);
    at = m.index + m[0].length;
  }
  push(text.slice(at), false);
  return out;
}

/** Pure and tested: one line's words as runs, each with its bold and italic. */
export function inlineRuns(line: string): Run[] {
  const out: Run[] = [];
  let at = 0;
  for (const m of line.matchAll(BOLD)) {
    out.push(...italicRuns(line.slice(at, m.index), false));
    out.push(...italicRuns(m[1] ?? "", true));
    at = m.index + m[0].length;
  }
  out.push(...italicRuns(line.slice(at), false));
  return out.length ? out : [{ text: "" }];
}

export type JournalBlock =
  | { kind: "heading"; runs: Run[] }
  | { kind: "paragraph"; lines: Run[][] }
  | { kind: "quote"; lines: Run[][] }
  | { kind: "bullets"; items: Run[][] }
  | { kind: "numbers"; items: { mark: string; runs: Run[] }[] };

const HEADING = /^##\s+(.*)$/;
const QUOTE = /^>\s?(.*)$/;
const BULLET = /^[-*]\s+(.*)$/;
/** A number a list item can carry and show as typed ("007." cannot; nor can a very long one). */
const NUMBERED = /^(0|[1-9]\d{0,8})\.\s+(.*)$/;

/**
 * A numbered line is a list item beside another one, or as the toolbar's "1.". Alone, with any
 * other number, it is a sentence that starts with one ("1917. The year of Fatima").
 */
function startsListItem(lines: string[], at: number): boolean {
  const line = NUMBERED.exec(lines[at]!);
  if (!line) return false;
  return (
    line[1] === "1" || NUMBERED.test(lines[at - 1] ?? "") || NUMBERED.test(lines[at + 1] ?? "")
  );
}

/**
 * Pure and tested: the entry's text as blocks to draw (the website's renderJournalBody, with
 * the same rules for what starts each). A heading is its own line; a run of quote lines, of
 * bullets, of numbered lines or of plain lines is one block; a blank line ends a block. The
 * toolbar can only write "1.", so a run of nothing but 1s is its list and counts up; any
 * other numbers are the writer's own and are shown as typed.
 */
export function parseJournal(body: string): JournalBlock[] {
  const blocks: JournalBlock[] = [];
  type Open =
    | { kind: "paragraph" | "quote"; lines: string[] }
    | { kind: "bullets"; lines: string[] }
    | { kind: "numbers"; lines: string[]; numbers: string[] };
  let open: Open | null = null;

  const close = () => {
    if (!open) return;
    const o: Open = open;
    open = null;
    if (o.kind === "numbers") {
      const counted = o.numbers.length > 1 && o.numbers.every((n) => n === "1");
      blocks.push({
        kind: "numbers",
        items: o.lines.map((line, i) => ({
          mark: `${counted ? i + 1 : o.numbers[i]}.`,
          runs: inlineRuns(line),
        })),
      });
    } else if (o.kind === "bullets") {
      blocks.push({ kind: "bullets", items: o.lines.map(inlineRuns) });
    } else {
      blocks.push({ kind: o.kind, lines: o.lines.map(inlineRuns) });
    }
  };
  const add = (kind: Open["kind"], line: string, number?: string) => {
    if (open?.kind !== kind) {
      close();
      open = (kind === "numbers" ? { kind, lines: [], numbers: [] } : { kind, lines: [] }) as Open;
    }
    open!.lines.push(line);
    if (open!.kind === "numbers" && number) open!.numbers.push(number);
  };

  const lines = body
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trim());
  for (const [at, line] of lines.entries()) {
    if (!line) {
      close();
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      close();
      blocks.push({ kind: "heading", runs: inlineRuns(heading[1]!) });
      continue;
    }
    const quote = QUOTE.exec(line);
    if (quote) {
      add("quote", quote[1]!);
      continue;
    }
    const bullet = BULLET.exec(line);
    if (bullet) {
      add("bullets", bullet[1]!);
      continue;
    }
    if (startsListItem(lines, at)) {
      const [, number, item] = NUMBERED.exec(line)!;
      add("numbers", item!, number);
      continue;
    }
    add("paragraph", line);
  }
  close();
  return blocks;
}

/** The words of some runs, without their marks (what a screen reader is given). */
export const plain = (runs: readonly Run[]): string => runs.map((r) => r.text).join("");
