-- Clipia Universal AI Hub — base locale (SQLite). Les 15 tables du prompt maître (section 12).
-- Aucune clé API n'est stockée ici : api_providers.cle_ref pointe vers le coffre du système
-- (Gestionnaire d'identification Windows, Trousseau macOS, Secret Service Linux) — phase 7.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS models (
  id TEXT PRIMARY KEY,               -- ex. « liquidai/lfm2.5-1.2b-instruct »
  nom TEXT NOT NULL,
  editeur TEXT,
  description TEXT,
  categorie TEXT NOT NULL,           -- langage, code, image, musique, voix, documents, agents
  parametres INTEGER,
  langues TEXT,                      -- JSON
  date_publication TEXT,
  date_verification TEXT,
  cree_le TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS model_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  model_id TEXT NOT NULL REFERENCES models(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  quantification TEXT,
  format TEXT,                       -- gguf, safetensors, ollama…
  taille_octets INTEGER,
  memoire_estimee_octets INTEGER,
  sha256 TEXT,
  UNIQUE(model_id, version, quantification)
);
CREATE TABLE IF NOT EXISTS model_sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  model_id TEXT NOT NULL REFERENCES models(id) ON DELETE CASCADE,
  type TEXT NOT NULL,                -- ollama, huggingface, github, modelscope, officiel
  url TEXT NOT NULL,
  officielle INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS model_licenses (
  model_id TEXT PRIMARY KEY REFERENCES models(id) ON DELETE CASCADE,
  licence TEXT,                      -- identifiant exact (SPDX si possible) ou NULL = inconnue
  classe TEXT NOT NULL CHECK (classe IN ('open_source','open_weights_permissive','open_weights_restreinte','gratuit_proprietaire','api_payante','inconnue')),
  commercial TEXT NOT NULL DEFAULT 'inconnu' CHECK (commercial IN ('oui','non','sous_conditions','inconnu')),
  url_licence TEXT,
  verifiee_le TEXT
);
CREATE TABLE IF NOT EXISTS model_capabilities (
  model_id TEXT NOT NULL REFERENCES models(id) ON DELETE CASCADE,
  capacite TEXT NOT NULL,            -- chat, streaming, structure, outils, vision, audio, embeddings
  PRIMARY KEY (model_id, capacite)
);
CREATE TABLE IF NOT EXISTS hardware_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT DEFAULT (datetime('now')),
  profil TEXT NOT NULL,              -- leger, standard, performance, inconnu
  ram_octets INTEGER,
  vram_octets INTEGER,
  systeme TEXT,
  architecture TEXT,
  diagnostic_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS installed_models (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  model_id TEXT,
  moteur TEXT NOT NULL,              -- ollama, llamacpp, localai…
  nom_moteur TEXT NOT NULL,          -- nom côté moteur (ex. qwen3:0.6b)
  version TEXT,
  taille_octets INTEGER,
  emplacement TEXT,
  statut TEXT DEFAULT 'installe',
  installe_le TEXT DEFAULT (datetime('now')),
  derniere_utilisation TEXT,
  UNIQUE(moteur, nom_moteur)
);
CREATE TABLE IF NOT EXISTS model_downloads (
  id TEXT PRIMARY KEY,
  quoi TEXT NOT NULL,
  url TEXT,
  destination TEXT,
  octets_recus INTEGER DEFAULT 0,
  octets_total INTEGER,
  sha256_attendu TEXT,
  etat TEXT NOT NULL,                -- en_cours, termine, annule, erreur
  erreur TEXT,
  debut TEXT DEFAULT (datetime('now')),
  fin TEXT
);
CREATE TABLE IF NOT EXISTS model_configurations (
  installed_id INTEGER NOT NULL REFERENCES installed_models(id) ON DELETE CASCADE,
  cle TEXT NOT NULL,
  valeur TEXT,
  PRIMARY KEY (installed_id, cle)
);
CREATE TABLE IF NOT EXISTS model_benchmarks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  moteur TEXT NOT NULL,
  nom_moteur TEXT NOT NULL,
  date TEXT DEFAULT (datetime('now')),
  tokens_par_seconde REAL,
  latence_premier_token_ms INTEGER,
  memoire_octets INTEGER,
  reussi INTEGER NOT NULL,
  detail TEXT
);
CREATE TABLE IF NOT EXISTS model_usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  moteur TEXT NOT NULL,
  nom_moteur TEXT NOT NULL,
  date TEXT DEFAULT (datetime('now')),
  module TEXT,                       -- chat, agent, code…
  tokens_entree INTEGER,
  tokens_sortie INTEGER,
  duree_ms INTEGER,
  erreur TEXT
);
CREATE TABLE IF NOT EXISTS api_providers (
  id TEXT PRIMARY KEY,               -- elevenlabs…
  nom TEXT NOT NULL,
  payant INTEGER NOT NULL DEFAULT 1,
  internet_requis INTEGER NOT NULL DEFAULT 1,
  cle_ref TEXT,                      -- référence dans le coffre du système, JAMAIS la clé
  verifie_le TEXT
);
CREATE TABLE IF NOT EXISTS voice_catalog (
  id TEXT PRIMARY KEY,
  fournisseur TEXT NOT NULL,         -- kokoro, piper, elevenlabs…
  nom TEXT NOT NULL,
  langue TEXT,
  locale INTEGER NOT NULL DEFAULT 1, -- 1 = hors ligne possible
  details TEXT
);
CREATE TABLE IF NOT EXISTS agent_profiles (
  id TEXT PRIMARY KEY,
  nom TEXT NOT NULL,
  mission TEXT,
  parent_id TEXT REFERENCES agent_profiles(id) ON DELETE SET NULL,
  permissions TEXT,                  -- JSON : ce que l'agent a le droit de faire
  cree_le TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS agent_model_assignments (
  agent_id TEXT NOT NULL REFERENCES agent_profiles(id) ON DELETE CASCADE,
  tache TEXT NOT NULL DEFAULT 'defaut',
  moteur TEXT NOT NULL,
  nom_moteur TEXT NOT NULL,
  PRIMARY KEY (agent_id, tache)
);
