/**
 * A page of the website's that cannot be shown says so in the same words wherever it is opened: an
 * item's page, a link that names an item by its number (https://etviafidei.com/i/<id>), an item's
 * sources, the list of sources. The heading says what became of the page (never "Loading" once
 * nothing is loading), the sentence says why, and Try again is there only where trying again can
 * help.
 *
 * The whole app is drawn, on iPhone's and on Android's routes.
 */
import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { AccessibilityInfo, Platform } from "react-native";

import { ApiError } from "@/api/errors";
import { signedInForTests } from "@/onboarding/gate";
import { useSettings } from "@/store/settings";
import { landedOn, listen, press, quiet, said, settle } from "./support/app";
import { routesOn, stackOf, type Rendered } from "./support/routes";

/** What the server answers to the pages asked for here, by their address. */
let mockAnswer: (path: string) => Promise<unknown>;
jest.mock("@/api/index", () => ({
  getApiClient: () => ({
    cached: async () => null,
    get: async (path: string) => {
      // The first pages of the tabs ask too: they are not what is tested.
      if (!/^\/(items|sources)/.test(path)) {
        const { ApiError: Err } = jest.requireActual("@/api/errors");
        throw new Err("offline", 0);
      }
      return { data: await mockAnswer(path), source: "network", stale: false };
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
}));

const ST_MARY = {
  id: "cmabc12345",
  type: "parish",
  slug: "st-mary",
  title: "Saint Mary",
  subtitle: "Parish",
  url: "https://etviafidei.com/parishes/st-mary",
  body: {
    name: "Saint Mary",
    designation: "parish",
    designationLabel: "Parish",
    addressLines: ["Via Roma 1", "Roma"],
    website: null,
  },
};
const BY_NUMBER = "/i/cmabc12345";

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
    useSettings.setState({ locale: "en", onboarded: true, myParish: null } as never);
    signedInForTests();
  });
  afterEach(() => {
    Object.defineProperty(Platform, "OS", { value: was, configurable: true });
    jest.restoreAllMocks();
  });

  async function openAt(url: string): Promise<Rendered> {
    const r = await renderRouter(routesOn(os), { initialUrl: "/" });
    await settle();
    quiet();
    await act(async () => router.push(url));
    await settle(1500);
    return r;
  }
  const failing = (code: ApiError["code"], status: number) => {
    mockAnswer = async () => {
      throw new ApiError(code, status);
    };
  };
  const heading = () => screen.getByTestId("screen-title").props.accessibilityLabel as string;
  const retry = () => screen.queryByRole("button", { name: "Try again" });

  describe.each([
    ["offline", 0, "Not saved on this device", /^You're offline, and this hasn't been saved/, true],
    ["withdrawn", 410, "This page could not be opened", /^This page is no longer published/, false],
    ["not_found", 404, "Page not found", /^This page isn't in Via Fidei/, false],
    [
      "rate_limited",
      429,
      "This page could not be opened",
      /^Too many requests\. Please wait/,
      true,
    ],
    ["server_error", 500, "This page could not be opened", /^This page could not be loaded/, true],
  ] as const)("%s", (code, status, title, sentence, again) => {
    it.each([
      ["a link that names an item by its number", BY_NUMBER, title],
      ["an item's page", "/(tabs)/(explore)/prayers/hail-mary", title],
      ["an item's sources", "/(tabs)/(explore)/sources/for/cmabc12345", "Sources"],
      ["the list of sources", "/(tabs)/(profile)/sources", "Sources"],
    ])("%s", async (_what, url, named) => {
      failing(code, status);
      await openAt(url);
      expect(screen.getByText(sentence)).toBeTruthy();
      expect(heading()).toBe(named);
      expect(Boolean(retry())).toBe(again);
      // The reason is said, once.
      expect(said().filter((s) => sentence.test(s))).toHaveLength(1);
      expect(landedOn()).toBe("screen-title");
    });
  });

  it("while a link by its number loads, its heading is not yet its name", async () => {
    let come: (answer: unknown) => void = () => undefined;
    mockAnswer = (path) =>
      path.startsWith("/items/by-id/")
        ? new Promise((resolve) => (come = resolve))
        : Promise.resolve(ST_MARY);
    const r = await openAt(BY_NUMBER);
    expect(heading()).toBe("Loading");
    await act(async () => come(ST_MARY));
    await settle();
    expect(r.getPathname()).toBe("/parishes/st-mary");
    expect(stackOf(r, "(explore)")).toEqual(["index", "parishes/[slug]"]);
    expect(heading()).toBe("Saint Mary");
  });

  it("a link by its number that comes when another tab is chosen waits for its own", async () => {
    let come: (answer: unknown) => void = () => undefined;
    mockAnswer = (path) =>
      path.startsWith("/items/by-id/")
        ? new Promise((resolve) => (come = resolve))
        : Promise.resolve(ST_MARY);
    const r = await openAt("/(tabs)/(explore)/i/cmabc12345");
    await press("tab-my-content");
    await settle();
    await act(async () => come(ST_MARY));
    await settle();
    expect(r.getPathname()).toBe("/my-content");
    expect(stackOf(r, "(content)")).toEqual(["my-content"]);
    await press("tab-explore");
    await settle();
    expect(r.getPathname()).toBe("/parishes/st-mary");
    expect(stackOf(r, "(explore)")).toEqual(["index", "parishes/[slug]"]);
  });

  it("an item of a kind the app has no page for is a page that is not found", async () => {
    mockAnswer = async () => ({ ...ST_MARY, type: "history-event" });
    const r = await openAt(BY_NUMBER);
    expect(r.getPathname()).toBe(BY_NUMBER);
    expect(heading()).toBe("Page not found");
    expect(screen.getByText(/^This page isn't in Via Fidei/)).toBeTruthy();
    expect(retry()).toBeNull();
    expect(stackOf(r, "(explore)")).toEqual(["index", "i/[id]"]);
  });

  it("Try again: the screen reader is put on the heading, since the button goes", async () => {
    failing("offline", 0);
    const r = await openAt("/(tabs)/(explore)/parishes/st-mary?title=Saint%20Mary");
    expect(heading()).toBe("Saint Mary");
    quiet();
    mockAnswer = async () => ST_MARY;
    await fireEvent.press(retry()!);
    await settle();
    expect(retry()).toBeNull();
    expect(landedOn()).toBe("screen-title");
    expect(r.getPathname()).toBe("/parishes/st-mary");
  });
});
