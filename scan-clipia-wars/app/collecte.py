# -*- coding: utf-8 -*-
"""Scan Clipia Wars - collecte en LECTURE SEULE. Rien n'est modifie ici."""
import heapq, os, platform, time, datetime
import regles, connus, nettoyage
from winutil import IS_WIN, ps, liste, signatures, exe_de_commande, chemin_complet, est_admin

if IS_WIN:
    import winreg

GO = 1024 ** 3
MO = 1024 ** 2


# ── Systeme ──────────────────────────────────────────────────────────────
def systeme():
    info = {"os": platform.platform(), "machine": platform.node(), "admin": est_admin(), "disques": []}
    r = ps(r"""
$os = Get-CimInstance Win32_OperatingSystem
$cs = Get-CimInstance Win32_ComputerSystem
$d = @(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | % { @{lettre=$_.DeviceID; total=[double]$_.Size; libre=[double]$_.FreeSpace; nom=$_.VolumeName} })
@{os=$os.Caption + ' ' + $os.Version; ram=[double]$cs.TotalPhysicalMemory; ram_libre=[double]$os.FreePhysicalMemory*1024;
  demarre=$os.LastBootUpTime.ToString('s'); fabricant=$cs.Manufacturer; modele=$cs.Model; disques=$d} | ConvertTo-Json -Compress -Depth 4
""", timeout=90)
    if r:
        info.update({k: r.get(k) for k in ("os", "ram", "ram_libre", "demarre", "fabricant", "modele")})
        info["disques"] = liste(r.get("disques"))
    return info


# ── Disque : plus gros dossiers et fichiers ──────────────────────────────
class Parcours:
    def __init__(self, racine, duree_max=240, progres=None):
        self.racine, self.fin, self.progres = racine, time.time() + duree_max, progres
        self.tailles, self.gros, self.recents = {}, [], []
        self.nb, self.partiel, self.maintenant = 0, False, time.time()
        self.prof_racine = racine.rstrip("\\/").count(os.sep)

    def lancer(self):
        t0 = time.time()
        total = self._rec(self.racine, 0)
        prof1 = sorted(((p, s) for p, (s, d) in self.tailles.items() if d == 1), key=lambda x: -x[1])
        prof23 = sorted(((p, s) for p, (s, d) in self.tailles.items() if d in (2, 3)), key=lambda x: -x[1])
        return {
            "racine": self.racine, "total_compte": total, "nb_fichiers": self.nb, "partiel": self.partiel,
            "duree": round(time.time() - t0),
            "niveau1": [{"chemin": p, "taille": s} for p, s in prof1[:20]],
            "dossiers": [{"chemin": p, "taille": s} for p, s in prof23[:40]],
            "fichiers": [{"chemin": p, "taille": s, "modifie": m} for s, p, m in sorted(self.gros, reverse=True)],
            "recents": sorted(self.recents, key=lambda x: -x["taille"])[:30],
        }

    def _rec(self, chemin, prof):
        total = 0
        try:
            it = os.scandir(chemin)
        except OSError:
            return 0
        with it:
            for e in it:
                if time.time() > self.fin:
                    self.partiel = True
                    break
                try:
                    if e.is_symlink() or (hasattr(e, "is_junction") and e.is_junction()):
                        continue
                    if e.is_dir(follow_symlinks=False):
                        total += self._rec(e.path, prof + 1)
                    else:
                        st = e.stat(follow_symlinks=False)
                        s = st.st_size
                        total += s
                        self.nb += 1
                        if s >= 100 * MO:
                            item = (s, e.path, datetime.datetime.fromtimestamp(st.st_mtime).strftime("%d/%m/%Y %H:%M"))
                            if len(self.gros) < 40:
                                heapq.heappush(self.gros, item)
                            else:
                                heapq.heappushpop(self.gros, item)
                        if s >= 50 * MO and st.st_mtime > self.maintenant - 72 * 3600:
                            self.recents.append({"chemin": e.path, "taille": s, "modifie":
                                                 datetime.datetime.fromtimestamp(st.st_mtime).strftime("%d/%m/%Y %H:%M")})
                        if self.progres and self.nb % 5000 == 0:
                            self.progres("Disque : %d fichiers comptés…" % self.nb)
                except OSError:
                    pass
        if prof <= 3:
            self.tailles[chemin] = (total, prof)
        return total


def disque(progres=None, duree_max=240):
    racine = (os.environ.get("SystemDrive", "C:") + "\\") if IS_WIN else os.path.expanduser("~")
    return Parcours(racine, duree_max, progres).lancer()


# ── Programmes au demarrage ──────────────────────────────────────────────
RUN = r"Software\Microsoft\Windows\CurrentVersion\Run"
RUNONCE = r"Software\Microsoft\Windows\CurrentVersion\RunOnce"
RUN32 = r"Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Run"
APPROUVE = r"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved"


def _valeurs(ruche, cle):
    out = []
    try:
        with winreg.OpenKey(ruche, cle) as k:
            i = 0
            while True:
                try:
                    n, v, t = winreg.EnumValue(k, i)
                except OSError:
                    break
                out.append((n, v, t))
                i += 1
    except OSError:
        pass
    return out


def _approuve(ruche, sous, nom):
    for n, v, t in _valeurs(ruche, APPROUVE + "\\" + sous):
        if n.lower() == nom.lower() and isinstance(v, (bytes, bytearray)) and v:
            return v[0] in (2, 6)  # 02/06 = actif, 03/07 = desactive
    return True


def _cible_lnk(chemin):
    r = ps("$s=(New-Object -ComObject WScript.Shell).CreateShortcut($env:SCW_L); @{c=$s.TargetPath;a=$s.Arguments} | ConvertTo-Json -Compress",
           env_sup={"SCW_L": chemin}, timeout=30)
    return (r or {}).get("c", ""), (r or {}).get("a", "")


def demarrage():
    if not IS_WIN:
        return []
    items = []
    sources = [(winreg.HKEY_CURRENT_USER, "HKCU", RUN, "Run"), (winreg.HKEY_LOCAL_MACHINE, "HKLM", RUN, "Run"),
               (winreg.HKEY_LOCAL_MACHINE, "HKLM", RUN32, "Run32"),
               (winreg.HKEY_CURRENT_USER, "HKCU", RUNONCE, None), (winreg.HKEY_LOCAL_MACHINE, "HKLM", RUNONCE, None)]
    for ruche, nr, cle, sous in sources:
        for n, v, t in _valeurs(ruche, cle):
            if not isinstance(v, str):
                continue
            items.append({"id": "reg|%s|%s|%s" % (nr, cle, n), "nom": n, "commande": v,
                          "chemin": chemin_complet(exe_de_commande(v)), "source": "%s\\%s" % (nr, cle),
                          "actif": _approuve(ruche, sous, n) if sous else True, "type_source": "registre"})
    dossiers = [(os.path.join(os.environ.get("APPDATA", ""), r"Microsoft\Windows\Start Menu\Programs\Startup"), "HKCU"),
                (os.path.join(os.environ.get("ProgramData", r"C:\ProgramData"), r"Microsoft\Windows\Start Menu\Programs\StartUp"), "HKLM")]
    for d, nr in dossiers:
        try:
            noms = os.listdir(d)
        except OSError:
            continue
        for f in noms:
            if f.lower() == "desktop.ini":
                continue
            p = os.path.join(d, f)
            cible, args = (_cible_lnk(p) if f.lower().endswith(".lnk") else (p, ""))
            ruche = winreg.HKEY_CURRENT_USER if nr == "HKCU" else winreg.HKEY_LOCAL_MACHINE
            items.append({"id": "dossier|%s|%s" % (nr, p), "nom": f, "commande": (cible + " " + args).strip(),
                          "chemin": cible, "source": "Dossier Démarrage (%s)" % ("toi" if nr == "HKCU" else "tous"),
                          "actif": _approuve(ruche, "StartupFolder", f), "type_source": "dossier"})
    sig = signatures([i["chemin"] for i in items])
    for i in items:
        s = sig.get((i["chemin"] or "").lower())
        i["existe"] = bool(i["chemin"]) and os.path.exists(i["chemin"])
        i["editeur"] = (s or {}).get("editeur") or (s or {}).get("signataire") or ""
        i["signature"] = (s or {}).get("statut", "")
        niv, raisons = regles.analyser(i["chemin"], i["commande"], signature=s, editeur=i["editeur"],
                                       existe=i["existe"], contexte="demarrage")
        quoi, casse, garder = connus.decrire(i["nom"], i["commande"], i["editeur"])
        i.update(niveau=niv, raisons=raisons, quoi=quoi or ((s or {}).get("description") or "Programme lancé au démarrage de Windows."),
                 casse=casse or connus.TEXTE_CASSE["demarrage"], a_garder=garder)
    return items


# ── Taches planifiees ────────────────────────────────────────────────────
def taches():
    r = ps(r"""
$o = foreach($t in Get-ScheduledTask){
  $ms = $t.TaskPath -like '\Microsoft\*'
  $a = @($t.Actions | ? { $_.Execute } | % { @{exe=[string]$_.Execute; args=[string]$_.Arguments} })
  if($ms){ $suspect = $a | ? { $_.exe -notmatch '(?i)(system32|syswow64|%windir%|%systemroot%|\\windows\\|^[a-z0-9_.-]+\.exe$|^"?%ProgramFiles)' -or $_.args -match '(?i)(-enc|hidden|http|appdata|\\temp\\)' }; if(-not $suspect){ continue } }
  $i = $t | Get-ScheduledTaskInfo
  @{nom=$t.TaskName; chemin_tache=$t.TaskPath; etat=[string]$t.State; auteur=[string]$t.Author; description=[string]$t.Description;
    cache=[bool]$t.Settings.Hidden; microsoft=$ms; actions=$a;
    declencheurs=@($t.Triggers | % { @{type=[string]$_.CimClass.CimClassName; repet=[string]$_.Repetition.Interval} });
    derniere= if($i -and $i.LastRunTime -and $i.LastRunTime.Year -gt 2000){$i.LastRunTime.ToString('dd/MM/yyyy HH:mm')} else {''};
    prochaine= if($i -and $i.NextRunTime){$i.NextRunTime.ToString('dd/MM/yyyy HH:mm')} else {''}}
}
@($o) | ConvertTo-Json -Compress -Depth 5
""", timeout=300)
    items = liste(r)
    chemins = []
    for t in items:
        t["actions"] = liste(t.get("actions"))
        t["declencheurs"] = liste(t.get("declencheurs"))
        for a in t["actions"]:
            a["chemin"] = chemin_complet(os.path.expandvars((a.get("exe") or "").strip('"')))
            chemins.append(a["chemin"])
    sig = signatures(chemins)
    for t in items:
        for a in t["actions"]:
            s = sig.get(a["chemin"].lower())
            a["signature"] = s
            a["editeur"] = (s or {}).get("editeur", "")
            a["existe"] = os.path.exists(a["chemin"]) if a["chemin"] else True
        t["id"] = "tache|%s|%s" % (t.get("chemin_tache", "\\"), t.get("nom", ""))
        t["niveau"], t["raisons"] = regles.analyser_tache(t)
        cmd = " ; ".join(((a.get("exe") or "") + " " + (a.get("args") or "")).strip() for a in t["actions"])
        t["commande"] = cmd
        quoi, casse, garder = connus.decrire(t.get("nom"), cmd, t.get("auteur"))
        t["quoi"] = quoi or t.get("description") or "Tâche lancée automatiquement par Windows à certains moments."
        t["casse"] = casse or connus.TEXTE_CASSE["tache"]
        t["a_garder"] = garder
        t["actif"] = t.get("etat") != "Disabled"
    return items


# ── Services non Microsoft ───────────────────────────────────────────────
def services():
    r = ps(r"""
@(Get-CimInstance Win32_Service | % { @{nom=$_.Name; affichage=$_.DisplayName; etat=[string]$_.State; demarrage=[string]$_.StartMode; commande=[string]$_.PathName; description=[string]$_.Description; pid=[int]$_.ProcessId} }) | ConvertTo-Json -Compress -Depth 3
""", timeout=180)
    items = liste(r)
    for s in items:
        s["chemin"] = exe_de_commande(s.get("commande") or "")
    candidats = [s for s in items if "svchost.exe" not in (s["chemin"] or "").lower()]
    sig = signatures([s["chemin"] for s in candidats])
    out = []
    for s in candidats:
        g = sig.get((s["chemin"] or "").lower()) or {}
        if "microsoft" in (g.get("signataire", "") + " " + g.get("editeur", "")).lower() and g.get("statut") == "Valid":
            continue
        s["editeur"] = g.get("editeur") or g.get("signataire") or ""
        s["signature"] = g.get("statut", "")
        s["existe"] = os.path.exists(s["chemin"]) if s["chemin"] else True
        s["id"] = "service|" + s["nom"]
        s["niveau"], s["raisons"] = regles.analyser(s["chemin"], s.get("commande", ""), signature=g or None,
                                                    editeur=s["editeur"], existe=s["existe"], contexte="service")
        quoi, casse, garder = connus.decrire(s["nom"], s.get("affichage"), s["chemin"], s["editeur"])
        s["quoi"] = quoi or s.get("description") or s.get("affichage") or "Service Windows d'un autre éditeur."
        s["casse"] = casse or connus.TEXTE_CASSE["service"]
        s["a_garder"] = garder
        s["actif"] = s.get("demarrage") != "Disabled"
        out.append(s)
    return sorted(out, key=lambda s: ["suspect", "a_verifier", "info", "ok"].index(s["niveau"]))


# ── Processus actifs ─────────────────────────────────────────────────────
def processus():
    r = ps(r"""
@(Get-CimInstance Win32_Process | % { @{pid=[int]$_.ProcessId; ppid=[int]$_.ParentProcessId; nom=[string]$_.Name; chemin=[string]$_.ExecutablePath; ligne=[string]$_.CommandLine; memoire=[double]$_.WorkingSetSize; debut= if($_.CreationDate){$_.CreationDate.ToString('dd/MM HH:mm')} else {''} } }) | ConvertTo-Json -Compress -Depth 3
""", timeout=120)
    items = liste(r)
    noms = {p["pid"]: p.get("nom", "") for p in items}
    moi = os.getpid()
    out = []
    for p in items:
        if p["pid"] in (0, 4) or p["pid"] == moi:
            continue
        p["parent"] = noms.get(p.get("ppid"), "(fermé)")
        p["script"] = (p.get("nom") or "").lower() in regles.SCRIPTS
        p["niveau"], p["raisons"] = regles.analyser(p.get("chemin") or "", p.get("ligne") or "", nom=p.get("nom"),
                                                    contexte="processus")
        quoi, casse, garder = connus.decrire(p.get("nom"), p.get("chemin"), p.get("ligne"))
        p["quoi"], p["a_garder"] = quoi or "", garder
        p["casse"] = casse or connus.TEXTE_CASSE["processus"]
        p["protege"] = (p.get("nom") or "").lower() in PROTEGES
        p["id"] = "proc|%d|%s" % (p["pid"], p.get("nom"))
        out.append(p)
    return sorted(out, key=lambda p: (["suspect", "a_verifier", "info", "ok"].index(p["niveau"]), not p["script"], -p.get("memoire", 0)))


PROTEGES = {"system", "smss.exe", "csrss.exe", "wininit.exe", "winlogon.exe", "services.exe", "lsass.exe",
            "svchost.exe", "dwm.exe", "fontdrvhost.exe", "msmpeng.exe", "securityhealthservice.exe",
            "registry", "memory compression", "lsaiso.exe", "sihost.exe", "ctfmon.exe", "audiodg.exe",
            "scan-clipia-wars.exe", "msedgewebview2.exe"}


# ── Programmes installes ─────────────────────────────────────────────────
UNINST = r"Software\Microsoft\Windows\CurrentVersion\Uninstall"


def programmes():
    if not IS_WIN:
        return []
    vus, out = set(), []
    for ruche, nr, cle in [(winreg.HKEY_LOCAL_MACHINE, "HKLM", UNINST),
                           (winreg.HKEY_LOCAL_MACHINE, "HKLM", r"Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"),
                           (winreg.HKEY_CURRENT_USER, "HKCU", UNINST)]:
        try:
            k = winreg.OpenKey(ruche, cle)
        except OSError:
            continue
        with k:
            i = 0
            while True:
                try:
                    sk = winreg.EnumKey(k, i)
                except OSError:
                    break
                i += 1
                try:
                    with winreg.OpenKey(k, sk) as s:
                        v = {}
                        j = 0
                        while True:
                            try:
                                n, val, _ = winreg.EnumValue(s, j)
                            except OSError:
                                break
                            v[n] = val
                            j += 1
                except OSError:
                    continue
                nom = v.get("DisplayName")
                if not nom or v.get("SystemComponent") == 1 or v.get("ParentKeyName") or not v.get("UninstallString"):
                    continue
                cle_v = (nom, v.get("DisplayVersion"))
                if cle_v in vus:
                    continue
                vus.add(cle_v)
                d = str(v.get("InstallDate") or "")
                date = "%s/%s/%s" % (d[6:8], d[4:6], d[0:4]) if len(d) == 8 and d.isdigit() else ""
                quoi, casse, garder = connus.decrire(nom, v.get("Publisher"))
                out.append({"id": "prog|%s|%s|%s" % (nr, cle, sk), "nom": nom, "editeur": v.get("Publisher", ""),
                            "version": v.get("DisplayVersion", ""), "taille": int(v.get("EstimatedSize") or 0) * 1024,
                            "date": date, "date_tri": d, "desinstall": v.get("UninstallString", ""),
                            "quoi": quoi or "", "casse": connus.TEXTE_CASSE["programme"], "a_garder": garder,
                            "niveau": "ok", "raisons": []})
    return sorted(out, key=lambda p: p["date_tri"], reverse=True)


# ── Gros journaux ────────────────────────────────────────────────────────
def journaux():
    if not IS_WIN:
        return []
    win = os.environ.get("SystemRoot", r"C:\Windows")
    dossiers = [os.path.join(win, "Logs"), os.path.join(win, "Temp"), os.path.join(win, r"System32\LogFiles"),
                os.environ.get("TEMP", ""), os.path.join(os.environ.get("ProgramData", r"C:\ProgramData"))]
    out = []
    fin = time.time() + 60
    for d in dossiers:
        if not d or not os.path.isdir(d):
            continue
        for racine, sous, fichiers in os.walk(d):
            if time.time() > fin:
                break
            for f in fichiers:
                if f.lower().endswith((".log", ".etl", ".txt", ".dmp", ".cab")):
                    p = os.path.join(racine, f)
                    try:
                        s = os.path.getsize(p)
                    except OSError:
                        continue
                    if s >= 20 * MO:
                        out.append({"chemin": p, "taille": s})
    return sorted(out, key=lambda x: -x["taille"])[:40]


# ── Microsoft Defender (lecture) ─────────────────────────────────────────
def defender():
    r = ps(r"""
$s = Get-MpComputerStatus
$noms = @{}
Get-MpThreat | % { $noms[[string]$_.ThreatID] = @{nom=$_.ThreatName; gravite=[int]$_.SeverityID; actif=[bool]$_.IsActive} }
$det = @(Get-MpThreatDetection | Sort-Object InitialDetectionTime -Descending | Select-Object -First 30 | % {
  $n = $noms[[string]$_.ThreatID]
  @{id=[string]$_.ThreatID; nom= if($n){$n.nom}else{''}; gravite= if($n){$n.gravite}else{0}; actif= if($n){$n.actif}else{$false};
    quand= if($_.InitialDetectionTime){$_.InitialDetectionTime.ToString('dd/MM/yyyy HH:mm')}else{''}; fichiers=@($_.Resources); statut=[int]$_.ThreatStatusID; reussi=[bool]$_.ActionSuccess} })
$av = @(Get-CimInstance -Namespace root/SecurityCenter2 -ClassName AntiVirusProduct | % { @{nom=$_.displayName; etat=[int]$_.productState} })
@{present= [bool]$s; antivirus=[bool]$s.AntivirusEnabled; temps_reel=[bool]$s.RealTimeProtectionEnabled; service=[bool]$s.AMServiceEnabled;
  mode=[string]$s.AMRunningMode; age_signatures=[int]$s.AntivirusSignatureAge;
  maj_signatures= if($s.AntivirusSignatureLastUpdated){$s.AntivirusSignatureLastUpdated.ToString('dd/MM/yyyy HH:mm')}else{''};
  dernier_rapide= if($s.QuickScanEndTime){$s.QuickScanEndTime.ToString('dd/MM/yyyy HH:mm')}else{''};
  dernier_complet= if($s.FullScanEndTime){$s.FullScanEndTime.ToString('dd/MM/yyyy HH:mm')}else{''};
  protection_falsification=[bool]$s.IsTamperProtected; detections=$det; antivirus_installes=$av} | ConvertTo-Json -Compress -Depth 5
""", timeout=120)
    if not r:
        import winutil
        return {"present": False, "diag": winutil.DERNIERE_ERREUR}
    r["detections"] = liste(r.get("detections"))
    r["antivirus_installes"] = liste(r.get("antivirus_installes"))
    for d in r["detections"]:
        d["fichiers"] = liste(d.get("fichiers"))
    return r


# ── Surveillance des fenetres de commande qui s'ouvrent ──────────────────
SCRIPT_SURV = r"""
$fin = (Get-Date).AddSeconds([int]$env:SCW_DUREE)
$ev = New-Object System.Collections.ArrayList
function Infos($id){ $p = Get-CimInstance Win32_Process -Filter "ProcessId=$id"; if($p){ @{n=[string]$p.Name; c=[string]$p.ExecutablePath; l=[string]$p.CommandLine; pp=[int]$p.ParentProcessId} } else { $null } }
$mode = 'trace'
try { Register-CimIndicationEvent -ClassName Win32_ProcessStartTrace -SourceIdentifier scwtrace -ErrorAction Stop | Out-Null } catch { $mode = 'sondage' }
if($mode -eq 'trace'){
  while((Get-Date) -lt $fin){
    $e = Wait-Event -SourceIdentifier scwtrace -Timeout 1
    if($e){
      $n = $e.SourceEventArgs.NewEvent
      $f = Infos ([int]$n.ProcessID); $pa = Infos ([int]$n.ParentProcessID)
      [void]$ev.Add(@{heure=(Get-Date).ToString('HH:mm:ss'); nom=[string]$n.ProcessName; pid=[int]$n.ProcessID; ppid=[int]$n.ParentProcessID;
        ligne= if($f){$f.l}else{''}; chemin= if($f){$f.c}else{''}; parent= if($pa){$pa.n}else{'(déjà fermé)'}; parent_chemin= if($pa){$pa.c}else{''}; parent_ligne= if($pa){$pa.l}else{''}})
      Remove-Event -EventIdentifier $e.EventIdentifier
    }
  }
  Unregister-Event -SourceIdentifier scwtrace
} else {
  $avant = @{}; Get-CimInstance Win32_Process | % { $avant[[int]$_.ProcessId] = 1 }
  while((Get-Date) -lt $fin){
    Start-Sleep -Milliseconds 700
    $tous = @(Get-CimInstance Win32_Process); $idx = @{}; $tous | % { $idx[[int]$_.ProcessId] = $_ }
    foreach($p in $tous){ if(-not $avant.ContainsKey([int]$p.ProcessId)){
      $pa = $idx[[int]$p.ParentProcessId]
      [void]$ev.Add(@{heure=(Get-Date).ToString('HH:mm:ss'); nom=[string]$p.Name; pid=[int]$p.ProcessId; ppid=[int]$p.ParentProcessId; ligne=[string]$p.CommandLine; chemin=[string]$p.ExecutablePath;
        parent= if($pa){[string]$pa.Name}else{'(déjà fermé)'}; parent_chemin= if($pa){[string]$pa.ExecutablePath}else{''}; parent_ligne= if($pa){[string]$pa.CommandLine}else{''}}) } }
    $avant = @{}; $tous | % { $avant[[int]$_.ProcessId] = 1 }
  }
}
@{mode=$mode; moi=$PID; evenements=@($ev)} | ConvertTo-Json -Compress -Depth 4
"""


def surveiller(duree=120):
    import winutil
    r = ps(SCRIPT_SURV, timeout=duree + 120, env_sup={"SCW_DUREE": duree}) or {"mode": "indisponible", "evenements": [], "diag": winutil.DERNIERE_ERREUR}
    exclus = set(winutil.MES_PIDS) | {os.getpid(), r.get("moi")}
    ev = [e for e in liste(r.get("evenements")) if e.get("pid") not in exclus and e.get("ppid") not in exclus]
    for e in ev:
        e["niveau"], e["raisons"] = regles.analyser(e.get("chemin") or "", e.get("ligne") or "", nom=e.get("nom"), contexte="processus")
    return {"duree": duree, "mode": r.get("mode"), "diag": r.get("diag", ""), "evenements": ev, "resume": regles.resumer_surveillance(ev)}


# ── Scan complet ─────────────────────────────────────────────────────────
ETAPES = [("systeme", "Informations sur l'ordinateur"), ("nettoyage", "Fichiers inutiles (Temp, caches, corbeille…)"),
          ("demarrage", "Programmes au démarrage"), ("taches", "Tâches planifiées"), ("services", "Services non Microsoft"),
          ("processus", "Processus et scripts en cours"), ("programmes", "Programmes installés"),
          ("defender", "Microsoft Defender"), ("journaux", "Gros journaux"), ("disque", "Plus gros dossiers et fichiers")]


def scan_complet(progres, duree_disque=240):
    res, erreurs = {"debut": datetime.datetime.now().strftime("%d/%m/%Y %H:%M")}, {}
    fonctions = {"systeme": systeme, "nettoyage": nettoyage.mesurer, "demarrage": demarrage, "taches": taches,
                 "services": services, "processus": processus, "programmes": programmes, "defender": defender,
                 "journaux": journaux, "disque": lambda: disque(lambda m: progres(m, None), duree_disque)}
    for i, (cle, titre) in enumerate(ETAPES):
        progres(titre + "…", int(100 * i / len(ETAPES)))
        try:
            res[cle] = fonctions[cle]()
        except Exception as e:  # une partie qui echoue n'arrete pas le scan
            erreurs[cle] = "%s: %s" % (type(e).__name__, e)
            res[cle] = [] if cle not in ("systeme", "defender", "disque") else {}
    res["erreurs"] = erreurs
    res["fin"] = datetime.datetime.now().strftime("%d/%m/%Y %H:%M")
    res["suspects"] = liste_suspects(res)
    progres("Scan terminé", 100)
    return res


def liste_suspects(res):
    out = []
    for cat, cle in (("Démarrage", "demarrage"), ("Tâche planifiée", "taches"), ("Service", "services"), ("Processus", "processus")):
        for it in res.get(cle) or []:
            if it.get("niveau") in ("suspect", "a_verifier"):
                out.append({"categorie": cat, "id": it.get("id"), "nom": it.get("nom") or it.get("affichage"),
                            "chemin": it.get("chemin") or it.get("commande") or "", "niveau": it["niveau"], "raisons": it.get("raisons", [])})
    return out
