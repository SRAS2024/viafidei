/**
 * 1.5 round 6, lane r5-layout: a parish card box's pin settles at every width and text size (it
 * flipped for ever between beside and above its words when they were within half a point too
 * wide for the room beside it); the card's two boxes at one height where the maps words wrap
 * onto two lines (decided); the tablet rail's labels clear of its edges (German at 200 %).
 */
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { Dimensions, StyleSheet } from "react-native";

import type { ParishSummary } from "@/api/types";
import { boxSeen, linesSeen, type OneLine, settleOneLine } from "@/components/Boxes";
import { translate, type Locale } from "@/i18n";
import { ParishListCard, tallIs } from "@/screens/ParishListCard";
import { M3NavigationBar } from "@/shell/NavigationBar";
import { NAV_LABEL_SIDE } from "@/shell/NavItem";
import { M3NavigationRail, RAIL_WIDTH } from "@/shell/NavigationRail";
import { TABS } from "@/shell/tabs";
import { useSettings } from "@/store/settings";
import { space } from "@/theme/tokens";

jest.mock("expo-router", () => ({
  usePathname: () => "/",
  useSegments: () => [],
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn(), navigate: jest.fn() }),
  useFocusEffect: () => undefined,
  useNavigation: () => ({ isFocused: () => true, getParent: () => undefined }),
  useLocalSearchParams: () => ({}),
  useGlobalSearchParams: () => ({}),
}));
jest.mock("@/a11y", () => ({
  ...jest.requireActual("@/a11y"),
  useReduceMotion: () => true,
}));

const window0 = Dimensions.get("window");
const screen0 = Dimensions.get("screen");
const textSize = async (fontScale: number, width = 1280) => {
  const window = { width, height: 800, scale: 2, fontScale };
  await act(async () => Dimensions.set({ window, screen: window }));
};
afterEach(async () => {
  await cleanup();
  await act(async () => {
    Dimensions.set({ window: window0, screen: screen0 });
    useSettings.setState({ locale: "en", myParish: null });
  });
});

const flat = (id: string) =>
  StyleSheet.flatten(screen.getByTestId(id).props.style) as Record<string, unknown>;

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
const MAPS = "maps-search-aachener-dom-aachen";
const SET = "pin-parish-aachener-dom-aachen";
const layout = (width: number, height = 48) => ({
  nativeEvent: { layout: { x: 0, y: 0, width, height } },
});

/** A card `room` wide, its boxes stacked (or side by side) at their measured widths. */
async function card(locale: Locale, room: number, naturals: [number, number] = [room, 172]) {
  await act(async () => useSettings.setState({ locale, myParish: null }));
  await render(<ParishListCard p={PARISH} miles={false} fill />);
  await act(async () => {
    screen.getByTestId("parish-card-boxes").props.onLayout(layout(room));
    screen.getByTestId("parish-card-box-0").props.onLayout(layout(naturals[0]));
    screen.getByTestId("parish-card-box-1").props.onLayout(layout(naturals[1]));
  });
}

/** What the icon, the gap, the sides and the edges take of a box beside its words, as drawn. */
const besideAt = (fontScale: number) =>
  2 * 14 + 2 + Math.round(18 * Math.min(fontScale, 2)) + space.tight;
/** What the sides and the edges take of a box with its icon above its words. */
const UNDER = 2 * space.hair + 2;

/**
 * A device laying out the maps words, `one` wide on one line, in a box `box` wide: on one line
 * where the room allows (the device's own room is `skew` off the app's sum: its rounding), else on
 * two lines, a space (4) lost at the break. Each round, the words are laid out as the box is
 * drawn now (pin beside: a row; above: a column), as a device does after each change. Returns
 * the direction after each round.
 */
async function deviceRounds(one: number, box: number, fontScale: number, skew: number, n = 6) {
  const seen: string[] = [];
  await fireEvent(screen.getByTestId(MAPS), "layout", layout(box));
  for (let round = 0; round < n; round++) {
    const row = flat(MAPS).flexDirection === "row";
    const room = (row ? box - besideAt(fontScale) : box - UNDER) + skew;
    const words = screen.getByText(translate("en", "parishes.mapsSearch"));
    const lines =
      one <= room
        ? [{ text: "LOOK IT UP IN MAPS", width: one }]
        : [
            { text: "LOOK IT UP IN ", width: one - 40 - 4 },
            { text: "MAPS", width: 40 },
          ];
    await act(async () => {
      await fireEvent(words, "textLayout", {
        nativeEvent: { lines: lines.map((l, i) => ({ ...l, height: 18, x: 0, y: 18 * i })) },
      });
    });
    seen.push(String(flat(MAPS).flexDirection));
  }
  return seen;
}

describe("round 6, item 1: a box's pin settles beside or above its words", () => {
  it("the round 5 verifier's case: words 0.3 dp wider than the room beside the pin (295 dp box) settle with the pin above, on one line under it", async () => {
    await textSize(2);
    await card("en", 295, [294, 172]);
    const one = 295 - besideAt(2) + 0.3;
    const seen = await deviceRounds(one, 295, 2, 0);
    // Round 5 repair: column, row, column, row, ... for ever.
    expect(seen).toEqual(Array(6).fill("column"));
  });

  it.each([
    [1, 184],
    [1, 295],
    [1.3, 240],
    [2, 295],
    [2, 480],
  ])(
    "at text size %s, a %s dp box: settles within two rounds for words around the room beside the pin, and stays, also after the box grows and comes back",
    async (fontScale, box) => {
      await textSize(fontScale);
      const room = box - besideAt(fontScale);
      for (const off of [-1.2, -0.3, 0, 0.2, 0.3, 0.45, 0.8]) {
        for (const skew of [-0.4, 0, 0.4]) {
          await card("en", box, [box - 1, 172]);
          const one = room + off;
          const seen = await deviceRounds(one, box, fontScale, skew);
          const settled = seen.slice(2);
          expect(new Set(settled).size).toBe(1);
          // One line wherever it can be: beside the pin where the device fits it there, else under.
          const expected = one <= room + skew ? "row" : "column";
          expect(settled[0]).toBe(expected);
          // The box grows (beside, one line), then comes back: the same again, settled.
          expect((await deviceRounds(one, box + 200, fontScale, skew)).slice(2)).toEqual(
            Array(4).fill("row"),
          );
          expect((await deviceRounds(one, box, fontScale, skew)).slice(2)).toEqual(
            Array(4).fill(expected),
          );
          await cleanup();
        }
      }
    },
  );

  it("pure: the words' own width, once seen, stands for the estimate; the way back beside needs a point to spare", () => {
    const beside = 74;
    let s: OneLine = { key: "k", box: 295, exact: null, est: null, above: false };
    // Wrapped beside the pin: the estimate (169 + ...) is past the room (221): above.
    s = linesSeen(
      s,
      "k",
      [
        { width: 177.3, height: 18 },
        { width: 40, height: 18 },
      ],
      beside,
    );
    expect(s).toMatchObject({ above: true, exact: null });
    // On one line under it, 221.3: more than the room beside, so it stays above.
    s = linesSeen(s, "k", [{ width: 221.3, height: 18 }], beside);
    expect(s).toMatchObject({ above: true, exact: 221.3 });
    // Wrapped again (a late report) changes nothing: the one-line width stands.
    expect(
      linesSeen(
        s,
        "k",
        [
          { width: 177.3, height: 18 },
          { width: 40, height: 18 },
        ],
        beside,
      ),
    ).toMatchObject({ above: true, exact: 221.3 });
    // Within a point of fitting beside: stays above; a point and more: beside.
    expect(settleOneLine({ ...s, exact: 220.2 }, beside).above).toBe(true);
    expect(settleOneLine({ ...s, exact: 219.9 }, beside).above).toBe(false);
    // From beside, up only past the room and half a point.
    const b: OneLine = { key: "k", box: 295, exact: 221.4, est: null, above: false };
    expect(settleOneLine(b, beside).above).toBe(false);
    expect(settleOneLine({ ...b, exact: 221.6 }, beside).above).toBe(true);
    // A wider box: beside; narrow again (184): above, with no new lines; back at 295, beside
    // (221.3 is within half a point of the room there)...
    s = boxSeen(s, 400, beside);
    expect(s.above).toBe(false);
    expect(boxSeen(s, 184, beside).above).toBe(true);
    s = boxSeen(s, 295, beside);
    expect(s.above).toBe(false);
    // ...unless the device wraps them there (its room a pixel short): above, and it stays.
    s = linesSeen(
      s,
      "k",
      [
        { width: 177.3, height: 18 },
        { width: 40, height: 18 },
      ],
      beside,
    );
    expect(s.above).toBe(true);
    expect(linesSeen(s, "k", [{ width: 221.3, height: 18 }], beside).above).toBe(true);
    // Other words: afresh, beside, until they are seen.
    expect(linesSeen(s, "k2", [{ width: 100, height: 18 }], beside)).toMatchObject({
      key: "k2",
      exact: 100,
      est: null,
      above: false,
    });
  });
});

describe("round 6, item 2 (decided): the maps words on two lines where one is too narrow, both boxes one height", () => {
  it.each(["fr", "pl"] as const)(
    "%s at the 600 dp tablet's card (184 dp): the words wrap onto two centred lines under the pin, the words unchanged; Set as my parish drawn as tall",
    async (locale) => {
      await textSize(1, 600);
      await card(locale, 184, [184, 184]);
      expect(flat("parish-card-boxes")).toMatchObject({ flexDirection: "column" });
      const words = screen.getByText(translate(locale, "parishes.mapsSearch"));
      await fireEvent(screen.getByTestId(MAPS), "layout", layout(184, 54));
      // Beside the pin: two lines; under it: two lines still (fr 205 dp, pl 178, the room 174).
      await act(async () => {
        await fireEvent(words, "textLayout", {
          nativeEvent: {
            lines: [
              { text: "A ", width: 120, height: 18, x: 0, y: 0 },
              { text: "B", width: 81, height: 18, x: 0, y: 18 },
            ],
          },
        });
      });
      expect(flat(MAPS)).toMatchObject({ flexDirection: "column", paddingHorizontal: 4 });
      // Centred, free to wrap, the words as written.
      const drawn = screen.getByText(translate(locale, "parishes.mapsSearch"));
      expect(drawn.props.numberOfLines).toBeUndefined();
      expect(drawn.props.adjustsFontSizeToFit).toBeUndefined();
      expect(StyleSheet.flatten(drawn.props.style)).toMatchObject({ textAlign: "center" });
      // The pin above two lines: 80 tall. Set as my parish (48 on its own) is drawn as tall.
      await fireEvent(screen.getByTestId(MAPS), "layout", layout(184, 80));
      await fireEvent(screen.getByTestId(SET), "layout", layout(184, 54));
      expect(flat(SET).minHeight).toBe(80);
      // The tallest is drawn at its own height (held to no more than the least target).
      expect(flat(MAPS).minHeight).toBeLessThan(54);
      // Still one stop each, by the same names.
      expect(screen.getByTestId(MAPS).props.accessibilityLabel).toBe(
        translate(locale, "parishes.mapsSearchFor", { name: "Aachener Dom" }),
      );
    },
  );

  it("the tallest box gets shorter, or another grows past it: the heights follow, both ways", async () => {
    await textSize(1, 600);
    await card("en", 184, [184, 172]);
    await fireEvent(screen.getByTestId(MAPS), "layout", layout(184, 60));
    await fireEvent(screen.getByTestId(SET), "layout", layout(184, 48));
    expect(flat(SET).minHeight).toBe(60);
    // Drawn at 60 now (held to it): nothing changes.
    await fireEvent(screen.getByTestId(SET), "layout", layout(184, 60));
    expect(flat(SET).minHeight).toBe(60);
    // The maps box gets shorter (its pin back beside one line): the other follows it down.
    await fireEvent(screen.getByTestId(MAPS), "layout", layout(184, 48));
    expect(flat(SET).minHeight).toBe(48);
    // Set as my parish grows past it (its words on two lines): the maps box is drawn as tall.
    await fireEvent(screen.getByTestId(SET), "layout", layout(184, 54));
    expect(flat(MAPS).minHeight).toBe(54);
    expect(flat(SET).minHeight).toBeLessThan(54);
  });

  it("side by side on a wide card: one height too", async () => {
    await textSize(1, 1280);
    await card("en", 480, [212, 172]);
    expect(flat("parish-card-boxes")).toMatchObject({ flexDirection: "row" });
    await fireEvent(screen.getByTestId(MAPS), "layout", layout(236, 48));
    await fireEvent(screen.getByTestId(SET), "layout", layout(236, 54));
    expect(flat(MAPS).minHeight).toBe(54);
  });

  it("en, 184 dp: still one line under the pin (the 600 dp English case)", async () => {
    await textSize(1, 600);
    await card("en", 184, [184, 172]);
    await fireEvent(screen.getByTestId(MAPS), "layout", layout(184));
    const words = screen.getByText("Look it up in Maps");
    await act(async () => {
      await fireEvent(words, "textLayout", {
        nativeEvent: {
          lines: [
            { text: "LOOK IT UP IN ", width: 120, height: 18, x: 0, y: 0 },
            { text: "MAPS", width: 32, height: 18, x: 0, y: 18 },
          ],
        },
      });
    });
    await act(async () => {
      await fireEvent(screen.getByText("Look it up in Maps"), "textLayout", {
        nativeEvent: {
          lines: [{ text: "LOOK IT UP IN MAPS", width: 156, height: 18, x: 0, y: 0 }],
        },
      });
    });
    expect(flat(MAPS)).toMatchObject({ flexDirection: "column", paddingHorizontal: 4 });
  });

  it("pure: the tallest", () => {
    expect(tallIs(null, 0, 0)).toBeNull();
    expect(tallIs(null, 1, 48)).toEqual({ i: 1, h: 48 });
    expect(tallIs({ i: 1, h: 48 }, 0, 60)).toEqual({ i: 0, h: 60 });
    // Another box held to the tallest's height (or within half a point of it): no change.
    const t = { i: 0, h: 60 };
    expect(tallIs(t, 1, 60)).toBe(t);
    expect(tallIs(t, 1, 60.4)).toBe(t);
    // The tallest itself, smaller or larger: seen as it is.
    expect(tallIs(t, 0, 52)).toEqual({ i: 0, h: 52 });
    expect(tallIs(t, 0, 60.2)).toBe(t);
  });
});

describe("round 6, item 3: the tablet rail's labels keep clear of its edges", () => {
  const props = (locale: Locale) =>
    ({
      state: { index: 0, routes: TABS.map((tab) => ({ key: tab.name, name: tab.name })) },
      descriptors: Object.fromEntries(
        TABS.map((tab) => [tab.name, { options: { title: translate(locale, tab.title) } }]),
      ),
      emitter: { emit: () => ({ defaultPrevented: false }) },
      navigateToTab: jest.fn(),
      insets: { top: 0, right: 0, bottom: 24, left: 0 },
    }) as unknown as ComponentProps<typeof M3NavigationRail>;
  const pressFree = (el: { props: { style?: unknown } }) => {
    const style = el.props.style;
    return StyleSheet.flatten(
      (typeof style === "function"
        ? (style as (s: object) => object)({ pressed: false })
        : style) as object,
    ) as Record<string, unknown>;
  };

  it("German at 200 %: each rail item keeps its side padding, so 'Meine Pfarrei' (about 90 dp on one line at the rail's scale) takes a second line between its words", async () => {
    await textSize(2, 1280);
    await act(async () => useSettings.setState({ locale: "de" }));
    await render(<M3NavigationRail {...props("de")} />);
    for (const tab of within(screen.getByTestId("nav-rail")).getAllByRole("tab")) {
      expect(pressFree(tab)).toMatchObject({
        width: RAIL_WIDTH,
        paddingHorizontal: NAV_LABEL_SIDE,
      });
    }
    // The label is free to take a second line (never held to one, never shrunk to fit).
    const label = screen.getByText("Meine Pfarrei");
    expect(label.props.numberOfLines).toBeUndefined();
    expect(label.props.adjustsFontSizeToFit).toBeUndefined();
  });

  it("the phone's bar keeps the same side padding in each item", async () => {
    await textSize(2, 320);
    await render(
      <M3NavigationBar {...(props("de") as unknown as ComponentProps<typeof M3NavigationBar>)} />,
    );
    for (const tab of within(screen.getByTestId("nav-bar")).getAllByRole("tab")) {
      expect(pressFree(tab)).toMatchObject({ flex: 1, paddingHorizontal: NAV_LABEL_SIDE });
    }
  });
});
