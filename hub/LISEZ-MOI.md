# Clipia AI Hub

Le programme local du **Clipia Universal AI Hub** (cahier des charges : [CAHIER-DES-CHARGES.md](CAHIER-DES-CHARGES.md),
avancement : [AVANCEMENT.md](AVANCEMENT.md)).

Une page web ne peut ni lire le matériel ni installer Ollama. Ce petit programme gratuit le fait
sur l'ordinateur, et Clipia X10 (app web ou APK) s'y connecte par une API locale.

## Installer

| Système | Comment |
|---|---|
| Windows 10 / 11 | Télécharger `Clipia-AI-Hub-Windows.exe` dans la [version clipia-hub-v0.1.0](https://github.com/fabriceclin02-glitch/clipia/releases/tag/clipia-hub-v0.1.0) et double-cliquer. Ou PowerShell : `installer/installer-windows.ps1` (raccourci menu Démarrer). |
| Linux x86-64 | `bash installer/installer.sh` (installe `~/.local/bin/clipia-hub`, sans sudo) |
| macOS Apple Silicon | `bash installer/installer.sh` |
| Autre (Linux ARM, macOS Intel…) | Python 3.10+ : `cd hub && python3 -m clipia_hub` |

L'exécutable n'est pas signé : Windows SmartScreen affiche « Windows a protégé votre ordinateur »
→ « Informations complémentaires » → « Exécuter quand même ».

## Utiliser

1. Lancer Clipia AI Hub : une fenêtre affiche l'adresse (`http://127.0.0.1:8765`) et le **code du hub**,
   et la page du hub s'ouvre dans le navigateur.
2. Sur cette page, **« Ouvrir Clipia et connecter le hub »** : Clipia X10 s'ouvre déjà connecté.
   (À la main : Clipia → menu → 💠 Clipia AI Hub, coller l'adresse et le code.)
3. Dans Clipia AI Hub : diagnostic de l'ordinateur, profil (léger / standard / performance),
   moteurs conseillés, **Installer** (le plan s'affiche et demande ta confirmation), **Démarrer**,
   télécharger un modèle Ollama, puis **Utiliser** : le cerveau « 💠 AI Hub » apparaît dans
   la liste des cerveaux, par catégorie et par agent.

## Ce que fait le hub (phases 1 et 2)

- **Diagnostic matériel** : système et version, architecture (x86-64 / ARM64), processeur (cœurs,
  fréquence, AVX/AVX2/NEON), RAM totale et libre, cartes graphiques et VRAM (nvidia-smi, sysfs,
  registre Windows, system_profiler), CUDA / ROCm / Vulkan / Metal / DirectML, NPU (signalé),
  disque libre, bibliothèques (VC++ sous Windows, glibc sous Linux), Docker, Internet.
- **Mémoire réellement nécessaire** à un modèle : poids + cache du contexte + tampons, et verdict
  compatible / avec restrictions / lent / incompatible.
- **Moteurs** (installés seulement à la demande, jamais tous) :
  - Ollama : version officielle GitHub, empreinte vérifiée ; Windows = installateur officiel silencieux
    (dossier utilisateur), Linux et macOS = archive portable dans le dossier du hub (pas de sudo) ;
  - llama.cpp : binaires officiels, variante choisie selon le matériel (CUDA, Vulkan, Metal, processeur) ;
  - LocalAI : binaire officiel sous Linux et macOS ; sous Windows, image Docker officielle si Docker
    tourne, sinon Ollama ou llama.cpp sont proposés à la place.
- **API commune compatible OpenAI** : `/v1/models`, `/v1/chat/completions` (avec flux),
  `/v1/embeddings`. Les modèles s'appellent `moteur/nom`, ex. `ollama/qwen3:0.6b`.

## Sécurité

- Écoute sur `127.0.0.1` seulement ; en-tête Host vérifié ; CORS limité au site de Clipia et à localhost.
- Code secret obligatoire pour toutes les routes sauf `/api/etat`.
- Téléchargements HTTPS uniquement, depuis une liste blanche (GitHub, Ollama, Hugging Face),
  redirections comprises ; empreinte SHA-256 vérifiée quand GitHub la publie ; reprise après coupure.
- Archives vérifiées (aucun fichier ne peut sortir du dossier) ; aucun script tiers exécuté.
- Installation et suppression refusées sans confirmation explicite.
- Le hub n'arrête que les moteurs qu'il a lui-même lancés.

## Dossier des données

Windows `%LOCALAPPDATA%\ClipiaHub` · macOS `~/Library/Application Support/ClipiaHub` ·
Linux `~/.local/share/clipia-hub` (variable `CLIPIA_HUB_DIR` pour le déplacer, par exemple sur D:).
Contenu : `hub.sqlite3` (15 tables), `jeton.txt`, `moteurs/`, `modeles/`, `journaux/`.

## API (pour les développeurs)

```
GET  /api/etat                         (sans code)
GET  /api/materiel[?forcer=1]
GET  /api/moteurs
GET  /api/moteurs/{id}/plan
POST /api/moteurs/{id}/installer       {"confirme": true}
POST /api/moteurs/{id}/demarrer        {"modele": "...", "contexte": 4096}
POST /api/moteurs/{id}/arreter
GET  /api/moteurs/{id}/modeles
POST /api/moteurs/ollama/modeles       {"nom": "qwen3:0.6b", "confirme": true}
DEL  /api/moteurs/ollama/modeles/{nom}?confirme=1
GET  /api/moteurs/ollama/capacites/{nom}
POST /api/moteurs/llamacpp/importer-ollama {"nom": "qwen3:0.6b"}
GET  /api/taches/{id}   POST /api/taches/{id}/annuler
POST /api/estimer       {"parametres": 1.2e9, "quantification": "Q4_K_M", "contexte": 4096}
GET  /v1/models   POST /v1/chat/completions   POST /v1/embeddings
```

## Tests

- `python -m unittest discover -s hub/tests -v` : 26 tests sans Internet (faux moteur).
- `.github/workflows/hub-ia.yml` : vrais moteurs installés par le hub et vrai modèle sur Windows,
  Linux et macOS, puis exécutables et scripts d'installation testés.

## Logiciels libres de création (cochables)

Menu → 🎨 Logiciels de création. Catalogue : `clipia_hub/logiciels.json`, vérifié par
`.github/workflows/hub-logiciels.yml` (identifiants winget, Flathub, Homebrew, F-Droid ; licences
lues dans les métadonnées officielles Flathub et F-Droid).

| Domaine | Ordinateur (Windows, Linux, macOS) | Téléphone Android (F-Droid) |
|---|---|---|
| Écriture et textes | LibreOffice, Zettlr, ghostwriter*, Joplin, Xournal++* | Markor |
| E-books | Zettlr (export EPUB), Calibre (conversion, couverture), Sigil (EPUB page par page) | Librera Reader |
| Graphisme | GIMP, Inkscape, Krita, ArtCraft | Pocket Paint, Image Toolbox |
| Photo | GIMP, darktable*, RawTherapee | Image Toolbox, Open Camera |
| Animation 2D | Pencil2D, Synfig Studio* | — |
| Vidéo | Kdenlive, Shotcut, OpenShot, OBS Studio, HandBrake, Natron*, Blender, ArtCraft | Open Video Editor, Open Camera |
| Musique | Audacity, LMMS*, MuseScore Studio, Hydrogen* | Pagan, Drum Machine |
| Sites web | VSCodium | Acode, Markor |
| Cartes de visite, flyers, mise en page | Scribus, Inkscape, LibreOffice | Markor |
| Schémas, plans, notes | draw.io, Joplin, Xournal++*, FreeCAD | — |
| 3D | Blender, FreeCAD, ArtCraft | — |

\* Pas sur macOS (pas de version Homebrew en service) : l'écran affiche « pas disponible sur ce système ».
Chaque logiciel a une explication de ce qu'il fait dans l'écran (champ `role` du catalogue).

Installation par la source officielle du système, jamais par un script téléchargé : winget (Windows),
Flatpak + Flathub dans ton compte (Linux), Homebrew (macOS).
ArtCraft (licence MIT ou Apache-2.0, équipe storytold, sans lien avec Clipia) : winget `ArtCraft.ArtCraft`,
Homebrew `artcraft` ; sous Linux il n'est pas sur Flathub, Clipia prend son paquet Flatpak officiel sur
github.com/storytold/artcraft/releases (empreinte SHA-256 vérifiée). Le logiciel est libre, mais les modèles
d'IA qu'il appelle sont des services en ligne, souvent payants. Sur Android, Clipia ouvre la page F-Droid
de l'application (installation par toi) puis peut l'ouvrir.

## Contrôle de l'ordinateur par les agents

Menu → 🖥 Contrôle de l'ordinateur. Outil des agents : `<outil nom="ordinateur" action="…">`.
Actions : `lister`, `ouvrir` (un logiciel du catalogue), `capture`, `ecrire`, `touches`, `cliquer`,
`terminal`, `attendre`. Chaque agent a un pouvoir réglable :

- **Prudent** : seule la capture est libre ;
- **Créateur** (par défaut) : capture et ouverture des logiciels libres, le reste demande ton accord ;
- **Contrôle total** : capture, logiciels, clavier et souris libres.

Toujours confirmés, quel que soit le mode : le terminal, les raccourcis dangereux (Suppr, Alt+F4,
Win+R…) et tout texte qui ressemble à une commande dangereuse (rm -, del, format, sudo…).
Bouton ⛔ **Arrêt d'urgence** : refuse immédiatement toute action. Tout est noté dans le journal
(table `agent_actions`). macOS : autoriser Clipia AI Hub dans Réglages → Confidentialité →
Accessibilité et Enregistrement de l'écran ; clics : `brew install cliclick`. Linux : `xdotool`.
Sur Android, une application ordinaire ne peut pas prendre le contrôle du téléphone : Clipia ouvre
les applications, sans les piloter.

## Fenêtre de commande (CMD, PowerShell, bash…)

Menu de gauche → ⌨️ **Fenêtre de commande**, ou écran 💠 Clipia AI Hub → ⌨️.
Choisis la fenêtre (CMD, PowerShell, PowerShell 7, Git Bash, WSL sous Windows ; ton shell, bash, zsh…
sous Linux et macOS), puis **Ouvrir dans Clipia** (tu tapes dans l'app, ↑ ↓ pour l'historique,
bouton Ctrl+C) ou **Ouvrir une vraie fenêtre sur l'ordinateur**.

- C'est toi qui tapes : aucune confirmation. Une commande lancée par un agent demande toujours ton accord.
- Il faut Clipia AI Hub : dans le navigateur seul, c'est impossible.
- Sur le téléphone (APK) : shell Android limité aux droits de l'application (pas de root).
- API : `GET /api/terminal`, `POST /api/terminal/sessions {shell}`, `POST …/sessions/{id}/entree {texte}`,
  `GET …/sessions/{id}/sortie?depuis=N`, `POST …/sessions/{id}/interrompre`, `DELETE …/sessions/{id}`,
  `POST /api/terminal/fenetre {shell}`.

## Connecteurs MCP

Menu de gauche → 🔌 **Connecteurs MCP**. Déjà dans la liste : **ElevenLabs** (`https://api.elevenlabs.io/v1/mcp`)
et **AnythingMCP** (`https://cloud.anythingmcp.com/mcp`), tous deux par connexion au compte (OAuth).
Pour en ajouter un autre : formulaire en bas de l'écran (adresse https, connexion par compte, clé ou aucune),
ou une ligne de plus dans `MCP_CATALOGUE` (app-plus/js/plus-mcp.js) pour le livrer pré-rempli.

- Il faut Clipia AI Hub sur l'ordinateur : il relaie les appels (`POST /api/mcp/post`), car les serveurs MCP
  refusent en général les appels venant d'une page web. Chrome/Edge peut demander « accéder aux appareils
  de ton réseau local » : cliquer **Autoriser**.
- Connexion par compte : depuis Clipia en ligne (`…github.io/clipia/x10/`), une fenêtre du service s'ouvre,
  retour par `app-plus/mcp-retour.html`. Client déclaré par `app-plus/mcp-client.json` (CIMD) ou inscription automatique.
- Clés et jetons : au 🔐 Coffre-fort (chiffré), jamais dans le dépôt ni dans les réglages en clair.
- Par connecteur : outils activés ou non, « demander avant », agents autorisés. Un outil qui écrit demande toujours.
- Par projet (📁 Projets) : connecteurs du projet, et choix par défaut des nouveaux projets.
- Agents : outil `<outil nom="mcp" serveur="…" outil="…">{JSON}</outil>`.
- Pas encore : l'APK (téléphone) et les serveurs MCP locaux lancés en ligne de commande (stdio).
