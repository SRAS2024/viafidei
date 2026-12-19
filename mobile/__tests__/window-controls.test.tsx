/**
 * An iPad window's controls (iPadOS 26+, the three dots at the top left) over a header that no
 * system tab bar keeps clear of them (1.5 iPad finding 2, its rest after round 5): signed out in
 * a regular-width window (742 pt, landscape) Log in's Back sat under the dots, and a touch on it
 * opened Close / Minimize / Zoom. The native side (plugins/withIosWindowControls.js, checked in
 * native-plugins.test.ts) hands the height to React through modules/window-controls; the header
 * outside the tabs adds it, and nothing inside the tabs moves.
 */
import fs from "fs";
import path from "path";

import { act, render, screen } from "@testing-library/react-native";
import { Platform, StyleSheet, Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AppBar } from "@/components";
import { OUTSIDE_TABS, ShellChromeContext, shellChromeFor } from "@/shell/chrome";
import { forgetWindowControls, headerTop, useWindowControlsTop } from "@/shell/windowControls";
import { space } from "@/theme/tokens";

type Listener = (event: { top: number }) => void;
const mockNative = {
  top: 0,
  listeners: [] as Listener[],
  removed: 0,
  present: true,
};
jest.mock("../modules/window-controls", () => ({
  get WindowControls() {
    if (!mockNative.present) return null;
    return {
      uncoveredTop: () => mockNative.top,
      addListener: (name: string, listener: Listener) => {
        if (name !== "onChange") throw new Error(name);
        mockNative.listeners.push(listener);
        return {
          remove: () => {
            mockNative.removed += 1;
            mockNative.listeners = mockNative.listeners.filter((l) => l !== listener);
          },
        };
      },
    };
  },
}));
jest.mock("expo-router", () => ({
  useSegments: () => [],
  useRouter: () => ({
    push: jest.fn(),
    navigate: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    dismissTo: jest.fn(),
    canGoBack: () => true,
  }),
  useFocusEffect: () => undefined,
}));

/** The iPad's window at about half the screen, landscape: the status bar's height on top. */
const HALF = {
  frame: { x: 0, y: 0, width: 742, height: 1003 },
  insets: { top: 24, left: 0, right: 0, bottom: 20 },
};
const DOTS = 43;
const flat = (s: unknown) => StyleSheet.flatten(s as never) ?? {};

async function emit(top: number) {
  mockNative.top = top;
  await act(async () => {
    for (const l of [...mockNative.listeners]) l({ top });
  });
}

async function bar(mode: "stack" | "modal" | "tab", chrome = OUTSIDE_TABS) {
  await render(
    <SafeAreaProvider initialMetrics={HALF}>
      <ShellChromeContext value={chrome}>
        <AppBar mode={mode} title="Log in" />
      </ShellChromeContext>
    </SafeAreaProvider>,
  );
  return flat(screen.getByTestId("app-bar").props.style).paddingTop as number;
}

const os = Platform.OS;
beforeEach(() => {
  Object.assign(mockNative, { top: 0, listeners: [], removed: 0, present: true });
  forgetWindowControls();
  Object.defineProperty(Platform, "OS", { value: "ios", configurable: true });
});
afterAll(() => {
  Object.defineProperty(Platform, "OS", { value: os, configurable: true });
});

describe("the header's top (pure)", () => {
  it("adds the dots' reach outside the system's tabs only, and never to a sheet", () => {
    const at = { insetTop: 24, controls: DOTS, sheetTop: 8 };
    expect(headerTop({ ...at, modalSheet: false, systemTabs: false })).toBe(24 + DOTS);
    expect(headerTop({ ...at, modalSheet: false, systemTabs: true })).toBe(24);
    expect(headerTop({ ...at, modalSheet: true, systemTabs: false })).toBe(8);
    expect(headerTop({ ...at, controls: 0, modalSheet: false, systemTabs: false })).toBe(24);
  });
});

describe("the app bar in a regular-width iPad window", () => {
  it("signed out (outside the tabs): Back's row starts below the dots", async () => {
    mockNative.top = DOTS;
    expect(await bar("stack")).toBe(HALF.insets.top + DOTS);
    expect(screen.getByTestId("header-back")).toBeTruthy();
  });

  it("inside the system's tabs nothing moves: the tab bar on top keeps the dots clear", async () => {
    mockNative.top = DOTS;
    const tabs = shellChromeFor({ tabs: "native", ios26: true });
    expect(tabs.systemTabs).toBe(true);
    expect(await bar("stack", tabs)).toBe(HALF.insets.top);
    await screen.unmount();
    expect(await bar("tab", tabs)).toBe(HALF.insets.top);
  });

  it("an iOS sheet keeps its own top", async () => {
    mockNative.top = DOTS;
    expect(await bar("modal")).toBe(space.tight);
  });

  it("follows the window live: resized, turned, full screen again", async () => {
    expect(await bar("stack")).toBe(HALF.insets.top);
    await emit(DOTS);
    expect(flat(screen.getByTestId("app-bar").props.style).paddingTop).toBe(24 + DOTS);
    await emit(0);
    expect(flat(screen.getByTestId("app-bar").props.style).paddingTop).toBe(24);
  });

  it("nothing changes where there is no native side (Android, an older build)", async () => {
    mockNative.present = false;
    expect(await bar("stack")).toBe(HALF.insets.top);
    expect(OUTSIDE_TABS.systemTabs).toBe(false);
    expect(shellChromeFor({ tabs: "m3", windowClass: "expanded" }).systemTabs).toBe(false);
  });
});

describe("the hook", () => {
  function Probe() {
    return <Text testID="top">{String(useWindowControlsTop())}</Text>;
  }

  it("reads what changed while nobody listened, and stops listening when gone", async () => {
    mockNative.top = 10;
    await render(<Probe />);
    expect(screen.getByTestId("top").props.children).toBe("10");
    await screen.unmount();
    expect(mockNative.listeners).toHaveLength(0);
    expect(mockNative.removed).toBe(1);
    // Moved with nothing drawn: the next header reads it at once.
    mockNative.top = DOTS;
    await render(<Probe />);
    expect(screen.getByTestId("top").props.children).toBe(String(DOTS));
    await emit(-5);
    expect(screen.getByTestId("top").props.children).toBe("0");
  });
});

describe("the native side (modules/window-controls, iOS only)", () => {
  const dir = path.join(__dirname, "../modules/window-controls");
  const read = (f: string) => fs.readFileSync(path.join(dir, f), "utf8");

  it("has the names index.ts uses, and autolinking finds it", () => {
    expect(JSON.parse(read("expo-module.config.json"))).toEqual({
      platforms: ["apple"],
      apple: { modules: ["WindowControlsModule"] },
    });
    const module = read("ios/WindowControlsModule.swift");
    expect(module).toContain("public final class WindowControlsModule: Module {");
    expect(module).toContain('Name("WindowControls")');
    expect(module).toContain('Events("onChange")');
    expect(module).toContain('Function("uncoveredTop")');
    expect(module).toContain('self?.sendEvent("onChange", ["top": WindowControls.uncoveredTop])');
    expect(module).toMatch(/OnStopObserving\("onChange"\) \{\n\s+self\.stopObserving\(\)/);
    const index = read("index.ts");
    expect(index).toContain('requireOptionalNativeModule<WindowControlsModule>("WindowControls")');
    expect(index).toContain("onChange(event: { top: number }): void;");
    expect(index).toContain("uncoveredTop(): number;");
    // React is told only when the height moves.
    expect(read("ios/WindowControls.swift")).toMatch(
      /let moved = top != value\n\s+top = value\n\s+lock\.unlock\(\)\n\s+if moved \{\n\s+NotificationCenter\.default\.post\(name: changed, object: nil\)/,
    );
  });
});
