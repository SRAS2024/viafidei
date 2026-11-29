#!/bin/bash
# Builds the signed Android App Bundle for Google Play (ported from Help):
#   release/android/viafidei-<versionName>-<versionCode>.aab
#
# The upload key lives outside the repository at ~/.viafidei-android/viafidei-upload.jks
# (PKCS12, alias viafidei-upload); its password is ONLY in the login Keychain under the
# service "Via Fidei Android upload key". Both reach Gradle through the environment for
# this build alone (plugins/withAndroidReleaseSigning.js reads them). Never printed.
# Heavy: run it through ~/.viafidei-ops/heavy.sh.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}"
export ANDROID_HOME="${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}"
export VF_UPLOAD_STORE_FILE="${VF_UPLOAD_STORE_FILE:-$HOME/.viafidei-android/viafidei-upload.jks}"
export VF_UPLOAD_KEY_ALIAS="${VF_UPLOAD_KEY_ALIAS:-viafidei-upload}"
TASK="${1:-bundleRelease}" # or assembleRelease for an installable APK

if [ ! -f "$VF_UPLOAD_STORE_FILE" ]; then
  echo "Upload key not found at $VF_UPLOAD_STORE_FILE" >&2
  exit 1
fi
if [ -z "${VF_UPLOAD_STORE_PASSWORD:-}" ]; then
  VF_UPLOAD_STORE_PASSWORD="$(security find-generic-password -s "Via Fidei Android upload key" -a "$VF_UPLOAD_KEY_ALIAS" -w)"
fi
export VF_UPLOAD_STORE_PASSWORD

# android/ is generated, never committed. Prebuild rewrites package.json's scripts; keep ours.
cp package.json "${TMPDIR:-/tmp}/viafidei-package.json"
CI=1 npx expo prebuild --platform android --clean --no-install
cp "${TMPDIR:-/tmp}/viafidei-package.json" package.json
echo "sdk.dir=$ANDROID_HOME" > android/local.properties

(cd android && ./gradlew --no-daemon "$TASK" ${GRADLE_ARGS:-})

node tools/check-android-release.js

if [ "$TASK" = "bundleRelease" ]; then
  OUT_SRC=android/app/build/outputs/bundle/release/app-release.aab
else
  OUT_SRC=android/app/build/outputs/apk/release/app-release.apk
fi
VERSION="$(CI=1 npx expo config --type public --json | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const c=JSON.parse(s);process.stdout.write(c.version+'-'+c.android.versionCode)})")"
mkdir -p release/android
OUT="release/android/viafidei-$VERSION.${OUT_SRC##*.}"
cp "$OUT_SRC" "$OUT"

# Refuse to hand over a bundle that is not signed with the upload key.
if [ "${OUT##*.}" = "aab" ]; then
  SIGNER="$("$JAVA_HOME/bin/keytool" -printcert -jarfile "$OUT" | grep -m1 'Owner:' || true)"
else
  SIGNER="$("$ANDROID_HOME/build-tools/$(ls "$ANDROID_HOME/build-tools" | sort -V | tail -1)/apksigner" verify --print-certs "$OUT" | grep -m1 'certificate DN' || true)"
fi
case "$SIGNER" in
  *"Android Debug"*|"") echo "Not signed with the upload key: $SIGNER" >&2; exit 1 ;;
esac
echo "Signed: $OUT"
echo "$SIGNER"
