/**
 * iOS's magic tap (1.3.1, A2.2: it skips the cathedral entering). React Native 0.88's view
 * config sends a view's handler as `onMagicTap`, but its native view (AccessibilityProps.cpp,
 * RCTViewComponentView.mm) hands the tap over only when it is told `onAccessibilityMagicTap`:
 * without the patch the magic tap never reaches the app. A skipped postinstall (patch-package)
 * cannot ship unnoticed.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

const RN = path.join(__dirname, "..", "node_modules", "react-native");

describe("the react-native patch for the magic tap", () => {
  it("is the installed version it was made for", () => {
    const pkg = JSON.parse(readFileSync(path.join(RN, "package.json"), "utf8")) as {
      version: string;
    };
    expect(pkg.version).toBe("0.88.0");
    expect(
      readFileSync(path.join(__dirname, "..", "patches", "react-native+0.88.0.patch"), "utf8"),
    ).toContain("viafidei-patch");
  });

  it("the native view reads onAccessibilityMagicTap, and the iOS view config now lets it through", () => {
    const native = readFileSync(
      path.join(
        RN,
        "ReactCommon",
        "react",
        "renderer",
        "components",
        "view",
        "AccessibilityProps.cpp",
      ),
      "utf8",
    );
    expect(native).toContain('"onAccessibilityMagicTap"');
    const config = readFileSync(
      path.join(RN, "Libraries", "NativeComponent", "BaseViewConfig.ios.js"),
      "utf8",
    );
    expect(config).toContain("viafidei-patch");
    expect(config).toMatch(/^\s*onAccessibilityMagicTap: true,$/m);
    // The tap still arrives as onMagicTap.
    expect(config).toContain("registrationName: 'onMagicTap'");
  });
});
