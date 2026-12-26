# Restaurante El Amiguito: sistema de gestión

> **Dos formas de usarlo:** en una computadora del local, siguiendo **ENTREGA.md** (gratis y sin internet), o **en la nube**, siguiendo **NUBE.md** (funciona 24/7 desde cualquier lugar, unos 5 USD al mes).
>
> Para instalarlo en un restaurante, sigue **ENTREGA.md**. Ahí está todo: el instalador, las tablets, los respaldos y qué hacer si algo falla.

## Cómo encenderlo
1. Haz doble clic en **iniciar.bat** (o, en una terminal, escribe `node server.js`).
2. En la ventana aparecen dos direcciones:
   - `http://localhost:3000`: para usar en esta computadora.
   - `http://192.168.x.x:3000`: escríbela en el navegador de las tablets y celulares (tienen que estar conectados al mismo WiFi).
3. Deja la ventana abierta mientras el restaurante esté funcionando.

Si se instaló con **instalar.bat**, el servidor se enciende solo al prender la computadora, y si falla se vuelve a encender.

**App Android:** en la tablet, abre en Chrome `http://192.168.x.x:3000/el-amiguito.apk` e instálala. Se conecta sola al servidor del local. En iPhone, usa Safari y elige "Agregar a inicio".

Sin la app: en la tablet, abre la dirección en Chrome y elige "Agregar a pantalla de inicio". El botón de pantalla completa de la app (arriba, junto a "Salir") la pone en pantalla completa. La dirección exacta aparece en Seguridad.

## Primer uso
1. La primera vez, la app pide crear la **cuenta del dueño** (nombre, apellido y contraseña).
2. Después, en **Personal**, el dueño registra a cada trabajador con su nombre, apellido y cargo (mozo, cocina o caja).
3. Al registrar a un trabajador, la app muestra un **código de activación de 6 dígitos**. Dáselo en persona. La primera vez que entre, escribirá su nombre, ese código y su propia contraseña (6 caracteres como mínimo). Así nadie puede entrar antes que él con su nombre.
4. Si un trabajador olvida su contraseña: en Personal, toca **Reiniciar contraseña** y entrégale el nuevo código.
5. Si el dueño olvida su contraseña: apaga el servidor y haz doble clic en **recuperar-dueno.bat**. Te mostrará un código de activación. Vuelve a encender el servidor y entra con tu nombre y ese código para crear una contraseña nueva. No se borran ventas ni datos.
6. La sesión queda abierta todo el día y se cierra sola a la hora de cierre (por defecto a las 20:00). El horario se cambia en Personal → Horario del turno.

## Quién ve qué
- **Dueño**: ve Ingresos (el día en vivo, la semana, los platos más vendidos y las ventas por mozo), Personal, Carta, Mesas y Seguridad (su contraseña y las sesiones abiertas). También puede abrir Mozo, Cocina y Caja.
- **Mozo**: ve las mesas con sus colores, toma pedidos y recibe el aviso cuando cocina entrega.
- **Cocina**: ve los boletos ordenados por tiempo, los toma y los entrega.
- **Caja**: ve el total de cada mesa y cobra en efectivo o con tarjeta.

## Colores de las mesas
- Amarillo suave: está esperando su plato. Se va poniendo rojo a medida que pasa el tiempo (a los 25 minutos ya está rojo).
- Verde: el plato ya fue entregado.
- Color normal: mesa libre o cuenta ya pagada.

## App Android (para desarrolladores)
El código está en `android/`: una sola pantalla en Java que abre el sistema del local a pantalla completa y lo busca sola en el WiFi. Para compilar, ejecuta **compilar-apk.bat**. Usa el JDK 17 y el Android SDK de `%LOCALAPPDATA%\ElAmiguito-build`, sin Android Studio. El resultado queda en `public/el-amiguito.apk`, y el servidor lo ofrece para descargar.

## Mesas
En Mesas → **Agregar mesa**, escribe el número que quieras (también puedes usar uno que eliminaste antes). Solo se puede eliminar una mesa libre, y la app siempre pide confirmar.

## Datos y seguridad
Todo se guarda en `datos/restaurante.db` (SQLite).
- Los nombres del personal están **cifrados** (AES-256), y las contraseñas guardadas no se pueden leer. Si alguien copia la base de datos, no puede ver quién trabaja ahí.
- La llave de cifrado está en `%LOCALAPPDATA%\ElAmiguito\clave.key`, fuera de la carpeta del proyecto (y de OneDrive).
- **Guarda una copia de `clave.key` en un pendrive** y tenlo en un lugar seguro. Si se pierde la llave, no se pueden recuperar los nombres guardados. Sin la llave, el servidor no arranca.
- Cada día se guarda solo una copia cifrada en `datos/respaldos` (las últimas 30). Ejecuta **respaldo-a-pendrive.bat** una vez por semana: copia la llave y los respaldos a un pendrive. Para recuperar los datos en otra computadora, usa **restaurar-respaldo.bat**.
- Si se escriben mal muchas contraseñas seguidas, el ingreso se bloquea unos minutos.
- Si pierdes una tablet, ve a Seguridad → **Cerrar todas las demás sesiones**.
- Úsalo solo en el WiFi del local. No lo abras a internet (por ejemplo, con redirección de puertos) sin HTTPS.
- Para empezar de cero, apaga el servidor y borra `restaurante.db` (la llave puede quedarse).
Los precios están en pesos chilenos y la pre-cuenta desglosa el IVA (19 %).
Necesita Node.js 22.13 o una versión más reciente (no hay que instalar nada más).

## Tarjetas y propinas

- **Tarjeta:** el dueño conecta la máquina de Mercado Pago en **Pagos** (pasos en NUBE.md). Caja elige Tarjeta y toca **Enviar a la máquina**; la cuenta se cierra sola cuando el pago sale aprobado. Sin máquina conectada, caja cobra con otro terminal y confirma a mano.
- **Si Mercado Pago no responde:** la pantalla pide mirar la máquina. Confirma solo si ahí se ve aprobado.
- **Devoluciones:** se hacen desde la app de Mercado Pago. El sistema no las descuenta de los ingresos.
- **Propinas:** caja las agrega al cobrar o con **Agregar propina**. Van a un fondo aparte de las ventas, que el dueño reparte en **Propinas**. El sistema registra el reparto; el dinero se entrega fuera de él.
