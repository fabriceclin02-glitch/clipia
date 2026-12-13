# Clipia Universal AI Hub — avancement

Règle : une ligne passe à ✅ seulement après un test réel, dont la preuve est indiquée.

## Audit de l'existant (12 déc. 2026)

| Élément | Où | Rôle | Décision |
|---|---|---|---|
| App Clipia X10 (PWA + APK) | `app-plus/` (JS sans framework, `core.js` noyau, enveloppes `plus*.js`) | Interface, cerveaux en ligne, agents | Réutilisée : ajout de `plus-hub.js`, même principe d'enveloppe, rien supprimé |
| Liste des moteurs `MOTEURS`, `ORDRE_SECOURS` | `app-plus/js/core.js` | Choix du cerveau | Nouveau moteur `hub` ajouté |
| Écran Cerveaux par catégorie / agent | `app-plus/js/plus-web.js` | Choix du modèle | Réutilisé : accès au hub en haut de l'écran, le cerveau « AI Hub » s'y choisit |
| Ollama direct + FCML 1.1 | `core.js`, `plus-web.js`, `fcml/` | Ollama via adresse saisie | Conservé tel quel ; le hub est une voie en plus |
| Outil Windows Python + PyInstaller | `scan-clipia-wars/` | Modèle de build GitHub Actions | Même méthode pour les exécutables du hub |
| Studio en ligne (Spaces HF) | `app-plus/js/plus-x10.js` | Vidéo, ACE-Step, 3D en ligne | Inchangé (phases 6-7 : versions locales) |

Constat : Clipia n'avait aucun composant capable d'installer un moteur ou de lire le matériel
(une page web ne le peut pas). D'où le service local `hub/`.

## Phases

| Phase | État | Preuve |
|---|---|---|
| 1. Diagnostic matériel et architecture du gestionnaire | ✅ | 27 tests unitaires OK sur Windows 11, Ubuntu, macOS arm64 ; diagnostic réel sur les 3 (CI `hub-ia.yml`, 12 déc.) |
| 2. Ollama, llama.cpp, LocalAI | ✅ Ollama et llama.cpp sur les 3 systèmes ; ✅ LocalAI Linux et macOS | CI `hub-ia.yml` du 12 déc., détail ci-dessous |
| 3. Clipia AI Store (Bibliothèque IA) | ○ | — |
| 4. Installation et désinstallation des LLM | ○ (téléchargement / suppression Ollama déjà dans l'API) | — |
| 5. Programmation et agents | ○ | — |
| 6. Images et ComfyUI | ○ | — |
| 7. Audio, voix, ElevenLabs, musique | ○ | — |
| 8. Documents et productivité | ○ | — |
| 9. Orchestrateur intelligent + Smart Model Finder | ○ | — |
| 10. Tests multiplateformes, optimisation, sécurité | ○ | — |

## Détail des tests réels (GitHub Actions, 12 déc. 2026)

Tout passe par l'API du hub, comme le fait l'app.

| Test | Windows 11 x64 | Ubuntu x64 | macOS arm64 |
|---|---|---|---|
| Diagnostic matériel + profil | ✅ performance (16 Go) | ✅ standard (15,6 Go) | ✅ léger (7 Go) |
| Ollama v0.40.22 installé par le hub, SHA-256 vérifié | ✅ installateur officiel | ✅ archive .tar.zst | ✅ archive .tgz |
| qwen3:0.6b téléchargé, capacités lues (chat, outils, raisonnement) | ✅ | ✅ | ✅ |
| Chat + flux via l'API commune (Ollama) | ✅ | ✅ | ✅ |
| llama.cpp b13171 installé par le hub (variante choisie) | ✅ cpu | ✅ cpu | ✅ metal |
| GGUF repris d'Ollama, llama-server démarré, chat + flux | ✅ | ✅ | ✅ |
| Arrêt du moteur lancé par le hub | ✅ | ✅ | ✅ |
| LocalAI v5.2.0 installé, démarré, /v1/models | non prévu (Docker) | ✅ | ✅ |
| Exécutable PyInstaller : diagnostic + API + code obligatoire | ✅ | ✅ | ✅ |
| Script d'installation (empreinte vérifiée) | ✅ (+ raccourci menu Démarrer) | ✅ | ✅ |

**Non testé** : GPU NVIDIA / AMD réels (les machines GitHub n'en ont pas : variantes CUDA, Vulkan,
ROCm jamais exécutées), NPU, LocalAI sous Windows avec Docker, chat LocalAI avec un modèle,
macOS Intel, Linux ARM64, l'exécutable sur ton propre PC, Safari / Firefox.

## Logiciels de création et contrôle de l'ordinateur (12 déc. 2026, workflow `hub-logiciels.yml`)

| Test | Windows 11 | Ubuntu (écran virtuel) | macOS arm64 |
|---|---|---|---|
| 14 identifiants du catalogue | ✅ winget | ✅ Flathub (+ licences) | ✅ Homebrew |
| 9 applis Android : existence + licence F-Droid | — | ✅ | — |
| VSCodium installé par le hub, détecté, ouvert par un agent | ✅ | ✅ | ✅ |
| Terminal ouvert après accord, texte tapé, commande vraiment exécutée | ✅ | ✅ | ✅ |
| Texte dangereux bloqué même en mode total, refus respecté | ✅ | ✅ | ✅ |
| Capture d'écran | ✅ | ✅ | ✅ |
| Arrêt d'urgence, journal | ✅ | ✅ | ✅ |

Non testé : clics souris réels (code présent : Win32, xdotool, cliclick), les 13 autres logiciels
installés pour de vrai (seul VSCodium l'a été ; les identifiants des autres sont vérifiés),
l'APK sur un vrai téléphone (ouvrir F-Droid / lancer une appli).

## Logiciels libres pour tous les domaines (13 déc. 2026, jobs `catalogue-*` et `texte-et-ebook`)

15 logiciels de plus (texte, e-book, photo, animation, schémas, vidéo, musique, 3D) + Librera Reader (Android).
Identifiants winget et Homebrew sondés en CI avant ajout ; un cask Homebrew « désactivé » n'est pas retenu
(darktable, Natron, Hydrogen, et LMMS dont le cask a été désactivé depuis : id null sur macOS → « pas disponible
sur ce système »). Le contrôle plus strict a aussi corrigé Audacity sur macOS (l'application s'appelle maintenant « Audacity 4 »).
Résultats : voir la PR (CI).

## ArtCraft (13 déc. 2026, job `artcraft` de `hub-logiciels.yml`)

| Test réel (CI) | Windows | Ubuntu | macOS |
|---|---|---|---|
| Source | ✅ winget ArtCraft.ArtCraft 0.41.1 | ✅ paquet Flatpak GitHub 0.41.1, empreinte vérifiée | ✅ Homebrew cask artcraft |
| Licence MIT OR Apache-2.0 | ✅ winget | ✅ dépôt (LICENSE-MIT, LICENSE-APACHE) | — |
| Installé par le hub, détecté, ouvert par un agent | ✅ | ✅ | ✅ |

Non testé : se servir d'ArtCraft (ses modèles sont des services en ligne, il faut un compte) ;
« ouvert » = lancement réussi et capture prise, la fenêtre n'a pas été contrôlée à l'œil.

## Fenêtre de commande (12 déc. 2026, job `fenetre-de-commande` de `hub-logiciels.yml`)

C'est la personne qui tape : pas de confirmation. Les commandes des agents passent toujours par le
Contrôle (accord obligatoire). Refusée quand le hub est ouvert au réseau (`--reseau`).

| Version de Clipia | Ce qui est possible |
|---|---|
| App sur ordinateur + Clipia AI Hub | CMD, Windows PowerShell, PowerShell 7, Git Bash, WSL (s'ils sont installés) ; bash, zsh, sh, fish sous Linux/macOS. Dans l'app ou en vraie fenêtre sur le bureau. |
| Navigateur seul, sans le hub | Rien : une page web ne peut pas lancer de commandes. L'écran l'explique. |
| APK Android | Shell Android de l'application (ls, cat, cd, ping, getprop…), sans root, 60 s max par commande. |

| Test réel (CI) | Windows | Ubuntu | macOS |
|---|---|---|---|
| Fenêtres trouvées | cmd, powershell, pwsh, Git Bash | bash, zsh, sh, pwsh | bash, zsh, sh, pwsh |
| Calcul 6*7 tapé dans la session | ✅ les 4 | ✅ les 4 | ✅ les 4 |
| Accents (« été ») | ✅ les 4 | ✅ les 4 | ✅ les 4 |
| Ctrl+C sur une commande longue puis nouvelle commande | ✅ les 4 | ✅ les 4 | ✅ les 4 |
| Vraie fenêtre sur le bureau | ✅ CMD | ✅ xterm (écran virtuel) | ✅ Terminal |
| Code exigé, fenêtre inconnue refusée | ✅ | ✅ | ✅ |

Ctrl+C dans PowerShell (et Git Bash) : la commande est arrêtée en remplaçant la session (le message
« commande arrêtée — fenêtre rouverte » s'affiche ; on repart du dossier de départ).
CMD travaille en Windows-1252 (cmd lit les accents octet par octet : en UTF-8 ils étaient perdus) :
les caractères hors de ce codage (emoji, alphabets non latins) deviennent « ? » dans CMD seulement.
Testé aussi : écran de l'app dans Chrome (commande, `cd`, Ctrl+C, nouvelle commande), 54 tests unitaires.
Non testé : WSL (pas de distribution sur les machines de test), le shell Android sur un vrai téléphone
ou un émulateur (le code Java compile dans la CI de l'APK).

## Connecteurs MCP (12 déc. 2026)

Testé dans Chrome (`hub/tests/e2e_mcp_navigateur.js`, 17/17), Clipia servi à l'adresse de Clipia en ligne,
vrai hub en relais, faux serveur MCP (`hub/tests/faux_mcp.py`) :
serveur « 2025 » (initialize + session + réponses SSE), serveur « 2026-07-28 » (sans session), serveur protégé
par OAuth (découverte, inscription automatique, PKCE, fenêtre de connexion, retour, jeton rangé au Coffre-fort),
outils lus, appel par un agent, outil qui écrit refusé puis accepté, outil désactivé, choix par projet,
agent non autorisé. Test unitaire du relais (adresses refusées, code exigé).
Non testé : ElevenLabs et AnythingMCP pour de vrai (il faut le compte de Fab ; le bac à sable ne les atteint pas),
la connexion OAuth avec un document client CIMD réel, l'APK.

## Limites connues (dites franchement)

- NPU : détecté et affiché, pas utilisé (aucun des trois moteurs ne s'en sert ici).
- LocalAI sous Windows : seulement avec Docker Desktop (pas de version Windows officielle).
- Exécutables : Windows x64, Linux x86-64, macOS Apple Silicon. Linux ARM64 et macOS Intel : par Python.
- Exécutables non signés (SmartScreen / Gatekeeper avertissent).
- Une page web en **https** qui appelle `http://127.0.0.1` : accepté par Chrome et Edge (adresse locale) ;
  Chrome peut demander l'autorisation « appareils du réseau local ». Safari et Firefox : non testés.
- Clés API (ElevenLabs) : prévues en phase 7 dans le coffre du système, jamais dans la base.
