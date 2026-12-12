"""API locale de Clipia Hub (http://127.0.0.1:8765).

Sécurité :
- écoute sur 127.0.0.1 uniquement (sauf option --reseau, qui garde le code obligatoire) ;
- en-tête Host vérifié (protection contre le « DNS rebinding ») ;
- CORS limité aux origines de Clipia (site GitHub Pages, localhost) ;
- un code secret (jeton) est exigé pour tout, sauf /api/etat ;
- installation et suppression : refusées sans « confirme: true » explicite.
"""
from __future__ import annotations

import json
import os
import re
import secrets
import threading
import traceback
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from . import PORT_DEFAUT, VERSION, chemins, logiciels, mcp, memoire, terminal
from .gestionnaire import Gestionnaire
from .moteurs import ErreurMoteur

CLIPIA_URL = "https://fabriceclin02-glitch.github.io/clipia/app-plus/"
ORIGINES = {"https://fabriceclin02-glitch.github.io"}
RX_LOCAL = re.compile(r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$")


def jeton() -> str:
    p = chemins.dossier_donnees() / "jeton.txt"
    if p.exists():
        j = p.read_text(encoding="utf-8").strip()
        if len(j) >= 32:
            return j
    j = secrets.token_hex(24)
    p.write_text(j, encoding="utf-8")
    try:
        os.chmod(p, 0o600)
    except OSError:
        pass
    return j


class Requete(BaseHTTPRequestHandler):
    server_version = "ClipiaHub/" + VERSION
    g: Gestionnaire
    jeton: str
    port: int
    reseau: bool = False
    origines_sup: set = set()

    def log_message(self, fmt, *args):  # journal discret, jamais le jeton ni le corps
        pass

    # — utilitaires —
    def _origine_ok(self, o: str | None) -> bool:
        return bool(o) and (o in ORIGINES or o in self.origines_sup or bool(RX_LOCAL.match(o)))

    def _cors(self):
        o = self.headers.get("Origin")
        if self._origine_ok(o):
            self.send_header("Access-Control-Allow-Origin", o)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
            self.send_header("Access-Control-Allow-Private-Network", "true")

    def _json(self, code: int, obj):
        b = json.dumps(obj, ensure_ascii=False, default=str).encode("utf-8")
        self.send_response(code)
        self._cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(b)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(b)

    def _corps(self) -> dict:
        n = int(self.headers.get("Content-Length") or 0)
        if n > 20 * 1024 * 1024:
            raise ValueError("Requête trop grosse.")
        if not n:
            return {}
        return json.loads(self.rfile.read(n).decode("utf-8"))

    def _hote_ok(self) -> bool:
        if self.reseau:
            return True
        h = (self.headers.get("Host") or "").lower()
        return h in (f"127.0.0.1:{self.port}", f"localhost:{self.port}")

    def _autorise(self) -> bool:
        a = self.headers.get("Authorization", "")
        return secrets.compare_digest(a.removeprefix("Bearer ").strip(), self.jeton)

    # — verbes —
    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        self._traiter("GET")

    def do_POST(self):
        self._traiter("POST")

    def do_DELETE(self):
        self._traiter("DELETE")

    def _traiter(self, verbe: str):
        try:
            if not self._hote_ok():
                return self._json(403, {"erreur": "Hôte refusé."})
            u = urllib.parse.urlparse(self.path)
            chemin, q = u.path.rstrip("/") or "/", urllib.parse.parse_qs(u.query)
            if verbe == "GET" and chemin == "/":
                html = (Path(__file__).with_name("page.html").read_text(encoding="utf-8")
                        .replace("__JETON__", self.jeton).replace("__CLIPIA__", CLIPIA_URL)).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(html)))
                self.send_header("X-Frame-Options", "DENY")
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(html)
                return
            if verbe == "GET" and chemin == "/api/etat":
                return self._json(200, {"ok": True, "nom": "Clipia AI Hub", "version": VERSION})
            if not self._autorise():
                return self._json(401, {"erreur": "Code du hub manquant ou faux."})
            self._route(verbe, chemin, q)
        except ErreurMoteur as e:
            self._json(502, {"erreur": str(e)})
        except (ValueError, KeyError) as e:
            self._json(400, {"erreur": str(e)})
        except Exception as e:  # noqa: BLE001
            traceback.print_exc()
            self._json(500, {"erreur": f"{type(e).__name__}: {e}"})

    def _route(self, verbe: str, chemin: str, q: dict):
        g = self.g
        p = chemin.split("/")
        if verbe == "GET" and chemin == "/api/materiel":
            return self._json(200, g.diagnostic(forcer=q.get("forcer") == ["1"]))
        if verbe == "GET" and chemin == "/api/moteurs":
            g.diagnostic()
            return self._json(200, g.etats())
        if verbe == "GET" and chemin == "/api/taches":
            return self._json(200, g.taches.liste())
        if len(p) == 4 and p[1:3] == ["api", "taches"] and verbe == "GET":
            t = g.taches.get(p[3])
            return self._json(200, t.vers_dict()) if t else self._json(404, {"erreur": "Tâche inconnue."})
        if len(p) == 5 and p[1:3] == ["api", "taches"] and p[4] == "annuler" and verbe == "POST":
            t = g.taches.get(p[3])
            if not t:
                return self._json(404, {"erreur": "Tâche inconnue."})
            t.arret.set()
            return self._json(200, {"ok": True})
        if verbe == "POST" and chemin == "/api/estimer":
            c = self._corps()
            e = memoire.estimer(float(c["parametres"]), c.get("quantification", "Q4_K_M"), int(c.get("contexte", 4096)),
                                c.get("taille_fichier"), c.get("architecture"))
            e["verdict"] = memoire.verdict(e, g.diagnostic())
            return self._json(200, e)
        if len(p) >= 5 and p[1:3] == ["api", "moteurs"]:
            mid, action = p[3], p[4]
            m = g.moteur(mid)
            if action == "plan" and verbe == "GET":
                return self._json(200, g.plan(mid))
            if action == "installer" and verbe == "POST":
                if self._corps().get("confirme") is not True:
                    try:
                        plan = g.plan(mid)
                    except Exception as e:  # noqa: BLE001 — pas d'Internet, GitHub indisponible…
                        plan = {"possible": False, "raison": f"Plan indisponible : {e}"}
                    return self._json(409, {"erreur": "Confirmation requise.", "plan": plan})
                return self._json(202, g.installer(mid).vers_dict())
            if action == "demarrer" and verbe == "POST":
                c = self._corps()
                return self._json(200, m.demarrer(**{k: c[k] for k in ("modele", "contexte") if k in c}))
            if action == "arreter" and verbe == "POST":
                return self._json(200, m.arreter())
            if action == "journal" and verbe == "GET":
                return self._json(200, {"journal": m.fin_journal(8000)})
            if action == "modeles" and len(p) == 5 and verbe == "GET":
                return self._json(200, m.modeles() if (m.en_marche() or mid == "llamacpp") else [])
            if action == "modeles" and len(p) == 5 and verbe == "POST":
                c = self._corps()
                if c.get("confirme") is not True:
                    return self._json(409, {"erreur": "Confirmation requise avant de télécharger un modèle."})
                return self._json(202, g.telecharger_modele(mid, c["nom"]).vers_dict())
            if action == "modeles" and len(p) == 6 and verbe == "DELETE":
                if q.get("confirme") != ["1"]:
                    return self._json(409, {"erreur": "Confirmation requise avant de supprimer un modèle."})
                if not hasattr(m, "supprimer_modele"):
                    return self._json(400, {"erreur": "Suppression prévue en phase 4 pour ce moteur."})
                return self._json(200, m.supprimer_modele(urllib.parse.unquote(p[5])))
            if action == "capacites" and len(p) == 6 and verbe == "GET" and hasattr(m, "capacites_modele"):
                return self._json(200, {"modele": p[5], "capacites": m.capacites_modele(urllib.parse.unquote(p[5]))})
            if action == "importer-ollama" and mid == "llamacpp" and verbe == "POST":
                dest = m.importer_depuis_ollama(g.moteur("ollama"), self._corps()["nom"])
                return self._json(200, {"ok": True, "fichier": str(dest), "id": dest.stem})
        # — logiciels libres de création —
        if chemin == "/api/logiciels" and verbe == "GET":
            return self._json(200, logiciels.liste())
        if chemin == "/api/logiciels/installer" and verbe == "POST":
            c = self._corps()
            ids = [str(x) for x in c.get("ids", [])]
            if c.get("confirme") is not True:
                return self._json(409, {"erreur": "Confirmation requise.", "plan": logiciels.plan(ids)})
            return self._json(202, g.taches.lancer(f"Installation de {len(ids)} logiciel(s)",
                                                   lambda t: logiciels.installer(ids, t)).vers_dict())
        if len(p) == 5 and p[1:3] == ["api", "logiciels"] and p[4] == "desinstaller" and verbe == "POST":
            if self._corps().get("confirme") is not True:
                return self._json(409, {"erreur": "Confirmation requise avant de désinstaller."})
            return self._json(200, logiciels.desinstaller(p[3]))
        # — relais MCP : l'app parle aux serveurs MCP distants à travers le hub (pas de CORS) —
        if chemin == "/api/mcp/post" and verbe == "POST":
            return self._json(200, mcp.relayer(self._corps()))
        # — fenêtre de commande (c'est la personne qui tape : pas de confirmation) —
        if p[1:3] == ["api", "terminal"]:
            if self.reseau:
                return self._json(403, {"erreur": "Fenêtre de commande désactivée quand le hub est ouvert au réseau."})
            tm = g.terminaux
            if chemin == "/api/terminal" and verbe == "GET":
                return self._json(200, {"systeme": terminal.SYSTEME, "shells": [{k: s[k] for k in ("id", "nom")} for s in terminal.shells()],
                                        "sessions": tm.liste()})
            if chemin == "/api/terminal/fenetre" and verbe == "POST":
                return self._json(200, terminal.ouvrir_fenetre(str(self._corps().get("shell", ""))))
            if chemin == "/api/terminal/sessions" and verbe == "POST":
                c = self._corps()
                return self._json(200, tm.ouvrir(str(c.get("shell", "")), c.get("dossier")))
            if len(p) >= 5 and p[3] == "sessions":
                try:
                    s = tm.get(p[4])
                except KeyError as e:
                    return self._json(404, {"erreur": str(e.args[0])})
                if len(p) == 5 and verbe == "DELETE":
                    return self._json(200, tm.fermer(p[4]))
                if len(p) == 6 and p[5] == "sortie" and verbe == "GET":
                    return self._json(200, s.lire(int((q.get("depuis") or ["0"])[0])))
                if len(p) == 6 and p[5] == "entree" and verbe == "POST":
                    c = self._corps()
                    return self._json(200, s.ecrire(str(c.get("texte", "")), c.get("ligne", True) is not False))
                if len(p) == 6 and p[5] == "interrompre" and verbe == "POST":
                    return self._json(200, s.interrompre())
        # — contrôle de l'ordinateur par les agents —
        ct = g.controle
        if chemin == "/api/controle/action" and verbe == "POST":
            c = self._corps()
            return self._json(200, ct.demander(str(c.get("agent") or "clipia"), str(c["action"]), c.get("params") or {}))
        if chemin == "/api/controle/attente" and verbe == "GET":
            return self._json(200, {"arret": ct.arret.is_set(), "actions": ct.en_attente()})
        if chemin == "/api/controle/journal" and verbe == "GET":
            return self._json(200, ct.journal(int((q.get("n") or ["100"])[0])))
        if chemin == "/api/controle/arret" and verbe == "POST":
            return self._json(200, ct.arreter_tout())
        if chemin == "/api/controle/reprendre" and verbe == "POST":
            return self._json(200, ct.reprendre())
        if chemin == "/api/controle/modes" and verbe == "GET":
            from .controle import MODES
            return self._json(200, {"modes": ct.modes(), "possibles": list(MODES)})
        if chemin == "/api/controle/modes" and verbe == "POST":
            c = self._corps()
            return self._json(200, ct.regler_mode(str(c.get("agent") or "clipia"), str(c["mode"])))
        if len(p) == 4 and p[1:3] == ["api", "controle"] and verbe == "GET":
            e = ct.get(p[3])
            return self._json(200, e) if e else self._json(404, {"erreur": "Action inconnue."})
        if len(p) == 5 and p[1:3] == ["api", "controle"] and p[4] == "decision" and verbe == "POST":
            return self._json(200, ct.decider(p[3], self._corps().get("accepter") is True))
        if len(p) == 4 and p[1:3] == ["api", "captures"] and verbe == "GET":
            f = chemins.sous_dossier("captures") / Path(p[3]).name
            if not f.is_file() or f.suffix != ".png":
                return self._json(404, {"erreur": "Capture inconnue."})
            b = f.read_bytes()
            self.send_response(200)
            self._cors()
            self.send_header("Content-Type", "image/png")
            self.send_header("Content-Length", str(len(b)))
            self.end_headers()
            self.wfile.write(b)
            return
        # — adaptateur commun compatible OpenAI —
        if verbe == "GET" and chemin == "/v1/models":
            return self._json(200, {"object": "list", "data": [{**x, "id": x["id_clipia"], "nom_moteur": x["id"], "object": "model"} for x in g.modeles()]})
        if verbe == "POST" and chemin == "/v1/chat/completions":
            c = self._corps()
            if c.get("stream"):
                return self._flux(g.chat_flux(c))
            return self._json(200, g.chat(c))
        if verbe == "POST" and chemin == "/v1/embeddings":
            return self._json(200, g.embeddings(self._corps()))
        self._json(404, {"erreur": f"Inconnu : {verbe} {chemin}"})

    def _flux(self, lignes):
        it = iter(lignes)
        premiere = next(it, b"")  # une erreur du moteur arrive ici, avant d'envoyer l'en-tête 200
        self.send_response(200)
        self._cors()
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(premiere)
        for l in it:
            self.wfile.write(l)
            self.wfile.flush()


def creer_serveur(port: int = PORT_DEFAUT, reseau: bool = False, g: Gestionnaire | None = None):
    classe = type("RequeteHub", (Requete,), {})
    classe.g = g or Gestionnaire()
    classe.jeton = jeton()
    classe.port = port
    classe.reseau = reseau
    classe.origines_sup = {o.strip() for o in os.environ.get("CLIPIA_HUB_ORIGINES", "").split(",") if o.strip()}
    srv = ThreadingHTTPServer(("0.0.0.0" if reseau else "127.0.0.1", port), classe)
    srv.daemon_threads = True
    return srv


def servir(port: int = PORT_DEFAUT, reseau: bool = False, ouvrir_page: bool = False):
    srv = creer_serveur(port, reseau)
    print(f"Clipia AI Hub {VERSION} — http://127.0.0.1:{port}/  (Ctrl+C pour arrêter)", flush=True)
    print(f"Code du hub : {srv.RequestHandlerClass.jeton}", flush=True)
    print(f"Données : {chemins.dossier_donnees()}", flush=True)
    # diagnostic au premier lancement, en arrière-plan
    threading.Thread(target=srv.RequestHandlerClass.g.diagnostic, daemon=True).start()
    if ouvrir_page:
        import webbrowser
        threading.Timer(1.0, lambda: webbrowser.open(f"http://127.0.0.1:{port}/")).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        for m in srv.RequestHandlerClass.g.moteurs.values():
            if m.processus and m.processus.poll() is None:
                m.arreter()
