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
1. La primera vez, la app pide crear la **cuenta del dueño** (nombre y contraseña).
2. Después, en **Personal**, el dueño registra a cada trabajador con su nombre, apellido y cargo (mozo, cocina o caja).
3. Al registrar a un trabajador, la app muestra un **código de activación de 6 dígitos**. Dáselo en persona. La primera vez que entre, escribirá su nombre, ese código y su propia contraseña (4 letras o números como mínimo; el dueño, 6). Así nadie puede entrar antes que él con su nombre.
4. Si un trabajador olvida su contraseña: en Personal, toca **Reiniciar contraseña** y entrégale el nuevo código.
5. Si el dueño olvida su contraseña: apaga el servidor y haz doble clic en **recuperar-dueno.bat**. Te mostrará un código de activación. Vuelve a encender el servidor y entra con tu nombre y ese código para crear una contraseña nueva. No se borran ventas ni datos.
6. La sesión queda abierta todo el día y se cierra sola a la hora de cierre (por defecto a las 20:00). El horario se cambia en Personal → Horario del turno.

## Quién ve qué
- **Dueño**: ve Ingresos (el día en vivo, la semana, los platos más vendidos y las ventas por mozo), Personal, Carta, Mesas y Seguridad (su contraseña y las sesiones abiertas). También puede abrir Mozo, Cocina y Caja.
- **Mozo**: ve las mesas con sus colores, toma pedidos y recibe el aviso cuando cocina entrega.
- **Cocina**: ve los boletos ordenados por tiempo, los toma y los entrega.
- **Caja**: ve el total de cada mesa, cobra en efectivo o con tarjeta y lleva las reservas.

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

- **Tarjeta:** el dueño conecta la máquina de Mercado Pago en **Pagos** (pasos en NUBE.md). Caja toca **Cobrar con tarjeta** y se abre una pantalla de espera; la cuenta se cierra sola cuando el pago sale aprobado. Sin máquina conectada, caja cobra con otro terminal y confirma a mano.
- **Si Mercado Pago no responde:** la pantalla pide mirar la máquina. Confirma solo si ahí se ve aprobado.
- **Devoluciones:** se hacen desde la app de Mercado Pago. El sistema no las descuenta de los ingresos.
- **Propinas:** caja las agrega al cobrar o con **Agregar propina**. Van a un fondo aparte de las ventas, que el dueño reparte en **Propinas**. El sistema registra el reparto; el dinero se entrega fuera de él.
- **Imprimir la cuenta:** sale por la impresora de la máquina de Mercado Pago, sin abrir ninguna ventana. Es una pre-cuenta, no una boleta.

## Mesas de cada mozo y avisos de demora

- **Mesas:** se dividen solas entre los mozos. El dueño las cambia en **Mesas**, o las reparte de nuevo entre todos o solo entre los que están en turno. Cada mozo ve sus mesas y puede tocar **Todas** para cubrir a un compañero.
- **Avisos:** cocina recibe un aviso cuando un boleto pasa su meta (se repite cada 5 minutos) y el mozo cuando un plato listo sigue sin llevarse (cada 3 minutos). También se le avisa una vez si cocina se demora con su mesa. Las metas se cambian en **Personal → Tiempos de entrega**.
- La app debe estar abierta. Con HTTPS (en la nube), **Activar avisos** permite verlos aunque haya otra app delante; por el WiFi del local, sin HTTPS, salen dentro de la app con sonido.

## Cómo se paga una mesa

1. El mozo marca los platos como servidos. Cuando piden la cuenta, abre la mesa y toca **Cuenta**.
2. Elige la propina y toca **Imprimir papel**. Sale por la máquina de Mercado Pago, que está en caja; lo lleva a la mesa.
3. Si el cliente está de acuerdo, toca **Cliente conforme · a caja**. Recién ahí la mesa aparece en caja.
4. El cliente va a caja con el papel. El cajero ve la mesa, quién atendió (lo puede cambiar) y el monto, y cobra.

**Si piden algo más:** el mozo abre la mesa y toca **+ Otro** para repetir un plato, o **+** en cualquier plato de la carta, y luego **Enviar a cocina**. Se suma a la misma cuenta y cocina ve "La mesa pidió algo más". Lo que el mozo ya llevó, como una bebida, se suma con **Ya lo entregué** y no pasa por cocina. Si la cuenta ya estaba en caja, sale de ahí y el mozo la confirma otra vez. Lo cobrado y la propina se suman al mozo que atendió: se ve en **Caja** y en **Rendimiento**. La propina igual va al fondo común.

## Reservas con abono

1. En **Reservas** (caja, o el dueño en **Salón → Reservas**) toca **Nueva reserva**: nombre, día, hora, personas y, si quieres, la mesa.
2. Elige si **piden al llegar** o **dejan el pedido** escrito, y el monto del abono.
3. Cobra el abono en efectivo o con la máquina de Mercado Pago. Si el cliente ya lo pagó, elige **¿Ya pagó el abono?** al anotarla, o toca **El abono ya está pagado**. Al pagarse, la reserva queda **Confirmada**.
4. Cuando lleguen, caja toca **Ya llegó**, o el mozo lo hace dentro de la mesa. Si dejaron pedido, sale a cocina en ese momento; lo que se haya agotado se avisa y no se envía.
5. Al cobrar, el abono se descuenta solo. Si consumieron menos, caja ve cuánto devolver.

- **Ventas:** el abono no cuenta como venta el día que se recibe, sino cuando se cobra la mesa. El dinero que entró y salió por abonos se ve en **Cobros** y en caja, **Más detalles**. Si el cliente no llega y el abono se queda en el local, tampoco se suma a las ventas.
- **Devoluciones a tarjeta:** se hacen en la app de Mercado Pago. Aquí solo quedan anotadas.
- El nombre y el teléfono del cliente se guardan cifrados.
