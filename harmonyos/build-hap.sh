#!/usr/bin/env bash
# HarmonyOS WebView 壳构建脚本（需 command-line-tools 就绪）
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
CLT_DIR="${COMMANDLINE_TOOL_DIR:-/home/gao/tools/harmonyos/command-line-tools}"
if [ ! -d "$CLT_DIR" ]; then
  # 尝试解压
  ZIP="${CLT_ZIP:-/home/gao/tools/harmonyos/commandline-tools-linux-x64-5.1.0.840.zip}"
  if [ -f "$ZIP" ]; then
    echo "Extracting CLT..."
    mkdir -p "$ROOT/.toolchain"
    unzip -q -o "$ZIP" -d "$ROOT/.toolchain"
    CLT_DIR="$ROOT/.toolchain/command-line-tools"
  fi
fi

if [ ! -d "$CLT_DIR" ]; then
  echo "ERROR: Command Line Tools not found at $CLT_DIR"
  exit 1
fi

export COMMANDLINE_TOOL_DIR="$(dirname "$CLT_DIR")"
export PATH="$CLT_DIR/bin:$CLT_DIR/tool/node/bin:$PATH"

# JDK：CLT 26 用 21，5.x 用 17
export JAVA_HOME="${JAVA_HOME:-/usr/lib/jvm/java-17-openjdk-amd64}"
export PATH="$JAVA_HOME/bin:$PATH"

# HDC
export HDC_HOME="$CLT_DIR/sdk/default/openharmony/toolchains/hdc"
[ -x "$HDC_HOME" ] || HDC_HOME="$(find "$CLT_DIR" -name hdc -type f 2>/dev/null | head -1)"

echo "hvigorw: $(command -v hvigorw || echo MISSING)"
echo "ohpm:    $(command -v ohpm || echo MISSING)"
java -version 2>&1 | head -1

cd "$ROOT"
hvigorw assembleHap --mode module -p product=default -p buildMode=debug --no-daemon

echo
echo "HAP outputs:"
find "$ROOT" -name "*.hap" -type f -printf '%p %k KB\n' 2>/dev/null
DEST="$ROOT/../dist-hap"
mkdir -p "$DEST"
find "$ROOT" -name "*.hap" -type f | while read -r hap; do
  cp -v "$hap" "$DEST/"
done
echo "OK: $DEST"
