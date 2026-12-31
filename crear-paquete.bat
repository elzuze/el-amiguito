@echo off
title El Amiguito - Crear paquete de entrega
cd /d "%~dp0"
rem Arma un ZIP limpio para instalar en el restaurante: SIN datos, SIN llave, SIN archivos de desarrollo.
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$v = (Get-Content package.json -Raw | ConvertFrom-Json).version;" ^
  "New-Item -ItemType Directory -Force entrega | Out-Null;" ^
  "$zip = 'entrega\ElAmiguito-' + $v + '.zip'; if (Test-Path $zip) { Remove-Item $zip };" ^
  "$archivos = @('public','server.js','db.js','cifrado.js','mercadopago.js','carta.json','recuperar-dueno.js','package.json','iniciar.bat','instalar.bat','recuperar-dueno.bat','respaldo-a-pendrive.bat','restaurar-respaldo.bat','LEEME.md','ENTREGA.md');" ^
  "Compress-Archive -Path $archivos -DestinationPath $zip; Write-Host ('  Paquete listo: ' + $zip)"
pause
