/**
 * The parishes near the phone, asked for on the My Parish tab and in the directory: that it looks,
 * and what came of it, each said once and in the words that are drawn, with VoiceOver and TalkBack.
 */
import { act, fireEvent, screen } from "expo-router/testing-library";
import * as Location from "expo-location";

import { translate } from "@/i18n";
import { signedInForTests } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";

import { listen, onDevice, openAt, passing, quiet, said } from "./support/app";

const mockNear: { answer: unknown } = { answer: null };
jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async (path: string) => {
        await new Promise((r) => setTimeout(r, 120));
        if (path === "/parishes/near" && mockNear.answer) return { data: mockNear.answer };
        if (path === "/parishes") {
          return { data: { items: [], page: { number: 1, size: 30, count: 1, total: 0 } } };
        }
        throw new ApiError("server_error", 500);
      },
      store: async () => undefined,
    }),
    getAccountApi: () => ({ me: async () => null, logout: async () => undefined }),
    getSession: () => ({ signedIn: async () => false, accessToken: async () => null }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});
jest.mock("expo-location", () => ({
  Accuracy: { Low: 2 },
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
}));

const en = (key: Parameters<typeof translate>[1]) => translate("en", key);
const asked = jest.mocked(Location.requestForegroundPermissionsAsync);
const placed = jest.mocked(Location.getCurrentPositionAsync);
const known = jest.mocked(Location.getLastKnownPositionAsync);
/** The phone's answer about its location, a moment later, as a phone gives it. */
const permission = (status: "granted" | "denied", canAskAgain = true) =>
  asked.mockImplementation(async () => {
    await new Promise((r) => setTimeout(r, 80));
    return { status, canAskAgain } as never;
  });

beforeEach(async () => {
  listen();
  mockNear.answer = null;
  permission("granted");
  placed.mockResolvedValue({ coords: { latitude: 30.291, longitude: -81.538 } } as never);
  known.mockResolvedValue(null);
  await act(async () => {
    useSettings.setState({ appearance: "light", locale: "en", church: "roman", myParish: null });
    signedInForTests();
  });
});
afterEach(async () => {
  await act(async () => useAccount.setState({ user: null, previous: null }));
  jest.restoreAllMocks();
});

const LOOKING = "Finding parishes near you…";
const PLACES = [
  ["/parish", "near-me"],
  ["/parishes", "use-my-location"],
] as const;
const CASES = PLACES.flatMap(([url, button]) =>
  (["ios", "android"] as const).map((os) => [url, os, button] as const),
);

/** What a live region would say again on Android. */
function live(): string[] {
  type Node = { props: Record<string, unknown>; children: unknown[] | null };
  const words = (n: unknown): string =>
    typeof n === "string" ? n : ((n as Node | null)?.children ?? []).map(words).join(" ");
  const walk = (n: unknown): string[] => {
    if (!n || typeof n === "string") return [];
    if (Array.isArray(n)) return n.flatMap(walk);
    const { props, children } = n as Node;
    if (props.accessibilityLiveRegion === "polite") return [words(n)];
    return (children ?? []).flatMap(walk);
  };
  return walk(screen.toJSON());
}

describe.each(CASES)("%s (%s)", (url, os, button) => {
  const ask = async () => {
    await openAt(url);
    quiet();
    await fireEvent.press(screen.getByTestId(button));
    await passing(1500);
  };
  const onPhone = (test: () => Promise<void>) => onDevice({ os, width: 402, height: 874 }, test);

  it("found: that it looks, then how many and how far it looked", () =>
    onPhone(async () => {
      mockNear.answer = {
        items: [
          {
            id: "pa1",
            type: "parish",
            slug: "blessed-trinity",
            title: "Blessed Trinity",
            distanceKm: 201.2,
            distanceMiles: 125,
          },
        ],
        total: 1,
        radiusKm: 240,
        widened: true,
      };
      await ask();
      expect(said()).toEqual([
        LOOKING,
        "1 parish near you. None were close by, so the search widened to 150\u00a0mi.",
      ]);
      expect(live()).toEqual([]);
    }));

  it("the phone does not know where it is: that is what is drawn, and said once", () =>
    onPhone(async () => {
      placed.mockRejectedValue(new Error("Location services are off."));
      await ask();
      expect(said()).toEqual([LOOKING, en("site:parishes.locate.unavailable")]);
      expect(screen.getByText(en("site:parishes.locate.unavailable"))).toBeTruthy();
      expect(live()).toEqual([]);
    }));

  it("they could not be loaded; asked again with the same answer, it is said again", () =>
    onPhone(async () => {
      await ask();
      expect(said()).toEqual([LOOKING, en("site:parishes.locate.lookupFailed")]);
      expect(screen.getByText(en("site:parishes.locate.lookupFailed"))).toBeTruthy();
      quiet();
      await fireEvent.press(
        screen.getAllByRole("button", { name: en("site:parishes.locate.tryAgain") })[0]!,
      );
      await passing(1500);
      expect(said()).toEqual([LOOKING, en("site:parishes.locate.lookupFailed")]);
    }));

  it("not allowed: the words for that, once", () =>
    onPhone(async () => {
      permission("denied", false);
      await ask();
      expect(said()).toEqual([LOOKING, en("parish.locationDenied")]);
      expect(screen.getByRole("button", { name: en("parish.openSettings") })).toBeTruthy();
    }));
});
