# Restaurante El Amiguito: sistema de gestión

Sistema para el restaurante: el mozo toma el pedido en la mesa, la cocina lo recibe al instante, la caja cobra sin errores y el dueño ve las ventas en vivo. Funciona en tablet, celular y computador.

> Las capturas son de una demostración con **datos ficticios**.

## Estado del proyecto

| Parte | Estado |
|---|---|
| Mozo, cocina, caja y dueño | Listo |
| Personal con códigos de activación, carta, mesas e ingresos | Listo |
| Seguridad: nombres cifrados, bloqueo por intentos, sesiones por turno | Listo |
| Instalación en el local, con encendido automático y respaldos diarios | Listo ([ENTREGA.md](ENTREGA.md)) |
| App Android (APK) | Listo |
| Versión en la nube con solo dispositivos autorizados | Preparada ([NUBE.md](NUBE.md)); falta crear la cuenta en Railway |

## Así se ve

### Dueño: ventas del día en vivo
![Panel de ingresos](docs/capturas/02-ingresos.webp)

### Mozo: el salón de un vistazo
![Mesas del mozo](docs/capturas/03-mozo.webp)

### Mozo: tomar el pedido
![Pedido de una mesa](docs/capturas/04-mozo-pedido.webp)

### Cocina: los pedidos llegan solos y en orden
![Pantalla de cocina](docs/capturas/05-cocina.webp)

### Caja: pre-cuenta con IVA y cobro
![Pantalla de caja](docs/capturas/06-caja.webp)

### Personal y carta
![Personal](docs/capturas/07-personal.webp)
![Carta](docs/capturas/09-carta.webp)

### Seguridad
![Seguridad](docs/capturas/08-seguridad.webp)

### En el celular
<p>
<img src="docs/capturas/10-celular-mozo.webp" alt="Mozo en el celular" width="260">
<img src="docs/capturas/11-celular-cocina.webp" alt="Cocina en el celular" width="260">
<img src="docs/capturas/12-acceso-restringido.jpg" alt="Acceso restringido en un equipo no autorizado" width="260">
</p>

La última imagen es lo que ve un equipo no autorizado: ni el nombre del restaurante ni la pantalla de entrada.

## Documentación

- [LEEME.md](LEEME.md): cómo se usa día a día.
- [ENTREGA.md](ENTREGA.md): instalación en el computador del local.
- [NUBE.md](NUBE.md): versión en la nube (unos 5 USD al mes).
