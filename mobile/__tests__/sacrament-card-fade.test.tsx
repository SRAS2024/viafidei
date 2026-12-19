/**
 * The gold card of Saved › Sacraments (1.5) goes as it came: it fades out as it faded in, and
 * with Reduce Motion it does neither. React Native's own Modal stands in here, as iOS has it: a
 * window that is closing keeps drawing what it is given until its fade has ended (onDismiss).
 * The card was taken out of it at once, so the card and its dimming vanished while an empty
 * window faded (review finding card-close-no-fade). The other tests use the testing library's
 * Modal, which is gone as soon as it is hidden.
 */
import { router } from "expo-router";
import { act, fireEvent, screen, within } from "expo-router/testing-library";
import { AccessibilityInfo, Platform, StyleSheet } from "react-native";

import { resetAgreementPrompt } from "@/account/agreementPrompt";
import { resetMilestonesForTests } from "@/milestones/actions";
import { signedInForTests } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { useFavorites } from "@/store/favorites";
import { forgetMilestones } from "@/store/milestones";
import { useSettings } from "@/store/settings";
import { resetSync, startAccountSync } from "@/sync/account";
import { MilestonesServer } from "./milestonesServer";
import { heardAll, landedOn, listen, openAt, press, quiet, settle } from "./support/app";

jest.mock("react-native/Libraries/Modal/Modal", () =>
  jest.requireActual("react-native/Libraries/Modal/Modal"),
);
jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
let mockServer: MilestonesServer;
/** The website's sacrament pages. */
const mockPages = new Map<string, unknown>();
jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual("@/api/errors");
  const base = jest.requireActual("./milestonesServer").apiOf(() => mockServer);
  return {
    ...base,
    getApiClient: () => ({
      ...base.getApiClient(),
      cached: async () => null,
      get: async (p: string) => {
        const page = mockPages.get(p);
        if (!page) throw new ApiError("not_found", 404);
        return { data: page, source: "network", stale: false };
      },
      keep: async () => undefined,
    }),
  };
});

jest.setTimeout(60_000);

const TEACHES = (title: string) => `${title} is a sacrament of the Church.`;
const page = (slug: string, title: string) => ({
  id: `c-${slug}`,
  type: "sacrament",
  slug,
  title,
  url: `https://etviafidei.com/sacraments/${slug}`,
  language: { requested: "en", shown: "en", machineTranslated: false },
  body: {
    sections: [
      {
        id: "theologicalOverview",
        heading: "What the Church teaches",
        headingLang: "en",
        lang: "en",
        content: { kind: "blocks", blocks: [{ kind: "text", text: TEACHES(title) }] },
      },
    ],
  },
});

let stopSync: () => void;
beforeEach(async () => {
  mockServer = new MilestonesServer();
  mockPages.clear();
  mockPages.set("/items/sacrament/baptism", page("baptism", "Baptism"));
  mockPages.set("/items/sacrament/confirmation", page("confirmation", "Confirmation"));
  resetAgreementPrompt();
  resetMilestonesForTests();
  listen();
  await act(async () => {
    useSettings.setState({ locale: null, appearance: "light", church: "roman" });
    signedInForTests();
    useAccount.setState({ previous: null });
    forgetMilestones();
    useFavorites.setState({ items: [] });
    resetSync();
    stopSync = startAccountSync();
  });
});
afterEach(async () => {
  stopSync();
  await act(async () => {
    forgetMilestones();
    useAccount.setState({ user: null, previous: null, agreementRequired: false });
  });
  jest.restoreAllMocks();
});

/** Saved › Sacraments, as its card on Saved opens it. */
async function openSaved() {
  await openAt("/my-content");
  await act(async () => router.push("/saved/sacraments"));
  await settle();
  quiet();
}
const ALL = { includeHiddenElements: true } as const;
const theWindow = () => screen.queryByTestId("sacrament-card-window", ALL);
const theCard = () => screen.queryByTestId("sacrament-card", ALL);
/** The phone's fade has ended: the window says so (iOS's onDismiss). */
const fadeEnds = () =>
  act(async () => {
    (theWindow()!.props.onDismiss as () => void)();
  });
/** A little of the fade (iOS's is about a third of a second). */
const partOfTheFade = () => act(async () => jest.advanceTimersByTimeAsync(100));

describe("the gold card goes as it came", () => {
  it("without Reduce Motion it fades out with the card in it, and the screen reader is back on the medallion", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    await openSaved();
    await press("sacrament-tile-baptism");
    await settle();
    expect(theWindow()!.props).toMatchObject({ visible: true, animationType: "fade" });

    await press("sacrament-card-close");
    await partOfTheFade();
    // Closing, and fading: the card, its teaching and its dimming are what fades.
    expect(theWindow()!.props).toMatchObject({ visible: false, animationType: "fade" });
    const card = theCard();
    expect(card).not.toBeNull();
    expect(within(card!).getByText(TEACHES("Baptism"), ALL)).toBeTruthy();
    expect(screen.getByTestId("sacrament-card-outside", ALL)).toBeTruthy();

    await fadeEnds();
    expect(theWindow()).toBeNull();
    expect(theCard()).toBeNull();
    await settle();
    expect(landedOn()).toBe("sacrament-tile-baptism");
  });

  it("each way out fades it the same: a tap outside, the screen reader's escape, Android's Back", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    await openSaved();
    const ways: [string, () => void][] = [
      // Not for the screen reader (it has Close and its escape): the eye's and the finger's.
      ["outside", () => fireEvent.press(screen.getByTestId("sacrament-card-outside", ALL))],
      [
        "escape",
        () =>
          (screen.getByTestId("sacrament-card", ALL).props.onAccessibilityEscape as () => void)(),
      ],
      ["back", () => (theWindow()!.props.onRequestClose as () => void)()],
    ];
    for (const [way, close] of ways) {
      await press("sacrament-tile-baptism");
      await settle();
      await act(async () => close());
      await partOfTheFade();
      expect([way, theWindow()?.props.visible, theCard() !== null]).toEqual([way, false, true]);
      await fadeEnds();
      expect([way, theCard()]).toEqual([way, null]);
      await settle();
      expect([way, landedOn()]).toEqual([way, "sacrament-tile-baptism"]);
    }
  });

  it("with Reduce Motion it neither fades in nor fades out", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
    mockServer.add("sacrament", "baptism", "Baptism");
    await openSaved();
    await press("sacrament-tile-baptism");
    await settle();
    expect(theWindow()!.props).toMatchObject({ visible: true, animationType: "none" });
    await press("sacrament-card-close");
    // Closed at once: iOS takes the window away without a fade.
    expect(theWindow()!.props).toMatchObject({ visible: false, animationType: "none" });
    await fadeEnds();
    expect(theCard()).toBeNull();
    await settle();
    expect(landedOn()).toBe("sacrament-tile-baptism");
  });

  it("opened again before its fade has ended, it is a new card too: the screen reader starts on its name, not on the medallion behind it", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    mockServer.add("sacrament", "confirmation", "Confirmation");
    await openSaved();
    await press("sacrament-tile-baptism");
    await settle();
    expect(landedOn()).toBe("sacrament-card-heading");
    for (const [tile, title] of [
      ["baptism", "Baptism"],
      ["confirmation", "Confirmation"],
    ] as const) {
      await press("sacrament-card-close");
      await partOfTheFade();
      // The window is still fading (no onDismiss yet), and the screen reader is not yet back on
      // the medallion (iOS: 650 ms after the close).
      expect([tile, theWindow()?.props.visible, theCard() !== null]).toEqual([tile, false, true]);
      quiet();
      await press(`sacrament-tile-${tile}`);
      await settle();
      expect([tile, theWindow()?.props.visible]).toEqual([tile, true]);
      // Its heading is its name, and the screen reader is put there once, and nowhere else.
      expect(screen.getByTestId("sacrament-card-heading", ALL).props.accessibilityLabel).toBe(
        title,
      );
      expect([tile, heardAll().filter((h) => h.startsWith("focus:"))]).toEqual([
        tile,
        ["focus:sacrament-card-heading"],
      ]);
      expect(within(theCard()!).getByText(TEACHES(title), ALL)).toBeTruthy();
      expect(within(theCard()!).queryAllByText(/is a sacrament of the Church/, ALL)).toHaveLength(
        1,
      );
    }
    // The phone says only now that a close's fade has ended, the card open again: it stays.
    await fadeEnds();
    expect([theWindow()?.props.visible, theCard() !== null]).toEqual([true, true]);
    // Closed for good: back on the medallion that opened it last.
    await press("sacrament-card-close");
    await settle();
    expect(landedOn()).toBe("sacrament-tile-confirmation");
  });

  it("opened again once it has gone, it is a new card: the screen reader starts on its name", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    mockServer.add("sacrament", "confirmation", "Confirmation");
    await openSaved();
    for (const [tile, title] of [
      ["baptism", "Baptism"],
      ["baptism", "Baptism"],
      ["confirmation", "Confirmation"],
    ] as const) {
      await press(`sacrament-tile-${tile}`);
      await settle();
      expect([tile, landedOn()]).toEqual([tile, "sacrament-card-heading"]);
      expect(within(theCard()!).getByText(TEACHES(title), ALL)).toBeTruthy();
      expect(within(theCard()!).queryAllByText(/is a sacrament of the Church/, ALL)).toHaveLength(
        1,
      );
      await press("sacrament-card-close");
      await partOfTheFade();
      await fadeEnds();
      await settle();
    }
  });
});

/**
 * r4 sac (Pixel F1): with TalkBack the card said the whole teaching as its window's title, then
 * "Close. Button", and never the sacrament's name. Now the window's first text is the name (never
 * drawn), which TalkBack says as the window's title; then it starts on the X by itself.
 *
 * Round 2: the app no longer moves TalkBack to the heading once the window is shown (600 ms): at
 * faster speech that move cut TalkBack's own "Close" off ("Baptism. Close— Baptism, Heading" at
 * three times the speed), and the name was said twice. TalkBack 15 starts on a window's first
 * control however the window is laid out (heard on the Pixel). And a Back key, which does not stop
 * TalkBack as a touch does, now tells TalkBack the X has the focus before the card goes: TalkBack
 * says "Close", which stops what it was reading (it read the description on for some 20 s). These
 * fail on ee7370ba (and on 230c3158).
 */
describe("Android: TalkBack meets the name first, and Back stops what it was reading", () => {
  const setOs = (value: string) =>
    Object.defineProperty(Platform, "OS", { value, configurable: true });
  const was = Platform.OS;
  afterEach(() => setOs(was));
  const moves = () => heardAll().filter((h) => h.startsWith("focus:"));
  /** The card's window is shown (React Native's Modal, once the phone has shown it). */
  const shown = () =>
    act(async () => {
      (theWindow()!.props.onShow as (() => void) | undefined)?.();
    });
  /** Android's Back (or Escape) key, or TalkBack's Back gesture: the Modal's onRequestClose. */
  const back = () =>
    act(async () => {
      (theWindow()!.props.onRequestClose as () => void)();
    });
  /** Whether the card was still there each time the screen reader was moved. */
  const cardAtEachMove = () => {
    const at: boolean[] = [];
    const spy = AccessibilityInfo.sendAccessibilityEvent as unknown as jest.Mock;
    const heard = spy.getMockImplementation() as (n: unknown, t: string) => void;
    spy.mockImplementation((node: unknown, type: string) => {
      if (type === "focus") at.push(theCard() !== null);
      heard(node, type);
    });
    return at;
  };

  it("the window's first text is the name, not drawn; nothing is moved as the card opens, at any time after its window is shown", async () => {
    setOs("android");
    mockServer.add("sacrament", "baptism", "Baptism");
    await openSaved();
    await press("sacrament-tile-baptism");
    await settle();
    const card = theCard()!;
    const texts = within(card).getAllByText(/./, ALL);
    expect(texts[0]!.props.testID).toBe("sacrament-card-title");
    expect(texts[0]!.props.children).toBe("Baptism");
    expect(StyleSheet.flatten(texts[0]!.props.style)).toMatchObject({ opacity: 0 });
    expect(texts[0]!.props.accessible).toBe(false);
    // TalkBack starts on the X, the window's first control, after the name: nothing races it.
    await shown();
    for (const ms of [120, 600, 900, 1200, 3000]) {
      await act(async () => jest.advanceTimersByTimeAsync(ms));
      expect([ms, moves()]).toEqual([ms, []]);
    }
    // The X comes first in the swipe order, then the heading: TalkBack's start, then the name.
    const stops = within(card)
      .getAllByLabelText(/./, ALL)
      .filter((n) => n.props.accessible !== false)
      .map((n) => n.props.testID as string | undefined);
    expect(stops).toEqual(["sacrament-card-close", "sacrament-card-heading"]);
  });

  it("Back tells TalkBack the X has the focus while the card is still there (it says Close, which stops what it was reading), and nothing more", async () => {
    setOs("android");
    mockServer.add("sacrament", "baptism", "Baptism");
    await openSaved();
    await press("sacrament-tile-baptism");
    await settle();
    await shown();
    await settle(3000);
    const at = cardAtEachMove();
    await back();
    expect(theCard()).toBeNull();
    expect(moves()).toEqual(["focus:sacrament-card-close"]);
    expect(at).toEqual([true]);
    // Then back on the medallion once the window has gone, once (1.5 round 5, tablet F3: TalkBack's
    // own return found nothing 2 times in 4; while the window goes the app is out of TalkBack's
    // reach, so it is not named twice either: r5-layout / sacraments.test.tsx "round 5").
    await settle(3000);
    expect(moves()).toEqual(["focus:sacrament-card-close", "focus:sacrament-tile-baptism"]);
    // Opened again: the same, each time.
    quiet();
    await press("sacrament-tile-baptism");
    await settle();
    await shown();
    await settle(1000);
    expect(moves()).toEqual([]);
    await back();
    await settle(3000);
    expect(moves()).toEqual(["focus:sacrament-card-close", "focus:sacrament-tile-baptism"]);
  });

  it("the X, a tap outside and the screen reader's escape: back on the medallion, once (a touch stops TalkBack by itself)", async () => {
    setOs("android");
    mockServer.add("sacrament", "baptism", "Baptism");
    await openSaved();
    const ways: [string, () => void][] = [
      ["x", () => fireEvent.press(screen.getByTestId("sacrament-card-close", ALL))],
      ["outside", () => fireEvent.press(screen.getByTestId("sacrament-card-outside", ALL))],
      [
        "escape",
        () =>
          (screen.getByTestId("sacrament-card", ALL).props.onAccessibilityEscape as () => void)(),
      ],
    ];
    for (const [way, close] of ways) {
      quiet();
      await press("sacrament-tile-baptism");
      await settle();
      await shown();
      await settle(1000);
      await act(async () => close());
      await settle(3000);
      expect([way, theCard(), moves()]).toEqual([way, null, ["focus:sacrament-tile-baptism"]]);
    }
  });

  it("iOS: VoiceOver still starts on the heading as the card is drawn (120 ms), and is back on the medallion after Back; the name is the window's first text there too", async () => {
    setOs("ios");
    mockServer.add("sacrament", "baptism", "Baptism");
    await openSaved();
    await press("sacrament-tile-baptism");
    await act(async () => jest.advanceTimersByTimeAsync(130));
    expect(moves()).toEqual(["focus:sacrament-card-heading"]);
    await shown();
    await settle(2000);
    expect(moves()).toEqual(["focus:sacrament-card-heading"]);
    const texts = within(theCard()!).getAllByText(/./, ALL);
    expect(texts[0]!.props.testID).toBe("sacrament-card-title");
    await back();
    await settle(2000);
    expect(moves()).toEqual(["focus:sacrament-card-heading", "focus:sacrament-tile-baptism"]);
  });
});
