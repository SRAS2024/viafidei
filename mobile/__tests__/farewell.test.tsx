/**
 * What the landing says when an account has just left this phone (1.4,
 * src/onboarding/farewell.ts): one line above Log in, there from the landing's first frame, and
 * said once by the screen reader after the landing has been named; gone once somebody signs in.
 */
import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";
import path from "node:path";
import { AccessibilityInfo, AppState } from "react-native";

import { translate, type MessageKey } from "@/i18n";
import { SUPPORTED_LOCALES } from "@/i18n/locales";
import { FAREWELL_SAID_AFTER_MS, setFarewell, useFarewell } from "@/onboarding/farewell";
import { useGate } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";

const EMMA = {
  id: "u1",
  email: "emma.dawson@example.com",
  firstName: "Emma",
  lastName: "Dawson",
  emailVerified: true,
};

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
      me: async () => null,
    }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

const APP = path.join(__dirname, "..", "app");
const LINES: MessageKey[] = [
  "account.signedOut",
  "account.everywhere.done",
  "account.everywhere.ended",
  "account.loginEnded",
  "account.deleted",
  "account.deletedLikely",
  "account.notDeleted",
];

/** Where the screen reader is put (by test id) and what is said, in order. */
let heard: string[] = [];
const settle = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const said = () => heard.filter((h) => h.startsWith("said:")).map((h) => h.slice(5));

/** The app's state as the system reports it, its listeners kept as the system keeps them. */
function appState() {
  const app = AppState as unknown as { currentState: unknown };
  const before = app.currentState;
  const listeners = new Set<(s: string) => void>();
  const spy = jest.spyOn(AppState, "addEventListener").mockImplementation(((
    type: string,
    fn: (s: string) => void,
  ) => {
    if (type === "change") listeners.add(fn);
    return { remove: () => listeners.delete(fn) };
  }) as never);
  return {
    set: (state: string) =>
      act(async () => {
        app.currentState = state;
        [...listeners].forEach((l) => l(state));
      }),
    undo: () => {
      spy.mockRestore();
      app.currentState = before;
    },
  };
}

async function openLanding(line: MessageKey | null) {
  await act(async () => {
    useAccount.setState({ user: null });
    setFarewell(line);
  });
  const r = await renderRouter(APP, { initialUrl: "/" });
  await waitFor(() => expect(r.getPathname()).toBe("/landing"));
  // Whole, its buttons working, from its first frame (a screen reader is running).
  expect(await screen.findByTestId("landing-login")).toBeTruthy();
  return r;
}

beforeEach(async () => {
  heard = [];
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
  // The preset's own mock (spyOn would hand it back and keep what is set here).
  (AccessibilityInfo.isScreenReaderEnabled as unknown as jest.Mock).mockResolvedValue(true);
  jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation((node, type) => {
    const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
    if (type === "focus" && id) heard.push(`focus:${id}`);
  });
  jest
    .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
    .mockImplementation((text) => void heard.push(`said:${text}`));
  await act(async () => {
    useSettings.setState({ locale: "en", onboardingDone: true });
    useGate.setState({ resolved: true, entered: false, tabsMounted: false });
  });
});
afterEach(async () => {
  jest.restoreAllMocks();
  (AccessibilityInfo.isScreenReaderEnabled as unknown as jest.Mock).mockResolvedValue(false);
  await act(async () => {
    setFarewell(null);
    useSettings.setState({ locale: null });
  });
});

describe("the landing's line", () => {
  it.each(LINES)(
    "%s: drawn above Log in, said once, after the landing has been named",
    async (key) => {
      await openLanding(key);
      const text = translate("en", key);
      expect(screen.getByTestId("landing-farewell").props.children).toBe(text);
      // In the order the screen reader meets them: the line, Log in, Create account.
      const ids = screen
        .getAllByTestId(/^landing-(farewell|login|create)$/)
        .map((n) => n.props.testID as string);
      expect(ids).toEqual(["landing-farewell", "landing-login", "landing-create"]);
      await settle(FAREWELL_SAID_AFTER_MS + 100);
      expect(heard).toEqual(["focus:landing-heading", `said:${text}`]);
      // Never again, however long the landing stays.
      await settle(20_000);
      expect(said()).toEqual([text]);
      expect(screen.getByTestId("landing-farewell")).toBeTruthy();
    },
  );

  it("is whole sentences in all 12 languages, and wraps (no line limit)", async () => {
    // The words as they are read: a space or a hyphen no line may end at looks like any other.
    const read = (s: string) => s.replace(/[\u00a0\u202f]/g, " ").replace(/\u2011/g, "-");
    await openLanding("account.everywhere.done");
    for (const locale of SUPPORTED_LOCALES) {
      await act(async () => useSettings.setState({ locale }));
      for (const key of LINES) {
        const text = translate(locale, key);
        expect(text).toMatch(/[.。]$/);
        if (locale !== "en") expect(text).not.toBe(translate("en", key));
        await act(async () => setFarewell(key));
        const line = screen.getByTestId("landing-farewell");
        expect(read(line.props.children as string)).toBe(read(text));
        expect(line.props.numberOfLines).toBeUndefined();
      }
    }
  });

  it("is not said again when the person comes back from Log in, and still stands there", async () => {
    const r = await openLanding("account.signedOut");
    await settle(FAREWELL_SAID_AFTER_MS + 100);
    expect(said()).toHaveLength(1);
    await fireEvent.press(screen.getByTestId("landing-login"));
    await waitFor(() => expect(r.getPathname()).toBe("/account/sign-in"));
    await act(async () => router.back());
    await waitFor(() => expect(r.getPathname()).toBe("/landing"));
    await settle(5000);
    expect(said()).toHaveLength(1);
    expect(screen.getByTestId("landing-farewell")).toBeTruthy();
  });

  it("text so large that the page scrolls passes under the clock, not through it", async () => {
    await openLanding(LINES[0]);
    const scroller = screen.getByTestId("landing-actions");
    const to = (y: number) =>
      fireEvent.scroll(scroller, { nativeEvent: { contentOffset: { x: 0, y } } });
    expect(screen.queryByTestId("landing-clock-ground")).toBeNull();
    await to(300);
    expect(screen.getByTestId("landing-clock-ground")).toBeTruthy();
    await to(0);
    expect(screen.queryByTestId("landing-clock-ground")).toBeNull();
  });

  it("goes when somebody signs in: it was about the login before", async () => {
    await openLanding("account.deleted");
    await act(async () => useAccount.getState().setUser(EMMA));
    expect(useFarewell.getState()).toEqual({ line: null, said: false });
    expect(screen.queryByTestId("landing-farewell", { includeHiddenElements: true })).toBeNull();
    await settle(5000);
    expect(said()).not.toContain(translate("en", "account.deleted"));
  });

  it("there is none at an ordinary launch signed out", async () => {
    await openLanding(null);
    await settle(5000);
    expect(screen.queryByTestId("landing-farewell")).toBeNull();
    expect(said()).toEqual([]);
  });

  it("a login that ended while the app was away is said when the person is back", async () => {
    const state = appState();
    try {
      await state.set("background");
      await openLanding("account.loginEnded");
      await settle(10_000);
      // Nobody is there to hear it; it is written all the same.
      expect(said()).toEqual([]);
      expect(screen.getByTestId("landing-farewell")).toBeTruthy();
      await state.set("active");
      await settle(FAREWELL_SAID_AFTER_MS + 100);
      expect(said()).toEqual([translate("en", "account.loginEnded")]);
      // Away and back again: once.
      await state.set("background");
      await state.set("active");
      await settle(10_000);
      expect(said()).toHaveLength(1);
    } finally {
      state.undo();
    }
  });
});
