# Postes des agents dans GitHub Codespaces (gratuit, sans carte)

Les 11 postes tournent dans **un Codespace** : un ordinateur Linux prêté par GitHub, qu'on ouvre depuis le navigateur du téléphone.
Chaque agent a son propre utilisateur Linux (il ne voit ni les fichiers ni le jeton des autres), son navigateur, son terminal et son dossier.

```
Téléphone (app Clipia) ── https://<nom-du-codespace>-8100.app.github.dev/codeur/… + jeton
                              ▼
                     Codespace : porte (port 8100 public) ─► poste-codeur (8102), poste-chef (8106)…
```

## Les limites (à connaître avant)

| | Compte GitHub gratuit |
|---|---|
| Temps de calcul | **120 heures-cœur par mois** = **60 heures** d'allumage sur la machine 2 cœurs |
| Stockage | 15 Go-mois (le dépôt clipia est gros : compte environ 7 à 9 Go pour ce Codespace, estimation) |
| Mise en veille | le Codespace s'arrête après **30 min sans toi** (réglable jusqu'à **4 h**). Les appels de l'app **ne le réveillent pas** |
| Adresse | **reste la même** tant que tu gardes le même Codespace (elle change seulement si tu en crées un nouveau) |
| Argent | sans moyen de paiement enregistré chez GitHub, rien n'est facturé : quand le quota est fini, le Codespace est **bloqué jusqu'au mois suivant** |
| Suppression | un Codespace arrêté et jamais rouvert est effacé après 30 jours |

## Étape 1 : régler la mise en veille au maximum (une fois)

Ouvre https://github.com/settings/codespaces → **Default idle timeout** → mets **240** minutes → **Save**.
(Garde « Default retention period » à 30 jours.)

## Étape 2 : créer le Codespace (une fois, 5 à 10 minutes)

Ouvre ce lien sur le téléphone (en mode « site pour ordinateur » si la page est trop petite) :

https://codespaces.new/fabriceclin02-glitch/clipia/tree/claude/postes-agents?devcontainer_path=.devcontainer/postes/devcontainer.json

- Vérifie : **Dev container configuration = Postes des agents Clipia**, **Machine type = 2-core**.
- Appuie sur **Create codespace**. Un éditeur (VS Code) s'ouvre et installe tout tout seul. Ne ferme pas la page.

## Étape 3 : copier l'adresse et les jetons

Quand l'installation est finie, dans la liste des fichiers à gauche : **postes** → **a-coller-dans-l-app.txt**.
Sélectionne tout, copie. (Ou, dans le terminal en bas : `postes infos`.)

Dans l'app Clipia X10 : **Agents** → bouton **🖥** → *Postes des agents*
- **Adresse du serveur** : la ligne `https://…-8100.app.github.dev/{agent}` telle quelle, avec `{agent}`.
- **Jetons** : tout le bloc `clipia=…`, `codeur=…`…
- **Enregistrer**.

## Chaque fois que tu veux utiliser les postes

1. Ouvre https://github.com/codespaces → touche ton Codespace (il redémarre en 1 à 2 minutes, les postes repartent tout seuls).
2. Utilise l'app. L'adresse et les jetons n'ont pas changé.
3. Quand tu as fini : sur https://github.com/codespaces → **…** → **Stop codespace** (économise tes 60 heures).

## Commandes (terminal du Codespace)

| Commande | Effet |
|---|---|
| `postes infos` | Réaffiche l'adresse et les jetons |
| `postes etat` | Dit si chaque poste répond |
| `postes redemarrer` | Relance tous les postes |
| `postes journal codeur` | Derniers messages du poste du Codeur (`postes journal porte` pour la porte) |
| `postes tunnel` | Secours si l'app reçoit une page de connexion GitHub : donne une adresse `trycloudflare.com` à la place (elle change à chaque redémarrage) |

Boîte mail en lecture seule : crée `postes/mail.env` (même contenu que dans le guide principal), puis `postes redemarrer`.

## Si ça coince

- **L'app dit « injoignable »** : le Codespace dort. Étape « Chaque fois », point 1.
- **L'app reçoit une page GitHub au lieu d'une réponse** : le port n'est pas public. Onglet **Ports** en bas → ligne 8100 → clic droit (appui long) → **Port visibility** → **Public**. Ou `postes tunnel`.
- **« You have used all your included usage »** : quota du mois épuisé, attendre le 1er du mois suivant.
