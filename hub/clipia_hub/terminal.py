"""Fenêtre de commande de Clipia : la personne tape elle-même ses commandes.

- Windows : Invite de commandes (cmd), Windows PowerShell, PowerShell 7 (pwsh) si présent,
  Git Bash et WSL si présents.
- Linux / macOS : le shell de la personne ($SHELL), bash, zsh, sh, fish, pwsh s'ils sont là.

Deux façons :
1. une session dans Clipia (l'app affiche la sortie et envoie ce qui est tapé) ;
2. une vraie fenêtre de commande ouverte sur l'ordinateur.

Ici c'est la personne qui tape : pas de confirmation. Les commandes lancées par un AGENT,
elles, passent par controle.py (toujours confirmées). Refusé en mode --reseau.
"""
from __future__ import annotations

import os
import platform
import shutil
import signal
import subprocess
import threading
import time
import uuid
from pathlib import Path

SYSTEME = platform.system()
MAX_SESSIONS = 6
MAX_SORTIE = 1_000_000          # caractères gardés par session (le début est coupé au-delà)
INACTIVITE = 3600               # une session sans lecture pendant 1 h est fermée


def _cherche(*noms):
    for n in noms:
        p = shutil.which(n)
        if p:
            return p
    return None


def shells() -> list[dict]:
    """Fenêtres de commande disponibles sur cet ordinateur (seulement celles qui existent)."""
    out = []
    if SYSTEME == "Windows":
        cmd = os.environ.get("COMSPEC") or _cherche("cmd.exe", "cmd")
        if cmd:
            out.append({"id": "cmd", "nom": "Invite de commandes (CMD)", "chemin": cmd})
        ps = _cherche("powershell.exe", "powershell")
        if ps:
            out.append({"id": "powershell", "nom": "Windows PowerShell", "chemin": ps})
        pw = _cherche("pwsh.exe", "pwsh")
        if pw:
            out.append({"id": "pwsh", "nom": "PowerShell 7", "chemin": pw})
        gb = None
        for base in (os.environ.get("ProgramFiles"), os.environ.get("ProgramFiles(x86)"), os.environ.get("LOCALAPPDATA")):
            if base:
                for sous in ("Git/bin/bash.exe", "Programs/Git/bin/bash.exe"):
                    if (Path(base) / sous).is_file():
                        gb = str(Path(base) / sous)
                        break
            if gb:
                break
        if gb:
            out.append({"id": "gitbash", "nom": "Git Bash", "chemin": gb})
        wsl = _cherche("wsl.exe")
        if wsl and _wsl_a_une_distribution(wsl):
            out.append({"id": "wsl", "nom": "WSL (Linux dans Windows)", "chemin": wsl})
    else:
        vus = set()
        perso = os.environ.get("SHELL")
        for nom in ([Path(perso).name] if perso else []) + ["bash", "zsh", "fish", "sh", "pwsh"]:
            p = shutil.which(nom)
            if p and nom not in vus:
                vus.add(nom)
                libelle = {"pwsh": "PowerShell 7", "sh": "sh (shell POSIX)"}.get(nom, nom)
                out.append({"id": nom, "nom": libelle + (" — ton shell" if perso and Path(perso).name == nom else ""), "chemin": p})
    return out


def _wsl_a_une_distribution(wsl: str) -> bool:
    try:
        r = subprocess.run([wsl, "-l", "-q"], capture_output=True, timeout=10, creationflags=0x08000000)
        return r.returncode == 0 and bool(r.stdout.replace(b"\x00", b"").strip())
    except Exception:  # noqa: BLE001
        return False


def _shell(id_: str) -> dict:
    for s in shells():
        if s["id"] == id_:
            return s
    raise ValueError(f"Fenêtre de commande inconnue ou absente de cet ordinateur : {id_}")


def _commande(s: dict) -> tuple[list[str], str | None]:
    """Ligne de commande pour une session SANS vraie console (entrée/sortie par tuyaux),
    et texte envoyé au démarrage."""
    i, c = s["id"], s["chemin"]
    if i == "cmd":
        # /Q : n'écho pas les commandes ; chcp 65001 : sortie en UTF-8
        return [c, "/Q", "/K", "chcp 65001 >NUL"], None
    if i in ("powershell", "pwsh"):
        # lit les commandes une par une sur l'entrée standard
        init = "[Console]::OutputEncoding=[Text.Encoding]::UTF8; $OutputEncoding=[Text.Encoding]::UTF8; $ProgressPreference='SilentlyContinue'\n"
        return [c, "-NoLogo", "-NoProfile", "-NoExit", "-Command", "-"], init
    if i == "wsl":
        return [c], None
    # bash, zsh, sh, fish, git bash : lecture de l'entrée standard
    return [c], None


class Session:
    def __init__(self, s: dict, dossier: str | None):
        self.id = uuid.uuid4().hex[:12]
        self.shell = s
        self.dossier = dossier if dossier and Path(dossier).is_dir() else str(Path.home())
        args, init = _commande(s)
        env = dict(os.environ, TERM="dumb", PYTHONIOENCODING="utf-8", PYTHONUNBUFFERED="1")
        opts = {}
        if SYSTEME == "Windows":
            opts["creationflags"] = 0x08000000 | 0x00000200  # sans fenêtre + nouveau groupe (Ctrl+Pause)
        else:
            opts["start_new_session"] = True
            # Ctrl+C doit marcher même si le hub a été lancé en arrière-plan (SIGINT ignoré hérité)
            opts["preexec_fn"] = lambda: signal.signal(signal.SIGINT, signal.SIG_DFL)
        self.proc = subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                     cwd=self.dossier, env=env, bufsize=0, **opts)
        self.texte = ""
        self.coupe = 0                # nombre de caractères retirés au début
        self.verrou = threading.Lock()
        self.vu = time.time()
        self.debut = time.time()
        threading.Thread(target=self._lire, daemon=True).start()
        if init:
            self.ecrire(init, ajouter_ligne=False)

    def _lire(self):
        dec = __import__("codecs").getincrementaldecoder("utf-8")(errors="replace")
        while True:
            b = self.proc.stdout.read1(65536) if hasattr(self.proc.stdout, "read1") else self.proc.stdout.read(4096)
            if not b:
                break
            self._ajouter(dec.decode(b))
        self._ajouter(dec.decode(b"", final=True))
        self._ajouter(f"\n[fenêtre fermée, code {self.proc.wait()}]\n")

    def _ajouter(self, t: str):
        if not t:
            return
        t = t.replace("\r\n", "\n")
        with self.verrou:
            self.texte += t
            if len(self.texte) > MAX_SORTIE:
                n = len(self.texte) - MAX_SORTIE
                self.texte = self.texte[n:]
                self.coupe += n

    def ecrire(self, texte: str, ajouter_ligne: bool = True) -> dict:
        if self.proc.poll() is not None:
            raise RuntimeError("Cette fenêtre de commande est fermée.")
        if ajouter_ligne and not texte.endswith("\n"):
            texte += "\n"
        if SYSTEME == "Windows":
            texte = texte.replace("\r\n", "\n").replace("\n", "\r\n")
        self.proc.stdin.write(texte.encode("utf-8"))
        self.proc.stdin.flush()
        return {"ok": True}

    def lire(self, depuis: int = 0) -> dict:
        self.vu = time.time()
        with self.verrou:
            fin = self.coupe + len(self.texte)
            d = max(depuis, self.coupe)
            return {"id": self.id, "texte": self.texte[d - self.coupe:], "depuis": d, "fin": fin,
                    "coupe": depuis < self.coupe, "ouverte": self.proc.poll() is None}

    def interrompre(self) -> dict:
        """Ctrl+C : arrête la commande en cours. Linux/macOS : signal aux commandes lancées par le shell.
        Windows : Ctrl+Pause au groupe de la console."""
        if self.proc.poll() is not None:
            return {"ok": False, "ouverte": False}
        try:
            if SYSTEME == "Windows":
                self.proc.send_signal(signal.CTRL_BREAK_EVENT)
            elif shutil.which("pkill"):
                # Ctrl+C aux commandes lancées par le shell, le shell lui-même reste ouvert
                subprocess.run(["pkill", "-INT", "-P", str(self.proc.pid)], capture_output=True, timeout=10)
            else:
                os.killpg(self.proc.pid, signal.SIGINT)
        except Exception as e:  # noqa: BLE001
            return {"ok": False, "erreur": str(e)}
        time.sleep(0.5)
        return {"ok": True, "ouverte": self.proc.poll() is None}

    def fermer(self) -> dict:
        if self.proc.poll() is None:
            try:
                if SYSTEME == "Windows":
                    subprocess.run(["taskkill", "/T", "/F", "/PID", str(self.proc.pid)], capture_output=True,
                                   timeout=15, creationflags=0x08000000)
                else:
                    os.killpg(self.proc.pid, signal.SIGKILL)
            except Exception:  # noqa: BLE001
                self.proc.kill()
        return {"ok": True}

    def vers_dict(self) -> dict:
        return {"id": self.id, "shell": self.shell["id"], "nom": self.shell["nom"], "dossier": self.dossier,
                "ouverte": self.proc.poll() is None, "depuis_s": int(time.time() - self.debut)}


class Terminaux:
    def __init__(self):
        self.sessions: dict[str, Session] = {}
        self.verrou = threading.Lock()

    def _menage(self):
        maintenant = time.time()
        for i, s in list(self.sessions.items()):
            if maintenant - s.vu > INACTIVITE or (s.proc.poll() is not None and maintenant - s.vu > 60):
                s.fermer()
                del self.sessions[i]

    def ouvrir(self, shell: str, dossier: str | None = None) -> dict:
        with self.verrou:
            self._menage()
            if sum(1 for s in self.sessions.values() if s.proc.poll() is None) >= MAX_SESSIONS:
                raise RuntimeError(f"Trop de fenêtres de commande ouvertes (maximum {MAX_SESSIONS}). Ferme-en une.")
            s = Session(_shell(shell), dossier)
            self.sessions[s.id] = s
            return s.vers_dict()

    def get(self, id_: str) -> Session:
        s = self.sessions.get(id_)
        if not s:
            raise KeyError("Fenêtre de commande inconnue (fermée ou hub redémarré).")
        return s

    def liste(self) -> list[dict]:
        with self.verrou:
            self._menage()
            return [s.vers_dict() for s in self.sessions.values()]

    def fermer(self, id_: str) -> dict:
        with self.verrou:
            s = self.sessions.pop(id_, None)
        return s.fermer() if s else {"ok": True}

    def tout_fermer(self):
        for i in list(self.sessions):
            self.fermer(i)


def ouvrir_fenetre(shell: str) -> dict:
    """Ouvre une VRAIE fenêtre de commande sur le bureau de l'ordinateur."""
    s = _shell(shell)
    i, c = s["id"], s["chemin"]
    if SYSTEME == "Windows":
        nouvelle_console = 0x00000010
        args = {"cmd": [c, "/K", "title Clipia — CMD"], "powershell": [c, "-NoLogo", "-NoExit"],
                "pwsh": [c, "-NoLogo", "-NoExit"], "gitbash": [c, "--login", "-i"], "wsl": [c]}[i]
        subprocess.Popen(args, creationflags=nouvelle_console, cwd=str(Path.home()))
        return {"ok": True, "shell": i}
    if SYSTEME == "Darwin":
        # Terminal.app ouvre le shell de la personne ; pour un autre shell on le lance dedans
        script = f'tell application "Terminal" to do script "exec {c}"' if os.environ.get("SHELL", "").split("/")[-1] != i \
            else 'tell application "Terminal" to do script ""'
        subprocess.run(["osascript", "-e", script, "-e", 'tell application "Terminal" to activate'],
                       capture_output=True, timeout=20, check=True)
        return {"ok": True, "shell": i}
    for t, opt in (("gnome-terminal", "--"), ("konsole", "-e"), ("xfce4-terminal", "-x"), ("xterm", "-e")):
        if shutil.which(t):
            subprocess.Popen([t, opt, c], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                             start_new_session=True, cwd=str(Path.home()))
            return {"ok": True, "shell": i, "terminal": t}
    raise RuntimeError("Aucune application de terminal trouvée (gnome-terminal, konsole, xfce4-terminal ou xterm).")
