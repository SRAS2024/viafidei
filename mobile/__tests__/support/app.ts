/**
 * For the tests that go through the whole app as a member does: what the screen reader says and
 * where it is put, the questions an alert asks, and presses.
 */
import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen } from "expo-router/testing-library";
import path from "node:path";
import { AccessibilityInfo, Alert, AppState, Dimensions, Linking, Platform } from "react-native";
import type { AlertButton, AppStateStatus } from "react-native";

import { forgetTheVoice } from "@/a11y/voice";
import { resetConnection } from "@/offline/network";

export const APP = path.join(__dirname, "..", "..", "app");

let heard: string[] = [];
/**
 * What was said last, and when: a move of the screen reader soon after cuts it off. What the
 * member does meanwhile (a press, an answer) ends it by itself.
 */
let saying: { text: string; at: number } | null = null;
const SAYING_MS = 600;
let cut: string[] = [];
/**
 * How often the screen reader was moved; the control pressed last, and whether it went then.
 * `byItself`: in a sheet on Android, where the system puts TalkBack back on the page as it closes.
 */
let moves = 0;
let pressed: { testID: string; moves: number; gone: boolean; byItself: boolean } | null = null;
let lost: string[] = [];
/** By the time the member does something else, or the test ends, they are somewhere. */
function judge(): void {
  if (pressed?.gone && !pressed.byItself && moves === pressed.moves) lost.push(pressed.testID);
  pressed = null;
}
type Control = ReturnType<typeof screen.getByTestId>;
const inSheet = (el: Control): boolean =>
  el.type === "Modal" || Boolean(el.parent && inSheet(el.parent));
let front: ((state: AppStateStatus) => void)[] = [];
let browser: jest.SpyInstance;

/**
 * Called before each test: nothing has been heard, the app is in front, and the phone's
 * connection is as at launch (1.5, src/offline/network.ts: a test that ended offline, or before
 * its return had lasted long enough to be taken, leaves nothing for the next to say).
 */
export function listen(): void {
  resetConnection();
  heard = [];
  saying = null;
  cut = [];
  pressed = null;
  lost = [];
  front = [];
  forgetTheVoice();
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation((node, type) => {
    const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
    if (type !== "focus") return;
    moves++;
    heard.push(`focus:${id ?? "?"}`);
    if (saying && Date.now() - saying.at < SAYING_MS) cut.push(`${saying.text} (${id})`);
  });
  // One way on iOS, the other on Android (src/a11y/voice.ts).
  const say = (text: string) => {
    heard.push(`said:${text}`);
    saying = { text, at: Date.now() };
  };
  jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions").mockImplementation(say);
  jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(say);
  jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  browser = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  jest.spyOn(AppState, "addEventListener").mockImplementation((type, run) => {
    const listener = run as (state: AppStateStatus) => void;
    if (type === "change") front.push(listener);
    return { remove: () => void (front = front.filter((f) => f !== listener)) } as never;
  });
}

const of = (kind: string) =>
  heard.filter((h) => h.startsWith(`${kind}:`)).map((h) => h.slice(kind.length + 1));
/** What was announced, in order. */
export const said = (): string[] => of("said");
/** The test id of what the screen reader was put on last. */
export const landedOn = (): string | undefined => of("focus").at(-1);
/**
 * Whatever a test is about, all that the app says is heard whole (the screen reader is never moved
 * while it is being said), and nobody is left nowhere: a control that goes when it is pressed hands
 * the screen reader on.
 */
afterEach(() => {
  judge();
  expect({ cut, lost }).toEqual({ cut: [], lost: [] });
});
/** What was heard, in order: "focus:screen-title" (by test id), "said:…". */
export const heardAll = (): string[] => heard;
/** Forgets what was heard so far. */
export function quiet(): void {
  heard = [];
  saying = null;
}
/** The app never opened the website. */
export const stayedInTheApp = (): void => expect(browser).not.toHaveBeenCalled();

/** What is said at once has been said (the voice waits a tick for a move that comes with it). */
export const spoken = () => act(async () => jest.advanceTimersByTimeAsync(1));
/** Lets time pass: a page's focus move (450 ms), what is said after a page closes (750 ms). */
export const settle = async (ms = 1000): Promise<void> => {
  await act(async () => jest.advanceTimersByTimeAsync(ms));
  await spoken();
  stillThere(ms);
};
/** Whether what was pressed has gone, once the page has had the time to answer. */
function stillThere(ms: number): void {
  if (!pressed || ms < 1000) return;
  const there = screen.queryAllByTestId(pressed.testID, { includeHiddenElements: true });
  pressed.gone = !there.length;
}

/**
 * The same in small steps, each drawn before the next begins, as on a phone: for the order in which
 * things are heard. (In one `settle` whatever an answer changes is drawn only at its end.)
 */
export async function passing(ms: number, step = 25): Promise<void> {
  for (let left = ms; left > 0; left -= step) {
    await act(async () => jest.advanceTimersByTimeAsync(Math.min(step, left)));
  }
  stillThere(ms);
}

/** The app goes to the back. */
export const goAway = () =>
  act(async () => {
    for (const f of [...front]) f("background");
  });

/** The app goes to the back and comes to the front again. */
export async function comeBack(): Promise<void> {
  await act(async () => {
    for (const f of [...front]) f("background");
    for (const f of [...front]) f("active");
  });
}

/** The app opened on Explore, then on `url`, as a link inside it opens a page. */
export async function openAt(url: string) {
  const app = await renderRouter(APP, { initialUrl: "/" });
  await settle();
  quiet();
  await act(async () => router.navigate(url));
  await settle();
  return app;
}

export const press = async (testID: string): Promise<void> => {
  saying = null;
  judge();
  const control = screen.getByTestId(testID);
  const byItself = Platform.OS === "android" && inSheet(control);
  pressed = { testID, moves, gone: false, byItself };
  await fireEvent.press(control);
  await spoken();
};
export const type = async (testID: string, text: string): Promise<void> => {
  saying = null;
  await fireEvent.changeText(screen.getByTestId(testID), text);
};

/** What is drawn, part by part, as the eye and the screen reader meet it. */
export function drawn(): string[] {
  type Part = { type: string; props: Record<string, unknown>; children: unknown[] | null };
  const parts = (node: unknown): string[] => {
    if (Array.isArray(node)) return node.flatMap(parts);
    if (typeof node === "string") return [node];
    if (!node) return [];
    const { type, props, children } = node as Part;
    const { testID, accessibilityLabel, accessibilityState, accessibilityValue, value } = props;
    return [
      `${type} ${JSON.stringify({ testID, accessibilityLabel, accessibilityState, accessibilityValue, value })}`,
      ...parts(children),
    ];
  };
  return parts(screen.toJSON());
}

/** The last question asked. */
export function question(): { title: string; body: string; buttons: [string, string?][] } {
  const [title, body, buttons] = jest.mocked(Alert.alert).mock.lastCall!;
  return {
    title: title ?? "",
    body: body ?? "",
    buttons: (buttons ?? []).map((b) => (b.style ? [b.text!, b.style] : [b.text!])),
  };
}
/** Answers the last question. */
export async function answer(label: string): Promise<void> {
  const buttons = jest.mocked(Alert.alert).mock.lastCall![2] as AlertButton[];
  const button = buttons.find((b) => b.text === label);
  if (!button) throw new Error(`The question has no “${label}”.`);
  saying = null;
  await act(async () => button.onPress?.());
  await spoken();
}

/**
 * What a press on `el` runs, found as fireEvent finds it (the components that drew it). Called
 * directly, two presses can land before the page draws again, which fireEvent cannot do.
 */
export function pressOf(el: unknown): () => void {
  type Fiber = { memoizedProps?: { onPress?: unknown } | null; return: Fiber | null };
  for (let f = (el as { unstable_fiber?: Fiber }).unstable_fiber ?? null; f; f = f.return) {
    const run = f.memoizedProps?.onPress;
    if (typeof run === "function") return run as () => void;
  }
  throw new Error("Nothing here answers a press.");
}

/** Runs `test` on another device: its system, its window and the size of its text. */
export async function onDevice(
  device: { os?: "ios" | "android"; width: number; height?: number; fontScale?: number },
  test: () => Promise<void>,
): Promise<void> {
  const { os = "ios", width, height = 1180, fontScale = 1 } = device;
  const was = {
    os: Platform.OS,
    window: Dimensions.get("window"),
    screen: Dimensions.get("screen"),
  };
  const setOs = (value: string) =>
    Object.defineProperty(Platform, "OS", { value, configurable: true });
  const window = { width, height, scale: 2, fontScale };
  setOs(os);
  Dimensions.set({ window, screen: window });
  try {
    await test();
  } finally {
    setOs(was.os);
    await act(async () => Dimensions.set({ window: was.window, screen: was.screen }));
  }
}

/** The Agreement as the server sends it to the app. */
export const AGREEMENT = {
  version: "2026-12-12",
  effectiveDate: "2026-12-12",
  sha256: "a".repeat(64),
  locale: "en",
  title: "Via Fidei Agreement",
  url: "https://etviafidei.com/agreement",
  screen: {
    title: "Via Fidei Agreement",
    lead: "Please read and accept.",
    keyPointsHeading: "The points that matter most",
    keyPoints: [],
    read: "Read the Via Fidei Agreement",
    agreementCheckbox: "I agree.",
    faithCheckbox: "I consent.",
    englishGoverns: "The English text governs.",
    englishShown: null,
    missing: "Check the boxes to continue.",
    submit: "Agree and continue",
    accepted: "Agreement accepted.",
  },
  sections: [],
  body: "# Via Fidei Agreement",
};
/** Accepts the Agreement on its page. */
export async function acceptTheAgreement(): Promise<void> {
  await fireEvent.press(await screen.findByTestId("check-agreement"));
  await fireEvent.press(screen.getByTestId("agreement-submit"));
}
