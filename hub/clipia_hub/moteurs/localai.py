"""Connecteur LocalAI (https://github.com/mudler/LocalAI, licence MIT).

API unique compatible OpenAI pour plusieurs familles (texte, images, audio, transcription).
- Linux et macOS : binaire officiel publié sur GitHub (empreinte SHA-256 vérifiée), dans le
  dossier de Clipia Hub ;
- Windows : pas de binaire officiel → image Docker officielle si Docker tourne, sinon on
  propose Ollama ou llama.cpp à la place.
"""
from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

from .. import chemins, sources, telecharge
from .base import SYSTEME, ErreurMoteur, Moteur, http_local

IMAGE_DOCKER = "localai/localai:latest"
CONTENEUR = "clipia-localai"


class LocalAI(Moteur):
    id = "localai"
    nom = "LocalAI"
    port = 8080
    site = "https://github.com/mudler/LocalAI"
    licence = "MIT"

    def executable(self) -> Path | None:
        for p in sorted(self.dossier.glob("local-ai*")):
            if p.is_file() and not p.name.endswith(".part"):
                return p
        w = shutil.which("local-ai")
        return Path(w) if w else None

    def _docker_conteneur(self) -> bool:
        if not shutil.which("docker"):
            return False
        r = subprocess.run(["docker", "ps", "-a", "--filter", f"name=^{CONTENEUR}$", "--format", "{{.Names}}"],
                           capture_output=True, text=True, timeout=15)
        return CONTENEUR in r.stdout

    def etat(self) -> dict:
        d = super().etat()
        if not d["installe"] and SYSTEME == "Windows":
            try:
                d["installe"] = self._docker_conteneur()
                d["mode"] = "docker" if d["installe"] else None
            except (OSError, subprocess.SubprocessError):
                pass
        return d

    def en_marche(self) -> bool:
        try:
            http_local("GET", self.url + "/readyz", delai=3)
            return True
        except ErreurMoteur:
            return False

    def version(self) -> str | None:
        try:
            r = http_local("GET", self.url + "/version", delai=3)
            return r.get("version")
        except ErreurMoteur:
            exe = self.executable()
            return exe.name.split("-")[2] if exe and exe.name.count("-") >= 3 else None

    def plan_installation(self, materiel: dict) -> dict:
        if SYSTEME == "Windows":
            dk = materiel.get("docker") or {}
            if dk.get("en_marche"):
                return {"possible": True, "mode": "docker", "version": "latest",
                        "etapes": [f"Télécharger l'image officielle {IMAGE_DOCKER}",
                                   f"Créer le conteneur {CONTENEUR} limité à 127.0.0.1:{self.port}", "Vérifier /readyz"],
                        "risque": "Télécharge une image Docker de plusieurs Go.", "empreinte_verifiee": True,
                        "confirmation_requise": True}
            return {"possible": False, "raison": "LocalAI ne publie pas de version Windows : il faut Docker Desktop (ou WSL).",
                    "alternative": "ollama"}
        os_ = "darwin" if SYSTEME == "Darwin" else "linux"
        arch = "arm64" if materiel.get("architecture") == "arm64" else "amd64"
        rel = sources.derniere_version(sources.DEPOTS["localai"], [rf"^local-ai-v?[\d.]+-{os_}-{arch}$"], [r"\.sha256$", r"launcher"])
        f = sources.choisir(rel["fichiers"], [rf"^local-ai-v?[\d.]+-{os_}-{arch}$"], [r"\.sha256$", r"launcher"])
        if not f:
            return {"possible": False, "version": rel["tag"], "alternative": "ollama",
                    "raison": f"Pas de binaire LocalAI {os_}-{arch} dans la dernière version.",
                    "fichiers_publies": [x["nom"] for x in rel["fichiers"]][:60]}
        return {"possible": True, "mode": "binaire", "version": rel["tag"], "fichier": f, "page": rel["page"],
                "taille_octets": f["taille"], "empreinte_verifiee": bool(f["sha256"]),
                "etapes": [f"Télécharger {f['nom']}", "Vérifier l'empreinte SHA-256", f"Placer dans {self.dossier}",
                           "Démarrer LocalAI sur 127.0.0.1:8080", "Vérifier /readyz"],
                "risque": "Aucun : fichier dans le dossier de Clipia Hub. LocalAI télécharge ses moteurs à la demande.",
                "confirmation_requise": True}

    def installer(self, tache, materiel: dict) -> dict:
        tache.etape_suivante("Lecture de la version officielle")
        plan = self.plan_installation(materiel)
        if not plan["possible"]:
            raise ErreurMoteur(plan["raison"] + " Alternative : " + plan.get("alternative", ""))
        if plan["mode"] == "docker":
            tache.etape_suivante(f"docker pull {IMAGE_DOCKER}")
            r = subprocess.run(["docker", "pull", IMAGE_DOCKER], capture_output=True, text=True, timeout=3600)
            if r.returncode != 0:
                raise ErreurMoteur("docker pull a échoué : " + r.stderr[-300:])
            tache.etape_suivante("Création du conteneur")
            r = subprocess.run(["docker", "create", "--name", CONTENEUR, "-p", f"127.0.0.1:{self.port}:8080",
                                "-v", f"{chemins.sous_dossier('modeles', 'localai')}:/models", IMAGE_DOCKER],
                               capture_output=True, text=True, timeout=120)
            if r.returncode != 0 and "already in use" not in r.stderr:
                raise ErreurMoteur("docker create a échoué : " + r.stderr[-300:])
            return {"mode": "docker", "image": IMAGE_DOCKER}
        f = plan["fichier"]
        tache.etape_suivante(f"Téléchargement de {f['nom']}")
        dest = self.dossier / f["nom"]
        telecharge.telecharger(f["url"], dest, f["sha256"], tache.maj, tache.arret)
        dest.chmod(0o755)
        for ancien in self.dossier.glob("local-ai*"):
            if ancien != dest and ancien.is_file():
                ancien.unlink()
        return {"mode": "binaire", "version": plan["version"], "executable": str(dest)}

    def demarrer(self, attendre_s: float = 180, **options) -> dict:
        if SYSTEME == "Windows" and not self.executable() and self._docker_conteneur():
            r = subprocess.run(["docker", "start", CONTENEUR], capture_output=True, text=True, timeout=60)
            if r.returncode != 0:
                raise ErreurMoteur("docker start a échoué : " + r.stderr[-300:])
            import time
            t0 = time.time()
            while time.time() - t0 < attendre_s:
                if self.en_marche():
                    return {"ok": True, "mode": "docker"}
                time.sleep(1)
            raise ErreurMoteur("LocalAI (Docker) ne répond pas.")
        return super().demarrer(attendre_s=attendre_s, **options)

    def commande_demarrage(self, **options) -> list[str]:
        exe = self.executable()
        if not exe:
            raise ErreurMoteur("LocalAI n'est pas installé.")
        return [str(exe), "run"]

    def env_demarrage(self) -> dict:
        return {"LOCALAI_ADDRESS": f"127.0.0.1:{self.port}",
                "LOCALAI_MODELS_PATH": str(chemins.sous_dossier("modeles", "localai")),
                "LOCALAI_BACKENDS_PATH": str(chemins.sous_dossier("moteurs", "localai", "backends"))}

    def capacites(self) -> list[str]:
        return ["chat", "streaming", "structure", "outils", "vision", "audio", "embeddings", "images", "transcription"]
