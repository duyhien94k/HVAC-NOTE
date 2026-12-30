#!/usr/bin/env bash
# Build the Sổ Tay HVAC release APK locally (Linux/macOS/CI-like environments).
#
# Requirements:
#   - JDK 17 (javac on PATH or JAVA_HOME set)
#   - Android SDK with platform 35 + build-tools 35.0.0
#     (ANDROID_HOME or ANDROID_SDK_ROOT pointing at the SDK)
#   - python3
#
# The signing key is read from keystore/hvac_release_rsa2048.json. If it is
# missing a NEW key is generated for local testing only -- such an APK has a
# different signature and cannot update the published app. Release builds in
# CI require the existing key (see .github/workflows/build-apk.yml).
#
# Shared steps (version resolve, manifest patch, dex insertion, SHA256SUMS,
# size guard) live in scripts/resolve_version.py + scripts/build_common.py
# and are the SAME code the CI workflows run -- edit them there, not here.
# A shallow clone is refused by resolve_version.py (versionCode would go
# backwards); run `git fetch --unshallow` first.
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BUILD_DIR="$PROJECT_DIR/build"
DIST_DIR="$PROJECT_DIR/dist"
KEY_FILE="$PROJECT_DIR/keystore/hvac_release_rsa2048.json"

SDK_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [ -z "$SDK_ROOT" ]; then
  echo "ERROR: set ANDROID_HOME (or ANDROID_SDK_ROOT) to your Android SDK." >&2
  exit 1
fi
BT="$SDK_ROOT/build-tools/35.0.0"
ANDROID_JAR="$SDK_ROOT/platforms/android-35/android.jar"
for tool in "$BT/aapt2" "$BT/d8" "$BT/zipalign" "$ANDROID_JAR"; do
  if [ ! -e "$tool" ]; then
    echo "ERROR: missing $tool (install platform 35 + build-tools 35.0.0)." >&2
    exit 1
  fi
done
JAVAC="${JAVA_HOME:+$JAVA_HOME/bin/}javac"
command -v "$JAVAC" >/dev/null || { echo "ERROR: javac not found (install JDK 17)." >&2; exit 1; }

echo "==> [1/7] Cleaning build directory..."
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/res_compiled" "$BUILD_DIR/gen" "$BUILD_DIR/classes" "$DIST_DIR"

echo "==> [2/7] Validating JS data source..."
python3 "$PROJECT_DIR/scripts/validate_data.py"

echo "==> [3/7] Generating icons & version metadata..."
python3 "$PROJECT_DIR/scripts/generate_icons.py"
LOCAL_NOTES="$(git -C "$PROJECT_DIR" log -n 4 --no-merges --pretty=format:"- %s" 2>/dev/null || echo "- Build nội bộ Sổ Tay HVAC")"
# Capture first, then eval: `eval "$(...)"` would swallow a failure (e.g.
# shallow clone) and continue with empty VERSION_NAME/VERSION_CODE.
VER_ENV="$(python3 "$PROJECT_DIR/scripts/resolve_version.py")"
eval "$VER_ENV"
python3 "$PROJECT_DIR/scripts/generate_version.py" --version "$VERSION_NAME" --code "$VERSION_CODE" --notes "$LOCAL_NOTES"
python3 "$PROJECT_DIR/scripts/build_common.py" patch-manifest \
  --version "$VERSION_NAME" --code "$VERSION_CODE" \
  --manifest "$PROJECT_DIR/app/src/main/AndroidManifest.xml" \
  --out "$BUILD_DIR/AndroidManifest.xml"

echo "==> [4/7] Compiling & linking resources/assets (aapt2)..."
"$BT/aapt2" compile --dir "$PROJECT_DIR/app/src/main/res" -o "$BUILD_DIR/res_compiled/resources.zip"
"$BT/aapt2" link \
  -I "$ANDROID_JAR" \
  --manifest "$BUILD_DIR/AndroidManifest.xml" \
  -A "$PROJECT_DIR/app/src/main/assets" \
  --java "$BUILD_DIR/gen" \
  -o "$BUILD_DIR/unaligned.apk" \
  "$BUILD_DIR/res_compiled/resources.zip"

echo "==> [5/7] Compiling Java & converting to DEX (d8)..."
"$JAVAC" --release 8 -encoding UTF-8 -d "$BUILD_DIR/classes" -cp "$ANDROID_JAR" \
  "$BUILD_DIR/gen/com/hvac/errorlookup/R.java" \
  "$PROJECT_DIR"/app/src/main/java/com/hvac/errorlookup/*.java
"$BT/d8" --min-api 24 --lib "$ANDROID_JAR" --output "$BUILD_DIR" \
  "$BUILD_DIR"/classes/com/hvac/errorlookup/*.class
python3 "$PROJECT_DIR/scripts/build_common.py" add-to-zip \
  --zip "$BUILD_DIR/unaligned.apk" --file "$BUILD_DIR/classes.dex" \
  --arcname classes.dex

echo "==> [6/7] Zipalign..."
"$BT/zipalign" -p -f 4 "$BUILD_DIR/unaligned.apk" "$BUILD_DIR/aligned.apk"

echo "==> [7/7] Signing APK (Signature Scheme v2)..."
FINAL_APK="$DIST_DIR/SoTayHVAC-v${VERSION_NAME}.apk"
python3 "$PROJECT_DIR/scripts/sign_apk_v2.py" "$BUILD_DIR/aligned.apk" "$FINAL_APK" "$KEY_FILE"
"$BT/zipalign" -c 4 "$FINAL_APK"
python3 "$PROJECT_DIR/scripts/build_common.py" check-size --kind apk "$FINAL_APK"
python3 "$PROJECT_DIR/scripts/build_common.py" sha256sums \
  --out "$DIST_DIR/SHA256SUMS" "$FINAL_APK"

echo ""
echo "BUILD SUCCESS: $FINAL_APK (v$VERSION_NAME, code $VERSION_CODE)"
echo "Checksum: $DIST_DIR/SHA256SUMS (verify: cd dist && sha256sum -c SHA256SUMS)"
ls -lh "$FINAL_APK"
