# Clipia Universal AI Hub — cahier des charges consolidé

Texte de Fab (12 décembre 2026), remis dans l'ordre : partie 1 (sélection de départ),
partie 2 (prompt maître), partie 3 (sources officielles, architecture, Smart Model Finder).
Rien n'a été ajouté au contenu : seules la mise en ordre et la mise en forme changent.
La colonne « État » renvoie au suivi dans [AVANCEMENT.md](AVANCEMENT.md).

---

## Partie 1 — La plateforme et la sélection de départ

Transformer Clipia en une véritable plateforme universelle d'installation d'intelligences
artificielles locales et open source. Chaque utilisateur ouvre une page **« Bibliothèque IA »**,
découvre les modèles disponibles, vérifie leur compatibilité avec son ordinateur, les installe
en un clic, les teste, les désinstalle et les utilise directement dans Clipia.

Au programme :
- les petits modèles rapides, notamment LFM (Liquid Foundation Models) ;
- les modèles de conversation, de raisonnement et de codage ;
- la génération d'images, de vidéos et de musique ;
- les voix, la transcription et les assistants vocaux ;
- la création de documents, PDF, présentations et tableurs ;
- les agents autonomes, sous-agents et outils ;
- ElevenLabs comme fournisseur vocal externe **facultatif** ;
- des solutions entièrement locales, sans abonnement et, une fois les modèles téléchargés,
  sans connexion Internet.

**Point important** : ne pas chercher à installer tous les modèles sur toutes les machines.
Clipia détecte le processeur, la RAM, le GPU, la VRAM et le système d'exploitation, puis propose
automatiquement la meilleure version compatible. Un modèle de 1 milliard de paramètres bien
quantifié peut être bien plus intéressant qu'un modèle de 30 milliards sur un ordinateur ordinaire.

### A. Intelligence générale, raisonnement et LFM (priorité : installation locale)

| Modèle | Taille | Utilisation |
|---|---|---|
| LFM2.5-230M | 230 M | Tâches simples, extraction |
| LFM2.5-350M | 350 M | Classification, petits agents |
| LFM2.5-1.2B-Instruct | 1,2 B | Assistant général |
| LFM2.5-1.2B-Thinking | 1,2 B | Raisonnement |
| LFM2.5-8B-A1B | 8,3 B au total, 1,5 B actifs | Agents et outils |
| Qwen3 0.6B | 0,6 B | Ordinateurs modestes |
| Qwen3 1.7B | 1,7 B | Assistant rapide |
| Qwen3 4B | 4 B | Assistant polyvalent |
| Llama 3.2 1B | 1 B | Conversation légère |
| Llama 3.2 3B | 3 B | Conversation et rédaction |
| Phi-4 Mini | ≈ 3,8 B | Raisonnement et code |

Les LFM conviennent bien à Clipia (modèles compacts pour appareils modestes).
**Attention** : la licence LFM Open License comporte des conditions particulières, notamment
liées au chiffre d'affaires.

### B. Programmation et développement (priorité : développeur IA)

Qwen Coder (génération et correction), Qwen3 (programmation et raisonnement), DeepSeek Coder
(développement et débogage), StarCoder2 (génération), CodeGemma (programmation légère),
Granite Code (code et analyse), Devstral (agent développeur pour projets complexes).
Proposer plusieurs tailles et quantifications, ne pas télécharger systématiquement les plus lourdes.

### C. Images et visuels

Stable Diffusion 1.5 (machines modestes), SDXL (meilleure qualité, plus de ressources),
FLUX.1 Schnell (rapide, **licence à vérifier selon l'usage**), PixArt Sigma, Z-Image
(**à étudier selon disponibilité et licence**), ComfyUI (moteur de workflows images et vidéos,
avec une API et de nombreuses familles de modèles).

### D. Création musicale

ACE-Step (à privilégier pour les tests locaux ; Apache 2.0 pour le projet indiqué dans son dépôt),
MusicGen (**droits des poids et usage commercial à vérifier à part**), Stable Audio Open
(**sous réserve de licence**), AudioCraft (boîte à outils audio).

### E. Voix, transcription et assistants vocaux

| Solution | Fonction |
|---|---|
| Kokoro-82M | Synthèse vocale locale (82 M paramètres, poids Apache 2.0) |
| Piper | Synthèse vocale légère |
| Whisper | Reconnaissance vocale |
| Faster-Whisper | Transcription optimisée |
| Qwen3-TTS | Synthèse vocale |
| Pocket TTS | Voix locale |
| ElevenLabs | Voix premium via API |

ElevenLabs n'est **pas** un moteur open source gratuit : intégration externe facultative,
clé API personnelle, vérification des quotas, indication des coûts. Les voix locales restent
disponibles sans abonnement.

### F. Documents et productivité (sans gros modèle IA obligatoire)

DOCX : python-docx · PDF : ReportLab · XLSX : openpyxl · ODT/ODS : odfpy · PPTX : python-pptx ·
OCR : Tesseract et PaddleOCR · lecture : PyMuPDF · conversion et édition : LibreOffice.
Pour : documents professionnels, factures, devis, contrats, présentations, tableaux, rapports.

### G. Agents autonomes et sous-agents

LangGraph (orchestration), CrewAI (équipes d'agents), smolagents (agents légers), Agno (agents
et outils), MCP (outils externes), n8n (workflows), LocalAI (moteur local multimodal à API
compatible : texte, images, audio, transcription, modèles et agents dans une architecture commune).

---

## Partie 2 — Prompt maître « Clipia Universal AI Hub »

### 1. Mission
Concevoir, développer et intégrer dans Clipia le **Clipia Universal AI Hub** : découvrir,
installer, configurer, tester, utiliser, mettre à jour et désinstaller des modèles d'IA depuis
Clipia. Pas seulement une interface : le vrai système d'installation, de téléchargement, de
dépendances, de lancement des moteurs et de connexion aux fonctions de Clipia.

### 2. Compatibilité universelle
Windows 10 et 11 ; Linux (Ubuntu, Debian, Fedora…) ; macOS Intel et Apple Silicon ; GPU NVIDIA,
AMD, Apple Metal ; CPU seul ; NPU quand c'est pris en charge ; ARM64 et x86-64 ; serveurs locaux
et machines distantes. Architecture modulaire qui choisit le moteur adapté. Ne jamais imposer
une installation GPU quand le matériel ne le permet pas.

### 3. Détection automatique du matériel
À la première ouverture : système et version, architecture, cœurs et fréquence, RAM disponible,
GPU et VRAM, CUDA / ROCm / Metal / autres, espace disque, bibliothèques nécessaires, Docker,
connexion Internet. Trois profils **indicatifs** :
- **Léger** (4 à 8 Go) : modèles 230M à 2B, CPU, quantifiés, téléchargements réduits ;
- **Standard** (8 à 16 Go) : 1B à 8B selon la mémoire, GPU facultatif, Q4 et Q5 ;
- **Performance** (16 à 64 Go et plus) : modèles avancés, GPU, images, musique, vidéo.
Le moteur calcule la mémoire réellement nécessaire à chaque modèle, caches et contexte compris.

### 4. Moteurs d'exécution
Gestionnaire central compatible Ollama, llama.cpp, LocalAI, Transformers, MLX (Apple Silicon),
vLLM (GPU compatibles), ComfyUI (visuel), moteurs audio et vidéo. Priorité à Ollama et llama.cpp ;
LocalAI quand une API unifiée simplifie l'accès à plusieurs familles. N'installer que le nécessaire.

### 5. Catalogue des modèles
Catégories indépendantes : A. langage et raisonnement (LFM2/LFM2.5 dont 230M, 350M, 1.2B-Instruct,
1.2B-Thinking, 8B-A1B ; Qwen2.5 et Qwen3 ; Llama 3.2 ; Phi-4 Mini ; Gemma ; Mistral ; DeepSeek
Distill ; Granite). B. programmation (Qwen Coder, DeepSeek Coder, StarCoder2, CodeGemma, Granite
Code, Devstral ; génération, correction, débogage, création d'applications, analyse de projets,
tests, documentation, refactoring, agents développeurs). C. images (SD 1.5, SDXL, FLUX Schnell,
PixArt, Z-Image, modèles ComfyUI ; texte→image, image→image, retouche, détourage, agrandissement,
logos, affiches, pochettes, visuels publicitaires). D. musique (ACE-Step, MusicGen, AudioCraft,
Stable Audio Open ; texte→musique, instrumental, mélodies, ambiances, effets, paroles par LLM,
export WAV/MP3). E. voix et audio (Kokoro, Piper, Whisper, Faster-Whisper, Qwen3-TTS, Pocket TTS)
+ section **ElevenLabs** : clé API personnelle, vérification, voix disponibles, création de voix
si l'API et le compte le permettent, sélection, réglages, test audio, quotas et coûts ; facultatif,
jamais présenté comme open source ou gratuit sans condition. F. documents (PDF, DOCX, XLSX, PPTX,
ODT, ODS, TXT, Markdown, factures, devis, rapports, contrats, présentations) avec les bibliothèques
open source, sans LLM lourd pour la simple mise en page. G. agents (LangGraph, CrewAI, Agno,
smolagents, MCP, n8n, LocalAI Agents) : agents, sous-agents, missions, modèle par agent, outils,
mémoire persistante, historique, workflows, communication inter-agents, planification,
**validation humaine des actions sensibles**.

### 6. Découverte automatique
Catalogue dynamique : GitHub, Hugging Face, Ollama Library, ModelScope, dépôts officiels,
documentation des moteurs. Pour chaque modèle : nom, éditeur, description, catégorie, paramètres,
taille du téléchargement, mémoire estimée, quantifications, langues, systèmes, GPU requis ou non,
dépendances, **licence exacte**, usage commercial, URL officielle, date de publication, date de
dernière vérification, version et empreinte des fichiers. Un code public ne fait pas un modèle
open source. Classes : 1. open source ; 2. open weights permissifs ; 3. open weights avec
restrictions ; 4. gratuit mais propriétaire ; 5. API payante. Jamais de licence inconnue présentée
comme libre.

### 7. Interface « Clipia AI Store »
Recherche ; filtres catégorie, taille, mémoire, système, CPU/GPU, gratuit, open source,
commercial ; tris popularité, performance, légèreté, date. Fiche : logo, nom, description,
fonctions, taille, compatibilité, licence, recommandation matérielle, boutons INSTALLER, TESTER,
DÉSINSTALLER. Indicateurs : compatible, avec restrictions, possible mais lent, incompatible,
déjà installé, mise à jour disponible. **Couleurs : exactement celles de Clipia X10.**

### 8. Installation en un clic
Compatibilité → espace disque → dépendances → téléchargement officiel → sommes de contrôle →
installation → configuration du moteur → enregistrement → test automatique → résultat.
Progression : pourcentage, taille, vitesse, temps estimé, étape, annulation. Reprise après
interruption. Jamais de script tiers exécuté aveuglément : sources vérifiées, environnements
isolés, confirmation pour les opérations à risque.

### 9. Gestion centralisée
Bibliothèque locale : modèles installés, taille, date, version, moteur, statut, dernière
utilisation, configuration, emplacement. Démarrer, arrêter, redémarrer, tester, mettre à jour,
désinstaller, exporter une configuration, importer un modèle. Jamais de suppression de données
utilisateur sans confirmation.

### 10. Routage intelligent
Orchestrateur qui choisit le meilleur modèle selon la tâche (question simple : LFM2.5-350M ;
conversation : LFM2.5-1.2B ou Qwen ; raisonnement : modèle spécialisé compatible ; code : Qwen
Coder ou Devstral ; image : ComfyUI ; musique : ACE-Step ; voix : Kokoro ou ElevenLabs au choix ;
transcription : Faster-Whisper ; documents : outils documentaires + LLM si besoin ; agent :
LangGraph ou Agno + LLM adapté). Remplacement manuel toujours possible. Classement fondé sur des
**tests réels** (vitesse, qualité, mémoire, stabilité), pas sur le nombre de paramètres.

### 11. Connexion à Clipia
API standardisée commune : chat, streaming, génération structurée, appels d'outils, vision, audio,
embeddings, contexte, historique, erreurs. Chaque modèle déclare précisément ses capacités.

### 12. Base de données
Tables : models, model_versions, model_sources, model_licenses, model_capabilities,
hardware_profiles, installed_models, model_downloads, model_configurations, model_benchmarks,
model_usage, api_providers, voice_catalog, agent_profiles, agent_model_assignments.
Clés API chiffrées dans un système sécurisé, jamais en clair en base ni dans les journaux.

### 13. Sécurité et fiabilité
HTTPS, signatures et empreintes, liste blanche des sources, environnements isolés, permissions,
clés API sécurisées, limitation des ressources, journalisation, détection d'erreurs, retour
arrière, protection contre les installations malveillantes. Les agents n'ont pas un accès
illimité à l'ordinateur ; toute opération destructive, financière, sensible ou externe passe
par les permissions.

### 14. Mode hors ligne
Modèles, configurations, workflows, agents, historiques, voix et documents conservés localement.
ElevenLabs et autres API hébergées signalées comme nécessitant Internet.

### 15. Plan de développement
1. Diagnostic matériel et architecture du gestionnaire · 2. Ollama, llama.cpp, LocalAI ·
3. Clipia AI Store · 4. Installation et désinstallation des LLM · 5. Programmation et agents ·
6. Images et ComfyUI · 7. Audio, voix, ElevenLabs, musique · 8. Documents et productivité ·
9. Orchestrateur intelligent · 10. Tests multiplateformes, optimisation, sécurité.

### 16. Exigences finales
Travailler dans le projet existant : analyser l'architecture, les langages, les modules ;
réutiliser, éviter les doublons, préserver les données ; ne jamais remplacer arbitrairement une
fonction. Code propre, modulaire, documenté. Scripts d'installation par système. Tests
automatisés. Vérifier réellement chaque fonction avant de la déclarer terminée. Ne jamais
inventer un modèle, une licence ou une compatibilité ; en cas d'incompatibilité, proposer une
alternative. Priorités : légèreté, gratuité, confidentialité, compatibilité, qualité, aucune
dépendance obligatoire à un service payant.

---

## Partie 3 — Sources, architecture, Smart Model Finder

### Sources officielles à brancher
Liquid AI / LFM (liquid.ai/models) · Ollama (GitHub) · llama.cpp (GitHub) · LocalAI (GitHub) ·
Hugging Face (huggingface.co/models) · ComfyUI (GitHub) · ACE-Step (GitHub) · AudioCraft (GitHub) ·
Kokoro (GitHub) · ElevenLabs (documentation API) · LangGraph (GitHub) · CrewAI (GitHub).

### Architecture recommandée
Pas un moteur par modèle : un **gestionnaire central** et des **connecteurs spécialisés**.

```
CLIPIA Universal AI Hub — interface · catalogue · permissions · profils matériels
        │
Orchestrateur intelligent — sélection automatique du moteur et du modèle
        │
Ollama / llama.cpp (LLM locaux) · LocalAI (API multimodale) · ComfyUI (images, vidéos)
ACE-Step (musique) · Kokoro / Whisper (voix, transcription) · LangGraph / Agno (agents)
        │
Applications Clipia — Chat · Code · Images · Musique · Documents · Agents
```

### Clipia Smart Model Finder
L'utilisateur dit ce qu'il veut faire ; Clipia cherche le modèle le plus performant parmi ceux
que sa machine peut faire tourner. Exemple « Je veux créer une application Android » : analyse du
besoin → modèles de code compatibles → comparaison qualité / consommation → proposition du
meilleur → installation des dépendances → configuration de l'agent développeur → test de
génération de code.

### Socle technique retenu (réponse à la question de la partie 3)
Clipia existe aujourd'hui en app web installable (PWA, GitHub Pages), en APK Android, et un outil
Windows séparé (Scan Clipia Wars, Python + PyInstaller). Une page web ne peut pas installer
Ollama ni lire le matériel : le hub est donc un **service local Python** (`hub/`), construit en
exécutable Windows / Linux / macOS par GitHub Actions, qui expose une API sur `127.0.0.1`.
L'app Clipia (écran Cerveaux, future Bibliothèque IA) s'y connecte.
