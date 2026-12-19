/**
 * The native code two config plugins write at every prebuild, checked against the files the
 * installed Expo actually generates (its template, node_modules/expo/template.tgz):
 * - withAndroidLargeScreens: a phone stays in portrait and a tablet rotates, judged on the
 *   physical screen, so Settings' Display size never letterboxes a tablet (1.5 tablet finding 1);
 * - withIosWindowControls: an iPad window's controls (iPadOS 26+) stay clear of the header's
 *   Back button and the mark (1.5 iPad finding 2).
 */
import fs from "fs";
import os from "os";
import path from "path";
import zlib from "zlib";

import type { ExpoConfig } from "expo/config";

/** One file of Expo's project template (a gzipped tar), by the end of its path. */
function templateFile(suffix: string): string {
  const tgz = path.join(__dirname, "../node_modules/expo/template.tgz");
  const tar = zlib.gunzipSync(fs.readFileSync(tgz));
  let at = 0;
  while (at + 512 <= tar.length) {
    const header = tar.subarray(at, at + 512);
    const field = (from: number, length: number) =>
      header
        .subarray(from, from + length)
        .toString("utf8")
        .replace(/\0.*$/s, "");
    const name = field(0, 100);
    if (!name) break;
    const size = parseInt(field(124, 12).trim() || "0", 8);
    const prefix = field(345, 155);
    const full = prefix ? `${prefix}/${name}` : name;
    if (full.endsWith(suffix)) return tar.subarray(at + 512, at + 512 + size).toString("utf8");
    at += 512 + Math.ceil(size / 512) * 512;
  }
  throw new Error(`not in Expo's template: ${suffix}`);
}

/**
 * Where a class's body lies in a generated file: from its header to the first closing brace at
 * the start of a line after it (the members inside are indented).
 */
function classBody(source: string, header: string): { from: number; to: number } {
  const from = source.indexOf(header);
  expect(from).toBeGreaterThanOrEqual(0);
  const to = source.indexOf("\n}\n", from);
  expect(to).toBeGreaterThan(from);
  return { from: from + header.length, to };
}

function appConfig(): ExpoConfig {
  let cfg: ExpoConfig | undefined;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cfg = require("../app.config").default({ config: {} });
  });
  return cfg!;
}

/* eslint-disable @typescript-eslint/no-require-imports */
const largeScreens = require("../plugins/withAndroidLargeScreens") as {
  MARKER: string;
  PHONE_MAX_SMALLEST_WIDTH_DP: number;
  addOrientationPolicy: (source: string) => string;
};
/* eslint-enable @typescript-eslint/no-require-imports */
type WindowControls = ((config: ExpoConfig) => ExpoConfig) & {
  MARKER: string;
  addWindowControls: (source: string) => string;
};
/** Loaded by each test, so a missing plugin fails each of them on its own. */
function windowControlsPlugin(): WindowControls {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("../plugins/withIosWindowControls") as WindowControls;
}

describe("Android: phone or tablet by the physical screen", () => {
  const template = templateFile("android/app/src/main/java/com/helloworld/MainActivity.kt");
  const out = largeScreens.addOrientationPolicy(template);

  it("decides on the panel's own density and the whole screen, never on the Display size", () => {
    // The configuration's smallest width shrinks with Display size: a 10-inch tablet (800 dp)
    // fell to 533 dp at the largest size and was letterboxed in portrait.
    expect(out).not.toMatch(/smallestScreenWidthDp/);
    expect(out).not.toMatch(/resources\.configuration|configuration\.screen/);
    expect(out).toContain(
      "if (physicalSmallestWidthDp() < 600) ActivityInfo.SCREEN_ORIENTATION_PORTRAIT",
    );
    expect(out).toContain("else ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED");
    expect(largeScreens.PHONE_MAX_SMALLEST_WIDTH_DP).toBe(600);
    // The screen's shorter side in pixels (the largest window this display can give; before
    // Android 11 its real size), at DENSITY_DEVICE_STABLE (ro.sf.lcd_density, which neither
    // Display size nor `wm density` changes).
    expect(out).toContain("val bounds = windowManager.maximumWindowMetrics.bounds");
    expect(out).toContain("if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {");
    expect(out).toContain("windowManager.defaultDisplay.getRealMetrics(metrics)");
    expect(out).toMatch(
      /return minOf\(widthPx, heightPx\) \* DisplayMetrics\.DENSITY_DEFAULT\.toFloat\(\) \/\s+DisplayMetrics\.DENSITY_DEVICE_STABLE\n/,
    );
  });

  it("writes its methods inside MainActivity, before onCreate (Kotlin would not build otherwise)", () => {
    const body = classBody(out, "class MainActivity : ReactActivity() {\n");
    const at = (text: string) => out.indexOf(text);
    for (const member of [
      largeScreens.MARKER,
      "private fun applyOrientationPolicy() {",
      "private fun physicalSmallestWidthDp(): Float {",
      "override fun onConfigurationChanged(newConfig: Configuration) {",
    ]) {
      expect(at(member)).toBeGreaterThan(body.from);
      expect(at(member)).toBeLessThan(body.to);
      expect(at(member)).toBeLessThan(at("override fun onCreate("));
    }
    // Nothing is left after the class.
    expect(out.slice(body.to).trim()).toBe("}");
  });

  it("asks before the first frame and again when the screen changes (fold, unfold)", () => {
    expect(out).toMatch(/\n {4}applyOrientationPolicy\(\)\n {4}super\.onCreate\(null\)/);
    expect(out).toMatch(
      /override fun onConfigurationChanged\(newConfig: Configuration\) \{\n\s+super\.onConfigurationChanged\(newConfig\)\n(\s+\/\/[^\n]*\n)*\s+applyOrientationPolicy\(\)\n/,
    );
    // Every name the code uses is imported, once.
    for (const name of [
      "android.content.pm.ActivityInfo",
      "android.content.res.Configuration",
      "android.os.Build",
      "android.util.DisplayMetrics",
    ]) {
      expect(out.split(`import ${name}\n`)).toHaveLength(2);
    }
    // Once, however often prebuild runs.
    expect(largeScreens.addOrientationPolicy(out)).toBe(out);
    expect(out.split(largeScreens.MARKER)).toHaveLength(2);
    expect(() => largeScreens.addOrientationPolicy("package x\nclass Other {}\n")).toThrow(
      "no longer has the shape",
    );
  });
});

describe("iOS: an iPad window's controls stay clear of the header", () => {
  const template = templateFile("ios/HelloWorld/SceneDelegate.swift");
  let windowControls: WindowControls;
  let out: string;
  beforeEach(() => {
    windowControls = windowControlsPlugin();
    out = windowControls.addWindowControls(template);
  });

  it("puts the safe area adapted to the window's corners into the root view controller", () => {
    expect(template).toContain("class SceneDelegate: ExpoAppSceneDelegate {");
    expect(out).toContain("import UIKit\n");
    expect(out).toContain(
      "let adapted = window.edgeInsets(for: .safeArea(cornerAdaptation: .vertical))",
    );
    expect(out).toContain("let controls = max(0, adapted.top - window.safeAreaInsets.top)");
    expect(out).toContain("root.additionalSafeAreaInsets.top = extra");
    // Only where window controls can exist: iPadOS 26 and later, on an iPad. Earlier iOS and
    // every iPhone are left as they were; full screen adds nothing (the two insets agree).
    expect(out).toMatch(
      /guard #available\(iOS 26\.0, \*\), let window = window, let root = window\.rootViewController else \{/,
    );
    // A compact-width window only: a regular-width one has the floating tab bar on top, clear
    // of the controls, and the header below it, which must not move.
    expect(out).toMatch(
      /if window\.traitCollection\.userInterfaceIdiom == \.pad \{\n\s+let adapted[^\n]*\n\s+let controls[^\n]*\n\s+let fillsScreen[^\n]*\n\s+if window\.traitCollection\.horizontalSizeClass == \.compact \{\n\s+extra = controls\n\s+\} else if !fillsScreen \{\n\s+uncovered = controls\n\s+\}/,
    );
    expect(out).not.toMatch(/additionalSafeAreaInsets\.(left|right|bottom)/);
  });

  it("hands a regular-width window's controls to React, for a header with no tab bar above it", () => {
    // Signed out at about half the screen (742 pt, landscape) Back sat under the dots: the safe
    // area there is left alone (the tab bar must not move), so React is told how far down to go.
    expect(out).toContain("var uncovered: CGFloat = 0");
    // Not when the window is as large as the screen: no controls are drawn over the app there,
    // and its corner-adapted top (21 pt more, the screen's rounded corner) moved the signed-out
    // headers down at full screen.
    expect(out).toContain(
      "let fillsScreen = window.windowScene.map { window.bounds.size == $0.screen.bounds.size } ?? true",
    );
    expect(out).toMatch(
      /root\.additionalSafeAreaInsets\.top = extra\n\s+\}\n\s+WindowControls\.setUncoveredTop\(Double\(uncovered\)\)\n\s+\}/,
    );
    // The local module, imported as Expo's autolinking imports it, once.
    expect(out.split("internal import WindowControls\n")).toHaveLength(2);
    expect(out).toMatch(/^internal import Expo\nimport UIKit\ninternal import WindowControls\n/m);
    const modules = path.join(__dirname, "../modules/window-controls");
    const podspec = fs.readFileSync(path.join(modules, "ios/WindowControls.podspec"), "utf8");
    expect(podspec).toContain("s.name           = 'WindowControls'");
    const store = fs.readFileSync(path.join(modules, "ios/WindowControls.swift"), "utf8");
    expect(store).toContain("public enum WindowControls {");
    expect(store).toContain("public static func setUncoveredTop(_ value: Double) {");
  });

  it("writes everything inside SceneDelegate, and the watcher after it (Swift would not build otherwise)", () => {
    const body = classBody(out, "class SceneDelegate: ExpoAppSceneDelegate {\n");
    const at = (text: string) => out.indexOf(text);
    for (const member of [
      `${windowControls.MARKER}\n`,
      "override func scene(",
      "override func sceneDidBecomeActive(",
      "func windowScene(",
      "private func clearWindowControls() {",
    ]) {
      expect(at(member)).toBeGreaterThan(body.from);
      expect(at(member)).toBeLessThan(body.to);
    }
    // The watcher is a class of its own, after SceneDelegate's closing brace, at the file's end.
    const watcher = at(`${windowControls.MARKER} (the watcher)`);
    expect(watcher).toBeGreaterThan(body.to);
    expect(at("private final class ViaFideiSafeAreaWatcher: UIView {")).toBeGreaterThan(watcher);
    // It calls back, and the call back clears the controls again.
    expect(out).toMatch(
      /let watcher = ViaFideiSafeAreaWatcher\(frame: window\.bounds\)\n\s+watcher\.onChange = \{ \[weak self\] in self\?\.clearWindowControls\(\) \}\n\s+window\.insertSubview\(watcher, at: 0\)\n/,
    );
  });

  it("clears them at connection, on becoming active, on every resize and when the safe area settles", () => {
    // Expo's own work runs first, unchanged (it makes the window and starts React Native).
    expect(out).toMatch(
      /override func scene\([^)]*willConnectTo session: UISceneSession,[^)]*\) \{\n\s+super\.scene\(scene, willConnectTo: session, options: connectionOptions\)\n/,
    );
    expect(out).toMatch(
      /override func sceneDidBecomeActive\(_ scene: UIScene\) \{\n\s+clearWindowControls\(\)\n\s+super\.sceneDidBecomeActive\(scene\)\n/,
    );
    expect(out).toMatch(
      /@available\(iOS 26\.0, \*\)\n\s+@objc\(windowScene:didUpdateEffectiveGeometry:\)\n\s+func windowScene\(\n\s+_ windowScene: UIWindowScene,\n\s+didUpdateEffectiveGeometry previousEffectiveGeometry: UIWindowScene\.Geometry\n\s+\) \{\n\s+clearWindowControls\(\)/,
    );
    // The watcher lies behind the app, takes no touches and is hidden from VoiceOver.
    expect(out).toContain("window.insertSubview(watcher, at: 0)");
    expect(out).toContain("isUserInteractionEnabled = false");
    expect(out).toContain("isAccessibilityElement = false");
    expect(out).toContain("accessibilityElementsHidden = true");
    expect(out).toMatch(
      /override func safeAreaInsetsDidChange\(\) \{\n\s+super\.safeAreaInsetsDidChange\(\)\n\s+DispatchQueue\.main\.async \{ \[weak self\] in self\?\.onChange\?\(\) \}\n/,
    );
    // Once, however often prebuild runs; and never on a file it does not know.
    expect(windowControls.addWindowControls(out)).toBe(out);
    expect(() =>
      windowControls.addWindowControls(template.replace("ExpoAppSceneDelegate", "Other")),
    ).toThrow("no longer has the shape");
  });

  it("is registered, and its prebuild step rewrites the generated SceneDelegate.swift", async () => {
    expect(appConfig().plugins).toContain("./plugins/withIosWindowControls");
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "vf-window-controls-"));
    try {
      const source = path.join(root, "ios", "ViaFidei");
      fs.mkdirSync(source, { recursive: true });
      fs.writeFileSync(path.join(source, "AppDelegate.swift"), "// generated\n");
      fs.writeFileSync(path.join(source, "SceneDelegate.swift"), template);
      const config = windowControls({ name: "Via Fidei", slug: "viafidei" });
      const dangerous = (
        config as unknown as { mods: { ios: { dangerous: (c: object) => Promise<object> } } }
      ).mods.ios.dangerous;
      await dangerous({
        ...config,
        modRequest: {
          projectRoot: root,
          platformProjectRoot: path.join(root, "ios"),
          platform: "ios",
          modName: "dangerous",
          introspect: false,
        },
        modResults: null,
      });
      expect(fs.readFileSync(path.join(source, "SceneDelegate.swift"), "utf8")).toBe(out);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
