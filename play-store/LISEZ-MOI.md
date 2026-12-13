# Publier Clipia X10 Ultra sur le Play Store

Préparé le 13 décembre 2026. Ce dossier liste ce que Google exige et ce qui est déjà prêt.
Rien n'est publié tant que Fab ne l'a pas fait lui-même dans la Play Console.

## Ce que Fab doit faire (personne ne peut le faire à sa place)

| Étape | Coût / délai | État |
|---|---|---|
| 1. Créer un compte développeur Google Play (play.google.com/console), vérifier son identité (pièce d'identité, adresse, téléphone) | **25 $ une seule fois** | à faire |
| 2. Compte **personnel** créé après nov. 2023 : **test fermé avec au moins 12 testeurs inscrits pendant 14 jours d'affilée** avant de pouvoir publier en production | 14 jours minimum | à faire |
| 3. Remplir les informations vendeur (statut, SIRET, adresse) dans les CGV et les mentions légales (`app-plus/docs/`) | — | à compléter |
| 4. Adhérer à un **médiateur de la consommation** (obligatoire pour vendre à des particuliers) | souvent payant (quelques dizaines d'€/an) | à faire |
| 5. Faire relire CGV, CGU et politique de confidentialité par un professionnel | — | conseillé |
| 6. Créer les 3 produits et les 3 Payment Links dans Stripe (voir `serveur-abonnements/LISEZ-MOI.md`) | gratuit (Stripe prend ~1,5 % + 0,25 €) | à faire |
| 7. Dans la Play Console : déclarer le **programme de facturation alternative** (paiement Stripe) pour l'Espace économique européen | Google prend **10 %** des abonnements | à faire |

## Ce qui est prêt dans le dépôt

- **Paquet .aab** : workflow `.github/workflows/play-store-x10.yml` (Actions → « Construire le paquet Play Store » → Run workflow). Il fabrique `android-x10/sortie-play/Clipia-X10-Ultra-10.4.0-play-non-signe.aab` et contrôle `controle.txt` (targetSdk 36, autorisations).
- **targetSdk 36** (exigé depuis le 31 août 2026) seulement pour la version Play (`-PplayStore`). L'APK habituelle reste en 34.
- **Autorisations refusées par Google retirées** de la version Play (`android-x10/app/src/play/AndroidManifest.xml`) : `SEND_SMS` (remplacé par l'appli SMS du téléphone) et `REQUEST_INSTALL_PACKAGES` (pas d'installation d'APK hors Play).
- **Écran bord à bord** (Android 15+) : l'interface reste hors des barres système.
- **Politique de confidentialité en ligne** (obligatoire) : `app-plus/docs/confidentialite.html`, publiée par GitHub Pages après fusion à :
  `https://fabriceclin02-glitch.github.io/clipia/app-plus/docs/confidentialite.html`
- **Page de suppression de compte** (obligatoire si on crée un compte) : `.../app-plus/docs/suppression-compte.html`
- **Contenu généré par les utilisateurs** (chat) : CGU + charte acceptées à l'inscription, 18 ans minimum, bouton Signaler, blocage, masquage par modérateurs ou après 3 signalements, suppression de ses messages et de son compte.
- **IA générative** : bouton ⚑ pour signaler une réponse de l'IA sans quitter l'appli, page « Intelligence artificielle : transparence ».
- Textes de la fiche : `fiche-store.md` ; réponses au formulaire « Sécurité des données » : `securite-donnees.md`.

## Signer le .aab (clé de chargement)

La clé X10 de Fab (`/mnt/project-files/cle-x10/`) sert de **clé de chargement** ; Google garde sa propre clé de signature (Play App Signing).

```
jarsigner -keystore clipia-x10.jks -signedjar Clipia-X10-Ultra-10.4.0-play.aab Clipia-X10-Ultra-10.4.0-play-non-signe.aab <alias>
```

## Formulaires de la Play Console (réponses proposées)

- **Public cible** : 18 ans et plus uniquement. Pas destinée aux enfants.
- **Classification du contenu (IARC)** : répondre « oui » à « les utilisateurs peuvent interagir / échanger du contenu » (chat) et « oui » au partage de contenus générés ; pas de violence, pas de jeux d'argent, pas d'achat de produits numériques par des enfants.
- **Annonces** : non (aucune publicité).
- **Accès à l'application** : fournir aux testeurs de Google un **code d'abonnement de test** (formule Ultra, 60 jours) fabriqué avec `node outils/abonnement.mjs ultra revue-play@clipia.app 60` et l'adresse e-mail correspondante. Ne jamais publier ce code dans le dépôt.
- **Applications d'actualité / santé / finance** : non concernée.
- **Autorisations sensibles** : `READ_CONTACTS` (appeler ou écrire à un contact à la demande) et `RECORD_AUDIO` (dictée, mot de réveil) : justifiées par une fonction visible, demandées au moment de l'usage.
- **Service d'assistant vocal** (`VoiceInteractionService`) : déclarer que Clipia peut être choisie comme assistant numérique par l'utilisateur.

## Points à surveiller

- Le chat passe par le réseau ouvert **Nostr** : les messages masqués dans Clipia restent lisibles dans d'autres applis Nostr. Google demande des « mesures de modération robustes » : si la Play Console refuse, il faudra un relais Nostr à nous avec filtrage (hébergement gratuit à étudier) ou désactiver le chat dans la version Play.
- Le **verrou des abonnements** (`app-plus/js/abonnements-config.js`, `verrou`) doit être passé à `true` seulement quand les liens Stripe sont remplis et testés.
- Les jetons et le compteur de 7 h sont tenus **sur l'appareil** : un utilisateur averti peut les remettre à zéro. Un vrai contrôle demanderait un serveur de comptes.
