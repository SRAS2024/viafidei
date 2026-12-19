/**
 * Each tab has one first page (Explore, My Parish, Saved, Profile). Whatever leads to it from
 * elsewhere in the app takes the tab back to it, also when other pages are open in that tab:
 * never a second one over them, which had no Back of its own and loaded the parish's website
 * again. And what happens on one tab never moves the person from another.
 *
 * The whole app is drawn, on iPhone's and on Android's routes.
 */
import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { AccessibilityInfo, Platform } from "react-native";

import { useInbox } from "@/inbox/store";
import { signedInForTests } from "@/onboarding/gate";
import { holdLink, takeHeldLink } from "@/onboarding/heldLink";
import { useParishChange } from "@/parish/manage";
import { resetParishChecks } from "@/screens/myParish";
import { hourReminders, useReminders } from "@/store/reminders";
import { useSettings, type MyParish } from "@/store/settings";
import { answer, landedOn, listen, press, quiet, said, settle } from "./support/app";
import { windowPlaces } from "./support/places";
import { rootOf, routesOn, stackOf, type Rendered } from "./support/routes";

const parish = (slug: string, title: string) => ({
  id: `id-${slug}`,
  type: "parish",
  slug,
  title,
  subtitle: "Parish",
  url: `https://etviafidei.com/parishes/${slug}`,
  body: {
    name: title,
    designation: "parish",
    designationLabel: "Parish",
    addressLines: ["Via Roma 1", "Roma"],
    website: null,
  },
});
const ST_MARY = parish("st-mary", "Saint Mary");
const ST_PAUL = parish("st-paul", "Saint Paul");
const kept = ({ id, slug, title, url }: ReturnType<typeof parish>): MyParish =>
  ({ id, slug, title, url, designationLabel: "Parish" }) as MyParish;

/** The parishes the website has, by their address; another one is no longer listed. */
const mockParishes = new Map<string, unknown>();
jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async (path: string) => {
        if (!path.startsWith("/items/parish/")) throw new ApiError("offline", 0);
        const data = mockParishes.get(path.slice("/items/parish/".length));
        if (!data) throw new ApiError("withdrawn", 410, { reason: "withdrawn" });
        return { data, source: "network", stale: false };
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

jest.setTimeout(60_000);
const was = Platform.OS;

describe.each(["ios", "android"] as const)("on %s", (os) => {
  beforeEach(() => {
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    listen();
    // Android's own call says the same words.
    jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation((text) =>
        AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true }),
      );
    mockParishes.clear();
    for (const p of [ST_MARY, ST_PAUL]) mockParishes.set(p.slug, p);
    resetParishChecks();
    takeHeldLink();
    useParishChange.getState().end();
    useSettings.setState({
      locale: "en",
      onboarded: true,
      myParish: null,
      parishNotice: null,
    } as never);
    useInbox.setState({ entries: [] });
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

  describe("Set as my parish", () => {
    it("pressed in Explore, with another parish's page open in My Parish", async () => {
      const r = await open();
      await choose("parish");
      await put("/(tabs)/(parish)/parishes/st-paul");
      await choose("explore");
      await put("/(tabs)/(explore)/parishes/st-mary");
      expect(stackOf(r, "(parish)")).toEqual(["parish", "parishes/[slug]"]);
      quiet();
      await press("pin-parish");
      await settle(2000);
      expect(r.getPathname()).toBe("/parish");
      expect(stackOf(r, "(parish)")).toEqual(["parish"]);
      // What was open in Explore stays.
      expect(stackOf(r, "(explore)")).toEqual(["index", "parishes/[slug]"]);
      // The parish's name first, then what was done.
      expect(landedOn()).toBe("my-parish-title");
      expect(said()).toEqual(["Saint Mary is now your parish."]);
    });

    it("pressed in My Parish itself", async () => {
      const r = await open();
      await choose("parish");
      await put("/(tabs)/(parish)/parishes/st-paul");
      await put("/(tabs)/(parish)/parishes/st-mary");
      quiet();
      await press("pin-parish");
      await settle(2000);
      expect(r.getPathname()).toBe("/parish");
      expect(stackOf(r, "(parish)")).toEqual(["parish"]);
      expect(landedOn()).toBe("my-parish-title");
      expect(said()).toEqual(["Saint Mary is now your parish."]);
    });
  });

  it("the bell's “A moment of prayer”, with a page open in Saved: its own card, over Saved's one first page", async () => {
    // Its reminder is in Saved (1.5 round 4: one removed takes its entries out of the bell).
    useReminders.setState({
      items: [
        {
          id: "moment",
          kind: "general",
          enabled: true,
          hour: 7,
          minute: 0,
          repeat: { kind: "daily" },
        },
      ],
    });
    useInbox.setState({
      entries: [
        {
          id: "r:moment:2026-12-12",
          reminderId: "moment",
          kind: "general",
          title: "A moment of prayer",
          firedAt: new Date().toISOString(),
          url: "/my-content",
        },
      ],
    } as never);
    // The card stands in the list's view (landing.ts measures it there before the move).
    windowPlaces("praying-moment-open", 200);
    const r = await open();
    await choose("my-content");
    await put("/(tabs)/(content)/favorites");
    await choose("explore");
    await fireEvent.press(await screen.findByTestId("header-bell"));
    await settle();
    await press("inbox-r:moment:2026-12-12");
    await settle();
    // 1.5 round 5 (lane bell, Pixel r2 F-bellrow): its own card on Prayers & Devotions, the
    // reader put on it, with Saved's one first page under it (never a second one).
    expect(r.getPathname()).toBe("/saved/prayers-devotions");
    const stack = stackOf(r, "(content)")!;
    expect([stack[0], stack.at(-1), stack.filter((p) => p === "my-content").length]).toEqual([
      "my-content",
      "saved/prayers-devotions",
      1,
    ]);
    expect(landedOn()).toBe("praying-moment-open");
    useReminders.setState({ items: hourReminders() });
  });

  it("“Choose another parish” on the page of a parish that is no longer listed", async () => {
    useSettings.setState({ myParish: kept(ST_MARY) });
    const r = await open();
    await choose("parish");
    await put("/(tabs)/(parish)/parishes/st-paul");
    await choose("explore");
    mockParishes.delete("st-mary");
    await put("/(tabs)/(explore)/parishes/st-mary");
    quiet();
    await fireEvent.press(await screen.findByRole("button", { name: "Choose another parish" }));
    await settle(2000);
    expect(r.getPathname()).toBe("/parish");
    expect(stackOf(r, "(parish)")).toEqual(["parish"]);
    // The search, ready for the next one.
    expect(landedOn()).toBe("parish-search");
  });

  it("“Go to the main page” on the page for an address the app does not have", async () => {
    const r = await open();
    await put("/(tabs)/(explore)/search");
    await put("/no/such");
    expect(rootOf(r)).toEqual(["(tabs)", "+not-found"]);
    await fireEvent.press(await screen.findByRole("button", { name: "Go to the main page" }));
    await settle();
    expect(r.getPathname()).toBe("/");
    expect(rootOf(r)).toEqual(["(tabs)"]);
    expect(stackOf(r, "(explore)")).toEqual(["index"]);
  });

  it.each([
    ["/my-content", "(content)", "/(tabs)/(content)/favorites"],
    ["/parish", "(parish)", "/(tabs)/(parish)/parishes/st-paul"],
    ["/profile", "(profile)", "/(tabs)/(profile)/profile/settings"],
  ])(
    "the app opened by a notification of %s, later by the same again",
    async (first, tab, page) => {
      holdLink(first);
      const r = await open();
      await settle();
      expect(r.getPathname()).toBe(first);
      expect(stackOf(r, tab)).toHaveLength(1);
      expect(rootOf(r)).toEqual(["(tabs)"]);
      await put(page);
      expect(stackOf(r, tab)).toHaveLength(2);
      await choose("explore");
      await act(async () => holdLink(first));
      expect(stackOf(r, tab)).toHaveLength(2);
    },
  );

  it("a parish taken away in Explore leaves the person there; My Parish is at choosing", async () => {
    useSettings.setState({ myParish: kept(ST_MARY) });
    const r = await open();
    await choose("parish");
    await put("/(tabs)/(parish)/parish-manage");
    expect(stackOf(r, "(parish)")).toEqual(["parish", "parish-manage"]);
    await choose("explore");
    await put("/(tabs)/(explore)/parishes/st-mary");
    await press("pin-parish");
    await answer("Remove");
    await settle(2000);
    expect(useSettings.getState().myParish).toBeNull();
    expect(r.getPathname()).toBe("/parishes/st-mary");
    await choose("parish");
    await settle();
    expect(stackOf(r, "(parish)")).toEqual(["parish"]);
    expect(screen.getByTestId("parish-choose-title")).toBeTruthy();
  });
});
