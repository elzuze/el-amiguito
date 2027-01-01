// Servidor del restaurante: API + sesiones por turno + tiempo real (Server-Sent Events) + archivos de la app
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
let base;
try {
  base = require('./db');
} catch (e) {
  // falta la llave, la base está dañada, etc.: no reintentar en bucle (código 3 lo entiende iniciar.bat)
  console.error(`\n  No se pudo abrir la base de datos.\n  ${e.message}\n`);
  process.exit(3);
}
const { db, transaccion, leerConfig, guardarConfig, generarCodigo, respaldar, estadoRespaldos, copiaParaDescargar, EN_NUBE } = base;
// dispositivos autorizados: obligatorio en la nube, opcional en el local (DISPOSITIVOS=1)
const CON_DISPOSITIVOS = EN_NUBE || process.env.DISPOSITIVOS === '1';
const URL_PUBLICA = process.env.URL_PUBLICA || (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : '');
const { cifrar, descifrar, normalizarNombre, indiceNombre, hashToken } = require('./cifrado');

const { crearCliente, ErrorMp } = require('./mercadopago');

const PUERTO = Number(process.env.PORT) || 3000;
const PUBLICO = path.join(__dirname, 'public');

const ALERGENOS = ['pescado', 'mariscos', 'mani', 'gluten', 'lacteos', 'huevo', 'picante'];
const EXCEPCIONES = [
  'alergia_mariscos', 'alergia_pescado', 'alergia_mani', 'sin_gluten',
  'sin_lacteos', 'sin_huevo', 'sin_picante', 'sin_cebolla', 'vegetariano',
];
const CARGOS = ['dueno', 'mozo', 'cocina', 'caja'];
const METODOS = ['efectivo', 'tarjeta'];

// ---------- tiempo real ----------
const clientes = new Set();
// últimos avisos numerados, para quien no puede recibirlos en vivo (algunas redes y túneles los retienen)
const recientes = [];
let numeroAviso = Date.now();
function avisar(tipo, datos = {}) {
  recientes.push({ n: ++numeroAviso, tipo, ...datos });
  if (recientes.length > 200) recientes.shift();
  const msg = `event: cambio\ndata: ${JSON.stringify({ tipo, ...datos })}\n\n`;
  for (const c of clientes) c.res.write(msg);
}
setInterval(() => {
  const ahora = Date.now();
  for (const c of clientes) {
    if (c.expira <= ahora) { c.res.write('event: sesion\ndata: {"tipo":"expirada"}\n\n'); c.res.end(); clientes.delete(c); }
    else c.res.write(': ping\n\n');
  }
}, 25000);

// ---------- utilidades ----------
class ErrorApi extends Error {
  constructor(status, mensaje, extra) { super(mensaje); this.status = status; this.extra = extra; }
}
const texto = (v, max = 300) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const entero = (v) => {
  const n = Number(v);
  if (!Number.isInteger(n)) throw new ErrorApi(400, 'Número inválido');
  return n;
};
const lista = (v, permitidos) =>
  Array.isArray(v) ? [...new Set(v.filter((x) => permitidos.includes(x)))] : [];
// el nombre se busca por su índice ciego (HMAC), nunca por el nombre legible
const claveNombre = (s) => (normalizarNombre(s) ? indiceNombre(s) : '');
const inicioDelDia = (d = new Date()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };

function leerCuerpo(req) {
  return new Promise((resolve, reject) => {
    if (Number(req.headers['content-length'] || 0) > 64 * 1024) {
      req.resume(); // descarta el cuerpo sin guardarlo
      return reject(new ErrorApi(413, 'Demasiado grande'));
    }
    const trozos = [];
    let largo = 0;
    req.on('data', (c) => {
      trozos.push(c);
      largo += c.length;
      if (largo > 64 * 1024) { reject(new ErrorApi(413, 'Demasiado grande')); req.destroy(); }
    });
    req.on('end', () => {
      const datos = Buffer.concat(trozos).toString('utf8');
      if (!datos) return resolve({});
      try { resolve(JSON.parse(datos)); } catch { reject(new ErrorApi(400, 'JSON inválido')); }
    });
    req.on('error', reject);
  });
}

const CABECERAS_SEGURIDAD = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
    + "font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; "
    + "form-action 'self'; object-src 'none'",
};

function enviar(res, status, cuerpo) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(cuerpo));
}

// ---------- contraseñas y sesiones ----------
function hashClave(clave, sal) {
  return crypto.scryptSync(String(clave), sal, 64).toString('hex');
}
function claveCorrecta(t, clave) {
  if (!t.sal || !t.clave_hash) return false;
  const a = Buffer.from(hashClave(clave, t.sal), 'hex');
  const b = Buffer.from(t.clave_hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function fijarClave(id, clave) {
  const sal = crypto.randomBytes(16).toString('hex');
  db.prepare('UPDATE trabajadores SET sal = ?, clave_hash = ? WHERE id = ?').run(sal, hashClave(clave, sal), id);
}
// el personal puede usar una corta (hay freno a intentos y, en la nube, solo entran equipos aprobados);
// la del dueño protege ventas y ajustes, así que es más larga
function validarNuevaClave(clave, cargo) {
  const c = String(clave || '');
  const minimo = cargo === 'dueno' ? 6 : 4;
  if (c.length < minimo) throw new ErrorApi(400, `La contraseña debe tener al menos ${minimo} letras o números`);
  if (c.length > 200) throw new ErrorApi(400, 'La contraseña es demasiado larga');
  if (/^(.)\1+$/.test(c) || ['1234', '12345', '4321', '123456', '1234567', '12345678', '654321', 'qwerty', 'password', 'contraseña'].includes(c.toLowerCase())) {
    throw new ErrorApi(400, 'Esa contraseña es muy fácil de adivinar. Usa una más difícil.');
  }
}

// La sesión dura hasta el fin del turno de hoy. Si ya pasó el fin del turno, hasta la medianoche.
function finDeSesion() {
  const ahora = new Date();
  const [h, m] = (leerConfig('turno_fin') || '20:00').split(':').map(Number);
  const fin = new Date(ahora); fin.setHours(h, m, 0, 0);
  if (ahora < fin) return fin.getTime();
  const medianoche = new Date(ahora); medianoche.setHours(23, 59, 59, 999);
  return medianoche.getTime();
}
function crearSesion(trabajador) {
  const token = crypto.randomBytes(24).toString('hex');
  const expira = finDeSesion();
  db.prepare('DELETE FROM sesiones WHERE expira_en < ?').run(Date.now());
  db.prepare('INSERT INTO sesiones (token, trabajador_id, creada_en, expira_en) VALUES (?,?,?,?)').run(hashToken(token), trabajador.id, Date.now(), expira);
  return { token, expira_en: expira, usuario: publico(trabajador) };
}
const publico = (t) => ({ id: t.id, nombre: descifrar(t.nombre), cargo: t.cargo });

function usuarioDeToken(token) {
  if (!token || token.length > 200) return null;
  const fila = db.prepare(`SELECT t.*, s.expira_en FROM sesiones s JOIN trabajadores t ON t.id = s.trabajador_id
                           WHERE s.token = ? AND s.expira_en > ? AND t.activo = 1`).get(hashToken(token), Date.now());
  return fila ? { ...fila, nombre: descifrar(fila.nombre) } : null;
}

// IP del cliente: en la nube llega detrás del proxy del proveedor, que agrega la IP real al final de X-Forwarded-For
function ipDe(req) {
  if (EN_NUBE) {
    const xff = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (xff.length) return xff[xff.length - 1];
  }
  return req.socket.remoteAddress || '';
}

// freno a contraseñas adivinadas: 5 fallos bloquean ese nombre (1 min, luego 2, 4… hasta 30 min)
// y 20 fallos desde un mismo dispositivo lo bloquean 15 min
const intentos = new Map();
const espera = (hasta) => {
  const s = Math.ceil((hasta - Date.now()) / 1000);
  return s > 90 ? `${Math.ceil(s / 60)} minutos` : `${s} segundos`;
};
function revisarIntentos(...claves) {
  for (const clave of claves) {
    const i = intentos.get(clave);
    if (i && i.hasta > Date.now()) throw new ErrorApi(429, `Demasiados intentos. Espera ${espera(i.hasta)}.`);
  }
}
function fallo(clave, ip) {
  const i = intentos.get(clave) || { n: 0, hasta: 0, bloqueos: 0 };
  i.n += 1;
  if (i.n >= 5) { i.hasta = Date.now() + Math.min(30, 2 ** i.bloqueos) * 60000; i.n = 0; i.bloqueos += 1; }
  intentos.set(clave, i);
  if (ip) {
    const d = intentos.get(ip) || { n: 0, hasta: 0 };
    d.n += 1;
    if (d.n >= 20) { d.hasta = Date.now() + 15 * 60000; d.n = 0; }
    intentos.set(ip, d);
  }
}
setInterval(() => { const a = Date.now(); for (const [k, v] of intentos) if (v.hasta < a - 3600000) intentos.delete(k); }, 600000).unref();

// ---------- consultas ----------
const filaPlato = (p) => ({ ...p, alergenos: JSON.parse(p.alergenos), disponible: !!p.disponible });

function itemsDe(pedidoIds) {
  if (!pedidoIds.length) return {};
  const marcas = pedidoIds.map(() => '?').join(',');
  const filas = db.prepare(`SELECT * FROM pedido_items WHERE pedido_id IN (${marcas}) ORDER BY id`).all(...pedidoIds);
  const porPedido = {};
  for (const f of filas) (porPedido[f.pedido_id] ||= []).push({ ...f, excepciones: JSON.parse(f.excepciones) });
  return porPedido;
}
function conItems(pedidos) {
  const items = itemsDe(pedidos.map((p) => p.id));
  return pedidos.map((p) => ({ ...p, mozo: descifrar(p.mozo), items: items[p.id] || [] }));
}

const TIEMPOS_DEF = { cocina: 15, mozo: 3 };
function tiempos() {
  const n = (k) => { const v = Number(leerConfig(`tiempo_${k}`)); return Number.isInteger(v) && v > 0 ? v : TIEMPOS_DEF[k]; };
  return { cocina: n('cocina'), mozo: n('mozo') };
}

// ---------- mesas de cada mozo ----------
const mozosActivos = () => db.prepare(`SELECT id, nombre FROM trabajadores WHERE cargo = 'mozo' AND activo = 1 ORDER BY id`).all()
  .map((t) => ({ id: t.id, nombre: descifrar(t.nombre) }));
// reparte por tramos seguidos (1-7, 8-13…) para que cada mozo tenga sus mesas juntas
function repartirMesas(ids) {
  const mesas = db.prepare('SELECT id FROM mesas WHERE activa = 1 ORDER BY numero').all();
  const poner = db.prepare('UPDATE mesas SET mozo_id = ? WHERE id = ?');
  mesas.forEach((m, i) => poner.run(ids.length ? ids[Math.floor((i * ids.length) / mesas.length)] : null, m.id));
}
// se llama al cambiar el personal o las mesas. Si el dueño asignó a mano, su reparto se respeta
// y solo se ubican las mesas que quedaron sin mozo (con quien tenga menos).
function ajustarMesas(mesaNueva) {
  const ids = mozosActivos().map((t) => t.id);
  if (leerConfig('mesas_reparto') !== 'manual') return repartirMesas(ids);
  const huerfanas = db.prepare('SELECT id, mozo_id FROM mesas WHERE activa = 1').all()
    .filter((m) => (m.mozo_id != null && !ids.includes(m.mozo_id)) || m.id === mesaNueva);
  for (const m of huerfanas) {
    db.prepare('UPDATE mesas SET mozo_id = NULL WHERE id = ?').run(m.id);
    const cuantas = (id) => db.prepare('SELECT COUNT(*) AS n FROM mesas WHERE activa = 1 AND mozo_id = ?').get(id).n;
    const menos = [...ids].sort((a, b) => cuantas(a) - cuantas(b))[0];
    if (menos) db.prepare('UPDATE mesas SET mozo_id = ? WHERE id = ?').run(menos, m.id);
  }
}
ajustarMesas();

// si se cancelaron todos los boletos, la mesa vuelve a estar libre
const CON_PEDIDOS = `EXISTS (SELECT 1 FROM pedidos x WHERE x.cuenta_id = c.id AND x.estado <> 'cancelado')`;

function estadoGeneral() {
  const categorias = db.prepare('SELECT * FROM categorias ORDER BY orden, id').all();
  const platos = db.prepare('SELECT * FROM platos WHERE activo = 1 ORDER BY nombre').all().map(filaPlato);
  const mesas = db.prepare(`
    SELECT m.id, m.numero, m.mozo_id, c.id AS cuenta_id, c.abierta_en, c.confirmada_en,
      (SELECT COALESCE(SUM(i.precio * i.cantidad), 0) FROM pedidos p JOIN pedido_items i ON i.pedido_id = p.id
        WHERE p.cuenta_id = c.id AND p.estado <> 'cancelado') AS total,
      (SELECT COUNT(*) FROM pedidos p WHERE p.cuenta_id = c.id AND p.estado = 'listo') AS listos,
      (SELECT COUNT(*) FROM pedidos p WHERE p.cuenta_id = c.id AND p.estado IN ('listo','servido')) AS entregados,
      (SELECT MIN(p.creado_en) FROM pedidos p WHERE p.cuenta_id = c.id AND p.estado IN ('pendiente','preparando')) AS espera_desde
    FROM mesas m
    LEFT JOIN cuentas c ON c.mesa_id = m.id AND c.estado = 'abierta' AND ${CON_PEDIDOS}
    WHERE m.activa = 1
    ORDER BY m.numero`).all();
  const mozos = new Map(mozosActivos().map((t) => [t.id, t.nombre]));
  const sentadas = new Map(db.prepare(`SELECT r.id, r.nombre, r.personas, r.abono, r.nota, c.mesa_id FROM reservas r JOIN cuentas c ON c.id = r.cuenta_id
                                       WHERE r.estado = 'llego' AND c.estado = 'abierta'`).all().map((r) => [r.mesa_id, r]));
  const proximas = new Map();
  const hoy = new Date();
  for (const r of db.prepare(`SELECT id, nombre, personas, en, mesa_id, items, nota FROM reservas WHERE estado = 'confirmada' AND mesa_id IS NOT NULL AND en >= ? AND en < ? ORDER BY en DESC`)
    .all(Math.max(inicioDelDia(), Date.now() - 2 * 3600000), new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1).getTime())) proximas.set(r.mesa_id, r);
  for (const m of mesas) {
    m.mozo = mozos.get(m.mozo_id) || null;
    const s = sentadas.get(m.id);
    const p = proximas.get(m.id);
    m.reserva = s ? { id: s.id, nombre: descifrar(s.nombre), personas: s.personas, abono: s.abono, nota: s.nota } : null;
    m.proxima = p ? { id: p.id, nombre: descifrar(p.nombre), personas: p.personas, en: p.en, nota: p.nota, conPedido: p.items !== '[]' } : null;
  }
  const activos = conItems(db.prepare(`
    SELECT p.*, m.numero AS mesa, m.mozo_id AS mesa_mozo_id,
      EXISTS (SELECT 1 FROM pedidos q WHERE q.cuenta_id = p.cuenta_id AND q.estado <> 'cancelado' AND q.creado_en < p.creado_en) AS agregado
    FROM pedidos p JOIN mesas m ON m.id = p.mesa_id
    WHERE p.estado IN ('pendiente','preparando','listo')
    ORDER BY p.creado_en, p.id`).all());
  return { categorias, platos, mesas, pedidos: activos, alergenos: ALERGENOS, excepciones: EXCEPCIONES, tiempos: tiempos(), ahora: Date.now() };
}

function detalleCuenta(cuenta) {
  const pedidos = conItems(db.prepare(`SELECT * FROM pedidos WHERE cuenta_id = ? AND estado <> 'cancelado' ORDER BY creado_en`).all(cuenta.id));
  const total = pedidos.reduce((s, p) => s + p.items.reduce((t, i) => t + i.precio * i.cantidad, 0), 0);
  const pendientes = pedidos.filter((p) => p.estado !== 'servido').length;
  const espera = pedidos.filter((p) => ['pendiente', 'preparando'].includes(p.estado)).map((p) => p.creado_en);
  return { ...cuenta, pedidos, total, pendientes, espera_desde: espera.length ? Math.min(...espera) : null,
           entregados: pedidos.filter((p) => ['listo', 'servido'].includes(p.estado)).length };
}
function cuentasAbiertas() {
  return db.prepare(`SELECT c.*, m.numero AS mesa FROM cuentas c JOIN mesas m ON m.id = c.mesa_id
                     WHERE c.estado = 'abierta' AND ${CON_PEDIDOS} ORDER BY m.numero`).all().map((c) => ({ ...detalleCuenta(c), mozo_id: mozoDeCuenta(c), tarjeta: ultimoPagoTarjeta(c.id),
                       abono: abonoDeCuenta(c.id) }));
}

// quién atendió: lo que diga la cuenta o, si no, el mozo que tomó más boletos
function mozoDeCuenta(c) {
  return c.mozo_id ?? db.prepare(`SELECT mozo_id FROM pedidos WHERE cuenta_id = ? AND estado <> 'cancelado' AND mozo_id IS NOT NULL
                                  GROUP BY mozo_id ORDER BY COUNT(*) DESC, MIN(id) LIMIT 1`).get(c.id)?.mozo_id ?? null;
}
// ventas cobradas y propinas de cada mozo
function porMozo(desde, hasta = Date.now() + 1) {
  const nombres = new Map(db.prepare('SELECT id, nombre, activo FROM trabajadores').all().map((t) => [t.id, t]));
  const m = new Map();
  for (const c of db.prepare(`SELECT id, mozo_id, total, propina FROM cuentas WHERE estado = 'pagada' AND pagada_en >= ? AND pagada_en < ?`).all(desde, hasta)) {
    const id = mozoDeCuenta(c);
    if (!m.has(id)) m.set(id, { id, nombre: nombres.has(id) ? descifrar(nombres.get(id).nombre) : 'Sin mozo', activo: !!nombres.get(id)?.activo, mesas: 0, ventas: 0, propinas: 0 });
    const x = m.get(id);
    x.mesas++; x.ventas += c.total; x.propinas += c.propina;
  }
  return [...m.values()].sort((a, b) => b.ventas - a.ventas);
}

function pagadasEntre(desde, hasta) {
  return db.prepare(`SELECT c.*, m.numero AS mesa, t.tipo, t.ultimos FROM cuentas c JOIN mesas m ON m.id = c.mesa_id
                     LEFT JOIN pagos_tarjeta t ON t.cuenta_id = c.id AND t.estado = 'aprobado'
                     WHERE c.estado = 'pagada' AND c.pagada_en >= ? AND c.pagada_en < ? ORDER BY c.pagada_en DESC`).all(desde, hasta)
    .map((c) => ({ ...c, cajero: descifrar(c.cajero) }));
}
function resumenPagadas(pagadas) {
  const porMetodo = { efectivo: 0, tarjeta: 0 };
  let total = 0;
  let propinas = 0; // aparte de las ventas: son de los mozos
  let abonos = 0; // parte de las ventas que ya estaba pagada con el abono de una reserva
  for (const c of pagadas) {
    const abono = Math.min(c.abono, c.total);
    if (c.metodo_pago) porMetodo[c.metodo_pago] += c.total - abono;
    abonos += abono; total += c.total; propinas += c.propina;
  }
  return { total, porMetodo, propinas, abonos, cuentas: pagadas.length };
}
function ventasDeHoy() {
  const pagadas = pagadasEntre(inicioDelDia(), Date.now() + 1);
  return { ...resumenPagadas(pagadas), pagadas, porMozo: porMozo(inicioDelDia()), mozos: mozosActivos(), fondo: fondoPropinas(), maquina: !!conexionMp(), alertas: alertasTarjeta(),
    reservas: abonosEntre(inicioDelDia(), Date.now() + 1) };
}

function ingresos() {
  const hoy = inicioDelDia();
  const pagadas = pagadasEntre(hoy, Date.now() + 1);
  const r = resumenPagadas(pagadas);
  const porHora = Array.from({ length: 24 }, () => 0);
  for (const c of pagadas) porHora[new Date(c.pagada_en).getHours()] += c.total;
  const platosTop = db.prepare(`
    SELECT i.nombre, SUM(i.cantidad) AS cantidad, SUM(i.cantidad * i.precio) AS monto
    FROM pedido_items i JOIN pedidos p ON p.id = i.pedido_id JOIN cuentas c ON c.id = p.cuenta_id
    WHERE c.estado = 'pagada' AND c.pagada_en >= ? AND p.estado <> 'cancelado'
    GROUP BY i.nombre ORDER BY monto DESC LIMIT 8`).all(hoy);
  const dias = [];
  for (let k = 6; k >= 0; k--) {
    const d = new Date(hoy); d.setDate(d.getDate() - k);
    const desde = d.getTime();
    const hasta = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    dias.push({ dia: desde, total: resumenPagadas(pagadasEntre(desde, hasta)).total });
  }
  const abiertas = cuentasAbiertas();
  // el mismo día de la semana pasada, hasta la misma hora, para comparar
  const semanaPasada = new Date(hoy); semanaPasada.setDate(semanaPasada.getDate() - 7);
  const finComparable = semanaPasada.getTime() + (Date.now() - hoy);
  const comparable = resumenPagadas(pagadasEntre(semanaPasada.getTime(), finComparable));
  return {
    ...r,
    promedio: r.cuentas ? Math.round(r.total / r.cuentas) : 0,
    porHora, platosTop, dias,
    semanaPasada: { total: comparable.total, cuentas: comparable.cuentas, dia: semanaPasada.getTime() },
    enCurso: { mesas: abiertas.length, total: abiertas.reduce((s, c) => s + c.total, 0) },
    pagadas: pagadas.slice(0, 30),
  };
}

// ---------- historial: ingresos por mes y por año (todo queda guardado en la base) ----------
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function totalesEntre(desde, hasta) {
  const f = db.prepare(`SELECT COALESCE(SUM(total), 0) AS total, COUNT(*) AS cuentas FROM cuentas
                        WHERE estado = 'pagada' AND pagada_en >= ? AND pagada_en < ?`).get(desde, hasta);
  return { total: f.total, cuentas: f.cuentas };
}
function historial(tipo, anio, mes) {
  const ahoraMs = Date.now();
  const esMes = tipo === 'mes';
  const desde = esMes ? new Date(anio, mes - 1, 1) : new Date(anio, 0, 1);
  const hasta = esMes ? new Date(anio, mes, 1) : new Date(anio + 1, 0, 1);
  const filas = db.prepare(`SELECT pagada_en, total, metodo_pago, propina, abono FROM cuentas
                            WHERE estado = 'pagada' AND pagada_en >= ? AND pagada_en < ?`).all(desde.getTime(), hasta.getTime());
  const n = esMes ? new Date(anio, mes, 0).getDate() : 12;
  const serie = Array.from({ length: n }, (_, k) => {
    const ini = esMes ? new Date(anio, mes - 1, k + 1) : new Date(anio, k, 1);
    return { n: k + 1, desde: ini.getTime(), total: 0, cuentas: 0, futuro: ini.getTime() > ahoraMs };
  });
  const porMetodo = { efectivo: 0, tarjeta: 0 };
  let total = 0;
  let propinas = 0;
  let abonos = 0;
  for (const c of filas) {
    const abono = Math.min(c.abono, c.total);
    abonos += abono;
    propinas += c.propina;
    const d = new Date(c.pagada_en);
    const k = esMes ? d.getDate() - 1 : d.getMonth();
    serie[k].total += c.total; serie[k].cuentas++;
    if (c.metodo_pago) porMetodo[c.metodo_pago] += c.total - abono;
    total += c.total;
  }
  const enCurso = desde.getTime() <= ahoraMs && ahoraMs < hasta.getTime();
  // período anterior: el mes o el año previo; si este está en curso, solo hasta el mismo punto
  const antDesde = esMes ? new Date(anio, mes - 2, 1) : new Date(anio - 1, 0, 1);
  const antHasta = esMes ? new Date(anio, mes - 1, 1) : new Date(anio, 0, 1);
  let antCorte = antHasta.getTime();
  if (enCurso) {
    const c = esMes ? new Date(anio, mes - 2, new Date().getDate(), new Date().getHours(), new Date().getMinutes())
      : new Date(anio - 1, new Date().getMonth(), new Date().getDate(), new Date().getHours(), new Date().getMinutes());
    antCorte = Math.min(antCorte, c.getTime());
  }
  const anterior = { ...totalesEntre(antDesde.getTime(), antCorte), completo: totalesEntre(antDesde.getTime(), antHasta.getTime()).total, parcial: enCurso };
  const platosTop = db.prepare(`
    SELECT i.nombre, SUM(i.cantidad) AS cantidad, SUM(i.cantidad * i.precio) AS monto
    FROM pedido_items i JOIN pedidos p ON p.id = i.pedido_id JOIN cuentas c ON c.id = p.cuenta_id
    WHERE c.estado = 'pagada' AND c.pagada_en >= ? AND c.pagada_en < ? AND p.estado <> 'cancelado'
    GROUP BY i.nombre ORDER BY monto DESC LIMIT 10`).all(desde.getTime(), hasta.getTime());
  const conVentas = serie.filter((x) => x.total > 0);
  const mejor = conVentas.length ? conVentas.reduce((a, b) => (b.total > a.total ? b : a)) : null;
  const primera = db.prepare(`SELECT MIN(pagada_en) AS m FROM cuentas WHERE estado = 'pagada'`).get().m;
  const transcurridos = serie.filter((x) => !x.futuro).length || 1;
  return {
    tipo, anio, mes: esMes ? mes : null,
    nombre: esMes ? `${MESES[mes - 1]} ${anio}` : String(anio),
    total, cuentas: filas.length, porMetodo, propinas, abonos,
    promedio: filas.length ? Math.round(total / filas.length) : 0,
    promedioPorUnidad: Math.round(total / transcurridos),
    enCurso, serie, anterior, platosTop, mejor,
    primerAnio: primera ? new Date(primera).getFullYear() : new Date().getFullYear(),
    ahora: ahoraMs,
  };
}

// ---------- rendimiento del equipo: compara a cada trabajador con los de su mismo cargo ----------
// en los promedios de tiempo no cuentan los boletos que alguien olvidó marcar (más de 1 hora al mozo, 3 horas en cocina);
// en la puntualidad sí cuentan, como fuera de la meta
const TOPE_MOZO = 60 * 60000;
const TOPE_COCINA = 3 * 60 * 60000;
function inicioPeriodo(periodo) {
  const d = new Date(inicioDelDia());
  if (periodo === 'semana') { const dia = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dia); } // desde el lunes
  if (periodo === 'mes') d.setDate(1);
  return d.getTime();
}
function rendimiento(periodo) {
  const desde = inicioPeriodo(periodo);
  const meta = tiempos();
  const nombres = new Map(db.prepare('SELECT id, nombre, activo FROM trabajadores').all()
    .map((t) => [t.id, { nombre: descifrar(t.nombre), activo: !!t.activo }]));
  const quien = (id, respaldo) => ({ id, nombre: nombres.get(id)?.nombre || respaldo || 'Sin nombre', activo: nombres.get(id)?.activo ?? false });
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);
  const min = (ms) => (ms == null ? null : Math.round(ms / 60000 * 10) / 10);
  // puntaje 0–100 dentro del mismo cargo: el promedio de las partes que tienen datos
  const puntuar = (lista, partes) => {
    for (const x of lista) {
      const vals = partes.map((f) => f(x)).filter((v) => v != null);
      x.puntaje = vals.length ? Math.round(vals.reduce((s, v) => s + v, 0) / vals.length) : 0;
    }
    lista.sort((a, b) => b.puntaje - a.puntaje);
    lista.forEach((x, i) => { x.puesto = i + 1; });
    return lista;
  };

  const cobrado = new Map(porMozo(desde).filter((x) => x.id != null).map((x) => [x.id, x]));
  const mozos = db.prepare(`
    SELECT p.mozo_id AS id, MAX(p.mozo) AS respaldo,
      SUM(CASE WHEN p.servido_en IS NOT NULL AND p.listo_en IS NOT NULL THEN 1 ELSE 0 END) AS entregas,
      AVG(CASE WHEN p.servido_en IS NOT NULL AND p.listo_en IS NOT NULL AND p.servido_en - p.listo_en <= ${TOPE_MOZO} THEN p.servido_en - p.listo_en END) AS espera,
      SUM(CASE WHEN p.servido_en IS NOT NULL AND p.listo_en IS NOT NULL AND p.servido_en - p.listo_en <= ? THEN 1 ELSE 0 END) AS a_tiempo
    FROM pedidos p WHERE p.creado_en >= ? AND p.estado <> 'cancelado' AND p.mozo_id IS NOT NULL
    GROUP BY p.mozo_id`).all(meta.mozo * 60000, desde);
  for (const id of cobrado.keys()) if (!mozos.some((x) => x.id === id)) mozos.push({ id, respaldo: null, entregas: 0, espera: null, a_tiempo: 0 });
  mozos.forEach((x, i) => {
    const c = cobrado.get(x.id) || { ventas: 0, mesas: 0, propinas: 0 };
    mozos[i] = { ...quien(x.id, descifrar(x.respaldo)), ventas: c.ventas, mesas: c.mesas, propinas: c.propinas,
      ticket: c.mesas ? Math.round(c.ventas / c.mesas) : 0, entregas: x.entregas, espera: min(x.espera), puntualidad: pct(x.a_tiempo, x.entregas) };
  });
  const maxVentas = Math.max(1, ...mozos.map((x) => x.ventas));
  puntuar(mozos, [(x) => (x.ventas / maxVentas) * 100, (x) => x.puntualidad]);

  const cocina = db.prepare(`
    SELECT p.cocinero_id AS id, COUNT(*) AS boletos,
      (SELECT COALESCE(SUM(i.cantidad), 0) FROM pedido_items i JOIN pedidos q ON q.id = i.pedido_id
        WHERE q.cocinero_id = p.cocinero_id AND q.listo_en >= ?) AS platos,
      AVG(CASE WHEN p.listo_en - p.creado_en <= ${TOPE_COCINA} THEN p.listo_en - p.creado_en END) AS prep,
      SUM(CASE WHEN p.listo_en - p.creado_en <= ? THEN 1 ELSE 0 END) AS a_tiempo
    FROM pedidos p WHERE p.listo_en >= ? AND p.cocinero_id IS NOT NULL
    GROUP BY p.cocinero_id`).all(desde, meta.cocina * 60000, desde)
    .map((x) => ({ ...quien(x.id), boletos: x.boletos, platos: x.platos, prep: min(x.prep), puntualidad: pct(x.a_tiempo, x.boletos) }));
  const maxPlatos = Math.max(1, ...cocina.map((x) => x.platos));
  puntuar(cocina, [(x) => (x.platos / maxPlatos) * 100, (x) => x.puntualidad]);

  // el nombre del cajero está cifrado (distinto en cada fila): los cobros antiguos sin cajero_id se agrupan por nombre ya descifrado
  const grupos = new Map();
  // los cobros antiguos solo guardaron el nombre: se busca a quién corresponde (aunque ya no trabaje)
  const idPorNombre = new Map();
  for (const [id, t] of nombres) {
    const k = normalizarNombre(t.nombre);
    if (k && (!idPorNombre.has(k) || t.activo)) idPorNombre.set(k, id);
  }
  const buscarId = (nombre) => idPorNombre.get(normalizarNombre(nombre)) ?? null;
  for (const c of db.prepare(`SELECT cajero_id, cajero, total, metodo_pago FROM cuentas WHERE estado = 'pagada' AND pagada_en >= ?`).all(desde)) {
    const nombre = descifrar(c.cajero) || '';
    const id = c.cajero_id ?? (nombre ? buscarId(nombre) : null);
    const clave = id != null ? `id:${id}` : `n:${nombre}`;
    const g = grupos.get(clave) || { ...quien(id, nombre), cobros: 0, monto: 0, efectivo: 0, tarjeta: 0 };
    g.cobros++; g.monto += c.total; if (c.metodo_pago) g[c.metodo_pago]++;
    grupos.set(clave, g);
  }
  const caja = [...grupos.values()];
  const maxCobros = Math.max(1, ...caja.map((x) => x.cobros));
  puntuar(caja, [(x) => (x.cobros / maxCobros) * 100]);

  return { periodo, desde, meta, mozos, cocina, caja };
}

const mozoDeMesa = (mesaId) => db.prepare('SELECT mozo_id FROM mesas WHERE id = ?').get(mesaId)?.mozo_id ?? null;

function pedidoPorId(id) {
  const p = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(id);
  if (!p) throw new ErrorApi(404, 'Pedido no encontrado');
  return p;
}
function cambiarEstado(id, desde, hacia, campoTiempo) {
  const p = pedidoPorId(id);
  if (!desde.includes(p.estado)) throw new ErrorApi(409, `El pedido ya está "${p.estado}"`);
  if (campoTiempo) db.prepare(`UPDATE pedidos SET estado = ?, ${campoTiempo} = ? WHERE id = ?`).run(hacia, Date.now(), id);
  else db.prepare('UPDATE pedidos SET estado = ? WHERE id = ?').run(hacia, id);
  return p;
}

function validarPlato(b) {
  const nombre = texto(b.nombre, 80);
  if (!nombre) throw new ErrorApi(400, 'El plato necesita un nombre');
  const precio = Math.round(Number(b.precio));
  if (!Number.isFinite(precio) || precio < 0) throw new ErrorApi(400, 'Precio inválido');
  const categoria_id = entero(b.categoria_id);
  if (!db.prepare('SELECT 1 FROM categorias WHERE id = ?').get(categoria_id)) throw new ErrorApi(400, 'Sección inválida');
  return {
    nombre, precio, categoria_id,
    descripcion: texto(b.descripcion, 240),
    alergenos: JSON.stringify(lista(b.alergenos, ALERGENOS)),
    disponible: b.disponible === false ? 0 : 1,
  };
}

function validarHora(v) {
  const s = String(v || '');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) throw new ErrorApi(400, 'Hora inválida (usa HH:MM)');
  return s;
}

const hayDueno = () => !!db.prepare(`SELECT 1 FROM trabajadores WHERE cargo = 'dueno' AND activo = 1`).get();

// ---------- rutas ----------
// roles: null = público; [] = cualquier usuario con sesión; ['mozo', ...] = solo esos cargos (el dueño puede todo)
const rutas = [];
const ruta = (metodo, patron, roles, fn) => rutas.push({ metodo, patron: new RegExp(`^${patron}$`), roles, fn });
const TODOS = [];
const DUENO = ['dueno'];

ruta('GET', '/api/salud', null, () => ({ ok: true }));

ruta('GET', '/api/inicio', null, () => ({
  necesitaDueno: !hayDueno(),
  turno: { inicio: leerConfig('turno_inicio'), fin: leerConfig('turno_fin') },
}));

ruta('POST', '/api/configurar', null, (b, p, u, token, req) => {
  if (hayDueno()) throw new ErrorApi(409, 'El restaurante ya tiene dueño registrado');
  // con dispositivos autorizados, solo un dispositivo aprobado con el código de instalación llega hasta aquí
  if (CON_DISPOSITIVOS && !req.dispositivo) throw new ErrorApi(403, 'Dispositivo no autorizado', { dispositivo: false });
  const nombre = texto(b.nombre, 80);
  if (nombre.length < 2) throw new ErrorApi(400, 'Escribe tu nombre');
  validarNuevaClave(b.clave, 'dueno');
  const id = db.prepare('INSERT INTO trabajadores (nombre, nombre_clave, cargo, creado_en) VALUES (?,?,?,?)')
    .run(cifrar(nombre), claveNombre(nombre), 'dueno', Date.now()).lastInsertRowid;
  fijarClave(id, b.clave);
  return crearSesion(db.prepare('SELECT * FROM trabajadores WHERE id = ?').get(id));
});

// acepta el nombre completo o solo una parte ("Rosa" entra como "Rosa Quispe") si no hay dos personas que calcen
function buscarTrabajador(escrito) {
  const exacto = db.prepare('SELECT * FROM trabajadores WHERE nombre_clave = ? AND activo = 1').get(claveNombre(escrito));
  if (exacto) return exacto;
  const partes = normalizarNombre(escrito).split(' ');
  const calzan = db.prepare('SELECT * FROM trabajadores WHERE activo = 1').all().filter((t) => {
    const nombre = normalizarNombre(descifrar(t.nombre)).split(' ');
    return partes.every((p) => nombre.includes(p));
  });
  if (calzan.length > 1) throw new ErrorApi(409, 'Hay más de una persona con ese nombre. Escríbelo completo.');
  return calzan[0];
}
ruta('POST', '/api/entrar', null, (b, p, u, token, req) => {
  if (!claveNombre(b.nombre)) throw new ErrorApi(400, 'Escribe tu nombre');
  const ip = `ip:${ipDe(req)}`;
  revisarIntentos(ip);
  const t = buscarTrabajador(b.nombre);
  const clave = t ? t.nombre_clave : claveNombre(b.nombre); // el freno cuenta por persona, se escriba como se escriba
  revisarIntentos(clave);
  if (!t) { fallo(clave, ip); throw new ErrorApi(401, 'No encontramos ese nombre. Pídele al dueño que te registre.'); }
  const nombre = descifrar(t.nombre);
  if (t.clave_hash && b.registrar) {
    throw new ErrorApi(409, 'Ya tienes tu contraseña creada. Entra con ella aquí.', { yaRegistrado: true });
  }
  if (!t.clave_hash) {
    // primera vez: el trabajador crea su contraseña con el código de activación que le da el dueño
    if (b.codigo == null) throw new ErrorApi(409, 'Es tu primera vez: escribe tu código de activación y crea tu contraseña', { primeraVez: true, nombre });
    const codigo = descifrar(t.codigo) || '';
    const dado = String(b.codigo || '').replace(/\D/g, '');
    if (!codigo || dado.length !== codigo.length || !crypto.timingSafeEqual(Buffer.from(dado), Buffer.from(codigo))) {
      fallo(clave, ip);
      throw new ErrorApi(401, 'El código de activación no es correcto. Pídeselo al dueño.', { primeraVez: true, nombre });
    }
    validarNuevaClave(b.clave, t.cargo);
    fijarClave(t.id, b.clave);
    db.prepare('UPDATE trabajadores SET codigo = NULL WHERE id = ?').run(t.id);
    intentos.delete(clave);
    return crearSesion(t);
  }
  if (!claveCorrecta(t, b.clave)) { fallo(clave, ip); throw new ErrorApi(401, 'Contraseña incorrecta'); }
  intentos.delete(clave);
  return crearSesion(t);
});

ruta('POST', '/api/salir', TODOS, (b, p, u, token) => {
  db.prepare('DELETE FROM sesiones WHERE token = ?').run(hashToken(token));
  return { ok: true };
});
ruta('GET', '/api/yo', TODOS, (b, p, u) => ({ usuario: publico(u), expira_en: u.expira_en }));

ruta('GET', '/api/cambios/(\\d+)', TODOS, (b, [desde]) => ({
  n: numeroAviso,
  avisos: Number(desde) ? recientes.filter((a) => a.n > Number(desde)) : [],
}));
ruta('GET', '/api/estado', TODOS, () => estadoGeneral());
ruta('GET', '/api/cuentas', ['mozo', 'caja'], () => cuentasAbiertas());
ruta('GET', '/api/ventas', ['caja'], () => ventasDeHoy());
ruta('GET', '/api/ingresos', DUENO, () => ingresos());
// cobros de un día, y el detalle completo de uno
ruta('GET', '/api/cobros/(\\d{4})-(\\d{2})-(\\d{2})', DUENO, (b, [a, m, d]) => {
  const desde = new Date(Number(a), Number(m) - 1, Number(d));
  if (desde.getMonth() !== Number(m) - 1 || desde.getDate() !== Number(d)) throw new ErrorApi(400, 'Fecha inválida');
  const nombres = new Map(db.prepare('SELECT id, nombre FROM trabajadores').all().map((t) => [t.id, t.nombre]));
  const hasta = new Date(Number(a), Number(m) - 1, Number(d) + 1).getTime();
  const cobros = pagadasEntre(desde.getTime(), hasta);
  return {
    dia: `${a}-${m}-${d}`, ...resumenPagadas(cobros), quitados: quitados('q.creado_en >= ? AND q.creado_en < ?', desde.getTime(), hasta),
    reservas: abonosEntre(desde.getTime(), hasta),
    cobros: cobros.map((c) => ({ id: c.id, mesa: c.mesa, pagada_en: c.pagada_en, total: c.total, propina: c.propina, metodo_pago: c.metodo_pago,
      tipo: c.tipo, ultimos: c.ultimos, mozo: descifrar(nombres.get(mozoDeCuenta(c))) || null })),
  };
});
ruta('GET', '/api/cobros/detalle/(\\d+)', DUENO, (b, [id]) => {
  const c = db.prepare(`SELECT c.*, m.numero AS mesa FROM cuentas c JOIN mesas m ON m.id = c.mesa_id WHERE c.id = ? AND c.estado = 'pagada'`).get(entero(id));
  if (!c) throw new ErrorApi(404, 'Cobro no encontrado');
  const mozo = db.prepare('SELECT nombre FROM trabajadores WHERE id = ?').get(mozoDeCuenta(c));
  const t = db.prepare(`SELECT tipo, marca, ultimos, cuotas, manual, orden_id FROM pagos_tarjeta WHERE cuenta_id = ? AND estado = 'aprobado'`).get(c.id);
  return {
    abono: c.abono, reserva: descifrar(db.prepare('SELECT nombre FROM reservas WHERE cuenta_id = ?').get(c.id)?.nombre) || null,
    id: c.id, mesa: c.mesa, abierta_en: c.abierta_en, pagada_en: c.pagada_en, total: c.total, propina: c.propina, metodo_pago: c.metodo_pago, recibido: c.recibido,
    mozo: mozo ? descifrar(mozo.nombre) : null, cajero: descifrar(c.cajero) || null, tarjeta: t || null, quitados: quitados('q.cuenta_id = ?', c.id),
    pedidos: detalleCuenta(c).pedidos.map((p) => ({ creado_en: p.creado_en, nota: p.nota,
      items: p.items.map((i) => ({ nombre: i.nombre, precio: i.precio, cantidad: i.cantidad, excepciones: i.excepciones, nota: i.nota })) })),
  };
});
ruta('GET', '/api/historial/mes/(\\d{4})/(\\d{1,2})', DUENO, (b, [a, m]) => {
  const anio = entero(a); const mes = entero(m);
  if (!(anio >= 2000 && anio <= 2100 && mes >= 1 && mes <= 12)) throw new ErrorApi(400, 'Fecha inválida');
  return historial('mes', anio, mes);
});
ruta('GET', '/api/historial/anio/(\\d{4})', DUENO, (b, [a]) => {
  const anio = entero(a);
  if (!(anio >= 2000 && anio <= 2100)) throw new ErrorApi(400, 'Fecha inválida');
  return historial('anio', anio);
});
ruta('GET', '/api/rendimiento/(hoy|semana|mes)', DUENO, (b, [periodo]) => rendimiento(periodo));

// un boleto para cocina. Va dentro de una transacción
function guardarPedido({ cuenta, mesa, mozo, nota, ahora, items, entregado = false }) {
  const id = Number(db.prepare('INSERT INTO pedidos (cuenta_id, mesa_id, mozo_id, mozo, nota, creado_en) VALUES (?,?,?,?,?,?)')
    .run(cuenta, mesa, mozo.id, cifrar(mozo.nombre), nota, ahora).lastInsertRowid);
  const ins = db.prepare('INSERT INTO pedido_items (pedido_id, plato_id, nombre, precio, cantidad, excepciones, nota) VALUES (?,?,?,?,?,?,?)');
  for (const it of items) ins.run(id, it.plato_id, it.nombre, it.precio, it.cantidad, JSON.stringify(it.excepciones || []), it.nota || '');
  // ya entregado (una bebida, un postre): entra servido a la cuenta, sin pasar por cocina ni contar en sus tiempos
  if (entregado) db.prepare(`UPDATE pedidos SET estado = 'servido', servido_en = ? WHERE id = ?`).run(ahora, id);
  return id;
}
ruta('POST', '/api/pedidos', ['mozo'], (b, p, u) => {
  const mesa = db.prepare('SELECT * FROM mesas WHERE id = ? AND activa = 1').get(entero(b.mesa_id));
  if (!mesa) throw new ErrorApi(400, 'Mesa inválida');
  if (!Array.isArray(b.items) || !b.items.length) throw new ErrorApi(400, 'El boleto está vacío');

  const getPlato = db.prepare('SELECT * FROM platos WHERE id = ? AND activo = 1');
  const items = b.items.map((it) => {
    const plato = getPlato.get(entero(it.plato_id));
    if (!plato) throw new ErrorApi(400, 'Un plato ya no existe en la carta');
    if (!plato.disponible) throw new ErrorApi(409, `"${plato.nombre}" está agotado`);
    const cantidad = entero(it.cantidad);
    if (cantidad < 1 || cantidad > 99) throw new ErrorApi(400, 'Cantidad inválida');
    return { plato, cantidad, excepciones: lista(it.excepciones, EXCEPCIONES), nota: texto(it.nota, 200) };
  });

  const id = transaccion(() => {
    const ahora = Date.now();
    let cuenta = db.prepare(`SELECT id FROM cuentas WHERE mesa_id = ? AND estado = 'abierta'`).get(mesa.id);
    if (cuenta && pagoActivo(cuenta.id)) throw new ErrorApi(409, 'Caja está cobrando esta mesa con tarjeta. Espera a que termine para enviar otro boleto.');
    if (!cuenta) cuenta = { id: db.prepare('INSERT INTO cuentas (mesa_id, abierta_en) VALUES (?, ?)').run(mesa.id, ahora).lastInsertRowid };
    // si el cliente pide algo más, la cuenta sale de caja hasta que el mozo la confirme otra vez
    const vacia = !db.prepare(`SELECT 1 FROM pedidos WHERE cuenta_id = ? AND estado <> 'cancelado'`).get(cuenta.id);
    db.prepare('UPDATE cuentas SET confirmada_en = NULL, propina = 0, mozo_id = NULL, abierta_en = CASE WHEN ? THEN ? ELSE abierta_en END WHERE id = ?').run(vacia ? 1 : 0, ahora, cuenta.id);
    return guardarPedido({ cuenta: cuenta.id, mesa: mesa.id, mozo: u, nota: texto(b.nota, 200), ahora, entregado: b.entregado === true,
      items: items.map((it) => ({ plato_id: it.plato.id, nombre: it.plato.nombre, precio: it.plato.precio, cantidad: it.cantidad, excepciones: it.excepciones, nota: it.nota })) });
  });
  avisar(b.entregado === true ? 'pedido_servido' : 'nuevo_pedido', { id, mesa: mesa.numero });
  return { id };
});

ruta('POST', '/api/pedidos/(\\d+)/tomar', ['cocina'], (b, [id], u) => {
  cambiarEstado(entero(id), ['pendiente'], 'preparando', 'tomado_en');
  db.prepare('UPDATE pedidos SET cocinero_id = ? WHERE id = ?').run(u.id, entero(id));
  avisar('pedido_tomado', { id: entero(id) });
  return { ok: true };
});
ruta('POST', '/api/pedidos/(\\d+)/devolver', ['cocina'], (b, [id]) => {
  cambiarEstado(entero(id), ['preparando'], 'pendiente');
  db.prepare('UPDATE pedidos SET tomado_en = NULL, cocinero_id = NULL WHERE id = ?').run(entero(id));
  avisar('pedido_devuelto', { id: entero(id) });
  return { ok: true };
});
ruta('POST', '/api/pedidos/(\\d+)/entregar', ['cocina'], (b, [id], u) => {
  // Cuerpo opcional { items: [{ id, cantidad }] }: solo esos platos salen. Sin cuerpo, sale el boleto completo.
  const p = pedidoPorId(entero(id));
  if (!['preparando', 'pendiente'].includes(p.estado)) throw new ErrorApi(409, `El pedido ya está "${p.estado}"`);
  const items = db.prepare('SELECT * FROM pedido_items WHERE pedido_id = ? ORDER BY id').all(p.id);
  const elegidos = new Map();
  if (Array.isArray(b.items)) {
    for (const x of b.items) {
      const it = items.find((i) => i.id === entero(x.id));
      const n = entero(x.cantidad);
      if (!it || !(n >= 0) || n > it.cantidad) throw new ErrorApi(400, 'Cantidad inválida');
      if (n) elegidos.set(it.id, n);
    }
    if (!elegidos.size) throw new ErrorApi(400, 'Marca al menos un plato listo');
  }
  const completo = !elegidos.size || items.every((i) => elegidos.get(i.id) === i.cantidad);
  const ahora = Date.now();
  let salida = p.id;
  transaccion(() => {
    if (completo) {
      db.prepare(`UPDATE pedidos SET estado = 'listo', listo_en = ?, tomado_en = COALESCE(tomado_en, ?), cocinero_id = COALESCE(cocinero_id, ?) WHERE id = ?`)
        .run(ahora, ahora, u.id, p.id);
      return;
    }
    // los platos listos se separan en un boleto propio que pasa al mozo; el resto sigue en cocina
    salida = Number(db.prepare(`INSERT INTO pedidos (cuenta_id, mesa_id, mozo_id, mozo, nota, estado, creado_en, tomado_en, listo_en, cocinero_id)
                                VALUES (?,?,?,?,?, 'listo', ?,?,?,?)`)
      .run(p.cuenta_id, p.mesa_id, p.mozo_id, p.mozo, p.nota, p.creado_en, p.tomado_en ?? ahora, ahora, p.cocinero_id ?? u.id).lastInsertRowid);
    for (const it of items) {
      const n = elegidos.get(it.id);
      if (!n) continue;
      if (n === it.cantidad) db.prepare('UPDATE pedido_items SET pedido_id = ? WHERE id = ?').run(salida, it.id);
      else {
        db.prepare('UPDATE pedido_items SET cantidad = cantidad - ? WHERE id = ?').run(n, it.id);
        db.prepare('INSERT INTO pedido_items (pedido_id, plato_id, nombre, precio, cantidad, excepciones, nota) VALUES (?,?,?,?,?,?,?)')
          .run(salida, it.plato_id, it.nombre, it.precio, n, it.excepciones, it.nota);
      }
    }
    if (p.estado === 'pendiente') db.prepare(`UPDATE pedidos SET estado = 'preparando', tomado_en = ?, cocinero_id = ? WHERE id = ?`).run(ahora, u.id, p.id);
  });
  const mesa = db.prepare('SELECT numero FROM mesas WHERE id = ?').get(p.mesa_id).numero;
  const platos = db.prepare('SELECT nombre, cantidad FROM pedido_items WHERE pedido_id = ?').all(salida)
    .map((i) => `${i.cantidad}× ${i.nombre}`).join(', ');
  avisar('pedido_listo', { id: salida, mesa, platos, mozo_id: p.mozo_id, mesa_mozo_id: mozoDeMesa(p.mesa_id), parcial: !completo });
  return { ok: true, parcial: !completo };
});
ruta('POST', '/api/pedidos/(\\d+)/servido', ['mozo'], (b, [id]) => {
  cambiarEstado(entero(id), ['listo'], 'servido', 'servido_en');
  avisar('pedido_servido', { id: entero(id) });
  return { ok: true };
});
ruta('POST', '/api/pedidos/(\\d+)/cancelar', ['mozo'], (b, [id]) => {
  if (pagoActivo(pedidoPorId(entero(id)).cuenta_id)) throw new ErrorApi(409, 'Caja está cobrando esta mesa con tarjeta. Espera a que termine.');
  cambiarEstado(entero(id), ['pendiente'], 'cancelado');
  avisar('pedido_cancelado', { id: entero(id) });
  return { ok: true };
});

// ---------- cobrar ----------
// revisa que la cuenta se pueda cobrar y devuelve el total calculado por el servidor
function cuentaCobrable(id, b) {
  const { cuenta, total } = cuentaAbierta(id, b);
  // caja cobra solo lo que el mozo ya sirvió y confirmó con el cliente
  if (!cuenta.confirmada_en) throw new ErrorApi(409, 'El mozo aún no confirma esta cuenta con el cliente.');
  const propina = propinaValida(b.propina ?? cuenta.propina, total);
  const abono = abonoDeCuenta(cuenta.id);
  if (b.abono != null && Number(b.abono) !== abono) throw new ErrorApi(409, 'El abono de la reserva cambió. Revisa el nuevo monto.');
  return { cuenta, total, propina, aPagar: total + propina - abono };
}
// abono de la reserva sentada en esta cuenta: ya está pagado y se descuenta al cobrar
function abonoDeCuenta(cuentaId) {
  return db.prepare(`SELECT abono FROM reservas WHERE cuenta_id = ? AND estado = 'llego'`).get(cuentaId)?.abono || 0;
}
function cuentaAbierta(id, b) {
  const cuenta = db.prepare('SELECT c.*, m.numero AS mesa FROM cuentas c JOIN mesas m ON m.id = c.mesa_id WHERE c.id = ?').get(entero(id));
  if (!cuenta) throw new ErrorApi(404, 'Cuenta no encontrada');
  if (cuenta.estado !== 'abierta') throw new ErrorApi(409, 'Esta cuenta ya fue cobrada');
  if (pagoActivo(cuenta.id)) throw new ErrorApi(409, 'Esta mesa tiene un cobro con tarjeta en curso. Espera el resultado o cancélalo.');
  const { total, pedidos, pendientes } = detalleCuenta(cuenta);
  if (b.total != null && Number(b.total) !== total) throw new ErrorApi(409, 'La cuenta cambió. Revisa el nuevo total.');
  return { cuenta, total, pedidos, pendientes };
}
function propinaValida(v, total) {
  const propina = v == null || v === '' ? 0 : Number(v);
  if (!Number.isInteger(propina) || propina < 0) throw new ErrorApi(400, 'Propina inválida');
  if (propina > total) throw new ErrorApi(400, 'La propina no puede ser mayor que la cuenta. Revisa el monto.');
  return propina;
}

// el cliente está de acuerdo: la cuenta pasa a caja con la propina y el mozo que atendió
ruta('POST', '/api/cuentas/(\\d+)/confirmar', ['mozo'], (b, [id]) => {
  const { cuenta, total, pedidos, pendientes } = cuentaAbierta(id, b);
  if (!pedidos.length) throw new ErrorApi(409, 'Esta mesa no tiene nada que cobrar');
  if (pendientes) throw new ErrorApi(409, `Falta servir ${pendientes === 1 ? 'un boleto' : `${pendientes} boletos`}. Márcalo como servido antes de mandar la cuenta.`);
  const propina = propinaValida(b.propina, total);
  const mozo = mozoDeCuenta(cuenta);
  db.prepare('UPDATE cuentas SET confirmada_en = ?, propina = ?, mozo_id = ? WHERE id = ?').run(Date.now(), propina, mozo, cuenta.id);
  avisar('cuenta_lista', { id: cuenta.id, mesa: cuenta.mesa, monto: Math.max(0, total + propina - abonoDeCuenta(cuenta.id)) });
  return { total, propina };
});
ruta('POST', '/api/cuentas/(\\d+)/reabrir', ['mozo', 'caja'], (b, [id]) => {
  const { cuenta } = cuentaAbierta(id, {});
  db.prepare('UPDATE cuentas SET confirmada_en = NULL WHERE id = ?').run(cuenta.id);
  avisar('cuenta_reabierta', { id: cuenta.id });
  return { ok: true };
});
// quitar un plato de la cuenta, de a uno. El dueño, en cualquier momento antes de cobrar; caja, cuando ya la recibió.
// Si cocina aún no lo empieza es solo una corrección; si ya lo empezó, pide motivo y queda registrado para el dueño.
const MOTIVOS_QUITAR = ['no_servido', 'cliente', 'error', 'cortesia'];
ruta('POST', '/api/cuentas/(\\d+)/quitar', ['caja'], (b, [id], u) => {
  const { cuenta, total } = cuentaAbierta(id, b);
  if (u.cargo === 'caja' && !cuenta.confirmada_en) throw new ErrorApi(409, 'El mozo aún no manda esta cuenta a caja');
  const item = db.prepare(`SELECT i.*, p.estado FROM pedido_items i JOIN pedidos p ON p.id = i.pedido_id
                           WHERE p.cuenta_id = ? AND p.estado <> 'cancelado' AND i.plato_id = ? AND i.precio = ?
                           ORDER BY CASE p.estado WHEN 'pendiente' THEN 0 WHEN 'preparando' THEN 1 WHEN 'listo' THEN 2 ELSE 3 END, i.id DESC LIMIT 1`)
    .get(cuenta.id, entero(b.plato_id), entero(b.precio));
  if (!item) throw new ErrorApi(404, 'Ese plato ya no está en la cuenta');
  const empezado = item.estado !== 'pendiente';
  if (empezado && b.motivo == null) throw new ErrorApi(409, 'Cocina ya empezó ese plato. Toca Quitar otra vez y elige el motivo.');
  if (empezado && !MOTIVOS_QUITAR.includes(b.motivo)) throw new ErrorApi(400, 'Elige por qué se quita');
  const nuevo = total - item.precio;
  // si la propina era el 10% se recalcula; si era otro monto se respeta, sin pasar del nuevo total
  const diez = (n) => Math.round(n / 100) * 10;
  const propina = cuenta.propina === diez(total) ? diez(nuevo) : Math.min(cuenta.propina, nuevo);
  transaccion(() => {
    if (empezado) db.prepare('INSERT INTO platos_quitados (cuenta_id, nombre, precio, motivo, quien_id, quien, creado_en) VALUES (?,?,?,?,?,?,?)')
      .run(cuenta.id, item.nombre, item.precio, b.motivo, u.id, cifrar(u.nombre), Date.now());
    if (item.cantidad > 1) db.prepare('UPDATE pedido_items SET cantidad = cantidad - 1 WHERE id = ?').run(item.id);
    else db.prepare('DELETE FROM pedido_items WHERE id = ?').run(item.id);
    // un boleto sin platos se cancela; si no queda ninguno, la mesa se libera
    if (!db.prepare('SELECT 1 FROM pedido_items WHERE pedido_id = ?').get(item.pedido_id)) db.prepare(`UPDATE pedidos SET estado = 'cancelado' WHERE id = ?`).run(item.pedido_id);
    db.prepare('UPDATE cuentas SET propina = ? WHERE id = ?').run(propina, cuenta.id);
  });
  avisar('cuenta_corregida', { id: cuenta.id, mesa: cuenta.mesa, plato: item.nombre, enCocina: ['pendiente', 'preparando'].includes(item.estado) });
  return { total: nuevo, propina };
});
const quitados = (donde, ...valores) => db.prepare(`SELECT q.nombre, q.precio, q.motivo, q.quien, q.creado_en, m.numero AS mesa FROM platos_quitados q
  JOIN cuentas c ON c.id = q.cuenta_id JOIN mesas m ON m.id = c.mesa_id WHERE ${donde} ORDER BY q.id DESC`).all(...valores).map((q) => ({ ...q, quien: descifrar(q.quien) }));
ruta('PUT', '/api/cuentas/(\\d+)/mozo', ['caja'], (b, [id]) => {
  const { cuenta } = cuentaAbierta(id, {});
  const mozo = entero(b.mozo_id);
  if (!mozosActivos().some((t) => t.id === mozo)) throw new ErrorApi(400, 'Ese trabajador no es mozo');
  db.prepare('UPDATE cuentas SET mozo_id = ? WHERE id = ?').run(mozo, cuenta.id);
  avisar('cuenta_mozo', { id: cuenta.id });
  return { ok: true };
});
function cerrarCuenta(id, { total, propina, metodo, recibido = null, cajero, cajero_id }) {
  const abono = abonoDeCuenta(id);
  const sobra = abono - total - propina;
  db.prepare(`UPDATE cuentas SET estado='pagada', pagada_en=?, total=?, propina=?, abono=?, metodo_pago=?, recibido=?, cajero=?, cajero_id=? WHERE id=?`)
    .run(Date.now(), total, propina, Math.min(abono, total + propina), metodo, recibido, cajero, cajero_id, id);
  // consumió menos que su abono: caja le devuelve la diferencia en efectivo
  if (sobra > 0) db.prepare(`UPDATE reservas SET devuelto = ?, devuelto_metodo = 'efectivo', devuelto_en = ? WHERE cuenta_id = ?`).run(sobra, Date.now(), id);
  avisar('cuenta_cobrada', { id });
}

ruta('POST', '/api/cuentas/(\\d+)/cobrar', ['caja'], (b, [id], u) => {
  // "abono": el abono de la reserva ya cubre toda la cuenta y no queda nada que cobrar
  const metodo = METODOS.includes(b.metodo) ? b.metodo : null;
  if (!metodo && b.metodo !== 'abono') throw new ErrorApi(400, 'Elige un método de pago');
  const { cuenta, total, propina, aPagar } = cuentaCobrable(id, b);
  if (metodo && aPagar <= 0) throw new ErrorApi(409, 'El abono de la reserva ya cubre esta cuenta. No hay nada que cobrar.');
  if (!metodo && (aPagar > 0 || !abonoDeCuenta(cuenta.id))) throw new ErrorApi(409, 'El abono no alcanza para toda la cuenta. Cobra la diferencia.');
  const recibido = metodo === 'efectivo' && b.recibido != null && b.recibido !== '' ? Math.round(Number(b.recibido)) : null;
  if (recibido != null && (!Number.isFinite(recibido) || recibido < aPagar)) throw new ErrorApi(400, 'El monto recibido no cubre el total');
  cerrarCuenta(cuenta.id, { total, propina, metodo, recibido, cajero: cifrar(u.nombre), cajero_id: u.id });
  return { ok: true, total, propina, aPagar };
});

// ---------- tarjeta con Mercado Pago ----------
// La cuenta solo se da por pagada cuando Mercado Pago responde "processed" por el mismo monto.
// Cada intento queda en la base: si el servidor se reinicia a mitad de un cobro, al volver sigue consultándolo.
const PAGO_ACTIVO = `estado IN ('creando','esperando','revisar')`;
const SIN_CONTACTO_MS = Number(process.env.MP_SIN_CONTACTO_MS) || 60000;
const contacto = new Map(); // id del pago → última vez que Mercado Pago respondió
const consultando = new Set();
const proxima = new Map();
const MINIMO_MP = 100; // Mercado Pago no acepta cobros menores en pesos chilenos
const arranque = Date.now();

const tokenMp = () => process.env.MP_ACCESS_TOKEN || (leerConfig('mp_token') ? descifrar(leerConfig('mp_token')) : '');
function conexionMp() {
  const token = tokenMp();
  const maquina = leerConfig('mp_maquina');
  return token && maquina ? { mp: crearCliente(token), maquina } : null;
}
// cada pago es de una cuenta o del abono de una reserva; "quien" dice de cuál
const PAGOS_CON_ORIGEN = `FROM pagos_tarjeta p LEFT JOIN cuentas c ON c.id = p.cuenta_id LEFT JOIN mesas m ON m.id = c.mesa_id LEFT JOIN reservas r ON r.id = p.reserva_id`;
const conQuien = (p) => { if (!p) return p; const { reserva, ...x } = p; return { ...x, quien: x.reserva_id ? `Reserva de ${descifrar(reserva)}` : `Mesa ${x.mesa}` }; };
const pagoPorId = (id) => conQuien(db.prepare(`SELECT p.*, m.numero AS mesa, r.nombre AS reserva ${PAGOS_CON_ORIGEN} WHERE p.id = ?`).get(id));
function pagoActivo(cuentaId) {
  return db.prepare(`SELECT id FROM pagos_tarjeta WHERE cuenta_id = ? AND ${PAGO_ACTIVO}`).get(cuentaId);
}
function pagoActivoReserva(reservaId) {
  return db.prepare(`SELECT id FROM pagos_tarjeta WHERE reserva_id = ? AND ${PAGO_ACTIVO}`).get(reservaId);
}
const sinContacto = (p) => !!p.verificar && Date.now() - (contacto.get(p.id) || Math.max(arranque, p.creado_en)) > SIN_CONTACTO_MS;
function resumenPago(p) {
  return { id: p.id, estado: p.estado, detalle: p.detalle, monto: p.monto, total: p.total, propina: p.propina, creado_en: p.creado_en,
    cancelando: !!p.cancelar, sinContacto: sinContacto(p), porRevisar: p.estado === 'revisar' || sinContacto(p) };
}
function ultimoPagoTarjeta(id, campo = 'cuenta_id') {
  const p = db.prepare(`SELECT * FROM pagos_tarjeta WHERE ${campo} = ? ORDER BY id DESC LIMIT 1`).get(id);
  return p ? { ...resumenPago(p), activo: ['creando', 'esperando', 'revisar'].includes(p.estado) } : null;
}
function alertasTarjeta() {
  return db.prepare(`SELECT p.id, p.monto, p.alerta, p.creado_en, p.reserva_id, m.numero AS mesa, r.nombre AS reserva ${PAGOS_CON_ORIGEN}
                     WHERE p.alerta IS NOT NULL ORDER BY p.id`).all().map(conQuien);
}
function guardarPago(id, cambios) {
  const claves = Object.keys(cambios);
  db.prepare(`UPDATE pagos_tarjeta SET ${claves.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...claves.map((k) => cambios[k]), id);
}
function avisarPago(id) {
  const p = pagoPorId(id);
  avisar('pago_tarjeta', { id, cuenta: p.cuenta_id, reserva: p.reserva_id, quien: p.quien, mesa: p.mesa, estado: p.estado, detalle: p.detalle, monto: p.monto, propina: p.propina, tarjeta: p.tipo, ultimos: p.ultimos });
}
// cierra la cuenta (o confirma la reserva) con este pago. Devuelve false si ya no corresponde (se cobró de otra forma o cambió el total)
function aprobarPago(p, datos) {
  return transaccion(() => {
    if (p.reserva_id) {
      const r = reservaPorId(p.reserva_id);
      const otro = pagoActivoReserva(r.id);
      if (r.estado !== 'pendiente' || r.abono !== p.monto || (otro && otro.id !== p.id)) return false;
      guardarPago(p.id, { estado: 'aprobado', cerrado_en: Date.now(), ...datos });
      confirmarAbono(r.id, 'tarjeta', p);
      // propina que el cliente agregó en la máquina: al fondo, aparte del abono
      if (datos.propina > 0) db.prepare('INSERT INTO propinas_sueltas (monto, cajero_id, cajero, creado_en) VALUES (?,?,?,?)').run(datos.propina, p.cajero_id, p.cajero, Date.now());
      return true;
    }
    const cuenta = db.prepare('SELECT * FROM cuentas WHERE id = ?').get(p.cuenta_id);
    const otro = pagoActivo(p.cuenta_id);
    if (cuenta.estado !== 'abierta' || detalleCuenta(cuenta).total !== p.total || p.total + p.propina - abonoDeCuenta(cuenta.id) !== p.monto || (otro && otro.id !== p.id)) return false;
    guardarPago(p.id, { estado: 'aprobado', cerrado_en: Date.now(), ...datos });
    cerrarCuenta(p.cuenta_id, { total: p.total, propina: datos.propina ?? p.propina, metodo: 'tarjeta', cajero: p.cajero, cajero_id: p.cajero_id });
    return true;
  });
}

const FINALES = { failed: 'rechazado', canceled: 'cancelado', expired: 'vencido', refunded: 'cancelado' };
function aplicarOrden(id, orden) {
  const p = pagoPorId(id);
  if (!p.verificar) return;
  const pago = orden.transactions?.payments?.[0] || {};
  const detalle = String(pago.status_detail || orden.status_detail || '').slice(0, 60);
  const activo = ['creando', 'esperando', 'revisar'].includes(p.estado);
  const antes = `${p.estado}|${p.detalle}|${p.alerta}|${p.verificar}`;

  if (orden.status === 'processed') {
    const datos = {
      verificar: 0, detalle,
      tipo: String(pago.payment_method?.type || '').slice(0, 30) || null,
      marca: String(pago.payment_method?.id || '').slice(0, 30) || null,
      ultimos: String(pago.card?.last_digits || '').replace(/\D/g, '').slice(-4) || null,
      cuotas: Number(pago.payment_method?.installments) || null,
    };
    if (p.estado === 'aprobado') guardarPago(id, datos); // ya confirmado a mano: solo completa los datos
    else if (orden.external_reference !== p.referencia || Number(pago.amount) !== p.monto) {
      guardarPago(id, activo ? { estado: 'revisar', detalle: 'monto_distinto', verificar: 0 } : { alerta: 'duplicado', verificar: 0 });
    } else {
      // si el cliente agregó propina en la propia máquina, también va al fondo
      const extra = Math.max(0, Math.round(Number(pago.tip_amount)) || 0);
      const final = { ...datos, propina: p.propina + extra, monto: p.monto + extra };
      if (!aprobarPago(p, final)) guardarPago(id, { ...datos, estado: 'cancelado', alerta: 'duplicado', cerrado_en: Date.now() });
    }
  } else if (orden.status === 'action_required') {
    // casi nunca cambia y hay que mirar la máquina; igual se sigue consultando por si se confirma solo
    guardarPago(id, activo ? { estado: 'revisar', detalle } : { verificar: 0 });
  } else if (FINALES[orden.status]) {
    if (activo) guardarPago(id, { estado: FINALES[orden.status], detalle, verificar: 0, cerrado_en: Date.now() });
    else guardarPago(id, { verificar: 0, ...(p.estado === 'aprobado' ? { alerta: 'sin_pago' } : {}) });
  } else if (activo) guardarPago(id, { estado: 'esperando', detalle });

  const q = pagoPorId(id);
  if (antes !== `${q.estado}|${q.detalle}|${q.alerta}|${q.verificar}`) avisarPago(id);
}

const descripcionPago = (p) => (p.reserva_id ? 'Abono de reserva' : `Mesa ${p.mesa}`); // sin el nombre del cliente
async function consultarPago(id) {
  if (consultando.has(id)) return;
  consultando.add(id);
  try {
    let p = pagoPorId(id);
    const token = tokenMp();
    if (!p?.verificar || !token) return;
    const mp = crearCliente(token);
    let orden;
    if (!p.orden_id) {
      // no se supo si la orden llegó: se repite con la misma llave, que no genera un segundo cobro
      try {
        orden = await mp.crearOrden({ llave: p.llave, referencia: p.referencia, monto: p.monto, maquina: p.maquina, descripcion: descripcionPago(p) });
        guardarPago(id, { orden_id: String(orden.id) });
      } catch (e) {
        if (e.status === 409) { // existe, pero no sabemos cuál es
          contacto.set(id, Date.now());
          p = pagoPorId(id);
          guardarPago(id, ['creando', 'esperando'].includes(p.estado) ? { estado: 'revisar', detalle: 'sin_respuesta', verificar: 0 } : { verificar: 0 });
          return avisarPago(id);
        }
        throw e;
      }
    } else orden = await mp.verOrden(p.orden_id);
    contacto.set(id, Date.now());
    p = pagoPorId(id);
    // cancelación pedida cuando no había conexión: se cumple en cuanto Mercado Pago responde
    if (p.cancelar && (orden.status === 'created' || (orden.status === 'at_terminal' && p.estado === 'cancelado'))) {
      await mp.cancelarOrden(String(orden.id), crypto.randomUUID()).catch(() => {});
      orden = await mp.verOrden(String(orden.id));
    }
    aplicarOrden(id, orden);
  } catch (e) {
    if (!(e instanceof ErrorMp)) console.error(e);
    // al pasar un minuto sin respuesta, caja ve la opción de revisar la máquina
    const p = pagoPorId(id);
    if (p?.verificar && sinContacto(p) && !consultarPago.avisados.has(id)) { consultarPago.avisados.add(id); avisarPago(id); }
  } finally {
    consultando.delete(id);
  }
}
consultarPago.avisados = new Set();

function vigilarPagos() {
  const ahoraMs = Date.now();
  for (const p of db.prepare('SELECT id, estado, creado_en FROM pagos_tarjeta WHERE verificar = 1').all()) {
    if ((proxima.get(p.id) || 0) > ahoraMs) continue;
    const vivo = ['creando', 'esperando', 'revisar'].includes(p.estado) && ahoraMs - p.creado_en < 20 * 60000;
    proxima.set(p.id, ahoraMs + (vivo ? 1900 : 60000));
    consultarPago(p.id);
  }
}

ruta('POST', '/api/cuentas/(\\d+)/tarjeta', ['caja'], async (b, [id], u) => {
  const { cuenta, total, propina, aPagar } = cuentaCobrable(id, b);
  return mandarAMaquina({ cuenta_id: cuenta.id, mesa: cuenta.mesa, total, propina, monto: aPagar }, u);
});
async function mandarAMaquina({ cuenta_id = null, reserva_id = null, mesa, total, propina, monto }, u) {
  const con = conexionMp();
  if (!con) throw new ErrorApi(409, 'La máquina de Mercado Pago aún no está conectada. El dueño la conecta en Pagos.');
  if (monto <= 0) throw new ErrorApi(400, 'No hay nada que cobrar');
  if (monto < MINIMO_MP) throw new ErrorApi(400, `La máquina cobra desde ${pesos(MINIMO_MP)}. Cobra este monto en efectivo.`);
  const ocupada = conQuien(db.prepare(`SELECT p.reserva_id, m.numero AS mesa, r.nombre AS reserva ${PAGOS_CON_ORIGEN} WHERE p.maquina = ? AND p.${PAGO_ACTIVO}`).get(con.maquina));
  if (ocupada) throw new ErrorApi(409, `La máquina está ocupada con otro cobro (${ocupada.quien}). Espera a que termine.`);
  const pago = { llave: crypto.randomUUID(), referencia: `EA-${crypto.randomUUID()}`, monto };
  const pid = Number(db.prepare(`INSERT INTO pagos_tarjeta (cuenta_id, reserva_id, referencia, llave, maquina, total, propina, monto, cajero_id, cajero, creado_en)
                                 VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
    .run(cuenta_id, reserva_id, pago.referencia, pago.llave, con.maquina, total, propina, pago.monto, u.id, cifrar(u.nombre), Date.now()).lastInsertRowid);
  consultando.add(pid);
  try {
    const orden = await con.mp.crearOrden({ ...pago, maquina: con.maquina, descripcion: descripcionPago({ reserva_id, mesa }) });
    contacto.set(pid, Date.now());
    guardarPago(pid, { orden_id: String(orden.id) });
    aplicarOrden(pid, orden);
  } catch (e) {
    // rechazo claro o sin internet: no se creó ningún cobro. Si quedó la duda, sigue vigilándose sola.
    if (!(e instanceof ErrorMp)) console.error(e);
    const claro = e.enviado === false || (e.status >= 400 && e.status < 500 && ![408, 409, 423].includes(e.status));
    if (claro) {
      guardarPago(pid, { estado: 'error', detalle: String(e.codigo || 'sin_conexion').slice(0, 60), verificar: 0, cerrado_en: Date.now() });
      throw new ErrorApi(502, e.enviado === false ? 'No hay conexión con Mercado Pago. Revisa el internet; no se cobró nada.'
        : e.status === 401 ? 'Mercado Pago no reconoce la conexión. El dueño debe volver a conectarla en Pagos.'
          : `${e.message}. No se cobró nada.`);
    }
  } finally {
    consultando.delete(pid);
  }
  avisarPago(pid);
  return { ok: true, id: pid };
}

ruta('POST', '/api/tarjeta/(\\d+)/cancelar', ['caja'], async (b, [id]) => {
  const p = pagoPorId(entero(id));
  if (!p) throw new ErrorApi(404, 'Cobro no encontrado');
  if (!['creando', 'esperando'].includes(p.estado)) throw new ErrorApi(409, 'Este cobro ya terminó');
  guardarPago(p.id, { cancelar: 1 });
  let mensaje = null;
  if (p.orden_id) {
    try { await crearCliente(tokenMp()).cancelarOrden(p.orden_id, crypto.randomUUID()); }
    catch (e) {
      guardarPago(p.id, { cancelar: 0 });
      mensaje = e.status === 409 ? 'Cancélalo en la máquina: botón de abajo a la derecha y luego "Sí".' : 'No se pudo avisar a Mercado Pago. Cancélalo en la máquina.';
    }
    await consultarPago(p.id);
  }
  avisarPago(p.id);
  const estado = pagoPorId(p.id).estado;
  return { estado, mensaje: ['creando', 'esperando'].includes(estado) ? mensaje : null };
});

// ---------- imprimir la cuenta en la máquina ----------
// la impresora de la Point no asegura tildes ni eñes: se mandan sin ellas. Las llaves son órdenes de formato.
const paraImprimir = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[{}]/g, '').replace(/[^\x20-\x7e]/g, ' ');
const pesos = (n) => `$${String(n).replace(/\B(?=(\d{3})+$)/g, '.')}`;
function textoCuenta(mesa, { total, pedidos }, propina, mozo, abono = 0) {
  const ANCHO = 32;
  const fila = (a, b) => {
    const izq = paraImprimir(a).slice(0, ANCHO - b.length - 1);
    return izq + ' '.repeat(ANCHO - izq.length - b.length) + b;
  };
  const grupos = new Map();
  for (const p of pedidos) for (const it of p.items) {
    const k = `${it.nombre}|${it.precio}`;
    const g = grupos.get(k) || { nombre: it.nombre, precio: it.precio, cantidad: 0 };
    g.cantidad += it.cantidad;
    grupos.set(k, g);
  }
  const linea = '-'.repeat(ANCHO);
  const neto = Math.round(total / 1.19);
  const f = new Date();
  const dos = (n) => String(n).padStart(2, '0');
  let platos = [...grupos.values()].map((g) => fila(`${g.cantidad}x ${g.nombre}`, pesos(g.cantidad * g.precio)));
  if (platos.length > 80) platos = [...platos.slice(0, 80), `y ${platos.length - 80} platos mas`]; // tope de 4096 caracteres
  return ['{center}{w}EL AMIGUITO{/w}{/center}', '{center}Pre-cuenta (no es boleta){/center}',
    `{center}Mesa ${mesa} - ${dos(f.getDate())}/${dos(f.getMonth() + 1)}/${f.getFullYear()} ${dos(f.getHours())}:${dos(f.getMinutes())}{/center}`,
    ...(mozo ? [`{center}Atendio: ${paraImprimir(mozo).slice(0, 23)}{/center}`] : []),
    linea, ...platos, linea, fila('Neto', pesos(neto)), fila('IVA (19%)', pesos(total - neto)), `{b}${fila('TOTAL', pesos(total))}{/b}`,
    ...(propina ? [fila('Propina (voluntaria)', pesos(propina))] : []),
    ...(abono ? [fila('Abono de la reserva', `-${pesos(Math.min(abono, total + propina))}`)] : []),
    ...(propina || abono ? [`{b}${fila('A PAGAR', pesos(Math.max(0, total + propina - abono)))}{/b}`] : []),
    ...(propina ? [] : [fila('Propina sugerida (10%)', pesos(Math.round(total / 100) * 10))]),
    linea, '{center}Pague en caja con este papel{/center}', '{center}Gracias por su visita{/center}', '', ''].join('{br}');
}
ruta('POST', '/api/cuentas/(\\d+)/imprimir', ['mozo', 'caja'], async (b, [id]) => {
  const con = conexionMp();
  if (!con) throw new ErrorApi(409, 'La cuenta se imprime en la máquina de Mercado Pago, que aún no está conectada. El dueño la conecta en Pagos.');
  const cuenta = db.prepare('SELECT c.*, m.numero AS mesa FROM cuentas c JOIN mesas m ON m.id = c.mesa_id WHERE c.id = ?').get(entero(id));
  if (!cuenta) throw new ErrorApi(404, 'Cuenta no encontrada');
  if (db.prepare(`SELECT 1 FROM pagos_tarjeta WHERE maquina = ? AND ${PAGO_ACTIVO}`).get(con.maquina)) {
    throw new ErrorApi(409, 'La máquina está cobrando. Espera a que termine para imprimir.');
  }
  const propina = Math.max(0, Math.round(Number(b.propina)) || 0);
  try {
    await con.mp.imprimir({ llave: crypto.randomUUID(), referencia: `EAI-${crypto.randomUUID()}`, maquina: con.maquina, contenido: textoCuenta(cuenta.mesa, detalleCuenta(cuenta), propina, mozosActivos().find((t) => t.id === mozoDeCuenta(cuenta))?.nombre, abonoDeCuenta(cuenta.id) || cuenta.abono) });
  } catch (e) {
    if (!(e instanceof ErrorMp)) throw e;
    throw new ErrorApi(502, e.status === 409 ? 'La máquina está ocupada. Termina lo que tiene en pantalla y vuelve a imprimir.'
      : e.status === 401 ? 'Mercado Pago no reconoce la conexión. El dueño debe volver a conectarla en Pagos.'
        : !e.status ? 'No hay conexión con Mercado Pago. Revisa el internet y vuelve a imprimir.' : `${e.message}. No se imprimió.`);
  }
  return { ok: true };
});

// ---------- avisos de demora ----------
// Cocina: el boleto pasó su meta. Mozo: el plato listo sigue sin llevarse. Se repiten mientras siga pendiente.
const REPETIR_COCINA = 5 * 60000;
const REPETIR_MOZO = 3 * 60000;
const avisados = new Map(); // "pedido:para" → último aviso
function revisarDemoras() {
  const meta = tiempos();
  const t = Date.now();
  const vigentes = new Set();
  for (const p of db.prepare(`SELECT p.id, p.estado, p.creado_en, p.listo_en, p.mozo_id, m.numero AS mesa, m.mozo_id AS mesa_mozo_id
                              FROM pedidos p JOIN mesas m ON m.id = p.mesa_id WHERE p.estado IN ('pendiente','preparando','listo')`).all()) {
    const para = p.estado === 'listo' ? 'mozo' : 'cocina';
    const desde = para === 'mozo' ? p.listo_en : p.creado_en;
    const clave = `${p.id}:${para}`;
    vigentes.add(clave);
    const lleva = t - desde;
    if (lleva < meta[para] * 60000 || lleva > (para === 'mozo' ? TOPE_MOZO : TOPE_COCINA)) continue; // muy viejo = olvidado, no molesta más
    const antes = avisados.get(clave);
    if (antes && t - antes < (para === 'mozo' ? REPETIR_MOZO : REPETIR_COCINA)) continue;
    avisados.set(clave, t);
    avisar('demora', { para, id: p.id, mesa: p.mesa, minutos: Math.floor(lleva / 60000), sinTomar: p.estado === 'pendiente',
      primera: !antes, mozo_id: p.mozo_id, mesa_mozo_id: p.mesa_mozo_id });
  }
  for (const k of avisados.keys()) if (!vigentes.has(k)) avisados.delete(k);
}

// solo cuando Mercado Pago no puede dar la respuesta: una persona mira la máquina y dice qué pasó
ruta('POST', '/api/tarjeta/(\\d+)/resolver', ['caja'], async (b, [id], u) => {
  await consultarPago(entero(id)); // última oportunidad de tener la respuesta oficial
  const p = pagoPorId(entero(id));
  if (!p) throw new ErrorApi(404, 'Cobro no encontrado');
  if (!['creando', 'esperando', 'revisar'].includes(p.estado)) return { estado: p.estado };
  if (!resumenPago(p).porRevisar) throw new ErrorApi(409, 'Mercado Pago está respondiendo: espera el resultado en pantalla.');
  if (typeof b.aprobado !== 'boolean') throw new ErrorApi(400, 'Indica si la máquina aprobó el pago');
  const quien = { manual: 1, cajero: cifrar(u.nombre), cajero_id: u.id };
  if (b.aprobado) {
    if (!aprobarPago({ ...p, ...quien }, quien)) throw new ErrorApi(409, 'El monto cambió desde que se envió. Revisa el total antes de confirmar.');
  } else guardarPago(p.id, { ...quien, estado: 'cancelado', detalle: 'no_cobrado', cancelar: 1, cerrado_en: Date.now() });
  avisarPago(p.id);
  return { estado: pagoPorId(p.id).estado };
});
ruta('POST', '/api/tarjeta/(\\d+)/alerta-vista', ['caja'], (b, [id]) => {
  db.prepare('UPDATE pagos_tarjeta SET alerta = NULL WHERE id = ?').run(entero(id));
  avisar('pago_tarjeta');
  return { ok: true };
});

// --- conexión con Mercado Pago (dueño) ---
function errorDeMp(e) {
  if (e instanceof ErrorApi) return e;
  const texto = `${e.codigo} ${e.message}`;
  if (/store_pos_not_found/.test(texto)) return new ErrorApi(409, 'La máquina no está unida a una sucursal y una caja. Créalas en Mercado Pago → Tu negocio, inicia sesión otra vez en la máquina y elígelas ahí.');
  if (/terminal_not_allowed_action/.test(texto)) return new ErrorApi(409, 'Este modelo de máquina no permite recibir cobros desde la app. Tiene que ser una Point Smart 2.');
  if (e.status === 412) return new ErrorApi(409, 'Esa caja de Mercado Pago ya tiene otra máquina en modo integrado. Crea otra caja y une esta máquina a ella.');
  if (e.status === 401) return new ErrorApi(400, 'Mercado Pago no aceptó ese Access Token. Cópialo de nuevo desde Tus integraciones → Credenciales de producción.');
  return new ErrorApi(502, e.message || 'No se pudo hablar con Mercado Pago');
}
function sinCobrosEnCurso() {
  if (db.prepare(`SELECT 1 FROM pagos_tarjeta WHERE ${PAGO_ACTIVO}`).get()) throw new ErrorApi(409, 'Hay un cobro con tarjeta en curso. Espera a que termine.');
}
ruta('GET', '/api/pagos', DUENO, () => ({
  conectado: !!tokenMp(), porVariable: !!process.env.MP_ACCESS_TOKEN, maquina: leerConfig('mp_maquina') || null,
  alertas: alertasTarjeta(),
  ultimos: db.prepare(`SELECT p.id, p.estado, p.detalle, p.monto, p.propina, p.tipo, p.ultimos, p.manual, p.creado_en, p.reserva_id, m.numero AS mesa, r.nombre AS reserva
                       ${PAGOS_CON_ORIGEN} ORDER BY p.id DESC LIMIT 40`).all().map(conQuien),
}));
ruta('GET', '/api/pagos/maquinas', DUENO, async () => {
  if (!tokenMp()) throw new ErrorApi(409, 'Primero conecta la cuenta de Mercado Pago');
  try { return { maquinas: await crearCliente(tokenMp()).maquinas() }; } catch (e) { throw errorDeMp(e); }
});
ruta('PUT', '/api/pagos/token', DUENO, async (b) => {
  if (process.env.MP_ACCESS_TOKEN) throw new ErrorApi(409, 'El Access Token está definido como variable secreta del servidor');
  sinCobrosEnCurso();
  const token = String(b.token || '').trim();
  if (!/^[\w-]{20,300}$/.test(token)) throw new ErrorApi(400, 'Ese texto no parece un Access Token de Mercado Pago');
  let maquinas;
  try { maquinas = await crearCliente(token).maquinas(); } catch (e) { throw errorDeMp(e); }
  sinCobrosEnCurso();
  guardarConfig('mp_token', cifrar(token));
  if (!maquinas.some((m) => m.id === leerConfig('mp_maquina'))) db.prepare(`DELETE FROM config WHERE clave = 'mp_maquina'`).run();
  avisar('pagos');
  return { maquinas };
});
ruta('PUT', '/api/pagos/maquina', DUENO, async (b) => {
  sinCobrosEnCurso();
  if (!tokenMp()) throw new ErrorApi(409, 'Primero conecta la cuenta de Mercado Pago');
  const mp = crearCliente(tokenMp());
  try {
    const m = (await mp.maquinas()).find((x) => x.id === String(b.id));
    if (!m) throw new ErrorApi(404, 'Esa máquina no está en tu cuenta de Mercado Pago');
    const cambia = m.modo !== 'PDV' || leerConfig('mp_maquina') !== m.id;
    if (m.modo !== 'PDV') await mp.activarPdv(m.id);
    guardarConfig('mp_maquina', m.id);
    avisar('pagos');
    return { ok: true, reiniciar: cambia }; // el cambio de modo solo vale después de apagar y encender la máquina
  } catch (e) { throw errorDeMp(e); }
});
ruta('DELETE', '/api/pagos/token', DUENO, () => {
  sinCobrosEnCurso();
  if (process.env.MP_ACCESS_TOKEN) throw new ErrorApi(409, 'El Access Token está definido como variable secreta del servidor: quítalo ahí');
  db.prepare(`DELETE FROM config WHERE clave IN ('mp_token','mp_maquina')`).run();
  avisar('pagos');
  return { ok: true };
});

// ---------- reservas con abono ----------
// pendiente (falta el abono) → confirmada (abono pagado) → llego (sentada en una mesa) | no_llego | cancelada
// El abono no es venta cuando se recibe: se descuenta de la cuenta el día que el cliente viene.
const ENTRE_RESERVAS_MS = 2 * 3600000; // una misma mesa no se reserva dos veces con menos de 2 horas entre medio
const reservaPorId = (id) => db.prepare('SELECT * FROM reservas WHERE id = ?').get(id);
function reservaDe(id) {
  const r = reservaPorId(entero(id));
  if (!r) throw new ErrorApi(404, 'Reserva no encontrada');
  return r;
}
// abono_metodo NULL con abonado_en = por transferencia (lo mismo para devuelto_metodo con devuelto_en)
const METODOS_ABONO = [...METODOS, 'transferencia'];
function confirmarAbono(id, metodo, { cajero, cajero_id }) {
  db.prepare(`UPDATE reservas SET estado = 'confirmada', abono_metodo = ?, abonado_en = ?, cajero = ?, cajero_id = ? WHERE id = ?`).run(metodo === 'transferencia' ? null : metodo, Date.now(), cajero, cajero_id, id);
}
function sinPagoEnCurso(r) {
  if (pagoActivoReserva(r.id)) throw new ErrorApi(409, 'El abono se está cobrando con tarjeta. Espera el resultado o cancélalo.');
}
// dinero de los abonos que entró y salió en un período, para cuadrar la caja
function abonosEntre(desde, hasta) {
  const lista = db.prepare('SELECT id, nombre, en, estado, abono, abono_metodo, abonado_en FROM reservas WHERE abonado_en >= ? AND abonado_en < ? ORDER BY abonado_en DESC').all(desde, hasta)
    .map((r) => ({ ...r, nombre: descifrar(r.nombre) }));
  const devueltos = db.prepare('SELECT id, nombre, devuelto, devuelto_metodo, devuelto_en FROM reservas WHERE devuelto > 0 AND devuelto_en >= ? AND devuelto_en < ? ORDER BY devuelto_en DESC').all(desde, hasta)
    .map((r) => ({ ...r, nombre: descifrar(r.nombre) }));
  const suma = (metodo) => lista.filter((r) => r.abono_metodo === metodo).reduce((s, r) => s + r.abono, 0);
  return { efectivo: suma('efectivo'), tarjeta: suma('tarjeta'), transferencia: suma(null), devuelto: devueltos.reduce((s, r) => s + r.devuelto, 0), lista, devueltos };
}
function validarReserva(b, actual) {
  const nombre = texto(b.nombre, 80);
  if (!nombre) throw new ErrorApi(400, 'Escribe a nombre de quién es la reserva');
  const telefono = texto(b.telefono, 20);
  if (telefono && !/^\+?[\d ()-]{6,20}$/.test(telefono)) throw new ErrorApi(400, 'Revisa el teléfono: solo números');
  const f = String(b.fecha || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const h = String(b.hora || '').match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!f || !h) throw new ErrorApi(400, 'Elige el día y la hora de la reserva');
  const dia = new Date(Number(f[1]), Number(f[2]) - 1, Number(f[3]), Number(h[1]), Number(h[2]));
  if (dia.getDate() !== Number(f[3])) throw new ErrorApi(400, 'Esa fecha no existe');
  const en = dia.getTime();
  if (en !== actual?.en && en < Date.now() - 15 * 60000) throw new ErrorApi(400, 'Esa hora ya pasó');
  if (en > Date.now() + 366 * 86400000) throw new ErrorApi(400, 'La reserva puede ser hasta un año adelante');
  const personas = entero(b.personas);
  if (personas < 1 || personas > 200) throw new ErrorApi(400, 'Escribe cuántas personas vienen');

  let mesa_id = null;
  if (b.mesa_id != null && b.mesa_id !== '') {
    const mesa = db.prepare('SELECT id, numero FROM mesas WHERE id = ? AND activa = 1').get(entero(b.mesa_id));
    if (!mesa) throw new ErrorApi(400, 'Esa mesa ya no existe');
    const choca = db.prepare(`SELECT en FROM reservas WHERE mesa_id = ? AND id <> ? AND estado IN ('pendiente','confirmada') AND ABS(en - ?) < ? ORDER BY ABS(en - ?) LIMIT 1`)
      .get(mesa.id, actual?.id || 0, en, ENTRE_RESERVAS_MS, en);
    if (choca) {
      const d = new Date(choca.en);
      throw new ErrorApi(409, `La mesa ${mesa.numero} ya está reservada a las ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}. Elige otra mesa o deja 2 horas entre ambas.`);
    }
    mesa_id = mesa.id;
  }

  // lo que ya estaba pedido conserva el precio que se le dijo al cliente
  const antes = new Map((actual ? JSON.parse(actual.items) : []).map((i) => [i.plato_id, i]));
  const pedidos = Array.isArray(b.items) ? b.items : [];
  if (pedidos.length > 80) throw new ErrorApi(400, 'Son demasiados platos para una reserva');
  const items = pedidos.map((it) => {
    const plato = db.prepare('SELECT id, nombre, precio FROM platos WHERE id = ? AND activo = 1').get(entero(it.plato_id));
    const previo = antes.get(Number(it.plato_id));
    if (!plato && !previo) throw new ErrorApi(400, 'Un plato ya no existe en la carta');
    const cantidad = entero(it.cantidad);
    if (cantidad < 1 || cantidad > 99) throw new ErrorApi(400, 'Cantidad inválida');
    return { plato_id: Number(it.plato_id), nombre: previo?.nombre || plato.nombre, precio: previo?.precio ?? plato.precio, cantidad };
  });
  if (new Set(items.map((i) => i.plato_id)).size !== items.length) throw new ErrorApi(400, 'Hay un plato repetido en el pedido');

  // con el abono ya pagado el monto no se toca
  let abono = actual?.abono;
  if (!actual || actual.estado === 'pendiente') {
    abono = entero(b.abono);
    if (abono < MINIMO_MP || abono > 5000000) throw new ErrorApi(400, `El abono debe ser de ${pesos(MINIMO_MP)} o más`);
  }
  return { nombre: cifrar(nombre), telefono: telefono ? cifrar(telefono) : null, en, personas, mesa_id, nota: texto(b.nota, 200), items: JSON.stringify(items), abono };
}

ruta('GET', '/api/reservas', ['caja'], () => {
  const base = `SELECT r.*, m.numero AS mesa, c.estado AS cuenta_estado, cm.numero AS mesa_cuenta,
      EXISTS (SELECT 1 FROM pedidos p WHERE p.cuenta_id = r.cuenta_id AND p.estado <> 'cancelado') AS con_boletos
    FROM reservas r LEFT JOIN mesas m ON m.id = r.mesa_id LEFT JOIN cuentas c ON c.id = r.cuenta_id LEFT JOIN mesas cm ON cm.id = c.mesa_id`;
  const abiertas = `(r.estado = 'confirmada' OR (r.estado = 'pendiente' AND r.en >= ?) OR (r.estado = 'llego' AND c.estado = 'abierta'))`;
  const desde = inicioDelDia();
  const filas = [
    ...db.prepare(`${base} WHERE ${abiertas} ORDER BY r.en, r.id`).all(desde),
    ...db.prepare(`${base} WHERE NOT ${abiertas} ORDER BY r.en DESC, r.id DESC LIMIT 60`).all(desde),
  ];
  return {
    maquina: !!conexionMp(), alertas: alertasTarjeta(),
    lista: filas.map(({ cajero_id, cuenta_id, cuenta_estado, mesa_cuenta, con_boletos, ...r }) => ({
      ...r, nombre: descifrar(r.nombre), telefono: descifrar(r.telefono) || null, cajero: descifrar(r.cajero) || null, items: JSON.parse(r.items),
      mesa: mesa_cuenta ?? r.mesa, atendida: cuenta_estado === 'pagada', conBoletos: !!con_boletos, tarjeta: ultimoPagoTarjeta(r.id, 'reserva_id'),
    })),
  };
});
// "abonado": el cliente ya había pagado el abono, y por qué medio
function abonoPrevio(b) {
  if (b.abonado == null || b.abonado === '') return null;
  if (!METODOS_ABONO.includes(b.abonado)) throw new ErrorApi(400, 'Indica cómo se pagó el abono');
  return b.abonado;
}
ruta('POST', '/api/reservas', ['caja'], (b, p, u) => {
  const r = validarReserva(b);
  const abonado = abonoPrevio(b);
  const id = Number(db.prepare('INSERT INTO reservas (nombre, telefono, en, personas, mesa_id, nota, items, abono, creado_en) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(r.nombre, r.telefono, r.en, r.personas, r.mesa_id, r.nota, r.items, r.abono, Date.now()).lastInsertRowid);
  if (abonado) confirmarAbono(id, abonado, { cajero: cifrar(u.nombre), cajero_id: u.id });
  avisar('reservas');
  return { id };
});
ruta('PUT', '/api/reservas/(\\d+)', ['caja'], (b, [id], u) => {
  const actual = reservaDe(id);
  if (!['pendiente', 'confirmada'].includes(actual.estado)) throw new ErrorApi(409, 'Esta reserva ya no se puede cambiar');
  sinPagoEnCurso(actual);
  const r = validarReserva(b, actual);
  const abonado = actual.estado === 'pendiente' ? abonoPrevio(b) : null;
  db.prepare('UPDATE reservas SET nombre = ?, telefono = ?, en = ?, personas = ?, mesa_id = ?, nota = ?, items = ?, abono = ? WHERE id = ?')
    .run(r.nombre, r.telefono, r.en, r.personas, r.mesa_id, r.nota, r.items, r.abono, actual.id);
  if (abonado) confirmarAbono(actual.id, abonado, { cajero: cifrar(u.nombre), cajero_id: u.id });
  avisar('reservas');
  return { id: actual.id };
});

// --- abono: con la máquina, o en efectivo / otro terminal confirmado por caja ---
function reservaPorAbonar(id, b) {
  const r = reservaDe(id);
  if (r.estado !== 'pendiente') throw new ErrorApi(409, r.abonado_en ? 'El abono de esta reserva ya está pagado' : 'Esta reserva ya no está activa');
  sinPagoEnCurso(r);
  if (b.abono != null && Number(b.abono) !== r.abono) throw new ErrorApi(409, 'El abono cambió. Revisa el nuevo monto.');
  return r;
}
ruta('POST', '/api/reservas/(\\d+)/tarjeta', ['caja'], (b, [id], u) => {
  const r = reservaPorAbonar(id, b);
  return mandarAMaquina({ reserva_id: r.id, total: r.abono, propina: 0, monto: r.abono }, u);
});
ruta('POST', '/api/reservas/(\\d+)/abonar', ['caja'], (b, [id], u) => {
  if (!METODOS_ABONO.includes(b.metodo)) throw new ErrorApi(400, 'Elige un método de pago');
  const r = reservaPorAbonar(id, b);
  confirmarAbono(r.id, b.metodo, { cajero: cifrar(u.nombre), cajero_id: u.id });
  avisar('reservas');
  return { ok: true };
});

// --- llegada: se sienta en una mesa libre y, si dejó pedido, sale a cocina en ese momento ---
ruta('POST', '/api/reservas/(\\d+)/llegada', ['mozo', 'caja'], (b, [id], u) => {
  const r = reservaDe(id);
  if (r.estado === 'pendiente') throw new ErrorApi(409, 'Falta pagar el abono de esta reserva');
  if (!['confirmada', 'no_llego'].includes(r.estado)) throw new ErrorApi(409, r.estado === 'llego' ? 'Esta reserva ya está sentada' : 'Esta reserva está cancelada');
  const mesa = db.prepare('SELECT * FROM mesas WHERE id = ? AND activa = 1').get(entero(b.mesa_id ?? r.mesa_id ?? 0));
  if (!mesa) throw new ErrorApi(400, 'Elige en qué mesa se sientan');
  // lo que se agotó no va a cocina; se le avisa a quien los recibe
  const disponible = db.prepare('SELECT 1 FROM platos WHERE id = ? AND activo = 1 AND disponible = 1');
  const items = JSON.parse(r.items);
  const van = items.filter((i) => disponible.get(i.plato_id));
  const agotados = items.filter((i) => !van.includes(i)).map((i) => `${i.cantidad}× ${i.nombre}`);
  const pedido = transaccion(() => {
    const ahora = Date.now();
    let cuenta = db.prepare(`SELECT c.id, ${CON_PEDIDOS} AS ocupada FROM cuentas c WHERE c.mesa_id = ? AND c.estado = 'abierta'`).get(mesa.id);
    if (cuenta && (cuenta.ocupada || abonoDeCuenta(cuenta.id))) throw new ErrorApi(409, `La mesa ${mesa.numero} está ocupada. Elige otra.`);
    if (!cuenta) cuenta = { id: Number(db.prepare('INSERT INTO cuentas (mesa_id, abierta_en) VALUES (?, ?)').run(mesa.id, ahora).lastInsertRowid) };
    db.prepare('UPDATE cuentas SET confirmada_en = NULL, propina = 0, mozo_id = NULL, abierta_en = ? WHERE id = ?').run(ahora, cuenta.id);
    db.prepare(`UPDATE reservas SET estado = 'llego', cuenta_id = ? WHERE id = ?`).run(cuenta.id, r.id);
    if (!van.length) return null;
    // la mesa es del mozo que la tiene asignada, aunque la reciba caja
    const mozo = u.cargo === 'mozo' ? u : mozosActivos().find((t) => t.id === mesa.mozo_id) || { id: null, nombre: u.nombre };
    return guardarPedido({ cuenta: cuenta.id, mesa: mesa.id, mozo, nota: r.nota, ahora, items: van });
  });
  avisar('reservas');
  if (pedido) avisar('nuevo_pedido', { id: pedido, mesa: mesa.numero });
  return { mesa: mesa.numero, enviado: !!pedido, agotados };
});
ruta('POST', '/api/reservas/(\\d+)/deshacer-llegada', ['mozo', 'caja'], (b, [id]) => {
  const r = reservaDe(id);
  const c = r.estado === 'llego' && db.prepare(`SELECT c.estado, ${CON_PEDIDOS} AS conBoletos FROM cuentas c WHERE c.id = ?`).get(r.cuenta_id);
  if (!c || c.estado !== 'abierta') throw new ErrorApi(409, 'Esta reserva no está sentada en una mesa');
  if (c.conBoletos) throw new ErrorApi(409, 'La mesa ya tiene pedidos. Cancélalos o elimínalos antes de deshacer la llegada.');
  db.prepare(`UPDATE reservas SET estado = 'confirmada', cuenta_id = NULL WHERE id = ?`).run(r.id);
  avisar('reservas');
  return { ok: true };
});
// cancelar o marcar que no llegó. El abono se devuelve o se queda en el local: lo decide quien cancela y queda escrito
ruta('POST', '/api/reservas/(\\d+)/cancelar', ['caja'], (b, [id]) => {
  const r = reservaDe(id);
  if (!['pendiente', 'confirmada', 'no_llego'].includes(r.estado)) throw new ErrorApi(409, 'Esta reserva ya no se puede cancelar');
  sinPagoEnCurso(r);
  const pagado = !!r.abonado_en;
  if (pagado && typeof b.devolver !== 'boolean') throw new ErrorApi(400, 'Indica si el abono se devuelve');
  const metodo = pagado && b.devolver ? b.metodo : null;
  if (pagado && b.devolver && !['efectivo', 'mercado_pago', 'transferencia'].includes(metodo)) throw new ErrorApi(400, 'Indica cómo se devuelve el abono');
  db.prepare(`UPDATE reservas SET estado = 'cancelada', devuelto = ?, devuelto_metodo = ?, devuelto_en = ? WHERE id = ?`)
    .run(metodo ? r.abono : 0, metodo === 'transferencia' ? null : metodo, metodo ? Date.now() : null, r.id);
  avisar('reservas');
  return { ok: true };
});
ruta('POST', '/api/reservas/(\\d+)/no-llego', ['caja'], (b, [id]) => {
  const r = reservaDe(id);
  if (r.estado !== 'confirmada') throw new ErrorApi(409, 'Esta reserva no está esperando al cliente');
  if (r.en > Date.now()) throw new ErrorApi(409, 'Todavía no es la hora de esta reserva');
  db.prepare(`UPDATE reservas SET estado = 'no_llego' WHERE id = ?`).run(r.id);
  avisar('reservas');
  return { ok: true };
});

// ---------- propinas: un fondo común que el dueño reparte entre los mozos ----------
function fondoPropinas() {
  return db.prepare(`SELECT (SELECT COALESCE(SUM(propina), 0) FROM cuentas WHERE estado = 'pagada')
    + (SELECT COALESCE(SUM(monto), 0) FROM propinas_sueltas)
    - (SELECT COALESCE(SUM(total), 0) FROM repartos WHERE anulado_en IS NULL) AS n`).get().n;
}
ruta('GET', '/api/propinas', DUENO, () => {
  const ultimo = db.prepare('SELECT MAX(creado_en) AS m FROM repartos WHERE anulado_en IS NULL').get().m;
  const movimientos = [
    ...db.prepare(`SELECT c.id, c.pagada_en AS en, c.propina AS monto, c.metodo_pago AS metodo, c.cajero, m.numero AS mesa FROM cuentas c
                   JOIN mesas m ON m.id = c.mesa_id WHERE c.estado = 'pagada' AND c.propina > 0 ORDER BY c.pagada_en DESC LIMIT 60`).all(),
    ...db.prepare('SELECT id, creado_en AS en, monto, cajero, 1 AS suelta FROM propinas_sueltas ORDER BY id DESC LIMIT 60').all(),
  ].sort((a, b) => b.en - a.en).slice(0, 60).map((x) => ({ ...x, cajero: descifrar(x.cajero) }));
  const partes = db.prepare('SELECT nombre, monto FROM reparto_partes WHERE reparto_id = ? ORDER BY monto DESC');
  return {
    fondo: fondoPropinas(), ultimo, movimientos,
    mozos: db.prepare(`SELECT id, nombre FROM trabajadores WHERE cargo = 'mozo' AND activo = 1`).all()
      .map((t) => ({ id: t.id, nombre: descifrar(t.nombre) })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    repartos: db.prepare('SELECT id, total, creado_en, anulado_en FROM repartos ORDER BY id DESC LIMIT 60').all()
      .map((r) => ({ ...r, partes: partes.all(r.id).map((p) => ({ nombre: descifrar(p.nombre), monto: p.monto })) })),
  };
});
ruta('POST', '/api/propinas/sueltas', ['caja'], (b, p, u) => {
  const monto = entero(b.monto);
  if (!(monto > 0 && monto <= 5000000)) throw new ErrorApi(400, 'Escribe un monto de propina válido');
  db.prepare('INSERT INTO propinas_sueltas (monto, cajero_id, cajero, creado_en) VALUES (?,?,?,?)').run(monto, u.id, cifrar(u.nombre), Date.now());
  avisar('propinas');
  return { fondo: fondoPropinas() };
});
ruta('DELETE', '/api/propinas/sueltas/(\\d+)', DUENO, (b, [id]) => {
  const s = db.prepare('SELECT monto FROM propinas_sueltas WHERE id = ?').get(entero(id));
  if (!s) throw new ErrorApi(404, 'Esa propina ya no existe');
  if (s.monto > fondoPropinas()) throw new ErrorApi(409, 'Esa propina ya se repartió. Anula primero el reparto.');
  db.prepare('DELETE FROM propinas_sueltas WHERE id = ?').run(entero(id));
  avisar('propinas');
  return { ok: true };
});
ruta('POST', '/api/propinas/repartir', DUENO, (b, p, u) => {
  const partes = (Array.isArray(b.partes) ? b.partes : []).map((x) => ({ id: entero(x.id), monto: entero(x.monto) })).filter((x) => x.monto !== 0);
  if (!partes.length) throw new ErrorApi(400, 'Escribe cuánto recibe al menos un mozo');
  if (partes.some((x) => x.monto < 0) || new Set(partes.map((x) => x.id)).size !== partes.length) throw new ErrorApi(400, 'Revisa los montos del reparto');
  const total = partes.reduce((s, x) => s + x.monto, 0);
  transaccion(() => {
    const fondo = fondoPropinas();
    if (b.fondo != null && Number(b.fondo) !== fondo) throw new ErrorApi(409, 'El fondo cambió mientras repartías. Revisa los montos.');
    if (total > fondo) throw new ErrorApi(400, 'El reparto suma más de lo que hay en el fondo');
    const r = db.prepare('INSERT INTO repartos (total, dueno_id, creado_en) VALUES (?,?,?)').run(total, u.id, Date.now()).lastInsertRowid;
    for (const x of partes) {
      const t = db.prepare(`SELECT nombre FROM trabajadores WHERE id = ? AND cargo = 'mozo' AND activo = 1`).get(x.id);
      if (!t) throw new ErrorApi(400, 'Uno de los trabajadores ya no es mozo');
      db.prepare('INSERT INTO reparto_partes (reparto_id, trabajador_id, nombre, monto) VALUES (?,?,?,?)').run(r, x.id, t.nombre, x.monto);
    }
  });
  avisar('propinas');
  return { total, fondo: fondoPropinas() };
});
ruta('POST', '/api/propinas/repartos/(\\d+)/anular', DUENO, (b, [id]) => {
  const r = db.prepare('UPDATE repartos SET anulado_en = ? WHERE id = ? AND anulado_en IS NULL').run(Date.now(), entero(id));
  if (!r.changes) throw new ErrorApi(404, 'Ese reparto ya estaba anulado');
  avisar('propinas');
  return { ok: true };
});

// --- carta ---
ruta('POST', '/api/platos', DUENO, (b) => {
  const p = validarPlato(b);
  const r = db.prepare(`INSERT INTO platos (categoria_id, nombre, descripcion, precio, alergenos, disponible, creado_en)
                        VALUES (?,?,?,?,?,?,?)`).run(p.categoria_id, p.nombre, p.descripcion, p.precio, p.alergenos, p.disponible, Date.now());
  avisar('carta');
  return { id: Number(r.lastInsertRowid) };
});
ruta('PUT', '/api/platos/(\\d+)', DUENO, (b, [id]) => {
  const p = validarPlato(b);
  const r = db.prepare(`UPDATE platos SET categoria_id=?, nombre=?, descripcion=?, precio=?, alergenos=?, disponible=? WHERE id=? AND activo=1`)
    .run(p.categoria_id, p.nombre, p.descripcion, p.precio, p.alergenos, p.disponible, entero(id));
  if (!r.changes) throw new ErrorApi(404, 'Plato no encontrado');
  avisar('carta');
  return { ok: true };
});
ruta('POST', '/api/platos/(\\d+)/disponible', DUENO, (b, [id]) => {
  if (b.disponible && !db.prepare('SELECT precio FROM platos WHERE id = ?').get(entero(id))?.precio) throw new ErrorApi(409, 'Primero ponle precio a este plato');
  db.prepare('UPDATE platos SET disponible = ? WHERE id = ?').run(b.disponible ? 1 : 0, entero(id));
  avisar('carta');
  return { ok: true };
});
ruta('DELETE', '/api/platos/(\\d+)', DUENO, (b, [id]) => {
  db.prepare('UPDATE platos SET activo = 0 WHERE id = ?').run(entero(id));
  avisar('carta');
  return { ok: true };
});

// pone precio a varios platos a la vez y los deja disponibles
ruta('PUT', '/api/platos/precios', DUENO, (b) => {
  const precios = (Array.isArray(b.precios) ? b.precios : []).map((x) => ({ id: entero(x.id), precio: entero(x.precio) }));
  if (!precios.length) throw new ErrorApi(400, 'Escribe al menos un precio');
  if (precios.some((x) => x.precio <= 0 || x.precio > 10000000)) throw new ErrorApi(400, 'Revisa los precios');
  transaccion(() => { for (const x of precios) db.prepare('UPDATE platos SET precio = ?, disponible = 1 WHERE id = ? AND activo = 1').run(x.precio, x.id); });
  avisar('carta');
  return { guardados: precios.length };
});

// ---------- carta impresa del restaurante (carta.json): se carga una vez con un botón ----------
function cartaImpresa() {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'carta.json'), 'utf8')); } catch { return []; }
}
const versionCarta = () => Math.max(1, ...cartaImpresa().flatMap((s) => s.platos.map((p) => p.version || 1)));
const platosPorNombre = () => new Map(db.prepare('SELECT * FROM platos WHERE activo = 1').all().map((p) => [normalizarNombre(p.nombre), p]));
// productos sumados a carta.json después de cargarla: se agregan una sola vez al arrancar (si el dueño los borra, no vuelven)
function agregarNovedades() {
  const tiene = Number(leerConfig('carta_version')) || 1;
  if (!leerConfig('carta_cargada') || tiene >= versionCarta()) return;
  transaccion(() => {
    const actuales = platosPorNombre();
    const secciones = db.prepare('SELECT * FROM categorias').all();
    for (const s of cartaImpresa()) {
      // la sección puede haber cambiado de nombre: se busca también por dónde están sus otros platos
      const cat = secciones.find((c) => normalizarNombre(c.nombre) === normalizarNombre(s.nombre))?.id
        ?? s.platos.map((p) => actuales.get(normalizarNombre(p.nombre))?.categoria_id).find(Boolean);
      for (const p of s.platos) {
        if (!cat || (p.version || 1) <= tiene || actuales.has(normalizarNombre(p.nombre))) continue;
        db.prepare('INSERT INTO platos (categoria_id, nombre, descripcion, precio, alergenos, disponible, creado_en) VALUES (?,?,?,?,?,?,?)')
          .run(cat, p.nombre, '', p.precio ?? 0, JSON.stringify(p.contiene), p.precio == null ? 0 : 1, Date.now());
      }
    }
    guardarConfig('carta_version', String(versionCarta()));
  });
}
agregarNovedades();
ruta('GET', '/api/carta/lista', DUENO, () => {
  if (leerConfig('carta_cargada')) return { cargada: true };
  const actuales = platosPorNombre();
  const platos = cartaImpresa().flatMap((s) => s.platos);
  return {
    cargada: !platos.length, secciones: cartaImpresa().length, total: platos.length, sinPrecio: platos.filter((p) => p.precio == null).length,
    cambian: platos.filter((p) => p.precio != null && actuales.has(normalizarNombre(p.nombre)) && actuales.get(normalizarNombre(p.nombre)).precio !== p.precio)
      .map((p) => ({ nombre: p.nombre, antes: actuales.get(normalizarNombre(p.nombre)).precio, ahora: p.precio })),
  };
});
ruta('POST', '/api/carta/cargar', DUENO, () => {
  if (leerConfig('carta_cargada')) throw new ErrorApi(409, 'La carta ya se cargó');
  const carta = cartaImpresa();
  if (!carta.length) throw new ErrorApi(404, 'No se encontró la carta');
  transaccion(() => {
    const actuales = platosPorNombre();
    db.prepare('UPDATE categorias SET orden = orden + 100').run(); // las secciones propias quedan al final
    carta.forEach((s, i) => {
      const todas = db.prepare('SELECT * FROM categorias').all();
      const igual = (n) => todas.find((c) => normalizarNombre(c.nombre) === normalizarNombre(n));
      // aprovecha las secciones de fábrica ("Platos", "Menú niños") en vez de duplicarlas
      const existe = igual(s.nombre) || (s.antes && igual(s.antes)) || (s.ninos && todas.find((c) => c.es_ninos));
      let cat = existe?.id;
      if (cat) db.prepare('UPDATE categorias SET nombre = ?, orden = ?, es_ninos = ? WHERE id = ?').run(s.nombre, i + 1, s.ninos ? 1 : 0, cat);
      else cat = db.prepare('INSERT INTO categorias (nombre, orden, es_ninos) VALUES (?,?,?)').run(s.nombre, i + 1, s.ninos ? 1 : 0).lastInsertRowid;
      for (const p of s.platos) {
        const ya = actuales.get(normalizarNombre(p.nombre));
        if (ya) {
          const contiene = lista([...JSON.parse(ya.alergenos), ...p.contiene], ALERGENOS);
          db.prepare('UPDATE platos SET categoria_id = ?, precio = ?, alergenos = ? WHERE id = ?').run(cat, p.precio ?? ya.precio, JSON.stringify(contiene), ya.id);
        } else {
          db.prepare('INSERT INTO platos (categoria_id, nombre, descripcion, precio, alergenos, disponible, creado_en) VALUES (?,?,?,?,?,?,?)')
            .run(cat, p.nombre, '', p.precio ?? 0, JSON.stringify(p.contiene), p.precio == null ? 0 : 1, Date.now());
        }
      }
    });
    guardarConfig('carta_cargada', '1');
    guardarConfig('carta_version', String(versionCarta()));
  });
  avisar('carta');
  return { ok: true };
});

ruta('POST', '/api/categorias', DUENO, (b) => {
  const nombre = texto(b.nombre, 40);
  if (!nombre) throw new ErrorApi(400, 'La sección necesita un nombre');
  const orden = db.prepare('SELECT COALESCE(MAX(orden),0)+1 AS o FROM categorias').get().o;
  db.prepare('INSERT INTO categorias (nombre, orden, es_ninos) VALUES (?,?,?)').run(nombre, orden, b.es_ninos ? 1 : 0);
  avisar('carta');
  return { ok: true };
});
ruta('PUT', '/api/categorias/(\\d+)', DUENO, (b, [id]) => {
  const nombre = texto(b.nombre, 40);
  if (!nombre) throw new ErrorApi(400, 'La sección necesita un nombre');
  db.prepare('UPDATE categorias SET nombre = ?, es_ninos = ? WHERE id = ?').run(nombre, b.es_ninos ? 1 : 0, entero(id));
  avisar('carta');
  return { ok: true };
});
ruta('DELETE', '/api/categorias/(\\d+)', DUENO, (b, [id]) => {
  const n = db.prepare('SELECT COUNT(*) AS n FROM platos WHERE categoria_id = ? AND activo = 1').get(entero(id)).n;
  if (n) throw new ErrorApi(409, 'Primero quita o mueve los platos de esta sección');
  if (db.prepare('SELECT 1 FROM platos WHERE categoria_id = ? LIMIT 1').get(entero(id))) {
    throw new ErrorApi(409, 'Esta sección tiene historial de ventas; renómbrala en lugar de borrarla');
  }
  db.prepare('DELETE FROM categorias WHERE id = ?').run(entero(id));
  avisar('carta');
  return { ok: true };
});

// --- mesas ---
ruta('POST', '/api/mesas', DUENO, (b) => {
  const numero = b.numero == null || b.numero === '' ? db.prepare('SELECT COALESCE(MAX(numero),0)+1 AS n FROM mesas WHERE activa = 1').get().n : entero(b.numero);
  if (!(numero >= 1 && numero <= 999)) throw new ErrorApi(400, 'El número de mesa debe estar entre 1 y 999');
  const existe = db.prepare('SELECT * FROM mesas WHERE numero = ?').get(numero);
  if (existe?.activa) throw new ErrorApi(409, `La mesa ${numero} ya existe`);
  if (existe) db.prepare('UPDATE mesas SET activa = 1 WHERE id = ?').run(existe.id);
  else db.prepare('INSERT INTO mesas (numero) VALUES (?)').run(numero);
  ajustarMesas(db.prepare('SELECT id FROM mesas WHERE numero = ?').get(numero).id);
  avisar('mesas');
  return { numero };
});
ruta('DELETE', '/api/mesas/(\\d+)', DUENO, (b, [id]) => {
  if (!db.prepare('SELECT 1 FROM mesas WHERE id = ? AND activa = 1').get(entero(id))) throw new ErrorApi(404, 'Mesa no encontrada');
  if (db.prepare(`SELECT 1 FROM cuentas c WHERE mesa_id = ? AND estado = 'abierta' AND ${CON_PEDIDOS}`).get(entero(id))) {
    throw new ErrorApi(409, 'La mesa tiene una cuenta abierta');
  }
  if (db.prepare(`SELECT 1 FROM reservas r JOIN cuentas c ON c.id = r.cuenta_id WHERE c.mesa_id = ? AND c.estado = 'abierta' AND r.estado = 'llego'`).get(entero(id))) {
    throw new ErrorApi(409, 'En la mesa hay una reserva sentada');
  }
  if (db.prepare(`SELECT 1 FROM reservas WHERE mesa_id = ? AND (estado = 'confirmada' OR (estado = 'pendiente' AND en > ?))`).get(entero(id), Date.now())) {
    throw new ErrorApi(409, 'La mesa tiene una reserva. Cámbiala de mesa primero en Reservas.');
  }
  db.prepare('UPDATE mesas SET activa = 0 WHERE id = ?').run(entero(id));
  ajustarMesas();
  avisar('mesas');
  return { ok: true };
});
ruta('POST', '/api/mesas/(\\d+)/reactivar', DUENO, (b, [id]) => {
  db.prepare('UPDATE mesas SET activa = 1 WHERE id = ?').run(entero(id));
  ajustarMesas(entero(id));
  avisar('mesas');
  return { ok: true };
});

// reparto en partes iguales: entre todos los mozos o solo entre los que ya entraron hoy
ruta('POST', '/api/mesas/repartir', DUENO, (b) => {
  let ids = mozosActivos().map((t) => t.id);
  if (b.enTurno) {
    const dentro = new Set(db.prepare('SELECT DISTINCT trabajador_id AS id FROM sesiones WHERE expira_en > ?').all(Date.now()).map((s) => s.id));
    ids = ids.filter((id) => dentro.has(id));
    if (!ids.length) throw new ErrorApi(409, 'Ningún mozo ha iniciado sesión todavía');
  }
  if (!ids.length) throw new ErrorApi(409, 'Primero agrega mozos en Personal');
  transaccion(() => { repartirMesas(ids); guardarConfig('mesas_reparto', b.enTurno ? 'manual' : 'auto'); });
  avisar('mesas');
  return { mozos: ids.length };
});
ruta('PUT', '/api/mesas/(\\d+)/mozo', DUENO, (b, [id]) => {
  const mozo = b.mozo_id == null || b.mozo_id === '' ? null : entero(b.mozo_id);
  if (mozo != null && !mozosActivos().some((t) => t.id === mozo)) throw new ErrorApi(400, 'Ese trabajador no es mozo');
  const r = db.prepare('UPDATE mesas SET mozo_id = ? WHERE id = ? AND activa = 1').run(mozo, entero(id));
  if (!r.changes) throw new ErrorApi(404, 'Mesa no encontrada');
  guardarConfig('mesas_reparto', 'manual');
  avisar('mesas');
  return { ok: true };
});

// --- trabajadores ---
ruta('GET', '/api/trabajadores', DUENO, () => db.prepare(`
  SELECT t.id, t.nombre, t.cargo, t.creado_en, t.codigo, (t.clave_hash IS NOT NULL) AS tiene_clave,
    EXISTS (SELECT 1 FROM sesiones s WHERE s.trabajador_id = t.id AND s.expira_en > ?) AS conectado
  FROM trabajadores t WHERE t.activo = 1`).all(Date.now())
  .map((t) => ({ id: t.id, nombre: descifrar(t.nombre), cargo: t.cargo, creado_en: t.creado_en,
    tiene_clave: !!t.tiene_clave, conectado: !!t.conectado, codigo: t.tiene_clave ? null : descifrar(t.codigo) }))
  .sort((a, b) => CARGOS.indexOf(a.cargo) - CARGOS.indexOf(b.cargo) || a.nombre.localeCompare(b.nombre, 'es')));

function validarTrabajador(b, idActual) {
  const nombre = texto(b.nombre, 80);
  if (nombre.length < 2) throw new ErrorApi(400, 'Escribe el nombre');
  if (!CARGOS.includes(b.cargo)) throw new ErrorApi(400, 'Cargo inválido');
  const clave = claveNombre(nombre);
  const otro = db.prepare('SELECT id FROM trabajadores WHERE nombre_clave = ? AND activo = 1').get(clave);
  if (otro && otro.id !== idActual) throw new ErrorApi(409, `Ya hay alguien registrado como "${nombre}". Agrega el apellido o una inicial.`);
  return { nombre, clave, cargo: b.cargo };
}
function liberarNombreInactivo(clave) {
  // un trabajador eliminado no debe bloquear su nombre para alguien nuevo
  db.prepare(`UPDATE trabajadores SET nombre_clave = nombre_clave || '#' || id WHERE nombre_clave = ? AND activo = 0`).run(clave);
}
ruta('POST', '/api/trabajadores', DUENO, (b) => {
  const t = validarTrabajador(b);
  liberarNombreInactivo(t.clave);
  const codigo = generarCodigo();
  db.prepare('INSERT INTO trabajadores (nombre, nombre_clave, cargo, creado_en, codigo) VALUES (?,?,?,?,?)')
    .run(cifrar(t.nombre), t.clave, t.cargo, Date.now(), cifrar(codigo));
  if (t.cargo === 'mozo') ajustarMesas();
  avisar('personal');
  return { ok: true, codigo };
});
ruta('PUT', '/api/trabajadores/(\\d+)', DUENO, (b, [id], u) => {
  const tid = entero(id);
  const t = validarTrabajador(b, tid);
  const actual = db.prepare('SELECT * FROM trabajadores WHERE id = ? AND activo = 1').get(tid);
  if (!actual) throw new ErrorApi(404, 'Trabajador no encontrado');
  if (actual.cargo === 'dueno' && t.cargo !== 'dueno') {
    const duenos = db.prepare(`SELECT COUNT(*) AS n FROM trabajadores WHERE cargo='dueno' AND activo=1`).get().n;
    if (duenos <= 1) throw new ErrorApi(409, 'Debe quedar al menos un dueño');
  }
  liberarNombreInactivo(t.clave);
  db.prepare('UPDATE trabajadores SET nombre = ?, nombre_clave = ?, cargo = ? WHERE id = ?').run(cifrar(t.nombre), t.clave, t.cargo, tid);
  // quien pasa a dueño crea una contraseña nueva: la del personal puede ser corta
  let codigo;
  if (t.cargo === 'dueno' && actual.cargo !== 'dueno') {
    codigo = generarCodigo();
    db.prepare('UPDATE trabajadores SET sal = NULL, clave_hash = NULL, codigo = ? WHERE id = ?').run(cifrar(codigo), tid);
  }
  if (actual.cargo !== t.cargo) ajustarMesas();
  if (actual.cargo !== t.cargo && tid !== u.id) db.prepare('DELETE FROM sesiones WHERE trabajador_id = ?').run(tid);
  avisar('personal');
  return { ok: true, codigo };
});
ruta('POST', '/api/trabajadores/(\\d+)/reiniciar-clave', DUENO, (b, [id], u) => {
  const tid = entero(id);
  if (tid === u.id) throw new ErrorApi(409, 'Para cambiar tu propia contraseña ve a Seguridad');
  const codigo = generarCodigo();
  db.prepare('UPDATE trabajadores SET sal = NULL, clave_hash = NULL, codigo = ? WHERE id = ? AND activo = 1').run(cifrar(codigo), tid);
  db.prepare('DELETE FROM sesiones WHERE trabajador_id = ?').run(tid);
  avisar('personal');
  return { ok: true, codigo };
});
ruta('DELETE', '/api/trabajadores/(\\d+)', DUENO, (b, [id], u) => {
  const tid = entero(id);
  if (tid === u.id) throw new ErrorApi(409, 'No puedes eliminarte a ti mismo');
  const t = db.prepare('SELECT cargo FROM trabajadores WHERE id = ? AND activo = 1').get(tid);
  if (!t) throw new ErrorApi(404, 'Trabajador no encontrado');
  // al eliminar se borran también su contraseña y código: la cuenta queda inutilizable
  db.prepare(`UPDATE trabajadores SET activo = 0, sal = NULL, clave_hash = NULL, codigo = NULL, nombre_clave = nombre_clave || '#' || id WHERE id = ?`).run(tid);
  if (t.cargo === 'mozo') ajustarMesas();
  db.prepare('DELETE FROM sesiones WHERE trabajador_id = ?').run(tid);
  avisar('personal');
  return { ok: true };
});
ruta('POST', '/api/mi-clave', TODOS, (b, p, u, token, req) => {
  const k = `clave:${u.id}`;
  revisarIntentos(k);
  if (!claveCorrecta(u, b.actual)) { fallo(k, `ip:${ipDe(req)}`); throw new ErrorApi(401, 'La contraseña actual no es correcta'); }
  validarNuevaClave(b.clave, u.cargo);
  if (claveCorrecta(u, b.clave)) throw new ErrorApi(400, 'La nueva contraseña debe ser distinta de la actual');
  fijarClave(u.id, b.clave);
  // cierra las demás sesiones de esta persona (por si alguien conocía la contraseña anterior)
  db.prepare('DELETE FROM sesiones WHERE trabajador_id = ? AND token <> ?').run(u.id, hashToken(token));
  return { ok: true };
});

// --- seguridad ---
ruta('GET', '/api/seguridad', DUENO, () => {
  const porCargo = db.prepare(`SELECT t.cargo, COUNT(*) AS n FROM sesiones s JOIN trabajadores t ON t.id = s.trabajador_id
                                WHERE s.expira_en > ? GROUP BY t.cargo`).all(Date.now());
  const sinClave = db.prepare('SELECT COUNT(*) AS n FROM trabajadores WHERE activo = 1 AND clave_hash IS NULL').get().n;
  return {
    sesiones: porCargo, sinClave, cifrado: true, red: direccionesRed(), respaldo: estadoRespaldos(),
    nube: EN_NUBE, dispositivos: CON_DISPOSITIVOS,
  };
});
ruta('POST', '/api/seguridad/cerrar-sesiones', DUENO, (b, p, u, token) => {
  const r = db.prepare('DELETE FROM sesiones WHERE token <> ?').run(hashToken(token));
  for (const c of clientes) if (c.token !== hashToken(token)) { c.res.write('event: sesion\ndata: {"tipo":"cerrada"}\n\n'); c.res.end(); clientes.delete(c); }
  return { ok: true, cerradas: r.changes };
});

// --- dispositivos autorizados ---
// Cada tablet o celular guarda un identificador aleatorio en una cookie (HttpOnly). El servidor solo guarda su huella.
// Un dispositivo nuevo pide acceso y muestra un código; el dueño escribe ese código en Seguridad para aprobarlo.
const COOKIE_DISP = 'ea_disp';
const LETRAS_CODIGO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sin 0/O ni 1/I/L para dictarlo sin errores
const codigoAleatorio = (n) => Array.from({ length: n }, () => LETRAS_CODIGO[crypto.randomInt(LETRAS_CODIGO.length)]).join('');
const normalizarCodigo = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

function leerCookie(req, nombre) {
  for (const parte of String(req.headers.cookie || '').split(';')) {
    const i = parte.indexOf('=');
    if (i > 0 && parte.slice(0, i).trim() === nombre) return decodeURIComponent(parte.slice(i + 1).trim());
  }
  return '';
}
function fijarCookieDispositivo(res, token) {
  res.setHeader('Set-Cookie', `${COOKIE_DISP}=${token}; Path=/; Max-Age=${2 * 365 * 86400}; HttpOnly; SameSite=Lax${EN_NUBE ? '; Secure' : ''}`);
}
function dispositivoDe(req) {
  const t = leerCookie(req, COOKIE_DISP);
  if (!t || t.length > 100) return null;
  return db.prepare('SELECT * FROM dispositivos WHERE token = ?').get(hashToken(t)) || null;
}
const resumenEquipo = (ua) => {
  const s = String(ua || '');
  const so = /Android/i.test(s) ? 'Android' : /iPhone|iPad/i.test(s) ? 'iPhone/iPad' : /Windows/i.test(s) ? 'Windows' : /Mac OS/i.test(s) ? 'Mac' : /Linux/i.test(s) ? 'Linux' : 'Otro';
  const app = /ElAmiguitoApp/.test(s) ? 'app El Amiguito' : /Edg\//.test(s) ? 'Edge' : /Chrome\//.test(s) ? 'Chrome' : /Safari\//.test(s) ? 'Safari' : /Firefox\//.test(s) ? 'Firefox' : 'navegador';
  return `${so} · ${app}`;
};

// código de administrador: aparece SOLO en los registros del servidor (consola o Railway → Logs).
// Sirve para autorizar el primer dispositivo (instalación) o para recuperar el acceso. Se usa una sola vez.
let codigoAdmin = null;
function anunciarCodigoAdmin() {
  if (!CON_DISPOSITIVOS) return;
  if (process.env.RESTAURANTE_RECUPERAR === '1') {
    const { recuperarDueno } = require('./recuperar-dueno');
    for (const d of recuperarDueno()) console.log(`  Recuperación: "${d.nombre}" crea su contraseña nueva con el código de activación ${d.codigo}`);
    console.log('  IMPORTANTE: quita la variable RESTAURANTE_RECUPERAR en Railway cuando termines.');
  }
  const sinDispositivos = !db.prepare(`SELECT 1 FROM dispositivos WHERE estado = 'aprobado' LIMIT 1`).get();
  if (!hayDueno() || sinDispositivos || process.env.RESTAURANTE_RECUPERAR === '1') {
    const c = codigoAleatorio(10);
    codigoAdmin = c;
    console.log('\n  ==================================================');
    console.log(`  CÓDIGO DE INSTALACIÓN: ${c.slice(0, 5)}-${c.slice(5)}`);
    console.log('  Escríbelo en el primer dispositivo (el del dueño).');
    console.log('  Sirve una sola vez. Al reiniciar el servidor cambia.');
    console.log('  ==================================================\n');
  }
}

const intentosDisp = new Map(); // freno por IP a pedidos de acceso y códigos de instalación
function frenoDisp(req, tipo, maximo, minutos) {
  const k = `${tipo}:${ipDe(req)}`;
  const ahora = Date.now();
  const i = intentosDisp.get(k);
  if (i && i.hasta > ahora && i.n >= maximo) throw new ErrorApi(429, 'Demasiados intentos. Espera unos minutos.');
  if (!i || i.hasta <= ahora) intentosDisp.set(k, { n: 1, hasta: ahora + minutos * 60000 });
  else i.n += 1;
}
setInterval(() => { const a = Date.now(); for (const [k, v] of intentosDisp) if (v.hasta < a) intentosDisp.delete(k); }, 600000).unref();

ruta('GET', '/api/dispositivo', null, (b, p, u, token, req) => {
  const d = dispositivoDe(req);
  return {
    estado: d ? d.estado : 'ninguno',
    codigo: d && d.estado === 'pendiente' ? `${d.codigo.slice(0, 3)}-${d.codigo.slice(3)}` : null,
    instalacion: !!codigoAdmin,
  };
});

ruta('POST', '/api/dispositivo/solicitar', null, (b, p, u, token, req, res) => {
  const actual = dispositivoDe(req);
  if (actual) return { estado: actual.estado, codigo: actual.codigo ? `${actual.codigo.slice(0, 3)}-${actual.codigo.slice(3)}` : null };
  frenoDisp(req, 'solicitud', 5, 60);
  db.prepare(`DELETE FROM dispositivos WHERE estado = 'pendiente' AND creado_en < ?`).run(Date.now() - 24 * 3600000);
  if (db.prepare(`SELECT COUNT(*) AS n FROM dispositivos WHERE estado = 'pendiente'`).get().n >= 30) {
    throw new ErrorApi(429, 'Hay demasiadas solicitudes pendientes. Inténtalo más tarde.');
  }
  const t = crypto.randomBytes(32).toString('hex');
  let codigo;
  do codigo = codigoAleatorio(6); while (db.prepare(`SELECT 1 FROM dispositivos WHERE codigo = ? AND estado = 'pendiente'`).get(codigo));
  db.prepare('INSERT INTO dispositivos (token, codigo, estado, equipo, creado_en) VALUES (?,?,?,?,?)')
    .run(hashToken(t), codigo, 'pendiente', cifrar(resumenEquipo(req.headers['user-agent'])), Date.now());
  fijarCookieDispositivo(res, t);
  return { estado: 'pendiente', codigo: `${codigo.slice(0, 3)}-${codigo.slice(3)}` };
});

ruta('POST', '/api/dispositivo/instalar', null, (b, p, u, token, req, res) => {
  frenoDisp(req, 'instalar', 5, 15);
  const escrito = normalizarCodigo(b.codigo);
  const ok = codigoAdmin && escrito.length === codigoAdmin.length
    && crypto.timingSafeEqual(Buffer.from(escrito), Buffer.from(codigoAdmin));
  if (!ok) throw new ErrorApi(400, 'Código incorrecto');
  codigoAdmin = null; // un solo uso
  const t = crypto.randomBytes(32).toString('hex');
  const actual = dispositivoDe(req);
  if (actual) db.prepare('DELETE FROM dispositivos WHERE id = ?').run(actual.id);
  db.prepare('INSERT INTO dispositivos (token, estado, nombre, equipo, creado_en, aprobado_en) VALUES (?,?,?,?,?,?)')
    .run(hashToken(t), 'aprobado', cifrar('Dispositivo del dueño'), cifrar(resumenEquipo(req.headers['user-agent'])), Date.now(), Date.now());
  fijarCookieDispositivo(res, t);
  return { ok: true };
});

ruta('GET', '/api/dispositivos', DUENO, (b, p, u, token, req) => {
  db.prepare(`DELETE FROM dispositivos WHERE estado = 'pendiente' AND creado_en < ?`).run(Date.now() - 24 * 3600000);
  const filas = db.prepare(`SELECT id, nombre, equipo, aprobado_en, ultimo_uso FROM dispositivos WHERE estado = 'aprobado' ORDER BY aprobado_en`).all();
  return {
    activo: CON_DISPOSITIVOS,
    pendientes: db.prepare(`SELECT COUNT(*) AS n FROM dispositivos WHERE estado = 'pendiente'`).get().n,
    lista: filas.map((f) => ({ ...f, nombre: descifrar(f.nombre), equipo: descifrar(f.equipo), actual: req.dispositivo?.id === f.id })),
  };
});

ruta('POST', '/api/dispositivos/aprobar', DUENO, (b, p, u, token, req) => {
  frenoDisp(req, 'aprobar', 10, 15);
  const codigo = normalizarCodigo(b.codigo);
  const nombre = texto(b.nombre, 60);
  if (!nombre) throw new ErrorApi(400, 'Ponle un nombre al dispositivo (por ejemplo "Tablet cocina")');
  const d = codigo.length === 6 && db.prepare(`SELECT id FROM dispositivos WHERE codigo = ? AND estado = 'pendiente' AND creado_en > ?`)
    .get(codigo, Date.now() - 24 * 3600000);
  if (!d) throw new ErrorApi(404, 'No hay ningún dispositivo esperando con ese código. Revisa el código en la pantalla del dispositivo.');
  db.prepare(`UPDATE dispositivos SET estado = 'aprobado', codigo = NULL, nombre = ?, aprobado_en = ? WHERE id = ?`).run(cifrar(nombre), Date.now(), d.id);
  return { ok: true };
});

ruta('DELETE', '/api/dispositivos/(\\d+)', DUENO, (b, p, u, token, req) => {
  const id = entero(p[0]);
  if (req.dispositivo?.id === id) throw new ErrorApi(400, 'No puedes quitarle el permiso al dispositivo que estás usando ahora.');
  const r = db.prepare('DELETE FROM dispositivos WHERE id = ?').run(id);
  if (!r.changes) throw new ErrorApi(404, 'Ese dispositivo ya no existe');
  for (const c of clientes) if (c.dispositivo === id) { c.res.write('event: sesion\ndata: {"tipo":"cerrada"}\n\n'); c.res.end(); clientes.delete(c); }
  return { ok: true };
});

// --- turno ---
ruta('PUT', '/api/turno', DUENO, (b) => {
  const inicio = validarHora(b.inicio);
  const fin = validarHora(b.fin);
  if (fin <= inicio) throw new ErrorApi(400, 'La hora de cierre debe ser después de la de apertura');
  guardarConfig('turno_inicio', inicio);
  guardarConfig('turno_fin', fin);
  return { ok: true };
});

// --- tiempos de entrega ---
ruta('PUT', '/api/tiempos', DUENO, (b) => {
  const cocina = entero(b.cocina);
  const mozo = entero(b.mozo);
  if (!(cocina >= 1 && cocina <= 120)) throw new ErrorApi(400, 'El tiempo de cocina debe estar entre 1 y 120 minutos');
  if (!(mozo >= 1 && mozo <= 60)) throw new ErrorApi(400, 'El tiempo del mozo debe estar entre 1 y 60 minutos');
  guardarConfig('tiempo_cocina', String(cocina));
  guardarConfig('tiempo_mozo', String(mozo));
  avisar('tiempos');
  return { ok: true };
});

// ---------- servidor ----------
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.apk': 'application/vnd.android.package-archive',
};

// los íconos van libres: el sistema del teléfono los pide sin identificarse al instalar la app
const ARCHIVOS_ACCESO = new Set(['/acceso.html', '/acceso.js', '/img/icono-192.png', '/img/icono-512.png']);
function archivoEstatico(req, res, url, sinCache = false) {
  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end(); }
  if (rel === '/') rel = '/index.html';
  if (rel.includes('\0')) { res.writeHead(400); return res.end(); }
  const archivo = path.normalize(path.join(PUBLICO, rel));
  if (!archivo.startsWith(PUBLICO + path.sep)) { res.writeHead(403); return res.end(); }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  fs.readFile(archivo, (err, datos) => {
    if (err) { res.writeHead(404); return res.end('No encontrado'); }
    const ext = path.extname(archivo);
    res.writeHead(200, {
      'Content-Type': TIPOS[ext] || 'application/octet-stream',
      'Cache-Control': sinCache ? 'no-store' : (ext === '.webp' ? 'public, max-age=86400' : 'no-cache'),
      ...(ext === '.apk' ? { 'Content-Disposition': 'attachment; filename="el-amiguito.apk"' } : {}),
    });
    res.end(datos);
  });
}

const tokenDe = (req, url) => (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || url.searchParams.get('token') || '';

const servidor = http.createServer((req, res) => {
  for (const [k, v] of Object.entries(CABECERAS_SEGURIDAD)) res.setHeader(k, v);
  atender(req, res).catch((e) => {
    console.error(e);
    if (!res.headersSent) enviar(res, 500, { error: 'Error interno del servidor' });
    else res.end();
  });
});
servidor.requestTimeout = 30000;
servidor.headersTimeout = 15000;

async function atender(req, res) {
  let url;
  try { url = new URL(req.url, 'http://local'); } catch { res.writeHead(400); return res.end(); }

  if (EN_NUBE) {
    // el proveedor termina el HTTPS y avisa con X-Forwarded-Proto; todo lo que llegue por http se redirige
    if (req.headers['x-forwarded-proto'] === 'http' && url.pathname !== '/api/salud') {
      // con dirección oficial conocida se usa esa (no se confía en la cabecera Host que manda el cliente)
      const destino = URL_PUBLICA || `https://${String(req.headers.host || '').replace(/[^\w.:-]/g, '')}`;
      res.writeHead(301, { Location: `${destino}${url.pathname}${url.search}` });
      return res.end();
    }
    res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  }

  if (url.pathname === '/robots.txt') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('User-agent: *\nDisallow: /\n');
  }

  if (CON_DISPOSITIVOS) {
    const libre = url.pathname === '/api/salud' || /^\/api\/dispositivo(\/(solicitar|instalar))?$/.test(url.pathname)
      || ARCHIVOS_ACCESO.has(url.pathname);
    const d = dispositivoDe(req);
    if (d && d.estado === 'aprobado') {
      req.dispositivo = d;
      if (!d.ultimo_uso || Date.now() - d.ultimo_uso > 5 * 60000) {
        db.prepare('UPDATE dispositivos SET ultimo_uso = ? WHERE id = ?').run(Date.now(), d.id);
      }
    } else if (!libre) {
      // dispositivo desconocido: no ve la app, ni el logo, ni el nombre del restaurante
      if (url.pathname.startsWith('/api/')) return enviar(res, 403, { error: 'Dispositivo no autorizado', dispositivo: false });
      return archivoEstatico(req, res, new URL('/acceso.html', 'http://local'), true);
    }
  }

  // descarga de un respaldo completo (solo el dueño). Los nombres del personal van cifrados dentro.
  if (url.pathname === '/api/respaldo' && req.method === 'GET') {
    const u = usuarioDeToken(tokenDe(req, url));
    if (!u || u.cargo !== 'dueno') return enviar(res, u ? 403 : 401, { error: 'Solo el dueño puede descargar respaldos' });
    let archivo;
    try { archivo = copiaParaDescargar(); } catch (e) { console.error(e); return enviar(res, 500, { error: 'No se pudo crear el respaldo' }); }
    const hoy = new Date().toLocaleDateString('sv-SE');
    res.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="el-amiguito-${hoy}.db"`,
      'Cache-Control': 'no-store',
    });
    const flujo = fs.createReadStream(archivo);
    const borrar = () => fs.rm(archivo, { force: true }, () => {});
    flujo.on('close', borrar);
    flujo.on('error', () => { borrar(); res.destroy(); });
    return flujo.pipe(res);
  }

  if (url.pathname === '/api/eventos') {
    const u = usuarioDeToken(tokenDe(req, url));
    if (!u) { res.writeHead(401); return res.end(); }
    if (clientes.size > 200) { res.writeHead(503); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write('retry: 3000\n\nevent: hola\ndata: {}\n\n'); // "hola" confirma que los avisos en vivo sí llegan
    const cliente = { res, expira: u.expira_en, token: hashToken(tokenDe(req, url)), dispositivo: req.dispositivo?.id || null };
    clientes.add(cliente);
    req.on('close', () => clientes.delete(cliente));
    return;
  }

  if (!url.pathname.startsWith('/api/')) return archivoEstatico(req, res, url);

  for (const r of rutas) {
    if (r.metodo !== req.method) continue;
    const m = url.pathname.match(r.patron);
    if (!m) continue;
    try {
      let usuario = null;
      const token = tokenDe(req, url);
      if (r.roles) {
        usuario = usuarioDeToken(token);
        if (!usuario) throw new ErrorApi(401, 'Tu sesión terminó. Vuelve a entrar.');
        if (r.roles.length && usuario.cargo !== 'dueno' && !r.roles.includes(usuario.cargo)) {
          throw new ErrorApi(403, 'Tu cargo no tiene acceso a esta sección');
        }
      }
      const conCuerpo = Number(req.headers['content-length'] || 0) > 0 || !!req.headers['transfer-encoding'];
      if (req.method !== 'GET' && conCuerpo && !String(req.headers['content-type'] || '').startsWith('application/json')) {
        throw new ErrorApi(415, 'Formato no admitido');
      }
      const cuerpo = req.method === 'GET' ? {} : await leerCuerpo(req);
      if (cuerpo === null || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) throw new ErrorApi(400, 'Cuerpo inválido');
      return enviar(res, 200, await r.fn(cuerpo, m.slice(1), usuario, token, req, res));
    } catch (e) {
      if (e instanceof ErrorApi) return enviar(res, e.status, { error: e.message, ...(e.extra || {}) });
      console.error(e);
      return enviar(res, 500, { error: 'Error interno del servidor' });
    }
  }
  enviar(res, 404, { error: 'Ruta no encontrada' });
}

// direcciones para conectar tablets y celulares (solo redes locales, sin adaptadores virtuales)
function direccionesRed() {
  if (EN_NUBE) return URL_PUBLICA ? [URL_PUBLICA] : [];
  const lista = [];
  for (const [nombre, ifaces] of Object.entries(os.networkInterfaces())) {
    if (/vEthernet|VirtualBox|VMware|WSL|Hyper-V|docker|Loopback/i.test(nombre)) continue;
    for (const i of ifaces || []) {
      if (i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.')) lista.push(`http://${i.address}:${PUERTO}`);
    }
  }
  return lista;
}

servidor.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.log(`\n  El Amiguito ya está funcionando en esta computadora (puerto ${PUERTO}).`);
    console.log(`  Ábrelo en el navegador: http://localhost:${PUERTO}\n`);
  } else {
    console.error('\n  No se pudo iniciar el servidor:', e.message, '\n');
  }
  process.exit(3);
});

servidor.listen(PUERTO, '0.0.0.0', () => {
  console.log('\n  Restaurante El Amiguito — sistema de gestión');
  console.log(`  En esta computadora:  http://localhost:${PUERTO}`);
  for (const d of direccionesRed()) console.log(`  En tablets/celulares: ${d}`);
  if (EN_NUBE) console.log('  Modo nube: HTTPS obligatorio y solo dispositivos autorizados.');
  anunciarCodigoAdmin();
  setInterval(vigilarPagos, 2000).unref();
  setInterval(revisarDemoras, 10000).unref();
  if (respaldar()) console.log('  Respaldo del día guardado en datos\\respaldos');
  setInterval(respaldar, 60 * 60 * 1000).unref(); // revisa cada hora: si cambió el día, guarda otro
  console.log('\n  (Deja esta ventana abierta mientras el restaurante esté funcionando)\n');
});
