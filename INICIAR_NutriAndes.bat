@echo off
chcp 65001 >nul
setlocal
title NutriAndes - Iniciar proyecto
cd /d "%~dp0"

echo.
echo   ===============================================
echo    NutriAndes S.R.L.  -  NutriERP + NutriSCM
echo   ===============================================
echo.

rem --- Node.js 20 o superior ---------------------------------------------
where node >nul 2>nul
if errorlevel 1 goto :sinNode
for /f "tokens=1 delims=v." %%v in ('node -v') do set NODEMAJOR=%%v
if %NODEMAJOR% LSS 20 goto :sinNode

rem --- NutriERP (8069) ----------------------------------------------------
call :escuchando 8069
if errorlevel 1 (
  echo   Iniciando NutriERP en el puerto 8069...
  start "NutriERP - puerto 8069 - cierre esta ventana para detenerlo" /d "%~dp0nutri-erp" cmd /k "set PORT=8069&& node server.js"
) else (
  echo   NutriERP ya estaba en marcha.
)

rem --- NutriSCM (8070) ----------------------------------------------------
call :escuchando 8070
if errorlevel 1 (
  echo   Iniciando NutriSCM en el puerto 8070...
  start "NutriSCM - puerto 8070 - cierre esta ventana para detenerlo" /d "%~dp0nutri-scm-app" cmd /k "set PORT=8070&& node server.js"
) else (
  echo   NutriSCM ya estaba en marcha.
)

rem --- Esperar a que respondan (máximo 30 s) ------------------------------
set /a INTENTOS=0
:esperar
call :escuchando 8069
if errorlevel 1 goto :aunNo
call :escuchando 8070
if errorlevel 1 goto :aunNo
goto :listo
:aunNo
set /a INTENTOS+=1
if %INTENTOS% GEQ 30 (
  echo.
  echo   Las apps no respondieron en 30 segundos. Revise las ventanas NutriERP y NutriSCM.
  goto :listo
)
ping -n 2 127.0.0.1 >nul
goto :esperar

:listo
rem --- IP de la red local, para el teléfono --------------------------------
set LANIP=
for /f "usebackq delims=" %%i in (`powershell -NoProfile -Command "(Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' } | Select-Object -First 1).IPv4Address.IPAddress" 2^>nul`) do set LANIP=%%i

start "" http://localhost:8069
start "" http://localhost:8070

echo.
echo   Listo. Se abrieron en el navegador:
echo     NutriERP   http://localhost:8069
echo     NutriSCM   http://localhost:8070
echo     Móvil      http://localhost:8070/m/
if defined LANIP (
  echo.
  echo   Desde el teléfono, en la misma red Wi-Fi:
  echo     App Android o navegador:  %LANIP%:8070
)
echo.
echo   NutriSCM, usuarios de prueba: admin, recolector, transportista y otros.
echo   Contraseña de todos: NutriSCM-2026
echo   APK de Android: nutri-scm-movil\dist\NutriSCM-1.0.0.apk
echo.
echo   Para detener las apps, cierre las ventanas NutriERP y NutriSCM.
echo.
pause
exit /b 0

rem --- Subrutinas ---------------------------------------------------------
:escuchando
netstat -an | findstr /r /c:":%1 .*LISTENING" >nul
exit /b %errorlevel%

:sinNode
echo   Se necesita Node.js 20 o superior.
echo   Descárguelo de https://nodejs.org, instálelo y vuelva a abrir este archivo.
start "" https://nodejs.org
echo.
pause
exit /b 1
