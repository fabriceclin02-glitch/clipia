"""Ligne de commande : python -m clipia_hub [serveur|diagnostic|moteurs|plan ID|estimer]."""
from __future__ import annotations

import argparse
import json
import sys

from . import PORT_DEFAUT, VERSION


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8")
        except (OSError, ValueError):
            pass
    ap = argparse.ArgumentParser(prog="clipia-hub", description=f"Clipia AI Hub {VERSION}")
    sp = ap.add_subparsers(dest="cmd")
    s = sp.add_parser("serveur", help="lance l'API locale (par défaut)")
    s.add_argument("--port", type=int, default=PORT_DEFAUT)
    s.add_argument("--reseau", action="store_true", help="écouter aussi sur le réseau local (code toujours exigé)")
    s.add_argument("--ouvrir", action="store_true", help="ouvrir la page du hub dans le navigateur")
    d = sp.add_parser("diagnostic", help="diagnostic matériel en JSON")
    d.add_argument("--hors-ligne", action="store_true", help="ne pas tester Internet")
    sp.add_parser("moteurs", help="état des moteurs")
    p = sp.add_parser("plan", help="plan d'installation d'un moteur (sans rien installer)")
    p.add_argument("moteur")
    e = sp.add_parser("estimer", help="mémoire nécessaire à un modèle")
    e.add_argument("parametres", type=float, help="ex. 1.2e9")
    e.add_argument("--quant", default="Q4_K_M")
    e.add_argument("--contexte", type=int, default=4096)
    a = ap.parse_args(argv)

    if a.cmd in (None, "serveur"):
        from .serveur import servir
        servir(getattr(a, "port", PORT_DEFAUT), getattr(a, "reseau", False), getattr(a, "ouvrir", a.cmd is None))
        return 0
    if a.cmd == "diagnostic":
        from .materiel import diagnostic
        print(json.dumps(diagnostic(avec_internet=not a.hors_ligne), indent=2, ensure_ascii=False))
        return 0
    from .gestionnaire import Gestionnaire
    g = Gestionnaire()
    if a.cmd == "moteurs":
        g.diagnostic()
        print(json.dumps(g.etats(), indent=2, ensure_ascii=False))
    elif a.cmd == "plan":
        print(json.dumps(g.plan(a.moteur), indent=2, ensure_ascii=False))
    elif a.cmd == "estimer":
        from . import memoire
        est = memoire.estimer(a.parametres, a.quant, a.contexte)
        est["verdict"] = memoire.verdict(est, g.diagnostic())
        print(json.dumps(est, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
