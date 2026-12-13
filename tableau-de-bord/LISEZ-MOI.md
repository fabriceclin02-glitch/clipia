# Tableau de bord Clipia

Adresse (après fusion dans `main`) : https://fabriceclin02-glitch.github.io/clipia/tableau-de-bord/

Installable comme une application : bouton « Installer l'app » (Chrome, Edge, Android), ou Partager → « Sur l'écran d'accueil » (iPhone, Safari).

## Ce qu'il fait
- **Applications** : pour chaque application de `applications.json`, site en ligne ou non, dernière modification, compilation GitHub, dernière version et nombre de téléchargements, demandes de modification en attente, et les chiffres Stripe si une clé est au coffre.
- **Audits** : vérifie le site (titre, description, téléphone, icône, installation, images, liens cassés, poids), les fichiers à télécharger, le dépôt (README, licence, sécurité, compilation) et cherche des clés oubliées dans le code. Rien n'est modifié. « Copier le rapport » prépare un texte à donner à Claude pour un audit approfondi.
- **Paiements** : une clé Stripe **restreinte en lecture seule** par plateforme (la clé secrète `sk_…` est refusée), les liens de paiement des abonnements, et les chiffres : solde, encaissé sur 30 jours, abonnés actifs, revenu mensuel récurrent.
- **E-mails** : un fournisseur et une clé API par plateforme. L'envoi se fait dans l'application elle-même (WebRénov Équipe : Réglages → Envoi des e-mails).
- **Coffre-fort** : les clés sont chiffrées sur l'appareil (AES-GCM, phrase secrète, PBKDF2 310 000 tours), jamais dans le dépôt. Sauvegarde chiffrée téléchargeable.

## Créer la clé Stripe restreinte
Stripe → Développeurs → Clés API → « Créer une clé restreinte » → mettre en **Lecture** : Charges, Subscriptions, Balance, Products, Prices. Le reste : Aucun.

## Ajouter une application
Ajouter un bloc dans `applications.json` (identifiant, nom, site, dépôt, dossier, motif des versions). Aucune clé dans ce fichier.
