FROM node:22-alpine
# chromium : pour que les agents naviguent (sans écran) ; polices pour lire les pages correctement
RUN apk add --no-cache ffmpeg chromium nss freetype harfbuzz ttf-freefont font-noto font-noto-emoji
WORKDIR /app
COPY package.json ./
COPY server ./server
COPY web ./web
COPY scripts ./scripts
COPY skills-defaut ./skills-defaut
COPY .env.example ./.env.example
ENV HOST=0.0.0.0 PORT=8787 CLIPIA_DATA_DIR=/data CHROME_BIN=/usr/bin/chromium-browser CLIPIA_CHROME_SANS_ECRAN=1 CLIPIA_CONTENEUR=1
VOLUME /data
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:8787/api/etat || exit 1
CMD ["node","server/index.js"]
