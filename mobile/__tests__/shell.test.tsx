import { act, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";
import { router } from "expo-router";
import path from "node:path";

import { useSettings } from "@/store/settings";

// Hoisted above the imports with the mock that reads it: no other top-level names here.
const FIXTURES: Record<string, unknown> = {
  "/today": {
    date: "2026-11-28",
    calendar: {
      church: "roman",
      available: true,
      id: "roman-us",
      name: "Roman Calendar for the United States",
    },
    day: {
      date: "2026-11-28",
      celebration: "Saturday of the 34th Week in Ordinary Time",
      color: "green",
      seasonLabel: "Ordinary Time",
      rankLabel: "Weekday",
      lang: "en",
    },
    prayerOfTheDay: {
      id: "p1",
      type: "prayer",
      slug: "hail-mary",
      title: "Hail Mary",
      url: "https://etviafidei.com/prayers/hail-mary",
    },
  },
  "/catalog": {
    sections: [
      {
        key: "prayers",
        title: "Prayers",
        url: "",
        types: ["prayer"],
        filters: [{ key: "marian", label: "Marian", count: 3 }],
      },
    ],
  },
  "/sections/prayers/items": {
    section: "prayers",
    filter: null,
    q: "",
    items: [
      {
        id: "p1",
        type: "prayer",
        slug: "hail-mary",
        title: "Hail Mary",
        subtitle: "Marian prayer",
        url: "",
      },
    ],
    page: { number: 1, size: 50, total: 1, count: 1 },
  },
  "/items/prayer/hail-mary": {
    id: "p1",
    type: "prayer",
    slug: "hail-mary",
    title: "Hail Mary",
    subtitle: "Marian prayer",
    url: "https://etviafidei.com/prayers/hail-mary",
    body: {},
    language: { requested: "en", shown: "en", machineTranslated: false },
  },
};

jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async (p: string, opts: { query?: { date?: string } } = {}) => {
        if (!(p in FIXTURES)) throw new ApiError("not_found", 404);
        const data = FIXTURES[p] as { date?: string; day?: object };
        // Today draws only the answer for its own date: the day answers for the day asked.
        const date = opts.query?.date;
        if (p === "/today" && date) {
          return { data: { ...data, date, day: { ...data.day, date } }, source: "network" };
        }
        return { data, source: "network", stale: false };
      },
      store: async () => undefined,
    }),
    getAccountApi: () => ({
      agreement: async () => null,
      agreementCheck: async () => ({ doc: null, state: "absent" }),
    }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

const APP = path.join(__dirname, "..", "app");

beforeEach(async () => {
  await act(async () => useSettings.setState({ appearance: "light", locale: null }));
});

it("opens on Today with five labelled tabs and the day's colour in words", async () => {
  await renderRouter(APP, { initialUrl: "/" });
  for (const name of ["index", "prayers", "calendar", "parish", "profile"]) {
    expect(await screen.findByTestId(`tab-${name}`)).toBeTruthy();
  }
  // iOS draws React Navigation's tabs as buttons that say "selected" (the Android build says "tab").
  expect(screen.getByTestId("tab-index")).toBeSelected();
  expect(screen.getByTestId("tab-prayers")).not.toBeSelected();
  expect(screen.getByRole("button", { name: "Prayers" })).toBeTruthy();
  expect(screen.getByRole("header", { name: "Today" })).toBeTruthy();
  await waitFor(() => expect(screen.getByLabelText("Liturgical colour: Green")).toBeTruthy());
  expect(screen.getByRole("button", { name: "Search" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Via Fidei, Today" })).toBeTruthy();
});

it("a website link opens the item's page, with Back", async () => {
  await renderRouter(APP, { initialUrl: "/prayers/hail-mary" });
  await waitFor(() => expect(screen.getByRole("header", { name: "Hail Mary" })).toBeTruthy());
  expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Share" })).toBeTruthy();
});

it("the prayers list opens a prayer", async () => {
  const r = await renderRouter(APP, { initialUrl: "/prayers" });
  await fireEvent.press(await screen.findByTestId("hub-prayers"));
  await waitFor(() => expect(r.getPathname()).toBe("/explore/prayers"));
  const row = await screen.findByRole("link", { name: "Hail Mary, Marian prayer" });
  await fireEvent.press(row);
  await waitFor(() => expect(r.getPathname()).toBe("/prayers/hail-mary"));
});

it("a link the app does not know opens Today; an unknown in-app address gets the app's own page", async () => {
  const r = await renderRouter(APP, { initialUrl: "/admin/users" });
  await waitFor(() => expect(r.getPathname()).toBe("/"));
  await act(async () => router.push("/no/such/page"));
  expect(await screen.findByRole("header", { name: "Page not found" })).toBeTruthy();
});

it("Profile changes the look and the language at once", async () => {
  await renderRouter(APP, { initialUrl: "/profile" });
  await fireEvent.press(await screen.findByRole("radio", { name: "Dark" }));
  expect(useSettings.getState().appearance).toBe("dark");
  await act(async () => useSettings.getState().setLocale("es"));
  expect(await screen.findByRole("header", { name: "Perfil" })).toBeTruthy();
});
