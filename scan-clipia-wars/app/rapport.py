# -*- coding: utf-8 -*-
"""Rapport d'audit en HTML puis PDF (impression par Edge ou Chrome en mode invisible)."""
import datetime, html, os, tempfile, glob
from winutil import IS_WIN, lancer_cache, bureau
import actions

VERSION = "1.0.0"
NIV = {"suspect": "Suspect, à vérifier", "a_verifier": "À vérifier", "info": "Info", "ok": "Normal"}


def to(n):
    if n is None:
        return "?"
    n = float(n)
    for u in ("o", "Ko", "Mo", "Go", "To"):
        if n < 1024 or u == "To":
            return ("%.0f %s" if u in ("o", "Ko") else "%.1f %s") % (n, u)
        n /= 1024


def e(x):
    return html.escape(str(x if x is not None else ""))


def tableau(entetes, lignes):
    if not lignes:
        return "<p class='vide'>Rien à signaler.</p>"
    h = "<table><tr>" + "".join("<th>%s</th>" % e(x) for x in entetes) + "</tr>"
    for l in lignes:
        h += "<tr>" + "".join("<td>%s</td>" % c for c in l) + "</tr>"
    return h + "</table>"


def raisons(it):
    r = it.get("raisons") or []
    badge = "<span class='b %s'>%s</span>" % (it.get("niveau", "ok"), NIV.get(it.get("niveau"), ""))
    return badge + ("<ul>" + "".join("<li>%s</li>" % e(x) for x in r) + "</ul>" if r else "")


def construire_html(scan):
    s = scan.get("systeme") or {}
    d = scan.get("disque") or {}
    df = scan.get("defender") or {}
    parts = []
    disques = "".join("<li>%s %s : %s libres sur %s (%d %% plein)</li>" % (
        e(x.get("lettre")), e(x.get("nom") or ""), to(x.get("libre")), to(x.get("total")),
        round(100 - 100 * (x.get("libre") or 0) / max(1, x.get("total") or 1))) for x in s.get("disques") or [])
    parts.append("<h2>1. L'ordinateur</h2><p>%s · %s %s · mémoire %s · démarré le %s · %s</p><ul>%s</ul>" % (
        e(s.get("os")), e(s.get("fabricant") or ""), e(s.get("modele") or ""), to(s.get("ram")), e(s.get("demarre") or "?"),
        "lancé en administrateur" if s.get("admin") else "lancé SANS droits administrateur (certaines parties limitées)", disques))
    sus = scan.get("suspects") or []
    parts.append("<h2>2. Éléments suspects, à vérifier (%d)</h2><p class='note'>Ce ne sont pas des virus confirmés : ce sont des indices expliqués. Vérifie chaque élément avant d'agir.</p>" % len(sus) +
                 tableau(["Où", "Nom", "Chemin", "Pourquoi"], [[e(x["categorie"]), e(x["nom"]), "<code>%s</code>" % e(x["chemin"]), raisons(x)] for x in sus]))
    etat = "activé" if df.get("antivirus") else "désactivé ou remplacé par un autre antivirus"
    det = df.get("detections") or []
    parts.append("<h2>3. Microsoft Defender</h2><p>Antivirus : <b>%s</b> · protection en temps réel : <b>%s</b> · signatures du %s · dernière analyse rapide : %s · dernière analyse complète : %s</p>" % (
        etat, "oui" if df.get("temps_reel") else "non", e(df.get("maj_signatures") or "?"), e(df.get("dernier_rapide") or "jamais"), e(df.get("dernier_complet") or "jamais")) +
        "<p>Détections enregistrées par Defender : %d</p>" % len(det) +
        tableau(["Date", "Nom", "Fichiers", "Traité"], [[e(x.get("quand")), e(x.get("nom")), "<br>".join(e(f) for f in x.get("fichiers") or []), "oui" if x.get("reussi") else "non"] for x in det]))
    net = scan.get("nettoyage") or []
    parts.append("<h2>4. Place récupérable</h2>" + tableau(["Catégorie", "Taille", "Ce que ça casse"], [[e(x["nom"]), to(x.get("taille")) if x.get("taille") is not None else "variable", e(x["casse"])] for x in net]))
    parts.append("<h2>5. Plus gros dossiers</h2><p>%s fichiers comptés en %s s%s.</p>" % (d.get("nb_fichiers", "?"), d.get("duree", "?"), " (comptage arrêté avant la fin)" if d.get("partiel") else "") +
                 tableau(["Dossier", "Taille"], [["<code>%s</code>" % e(x["chemin"]), to(x["taille"])] for x in (d.get("niveau1") or [])[:12] + (d.get("dossiers") or [])[:20]]))
    parts.append("<h3>Fichiers de plus de 100 Mo</h3>" + tableau(["Fichier", "Taille", "Modifié"], [["<code>%s</code>" % e(x["chemin"]), to(x["taille"]), e(x["modifie"])] for x in d.get("fichiers") or []]))
    parts.append("<h3>Gros fichiers créés ou modifiés ces 3 derniers jours (disque qui se remplit)</h3>" + tableau(["Fichier", "Taille", "Modifié"], [["<code>%s</code>" % e(x["chemin"]), to(x["taille"]), e(x["modifie"])] for x in d.get("recents") or []]))
    parts.append("<h2>6. Programmes au démarrage</h2>" + tableau(["Nom", "Commande", "Actif", "Avis"], [[e(x["nom"]), "<code>%s</code>" % e(x.get("commande")), "oui" if x.get("actif") else "non", raisons(x)] for x in scan.get("demarrage") or []]))
    parts.append("<h2>7. Tâches planifiées (hors Microsoft)</h2>" + tableau(["Tâche", "Lance", "État", "Avis"], [[e((x.get("chemin_tache") or "") + (x.get("nom") or "")), "<code>%s</code>" % e(x.get("commande")), e(x.get("etat")), raisons(x)] for x in scan.get("taches") or []]))
    parts.append("<h2>8. Services non Microsoft</h2>" + tableau(["Service", "Programme", "État", "Avis"], [[e(x.get("affichage") or x.get("nom")), "<code>%s</code>" % e(x.get("chemin")), e("%s / %s" % (x.get("etat"), x.get("demarrage"))), raisons(x)] for x in scan.get("services") or []]))
    proc = [p for p in scan.get("processus") or [] if p.get("script") or p.get("niveau") in ("suspect", "a_verifier")]
    parts.append("<h2>9. Scripts et processus à regarder</h2>" + tableau(["Programme", "Lancé par", "Ligne de commande", "Avis"], [[e(p.get("nom")), e(p.get("parent")), "<code>%s</code>" % e(p.get("ligne")), raisons(p)] for p in proc]))
    sv = scan.get("surveillance")
    if sv:
        parts.append("<h2>10. Fenêtres de commande qui s'ouvrent seules (surveillance de %s s)</h2>" % sv.get("duree") +
                     tableau(["Programme", "Ouvert par", "Fois", "Exemple"], [[e(g["nom"]), "%s<br><code>%s</code>" % (e(g["parent"]), e(g["parent_chemin"])), str(g["nb"]), "<code>%s</code>" % e((g.get("exemples") or [""])[0])] for g in sv.get("resume") or []]))
    j = actions.lire_journal(200)
    parts.append("<h2>Journal des actions</h2>" + ("<pre>%s</pre>" % e("\n".join(j)) if j else "<p class='vide'>Aucune action faite pour l'instant.</p>"))
    if scan.get("erreurs"):
        parts.append("<h2>Parties du scan en erreur</h2><ul>%s</ul>" % "".join("<li>%s : %s</li>" % (e(k), e(v)) for k, v in scan["erreurs"].items()))
    return """<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Rapport Scan Clipia Wars</title><style>
body{font:11pt/1.45 'Segoe UI',system-ui,sans-serif;color:#1a1d3a;margin:28px}
.ent{background:linear-gradient(135deg,#7c5cff,#2f8cff);color:#fff;padding:18px 22px;border-radius:14px}
.ent h1{margin:0;font-size:22pt}.ent p{margin:4px 0 0;opacity:.9}
h2{color:#4b36d6;border-bottom:2px solid #d9d3ff;padding-bottom:4px;margin-top:26px;page-break-after:avoid}
table{border-collapse:collapse;width:100%%;font-size:9pt;margin:8px 0}th,td{border:1px solid #d8dbee;padding:5px 7px;text-align:left;vertical-align:top}
th{background:#eef0ff}tr{page-break-inside:avoid}code{font:8pt Consolas,monospace;word-break:break-all;color:#333}
.b{display:inline-block;padding:1px 8px;border-radius:99px;font-size:8pt;font-weight:700}.suspect{background:#ffe1d6;color:#9b2c00}.a_verifier{background:#fff1c2;color:#7a5600}.info{background:#e3ecff;color:#24479b}.ok{background:#dcf7ea;color:#106b44}
ul{margin:4px 0 0 16px;padding:0}.note{background:#f4f2ff;border-left:4px solid #7c5cff;padding:8px 12px}.vide{color:#777}pre{font-size:8pt;white-space:pre-wrap}
</style></head><body><div class="ent"><h1>Scan Clipia Wars — rapport d'audit</h1><p>Version %s · scan du %s · rapport créé le %s</p></div>
<p class="note"><b>À lire :</b> Scan Clipia Wars n'est pas un antivirus à signatures. Il signale des éléments suspects d'après des indices expliqués et s'appuie sur Microsoft Defender, déjà présent dans Windows, pour la recherche de virus. Rien n'est supprimé sans ton accord.</p>
%s</body></html>""" % (VERSION, e(scan.get("debut", "?")), datetime.datetime.now().strftime("%d/%m/%Y %H:%M"), "\n".join(parts))


def navigateur():
    if IS_WIN:
        cands = [os.path.join(os.environ.get(v, ""), r"Microsoft\Edge\Application\msedge.exe") for v in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA")]
        cands += [os.path.join(os.environ.get(v, ""), r"Google\Chrome\Application\chrome.exe") for v in ("ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA")]
    else:
        cands = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"]
    return next((c for c in cands if c and os.path.isfile(c)), None)


def exporter_pdf(scan, dossier=None):
    """Renvoie (chemin_pdf ou chemin_html, est_pdf)."""
    dossier = dossier or bureau()
    nom = "Rapport-Scan-Clipia-Wars_%s" % datetime.datetime.now().strftime("%Y-%m-%d_%H-%M")
    tmp = tempfile.mkdtemp(prefix="scw_rapport_")
    h = os.path.join(tmp, nom + ".html")
    with open(h, "w", encoding="utf-8") as f:
        f.write(construire_html(scan))
    pdf = os.path.join(dossier, nom + ".pdf")
    nav = navigateur()
    if nav:
        url = "file:///" + h.replace("\\", "/").lstrip("/")
        lancer_cache([nav, "--headless", "--disable-gpu", "--no-first-run", "--no-pdf-header-footer",
                      "--user-data-dir=" + os.path.join(tmp, "profil"), "--print-to-pdf=" + pdf, url], timeout=180)
        if os.path.isfile(pdf) and os.path.getsize(pdf) > 1000:
            return pdf, True
    copie = os.path.join(dossier, nom + ".html")
    with open(copie, "w", encoding="utf-8") as f:
        f.write(construire_html(scan))
    return copie, False
