"use client";

import { Fragment, useId, useState, type ReactNode } from "react";

import type { PrayerLineKind } from "@/lib/content-shared/prayer-format";
import { resolvePrayerLanguage } from "@/lib/content-shared/prayer-language";
import { tokenizePrayerMentions } from "@/lib/content-shared/prayer-mentions";

import type { GuidePrayerData } from "./GuidePrayers";
import {
  PrayerLanguageChips,
  UnofficialTranslationNote,
  usePrayerLanguage,
  usePrayerLanguageSetup,
} from "./PrayerLanguageChips";
import { PrayerText, type PrayerHeadingLevel } from "./PrayerText";

/**
 * Text with the prayers it names made inline-expandable.
 *
 * Whenever a step, a day, an instruction or a Rosary/chaplet prayer names one of
 * the prayers supplied (e.g. "pray the Our Father", "end with a Glory Be"), that
 * name becomes a link-styled button: pressing it drops the full prayer open right
 * under the text, so it is readily available without scrolling to a list, and a
 * screen reader meets it next. Each opened prayer has the look of a disclosure,
 * its text set as prayer (`PrayerText`) at full size, with the shared Latin /
 * Greek language chips (`PrayerLanguageChips`); Latin and Greek are marked
 * translate="no" so they are never auto-translated. Falls back to plain text when
 * nothing matches, so it is safe to use anywhere.
 *
 * Which spans count as a prayer's name is decided by `tokenizePrayerMentions`.
 * Pass `matchCase` when the text is itself prayer (see that module): it is then
 * set as prayer too, and a named prayer opens under the stanza that names it, so
 * the second "(Hail Mary)" of the Angelus opens under the second versicle. In an
 * instruction the prayers open under the paragraph, in the order they are named.
 *
 * Each panel's id is unique to its text (`useId`), so the same prayer opened
 * from two days of a novena is two panels with two ids, and each toggle's
 * `aria-controls` names its own. The panel title's heading level follows the
 * text's place in the page (`headingLevel`): an h2 straight under a prayer
 * page's h1, an h4 inside a guide step headed h3.
 */

type PanelHeadingLevel = 2 | 3 | 4;

function InlinePrayerPanel({
  prayer,
  id,
  headingLevel,
}: {
  prayer: GuidePrayerData;
  id: string;
  headingLevel: PanelHeadingLevel;
}) {
  const { language, toggle } = usePrayerLanguage();
  const { readerLanguage, groupFor } = usePrayerLanguageSetup();
  const { vernacular, alternates, shown } = resolvePrayerLanguage(
    prayer.variants,
    language,
    readerLanguage,
  );
  const activeCode = shown && shown !== vernacular ? shown.code : null;
  const Heading = `h${headingLevel}` as const;

  return (
    <div id={id} className="vf-disclosure vf-inline-prayer">
      <div className="vf-inline-prayer-head">
        <Heading
          className="vf-disclosure-title"
          // The reader's language when translated, English when not, wherever it opens.
          lang={
            readerLanguage === "en" ? undefined : prayer.titleTranslated ? readerLanguage : "en"
          }
        >
          {prayer.title}
        </Heading>
        <PrayerLanguageChips
          options={alternates}
          active={activeCode}
          onSelect={(code) => toggle(code, activeCode)}
          label={groupFor.replace("{title}", prayer.title)}
        />
      </div>
      <div className="vf-disclosure-body">
        {shown ? (
          <>
            <PrayerText
              text={shown.text}
              // The reader's language when the vernacular holds their translation.
              lang={shown.lang ?? shown.code}
              preserve={shown.preserve}
              headingLevel={(headingLevel + 1) as PrayerHeadingLevel}
            />
            <UnofficialTranslationNote variant={shown} />
          </>
        ) : (
          <p className="vf-fineprint" lang={readerLanguage === "en" ? undefined : "en"}>
            Text not available.
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * The link that opens a prayer: a real button, named by the words in the text. A button
 * is a box on the line, and a line may break on either side of one, which used to leave a
 * comma or a full stop at the start of the next line. So the punctuation around a name
 * sits in the box with it, out of the button's name and out of its underline.
 */
function PrayerToggle({
  label,
  before,
  after,
  expanded,
  controls,
  onToggle,
}: {
  label: string;
  before: string;
  after: string;
  expanded: boolean;
  controls: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      aria-controls={controls}
      className="vf-link vf-inline-prayer-toggle"
    >
      {before ? (
        <span aria-hidden="true" className="vf-inline-prayer-mark">
          {before}
        </span>
      ) : null}
      {label}
      <span className="vf-inline-prayer-end">
        <svg
          aria-hidden="true"
          width="10"
          height="10"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="vf-inline-prayer-chevron"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
        {after ? (
          <span aria-hidden="true" className="vf-inline-prayer-mark">
            {after}
          </span>
        ) : null}
      </span>
    </button>
  );
}

const ONLY_PUNCTUATION = /^[\s\p{P}]+$/u;
/** The rest of the word when a name is possessive: the Magnificat's first words. */
const POSSESSIVE = /^['’]s\b/;
/** What closes on a prayer's name: the comma or bracket after it. */
const CLOSES_ON_NAME = /^[,.;:!?)\]”’"'—–]*/u;
/** What opens on a prayer's name: a bracket or a quotation mark. */
const OPENS_ON_NAME = /[(\[“‘"']*$/u;

interface OpenedPrayer {
  slug: string;
  place: number | null;
}

/** What follows a prayer's name when the line only says how often to pray it. */
const HOW_OFTEN = /^[,;]?\s*(?:thrice|twice|once|[\p{L}\d-]+ times)\b/iu;
/** What stands between two names when the line only lists the prayers to say. */
const ONLY_JOINS = /^[,;]?\s*(?:and|or|then)?\s*$/i;

/** Letters and digits only, for comparing what a line says with a prayer's words. */
const plainWords = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** The line is nothing but the prayer's opening words: "Glory be to the Father." */
function onlyItsOpening(words: string, prayer: GuidePrayerData | undefined): boolean {
  const said = plainWords(words);
  return !!prayer?.variants.some(
    (variant) => plainWords(variant.text.split(/[,;:.!?\n]/)[0] ?? "") === said,
  );
}

/**
 * In text that is itself prayer, a spoken line opening with a prayer's name and
 * going on is saying the words, not naming the prayer: "Glory be to Thee, O Lord"
 * and the Our Father given in full. A line still points at the prayer when it says
 * how often to pray it ("Ave Maria thrice.", "Hail Mary, three times."), lists
 * prayers ("Pater noster and Ave Maria."), gives only the prayer's opening words
 * ("Glory be to the Father.") or breaks off ("Glory be to the Father, etc.").
 */
function saysTheWords(
  words: string,
  kind: PrayerLineKind,
  next: string | undefined,
  named: GuidePrayerData | undefined,
  nextIsPrayer: boolean,
): boolean {
  if (kind !== "spoken" && kind !== "versicle" && kind !== "response") return false;
  if (!next || !/^[,;]?\s+\S/.test(next) || /\betc\.?$/.test(words)) return false;
  if (HOW_OFTEN.test(next)) return false;
  if (nextIsPrayer && ONLY_JOINS.test(next)) return false;
  return !onlyItsOpening(words, named);
}

export function PrayerLinkedText({
  text,
  prayers,
  matchCase = false,
  headingLevel = 3,
  lang,
  preserve = false,
  className = "",
}: {
  text: string;
  prayers: GuidePrayerData[];
  /** The text is itself prayer: only capitalised names count (see prayer-mentions). */
  matchCase?: boolean;
  /** Heading level of an opened prayer's title: one below the text's own section. */
  headingLevel?: PanelHeadingLevel;
  /** When the text is itself prayer: the language it is written in. */
  lang?: string;
  /** When the text is itself prayer: it must stay verbatim (Latin / Greek). */
  preserve?: boolean;
  /** For instructions: how the paragraph is set, when it is not an ordinary one. */
  className?: string;
}) {
  // The prayers opened so far, by panel. `place` tells panels of one prayer apart:
  // the stanza that opened it when the text is itself prayer.
  const [open, setOpen] = useState<ReadonlyMap<string, OpenedPrayer>>(new Map());
  const baseId = useId();
  const panelKey = (slug: string, place: number | null) =>
    place === null ? slug : `${slug}-${place}`;
  const panelId = (key: string) => `${baseId}-prayer-${key}`;

  const toggle = (slug: string, place: number | null) =>
    setOpen((prev) => {
      const next = new Map(prev);
      const key = panelKey(slug, place);
      if (next.has(key)) next.delete(key);
      else next.set(key, { slug, place });
      return next;
    });

  /** A stretch of the text, with the prayers it names as links. */
  const linkedWords = (words: string, place: number | null, kind?: PrayerLineKind): ReactNode => {
    const { segments } = tokenizePrayerMentions(words, prayers, { matchCase });
    const isLink = (i: number) =>
      !!segments[i]?.prayer &&
      !(
        i === 0 &&
        kind &&
        saysTheWords(words, kind, segments[1]?.text, segments[0]?.prayer, !!segments[2]?.prayer)
      );
    const possessive = (i: number) =>
      isLink(i - 1) ? (POSSESSIVE.exec(segments[i]!.text)?.[0] ?? "") : "";
    const closing = (i: number) =>
      isLink(i - 1)
        ? (CLOSES_ON_NAME.exec(segments[i]!.text.slice(possessive(i).length))?.[0] ?? "")
        : "";
    // What is left of the words between two names, so that no mark is counted twice.
    const between = (i: number) =>
      segments[i]!.text.slice(possessive(i).length + closing(i).length);
    const opening = (i: number) =>
      isLink(i + 1) ? (OPENS_ON_NAME.exec(between(i))?.[0] ?? "") : "";
    return segments.map((segment, i) => {
      if (!isLink(i)) {
        const rest = between(i).slice(0, between(i).length - opening(i).length);
        // A link splits the text it sits in, and a screen reader would stop on what
        // is left of it, so what is left of "(" and ")." around a name is not read alone.
        return segments.length > 1 && /\S/.test(rest) && ONLY_PUNCTUATION.test(rest) ? (
          <span key={i} aria-hidden="true">
            {rest}
          </span>
        ) : (
          <Fragment key={i}>{rest}</Fragment>
        );
      }
      const { slug } = segment.prayer!;
      const key = panelKey(slug, place);
      return (
        <PrayerToggle
          key={i}
          label={`${segment.text}${i + 1 < segments.length ? possessive(i + 1) : ""}`}
          before={i > 0 ? opening(i - 1) : ""}
          after={i + 1 < segments.length ? closing(i + 1) : ""}
          expanded={open.has(key)}
          controls={panelId(key)}
          onToggle={() => toggle(slug, place)}
        />
      );
    });
  };

  /** Of `list`, in its order, the prayers that are open where `isHere` says. */
  const panels = (
    list: readonly GuidePrayerData[],
    isHere: (opened: OpenedPrayer) => boolean,
  ): ReactNode[] =>
    list.flatMap((prayer) =>
      [...open.values()]
        .filter((opened) => opened.slug === prayer.slug && isHere(opened))
        .map((opened) => {
          const key = panelKey(prayer.slug, opened.place);
          return (
            <InlinePrayerPanel
              key={key}
              prayer={prayer}
              id={panelId(key)}
              headingLevel={headingLevel}
            />
          );
        }),
    );

  if (matchCase) {
    return (
      <PrayerText
        text={text}
        lang={lang}
        preserve={preserve}
        headingLevel={headingLevel}
        renderText={linkedWords}
        // What is open stays open under its stanza, whatever the text says there now.
        // The chips inside an opened prayer switch the text around it, and a prayer
        // that vanished then would take the reader's place and keyboard focus with it.
        afterStanza={(stanza, isLast) =>
          panels(
            prayers,
            ({ place }) => place !== null && (place === stanza || (isLast && place > stanza)),
          )
        }
      />
    );
  }

  const named = tokenizePrayerMentions(text, prayers, { matchCase }).matched;
  const paragraph = `whitespace-pre-line ${className}`.trim();
  if (named.length === 0) {
    return <p className={paragraph}>{text}</p>;
  }
  return (
    <>
      <p className={paragraph}>{linkedWords(text, null)}</p>
      {panels(named, () => true)}
    </>
  );
}
