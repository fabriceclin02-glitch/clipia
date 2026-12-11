# -*- coding: utf-8 -*-
"""Categories de nettoyage : mesure (lecture seule) et nettoyage (seulement sur ordre)."""
import fnmatch, glob, os, time
from winutil import IS_WIN, ps, lancer_cache


def _env(n, d=""):
    return os.environ.get(n, d)


def _dossiers(cat):
    win, loc, prog = _env("SystemRoot", r"C:\Windows"), _env("LOCALAPPDATA"), _env("ProgramData", r"C:\ProgramData")
    sd = _env("SystemDrive", "C:") + "\\"
    if cat == "temp_utilisateur":
        return [_env("TEMP")]
    if cat == "temp_windows":
        return [os.path.join(win, "Temp")]
    if cat == "corbeille":
        return [os.path.join(sd, "$Recycle.Bin")]
    if cat == "caches_navigateurs":
        d = []
        for base in (r"Google\Chrome\User Data", r"Microsoft\Edge\User Data", r"BraveSoftware\Brave-Browser\User Data"):
            for prof in glob.glob(os.path.join(loc, base, "*")):
                for c in ("Cache", "Code Cache", "GPUCache", r"Service Worker\CacheStorage"):
                    d.append(os.path.join(prof, c))
        d += glob.glob(os.path.join(loc, r"Mozilla\Firefox\Profiles\*\cache2"))
        return d
    if cat == "mises_a_jour":
        return [os.path.join(win, r"SoftwareDistribution\Download")]
    if cat == "optimisation_distribution":
        return [os.path.join(win, r"ServiceProfiles\NetworkService\AppData\Local\Microsoft\Windows\DeliveryOptimization\Cache")]
    if cat == "rapports_erreurs":
        return [os.path.join(prog, r"Microsoft\Windows\WER\ReportArchive"), os.path.join(prog, r"Microsoft\Windows\WER\ReportQueue"),
                os.path.join(loc, "CrashDumps"), os.path.join(win, "Minidump"), os.path.join(win, "LiveKernelReports")]
    if cat == "journaux":
        return [os.path.join(win, r"Logs\CBS"), os.path.join(win, r"Logs\DISM"), os.path.join(win, r"Logs\MoSetup")]
    if cat == "miniatures":
        return [os.path.join(loc, r"Microsoft\Windows\Explorer")]
    return []


CATEGORIES = [
    # id, titre, ce que c'est, ce que ca casse, sur (coche par "Tout cocher les sûrs")
    ("temp_utilisateur", "Fichiers temporaires (ton compte)", "Fichiers laissés par les programmes et les installations dans ton dossier Temp.",
     "Rien. Les fichiers encore utilisés sont laissés en place.", True),
    ("temp_windows", "Fichiers temporaires de Windows", "Dossier Temp de Windows (installations, mises à jour).", "Rien. Les fichiers utilisés sont ignorés.", True),
    ("corbeille", "Vider la corbeille", "Les fichiers que tu as déjà mis à la corbeille.", "Tu ne pourras plus les récupérer. Regarde la corbeille avant si tu as un doute.", False),
    ("caches_navigateurs", "Caches des navigateurs (Chrome, Edge, Firefox, Brave)", "Copies de pages et d'images gardées pour aller plus vite.",
     "Les sites se rechargent un peu plus lentement la première fois. Mots de passe, favoris et historique NE sont PAS touchés. Ferme ton navigateur avant.", True),
    ("mises_a_jour", "Fichiers de mises à jour Windows déjà installées", "Téléchargements de Windows Update déjà appliqués.",
     "Rien. Windows retélécharge si besoin. Le service de mises à jour est arrêté le temps du nettoyage.", True),
    ("optimisation_distribution", "Cache d'optimisation de distribution", "Morceaux de mises à jour partagés entre PC.", "Rien.", True),
    ("rapports_erreurs", "Rapports d'erreurs et fichiers de plantage", "Copies mémoire et rapports créés après des plantages.",
     "On ne pourra plus analyser les anciens plantages.", True),
    ("journaux", "Journaux de Windows (CBS, DISM, installation)", "Historiques techniques d'installation et de réparation, parfois énormes.",
     "On perd l'historique de dépannage. Les journaux en cours d'écriture sont laissés.", True),
    ("miniatures", "Cache des miniatures", "Petites images d'aperçu de l'Explorateur.", "Les aperçus se recréent quand tu ouvres un dossier.", True),
    ("winsxs", "Nettoyage des composants Windows (WinSxS)", "Anciennes versions de composants Windows gardées après les mises à jour. Fait par l'outil officiel DISM.",
     "On ne peut plus désinstaller les mises à jour déjà installées. Peut prendre 5 à 30 minutes.", False),
    ("hibernation", "Désactiver la mise en veille prolongée (hiberfil.sys)", "Fichier caché de la taille d'une partie de ta mémoire, utilisé pour l'hibernation et le démarrage rapide.",
     "Plus d'hibernation ni de démarrage rapide (le PC démarre quelques secondes plus lentement). Réactivable avec « powercfg /h on ».", False),
]


def taille_dossier(d, fin=None, motif=None):
    total = 0
    if not d or not os.path.isdir(d):
        return 0
    for racine, sous, fichiers in os.walk(d):
        if fin and time.time() > fin:
            break
        for f in fichiers:
            if motif and not fnmatch.fnmatch(f.lower(), motif):
                continue
            try:
                total += os.path.getsize(os.path.join(racine, f))
            except OSError:
                pass
    return total


def _hiberfil():
    p = os.path.join(_env("SystemDrive", "C:") + "\\", "hiberfil.sys")
    try:
        for e in os.scandir(os.path.dirname(p)):
            if e.name.lower() == "hiberfil.sys":
                return e.stat().st_size
    except OSError:
        pass
    return 0


def mesurer():
    out = []
    for cid, titre, quoi, casse, sur in CATEGORIES:
        if cid == "winsxs":
            taille = None
        elif cid == "hibernation":
            taille = _hiberfil()
        elif cid == "miniatures":
            taille = taille_dossier(_dossiers(cid)[0], time.time() + 20, "thumbcache_*.db")
        else:
            fin = time.time() + 40
            taille = sum(taille_dossier(d, fin) for d in _dossiers(cid))
        if cid == "hibernation" and not taille:
            continue
        out.append({"id": "nettoyer|" + cid, "cat": cid, "nom": titre, "quoi": quoi, "casse": casse, "sur": sur, "taille": taille,
                    "niveau": "ok", "raisons": []})
    return out


def vider(d, motif=None):
    """Supprime le CONTENU d'un dossier (pas le dossier). Ne suit jamais les liens. Renvoie (octets, nb, ignores)."""
    octets = nb = ign = 0
    if not d or not os.path.isdir(d) or len(os.path.abspath(d)) < 10:
        return 0, 0, 0
    for racine, sous, fichiers in os.walk(d, topdown=False):
        for f in fichiers:
            if motif and not fnmatch.fnmatch(f.lower(), motif):
                continue
            p = os.path.join(racine, f)
            try:
                if os.path.islink(p):
                    continue
                s = os.path.getsize(p)
                os.remove(p)
                octets += s
                nb += 1
            except OSError:
                ign += 1
        if racine != d:
            try:
                os.rmdir(racine)
            except OSError:
                pass
    return octets, nb, ign


def nettoyer(cat):
    """Renvoie un texte pour le journal."""
    if cat == "corbeille":
        avant = sum(taille_dossier(d) for d in _dossiers(cat))
        ps("Clear-RecycleBin -Force -ErrorAction SilentlyContinue", timeout=600)
        apres = sum(taille_dossier(d) for d in _dossiers(cat))
        return max(0, avant - apres), "Corbeille vidée"
    if cat == "winsxs":
        exe = os.path.join(_env("SystemRoot", r"C:\Windows"), r"System32\Dism.exe")
        code, out, err = lancer_cache([exe, "/Online", "/Cleanup-Image", "/StartComponentCleanup"], timeout=3600)
        return 0, "DISM nettoyage des composants : code %s" % code
    if cat == "hibernation":
        avant = _hiberfil()
        exe = os.path.join(_env("SystemRoot", r"C:\Windows"), r"System32\powercfg.exe")
        code, out, err = lancer_cache([exe, "/hibernate", "off"], timeout=120)
        return avant if code == 0 else 0, "Veille prolongée désactivée (code %s)" % code
    if cat == "optimisation_distribution":
        ps("Delete-DeliveryOptimizationCache -Force", timeout=600)
    if cat == "mises_a_jour":
        ps("Stop-Service wuauserv,bits -Force", timeout=180)
    try:
        octets = nb = ign = 0
        motif = "thumbcache_*.db" if cat == "miniatures" else ("*.log" if cat == "journaux" else None)
        for d in _dossiers(cat):
            o, n, i = vider(d, motif)
            octets, nb, ign = octets + o, nb + n, ign + i
    finally:
        if cat == "mises_a_jour":
            ps("Start-Service bits,wuauserv", timeout=180)
    return octets, "%d fichiers supprimés, %d en cours d'utilisation laissés" % (nb, ign)
