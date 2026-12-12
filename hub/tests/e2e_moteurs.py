"""Test de bout en bout avec les VRAIS moteurs, en passant par l'API du hub comme l'app Clipia.

Lancé par .github/workflows/hub-ia.yml sur Windows, Linux et macOS (Internet nécessaire).
Usage : python hub/tests/e2e_moteurs.py ollama|llamacpp|localai [--modele qwen3:0.6b] [--sortie res.json]
Chaque étape est notée « ok » ou « échec » avec le détail ; rien n'est déclaré réussi sans réponse réelle.
"""
from __future__ import annotations

import argparse
import http.client
import json
import os
import sys
import tempfile
import threading
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
os.environ.setdefault("CLIPIA_HUB_DIR", tempfile.mkdtemp(prefix="clipia-hub-e2e-"))

from clipia_hub.serveur import creer_serveur  # noqa: E402

RES: dict = {"etapes": []}


def noter(nom, ok, detail=""):
    RES["etapes"].append({"etape": nom, "ok": bool(ok), "detail": str(detail)[:600]})
    print(("✅ " if ok else "❌ ") + nom + (" — " + str(detail)[:300] if detail else ""), flush=True)
    return ok


class Client:
    def __init__(self, port, jeton):
        self.port, self.jeton = port, jeton

    def __call__(self, verbe, chemin, corps=None, delai=900):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=delai)
        c.request(verbe, chemin, json.dumps(corps).encode() if corps is not None else None,
                  {"Authorization": "Bearer " + self.jeton, "Content-Type": "application/json"})
        r = c.getresponse()
        b = r.read()
        try:
            return r.status, json.loads(b)
        except ValueError:
            return r.status, b

    def tache(self, tid, max_s=1800):
        t0, dernier = time.time(), None
        while time.time() - t0 < max_s:
            _, t = self("GET", "/api/taches/" + tid)
            if t["etape"] != dernier:
                dernier = t["etape"]
                print("   …", dernier, flush=True)
            if t["etat"] != "en_cours":
                return t
            time.sleep(2)
        raise TimeoutError("Tâche trop longue")


def chat(api, modele, flux=False):
    corps = {"model": modele, "messages": [{"role": "user", "content": "Réponds juste par le mot : bonjour"}],
             "max_tokens": 200, "stream": flux}
    t0 = time.time()
    s, r = api("POST", "/v1/chat/completions", corps)
    duree = round(time.time() - t0, 1)
    if flux:
        txt = r.decode("utf-8", "replace") if isinstance(r, bytes) else str(r)
        return s == 200 and "data:" in txt, f"{duree} s, {txt.count('data:')} morceaux"
    if s != 200:
        return False, r
    msg = r["choices"][0]["message"]
    contenu = (msg.get("content") or "") + (msg.get("reasoning_content") or msg.get("reasoning") or "")
    return bool(contenu.strip()), f"{duree} s : {contenu.strip()[:120]!r}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("moteur", choices=["ollama", "llamacpp", "localai"])
    ap.add_argument("--modele", default="qwen3:0.6b")
    ap.add_argument("--sortie", default="")
    a = ap.parse_args()
    RES["moteur"] = a.moteur

    srv = creer_serveur(port=0)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    port = srv.server_address[1]
    srv.RequestHandlerClass.port = port
    api = Client(port, srv.RequestHandlerClass.jeton)
    g = srv.RequestHandlerClass.g
    try:
        s, d = api("GET", "/api/materiel", delai=120)
        noter("Diagnostic matériel", s == 200 and d.get("profil"), f"{d['systeme']['nom']} {d['architecture']}, "
              f"{d['memoire']['total_go']} Go, profil {d['profil']['nom']}, GPU {[x.get('nom') for x in d['gpu']]}")
        RES["diagnostic"] = d

        s, p = api("GET", f"/api/moteurs/{a.moteur}/plan", delai=60)
        if not noter(f"Plan d'installation {a.moteur}", s == 200 and p.get("possible"), json.dumps(p, ensure_ascii=False)[:500]):
            return
        noter("Empreinte SHA-256 publiée", p.get("empreinte_verifiee"), "")

        s, r = api("POST", f"/api/moteurs/{a.moteur}/installer", {})
        noter("Installation refusée sans confirmation", s == 409, s)
        s, t = api("POST", f"/api/moteurs/{a.moteur}/installer", {"confirme": True})
        t = api.tache(t["id"])
        if not noter(f"Installation {a.moteur}", t["etat"] == "termine", t.get("resultat") or t.get("erreur")):
            print(g.moteur(a.moteur).fin_journal())
            return

        if a.moteur == "localai":
            s, r = api("POST", "/api/moteurs/localai/demarrer", {}, delai=400)
            noter("Démarrage LocalAI (/readyz)", s == 200 and r.get("ok"), r)
            if s != 200:
                print(g.moteur("localai").fin_journal(6000))
                return
            s, r = api("GET", "/api/moteurs/localai/modeles")
            noter("LocalAI répond à /v1/models", s == 200, r)
            return

        if a.moteur == "ollama":
            s, r = api("POST", "/api/moteurs/ollama/demarrer", {}, delai=200)
            noter("Ollama en marche", s == 200, r)
            s, t = api("POST", "/api/moteurs/ollama/modeles", {"nom": a.modele, "confirme": True})
            t = api.tache(t["id"])
            if not noter(f"Téléchargement de {a.modele}", t["etat"] == "termine", t.get("erreur") or ""):
                return
            s, caps = api("GET", f"/api/moteurs/ollama/capacites/{a.modele}")
            noter("Capacités déclarées par le modèle", s == 200 and caps.get("capacites"), caps)
            s, l = api("GET", "/v1/models")
            noter("Modèle visible dans l'API commune", any(m["id"] == "ollama/" + a.modele for m in l["data"]), [m["id"] for m in l["data"]])
            ok, det = chat(api, "ollama/" + a.modele)
            noter("Chat via l'API commune (Ollama)", ok, det)
            ok, det = chat(api, "ollama/" + a.modele, flux=True)
            noter("Chat en flux (streaming)", ok, det)

        if a.moteur == "llamacpp":
            # Modèle : on réutilise le GGUF téléchargé par Ollama si Ollama est là, sinon échec explicite.
            ol = g.moteur("ollama")
            if not ol.en_marche():
                noter("Ollama disponible pour fournir un GGUF", False, "lance d'abord le test ollama dans le même dossier")
                return
            s, r = api("POST", "/api/moteurs/llamacpp/importer-ollama", {"nom": a.modele})
            if not noter("GGUF repris d'Ollama (sans second téléchargement)", s == 200, r):
                return
            s, r = api("POST", "/api/moteurs/llamacpp/demarrer", {"modele": r["id"], "contexte": 2048}, delai=300)
            if not noter("llama-server démarré avec le modèle", s == 200, r):
                print(g.moteur("llamacpp").fin_journal(6000))
                return
            ok, det = chat(api, "llamacpp/" + a.modele.replace(":", "-"))
            noter("Chat via l'API commune (llama.cpp)", ok, det)
            ok, det = chat(api, "llamacpp/x", flux=True)
            noter("Chat en flux (streaming)", ok, det)
            s, r = api("POST", "/api/moteurs/llamacpp/arreter", {})
            noter("Arrêt du moteur lancé par le hub", s == 200 and r.get("ok"), r)
    except Exception as e:  # noqa: BLE001
        noter("Exception", False, f"{type(e).__name__}: {e}")
    finally:
        if a.sortie:
            Path(a.sortie).write_text(json.dumps(RES, indent=2, ensure_ascii=False), encoding="utf-8")
        resume = os.environ.get("GITHUB_STEP_SUMMARY")
        if resume:
            with open(resume, "a", encoding="utf-8") as f:
                f.write(f"\n### {a.moteur} — {RES.get('diagnostic', {}).get('systeme', {}).get('nom', '?')}\n\n")
                for e in RES["etapes"]:
                    f.write(f"- {'✅' if e['ok'] else '❌'} {e['etape']} {('— ' + e['detail'][:200].replace(chr(10), ' ')) if e['detail'] else ''}\n")


if __name__ == "__main__":
    main()
    # code 1 dès qu'une étape échoue, y compris après un arrêt anticipé
    sys.exit(0 if RES["etapes"] and all(e["ok"] for e in RES["etapes"]) else 1)
