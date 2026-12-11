# -*- coding: utf-8 -*-
"""Passage a l'action : uniquement ce que l'utilisateur a coche ET confirme.
Point de restauration avant, journal de tout ce qui est fait."""
import datetime, json, os, shutil, struct, time
import nettoyage, regles
from winutil import IS_WIN, ps, lancer_cache, dossier_donnees, dossiers_perso, args_windows
import collecte

if IS_WIN:
    import winreg


def journal_chemin():
    return os.path.join(dossier_donnees(), "journal.txt")


def journaliser(texte, ok=True):
    ligne = "%s  %s  %s" % (datetime.datetime.now().strftime("%d/%m/%Y %H:%M:%S"), "OK " if ok else "ÉCHEC", texte)
    with open(journal_chemin(), "a", encoding="utf-8") as f:
        f.write(ligne + "\n")
    return ligne


def lire_journal(n=400):
    try:
        with open(journal_chemin(), encoding="utf-8") as f:
            return f.read().splitlines()[-n:]
    except OSError:
        return []


# ── Point de restauration ────────────────────────────────────────────────
SCRIPT_RESTAURATION = r"""
$cle = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\SystemRestore'
$avant = (Get-ItemProperty -Path $cle -Name SystemRestorePointCreationFrequency -ErrorAction SilentlyContinue).SystemRestorePointCreationFrequency
Enable-ComputerRestore -Drive "$env:SystemDrive\"
New-ItemProperty -Path $cle -Name SystemRestorePointCreationFrequency -Value 0 -PropertyType DWord -Force | Out-Null
$nb1 = @(Get-ComputerRestorePoint).Count
$err = ''
try { Checkpoint-Computer -Description 'Scan Clipia Wars - avant action' -RestorePointType MODIFY_SETTINGS -ErrorAction Stop } catch { $err = $_.Exception.Message }
$pts = @(Get-ComputerRestorePoint)
if($avant -eq $null){ Remove-ItemProperty -Path $cle -Name SystemRestorePointCreationFrequency -ErrorAction SilentlyContinue } else { Set-ItemProperty -Path $cle -Name SystemRestorePointCreationFrequency -Value $avant }
$der = $pts | Select-Object -Last 1
@{ok= ($pts.Count -gt $nb1); erreur=$err; nom= if($der){[string]$der.Description}else{''}; numero= if($der){[int]$der.SequenceNumber}else{0}} | ConvertTo-Json -Compress
"""


def point_restauration():
    if not IS_WIN:
        return {"ok": True, "nom": "(démo) point de restauration simulé", "demo": True}
    r = ps(SCRIPT_RESTAURATION, timeout=600) or {"ok": False, "erreur": "PowerShell n'a rien renvoyé (droits administrateur ?)"}
    journaliser("Point de restauration : %s" % (r.get("nom") if r.get("ok") else "ÉCHEC " + str(r.get("erreur"))), r.get("ok"))
    return r


# ── Demarrage : on utilise le meme interrupteur que le Gestionnaire des taches ──
def _approuve_set(ruche, sous, nom, actif):
    cle = collecte.APPROUVE + "\\" + sous
    k = winreg.CreateKeyEx(ruche, cle, 0, winreg.KEY_SET_VALUE)
    with k:
        if actif:
            val = b"\x02" + b"\x00" * 11
        else:
            ft = int((time.time() + 11644473600) * 10 ** 7)
            val = b"\x03\x00\x00\x00" + struct.pack("<Q", ft)
        winreg.SetValueEx(k, nom, 0, winreg.REG_BINARY, val)


def desactiver_demarrage(id_, actif=False):
    _, a, b, c = (id_.split("|", 3) + ["", "", ""])[:4]
    if id_.startswith("reg|"):
        ruche = winreg.HKEY_CURRENT_USER if a == "HKCU" else winreg.HKEY_LOCAL_MACHINE
        if b.endswith("RunOnce"):
            if actif:
                raise ValueError("une entrée RunOnce supprimée ne peut pas être remise automatiquement")
            with winreg.OpenKey(ruche, b, 0, winreg.KEY_READ | winreg.KEY_SET_VALUE) as k:
                v, t = winreg.QueryValueEx(k, c)
                journaliser("Sauvegarde RunOnce %s\\%s : %s = %s" % (a, b, c, v))
                winreg.DeleteValue(k, c)
            return "Entrée RunOnce « %s » supprimée (sauvegardée dans le journal)" % c
        sous = "Run32" if "WOW6432Node" in b else "Run"
        _approuve_set(ruche, sous, c, actif)
        return "Démarrage « %s » %s" % (c, "réactivé" if actif else "désactivé (réactivable dans le Gestionnaire des tâches)")
    if id_.startswith("dossier|"):
        ruche = winreg.HKEY_CURRENT_USER if a == "HKCU" else winreg.HKEY_LOCAL_MACHINE
        nom = os.path.basename(b)
        _approuve_set(ruche, "StartupFolder", nom, actif)
        return "Démarrage « %s » %s" % (nom, "réactivé" if actif else "désactivé (réactivable dans le Gestionnaire des tâches)")
    raise ValueError("élément de démarrage inconnu")


def desactiver_tache(id_, actif=False):
    _, chemin, nom = id_.split("|", 2)
    verbe = "Enable-ScheduledTask" if actif else "Disable-ScheduledTask"
    r = ps("$t = %s -TaskPath $env:SCW_P -TaskName $env:SCW_N -ErrorAction Stop; @{etat=[string]$t.State} | ConvertTo-Json -Compress" % verbe,
           env_sup={"SCW_P": chemin, "SCW_N": nom}, timeout=60)
    if not r:
        raise RuntimeError("Windows a refusé (droits administrateur ?)")
    return "Tâche « %s%s » %s (état : %s)" % (chemin, nom, "réactivée" if actif else "désactivée", r.get("etat"))


def desactiver_service(id_, actif=False):
    nom = id_.split("|", 1)[1]
    if actif:
        s = "Set-Service -Name $env:SCW_N -StartupType Manual -ErrorAction Stop; @{ok=1}|ConvertTo-Json"
    else:
        s = "Stop-Service -Name $env:SCW_N -Force -ErrorAction SilentlyContinue; Set-Service -Name $env:SCW_N -StartupType Disabled -ErrorAction Stop; @{ok=1}|ConvertTo-Json"
    if not ps(s, env_sup={"SCW_N": nom}, timeout=120):
        raise RuntimeError("Windows a refusé (service protégé ou droits administrateur manquants)")
    return "Service « %s » %s" % (nom, "remis en démarrage manuel" if actif else "arrêté et désactivé")


def arreter_processus(id_):
    _, pid, nom = id_.split("|", 2)
    if nom.lower() in collecte.PROTEGES:
        raise ValueError("processus vital de Windows : refusé")
    if int(pid) == os.getpid():
        raise ValueError("c'est Scan Clipia Wars lui-même")
    r = ps("$p = Get-Process -Id ([int]$env:SCW_P) -ErrorAction Stop; if(($p.ProcessName + '.exe') -ieq $env:SCW_N -or $p.ProcessName -ieq $env:SCW_N){ Stop-Process -Id $p.Id -Force -ErrorAction Stop; @{ok=1}|ConvertTo-Json } else { @{ok=0; autre=$p.ProcessName}|ConvertTo-Json }",
           env_sup={"SCW_P": pid, "SCW_N": nom}, timeout=60)
    if not r:
        raise RuntimeError("le processus n'existe plus ou Windows a refusé")
    if not r.get("ok"):
        raise RuntimeError("le numéro %s correspond maintenant à un autre programme (%s) : rien fait" % (pid, r.get("autre")))
    return "Processus %s (n° %s) arrêté" % (nom, pid)


def desinstaller(id_, programmes):
    p = next((x for x in programmes if x["id"] == id_), None)
    if not p:
        raise ValueError("programme introuvable, relance le scan")
    cmd = p["desinstall"]
    if "msiexec" in cmd.lower():
        cmd = cmd.replace("/I{", "/X{").replace("/i{", "/X{")
    args = args_windows(cmd)
    import subprocess
    subprocess.Popen(args)  # le desinstalleur du logiciel s'ouvre (fenetre visible voulue)
    return "Désinstalleur de « %s » ouvert : suis ses étapes" % p["nom"]


def quarantaine_dossier():
    d = os.path.join(os.environ.get("ProgramData", dossier_donnees()), "ScanClipiaWars", "Quarantaine")
    os.makedirs(d, exist_ok=True)
    return d


def mettre_en_quarantaine(chemin, perso_ok=False):
    if regles.est_perso(chemin, dossiers_perso()) and not perso_ok:
        raise ValueError("fichier dans tes dossiers personnels : il faut cocher la confirmation spéciale")
    if regles.dans_systeme(chemin):
        raise ValueError("fichier de Windows : refusé")
    if not os.path.isfile(chemin):
        raise ValueError("fichier introuvable")
    dest = os.path.join(quarantaine_dossier(), "%d_%s.quarantaine" % (int(time.time()), os.path.basename(chemin)))
    shutil.move(chemin, dest)
    with open(dest + ".origine.txt", "w", encoding="utf-8") as f:
        f.write(chemin)
    return "Fichier mis en quarantaine : %s → %s (restaurable)" % (chemin, dest)


def vers_corbeille(chemin, perso_ok=False):
    if regles.est_perso(chemin, dossiers_perso()) and not perso_ok:
        raise ValueError("fichier dans tes dossiers personnels : il faut cocher la confirmation spéciale")
    if regles.dans_systeme(chemin) or os.path.basename(chemin).lower() in ("pagefile.sys", "hiberfil.sys", "swapfile.sys"):
        raise ValueError("fichier de Windows : refusé (utilise plutôt les options de nettoyage)")
    if not os.path.isfile(chemin):
        raise ValueError("fichier introuvable")
    r = ps("Add-Type -AssemblyName Microsoft.VisualBasic; [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($env:SCW_F,'OnlyErrorDialogs','SendToRecycleBin'); @{ok= -not (Test-Path -LiteralPath $env:SCW_F)} | ConvertTo-Json -Compress",
           env_sup={"SCW_F": chemin}, timeout=600)
    if not r or not r.get("ok"):
        raise RuntimeError("Windows n'a pas pu le déplacer (fichier utilisé ?)")
    return "Fichier envoyé à la corbeille : %s" % chemin


def defender_scan(type_scan="QuickScan"):
    t = {"QuickScan": "rapide", "FullScan": "complète"}.get(type_scan, "rapide")
    journaliser("Analyse Microsoft Defender %s lancée" % t)
    r = ps("Start-MpScan -ScanType %s -ErrorAction Stop; @{ok=1} | ConvertTo-Json" % ("FullScan" if type_scan == "FullScan" else "QuickScan"),
           timeout=6 * 3600)
    ok = bool(r)
    journaliser("Analyse Microsoft Defender %s terminée" % t if ok else "Analyse Defender : échec ou interrompue", ok)
    return ok


def defender_supprimer():
    r = ps("Remove-MpThreat -ErrorAction Stop; @{ok=1} | ConvertTo-Json", timeout=900)
    return "Microsoft Defender a traité les menaces qu'il avait détectées" if r else "Defender n'avait rien à supprimer ou a refusé"


def executer(elements, scan, perso_ok=False, progres=None):
    """elements = liste de {id, type, chemin?}. Renvoie la liste des resultats."""
    resultats = []
    for i, e in enumerate(elements):
        id_, t = e.get("id", ""), e.get("type", "")
        if progres:
            progres("Action %d sur %d…" % (i + 1, len(elements)), int(100 * i / max(1, len(elements))))
        try:
            if not IS_WIN:
                txt = "(démo) %s : %s" % (t, e.get("nom") or id_)
                gagne = 0
            elif t == "nettoyer":
                gagne, txt = nettoyage.nettoyer(id_.split("|", 1)[1])
                txt = "Nettoyage « %s » : %s, %.1f Mo libérés" % (e.get("nom") or id_, txt, gagne / 1048576)
            elif t == "demarrage":
                gagne, txt = 0, desactiver_demarrage(id_)
            elif t == "tache":
                gagne, txt = 0, desactiver_tache(id_)
            elif t == "service":
                gagne, txt = 0, desactiver_service(id_)
            elif t == "processus":
                gagne, txt = 0, arreter_processus(id_)
            elif t == "programme":
                gagne, txt = 0, desinstaller(id_, scan.get("programmes") or [])
            elif t == "corbeille_fichier":
                taille = os.path.getsize(e["chemin"]) if os.path.exists(e.get("chemin", "")) else 0
                txt = vers_corbeille(e["chemin"], perso_ok)
                gagne = taille
            elif t == "quarantaine":
                gagne, txt = 0, mettre_en_quarantaine(e["chemin"], perso_ok)
            elif t == "defender_supprimer":
                gagne, txt = 0, defender_supprimer()
            else:
                raise ValueError("action inconnue")
            resultats.append({"id": id_, "ok": True, "texte": txt, "gagne": gagne})
            journaliser(txt)
        except Exception as ex:
            msg = "%s « %s » : %s" % (t, e.get("nom") or id_, ex)
            resultats.append({"id": id_, "ok": False, "texte": msg, "gagne": 0})
            journaliser(msg, False)
    return resultats
