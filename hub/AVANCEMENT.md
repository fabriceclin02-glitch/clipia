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
| 1. Diagnostic matériel et architecture du gestionnaire | 🟡 code + tests locaux OK | 26 tests unitaires ; diagnostic réel Linux (bac à sable) ; CI 3 systèmes : voir PR |
| 2. Ollama, llama.cpp, LocalAI | 🟡 code + tests locaux OK (faux moteur) | CI avec vrais moteurs et qwen3:0.6b : voir PR |
| 3. Clipia AI Store (Bibliothèque IA) | ○ | — |
| 4. Installation et désinstallation des LLM | ○ (téléchargement / suppression Ollama déjà dans l'API) | — |
| 5. Programmation et agents | ○ | — |
| 6. Images et ComfyUI | ○ | — |
| 7. Audio, voix, ElevenLabs, musique | ○ | — |
| 8. Documents et productivité | ○ | — |
| 9. Orchestrateur intelligent + Smart Model Finder | ○ | — |
| 10. Tests multiplateformes, optimisation, sécurité | ○ | — |

## Limites connues (dites franchement)

- NPU : détecté et affiché, pas utilisé (aucun des trois moteurs ne s'en sert ici).
- LocalAI sous Windows : seulement avec Docker Desktop (pas de version Windows officielle).
- Exécutables : Windows x64, Linux x86-64, macOS Apple Silicon. Linux ARM64 et macOS Intel : par Python.
- Exécutables non signés (SmartScreen / Gatekeeper avertissent).
- Une page web en **https** qui appelle `http://127.0.0.1` : accepté par Chrome et Edge (adresse locale) ;
  Chrome peut demander l'autorisation « appareils du réseau local ». Safari et Firefox : non testés.
- Clés API (ElevenLabs) : prévues en phase 7 dans le coffre du système, jamais dans la base.
