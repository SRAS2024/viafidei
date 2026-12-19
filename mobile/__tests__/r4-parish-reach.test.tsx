/**
 * 1.5 round 4, lane polish (Pixel F8, par-02): a parish with a website set as My Parish from its
 * page. TalkBack lost the box it stood on, put itself on the web view that had just come and said
 * "Webview", before the app put it on the parish's name. On Android the site is now out of
 * TalkBack's reach as it comes on screen, until the page has been named (the screen reader put on
 * the parish's name), and for OUT_OF_REACH_MAX_MS at most; iPhone and iPad are as they were. The
 * whole path, from Set as my parish: profile-parish.test.tsx.
 */
import { act, cleanup, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Platform, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { forgetTheVoice, moveCursor } from "@/a11y/voice";
import { OUT_OF_REACH_MAX_MS, ParishWebView } from "@/parish/ParishWebView";
import { siteScope } from "@/parish/web/policy";
import { ThemeProvider } from "@/theme";

jest.mock("expo-router", () => ({
  useFocusEffect: jest.fn(),
  useIsFocused: () => true,
  useRouter: () => ({ push: jest.fn() }),
}));

const SITE = "https://www.holynamecathedral.org/";

/** The site, on screen or (`trial`) loaded out of sight by a quiet try. */
const site = (trial = false) => (
  <SafeAreaProvider
    initialMetrics={{
      frame: { x: 0, y: 0, width: 411, height: 914 },
      insets: { top: 24, left: 0, right: 0, bottom: 0 },
    }}
  >
    <ThemeProvider>
      <ParishWebView
        parishName="Holy Name Cathedral"
        startUrl={SITE}
        scope={siteScope(SITE)!}
        onCantShow={() => undefined}
        trial={trial}
      />
    </ThemeProvider>
  </SafeAreaProvider>
);
/** How the site stands for the screen reader: "no-hide-descendants" while out of its reach. */
const reach = () =>
  screen.getByTestId("parish-webview-box", { includeHiddenElements: true }).props
    .importantForAccessibility as string | undefined;
/** How the site is drawn: transparent (0) while it is out of reach (round 2), else as it is (1). */
const opacity = () =>
  (StyleSheet.flatten(
    screen.getByTestId("parish-webview-box", { includeHiddenElements: true }).props.style,
  ).opacity ?? 1) as number;
/** The screen reader is put on the parish's name, as the screen does a moment after it opens. */
const named = () =>
  act(async () => {
    moveCursor(() => screen.getByTestId("parish-web-heading") as never, 0);
    await jest.advanceTimersByTimeAsync(1);
  });
const wait = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
const setOS = (os: string) =>
  Object.defineProperty(Platform, "OS", { value: os, configurable: true });
/** The preset's own mock of whether a screen reader is on (off unless a test says). */
const reader = AccessibilityInfo.isScreenReaderEnabled as unknown as jest.Mock;

let os: string;
beforeEach(() => {
  jest.useFakeTimers();
  forgetTheVoice();
  jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation(() => undefined);
  jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
  os = Platform.OS;
});
afterEach(async () => {
  await cleanup();
  setOS(os);
  jest.restoreAllMocks();
  reader.mockResolvedValue(false);
  jest.useRealTimers();
});

it("Android: out of TalkBack's reach as it comes, until the page has been named; then in reach for good", async () => {
  setOS("android");
  await render(site());
  expect(reach()).toBe("no-hide-descendants");
  // The heading's own place stays in reach: it is not inside the site's box.
  expect(screen.getByTestId("parish-web-heading").props.accessibilityLabel).toBe(
    "Holy Name Cathedral",
  );
  await wait(400);
  expect(reach()).toBe("no-hide-descendants");
  await named();
  expect(reach()).toBeUndefined();
  await wait(5_000);
  expect(reach()).toBeUndefined();
  await named();
  expect(reach()).toBeUndefined();
});

it("never out of reach longer than 1.5 s on Android, named or not; never at all on iPhone and iPad", async () => {
  setOS("ios");
  await render(site());
  expect(reach()).toBeUndefined();
  await wait(100);
  expect(reach()).toBeUndefined();
  await cleanup();
  setOS("android");
  await render(site());
  expect(OUT_OF_REACH_MAX_MS).toBe(1_500);
  await wait(OUT_OF_REACH_MAX_MS - 10);
  expect(reach()).toBe("no-hide-descendants");
  await wait(20);
  expect(reach()).toBeUndefined();
});

it("Android: a quiet try's page that comes on screen is out of reach again until it is named", async () => {
  setOS("android");
  const view = await render(site(true));
  // Loaded out of sight: the screen around it keeps it out of reach (Screen `away`), not this.
  expect(reach()).toBeUndefined();
  await wait(5_000);
  await view.rerender(site(false));
  expect(reach()).toBe("no-hide-descendants");
  await named();
  expect(reach()).toBeUndefined();
});

// Round 2 (verify r4-polish r1, a first launch: TalkBack went to the web view at 362 ms, before
// the name at 396 ms, out of reach as it was): TalkBack goes to the view that holds the input focus
// whatever its parents say, but to nothing that is not visible to the user.
it("Android: drawn transparent while out of reach (named, or 1.5 s); never on iPhone and iPad", async () => {
  reader.mockResolvedValue(true);
  setOS("android");
  await render(site());
  expect(opacity()).toBe(0);
  await wait(400);
  expect(opacity()).toBe(0);
  await named();
  expect(opacity()).toBe(1);
  await cleanup();
  await render(site());
  await wait(OUT_OF_REACH_MAX_MS - 10);
  expect(opacity()).toBe(0);
  await wait(20);
  expect(opacity()).toBe(1);
  await cleanup();
  setOS("ios");
  await render(site());
  expect(opacity()).toBe(1);
});

it("Android with no screen reader: never drawn transparent (out of reach of nothing, nothing kept from sight)", async () => {
  reader.mockResolvedValue(false);
  setOS("android");
  await render(site());
  expect(reach()).toBe("no-hide-descendants");
  expect(opacity()).toBe(1);
  await wait(400);
  expect(opacity()).toBe(1);
  await named();
  expect(opacity()).toBe(1);
});

it("Android: a quiet try's page that comes on screen with TalkBack on is transparent until it is named", async () => {
  reader.mockResolvedValue(true);
  setOS("android");
  const view = await render(site(true));
  expect(opacity()).toBe(1);
  await wait(5_000);
  await view.rerender(site(false));
  expect(opacity()).toBe(0);
  await named();
  expect(opacity()).toBe(1);
});
