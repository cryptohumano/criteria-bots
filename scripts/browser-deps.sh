#!/usr/bin/env bash
# Dependencias de sistema para @elizaos/plugin-browser (Patchright/Chromium).
# Requiere sudo una vez por máquina.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "Instalando librerías para Chromium (Patchright)…"
if command -v apt-get >/dev/null 2>&1; then
  sudo apt-get update -qq
  sudo apt-get install -y \
    libatk1.0-0t64 \
    libatk-bridge2.0-0t64 \
    libatspi2.0-0t64 \
    libxdamage1 \
    libasound2t64 \
    libnss3 \
    libx11-6 \
    libxcomposite1 \
    libxdamage1 \
    libxext6 \
    libxfixes3 \
    libxrandr2 \
    libgbm1 \
    libpango-1.0-0 \
    libcairo2
  echo "Listo. Reinicia: elizaos dev"
else
  echo "Usa el instalador de tu distro o: sudo npx patchright install-deps"
  exit 1
fi
