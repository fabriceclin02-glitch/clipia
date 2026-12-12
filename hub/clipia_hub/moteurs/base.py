"""Connecteur de moteur : ce que chaque moteur (Ollama, llama.cpp, LocalAI…) doit savoir faire.

Les trois moteurs de la phase 2 parlent tous l'API « OpenAI » (/v1/chat/completions,
/v1/models, /v1/embeddings) : l'adaptateur commun de Clipia s'appuie dessus.
"""
from __future__ import annotations

import json
import os
import platform
import shutil
import subprocess
import tarfile
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path
from typing import Any, Iterator

from .. import chemins

SYSTEME = platform.system()
# Les appels vers 127.0.0.1 ne doivent jamais passer par un proxy d'entreprise.
_local = urllib.request.build_opener(urllib.request.ProxyHandler({}))


class ErreurMoteur(Exception):
    pass


def http_local(methode: str, url: str, corps: Any = None, delai: float = 30, brut: bool = False):
    data = None if corps is None else (corps if isinstance(corps, bytes) else json.dumps(corps).encode())
    req = urllib.request.Request(url, data=data, method=methode, headers={"Content-Type": "application/json"})
    try:
        r = _local.open(req, timeout=delai)
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", "replace")[:400]
        raise ErreurMoteur(f"HTTP {e.code} : {detail}") from None
    except (urllib.error.URLError, OSError) as e:
        raise ErreurMoteur(f"Moteur injoignable ({url}) : {getattr(e, 'reason', e)}") from None
    if brut:
        return r
    with r:
        txt = r.read().decode("utf-8", "replace")
    return json.loads(txt) if txt.strip() else {}


def extraire(archive: Path, dest: Path) -> None:
    """Extrait zip / tar.gz / tgz en refusant tout chemin qui sortirait du dossier (zip slip)."""
    dest.mkdir(parents=True, exist_ok=True)
    racine = dest.resolve()
    n = archive.name.lower()
    if n.endswith(".zip"):
        with zipfile.ZipFile(archive) as z:
            for m in z.namelist():
                if not (dest / m).resolve().is_relative_to(racine):
                    raise ErreurMoteur(f"Archive dangereuse (chemin {m}) : refusée.")
            z.extractall(dest)
    elif n.endswith((".tar.gz", ".tgz", ".tar.xz", ".tar")):
        with tarfile.open(archive) as t:
            for m in t.getmembers():
                if not (dest / m.name).resolve().is_relative_to(racine) or m.issym() and os.path.isabs(m.linkname):
                    raise ErreurMoteur(f"Archive dangereuse (chemin {m.name}) : refusée.")
            t.extractall(dest)
    elif n.endswith(".tar.zst"):
        if not shutil.which("tar"):
            raise ErreurMoteur("Archive .tar.zst : l'outil tar du système est nécessaire.")
        r = subprocess.run(["tar", "--zstd", "-xf", str(archive), "-C", str(dest)], capture_output=True, text=True)
        if r.returncode != 0:
            raise ErreurMoteur("Extraction .tar.zst impossible : " + r.stderr[:300])
    else:
        raise ErreurMoteur(f"Format d'archive inconnu : {archive.name}")
    # Rendre exécutables les binaires extraits (Linux/macOS)
    if SYSTEME != "Windows":
        for p in dest.rglob("*"):
            if p.is_file() and (p.suffix in ("", ".so", ".dylib") or ".so." in p.name):
                p.chmod(p.stat().st_mode | 0o755)


class Moteur:
    id = "base"
    nom = "Moteur"
    port = 0
    site = ""
    licence = ""          # licence du MOTEUR (pas des modèles)

    def __init__(self):
        self.processus: subprocess.Popen | None = None
        self.journal = chemins.sous_dossier("journaux") / f"{self.id}.log"

    # — chemins —
    @property
    def dossier(self) -> Path:
        return chemins.sous_dossier("moteurs", self.id)

    @property
    def url(self) -> str:
        return f"http://127.0.0.1:{self.port}"

    # — à fournir par chaque moteur —
    def executable(self) -> Path | None:
        raise NotImplementedError

    def version(self) -> str | None:
        return None

    def en_marche(self) -> bool:
        raise NotImplementedError

    def plan_installation(self, materiel: dict) -> dict:
        raise NotImplementedError

    def installer(self, tache, materiel: dict) -> dict:
        raise NotImplementedError

    def commande_demarrage(self, **options) -> list[str]:
        raise NotImplementedError

    def modeles(self) -> list[dict]:
        r = http_local("GET", self.url + "/v1/models", delai=10)
        return [{"id": m.get("id"), "moteur": self.id} for m in r.get("data", [])]

    def capacites(self) -> list[str]:
        return ["chat", "streaming", "embeddings"]

    # — commun —
    def etat(self) -> dict:
        exe = self.executable()
        marche = self.en_marche()
        return {"id": self.id, "nom": self.nom, "installe": bool(exe) or marche, "executable": str(exe) if exe else None,
                "version": self.version() if (exe or marche) else None, "en_marche": marche,
                "lance_par_hub": bool(self.processus and self.processus.poll() is None),
                "url": self.url, "site": self.site, "licence": self.licence, "capacites": self.capacites()}

    def demarrer(self, attendre_s: float = 60, **options) -> dict:
        if self.en_marche():
            return {"ok": True, "deja": True}
        cmd = self.commande_demarrage(**options)
        kw: dict[str, Any] = {}
        if SYSTEME == "Windows":
            kw["creationflags"] = 0x08000000
        env = {**os.environ, **self.env_demarrage()}
        log = open(self.journal, "ab")
        self.processus = subprocess.Popen(cmd, stdout=log, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
                                          cwd=str(Path(cmd[0]).parent), env=env, **kw)
        t0 = time.time()
        while time.time() - t0 < attendre_s:
            if self.processus.poll() is not None:
                raise ErreurMoteur(f"{self.nom} s'est arrêté au démarrage (code {self.processus.returncode}). "
                                   f"Journal : {self.journal}\n{self.fin_journal()}")
            if self.en_marche():
                return {"ok": True, "pid": self.processus.pid, "duree_s": round(time.time() - t0, 1)}
            time.sleep(0.5)
        raise ErreurMoteur(f"{self.nom} ne répond pas après {attendre_s:.0f} s. Journal : {self.journal}\n{self.fin_journal()}")

    def env_demarrage(self) -> dict:
        return {}

    def arreter(self) -> dict:
        """Arrête uniquement le processus lancé par le hub, jamais un moteur lancé par quelqu'un d'autre."""
        if not (self.processus and self.processus.poll() is None):
            return {"ok": False, "raison": "Ce moteur n'a pas été lancé par Clipia Hub : je n'y touche pas."}
        self.processus.terminate()
        try:
            self.processus.wait(15)
        except subprocess.TimeoutExpired:
            self.processus.kill()
        return {"ok": True}

    def fin_journal(self, n: int = 2000) -> str:
        try:
            return self.journal.read_bytes()[-n:].decode("utf-8", "replace")
        except OSError:
            return ""

    # — adaptateur OpenAI —
    def chat(self, corps: dict, delai: float = 600) -> dict:
        return http_local("POST", self.url + "/v1/chat/completions", corps, delai=delai)

    def chat_flux(self, corps: dict, delai: float = 600) -> Iterator[bytes]:
        r = http_local("POST", self.url + "/v1/chat/completions", {**corps, "stream": True}, delai=delai, brut=True)
        with r:
            for ligne in r:
                yield ligne

    def embeddings(self, corps: dict) -> dict:
        return http_local("POST", self.url + "/v1/embeddings", corps, delai=120)
