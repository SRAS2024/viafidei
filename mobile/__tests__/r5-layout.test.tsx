/**
 * 1.5 round 5, lane r5-layout: the page scrolls to all of itself with the Android keyboard up
 * (tablet F4); a parish card's two boxes at one width, the maps words on one line where they can
 * be (tablet F11); the hush only while a screen reader is on (polish leftover 3); the time
 * chooser's part one stop (Pixel F-timestepper). The rest of the lane is in sacraments.test.tsx
 * ("round 5") and voice-dates.test.tsx.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Keyboard, Platform, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { hush, hushedNow } from "@/a11y/hush";
import type { ParishSummary } from "@/api/types";
import { TimeStepper } from "@/components/TimeStepper";
import { FormatBarHost } from "@/journal/FormatBar";
import { ParishListCard, sideBySide } from "@/screens/ParishListCard";
import { useSettings } from "@/store/settings";

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), navigate: jest.fn() };
jest.mock("expo-router", () => ({
  useSegments: () => [],
  usePathname: () => "/",
  useRouter: () => mockRouter,
  useFocusEffect: (effect: () => void | (() => void)) =>
    jest.requireActual("react").useEffect(effect, [effect]),
  useNavigation: () => ({ isFocused: () => true, getParent: () => undefined }),
  useLocalSearchParams: () => ({}),
  useGlobalSearchParams: () => ({}),
}));
jest.mock("@/account", () => ({ signIn: async () => ({ agreement: null }) }));

// eslint-disable-next-line import/first
import SignInScreen from "../app/account/sign-in";

const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
const flat = (id: string) =>
  StyleSheet.flatten(screen.getByTestId(id, { includeHiddenElements: true }).props.style);

/** The keyboard's listeners, as the app adds them (each page, the bar), by event. */
let keyboard: Record<string, ((e: unknown) => void)[]>;
beforeEach(() => {
  jest.useFakeTimers();
  keyboard = {};
  jest.spyOn(Keyboard, "addListener").mockImplementation(((
    name: string,
    fn: (e: unknown) => void,
  ) => {
    (keyboard[name] ??= []).push(fn);
    return { remove: () => void (keyboard[name] = (keyboard[name] ?? []).filter((f) => f !== fn)) };
  }) as never);
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});
const keyboardDoes = async (name: string, e: unknown) => {
  // Each listener as the system calls it, then what it changed drawn.
  for (const fn of [...(keyboard[name] ?? [])]) {
    await act(async () => fn(e));
  }
  await pass(1);
};

describe("tablet F4: Android, the keyboard up, the page ends at its top", () => {
  /** A tablet held sideways: 1280 x 800 dp, the taskbar 32 dp at the bottom. */
  async function openSignIn() {
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 1280, height: 800 },
          insets: { top: 24, left: 0, right: 0, bottom: 32 },
        }}
      >
        <SignInScreen />
      </SafeAreaProvider>,
    );
    await pass(1000);
    // Laid out the full height of the window, with no keyboard.
    await fireEvent(screen.getByTestId("screen-sign-in"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 1280, height: 800 } },
    });
  }

  it("Log in can be scrolled to: the page ends at the keyboard's top, the taskbar under it counted; and at the window's bottom again once it goes", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    await openSignIn();
    expect(flat("screen-sign-in").paddingBottom ?? 0).toBe(0);
    // React Native's keyboard height leaves out the taskbar under it.
    await keyboardDoes("keyboardDidShow", { endCoordinates: { height: 336, screenY: 432 } });
    expect(flat("screen-sign-in").paddingBottom).toBe(336 + 32);
    // Log in is still on the page, in the part that scrolls.
    expect(screen.getByTestId("sign-in-submit")).toBeTruthy();
    await keyboardDoes("keyboardDidHide", {});
    expect(flat("screen-sign-in").paddingBottom ?? 0).toBe(0);
  });

  it("where the window is made shorter for the keyboard, nothing is added", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    await openSignIn();
    await keyboardDoes("keyboardDidShow", { endCoordinates: { height: 336, screenY: 432 } });
    await fireEvent(screen.getByTestId("screen-sign-in"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 1280, height: 432 } },
    });
    expect(flat("screen-sign-in").paddingBottom ?? 0).toBe(0);
  });

  it("iOS insets its scroll views by itself: nothing is added", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    await openSignIn();
    await keyboardDoes("keyboardDidShow", { endCoordinates: { height: 336, screenY: 432 } });
    expect(flat("screen-sign-in").paddingBottom ?? 0).toBe(0);
  });
});

describe("tablet F11: a parish card's boxes", () => {
  const PARISH: ParishSummary = {
    id: "p-aachen",
    type: "parish",
    slug: "aachener-dom-aachen",
    title: "Aachener Dom",
    designationLabel: "Cathedral",
    place: "Aachen, Nordrhein-Westfalen",
    country: "Germany",
    url: "https://etviafidei.com/parishes/aachener-dom-aachen",
  } as ParishSummary;

  beforeEach(async () => {
    await act(async () => useSettings.setState({ locale: "en", myParish: null }));
  });

  async function card() {
    await render(<ParishListCard p={PARISH} miles={false} fill />);
  }
  const room = (width: number) =>
    fireEvent(screen.getByTestId("parish-card-boxes"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width, height: 100 } },
    });
  const natural = (i: number, width: number) =>
    fireEvent(screen.getByTestId(`parish-card-box-${i}`), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width, height: 48 } },
    });

  it("pure: side by side only where both fit at the widest one's width", () => {
    expect(sideBySide(440, [212, 172], 8)).toBe(true);
    expect(sideBySide(431, [212, 172], 8)).toBe(false);
    expect(sideBySide(184, [184, 172], 8)).toBe(false);
    expect(sideBySide(500, [212], 8)).toBe(false);
    expect(sideBySide(500, [212, 0], 8)).toBe(false);
  });

  it("the 600 dp tablet's card (184 dp): one under another, each the card's width; the maps words keep to one line, its pin above them", async () => {
    await card();
    await room(184);
    await natural(0, 184);
    await natural(1, 172);
    expect(flat("parish-card-boxes")).toMatchObject({ flexDirection: "column" });
    // Each box as wide as the card (no width of its own; the column stretches it).
    for (const i of [0, 1]) {
      const wrap = flat(`parish-card-box-${i}`) as Record<string, unknown> | undefined;
      expect(wrap?.flex).toBeUndefined();
      expect(wrap?.maxWidth).toBeUndefined();
    }
    const maps = screen.getByTestId("maps-search-aachener-dom-aachen");
    expect(flat("maps-search-aachener-dom-aachen")).toMatchObject({ flexDirection: "row" });
    // Its words came out on two lines beside the pin: the pin goes above them, the sides come in.
    const words = screen.getByText("Look it up in Maps");
    await act(async () => {
      await fireEvent(words, "textLayout", {
        nativeEvent: {
          lines: [
            { text: "LOOK IT UP IN ", width: 120, height: 18, x: 0, y: 0 },
            { text: "MAPS", width: 40, height: 18, x: 0, y: 18 },
          ],
        },
      });
    });
    expect(flat("maps-search-aachener-dom-aachen")).toMatchObject({
      flexDirection: "column",
      paddingHorizontal: 4,
    });
    // Still one stop, by the same name.
    expect(maps.props.accessibilityLabel).toBe("Look it up in Maps: Aachener Dom");
    expect(screen.getByTestId("pin-parish-aachener-dom-aachen")).toBeTruthy();
  });

  it("a wide card: side by side, each half the row", async () => {
    await card();
    await room(480);
    await natural(0, 212);
    await natural(1, 172);
    expect(flat("parish-card-boxes")).toMatchObject({ flexDirection: "row" });
    expect(flat("parish-card-box-0")).toMatchObject({ flex: 1 });
    expect(flat("parish-card-box-1")).toMatchObject({ flex: 1 });
  });

  it("measured again when the card's width changes", async () => {
    await card();
    await room(480);
    await natural(0, 212);
    await natural(1, 172);
    await room(300);
    expect(flat("parish-card-boxes")).toMatchObject({ flexWrap: "wrap" });
    await natural(0, 212);
    await natural(1, 172);
    expect(flat("parish-card-boxes")).toMatchObject({ flexDirection: "column" });
  });
});

describe("polish leftover 3: the hush, only while a screen reader is on", () => {
  it("Android with no screen reader: nothing is ever out of reach", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
    const end = hush(1000);
    expect(hushedNow()).toBe(false);
    end();
  });
});

describe("Pixel F-timestepper: each part of the time is one stop", () => {
  it("the part's drawn name is not a stop of its own for TalkBack", async () => {
    await act(async () => useSettings.setState({ locale: "en" }));
    await render(
      <TimeStepper label="Time" hour={12} minute={30} onChange={() => undefined} testID="ts" />,
    );
    for (const part of ["hour", "minute"] as const) {
      const stop = screen.getByTestId(`ts-${part}`);
      expect(stop.props.accessibilityRole).toBe("adjustable");
      const words = screen.getByText(part === "hour" ? "Hour" : "Minutes", {
        includeHiddenElements: true,
      });
      expect(words.props).toMatchObject({
        accessible: false,
        importantForAccessibility: "no",
        accessibilityElementsHidden: true,
      });
    }
  });
});

describe("tablet F4: the journal's page is lifted once", () => {
  it("inside the formatting bar's host, the page (a Screen) adds nothing of its own", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 1280, height: 800 },
          insets: { top: 24, left: 0, right: 0, bottom: 32 },
        }}
      >
        <FormatBarHost active onFormat={() => undefined}>
          <SignInScreen />
        </FormatBarHost>
      </SafeAreaProvider>,
    );
    await pass(1000);
    await fireEvent(screen.getByTestId("screen-sign-in"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 1280, height: 800 } },
    });
    await keyboardDoes("keyboardDidShow", { endCoordinates: { height: 336, screenY: 432 } });
    expect(
      StyleSheet.flatten(screen.getByTestId("journal-format-page").props.style).marginBottom,
    ).toBeGreaterThanOrEqual(368);
    expect(flat("screen-sign-in").paddingBottom ?? 0).toBe(0);
  });
});
