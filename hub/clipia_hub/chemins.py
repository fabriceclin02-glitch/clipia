"""Dossiers du hub : données, moteurs, modèles, journaux. Rien n'est écrit ailleurs."""
from __future__ import annotations

import os
import platform
from pathlib import Path


def dossier_donnees() -> Path:
    """Dossier propre à Clipia Hub. Variable CLIPIA_HUB_DIR pour le déplacer (tests, disque D:)."""
    force = os.environ.get("CLIPIA_HUB_DIR")
    if force:
        p = Path(force)
    elif platform.system() == "Windows":
        p = Path(os.environ.get("LOCALAPPDATA") or Path.home() / "AppData" / "Local") / "ClipiaHub"
    elif platform.system() == "Darwin":
        p = Path.home() / "Library" / "Application Support" / "ClipiaHub"
    else:
        p = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local" / "share") / "clipia-hub"
    p.mkdir(parents=True, exist_ok=True)
    return p


def sous_dossier(*parts: str) -> Path:
    p = dossier_donnees().joinpath(*parts)
    p.mkdir(parents=True, exist_ok=True)
    return p
