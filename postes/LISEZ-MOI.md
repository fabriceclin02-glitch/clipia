# Postes des agents Clipia

Chaque agent (Codeur, Illustrateur, Chef…) reçoit **son propre petit ordinateur Linux**, isolé des autres :
un navigateur web, un terminal, un dossier de fichiers et, si tu veux, ta boîte mail en lecture seule.
Tout tourne sur **un seul serveur** (gratuit chez Oracle), avec un conteneur Docker par agent.
Le bouton 🖥 de l'onglet Agents montre l'écran du poste en direct.

```
Téléphone (app Clipia)
        │  https://xxxx.trycloudflare.com/codeur/…  + jeton du Codeur
        ▼
Tunnel Cloudflare (gratuit) ─► Porte d'entrée ─► poste « codeur »  (navigateur, terminal, fichiers)
                                              ├► poste « chef »
                                              └► … un poste par agent (11 en tout)
```

- Chaque poste a **son jeton** (mot de passe) : le jeton du Codeur n'ouvre pas le poste du Chef.
- Le navigateur d'un poste ne démarre que quand l'agent s'en sert, et s'endort après 10 minutes : un poste qui dort utilise moins de 10 Mo.
- Aucun port à ouvrir sur le serveur : c'est le tunnel qui sort vers Cloudflare.

---

## Variante rapide : Google Cloud (essai 300 $ sur 90 jours)

1. Active l'essai : https://console.cloud.google.com/freetrial (carte demandée, rien n'est prélevé automatiquement).
2. Crée le serveur : https://console.cloud.google.com/compute/instancesAdd (active l'API Compute Engine si on te le demande).
   Nom `postes`, région `europe-west9 (Paris)`, machine **E2 → e2-highmem-2** (2 processeurs, 16 Go),
   disque de démarrage **Ubuntu 24.04 LTS (x86/64)**, 30 Go. **Créer**.
3. Dans la liste des instances, bouton **SSH** : une fenêtre de terminal s'ouvre dans le navigateur.
4. Colle la commande de l'étape 2 ci-dessous, puis continue à l'étape 3 (relier l'app).

Au bout de 90 jours (ou 300 $ dépensés), Google arrête la machine : il faudra passer en compte payant (environ 80 à 90 $ par mois pour cette machine à Paris) ou déménager vers Oracle (gratuit).

---

## Étape 1 : créer le serveur gratuit chez Oracle (une seule fois)

1. Va sur **cloud.oracle.com/free** et crée un compte « Always Free ».
   - **Région d'origine** : prends la plus proche (ex. *France Central (Paris)* ou *France South (Marseille)*). Elle ne pourra plus changer.
   - Une carte bancaire est demandée pour vérifier ton identité. Rien n'est prélevé tant que tu restes dans les ressources gratuites.
2. Une fois connecté, ouvre **Cloud Shell** : l'icône `>_` en haut à droite de la console. Un terminal s'ouvre en bas.
   Colle cette ligne, puis appuie sur Entrée :
   ```
   ssh-keygen -t ed25519 -N "" -f ~/.ssh/id_ed25519 <<< y >/dev/null; cat ~/.ssh/id_ed25519.pub
   ```
   Copie la longue ligne qui commence par `ssh-ed25519` : c'est la « clé publique ».
3. Menu ☰ → **Compute** → **Instances** → **Create instance**.
   - **Image** : *Canonical Ubuntu 24.04*.
   - **Shape** : *Ampere* → **VM.Standard.A1.Flex**, **2 OCPU** et **12 Go** de mémoire (le maximum gratuit).
   - **Add SSH keys** : choisis *Paste public keys* et colle la clé copiée à l'étape 2.
   - **Boot volume** : laisse 50 Go (gratuit jusqu'à 200 Go au total).
   - Clique **Create**. Si Oracle répond *Out of capacity*, change d'*Availability domain* ou réessaie plus tard (c'est fréquent, ça finit par passer).
4. Quand l'instance est **Running**, note son **Public IP address**.

## Étape 2 : installer les postes (une commande)

Dans **Cloud Shell**, connecte-toi au serveur (remplace par ton adresse IP) :
```
ssh ubuntu@123.45.67.89
```
Réponds `yes` la première fois. Puis colle :
```
curl -fsSL https://raw.githubusercontent.com/fabriceclin02-glitch/clipia/main/postes/installer.sh | sudo bash
```
Compte 10 à 15 minutes la première fois. À la fin, le script affiche :

```
Adresse du serveur :
https://quelque-chose.trycloudflare.com/{agent}

Jetons (copie tout le bloc) :
clipia=…
codeur=…
…
```

## Étape 3 : relier l'app

Dans l'app Clipia X10 : **Agents** → bouton **🖥** d'un agent (ou Outils → *Postes des agents*).
- **Adresse du serveur** : colle la ligne `https://….trycloudflare.com/{agent}` telle quelle, avec `{agent}`.
- **Jetons** : colle tout le bloc `clipia=…`, `codeur=…`, etc.
- **Enregistrer**. L'écran du poste s'ouvre. Demande ensuite au Codeur de chercher quelque chose sur le web.

---

## Commandes utiles (sur le serveur)

| Commande | Ce qu'elle fait |
|---|---|
| `sudo postes infos` | Réaffiche l'adresse et les jetons à coller dans l'app |
| `sudo postes etat` | Montre si chaque poste tourne |
| `sudo postes redemarrer` | Redémarre tout et affiche la nouvelle adresse |
| `sudo postes journal codeur` | Les derniers messages du poste du Codeur |
| `sudo postes mettre-a-jour` | Récupère la dernière version (garde les jetons) |

**Important : l'adresse gratuite `trycloudflare.com` change si le serveur redémarre.**
Dans ce cas, lance `sudo postes infos` et recolle l'adresse dans l'app (les jetons, eux, ne changent pas).
Pour une adresse fixe, il faut un nom de domaine (environ 10 € par an) et un « tunnel nommé » Cloudflare :
mets alors `TUNNEL_JETON=…`, `TUNNEL_COMMANDE=tunnel --no-autoupdate run` et `TUNNEL_ADRESSE=https://postes.ton-domaine.fr` dans `/opt/clipia/postes/.env`, puis `sudo postes redemarrer`.

## Boîte mail en lecture seule (facultatif)

Crée le fichier `/opt/clipia/postes/mail.env` :
```
IMAP_HOTE=imap.gmail.com
IMAP_UTILISATEUR=ton.adresse@gmail.com
IMAP_MOT_DE_PASSE=mot-de-passe-d-application
```
Pour Gmail, il faut un *mot de passe d'application* (Compte Google → Sécurité → Validation en deux étapes → Mots de passe des applications), jamais ton vrai mot de passe.
Puis `sudo postes redemarrer`. Les postes peuvent seulement **lire** les mails, jamais en envoyer ni en supprimer.

## Bon à savoir

- **Oracle peut reprendre un serveur gratuit inutilisé** (presque aucune activité pendant 7 jours). Si les agents s'en servent régulièrement, pas de souci.
  Sinon, passer le compte en *Pay As You Go* supprime ce risque. Ça reste gratuit dans les limites « Always Free », mais tout dépassement serait facturé : mets une alerte de budget à 1 €.
- Chaque poste est limité à 1 Go de mémoire. Le serveur gratuit (12 Go) peut faire travailler plusieurs agents en même temps.
- Les agents ont un vrai terminal sur **leur** poste : ils ne voient ni ton téléphone, ni les autres postes, ni le serveur lui-même.
- Ça marche aussi sur un vieux PC sous Ubuntu chez toi, ou sur un serveur payant (Hetzner CAX11, environ 6,50 € par mois) : même commande d'installation.
