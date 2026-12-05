#!/usr/bin/env bash
# Commande « postes » dans le Codespace : postes infos | etat | redemarrer | journal <agent> | tunnel
set -uo pipefail
ICI=$(ls -d /workspaces/*/postes 2>/dev/null | head -1); [ -n "$ICI" ] || ICI="$(cd "$(dirname "$(readlink -f "$0")")/.." && pwd)"
cd "$ICI" || exit 1
AGENTS="clipia codeur illustrateur compositeur realisateur chef psychologue coach conteur professeur conseil"
adresse() {
  if [ -s /tmp/postes/tunnel.url ]; then cat /tmp/postes/tunnel.url
  elif [ -n "${CODESPACE_NAME:-}" ]; then echo "https://${CODESPACE_NAME}-8100.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
  else echo "http://localhost:8100"; fi
}
case "${1:-infos}" in
  infos)
    {
      echo "Dans l'app Clipia : Agents → bouton 🖥 → Postes des agents"
      echo
      echo "Adresse du serveur :"
      echo "$(adresse)/{agent}"
      echo
      echo "Jetons (copie tout le bloc) :"
      for a in $AGENTS; do echo "$a=$(grep "^JETON_$(echo "$a" | tr a-z A-Z)=" .env | cut -d= -f2-)"; done
    } | tee a-coller-dans-l-app.txt
    echo
    echo "(Aussi dans le fichier postes/a-coller-dans-l-app.txt. Garde les jetons secrets.)" ;;
  etat)
    curl -s --max-time 5 localhost:8100/ || echo "Porte arrêtée."
    for a in $AGENTS; do printf '%-13s ' "$a"; curl -s --max-time 5 "localhost:8100/$a/sante" || printf 'arrêté'; echo; done ;;
  redemarrer) bash "$ICI/codespace/demarrer.sh" ;;
  journal) tail -n 80 "/tmp/postes/${2:-porte}.log" ;;
  tunnel)  # secours si le port public ne marche pas : adresse *.trycloudflare.com
    command -v cloudflared >/dev/null || { curl -fsSL -o /tmp/cloudflared https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 && sudo install -m 755 /tmp/cloudflared /usr/local/bin/cloudflared; }
    pkill -f "cloudflared tunnel" 2>/dev/null; rm -f /tmp/postes/tunnel.url
    setsid nohup cloudflared tunnel --no-autoupdate --url http://localhost:8100 > /tmp/postes/tunnel.log 2>&1 &
    for i in $(seq 1 30); do u=$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' /tmp/postes/tunnel.log | tail -1); [ -n "$u" ] && { echo "$u" > /tmp/postes/tunnel.url; break; }; sleep 2; done
    "$0" infos ;;
  *) echo "Commandes : postes infos | etat | redemarrer | journal <agent> | tunnel" ;;
esac
