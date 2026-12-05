/**
 * @vitest-environment jsdom
 */
/**
 * The prayer library names its categories in the reader's language: the filter chips,
 * their group's name, the "All" chip, each card's line and the tab title, and a search
 * finds a prayer by the category word the reader sees as well as by the English. The
 * homepage's prayer of the day and featured rail say the category the same way, and mark
 * its language correctly beside the prayer's own English.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

import { PrayerLanguageProvider } from "@/components/ui/PrayerLanguageChips";
import type { PublishedItem } from "@/lib/data/published";
import { prayerCategoryLabels } from "@/lib/content-shared/prayer-categories";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";

const locale = vi.hoisted(() => ({ current: "es" as "en" | "es" }));
const listPublished = vi.fn();

vi.mock("@/lib/data/published", () => ({
  listPublished: (...args: unknown[]) => listPublished(...args),
}));
vi.mock("@/lib/i18n/server", () => ({
  getTranslator: async () => ({
    t: createTranslator(locale.current),
    locale: locale.current,
  }),
}));
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  cache: <A extends unknown[], R>(fn: (...args: A) => R) => fn,
}));

import PrayersPage, { generateMetadata } from "@/app/prayers/(list)/page";
import { HomeFeatured } from "@/app/_sections/HomeFeatured";
import { HomePrayerOfTheDay } from "@/app/_sections/HomePrayerOfTheDay";

function prayer(title: string, payload: Record<string, unknown>): PublishedItem {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return {
    id: `PRAYER-${slug}`,
    checklistItemId: slug,
    contentType: "PRAYER",
    slug,
    title,
    subtitle: "",
    payload: { title, ...payload },
    authorityLevel: "VERIFIED",
    version: 1,
    publishedAt: null,
  };
}

const LIBRARY = [
  prayer("Hail Mary", { prayerType: "marian", category: "marian", body: "Hail Mary" }),
  prayer("Anima Christi", { category: "eucharistic", body: "Soul of Christ" }),
  prayer("Act of Faith", { category: "theological-virtue", body: "O my God" }),
  prayer("Sign of the Cross", { category: "general", body: "In the name of the Father" }),
];

const word = (l: Locale, key: string) => DICTIONARIES[l][key]!;

beforeEach(() => {
  locale.current = "es";
  listPublished.mockResolvedValue(LIBRARY);
});
afterEach(() => cleanup());

async function show(params: Record<string, string> = {}) {
  return render(await PrayersPage({ searchParams: Promise.resolve(params) }));
}

describe("the prayer library's categories in the reader's language", () => {
  it("names the folded filter, its menu and every choice in Spanish", async () => {
    await show();
    // More than three categories fold into one Filter button, as on the live library.
    const trigger = screen.getByRole("button", {
      name: `${word("es", "prayers.filter.label")}: ${word("es", "prayers.filter.all")}`,
    });
    expect(trigger).toHaveTextContent(word("es", "common.filter"));
    fireEvent.click(trigger);
    const menu = screen.getByRole("list", { name: word("es", "prayers.filter.label") });
    const choices = within(menu)
      .getAllByRole("link")
      .map((a) => a.textContent?.trim());
    expect(choices).toEqual([
      word("es", "prayers.filter.all"),
      word("es", "prayers.category.marian"),
      word("es", "prayers.category.eucharistic"),
      word("es", "prayers.category.act"),
      word("es", "prayers.category.general"),
    ]);
    expect(choices).not.toContain("Marian");
    expect(choices).not.toContain("All");
  });

  it("names the inline chips and their group in Spanish when three or fewer show", async () => {
    listPublished.mockResolvedValue(LIBRARY.slice(0, 3));
    await show();
    const group = screen.getByRole("group", { name: word("es", "prayers.filter.label") });
    expect(
      within(group)
        .getAllByRole("link")
        .map((a) => a.textContent?.trim()),
    ).toEqual([
      word("es", "prayers.filter.all"),
      word("es", "prayers.category.marian"),
      word("es", "prayers.category.eucharistic"),
      word("es", "prayers.category.act"),
    ]);
  });

  it("gives each card its category in Spanish, and none for a general prayer", async () => {
    await show();
    const card = (title: string) => screen.getByRole("link", { name: title }).closest("article")!;
    expect(within(card("Hail Mary")).getByText(word("es", "prayers.category.marian"))).toBeTruthy();
    expect(within(card("Act of Faith")).getByText(word("es", "prayers.category.act"))).toBeTruthy();
    expect(card("Sign of the Cross").querySelector(".vf-entry-meta")).toBeNull();
  });

  it("finds a prayer by the category word the reader sees, and by the English", async () => {
    const spanish = word("es", "prayers.category.eucharistic");
    await show({ q: spanish });
    expect(screen.getByRole("link", { name: "Anima Christi" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Hail Mary" })).toBeNull();
    cleanup();
    await show({ q: "Eucharistic" });
    expect(screen.getByRole("link", { name: "Anima Christi" })).toBeTruthy();
  });

  it("puts the chosen category in the tab title in Spanish", async () => {
    const meta = await generateMetadata({ searchParams: Promise.resolve({ filter: "marian" }) });
    expect(String(meta.title)).toContain(word("es", "prayers.category.marian"));
    expect(String(meta.title)).not.toContain("Marian ");
  });

  it("keeps the English words for an English reader", async () => {
    locale.current = "en";
    await show();
    const trigger = screen.getByRole("button", { name: "Filter prayers by category: All" });
    expect(trigger).toHaveTextContent("Filter");
    fireEvent.click(trigger);
    const menu = screen.getByRole("list", { name: "Filter prayers by category" });
    expect(within(menu).getByRole("link", { name: "Marian" })).toBeTruthy();
    expect(within(menu).getByRole("link", { name: "Acts" })).toBeTruthy();
  });
});

describe("the homepage's prayer categories", () => {
  it("names the prayer of the day's category in the reader's language, marked as such", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          prayer: {
            slug: "anima-christi",
            title: "Anima Christi",
            subtitle: null,
            category: "eucharistic",
            excerpt: "Soul of Christ, sanctify me.",
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ) as unknown as typeof fetch;
    render(
      <PrayerLanguageProvider
        setup={{ readerLanguage: "es", names: {}, groupLabel: "", groupFor: "" }}
      >
        <HomePrayerOfTheDay
          loadingLabel="…"
          categoryLabels={prayerCategoryLabels(createTranslator("es"))}
        />
      </PrayerLanguageProvider>,
    );
    const label = await screen.findByText(word("es", "prayers.category.eucharistic"));
    // The prayer around it is the stored English; its category is the reader's.
    expect(label.closest("[lang]")).toHaveAttribute("lang", "es");
    expect(screen.getByRole("link", { name: "Anima Christi" }).closest("[lang]")).toHaveAttribute(
      "lang",
      "en",
    );
  });

  it("puts the featured rail's category in the reader's language, the title still in English", () => {
    render(
      <HomeFeatured
        t={createTranslator("es")}
        locale="es"
        items={[
          {
            id: "a",
            title: "Hail Mary",
            category: word("es", "prayers.category.marian"),
            slug: "hail-mary",
          },
          { id: "b", title: "Sign of the Cross", category: "", slug: "sign-of-the-cross" },
        ]}
      />,
    );
    const meta = screen.getByText(word("es", "prayers.category.marian"));
    expect(meta).not.toHaveAttribute("lang");
    expect(screen.getByRole("link", { name: /Hail Mary/ })).toHaveAttribute("lang", "en");
    // "General" names no type.
    const general = screen.getByRole("link", { name: /Sign of the Cross/ }).closest("article")!;
    expect(general.querySelector(".vf-entry-meta")).toBeNull();
  });

  it("keeps the fallback cards' English categories marked as English", () => {
    render(<HomeFeatured t={createTranslator("es")} locale="es" items={[]} />);
    expect(screen.getByText("Marian")).toHaveAttribute("lang", "en");
  });
});
