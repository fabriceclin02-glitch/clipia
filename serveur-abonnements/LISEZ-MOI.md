# Encaisser les abonnements Clipia X10 Ultra avec Stripe (gratuit à installer)

Chemin d'un client : **Clipia → Mon abonnement → S'abonner** → page de paiement Stripe →
page « Merci » de ce petit serveur, qui affiche son **code d'abonnement** → il le colle dans Clipia.
Chaque mois, Clipia propose « Récupérer mon code du mois » : le serveur vérifie chez Stripe que
l'abonnement est toujours payé et donne le code suivant. Aucune base de données, aucun coût d'hébergement.

Sans ce serveur, ça marche aussi à la main : après chaque paiement, Fab fabrique le code avec
`node outils/abonnement.mjs pro client@mail.fr 31` et l'envoie par e-mail.

## 1. Stripe (tableau de bord, mode Test d'abord)

1. **Produits** → créer 3 produits, chacun avec un prix **récurrent mensuel** en EUR :
   - « Clipia X10 Départ » 5,00 € — métadonnées `plan = depart`, `app = clipia-x10`
   - « Clipia X10 Pro » 19,00 € — `plan = pro`, `app = clipia-x10`
   - « Clipia X10 Ultra » 49,00 € — `plan = ultra`, `app = clipia-x10`
   (le tableau de bord des applications reconnaît ces métadonnées.)
2. **Payment Links** → un lien par produit. Dans « Après le paiement » : *Ne pas afficher de page de confirmation*
   → rediriger vers `https://clipia-abonnements.<ton-compte>.workers.dev/merci?session_id={CHECKOUT_SESSION_ID}`.
   Coche « Exiger l'acceptation des conditions » et mets l'adresse des CGV :
   `https://fabriceclin02-glitch.github.io/clipia/app-plus/docs/cgv.html`.
3. **Paramètres → Facturation → Portail client** : activer (annulation d'abonnement, changement de carte),
   copier le **lien de connexion** (`https://billing.stripe.com/p/login/…`).
4. **Développeurs → Clés API** : créer une **clé restreinte** avec en *lecture* : Checkout Sessions, Customers,
   Subscriptions, Products, Prices. Elle ne sert qu'au serveur (étape 2), jamais dans l'appli ni sur GitHub.

## 2. Cloudflare Worker (compte gratuit, sans carte)

1. dash.cloudflare.com → Workers & Pages → Create → Worker « clipia-abonnements » → coller `worker.js` → Deploy.
2. Settings → Variables and Secrets :
   - Secret `STRIPE_SECRET_KEY` = la clé restreinte Stripe (étape 1.4)
   - Secret `CLIPIA_ABO_CLE_PRIVEE` = le champ `cle` du fichier `Clipia-ABONNEMENTS-CLE-PRIVEE.json`
     (dans les fichiers du projet Claude, dossier `cle-abonnements/` ; à garder secret)
   - Texte `APP` = `https://fabriceclin02-glitch.github.io/clipia/app-plus/`
   - (facultatif) Secret `RESEND_KEY` + texte `MAIL_DE` pour envoyer le code par e-mail (Resend : 3 000 e-mails/mois gratuits, demande un nom de domaine).
3. Ouvrir `https://clipia-abonnements.<ton-compte>.workers.dev/` : doit afficher `"ok": true`.

## 3. Brancher l'appli

Dans `app-plus/js/abonnements-config.js` :
- `lien` de chaque formule = son Payment Link Stripe ;
- `serveur` = `https://clipia-abonnements.<ton-compte>.workers.dev` ;
- `portailClient` = le lien du portail client ;
- `vendeur.siret`, `vendeur.statut` ;
- quand tout est testé en mode Test puis en réel : `verrou: true`.

## Tester (mode Test de Stripe)

Carte `4242 4242 4242 4242`, date future, CVC au choix → la page Merci doit afficher un code `CLIPA-…`,
et ce code + l'e-mail saisi doivent activer la formule dans Clipia.

## Ce qui a été testé ici (13 déc. 2026)

- Testé : fabrication et vérification des codes (outil, serveur, appli), refus d'un code pour un autre e-mail,
  page Merci et renouvellement avec un **faux Stripe** (réponses imitées), dans Node 22.
- Non testé : le vrai Stripe (api.stripe.com bloqué depuis l'atelier), le vrai Cloudflare, l'envoi d'e-mails.
