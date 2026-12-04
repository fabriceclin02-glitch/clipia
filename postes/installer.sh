#!/usr/bin/env bash
# Installe les postes des agents Clipia sur un serveur Linux (Ubuntu/Debian, ARM ou PC classique).
# Usage, sur le serveur :
#   curl -fsSL https://raw.githubusercontent.com/fabriceclin02-glitch/clipia/main/postes/installer.sh | sudo bash
# Relancer la même commande met à jour sans changer les jetons.
set -euo pipefail
BRANCHE="${BRANCHE:-main}"
DEPOT="https://github.com/fabriceclin02-glitch/clipia"
DOSSIER=/opt/clipia
AGENTS="clipia codeur illustrateur compositeur realisateur chef psychologue coach conteur professeur conseil"

[ "$(id -u)" = 0 ] || { echo "Lance-moi avec sudo : ... | sudo bash"; exit 1; }
echo "== 1/5 Docker et git"
if ! command -v docker >/dev/null 2>&1; then curl -fsSL https://get.docker.com | sh; fi
command -v git >/dev/null 2>&1 || { apt-get update -y && apt-get install -y git; }
systemctl enable --now docker >/dev/null 2>&1 || true

# Petit serveur (moins de 8 Go de mémoire) : on ajoute 4 Go de mémoire de secours sur disque.
if [ "$(awk '/MemTotal/{print int($2/1048576)}' /proc/meminfo)" -lt 8 ] && ! swapon --show | grep -q /swapfile-clipia; then
  echo "   ajout de 4 Go de mémoire de secours (swap)"
  fallocate -l 4G /swapfile-clipia && chmod 600 /swapfile-clipia && mkswap /swapfile-clipia >/dev/null && swapon /swapfile-clipia
  grep -q swapfile-clipia /etc/fstab || echo '/swapfile-clipia none swap sw 0 0' >> /etc/fstab
fi

echo "== 2/5 Récupération du code (branche $BRANCHE)"
if [ -d "$DOSSIER/.git" ]; then git -C "$DOSSIER" fetch --depth 1 origin "$BRANCHE" && git -C "$DOSSIER" checkout -q -B "$BRANCHE" FETCH_HEAD
else  # on ne récupère que le dossier « postes » (le dépôt contient de grosses vidéos)
  git clone -q --depth 1 --branch "$BRANCHE" --filter=blob:none --no-checkout "$DEPOT" "$DOSSIER"
  git -C "$DOSSIER" sparse-checkout set --no-cone /postes/ && git -C "$DOSSIER" checkout -q "$BRANCHE"
fi
cd "$DOSSIER/postes"

echo "== 3/5 Jetons (un mot de passe secret par agent)"
touch .env && chmod 600 .env
for a in $AGENTS; do
  V="JETON_$(echo "$a" | tr a-z A-Z)"
  grep -q "^$V=" .env || echo "$V=$(openssl rand -hex 24)" >> .env
done

echo "== 4/5 Construction et démarrage (5 à 15 minutes la première fois)"
docker build -t clipia-poste:1 poste
docker compose up -d --remove-orphans

install -m 755 "$DOSSIER/postes/postes.sh" /usr/local/bin/postes

echo "== 5/5 Adresse https"
postes infos
