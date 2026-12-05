@echo off
title El Amiguito - Servidor del restaurante
cd /d "%~dp0"
:inicio
node server.js
rem 3 = error que no se arregla reintentando (falta la llave, puerto ocupado...)
if %errorlevel%==3 goto fin
echo.
echo   El servidor se detuvo. Se vuelve a encender en 5 segundos...
timeout /t 5 /nobreak >nul
goto inicio
:fin
pause
