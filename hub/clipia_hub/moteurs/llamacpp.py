"""Connecteur llama.cpp (https://github.com/ggml-org/llama.cpp, licence MIT).

Installe les binaires officiels publiés sur GitHub (empreinte SHA-256 vérifiée) dans le dossier
de Clipia Hub, en choisissant la variante adaptée : CUDA, Vulkan, Metal (intégré à la version
macOS ARM64) ou processeur seul. Lance llama-server (API compatible OpenAI) sur 127.0.0.1:8081.
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
from pathlib import Path

from .. import chemins, sources, telecharge
from .base import SYSTEME, ErreurMoteur, Moteur, extraire, http_local


class LlamaCpp(Moteur):
    id = "llamacpp"
    nom = "llama.cpp"
    port = 8081
    site = "https://github.com/ggml-org/llama.cpp"
    licence = "MIT"

    def __init__(self):
        super().__init__()
        self.modele_charge: str | None = None

    @property
    def dossier_modeles(self) -> Path:
        return chemins.sous_dossier("modeles", "gguf")

    def _meta(self) -> dict:
        try:
            return json.loads((self.dossier / "installe.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}

    def executable(self) -> Path | None:
        nom = "llama-server.exe" if SYSTEME == "Windows" else "llama-server"
        for p in sorted(self.dossier.rglob(nom)):
            if p.is_file():
                return p
        w = shutil.which("llama-server")
        return Path(w) if w else None

    def version(self) -> str | None:
        exe = self.executable()
        if not exe:
            return None
        try:
            r = subprocess.run([str(exe), "--version"], capture_output=True, text=True, timeout=20,
                               cwd=str(exe.parent), **({"creationflags": 0x08000000} if SYSTEME == "Windows" else {}))
            m = re.search(r"version:\s*(\S+)", (r.stdout or "") + (r.stderr or ""))
            # le numéro de version officiel est le nom de la version GitHub installée (ex. b13171)
            return self._meta().get("tag") or (m.group(1) if m else None)
        except (OSError, subprocess.SubprocessError):
            return self._meta().get("tag")

    def en_marche(self) -> bool:
        try:
            r = http_local("GET", self.url + "/health", delai=3)
            return r.get("status") == "ok"
        except ErreurMoteur:
            return False

    # — choix de la variante —
    def variante(self, materiel: dict) -> tuple[str, list[str]]:
        acc = materiel.get("accelerations") or {}
        arm = materiel.get("architecture") == "arm64"
        nv = any((g.get("fabricant") == "NVIDIA") for g in materiel.get("gpu") or []) and acc.get("cuda")
        if SYSTEME == "Windows":
            if arm:
                return "cpu", [r"bin-win-cpu-arm64\.zip$"]
            if nv:
                return "cuda", [r"bin-win-cuda-12\.\d+-x64\.zip$", r"bin-win-cuda-1\d\.\d+-x64\.zip$", r"bin-win-vulkan-x64\.zip$", r"bin-win-cpu-x64\.zip$"]
            if acc.get("vulkan") and materiel.get("gpu"):
                return "vulkan", [r"bin-win-vulkan-x64\.zip$", r"bin-win-cpu-x64\.zip$"]
            return "cpu", [r"bin-win-cpu-x64\.zip$"]
        if SYSTEME == "Darwin":
            return ("metal", [r"bin-macos-arm64\.(zip|tar\.gz)$"]) if arm else ("cpu", [r"bin-macos-x64\.(zip|tar\.gz)$"])
        a = "arm64" if arm else "x64"
        if acc.get("vulkan") and materiel.get("gpu") and not arm:
            return "vulkan", [rf"bin-ubuntu-vulkan-{a}\.(zip|tar\.gz)$", rf"bin-ubuntu-{a}\.(zip|tar\.gz)$"]
        return "cpu", [rf"bin-ubuntu-{a}\.(zip|tar\.gz)$"]

    def plan_installation(self, materiel: dict) -> dict:
        var, motifs = self.variante(materiel)
        rel = sources.derniere_version(sources.DEPOTS["llamacpp"], motifs, [r"cudart"])
        f = sources.choisir(rel["fichiers"], motifs, [r"cudart"])
        if not f:
            return {"possible": False, "version": rel["tag"], "alternative": "ollama",
                    "raison": "Pas de binaire officiel llama.cpp pour ce système dans la dernière version.",
                    "fichiers_publies": [x["nom"] for x in rel["fichiers"]][:60]}
        if "cuda" not in f["nom"] and var == "cuda":
            var = "vulkan" if "vulkan" in f["nom"] else "cpu"
        fichiers = [f]
        if "cuda" in f["nom"]:
            ver = re.search(r"cuda-([\d.]+)-x64", f["nom"]).group(1)
            rt = sources.choisir(rel["fichiers"], [rf"^cudart-llama-bin-win-cuda-{re.escape(ver)}-x64\.zip$"])
            if rt:
                fichiers.append(rt)
        return {"possible": True, "version": rel["tag"], "variante": var, "fichiers": fichiers, "page": rel["page"],
                "taille_octets": sum(x["taille"] or 0 for x in fichiers),
                "empreinte_verifiee": all(x["sha256"] for x in fichiers),
                "etapes": [f"Télécharger {x['nom']} ({rel['tag']})" for x in fichiers] +
                          ["Vérifier les empreintes SHA-256 publiées par GitHub", f"Extraire dans {self.dossier}",
                           "Tester llama-server --version"],
                "risque": "Aucun : fichiers dans le dossier de Clipia Hub.", "confirmation_requise": True}

    def installer(self, tache, materiel: dict) -> dict:
        tache.etape_suivante("Lecture de la version officielle sur GitHub")
        plan = self.plan_installation(materiel)
        if not plan["possible"]:
            raise ErreurMoteur(plan["raison"])
        cible = self.dossier / plan["version"]
        for f in plan["fichiers"]:
            tache.etape_suivante(f"Téléchargement de {f['nom']}")
            dest = self.dossier / "telechargements" / f["nom"]
            telecharge.telecharger(f["url"], dest, f["sha256"], tache.maj, tache.arret)
            tache.etape_suivante(f"Extraction de {f['nom']}")
            extraire(dest, cible)
        # Les binaires CUDA (cudart) doivent être à côté de llama-server
        exe = next(iter(sorted(cible.rglob("llama-server.exe" if SYSTEME == "Windows" else "llama-server"))), None)
        if not exe:
            raise ErreurMoteur("llama-server introuvable dans l'archive officielle.")
        if SYSTEME == "Windows":
            for dll in cible.glob("*.dll"):
                if dll.parent != exe.parent:
                    shutil.copy2(dll, exe.parent / dll.name)
        # Ne garder qu'une version : retirer les anciennes du dossier du hub (jamais les modèles)
        for ancien in self.dossier.iterdir():
            if ancien.is_dir() and ancien.name != "telechargements" and ancien != cible:
                shutil.rmtree(ancien, ignore_errors=True)
        (self.dossier / "installe.json").write_text(json.dumps({"tag": plan["version"], "variante": plan["variante"],
                                                                 "fichiers": [f["nom"] for f in plan["fichiers"]]}), encoding="utf-8")
        tache.etape_suivante("Test : llama-server --version")
        v = self.version()
        if not v:
            raise ErreurMoteur("llama-server ne se lance pas (bibliothèques manquantes ?).")
        return {"version": v, "variante": plan["variante"], "executable": str(self.executable())}

    def commande_demarrage(self, modele: str | None = None, contexte: int = 4096, **options) -> list[str]:
        exe = self.executable()
        if not exe:
            raise ErreurMoteur("llama.cpp n'est pas installé.")
        chemin = self.trouver_modele(modele)
        self.modele_charge = chemin.name
        cmd = [str(exe), "-m", str(chemin), "--host", "127.0.0.1", "--port", str(self.port), "-c", str(int(contexte)),
               "--alias", chemin.stem]
        if self._meta().get("variante") in ("cuda", "vulkan", "metal"):
            cmd += ["-ngl", "999"]
        return cmd

    def trouver_modele(self, modele: str | None) -> Path:
        if modele:
            p = Path(modele)
            if p.is_file() and p.suffix.lower() == ".gguf":
                return p
            q = self.dossier_modeles / (modele if modele.endswith(".gguf") else modele + ".gguf")
            if q.is_file():
                return q
            raise ErreurMoteur(f"Modèle GGUF introuvable : {modele}")
        l = sorted(self.dossier_modeles.glob("*.gguf"))
        if not l:
            raise ErreurMoteur("Aucun modèle GGUF installé pour llama.cpp.")
        return l[0]

    def importer_depuis_ollama(self, ollama, nom: str) -> Path:
        """Réutilise le fichier GGUF déjà téléchargé par Ollama (pas de second téléchargement)."""
        info = http_local("POST", ollama.url + "/api/show", {"model": nom}, delai=20)
        m = re.search(r"^FROM\s+(\S+)", info.get("modelfile", ""), re.M)
        if not m or not Path(m.group(1)).is_file():
            raise ErreurMoteur(f"Fichier GGUF du modèle Ollama {nom} introuvable.")
        dest = self.dossier_modeles / (re.sub(r"[^A-Za-z0-9._-]", "-", nom) + ".gguf")
        if not dest.exists():
            try:
                dest.hardlink_to(m.group(1))
            except OSError:
                shutil.copy2(m.group(1), dest)
        return dest

    def modeles(self) -> list[dict]:
        l = [{"id": p.stem, "moteur": self.id, "taille_octets": p.stat().st_size, "fichier": str(p),
              "charge": p.name == self.modele_charge and self.en_marche()} for p in sorted(self.dossier_modeles.glob("*.gguf"))]
        return l

    def capacites(self) -> list[str]:
        return ["chat", "streaming", "structure", "embeddings"]
