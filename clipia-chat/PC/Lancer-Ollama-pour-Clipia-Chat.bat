@echo off
chcp 65001 >nul
title Clipia Chat - moteur Ollama
echo.
echo  === Clipia Chat : demarrage du moteur Ollama ===
echo.
rem Autorise Clipia Chat a parler a Ollama (une fois pour toutes)
setx OLLAMA_ORIGINS "*" >nul
set OLLAMA_ORIGINS=*
rem Redemarre Ollama avec ce reglage
taskkill /IM "ollama app.exe" /F >nul 2>&1
taskkill /IM ollama.exe /F >nul 2>&1
start "Ollama" /min ollama serve
timeout /t 4 >nul
echo  Ollama tourne sur ce PC : http://localhost:11434
echo.
echo  Pour utiliser Clipia Chat depuis ton telephone, il faut un tunnel securise.
where cloudflared >nul 2>&1
if errorlevel 1 (
  echo  Installation de Cloudflare Tunnel...
  winget install --id Cloudflare.cloudflared -e --accept-source-agreements --accept-package-agreements
)
echo.
echo  Copie l'adresse https://....trycloudflare.com qui va s'afficher
echo  et colle-la dans Clipia Chat sur ton telephone : Reglages ^> Adresse d'Ollama.
echo  Garde cette fenetre ouverte tant que tu utilises Clipia Chat sur le telephone.
echo.
cloudflared tunnel --url http://localhost:11434 --http-host-header localhost:11434
pause
