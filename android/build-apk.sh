#!/usr/bin/env bash
# 无 Gradle 的 Android WebView APK 构建脚本
# 依赖: JDK17, Android SDK (aapt2/javac/d8/apksigner/zipalign)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
SDK="${ANDROID_SDK:-/home/gao/tools/android-sdk}"
BT="$SDK/build-tools/34.0.0"
PLATFORM="$SDK/platforms/android-34/android.jar"
JAVA_HOME="${JAVA_HOME:-/usr/lib/jvm/java-17-openjdk-amd64}"
export JAVA_HOME
PATH="$JAVA_HOME/bin:$BT:$PATH"

OUT="$ROOT/build"
rm -rf "$OUT"
mkdir -p "$OUT"/{res,gen,classes,dex}

echo "== 1/6 aapt2 compile =="
aapt2 compile --dir "$ROOT/app/src/main/res" -o "$OUT/res.zip"

echo "== 2/6 aapt2 link =="
aapt2 link \
  -o "$OUT/base.apk" \
  -I "$PLATFORM" \
  --manifest "$ROOT/app/src/main/AndroidManifest.xml" \
  -R "$OUT/res.zip" \
  --auto-add-overlay \
  --java "$OUT/gen" \
  -A "$ROOT/app/src/main/assets" 2>/dev/null || \
aapt2 link \
  -o "$OUT/base.apk" \
  -I "$PLATFORM" \
  --manifest "$ROOT/app/src/main/AndroidManifest.xml" \
  -R "$OUT/res.zip" \
  --auto-add-overlay \
  --java "$OUT/gen"

echo "== 3/6 javac =="
find "$ROOT/app/src/main/java" "$OUT/gen" -name '*.java' > "$OUT/sources.txt"
javac -source 8 -target 8 \
  -classpath "$PLATFORM" \
  -bootclasspath "$PLATFORM" \
  -encoding UTF-8 \
  -d "$OUT/classes" \
  @"$OUT/sources.txt" 2>&1 | grep -vE "obsolete|警告|warning|bootstrap" || true
test -f "$OUT/classes/com/remoteagent/demo/MainActivity.class" || {
  echo "javac failed"; exit 1;
}

echo "== 4/6 d8 =="
find "$OUT/classes" -name '*.class' > "$OUT/classes.txt"
d8 --release \
  --lib "$PLATFORM" \
  --min-api 26 \
  --output "$OUT/dex" \
  $(cat "$OUT/classes.txt")

echo "== 5/6 package dex into apk =="
# 把 classes.dex 加进 apk
cd "$OUT/dex"
zip -q "$OUT/base.apk" classes.dex
cd "$ROOT"

echo "== 6/6 zipalign + sign =="
KEYSTORE="$ROOT/debug.keystore"
if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -storepass android \
    -keypass android \
    -alias androiddebugkey \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Remote Agent, OU=Debug, O=RemoteAgent, L=Local, S=Local, C=CN" \
    >/dev/null 2>&1
fi

zipalign -f 4 "$OUT/base.apk" "$OUT/aligned.apk"
apksigner sign \
  --ks "$KEYSTORE" \
  --ks-pass pass:android \
  --key-pass pass:android \
  --out "$OUT/remote-agent-debug.apk" \
  "$OUT/aligned.apk"
apksigner verify --print-certs "$OUT/remote-agent-debug.apk" | head -5

APK="$OUT/remote-agent-debug.apk"
DEST="$ROOT/../dist-apk"
mkdir -p "$DEST"
cp "$APK" "$DEST/remote-agent-debug.apk"
echo
echo "OK: $DEST/remote-agent-debug.apk"
ls -lh "$DEST/remote-agent-debug.apk"
