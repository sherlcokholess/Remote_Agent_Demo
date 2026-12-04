#!/usr/bin/env bash
# HarmonyOS WebView 壳构建脚本
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
HOS=/home/gao/tools/harmonyos

# 优先用已解压的 26.0（匹配 HarmonyOS NEXT/7）
if [ -d "$HOS/unzipped-26/command-line-tools" ]; then
  CLT_DIR="$HOS/unzipped-26/command-line-tools"
elif [ -d "$HOS/command-line-tools" ]; then
  CLT_DIR="$HOS/command-line-tools"
else
  ZIP="$HOS/commandline-tools-linux-x64-26.0.0.461.zip"
  if [ ! -f "$ZIP" ]; then
    ZIP="$HOS/commandline-tools-linux-x64-5.1.0.840.zip"
  fi
  if [ -f "$ZIP" ]; then
    echo "Extracting CLT from $ZIP ..."
    mkdir -p "$HOS/unzipped-26"
    unzip -q -o "$ZIP" -d "$HOS/unzipped-26"
    CLT_DIR="$HOS/unzipped-26/command-line-tools"
  else
    echo "ERROR: Command Line Tools not found"
    exit 1
  fi
fi

export COMMANDLINE_TOOL_DIR="$(dirname "$CLT_DIR")"
export PATH="$CLT_DIR/bin:$CLT_DIR/tool/node/bin:$PATH"
export OHOS_BASE_SDK_HOME="$CLT_DIR/sdk"
export DEVECO_SDK_HOME="$CLT_DIR/sdk"

# JDK：CLT 26 用 21，5.x 用 17
if [ -d /usr/lib/jvm/java-21-openjdk-amd64 ]; then
  export JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64
elif [ -d /usr/lib/jvm/java-17-openjdk-amd64 ]; then
  export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64
fi
export PATH="$JAVA_HOME/bin:$PATH"

HDC_HOME="$CLT_DIR/sdk/default/openharmony/toolchains/hdc"
[ -x "$HDC_HOME" ] || HDC_HOME="$(find "$CLT_DIR" -name hdc -type f 2>/dev/null | head -1)"
[ -n "${HDC_HOME:-}" ] && export PATH="$(dirname "$HDC_HOME"):$PATH"

echo "CLT_DIR=$CLT_DIR"
echo "hvigorw: $(command -v hvigorw || echo MISSING)"
echo "ohpm:    $(command -v ohpm || echo MISSING)"
java -version 2>&1 | head -1

cd "$ROOT"

# 若缺依赖先 ohpm install
if [ -f oh-package.json5 ]; then
  ohpm install --all || true
fi

hvigorw assembleHap --mode module -p product=default -p buildMode=debug --no-daemon

echo
echo "HAP outputs:"
find "$ROOT" -name "*.hap" -type f -printf '%p %k KB\n' 2>/dev/null || true
DEST="$ROOT/../dist-hap"
mkdir -p "$DEST"
find "$ROOT" -name "*.hap" -type f | while read -r hap; do
  cp -v "$hap" "$DEST/"
done
echo "OK: $DEST"
ls -la "$DEST" || true
