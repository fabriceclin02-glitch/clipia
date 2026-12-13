/* Formules de Clipia X10 Ultra — Fab modifie ici prix, jetons et liens Stripe. Fichier script (pas .json) pour marcher aussi dans l'APK (file://). */
window.CLIPIA_ABOS={
  "_aide": "Formules de Clipia X10 Ultra. Fab modifie ici les prix, les jetons et les liens Stripe (Payment Links). verrou=false : l'app compte les jetons et le temps mais ne bloque personne. Mettre verrou=true seulement quand les liens Stripe sont remplis et testés.",
  "version": 1,
  "verrou": false,
  "essaiJours": 0,
  "vendeur": {
    "nom": "M. Clin Fabrice",
    "ville": "Flize 08160",
    "email": "fabriceclin02@gmail.com",
    "siret": "",
    "statut": "à compléter (ex. entrepreneur individuel, SIRET)"
  },
  "serveur": "",
  "portailClient": "",
  "temps": {
    "heuresParCycle": 7,
    "pauseHeures": 3,
    "inactiviteMinutes": 2
  },
  "couts": {
    "message": 1,
    "image": 4,
    "mcp": 2,
    "objet3d": 10,
    "musique": 8,
    "video": 15,
    "agent": 1
  },
  "formules": [
    {
      "id": "depart",
      "nom": "Départ",
      "prix": 5,
      "jetons": 1000,
      "agents": 3,
      "mcp": 3,
      "moteurs": ["libre", "pollinations", "gemini", "groq", "ollama", "fcml", "hub", "pc"],
      "outils": ["chat", "coffre", "projets", "mega", "cerveaux", "compat", "intro", "installer", "doc", "abonnement", "communaute", "mcp", "hub", "logiciels"],
      "lien": "",
      "resume": "Pour démarrer : conversation, voix, images, projets."
    },
    {
      "id": "pro",
      "nom": "Pro",
      "prix": 19,
      "jetons": 5000,
      "agents": 10,
      "mcp": 15,
      "moteurs": ["libre", "pollinations", "gemini", "groq", "ollama", "fcml", "hub", "pc", "openrouter", "zai"],
      "outils": ["*"],
      "lien": "",
      "resume": "Moins de limites + Studio (vidéo, chanson, 3D), automatisation, agent Conseil, enregistrement d'écran."
    },
    {
      "id": "ultra",
      "nom": "Ultra",
      "prix": 49,
      "jetons": 15000,
      "agents": 999,
      "mcp": 999,
      "moteurs": ["*"],
      "outils": ["*"],
      "payants": true,
      "lien": "",
      "resume": "Tous les connecteurs MCP, tous les modèles listés (gratuits et payants, avec ta propre clé API), agents illimités."
    }
  ]
}
;
