/**
 * The Liturgy of the Hours is hidden until the website serves it (src/hours/availability.ts).
 * Whatever asks for an Hour from outside the app while it is hidden (a link, a reminder's
 * notification, the bell) opens the first page of the tab the Hour would have opened in: never an
 * empty page that stays in the tab and sends the person away each time the tab is chosen. An Hour
 * that is open when the Hours are taken away goes by itself, back to the page under it, and not
 * before the person is there.
 *
 * The whole app is drawn, on iPhone's and on Android's routes.
 */
import { router } from "expo-router";
import { act, renderRouter } from "expo-router/testing-library";
import { Platform } from "react-native";

import { resetHoursProbe, useHours } from "@/hours/availability";
import { useInbox } from "@/inbox/store";
import { signedInForTests } from "@/onboarding/gate";
import { holdLink, takeHeldLink } from "@/onboarding/heldLink";
import { hourReminders, useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";
import { redirectSystemPath } from "../app/+native-intent";
import { listen, press, settle } from "./support/app";
import { incomingLinks, reminderResponse, tap } from "./support/outside";
import { rootOf, routesOn, stackOf, type Rendered } from "./support/routes";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-notifications", () => require("./support/outside").notifications());
const arrive = incomingLinks();

jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async () => {
        throw new ApiError("offline", 0);
      },
      store: async () => undefined,
    }),
    getAccountApi: () => ({
      agreement: async () => null,
      agreementCheck: async () => ({ doc: null, state: "unknown" }),
      savedAgreement: async () => null,
      me: async () => null,
    }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

const MORNING = reminderResponse("hour-morning", "Morning Prayer", "/hours/morning", {
  kind: "hour",
});
const serve = (available: boolean) => act(async () => useHours.setState({ available }));

jest.setTimeout(60_000);
const was = Platform.OS;

describe.each(["ios", "android"] as const)("on %s", (os) => {
  beforeEach(() => {
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    listen();
    resetHoursProbe();
    useHours.setState({ available: false });
    useInbox.setState({ entries: [] });
    useSettings.setState({ locale: "en", onboarded: true } as never);
    takeHeldLink();
    signedInForTests();
  });
  afterEach(() => {
    Object.defineProperty(Platform, "OS", { value: was, configurable: true });
    jest.restoreAllMocks();
  });

  async function open(): Promise<Rendered> {
    const r = await renderRouter(routesOn(os), { initialUrl: "/" });
    await settle();
    return r;
  }
  const choose = async (tab: "explore" | "parish" | "my-content") => {
    await press(`tab-${tab}`);
    await settle();
  };
  const put = async (url: string) => {
    await act(async () => router.push(url));
    await settle();
  };
  /** Saved at its first page, and still there each time the tab is chosen. */
  async function savedStays(r: Rendered): Promise<void> {
    for (let i = 0; i < 2; i++) {
      expect(r.getPathname()).toBe("/my-content");
      expect(stackOf(r, "(content)")).toEqual(["my-content"]);
      expect(rootOf(r)).toEqual(["(tabs)"]);
      await choose("explore");
      await choose("my-content");
    }
  }

  describe("while the Hours are hidden", () => {
    it("a link to one opens the main page, the one there is", async () => {
      const r = await open();
      await put("/(tabs)/(explore)/search");
      await arrive("viafidei://hours/morning");
      await settle();
      expect(r.getPathname()).toBe("/");
      expect(stackOf(r, "(explore)")).toEqual(["index"]);
      expect(rootOf(r)).toEqual(["(tabs)"]);
    });

    it("a link to one that opens the app opens the main page", async () => {
      expect(await redirectSystemPath({ path: "viafidei://hours/morning", initial: true })).toBe(
        "/",
      );
      const r = await open();
      await settle();
      expect(r.getPathname()).toBe("/");
      expect(stackOf(r, "(explore)")).toEqual(["index"]);
    });

    it("an Hour's reminder opens Saved itself", async () => {
      const r = await open();
      await tap(MORNING);
      await settle();
      await savedStays(r);
    });

    it("an Hour among the bell's notifications opens Saved itself", async () => {
      // Morning Prayer was chosen, and came (1.5 round 4: an Hour no longer chosen takes its
      // entries out of the bell).
      useReminders.setState({
        items: hourReminders().map((h) => (h.id === "hour-morning" ? { ...h, enabled: true } : h)),
      });
      useInbox.setState({
        entries: [
          {
            id: "r:hour-morning:2026-12-12",
            reminderId: "hour-morning",
            kind: "hour",
            title: "Morning Prayer",
            firedAt: new Date().toISOString(),
            url: "/hours/morning",
          },
        ],
      } as never);
      const r = await open();
      await press("header-bell");
      await settle();
      await press("inbox-r:hour-morning:2026-12-12");
      await settle();
      await savedStays(r);
      useReminders.setState({ items: hourReminders() });
    });
  });

  describe("once the website serves them", () => {
    beforeEach(() => useHours.setState({ available: true }));

    it("a link opens the Hour in Explore, a reminder in Saved", async () => {
      const r = await open();
      await arrive("viafidei://hours/morning");
      await settle();
      expect(r.getPathname()).toBe("/hours/morning");
      expect(stackOf(r, "(explore)")).toEqual(["index", "hours/[hour]"]);
      await tap(MORNING);
      await settle();
      expect(r.getPathname()).toBe("/hours/morning");
      expect(stackOf(r, "(content)")).toEqual(["my-content", "hours/[hour]"]);
    });

    it("a link that waited for the tabs goes by what is known as it opens", async () => {
      useHours.setState({ available: false });
      holdLink("/(tabs)/(explore)/hours/morning");
      const r = await renderRouter(routesOn(os), { initialUrl: "/" });
      await serve(true);
      await settle();
      expect(stackOf(r, "(explore)")).toEqual(["index", "hours/[hour]"]);
    });
  });

  describe("when they are taken away again", () => {
    beforeEach(() => useHours.setState({ available: true }));

    it("an open Hour goes back to the page it was opened from", async () => {
      const r = await open();
      await put("/(tabs)/(explore)/calendar");
      await put("/(tabs)/(explore)/hours/morning");
      await serve(false);
      await settle();
      expect(r.getPathname()).toBe("/calendar");
      expect(stackOf(r, "(explore)")).toEqual(["index", "calendar"]);
    });

    it("one open in a tab that is not chosen moves nobody; the tab then shows its first page", async () => {
      const r = await open();
      await tap(MORNING);
      await settle();
      await choose("explore");
      await serve(false);
      await settle();
      expect(r.getPathname()).toBe("/");
      await choose("my-content");
      await savedStays(r);
    });

    it("one that stands alone in its tab becomes that tab's first page", async () => {
      const r = await open();
      // Without the tab's first page under it, as no part of the app opens it: Android makes a
      // tab's pages only when the tab is first chosen.
      await act(async () => router.navigate("/(tabs)/(parish)/hours/morning"));
      await settle();
      expect(stackOf(r, "(parish)")).toEqual(
        os === "ios" ? ["parish", "hours/[hour]"] : ["hours/[hour]"],
      );
      await serve(false);
      await settle();
      expect(r.getPathname()).toBe("/parish");
      expect(stackOf(r, "(parish)")).toEqual(["parish"]);
    });
  });
});
