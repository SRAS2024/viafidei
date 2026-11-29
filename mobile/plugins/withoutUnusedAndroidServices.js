// Removes the foreground services expo-location adds to the Android manifest and Via Fidei
// never starts (ported from Help): LocationTaskService (background location; Via Fidei asks
// for an approximate location only while it is open) and LocationForegroundService (expo-
// location 58's experimental `next` API). Google Play asks every app that declares a
// foreground-service type to justify it; Via Fidei declares only mediaPlayback (pray along
// with the screen locked), which tools/check-android-release.js enforces.
const { AndroidConfig, withAndroidManifest } = require("expo/config-plugins");

const UNUSED_SERVICES = [
  "expo.modules.location.services.LocationTaskService",
  "expo.modules.location.next.locationForegroundService.LocationForegroundService",
];

function removeUnusedServices(manifest) {
  manifest.manifest.$ = manifest.manifest.$ || {};
  manifest.manifest.$["xmlns:tools"] = "http://schemas.android.com/tools";
  const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
  const services = (app.service || []).filter(
    (s) => !UNUSED_SERVICES.includes(s.$["android:name"]),
  );
  for (const name of UNUSED_SERVICES)
    services.push({ $: { "android:name": name, "tools:node": "remove" } });
  app.service = services;
  return manifest;
}

module.exports = function withoutUnusedAndroidServices(config) {
  return withAndroidManifest(config, (mod) => {
    mod.modResults = removeUnusedServices(mod.modResults);
    return mod;
  });
};

module.exports.UNUSED_SERVICES = UNUSED_SERVICES;
module.exports.removeUnusedServices = removeUnusedServices;
