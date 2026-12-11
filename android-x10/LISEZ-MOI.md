# Clipia X10 pour Android (com.clendax.clipiax10)

Projet Android de **Clipia X10**, l'appli du téléphone de Fabrice. À ne pas
confondre avec `android/`, qui fabrique l'autre appli (`com.clendax.clipia`).

- L'interface est celle du dossier `app-plus/` du dépôt : elle est copiée dans
  l'APK (assets/app/) à chaque compilation. L'appli s'ouvre donc sans réseau.
- `app-plus/chat/` : **Clipia Chat** (onglet « Chat »), repris du zip
  « Clipia Chat - appli et APK » (conservé tel quel dans `clipia-chat/`).
- Le code Java part de `android/` et ajoute le pont `ClipiaNative`
  (speak, stopSpeak, listen, openUrl) utilisé par Clipia Chat, et coupe le bip
  aigu du micro Android (Clipia joue un bip doux à la place).

## Compiler

L'atelier `.github/workflows/apk-x10.yml` compile à chaque modification de
`android-x10/` ou `app-plus/`. Sans secret de signature, l'APK sort non signée
dans `android-x10/sortie/`.

## Signature

Depuis la 10.1.0, Clipia X10 est signée avec une **nouvelle clé** (l'ancienne,
« Clipia - Fabrice Clin », est perdue). La clé n'est **jamais** dans ce dépôt
public. Empreinte SHA-256 du certificat :
`58:F4:38:5B:55:D9:CD:8E:1F:DB:24:62:EE:CB:19:58:6C:85:7C:0A:8E:FC:88:4E:D2:C9:75:B5:DF:D3:88:4C`

Pour que GitHub signe tout seul : créer les secrets `CLIPIA_X10_KEYSTORE_B64`,
`CLIPIA_X10_KEYSTORE_MDP` et `CLIPIA_X10_KEY_ALIAS` (= `clipiax10`).

## Tester

`.github/workflows/test-x10.yml` installe l'APK de `telechargements/` dans un
émulateur Android 14, la lance, ouvre l'onglet Chat et range le rapport et les
captures dans `android-x10/tests/`.
