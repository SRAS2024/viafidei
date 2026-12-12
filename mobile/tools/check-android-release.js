#!/usr/bin/env node
// Checks the Android release build (ported from Help's tools/check-android-release.js):
// - the packaged manifest has no screen-orientation lock, no NFC permission, no
//   USE_EXACT_ALARM (reminders ask for SCHEDULE_EXACT_ALARM instead), and no
//   foreground-service type except mediaPlayback (expo-audio's background praying, which
//   Play asks a declaration for: "Pray along keeps playing with the screen locked");
// - that mediaPlayback service IS declared (expo-audio's AudioControlsService), with
//   FOREGROUND_SERVICE_MEDIA_PLAYBACK, so Pray along keeps playing behind the lock screen
//   and the Play Console declaration (store/google-play.md) matches the build;
// - the App Links filter lists /verify-email (the verification email's link opens the app);
// - its uses-permission entries are exactly tools/android-permissions.txt;
// - R8 kept what libraries reach only by reflection or from C++ (from the mapping file);
// - R8 shrank, obfuscated and optimized enough of the code for Google Play (from R8's own
//   report, the r8.json inside the bundle that Play reads);
// - the phone's storage was built with the room that plugins/withAndroidStorageSize.js asks for
//   (from the constant that AsyncStorage's build compiled: R8 leaves nothing to read of it).
// Usage: node tools/check-android-release.js [--android <dir>] [--write-permissions]
const fs = require("fs");
const path = require("path");
const { STORAGE_MB } = require("../plugins/withAndroidStorageSize");

const ROOT = path.join(__dirname, "..");
const ALLOW_LIST = path.join(__dirname, "android-permissions.txt");
const MANIFESTS = [
  "app/build/intermediates/packaged_manifests/release/processReleaseManifestForPackage/AndroidManifest.xml",
  "app/build/intermediates/merged_manifests/release/processReleaseManifest/AndroidManifest.xml",
];
const MAPPING = "app/build/outputs/mapping/release/mapping.txt";
const R8_REPORT = "app/build/intermediates/r8_metadata/release/minifyReleaseWithR8/r8-metadata.dat";
const STORAGE_BUILD_CONFIG = path.join(
  ROOT,
  "node_modules/@react-native-async-storage/async-storage/android/build/generated/source/buildConfig/release/com/reactnativecommunity/asyncstorage/BuildConfig.java",
);
// Android vitals, "DEX code optimization": below this, from February 2027, an app may lose
// visibility on Play and the right to publish. 1.3.0 had 0% optimized.
const PLAY_MINIMUM_PERCENT = 25;
const KEPT_CONSTRUCTORS = [
  [
    "expo.modules.kotlin.exception.JavaScriptEvaluateException",
    "void <init>(java.lang.String,java.lang.String)",
  ],
  ["androidx.work.impl.WorkDatabase_Impl", "void <init>()"],
];

function checkManifest(xml) {
  const problems = [];
  const clean = xml.replace(/<!--[\s\S]*?-->/g, "");
  if (/android:screenOrientation/.test(clean))
    problems.push("an orientation lock (Play flags it on tablets and foldables)");
  if (/android\.permission\.NFC\b/.test(clean)) problems.push("the NFC permission");
  if (/android\.permission\.USE_EXACT_ALARM\b/.test(clean))
    problems.push(
      "USE_EXACT_ALARM (Play allows it only for alarm-clock and calendar apps; SCHEDULE_EXACT_ALARM is asked instead)",
    );
  for (const m of clean.matchAll(/android:foregroundServiceType="([^"]*)"/g)) {
    for (const type of m[1].split("|")) {
      if (type !== "mediaPlayback")
        problems.push(`a foreground-service type "${type}" (only mediaPlayback is declared)`);
    }
  }
  const media = [...clean.matchAll(/<service\b[^>]*>/g)]
    .map((m) => m[0])
    .filter((tag) => /android:name="([^"]*AudioControlsService)"/.test(tag));
  if (!media.some((tag) => /android:foregroundServiceType="mediaPlayback"/.test(tag)))
    problems.push(
      "no mediaPlayback foreground service (expo-audio's AudioControlsService): Pray along would stop when the screen locks",
    );
  if (!/android\.permission\.FOREGROUND_SERVICE_MEDIA_PLAYBACK\b/.test(clean))
    problems.push("the FOREGROUND_SERVICE_MEDIA_PLAYBACK permission is missing");
  // The verification email's "Verify email" link opens the app (docs/api-v1.md §1.3, §7.6):
  // an autoVerify https filter on etviafidei.com must list the path itself.
  const appLinks = [
    ...clean.matchAll(
      /<intent-filter\b[^>]*android:autoVerify="true"[^>]*>([\s\S]*?)<\/intent-filter>/g,
    ),
  ]
    .map((m) => m[1])
    .join("\n");
  if (
    !/<data\b[^>]*android:host="etviafidei\.com"[^>]*android:path="\/verify-email"/.test(
      appLinks,
    ) &&
    !/<data\b[^>]*android:path="\/verify-email"[^>]*android:host="etviafidei\.com"/.test(appLinks)
  )
    problems.push(
      "no App Link for https://etviafidei.com/verify-email (the email's Verify email link)",
    );
  const permissions = [
    ...clean.matchAll(/<uses-permission(?:-sdk-23)?\s[^>]*android:name="([^"]+)"/g),
  ].map((m) => m[1]);
  return { problems, permissions: [...new Set(permissions)].sort() };
}

/** The three percentages Play takes from R8's report, each of which must reach its minimum. */
function checkR8Report(json) {
  let stats;
  try {
    stats = JSON.parse(json).stats ?? {};
  } catch {
    return { problems: ["R8's report is not JSON"], done: {} };
  }
  const done = {
    shrunk: 100 - stats.noShrinkingPercentage,
    obfuscated: 100 - stats.noObfuscationPercentage,
    optimized: 100 - stats.noOptimizationPercentage,
  };
  const problems = Object.entries(done)
    .filter(([, percent]) => !(percent >= PLAY_MINIMUM_PERCENT))
    .map(
      ([what, percent]) =>
        `${Number.isNaN(percent) ? "an unknown part" : `only ${percent.toFixed(1)}%`} of the code is ${what} (Play asks for ${PLAY_MINIMUM_PERCENT}%)`,
    );
  return { problems, done };
}

/** How much the app may keep on the phone, from what AsyncStorage's own build compiled. */
function checkStorageSize(java) {
  const megabytes = Number(/\bAsyncStorage_db_size\s*=\s*(\d+)L/.exec(java)?.[1] ?? 0);
  return {
    megabytes,
    problems:
      megabytes === STORAGE_MB
        ? []
        : [`the phone's storage ends at ${megabytes || "an unknown number of"} MB (${STORAGE_MB})`],
  };
}

function main() {
  const args = process.argv.slice(2);
  const androidDir = args.includes("--android")
    ? args[args.indexOf("--android") + 1]
    : path.join(ROOT, "android");
  const manifest = MANIFESTS.map((m) => path.join(androidDir, m)).find((f) => fs.existsSync(f));
  if (!manifest) {
    console.error("No release manifest: build the release first.");
    process.exit(1);
  }
  const { problems, permissions } = checkManifest(fs.readFileSync(manifest, "utf8"));
  if (args.includes("--write-permissions")) {
    fs.writeFileSync(ALLOW_LIST, permissions.join("\n") + "\n");
    console.log(`Wrote ${permissions.length} permissions to ${path.relative(ROOT, ALLOW_LIST)}`);
  } else {
    const allowed = fs.existsSync(ALLOW_LIST)
      ? fs
          .readFileSync(ALLOW_LIST, "utf8")
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l && !l.startsWith("#"))
      : [];
    for (const p of permissions) if (!allowed.includes(p)) problems.push(`a new permission ${p}`);
    for (const p of allowed) if (!permissions.includes(p)) problems.push(`a lost permission ${p}`);
  }
  const mappingFile = path.join(androidDir, MAPPING);
  if (fs.existsSync(mappingFile)) {
    const mapping = fs.readFileSync(mappingFile, "utf8");
    for (const [cls, member] of KEPT_CONSTRUCTORS) {
      const escaped = cls.replace(/[.$]/g, (c) => `\\${c}`);
      const block = mapping.match(
        new RegExp(`^${escaped} -> [^\\n]*\\n((?:(?:[ \\t]+|#)[^\\n]*\\n)*)`, "m"),
      );
      if (!block) continue; // not in this app
      if (!block[1].includes(member)) problems.push(`R8 dropped ${cls} ${member}`);
    }
  } else problems.push("no R8 mapping file (is minify on?)");
  const reportFile = path.join(androidDir, R8_REPORT);
  let r8 = "";
  if (fs.existsSync(reportFile)) {
    const report = checkR8Report(fs.readFileSync(reportFile, "utf8"));
    problems.push(...report.problems);
    r8 = Object.entries(report.done)
      .map(([what, percent]) => `${percent.toFixed(1)}% ${what}`)
      .join(", ");
  } else problems.push("no report from R8 (is minify on?)");
  problems.push(
    ...checkStorageSize(
      fs.existsSync(STORAGE_BUILD_CONFIG) ? fs.readFileSync(STORAGE_BUILD_CONFIG, "utf8") : "",
    ).problems,
  );
  if (problems.length) {
    console.error(`Android release check failed:\n- ${problems.join("\n- ")}`);
    process.exit(1);
  }
  console.log(
    `Android release check passed (${permissions.length} permissions, code ${r8}, ${STORAGE_MB} MB of storage, ${path.relative(ROOT, manifest)}).`,
  );
}

if (require.main === module) main();
module.exports = { checkManifest, checkR8Report, checkStorageSize };
