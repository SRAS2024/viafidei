/**
 * The language each part of an item's page is in (docs/api-v1.md §3.2, §5), through the item
 * route as an app asks for it. A French reader's Baptism page had its title translated and
 * "What the Church teaches" still in English; `language.shown` said "fr" for the whole page,
 * so the app read the English with a French voice. Each section, novena day and lede now
 * says its own, judged as the website's page judges each field (englishWhereUntranslated).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as F from "./fixtures";
import { BY_TYPE, bySlug, row } from "./fixtures";

vi.mock("@/lib/security/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/security/rate-limit")>()),
  rateLimit: async () => ({ ok: true, remaining: 599, resetAt: Date.now() + 60_000 }),
}));

/** The rows this file adds to the fixtures. */
const extra = vi.hoisted(() => ({
  rows: [] as Array<{ id: string; contentType: string; slug: string; updatedAt: Date }>,
}));

/** The published table, as the slug lookup reads it: every fixture and this file's rows. */
vi.mock("@/lib/db", () => {
  const holds = (want: unknown, value: unknown) =>
    want !== null && typeof want === "object" && "in" in want
      ? (want as { in: unknown[] }).in.includes(value)
      : want === value;
  const findFirst = async ({ where }: { where: Record<string, unknown> }) => {
    const all = [...extra.rows, ...Object.values(BY_TYPE).flat()];
    const found = all.find((r) =>
      Object.entries(where).every(([key, want]) =>
        holds(want, (r as Record<string, unknown>)[key]),
      ),
    );
    return found
      ? {
          id: found.id,
          contentType: found.contentType,
          slug: found.slug,
          isPublished: true,
          publishedAt: new Date("2026-01-01T00:00:00Z"),
          updatedAt: found.updatedAt,
        }
      : null;
  };
  return {
    prisma: {
      publishedContent: { findFirst, findUnique: findFirst, findMany: async () => [] },
      contentSlugAlias: { findFirst: async () => null },
      parishRemoval: { findUnique: async () => null },
    },
  };
});
vi.mock("@/lib/data/published", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/data/published")>();
  const find = (type: string, slug: string) =>
    extra.rows.find((r) => r.contentType === type && r.slug === slug) ??
    bySlug(type as never, slug);
  return {
    ...actual,
    listPublished: async (type: string) => BY_TYPE[type as keyof typeof BY_TYPE] ?? [],
    listPublishedBySlugs: async (type: string, slugs: readonly string[]) =>
      slugs.map((s) => find(type, s)).filter(Boolean),
    getPublishedBySlug: async (type: string, slug: string) => find(type, slug),
    hiddenDuplicateSaints: async () => [],
  };
});

/**
 * What is translated so far, as the store would have it: the title, and the payload fields
 * named here. In production the title is translated first (it is one short unit), and a long
 * field waits for the translator.
 */
const translated = vi.hoisted(() => ({
  title: null as string | null,
  payload: {} as Record<string, unknown>,
}));
vi.mock("@/lib/translation/localize", async (importOriginal) => {
  const { attachDisplay } = await import("@/lib/translation/display");
  return {
    ...(await importOriginal<typeof import("@/lib/translation/localize")>()),
    localizeItem: async (
      item: { title: string; subtitle: string | null; payload: Record<string, unknown> } | null,
      { locale }: { locale: string },
    ) =>
      !item || locale === "en"
        ? item
        : attachDisplay(
            { ...item },
            {
              locale: locale as "fr",
              title: translated.title ?? item.title,
              subtitle: item.subtitle,
              payload: { ...item.payload, ...translated.payload },
              translated: true,
              machineTranslated: true,
              pendingUnits: 1,
            },
          ),
    localizePrayers: async <T>(prayers: T) => prayers,
  };
});

import { NextRequest } from "next/server";

import { GET as itemGet } from "@/app/api/v1/items/[type]/[slug]/route";
import { memoClear } from "@/lib/cache/memo";
import { looksLatin } from "@/lib/translation/rules";

type Section = {
  id: string;
  heading: string | null;
  headingLang: string;
  lang: string;
  content: { kind: string; items?: Array<{ title: string; lang: string }> };
};
type Detail = {
  title: string;
  language: { requested: string; shown: string };
  body: { lede: string | null; ledeLang: string | null; sections: Section[] };
};

async function detail(type: string, slug: string, lang: string): Promise<Detail> {
  // Each request made afresh: the server keeps an answer a moment for the next who asks.
  memoClear();
  const res = await itemGet(
    new NextRequest(
      new Request(`http://localhost/api/v1/items/${type}/${slug}`, {
        headers: { "accept-language": lang },
      }),
    ),
    { params: Promise.resolve({ type, slug }) },
  );
  expect(res.status).toBe(200);
  return (await res.json()) as Detail;
}

const sectionOf = (d: Detail, id: string) => {
  const found = d.body.sections.find((s) => s.id === id);
  if (!found) throw new Error(`no section ${id}: ${d.body.sections.map((s) => s.id).join(", ")}`);
  return found;
};

/** A sacrament whose form is kept in the Church's Latin, as some records hold it. */
const LATIN_FORM = "Ego te baptizo in nomine Patris et Filii et Spiritus Sancti.";
const LATIN_SACRAMENT = row("SACRAMENT", "baptism-latin-form", "Baptism", {
  sacramentKey: "baptism",
  theologicalOverview: "Baptism is the basis of the whole Christian life.",
  matterAndForm: LATIN_FORM,
});

beforeEach(() => {
  translated.title = null;
  translated.payload = {};
  extra.rows = [LATIN_SACRAMENT];
});

describe("each section says the language its words are in", () => {
  it("is English for a French Baptism page's teaching that is not translated yet", async () => {
    translated.title = "Baptême";
    const page = await detail("sacrament", "baptism", "fr");
    // The page is partly French: the title is, so the page says so as before.
    expect(page.title).toBe("Baptême");
    expect(page.language.shown).toBe("fr");
    expect(sectionOf(page, "theologicalOverview").lang).toBe("en");
    expect(page.body.sections.every((s) => s.lang === "en")).toBe(true);
  });

  it("keeps the reader's language for a section that is translated", async () => {
    translated.title = "Baptême";
    translated.payload = { institution: "Institué par le Christ (Matthieu 28, 19)." };
    const page = await detail("sacrament", "baptism", "fr");
    expect(sectionOf(page, "institution").lang).toBe("fr");
    expect(sectionOf(page, "theologicalOverview").lang).toBe("en");
    expect(sectionOf(page, "minister").lang).toBe("en");
  });

  it("is Latin for a text in Latin on another language's page, and needs no mark on the Latin site", async () => {
    expect(looksLatin(LATIN_FORM)).toBe(true);
    const french = await detail("sacrament", "baptism-latin-form", "fr");
    expect(sectionOf(french, "matterAndForm").lang).toBe("la");
    expect(sectionOf(french, "theologicalOverview").lang).toBe("en");
    const latin = await detail("sacrament", "baptism-latin-form", "la");
    expect(sectionOf(latin, "matterAndForm").lang).toBe("la");
    // English on the Latin site is English.
    expect(sectionOf(latin, "theologicalOverview").lang).toBe("en");
  });

  it("is English throughout on the English site", async () => {
    const page = await detail("sacrament", "baptism", "en");
    expect(page.body.sections.length).toBeGreaterThan(0);
    expect(page.body.sections.every((s) => s.lang === "en")).toBe(true);
  });

  it("judges each novena day on its own", async () => {
    const days = F.NOVENA.payload.days as Array<Record<string, unknown>>;
    translated.payload = {
      days: days.map((day, i) =>
        i === 0
          ? {
              ...day,
              title: "Joseph, juste",
              prayerText: "Priez un Notre Père et un Je vous salue Marie. Amen.",
            }
          : day,
      ),
    };
    const page = await detail("novena", F.NOVENA.slug, "fr");
    const section = sectionOf(page, "days");
    expect(section.lang).toBe("fr");
    const langs = section.content.items!.map((d) => d.lang);
    expect(langs[0]).toBe("fr");
    expect(langs.slice(1)).toEqual(Array(8).fill("en"));
    // None translated: the list and every day in it are English.
    translated.payload = {};
    const english = sectionOf(await detail("novena", F.NOVENA.slug, "fr"), "days");
    expect(english.lang).toBe("en");
    expect(english.content.items!.every((d) => d.lang === "en")).toBe(true);
  });

  it("marks a guide's parts and its lede one by one", async () => {
    translated.payload = {
      intro: "Le Rosaire est une méditation sur la vie du Christ avec Marie.",
    };
    const page = await detail("guide", F.GUIDE.slug, "fr");
    expect(sectionOf(page, "guide-intro").lang).toBe("fr");
    expect(sectionOf(page, "guide-steps").lang).toBe("en");
    expect(sectionOf(page, "guide-tips").lang).toBe("en");
    expect(page.body.lede).toBe("Pray the Rosary step by step.");
    expect(page.body.ledeLang).toBe("en");
    translated.payload = { summary: "Priez le Rosaire pas à pas." };
    const summarized = await detail("guide", F.GUIDE.slug, "fr");
    expect(summarized.body.lede).toBe("Priez le Rosaire pas à pas.");
    expect(summarized.body.ledeLang).toBe("fr");
  });

  it("says the lede's language on a page drawn from its fields, and null with no lede", async () => {
    const english = await detail("marian-title", F.MARIAN_TITLE.slug, "fr");
    expect(english.body.lede).toBe(F.MARIAN_TITLE.payload.summary);
    expect(english.body.ledeLang).toBe("en");
    translated.payload = { summary: "Marie telle qu'elle est apparue à Lourdes en 1858." };
    expect((await detail("marian-title", F.MARIAN_TITLE.slug, "fr")).body.ledeLang).toBe("fr");
    // Baptism's summary repeats its teaching, so it has no lede.
    const baptism = await detail("sacrament", "baptism", "fr");
    expect(baptism.body.lede).toBeNull();
    expect(baptism.body.ledeLang).toBeNull();
  });
});
