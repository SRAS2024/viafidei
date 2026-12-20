/**
 * 1.5 round 4, lane polish, round 3 (verify r4-polish r2): leaving a page with TalkBack on.
 * - Android hands the input focus to a view of its own choosing when the view holding it goes,
 *   and TalkBack said each view that took it ("Today's Scripture Readings" twice, the search
 *   field, then "Explore. Tab") before the new page's name: the input focus rests on a view of the
 *   app's own, first of all its views, which TalkBack never reaches (src/a11y/FocusRest.tsx).
 * - Set as my parish while the parish's details come: the page that had TalkBack's cursor has
 *   gone, and nothing of the app is in TalkBack's reach until the Parish tab's heading has come
 *   (src/a11y/hush.ts, naming.ts `cursorGone`), so it stands on nothing and says nothing until
 *   the page is named.
 * What the Parish tab says, and when, is in profile-parish.test.tsx.
 */
import * as Network from "expo-network";
import { act, screen } from "expo-router/testing-library";
import { createRef, type RefObject } from "react";
import { AccessibilityInfo, StyleSheet, type View } from "react-native";
import ts from "typescript";

import { createNaming, HEADING_WAIT_MAX_MS, type Naming, type ViewRef } from "@/a11y";
import { hush, hushedNow } from "@/a11y/hush";
import { CAME_DRAWN_MS } from "@/a11y/naming";
import { signedInForTests } from "@/onboarding/gate";
import { useSettings } from "@/store/settings";

import { heardAll, listen, onDevice, openAt, quiet } from "./support/app";
import { all, parse } from "./support/source";

/** No internet, and nothing of the website's on this phone. */
jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual<typeof import("@/api/errors")>("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async () => {
        throw new ApiError("offline", 0);
      },
      store: async () => undefined,
      keep: async () => undefined,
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

/** The preset's own mock: whether TalkBack (VoiceOver) is on, as the app asks it. */
const reader = AccessibilityInfo.isScreenReaderEnabled as unknown as jest.Mock;

beforeEach(async () => {
  jest.useFakeTimers();
  listen();
  jest
    .spyOn(Network, "getNetworkStateAsync")
    .mockResolvedValue({ isConnected: false, isInternetReachable: false } as never);
  await act(async () => {
    signedInForTests();
    useSettings.setState({ locale: "en", church: "roman", myParish: null });
  });
});
afterEach(() => {
  reader.mockResolvedValue(false);
  jest.restoreAllMocks();
});

type Drawn = { type: string; props: Record<string, unknown>; children: Drawn[] | string[] | null };
/** The drawn view whose own children hold `testID`, and where among them it is. */
function placeOf(testID: string): { parent: Drawn; index: number } | null {
  const look = (node: unknown): { parent: Drawn; index: number } | null => {
    if (!node || typeof node !== "object") return null;
    if (Array.isArray(node)) {
      for (const one of node) {
        const found = look(one);
        if (found) return found;
      }
      return null;
    }
    const drawn = node as Drawn;
    const children = (drawn.children ?? []) as unknown[];
    const index = children.findIndex((child) => (child as Drawn | null)?.props?.testID === testID);
    if (index >= 0) return { parent: drawn, index };
    return look(children);
  };
  return look(screen.toJSON());
}

describe("where Android's input focus rests with TalkBack on (FocusRest)", () => {
  it("Android with TalkBack on: the first of the app's views, one point nobody sees and TalkBack never reaches, takes the input focus", async () => {
    reader.mockResolvedValue(true);
    await onDevice({ os: "android", width: 411 }, async () => {
      await openAt("/");
      const rest = screen.getByTestId("focus-rest", { includeHiddenElements: true });
      // Made focusable, and focused as it is made (React Native's own way on Android).
      expect(rest.props.hasTVPreferredFocus).toBe(true);
      expect(rest.props.collapsable).toBe(false);
      // TalkBack is told nothing of it, never goes to it, and it takes no touch.
      expect(rest.props.importantForAccessibility).toBe("no-hide-descendants");
      expect(rest.props.pointerEvents).toBe("none");
      expect(StyleSheet.flatten(rest.props.style)).toMatchObject({
        position: "absolute",
        width: 1,
        height: 1,
        opacity: 0,
      });
      expect(screen.queryByTestId("focus-rest")).toBeNull();
      // First among the app's views, before everything a page draws (the tabs, their pages and
      // their bars are all in the view after it): Android gives the input focus to the first view
      // that takes it whenever it looks for one.
      const place = placeOf("focus-rest");
      expect(place?.index).toBe(0);
      const ids = ((place?.parent.children ?? []) as Drawn[]).map((c) => c?.props?.testID);
      expect(ids).toContain("app-in-reach");
      expect(screen.getAllByRole("tab").length).toBe(4);
    });
  });

  it("in the source: the first thing the app's root view draws (app/_layout.tsx), before every part that may draw a view", () => {
    const roots = all(parse("app/_layout.tsx"), ts.isJsxElement).filter((el) =>
      el.openingElement.attributes.properties.some(
        (p) => ts.isJsxSpreadAttribute(p) && p.expression.getText() === "magicTap",
      ),
    );
    expect(roots).toHaveLength(1);
    const drawn = roots[0]!.children.flatMap((c) =>
      ts.isJsxElement(c)
        ? [c.openingElement.tagName.getText()]
        : ts.isJsxSelfClosingElement(c)
          ? [c.tagName.getText()]
          : [],
    );
    expect(drawn[0]).toBe("FocusRest");
    expect(drawn.filter((tag) => tag === "FocusRest")).toHaveLength(1);
  });

  it.each([
    ["Android with TalkBack off", "android", false],
    ["iPhone with VoiceOver on", "ios", true],
  ] as const)("%s: not there", async (_, os, on) => {
    reader.mockResolvedValue(on);
    await onDevice({ os, width: 411 }, async () => {
      await openAt("/");
      expect(screen.queryByTestId("focus-rest", { includeHiddenElements: true })).toBeNull();
      expect(screen.getAllByRole("tab").length).toBe(4);
    });
  });
});

describe("out of TalkBack's reach for a moment (hush)", () => {
  it("Android: until each hold has ended, or its time is up; iPhone: never", async () => {
    // TalkBack on, as the app's root reads it (round 5: only while a screen reader is on).
    reader.mockResolvedValue(true);
    await onDevice({ os: "android", width: 411 }, async () => {
      await openAt("/");
      expect(hushedNow()).toBe(false);
      const first = hush(1000);
      const second = hush(400);
      expect(hushedNow()).toBe(true);
      first();
      expect(hushedNow()).toBe(true);
      jest.advanceTimersByTime(399);
      expect(hushedNow()).toBe(true);
      jest.advanceTimersByTime(1);
      expect(hushedNow()).toBe(false);
      // Ended twice, or by its time and by its end: nothing else is ended with it.
      const third = hush(1000);
      second();
      first();
      expect(hushedNow()).toBe(true);
      third();
      expect(hushedNow()).toBe(false);
    });
    await onDevice({ os: "ios", width: 411 }, async () => {
      const end = hush(1000);
      expect(hushedNow()).toBe(false);
      end();
    });
  });

  it("Android: the app's views are out of its reach while it lasts, and in reach again after", async () => {
    reader.mockResolvedValue(true);
    await onDevice({ os: "android", width: 411 }, async () => {
      await openAt("/");
      const app = () => screen.getByTestId("app-in-reach", { includeHiddenElements: true });
      expect(app().props.importantForAccessibility).toBe("auto");
      let end: () => void = () => undefined;
      await act(async () => {
        end = hush(5000);
      });
      expect(app().props.importantForAccessibility).toBe("no-hide-descendants");
      expect(screen.queryAllByRole("tab")).toEqual([]);
      await act(async () => end());
      expect(app().props.importantForAccessibility).toBe("auto");
      expect(screen.getAllByRole("tab").length).toBe(4);
      // Where Android's input focus rests is outside it, and never in TalkBack's reach anyway.
      expect(placeOf("focus-rest")?.parent.children).toContainEqual(
        expect.objectContaining({ props: expect.objectContaining({ testID: "app-in-reach" }) }),
      );
    });
  });

  describe("a page that came with the screen reader's cursor gone, waiting for its heading (naming.ts `cursorGone`)", () => {
    let pages: Naming[] = [];
    afterEach(() => {
      for (const page of pages) page.leave();
      pages = [];
    });
    const page = () => {
      const naming = createNaming();
      naming.title("Holy Name Cathedral");
      pages.push(naming);
      return naming;
    };
    const node = (testID: string): RefObject<ViewRef | null> => {
      const ref = createRef<View>() as RefObject<ViewRef | null>;
      ref.current = { props: { testID } } as never;
      return ref;
    };
    // TalkBack on, as the app's root reads it (round 5: the hush only while a screen reader is on).
    const android = (test: () => void) => {
      reader.mockResolvedValue(true);
      return onDevice({ os: "android", width: 411 }, async () => {
        await openAt("/");
        quiet();
        test();
      });
    };

    it("Android: out of reach from the moment it opens until its heading comes, and in reach before it is named", () =>
      android(() => {
        const p = page();
        const at = node("stand-in");
        p.open(null, at, 150, true, true);
        expect(hushedNow()).toBe(true);
        jest.advanceTimersByTime(600);
        expect([hushedNow(), heardAll()]).toEqual([true, []]);
        at.current = { props: { testID: "heading" } } as never;
        p.came(at);
        expect(hushedNow()).toBe(false);
        jest.advanceTimersByTime(CAME_DRAWN_MS);
        expect(heardAll()).toEqual(["focus:heading"]);
      }));

    it("Android: with nothing come, in reach again just before the stand-in is named; and once the page is left", () =>
      android(() => {
        const p = page();
        p.open(null, node("stand-in"), 150, true, true);
        jest.advanceTimersByTime(HEADING_WAIT_MAX_MS - CAME_DRAWN_MS - 1);
        expect(hushedNow()).toBe(true);
        jest.advanceTimersByTime(1);
        expect([hushedNow(), heardAll()]).toEqual([false, []]);
        jest.advanceTimersByTime(CAME_DRAWN_MS);
        expect(heardAll()).toEqual(["focus:stand-in"]);
        const left = page();
        left.open(null, node("stand-in"), 150, true, true);
        expect(hushedNow()).toBe(true);
        left.leave();
        expect(hushedNow()).toBe(false);
      }));

    it("Android: opened again while it waits, without having been left: one hold, ended as the heading comes", () =>
      android(() => {
        const p = page();
        const at = node("stand-in");
        p.open(null, at, 150, true, true);
        p.open(null, at, 150, true, true);
        expect(hushedNow()).toBe(true);
        p.came(at);
        expect(hushedNow()).toBe(false);
      }));

    it("Android: a place the page asks for meanwhile is in reach as it is asked for", () =>
      android(() => {
        const p = page();
        p.open(null, node("stand-in"), 150, true, true);
        p.focus(node("field"), 200);
        expect(hushedNow()).toBe(false);
        jest.advanceTimersByTime(200);
        expect(heardAll()).toEqual(["focus:field"]);
      }));

    it.each([
      ["a page that came the usual way", null, true, false],
      ["a page come back to (somewhere to go back to)", "pressed", true, true],
      ["a page whose heading is drawn as it comes", null, false, true],
    ] as const)("Android, %s: never out of reach", (_, back, coming, cursorGone) =>
      android(() => {
        const p = page();
        p.open(back ? node(back) : null, node("heading"), 150, coming, cursorGone);
        expect(hushedNow()).toBe(false);
        jest.advanceTimersByTime(2000);
        expect(hushedNow()).toBe(false);
      }),
    );

    it("iPhone: never out of reach (VoiceOver stands on nothing of its own meanwhile)", () =>
      onDevice({ os: "ios", width: 402 }, async () => {
        const p = page();
        p.open(null, node("stand-in"), 150, true, true);
        expect(hushedNow()).toBe(false);
      }));
  });
});
