/**
 * What language a fact's value is in (docs/api-v1.md §5). An app reads the value aloud in the
 * voice `valueLang` names: a tradition that arrives in Spanish and is called English is read
 * with an English voice.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as F from "./fixtures";
import { BY_TYPE, bySlug } from "./fixtures";

vi.mock("@/lib/data/published", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/data/published")>();
  return {
    ...actual,
    listPublished: async (type: string) => BY_TYPE[type as keyof typeof BY_TYPE] ?? [],
    listPublishedBySlugs: async (type: string, slugs: readonly string[]) =>
      slugs.map((s) => bySlug(type as never, s)).filter(Boolean),
    getPublishedBySlug: async (type: string, slug: string) => bySlug(type as never, slug),
    hiddenDuplicateSaints: async () => [],
  };
});

/** The words the reader's language has, by the field that holds them. */
const translated = vi.hoisted(() => ({ payload: {} as Record<string, unknown> }));
vi.mock("@/lib/translation/localize", async (importOriginal) => {
  const { attachDisplay } = await import("@/lib/translation/display");
  return {
    ...(await importOriginal<typeof import("@/lib/translation/localize")>()),
    localizeItem: async (
      item: { title: string; subtitle: string | null; payload: Record<string, unknown> },
      { locale }: { locale: "es" },
    ) =>
      attachDisplay(
        { ...item },
        {
          locale,
          title: item.title,
          subtitle: item.subtitle,
          payload: { ...item.payload, ...translated.payload },
          machineTranslated: true,
          pendingUnits: 0,
        },
      ),
    localizePrayers: async <T>(prayers: T) => prayers,
  };
});

import { presentItem } from "@/lib/api-v1/present/item";

type Fact = { label: string; value: string; valueLang: string };
const factsOf = async (item: Parameters<typeof presentItem>[0], locale: "es" | "en" = "es") =>
  ((await presentItem(item, { locale, weekday: 0 })).body.facts as Fact[]).map((f) => [
    f.value,
    f.valueLang,
  ]);

beforeEach(() => {
  translated.payload = {};
});

describe("the language a fact's value is in", () => {
  it("is the reader's for a practice's tradition and time once they are translated", async () => {
    translated.payload = { tradition: "Ignaciana", frequency: "Cada día" };
    expect(await factsOf(F.PRACTICE)).toEqual([
      ["Ignaciana", "es"],
      // Told from the stored minutes, always in English.
      ["About 15 minutes", "en"],
      ["Cada día", "es"],
    ]);
  });

  it("is English while the translation is pending, value by value", async () => {
    translated.payload = { frequency: "Cada día" };
    const facts = await factsOf(F.PRACTICE);
    expect(facts[0]).toEqual(["Ignatian", "en"]);
    expect(facts[2]).toEqual(["Cada día", "es"]);
  });

  it("is English on the English site", async () => {
    expect((await factsOf(F.PRACTICE, "en")).map(([, lang]) => lang)).toEqual(["en", "en", "en"]);
  });

  it("is the reader's for when a novena is kept", async () => {
    const item = { ...F.NOVENA, payload: { ...F.NOVENA.payload, typicalStartDate: "Any time" } };
    expect(await factsOf(item)).toEqual([["Any time", "en"]]);
    translated.payload = { typicalStartDate: "En cualquier momento" };
    expect(await factsOf(item)).toEqual([["En cualquier momento", "es"]]);
  });

  it("is the reader's for the visionaries, and English for the other facts of an apparition", async () => {
    const item = {
      ...F.APPARITION,
      payload: { ...F.APPARITION.payload, visionaries: ["Lucia", "Jacinta"] },
    };
    const of = (facts: string[][], value: string) => facts.find(([v]) => v === value)?.[1];
    expect(of(await factsOf(item), "Lucia, Jacinta")).toBe("en");
    translated.payload = { visionaries: ["Lucía", "Jacinta"] };
    const facts = await factsOf(item);
    expect(of(facts, "Lucía, Jacinta")).toBe("es");
    expect(facts.filter(([v]) => v !== "Lucía, Jacinta").every(([, lang]) => lang === "en")).toBe(
      true,
    );
  });
});
