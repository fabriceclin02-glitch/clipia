#!/usr/bin/env bash
# Commande « postes » : sudo postes infos | etat | redemarrer | journal <agent> | arreter | mettre-a-jour
set -uo pipefail
cd /opt/clipia/postes || { echo "Postes non installés."; exit 1; }
AGENTS="clipia codeur illustrateur compositeur realisateur chef psychologue coach conteur professeur conseil"

adresse() {
  if grep -q '^TUNNEL_ADRESSE=' .env; then grep '^TUNNEL_ADRESSE=' .env | cut -d= -f2-; return; fi
  for i in $(seq 1 30); do
    u=$(docker compose logs tunnel 2>/dev/null | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' | tail -1)
    [ -n "$u" ] && { echo "$u"; return; }; sleep 2
  done
}

case "${1:-infos}" in
  infos)
    U=$(adresse)
    [ -n "$U" ] || { echo "Le tunnel n'a pas encore donné d'adresse. Réessaie dans une minute : sudo postes infos"; exit 1; }
    {
      echo "Dans l'app Clipia : Agents → bouton 🖥 → Postes des agents"
      echo
      echo "Adresse du serveur :"
      echo "$U/{agent}"
      echo
      echo "Jetons (copie tout le bloc) :"
      for a in $AGENTS; do echo "$a=$(grep "^JETON_$(echo "$a" | tr a-z A-Z)=" .env | cut -d= -f2-)"; done
    } | tee a-coller-dans-l-app.txt
    echo
    echo "(Ce texte est aussi dans /opt/clipia/postes/a-coller-dans-l-app.txt. Garde les jetons secrets.)"
    grep -q '^TUNNEL_ADRESSE=' .env || echo "Attention : cette adresse change si le serveur redémarre. Relance alors : sudo postes infos" ;;
  etat) docker compose ps; echo; curl -s localhost:8100/ ;;
  redemarrer) docker compose restart && sleep 20 && "$0" infos ;;
  journal) docker compose logs --tail 80 "${2:-tunnel}" ;;
  arreter) docker compose stop ;;
  mettre-a-jour) curl -fsSL https://raw.githubusercontent.com/fabriceclin02-glitch/clipia/main/postes/installer.sh | bash ;;
  *) echo "Commandes : infos, etat, redemarrer, journal <agent>, arreter, mettre-a-jour" ;;
esac
