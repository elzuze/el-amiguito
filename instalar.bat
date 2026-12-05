@echo off
title El Amiguito - Instalacion
cd /d "%~dp0"
echo.
echo   ==============================================
echo     Restaurante El Amiguito - Instalacion
echo   ==============================================
echo.

rem 1. Node.js
where node >nul 2>&1
if errorlevel 1 (
  echo   Falta Node.js. Se abrira la pagina de descarga:
  echo   instala la version LTS ^(boton verde^), luego vuelve a ejecutar instalar.bat
  start "" "https://nodejs.org/es/download"
  pause
  exit /b 1
)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)"
if errorlevel 1 (
  echo   La version de Node.js es muy antigua. Instala la version LTS desde nodejs.org
  start "" "https://nodejs.org/es/download"
  pause
  exit /b 1
)
echo   [ok] Node.js encontrado

rem 2. Accesos directos: escritorio e inicio automatico con Windows
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$s = New-Object -ComObject WScript.Shell; $dir = (Get-Location).Path;" ^
  "$inicio = [Environment]::GetFolderPath('Startup'); $esc = [Environment]::GetFolderPath('Desktop');" ^
  "$l = $s.CreateShortcut((Join-Path $inicio 'El Amiguito - Servidor.lnk')); $l.TargetPath = (Join-Path $dir 'iniciar.bat'); $l.WorkingDirectory = $dir; $l.WindowStyle = 7; $l.IconLocation = 'shell32.dll,13'; $l.Save();" ^
  "$l = $s.CreateShortcut((Join-Path $esc 'El Amiguito - Servidor.lnk')); $l.TargetPath = (Join-Path $dir 'iniciar.bat'); $l.WorkingDirectory = $dir; $l.IconLocation = 'shell32.dll,13'; $l.Save();" ^
  "Set-Content -Path (Join-Path $esc 'El Amiguito.url') -Value @('[InternetShortcut]','URL=http://localhost:3000/') -Encoding ASCII"
echo   [ok] Se enciende solo al prender la computadora
echo   [ok] Accesos directos en el escritorio

rem 3. Firewall: permitir que las tablets se conecten (solo en redes privadas)
net session >nul 2>&1
if errorlevel 1 (
  echo   [!] Sin permisos de administrador: cuando Windows pregunte por Node.js,
  echo       marca "Redes privadas" y toca "Permitir".
) else (
  netsh advfirewall firewall delete rule name="El Amiguito" >nul 2>&1
  netsh advfirewall firewall add rule name="El Amiguito" dir=in action=allow protocol=TCP localport=3000 profile=private >nul
  echo   [ok] Firewall: puerto 3000 abierto en la red privada del local
)

rem 4. Que la computadora no se suspenda (si se suspende, las tablets se desconectan)
echo.
choice /c SN /m "  Evitar que la computadora se suspenda cuando esta enchufada"
if errorlevel 2 goto encender
powercfg /change standby-timeout-ac 0
powercfg /change hibernate-timeout-ac 0
echo   [ok] La computadora no se suspendera mientras este enchufada

:encender
echo.
echo   Encendiendo el servidor...
start "El Amiguito - Servidor del restaurante" /min "%~dp0iniciar.bat"
timeout /t 3 /nobreak >nul
start "" "http://localhost:3000/"
echo.
echo   ==============================================
echo     Listo. Que sigue:
echo     1. En el navegador, el duenio crea su cuenta.
echo     2. Ejecuta respaldo-a-pendrive.bat para guardar la llave de cifrado.
echo     3. En Seguridad aparece la direccion para las tablets.
echo   ==============================================
echo.
pause
