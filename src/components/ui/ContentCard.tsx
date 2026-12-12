import Link from "next/link";
import type { ReactNode } from "react";

import { cardLineText, type CardLine } from "@/lib/content-shared/card-line";
import { normalizeSearchText } from "@/lib/content-shared/list-search";

import { keepPhrasesWhole } from "./keep-whole";

export interface ContentCardProps {
  href: string;
  /** The item's name: always the first and largest thing on the card. */
  title: string;
  /** The card's heading level: one below whatever heading the card sits under. */
  titleAs?: "h2" | "h3" | "h4";
  /** The language of the title when it differs from the page's. */
  lang?: string;
  /**
   * Short lines under the title, in order: a type, a patronage, a feast day, years.
   * A line that only repeats words of the title is left off.
   */
  meta?: ReadonlyArray<CardLine | null | undefined>;
  /** How many lines each meta line may run to. Default 2. */
  metaLines?: number;
  /** A thematic sentence that belongs under the title (a novena's intention). */
  theme?: string | null;
  /** The language of that sentence when it differs from the page's. */
  themeLang?: string;
  /** The description preview. */
  summary?: string | null;
  /** The language of the description when it differs from the page's. */
  summaryLang?: string;
  /** The language of the lines under the title when it differs from the page's. */
  metaLang?: string;
  /** The quiet action on the card's bottom line ("Open"). */
  action?: string | null;
  /** Controls that are not the card's own link (a directions button). */
  children?: ReactNode;
}

/** Roughly how many characters of title type fit one line of a three-column card. */
const TITLE_CHARS_PER_LINE = 32;

/**
 * Lines of description to show beside a title of this length. A two-line title
 * gives up one line of description and a three-line title two, so a row's cards
 * come out the same height: one unusually long neighbouring title does not leave
 * blank space in the others, and their actions still share a line. It is the least
 * a description gets in a row: `.vf-entry-fit` lets it run on into whatever room the
 * row leaves, since where a title really wraps cannot be known from its length.
 */
export function summaryLinesFor(title: string, wanted = 4): number {
  const titleLines = Math.max(1, Math.ceil(title.trim().length / TITLE_CHARS_PER_LINE));
  return Math.max(2, wanted + 1 - titleLines);
}

/** The endings that make another form of the same word: "vocations", "vocational". */
const SIMPLE_ENDINGS = ["s", "es", "al", "als"];

/**
 * Two forms of one word: "vocation" and "vocations" or "vocational". The shorter has
 * at least five letters and the longer adds only a simple ending, so "Mark" is not
 * taken for "Market", nor "Marian" for "Marianne".
 */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const [shorter, longer] = a.length < b.length ? [a, b] : [b, a];
  return (
    shorter.length >= 5 &&
    longer.startsWith(shorter) &&
    SIMPLE_ENDINGS.includes(longer.slice(shorter.length))
  );
}

/**
 * Whether a line under a title says nothing the title does not: "Almsgiving" under
 * "Almsgiving", "Penance" under "Friday Penance", "Vocation" under "Vocational
 * Discernment". A label is there to add something, and a screen reader would
 * otherwise read the same word twice.
 */
export function lineRepeatsTitle(title: string, line: string): boolean {
  const titleWords = normalizeSearchText(title).split(" ").filter(Boolean);
  const words = normalizeSearchText(line).split(" ").filter(Boolean);
  return (
    words.length > 0 && words.every((word) => titleWords.some((other) => sameWord(word, other)))
  );
}

/** A line's words, with the part of it that stands in another language marked. */
function LineWords({ line }: { line: CardLine }) {
  if (typeof line === "string") return <>{line}</>;
  const at = Math.max(0, line.text.indexOf(line.part));
  return (
    <>
      {line.text.slice(0, at)}
      <span lang={line.lang}>{line.part}</span>
      {line.text.slice(at + line.part.length)}
    </>
  );
}

/** A regnal numeral stays with its name: "Pius XII", never "Pius" and then "XII". */
export function keepNumeralWithName(title: string): string {
  return title.replace(/(\p{L}) (?=[IVXLCDM]+(?:[\s,.;:)]|$))/gu, "$1\u00a0");
}

/**
 * One item in a collection: prayers, saints, guides, novenas, popes and the rest
 * all share this shape.
 *
 * The title's link stretches over the whole card (`.vf-entry-link::after`), so
 * the card is one big target while a screen reader hears a link with the item's
 * name, then its metadata and description as ordinary text. That is also what
 * lets a card hold a real control such as Get directions: a button nested in a
 * link is invalid HTML.
 */
export function ContentCard({
  href,
  title,
  titleAs: Heading = "h2",
  lang,
  meta,
  metaLines = 2,
  theme,
  themeLang,
  summary,
  summaryLang,
  metaLang,
  action,
  children,
}: ContentCardProps) {
  const lines = (meta ?? []).filter((line): line is CardLine => {
    const text = line ? cardLineText(line) : "";
    return text.trim() !== "" && !lineRepeatsTitle(title, text);
  });
  const themeLine = theme && !lineRepeatsTitle(title, theme) ? theme : null;
  return (
    <article className="vf-entry">
      <Heading className="vf-entry-title">
        <Link href={href} className="vf-entry-link" lang={lang}>
          {keepPhrasesWhole(keepNumeralWithName(title))}
        </Link>
      </Heading>
      {lines.map((line, i) => (
        <p
          key={`${i}:${cardLineText(line)}`}
          className="vf-entry-meta vf-clamp"
          style={{ "--clamp": metaLines } as React.CSSProperties}
          lang={metaLang}
        >
          <LineWords line={line} />
        </p>
      ))}
      {themeLine ? (
        <p className="vf-entry-theme" lang={themeLang}>
          {themeLine}
        </p>
      ) : null}
      {summary ? (
        <p
          className="vf-entry-summary vf-entry-fit"
          style={{ "--clamp": summaryLinesFor(title) } as React.CSSProperties}
        >
          <span className="vf-clamp" lang={summaryLang}>
            {summary}
          </span>
        </p>
      ) : null}
      {children}
      {action ? (
        <p className="vf-entry-action" aria-hidden="true">
          {action} <span>→</span>
        </p>
      ) : null}
    </article>
  );
}
