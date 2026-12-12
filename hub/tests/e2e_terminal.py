"""Test réel de la fenêtre de commande du hub (CI Windows, Linux, macOS).

Pour chaque fenêtre de commande trouvée sur la machine (cmd, PowerShell, pwsh, bash, zsh, sh…) :
calcul 6*7 tapé dans la session, accents, Ctrl+C sur une commande longue puis nouvelle commande
(la session doit rester ouverte), fermeture. Puis ouverture d'une vraie fenêtre sur le bureau.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

os.environ.setdefault("CLIPIA_HUB_DIR", tempfile.mkdtemp())
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from clipia_hub import serveur  # noqa: E402

PORT = 8797
RES: list[dict] = []

CMD = {  # (calcul, commande longue)
    "cmd": ("echo bonjour-été & set /a 6*7", "ping -n 40 127.0.0.1"),
    "powershell": ('Write-Output ("bonjour-été " + (6*7))', "Start-Sleep -Seconds 40"),
    "pwsh": ('Write-Output ("bonjour-été " + (6*7))', "Start-Sleep -Seconds 40"),
    "wsl": ("echo bonjour-été $((6*7))", "sleep 40"),
}
POSIX = ("echo bonjour-été $((6*7))", "sleep 40")


def note(nom, ok, detail=""):
    RES.append({"test": nom, "ok": bool(ok), "detail": str(detail)[:600]})
    print(("OK   " if ok else "ÉCHEC") + f" {nom} {ascii(str(detail)[-300:])}", flush=True)


def main(a):
    srv = serveur.creer_serveur(PORT)
    jeton = srv.RequestHandlerClass.jeton
    threading.Thread(target=srv.serve_forever, daemon=True).start()

    def api(ch, m="GET", c=None):
        r = urllib.request.Request(f"http://127.0.0.1:{PORT}{ch}", method=m,
                                   data=json.dumps(c).encode() if c is not None else None,
                                   headers={"Authorization": "Bearer " + jeton, "Content-Type": "application/json"})
        try:
            return json.load(urllib.request.urlopen(r, timeout=60))
        except urllib.error.HTTPError as e:
            return {"HTTP": e.code, **json.load(e)}

    def attendre(i, motif, delai=25):
        fin = time.time() + delai
        t = ""
        while time.time() < fin:
            t = api(f"/api/terminal/sessions/{i}/sortie?depuis=0")["texte"]
            if motif in t:
                return True, t
            time.sleep(0.4)
        return False, t

    # sans code : refusé
    try:
        urllib.request.urlopen(f"http://127.0.0.1:{PORT}/api/terminal", timeout=10)
        note("code exigé", False, "accès sans code accepté")
    except urllib.error.HTTPError as e:
        note("code exigé", e.code == 401, e.code)

    d = api("/api/terminal")
    ids = [s["id"] for s in d["shells"]]
    note("fenêtres trouvées", bool(ids), ids)
    for sh in ids:
        calc, longue = CMD.get(sh, POSIX)
        s = api("/api/terminal/sessions", "POST", {"shell": sh})
        if "id" not in s:
            note(f"{sh} ouverture", False, s)
            continue
        i = s["id"]
        api(f"/api/terminal/sessions/{i}/entree", "POST", {"texte": calc})
        ok, t = attendre(i, "42", 40 if sh in ("powershell", "pwsh", "wsl") else 20)
        note(f"{sh} calcul 6*7", ok, t[-200:])
        note(f"{sh} accents", "bonjour-été" in t, t[-200:])
        api(f"/api/terminal/sessions/{i}/entree", "POST", {"texte": longue})
        time.sleep(3)
        t0 = time.time()
        r = api(f"/api/terminal/sessions/{i}/interrompre", "POST", {})
        api(f"/api/terminal/sessions/{i}/entree", "POST", {"texte": "echo encore-ouverte"})
        ok, t = attendre(i, "encore-ouverte\n" if sh != "cmd" else "encore-ouverte", 20)
        note(f"{sh} Ctrl+C puis nouvelle commande", ok and time.time() - t0 < 25, f"{r} · {t[-200:]}")
        note(f"{sh} fermeture", api(f"/api/terminal/sessions/{i}", "DELETE").get("ok"))
    note("fenêtre inconnue refusée", api("/api/terminal/sessions", "POST", {"shell": "nexistepas"}).get("HTTP") == 400)

    if a.fenetre:
        r = api("/api/terminal/fenetre", "POST", {"shell": ids[0]})
        note(f"vraie fenêtre {ids[0]} ouverte", r.get("ok") is True, r)

    if a.sortie:
        Path(a.sortie).write_text(json.dumps(RES, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--fenetre", action="store_true")
    ap.add_argument("--sortie")
    main(ap.parse_args())
    ko = [r for r in RES if not r["ok"]]
    print(f"\n{len(RES) - len(ko)}/{len(RES)} réussis")
    sys.exit(1 if ko or not RES else 0)
