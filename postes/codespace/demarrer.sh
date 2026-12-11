#!/usr/bin/env bash
# Démarre les 11 postes + la porte d'entrée (port 8100). Lancé à chaque démarrage du Codespace.
# Chaque agent tourne sous son propre utilisateur Linux (poste-<agent>) : il ne voit ni les fichiers
# ni le jeton des autres. Les jetons sont dans postes/.env (jamais envoyés sur GitHub).
set -uo pipefail
ICI="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ICI"
AGENTS="${AGENTS:-clipia codeur illustrateur compositeur realisateur chef psychologue coach conteur professeur conseil}"
JOURNAUX=/tmp/postes; mkdir -p "$JOURNAUX"
SUDO="sudo"

# Jetons (créés une fois, gardés ensuite)
touch .env && chmod 600 .env
for a in $AGENTS; do V="JETON_$(echo "$a" | tr a-z A-Z)"; grep -q "^$V=" .env || echo "$V=$(openssl rand -hex 24)" >> .env; done

# On arrête les anciens processus
pkill -f "node .*postes/poste/(serveur|porte)\.js" 2>/dev/null; $SUDO pkill -f "node .*postes/poste/serveur\.js" 2>/dev/null; sleep 1

i=0; CIBLES=""
for a in $AGENTS; do
  i=$((i+1)); PORT=$((8100+i)); U="poste-$a"
  id "$U" >/dev/null 2>&1 || $SUDO useradd -m -s /bin/bash "$U"
  $SUDO mkdir -p "/home/$U/travail" && $SUDO chown -R "$U:$U" "/home/$U" && $SUDO chmod 700 "/home/$U"
  J=$(grep "^JETON_$(echo "$a" | tr a-z A-Z)=" .env | cut -d= -f2-)
  # le jeton passe par un fichier lisible seulement par l'agent (pas visible dans la liste des processus)
  { printf 'JETON=%s\n' "$J"; [ -f mail.env ] && grep -E '^IMAP_[A-Z_]+=' mail.env; } | $SUDO tee "/home/$U/.jeton" >/dev/null; $SUDO chown "$U" "/home/$U/.jeton"; $SUDO chmod 600 "/home/$U/.jeton"
  $SUDO -u "$U" -H env -i PATH="$PATH" HOME="/home/$U" AGENT="$a" PORT="$PORT" MAISON="/home/$U" PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    bash -c 'set -a; . "$HOME/.jeton"; set +a; cd "'"$ICI"'/poste"; exec setsid nohup node "'"$ICI"'/poste/serveur.js"' > "$JOURNAUX/$a.log" 2>&1 &
  CIBLES="$CIBLES${CIBLES:+,}$a=127.0.0.1:$PORT"
done
AGENTS_VIRG=$(echo $AGENTS | tr ' ' ',')
env AGENTS="$AGENTS_VIRG" CIBLES="$CIBLES" PORT=8100 JOURNAL=1 setsid nohup node "$ICI/poste/porte.js" > "$JOURNAUX/porte.log" 2>&1 &
sleep 3

# Port 8100 public (sinon l'app reçoit une page de connexion GitHub)
if [ -n "${CODESPACE_NAME:-}" ]; then
  for t in 1 2 3 4 5 6; do gh codespace ports visibility 8100:public -c "$CODESPACE_NAME" >/dev/null 2>&1 && { echo "Port 8100 rendu public."; break; }; sleep 5; done
fi
bash "$ICI/codespace/postes.sh" infos
