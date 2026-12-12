# -*- coding: utf-8 -*-
"""Outils Windows : PowerShell sans fenetre, registre, dossiers connus."""
import json, os, subprocess, tempfile, threading, ctypes, sys

IS_WIN = os.name == "nt"
CREATE_NO_WINDOW = 0x08000000
DERNIERE_ERREUR = ""
MES_PIDS = set()          # processus lances par Scan Clipia Wars (exclus de la surveillance)
_verrou = threading.Lock()

ENTETE = ("$ErrorActionPreference='SilentlyContinue';$ProgressPreference='SilentlyContinue';"
          "[Console]::OutputEncoding=[Text.Encoding]::UTF8;")


def _startupinfo():
    si = subprocess.STARTUPINFO()
    si.dwFlags |= subprocess.STARTF_USESHOWWINDOW
    si.wShowWindow = 0  # SW_HIDE
    return si


def lancer_cache(args, timeout=600, entree=None, env=None):
    """Lance une commande SANS fenetre (aucune console qui clignote). Renvoie (code, sortie, erreur)."""
    kw = {}
    if IS_WIN:
        kw = {"creationflags": CREATE_NO_WINDOW, "startupinfo": _startupinfo()}
    p = subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                         env=env, **kw)
    with _verrou:
        MES_PIDS.add(p.pid)
    try:
        out, err = p.communicate(input=entree, timeout=timeout)
    except subprocess.TimeoutExpired:
        p.kill()
        out, err = p.communicate()
        return -1, out.decode("utf-8", "replace"), "délai dépassé"
    return p.returncode, out.decode("utf-8", "replace"), err.decode("utf-8", "replace")


def ps(script, donnees=None, timeout=600, brut=False, env_sup=None):
    """Execute un script PowerShell 5.1 cache. donnees -> fichier JSON lu via $env:SCW_IN.
    Renvoie l'objet JSON decode (ou le texte si brut=True), None en cas d'echec."""
    if not IS_WIN:
        return None
    env = dict(os.environ)
    tmp = None
    if donnees is not None:
        fd, tmp = tempfile.mkstemp(suffix=".json", prefix="scw_")
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(donnees, f, ensure_ascii=False)
        env["SCW_IN"] = tmp
    if env_sup:
        env.update({k: str(v) for k, v in env_sup.items()})
    # si PowerShell 7 est installe, son PSModulePath casse des modules de PowerShell 5.1 (signatures, Defender…)
    # (sous Windows, Python met les noms de variables en MAJUSCULES : on retire toutes les variantes)
    for k in [k for k in env if k.upper() == "PSMODULEPATH"]:
        del env[k]
    sr = os.environ.get("SystemRoot", r"C:\Windows")
    env["PSModulePath"] = ";".join([
        os.path.join(os.environ.get("USERPROFILE", ""), r"Documents\WindowsPowerShell\Modules"),
        os.path.join(os.environ.get("ProgramFiles", r"C:\Program Files"), r"WindowsPowerShell\Modules"),
        os.path.join(sr, r"system32\WindowsPowerShell\v1.0\Modules")])
    exe = os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), r"System32\WindowsPowerShell\v1.0\powershell.exe")
    # script dans un fichier .ps1 (UTF-8 avec BOM pour PowerShell 5.1) : l'entree standard casse les scripts sur plusieurs lignes
    fd, fps = tempfile.mkstemp(suffix=".ps1", prefix="scw_")
    with os.fdopen(fd, "w", encoding="utf-8-sig") as f:
        f.write(ENTETE + "\n" + script)
    try:
        code, out, err = lancer_cache([exe, "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass",
                                       "-File", fps], timeout=timeout, env=env)
    finally:
        for t in (tmp, fps):
            if t:
                try:
                    os.remove(t)
                except OSError:
                    pass
    global DERNIERE_ERREUR
    DERNIERE_ERREUR = (err or "").strip()[-600:]
    out = out.strip().lstrip("\ufeff")
    if brut:
        return out
    if not out:
        return None
    try:
        return json.loads(out)
    except ValueError:
        # garder la derniere ligne JSON
        for ligne in reversed(out.splitlines()):
            ligne = ligne.strip()
            if ligne[:1] in "[{":
                try:
                    return json.loads(ligne)
                except ValueError:
                    pass
        return None


def liste(x):
    if x is None:
        return []
    return x if isinstance(x, list) else [x]


def est_admin():
    if not IS_WIN:
        return False
    try:
        return bool(ctypes.windll.shell32.IsUserAnAdmin())
    except Exception:
        return False


def dossier_connu(csidl):
    if not IS_WIN:
        return ""
    buf = ctypes.create_unicode_buffer(520)
    if ctypes.windll.shell32.SHGetFolderPathW(None, csidl, None, 0, buf) == 0:
        return buf.value
    return ""


def dossiers_perso():
    if not IS_WIN:
        return ["/home/demo/Documents", "/home/demo/Images", "/home/demo/Bureau"]
    ds = [dossier_connu(c) for c in (0x10, 0x05, 0x27, 0x0e, 0x0d)]  # Bureau, Documents, Images, Videos, Musique
    prof = os.environ.get("USERPROFILE", "")
    if prof:
        ds.append(os.path.join(prof, "Downloads"))
    if os.environ.get("OneDrive"):
        ds.append(os.environ["OneDrive"])
    return [d for d in ds if d]


def bureau():
    if IS_WIN:
        return dossier_connu(0x10) or os.path.join(os.environ.get("USERPROFILE", "."), "Desktop")
    return os.path.expanduser("~")


def dossier_donnees():
    base = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~/.local/share")
    d = os.path.join(base, "ScanClipiaWars")
    os.makedirs(d, exist_ok=True)
    return d


def exe_de_commande(cmd):
    """Extrait le chemin de l'executable d'une ligne de commande Windows."""
    if not cmd:
        return ""
    c = os.path.expandvars(cmd.strip())
    if c.startswith('"'):
        fin = c.find('"', 1)
        return c[1:fin] if fin > 0 else c[1:]
    bas = c.lower()
    for ext in (".exe", ".com", ".bat", ".cmd", ".vbs", ".ps1", ".lnk", ".js"):
        i = bas.find(ext + " ")
        if i < 0 and bas.endswith(ext):
            i = len(bas) - len(ext)
        if i >= 0:
            return c[:i + len(ext)]
    return c.split(" ")[0]


def chemin_complet(exe):
    """Complete un nom nu (cmd.exe) avec System32 si besoin."""
    if not exe or not IS_WIN:
        return exe
    if os.path.isabs(exe):
        return exe
    sysdir = os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), "System32")
    for d in (sysdir, os.environ.get("SystemRoot", r"C:\Windows")):
        p = os.path.join(d, exe if exe.lower().endswith(".exe") else exe + ".exe")
        if os.path.exists(p):
            return p
    return exe


def args_windows(cmd):
    """Decoupe une ligne de commande comme Windows (CommandLineToArgvW)."""
    if not IS_WIN:
        import shlex
        return shlex.split(cmd)
    from ctypes import wintypes
    f = ctypes.windll.shell32.CommandLineToArgvW
    f.argtypes = [wintypes.LPCWSTR, ctypes.POINTER(ctypes.c_int)]
    f.restype = ctypes.POINTER(wintypes.LPWSTR)
    n = ctypes.c_int()
    r = f(cmd, ctypes.byref(n))
    a = [r[i] for i in range(n.value)]
    ctypes.windll.kernel32.LocalFree(r)
    return a


SCRIPT_SIGNATURES = r"""
$l = @(Get-Content -Raw -Encoding UTF8 $env:SCW_IN | ConvertFrom-Json | ForEach-Object { $_ })  # PS 5.1 : deplie le tableau
$r = @{}
foreach($f in $l){
  $o = @{statut='Absent'; signataire=''; editeur=''; description=''}
  if(Test-Path -LiteralPath $f -PathType Leaf){
    try {
      $s = Get-AuthenticodeSignature -LiteralPath $f -ErrorAction Stop
      $o.statut = [string]$s.Status; if($s.SignerCertificate){ $o.signataire = [string]$s.SignerCertificate.GetNameInfo('SimpleName',$false) }
    } catch { $o.statut = 'Erreur'; $o.erreur = [string]$_.Exception.Message }
    $v = (Get-Item -LiteralPath $f).VersionInfo
    if($v){ $o.editeur = [string]$v.CompanyName; $o.description = [string]$v.FileDescription }
  }
  $r[$f] = $o
}
$r | ConvertTo-Json -Compress -Depth 3
"""


def signatures(chemins):
    chemins = sorted({c for c in chemins if c})
    if not chemins or not IS_WIN:
        return {}
    res = {}
    for i in range(0, len(chemins), 150):
        r = ps(SCRIPT_SIGNATURES, chemins[i:i + 150], timeout=300) or {}
        res.update({k.lower(): v for k, v in r.items()})
    return res
