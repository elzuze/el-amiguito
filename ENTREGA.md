# Guía de entrega e instalación en el restaurante

El sistema funciona **dentro del local, sin internet**. Una computadora del restaurante hace de "servidor", y las tablets y celulares se conectan a ella por el WiFi. Si se corta internet, todo sigue funcionando (solo cambia la tipografía).

```
   Computadora del local  ──WiFi del local──  Tablets (mozo, cocina)
   (servidor + caja)                          Celulares
```

## 1. Qué necesita el restaurante

| Equipo | Requisito |
|---|---|
| Computadora | Windows 10 u 11 y 4 GB de RAM. Puede ser la de la caja, y una usada sirve. Debe quedar encendida durante el horario de atención. |
| Router WiFi | El del local. Las tablets y la computadora deben estar en la misma red. Conviene conectar la computadora por cable. |
| Tablets | Android con Chrome. Por ejemplo, una para cocina y una por mozo. También sirven iPad o celulares. |
| Pendrive | Para el respaldo de la llave de cifrado. Se guarda fuera del local. |
| Recomendado | Un UPS pequeño (batería), para que un corte de luz no apague la computadora. |

## 2. Preparar el paquete (en tu computadora)

1. Haz doble clic en **crear-paquete.bat**.
2. Se crea `entrega\ElAmiguito-1.0.0.zip`. Ese ZIP **no lleva** datos de prueba, la llave ni tus cuentas: el restaurante parte de cero.

## 3. Instalar en la computadora del restaurante

1. Copia el ZIP en la computadora, haz clic derecho y elige **Extraer todo**. Usa una carpeta fija, por ejemplo `C:\ElAmiguito`. **No uses** Descargas, el Escritorio ni OneDrive.
2. Si no tiene Node.js, instálalo desde https://nodejs.org (versión LTS, todo con "Siguiente").
3. Haz clic derecho en **instalar.bat** y elige **Ejecutar como administrador**. El instalador:
   - comprueba que Node.js esté instalado;
   - hace que el sistema **se encienda solo** al prender la computadora;
   - crea en el escritorio los accesos "El Amiguito" (abre la app) y "El Amiguito - Servidor";
   - abre el firewall de Windows **solo para la red privada** del local;
   - pregunta si se debe evitar que la computadora se suspenda. Responde **S**;
   - enciende el servidor y abre la app.
4. Revisa que Windows tenga la red WiFi del local marcada como **Privada**: Configuración → Red e Internet → la red → Tipo de perfil: Privada.

## 4. Primer uso, con el dueño presente

1. En la computadora se abre la app y pide **crear la cuenta del dueño**. Que la cree el dueño, con su propia contraseña. Tú no debes conocerla.
2. Con el dueño, ejecuta **respaldo-a-pendrive.bat** y entrégale el pendrive. Explícale que es la llave de sus datos y que debe guardarlo en su casa.
3. En **Personal**, registren a cada trabajador. Cada uno recibe un **código de activación** de 6 dígitos para crear su contraseña la primera vez.
4. En **Carta**, carguen los platos y precios. En **Mesas**, ajusten las mesas del local.
5. En **Personal**, revisen el horario del turno (a qué hora se cierran las sesiones) y los tiempos de entrega.

## 5. Conectar las tablets

### Android: instalar la app (recomendado)
1. En la app del dueño, abre **Seguridad → Conectar tablets y celulares**. Ahí aparece la dirección de descarga, por ejemplo `http://192.168.1.20:3000/el-amiguito.apk`.
2. En cada tablet o celular, conectado al WiFi del local, abre Chrome y escribe esa dirección. Se descarga **el-amiguito.apk** (unos 110 KB).
3. Toca el archivo descargado y elige **Instalar**. La primera vez, Android pide permitir "instalar apps de esta fuente" para Chrome: actívalo, vuelve e instala.
4. Abre **El Amiguito**. La app **busca sola** la computadora del local en el WiFi. Si no la encuentra, escribe la dirección (por ejemplo `192.168.1.20`).
5. La app se abre a pantalla completa y mantiene la pantalla encendida, ideal para la cocina y la caja. Si la computadora cambia de dirección, la vuelve a buscar sola.
6. Cada trabajador entra con su nombre, su código de activación y su nueva contraseña.

En la pantalla de entrada, Chrome en Android también muestra el enlace **"Instalar la app para Android"**.

### iPhone o iPad
Abre la dirección (`http://192.168.1.20:3000`) en Safari y elige **Compartir → Agregar a inicio**.

**Importante: fija la dirección.** El router puede cambiar la dirección de la computadora al reiniciarse, y entonces las tablets dejan de conectar. Para evitarlo, entra a la configuración del router (normalmente `192.168.1.1` o `192.168.0.1`; el usuario y la contraseña suelen estar en una etiqueta del router) y busca **"Reserva DHCP"** o **"IP estática / Address Reservation"**. Ahí reserva la dirección actual para la computadora del local.

## 6. Mantenimiento

- **Actualizar la app Android:** cambia `versionCode` (súmale 1) y `versionName` en `android/AndroidManifest.xml`, ejecuta **compilar-apk.bat** y vuelve a crear el paquete. En las tablets se descarga e instala el APK nuevo **encima** del anterior; no se pierde la sesión.
- **Firma de la app:** está en `%LOCALAPPDATA%\ElAmiguito-build\firma` (en **tu** computadora de desarrollo). **Guarda una copia.** Sin ella no puedes publicar actualizaciones: Android las rechaza y habría que desinstalar y reinstalar la app en cada tablet.

- **Respaldos:** se guarda solo una copia cifrada cada día (las últimas 30) en `datos\respaldos`. Una vez por semana, ejecuta **respaldo-a-pendrive.bat**.
- **Si la computadora se daña o se cambia:** instala el ZIP en la nueva computadora, ejecuta **restaurar-respaldo.bat** con el pendrive y después **instalar.bat**.
- **Si el dueño olvida su contraseña:** cierra la ventana del servidor y ejecuta **recuperar-dueno.bat**. Te dará un código de activación para crear una contraseña nueva. Luego vuelve a abrir "El Amiguito - Servidor".
- **Si un trabajador olvida su contraseña:** el dueño va a Personal y toca **Reiniciar contraseña**.
- **Si se pierde una tablet:** ve a Seguridad y toca **Cerrar todas las demás sesiones**.
- **Actualizar a una versión nueva:** cierra el servidor, extrae el ZIP nuevo **encima** de la carpeta (la carpeta `datos` y la llave no se tocan) y vuelve a abrir el servidor.

## 7. Si algo falla

| Problema | Solución |
|---|---|
| La tablet no abre la página | ¿Está en el mismo WiFi? ¿La ventana del servidor está abierta? ¿La dirección es la que muestra Seguridad? ¿La red de Windows está marcada como Privada? |
| "No se pudo abrir la base de datos… falta la llave" | Copia `clave.key` del pendrive a `%LOCALAPPDATA%\ElAmiguito\`, o usa restaurar-respaldo.bat. |
| "Ya está funcionando en esta computadora" | El servidor ya está encendido (se inicia solo). Abre el acceso "El Amiguito" del escritorio. |
| La ventana del servidor se cerró | Abre "El Amiguito - Servidor" del escritorio. Si el servidor falla por un error, se vuelve a encender solo. |

## Seguridad: qué decirle al dueño

- Los nombres del personal están cifrados. Las contraseñas no las puede ver nadie, ni el dueño ni el técnico.
- La llave está en la computadora y en su pendrive. **Sin el pendrive, si la computadora se daña, los datos no se recuperan.**
- El sistema es solo para el WiFi del local. No hay que abrirlo a internet.
- Conviene que el WiFi de los clientes sea una red distinta (red de invitados), o al menos que su contraseña no sea la misma del sistema.
