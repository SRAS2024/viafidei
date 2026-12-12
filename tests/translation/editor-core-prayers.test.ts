/**
 * The names and prayers the editors wrote (src/lib/translation/editor/2026-12-12.ts, stored by
 * migration 0198), read back the way a page, the app and the pray along voices read them: from
 * the stored rows, through localize.ts. Every line is in the reader's language, versicles and
 * responses keep their marks, a saint is named as the language names him, and words that are
 * all the editors' are not called a machine translation.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { ALL_CURATED_ENTRIES } from "@/lib/checklist/knowledge";

const published = vi.hoisted(() => ({
  get: (_type: string, _slug: string): unknown => null,
}));
vi.mock("@/lib/data/published", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/data/published")>();
  return {
    ...actual,
    listPublished: async () => [],
    listPublishedBySlugs: async (type: string, slugs: readonly string[]) =>
      slugs.map((s) => published.get(type, s)).filter(Boolean),
    getPublishedBySlug: async (type: string, slug: string) => published.get(type, slug),
    hiddenDuplicateSaints: async () => [],
  };
});

import { presentItem } from "@/lib/api-v1/present/item";
import type { PublishedItem } from "@/lib/data/published";
import { scriptForPrayer } from "@/lib/pray-along/server";
import { displayItem } from "@/lib/translation/display";
import { CHINESE_PAGES, PRAYER_TEXTS } from "@/lib/translation/editor/2026-12-12";
import { CORE_PRAYERS_MODEL, corePrayerRows } from "@/lib/translation/editor/units";
import { MT_TARGET_LOCALES, type MtLocale } from "@/lib/translation/languages";
import { localizeItem } from "@/lib/translation/localize";
import { resetTranslationStoreState, setTranslationDb, type Db } from "@/lib/translation/store";

const rows = corePrayerRows();
type Stored = { text: string; model: string };
const table = new Map<string, Stored>();

function item(type: string, slug: string): PublishedItem | null {
  const e = ALL_CURATED_ENTRIES.find((x) => x.contentType === type && x.slug === slug);
  if (!e) return null;
  return {
    id: `id-${slug}`,
    contentType: type,
    slug,
    title: String(e.payload.title),
    subtitle: null,
    payload: e.payload,
    version: 1,
    updatedAt: null,
    sources: [],
  } as unknown as PublishedItem;
}

beforeAll(() => {
  published.get = item;
  // The store's one query: lang, then the hashes asked for.
  const db = {
    $queryRaw: async (query: { values: unknown[] }) => {
      const [lang, hashes] = query.values as [string, string[]];
      return hashes.flatMap((sourceHash) => {
        const row = table.get(`${lang}:${sourceHash}`);
        return row ? [{ sourceHash, ...row }] : [];
      });
    },
    $executeRaw: async () => 1,
  };
  setTranslationDb(db as unknown as Db);
});
afterAll(() => setTranslationDb(null));
beforeEach(() => {
  resetTranslationStoreState();
  table.clear();
  for (const r of rows)
    table.set(`${r.lang}:${r.hash}`, { text: r.text, model: CORE_PRAYERS_MODEL });
});

const given = Object.entries(PRAYER_TEXTS).flatMap(([slug, texts]) =>
  MT_TARGET_LOCALES.filter((lang) => texts[lang]).map((lang) => [slug, lang] as const),
);
const marks = (text: string) =>
  text.split("\n").map((line) => /^([VR])\. /.exec(line)?.[1] ?? (line.trim() ? "" : "blank"));

describe("the first prayers in every language", () => {
  it.each(given)("%s in %s: every line, with its marks, and said aloud", async (slug, lang) => {
    const stored = item("PRAYER", slug)!;
    const shown = displayItem((await localizeItem(stored, { locale: lang }))!);
    const english = String(stored.payload.body);
    const body = String(shown.payload.body);
    expect(marks(body)).toEqual(marks(english));
    const lines = english.split("\n");
    body.split("\n").forEach((line, i) => {
      if (lines[i]!.trim() && lines[i]!.trim() !== "Amen.") expect(line).not.toBe(lines[i]);
    });
    const built = (await scriptForPrayer(slug, null, lang, lang))!;
    const said = built.script.items.flatMap((x) => (x.kind === "say" ? [x] : []));
    expect(said.length).toBeGreaterThan(0);
    for (const x of said) {
      expect(x.text.trim()).not.toBe("");
      expect(x.lang).toBe(lang);
    }
    // "(Hail Mary)" in the Angelus is prayed in full, three times, in the same language.
    if (slug === "angelus") {
      const hailMary = PRAYER_TEXTS["hail-mary"]![lang]!.split(" / ")[0]!.slice(0, 8);
      expect(said.filter((x) => x.text.startsWith(hailMary))).toHaveLength(3);
    }
  });
});

describe("the Chinese pages written again", () => {
  it.each(Object.keys(CHINESE_PAGES))(
    "%s is Chinese from its first line to its last",
    async (slug) => {
      const stored = item("PRAYER", slug) ?? item("GUIDE", slug)!;
      const shown = displayItem((await localizeItem(stored, { locale: "zh" }))!);
      const { body, summary, intro, whatYouNeed, whenToPray, tips, steps } = shown.payload;
      const words =
        stored.contentType === "GUIDE"
          ? { summary, intro, whatYouNeed, whenToPray, tips, steps }
          : body;
      const left = JSON.stringify(words)
        .replace(/"[a-zA-Z]+":/g, "")
        .replace(/\\n|OCIA|RCIA|Exsultet|Salve Regina|Rosarium Virginis Mariae|\b[VR]\. /g, "");
      expect(left.match(/[A-Za-z]{2,}/g) ?? []).toEqual([]);
      expect(shown.title).toMatch(/\p{Script=Han}/u);
    },
  );
});

describe("what is called a machine translation", () => {
  const present = (type: string, slug: string, locale: MtLocale) =>
    presentItem(item(type, slug)!, { locale, weekday: 0 });
  const firstVariant = (detail: Awaited<ReturnType<typeof present>>) =>
    (detail.body.prayer as { variants: Array<{ code: string; lang: string; status: string }> })
      .variants[0]!;

  it("a page whose words are all the editors' is not", async () => {
    const prayer = await present("PRAYER", "our-father", "fr");
    expect(prayer.title).toBe("Notre Père");
    expect(prayer.language).toMatchObject({ shown: "fr", machineTranslated: false });
    expect(firstVariant(prayer)).toMatchObject({ code: "fr", lang: "fr", status: "received" });
    const guide = await present("GUIDE", "how-to-go-to-confession", "zh");
    expect(guide.language).toMatchObject({ shown: "zh", machineTranslated: false, pending: 0 });
  });

  it("a page with one line of the machine's is", async () => {
    const line = rows.find((r) => r.lang === "fr" && r.unit.source === "hallowed be thy name;")!;
    table.set(`fr:${line.hash}`, { text: "ton nom est saint ;", model: "opus-mt" });
    const prayer = await present("PRAYER", "our-father", "fr");
    expect(prayer.language.machineTranslated).toBe(true);
    expect(firstVariant(prayer)).toMatchObject({ code: "fr", status: "machine" });
  });

  it("a prayer with only a shared word or two translated stays whole in English", async () => {
    const prayer = await present("PRAYER", "guardian-angel-prayer", "ko");
    expect(prayer.title).toBe("수호천사께 드리는 기도");
    expect(firstVariant(prayer)).toMatchObject({ code: "en", lang: "en", status: "received" });
    expect(JSON.stringify(prayer.body)).not.toContain("아멘");
  });

  it("names a saint on a card as the language names him", async () => {
    const saint = item("PRAYER", "prayer-to-saint-michael")!;
    const title = async (locale: MtLocale) =>
      displayItem((await localizeItem(saint, { locale, depth: "card" }))!).title;
    expect(await title("es")).toBe("Oración a San Miguel Arcángel");
    expect(await title("ko")).toBe("성 미카엘 대천사께 드리는 기도");
    expect(await title("pl")).toBe("Modlitwa do świętego Michała Archanioła");
  });
});
