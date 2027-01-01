// Base de datos SQLite (incluida en Node.js, sin instalar nada extra)
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

// En la nube la base vive en el disco permanente (RESTAURANTE_DATOS=/data); en el local, en ./datos
const carpeta = process.env.RESTAURANTE_DATOS || path.join(__dirname, 'datos');
// modo nube: Railway (o NUBE=1). Activa HTTPS obligatorio, dispositivos autorizados y la llave por variable secreta.
const EN_NUBE = process.env.NUBE === '1' || !!process.env.RAILWAY_ENVIRONMENT;
fs.mkdirSync(carpeta, { recursive: true });

const db = new DatabaseSync(path.join(carpeta, 'restaurante.db'));
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS config (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);

-- Personal del restaurante. cargo: dueno | mozo | cocina | caja
CREATE TABLE IF NOT EXISTS trabajadores (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre       TEXT NOT NULL,
  nombre_clave TEXT NOT NULL UNIQUE,         -- nombre sin tildes ni mayúsculas, para iniciar sesión
  cargo        TEXT NOT NULL CHECK (cargo IN ('dueno','mozo','cocina','caja')),
  sal          TEXT,                         -- NULL = aún no crea su contraseña
  clave_hash   TEXT,
  activo       INTEGER NOT NULL DEFAULT 1,
  creado_en    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sesiones (
  token          TEXT PRIMARY KEY,
  trabajador_id  INTEGER NOT NULL REFERENCES trabajadores(id) ON DELETE CASCADE,
  creada_en      INTEGER NOT NULL,
  expira_en      INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS categorias (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre   TEXT NOT NULL,
  orden    INTEGER NOT NULL DEFAULT 0,
  es_ninos INTEGER NOT NULL DEFAULT 0
);

-- Precios en pesos chilenos (enteros, sin decimales)
CREATE TABLE IF NOT EXISTS platos (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  categoria_id INTEGER NOT NULL REFERENCES categorias(id),
  nombre       TEXT NOT NULL,
  descripcion  TEXT NOT NULL DEFAULT '',
  precio       INTEGER NOT NULL CHECK (precio >= 0),
  alergenos    TEXT NOT NULL DEFAULT '[]',
  disponible   INTEGER NOT NULL DEFAULT 1,
  activo       INTEGER NOT NULL DEFAULT 1,
  creado_en    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS mesas (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  numero  INTEGER NOT NULL UNIQUE,
  activa  INTEGER NOT NULL DEFAULT 1
);

-- Una cuenta = una visita de clientes a una mesa (se abre con el primer pedido y se cierra al cobrar)
CREATE TABLE IF NOT EXISTS cuentas (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  mesa_id     INTEGER NOT NULL REFERENCES mesas(id),
  estado      TEXT NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta','pagada')),
  abierta_en  INTEGER NOT NULL,
  pagada_en   INTEGER,
  total       INTEGER,
  metodo_pago TEXT CHECK (metodo_pago IN ('efectivo','tarjeta')),
  recibido    INTEGER,
  cajero      TEXT
);

-- Un pedido = lo que el mozo entregó y anotó de una vez en la mesa. Entra como 'servido';
-- los demás estados y cocinero_id son de la versión con cocina y se conservan por su historial
CREATE TABLE IF NOT EXISTS pedidos (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  cuenta_id   INTEGER NOT NULL REFERENCES cuentas(id),
  mesa_id     INTEGER NOT NULL REFERENCES mesas(id),
  mozo_id     INTEGER REFERENCES trabajadores(id),
  mozo        TEXT NOT NULL DEFAULT '',
  nota        TEXT NOT NULL DEFAULT '',
  estado      TEXT NOT NULL DEFAULT 'pendiente'
              CHECK (estado IN ('pendiente','preparando','listo','servido','cancelado')),
  creado_en   INTEGER NOT NULL,
  tomado_en   INTEGER,
  listo_en    INTEGER,
  servido_en  INTEGER
);

CREATE TABLE IF NOT EXISTS pedido_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  pedido_id   INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  plato_id    INTEGER NOT NULL REFERENCES platos(id),
  nombre      TEXT NOT NULL,
  precio      INTEGER NOT NULL,
  cantidad    INTEGER NOT NULL CHECK (cantidad > 0),
  excepciones TEXT NOT NULL DEFAULT '[]',
  nota        TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_pedidos_estado ON pedidos(estado, creado_en);
CREATE INDEX IF NOT EXISTS idx_pedidos_cuenta ON pedidos(cuenta_id);
CREATE INDEX IF NOT EXISTS idx_cuentas_mesa ON cuentas(mesa_id, estado);
CREATE INDEX IF NOT EXISTS idx_cuentas_pagada ON cuentas(estado, pagada_en);
CREATE INDEX IF NOT EXISTS idx_sesiones_exp ON sesiones(expira_en);
`);

// Datos iniciales (solo la primera vez)
if (!db.prepare('SELECT COUNT(*) AS n FROM categorias').get().n) {
  const insCat = db.prepare('INSERT INTO categorias (nombre, orden, es_ninos) VALUES (?,?,?)');
  const fondo = insCat.run('Platos', 1, 0).lastInsertRowid;
  insCat.run('Menú niños', 2, 1);
  insCat.run('Bebidas', 3, 0);

  db.prepare(`INSERT INTO platos (categoria_id, nombre, descripcion, precio, alergenos, creado_en)
              VALUES (?,?,?,?,?,?)`)
    .run(fondo, 'Ceviche mixto', 'Pescado y mariscos frescos en leche de tigre, camote y choclo.',
         12990, JSON.stringify(['pescado', 'mariscos', 'picante']), Date.now());

  const insMesa = db.prepare('INSERT INTO mesas (numero) VALUES (?)');
  for (let n = 1; n <= 12; n++) insMesa.run(n);
}
const insConfig = db.prepare('INSERT OR IGNORE INTO config (clave, valor) VALUES (?, ?)');
insConfig.run('turno_inicio', '10:00');
insConfig.run('turno_fin', '20:00');

function transaccion(fn) {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

const leerConfig = (clave) => db.prepare('SELECT valor FROM config WHERE clave = ?').get(clave)?.valor;
const guardarConfig = (clave, valor) =>
  db.prepare('INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor').run(clave, valor);

// ---------- protección de datos personales ----------
const crypto = require('node:crypto');
const cif = require('./cifrado');

db.exec('PRAGMA secure_delete = ON;'); // lo borrado se sobrescribe con ceros, no queda legible en el archivo
if (!db.prepare('PRAGMA table_info(trabajadores)').all().some((c) => c.name === 'codigo')) {
  db.exec('ALTER TABLE trabajadores ADD COLUMN codigo TEXT'); // código de activación (cifrado) para la primera entrada
}
// quién preparó cada boleto y quién cobró cada cuenta, para comparar el rendimiento del equipo
if (!db.prepare('PRAGMA table_info(pedidos)').all().some((c) => c.name === 'cocinero_id')) {
  db.exec('ALTER TABLE pedidos ADD COLUMN cocinero_id INTEGER REFERENCES trabajadores(id)');
}
if (!db.prepare('PRAGMA table_info(cuentas)').all().some((c) => c.name === 'cajero_id')) {
  db.exec('ALTER TABLE cuentas ADD COLUMN cajero_id INTEGER REFERENCES trabajadores(id)');
}
db.exec('CREATE INDEX IF NOT EXISTS idx_pedidos_listo ON pedidos(listo_en)');
// mesas repartidas entre los mozos: cada uno ve y recibe los avisos de las suyas
if (!db.prepare('PRAGMA table_info(mesas)').all().some((c) => c.name === 'mozo_id')) {
  db.exec('ALTER TABLE mesas ADD COLUMN mozo_id INTEGER REFERENCES trabajadores(id)');
}
// el mozo confirma la cuenta con el cliente y recién ahí aparece en caja; queda quién atendió la mesa
if (!db.prepare('PRAGMA table_info(cuentas)').all().some((c) => c.name === 'confirmada_en')) {
  db.exec('ALTER TABLE cuentas ADD COLUMN confirmada_en INTEGER');
  db.exec('ALTER TABLE cuentas ADD COLUMN mozo_id INTEGER REFERENCES trabajadores(id)');
}
// la propina va aparte del total: no es venta, se suma al fondo de los mozos
if (!db.prepare('PRAGMA table_info(cuentas)').all().some((c) => c.name === 'propina')) {
  db.exec('ALTER TABLE cuentas ADD COLUMN propina INTEGER NOT NULL DEFAULT 0 CHECK (propina >= 0)');
}
db.exec(`
-- Cada intento de cobro en la máquina de Mercado Pago (nunca se guardan datos completos de la tarjeta)
CREATE TABLE IF NOT EXISTS pagos_tarjeta (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  cuenta_id      INTEGER NOT NULL REFERENCES cuentas(id),
  referencia     TEXT NOT NULL UNIQUE,       -- identifica el cobro en Mercado Pago
  llave          TEXT NOT NULL,              -- evita que un reintento cobre dos veces
  orden_id       TEXT,                       -- NULL = Mercado Pago aún no confirma que la recibió
  maquina        TEXT NOT NULL,
  total          INTEGER NOT NULL,
  propina        INTEGER NOT NULL DEFAULT 0,
  monto          INTEGER NOT NULL,           -- total + propina: lo que se pide en la máquina
  estado         TEXT NOT NULL DEFAULT 'creando'
                 CHECK (estado IN ('creando','esperando','revisar','aprobado','rechazado','cancelado','vencido','error')),
  detalle        TEXT NOT NULL DEFAULT '',
  verificar      INTEGER NOT NULL DEFAULT 1, -- 1 = falta conocer el resultado final en Mercado Pago
  cancelar       INTEGER NOT NULL DEFAULT 0,
  manual         INTEGER NOT NULL DEFAULT 0, -- 1 = lo resolvió una persona mirando la máquina
  alerta         TEXT,                       -- 'duplicado' | 'sin_pago'
  tipo           TEXT, marca TEXT, ultimos TEXT, cuotas INTEGER,
  cajero_id      INTEGER REFERENCES trabajadores(id),
  cajero         TEXT,                       -- cifrado
  creado_en      INTEGER NOT NULL,
  cerrado_en     INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_pagos_activo ON pagos_tarjeta(cuenta_id) WHERE estado IN ('creando','esperando','revisar');
CREATE INDEX IF NOT EXISTS idx_pagos_cuenta ON pagos_tarjeta(cuenta_id);
CREATE INDEX IF NOT EXISTS idx_pagos_verificar ON pagos_tarjeta(verificar) WHERE verificar = 1;

-- Propinas que caja agrega al fondo sin estar unidas a un cobro (por ejemplo, las que quedaron en la mesa)
CREATE TABLE IF NOT EXISTS propinas_sueltas (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  monto      INTEGER NOT NULL CHECK (monto > 0),
  cajero_id  INTEGER REFERENCES trabajadores(id),
  cajero     TEXT,                           -- cifrado
  creado_en  INTEGER NOT NULL
);
-- Platos que caja quitó de una cuenta: queda quién, cuándo y por qué
CREATE TABLE IF NOT EXISTS platos_quitados (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  cuenta_id  INTEGER NOT NULL REFERENCES cuentas(id),
  nombre     TEXT NOT NULL,
  precio     INTEGER NOT NULL,
  motivo     TEXT NOT NULL,
  quien_id   INTEGER REFERENCES trabajadores(id),
  quien      TEXT,                           -- cifrado
  creado_en  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_quitados ON platos_quitados(creado_en);
CREATE TABLE IF NOT EXISTS repartos (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  total      INTEGER NOT NULL CHECK (total > 0),
  dueno_id   INTEGER REFERENCES trabajadores(id),
  creado_en  INTEGER NOT NULL,
  anulado_en INTEGER                         -- un reparto anulado devuelve el dinero al fondo
);
CREATE TABLE IF NOT EXISTS reparto_partes (
  reparto_id    INTEGER NOT NULL REFERENCES repartos(id) ON DELETE CASCADE,
  trabajador_id INTEGER NOT NULL REFERENCES trabajadores(id),
  nombre        TEXT NOT NULL,               -- cifrado
  monto         INTEGER NOT NULL CHECK (monto > 0),
  PRIMARY KEY (reparto_id, trabajador_id)
);
`);
// ---------- reservas con abono ----------
// cuenta pagada por transferencia: metodo_pago queda en NULL, porque su tabla solo admite efectivo o tarjeta
if (!db.prepare('PRAGMA table_info(cuentas)').all().some((c) => c.name === 'transferencia')) {
  db.exec('ALTER TABLE cuentas ADD COLUMN transferencia INTEGER NOT NULL DEFAULT 0');
}
// pedidos para llevar: cada uno es una cuenta sin mesa. mesa_id no admite NULL, así que usan una mesa 0 que nunca
// está activa: no aparece en el salón y puede tener varias cuentas abiertas a la vez
if (!db.prepare('PRAGMA table_info(cuentas)').all().some((c) => c.name === 'llevar')) {
  db.exec('ALTER TABLE cuentas ADD COLUMN llevar INTEGER NOT NULL DEFAULT 0');
  db.exec('ALTER TABLE cuentas ADD COLUMN cliente TEXT'); // cifrado
}
// cuándo se le entregó al cliente. Puede ser antes o después de cobrar; los que ya estaban cobrados se dan por entregados
if (!db.prepare('PRAGMA table_info(cuentas)').all().some((c) => c.name === 'entregado_en')) {
  db.exec('ALTER TABLE cuentas ADD COLUMN entregado_en INTEGER');
  db.exec(`UPDATE cuentas SET entregado_en = pagada_en WHERE llevar = 1 AND estado = 'pagada'`);
}
db.exec('INSERT OR IGNORE INTO mesas (numero, activa) VALUES (0, 0)');
// lo que se descontó de la cuenta por el abono de una reserva (el total sigue siendo la venta completa)
if (!db.prepare('PRAGMA table_info(cuentas)').all().some((c) => c.name === 'abono')) {
  db.exec('ALTER TABLE cuentas ADD COLUMN abono INTEGER NOT NULL DEFAULT 0 CHECK (abono >= 0)');
}
db.exec(`
CREATE TABLE IF NOT EXISTS reservas (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre          TEXT NOT NULL,             -- cifrado
  telefono        TEXT,                      -- cifrado
  en              INTEGER NOT NULL,          -- día y hora de la reserva
  personas        INTEGER NOT NULL CHECK (personas > 0),
  mesa_id         INTEGER REFERENCES mesas(id),
  nota            TEXT NOT NULL DEFAULT '',
  items           TEXT NOT NULL DEFAULT '[]', -- lo que dejó pedido; vacío = pide al llegar
  estado          TEXT NOT NULL DEFAULT 'pendiente'
                  CHECK (estado IN ('pendiente','confirmada','llego','no_llego','cancelada')),
  abono           INTEGER NOT NULL CHECK (abono > 0),
  abono_metodo    TEXT CHECK (abono_metodo IN ('efectivo','tarjeta')),
  abonado_en      INTEGER,                   -- NULL = falta pagar el abono
  cajero_id       INTEGER REFERENCES trabajadores(id),
  cajero          TEXT,                      -- cifrado
  devuelto        INTEGER NOT NULL DEFAULT 0,
  devuelto_metodo TEXT CHECK (devuelto_metodo IN ('efectivo','mercado_pago')),
  devuelto_en     INTEGER,
  cuenta_id       INTEGER REFERENCES cuentas(id),
  creado_en       INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reservas_en ON reservas(en);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reservas_cuenta ON reservas(cuenta_id) WHERE cuenta_id IS NOT NULL;
`);
// los cobros con tarjeta ahora son de una cuenta o del abono de una reserva. SQLite no deja quitar
// un NOT NULL: se copia la tabla completa dentro de una transacción (si algo falla, queda como estaba)
if (!db.prepare('PRAGMA table_info(pagos_tarjeta)').all().some((c) => c.name === 'reserva_id')) {
  transaccion(() => {
    const antes = db.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'pagos_tarjeta'`).get().sql;
    const nueva = antes.replace(/pagos_tarjeta/, 'pagos_tarjeta_nueva')
      .replace(/cuenta_id\s+INTEGER NOT NULL REFERENCES cuentas\(id\),/, 'cuenta_id INTEGER REFERENCES cuentas(id),\n  reserva_id INTEGER REFERENCES reservas(id),');
    if (!nueva.includes('reserva_id')) throw new Error('No se pudo actualizar la tabla de pagos con tarjeta');
    db.exec(nueva);
    const cols = db.prepare('PRAGMA table_info(pagos_tarjeta)').all().map((c) => c.name).join(', ');
    db.exec(`INSERT INTO pagos_tarjeta_nueva (${cols}) SELECT ${cols} FROM pagos_tarjeta`);
    const n = (t) => db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;
    if (n('pagos_tarjeta') !== n('pagos_tarjeta_nueva')) throw new Error('La copia de los pagos con tarjeta quedó incompleta');
    db.exec('DROP TABLE pagos_tarjeta; ALTER TABLE pagos_tarjeta_nueva RENAME TO pagos_tarjeta;');
  });
}
db.exec(`
CREATE UNIQUE INDEX IF NOT EXISTS idx_pagos_activo ON pagos_tarjeta(cuenta_id) WHERE estado IN ('creando','esperando','revisar');
CREATE UNIQUE INDEX IF NOT EXISTS idx_pagos_reserva ON pagos_tarjeta(reserva_id) WHERE estado IN ('creando','esperando','revisar');
CREATE INDEX IF NOT EXISTS idx_pagos_cuenta ON pagos_tarjeta(cuenta_id);
CREATE INDEX IF NOT EXISTS idx_pagos_verificar ON pagos_tarjeta(verificar) WHERE verificar = 1;
`);
db.exec(`
CREATE TABLE IF NOT EXISTS dispositivos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token TEXT NOT NULL UNIQUE,          -- huella (hash) del identificador guardado en el dispositivo
  codigo TEXT,                         -- código que muestra mientras espera aprobación
  estado TEXT NOT NULL DEFAULT 'pendiente',
  nombre TEXT,                         -- cifrado: "Tablet cocina", "Celular de Rosa"...
  equipo TEXT,                         -- cifrado: navegador / sistema del dispositivo
  creado_en INTEGER NOT NULL,
  aprobado_en INTEGER,
  ultimo_uso INTEGER
);
`);
if (EN_NUBE && !process.env.RESTAURANTE_CLAVE) {
  // en la nube el disco del contenedor se borra en cada actualización: una llave creada ahí se perdería
  throw new Error('Falta la variable secreta RESTAURANTE_CLAVE (64 caracteres hex).\n'
    + '  Genérala en tu computadora con generar-clave-nube.bat, guárdala en tu pendrive\n'
    + '  y agrégala en Railway → Variables. Está explicado en NUBE.md.');
}
cif.cargarLlave(!!db.prepare(`SELECT 1 FROM trabajadores WHERE nombre LIKE 'c1:%' LIMIT 1`).get());

const generarCodigo = () => String(crypto.randomInt(100000, 1000000));

// pasa a cifrado los datos que aún estén legibles (bases creadas antes de esta versión)
function migrarCifrado() {
  let cambios = 0;
  transaccion(() => {
    for (const t of db.prepare(`SELECT id, nombre, activo FROM trabajadores WHERE nombre NOT LIKE 'c1:%'`).all()) {
      db.prepare('UPDATE trabajadores SET nombre = ?, nombre_clave = ? WHERE id = ?')
        .run(cif.cifrar(t.nombre), cif.indiceNombre(t.nombre) + (t.activo ? '' : `#${t.id}`), t.id);
      cambios++;
    }
    for (const p of db.prepare(`SELECT id, mozo FROM pedidos WHERE mozo <> '' AND mozo NOT LIKE 'c1:%'`).all()) {
      db.prepare('UPDATE pedidos SET mozo = ? WHERE id = ?').run(cif.cifrar(p.mozo), p.id);
      cambios++;
    }
    for (const c of db.prepare(`SELECT id, cajero FROM cuentas WHERE cajero IS NOT NULL AND cajero <> '' AND cajero NOT LIKE 'c1:%'`).all()) {
      db.prepare('UPDATE cuentas SET cajero = ? WHERE id = ?').run(cif.cifrar(c.cajero), c.id);
      cambios++;
    }
    for (const s of db.prepare('SELECT token FROM sesiones WHERE length(token) <> 64').all()) {
      db.prepare('UPDATE sesiones SET token = ? WHERE token = ?').run(cif.hashToken(s.token), s.token);
      cambios++;
    }
    for (const t of db.prepare('SELECT id FROM trabajadores WHERE clave_hash IS NULL AND codigo IS NULL AND activo = 1').all()) {
      db.prepare('UPDATE trabajadores SET codigo = ? WHERE id = ?').run(cif.cifrar(generarCodigo()), t.id);
    }
  });
  if (cambios) db.exec('VACUUM'); // reescribe el archivo para que no queden restos legibles
  return cambios;
}
migrarCifrado();

// ---------- respaldo diario automático ----------
// Una copia por día en datos/respaldos (ya cifrada, igual que la base). Se guardan las últimas 30.
const CARPETA_RESPALDOS = path.join(carpeta, 'respaldos');
const MAX_RESPALDOS = 30;
const fechaLocal = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function listaRespaldos() {
  try { return fs.readdirSync(CARPETA_RESPALDOS).filter((f) => /^restaurante-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort(); }
  catch { return []; }
}
function respaldar() {
  try {
    fs.mkdirSync(CARPETA_RESPALDOS, { recursive: true });
    const destino = path.join(CARPETA_RESPALDOS, `restaurante-${fechaLocal()}.db`);
    if (fs.existsSync(destino)) return false;
    db.exec(`VACUUM INTO '${destino.replace(/'/g, "''")}'`); // copia consistente aunque la app esté en uso
    const todos = listaRespaldos();
    for (const viejo of todos.slice(0, Math.max(0, todos.length - MAX_RESPALDOS))) fs.rmSync(path.join(CARPETA_RESPALDOS, viejo), { force: true });
    return true;
  } catch (e) {
    console.error('  No se pudo crear el respaldo diario:', e.message);
    return false;
  }
}
function estadoRespaldos() {
  const lista = listaRespaldos();
  return { cantidad: lista.length, ultimo: lista.length ? lista[lista.length - 1].slice(12, 22) : null };
}
// copia del momento para descargar (el dueño la guarda fuera del servidor). Devuelve la ruta de un archivo temporal.
function copiaParaDescargar() {
  fs.mkdirSync(CARPETA_RESPALDOS, { recursive: true });
  const destino = path.join(CARPETA_RESPALDOS, `descarga-${process.pid}-${Date.now()}.tmp`);
  db.exec(`VACUUM INTO '${destino.replace(/'/g, "''")}'`);
  return destino;
}

module.exports = { db, transaccion, leerConfig, guardarConfig, generarCodigo, respaldar, estadoRespaldos, copiaParaDescargar, EN_NUBE };
