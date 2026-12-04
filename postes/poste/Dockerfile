# Image commune à tous les postes d'agents (fonctionne sur ARM Oracle et sur PC classique).
FROM node:22-bookworm-slim
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
      git curl wget ca-certificates python3 python3-pip unzip zip nano fonts-noto fonts-noto-color-emoji \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev && npx playwright install --with-deps chromium && rm -rf /var/lib/apt/lists/* /root/.npm
COPY serveur.js porte.js ./
RUN useradd -m -s /bin/bash poste && mkdir -p /home/poste/travail && chown -R poste:poste /home/poste
USER poste
ENV MAISON=/home/poste
CMD ["node", "serveur.js"]
