#!/usr/bin/env bash
# One-shot setup: opencode serve systemd + gateway docker
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
# shellcheck disable=SC1091
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"

echo "==> [1/4] opencode serve systemd user service"
mkdir -p "$HOME/.config/systemd/user"
cp "$ROOT/ops/opencode-serve.service" "$HOME/.config/systemd/user/opencode-serve.service"
systemctl --user daemon-reload
systemctl --user enable --now opencode-serve.service
loginctl enable-linger "$USER" 2>/dev/null || true
sleep 2
systemctl --user --no-pager status opencode-serve.service | head -8 || true

echo "==> [2/4] build frontend"
cd "$ROOT/web"
if [ ! -d node_modules ]; then
  npm install --registry=https://registry.npmmirror.com
fi
npm run build

echo "==> [3/4] gateway docker"
cd "$ROOT/server"
mkdir -p data
docker compose up -d --build

echo "==> [4/4] health check"
sleep 3
curl -s http://127.0.0.1:8765/api/health || true
echo ""
echo "Done. Phone: http://$(hostname -I | awk '{print $1}'):8765  PIN=8888 (or GATEWAY_PIN env)"
