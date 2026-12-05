@echo off
title El Amiguito - Restaurar en una computadora nueva
cd /d "%~dp0"
echo.
echo   Usa esto si cambias de computadora o si fallo el disco.
echo   Necesitas el pendrive con la carpeta ElAmiguito-respaldo.
echo   Antes, cierra la ventana del servidor si esta abierta.
echo.
set /p UNIDAD="  Letra del pendrive (por ejemplo E): "
set UNIDAD=%UNIDAD::=%
set ORIGEN=%UNIDAD%:\ElAmiguito-respaldo
if not exist "%ORIGEN%\clave.key" (
  echo   No se encontro %ORIGEN%\clave.key
  pause
  exit /b 1
)
set ULTIMO=
for /f "delims=" %%f in ('dir /b /o:n "%ORIGEN%\respaldos\restaurante-*.db" 2^>nul') do set ULTIMO=%%f
if "%ULTIMO%"=="" (
  echo   No hay respaldos en %ORIGEN%\respaldos
  pause
  exit /b 1
)
if not exist "datos\restaurante.db" goto copiar
echo   [!] Ya hay datos en esta computadora. Se guardaran como restaurante-reemplazado.db
choice /c SN /m "  Continuar"
if errorlevel 2 exit /b 0
move /y "datos\restaurante.db" "datos\restaurante-reemplazado.db" >nul
:copiar
mkdir "%LOCALAPPDATA%\ElAmiguito" >nul 2>&1
mkdir "datos" >nul 2>&1
copy /y "%ORIGEN%\clave.key" "%LOCALAPPDATA%\ElAmiguito\clave.key" >nul
copy /y "%ORIGEN%\respaldos\%ULTIMO%" "datos\restaurante.db" >nul
echo.
echo   [ok] Restaurado el respaldo %ULTIMO%
echo        Enciende el servidor con iniciar.bat
echo.
pause
