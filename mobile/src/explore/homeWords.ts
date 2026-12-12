import type { ItemSummary, LiturgicalDay, PrayerBody } from "@/api/types";
import { normalizeLiturgicalColor } from "@/components/LiturgicalColorBar";
import type { MessageKey, Translate } from "@/i18n";
import { seasonLabel } from "@/screens/liturgyWords";
import { md5Hex } from "./md5";

/**
 * The Explore main page's words and choices (E1), as the website's home page makes them
 * (src/app/page.tsx, src/app/_sections/*). Pure and tested.
 */

/** The page's sections run I to IV (HomeSectionHead.tsx); the screen reader hears the digit. */
export const NUMERALS = { 1: "I.", 2: "II.", 3: "III.", 4: "IV." } as const;
export type SectionNumber = keyof typeof NUMERALS;

/** Section I's five first places to go (HomeQuickLinks.tsx), as the app's pages. */
export const QUICK_LINKS: readonly { key: MessageKey; href: string }[] = [
  { key: "site:home.ql.sacraments", href: "/explore/sacraments" },
  { key: "site:home.ql.ocia", href: "/guides/ocia-rcia-overview" },
  { key: "site:home.ql.rosary", href: "/guides/how-to-pray-the-rosary" },
  { key: "site:home.ql.confession", href: "/guides/how-to-go-to-confession" },
  { key: "site:home.ql.parish", href: "/parishes" },
];

/** Section II's Hours, once the website serves them (1.1's Today kept them). */
export const HOME_HOURS = ["morning", "midday", "evening", "night"] as const;

/** At most this many of the day's saints are listed (HomeToday.tsx's take=5). */
export const SAINTS_SHOWN = 5;

/** Section III holds six prayers (listFeaturedPrayers). */
export const FEATURED_COUNT = 6;

/**
 * The website's cards when no prayer can be read (HomeFeatured.tsx's FALLBACK_PRAYERS): their
 * category lines are English, as there.
 */
export const FALLBACK_FEATURED: readonly ItemSummary[] = [
  {
    id: "fallback-1",
    type: "prayer",
    slug: "pater-noster",
    title: "Pater Noster",
    meta: ["Dominical"],
    url: "",
  },
  {
    id: "fallback-2",
    type: "prayer",
    slug: "ave-maria",
    title: "Ave Maria",
    meta: ["Marian"],
    url: "",
  },
  {
    id: "fallback-3",
    type: "prayer",
    slug: "anima-christi",
    title: "Anima Christi",
    meta: ["Eucharistic"],
    url: "",
  },
];

/** The website's day for its featured prayers: the date in UTC (page.tsx's dayKey). */
export function featuredDayKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/**
 * The website's featured prayers for `dayKey` (listFeaturedPrayers): every published prayer
 * ordered by md5(id || dayKey), the first `count`. The same six as the website's home all day,
 * six others tomorrow.
 */
export function websiteFeatured(
  library: readonly ItemSummary[],
  dayKey: string,
  count = FEATURED_COUNT,
): ItemSummary[] {
  const seen = new Set<string>();
  const keyed: { item: ItemSummary; key: string }[] = [];
  for (const item of library) {
    if (item.type !== "prayer" || seen.has(item.id)) continue;
    seen.add(item.id);
    keyed.push({ item, key: md5Hex(`${item.id}${dayKey}`) });
  }
  keyed.sort((x, y) => (x.key < y.key ? -1 : x.key > y.key ? 1 : 0));
  return keyed.slice(0, count).map((k) => k.item);
}

/**
 * Section III's cards: the website's six once the whole library is read; its three fallback
 * cards when none can be (offline with no copy, or no prayer published); null while it loads.
 */
export function featuredCards(
  library: readonly ItemSummary[] | null,
  failed: boolean,
  dayKey: string,
): ItemSummary[] | null {
  if (!library) return failed ? [...FALLBACK_FEATURED] : null;
  const six = websiteFeatured(library, dayKey);
  return six.length ? six : [...FALLBACK_FEATURED];
}

/**
 * A prayer card's line under the title: its category in the reader's language (the prayer
 * list's meta), as the website's cards; "General" names no type. Never the record's kind line.
 */
export function cardMeta(item: ItemSummary): string | null {
  const line = item.meta?.[0]?.trim() ?? "";
  return line && line.toLowerCase() !== "general" ? line : null;
}

/**
 * The prayer of the day's italic lines (prayer-of-the-day.ts excerptOf): the prayer's first
 * text, on one line, at most 220 characters. In the language the app shows the prayer in.
 */
export function prayerExcerpt(
  body: PrayerBody | null | undefined,
): { text: string; lang?: string } | null {
  const first = body?.prayer?.variants?.[0];
  const flat = (first?.text ?? "").replace(/\s+/g, " ").trim();
  if (!flat) return null;
  const text = flat.length > 220 ? `${flat.slice(0, 217).trimEnd()}…` : flat;
  return first?.lang ? { text, lang: first.lang } : { text };
}

/** How many columns the featured cards take (FeaturedRail.tsx's railColumns). */
export function railColumns(count: number): 2 | 3 {
  return count % 2 === 0 && count % 3 !== 0 ? 2 : 3;
}

/** The facts of section II's readings part (LiturgicalToday.tsx), in its order. */
export function dayFacts(
  day: LiturgicalDay,
  t: Translate,
): { key: string; label: string; value: string }[] {
  const colour = normalizeLiturgicalColor(day.color);
  const facts = [
    { key: "season", label: t("site:facts.season"), value: seasonLabel(t, day) ?? "" },
    { key: "sunday", label: t("site:home.today.sundayCycle"), value: day.sundayCycle ?? "" },
    { key: "weekday", label: t("site:home.today.weekdayCycle"), value: day.weekdayCycle ?? "" },
    {
      key: "colour",
      label: t("site:home.today.colour"),
      value: day.color ? t(`liturgical.${colour}` as MessageKey) : "",
    },
  ];
  return facts.filter((f) => f.value.trim().length > 0);
}

// Intl has no Latin, and would write an English date on a Latin page: the Church's own
// names, as the website's today-words.ts.
const LATIN_WEEKDAYS = [
  "Dominica",
  "Feria secunda",
  "Feria tertia",
  "Feria quarta",
  "Feria quinta",
  "Feria sexta",
  "Sabbato",
] as const;
const LATIN_MONTHS = [
  "Ianuarii",
  "Februarii",
  "Martii",
  "Aprilis",
  "Maii",
  "Iunii",
  "Iulii",
  "Augusti",
  "Septembris",
  "Octobris",
  "Novembris",
  "Decembris",
] as const;

/**
 * Pure and tested: a weekday name drawn so that no line ends inside it. A name of several
 * words ("Thứ Sáu", "Chủ Nhật", "Feria sexta") takes no-break spaces and a hyphenated one
 * ("sexta-feira") the no-break hyphen; both look exactly as the plain ones (the same glyphs in
 * Cormorant). Only for drawing: the screen reader is given the date as written.
 */
export function keepWeekdayWhole(name: string): string {
  return name.replace(/\s/g, "\u00a0").replace(/[-\u2010]/g, "\u2011");
}

export type TodayHeading = {
  /** The first line on a phone (the weekday, or the date where the weekday comes last). */
  first: string;
  /** The second line. */
  second: string;
  /** The date as written, on one line: what the screen reader says. */
  whole: string;
  /** The date drawn on one line (a wide section), its weekday kept whole. */
  oneLine: string;
};

/**
 * Pure and tested: `whole` (a date in the reader's language) in two parts at its weekday,
 * `weekday` (that day's name alone). The weekday is found by its name, not by the format's
 * parts: on iOS, Hermes's formatToParts cuts the formatted text at every space and hyphen
 * (the 1.3.1 store pictures drew "Thứ / Sáu, ngày 11 tháng 12, 2026", "sexta- / feira, …").
 */
export function splitAtWeekday(whole: string, weekday: string): TodayHeading {
  const lower = whole.toLowerCase();
  const at = weekday && lower.length === whole.length ? lower.indexOf(weekday.toLowerCase()) : -1;
  if (at < 0) return { first: whole, second: "", whole, oneLine: whole };
  const before = whole.slice(0, at);
  const name = keepWeekdayWhole(whole.slice(at, at + weekday.length));
  const after = whole.slice(at + weekday.length);
  const oneLine = `${before}${name}${after}`;
  if (at === 0) {
    // The weekday comes first, with the comma that follows it in most languages.
    const mark = /^[^\p{L}\p{N}\s]*/u.exec(after)?.[0] ?? "";
    return { first: `${name}${mark}`, second: after.slice(mark.length).trim(), whole, oneLine };
  }
  if (!after.trim()) {
    // The weekday comes last: the date, then the day.
    return { first: before.trim(), second: name, whole, oneLine };
  }
  // The weekday inside the date (no language of the app's): the date on one line.
  return { first: oneLine, second: "", whole, oneLine };
}

/**
 * Section II's heading (TodayDateHeading.tsx): the date in the reader's language in two
 * parts that may each take a line, the weekday and the rest, in the order the language puts
 * them ("Sunday," "December 6, 2026"; "2026년 12월 6일" "일요일"). A weekday of several words
 * stays on one line ("Thứ Sáu,"). `whole` is the date as one line (what the screen reader
 * says); `oneLine` is that line as drawn.
 */
export function todayHeadingParts(isoDate: string, locale: string): TodayHeading {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12));
  if (locale === "la") {
    const weekday = LATIN_WEEKDAYS[date.getUTCDay()] ?? "";
    const rest = `${date.getUTCDate()} ${LATIN_MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
    return splitAtWeekday(`${weekday}, ${rest}`, weekday);
  }
  const tag = locale === "tl" ? "fil" : locale;
  try {
    const whole = new Intl.DateTimeFormat(tag, {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      timeZone: "UTC",
    }).format(date);
    const weekday = new Intl.DateTimeFormat(tag, { weekday: "long", timeZone: "UTC" }).format(date);
    return splitAtWeekday(whole, weekday);
  } catch {
    return { first: isoDate, second: "", whole: isoDate, oneLine: isoDate };
  }
}
