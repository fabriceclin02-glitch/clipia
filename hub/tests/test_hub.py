"""Tests automatisés de Clipia Hub (bibliothèque standard, sans Internet ni vrai moteur).

Les vrais moteurs (Ollama, llama.cpp, LocalAI) sont testés par le workflow GitHub
.github/workflows/hub-ia.yml sur Windows, Linux et macOS.
Lancer : python -m unittest discover -s hub/tests -v
"""
from __future__ import annotations

import hashlib
import http.client
import json
import os
import socket
import sys
import tempfile
import threading
import time
import unittest
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock

ICI = Path(__file__).resolve().parent
sys.path.insert(0, str(ICI.parent))
os.environ["CLIPIA_HUB_DIR"] = tempfile.mkdtemp(prefix="clipia-hub-test-")

from clipia_hub import materiel, memoire, sources, telecharge  # noqa: E402
from clipia_hub.base import Base  # noqa: E402
from clipia_hub.gestionnaire import Gestionnaire  # noqa: E402
from clipia_hub.moteurs.base import ErreurMoteur, extraire  # noqa: E402
from clipia_hub.serveur import creer_serveur  # noqa: E402

GO = 1024 ** 3


def port_libre() -> int:
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


class FauxOllama(BaseHTTPRequestHandler):
    """Imite les routes d'Ollama utilisées par le hub."""
    def log_message(self, *a):
        pass

    def _j(self, obj, code=200):
        b = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        if self.path == "/api/version":
            return self._j({"version": "0.0-test"})
        if self.path == "/api/tags":
            return self._j({"models": [{"name": "petit:1b", "size": 123, "details": {"family": "qwen3", "parameter_size": "0.6B", "quantization_level": "Q4_K_M"}}]})
        self._j({"error": "inconnu"}, 404)

    def do_POST(self):
        n = int(self.headers.get("Content-Length") or 0)
        c = json.loads(self.rfile.read(n) or b"{}")
        if self.path == "/v1/chat/completions":
            if c.get("stream"):
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream")
                self.end_headers()
                for mot in ("bon", "jour"):
                    self.wfile.write(b'data: {"choices":[{"delta":{"content":"' + mot.encode() + b'"}}]}\n\n')
                self.wfile.write(b"data: [DONE]\n\n")
                return
            return self._j({"model": c.get("model"), "choices": [{"message": {"role": "assistant", "content": "ok:" + c.get("model", "")}}]})
        if self.path == "/api/show":
            return self._j({"capabilities": ["completion", "tools"], "modelfile": "FROM /introuvable\n"})
        if self.path == "/api/pull":
            self.send_response(200)
            self.end_headers()
            for l in ({"status": "pulling", "total": 100, "completed": 50}, {"status": "success"}):
                self.wfile.write((json.dumps(l) + "\n").encode())
            return
        self._j({"error": "inconnu"}, 404)


class FichierAvecReprise(BaseHTTPRequestHandler):
    CONTENU = os.urandom(300_000)

    def log_message(self, *a):
        pass

    def do_GET(self):
        debut = 0
        r = self.headers.get("Range")
        if r:
            debut = int(r.split("=")[1].split("-")[0])
            self.send_response(206)
        else:
            self.send_response(200)
        corps = self.CONTENU[debut:]
        self.send_header("Content-Length", str(len(corps)))
        self.end_headers()
        self.wfile.write(corps)


def demarrer(classe):
    srv = ThreadingHTTPServer(("127.0.0.1", port_libre()), classe)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


# ─── Phase 1 ─────────────────────────────────────────────────────────────────

class TestDiagnostic(unittest.TestCase):
    def test_diagnostic_reel_de_cette_machine(self):
        d = materiel.diagnostic(avec_internet=False)
        for k in ("systeme", "architecture", "processeur", "memoire", "gpu", "accelerations", "npu",
                  "disque", "bibliotheques", "docker", "internet", "profil"):
            self.assertIn(k, d)
        self.assertIn(d["architecture"], ("x86-64", "arm64"))
        self.assertGreater(d["processeur"]["coeurs_logiques"], 0)
        self.assertGreater(d["memoire"]["total_octets"], 256 * 1024 ** 2)
        self.assertGreater(d["disque"]["libre_octets"], 0)
        self.assertIn(d["profil"]["nom"], ("leger", "standard", "performance"))
        self.assertEqual(d["erreurs"], {}, d["erreurs"])

    def test_profils(self):
        self.assertEqual(materiel.profil(6, [], {})["nom"], "leger")
        self.assertEqual(materiel.profil(12, [], {})["nom"], "standard")
        self.assertEqual(materiel.profil(32, [], {})["nom"], "performance")
        self.assertIn("alerte", materiel.profil(3, [], {}))
        self.assertEqual(materiel.profil(None, [], {})["nom"], "inconnu")
        self.assertFalse(materiel.profil(32, [], {})["gpu_utile"])

    def test_base_15_tables_et_diagnostic_enregistre(self):
        b = Base(Path(tempfile.mkdtemp()) / "t.sqlite3")
        attendues = {"models", "model_versions", "model_sources", "model_licenses", "model_capabilities",
                     "hardware_profiles", "installed_models", "model_downloads", "model_configurations",
                     "model_benchmarks", "model_usage", "api_providers", "voice_catalog", "agent_profiles",
                     "agent_model_assignments"}
        self.assertTrue(attendues <= set(b.tables()))
        d = materiel.diagnostic(avec_internet=False)
        b.enregistrer_diagnostic(d)
        self.assertEqual(b.dernier_diagnostic()["architecture"], d["architecture"])

    def test_licence_inconnue_jamais_libre_par_defaut(self):
        b = Base(Path(tempfile.mkdtemp()) / "t.sqlite3")
        b.executer("INSERT INTO models(id, nom, categorie) VALUES ('x','X','langage')")
        b.executer("INSERT INTO model_licenses(model_id, classe) VALUES ('x','inconnue')")
        self.assertEqual(b.lignes("SELECT commercial FROM model_licenses")[0]["commercial"], "inconnu")
        with self.assertRaises(Exception):
            b.executer("INSERT INTO model_licenses(model_id, classe) VALUES ('x','libre_peut_etre')")


class TestMemoire(unittest.TestCase):
    def test_poids_q4(self):
        e = memoire.estimer(1.2e9, "Q4_K_M", 4096)
        self.assertAlmostEqual(e["poids_octets"] / 1e9, 1.2 * 4.89 / 8, places=2)
        self.assertGreater(e["total_octets"], e["poids_octets"])

    def test_cache_kv_exact(self):
        # Exemple : 32 couches, 8 têtes KV, dim 128, 8192 tokens, f16 → 1 Gio
        o, exact = memoire.octets_cache_kv(8192, 32, 8, 128)
        self.assertTrue(exact)
        self.assertEqual(o, 2 * 32 * 8192 * 8 * 128 * 2)

    def test_taille_fichier_prioritaire(self):
        self.assertEqual(memoire.estimer(8e9, "Q4_K_M", taille_fichier=5_000_000_000)["poids_octets"], 5_000_000_000)

    def test_verdicts(self):
        cpu8 = {"memoire": {"total_octets": 8 * GO, "disponible_octets": 6 * GO}, "gpu": [], "accelerations": {},
                "systeme": {"famille": "windows"}, "architecture": "x86-64"}
        self.assertEqual(memoire.verdict(memoire.estimer(1.2e9), cpu8)["etat"], "compatible")
        self.assertEqual(memoire.verdict(memoire.estimer(30e9), cpu8)["etat"], "incompatible")
        cpu32 = {**cpu8, "memoire": {"total_octets": 32 * GO, "disponible_octets": 28 * GO}}
        self.assertEqual(memoire.verdict(memoire.estimer(14e9, "Q4_K_M"), cpu32)["etat"], "lent")
        gpu = {**cpu8, "gpu": [{"vram_octets": 8 * GO}], "accelerations": {"cuda": "12.4"}}
        self.assertEqual(memoire.verdict(memoire.estimer(8e9), gpu)["ou"], "GPU")
        mac = {"memoire": {"total_octets": 16 * GO, "disponible_octets": 10 * GO}, "gpu": [], "accelerations": {"metal": True},
               "systeme": {"famille": "macos"}, "architecture": "arm64"}
        self.assertIn("Metal", memoire.verdict(memoire.estimer(8e9), mac)["ou"])


# ─── Sécurité des téléchargements ────────────────────────────────────────────

class TestTelechargement(unittest.TestCase):
    def test_liste_blanche(self):
        self.assertTrue(telecharge.hote_autorise("https://github.com/ollama/ollama/releases/download/v1/x"))
        self.assertTrue(telecharge.hote_autorise("https://release-assets.githubusercontent.com/a"))
        self.assertFalse(telecharge.hote_autorise("http://github.com/x"))           # pas de HTTP
        self.assertFalse(telecharge.hote_autorise("https://github.com.pirate.io/x"))  # faux sous-domaine
        self.assertFalse(telecharge.hote_autorise("https://exemple.com/script.sh"))
        with self.assertRaises(telecharge.SourceRefusee):
            telecharge.ouvrir("https://exemple.com/")

    def test_reprise_empreinte_annulation(self):
        srv = demarrer(FichierAvecReprise)
        url = f"http://127.0.0.1:{srv.server_port}/f.bin"
        d = Path(tempfile.mkdtemp()) / "f.bin"
        # 1. un morceau existe déjà (téléchargement interrompu) → reprise par Range
        (d.with_name("f.bin.part")).write_bytes(FichierAvecReprise.CONTENU[:100_000])
        bon = hashlib.sha256(FichierAvecReprise.CONTENU).hexdigest()
        vu = []
        with mock.patch.object(telecharge, "hote_autorise", return_value=True):
            telecharge.telecharger(url, d, "sha256:" + bon, vu.append)
            self.assertEqual(d.read_bytes(), FichierAvecReprise.CONTENU)
            self.assertEqual(vu[-1]["pourcent"], 100.0)
            # 2. mauvaise empreinte → fichier supprimé, erreur
            d2 = d.with_name("g.bin")
            with self.assertRaises(ValueError):
                telecharge.telecharger(url, d2, "0" * 64)
            self.assertFalse(d2.exists())
            self.assertFalse(d2.with_name("g.bin.part").exists())
            # 3. annulation
            ev = threading.Event()
            ev.set()
            with self.assertRaises(telecharge.Annule):
                telecharge.telecharger(url, d.with_name("h.bin"), None, None, ev)
        srv.shutdown()

    def test_archive_dangereuse_refusee(self):
        z = Path(tempfile.mkdtemp()) / "x.zip"
        with zipfile.ZipFile(z, "w") as f:
            f.writestr("../../evade.txt", "non")
        with self.assertRaises(ErreurMoteur):
            extraire(z, Path(tempfile.mkdtemp()))

    def test_choix_des_fichiers_officiels(self):
        f = [{"nom": n} for n in ("llama-b7000-bin-win-cpu-x64.zip", "llama-b7000-bin-win-cuda-12.4-x64.zip",
                                  "cudart-llama-bin-win-cuda-12.4-x64.zip", "llama-b7000-bin-ubuntu-x64.zip",
                                  "llama-b7000-bin-macos-arm64.zip", "ollama-linux-amd64.tgz", "ollama-linux-amd64-rocm.tgz")]
        self.assertEqual(sources.choisir(f, [r"bin-win-cuda-12\.\d+-x64\.zip$"], ["cudart"])["nom"], "llama-b7000-bin-win-cuda-12.4-x64.zip")
        self.assertEqual(sources.choisir(f, [r"^ollama-linux-amd64\.(tgz|tar\.zst)$"], ["rocm"])["nom"], "ollama-linux-amd64.tgz")
        self.assertIsNone(sources.choisir(f, [r"bin-win-cpu-arm64"]))


class TestVersions(unittest.TestCase):
    def test_version_sans_binaire_ignoree(self):
        # cas réel vu en CI : la « latest » de llama.cpp ne contenait que nightly-tag.txt
        fausses = [{"tag_name": "v1.1.1", "assets": [{"name": "nightly-tag.txt", "browser_download_url": "https://github.com/x", "size": 1}]},
                   {"tag_name": "b9000", "draft": True, "assets": [{"name": "llama-b9000-bin-ubuntu-x64.zip", "browser_download_url": "https://github.com/y", "size": 2}]},
                   {"tag_name": "b8999", "assets": [{"name": "llama-b8999-bin-ubuntu-x64.zip", "browser_download_url": "https://github.com/z", "size": 3, "digest": "sha256:ab"}]}]
        with mock.patch.object(sources, "_lire", return_value=fausses):
            v = sources.derniere_version("ggml-org/llama.cpp", [r"bin-ubuntu-x64\.(zip|tar\.gz)$"])
        self.assertEqual(v["tag"], "b8999")
        self.assertEqual(v["fichiers"][0]["sha256"], "ab")


# ─── Phase 2 : API locale, moteurs, adaptateur commun ────────────────────────

class TestServeur(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.faux = demarrer(FauxOllama)
        cls.g = Gestionnaire(Base(Path(tempfile.mkdtemp()) / "s.sqlite3"))
        cls.g.moteurs["ollama"].port = cls.faux.server_port
        cls.g.moteurs["llamacpp"].port = port_libre()
        cls.g.moteurs["localai"].port = port_libre()
        cls.g._diag = materiel.diagnostic(avec_internet=False)
        cls.port = port_libre()
        cls.srv = creer_serveur(cls.port, g=cls.g)
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        cls.jeton = cls.srv.RequestHandlerClass.jeton

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.faux.shutdown()

    def req(self, verbe, chemin, corps=None, jeton=True, entetes=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=30)
        h = {"Content-Type": "application/json", **(entetes or {})}
        if jeton:
            h["Authorization"] = "Bearer " + self.jeton
        c.request(verbe, chemin, json.dumps(corps).encode() if corps is not None else None, h)
        r = c.getresponse()
        b = r.read()
        return r.status, dict(r.getheaders()), b

    def test_terminal_session(self):
        s, _, b = self.req("GET", "/api/terminal")
        self.assertEqual(s, 200)
        sh = json.loads(b)["shells"]
        self.assertTrue(sh)
        self.assertEqual(self.req("GET", "/api/terminal", jeton=False)[0], 401)
        s, _, b = self.req("POST", "/api/terminal/sessions", {"shell": sh[0]["id"]})
        self.assertEqual(s, 200, b)
        i = json.loads(b)["id"]
        self.req("POST", f"/api/terminal/sessions/{i}/entree", {"texte": "echo clipia-terminal"})
        t, fin = "", time.time() + 20
        while "clipia-terminal" not in t and time.time() < fin:
            time.sleep(0.3)
            t = json.loads(self.req("GET", f"/api/terminal/sessions/{i}/sortie?depuis=0")[2])["texte"]
        self.assertIn("clipia-terminal", t)
        self.assertEqual(self.req("DELETE", f"/api/terminal/sessions/{i}")[0], 200)
        self.assertEqual(self.req("GET", f"/api/terminal/sessions/{i}/sortie")[0], 404)

    def test_terminal_refuse_en_mode_reseau(self):
        self.srv.RequestHandlerClass.reseau = True
        try:
            self.assertEqual(self.req("GET", "/api/terminal")[0], 403)
        finally:
            self.srv.RequestHandlerClass.reseau = False

    def test_relais_mcp(self):
        sys.path.insert(0, str(Path(__file__).parent))
        import faux_mcp
        f = faux_mcp.demarrer()
        try:
            url = f"http://127.0.0.1:{f.server_port}/mcp"
            ent = {"Accept": "application/json, text/event-stream", "Content-Type": "application/json"}
            s, _, b = self.req("POST", "/api/mcp/post", {"url": url, "entetes": ent,
                               "corps": {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}}})
            r = json.loads(b)
            self.assertEqual((s, r["statut"]), (200, 200))
            self.assertIn("mcp-session-id", r["entetes"])
            self.assertIn('"protocolVersion"', r["corps"])
            # le relais n'envoie pas d'en-tête Origin (le faux serveur refuserait)
            self.assertNotIn("Origin", faux_mcp.Etat.appels[-1]["entetes"])
            # adresses refusées
            for u in ("http://exemple.com/mcp", "file:///etc/passwd", "ftp://x"):
                self.assertEqual(self.req("POST", "/api/mcp/post", {"url": u})[0], 400)
            self.assertEqual(self.req("POST", "/api/mcp/post", {"url": url}, jeton=False)[0], 401)
        finally:
            f.shutdown()

    def test_etat_sans_code(self):
        s, _, b = self.req("GET", "/api/etat", jeton=False)
        self.assertEqual(s, 200)
        self.assertTrue(json.loads(b)["ok"])

    def test_code_obligatoire(self):
        self.assertEqual(self.req("GET", "/api/materiel", jeton=False)[0], 401)
        self.assertEqual(self.req("GET", "/api/materiel", entetes={"Authorization": "Bearer faux"}, jeton=False)[0], 401)

    def test_hote_refuse_dns_rebinding(self):
        self.assertEqual(self.req("GET", "/api/etat", entetes={"Host": "pirate.exemple:%d" % self.port})[0], 403)

    def test_cors(self):
        _, h, _ = self.req("OPTIONS", "/api/moteurs", jeton=False, entetes={"Origin": "https://fabriceclin02-glitch.github.io"})
        self.assertEqual(h.get("Access-Control-Allow-Origin"), "https://fabriceclin02-glitch.github.io")
        self.assertEqual(h.get("Access-Control-Allow-Private-Network"), "true")
        _, h, _ = self.req("OPTIONS", "/api/moteurs", jeton=False, entetes={"Origin": "https://site-pirate.example"})
        self.assertNotIn("Access-Control-Allow-Origin", h)

    def test_page_locale(self):
        s, h, b = self.req("GET", "/", jeton=False)
        self.assertEqual(s, 200)
        self.assertIn(b"#080a1c", b)  # couleurs Clipia X10
        self.assertEqual(h.get("X-Frame-Options"), "DENY")

    def test_materiel_et_moteurs(self):
        s, _, b = self.req("GET", "/api/materiel")
        self.assertEqual(s, 200)
        self.assertIn("profil", json.loads(b))
        s, _, b = self.req("GET", "/api/moteurs")
        etats = {m["id"]: m for m in json.loads(b)}
        self.assertTrue(etats["ollama"]["en_marche"])
        self.assertEqual(etats["ollama"]["version"], "0.0-test")
        self.assertFalse(etats["llamacpp"]["en_marche"])
        self.assertIn("conseil", etats["ollama"])

    def test_installation_refusee_sans_confirmation(self):
        s, _, b = self.req("POST", "/api/moteurs/llamacpp/installer", {})
        self.assertEqual(s, 409)
        self.assertIn("plan", json.loads(b))

    def test_modeles_et_routage_chat(self):
        s, _, b = self.req("GET", "/v1/models")
        ids = [m["id"] for m in json.loads(b)["data"]]
        self.assertEqual(ids, ["ollama/petit:1b"])
        s, _, b = self.req("POST", "/v1/chat/completions", {"model": "ollama/petit:1b", "messages": [{"role": "user", "content": "salut"}]})
        self.assertEqual(s, 200, b)
        r = json.loads(b)
        self.assertEqual(r["choices"][0]["message"]["content"], "ok:petit:1b")  # préfixe retiré avant le moteur
        self.assertEqual(r["clipia_moteur"], "ollama")
        self.assertEqual(self.g.base.lignes("SELECT COUNT(*) n FROM model_usage")[0]["n"] >= 1, True)

    def test_chat_en_flux(self):
        s, h, b = self.req("POST", "/v1/chat/completions", {"model": "ollama/petit:1b", "stream": True, "messages": []})
        self.assertEqual(s, 200)
        self.assertIn("text/event-stream", h.get("Content-Type"))
        self.assertIn(b"[DONE]", b)
        self.assertIn(b"jour", b)

    def test_moteur_arrete_erreur_claire(self):
        s, _, b = self.req("POST", "/v1/chat/completions", {"model": "llamacpp/x", "messages": []})
        self.assertEqual(s, 502)
        self.assertIn("injoignable", json.loads(b)["erreur"])

    def test_capacites_declarees(self):
        s, _, b = self.req("GET", "/api/moteurs/ollama/capacites/petit:1b")
        self.assertEqual(json.loads(b)["capacites"], ["chat", "outils"])

    def test_telechargement_modele_avec_confirmation(self):
        self.assertEqual(self.req("POST", "/api/moteurs/ollama/modeles", {"nom": "petit:1b"})[0], 409)
        s, _, b = self.req("POST", "/api/moteurs/ollama/modeles", {"nom": "petit:1b", "confirme": True})
        self.assertEqual(s, 202)
        tid = json.loads(b)["id"]
        for _ in range(50):
            t = json.loads(self.req("GET", "/api/taches/" + tid)[2])
            if t["etat"] != "en_cours":
                break
            time.sleep(0.1)
        self.assertEqual(t["etat"], "termine", t)

    def test_arret_refuse_si_pas_lance_par_le_hub(self):
        s, _, b = self.req("POST", "/api/moteurs/ollama/arreter", {})
        self.assertFalse(json.loads(b)["ok"])

    def test_estimation_via_api(self):
        s, _, b = self.req("POST", "/api/estimer", {"parametres": 1.2e9, "quantification": "Q4_K_M"})
        self.assertEqual(s, 200)
        self.assertIn(json.loads(b)["verdict"]["etat"], ("compatible", "restrictions", "lent", "incompatible"))


if __name__ == "__main__":
    unittest.main(verbosity=2)


# ─── Logiciels de création et contrôle de l'ordinateur ──────────────────────

from clipia_hub import controle as ctl, logiciels  # noqa: E402


class TestCatalogueLogiciels(unittest.TestCase):
    def test_structure(self):
        c = logiciels.catalogue()
        ids = [l["id"] for l in c["ordinateur"]] + [l["id"] for l in c["android"]]
        self.assertEqual(len(ids), len(set(ids)))
        for l in c["ordinateur"]:
            for k in ("nom", "categories", "licence", "winget", "flathub", "brew", "mac_app", "site"):
                self.assertTrue(l.get(k), (l["id"], k))
            self.assertTrue(set(l["categories"]) <= set(c["categories"]))
        for l in c["android"]:
            self.assertRegex(l["paquet"], r"^[a-z][\w]*(\.[\w]+)+$")
        couvertes = {k for l in c["ordinateur"] for k in l["categories"]}
        self.assertTrue({"graphisme", "musique", "video", "web", "print"} <= couvertes)

    def test_plan_sans_gestionnaire(self):
        with mock.patch.object(logiciels, "gestionnaire", return_value={"nom": "winget", "pret": False, "aide": "x"}):
            p = logiciels.plan(["gimp"])
        self.assertFalse(p["possible"])
        with self.assertRaises(KeyError):
            logiciels.plan(["inexistant"])

    def test_commandes_officielles(self):
        l = logiciels.par_id("inkscape")
        self.assertIn("Inkscape.Inkscape", logiciels.commande_installation(l, {"nom": "winget", "exe": "winget"}))
        self.assertEqual(logiciels.commande_installation(l, {"nom": "flatpak", "exe": "flatpak"})[-1], "org.inkscape.Inkscape")
        self.assertIn("--user", logiciels.commande_installation(l, {"nom": "flatpak", "exe": "flatpak"}))


class TestControle(unittest.TestCase):
    def setUp(self):
        self.c = ctl.Controle(Base(Path(tempfile.mkdtemp()) / "c.sqlite3"))

    def test_modes_et_sensibles(self):
        self.assertEqual(self.c.mode("codeur"), "createur")
        self.assertTrue(self.c.evaluer("codeur", "ouvrir", {})[0])
        self.assertFalse(self.c.evaluer("codeur", "ecrire", {"texte": "bonjour"})[0])
        self.c.regler_mode("codeur", "total")
        self.assertTrue(self.c.evaluer("codeur", "ecrire", {"texte": "bonjour"})[0])
        self.assertFalse(self.c.evaluer("codeur", "ecrire", {"texte": "rm -rf /"})[0])
        self.assertFalse(self.c.evaluer("codeur", "touches", {"touches": "alt+f4"})[0])
        self.assertFalse(self.c.evaluer("codeur", "terminal", {})[0])  # jamais libre
        self.c.regler_mode("codeur", "prudent")
        self.assertFalse(self.c.evaluer("codeur", "ouvrir", {})[0])
        with self.assertRaises(ValueError):
            self.c.regler_mode("codeur", "dieu")

    def test_attente_decision_journal_arret(self):
        with mock.patch.object(ctl.entree, "ecrire", return_value={"ok": True}) as m:
            e = self.c.demander("codeur", "ecrire", {"texte": "salut"})
            self.assertEqual(e["etat"], "en_attente")
            m.assert_not_called()  # rien n'est tapé avant l'accord
            self.assertEqual(len(self.c.en_attente()), 1)
            r = self.c.decider(e["id"], True)
            self.assertEqual(r["etat"], "fait")
            m.assert_called_once_with("salut")
            e2 = self.c.demander("codeur", "ecrire", {"texte": "non"})
            self.assertEqual(self.c.decider(e2["id"], False)["etat"], "refuse")
            self.assertEqual(m.call_count, 1)
            e3 = self.c.demander("codeur", "ecrire", {"texte": "x"})
            self.c.arreter_tout()
            self.assertEqual(self.c.get(e3["id"])["etat"], "refuse")
            self.assertEqual(self.c.demander("codeur", "capture")["etat"], "refuse")
            self.c.reprendre()
        etats = [x["etat"] for x in self.c.journal()]
        self.assertIn("fait", etats)
        self.assertGreaterEqual(etats.count("refuse"), 3)

    def test_echec_journalise(self):
        with mock.patch.object(ctl.entree, "capture", side_effect=ctl.entree.GesteImpossible("pas d'écran")):
            r = self.c.demander("x", "capture")
        self.assertEqual(r["etat"], "echec")
        self.assertIn("pas d'écran", r["resultat"]["erreur"])


class TestControleAPI(TestServeur):
    """Mêmes serveur et code que TestServeur, routes du contrôle et des logiciels."""
    def test_flux_confirmation_par_api(self):
        with mock.patch.object(ctl.entree, "touches", return_value={"ok": True}):
            s, _, b = self.req("POST", "/api/controle/action", {"agent": "codeur", "action": "touches", "params": {"touches": "ctrl+s"}})
            e = json.loads(b)
            self.assertEqual(e["etat"], "en_attente")
            s, _, b = self.req("GET", "/api/controle/attente")
            self.assertIn(e["id"], [x["id"] for x in json.loads(b)["actions"]])
            s, _, b = self.req("POST", f"/api/controle/{e['id']}/decision", {"accepter": True})
            self.assertEqual(json.loads(b)["etat"], "fait")
        s, _, b = self.req("GET", "/api/controle/journal")
        self.assertTrue(any(x["id"] == e["id"] and x["etat"] == "fait" for x in json.loads(b)))
        self.assertEqual(self.req("POST", "/api/controle/action", {"action": "touches"}, jeton=False)[0], 401)

    def test_logiciels_api(self):
        s, _, b = self.req("GET", "/api/logiciels")
        d = json.loads(b)
        self.assertEqual(s, 200)
        self.assertIn("gestionnaire", d)
        self.assertEqual(self.req("POST", "/api/logiciels/installer", {"ids": ["gimp"]})[0], 409)


class TestCopieAndroidDansApp(unittest.TestCase):
    def test_liste_android_identique(self):
        import re as _re
        js = (ICI.parent.parent / "app-plus" / "js" / "plus-hub.js").read_text(encoding="utf-8")
        m = _re.search(r"const LOGICIELS_ANDROID=(\[.*?\]);\n", js)
        self.assertIsNotNone(m)
        app = json.loads(m.group(1))
        cat = [{k: l[k] for k in ("id", "nom", "categories", "role", "paquet", "licence")} for l in logiciels.catalogue()["android"]]
        self.assertEqual(app, cat)

    def test_categories_identiques(self):
        import re as _re
        js = (ICI.parent.parent / "app-plus" / "js" / "plus-hub.js").read_text(encoding="utf-8")
        m = _re.search(r"const CATS_LOGICIELS=(\{.*?\});\n", js)
        self.assertEqual(json.loads(m.group(1)), logiciels.catalogue()["categories"])
        ico = _re.search(r"const ICO_CAT=\{(.*?)\};", js).group(1)
        for c in logiciels.catalogue()["categories"]:
            self.assertRegex(ico, r"(^|,)'?" + _re.escape(c) + r"'?:", c)


class TestCatalogueLogiciels(unittest.TestCase):
    def test_champs_et_categories(self):
        cat = logiciels.catalogue()
        for l in cat["ordinateur"]:
            self.assertTrue(l["role"] and l["licence"] and l["flathub"], l["id"])
            self.assertTrue(set(l["categories"]) <= set(cat["categories"]), l["id"])
            self.assertEqual(bool(l.get("brew")), bool(l.get("mac_app")), l["id"])
        for l in cat["android"]:
            self.assertTrue(set(l["categories"]) <= set(cat["categories"]), l["id"])
        for c in cat["categories"]:
            self.assertTrue(any(c in l["categories"] for l in cat["ordinateur"]), c)

    def test_pas_disponible_sur_ce_systeme(self):
        ancien = logiciels.SYSTEME
        try:
            logiciels.SYSTEME = "Darwin"
            dt = logiciels.par_id("darktable")
            self.assertFalse(logiciels.disponible(dt))
            self.assertTrue(logiciels.disponible(logiciels.par_id("calibre")))
            with self.assertRaises(RuntimeError):
                logiciels.commande_lancement("darktable")
            logiciels.SYSTEME = "Windows"
            self.assertTrue(logiciels.disponible(dt))
        finally:
            logiciels.SYSTEME = ancien
