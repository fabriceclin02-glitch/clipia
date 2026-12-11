# -*- coding: utf-8 -*-
"""Tests de la logique (sans Windows) : python tests/test_regles.py"""
import os, sys, json
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app"))
import regles, connus, demo, rapport, winutil

def t(cond, msg):
    if not cond:
        raise AssertionError(msg)
    print("ok -", msg)

n, r = regles.analyser(r"C:\Users\A\AppData\Local\Temp\svchost.exe", "", signature={"statut": "NotSigned"}, contexte="demarrage")
t(n == "suspect", "faux svchost dans Temp = suspect")
n, r = regles.analyser(r"C:\Program Files\Google\Chrome\Application\chrome.exe", "chrome.exe", signature={"statut": "Valid"}, editeur="Google LLC", contexte="demarrage")
t(n == "ok", "Chrome signé dans Program Files = normal")
n, r = regles.analyser(r"C:\Windows\System32\svchost.exe", "svchost.exe -k netsvcs", nom="svchost.exe", contexte="processus")
t(n == "ok", "vrai svchost = normal")
n, r = regles.analyser(r"C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe", "powershell -w hidden -enc SQBFAFgAIAAoAE4AZQB3AC0ATwBiAGoAZQBjAHQAIABOAGUAdAAuAFcAZQBiAEMAbABpAGUAbgB0ACkA", contexte="processus")
t(n == "suspect", "PowerShell caché + encodé = suspect")
n, r = regles.analyser(r"C:\Users\A\AppData\Local\Programs\Ollama\ollama.exe", "ollama serve", signature={"statut": "Valid"}, editeur="Ollama", contexte="service")
t(n == "ok", "Ollama signé dans Programs = normal")
n, r = regles.analyser(r"C:\X\absent.exe", "", existe=False, contexte="demarrage")
t(n == "info" and "orpheline" in r[0], "entrée orpheline = info")
t(regles.repetition_minutes("PT5M") == 5 and regles.repetition_minutes("PT1H") == 60 and regles.repetition_minutes("P1D") == 1440 and regles.repetition_minutes("") is None, "durées de répétition")
tache = {"actions": [{"exe": "cmd.exe", "args": "/c x.bat", "chemin": r"C:\Windows\System32\cmd.exe"}], "declencheurs": [{"repet": "PT2M"}], "cache": False}
n, r = regles.analyser_tache(tache)
t(n in ("a_verifier", "suspect") and any("CMD" in x for x in r), "tâche cmd toutes les 2 min signalée comme cause des fenêtres CMD")
tache = {"actions": [{"exe": r"C:\Program Files (x86)\Google\Update\GoogleUpdate.exe", "args": "/ua", "chemin": r"C:\Program Files (x86)\Google\Update\GoogleUpdate.exe", "signature": {"statut": "Valid"}, "editeur": "Google LLC"}], "declencheurs": [{"repet": "PT1H"}]}
n, r = regles.analyser_tache(tache)
t(n in ("ok", "info"), "mise à jour Google horaire = pas suspecte")
t(regles.est_perso(r"C:\Users\A\Documents\x.docx") and regles.est_perso(r"C:\Users\A\Desktop\a.txt") and not regles.est_perso(r"C:\Users\A\AppData\Local\Temp\a.log"), "détection des dossiers personnels")
t(regles.dans_systeme(r"C:\Windows\System32\cmd.exe") and not regles.dans_systeme(r"C:\Windows\Temp\x.exe"), "dossiers système")
res = regles.resumer_surveillance([{"nom": "cmd.exe", "parent": "svchost.exe", "ligne": "a"}, {"nom": "cmd.exe", "parent": "svchost.exe", "ligne": "a"}, {"nom": "notepad.exe", "parent": "explorer.exe"}])
t(len(res) == 1 and res[0]["nb"] == 2 and res[0]["recurrent"], "regroupement des consoles par parent")
t(connus.decrire("OneDrive.exe")[0].startswith("OneDrive") and connus.decrire(r"C:\Windows\amd64\x.exe")[0] is None, "base des programmes connus")
t(winutil.exe_de_commande('"C:\\Program Files\\A b\\x.exe" -m') == "C:\\Program Files\\A b\\x.exe", "chemin entre guillemets")
t(winutil.exe_de_commande("C:\\Users\\f\\AppData\\Roaming\\z.exe /silent") == "C:\\Users\\f\\AppData\\Roaming\\z.exe", "chemin sans guillemets")
s = demo.scan()
h = rapport.construire_html(s)
t("rapport d'audit" in h and "n'est pas un antivirus" in h and "SysHelper" in h, "rapport HTML complet")
t(not any(w in h.lower() for w in ("virus détecté", "menaces détectées :", "infecté")), "pas de langage alarmiste dans le rapport")
print("TOUS LES TESTS PASSENT")
