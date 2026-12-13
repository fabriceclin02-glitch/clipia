# Formulaire « Sécurité des données » (Play Console) — réponses proposées

À vérifier par Fab avant envoi. Principe : presque tout reste sur l'appareil ; « collectée » au sens de Google = qui quitte l'appareil.

| Type de donnée | Collectée ? | Partagée ? | Pourquoi | Facultative ? |
|---|---|---|---|---|
| Adresse e-mail | Oui (paiement Stripe, code d'abonnement) | Oui (Stripe, prestataire) | Gestion du compte, paiement | Non pour l'abonnement |
| Historique d'achats | Oui (Stripe) | Oui (Stripe) | Paiement | Non pour l'abonnement |
| Messages (chat communauté) | Oui | Oui (relais Nostr publics) | Fonction de l'appli | Oui (communauté facultative) |
| Autres contenus générés (messages à l'IA, fichiers joints) | Oui, transmis au moteur d'IA choisi | Oui (fournisseurs d'IA) | Fonction de l'appli | Oui |
| Enregistrements audio | Non conservés : dictée par le service vocal du téléphone | — | Fonction de l'appli | Oui |
| Contacts | Non (lus sur l'appareil, jamais envoyés) | Non | Fonction de l'appli | Oui |
| Position approximative | Oui, envoyée à Open-Meteo pour la météo, non conservée | Non | Fonction de l'appli | Oui |
| Identifiants (pseudo, clé publique Nostr) | Oui | Oui (relais Nostr) | Compte communauté | Oui |
| Date de naissance | **Non** (vérifiée sur l'appareil, non conservée) | Non | — | — |

- Les données sont-elles chiffrées en transit ? **Oui** (HTTPS / WSS).
- L'utilisateur peut-il demander la suppression ? **Oui** : dans l'appli et sur https://fabriceclin02-glitch.github.io/clipia/app-plus/docs/suppression-compte.html
- Publicité / revente : **non**.
