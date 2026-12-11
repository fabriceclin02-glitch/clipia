# -*- coding: utf-8 -*-
"""Petite base de programmes connus : ce que c'est, et ce que ca casse si on l'enleve.
On cherche un mot-cle dans le nom, la commande ou l'editeur (en minuscules)."""

CONNUS = [
    # (mots-cles, ce que c'est, ce que ca casse, a_garder)
    (("securityhealth", "windows defender", "msmpeng", "windows security"), "Sécurité Windows / Microsoft Defender (la protection intégrée).", "Ton PC ne serait plus protégé. À garder.", True),
    (("realtek", "rtkaud", "rthdvcpl"), "Pilote audio Realtek (son, prise casque).", "Le son ou la détection du casque peuvent ne plus marcher. Plutôt à garder.", True),
    (("synaptics", "syntp", "etdctrl", "elantech", "elan smart", "precision touchpad"), "Pilote du pavé tactile.", "Les gestes du pavé tactile (défilement à deux doigts) peuvent ne plus marcher. À garder sur un portable.", True),
    (("nvidia", "nvcontainer", "nvdisplay"), "Pilote ou utilitaire de carte graphique NVIDIA.", "Le pilote reste, seuls les outils NVIDIA (mises à jour, enregistrement) ne démarrent plus.", False),
    (("amd software", "radeonsoftware", "radeon", "cncmd"), "Logiciel de carte graphique AMD Radeon.", "Le pilote reste, seul le panneau AMD ne démarre plus.", False),
    (("igfx", "intel graphics", "intel(r) graphics"), "Utilitaire graphique Intel.", "Le pilote reste, seuls les raccourcis d'affichage Intel disparaissent.", False),
    (("onedrive",), "OneDrive : synchronise tes fichiers avec le cloud Microsoft.", "Tes fichiers ne se synchronisent plus tant que tu n'ouvres pas OneDrive à la main.", False),
    (("teams",), "Microsoft Teams (visioconférence, discussion).", "Teams ne s'ouvre plus tout seul ; tu l'ouvres à la main quand tu en as besoin.", False),
    (("discord",), "Discord (discussion, voix).", "Discord ne s'ouvre plus tout seul.", False),
    (("steam",), "Steam (jeux).", "Steam ne s'ouvre plus tout seul ; les jeux restent installés.", False),
    (("epicgames", "epic games"), "Epic Games Launcher (jeux).", "Le lanceur ne s'ouvre plus tout seul.", False),
    (("spotify",), "Spotify (musique).", "Spotify ne s'ouvre plus tout seul.", False),
    (("googleupdate", "google update", "googleupdater"), "Mises à jour automatiques de Google (Chrome).", "Chrome se met moins vite à jour tout seul. Garde-le si tu utilises Chrome.", False),
    (("microsoftedgeupdate", "edgeupdate"), "Mises à jour automatiques de Microsoft Edge.", "Edge se met moins vite à jour. Plutôt à garder.", True),
    (("adobe", "acrobat", "ccxprocess", "creative cloud", "adobegcclient"), "Outil d'Adobe (mises à jour, licence, Creative Cloud).", "Les logiciels Adobe restent, mais leurs mises à jour ou la vérification de licence peuvent attendre que tu les ouvres.", False),
    (("ccleaner",), "CCleaner (nettoyeur).", "CCleaner ne s'ouvre plus tout seul.", False),
    (("dropbox",), "Dropbox (synchronisation de fichiers).", "Tes fichiers Dropbox ne se synchronisent plus tout seuls.", False),
    (("zoom",), "Zoom (visioconférence).", "Zoom ne s'ouvre plus tout seul.", False),
    (("whatsapp",), "WhatsApp pour PC.", "WhatsApp ne s'ouvre plus tout seul.", False),
    (("ollama",), "Ollama : fait tourner des modèles d'IA en local (utilisé par Clipia).", "Les IA locales ne répondent plus tant que tu ne relances pas Ollama. Prend beaucoup de mémoire et de disque.", False),
    (("docker",), "Docker Desktop (conteneurs, utilisé par certains agents).", "Les conteneurs (agents, serveurs) ne démarrent plus tout seuls. Docker prend beaucoup de disque.", False),
    (("openclaw", "clawd"), "OpenClaw : agent IA autonome.", "L'agent ne tourne plus en arrière-plan.", False),
    (("clipia",), "Un composant de Clipia.", "La partie de Clipia concernée ne démarre plus toute seule.", False),
    (("webrenov",), "Web Rénov Équipe (agents).", "Les agents ne démarrent plus tout seuls.", False),
    (("node.exe", "npm", "npx"), "Un programme écrit en Node.js (souvent un agent, un serveur ou un outil de développeur).", "Le programme ou l'agent qu'il fait tourner s'arrête.", False),
    (("python", "pythonw"), "Un script Python (souvent un agent ou un outil).", "Le script s'arrête.", False),
    (("java", "javaw"), "Un programme Java.", "Le programme Java s'arrête.", False),
    (("logitech", "lghub", "logioptions"), "Logiciel Logitech (souris, clavier, casque).", "Les boutons personnalisés de ta souris ou ton clavier ne marchent plus.", False),
    (("hp ", "hpsupport", "hptouchpoint", "hp inc"), "Utilitaire HP (assistance, imprimante).", "Les notifications d'assistance HP s'arrêtent ; l'imprimante marche en général toujours.", False),
    (("lenovo", "vantage"), "Utilitaire Lenovo.", "Les réglages Lenovo (batterie, mises à jour) ne démarrent plus tout seuls.", False),
    (("asus", "armoury"), "Utilitaire ASUS.", "Les réglages ASUS (éclairage, ventilateurs) ne démarrent plus tout seuls.", False),
    (("avast", "avg", "norton", "mcafee", "kaspersky", "bitdefender", "eset", "malwarebytes"), "Un antivirus d'un autre éditeur.", "Ne le désactive pas comme ça : désinstalle-le proprement si tu veux revenir à Microsoft Defender.", True),
    (("utorrent", "bittorrent"), "Client torrent : télécharge et partage des fichiers, peut remplir le disque.", "Les téléchargements torrent s'arrêtent.", False),
]

TEXTE_CASSE = {
    "demarrage": "Le programme ne se lancera plus tout seul au démarrage. Tu pourras toujours l'ouvrir à la main, et le réactiver dans le Gestionnaire des tâches, onglet Démarrage.",
    "tache": "La tâche ne se lancera plus automatiquement. Souvent ce sont des mises à jour d'un logiciel. Réactivable dans le Planificateur de tâches.",
    "service": "Le service ne démarrera plus. Le logiciel qui l'a installé peut mal fonctionner (mises à jour, licence, matériel). Réactivable dans services.msc.",
    "processus": "Le programme s'arrête tout de suite. Ce qui n'est pas enregistré dedans est perdu. Il peut revenir au prochain démarrage.",
    "programme": "Le logiciel est retiré de l'ordinateur. Son propre désinstalleur s'ouvre et te pose ses questions.",
}


def decrire(*textes):
    """Renvoie (ce_que_c_est, ce_que_ca_casse, a_garder) ou (None, None, False)."""
    t = " ".join(x for x in textes if x).lower()
    for mots, quoi, casse, garder in CONNUS:
        if any(m in t for m in mots):
            return quoi, casse, garder
    return None, None, False
