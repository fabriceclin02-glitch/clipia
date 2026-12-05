@echo off
chcp 65001 >nul
title Clipia Chat - voix Qwen3-TTS
cd /d "%~dp0"
echo.
echo  === Voix Qwen3-TTS pour Clipia Chat ===
echo.
where python >nul 2>&1
if errorlevel 1 (
  echo  Installation de Python 3.12...
  winget install --id Python.Python.3.12 -e --accept-source-agreements --accept-package-agreements
  echo  Ferme cette fenetre et relance ce fichier.
  pause
  exit /b
)
if not exist voix-qwen-env (
  echo  Premiere installation : quelques minutes, une seule fois...
  python -m venv voix-qwen-env
  call voix-qwen-env\Scripts\activate.bat
  python -m pip install --upgrade pip
  pip install -U qwen-tts soundfile
) else (
  call voix-qwen-env\Scripts\activate.bat
)
echo.
echo  Le premier demarrage telecharge le modele de voix (plusieurs centaines de Mo).
echo  Sur le PC, adresse a mettre dans Clipia Chat : http://localhost:8880
echo.
where cloudflared >nul 2>&1
if not errorlevel 1 (
  echo  Pour le telephone : une 2e fenetre ouvre un tunnel, copie son adresse https://....trycloudflare.com
  start "Tunnel voix Qwen" cmd /k cloudflared tunnel --url http://localhost:8880
)
python serveur-voix-qwen.py
pause
