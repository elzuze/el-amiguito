@echo off
title El Amiguito - Generar llave para la nube
echo.
echo   Llave nueva para RESTAURANTE_CLAVE (Railway - Variables):
echo.
node -e "console.log('   ' + require('crypto').randomBytes(32).toString('hex'))"
echo.
echo   1. Copiala y pegala en Railway como variable RESTAURANTE_CLAVE.
echo   2. Guardala tambien en tu pendrive o gestor de contrasenas.
echo      Sin ella no se pueden leer los nombres del personal.
echo   3. No la envies por WhatsApp ni correo.
echo.
pause
