"""Base SQLite locale du hub (fichier hub.sqlite3 dans le dossier de données)."""
from __future__ import annotations

import json
import sqlite3
import threading
from pathlib import Path

from . import chemins

_verrou = threading.Lock()


class Base:
    def __init__(self, chemin: Path | None = None):
        self.chemin = chemin or chemins.dossier_donnees() / "hub.sqlite3"
        self.cx = sqlite3.connect(str(self.chemin), check_same_thread=False)
        self.cx.row_factory = sqlite3.Row
        schema = (Path(__file__).with_name("schema.sql")).read_text(encoding="utf-8")
        with _verrou:
            self.cx.executescript(schema)
            self.cx.commit()

    def tables(self) -> list[str]:
        return [r[0] for r in self.cx.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")]

    def executer(self, sql: str, params: tuple = ()) -> sqlite3.Cursor:
        with _verrou:
            c = self.cx.execute(sql, params)
            self.cx.commit()
            return c

    def lignes(self, sql: str, params: tuple = ()) -> list[dict]:
        with _verrou:
            return [dict(r) for r in self.cx.execute(sql, params)]

    def enregistrer_diagnostic(self, d: dict) -> int:
        vram = max([g.get("vram_octets") or 0 for g in d.get("gpu") or []] or [0])
        c = self.executer(
            "INSERT INTO hardware_profiles(profil, ram_octets, vram_octets, systeme, architecture, diagnostic_json) VALUES (?,?,?,?,?,?)",
            (d["profil"]["nom"], (d.get("memoire") or {}).get("total_octets"), vram or None,
             (d.get("systeme") or {}).get("nom"), d.get("architecture"), json.dumps(d, ensure_ascii=False)))
        return int(c.lastrowid)

    def dernier_diagnostic(self) -> dict | None:
        l = self.lignes("SELECT diagnostic_json FROM hardware_profiles ORDER BY id DESC LIMIT 1")
        return json.loads(l[0]["diagnostic_json"]) if l else None

    def noter_installe(self, moteur: str, nom: str, taille: int | None = None, emplacement: str | None = None):
        self.executer(
            "INSERT INTO installed_models(moteur, nom_moteur, taille_octets, emplacement) VALUES (?,?,?,?) "
            "ON CONFLICT(moteur, nom_moteur) DO UPDATE SET taille_octets=excluded.taille_octets, statut='installe'",
            (moteur, nom, taille, emplacement))

    def noter_usage(self, moteur: str, nom: str, module: str, duree_ms: int, erreur: str | None = None):
        self.executer("INSERT INTO model_usage(moteur, nom_moteur, module, duree_ms, erreur) VALUES (?,?,?,?,?)",
                      (moteur, nom, module, duree_ms, erreur))
        self.executer("UPDATE installed_models SET derniere_utilisation=datetime('now') WHERE moteur=? AND nom_moteur=?",
                      (moteur, nom))
