"""Téléchargements sûrs : HTTPS seulement, liste blanche d'hôtes (redirections comprises),
reprise après coupure (en-tête Range), empreinte SHA-256 vérifiée, progression, annulation."""
from __future__ import annotations

import hashlib
import os
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Callable

# Hôtes officiels autorisés. Toute redirection vers un autre hôte est refusée.
HOTES_AUTORISES = (
    "github.com", "api.github.com", "objects.githubusercontent.com",
    "release-assets.githubusercontent.com", "github-releases.githubusercontent.com",
    "ollama.com", "registry.ollama.ai",
    "huggingface.co", "cdn-lfs.huggingface.co", "cdn-lfs-us-1.huggingface.co", "cas-bridge.xethub.hf.co",
)


class Annule(Exception):
    pass


class SourceRefusee(Exception):
    pass


def hote_autorise(url: str) -> bool:
    u = urllib.parse.urlparse(url)
    if u.scheme != "https":
        return False
    h = (u.hostname or "").lower()
    return any(h == a or h.endswith("." + a) for a in HOTES_AUTORISES)


class _Redirections(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not hote_autorise(newurl):
            raise SourceRefusee(f"Redirection refusée vers une source non autorisée : {urllib.parse.urlparse(newurl).hostname}")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


_ouvreur = urllib.request.build_opener(_Redirections())


def ouvrir(url: str, entetes: dict | None = None, delai: float = 30):
    if not hote_autorise(url):
        raise SourceRefusee(f"Source non autorisée : {url}")
    req = urllib.request.Request(url, headers={"User-Agent": "ClipiaHub", **(entetes or {})})
    return _ouvreur.open(req, timeout=delai)


def sha256_fichier(p: Path) -> str:
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for bloc in iter(lambda: f.read(1 << 20), b""):
            h.update(bloc)
    return h.hexdigest()


def telecharger(url: str, destination: Path, sha256: str | None = None,
                progression: Callable[[dict], None] | None = None,
                arret: threading.Event | None = None, essais: int = 4) -> Path:
    """Télécharge vers destination (reprend un .part existant). Lève Annule ou ValueError (empreinte)."""
    destination.parent.mkdir(parents=True, exist_ok=True)
    part = destination.with_name(destination.name + ".part")
    attendu = (sha256 or "").lower().removeprefix("sha256:") or None
    if destination.exists() and attendu and sha256_fichier(destination) == attendu:
        return destination
    t0, recu_debut = time.time(), part.stat().st_size if part.exists() else 0
    total = None
    for essai in range(essais):
        deja = part.stat().st_size if part.exists() else 0
        entetes = {"Range": f"bytes={deja}-"} if deja else {}
        try:
            with ouvrir(url, entetes, delai=60) as r:
                if deja and r.status != 206:  # le serveur ne reprend pas : on repart de zéro
                    deja = 0
                    part.unlink(missing_ok=True)
                long = r.headers.get("Content-Length")
                total = (int(long) + deja) if long else None
                with open(part, "ab") as f:
                    recu, dernier = deja, 0.0
                    while True:
                        if arret is not None and arret.is_set():
                            raise Annule("Téléchargement annulé (reprise possible).")
                        bloc = r.read(1 << 18)
                        if not bloc:
                            break
                        f.write(bloc)
                        recu += len(bloc)
                        now = time.time()
                        if progression and (now - dernier > 0.4):
                            dernier = now
                            vitesse = (recu - recu_debut) / max(now - t0, 1e-3)
                            progression({"recu": recu, "total": total, "vitesse": int(vitesse),
                                         "pourcent": round(recu * 100 / total, 1) if total else None,
                                         "reste_s": int((total - recu) / vitesse) if total and vitesse > 0 else None})
            break
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
            if isinstance(e, urllib.error.HTTPError) and e.code == 416:  # déjà complet
                break
            if essai == essais - 1:
                raise
            time.sleep(2 * (essai + 1))
    if attendu:
        reel = sha256_fichier(part)
        if reel != attendu:
            part.unlink(missing_ok=True)
            raise ValueError(f"Empreinte SHA-256 différente (attendu {attendu[:12]}…, reçu {reel[:12]}…) : fichier supprimé.")
    os.replace(part, destination)
    if progression:
        taille = destination.stat().st_size
        progression({"recu": taille, "total": taille, "pourcent": 100.0, "vitesse": 0, "reste_s": 0})
    return destination
