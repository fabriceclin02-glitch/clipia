# -*- coding: utf-8 -*-
"""Scan Clipia Wars - indices d'elements suspects.

Ce n'est PAS un moteur antiviral : aucune signature de virus.
Chaque regle donne une raison lisible en francais. Le niveau va de
"info" (rien d'inquietant, juste utile a savoir) a "a_verifier" puis
"suspect" (plusieurs indices forts reunis). Jamais "virus".
"""
import re

PERSO_MOTS = ("\\documents\\", "\\images\\", "\\pictures\\", "\\desktop\\", "\\bureau\\",
              "\\videos\\", "\\vidéos\\", "\\music\\", "\\musique\\")

SCRIPTS = {"cmd.exe", "powershell.exe", "pwsh.exe", "wscript.exe", "cscript.exe", "mshta.exe",
           "node.exe", "python.exe", "pythonw.exe", "py.exe", "bash.exe", "wsl.exe", "java.exe",
           "javaw.exe", "deno.exe", "bun.exe", "rundll32.exe", "regsvr32.exe", "conhost.exe"}

CONSOLES = {"cmd.exe", "powershell.exe", "pwsh.exe", "conhost.exe", "wscript.exe", "cscript.exe",
            "mshta.exe", "python.exe", "node.exe", "bash.exe", "wsl.exe", "py.exe"}

# Noms de programmes Windows : s'ils tournent hors de System32/SysWOW64, c'est un gros indice.
NOMS_SYSTEME = {"svchost.exe", "lsass.exe", "csrss.exe", "winlogon.exe", "services.exe", "smss.exe",
                "wininit.exe", "explorer.exe", "spoolsv.exe", "taskhostw.exe", "dwm.exe",
                "rundll32.exe", "conhost.exe", "dllhost.exe", "ctfmon.exe", "sihost.exe"}

ARGS_FORTS = [
    (r"-e(nc|ncodedcommand)?\s+[A-Za-z0-9+/=]{20,}", "commande PowerShell encodée (texte caché en base64)"),
    (r"-w(indowstyle)?\s+h(idden)?\b", "se lance en fenêtre cachée"),
    (r"\b(iex|invoke-expression)\b", "exécute du code téléchargé ou fabriqué à la volée (Invoke-Expression)"),
    (r"downloadstring|downloadfile|invoke-webrequest|\biwr\b|start-bitstransfer|net\.webclient|curl\s+-|wget\s",
     "télécharge quelque chose depuis internet"),
    (r"frombase64string", "décode un contenu caché en base64"),
    (r"-executionpolicy\s+bypass|-ep\s+bypass", "contourne la protection des scripts PowerShell"),
    (r"\bmshta\b.+(http|javascript:|vbscript:)", "mshta lance un script web (méthode souvent abusée)"),
    (r"regsvr32.+/i:http", "regsvr32 charge un script depuis internet"),
]
RX_ARGS = [(re.compile(p, re.I), t) for p, t in ARGS_FORTS]
RX_SCRIPT_FICHIER = re.compile(r"\.(vbs|vbe|js|jse|wsf|hta|ps1|bat|cmd)\b", re.I)


def bas(s):
    return (s or "").replace("/", "\\").lower()


def dans_temp(p):
    p = bas(p)
    return "\\appdata\\local\\temp\\" in p or "\\windows\\temp\\" in p or p.startswith("c:\\temp\\")


def dans_appdata(p):
    p = bas(p)
    return "\\appdata\\" in p and "\\appdata\\local\\programs\\" not in p and "\\windowsapps\\" not in p


def dans_dossier_public(p):
    p = bas(p)
    if "\\users\\public\\" in p:
        return True
    m = re.match(r"^[a-z]:\\programdata\\[^\\]+$", p)  # exe pose directement dans ProgramData
    return bool(m)


def dans_systeme(p):
    p = bas(p)
    return bool(re.match(r"^[a-z]:\\windows\\(system32|syswow64|winsxs|servicing)\\", p)) or \
        bool(re.match(r"^[a-z]:\\windows\\[^\\]+\.exe$", p))


def est_perso(p, dossiers_perso=()):
    b = bas(p)
    for d in dossiers_perso:
        d = bas(d).rstrip("\\") + "\\"
        if d and b.startswith(d):
            return True
    return any(m in b for m in PERSO_MOTS)


def niveau(indices):
    """indices = liste de (poids, raison). Poids 3 = fort, 2 = moyen, 1 = faible."""
    total = sum(p for p, _ in indices)
    forts = sum(1 for p, _ in indices if p >= 3)
    if forts >= 2 or total >= 6:
        return "suspect"
    if total >= 3:
        return "a_verifier"
    if total >= 1:
        return "info"
    return "ok"


def analyser(chemin="", ligne="", nom="", signature=None, editeur="", existe=True, contexte=""):
    """Renvoie (niveau, [raisons]). contexte = demarrage | tache | service | processus."""
    ind = []
    nomb = (nom or chemin.replace("/", "\\").split("\\")[-1]).lower()
    lig = ligne or ""
    if chemin and not existe:
        ind.append((1, "le fichier visé n'existe plus : entrée orpheline, inutile"))
    if chemin and dans_temp(chemin):
        ind.append((3, "lancé depuis un dossier temporaire (Temp) : un programme normal ne s'installe pas là"))
    elif chemin and dans_dossier_public(chemin):
        ind.append((2, "programme posé dans un dossier partagé (Public ou racine de ProgramData)"))
    elif chemin and dans_appdata(chemin) and contexte in ("demarrage", "tache", "service"):
        ind.append((1, "installé dans AppData : courant pour des logiciels normaux, mais aussi pour des indésirables"))
    if nomb in NOMS_SYSTEME and chemin and not dans_systeme(chemin):
        ind.append((3, "porte le nom d'un programme de Windows (%s) mais n'est pas dans le dossier de Windows" % nomb))
    for rx, raison in RX_ARGS:
        if rx.search(lig):
            ind.append((3, raison))
    if nomb in ("wscript.exe", "cscript.exe", "mshta.exe") and RX_SCRIPT_FICHIER.search(lig):
        ind.append((2, "lance un script (%s)" % RX_SCRIPT_FICHIER.search(lig).group(0)))
    elif nomb in ("cmd.exe", "powershell.exe", "pwsh.exe") and contexte in ("demarrage", "tache", "service"):
        ind.append((1, "lance une fenêtre de commande ou un script au lieu d'un vrai programme"))
    if contexte in ("demarrage", "tache", "service") and chemin and existe and signature is not None:
        st = (signature or {}).get("statut", "")
        if st in ("NotSigned", "UnknownError"):
            if not dans_systeme(chemin):
                ind.append((2 if not editeur else 1, "programme sans signature numérique d'éditeur"))
        elif st in ("HashMismatch", "NotTrusted"):
            ind.append((3, "signature numérique invalide ou non reconnue"))
    return niveau(ind), [r for _, r in ind]


def repetition_minutes(iso):
    """PT5M -> 5, PT1H -> 60, P1D -> 1440, vide -> None"""
    if not iso:
        return None
    m = re.match(r"^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$", iso)
    if not m:
        return None
    d, h, mi, s = (int(x) if x else 0 for x in m.groups())
    return d * 1440 + h * 60 + mi + (1 if s and not (d or h or mi) else 0)


def analyser_tache(t):
    """t = dict avec actions [{exe,args}], declencheurs [{repet}], cache, chemin_tache"""
    raisons, niv_max = [], "ok"
    ordre = ["ok", "info", "a_verifier", "suspect"]
    for a in t.get("actions", []):
        exe = a.get("exe") or ""
        niv, r = analyser(chemin=exe, ligne=exe + " " + (a.get("args") or ""), signature=a.get("signature"),
                          editeur=a.get("editeur", ""), existe=a.get("existe", True), contexte="tache")
        raisons += r
        if ordre.index(niv) > ordre.index(niv_max):
            niv_max = niv
    rep = [repetition_minutes(d.get("repet")) for d in t.get("declencheurs", [])]
    rep = [x for x in rep if x]
    exes = " ".join(bas(a.get("exe")) for a in t.get("actions", []))
    console = any(c in exes for c in ("cmd.exe", "powershell", "pwsh", "wscript", "cscript", "mshta", ".bat", ".cmd", ".vbs", ".ps1", "python", "node.exe"))
    if rep and min(rep) <= 60:
        txt = "se relance toutes les %d minutes" % min(rep)
        if console:
            raisons.append(txt + " en ouvrant une console ou un script : cause probable de fenêtres CMD qui s'ouvrent toutes seules")
            niv_max = "suspect" if niv_max in ("a_verifier", "suspect") else "a_verifier"
        else:
            raisons.append(txt)
            if niv_max == "ok":
                niv_max = "info"
    if t.get("cache") and console:
        raisons.append("tâche marquée « cachée » qui lance une console ou un script")
        niv_max = "suspect" if niv_max == "a_verifier" else ("a_verifier" if niv_max in ("ok", "info") else niv_max)
    return niv_max, raisons


def resumer_surveillance(evenements):
    """Regroupe les lancements de consoles par (programme, parent)."""
    grp = {}
    for e in evenements:
        nom = (e.get("nom") or "").lower()
        if nom not in CONSOLES:
            continue
        cle = (nom, (e.get("parent") or "?").lower(), bas(e.get("parent_chemin")))
        g = grp.setdefault(cle, {"nom": e.get("nom"), "parent": e.get("parent") or "inconnu",
                                 "parent_chemin": e.get("parent_chemin") or "", "nb": 0, "exemples": []})
        g["nb"] += 1
        if len(g["exemples"]) < 3 and e.get("ligne"):
            g["exemples"].append(e.get("ligne"))
    res = sorted(grp.values(), key=lambda g: -g["nb"])
    for g in res:
        g["recurrent"] = g["nb"] >= 2
        g["explication"] = ("%s a ouvert %s %d fois pendant la surveillance" % (g["parent"], g["nom"], g["nb"]))
    return res
