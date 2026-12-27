#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

echo "=================================================="
echo "  GTA Kathmandu - 1:1 PC Edition Launcher"
echo "=================================================="

if [ ! -f "web_twin/node_modules/three/build/three.module.js" ]; then
  if ! command -v npm >/dev/null 2>&1; then
    echo "ERROR: Node.js / npm is required on first run to install Three.js."
    exit 1
  fi
  echo "Installing Three.js runtime dependency..."
  (cd web_twin && npm install --omit=dev --no-audit --no-fund)
fi

if command -v python3 >/dev/null 2>&1; then
  exec python3 web_twin/server.py --open --auto-port
elif command -v node >/dev/null 2>&1; then
  exec node web_twin/play_node.mjs --open
else
  echo "ERROR: Neither python3 nor node was found on PATH."
  exit 1
fi
