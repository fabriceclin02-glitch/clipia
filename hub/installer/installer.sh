#!/usr/bin/env bash
# Clipia AI Hub — installation sur Linux (x86-64) et macOS (Apple Silicon), sans sudo.
# Télécharge l'exécutable officiel de la version GitHub de Clipia, vérifie son empreinte
# SHA-256 publiée par GitHub et le place dans ~/.local/bin/clipia-hub. Rien d'autre n'est modifié.
# Utilisation :  bash installer.sh
set -euo pipefail
VERSION="clipia-hub-v0.1.0"
DEPOT="fabriceclin02-glitch/clipia"
case "$(uname -s)-$(uname -m)" in
  Linux-x86_64) FICHIER="Clipia-AI-Hub-Linux" ;;
  Darwin-arm64) FICHIER="Clipia-AI-Hub-macOS" ;;
  *) echo "Pas encore d'exécutable pour $(uname -s) $(uname -m)."; echo "Alternative : python3 -m clipia_hub depuis le dossier hub/ du dépôt (Python 3.10+)."; exit 1 ;;
esac
DEST="$HOME/.local/bin"; mkdir -p "$DEST"
echo "Clipia AI Hub : installation de $VERSION ($FICHIER)"
# Pas d'appel à l'API GitHub (limitée à 60 lectures/heure) : fichier et empreintes viennent
# directement de la page de version (SHA256SUMS.txt publié avec les exécutables).
BASE="https://github.com/$DEPOT/releases/download/$VERSION"
URL="$BASE/$FICHIER"
SHA=$(curl -fsSL "$BASE/SHA256SUMS.txt" | awk -v f="$FICHIER" '$2==f{print $1}')
[ -n "$SHA" ] || SHA="-"
curl -fL --progress-bar -o "$DEST/clipia-hub.part" "$URL"
if [ "$SHA" != "-" ]; then
  if command -v sha256sum >/dev/null; then REEL=$(sha256sum "$DEST/clipia-hub.part" | cut -d' ' -f1); else REEL=$(shasum -a 256 "$DEST/clipia-hub.part" | cut -d' ' -f1); fi
  [ "$REEL" = "$SHA" ] || { rm -f "$DEST/clipia-hub.part"; echo "Empreinte SHA-256 différente : fichier supprimé."; exit 1; }
  echo "Empreinte SHA-256 vérifiée."
else
  rm -f "$DEST/clipia-hub.part"; echo "Empreinte introuvable dans SHA256SUMS.txt : installation annulée."; exit 1
fi
mv "$DEST/clipia-hub.part" "$DEST/clipia-hub"; chmod +x "$DEST/clipia-hub"
[ "$(uname -s)" = "Darwin" ] && xattr -d com.apple.quarantine "$DEST/clipia-hub" 2>/dev/null || true
echo "Installé : $DEST/clipia-hub  (lancer : clipia-hub)"
case ":$PATH:" in *":$DEST:"*) ;; *) echo "Ajoute $DEST à ton PATH, ou lance $DEST/clipia-hub" ;; esac
if [ -z "${CLIPIA_HUB_SANS_LANCEMENT:-}" ]; then exec "$DEST/clipia-hub"; fi
