/**
 * A reminder that is tapped while the app is open behind other apps. Its prayer opens a moment
 * after the app is in front again, and in that moment other things may happen by themselves: the
 * Agreement opens over the tabs (the server asks for it as the app comes back), another tab is
 * chosen, the login turns out to have ended. The prayer opens all the same, once, in its own tab,
 * on iPhone and on Android.
 *
 * The whole app is drawn; only the system's notifications are a stand-in.
 */
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { act, renderRouter } from "expo-router/testing-library";
import { AccessibilityInfo, Platform } from "react-native";

import { useInbox } from "@/inbox/store";
import { signedInForTests } from "@/onboarding/gate";
import { takeHeldLink } from "@/onboarding/heldLink";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";
import { reminderResponse, tap } from "./support/outside";
import { rootOf, routesOn, stackOf, type Rendered } from "./support/routes";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-notifications", () => require("./support/outside").notifications());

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

const HAIL_MARY = reminderResponse("abc", "Hail Mary", "/prayers/hail-mary");

jest.setTimeout(60_000);
const was = Platform.OS;
const settle = (ms = 1000) => act(async () => jest.advanceTimersByTimeAsync(ms));
const forgotten = () => jest.mocked(Notifications.clearLastNotificationResponse).mock.calls.length;

describe.each(["ios", "android"] as const)("a tapped reminder opens its prayer, on %s", (os) => {
  beforeEach(() => {
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
    jest.mocked(Notifications.clearLastNotificationResponse).mockClear();
    useSettings.setState({ locale: null, onboarded: true } as never);
    useInbox.setState({ entries: [] });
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
    expect(r.getPathname()).toBe("/");
    return r;
  }
  /** Hail Mary is open in My Content, its first page under it, with nothing over the tabs. */
  function atHailMary(r: Rendered): void {
    expect(r.getPathname()).toBe("/prayers/hail-mary");
    expect(stackOf(r, "(content)")).toEqual(["my-content", "prayers/[slug]"]);
    expect(rootOf(r)).toEqual(["(tabs)"]);
  }

  it("when nothing else happens; the tap is forgotten once it is open, not before", async () => {
    const r = await open();
    await tap(HAIL_MARY);
    await settle(200);
    expect(forgotten()).toBe(0);
    await settle();
    atHailMary(r);
    expect(forgotten()).toBe(1);
  });

  it("when the tab changes first", async () => {
    const r = await open();
    await tap(HAIL_MARY);
    await settle(200);
    await act(async () => router.navigate("/parish"));
    await settle(3000);
    atHailMary(r);
    expect(forgotten()).toBe(1);
  });

  it("when the Agreement opens first, by itself", async () => {
    const r = await open();
    await tap(HAIL_MARY);
    await settle(200);
    await act(async () => router.push("/account/agreement"));
    await settle(100);
    expect(rootOf(r)).toEqual(["(tabs)", "account"]);
    await settle(3000);
    atHailMary(r);
    expect(forgotten()).toBe(1);
  });

  it("after the next login, when it turns out that the last one has ended", async () => {
    const r = await open();
    const { user } = useAccount.getState();
    await tap(HAIL_MARY);
    await settle(200);
    await act(async () => useAccount.setState({ user: null }));
    await settle(3000);
    expect(r.getPathname()).toBe("/landing");
    await act(async () => useAccount.setState({ user }));
    for (let i = 0; i < 12 && r.getPathname() === "/landing"; i++) await settle();
    await settle(3000);
    atHailMary(r);
    expect(forgotten()).toBe(1);
  });

  it("once, also when the system hands it over twice", async () => {
    const r = await open();
    await tap(HAIL_MARY);
    await settle(100);
    await tap({ ...HAIL_MARY });
    await settle(3000);
    atHailMary(r);
    expect(useInbox.getState().entries).toHaveLength(1);
  });

  it("the one tapped last, when two are tapped at once", async () => {
    const r = await open();
    await tap(reminderResponse("def", "Our Father", "/prayers/our-father"));
    await settle(100);
    await tap(HAIL_MARY);
    await settle(3000);
    atHailMary(r);
  });

  it("the same reminder's next one, tapped another day", async () => {
    const r = await open();
    await tap(HAIL_MARY);
    await settle(3000);
    await act(async () => router.navigate("/"));
    await settle();
    await tap(reminderResponse("abc", "Hail Mary", "/prayers/hail-mary", { date: 2 }));
    await settle(3000);
    atHailMary(r);
  });
});
