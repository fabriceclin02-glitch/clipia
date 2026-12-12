"""Sources officielles : versions publiées sur GitHub (Ollama, llama.cpp, LocalAI).

GitHub publie l'empreinte SHA-256 de chaque fichier de version (champ « digest », depuis
juin 2025) : on la vérifie après téléchargement. Les noms de fichiers changent d'une version à
l'autre, donc on choisit le fichier par motifs, sur la liste réelle de la dernière version.
"""
from __future__ import annotations

import json
import os
import re

from . import telecharge

DEPOTS = {
    "ollama": "ollama/ollama",
    "llamacpp": "ggml-org/llama.cpp",
    "localai": "mudler/LocalAI",
}


def _entetes() -> dict:
    entetes = {"Accept": "application/vnd.github+json"}
    if os.environ.get("GITHUB_TOKEN"):  # facultatif : évite la limite de 60 lectures/heure (CI)
        entetes["Authorization"] = "Bearer " + os.environ["GITHUB_TOKEN"]
    return entetes


def _lire(url: str):
    with telecharge.ouvrir(url, _entetes()) as r:
        return json.loads(r.read().decode("utf-8"))


def _version(d: dict) -> dict:
    return {"tag": d.get("tag_name"), "date": d.get("published_at"), "page": d.get("html_url"),
            "fichiers": [{"nom": a["name"], "url": a["browser_download_url"], "taille": a.get("size"),
                          "sha256": (a.get("digest") or "").removeprefix("sha256:") or None}
                         for a in d.get("assets", [])]}


def derniere_version(depot: str, motifs: list[str] | None = None, exclure: list[str] | None = None) -> dict:
    """Dernière version publiée (ni brouillon ni pré-version). Avec des motifs : la plus récente
    qui contient vraiment un fichier correspondant (certaines « latest » n'ont aucun binaire)."""
    if not motifs:
        return _version(_lire(f"https://api.github.com/repos/{depot}/releases/latest"))
    liste = [d for d in _lire(f"https://api.github.com/repos/{depot}/releases?per_page=20") if not d.get("draft")]
    # d'abord les versions stables, puis (si aucune n'a le fichier) les versions de développement publiées
    for d in [x for x in liste if not x.get("prerelease")] + [x for x in liste if x.get("prerelease")]:
        v = _version(d)
        if choisir(v["fichiers"], motifs, exclure):
            v["prerelease"] = bool(d.get("prerelease"))
            return v
    return _version(_lire(f"https://api.github.com/repos/{depot}/releases/latest"))


def choisir(fichiers: list[dict], motifs: list[str], exclure: list[str] | None = None) -> dict | None:
    """Premier fichier qui correspond au premier motif possible (ordre = préférence)."""
    ex = [re.compile(e, re.I) for e in (exclure or [])]
    for m in motifs:
        rx = re.compile(m, re.I)
        for f in fichiers:
            if rx.search(f["nom"]) and not any(e.search(f["nom"]) for e in ex):
                return f
    return None
