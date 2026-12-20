#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BUILD_DIR="$PROJECT_DIR/build"
DIST_DIR="$PROJECT_DIR/dist"
KEY_FILE="$PROJECT_DIR/keystore/hvac_release_rsa2048.json"
ANDROID_JAR="${PREFIX:-/data/user/0/com.agy/files/usr}/share/java/android.jar"
FRAMEWORK_RES="/system/framework/framework-res.apk"
if [ ! -f "$FRAMEWORK_RES" ]; then
  FRAMEWORK_RES="$ANDROID_JAR"
fi

echo "==> [1/8] Cleaning build directory..."
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/res_compiled" "$BUILD_DIR/gen" "$BUILD_DIR/classes" "$DIST_DIR"

echo "==> [2/8] Syncing data from Excel tree (data_excel/)..."
python3 "$PROJECT_DIR/scripts/excel_sync.py" --build

echo "==> [3/8] Generating launcher & PWA icons & version metadata..."
python3 "$PROJECT_DIR/scripts/generate_icons.py"
LOCAL_NOTES="$(git -C "$PROJECT_DIR" log -n 4 --no-merges --pretty=format:"- %s" 2>/dev/null || echo "- Build nội bộ Sổ Tay HVAC")"
python3 "$PROJECT_DIR/scripts/generate_version.py" --version "2.0.1" --code 110 --notes "$LOCAL_NOTES"

echo "==> [4/8] Compiling Android resources (aapt2)..."
aapt2 compile --dir "$PROJECT_DIR/app/src/main/res" -o "$BUILD_DIR/res_compiled/resources.zip"

echo "==> [5/8] Linking APK & bundling WebView assets..."
aapt2 link \
  -I "$FRAMEWORK_RES" \
  --manifest "$PROJECT_DIR/app/src/main/AndroidManifest.xml" \
  -A "$PROJECT_DIR/app/src/main/assets" \
  --java "$BUILD_DIR/gen" \
  -o "$BUILD_DIR/unaligned.apk" \
  "$BUILD_DIR/res_compiled/resources.zip"

echo "==> [6/8] Compiling Java sources (ecj) & converting to DEX (dx)..."
DEX_DIR="${PREFIX:-/data/user/0/com.agy/files/usr}/share/dex"
chmod 0444 "$DEX_DIR/ecj.jar" "$DEX_DIR/dx.jar" 2>/dev/null || true

env -u LD_LIBRARY_PATH -u LD_PRELOAD -u JAVA_HOME dalvikvm -Xmx256m \
  -cp "$DEX_DIR/ecj.jar" \
  org.eclipse.jdt.internal.compiler.batch.Main \
  -proc:none -7 \
  -d "$BUILD_DIR/classes" \
  -cp "$ANDROID_JAR" \
  "$BUILD_DIR/gen/com/hvac/errorlookup/R.java" \
  "$PROJECT_DIR/app/src/main/java/com/hvac/errorlookup/ApkFileProvider.java" \
  "$PROJECT_DIR/app/src/main/java/com/hvac/errorlookup/MainActivity.java"

env -u LD_LIBRARY_PATH -u LD_PRELOAD -u JAVA_HOME dalvikvm -Xmx256m \
  -cp "$DEX_DIR/dx.jar" \
  dx.dx.command.Main \
  --dex --output="$BUILD_DIR/classes.dex" "$BUILD_DIR/classes"

echo "==> [7/8] Packing classes.dex & running zipalign..."
python3 - "$BUILD_DIR/unaligned.apk" "$BUILD_DIR/classes.dex" <<'PY'
import sys, zipfile
apk_path, dex_path = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(apk_path, "a", compression=zipfile.ZIP_DEFLATED) as zf:
    zf.write(dex_path, "classes.dex")
PY

zipalign -p -f 4 "$BUILD_DIR/unaligned.apk" "$BUILD_DIR/aligned.apk"

echo "==> [8/8] Signing APK with APK Signature Scheme v2..."
FINAL_APK="$DIST_DIR/SoTayHVAC-v2.0.1.apk"
python3 "$PROJECT_DIR/scripts/sign_apk_v2.py" "$BUILD_DIR/aligned.apk" "$FINAL_APK" "$KEY_FILE"

echo ""
echo "BUILD SUCCESS: $FINAL_APK"
ls -lh "$FINAL_APK"
