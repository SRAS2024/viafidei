/**
 * @vitest-environment jsdom
 */
/**
 * /saints/today — the saints whose feast falls today.
 *
 * A saint's card in any list reads the name, then the patronage, then the feast
 * day (the owner's rule, built for /saints in PR #355). This page used to show
 * a "Feast day" eyebrow over the name and the first 280 characters of the
 * biography; it now shows the same card as /saints.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { PublishedItem } from "@/lib/data/published";
import { createTranslator } from "@/lib/i18n/translator";

const listSaintsForFeast = vi.fn();

vi.mock("@/lib/data/published", () => ({
  listSaintsForFeast: (...args: unknown[]) => listSaintsForFeast(...args),
}));
const reader = vi.hoisted(() => ({ locale: "en" }));
vi.mock("@/lib/i18n/server", () => ({
  getTranslator: async () => ({
    t: createTranslator(reader.locale as "en"),
    locale: reader.locale,
  }),
}));
const dateLabel = vi.fn();
vi.mock("@/app/saints/today/TodayDateLabel", () => ({
  TodayDateLabel: (props: unknown) => {
    dateLabel(props);
    return null;
  },
}));

import SaintsTodayPage from "@/app/saints/today/page";

function saint(slug: string, title: string, payload: Record<string, unknown>): PublishedItem {
  return { id: slug, contentType: "SAINT", slug, title, subtitle: "", payload } as PublishedItem;
}

afterEach(() => {
  cleanup();
  dateLabel.mockClear();
  reader.locale = "en";
});

describe("/saints/today", () => {
  it("shows each saint's name, then patronage, then feast day — no biography excerpt", async () => {
    listSaintsForFeast.mockResolvedValue([
      saint("saint-wolfgang", "Saint Wolfgang of Regensburg", {
        saintType: "bishop",
        patronages: ["Regensburg", "carpenters"],
        feastDay: "10-31",
        feastMonth: 10,
        feastDayOfMonth: 31,
        biography: "Wolfgang was a Bavarian bishop who reformed the monasteries of his diocese.",
        // A full row carries its summary; the card must not print it as a
        // fourth line under the name, patronage and feast day.
        summary: "Saint Wolfgang, bishop of Regensburg and reformer of monasteries.",
      }),
    ]);
    const { container } = render(
      await SaintsTodayPage({ searchParams: Promise.resolve({ month: "10", day: "31" }) }),
    );

    expect(listSaintsForFeast).toHaveBeenCalledWith(10, 31);
    const card = container.querySelector("article")!;
    expect(Array.from(card.querySelectorAll("h2, p")).map((el) => el.textContent)).toEqual([
      "Saint Wolfgang of Regensburg",
      "Patron of Regensburg, carpenters",
      "Feast day: October\u00a031",
    ]);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/saints/saint-wolfgang");
    expect(container.textContent).not.toContain("reformed the monasteries");
    expect(container.textContent).not.toContain("reformer of monasteries");
  });

  it("opens with the page's own hero, the date as its sentence", async () => {
    listSaintsForFeast.mockResolvedValue([]);
    const { container } = render(await SaintsTodayPage({ searchParams: Promise.resolve({}) }));
    const hero = container.querySelector(".vf-page-hero")!;
    expect(hero.querySelector("h1")).toHaveTextContent("Today's Feast Day Saints");
    expect(hero.querySelector(".vf-eyebrow")).toHaveTextContent("Today");
  });

  it("says so when no saint's feast falls today", async () => {
    listSaintsForFeast.mockResolvedValue([]);
    render(await SaintsTodayPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText("No saint is listed for this day yet.")).toBeInTheDocument();
  });

  it.each([
    ["de", "Gedenktag: 31.\u00a0Oktober", "Für diesen Tag ist noch kein Heiliger verzeichnet."],
    ["ko", "축일: 10월\u00a031일", "이날의 성인이 아직 등록되어 있지 않습니다."],
  ])("says the day and an empty list in the reader's language: %s", async (locale, feast, none) => {
    reader.locale = locale;
    listSaintsForFeast.mockResolvedValue([
      saint("saint-wolfgang", "Saint Wolfgang of Regensburg", {
        patronages: ["Regensburg", "carpenters"],
        feastDay: "10-31",
      }),
    ]);
    const { container } = render(
      await SaintsTodayPage({ searchParams: Promise.resolve({ month: "10", day: "31" }) }),
    );
    const lines = [...container.querySelectorAll("article p")];
    expect(lines.at(-1)?.textContent).toBe(feast);
    // The patronages are stored in English: they alone are marked, not the words around them.
    expect(lines[0]).not.toHaveAttribute("lang");
    expect(lines[0]!.querySelector("[lang]")).toHaveAttribute("lang", "en");
    expect(lines[0]!.querySelector("[lang]")).toHaveTextContent(/^Regensburg, carpenters$/);
    cleanup();

    listSaintsForFeast.mockResolvedValue([]);
    render(await SaintsTodayPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText(none)).toBeInTheDocument();
  });

  it("writes the date under its title in the reader's language", async () => {
    reader.locale = "fr";
    listSaintsForFeast.mockResolvedValue([]);
    render(await SaintsTodayPage({ searchParams: Promise.resolve({ month: "2", day: "29" }) }));
    expect(dateLabel).toHaveBeenLastCalledWith({
      serverMonth: 2,
      serverDay: 29,
      dateFromUrl: true,
      written: { day: "29 février", withYear: "29 février {year}" },
    });
  });

  it("takes a date no year has for no date at all", async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 12, 12) });
    try {
      for (const params of [
        { month: "2", day: "31" },
        { month: "13", day: "1" },
        { month: "5" },
        { month: "x", day: "y" },
      ]) {
        listSaintsForFeast.mockClear().mockResolvedValue([]);
        render(await SaintsTodayPage({ searchParams: Promise.resolve(params) }));
        expect(listSaintsForFeast, JSON.stringify(params)).toHaveBeenCalledWith(12, 12);
        expect(dateLabel).toHaveBeenLastCalledWith(
          expect.objectContaining({ serverMonth: 12, serverDay: 12, dateFromUrl: false }),
        );
        cleanup();
      }
    } finally {
      vi.useRealTimers();
    }
  });
});
