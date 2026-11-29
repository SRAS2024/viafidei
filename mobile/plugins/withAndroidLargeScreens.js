// Keeps Android phones in portrait without locking tablets and foldables.
//
// app.json's "orientation": "portrait" writes android:screenOrientation into
// the manifest, which locks every Android device. From Android 16 the system
// ignores that lock on large screens anyway, and Google Play asks apps to drop
// it. This plugin removes it from MainActivity and instead asks for portrait at
// run time only when the screen is phone-sized (smallest width under 600dp),
// so a phone behaves exactly as before and a tablet follows the device. The
// iPhone build reads its orientation from app.json and is not touched.
// Ported from Help (plugins/withAndroidLargeScreens.js).
const { AndroidConfig, withAndroidManifest, withMainActivity } = require("expo/config-plugins");

const MARKER = "// viafidei: phones stay in portrait";
const PHONE_MAX_SMALLEST_WIDTH_DP = 600;

// Library screens that arrive locked to portrait (none in Via Fidei today; Help's
// ML Kit scanners are listed there). Kept as a list so a dependency that adds one
// is unlocked here, and tools/check-android-release.js fails on any lock.
const LIBRARY_PORTRAIT_ACTIVITIES = [];

/** Drops the orientation lock from the launcher activity and the library screens. */
function unlockActivities(manifest) {
  manifest.manifest.$ = manifest.manifest.$ || {};
  manifest.manifest.$["xmlns:tools"] = "http://schemas.android.com/tools";
  const main = AndroidConfig.Manifest.getMainActivityOrThrow(manifest);
  delete main.$["android:screenOrientation"];
  const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
  const activities = (app.activity || []).filter(
    (a) => !LIBRARY_PORTRAIT_ACTIVITIES.includes(a.$["android:name"]),
  );
  for (const name of LIBRARY_PORTRAIT_ACTIVITIES) {
    // Merged over the library's declaration: everything else stays as it is.
    activities.push({ $: { "android:name": name, "tools:remove": "android:screenOrientation" } });
  }
  app.activity = activities;
  return manifest;
}

const POLICY = `
  ${MARKER}
  private fun applyOrientationPolicy(configuration: Configuration) {
    // A phone stays in portrait, as it always has. A tablet or an unfolded
    // foldable follows the device: Android 16 requires it of large screens.
    val wanted =
      if (configuration.smallestScreenWidthDp < ${PHONE_MAX_SMALLEST_WIDTH_DP}) ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
      else ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
    if (requestedOrientation != wanted) requestedOrientation = wanted
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    // Folding or unfolding changes the smallest width without restarting.
    applyOrientationPolicy(newConfig)
  }
`;

/** Adds the run-time policy to the generated Kotlin MainActivity, once. */
function addOrientationPolicy(source) {
  if (source.includes(MARKER)) return source;
  let out = source;
  for (const name of ["android.content.pm.ActivityInfo", "android.content.res.Configuration"]) {
    if (!out.includes(`import ${name}\n`)) {
      out = out.replace(/^(package [^\n]+\n)/, `$1import ${name}\n`);
    }
  }
  // Ask before the first frame, so a phone opens in portrait.
  out = out.replace(
    /(\n(\s*)super\.onCreate\()/,
    "\n$2applyOrientationPolicy(resources.configuration)$1",
  );
  // Then the method itself, just inside the class.
  out = out.replace(/(class MainActivity : ReactActivity\(\) \{\n)/, `$1${POLICY}\n`);
  if (!out.includes("applyOrientationPolicy(resources.configuration)") || !out.includes(MARKER)) {
    throw new Error(
      "withAndroidLargeScreens: MainActivity.kt no longer has the shape this plugin edits",
    );
  }
  return out;
}

module.exports = function withAndroidLargeScreens(config) {
  config = withAndroidManifest(config, (mod) => {
    mod.modResults = unlockActivities(mod.modResults);
    return mod;
  });
  return withMainActivity(config, (mod) => {
    if (mod.modResults.language !== "kt") {
      throw new Error("withAndroidLargeScreens: expected a Kotlin MainActivity");
    }
    mod.modResults.contents = addOrientationPolicy(mod.modResults.contents);
    return mod;
  });
};

module.exports.MARKER = MARKER;
module.exports.PHONE_MAX_SMALLEST_WIDTH_DP = PHONE_MAX_SMALLEST_WIDTH_DP;
module.exports.LIBRARY_PORTRAIT_ACTIVITIES = LIBRARY_PORTRAIT_ACTIVITIES;
module.exports.unlockActivities = unlockActivities;
module.exports.addOrientationPolicy = addOrientationPolicy;
