# Clipia AI Hub — installation sur Windows 10 / 11 (sans droits administrateur).
# Télécharge l'exécutable officiel depuis la version GitHub de Clipia, vérifie son empreinte
# SHA-256 publiée par GitHub, le place dans %LOCALAPPDATA%\ClipiaHub\programme et crée un
# raccourci dans le menu Démarrer. Rien d'autre n'est modifié.
# Utilisation (PowerShell) :  powershell -ExecutionPolicy Bypass -File installer-windows.ps1
$ErrorActionPreference = 'Stop'
$Version = 'clipia-hub-v0.1.0'
$Fichier = 'Clipia-AI-Hub-Windows.exe'
$Depot = 'fabriceclin02-glitch/clipia'
$Dossier = Join-Path $env:LOCALAPPDATA 'ClipiaHub\programme'
$Exe = Join-Path $Dossier 'Clipia-AI-Hub.exe'

Write-Host "Clipia AI Hub : installation de $Version" -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path $Dossier | Out-Null

$rel = Invoke-RestMethod -Uri "https://api.github.com/repos/$Depot/releases/tags/$Version" -Headers @{ 'User-Agent' = 'ClipiaHub' }
$asset = $rel.assets | Where-Object { $_.name -eq $Fichier } | Select-Object -First 1
if (-not $asset) { throw "Fichier $Fichier absent de la version $Version." }

$tmp = "$Exe.part"
Write-Host "Téléchargement ($([math]::Round($asset.size/1MB,1)) Mo)…"
Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $tmp -UseBasicParsing

if ($asset.digest) {
  $attendu = $asset.digest -replace '^sha256:', ''
  $reel = (Get-FileHash -Algorithm SHA256 -LiteralPath $tmp).Hash.ToLower()
  if ($reel -ne $attendu.ToLower()) { Remove-Item $tmp -Force; throw "Empreinte SHA-256 différente : fichier supprimé." }
  Write-Host "Empreinte SHA-256 vérifiée." -ForegroundColor Green
} else {
  Write-Warning "GitHub ne publie pas d'empreinte pour ce fichier : vérification impossible."
}
Move-Item -Force $tmp $Exe

$menu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Clipia AI Hub.lnk'
$sh = New-Object -ComObject WScript.Shell
$l = $sh.CreateShortcut($menu); $l.TargetPath = $Exe; $l.WorkingDirectory = $Dossier; $l.Description = 'Clipia AI Hub'; $l.Save()
Write-Host "Installé : $Exe" -ForegroundColor Green
Write-Host "Raccourci : menu Démarrer > Clipia AI Hub"

if (-not $env:CLIPIA_HUB_SANS_LANCEMENT) { Start-Process $Exe }
