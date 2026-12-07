@echo off
title NutriAndes - NutriERP y NutriSCM
cd /d "%~dp0"
where node >nul 2>nul || (echo Se requiere Node.js 20 o superior: https://nodejs.org & pause & exit /b 1)
start "NutriERP (puerto 8069)" cmd /k "cd /d nutri-erp && node server.js"
timeout /t 2 >nul
start "NutriSCM (puerto 8070)" cmd /k "cd /d nutri-scm && node server.js"
timeout /t 3 >nul
start "" http://localhost:8069
start "" http://localhost:8070
echo NutriERP: http://localhost:8069   NutriSCM: http://localhost:8070   Movil: http://localhost:8070/m/
echo Usuarios de NutriSCM: ver nutri-scm\README.md
