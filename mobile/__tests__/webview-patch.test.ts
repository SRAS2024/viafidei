/**
 * The parish web view's Android patch (DESIGN-1.1 §6.4 D4) is applied to the installed
 * react-native-webview: a skipped postinstall (patch-package) cannot ship unnoticed.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

const ANDROID = path.join(
  __dirname,
  "..",
  "node_modules",
  "react-native-webview",
  "android",
  "src",
  "main",
  "java",
  "com",
  "reactnativecommunity",
  "webview",
);
const read = (file: string) => readFileSync(path.join(ANDROID, file), "utf8");

describe("the react-native-webview patch", () => {
  it("is the installed version it was made for", () => {
    const pkg = JSON.parse(
      readFileSync(
        path.join(__dirname, "..", "node_modules", "react-native-webview", "package.json"),
        "utf8",
      ),
    ) as { version: string };
    expect(pkg.version).toBe("14.0.1");
    expect(
      readFileSync(
        path.join(__dirname, "..", "patches", "react-native-webview+14.0.1.patch"),
        "utf8",
      ),
    ).toContain("viafidei-patch");
  });

  it("tells each load's frame and whether a person started it (isTopFrame + hasGesture)", () => {
    const client = read("RNCWebViewClient.java");
    expect(client).toContain("viafidei-patch: isTopFrame + hasGesture");
    expect(client).toContain('event.putBoolean("isTopFrame", isTopFrame)');
    expect(client).toContain("request.isForMainFrame(), request.hasGesture()");
  });

  it("opens downloads outside instead of saving them (no DownloadManager)", () => {
    const manager = read("RNCWebViewManagerImpl.kt");
    expect(manager).toContain("viafidei-patch: downloads open outside");
    expect(manager).toContain("TopOpenWindowEvent(reactTag, event)");
    expect(manager).not.toContain("module.downloadFile(");
  });
});
