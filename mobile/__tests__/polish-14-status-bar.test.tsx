import { act, cleanup, render, screen } from "@testing-library/react-native";
import { StatusBar } from "expo-status-bar";
import { useFocusEffect } from "expo-router";
import { Appearance, AppState, Platform, type AppStateStatus } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ParishWebView } from "@/parish/ParishWebView";
import { siteScope } from "@/parish/web/policy";
import { AppStatusBar, restoreStatusBar } from "@/shell/statusBar";
import { useSettings, type Appearance as Choice } from "@/store/settings";
import { ThemeProvider } from "@/theme";

/**
 * 1.4 (design section 5, item 4): the clock and the battery are dark on the ivory page and
 * light on the charcoal one, whatever the phone's own look is, and nothing puts an old look
 * back. The ten 1.3.1 iPhone pictures of the dark page had a black clock: the parish's web
 * view writes back the bar of the moment it was made at every window that opens or closes.
 */

jest.mock("expo-status-bar", () => {
  const { View } = jest.requireActual("react-native");
  const { createElement } = jest.requireActual("react");
  const StatusBar = Object.assign(
    (props: object) => createElement(View, { testID: "status-bar", ...props }),
    { setStyle: jest.fn(), setHidden: jest.fn() },
  );
  return { StatusBar };
});

let mockScheme: "light" | "dark" = "light";
const mockListeners = new Set<() => void>();
jest.mock("react-native/Libraries/Utilities/useColorScheme", () => {
  const { useSyncExternalStore } = jest.requireActual("react");
  const subscribe = (listener: () => void) => {
    mockListeners.add(listener);
    return () => mockListeners.delete(listener);
  };
  const useMockScheme = () => useSyncExternalStore(subscribe, () => mockScheme);
  return { __esModule: true, default: useMockScheme };
});

jest.mock("expo-router", () => ({
  useFocusEffect: jest.fn(),
  useIsFocused: () => true,
  useRouter: () => ({ push: jest.fn() }),
}));

/** The phone's own look. */
const phone = (scheme: "light" | "dark") =>
  act(async () => {
    mockScheme = scheme;
    for (const listener of mockListeners) listener();
  });
/** The app's own (Profile, Profile settings, Appearance). */
const app = (choice: Choice) => act(async () => useSettings.getState().setAppearance(choice));

const bar = () => screen.getByTestId("status-bar").props as { style: string };
const said = () => ({
  styles: jest.mocked(StatusBar.setStyle).mock.calls.map(([style]) => style),
  shown: jest.mocked(StatusBar.setHidden).mock.calls.map(([hidden]) => !hidden),
});

const os0 = Platform.OS;
const setOS = (os: typeof Platform.OS) =>
  Object.defineProperty(Platform, "OS", { value: os, configurable: true });

let comesBack: (state: AppStateStatus) => void = () => undefined;

beforeEach(() => {
  jest.spyOn(Appearance, "setColorScheme").mockImplementation(() => undefined);
  jest.spyOn(AppState, "addEventListener").mockImplementation(((type: string, listener) => {
    if (type === "change") comesBack = listener as typeof comesBack;
    return { remove: () => undefined };
  }) as typeof AppState.addEventListener);
  jest.mocked(StatusBar.setStyle).mockClear();
  jest.mocked(StatusBar.setHidden).mockClear();
});

afterEach(async () => {
  await cleanup();
  setOS(os0);
  mockScheme = "light";
  useSettings.getState().setAppearance("system");
  jest.restoreAllMocks();
});

describe.each(["ios", "android"] as const)("the status bar on %s", (os) => {
  it.each([
    ["light", "system", "dark"],
    ["dark", "system", "light"],
    ["light", "dark", "light"],
    ["dark", "light", "dark"],
    ["light", "light", "dark"],
    ["dark", "dark", "light"],
  ] as const)("a %s phone, the app's look %s: %s glyphs", async (scheme, choice, glyphs) => {
    setOS(os);
    mockScheme = scheme;
    useSettings.getState().setAppearance(choice);
    await render(
      <ThemeProvider>
        <AppStatusBar />
      </ThemeProvider>,
    );
    expect(bar().style).toBe(glyphs);
  });

  it("follows the phone as it changes, and the app's own choice at once", async () => {
    setOS(os);
    await render(
      <ThemeProvider>
        <AppStatusBar />
      </ThemeProvider>,
    );
    expect(bar().style).toBe("dark");
    await phone("dark");
    expect(bar().style).toBe("light");
    await app("light");
    expect(bar().style).toBe("dark");
    await phone("light");
    await app("dark");
    expect(bar().style).toBe("light");
  });
});

describe("the iPhone's bar is said again where something else could have written it", () => {
  it("when the person comes back to the app: the present look, never an old one", async () => {
    await render(
      <ThemeProvider>
        <AppStatusBar />
      </ThemeProvider>,
    );
    comesBack("inactive");
    comesBack("background");
    expect(said()).toEqual({ styles: [], shown: [] });
    comesBack("active");
    expect(said()).toEqual({ styles: ["dark"], shown: [true] });
    await app("dark");
    comesBack("active");
    expect(said().styles).toEqual(["dark", "light"]);
  });

  it("Android needs none of it", () => {
    setOS("android");
    restoreStatusBar();
    expect(said()).toEqual({ styles: [], shown: [] });
  });

  it("the parish's web view no longer writes the bar; a touch of the site and leaving its tab say it again", async () => {
    const site = "https://www.holynamecathedral.org/";
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 402, height: 874 },
          insets: { top: 62, left: 0, right: 0, bottom: 34 },
        }}
      >
        <ThemeProvider>
          <AppStatusBar />
          <ParishWebView
            parishName="Holy Name Cathedral"
            startUrl={site}
            scope={siteScope(site)!}
            onCantShow={() => undefined}
          />
        </ThemeProvider>
      </SafeAreaProvider>,
    );
    const web = screen.getByTestId("parish-webview").props;
    expect(web.autoManageStatusBarEnabled).toBe(false);
    expect(said().styles).toEqual([]);
    const nonce = /"nonce":"([a-z0-9]+)"/.exec(web.injectedJavaScriptBeforeContentLoaded)?.[1];
    await act(async () =>
      web.onMessage({ nativeEvent: { url: site, data: JSON.stringify({ gesture: 1, n: nonce }) } }),
    );
    expect(said()).toEqual({ styles: ["dark"], shown: [true] });
    const effects = jest.mocked(useFocusEffect).mock.calls.map(([effect]) => effect);
    expect(effects.map((effect) => effect())).toContain(restoreStatusBar);
  });
});
