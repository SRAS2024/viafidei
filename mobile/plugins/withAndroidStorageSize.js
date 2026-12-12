// How much the app may keep on an Android phone (src/store/phone.ts).
//
// AsyncStorage keeps every store of the app in one database and, unless the build says
// otherwise, stops it at 6 MB for everything together: a member's journals, goals, favorites
// and saved readings would then no longer be kept. Via Fidei puts no end to what a member may
// write, so the database may grow to this size; the phone's own free space is the real limit.
// The library reads the number from Gradle's properties and compiles it in, and after every
// release build tools/check-android-release.js reads it from what was compiled.
const { withGradleProperties } = require("expo/config-plugins");

const PROPERTY = "AsyncStorage_db_size_in_MB";
const STORAGE_MB = 1024;

function setStorageSize(properties) {
  const others = properties.filter((item) => !(item.type === "property" && item.key === PROPERTY));
  return [...others, { type: "property", key: PROPERTY, value: String(STORAGE_MB) }];
}

module.exports = function withAndroidStorageSize(config) {
  return withGradleProperties(config, (mod) => {
    mod.modResults = setStorageSize(mod.modResults);
    return mod;
  });
};

module.exports.PROPERTY = PROPERTY;
module.exports.STORAGE_MB = STORAGE_MB;
module.exports.setStorageSize = setStorageSize;
