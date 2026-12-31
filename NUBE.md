# El Amiguito en la nube (Railway)

En la nube, el sistema funciona **las 24 horas**, aunque todas las computadoras del local estén apagadas. Los trabajadores entran desde sus tablets o celulares con internet, y el dueño puede ver las ventas desde cualquier lugar.

Todo está preparado: solo tienes que crear la cuenta, poner la tarjeta y seguir estos pasos una vez (unos 15 minutos).

## Cuánto cuesta

| Concepto | Precio aproximado | Nota |
|---|---|---|
| **Railway, plan Hobby** | **5 USD al mes** (unos 5.000 CLP, según el dólar) | Incluye 5 USD de uso. Este sistema es liviano y normalmente no los supera. |
| Dirección `https://…up.railway.app` | Gratis | La entrega Railway. |
| Dominio propio, por ejemplo `sistema.elamiguito.cl` | Unos 10.000 CLP al año | Opcional, en nic.cl. |

Railway cobra automáticamente a la tarjeta cada mes. Revisa el precio vigente en https://railway.com/pricing antes de contratar. En Railway → Usage puedes poner un **límite de gasto** para que nunca cobre más de lo que decidas.

## Qué queda protegido

- **Solo dispositivos autorizados.** Si alguien abre la dirección desde un equipo que no aprobaste, solo ve "Acceso restringido": no ve el nombre del restaurante, ni el logo, ni la pantalla de entrada. (El ícono de la app sí es público para quien conozca su dirección exacta: los teléfonos lo piden sin identificarse al instalarla.)
- **Código de instalación.** Nadie puede crear la cuenta del dueño antes que tú. El código aparece solo en los registros de Railway, que solo ves tú.
- **HTTPS obligatorio.** Todo viaja cifrado, y el sistema no aparece en Google.
- **Nombres del personal cifrados** con una llave que es una variable secreta, separada de la base de datos.
- **Contraseñas irrecuperables**, bloqueo por intentos fallidos y sesiones que se cierran solas al terminar el turno.
- Igual que con cualquier proveedor de nube, Railway administra las máquinas. Los nombres del personal están cifrados, pero los pedidos y montos se guardan tal cual en su servidor.

---

## Paso 1: crear la llave secreta (en tu computadora)

1. Haz doble clic en **generar-clave-nube.bat**.
2. Aparecen 64 letras y números. **Cópialos** y guárdalos en tu pendrive o en tu gestor de contraseñas. Sin esta llave, los nombres del personal no se pueden leer.
3. No la envíes por WhatsApp ni por correo.

## Paso 2: crear la cuenta en Railway y poner la tarjeta

1. Entra a https://railway.com y toca **Login → Continue with GitHub**, con la cuenta donde está el repositorio `el-amiguito`.
2. Ve a **Account → Plans**, elige **Hobby** y agrega tu tarjeta.

## Paso 3: publicar el sistema

1. En Railway, toca **New Project → Deploy from GitHub repo**.
2. Si lo pide, autoriza a Railway a ver tus repositorios (**Configure GitHub App**) y elige **el-amiguito**.
3. Railway empieza a construir. El primer intento **fallará** porque falta la llave; es normal.

## Paso 4: la llave y el disco permanente

1. Abre el servicio y entra en **Variables → New Variable**:
   - Nombre: `RESTAURANTE_CLAVE`
   - Valor: la llave del paso 1.
   Agrega también otra variable, para que el enlace y el sistema usen el mismo puerto:
   - Nombre: `PORT`
   - Valor: `3000`
2. Agrega el disco donde se guardan los datos. Con el botón derecho sobre el servicio, o desde el menú **+ Create**, elige **Volume** y en **Mount path** escribe exactamente:
   ```
   /data
   ```
   Sin el disco, los datos se borrarían en cada actualización.
3. Railway deja los cambios en espera: toca **Deploy** para aplicarlos. Espera a que el despliegue quede en verde (**Active**).

## Paso 5: la dirección

1. En el servicio, ve a **Settings → Networking → Generate Domain**. Si pide un puerto, escribe `3000`.
2. Te da una dirección como `https://el-amiguito-production.up.railway.app`. Esa es la dirección del sistema.
3. Opcional: en **Custom Domain** puedes poner tu propio dominio y seguir las instrucciones para el DNS.

## Paso 6: el primer dispositivo (el del dueño)

1. En Railway, abre **Deployments → View Logs** y busca:
   ```
   CÓDIGO DE INSTALACIÓN: XXXXX-XXXXX
   ```
2. En el celular o tablet del dueño, abre la dirección del paso 5. Aparece "Acceso restringido" con el campo para el **código de instalación**. Escríbelo.
3. Se abre la app: crea la **cuenta del dueño** con su nombre y una contraseña que solo él sepa.
4. El código sirve una sola vez. Si se reinicia el servidor antes de usarlo, aparece uno nuevo en los registros.

## Paso 7: autorizar las tablets y celulares del personal

1. En cada dispositivo, abre la dirección y toca **Solicitar acceso**. Aparece un código como `K7Q-4MZ`.
2. El dueño va a **Seguridad → Dispositivos autorizados**, escribe ese código y un nombre (por ejemplo "Tablet cocina") y toca **Aprobar**.
3. La pantalla del dispositivo se abre sola en unos segundos.
4. Para instalarla como app:
   - **Android:** en Chrome, menú ⋮ → **Instalar app**.
   - **iPhone o iPad:** en Safari, **Compartir → Agregar a inicio**.
5. En **Personal**, registra a cada trabajador. Cada uno recibe su código de activación para crear su contraseña.

Si se pierde o se roba un dispositivo, el dueño va a **Seguridad → Dispositivos autorizados → Quitar** y ese equipo queda bloqueado al instante.

**App Android (APK), opcional:** compílala con la dirección de la nube:
```
compilar-apk.bat -Servidor el-amiguito-production.up.railway.app
```
y comparte `public\el-amiguito.apk`. Con Chrome → Instalar app, en general no hace falta.

---

## Mantenimiento

- **Actualizaciones:** cada cambio que se sube a GitHub se publica solo en Railway en unos 2 minutos. Durante unos segundos el sistema no responde, así que conviene subir cambios fuera del horario de atención.
- **Respaldos:** el servidor guarda una copia cada día (las últimas 30) en el disco `/data`. Además, una vez por semana el dueño toca **Seguridad → Descargar respaldo ahora** y guarda el archivo en su computadora o pendrive.
- **Si el dueño olvida su contraseña:**
  1. En Railway → Variables, agrega `RESTAURANTE_RECUPERAR` con el valor `1`.
  2. En los registros aparecen un código de activación (para crear la contraseña nueva) y un código de instalación (por si el dueño perdió también su dispositivo).
  3. Úsalos y luego **borra la variable** `RESTAURANTE_RECUPERAR`.
- **Si se pierden todos los dispositivos autorizados:** reinicia el servicio (**Deployments → Restart**). Como no queda ningún dispositivo aprobado, en los registros aparece un nuevo código de instalación.
- **Ver qué pasa:** en **Deployments → View Logs** está todo lo que imprime el servidor.

## Si algo falla

| Problema | Solución |
|---|---|
| El despliegue falla con "Falta la variable secreta RESTAURANTE_CLAVE" | Haz el paso 4.1. |
| "La base de datos tiene nombres cifrados y no se puede abrir" | La llave no coincide con la que se usó al principio. Pon la llave original, la del pendrive. |
| Después de una actualización desaparecieron los datos | Falta el disco: revisa que exista el Volume con Mount path `/data`. |
| Un dispositivo quedó en "Acceso restringido" | Hay que aprobarlo de nuevo en Seguridad. Puede pasar si se borraron los datos del navegador. |
| Sin internet en el local | Comparte internet desde un celular con datos móviles. |

## Cobrar con tarjeta (Mercado Pago Point)

Funciona igual en la nube y en la computadora del local. El sistema manda el monto a la máquina, le pregunta a Mercado Pago el resultado y cierra la cuenta solo si el pago sale aprobado por ese mismo monto. No hace falta configurar webhooks.

1. Compra una **Point Smart 2** y enciéndela con la cuenta de vendedor del restaurante.
2. En [Tus integraciones](https://www.mercadopago.cl/developers/panel/app) crea una aplicación para pagos presenciales con Point.
3. Crea el local y una caja en Mercado Pago, y asocia la máquina a esa caja ([guía oficial](https://www.mercadopago.cl/developers/es/docs/mp-point/configure-terminal)).
4. En la app, entra como dueño a **Pagos**, pega el **Access Token de producción**, toca **Buscar máquinas** y elige la tuya.
5. Haz un cobro pequeño de prueba y revisa que aparezca también en Mercado Pago.

El Access Token se guarda cifrado con la misma llave que los nombres del personal. Si prefieres no guardarlo en la base, agrégalo en Railway como variable secreta `MP_ACCESS_TOKEN`. Nunca lo subas al repositorio ni lo mandes por chat.

En el local (sin HTTPS), pega el token desde la misma computadora donde corre el servidor, no desde una tablet por WiFi.
