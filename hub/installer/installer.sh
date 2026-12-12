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
INFO=$(curl -fsSL -H "User-Agent: ClipiaHub" "https://api.github.com/repos/$DEPOT/releases/tags/$VERSION")
LIGNE=$(printf '%s' "$INFO" | python3 -c "
import json,sys
d=json.load(sys.stdin)
a=[x for x in d['assets'] if x['name']=='$FICHIER']
print(a[0]['browser_download_url'], (a[0].get('digest') or '').replace('sha256:','') or '-') if a else print('')")
[ -n "$LIGNE" ] || { echo "Fichier $FICHIER absent de la version $VERSION."; exit 1; }
URL=${LIGNE% *}; SHA=${LIGNE#* }
curl -fL --progress-bar -o "$DEST/clipia-hub.part" "$URL"
if [ "$SHA" != "-" ]; then
  if command -v sha256sum >/dev/null; then REEL=$(sha256sum "$DEST/clipia-hub.part" | cut -d' ' -f1); else REEL=$(shasum -a 256 "$DEST/clipia-hub.part" | cut -d' ' -f1); fi
  [ "$REEL" = "$SHA" ] || { rm -f "$DEST/clipia-hub.part"; echo "Empreinte SHA-256 différente : fichier supprimé."; exit 1; }
  echo "Empreinte SHA-256 vérifiée."
else
  echo "Attention : pas d'empreinte publiée, vérification impossible."
fi
mv "$DEST/clipia-hub.part" "$DEST/clipia-hub"; chmod +x "$DEST/clipia-hub"
[ "$(uname -s)" = "Darwin" ] && xattr -d com.apple.quarantine "$DEST/clipia-hub" 2>/dev/null || true
echo "Installé : $DEST/clipia-hub  (lancer : clipia-hub)"
case ":$PATH:" in *":$DEST:"*) ;; *) echo "Ajoute $DEST à ton PATH, ou lance $DEST/clipia-hub" ;; esac
if [ -z "${CLIPIA_HUB_SANS_LANCEMENT:-}" ]; then exec "$DEST/clipia-hub"; fi
