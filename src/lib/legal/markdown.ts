/**
 * The small part of Markdown the Agreement is written in, parsed into parts, sections
 * and blocks so pages render real headings, lists and tables (never raw HTML), and the
 * apps get the same outline from the API. Supported: `#` parts, `##` sections,
 * paragraphs, `- ` lists, pipe tables, `---` rules, `**bold**`, and bare https links and
 * email addresses.
 */

export interface InlineRun {
  text: string;
  bold?: boolean;
  href?: string;
}

export type AgreementBlock =
  | { kind: "paragraph"; runs: InlineRun[] }
  | { kind: "list"; items: InlineRun[][] }
  | { kind: "table"; head: InlineRun[][]; rows: InlineRun[][][] };

export interface AgreementSection {
  /** Anchor id, "section-21". */
  id: string;
  /**
   * A second anchor: the slug Markdown renderers give the section's ENGLISH heading
   * ("38-deleting-your-account"), the same in every language, so a link written that way
   * lands on the section too (withSectionAliases).
   */
  alias?: string;
  number: number | null;
  heading: string;
  blocks: AgreementBlock[];
}

export interface AgreementPart {
  /** Anchor id from the part's name: "terms-of-use", "privacy-policy", "giving". */
  id: string;
  number: number | null;
  /** "Terms of Use" (the name without "Part 1."). */
  name: string;
  /** The heading as written: "Part 1. Terms of Use". */
  heading: string;
  blocks: AgreementBlock[];
  sections: AgreementSection[];
}

export interface AgreementDocument {
  title: string;
  preamble: AgreementBlock[];
  parts: AgreementPart[];
}

export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const LINK = /(https:\/\/[^\s)]+[^\s).,;:]|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;

function linkify(text: string, bold: boolean): InlineRun[] {
  const runs: InlineRun[] = [];
  let at = 0;
  for (const match of text.matchAll(LINK)) {
    const start = match.index ?? 0;
    if (start > at) runs.push({ text: text.slice(at, start), ...(bold ? { bold } : {}) });
    const value = match[0];
    runs.push({
      text: value,
      href: value.startsWith("https://") ? value : `mailto:${value}`,
      ...(bold ? { bold } : {}),
    });
    at = start + value.length;
  }
  if (at < text.length) runs.push({ text: text.slice(at), ...(bold ? { bold } : {}) });
  return runs;
}

export function parseInline(text: string): InlineRun[] {
  const runs: InlineRun[] = [];
  const parts = text.split("**");
  parts.forEach((part, i) => {
    if (part) runs.push(...linkify(part, i % 2 === 1));
  });
  return runs;
}

/** The plain words of some runs. */
export function plainText(runs: readonly InlineRun[]): string {
  return runs.map((r) => r.text).join("");
}

function tableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function parseBlocks(lines: string[]): AgreementBlock[] {
  const blocks: AgreementBlock[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (!line.trim() || /^---+$/.test(line.trim())) {
      i++;
      continue;
    }
    if (line.startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i]!.startsWith("|")) rows.push(tableCells(lines[i++]!));
      const [head = [], , ...body] = rows;
      blocks.push({
        kind: "table",
        head: head.map(parseInline),
        rows: body.map((cells) => cells.map(parseInline)),
      });
      continue;
    }
    if (line.startsWith("- ")) {
      const items: InlineRun[][] = [];
      while (i < lines.length && lines[i]!.startsWith("- ")) {
        items.push(parseInline(lines[i++]!.slice(2).trim()));
      }
      blocks.push({ kind: "list", items });
      continue;
    }
    const paragraph: string[] = [];
    while (
      i < lines.length &&
      lines[i]!.trim() &&
      !lines[i]!.startsWith("- ") &&
      !lines[i]!.startsWith("|") &&
      !lines[i]!.startsWith("#")
    ) {
      paragraph.push(lines[i++]!.trim());
    }
    if (paragraph.length)
      blocks.push({ kind: "paragraph", runs: parseInline(paragraph.join(" ")) });
    else i++;
  }
  return blocks;
}

/** Each part's anchor by its number, whatever language its heading is written in. */
export const PART_IDS: Readonly<Record<number, string>> = {
  1: "terms-of-use",
  2: "privacy-policy",
  3: "giving",
};

/** Parse the Agreement's Markdown into its title, preamble, parts and sections. */
export function parseAgreement(markdown: string): AgreementDocument {
  const lines = markdown.split("\n");
  let title = "";
  const preamble: string[] = [];
  const parts: Array<{
    heading: string;
    lines: string[];
    sections: Array<{ heading: string; lines: string[] }>;
  }> = [];
  for (const line of lines) {
    const h1 = /^# (.+)$/.exec(line);
    const h2 = /^## (.+)$/.exec(line);
    if (h1) {
      if (!title) title = h1[1]!.trim();
      else parts.push({ heading: h1[1]!.trim(), lines: [], sections: [] });
      continue;
    }
    const part = parts.at(-1);
    if (h2 && part) {
      part.sections.push({ heading: h2[1]!.trim(), lines: [] });
      continue;
    }
    if (!part) preamble.push(line);
    else if (part.sections.length) part.sections.at(-1)!.lines.push(line);
    else part.lines.push(line);
  }
  return {
    title,
    preamble: parseBlocks(preamble),
    parts: parts.map((p) => {
      // "Part 1. Terms of Use", "Parte 1. Términos de uso", "제1부. 이용 약관", "第1部分. 使用条款":
      // the word around the number is the language's own; the number and the full stop are not.
      const m = /^[^\d]*?(\d+)[^\d.\s]*\.\s*(.+)$/.exec(p.heading);
      const name = m ? m[2]!.trim() : p.heading;
      const number = m ? Number(m[1]) : null;
      return {
        // Anchors are the same in every language, so /privacy, links and the apps find a part by id.
        id: (number !== null ? PART_IDS[number] : undefined) ?? slugify(name),
        number,
        name,
        heading: p.heading,
        blocks: parseBlocks(p.lines),
        sections: p.sections.map((s) => {
          const sm = /^(\d+)\.\s*(.+)$/.exec(s.heading);
          return {
            id: sm ? `section-${sm[1]}` : slugify(s.heading),
            number: sm ? Number(sm[1]) : null,
            heading: s.heading,
            blocks: parseBlocks(s.lines),
          };
        }),
      };
    }),
  };
}

/**
 * Give each numbered section its alias anchor from the English text of the same version:
 * "38. Deleting your account" is also reached as #38-deleting-your-account, in every
 * language, beside its own #section-38.
 */
export function withSectionAliases(
  doc: AgreementDocument,
  english: AgreementDocument,
): AgreementDocument {
  const byNumber = new Map<number, string>();
  for (const part of english.parts) {
    for (const s of part.sections) {
      if (s.number !== null) byNumber.set(s.number, slugify(s.heading));
    }
  }
  return {
    ...doc,
    parts: doc.parts.map((part) => ({
      ...part,
      sections: part.sections.map((s) => {
        const alias = s.number !== null ? byNumber.get(s.number) : undefined;
        return alias && alias !== s.id ? { ...s, alias } : s;
      }),
    })),
  };
}

/** The outline the API sends: one row per part and per section, in order. */
export function agreementOutline(doc: AgreementDocument) {
  return doc.parts.map((part) => ({
    id: part.id,
    number: part.number,
    heading: part.heading,
    name: part.name,
    sections: part.sections.map((s) => ({ id: s.id, number: s.number, heading: s.heading })),
  }));
}
