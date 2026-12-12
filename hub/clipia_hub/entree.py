"""Gestes sur l'ordinateur : capture d'écran, clavier, souris, ouvrir un terminal.

Windows : API Win32 (ctypes) et PowerShell, rien à installer.
macOS   : screencapture et osascript (Réglages > Confidentialité : autoriser « Accessibilité »
          et « Enregistrement de l'écran » pour Clipia AI Hub) ; clic : cliclick si présent.
Linux   : xdotool (X11) ou ydotool (Wayland) ; capture : grim, gnome-screenshot, import ou scrot.
"""
from __future__ import annotations

import ctypes
import os
import platform
import shutil
import subprocess
import time
from pathlib import Path

from . import chemins

SYSTEME = platform.system()
_NOFEN = {"creationflags": 0x08000000} if SYSTEME == "Windows" else {}


class GesteImpossible(Exception):
    pass


def _run(args, delai=30):
    r = subprocess.run(args, capture_output=True, text=True, timeout=delai, **_NOFEN)
    if r.returncode != 0:
        raise GesteImpossible(f"{args[0]} : {(r.stderr or r.stdout).strip()[:300]}")
    return r.stdout


# ─── capture d'écran ────────────────────────────────────────────────────────

_PS_CAPTURE = r"""
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$b = [System.Windows.Forms.SystemInformation]::VirtualScreen
$img = New-Object System.Drawing.Bitmap $b.Width, $b.Height
$g = [System.Drawing.Graphics]::FromImage($img)
$g.CopyFromScreen($b.Left, $b.Top, 0, 0, $img.Size)
$img.Save('{chemin}', [System.Drawing.Imaging.ImageFormat]::Png)
"$($b.Width)x$($b.Height)"
"""


def capture() -> dict:
    p = chemins.sous_dossier("captures") / time.strftime("ecran-%Y%m%d-%H%M%S.png")
    if SYSTEME == "Windows":
        ps = shutil.which("powershell") or shutil.which("pwsh")
        _run([ps, "-NoProfile", "-NonInteractive", "-Command", _PS_CAPTURE.replace("{chemin}", str(p))], 60)
    elif SYSTEME == "Darwin":
        _run(["screencapture", "-x", str(p)])
    else:
        for cmd in (["grim", str(p)], ["gnome-screenshot", "-f", str(p)], ["import", "-window", "root", str(p)], ["scrot", str(p)]):
            if shutil.which(cmd[0]):
                try:
                    _run(cmd)
                    break
                except GesteImpossible:
                    continue
        else:
            raise GesteImpossible("Aucun outil de capture (installe grim, gnome-screenshot, imagemagick ou scrot).")
    if not p.exists() or p.stat().st_size < 100:
        raise GesteImpossible("La capture est vide (sous macOS : autoriser « Enregistrement de l'écran »).")
    tete = p.read_bytes()[:24]
    if tete[:8] != b"\x89PNG\r\n\x1a\n":
        raise GesteImpossible("La capture n'est pas une image PNG valide.")
    largeur, hauteur = int.from_bytes(tete[16:20], "big"), int.from_bytes(tete[20:24], "big")
    return {"fichier": str(p), "octets": p.stat().st_size, "largeur": largeur, "hauteur": hauteur}


# ─── Windows : clavier et souris par SendInput ──────────────────────────────

if SYSTEME == "Windows":
    from ctypes import wintypes

    class _KI(ctypes.Structure):
        _fields_ = [("wVk", wintypes.WORD), ("wScan", wintypes.WORD), ("dwFlags", wintypes.DWORD),
                    ("time", wintypes.DWORD), ("dwExtraInfo", ctypes.c_size_t)]

    class _MI(ctypes.Structure):
        _fields_ = [("dx", wintypes.LONG), ("dy", wintypes.LONG), ("mouseData", wintypes.DWORD),
                    ("dwFlags", wintypes.DWORD), ("time", wintypes.DWORD), ("dwExtraInfo", ctypes.c_size_t)]

    class _U(ctypes.Union):
        _fields_ = [("ki", _KI), ("mi", _MI), ("pad", ctypes.c_byte * 32)]

    class _IN(ctypes.Structure):
        _fields_ = [("type", wintypes.DWORD), ("u", _U)]

    def _envoyer(*evts):
        arr = (_IN * len(evts))(*evts)
        n = ctypes.windll.user32.SendInput(len(evts), arr, ctypes.sizeof(_IN))
        if n != len(evts):
            raise GesteImpossible("Windows a refusé le geste (fenêtre administrateur ou écran verrouillé ?).")

    def _touche(vk=0, scan=0, flags=0):
        i = _IN(type=1)
        i.u.ki = _KI(wVk=vk, wScan=scan, dwFlags=flags, time=0, dwExtraInfo=0)
        return i

    VK = {"entree": 0x0D, "enter": 0x0D, "tab": 0x09, "echap": 0x1B, "esc": 0x1B, "retour": 0x08, "backspace": 0x08,
          "suppr": 0x2E, "delete": 0x2E, "ctrl": 0x11, "alt": 0x12, "maj": 0x10, "shift": 0x10, "win": 0x5B, "cmd": 0x5B,
          "espace": 0x20, "space": 0x20, "haut": 0x26, "bas": 0x28, "gauche": 0x25, "droite": 0x27, "debut": 0x24,
          "fin": 0x23, "pageup": 0x21, "pagedown": 0x22, **{f"f{i}": 0x6F + i for i in range(1, 13)}}


# ─── gestes communs ─────────────────────────────────────────────────────────

def ecrire(texte: str) -> dict:
    if SYSTEME == "Windows":
        ev = []
        for ch in texte:
            if ch == "\n":
                ev += [_touche(vk=0x0D), _touche(vk=0x0D, flags=2)]
                continue
            for u in ch.encode("utf-16-le").decode("utf-16-le"):
                code = ord(u)
                ev += [_touche(scan=code, flags=4), _touche(scan=code, flags=4 | 2)]  # KEYEVENTF_UNICODE (+KEYUP)
        for i in range(0, len(ev), 200):
            _envoyer(*ev[i:i + 200])
            time.sleep(0.01)
    elif SYSTEME == "Darwin":
        for i, part in enumerate(texte.split("\n")):
            if i:
                _run(["osascript", "-e", 'tell application "System Events" to key code 36'])
            if part:
                esc = part.replace("\\", "\\\\").replace('"', '\\"')
                _run(["osascript", "-e", f'tell application "System Events" to keystroke "{esc}"'])
    else:
        if shutil.which("xdotool") and os.environ.get("DISPLAY"):
            for i, part in enumerate(texte.split("\n")):
                if i:
                    _run(["xdotool", "key", "Return"])
                if part:
                    _run(["xdotool", "type", "--delay", "15", "--", part])
        elif shutil.which("ydotool"):
            _run(["ydotool", "type", "--", texte])
        else:
            raise GesteImpossible("Installe xdotool (X11) ou ydotool (Wayland) pour que Clipia puisse taper.")
    return {"ok": True, "caracteres": len(texte)}


def touches(combinaison: str) -> dict:
    """Ex. « ctrl+s », « entree », « alt+tab »."""
    parts = [p.strip().lower() for p in combinaison.replace(" ", "").split("+") if p.strip()]
    if not parts:
        raise GesteImpossible("Combinaison vide.")
    if SYSTEME == "Windows":
        vks = []
        for p in parts:
            if p in VK:
                vks.append(VK[p])
            elif len(p) == 1:
                vks.append(ord(p.upper()))
            else:
                raise GesteImpossible(f"Touche inconnue : {p}")
        _envoyer(*[_touche(vk=v) for v in vks], *[_touche(vk=v, flags=2) for v in reversed(vks)])
    elif SYSTEME == "Darwin":
        mods = {"ctrl": "control down", "alt": "option down", "maj": "shift down", "shift": "shift down", "cmd": "command down", "win": "command down"}
        codes = {"entree": 36, "enter": 36, "tab": 48, "echap": 53, "esc": 53, "retour": 51, "suppr": 117, "espace": 49,
                 "haut": 126, "bas": 125, "gauche": 123, "droite": 124}
        m = [mods[p] for p in parts[:-1] if p in mods]
        k = parts[-1]
        using = f" using {{{', '.join(m)}}}" if m else ""
        cmd = f"key code {codes[k]}{using}" if k in codes else f'keystroke "{k}"{using}'
        _run(["osascript", "-e", f'tell application "System Events" to {cmd}'])
    else:
        noms = {"entree": "Return", "enter": "Return", "echap": "Escape", "esc": "Escape", "retour": "BackSpace", "suppr": "Delete",
                "espace": "space", "haut": "Up", "bas": "Down", "gauche": "Left", "droite": "Right", "maj": "shift", "win": "super", "cmd": "super"}
        if not shutil.which("xdotool"):
            raise GesteImpossible("Installe xdotool pour les raccourcis clavier.")
        _run(["xdotool", "key", "+".join(noms.get(p, p) for p in parts)])
    return {"ok": True, "touches": combinaison}


def cliquer(x: int, y: int, bouton: str = "gauche", double: bool = False) -> dict:
    x, y = int(x), int(y)
    if SYSTEME == "Windows":
        u = ctypes.windll.user32
        u.SetCursorPos(x, y)
        bas, haut = (8, 16) if bouton == "droit" else (2, 4)
        for _ in range(2 if double else 1):
            u.mouse_event(bas, 0, 0, 0, 0)
            u.mouse_event(haut, 0, 0, 0, 0)
    elif SYSTEME == "Darwin":
        if not shutil.which("cliclick"):
            raise GesteImpossible("Pour cliquer sous macOS, installe cliclick (brew install cliclick).")
        _run(["cliclick", ("dc" if double else "rc" if bouton == "droit" else "c") + f":{x},{y}"])
    else:
        if not shutil.which("xdotool"):
            raise GesteImpossible("Installe xdotool pour les clics.")
        _run(["xdotool", "mousemove", str(x), str(y), "click", "--repeat", "2" if double else "1", "3" if bouton == "droit" else "1"])
    return {"ok": True, "x": x, "y": y}


def ouvrir_terminal() -> dict:
    if SYSTEME == "Windows":
        subprocess.Popen(["cmd.exe", "/k", "title Clipia"], creationflags=0x00000010)  # CREATE_NEW_CONSOLE
    elif SYSTEME == "Darwin":
        _run(["open", "-a", "Terminal"])
    else:
        for t in ("gnome-terminal", "konsole", "xfce4-terminal", "xterm"):
            if shutil.which(t):
                subprocess.Popen([t], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
                break
        else:
            raise GesteImpossible("Aucun terminal trouvé.")
        time.sleep(2.5)
        if shutil.which("xdotool") and os.environ.get("DISPLAY"):
            # donner le clavier à la fenêtre du terminal (marche aussi sans gestionnaire de fenêtres)
            r = subprocess.run(["xdotool", "search", "--onlyvisible", "--class", t], capture_output=True, text=True, timeout=10)
            fen = r.stdout.split()
            if fen:
                subprocess.run(["xdotool", "windowfocus", "--sync", fen[-1]], capture_output=True, timeout=10)
        return {"ok": True}
    time.sleep(2.5)
    return {"ok": True}
