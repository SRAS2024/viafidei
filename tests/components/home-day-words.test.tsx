/**
 * @vitest-environment jsdom
 */
/**
 * The homepage's day section in the reader's language: the three parts' headings and
 * links come from the dictionaries (todayWords), as the block's facts already did. The
 * parts are client components, so the section looks the words up on the server and hands
 * them over; without them, each part keeps its English.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import { HomePrayerOfTheDay } from "@/app/_sections/HomePrayerOfTheDay";
import { HomeToday } from "@/app/_sections/HomeToday";
import { LiturgicalToday } from "@/app/_sections/LiturgicalToday";
import { TODAY_WORD_KEYS, todayWords } from "@/app/_sections/today-words";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { createTranslator } from "@/lib/i18n/translator";

const es = DICTIONARIES.es;
const words = todayWords(createTranslator("es"));
let fetchSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchSpy = vi.fn();
  globalThis.fetch = fetchSpy as unknown as typeof globalThis.fetch;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function respondWith(body: unknown) {
  fetchSpy.mockResolvedValue(
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { "content-type": "application/json" },
    }),
  );
}

describe("the homepage's day section in the reader's language", () => {
  it("looks up every heading and link of the three parts", () => {
    for (const key of [
      "home.readings.title",
      "home.readings.read",
      "home.readings.calendar",
      "home.prayerOfDay.title",
      "home.prayerOfDay.browse",
      "home.prayerOfDay.prayInFull",
      "saints.today.title",
      "home.saints.none",
      "home.saints.browseAll",
      "home.saints.seeMore",
      "home.saints.fullList",
    ]) {
      expect(TODAY_WORD_KEYS, key).toContain(key);
      expect(words[key], key).toBe(es[key]);
      expect(words[key], key).not.toBe(DICTIONARIES.en[key]);
    }
  });

  it("names the readings part and its links", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-01T12:00:00"));
    render(<LiturgicalToday loadingLabel="…" words={words} locale="es" />);
    expect(
      screen.getByRole("heading", { level: 3, name: es["home.readings.title"] }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: es["home.readings.read"] })).toHaveAttribute(
      "href",
      "/liturgy/readings?date=2026-07-01",
    );
    expect(
      screen.getByRole("link", { name: new RegExp(`^${es["home.readings.calendar"]}`) }),
    ).toHaveAttribute("href", "/liturgical-calendar");
  });

  it("names the prayer part, its way on and its way to the library", async () => {
    respondWith({
      prayer: {
        slug: "anima-christi",
        title: "Anima Christi",
        subtitle: null,
        category: "",
        excerpt: "",
      },
    });
    const { container, unmount } = render(<HomePrayerOfTheDay loadingLabel="…" words={words} />);
    expect(
      screen.getByRole("heading", { level: 3, name: es["home.prayerOfDay.title"] }),
    ).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Anima Christi" })).toBeInTheDocument();
    expect(container.querySelector(".vf-entry-action")).toHaveTextContent(
      es["home.prayerOfDay.prayInFull"]!,
    );
    unmount();

    respondWith({ prayer: null });
    render(<HomePrayerOfTheDay loadingLabel="…" words={words} />);
    expect(
      await screen.findByRole("link", { name: es["home.prayerOfDay.browse"] }),
    ).toHaveAttribute("href", "/prayers");
  });

  it("names the saints part, and counts the rest of the day's saints", async () => {
    const saint = (n: number) => ({ slug: `s-${n}`, name: `Saint ${n}`, biography: "" });
    respondWith({ month: 8, day: 28, total: 8, items: [1, 2, 3, 4, 5].map(saint) });
    const { unmount } = render(<HomeToday loadingLabel="…" errorLabel="…" words={words} />);
    expect(await screen.findByRole("list", { name: es["saints.today.title"] })).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: new RegExp(`^${es["home.saints.seeMore"]!.replace("({count})", "\\(3\\)")}`),
      }),
    ).toHaveAttribute("href", "/saints/today?month=8&day=28");
    unmount();

    respondWith({ month: 8, day: 28, total: 0, items: [] });
    render(<HomeToday loadingLabel="…" errorLabel="…" words={words} />);
    expect(await screen.findByText(new RegExp(es["home.saints.none"]!))).toBeInTheDocument();
    expect(screen.getByRole("link", { name: es["home.saints.browseAll"] })).toHaveAttribute(
      "href",
      "/saints",
    );
  });

  it("keeps the English without the words", async () => {
    respondWith({ prayer: null });
    render(<HomePrayerOfTheDay loadingLabel="…" />);
    expect(
      screen.getByRole("heading", { level: 3, name: "Prayer of the Day" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("link", { name: "Browse the prayer library" }),
    ).toBeInTheDocument();
  });
});
