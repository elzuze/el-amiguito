# El Amiguito en la nube (Railway u otro proveedor con Docker).
# Variables necesarias: RESTAURANTE_CLAVE (secreta) · disco permanente montado en /data. Ver NUBE.md.
FROM node:22-alpine

# zona horaria de Chile: el turno, los "ingresos de hoy" y los respaldos diarios usan la hora local
RUN apk add --no-cache tzdata
ENV NODE_ENV=production \
    NUBE=1 \
    TZ=America/Santiago \
    RESTAURANTE_DATOS=/data \
    NODE_NO_WARNINGS=1

WORKDIR /app
COPY package.json server.js db.js cifrado.js mercadopago.js carta.json recuperar-dueno.js ./
COPY public ./public

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:${PORT:-3000}/api/salud || exit 1
CMD ["node", "server.js"]
