# -*- coding: utf-8 -*-
"""Scan Clipia Wars - point d'entree.
Serveur local (127.0.0.1, jeton aleatoire) + fenetre d'application (WebView2 via pywebview),
ou a defaut le navigateur. Aucune action au lancement : le scan est en lecture seule et
les actions ne partent que sur ordre explicite de l'utilisateur."""
import argparse, json, os, secrets, sys, threading, time, traceback
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

if sys.stdout is None:  # exe sans console
    sys.stdout = open(os.devnull, "w")
if sys.stderr is None:
    sys.stderr = open(os.devnull, "w")

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import winutil, collecte, actions, rapport, demo  # noqa: E402

VERSION = rapport.VERSION
BASE = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
UI = os.path.join(BASE, "ui")
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
         ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon"}


class Etat:
    def __init__(self, demo_mode):
        self.demo = demo_mode
        self.jeton = secrets.token_urlsafe(24)
        self.port = 0
        self.scan = {}
        self.job = {"nom": "", "message": "", "pct": 0, "fini": True, "erreur": "", "resultat": None}
        self.verrou = threading.Lock()
        self.restauration = None  # resultat du point de restauration de cette session
        self.dernier_ping = time.time()

    def lancer(self, nom, fonction):
        with self.verrou:
            if not self.job["fini"]:
                return False
            self.job = {"nom": nom, "message": "Démarrage…", "pct": 0, "fini": False, "erreur": "", "resultat": None}

        def progres(msg, pct=None):
            self.job["message"] = msg
            if pct is not None:
                self.job["pct"] = pct

        def corps():
            try:
                self.job["resultat"] = fonction(progres)
            except Exception as e:
                self.job["erreur"] = "%s: %s" % (type(e).__name__, e)
                traceback.print_exc()
            finally:
                self.job["pct"] = 100
                self.job["fini"] = True
        threading.Thread(target=corps, daemon=True).start()
        return True


E = None


def fabriquer_gestionnaire(etat):
    class G(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def _env(self, code, obj, type_="application/json; charset=utf-8"):
            corps = obj if isinstance(obj, bytes) else json.dumps(obj, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", type_)
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(corps)

        def _hote_ok(self):
            return self.headers.get("Host", "") in ("127.0.0.1:%d" % etat.port, "localhost:%d" % etat.port)

        def do_GET(self):
            if not self._hote_ok():
                return self._env(403, {"erreur": "hôte refusé"})
            chemin = self.path.split("?", 1)[0]
            if chemin.startswith("/api/"):
                if self.headers.get("X-Jeton") != etat.jeton:
                    return self._env(403, {"erreur": "jeton manquant"})
                return self.api_get(chemin)
            if chemin == "/":
                chemin = "/index.html"
            f = os.path.normpath(os.path.join(UI, chemin.lstrip("/")))
            if not f.startswith(os.path.normpath(UI)) or not os.path.isfile(f):
                return self._env(404, {"erreur": "introuvable"})
            with open(f, "rb") as h:
                self._env(200, h.read(), TYPES.get(os.path.splitext(f)[1], "application/octet-stream"))

        def do_POST(self):
            if not self._hote_ok() or self.headers.get("X-Jeton") != etat.jeton:
                return self._env(403, {"erreur": "refusé"})
            n = int(self.headers.get("Content-Length") or 0)
            try:
                corps = json.loads(self.rfile.read(n) or b"{}")
            except ValueError:
                return self._env(400, {"erreur": "JSON invalide"})
            return self.api_post(self.path.split("?", 1)[0], corps)

        # ── lecture ──
        def api_get(self, c):
            etat.dernier_ping = time.time()
            if c == "/api/info":
                return self._env(200, {"version": VERSION, "demo": etat.demo, "admin": winutil.est_admin(), "windows": winutil.IS_WIN,
                                       "journal": actions.journal_chemin(), "restauration": etat.restauration})
            if c == "/api/etat":
                j = dict(etat.job)
                j.pop("resultat", None) if j["nom"] == "scan" else None
                return self._env(200, j)
            if c == "/api/resultats":
                return self._env(200, etat.scan)
            if c == "/api/journal":
                return self._env(200, {"lignes": actions.lire_journal(), "chemin": actions.journal_chemin()})
            return self._env(404, {"erreur": "inconnu"})

        # ── actions ──
        def api_post(self, c, b):
            etat.dernier_ping = time.time()
            if c == "/api/ping":
                return self._env(200, {"ok": True})
            if c == "/api/scan":
                def f(progres):
                    r = demo.scan() if etat.demo else collecte.scan_complet(progres, int(b.get("duree_disque", 240)))
                    if etat.demo:
                        for i, (_, t) in enumerate(collecte.ETAPES):
                            progres(t + "…", int(100 * i / len(collecte.ETAPES)))
                            time.sleep(0.25)
                    if etat.scan.get("surveillance"):
                        r["surveillance"] = etat.scan["surveillance"]
                    etat.scan = r
                    return {"ok": True}
                return self._env(200, {"ok": etat.lancer("scan", f)})
            if c == "/api/surveiller":
                duree = max(15, min(900, int(b.get("duree", 120))))

                def f(progres):
                    progres("Surveillance pendant %d secondes : laisse l'ordinateur tourner…" % duree, 5)
                    if etat.demo:
                        time.sleep(2)
                        r = demo.surveillance(duree)
                    else:
                        r = collecte.surveiller(duree)
                    etat.scan["surveillance"] = r
                    return r
                return self._env(200, {"ok": etat.lancer("surveillance", f)})
            if c == "/api/agir":
                if b.get("confirme") is not True:
                    return self._env(400, {"erreur": "confirmation manquante"})
                elements = b.get("elements") or []
                if not elements:
                    return self._env(400, {"erreur": "rien de coché"})

                def f(progres):
                    if not etat.restauration or not etat.restauration.get("ok"):
                        progres("Création du point de restauration Windows (1 à 3 minutes)…", 2)
                        etat.restauration = actions.point_restauration()
                        if not etat.restauration.get("ok") and not b.get("sans_restauration"):
                            return {"bloque": True, "restauration": etat.restauration}
                    actions.journaliser("── Début des actions : %d élément(s) confirmé(s) ──" % len(elements))
                    res = actions.executer(elements, etat.scan, bool(b.get("perso_ok")), progres)
                    return {"bloque": False, "restauration": etat.restauration, "resultats": res}
                return self._env(200, {"ok": etat.lancer("action", f)})
            if c == "/api/defender":
                t = "FullScan" if b.get("type") == "complete" else "QuickScan"

                def f(progres):
                    progres("Microsoft Defender analyse l'ordinateur… (rapide : 5 à 20 min, complète : plusieurs heures)", 10)
                    if etat.demo:
                        time.sleep(3)
                        ok = True
                    else:
                        ok = actions.defender_scan(t)
                    if not etat.demo:
                        etat.scan["defender"] = collecte.defender()
                        etat.scan["suspects"] = collecte.liste_suspects(etat.scan)
                    return {"ok": ok}
                return self._env(200, {"ok": etat.lancer("defender", f)})
            if c == "/api/pdf":
                def f(progres):
                    progres("Création du rapport PDF…", 30)
                    chemin, est_pdf = rapport.exporter_pdf(etat.scan or {}, b.get("dossier") or None)
                    if winutil.IS_WIN and not b.get("sans_ouvrir"):
                        try:
                            os.startfile(chemin)
                        except OSError:
                            pass
                    return {"chemin": chemin, "pdf": est_pdf}
                return self._env(200, {"ok": etat.lancer("pdf", f)})
            if c == "/api/ouvrir":
                p = b.get("chemin") or ""
                if winutil.IS_WIN and p:
                    import subprocess
                    if os.path.exists(p):
                        subprocess.Popen(["explorer.exe", "/select,", p])
                    elif os.path.isdir(os.path.dirname(p)):
                        subprocess.Popen(["explorer.exe", os.path.dirname(p)])
                return self._env(200, {"ok": True})
            if c == "/api/quitter":
                self._env(200, {"ok": True})
                threading.Timer(0.5, lambda: os._exit(0)).start()
                return
            return self._env(404, {"erreur": "inconnu"})
    return G


def demarrer_serveur(etat, port=0):
    srv = ThreadingHTTPServer(("127.0.0.1", port), fabriquer_gestionnaire(etat))
    etat.port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def ouvrir_fenetre(url):
    try:
        import webview  # pywebview -> Edge WebView2 (deja dans Windows 10/11)
        webview.create_window("Scan Clipia Wars", url, width=1320, height=880, min_size=(980, 640), background_color="#080a1c")
        webview.start()
        return True
    except Exception:
        traceback.print_exc()
        return False


def ouvrir_navigateur(url, etat):
    import webbrowser
    if winutil.IS_WIN:
        nav = rapport.navigateur()
        if nav:
            import subprocess
            subprocess.Popen([nav, "--app=" + url, "--window-size=1320,880",
                              "--user-data-dir=" + os.path.join(winutil.dossier_donnees(), "fenetre")])
        else:
            webbrowser.open(url)
    else:
        webbrowser.open(url)
    # on s'arrete si l'interface ne donne plus signe de vie pendant 2 minutes
    while time.time() - etat.dernier_ping < 120:
        time.sleep(5)


def autotest(dossier, demo_mode):
    """Scan complet en lecture seule + rapport PDF, sans fenetre. Pour les tests automatiques."""
    os.makedirs(dossier, exist_ok=True)
    t0 = time.time()
    if demo_mode:
        res = demo.scan()
        res["surveillance"] = demo.surveillance(10)
    else:
        res = collecte.scan_complet(lambda m, p=None: None, duree_disque=90)
        res["surveillance"] = collecte.surveiller(15)
    chemin, est_pdf = rapport.exporter_pdf(res, dossier)
    multi = winutil.ps("$a = @{\n  x = 1\n}\nforeach($i in 1..2){\n  $a.x += $i\n}\n$a | ConvertTo-Json -Compress") if winutil.IS_WIN else {"x": 4}
    sigs = sum(1 for k in ("demarrage", "services") for it in (res.get(k) or []) if it.get("signature") == "Valid")
    with open(os.path.join(dossier, "resultats.json"), "w", encoding="utf-8") as f:
        json.dump(res, f, ensure_ascii=False, indent=1, default=str)
    resume = {"version": VERSION, "duree_s": round(time.time() - t0), "admin": winutil.est_admin(), "pdf": est_pdf, "rapport": chemin,
              "erreurs": res.get("erreurs"), "compte": {k: len(v) for k, v in res.items() if isinstance(v, list)},
              "disque_fichiers": (res.get("disque") or {}).get("nb_fichiers"), "defender_present": (res.get("defender") or {}).get("present"),
              "surveillance_mode": res["surveillance"].get("mode"), "surveillance_diag": res["surveillance"].get("diag"),
              "ps_multiligne": multi == {"x": 4}, "signatures_lues": sigs, "defender_diag": (res.get("defender") or {}).get("diag"), "surveillance_evenements": len(res["surveillance"].get("evenements") or [])}
    with open(os.path.join(dossier, "autotest.json"), "w", encoding="utf-8") as f:
        json.dump(resume, f, ensure_ascii=False, indent=1)
    return 0


def main():
    global E
    ap = argparse.ArgumentParser(description="Scan Clipia Wars")
    ap.add_argument("--demo", action="store_true", help="données fictives (pour essayer hors Windows)")
    ap.add_argument("--serveur", action="store_true", help="serveur seul, sans fenêtre (affiche l'adresse)")
    ap.add_argument("--port", type=int, default=0)
    ap.add_argument("--autotest", metavar="DOSSIER")
    ap.add_argument("--navigateur", action="store_true", help="ouvrir dans le navigateur au lieu de la fenêtre")
    a = ap.parse_args()
    demo_mode = a.demo or not winutil.IS_WIN
    if a.autotest:
        sys.exit(autotest(a.autotest, demo_mode))
    E = Etat(demo_mode)
    demarrer_serveur(E, a.port)
    url = "http://127.0.0.1:%d/?t=%s" % (E.port, E.jeton)
    with open(os.path.join(winutil.dossier_donnees(), "adresse.txt"), "w") as f:
        f.write(url)
    if a.serveur:
        print(url, flush=True)
        while True:
            time.sleep(3600)
    if a.navigateur or not ouvrir_fenetre(url):
        ouvrir_navigateur(url, E)
    os._exit(0)


if __name__ == "__main__":
    main()
