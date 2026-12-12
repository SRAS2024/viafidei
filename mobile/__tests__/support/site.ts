/**
 * The website, for a test file that goes through the whole app and has
 * `jest.mock("@/api/index", () => jest.requireActual("./support/site").api)`: what it has, what
 * it fails with, and whether this phone has a copy.
 */
import { act } from "expo-router/testing-library";

import { ApiError } from "@/api/errors";
import { settle } from "./app";

export type Failure = "offline" | "rate_limited" | "server_error" | "not_found" | "withdrawn";
const STATUS: Record<Failure, number> = {
  offline: 0,
  rate_limited: 429,
  server_error: 500,
  not_found: 404,
  withdrawn: 410,
};

export const item = (n: number) => ({
  id: `cmprayer${n}`,
  type: "prayer",
  slug: `prayer-${n}`,
  title: `Prayer ${n}`,
  url: "",
});
export const parish = (n: number) => ({
  id: `cmparish${n}`,
  slug: `saint-${n}`,
  title: `Saint ${n}`,
  designationLabel: "Parish",
  place: "Jacksonville",
  country: "United States",
  url: "",
});

export const event = (n: number) => ({
  type: "history-event",
  slug: `event-${n}`,
  title: `Event ${n}`,
  year: 100 + n,
  dateLabel: `c. ${100 + n}`,
  kindLabel: "Event",
  links: [],
  url: "",
});

const nothing = () => ({
  failing: null as Failure | null,
  /** This phone has a copy of each page, which is shown when the website does not answer. */
  copies: false,
  /** While set, the website's answers wait. */
  gate: null as Promise<void> | null,
  asked: [] as string[],
  /** How many pages each list has, of two each. */
  pages: 1,
  prayerOfTheDay: null as object | null,
  near: { items: [parish(1), parish(2)], total: 2, radiusKm: 40, widened: false },
  /** What a test puts in place of the answers below, by path. */
  answers: {} as Record<string, unknown>,
});
export const site = nothing();
/** Called before each test. */
export const newSite = () => void Object.assign(site, nothing());

function answerTo(path: string, query: Record<string, unknown>): unknown {
  if (path in site.answers) return site.answers[path];
  const n = Number(query.page ?? 1);
  const page = { number: n, size: 2, count: site.pages, total: 2 * site.pages };
  if (path === "/today") {
    return {
      date: query.date,
      calendar: { church: "roman", available: true, id: "roman-us", name: "" },
      day: {
        date: query.date,
        celebration: "Saturday of Advent",
        rank: "WEEKDAY",
        color: "violet",
        season: "advent",
        seasonLabel: "Advent",
        lang: "en",
      },
      readings: null,
      saints: [],
      prayerOfTheDay: site.prayerOfTheDay,
    };
  }
  if (path === "/parishes/near") return site.near;
  if (path === "/parishes") return { items: [parish(2 * n - 1), parish(2 * n)], page };
  if (path === "/search" || path === "/sections/prayers/items") {
    return { q: query.q, items: [item(2 * n - 1), item(2 * n)], page };
  }
  if (path === "/history/events") {
    return { theme: "all", era: null, items: [event(2 * n - 1), event(2 * n)], page };
  }
  if (path === "/items/prayer/hail-mary" || path === "/items/by-id/cmabc12345") {
    return { ...item(1), slug: "hail-mary", title: "Hail Mary", body: {} };
  }
  if (path === "/sources") return { page: 1, pages: 1, total: 0, items: [] };
  if (path.endsWith("/sources")) return { id: "x", uses: [] };
  if (path.startsWith("/hours/")) return { title: "x", date: query.date, parts: [] };
  return null;
}

type Asking = { query?: Record<string, unknown> };
export const api = {
  getApiClient: () => ({
    cached: async (path: string, { query = {} }: Asking = {}) =>
      site.copies ? answerTo(path, query) : null,
    get: async (path: string, { query = {} }: Asking = {}) => {
      site.asked.push(path);
      if (site.gate) await site.gate;
      const data = answerTo(path, query);
      const code = data ? site.failing : "not_found";
      if (!code) return { data, source: "network", stale: false };
      const failure = new ApiError(code, STATUS[code]);
      if (site.copies && data) return { data, source: "cache", stale: true, why: failure };
      throw failure;
    },
    store: async () => undefined,
    keep: async () => undefined,
  }),
  getAccountApi: () => ({
    agreement: async () => null,
    agreementCheck: async () => ({ doc: null, state: "absent" }),
  }),
  getSession: () => ({ signedIn: async () => false }),
  setOnSignedOut: () => undefined,
  accountErrorKey: () => "site:auth.error.generic",
};

/** How often the website was asked for `path`. */
export const asked = (path: string) => site.asked.filter((p) => p === path).length;
/** While what it returns is not called, the website does not answer. */
export const hold = () => {
  let go = () => undefined as void;
  site.gate = new Promise((resolve) => (go = resolve));
  return async () => {
    site.gate = null;
    await act(async () => go());
    await settle();
  };
};
