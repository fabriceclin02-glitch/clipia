"""Connecteur Ollama (https://github.com/ollama/ollama, licence MIT).

Installation depuis la version officielle publiée sur GitHub, empreinte SHA-256 vérifiée :
- Windows : OllamaSetup.exe (installateur officiel, sans droits administrateur) ;
- Linux : archive portable officielle, extraite dans le dossier de Clipia Hub (pas de sudo) ;
- macOS : archive portable officielle de l'outil en ligne de commande.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
from pathlib import Path

from .. import sources, telecharge
from .base import SYSTEME, ErreurMoteur, Moteur, extraire, http_local


class Ollama(Moteur):
    id = "ollama"
    nom = "Ollama"
    port = 11434
    site = "https://github.com/ollama/ollama"
    licence = "MIT"

    def executable(self) -> Path | None:
        candidats = [self.dossier / "bin" / "ollama", self.dossier / "ollama", self.dossier / "ollama.exe"]
        if SYSTEME == "Windows":
            candidats.append(Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "Ollama" / "ollama.exe")
        elif SYSTEME == "Darwin":
            candidats += [Path("/Applications/Ollama.app/Contents/Resources/ollama"), Path("/opt/homebrew/bin/ollama")]
        candidats.append(Path("/usr/local/bin/ollama"))
        for c in candidats:
            if c.is_file():
                return c
        w = shutil.which("ollama")
        return Path(w) if w else None

    def en_marche(self) -> bool:
        try:
            http_local("GET", self.url + "/api/version", delai=3)
            return True
        except ErreurMoteur:
            return False

    def version(self) -> str | None:
        try:
            return http_local("GET", self.url + "/api/version", delai=3).get("version")
        except ErreurMoteur:
            exe = self.executable()
            if not exe:
                return None
            try:
                r = subprocess.run([str(exe), "--version"], capture_output=True, text=True, timeout=10)
                return (r.stdout or r.stderr).strip().split()[-1] if (r.stdout or r.stderr).strip() else None
            except (OSError, subprocess.SubprocessError):
                return None

    def _motifs(self, materiel: dict) -> tuple[list[str], list[str]]:
        arch = "arm64" if materiel.get("architecture") == "arm64" else "amd64"
        if SYSTEME == "Windows":
            return [r"^OllamaSetup\.exe$"], []
        if SYSTEME == "Darwin":
            return [r"^ollama-darwin\.tgz$", r"^ollama-darwin\.tar\.(gz|zst)$"], []
        return [rf"^ollama-linux-{arch}\.(tgz|tar\.gz|tar\.zst)$"], [r"rocm", r"jetpack"]

    def plan_installation(self, materiel: dict) -> dict:
        motifs, ex = self._motifs(materiel)
        rel = sources.derniere_version(sources.DEPOTS["ollama"], motifs, ex)
        f = sources.choisir(rel["fichiers"], motifs, ex)
        if not f:
            return {"possible": False, "raison": "Aucun fichier officiel pour ce système dans la dernière version.",
                    "alternative": "llama.cpp", "version": rel["tag"]}
        etapes = ["Télécharger " + f["nom"] + " depuis la version officielle " + rel["tag"],
                  "Vérifier l'empreinte SHA-256 publiée par GitHub" if f["sha256"] else "Aucune empreinte publiée : vérification impossible"]
        if SYSTEME == "Windows":
            etapes.append("Lancer l'installateur officiel en mode silencieux (dossier utilisateur, sans droits admin)")
        else:
            etapes.append("Extraire dans " + str(self.dossier) + " (aucune modification du système)")
        etapes += ["Démarrer Ollama sur 127.0.0.1:11434", "Vérifier qu'il répond"]
        risque = "Exécute l'installateur officiel d'Ollama." if SYSTEME == "Windows" else "Aucun : fichiers dans le dossier de Clipia Hub."
        return {"possible": True, "version": rel["tag"], "fichier": f, "etapes": etapes, "page": rel["page"],
                "taille_octets": f["taille"], "empreinte_verifiee": bool(f["sha256"]), "risque": risque,
                "confirmation_requise": True}

    def installer(self, tache, materiel: dict) -> dict:
        tache.etape_suivante("Lecture de la version officielle sur GitHub")
        plan = self.plan_installation(materiel)
        if not plan["possible"]:
            raise ErreurMoteur(plan["raison"])
        f = plan["fichier"]
        tache.etape_suivante(f"Téléchargement de {f['nom']}")
        dest = self.dossier / "telechargements" / f["nom"]
        telecharge.telecharger(f["url"], dest, f["sha256"], tache.maj, tache.arret)
        tache.etape_suivante("Empreinte vérifiée" if f["sha256"] else "Pas d'empreinte publiée")
        if SYSTEME == "Windows":
            tache.etape_suivante("Installation (installateur officiel)")
            r = subprocess.run([str(dest), "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/SP-"],
                               capture_output=True, text=True, timeout=900, creationflags=0x08000000)
            if r.returncode != 0:
                raise ErreurMoteur(f"L'installateur d'Ollama a échoué (code {r.returncode}).")
        else:
            tache.etape_suivante("Extraction")
            extraire(dest, self.dossier)
        if not self.executable():
            raise ErreurMoteur("Installation terminée mais ollama introuvable.")
        tache.etape_suivante("Démarrage d'Ollama")
        d = self.demarrer(attendre_s=90)
        tache.etape_suivante("Test : Ollama répond")
        return {"version": self.version(), "executable": str(self.executable()), "demarrage": d}

    def commande_demarrage(self, **options) -> list[str]:
        exe = self.executable()
        if not exe:
            raise ErreurMoteur("Ollama n'est pas installé.")
        return [str(exe), "serve"]

    def env_demarrage(self) -> dict:
        return {"OLLAMA_HOST": f"127.0.0.1:{self.port}"}

    # — modèles —
    def modeles(self) -> list[dict]:
        r = http_local("GET", self.url + "/api/tags", delai=10)
        out = []
        for m in r.get("models", []):
            det = m.get("details") or {}
            out.append({"id": m.get("name"), "moteur": self.id, "taille_octets": m.get("size"),
                        "famille": det.get("family"), "parametres": det.get("parameter_size"),
                        "quantification": det.get("quantization_level"), "format": det.get("format"),
                        "modifie": m.get("modified_at")})
        return out

    def capacites_modele(self, nom: str) -> list[str]:
        """Capacités déclarées par Ollama (/api/show → capabilities) ; rien n'est supposé."""
        r = http_local("POST", self.url + "/api/show", {"model": nom}, delai=20)
        caps = r.get("capabilities") or []
        trad = {"completion": "chat", "tools": "outils", "vision": "vision", "embedding": "embeddings",
                "thinking": "raisonnement", "insert": "insertion"}
        return [trad.get(c, c) for c in caps]

    def telecharger_modele(self, nom: str, tache) -> dict:
        tache.etape_suivante(f"Téléchargement de {nom} (bibliothèque Ollama)")
        r = http_local("POST", self.url + "/api/pull", {"model": nom, "stream": True}, delai=3600, brut=True)
        dernier = {}
        with r:
            for ligne in r:
                if tache.arret.is_set():
                    raise ErreurMoteur("Annulé (Ollama reprendra là où il s'est arrêté).")
                try:
                    d = json.loads(ligne)
                except ValueError:
                    continue
                if d.get("error"):
                    raise ErreurMoteur(d["error"])
                dernier = d
                tot, fait = d.get("total"), d.get("completed")
                tache.maj({"statut": d.get("status"), "recu": fait, "total": tot,
                           "pourcent": round(fait * 100 / tot, 1) if tot and fait else None})
        if dernier.get("status") != "success":
            raise ErreurMoteur(f"Téléchargement incomplet ({dernier.get('status')}).")
        return {"modele": nom, "ok": True}

    def supprimer_modele(self, nom: str) -> dict:
        http_local("DELETE", self.url + "/api/delete", {"model": nom}, delai=60)
        return {"ok": True, "modele": nom}

    def capacites(self) -> list[str]:
        return ["chat", "streaming", "structure", "outils", "vision", "embeddings"]
