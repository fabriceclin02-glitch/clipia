# Clipia X10 Plus — le code de l'application Android

Ce dossier est le contenu exact de **Clipia-X10-plus-8.12.0.apk**, extrait de
l'APK que Fabrice utilise sur son téléphone. Il est ici pour une raison simple :
cette version n'existait nulle part ailleurs qu'en pièce jointe dans une
conversation. Une conversation se perd ; un dépôt se retrouve.

## Ce que c'est

L'application est `com.clendax.clipiax10` (versionName 8.11.0, versionCode
81100 — le nom de fichier dit 8.12.0, l'écart vient de la compilation).
À ne pas confondre avec `com.clendax.clipia`, l'autre application construite
depuis le dossier `app/` du dépôt.

## Comment elle est faite

Les fichiers `index.html`, `js/core.js`, `js/ui.js`, `js/agent.js`,
`js/media.js`, `js/chat-ui.js`, `js/systeme.js`, `js/social.js`,
`js/google.js`, `js/kodi.js`, `js/chat-pc.js` sont la base commune avec `app/`.

Deux fichiers font tout l'écart, et ils ne modifient rien : ils enveloppent.

**`js/plus.js`** — la barre de gauche et les avatars animés, les anneaux
autour de la sphère, la barre de dialogue, le moteur « Auto » qui choisit le
meilleur cerveau disponible, la réflexion visible, une voix plus humaine, le
mot de réveil, l'accueil avec Google et la météo.
Il enveloppe `afficher`, `basculeConv`, `demander`, `majReglages`, `moteursPrets`,
`parler`, `systeme` et `traiter` en gardant l'original sous la main.

**`js/plus-outils.js`** — Projets, Automatisation, agent Conseil avec son idée
du jour, Coffre-fort, MEGA et l'enregistrement d'écran.

## Version web installable (10.2.0, 11 décembre 2026)

Le même dossier est publié par GitHub Pages et s'ouvre dans n'importe quel
navigateur : **https://fabriceclin02-glitch.github.io/clipia/x10/** (lien court,
il ouvre `app-plus/` avec la présentation).

**`js/plus-web.js`** ajoute, sans rien retirer :

- la **présentation** au premier passage dans un navigateur, avec le bouton
  « Installer Clipia X10 » (vraie invite d'installation sur Android et
  ordinateur Chrome/Edge, marche à suivre pour iPhone/Safari) ;
- le moteur **Clipia FCML 1.1** dans la liste des cerveaux (passe par Ollama,
  adresse réglable ; dans un navigateur elle doit être en https) ;
- le choix du cerveau et du modèle **par catégorie** (conversation, code,
  analyse, images, musique, vidéo, équipes d'agents) et **par agent**
  (menu de gauche → 🧠 Cerveaux, bouton 🧠 sur chaque agent, Réglages).
  Priorité : agent qui travaille, puis catégorie, puis Auto ;
- la page **« Ce qui marche ici »** : ce qui fonctionne dans un navigateur et
  ce qui demande l'APK (contacts, SMS, appels, ouverture d'applications,
  installation directe, voix enregistrée dans les clips). L'enregistrement
  d'écran marche sur ordinateur, pas dans un téléphone.

Dans l'APK (`NATIF` présent), la présentation ne s'affiche pas ; le reste
fonctionne pareil.

Le doublon Automatisation/Conseil construit le 4 décembre au matin
(`app/js/automatisation.js`) est retiré : la version gardée est celle de
`js/plus-outils.js`.
