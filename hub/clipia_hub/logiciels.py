"""Logiciels libres de création : catalogue, détection, installation cochable, lancement.

Installation par le gestionnaire officiel de chaque système (jamais de script téléchargé) :
- Windows : winget (fourni avec Windows 10/11, « Programme d'installation d'application ») ;
- Linux : Flatpak + Flathub (installation dans le compte de la personne, --user) ;
- macOS : Homebrew (casks).
Exception : un logiciel absent de Flathub mais qui publie son propre paquet Flatpak signé sur ses versions
GitHub (« flatpak_github », ex. ArtCraft) est téléchargé depuis là, empreinte SHA-256 vérifiée, puis installé
par Flatpak (--user --bundle), ses dépendances venant de Flathub.
"""
from __future__ import annotations

import json
import os
import platform
import shutil
import subprocess
import tempfile
from pathlib import Path

SYSTEME = platform.system()
_NOFEN = {"creationflags": 0x08000000} if SYSTEME == "Windows" else {}


def catalogue() -> dict:
    return json.loads(Path(__file__).with_name("logiciels.json").read_text(encoding="utf-8"))


def par_id(id_: str) -> dict:
    for l in catalogue()["ordinateur"]:
        if l["id"] == id_:
            return l
    raise KeyError(f"Logiciel inconnu : {id_}")


def _run(args: list[str], delai: float = 60) -> subprocess.CompletedProcess:
    return subprocess.run(args, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=delai, **_NOFEN)


# ─── gestionnaire de paquets du système ─────────────────────────────────────

def gestionnaire() -> dict:
    if SYSTEME == "Windows":
        exe = shutil.which("winget") or str(Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "WindowsApps" / "winget.exe")
        if Path(exe).exists():
            return {"nom": "winget", "exe": exe, "pret": True}
        return {"nom": "winget", "pret": False,
                "aide": "Installe « Programme d'installation d'application » (App Installer) depuis le Microsoft Store, puis relance Clipia AI Hub.",
                "lien": "https://apps.microsoft.com/detail/9nblggh4nns1"}
    if SYSTEME == "Darwin":
        for exe in (shutil.which("brew"), "/opt/homebrew/bin/brew", "/usr/local/bin/brew"):
            if exe and Path(exe).exists():
                return {"nom": "brew", "exe": exe, "pret": True}
        return {"nom": "brew", "pret": False, "lien": "https://brew.sh",
                "aide": "Installe Homebrew (gratuit) depuis brew.sh, puis relance Clipia AI Hub. Clipia ne lance pas ce script à ta place."}
    exe = shutil.which("flatpak")
    if not exe:
        return {"nom": "flatpak", "pret": False, "lien": "https://flathub.org/setup",
                "aide": "Installe Flatpak avec ta distribution (ex. sudo apt install flatpak), puis ajoute Flathub (voir le lien)."}
    r = _run([exe, "remotes", "--columns=name"])
    if "flathub" not in r.stdout:
        return {"nom": "flatpak", "exe": exe, "pret": False, "lien": "https://flathub.org/setup",
                "aide": "Ajoute Flathub : flatpak remote-add --user --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo"}
    return {"nom": "flatpak", "exe": exe, "pret": True}


def _ident(l: dict) -> str | None:
    """Identifiant du logiciel pour ce système, ou None s'il n'y existe pas (ex. darktable n'a plus de cask Homebrew)."""
    return {"Windows": l.get("winget"), "Darwin": l.get("brew")}.get(SYSTEME, l.get("flathub"))


def disponible(l: dict) -> bool:
    return bool(_ident(l))


def _pas_ici(l: dict) -> str:
    sys_ = {"Windows": "Windows", "Darwin": "macOS"}.get(SYSTEME, "Linux")
    return f"{l['nom']} n'est pas disponible sur {sys_} (aucune source officielle libre pour ce système)."


def _bundle_linux(l: dict) -> bool:
    return SYSTEME not in ("Windows", "Darwin") and bool(l.get("flatpak_github"))


def _source(l: dict, g: dict) -> str:
    if _bundle_linux(l):
        return f"GitHub {l['flatpak_github']['depot']} : paquet Flatpak officiel ({l['flathub']})"
    return g["nom"] + " : " + _ident(l)


def _fichier_bundle(l: dict) -> dict:
    """Paquet Flatpak de la dernière version GitHub pour ce processeur (avec son empreinte)."""
    from . import sources
    arch = {"amd64": "x86_64", "x86_64": "x86_64", "arm64": "aarch64", "aarch64": "aarch64"}.get(platform.machine().lower())
    motif = l["flatpak_github"]["motifs"].get(arch or "")
    if not motif:
        raise RuntimeError(f"{l['nom']} n'a pas de paquet Linux pour ce processeur ({platform.machine()}).")
    v = sources.derniere_version(l["flatpak_github"]["depot"], [motif])
    f = sources.choisir(v["fichiers"], [motif])
    if not f:
        raise RuntimeError(f"Aucun paquet Flatpak trouvé dans les versions de {l['flatpak_github']['depot']}.")
    return {**f, "version": v["tag"]}


def _installer_bundle(l: dict, g: dict, tache=None) -> subprocess.CompletedProcess:
    from . import telecharge
    f = _fichier_bundle(l)
    if not f.get("sha256"):
        raise RuntimeError("Empreinte SHA-256 absente sur GitHub : installation refusée.")
    dest = Path(tempfile.gettempdir()) / "clipia-hub" / f["nom"]
    if tache:
        tache.etape_suivante(f"Téléchargement de {l['nom']} {f['version']} ({round((f.get('taille') or 0) / 1048576)} Mo)")
    telecharge.telecharger(f["url"], dest, f["sha256"], arret=getattr(tache, "arret", None))
    try:
        return _run([g["exe"], "install", "--user", "-y", "--noninteractive", "--bundle", str(dest)], 3600)
    finally:
        dest.unlink(missing_ok=True)


def installes() -> set[str]:
    """Identifiants du catalogue déjà installés sur cette machine."""
    g = gestionnaire()
    cat = catalogue()["ordinateur"]
    out: set[str] = set()
    try:
        if SYSTEME == "Windows" and g["pret"]:
            r = _run([g["exe"], "list", "--accept-source-agreements", "--disable-interactivity"], 180)
            txt = r.stdout.lower()
            out = {l["id"] for l in cat if l.get("winget") and l["winget"].lower() in txt}
        elif SYSTEME == "Darwin":
            for l in cat:
                if l.get("mac_app") and any(Path(d, l["mac_app"] + ".app").exists() for d in ("/Applications", str(Path.home() / "Applications"))):
                    out.add(l["id"])
        elif g.get("exe"):
            r = _run([g["exe"], "list", "--app", "--columns=application"])
            ids = set(r.stdout.split())
            out = {l["id"] for l in cat if l.get("flathub") and l["flathub"] in ids}
    except (OSError, subprocess.SubprocessError):
        pass
    return out


def liste() -> dict:
    cat = catalogue()
    ins = installes()
    g = gestionnaire()
    for l in cat["ordinateur"]:
        l["installe"] = l["id"] in ins
        l["identifiant"] = _ident(l)
        l["disponible"] = disponible(l)
    return {"gestionnaire": g, "categories": cat["categories"], "logiciels": cat["ordinateur"], "android": cat["android"]}


def commande_installation(l: dict, g: dict) -> list[str]:
    if g["nom"] == "winget":
        return [g["exe"], "install", "--id", l["winget"], "-e", "--silent", "--accept-package-agreements",
                "--accept-source-agreements", "--disable-interactivity"]
    if g["nom"] == "brew":
        return [g["exe"], "install", "--cask", l["brew"]]
    return [g["exe"], "install", "--user", "-y", "--noninteractive", "flathub", l["flathub"]]


def commande_desinstallation(l: dict, g: dict) -> list[str]:
    if g["nom"] == "winget":
        return [g["exe"], "uninstall", "--id", l["winget"], "-e", "--silent", "--disable-interactivity"]
    if g["nom"] == "brew":
        return [g["exe"], "uninstall", "--cask", l["brew"]]
    return [g["exe"], "uninstall", "--user", "-y", "--noninteractive", l["flathub"]]


def plan(ids: list[str]) -> dict:
    g = gestionnaire()
    tous = [par_id(i) for i in ids]
    choisis = [l for l in tous if disponible(l)]
    return {"gestionnaire": g, "possible": g["pret"] and bool(choisis),
            "indisponibles": [{"id": l["id"], "nom": l["nom"], "raison": _pas_ici(l)} for l in tous if not disponible(l)],
            "logiciels": [{"id": l["id"], "nom": l["nom"], "licence": l["licence"], "source": _source(l, g),
                           "commande": None if (not g["pret"] or _bundle_linux(l)) else " ".join(commande_installation(l, g)[1:])}
                          for l in choisis],
            "confirmation_requise": True,
            "risque": "Installe des logiciels libres depuis la source officielle du système. Windows peut demander l'autorisation administrateur pour certains."}


def installer(ids: list[str], tache) -> dict:
    g = gestionnaire()
    if not g["pret"]:
        raise RuntimeError(g["aide"])
    res = {}
    absents = [i for i in ids if not disponible(par_id(i))]
    if absents:  # pas d'échec : ils sont seulement laissés de côté, la personne l'a vu dans le plan
        tache.etape_suivante("Pas disponibles ici, ignorés : " + ", ".join(par_id(i)["nom"] for i in absents))
    ids = [i for i in ids if i not in absents]
    if not ids:
        raise RuntimeError("Aucun des logiciels cochés n'est disponible sur ce système.")
    for n, i in enumerate(ids, 1):
        if tache.arret.is_set():
            break
        l = par_id(i)
        tache.etape_suivante(f"Installation {n}/{len(ids)} : {l['nom']} ({g['nom']})")
        tache.maj({"pourcent": round((n - 1) * 100 / len(ids), 1)})
        try:
            r = _installer_bundle(l, g, tache) if _bundle_linux(l) else _run(commande_installation(l, g), 3600)
            ok = r.returncode == 0 or "already installed" in (r.stdout + r.stderr).lower() or "déjà installé" in r.stdout.lower()
            res[i] = {"ok": ok, "code": r.returncode, "detail": (r.stdout + r.stderr)[-500:]}
        except subprocess.TimeoutExpired:
            res[i] = {"ok": False, "detail": "Trop long (plus d'une heure)."}
        except Exception as e:  # noqa: BLE001 — téléchargement, empreinte, version introuvable
            res[i] = {"ok": False, "detail": f"{type(e).__name__}: {e}"}
    tache.maj({"pourcent": 100.0})
    tache.etape_suivante(f"Terminé : {sum(1 for x in res.values() if x['ok'])}/{len(ids)} installés")
    if not all(x["ok"] for x in res.values()):
        echecs = ", ".join(k for k, v in res.items() if not v["ok"])
        raise RuntimeError(f"Échec pour : {echecs}. Détail : " + json.dumps(res, ensure_ascii=False)[:800])
    return res


def desinstaller(id_: str) -> dict:
    g = gestionnaire()
    if not disponible(par_id(id_)):
        return {"ok": False, "detail": _pas_ici(par_id(id_))}
    r = _run(commande_desinstallation(par_id(id_), g), 1800)
    return {"ok": r.returncode == 0, "detail": (r.stdout + r.stderr)[-500:]}


# ─── lancement ───────────────────────────────────────────────────────────────

def _raccourci_windows(nom: str) -> Path | None:
    dossiers = [Path(os.environ.get("ProgramData", r"C:\ProgramData")) / "Microsoft/Windows/Start Menu/Programs",
                Path(os.environ.get("APPDATA", "")) / "Microsoft/Windows/Start Menu/Programs"]
    cle = nom.lower()
    trouves = [p for d in dossiers if d.exists() for p in d.rglob("*.lnk") if cle in p.stem.lower()
               and not any(m in p.stem.lower() for m in ("uninstall", "désinstaller", "desinstaller"))]
    return sorted(trouves, key=lambda p: len(p.stem))[0] if trouves else None


def commande_lancement(id_: str, fichier: str | None = None) -> list[str]:
    l = par_id(id_)
    if not disponible(l):
        raise RuntimeError(_pas_ici(l))
    f = [fichier] if fichier else []
    if SYSTEME == "Windows":
        lnk = _raccourci_windows(l["nom"].split()[0])
        if not lnk:
            raise RuntimeError(f"{l['nom']} n'est pas installé (aucun raccourci dans le menu Démarrer).")
        return ["cmd", "/c", "start", "", str(lnk)] + f
    if SYSTEME == "Darwin":
        return ["open", "-a", l["mac_app"]] + f
    return ["flatpak", "run", l["flathub"]] + f


def lancer(id_: str, fichier: str | None = None) -> dict:
    cmd = commande_lancement(id_, fichier)
    subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, stdin=subprocess.DEVNULL,
                     start_new_session=SYSTEME != "Windows", **_NOFEN)
    return {"ok": True, "logiciel": id_, "commande": cmd[0]}
