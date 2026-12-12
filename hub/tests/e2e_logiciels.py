"""Test réel : installer un logiciel libre du catalogue et laisser un agent contrôler l'ordinateur,
en passant par l'API du hub comme l'app Clipia (confirmations simulées par des appels « décision »).

Lancé par .github/workflows/hub-logiciels.yml sur Windows, Linux (écran virtuel) et macOS.
"""
from __future__ import annotations

import argparse
import json
import os
import platform
import sys
import tempfile
import threading
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
os.environ.setdefault("CLIPIA_HUB_DIR", tempfile.mkdtemp(prefix="clipia-hub-e2e-"))

from e2e_moteurs import RES, Client, noter  # noqa: E402
from clipia_hub.serveur import creer_serveur  # noqa: E402

SYSTEME = platform.system()


def main(a):
    srv = creer_serveur(port=0)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    srv.RequestHandlerClass.port = srv.server_address[1]
    api = Client(srv.server_address[1], srv.RequestHandlerClass.jeton)

    s, l = api("GET", "/api/logiciels")
    g = l["gestionnaire"]
    if not noter(f"Gestionnaire de paquets prêt ({g['nom']})", g["pret"], g.get("aide", "")):
        return

    # — 1. contrôle : terminal + clavier, avec confirmation —
    api("POST", "/api/controle/modes", {"agent": "testeur", "mode": "total"})
    s, e = api("POST", "/api/controle/action", {"agent": "testeur", "action": "terminal"})
    noter("Ouvrir un terminal : mis en attente de confirmation", e["etat"] == "en_attente", e.get("raison"))
    s, e = api("POST", f"/api/controle/{e['id']}/decision", {"accepter": True})
    noter("Terminal ouvert après accord", e["etat"] == "fait", e.get("resultat"))
    preuve = Path(tempfile.gettempdir()) / "clipia-preuve.txt"
    preuve.unlink(missing_ok=True)
    cmd = f"echo clipia-ok> {preuve}\n" if SYSTEME == "Windows" else f"echo clipia-ok > {preuve}\n"
    s, e = api("POST", "/api/controle/action", {"agent": "testeur", "action": "ecrire", "params": {"texte": cmd}})
    noter("Clavier : texte tapé sans confirmation en mode total", e["etat"] == "fait", e.get("resultat"))
    for _ in range(20):
        if preuve.exists():
            break
        time.sleep(0.5)
    noter("Preuve : la commande tapée a vraiment été exécutée", preuve.exists() and "clipia-ok" in preuve.read_text(errors="replace"),
          str(preuve))
    s, e = api("POST", "/api/controle/action", {"agent": "testeur", "action": "ecrire", "params": {"texte": "rm -rf ~/rien-du-tout\n"}})
    noter("Texte dangereux : bloqué en attente même en mode total", e["etat"] == "en_attente", e.get("raison"))
    s, e = api("POST", f"/api/controle/{e['id']}/decision", {"accepter": False})
    noter("Refus de la personne respecté", e["etat"] == "refuse", "")
    s, e = api("POST", "/api/controle/action", {"agent": "testeur", "action": "capture"})
    lg = (e.get("resultat") or {}).get("largeur", 0)
    noter("Capture d'écran (image PNG de tout l'écran)", e["etat"] == "fait" and lg >= 640, e.get("resultat"))

    # — 2. installation réelle d'un logiciel libre du catalogue —
    s, r = api("POST", "/api/logiciels/installer", {"ids": [a.logiciel]})
    noter("Installation refusée sans confirmation", s == 409, "")
    s, t = api("POST", "/api/logiciels/installer", {"ids": [a.logiciel], "confirme": True})
    t = api.tache(t["id"], 2400)
    if not noter(f"Installation de {a.logiciel} ({g['nom']})", t["etat"] == "termine", t.get("erreur") or t.get("etapes")[-1]):
        return
    s, l = api("GET", "/api/logiciels")
    noter(f"{a.logiciel} détecté comme installé", any(x["id"] == a.logiciel and x["installe"] for x in l["logiciels"]), "")
    s, e = api("POST", "/api/controle/action", {"agent": "testeur", "action": "ouvrir", "params": {"logiciel": a.logiciel, "attendre": 8}})
    noter(f"Agent : ouvrir {a.logiciel}", e["etat"] == "fait", e.get("resultat"))
    s, e = api("POST", "/api/controle/action", {"agent": "testeur", "action": "capture"})
    noter("Capture avec le logiciel ouvert", e["etat"] == "fait", e.get("resultat"))

    # — 3. arrêt d'urgence et journal —
    api("POST", "/api/controle/arret", {})
    s, e = api("POST", "/api/controle/action", {"agent": "testeur", "action": "capture"})
    noter("Arrêt d'urgence : toute action refusée", e["etat"] == "refuse", e.get("raison"))
    api("POST", "/api/controle/reprendre", {})
    s, j = api("GET", "/api/controle/journal")
    noter("Journal complet (7 actions attendues)", len(j) >= 7, f"{len(j)} actions journalisées")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--logiciel", default="vscodium")
    ap.add_argument("--sortie", default="")
    a = ap.parse_args()
    try:
        main(a)
    except Exception as ex:  # noqa: BLE001
        noter("Exception", False, f"{type(ex).__name__}: {ex}")
    if a.sortie:
        Path(a.sortie).write_text(json.dumps(RES, indent=2, ensure_ascii=False), encoding="utf-8")
    resume = os.environ.get("GITHUB_STEP_SUMMARY")
    if resume:
        with open(resume, "a", encoding="utf-8") as f:
            f.write(f"\n### Logiciels et contrôle — {platform.system()}\n\n")
            for e in RES["etapes"]:
                f.write(f"- {'✅' if e['ok'] else '❌'} {e['etape']} {('— ' + e['detail'][:200].replace(chr(10), ' ')) if e['detail'] else ''}\n")
    sys.exit(0 if RES["etapes"] and all(e["ok"] for e in RES["etapes"]) else 1)
