import type { ItemSummary, LiturgicalDay } from "@/api/types";
import { normalizeLiturgicalColor } from "@/components/LiturgicalColorBar";
import type { MessageKey, Translate } from "@/i18n";
import { seasonLabel } from "@/screens/liturgyWords";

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

/** The website's cards when no prayer can be read (HomeFeatured.tsx's FALLBACK_PRAYERS). */
export const FALLBACK_FEATURED: readonly ItemSummary[] = [
  {
    id: "fallback-1",
    type: "prayer",
    slug: "pater-noster",
    title: "Pater Noster",
    subtitle: "Dominical",
    url: "",
  },
  {
    id: "fallback-2",
    type: "prayer",
    slug: "ave-maria",
    title: "Ave Maria",
    subtitle: "Marian",
    url: "",
  },
  {
    id: "fallback-3",
    type: "prayer",
    slug: "anima-christi",
    title: "Anima Christi",
    subtitle: "Eucharistic",
    url: "",
  },
];

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * The day's featured prayers: `count` of the prayers the app can read, chosen from the date
 * alone, so the set is the same all day and different tomorrow (as the website's rail). With
 * none, the website's three fallback cards.
 */
export function featuredForDay(
  items: readonly ItemSummary[] | null | undefined,
  date: string,
  count = FEATURED_COUNT,
): ItemSummary[] {
  const pool = (items ?? []).filter((i) => i.type === "prayer");
  if (!pool.length) return [...FALLBACK_FEATURED];
  // A shuffle seeded by the date (xorshift over the date's hash).
  let seed = hash(date) || 1;
  const next = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
  const order = [...pool];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order.slice(0, count);
}

/** A card's line under the title: the prayer's kind; "General" names no kind (as the website). */
export function cardMeta(item: ItemSummary): string | null {
  const line = item.subtitle?.trim() || item.meta?.[0]?.trim() || "";
  return line && line.toLowerCase() !== "general" ? line : null;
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
 * Section II's heading (TodayDateHeading.tsx): the date in the reader's language in two
 * parts that may each take a line, the weekday and the rest, in the order the language puts
 * them ("Sunday," "December 6, 2026"; "2026년 12월 6일" "일요일"). `whole` is the date as one
 * line (what the screen reader says).
 */
export function todayHeadingParts(
  isoDate: string,
  locale: string,
): { first: string; second: string; whole: string } {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12));
  if (locale === "la") {
    const first = `${LATIN_WEEKDAYS[date.getUTCDay()]},`;
    const second = `${date.getUTCDate()} ${LATIN_MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
    return { first, second, whole: `${first} ${second}` };
  }
  const tag = locale === "tl" ? "fil" : locale;
  const opts: Intl.DateTimeFormatOptions = {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  };
  try {
    const format = new Intl.DateTimeFormat(tag, opts);
    const whole = format.format(date);
    if (typeof format.formatToParts !== "function") return { first: whole, second: "", whole };
    const parts = format.formatToParts(date);
    const text = (from: number, to?: number) =>
      parts
        .slice(from, to)
        .map((p) => p.value)
        .join("");
    const at = parts.findIndex((p) => p.type === "weekday");
    if (at > 0) {
      // The weekday comes last: the date, then the day.
      return { first: text(0, at).trimEnd(), second: text(at), whole };
    }
    // The weekday comes first, with the comma that follows it in most languages.
    const after = parts[1]?.type === "literal" ? parts[1].value : "";
    const first = `${parts[0]?.value ?? ""}${after.trimEnd()}`;
    return { first, second: text(after ? 2 : 1).trimStart(), whole };
  } catch {
    return { first: isoDate, second: "", whole: isoDate };
  }
}
