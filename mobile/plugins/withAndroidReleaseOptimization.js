// Turns on R8 for Android release builds: code shrinking, obfuscation, optimization and
// resource shrinking (ported from Help's plugin, without its Stripe rules: Via Fidei has no
// Stripe).
//
// Play's Android vitals ask for it: from February 2027 an app with less than 25% of its code
// shrunk, obfuscated or optimized may lose visibility and the right to publish. Up to 1.3.0
// this file switched the optimization off ("-dontoptimize", as Help shipped), which Play
// counted as 0%; it is on now, as in Expo's own template. The download gets smaller, and the
// bundle carries R8's mapping file for readable crash stacks. Debug builds are untouched.
// Help's traps with AGP 9 apply here too (see each rule): after every release build
// tools/check-android-release.js reads R8's mapping file for what libraries reach only by
// reflection, and R8's own numbers for Play's three percentages.
const fs = require("fs");
const path = require("path");
const { withDangerousMod, withGradleProperties } = require("expo/config-plugins");

const PROPERTIES = {
  "android.enableMinifyInReleaseBuilds": "true",
  "android.enableShrinkResourcesInReleaseBuilds": "true",
  // R8 over the whole app thrashes in the template's 2 GB heap.
  "org.gradle.jvmargs": "-Xmx6144m -XX:MaxMetaspaceSize=1024m",
  // AGP 9 turned this on: a keep rule naming a class without members then keeps only the
  // class, not its no-argument constructor, and Help 1.5.1 (7) crashed at launch on
  // WorkManager's WorkDatabase_Impl. Off, R8 keeps those constructors (AGP 11 removes it).
  "android.r8.strictFullModeForKeepRules": "false",
};

const RULES_MARKER = "# viafidei: release optimization";

const EXTRA_RULES = [
  "-keepattributes SourceFile,LineNumberTable",
  "-renamesourcefileattribute SourceFile",
  // expo-modules-core builds this exception from C++; nothing in Kotlin calls it.
  "-keepclassmembers class expo.modules.kotlin.exception.JavaScriptEvaluateException {",
  "    <init>(java.lang.String, java.lang.String);",
  "}",
  // The C++ side of Expo's worklets finds this field by name.
  "-keepclassmembers class expo.modules.kotlin.jni.worklets.WorkletNativeRuntime {",
  "    com.facebook.jni.HybridData mHybridData;",
  "}",
  // An Expo error without an explicit code takes it from its class name.
  "-keepnames class * extends expo.modules.kotlin.exception.CodedException",
  // Expo Modules v2 turns JavaScript strings into these enums by reading their value field
  // by reflection (expo-sqlite's change events; expo-audio's and expo-notifications' options).
  "-keepclassmembers,allowobfuscation enum expo.modules.sqlite.SQLAction { !static <fields>; }",
  "-keepclassmembers,allowobfuscation enum expo.modules.audio.** { !static <fields>; }",
  "-keepclassmembers,allowobfuscation enum expo.modules.notifications.** { !static <fields>; }",
  // ShortcutBadger, under expo-notifications, creates each launcher's badger by reflection.
  "-keep class me.leolin.shortcutbadger.impl.** { <init>(...); }",
].join("\n");

function setReleaseProperties(properties) {
  const out = properties.filter(
    (item) =>
      !(item.type === "property" && Object.prototype.hasOwnProperty.call(PROPERTIES, item.key)),
  );
  for (const [key, value] of Object.entries(PROPERTIES)) out.push({ type: "property", key, value });
  return out;
}

function addReleaseRules(text) {
  if (text.includes(RULES_MARKER)) return text;
  return `${text.trimEnd()}\n\n${RULES_MARKER}\n${EXTRA_RULES}\n`;
}

module.exports = function withAndroidReleaseOptimization(config) {
  config = withGradleProperties(config, (mod) => {
    mod.modResults = setReleaseProperties(mod.modResults);
    return mod;
  });
  return withDangerousMod(config, [
    "android",
    async (mod) => {
      const file = path.join(mod.modRequest.platformProjectRoot, "app", "proguard-rules.pro");
      const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
      fs.writeFileSync(file, addReleaseRules(text));
      return mod;
    },
  ]);
};

module.exports.PROPERTIES = PROPERTIES;
module.exports.RULES_MARKER = RULES_MARKER;
module.exports.setReleaseProperties = setReleaseProperties;
module.exports.addReleaseRules = addReleaseRules;
