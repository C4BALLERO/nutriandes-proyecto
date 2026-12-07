@echo off
title NutriERP - NutriAndes S.R.L.
cd /d "%~dp0"
where node >nul 2>nul || (echo Se requiere Node.js 20 o superior: https://nodejs.org & pause & exit /b 1)
start "" http://localhost:8069
node server.js
pause
