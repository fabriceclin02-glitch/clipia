"""Vérifie le catalogue de logiciels (hub/clipia_hub/logiciels.json) contre les sources officielles.

  --flathub  : chaque identifiant existe sur Flathub et la licence déclarée = celle des métadonnées
  --fdroid   : chaque paquet Android existe sur F-Droid et la licence déclarée = celle de F-Droid
  --winget   : chaque identifiant existe dans winget (Windows)
  --brew     : chaque cask existe dans Homebrew (macOS)
Code de sortie 1 au moindre écart ; tout est affiché pour corriger le catalogue.
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
import urllib.request
from pathlib import Path

CAT = json.loads((Path(__file__).resolve().parent.parent / "clipia_hub" / "logiciels.json").read_text(encoding="utf-8"))
ECARTS: list[str] = []


def norm(l: str | None) -> set[str]:
    """« GPL-3.0+ » = « GPL-3.0-or-later » ; une expression « A AND B » / « A OR B » donne un ensemble."""
    if not l:
        return set()
    out = set()
    for p in re.split(r"\s+(?:AND|OR|and|or)\s+|[(),]", l):
        p = p.strip()
        if not p:
            continue
        p = re.sub(r"\+$", "-or-later", p)
        p = re.sub(r"^(L?GPL|AGPL)-?(\d\.\d)$", r"\1-\2-only", p)
        p = p.replace("GPLv3", "GPL-3.0-only").replace("GPLv2", "GPL-2.0-only")
        out.add(p.lower())
    return out


def get_json(url: str):
    req = urllib.request.Request(url, headers={"User-Agent": "ClipiaHub-verif"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read().decode("utf-8"))


def github_bundle(l: dict):
    """Logiciel hors Flathub qui publie son paquet Flatpak sur GitHub : paquet + empreinte + licence du dépôt."""
    import os
    fg = l["flatpak_github"]
    h = {"User-Agent": "ClipiaHub-verif", "Accept": "application/vnd.github+json"}
    if os.environ.get("GITHUB_TOKEN"):
        h["Authorization"] = "Bearer " + os.environ["GITHUB_TOKEN"]
    lire = lambda u: json.loads(urllib.request.urlopen(urllib.request.Request(u, headers=h), timeout=120).read().decode())
    rel = [r for r in lire(f"https://api.github.com/repos/{fg['depot']}/releases?per_page=10") if not r["draft"] and not r["prerelease"]]
    for arch, motif in fg["motifs"].items():
        a = next((x for r in rel for x in r["assets"] if re.search(motif, x["name"])), None)
        ok = bool(a and (a.get("digest") or "").startswith("sha256:"))
        print("✅" if ok else "❌", l["id"], "paquet Flatpak", arch, a and a["name"], a and a.get("digest"))
        if not ok:
            ECARTS.append(f"{l['id']} : paquet Flatpak {arch} absent ou sans empreinte sur {fg['depot']}")
    depot = lire(f"https://api.github.com/repos/{fg['depot']}")
    fichiers = {x["name"] for x in lire(f"https://api.github.com/repos/{fg['depot']}/contents")}
    lic = {depot.get("license", {}).get("spdx_id", "")} | ({"MIT"} if "LICENSE-MIT" in fichiers else set()) | ({"Apache-2.0"} if "LICENSE-APACHE" in fichiers else set())
    ok = norm(l["licence"]) <= norm(" OR ".join(x for x in lic if x and x != "NOASSERTION"))
    print("✅" if ok else "❌", l["id"], "| déclarée :", l["licence"], "| dépôt GitHub :", sorted(lic))
    if not ok:
        ECARTS.append(f"{l['id']} : licence {l['licence']} ≠ dépôt {sorted(lic)}")


def flathub():
    for l in CAT["ordinateur"]:
        if l.get("flatpak_github"):
            github_bundle(l)
            continue
        if not l.get("flathub"):  # la licence doit toujours être vérifiable sur une source officielle
            ECARTS.append(f"{l['id']} : pas d'identifiant Flathub, licence non vérifiable")
            print("❌", l["id"], "sans Flathub")
            continue
        try:
            d = get_json(f"https://flathub.org/api/v2/appstream/{l['flathub']}")
        except Exception as e:  # noqa: BLE001
            ECARTS.append(f"Flathub {l['flathub']} introuvable : {e}")
            print("❌", l["id"], l["flathub"], e)
            continue
        lic = d.get("project_license")
        ok = norm(l["licence"]) == norm(lic) or norm(l["licence"]) <= norm(lic)
        print("✅" if ok else "❌", l["id"], l["flathub"], "| déclarée :", l["licence"], "| Flathub :", lic)
        if not ok:
            ECARTS.append(f"{l['id']} : licence {l['licence']} ≠ Flathub {lic}")


def fdroid():
    idx = get_json("https://f-droid.org/repo/index-v2.json")
    paquets = idx.get("packages", {})
    for l in CAT["android"]:
        p = paquets.get(l["paquet"])
        if not p:
            ECARTS.append(f"F-Droid {l['paquet']} introuvable")
            print("❌", l["id"], l["paquet"], "absent de F-Droid")
            continue
        lic = (p.get("metadata") or {}).get("license")
        ok = norm(l["licence"]) == norm(lic)
        print("✅" if ok else "❌", l["id"], l["paquet"], "| déclarée :", l["licence"], "| F-Droid :", lic)
        if not ok:
            ECARTS.append(f"{l['id']} : licence {l['licence']} ≠ F-Droid {lic}")


def winget():
    exe = shutil.which("winget")
    if not exe:
        ECARTS.append("winget absent de cette machine")
        print("❌ winget absent")
        return
    for l in CAT["ordinateur"]:
        if not l.get("winget"):
            print("—", l["id"], "pas sur Windows (déclaré)")
            continue
        r = subprocess.run([exe, "show", "--id", l["winget"], "-e", "--accept-source-agreements", "--disable-interactivity"],
                           capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=180)
        lic = re.search(r"^\s*(?:License|Licence)\s*:\s*(.+)$", r.stdout, re.M)
        ok = r.returncode == 0 and "No package found" not in r.stdout
        print("✅" if ok else "❌", l["id"], l["winget"], "| licence winget :", lic.group(1).strip() if lic else "?")
        if not ok:
            ECARTS.append(f"winget {l['winget']} introuvable")
            s = subprocess.run([exe, "search", l["nom"], "--accept-source-agreements", "--disable-interactivity"],
                               capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=180)
            print("   recherche :", s.stdout[-1200:])


def brew():
    exe = shutil.which("brew")
    if not exe:
        ECARTS.append("brew absent")
        return
    for l in CAT["ordinateur"]:
        if not l.get("brew"):
            print("—", l["id"], "pas sur macOS (déclaré)")
            continue
        r = subprocess.run([exe, "info", "--cask", "--json=v2", l["brew"]], capture_output=True, text=True, timeout=180)
        ok = r.returncode == 0
        app, coupe = [], False
        if ok:
            try:
                c = json.loads(r.stdout)["casks"][0]
                app = [x["app"][0] for x in c.get("artifacts", []) if "app" in x and isinstance(x["app"][0], str)]
                coupe = bool(c.get("disabled"))
            except (ValueError, KeyError, IndexError, TypeError):
                pass
        bon_nom = (l["mac_app"] + ".app") in app
        print("✅" if ok and bon_nom and not coupe else "❌", l["id"], l["brew"], "| app :", app, "| déclarée :", l["mac_app"], "| désactivé" if coupe else "")
        if not ok:
            ECARTS.append(f"brew cask {l['brew']} introuvable")
        elif coupe:
            ECARTS.append(f"brew cask {l['brew']} désactivé par Homebrew")
        elif not bon_nom:
            ECARTS.append(f"{l['id']} : application macOS {l['mac_app']}.app absente du cask ({app})")


if __name__ == "__main__":
    for a in sys.argv[1:]:
        {"--flathub": flathub, "--fdroid": fdroid, "--winget": winget, "--brew": brew}[a]()
    print("\nÉcarts :", ECARTS or "aucun")
    sys.exit(1 if ECARTS else 0)
