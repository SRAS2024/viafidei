/**
 * 1.5 round 5, lane r5-layout: the page scrolls to all of itself with the Android keyboard up
 * (tablet F4); a parish card's two boxes at one width, the maps words on one line where they can
 * be (tablet F11); the hush only while a screen reader is on (polish leftover 3); the time
 * chooser's part one stop (Pixel F-timestepper). The rest of the lane is in sacraments.test.tsx
 * ("round 5") and voice-dates.test.tsx.
 */
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react-native";
import { useLayoutEffect, useRef } from "react";
import { AccessibilityInfo, Keyboard, Platform, StyleSheet, View } from "react-native";
import { SafeAreaInsetsContext, SafeAreaProvider } from "react-native-safe-area-context";

import type { ViewRef } from "@/a11y";
import { hush, hushedNow, useHushed } from "@/a11y/hush";
import type { ParishSummary } from "@/api/types";
import { oneLineWidth } from "@/components/Boxes";
import { bandOf, bandPadding } from "@/components/pageBand";
import { Screen } from "@/components/Screen";
import { Sheet } from "@/components/Sheet";
import { TimeStepper } from "@/components/TimeStepper";
import { FormatBarHost } from "@/journal/FormatBar";
import {
  boxIs,
  heldToRoom,
  type Measure,
  ParishListCard,
  roomIs,
  sideBySide,
} from "@/screens/ParishListCard";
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
// eslint-disable-next-line import/first
import { onDevice } from "./support/app";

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
  const layoutOf = (width: number) => ({
    nativeEvent: { layout: { x: 0, y: 0, width, height: 48 } },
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
    await fireEvent(maps, "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 184, height: 48 } },
    });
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

  it("round 5 repair: the pin goes back beside the words when the box grows (the window's width came before the card's)", async () => {
    await card();
    await room(184);
    await natural(0, 184);
    await natural(1, 172);
    const id = "maps-search-aachener-dom-aachen";
    const boxIsWide = (width: number) =>
      fireEvent(screen.getByTestId(id), "layout", {
        nativeEvent: { layout: { x: 0, y: 0, width, height: 48 } },
      });
    const laidOut = (lines: { text: string; width: number }[]) =>
      act(async () => {
        await fireEvent(screen.getByText("Look it up in Maps"), "textLayout", {
          nativeEvent: { lines: lines.map((l, i) => ({ ...l, height: 18, x: 0, y: 18 * i })) },
        });
      });
    // 184 wide, beside the pin: two lines; the pin goes above.
    await boxIsWide(184);
    await laidOut([
      { text: "LOOK IT UP IN ", width: 120 },
      { text: "MAPS", width: 40 },
    ]);
    expect(flat(id)).toMatchObject({ flexDirection: "column", paddingHorizontal: 4 });
    // On one line under the pin (156 wide).
    await laidOut([{ text: "LOOK IT UP IN MAPS", width: 156 }]);
    expect(flat(id)).toMatchObject({ flexDirection: "column" });
    // The card, then the box, grow (the tablet turned back): room beside the pin again.
    await room(295);
    await boxIsWide(295);
    expect(flat(id)).toMatchObject({ flexDirection: "row", paddingHorizontal: 14 });
    // Narrow again: above again, with no new lines needed.
    await boxIsWide(184);
    expect(flat(id)).toMatchObject({ flexDirection: "column" });
  });

  it("round 5 repair, pure: the words' width on one line, from their lines", () => {
    expect(oneLineWidth([])).toBeNull();
    expect(oneLineWidth([{ width: 156, height: 18 }])).toBe(156);
    // Two lines: both widths and a space's room (half a line's height) for the break.
    expect(
      oneLineWidth([
        { width: 120, height: 18 },
        { width: 40, height: 18 },
      ]),
    ).toBe(169);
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

  it("the card's width changes: decided again from the widths it has, nothing measured again", async () => {
    await card();
    await room(480);
    await natural(0, 212);
    await natural(1, 172);
    // Narrower: one under another at once (the boxes' frames, stretched, say nothing new).
    await room(300);
    expect(flat("parish-card-boxes")).toMatchObject({ flexDirection: "column" });
    // Wide again: side by side again, with no new measure either.
    await room(480);
    expect(flat("parish-card-boxes")).toMatchObject({ flexDirection: "row" });
  });

  it.each(["the card first", "the boxes first"] as const)(
    "round 5 repair: the card's width and both boxes' in one layout pass (as on a device), %s: one width, one under another",
    async (order) => {
      await card();
      // One native layout pass: every onLayout of it is told before React draws again.
      await act(async () => {
        const width = () => screen.getByTestId("parish-card-boxes").props.onLayout(layoutOf(295));
        if (order === "the card first") width();
        screen.getByTestId("parish-card-box-0").props.onLayout(layoutOf(212));
        screen.getByTestId("parish-card-box-1").props.onLayout(layoutOf(172));
        if (order === "the boxes first") width();
      });
      // Nothing lays out again (the boxes' frames did not change), as on the device.
      expect(flat("parish-card-boxes")).toMatchObject({ flexDirection: "column" });
      expect(flat("parish-card-boxes").flexWrap).toBeUndefined();
    },
  );

  it("round 5 repair: a box held to a narrow card is measured again when the card grows, each box a point narrower than the card meanwhile (so its frame changes, and its onLayout comes)", async () => {
    await card();
    await room(184);
    // The maps box was held to the card's width (its words wrapped).
    await natural(0, 184);
    await natural(1, 172);
    expect(flat("parish-card-boxes")).toMatchObject({ flexDirection: "column" });
    await room(480);
    expect(flat("parish-card-boxes")).toMatchObject({ flexWrap: "wrap" });
    expect(flat("parish-card-box-0")).toMatchObject({ maxWidth: 479 });
    expect(flat("parish-card-box-1")).toMatchObject({ maxWidth: 479 });
    await natural(0, 212);
    await natural(1, 172);
    expect(flat("parish-card-boxes")).toMatchObject({ flexDirection: "row" });
  });

  it("round 5 repair, pure: widths outlast the card's width; measured again only where one was held to a narrower card", () => {
    const fresh: Measure = { room: 0, key: "k", widths: [], measuredIn: 0 };
    // Boxes told first in a pass, then the card.
    let m = boxIs(boxIs(fresh, "k", 0, 212, 2), "k", 1, 172, 2);
    expect(m.measuredIn).toBe(0);
    m = roomIs(m, 295, 2);
    expect(m).toEqual({ room: 295, key: "k", widths: [212, 172], measuredIn: 295 });
    // Narrower, then wider again: kept.
    expect(roomIs(m, 200, 2).widths).toEqual([212, 172]);
    expect(roomIs(m, 600, 2).widths).toEqual([212, 172]);
    // One held to the card's width, then a wider card: measured again.
    const held = roomIs(
      boxIs(boxIs(roomIs(fresh, 184, 2), "k", 0, 184, 2), "k", 1, 172, 2),
      480,
      2,
    );
    expect(held.widths).toEqual([]);
    expect(held.room).toBe(480);
    // Another text size or other words: measured afresh.
    expect(boxIs(m, "k2", 0, 230, 2).widths).toEqual([230]);
    expect(heldToRoom(183, 184)).toBe(true);
    expect(heldToRoom(172, 184)).toBe(false);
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

  /** The system's screenReaderChanged, as the app's root listens to it (useHushed). */
  async function listening(onAtStart: boolean) {
    jest.replaceProperty(Platform, "OS", "android");
    let changed: ((on: boolean) => void) | null = null;
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(onAtStart);
    jest.spyOn(AccessibilityInfo, "addEventListener").mockImplementation(((
      name: string,
      fn: (on: boolean) => void,
    ) => {
      if (name === "screenReaderChanged") changed = fn;
      return { remove: () => undefined };
    }) as never);
    const root = await renderHook(() => useHushed());
    await act(async () => undefined);
    return {
      root,
      readerTurned: async (on: boolean) => {
        expect(changed).not.toBeNull();
        await act(async () => changed!(on));
      },
    };
  }

  it("round 5 repair: TalkBack turned on after the app started: the next sheet's close hushes it", async () => {
    const { root, readerTurned } = await listening(false);
    hush(1000);
    expect(hushedNow()).toBe(false);
    await readerTurned(true);
    let end: () => void = () => undefined;
    await act(async () => {
      end = hush(1000);
    });
    expect(hushedNow()).toBe(true);
    // The app's root draws out of reach.
    expect(root.result.current).toBe(true);
    await act(async () => end());
    expect(root.result.current).toBe(false);
    root.unmount();
  });

  it("round 5 repair: TalkBack turned off in the middle of a hush: in reach again at once, the app's root told", async () => {
    const { root, readerTurned } = await listening(true);
    let end: () => void = () => undefined;
    await act(async () => {
      end = hush(1000);
    });
    expect(root.result.current).toBe(true);
    await readerTurned(false);
    expect(hushedNow()).toBe(false);
    expect(root.result.current).toBe(false);
    // And no new hush while it is off.
    hush(1000);
    expect(hushedNow()).toBe(false);
    end();
    root.unmount();
  });

  it("round 5 repair: the app is out of reach in the very commit that closes a sheet (before its window is drawn gone), not after", async () => {
    const { root } = await listening(true);
    const seen: { open: boolean; hushed: boolean }[] = [];
    /** Drawn after the sheet: its layout effects run after the sheet's in the same commit. */
    function After({ open }: { open: boolean }) {
      useLayoutEffect(() => {
        seen.push({ open, hushed: hushedNow() });
      }, [open]);
      return null;
    }
    function Page({ open }: { open: boolean }) {
      const opener = useRef<ViewRef>(null);
      return (
        <>
          <View ref={opener} accessible testID="opener" />
          <Sheet visible={open} title="Holy Orders" onClose={() => undefined} opener={opener}>
            <View />
          </Sheet>
          <After open={open} />
        </>
      );
    }
    await act(async () => useSettings.setState({ locale: "en" }));
    const metrics = {
      frame: { x: 0, y: 0, width: 411, height: 914 },
      insets: { top: 24, left: 0, right: 0, bottom: 24 },
    };
    const page = await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <Page open />
      </SafeAreaProvider>,
    );
    await page.rerender(
      <SafeAreaProvider initialMetrics={metrics}>
        <Page open={false} />
      </SafeAreaProvider>,
    );
    expect(seen.at(-1)).toEqual({ open: false, hushed: true });
    await pass(2000);
    expect(hushedNow()).toBe(false);
    root.unmount();
  });
});

describe("iPad F4: beside the iPad's sidebar (the page's left inset), a sheet centres on the page", () => {
  it("pure: the sidebar is taken from the page's band, and the band's padding is the sidebar", () => {
    const band = bandOf({ x: 0, width: 1376 }, { left: 280, right: 0 });
    expect(band).toEqual({ left: 280, width: 1096 });
    expect(bandPadding(band, 1376)).toEqual({ paddingLeft: 280, paddingRight: 0 });
    // The Android rail stands beside the page: the page's frame starts after it.
    expect(bandPadding(bandOf({ x: 96, width: 1184 }, { left: 0, right: 0 }), 1280)).toEqual({
      paddingLeft: 96,
      paddingRight: 0,
    });
    // A phone held sideways, cut out on both sides: even.
    expect(bandPadding(bandOf({ x: 0, width: 932 }, { left: 59, right: 59 }), 932)).toEqual({
      paddingLeft: 59,
      paddingRight: 59,
    });
    expect(bandPadding(null, 1376)).toEqual({ paddingLeft: 0, paddingRight: 0 });
  });

  it("a page under the sidebar: its sheet's room is padded by the sidebar's width", async () => {
    const { measureInWindow } = View.prototype as unknown as { measureInWindow: jest.Mock };
    measureInWindow.mockImplementation(function (
      this: { props?: { testID?: string } },
      done: (x: number, y: number, w: number, h: number) => void,
    ) {
      // The page's frame is the whole window; the sidebar covers its left 280 pt.
      if (this.props?.testID === "screen-band") done(0, 0, 1376, 1032);
    });
    try {
      await act(async () => useSettings.setState({ locale: "en" }));
      await onDevice({ os: "ios", width: 1376, height: 1032 }, async () => {
        const page = (open: boolean) => (
          <SafeAreaInsetsContext.Provider value={{ top: 24, left: 280, right: 0, bottom: 20 }}>
            <Screen title="Holy Orders" header="stack" testID="screen-band">
              <Sheet
                visible={open}
                title="Holy Orders"
                onClose={() => undefined}
                testID="band-sheet"
              >
                <View />
              </Sheet>
            </Screen>
          </SafeAreaInsetsContext.Provider>
        );
        // The page first, then the sheet opened over it.
        const shown = await render(page(false));
        await pass(1000);
        await shown.rerender(page(true));
        await pass(100);
        expect(flat("band-sheet-room")).toMatchObject({ paddingLeft: 280, paddingRight: 0 });
      });
    } finally {
      measureInWindow.mockReset();
    }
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
