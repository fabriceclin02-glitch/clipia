#!/usr/bin/env bash
# Première création du Codespace : installe le navigateur des postes (une seule fois, 3 à 6 minutes).
set -euo pipefail
cd "$(dirname "$0")/../poste"
echo "== Postes Clipia : installation (une seule fois)"
sudo apt-get update -y >/dev/null
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends fonts-noto fonts-noto-color-emoji python3 unzip zip >/dev/null
npm install --omit=dev --no-audit --no-fund
sudo mkdir -p /ms-playwright && sudo chown "$(id -u)" /ms-playwright
PLAYWRIGHT_BROWSERS_PATH=/ms-playwright npx playwright install-deps chromium >/dev/null 2>&1 || sudo env PATH="$PATH" PLAYWRIGHT_BROWSERS_PATH=/ms-playwright npx playwright install-deps chromium
PLAYWRIGHT_BROWSERS_PATH=/ms-playwright npx playwright install chromium
sudo chmod -R a+rX /ms-playwright
sudo install -m 755 ../codespace/postes.sh /usr/local/bin/postes
echo "== Installation terminée"
