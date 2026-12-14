# Clipia X10 Ultra pour ordinateur

C'est la même application que l'APK Android et que l'app web, dans une fenêtre à part sur Windows, Mac et Linux.

- **Windows** : `Clipia-X10-Ultra-…-Windows-Installation.exe` (installe l'app) ou `…-Windows-Portable.exe` (sans installation). L'exe n'est pas signé : Windows affiche « Windows a protégé votre ordinateur ». Clique sur « Informations complémentaires », puis sur « Exécuter quand même ».
- **Mac** : `…-Mac-arm64.dmg` (puces M1 à M4) ou `…-Mac-x64.dmg` (Mac Intel). L'app n'est pas signée par Apple : la première fois, fais un clic droit sur l'app, puis choisis « Ouvrir ».
- **Linux** : `…-Linux-x86_64.AppImage` (rends-le exécutable, puis lance-le) ou le paquet `.deb`.
- **iPhone / iPad** : il n'y a pas d'App Store sans compte développeur Apple payant. Ouvre https://fabriceclin02-glitch.github.io/clipia/x10/ dans Safari, touche Partager, puis « Sur l'écran d'accueil ».

Construction : `.github/workflows/bureau-x10.yml` copie `app-plus/` dans `bureau-x10/app/`, puis compile avec electron-builder et teste le lancement (`--autotest`) sur les 3 systèmes.
