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


def derniere_version(depot: str) -> dict:
    entetes = {"Accept": "application/vnd.github+json"}
    if os.environ.get("GITHUB_TOKEN"):  # facultatif : évite la limite de 60 lectures/heure (CI)
        entetes["Authorization"] = "Bearer " + os.environ["GITHUB_TOKEN"]
    with telecharge.ouvrir(f"https://api.github.com/repos/{depot}/releases/latest", entetes) as r:
        d = json.loads(r.read().decode("utf-8"))
    return {"tag": d.get("tag_name"), "date": d.get("published_at"), "page": d.get("html_url"),
            "fichiers": [{"nom": a["name"], "url": a["browser_download_url"], "taille": a.get("size"),
                          "sha256": (a.get("digest") or "").removeprefix("sha256:") or None}
                         for a in d.get("assets", [])]}


def choisir(fichiers: list[dict], motifs: list[str], exclure: list[str] | None = None) -> dict | None:
    """Premier fichier qui correspond au premier motif possible (ordre = préférence)."""
    ex = [re.compile(e, re.I) for e in (exclure or [])]
    for m in motifs:
        rx = re.compile(m, re.I)
        for f in fichiers:
            if rx.search(f["nom"]) and not any(e.search(f["nom"]) for e in ex):
                return f
    return None
