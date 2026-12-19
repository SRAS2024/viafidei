// Keeps the header clear of an iPad window's controls.
//
// iPadOS 26 and later draw a window's controls (close, minimise, zoom: the
// three dots) over its top-left corner when the app runs in a window narrower
// than the screen (Windowed Apps, a third or half of the screen). React Native
// lays out by the safe area, which leaves the controls out, so the header's
// Back button sat under them: Back could not be seen, a tap on it opened the
// controls, and on a tab root they covered the start of the Via Fidei mark
// (v1.5 device check, iPad finding 2).
//
// The safe area adapted to the window's corners clears the controls. What it
// adds at the top is given to the root view controller as extra safe area, so
// the safe area React Native reads includes the controls and every header
// moves below them. Brought over from Help's SceneDelegate
// (clearWindowControls), with one difference: only in a compact-width window,
// where the tab bar is at the bottom and the header at the top. In a
// regular-width window the system's floating tab bar is at the top, clear of
// the controls, with the header below it; Help's rule there moved the tab bar
// and the whole page 43 pt down (seen on the iPad, a 693 pt window). There the
// safe area is left alone and the same height is handed to React through the
// local module modules/window-controls (WindowControls.setUncoveredTop): a
// header with no tab bar above it (signed out: Log in, Create account) adds it
// itself (src/shell/windowControls.ts). A window as large as the screen hands
// React nothing (no controls are drawn over it; its corner-adapted top only
// clears the screen's rounded corner). Before iPadOS 26 nothing changes; an
// iPhone is never touched.
//
// `ios/` is generated (CNG): this plugin writes the code into Expo's generated
// SceneDelegate.swift (the one scene of UIApplicationSceneManifest) at every
// prebuild.
const fs = require("fs");
const path = require("path");
const { IOSConfig, withDangerousMod } = require("expo/config-plugins");

const MARKER = "// viafidei: window controls clear the header";
const ANCHOR = "  // Extension point for config plugins.\n";

const CODE = `
  ${MARKER}
  // iPadOS 26 and later draw a window's controls over its top-left corner in
  // a window narrower than the screen. The safe area adapted to the window's
  // corners clears them; in a compact-width window what it adds at the top goes
  // to the root view controller as extra safe area, which React Native reads,
  // so the header (its Back button, the mark) sits below the controls. In a
  // regular-width window (the tab bar on top) it goes to React instead, for the
  // headers with no tab bar above them. Full screen, earlier iPadOS and every
  // iPhone add nothing.
  override func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    super.scene(scene, willConnectTo: session, options: connectionOptions)
    if let window = window {
      // The window's safe area can settle after the scene has become active,
      // with no change of geometry to say so: clear the controls again then.
      let watcher = ViaFideiSafeAreaWatcher(frame: window.bounds)
      watcher.onChange = { [weak self] in self?.clearWindowControls() }
      window.insertSubview(watcher, at: 0)
    }
    clearWindowControls()
  }

  override func sceneDidBecomeActive(_ scene: UIScene) {
    clearWindowControls()
    super.sceneDidBecomeActive(scene)
  }

  // The window was resized or moved, or its controls came or went.
  @available(iOS 26.0, *)
  @objc(windowScene:didUpdateEffectiveGeometry:)
  func windowScene(
    _ windowScene: UIWindowScene,
    didUpdateEffectiveGeometry previousEffectiveGeometry: UIWindowScene.Geometry
  ) {
    clearWindowControls()
  }

  private func clearWindowControls() {
    guard #available(iOS 26.0, *), let window = window, let root = window.rootViewController else {
      return
    }
    // Read from the window, which the extra safe area does not change. Only
    // a compact-width window (about a third of the screen) puts the header at
    // the top of every page: a regular-width one shows the system's floating
    // tab bar there, which UIKit keeps clear of the controls, and the header
    // below it, so extra safe area would only move the tab bar and the page
    // down. There the height goes to React (modules/window-controls), and only
    // a header with no tab bar above it moves. A window as large as the screen
    // (full screen, or a window zoomed to fill it) shows no controls over the
    // app, yet its corner-adapted top still clears the screen's rounded corner
    // (21 pt on the iPad): nothing moves there.
    var extra: CGFloat = 0
    var uncovered: CGFloat = 0
    if window.traitCollection.userInterfaceIdiom == .pad {
      let adapted = window.edgeInsets(for: .safeArea(cornerAdaptation: .vertical))
      let controls = max(0, adapted.top - window.safeAreaInsets.top)
      let fillsScreen = window.windowScene.map { window.bounds.size == $0.screen.bounds.size } ?? true
      if window.traitCollection.horizontalSizeClass == .compact {
        extra = controls
      } else if !fillsScreen {
        uncovered = controls
      }
    }
    if root.additionalSafeAreaInsets.top != extra {
      root.additionalSafeAreaInsets.top = extra
    }
    WindowControls.setUncoveredTop(Double(uncovered))
  }
`;

const WATCHER = `
${MARKER} (the watcher)
/// Says when the window's safe area has changed, a turn of the main queue
/// later (the corner-adapted safe area catches up a moment after the plain
/// one). It lies behind the app's root view, draws nothing, takes no touches
/// and is not seen by VoiceOver.
private final class ViaFideiSafeAreaWatcher: UIView {
  var onChange: (() -> Void)?

  override init(frame: CGRect) {
    super.init(frame: frame)
    autoresizingMask = [.flexibleWidth, .flexibleHeight]
    backgroundColor = .clear
    isUserInteractionEnabled = false
    isAccessibilityElement = false
    accessibilityElementsHidden = true
  }

  required init?(coder: NSCoder) {
    return nil
  }

  override func safeAreaInsetsDidChange() {
    super.safeAreaInsetsDidChange()
    DispatchQueue.main.async { [weak self] in self?.onChange?() }
  }
}
`;

/** Adds the window-controls code to Expo's generated SceneDelegate.swift, once. */
function addWindowControls(source) {
  if (source.includes(MARKER)) return source;
  if (
    !source.includes("class SceneDelegate: ExpoAppSceneDelegate {\n") ||
    !/^internal import Expo$/m.test(source) ||
    !source.includes(ANCHOR) ||
    /func scene\(|func sceneDidBecomeActive\(|didUpdateEffectiveGeometry/.test(source)
  ) {
    throw new Error(
      "withIosWindowControls: SceneDelegate.swift no longer has the shape this plugin edits",
    );
  }
  let out = source.replace(ANCHOR, `${ANCHOR}${CODE}`);
  // UIKit by name: the generated file imports only Expo. WindowControls is the
  // local module (modules/window-controls), imported as autolinking imports it.
  out = out.replace(
    /^(internal import Expo\n)/m,
    `$1${/^import UIKit$/m.test(out) ? "" : "import UIKit\n"}internal import WindowControls\n`,
  );
  out = `${out.replace(/\n*$/, "\n")}${WATCHER}`;
  return out;
}

module.exports = function withIosWindowControls(config) {
  return withDangerousMod(config, [
    "ios",
    async (mod) => {
      const file = path.join(
        IOSConfig.Paths.getSourceRoot(mod.modRequest.projectRoot),
        "SceneDelegate.swift",
      );
      if (!fs.existsSync(file)) {
        throw new Error(`withIosWindowControls: no SceneDelegate.swift at ${file}`);
      }
      fs.writeFileSync(file, addWindowControls(fs.readFileSync(file, "utf8")));
      return mod;
    },
  ]);
};

module.exports.MARKER = MARKER;
module.exports.addWindowControls = addWindowControls;
