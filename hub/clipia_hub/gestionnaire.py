"""Gestionnaire central : un seul point d'entrée pour le diagnostic, les moteurs et l'API commune.

Les modèles sont désignés « moteur/nom » (ex. « ollama/qwen3:0.6b », « llamacpp/mon-modele »).
Sans préfixe, on prend le premier moteur en marche, dans l'ordre de priorité.
"""
from __future__ import annotations

import time

from . import materiel as mat
from .base import Base
from .controle import Controle
from .moteurs import CLASSES, ErreurMoteur
from .taches import Taches
from .terminal import Terminaux


class Gestionnaire:
    def __init__(self, base: Base | None = None):
        self.base = base or Base()
        self.moteurs = {c.id: c() for c in CLASSES}
        self.taches = Taches()
        self.controle = Controle(self.base)
        self.terminaux = Terminaux()
        self._diag: dict | None = None

    # — Phase 1 : diagnostic —
    def diagnostic(self, forcer: bool = False) -> dict:
        if self._diag and not forcer:
            return self._diag
        if not forcer:
            d = self.base.dernier_diagnostic()
            if d:
                self._diag = d
                return d
        d = mat.diagnostic()
        self.base.enregistrer_diagnostic(d)
        self._diag = d
        return d

    def recommandation_moteurs(self) -> list[dict]:
        """Quel moteur conseiller sur CETTE machine, avec la raison (pas d'installation GPU imposée)."""
        d = self.diagnostic()
        fam = (d.get("systeme") or {}).get("famille")
        out = [{"id": "ollama", "conseil": "recommande",
                "raison": "Le plus simple : installe, télécharge et lance les modèles tout seul. Utilise le GPU s'il y en a un, sinon le processeur."},
               {"id": "llamacpp", "conseil": "recommande" if (d.get("memoire") or {}).get("total_go", 99) < 8 else "possible",
                "raison": "Le plus léger : un seul programme, fichiers GGUF. Idéal pour les petites machines."}]
        if fam == "windows" and not (d.get("docker") or {}).get("en_marche"):
            out.append({"id": "localai", "conseil": "incompatible",
                        "raison": "Sur Windows, LocalAI demande Docker Desktop. Ollama ou llama.cpp font le même travail pour le texte."})
        else:
            out.append({"id": "localai", "conseil": "possible",
                        "raison": "Une seule API pour texte, images, voix et transcription. Plus lourd : à installer seulement si besoin."})
        return out

    # — Moteurs —
    def moteur(self, id_: str):
        m = self.moteurs.get(id_)
        if not m:
            raise ErreurMoteur(f"Moteur inconnu : {id_}")
        return m

    def etats(self) -> list[dict]:
        reco = {r["id"]: r for r in self.recommandation_moteurs()} if self._diag else {}
        out = []
        for m in self.moteurs.values():
            e = m.etat()
            if m.id in reco:
                e["conseil"], e["raison"] = reco[m.id]["conseil"], reco[m.id]["raison"]
            out.append(e)
        return out

    def plan(self, id_: str) -> dict:
        return self.moteur(id_).plan_installation(self.diagnostic())

    def installer(self, id_: str):
        m = self.moteur(id_)
        d = self.diagnostic()
        return self.taches.lancer(f"Installation de {m.nom}", lambda t: m.installer(t, d))

    def telecharger_modele(self, id_: str, nom: str):
        m = self.moteur(id_)
        if not hasattr(m, "telecharger_modele"):
            raise ErreurMoteur(f"{m.nom} : téléchargement de modèles prévu en phase 4.")

        def f(t):
            r = m.telecharger_modele(nom, t)
            self.base.noter_installe(id_, nom)
            return r
        return self.taches.lancer(f"Téléchargement de {nom} ({m.nom})", f)

    # — API commune (adaptateur) —
    def resoudre(self, modele: str | None):
        if modele and "/" in modele:
            mid, nom = modele.split("/", 1)
            if mid in self.moteurs:
                return self.moteurs[mid], nom
        for m in self.moteurs.values():
            if m.en_marche():
                return m, modele
        raise ErreurMoteur("Aucun moteur local n'est démarré. Installe et démarre Ollama ou llama.cpp dans Clipia Hub.")

    def modeles(self) -> list[dict]:
        l = []
        for m in self.moteurs.values():
            if not m.en_marche():
                continue
            try:
                for x in m.modeles():
                    x["id_clipia"] = f"{m.id}/{x['id']}"
                    l.append(x)
            except ErreurMoteur:
                continue
        return l

    def chat(self, corps: dict) -> dict:
        m, nom = self.resoudre(corps.get("model"))
        t0 = time.time()
        try:
            r = m.chat({**corps, "model": nom or ""})
            self.base.noter_usage(m.id, nom or "", "chat", int((time.time() - t0) * 1000))
            r["clipia_moteur"] = m.id
            return r
        except ErreurMoteur as e:
            self.base.noter_usage(m.id, nom or "", "chat", int((time.time() - t0) * 1000), str(e))
            raise

    def chat_flux(self, corps: dict):
        m, nom = self.resoudre(corps.get("model"))
        return m.chat_flux({**corps, "model": nom or ""})

    def embeddings(self, corps: dict) -> dict:
        m, nom = self.resoudre(corps.get("model"))
        return m.embeddings({**corps, "model": nom or ""})
