# -*- coding: utf-8 -*-
"""Donnees FICTIVES pour essayer l'interface hors Windows (mode demo)."""
import regles, connus, nettoyage

G = 1024 ** 3
M = 1024 ** 2


def _item(**k):
    ctx = k.pop("ctx")
    niv, r = regles.analyser(k.get("chemin", ""), k.get("commande", "") or k.get("ligne", ""), nom=k.get("nom_exe"),
                             signature=k.pop("sig", None), editeur=k.get("editeur", ""), existe=k.get("existe", True), contexte=ctx)
    quoi, casse, garder = connus.decrire(k.get("nom", ""), k.get("commande", ""), k.get("editeur", ""))
    k.setdefault("quoi", quoi or {"demarrage": "Programme lancé au démarrage de Windows.", "service": "Service Windows d'un autre éditeur."}.get(ctx, ""))
    k.setdefault("casse", casse or connus.TEXTE_CASSE.get(ctx if ctx != "processus" else "processus"))
    k.update(niveau=niv, raisons=r, a_garder=garder)
    return k


def scan():
    U = r"C:\Users\Fab"
    dem = [
        _item(ctx="demarrage", id="reg|HKCU|Software\\Microsoft\\Windows\\CurrentVersion\\Run|OneDrive", nom="OneDrive", commande=r'"C:\Program Files\Microsoft OneDrive\OneDrive.exe" /background',
              chemin=r"C:\Program Files\Microsoft OneDrive\OneDrive.exe", source="HKCU Run", actif=True, editeur="Microsoft Corporation", sig={"statut": "Valid"}),
        _item(ctx="demarrage", id="reg|HKCU|Software\\Microsoft\\Windows\\CurrentVersion\\Run|Discord", nom="Discord", commande=U + r"\AppData\Local\Discord\Update.exe --processStart Discord.exe",
              chemin=U + r"\AppData\Local\Discord\Update.exe", source="HKCU Run", actif=True, editeur="Discord Inc.", sig={"statut": "Valid"}),
        _item(ctx="demarrage", id="reg|HKCU|Software\\Microsoft\\Windows\\CurrentVersion\\Run|SysHelper", nom="SysHelper", commande=U + r"\AppData\Local\Temp\svchost.exe -silent",
              chemin=U + r"\AppData\Local\Temp\svchost.exe", source="HKCU Run", actif=True, editeur="", sig={"statut": "NotSigned"}),
        _item(ctx="demarrage", id="reg|HKLM|Software\\Microsoft\\Windows\\CurrentVersion\\Run|RtkAudUService", nom="RtkAudUService", commande=r"C:\Windows\System32\RtkAudUService64.exe -background",
              chemin=r"C:\Windows\System32\RtkAudUService64.exe", source="HKLM Run", actif=True, editeur="Realtek Semiconductor", sig={"statut": "Valid"}),
        _item(ctx="demarrage", id="dossier|HKCU|agent.lnk", nom="agent-autonome.lnk", commande=r"C:\Program Files\nodejs\node.exe " + U + r"\agents\boucle.js",
              chemin=r"C:\Program Files\nodejs\node.exe", source="Dossier Démarrage (toi)", actif=True, editeur="Node.js", sig={"statut": "Valid"}),
    ]
    tch = [
        {"id": "tache|\\|MiseAJourAuto", "nom": "MiseAJourAuto", "chemin_tache": "\\", "etat": "Ready", "auteur": "", "cache": True,
         "actions": [{"exe": "powershell.exe", "args": "-w hidden -ep bypass -File " + U + r"\AppData\Roaming\upd\run.ps1", "chemin": r"C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe", "existe": True}],
         "declencheurs": [{"type": "MSFT_TaskTimeTrigger", "repet": "PT5M"}], "derniere": "11/12/2026 19:20", "prochaine": "11/12/2026 19:25"},
        {"id": "tache|\\|GoogleUpdateTaskMachineUA", "nom": "GoogleUpdateTaskMachineUA", "chemin_tache": "\\", "etat": "Ready", "auteur": "Google LLC", "cache": False,
         "actions": [{"exe": r"C:\Program Files (x86)\Google\Update\GoogleUpdate.exe", "args": "/ua /installsource scheduler", "chemin": r"C:\Program Files (x86)\Google\Update\GoogleUpdate.exe", "existe": True, "signature": {"statut": "Valid"}, "editeur": "Google LLC"}],
         "declencheurs": [{"type": "MSFT_TaskDailyTrigger", "repet": "PT1H"}], "derniere": "11/12/2026 18:00", "prochaine": "11/12/2026 19:00"},
        {"id": "tache|\\Agents\\|Clipia-agents", "nom": "Clipia-agents", "chemin_tache": "\\Agents\\", "etat": "Running", "auteur": "Fab", "cache": False,
         "actions": [{"exe": "cmd.exe", "args": "/c " + U + r"\agents\lancer.bat", "chemin": r"C:\Windows\System32\cmd.exe", "existe": True}],
         "declencheurs": [{"type": "MSFT_TaskTimeTrigger", "repet": "PT10M"}], "derniere": "11/12/2026 19:10", "prochaine": "11/12/2026 19:30"},
    ]
    for t in tch:
        t["niveau"], t["raisons"] = regles.analyser_tache(t)
        t["commande"] = " ; ".join((a["exe"] + " " + a.get("args", "")).strip() for a in t["actions"])
        q, c, g = connus.decrire(t["nom"], t["commande"], t["auteur"])
        t.update(quoi=q or "Tâche lancée automatiquement par Windows à certains moments.", casse=c or connus.TEXTE_CASSE["tache"], a_garder=g, actif=t["etat"] != "Disabled")
    srv = [_item(ctx="service", id="service|OllamaSvc", nom="OllamaSvc", affichage="Ollama", etat="Running", demarrage="Auto", chemin=U + r"\AppData\Local\Programs\Ollama\ollama.exe",
                 commande=U + r"\AppData\Local\Programs\Ollama\ollama.exe serve", editeur="Ollama", sig={"statut": "Valid"}, actif=True),
           _item(ctx="service", id="service|WinDataSync", nom="WinDataSync", affichage="Windows Data Sync", etat="Running", demarrage="Auto", chemin=r"C:\ProgramData\wds.exe",
                 commande=r"C:\ProgramData\wds.exe -k", editeur="", sig={"statut": "NotSigned"}, actif=True)]
    proc = [
        _item(ctx="processus", id="proc|4412|powershell.exe", pid=4412, ppid=1200, nom="powershell.exe", nom_exe="powershell.exe", parent="svchost.exe", chemin=r"C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe",
              ligne="powershell.exe -w hidden -ep bypass -File " + U + r"\AppData\Roaming\upd\run.ps1", memoire=85 * M, debut="11/12 19:20", script=True),
        _item(ctx="processus", id="proc|5120|node.exe", pid=5120, ppid=3300, nom="node.exe", nom_exe="node.exe", parent="cmd.exe", chemin=r"C:\Program Files\nodejs\node.exe",
              ligne=r'"C:\Program Files\nodejs\node.exe" ' + U + r"\agents\boucle.js --toujours", memoire=420 * M, debut="11/12 08:02", script=True),
        _item(ctx="processus", id="proc|3300|cmd.exe", pid=3300, ppid=900, nom="cmd.exe", nom_exe="cmd.exe", parent="taskeng.exe", chemin=r"C:\Windows\System32\cmd.exe",
              ligne="cmd.exe /c " + U + r"\agents\lancer.bat", memoire=4 * M, debut="11/12 08:01", script=True),
        _item(ctx="processus", id="proc|7788|chrome.exe", pid=7788, ppid=6000, nom="chrome.exe", nom_exe="chrome.exe", parent="explorer.exe", chemin=r"C:\Program Files\Google\Chrome\Application\chrome.exe",
              ligne="chrome.exe", memoire=610 * M, debut="11/12 09:15", script=False),
    ]
    for p in proc:
        p["protege"] = False
    progs = [{"id": "prog|HKCU|x|Ollama", "nom": "Ollama", "editeur": "Ollama", "version": "0.13", "taille": 2 * G, "date": "02/12/2026", "desinstall": "x", "quoi": connus.decrire("ollama")[0], "casse": connus.TEXTE_CASSE["programme"], "niveau": "ok", "raisons": []},
             {"id": "prog|HKLM|x|PDFPro", "nom": "PDF Pro Converter Free", "editeur": "Inconnu", "version": "1.2", "taille": 180 * M, "date": "28/11/2026", "desinstall": "x", "quoi": "", "casse": connus.TEXTE_CASSE["programme"], "niveau": "ok", "raisons": []},
             {"id": "prog|HKLM|x|Chrome", "nom": "Google Chrome", "editeur": "Google LLC", "version": "143", "taille": 600 * M, "date": "15/10/2026", "desinstall": "x", "quoi": "", "casse": connus.TEXTE_CASSE["programme"], "niveau": "ok", "raisons": []}]
    net = []
    tailles = {"temp_utilisateur": 14.2 * G, "temp_windows": 1.1 * G, "corbeille": 3.4 * G, "caches_navigateurs": 2.2 * G, "mises_a_jour": 4.8 * G,
               "optimisation_distribution": 1.3 * G, "rapports_erreurs": 6.1 * G, "journaux": 9.7 * G, "miniatures": 210 * M, "winsxs": None, "hibernation": 6.4 * G}
    for cid, titre, quoi, casse, sur in nettoyage.CATEGORIES:
        net.append({"id": "nettoyer|" + cid, "cat": cid, "nom": titre, "quoi": quoi, "casse": casse, "sur": sur, "taille": tailles[cid], "niveau": "ok", "raisons": []})
    res = {
        "demo": True, "debut": "11/12/2026 19:30", "fin": "11/12/2026 19:34",
        "systeme": {"os": "Microsoft Windows 11 Famille 10.0.26100 (DÉMO)", "machine": "PC-DEMO", "admin": True, "ram": 16 * G, "ram_libre": 5 * G, "demarre": "2026-12-11T08:00:00",
                    "fabricant": "Démo", "modele": "Portable", "disques": [{"lettre": "C:", "nom": "Windows", "total": 476 * G, "libre": 9.3 * G}, {"lettre": "D:", "nom": "Données", "total": 931 * G, "libre": 512 * G}]},
        "nettoyage": net, "demarrage": dem, "taches": tch, "services": srv, "processus": proc, "programmes": progs,
        "defender": {"present": True, "antivirus": True, "temps_reel": True, "service": True, "mode": "Normal", "age_signatures": 0, "maj_signatures": "11/12/2026 07:58",
                     "dernier_rapide": "09/12/2026 12:01", "dernier_complet": "", "protection_falsification": True, "antivirus_installes": [{"nom": "Windows Defender", "etat": 397568}],
                     "detections": [{"id": "1", "nom": "PUA:Win32/Presenoker", "gravite": 1, "actif": False, "quand": "28/11/2026 21:14", "fichiers": ["file:_" + U + r"\Downloads\PDFProSetup.exe"], "statut": 3, "reussi": True}]},
        "journaux": [{"chemin": r"C:\Windows\Logs\CBS\CBS.log", "taille": 7.9 * G}, {"chemin": U + r"\AppData\Local\Temp\agent-boucle.log", "taille": 11.6 * G}],
        "disque": {"racine": "C:\\", "nb_fichiers": 512344, "partiel": False, "duree": 94, "total_compte": 455 * G,
                   "niveau1": [{"chemin": r"C:\Users", "taille": 260 * G}, {"chemin": r"C:\Windows", "taille": 38 * G}, {"chemin": r"C:\Program Files", "taille": 31 * G}, {"chemin": r"C:\ProgramData", "taille": 22 * G}, {"chemin": r"C:\pagefile.sys", "taille": 8 * G}],
                   "dossiers": [{"chemin": U + r"\AppData", "taille": 141 * G}, {"chemin": U + r"\AppData\Local", "taille": 118 * G}, {"chemin": U + r"\AppData\Local\Temp", "taille": 14 * G}, {"chemin": U + r"\.ollama\models", "taille": 46 * G}, {"chemin": U + r"\Videos", "taille": 33 * G}],
                   "fichiers": [{"chemin": U + r"\AppData\Local\Temp\agent-boucle.log", "taille": 11.6 * G, "modifie": "11/12/2026 19:29"}, {"chemin": r"C:\Windows\Logs\CBS\CBS.log", "taille": 7.9 * G, "modifie": "11/12/2026 18:02"}, {"chemin": U + r"\Videos\clip-final.mp4", "taille": 2.1 * G, "modifie": "05/12/2026 10:12"}],
                   "recents": [{"chemin": U + r"\AppData\Local\Temp\agent-boucle.log", "taille": 11.6 * G, "modifie": "11/12/2026 19:29"}, {"chemin": U + r"\agents\captures\cap-1932.png.tmp", "taille": 640 * M, "modifie": "11/12/2026 19:32"}]},
        "erreurs": {},
    }
    import collecte
    res["suspects"] = collecte.liste_suspects(res)
    return res


def surveillance(duree):
    ev = [{"heure": "19:35:0%d" % i, "nom": "cmd.exe", "pid": 9000 + i, "ppid": 1200, "ligne": r"cmd.exe /c C:\Users\Fab\agents\lancer.bat", "chemin": r"C:\Windows\System32\cmd.exe",
           "parent": "svchost.exe", "parent_chemin": r"C:\Windows\System32\svchost.exe"} for i in range(3)]
    ev.append({"heure": "19:36:12", "nom": "powershell.exe", "pid": 9100, "ppid": 1200, "ligne": r"powershell.exe -w hidden -ep bypass -File C:\Users\Fab\AppData\Roaming\upd\run.ps1",
               "chemin": r"C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe", "parent": "svchost.exe", "parent_chemin": r"C:\Windows\System32\svchost.exe"})
    for e in ev:
        e["niveau"], e["raisons"] = regles.analyser(e["chemin"], e["ligne"], nom=e["nom"], contexte="processus")
    return {"duree": duree, "mode": "démo", "evenements": ev, "resume": regles.resumer_surveillance(ev)}
