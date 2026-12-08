@echo off
cd /d "%~dp0"
title Bot Discord - Custom LoL

where node >nul 2>nul || (
  echo Node.js n'est pas installe : telecharge la version LTS sur https://nodejs.org puis relance ce fichier.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Premiere utilisation : installation des dependances...
  call npm.cmd install --no-fund --no-audit || (
    echo L'installation a echoue.
    pause
    exit /b 1
  )
)

echo Lancement du bot. Laisse cette fenetre ouverte : la fermer arrete le bot.
call npm.cmd start
pause
