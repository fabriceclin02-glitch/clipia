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

# Pas d'appel à l'API GitHub (limitée) : fichier et empreintes viennent de la page de version.
$Base = "https://github.com/$Depot/releases/download/$Version"
$tmp = "$Exe.part"
Write-Host "Téléchargement…"
$ProgressPreference = 'SilentlyContinue'
Invoke-WebRequest -Uri "$Base/$Fichier" -OutFile $tmp -UseBasicParsing
# (fichier téléchargé puis lu : GitHub le sert en binaire, .Content serait un tableau d'octets)
$fs = "$Exe.sha256sums"
Invoke-WebRequest -Uri "$Base/SHA256SUMS.txt" -OutFile $fs -UseBasicParsing
$ligne = Get-Content -LiteralPath $fs | Where-Object { $_ -match ("\s" + [regex]::Escape($Fichier) + "\s*$") } | Select-Object -First 1
if ($ligne) {
  $attendu = ($ligne -split '\s+')[0].ToLower()
  $reel = (Get-FileHash -Algorithm SHA256 -LiteralPath $tmp).Hash.ToLower()
  if ($reel -ne $attendu) { Remove-Item $tmp -Force; throw "Empreinte SHA-256 différente : fichier supprimé." }
  Write-Host "Empreinte SHA-256 vérifiée." -ForegroundColor Green
} else {
  Remove-Item $tmp -Force; throw "Empreinte introuvable dans SHA256SUMS.txt : installation annulée."
}
Remove-Item $fs -Force
Move-Item -Force $tmp $Exe

$menu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Clipia AI Hub.lnk'
$sh = New-Object -ComObject WScript.Shell
$l = $sh.CreateShortcut($menu); $l.TargetPath = $Exe; $l.WorkingDirectory = $Dossier; $l.Description = 'Clipia AI Hub'; $l.Save()
Write-Host "Installé : $Exe" -ForegroundColor Green
Write-Host "Raccourci : menu Démarrer > Clipia AI Hub"

if (-not $env:CLIPIA_HUB_SANS_LANCEMENT) { Start-Process $Exe }
