"""Contrôle de l'ordinateur par les agents de Clipia : permissions, confirmation humaine, journal.

Chaque action d'un agent passe ici. Selon le mode de l'agent et le niveau de l'action, elle est
exécutée tout de suite ou mise EN ATTENTE jusqu'à ce que la personne l'accepte dans Clipia.
Tout est écrit dans le journal (table agent_actions). Un arrêt d'urgence bloque tout.

Niveaux : voir (capture) < ouvrir (logiciel) < piloter (clavier, souris) < commande (terminal)
Modes   : « prudent »  → seule la capture est libre, tout le reste demande confirmation ;
          « createur » → capture et ouverture libres, clavier/souris et terminal confirmés (par défaut) ;
          « total »    → capture, ouverture, clavier et souris libres ; terminal et gestes
                         sensibles (suppression, fermeture forcée, Win+R…) TOUJOURS confirmés.
"""
from __future__ import annotations

import json
import re
import threading
import time
import uuid

from . import entree, logiciels

NIVEAUX = {"capture": "voir", "lister": "voir", "ouvrir": "ouvrir", "ecrire": "piloter", "touches": "piloter",
           "cliquer": "piloter", "terminal": "commande", "attendre": "voir"}
LIBRE = {"prudent": {"voir"}, "createur": {"voir", "ouvrir"}, "total": {"voir", "ouvrir", "piloter"}}
MODES = tuple(LIBRE)

RX_SENSIBLE_TOUCHES = re.compile(r"(suppr|delete|alt\+f4|win\+r|cmd\+r|ctrl\+alt|ctrl\+maj\+echap|cmd\+q|cmd\+maj\+suppr)", re.I)
RX_SENSIBLE_TEXTE = re.compile(r"(\brm\s+-|\bdel\s|\brmdir\b|\bformat\s|\bshutdown\b|\bdiskpart\b|\bmkfs\b|\breg\s+delete\b|"
                               r"Remove-Item|\bsudo\b|\bcurl\b.*\|\s*(ba)?sh|iwr\b.*\|\s*iex|Invoke-Expression)", re.I)


class Controle:
    def __init__(self, base):
        self.base = base
        self.base.cx.executescript("""
        CREATE TABLE IF NOT EXISTS agent_actions (
          id TEXT PRIMARY KEY, date TEXT DEFAULT (datetime('now')), agent TEXT, action TEXT NOT NULL,
          params TEXT, niveau TEXT, etat TEXT NOT NULL, raison TEXT, resultat TEXT, decide_le TEXT);
        CREATE TABLE IF NOT EXISTS agent_modes (agent TEXT PRIMARY KEY, mode TEXT NOT NULL);
        """)
        self.arret = threading.Event()
        self._v = threading.Lock()
        self._attente: dict[str, dict] = {}

    # — réglages —
    def mode(self, agent: str) -> str:
        l = self.base.lignes("SELECT mode FROM agent_modes WHERE agent=?", (agent or "clipia",))
        return l[0]["mode"] if l else "createur"

    def regler_mode(self, agent: str, mode: str) -> dict:
        if mode not in MODES:
            raise ValueError(f"Mode inconnu : {mode} (prudent, createur, total)")
        self.base.executer("INSERT INTO agent_modes(agent, mode) VALUES (?,?) ON CONFLICT(agent) DO UPDATE SET mode=excluded.mode",
                           (agent or "clipia", mode))
        return {"agent": agent, "mode": mode}

    def modes(self) -> dict:
        return {r["agent"]: r["mode"] for r in self.base.lignes("SELECT agent, mode FROM agent_modes")}

    # — décision —
    def evaluer(self, agent: str, action: str, p: dict) -> tuple[bool, str]:
        """(libre ?, raison). Une action sensible n'est jamais libre, quel que soit le mode."""
        niv = NIVEAUX.get(action)
        if not niv:
            raise ValueError(f"Action inconnue : {action}")
        if action == "touches" and RX_SENSIBLE_TOUCHES.search(str(p.get("touches", ""))):
            return False, "raccourci sensible (suppression, fermeture forcée, exécution)"
        if action == "ecrire" and RX_SENSIBLE_TEXTE.search(str(p.get("texte", ""))):
            return False, "le texte ressemble à une commande dangereuse"
        if niv == "commande":
            return False, "ouvre un terminal (commandes)"
        m = self.mode(agent)
        if niv in LIBRE[m]:
            return True, f"autorisé par le mode « {m} »"
        return False, f"le mode « {m} » demande ta confirmation pour : {niv}"

    def demander(self, agent: str, action: str, params: dict | None = None) -> dict:
        p = params or {}
        if self.arret.is_set():
            return self._journal(agent, action, p, "refuse", "arrêt d'urgence actif")
        libre, raison = self.evaluer(agent, action, p)
        if libre:
            return self._executer(self._journal(agent, action, p, "en_cours", raison))
        e = self._journal(agent, action, p, "en_attente", raison)
        with self._v:
            self._attente[e["id"]] = e
        return e

    def decider(self, id_: str, accepter: bool) -> dict:
        with self._v:
            e = self._attente.pop(id_, None)
        if not e:
            raise KeyError("Action introuvable ou déjà décidée.")
        if not accepter:
            return self._maj(e, "refuse", "refusé par la personne")
        if self.arret.is_set():
            return self._maj(e, "refuse", "arrêt d'urgence actif")
        e["etat"] = "en_cours"
        return self._executer(e)

    def en_attente(self) -> list[dict]:
        return list(self._attente.values())

    def get(self, id_: str) -> dict | None:
        l = self.base.lignes("SELECT * FROM agent_actions WHERE id=?", (id_,))
        return self._propre(l[0]) if l else None

    def journal(self, n: int = 100) -> list[dict]:
        return [self._propre(r) for r in self.base.lignes("SELECT * FROM agent_actions ORDER BY date DESC, rowid DESC LIMIT ?", (n,))]

    def arreter_tout(self) -> dict:
        self.arret.set()
        with self._v:
            ids = list(self._attente)
        for i in ids:
            self.decider(i, False)
        return {"arret": True, "refusees": len(ids)}

    def reprendre(self) -> dict:
        self.arret.clear()
        return {"arret": False}

    # — exécution —
    def _executer(self, e: dict) -> dict:
        a, p = e["action"], e["params"]
        try:
            if a == "capture":
                r = entree.capture()
            elif a == "lister":
                l = logiciels.liste()
                r = {"installes": [x["id"] for x in l["logiciels"] if x["installe"]]}
            elif a == "ouvrir":
                if p.get("logiciel") in ("terminal",):
                    raise ValueError("Utilise l'action terminal.")
                r = logiciels.lancer(p["logiciel"], p.get("fichier"))
                time.sleep(float(p.get("attendre", 3)))
            elif a == "ecrire":
                r = entree.ecrire(str(p.get("texte", "")))
            elif a == "touches":
                r = entree.touches(str(p.get("touches", "")))
            elif a == "cliquer":
                r = entree.cliquer(p["x"], p["y"], p.get("bouton", "gauche"), bool(p.get("double")))
            elif a == "terminal":
                r = entree.ouvrir_terminal()
            elif a == "attendre":
                time.sleep(min(30.0, float(p.get("secondes", 1))))
                r = {"ok": True}
            else:
                raise ValueError(a)
            return self._maj(e, "fait", e.get("raison"), r)
        except Exception as ex:  # noqa: BLE001 — l'échec est rendu à l'agent et journalisé
            return self._maj(e, "echec", e.get("raison"), {"erreur": f"{type(ex).__name__}: {ex}"})

    def _journal(self, agent, action, p, etat, raison) -> dict:
        e = {"id": uuid.uuid4().hex[:12], "agent": agent or "clipia", "action": action, "params": p,
             "niveau": NIVEAUX.get(action), "etat": etat, "raison": raison, "resultat": None}
        self.base.executer("INSERT INTO agent_actions(id, agent, action, params, niveau, etat, raison) VALUES (?,?,?,?,?,?,?)",
                           (e["id"], e["agent"], action, json.dumps(p, ensure_ascii=False)[:2000], e["niveau"], etat, raison))
        return e

    def _maj(self, e, etat, raison, resultat=None) -> dict:
        e.update(etat=etat, raison=raison, resultat=resultat)
        self.base.executer("UPDATE agent_actions SET etat=?, raison=?, resultat=?, decide_le=datetime('now') WHERE id=?",
                           (etat, raison, json.dumps(resultat, ensure_ascii=False)[:4000] if resultat is not None else None, e["id"]))
        return e

    @staticmethod
    def _propre(r: dict) -> dict:
        for k in ("params", "resultat"):
            try:
                r[k] = json.loads(r[k]) if r.get(k) else None
            except ValueError:
                pass
        return r
