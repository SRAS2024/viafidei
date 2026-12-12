/**
 * The one shape a prayer has anywhere in the API (docs/api-v1.md §3.3), and the
 * text blocks that name prayers (§3.4). Built from the same variants the website's
 * prayer pages and lists render, so the app shows what the site shows.
 */
import { parsePrayerText, type PrayerStanza } from "@/lib/content-shared/prayer-format";
import {
  resolvePrayerLanguage,
  type PrayerVariant,
  type PrayerWithVariants,
} from "@/lib/content-shared/prayer-language";
import { tokenizePrayerMentions, type MentionOptions } from "@/lib/content-shared/prayer-mentions";
import { readingBlocks } from "@/lib/content-shared/structured-content";

import { absoluteUrl } from "../types";

export interface ApiPrayerVariant {
  code: string;
  label: string;
  /** BCP-47 tag the text is written in. */
  lang: string;
  /** "received": stored text in this language; "machine": a machine translation. */
  status: "received" | "machine";
  preserve: boolean;
  text: string;
  stanzas: PrayerStanza[];
}

export interface ApiPrayerText {
  slug: string;
  title: string;
  /** The title is a machine translation of the stored English. */
  titleTranslated: boolean;
  url: string;
  /** The code of the variant to show first. */
  shown: string;
  variants: ApiPrayerVariant[];
}

/**
 * One variant as the app receives it. A vernacular variant whose `lang` differs from
 * its `code` holds the reader's machine translation (display.ts), and a variant the
 * payload's `machineTranslated` marker names is a machine Latin / Greek fill: both are
 * "machine". Everything else is "received": the text as stored in that language, or the
 * prayer's own wording in the reader's, given by the editors (`received`).
 */
export function presentVariant(variant: PrayerVariant): ApiPrayerVariant {
  const translated = variant.lang !== undefined && variant.lang !== variant.code;
  return {
    code: translated ? (variant.lang!.split("-")[0] ?? variant.code) : variant.code,
    label: variant.label,
    lang: variant.lang ?? variant.code,
    status: (translated && !variant.received) || variant.unofficial ? "machine" : "received",
    preserve: variant.preserve,
    text: variant.text,
    stanzas: parsePrayerText(variant.text),
  };
}

/**
 * A prayer from a page's prayer list (already put into the reader's language by
 * `localizePrayers`). `readerLanguage` is the reader's site language: a Latin reader
 * sees the received Latin first, as on the website.
 */
export function presentPrayerText(
  prayer: PrayerWithVariants,
  readerLanguage?: string | null,
): ApiPrayerText {
  const variants = prayer.variants.map(presentVariant);
  const { shown } = resolvePrayerLanguage(prayer.variants, null, readerLanguage ?? null);
  const shownCode = shown ? presentVariant(shown).code : (variants[0]?.code ?? "en");
  return {
    slug: prayer.slug,
    title: prayer.title,
    titleTranslated: prayer.titleTranslated === true,
    url: absoluteUrl(`/prayers/${prayer.slug}`),
    shown: shownCode,
    variants,
  };
}

export interface ApiMention {
  slug: string;
  /** UTF-16 offsets into the block's text. */
  start: number;
  end: number;
}

export type ApiBlock =
  | { kind: "text"; text: string; mentions: ApiMention[] }
  | { kind: "spoken"; lines: string[] };

/** Where `prayers` are named in `text`, as offsets an app can turn into buttons. */
export function mentionsIn(
  text: string,
  prayers: readonly PrayerWithVariants[],
  options: MentionOptions = {},
): ApiMention[] {
  if (prayers.length === 0 || !text) return [];
  const { segments } = tokenizePrayerMentions(text, prayers, options);
  const out: ApiMention[] = [];
  let at = 0;
  for (const segment of segments) {
    if (segment.prayer) {
      out.push({ slug: segment.prayer.slug, start: at, end: at + segment.text.length });
    }
    at += segment.text.length;
  }
  return out;
}

/**
 * Reading text as the website sets it: paragraphs, with the words a reader says set
 * apart as spoken blocks, and the prayers named in the instructions marked.
 */
export function presentBlocks(
  text: string,
  prayers: readonly PrayerWithVariants[] = [],
  options: MentionOptions = {},
): ApiBlock[] {
  if (!text.trim()) return [];
  return readingBlocks(text).map((block) =>
    block.kind === "spoken"
      ? { kind: "spoken", lines: block.lines }
      : { kind: "text", text: block.text, mentions: mentionsIn(block.text, prayers, options) },
  );
}
