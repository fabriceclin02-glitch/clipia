"""Tâches longues en arrière-plan (installation, téléchargement d'un modèle) avec progression."""
from __future__ import annotations

import threading
import time
import traceback
import uuid
from typing import Callable


class Tache:
    def __init__(self, titre: str):
        self.id = uuid.uuid4().hex[:12]
        self.titre = titre
        self.etat = "en_cours"          # en_cours, termine, erreur, annule
        self.etape = "Préparation"
        self.etapes: list[str] = []
        self.progression: dict = {}
        self.resultat = None
        self.erreur: str | None = None
        self.arret = threading.Event()
        self.debut = time.time()
        self.fin: float | None = None

    def etape_suivante(self, texte: str):
        self.etape = texte
        self.etapes.append(texte)
        self.progression = {}

    def maj(self, p: dict):
        self.progression = p

    def vers_dict(self) -> dict:
        return {"id": self.id, "titre": self.titre, "etat": self.etat, "etape": self.etape,
                "etapes": self.etapes, "progression": self.progression, "resultat": self.resultat,
                "erreur": self.erreur, "duree_s": round((self.fin or time.time()) - self.debut, 1)}


class Taches:
    def __init__(self):
        self._t: dict[str, Tache] = {}
        self._v = threading.Lock()

    def lancer(self, titre: str, fonction: Callable[[Tache], object]) -> Tache:
        t = Tache(titre)
        with self._v:
            self._t[t.id] = t

        def corps():
            try:
                t.resultat = fonction(t)
                t.etat = "annule" if t.arret.is_set() else "termine"
            except Exception as e:  # noqa: BLE001 — l'erreur est rendue à l'interface
                t.etat = "annule" if t.arret.is_set() else "erreur"
                t.erreur = str(e) or type(e).__name__
                t.trace = traceback.format_exc()  # type: ignore[attr-defined]
            finally:
                t.fin = time.time()

        threading.Thread(target=corps, daemon=True, name="tache-" + t.id).start()
        return t

    def get(self, id_: str) -> Tache | None:
        return self._t.get(id_)

    def liste(self) -> list[dict]:
        return [t.vers_dict() for t in sorted(self._t.values(), key=lambda x: -x.debut)][:50]
