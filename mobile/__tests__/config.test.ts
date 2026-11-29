import type { ExpoConfig } from "expo/config";

import { MAX_SCALE } from "@/components/Text";
import { type } from "@/theme/tokens";

function load(variant: string | undefined): ExpoConfig {
  const before = process.env.APP_VARIANT;
  if (variant === undefined) delete process.env.APP_VARIANT;
  else process.env.APP_VARIANT = variant;
  try {
    let cfg: ExpoConfig | undefined;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require("../app.config") as {
        default: (ctx: { config: Partial<ExpoConfig> }) => ExpoConfig;
      };
      cfg = mod.default({ config: {} });
    });
    return cfg!;
  } finally {
    if (before === undefined) delete process.env.APP_VARIANT;
    else process.env.APP_VARIANT = before;
  }
}

describe("App Transport Security", () => {
  it("store builds are HTTPS-only, with no local-network exception", () => {
    const ats = load(undefined).ios?.infoPlist?.NSAppTransportSecurity as Record<string, boolean>;
    expect(ats).toEqual({ NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: false });
    expect(
      (load("production").ios?.infoPlist?.NSAppTransportSecurity as Record<string, boolean>)
        .NSAllowsLocalNetworking,
    ).toBe(false);
  });

  it("only a development build may reach the local network over HTTP", () => {
    const ats = load("development").ios?.infoPlist?.NSAppTransportSecurity as Record<
      string,
      boolean
    >;
    expect(ats).toEqual({ NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: true });
  });
});

describe("largest text sizes", () => {
  const largest = (role: keyof typeof type, scale = 3.2) =>
    type[role].size * Math.min(scale, MAX_SCALE[role] ?? Infinity);

  it("the page title stays the largest text, and each heading above the next", () => {
    for (const role of ["section", "subsection", "cardTitle", "lede", "meta", "label"] as const) {
      expect(largest(role)).toBeLessThan(largest("pageTitle"));
    }
    expect(largest("subsection")).toBeLessThan(largest("section"));
    expect(largest("cardTitle")).toBeLessThan(largest("subsection"));
  });

  it("reading text still grows fully", () => {
    expect(MAX_SCALE.body).toBeUndefined();
    expect(MAX_SCALE.prayer).toBeUndefined();
  });
});

describe("release plumbing", () => {
  it("the privacy manifest lists what sign-in and Support collect, none for tracking", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const config = require("../app.config").default({ config: {} } as never);
    const types = config.ios.privacyManifests.NSPrivacyCollectedDataTypes;
    expect(
      types.map((t: { NSPrivacyCollectedDataType: string }) => t.NSPrivacyCollectedDataType),
    ).toEqual([
      "NSPrivacyCollectedDataTypeName",
      "NSPrivacyCollectedDataTypeEmailAddress",
      "NSPrivacyCollectedDataTypeUserID",
      "NSPrivacyCollectedDataTypeCustomerSupport",
      "NSPrivacyCollectedDataTypeOtherUserContent",
      "NSPrivacyCollectedDataTypeCoarseLocation",
    ]);
    expect(
      types.every(
        (t: { NSPrivacyCollectedDataTypeTracking: boolean }) =>
          !t.NSPrivacyCollectedDataTypeTracking,
      ),
    ).toBe(true);
    expect(config.plugins).toEqual(expect.arrayContaining(["./plugins/withAndroidReleaseSigning"]));
  });

  it("the signing plugin uses the upload key only when the environment names it", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { addReleaseSigning } = require("../plugins/withAndroidReleaseSigning");
    const gradle = `signingConfigs {\n        debug {\n            storeFile file('debug.keystore')\n        }\n    }\n    buildTypes {\n        release {\n            signingConfig signingConfigs.debug\n        }\n    }`;
    const out = addReleaseSigning(gradle);
    expect(out).toContain("System.getenv('VF_UPLOAD_STORE_FILE')");
    expect(out).toContain(
      "signingConfig System.getenv('VF_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug",
    );
    expect(addReleaseSigning(out)).toBe(out);
  });

  it("the release check allows only the media-playback foreground service", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { checkManifest } = require("../tools/check-android-release");
    expect(
      checkManifest('<service android:foregroundServiceType="mediaPlayback"/>').problems,
    ).toEqual([]);
    expect(
      checkManifest('<service android:foregroundServiceType="location"/>').problems,
    ).toHaveLength(1);
    expect(checkManifest('<activity android:screenOrientation="portrait"/>').problems).toHaveLength(
      1,
    );
  });

  it("exact reminders are asked for (SCHEDULE_EXACT_ALARM), never USE_EXACT_ALARM", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { checkManifest } = require("../tools/check-android-release");
    const use = checkManifest(
      '<uses-permission android:name="android.permission.USE_EXACT_ALARM"/>',
    );
    expect(use.problems).toHaveLength(1);
    const ask = checkManifest(
      '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM"/>',
    );
    expect(ask.problems).toEqual([]);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const config = require("../app.config").default({ config: {} } as never);
    expect(config.android.permissions).toContain("android.permission.SCHEDULE_EXACT_ALARM");
    expect(config.android.blockedPermissions).toContain("android.permission.USE_EXACT_ALARM");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require("fs") as typeof import("fs");
    const allowed = fs.readFileSync(`${__dirname}/../tools/android-permissions.txt`, "utf8");
    expect(allowed).toMatch(/^android\.permission\.SCHEDULE_EXACT_ALARM$/m);
    expect(allowed).not.toMatch(/^android\.permission\.USE_EXACT_ALARM$/m);
  });
});
