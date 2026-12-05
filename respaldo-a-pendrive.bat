@echo off
title El Amiguito - Respaldo a pendrive
cd /d "%~dp0"
echo.
echo   Copia la llave de cifrado y los respaldos a un pendrive.
echo   Sin la llave no se pueden abrir los datos: guarda el pendrive fuera del local.
echo.
if not exist "%LOCALAPPDATA%\ElAmiguito\clave.key" (
  echo   Aun no existe la llave. Enciende el servidor una vez y vuelve a intentarlo.
  pause
  exit /b 1
)
set /p UNIDAD="  Letra del pendrive (por ejemplo E): "
set UNIDAD=%UNIDAD::=%
if not exist "%UNIDAD%:\" (
  echo   No se encontro la unidad %UNIDAD%:
  pause
  exit /b 1
)
set DESTINO=%UNIDAD%:\ElAmiguito-respaldo
mkdir "%DESTINO%\respaldos" >nul 2>&1
copy /y "%LOCALAPPDATA%\ElAmiguito\clave.key" "%DESTINO%\clave.key" >nul
if exist "datos\respaldos" robocopy "datos\respaldos" "%DESTINO%\respaldos" restaurante-*.db /njh /njs /nfl /ndl >nul
echo.
echo   [ok] Copiado en %DESTINO%
echo        clave.key  = la llave (imprescindible)
echo        respaldos  = una copia por dia de las ventas, la carta y el personal
echo.
pause
