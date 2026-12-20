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
  it("the privacy manifest mirrors the App Privacy answers, none for tracking", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const config = require("../app.config").default({ config: {} } as never);
    type Entry = {
      NSPrivacyCollectedDataType: string;
      NSPrivacyCollectedDataTypeLinked: boolean;
      NSPrivacyCollectedDataTypeTracking: boolean;
    };
    const types: Entry[] = config.ios.privacyManifests.NSPrivacyCollectedDataTypes;
    const names = (linked: boolean) =>
      types
        .filter((t) => t.NSPrivacyCollectedDataTypeLinked === linked)
        .map((t) => t.NSPrivacyCollectedDataType);
    // mobile/store/app-store-privacy.md: "Data linked to you" and "Data not linked to you".
    expect(names(true)).toEqual([
      "NSPrivacyCollectedDataTypeName",
      "NSPrivacyCollectedDataTypeEmailAddress",
      "NSPrivacyCollectedDataTypeUserID",
      "NSPrivacyCollectedDataTypeDeviceID",
      "NSPrivacyCollectedDataTypeCustomerSupport",
      "NSPrivacyCollectedDataTypeOtherUserContent",
      "NSPrivacyCollectedDataTypeOtherDiagnosticData",
      "NSPrivacyCollectedDataTypePhotosorVideos",
      // 1.4: the days prayed (the prayer streak) are kept with the account.
      "NSPrivacyCollectedDataTypeOtherUsageData",
      // 1.5: the sacraments a member chooses to record (Holy Orders with its order) are kept with
      // the account: religious information, Apple's Sensitive Info.
      "NSPrivacyCollectedDataTypeSensitiveInfo",
    ]);
    expect(names(false)).toEqual([
      "NSPrivacyCollectedDataTypeCoarseLocation",
      "NSPrivacyCollectedDataTypeSearchHistory",
    ]);
    expect(
      types.find((t) => t.NSPrivacyCollectedDataType === "NSPrivacyCollectedDataTypeSensitiveInfo"),
    ).toEqual({
      NSPrivacyCollectedDataType: "NSPrivacyCollectedDataTypeSensitiveInfo",
      NSPrivacyCollectedDataTypeLinked: true,
      NSPrivacyCollectedDataTypeTracking: false,
      NSPrivacyCollectedDataTypePurposes: ["NSPrivacyCollectedDataTypePurposeAppFunctionality"],
    });
    // App Store Connect takes each type once, so linked and not linked never share one.
    expect(new Set(types.map((t) => t.NSPrivacyCollectedDataType)).size).toBe(types.length);
    expect(types).toHaveLength(12);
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

  /** What every release manifest has: Pray along's media service and its permission. */
  const APP_LINKS =
    '<intent-filter android:autoVerify="true" data-generated="true">' +
    '<action android:name="android.intent.action.VIEW"/>' +
    '<data android:scheme="https" android:host="etviafidei.com" android:pathPrefix="/prayers/"/>' +
    '<data android:scheme="https" android:host="etviafidei.com" android:path="/verify-email"/>' +
    '<category android:name="android.intent.category.BROWSABLE"/></intent-filter>';
  const MEDIA =
    '<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK"/>' +
    '<service android:name="expo.modules.audio.service.AudioControlsService" android:exported="false" android:foregroundServiceType="mediaPlayback"/>' +
    APP_LINKS;

  it("the verification email's link opens the app: /verify-email is in the App Links filter", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { checkManifest } = require("../tools/check-android-release");
    const without = checkManifest(MEDIA.replace(APP_LINKS, "")).problems;
    expect(without).toEqual([
      "no App Link for https://etviafidei.com/verify-email (the email's Verify email link)",
    ]);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const config = require("../app.config").default({ config: {} } as never);
    const filter = config.android.intentFilters[0];
    expect(filter.autoVerify).toBe(true);
    expect(filter.data).toContainEqual({
      scheme: "https",
      host: "etviafidei.com",
      path: "/verify-email",
    });
    // The detail pages are still claimed beside it.
    expect(filter.data).toContainEqual({
      scheme: "https",
      host: "etviafidei.com",
      pathPrefix: "/prayers/",
    });
  });

  it("the location purpose string names only what the app uses it for (finding parishes)", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const config = require("../app.config").default({ config: {} } as never);
    const location = config.plugins.find(
      (p: unknown) => Array.isArray(p) && p[0] === "expo-location",
    ) as [string, { locationWhenInUsePermission: string }];
    expect(location[1].locationWhenInUsePermission).not.toMatch(/calendar/i);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require("fs") as typeof import("fs");
    for (const l of ["en", "es", "fr", "it", "de", "pt", "pl", "la", "tl", "vi", "ko", "zh"]) {
      const strings = JSON.parse(fs.readFileSync(`${__dirname}/../locales/${l}.json`, "utf8"));
      expect(strings.ios.NSLocationWhenInUseUsageDescription).not.toMatch(
        /calend|kalend|lịch|전례력|日历|liturg/i,
      );
    }
  });

  it("the release check allows only the media-playback foreground service", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { checkManifest } = require("../tools/check-android-release");
    expect(checkManifest(MEDIA).problems).toEqual([]);
    expect(
      checkManifest(MEDIA + '<service android:foregroundServiceType="location"/>').problems,
    ).toHaveLength(1);
    expect(
      checkManifest(MEDIA + '<activity android:screenOrientation="portrait"/>').problems,
    ).toHaveLength(1);
  });

  it("the release check requires Pray along's mediaPlayback service (Play's declaration)", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { checkManifest } = require("../tools/check-android-release");
    const without = checkManifest("<application></application>").problems;
    expect(without.join(" ")).toMatch(/no mediaPlayback foreground service/);
    expect(without.join(" ")).toMatch(/FOREGROUND_SERVICE_MEDIA_PLAYBACK/);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const config = require("../app.config").default({ config: {} } as never);
    expect(config.android.permissions).toEqual(
      expect.arrayContaining([
        "android.permission.FOREGROUND_SERVICE",
        "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
      ]),
    );
    const audio = config.plugins.find(
      (p: unknown) => Array.isArray(p) && p[0] === "expo-audio",
    ) as [string, { enableBackgroundPlayback: boolean }];
    expect(audio[1].enableBackgroundPlayback).toBe(true);
  });

  it("R8 shrinks, obfuscates and optimizes the Android release, and the check holds Play's minimum", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const plugin = require("../plugins/withAndroidReleaseOptimization");
    const rules: string = plugin.addReleaseRules("");
    expect(rules).not.toMatch(/-dont(optimize|obfuscate|shrink)/);
    expect(plugin.PROPERTIES["android.enableMinifyInReleaseBuilds"]).toBe("true");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { checkR8Report } = require("../tools/check-android-release");
    const report = (shrinking: number, obfuscation: number, optimization: number) =>
      JSON.stringify({
        stats: {
          noShrinkingPercentage: shrinking,
          noObfuscationPercentage: obfuscation,
          noOptimizationPercentage: optimization,
        },
      });
    expect(checkR8Report(report(23.27, 23.47, 23.97)).problems).toEqual([]);
    // What Play said of 1.3.0.
    expect(checkR8Report(report(24, 24, 100)).problems).toEqual([
      "only 0.0% of the code is optimized (Play asks for 25%)",
    ]);
    expect(checkR8Report("{}").problems).toHaveLength(3);
    expect(checkR8Report("not json").problems).toHaveLength(1);
  });

  it("Android keeps more than AsyncStorage's 6 MB, and the check reads it from what was built", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const plugin = require("../plugins/withAndroidStorageSize");
    const others = [
      { type: "comment", value: "# Via Fidei" },
      { type: "property", key: "android.useAndroidX", value: "true" },
    ];
    const size = { type: "property", key: "AsyncStorage_db_size_in_MB", value: "1024" };
    expect(plugin.setStorageSize(others)).toEqual([...others, size]);
    // Said once, whatever was there before.
    const said = plugin.setStorageSize([{ ...size, value: "6" }, ...others]);
    expect(plugin.setStorageSize(said)).toEqual([...others, size]);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const config = require("../app.config").default({ config: {} } as never);
    expect(config.plugins).toContain("./plugins/withAndroidStorageSize");
    // The library reads that property, as a whole number of megabytes, and compiles it in.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require("fs") as typeof import("fs");
    const android = `${__dirname}/../node_modules/@react-native-async-storage/async-storage/android`;
    expect(fs.readFileSync(`${android}/config.gradle`, "utf8")).toContain(
      `getPropertyOfDefault('${plugin.PROPERTY}', null)`,
    );
    expect(fs.readFileSync(`${android}/build.gradle`, "utf8")).toContain(
      'buildConfigField "Long", "AsyncStorage_db_size"',
    );
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { checkStorageSize } = require("../tools/check-android-release");
    const built = (mb: number) => `  public static final Long AsyncStorage_db_size = ${mb}L;`;
    expect(checkStorageSize(built(1024)).problems).toEqual([]);
    expect(checkStorageSize(built(6)).problems).toEqual([
      "the phone's storage ends at 6 MB (1024)",
    ]);
    expect(checkStorageSize("").problems).toHaveLength(1);
  });

  it("Android 15 lays a text out by its advances, as React Native measured it", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const plugin = require("../plugins/withAndroidTextWidth");
    const before = {
      resources: {
        $: {},
        style: [
          {
            $: { name: "AppTheme", parent: "Theme.AppCompat.DayNight.NoActionBar" },
            item: [{ $: { name: "colorPrimary" }, _: "@color/colorPrimary" }],
          },
        ],
      },
    };
    const off = [{ $: { name: "android:useBoundsForWidth", "tools:targetApi": "35" }, _: "false" }];
    const once = plugin.setTextWidth(structuredClone(before));
    expect(once.resources.style).toEqual([
      {
        $: { name: "AppTheme", parent: "Theme.AppCompat.DayNight.NoActionBar" },
        item: [
          { $: { name: "colorPrimary" }, _: "@color/colorPrimary" },
          { $: { name: "android:textViewStyle" }, _: "@style/ViaFideiText" },
          { $: { name: "editTextStyle" }, _: "@style/ViaFideiTextField" },
        ],
      },
      { $: { name: "ViaFideiText", parent: "@android:style/Widget.Material.TextView" }, item: off },
      { $: { name: "ViaFideiTextField", parent: "Widget.AppCompat.EditText" }, item: off },
    ]);
    // Said once, however often the plugin runs; and never on a theme that is not there.
    expect(plugin.setTextWidth(structuredClone(once))).toEqual(once);
    expect(() => plugin.setTextWidth({ resources: { $: {}, style: [] } })).toThrow("AppTheme");
    expect(load(undefined).plugins).toContain("./plugins/withAndroidTextWidth");
  });

  it("exact reminders are asked for (SCHEDULE_EXACT_ALARM), never USE_EXACT_ALARM", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { checkManifest } = require("../tools/check-android-release");
    const use = checkManifest(
      MEDIA + '<uses-permission android:name="android.permission.USE_EXACT_ALARM"/>',
    );
    expect(use.problems).toHaveLength(1);
    const ask = checkManifest(
      MEDIA + '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM"/>',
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

describe("1.1: version, purpose strings and the profile photo's permissions", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require("fs") as typeof import("fs");
  const LANGS = ["en", "es", "fr", "it", "de", "pt", "pl", "la", "tl", "vi", "ko", "zh"];
  const ios = (l: string) =>
    JSON.parse(fs.readFileSync(`${__dirname}/../locales/${l}.json`, "utf8")).ios as Record<
      string,
      string
    >;
  const LOCATION_SENTENCE =
    "When you tap “Parishes near me” or “Use my location”, Via Fidei sends your approximate location (about 1\u00a0km) to find parishes near you. It is not linked to your account.";

  it("is 1.5.1, iOS build 12, Android versionCode 12", () => {
    const config = load(undefined);
    expect(config.version).toBe("1.5.1");
    expect(config.ios?.buildNumber).toBe("12");
    expect(config.android?.versionCode).toBe(12);
  });

  it("the location words are the privacy label's sentence, in every language", () => {
    const config = load(undefined);
    const location = config.plugins!.find(
      (p: unknown) => Array.isArray(p) && p[0] === "expo-location",
    ) as [string, { locationWhenInUsePermission: string }];
    expect(location[1].locationWhenInUsePermission).toBe(LOCATION_SENTENCE);
    expect(ios("en").NSLocationWhenInUseUsageDescription).toBe(LOCATION_SENTENCE);
    for (const l of LANGS) {
      expect(ios(l).NSLocationWhenInUseUsageDescription).toMatch(/1\s?(km|公里)/);
      expect(ios(l).NSPhotoLibraryUsageDescription?.length).toBeGreaterThan(20);
    }
    // Translated, not copied: only English says it in English.
    const others = LANGS.filter((l) => l !== "en").map(
      (l) => ios(l).NSLocationWhenInUseUsageDescription,
    );
    expect(others).not.toContain(LOCATION_SENTENCE);
  });

  it("the photo comes from the system picker: no camera, no microphone, no media permissions", () => {
    const config = load(undefined);
    const picker = config.plugins!.find(
      (p: unknown) => Array.isArray(p) && p[0] === "expo-image-picker",
    ) as [string, Record<string, unknown>];
    expect(picker[1]).toEqual({
      photosPermission: "Via Fidei opens your photo library only when you choose a profile photo.",
      cameraPermission: false,
      microphonePermission: false,
    });
    expect(config.android?.blockedPermissions).toEqual(
      expect.arrayContaining([
        "android.permission.CAMERA",
        "android.permission.RECORD_AUDIO",
        "android.permission.READ_MEDIA_IMAGES",
        "android.permission.READ_MEDIA_VIDEO",
        "android.permission.READ_MEDIA_VISUAL_USER_SELECTED",
        "android.permission.READ_MEDIA_AUDIO",
      ]),
    );
    const allowed = fs.readFileSync(`${__dirname}/../tools/android-permissions.txt`, "utf8");
    expect(allowed).not.toMatch(/READ_MEDIA_|android\.permission\.CAMERA/);
  });

  it("the icon is the papyrus one: Android's two layers, the themed icon unchanged", () => {
    const config = load(undefined);
    expect(config.icon).toBe("./assets/images/icon.png");
    expect(config.android?.adaptiveIcon).toEqual({
      foregroundImage: "./assets/images/adaptive-foreground.png",
      backgroundImage: "./assets/images/adaptive-background.png",
      monochromeImage: "./assets/images/monochrome-icon.png",
    });
  });
});

describe("Android icons: a plain white outline of a Latin cross", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require("fs") as typeof import("fs");
  const root = `${__dirname}/..`;
  /** A PNG's width and height, read from its header. */
  const size = (file: string) => {
    const b = fs.readFileSync(`${root}/${file}`);
    return [b.readUInt32BE(16), b.readUInt32BE(20)];
  };

  it("the notification icon and the themed launcher layer are wired, drawn fresh as SVG", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const config = require("../app.config").default({ config: {} } as never);
    const notif = config.plugins.find(
      (p: unknown) => Array.isArray(p) && p[0] === "expo-notifications",
    ) as [string, { icon: string; color: string; enableRemoteNotifications: boolean }];
    expect(notif[1]).toMatchObject({
      icon: "./assets/images/notification-icon.png",
      color: "#1F3A8A",
      enableRemoteNotifications: false,
    });
    expect(config.android.adaptiveIcon.monochromeImage).toBe("./assets/images/monochrome-icon.png");
    expect(size("assets/images/notification-icon.png")).toEqual([96, 96]);
    expect(size("assets/images/monochrome-icon.png")).toEqual([1024, 1024]);
    for (const svg of ["cross-outline.svg", "cross-outline-monochrome.svg"]) {
      const text = fs.readFileSync(`${root}/assets/images/${svg}`, "utf8");
      // White only, no strokes or colours, the same cross in both.
      expect(text).toContain('fill="#FFFFFF"');
      expect(text).not.toMatch(/stroke=|<image|<text/);
      expect(text).toContain("M9 2h6v5h5v6h-5v9H9v-9H4V7h5z M11 4v5H6v2h5v9h2v-9h5V9h-5V4z");
    }
  });
});
