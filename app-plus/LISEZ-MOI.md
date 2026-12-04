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

## Ce qui manque, au 4 décembre 2026

- le moteur **Clipia FCML 1.1** dans la liste des cerveaux ;
- le choix du modèle **par catégorie** de l'atelier et **par agent** : il n'y a
  pour l'instant qu'un seul menu, global, dans la barre de dialogue.

L'Automatisation et l'agent Conseil, eux, sont déjà là : inutile de les
reconstruire.
