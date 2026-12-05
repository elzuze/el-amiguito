// Cifrado de datos personales (nombres del personal) con AES-256-GCM.
// La llave vive FUERA de la carpeta del proyecto (que se sincroniza con OneDrive):
//   Windows: %LOCALAPPDATA%\ElAmiguito\clave.key   ·   otros: ~/.el-amiguito/clave.key
// También puede venir de la variable de entorno RESTAURANTE_CLAVE (64 caracteres hex).
// Sin la llave, los nombres no se pueden leer: guarda una copia de clave.key en un pendrive.
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const CARPETA_LLAVE = process.env.RESTAURANTE_CLAVE_DIR
  || (process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'ElAmiguito') : path.join(os.homedir(), '.el-amiguito'));
const ARCHIVO_LLAVE = path.join(CARPETA_LLAVE, 'clave.key');
const PREFIJO = 'c1:';

let kCifrado = null;
let kIndice = null;

function derivar(maestra) {
  kCifrado = Buffer.from(crypto.hkdfSync('sha256', maestra, Buffer.alloc(0), 'el-amiguito/cifrado', 32));
  kIndice = Buffer.from(crypto.hkdfSync('sha256', maestra, Buffer.alloc(0), 'el-amiguito/indice', 32));
}

// hayDatosCifrados: si la base ya tiene datos cifrados, NUNCA se crea una llave nueva (los dejaría ilegibles)
function cargarLlave(hayDatosCifrados) {
  let hex = (process.env.RESTAURANTE_CLAVE || '').trim();
  if (!hex && fs.existsSync(ARCHIVO_LLAVE)) hex = fs.readFileSync(ARCHIVO_LLAVE, 'utf8').trim();
  if (!hex) {
    if (hayDatosCifrados) {
      throw new Error(`No se encontró la llave de cifrado en ${ARCHIVO_LLAVE}.\n`
        + '  La base de datos tiene nombres cifrados y no se puede abrir sin ella.\n'
        + '  Copia tu respaldo de clave.key a esa carpeta y vuelve a iniciar.');
    }
    hex = crypto.randomBytes(32).toString('hex');
    fs.mkdirSync(CARPETA_LLAVE, { recursive: true });
    fs.writeFileSync(ARCHIVO_LLAVE, hex + '\n', { mode: 0o600, flag: 'wx' });
    console.log(`  Se creó la llave de cifrado en ${ARCHIVO_LLAVE}`);
    console.log('  IMPORTANTE: guarda una copia de ese archivo en un pendrive.\n');
  }
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error(`La llave de cifrado en ${ARCHIVO_LLAVE} no es válida (deben ser 64 caracteres hex).`);
  derivar(Buffer.from(hex, 'hex'));
}

function cifrar(texto) {
  if (texto == null || texto === '') return texto;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', kCifrado, iv);
  const datos = Buffer.concat([c.update(String(texto), 'utf8'), c.final()]);
  return PREFIJO + Buffer.concat([iv, c.getAuthTag(), datos]).toString('base64');
}

function descifrar(valor) {
  if (typeof valor !== 'string' || !valor.startsWith(PREFIJO)) return valor; // vacío o dato antiguo
  const b = Buffer.from(valor.slice(PREFIJO.length), 'base64');
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', kCifrado, b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch {
    return '(dato ilegible)';
  }
}

const estaCifrado = (v) => typeof v === 'string' && v.startsWith(PREFIJO);

// nombre comparable: sin tildes, minúsculas, espacios simples
const normalizarNombre = (s) => String(s ?? '').trim().replace(/\s+/g, ' ').slice(0, 80)
  .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// índice ciego: permite buscar por nombre al iniciar sesión sin guardar el nombre legible
const indiceNombre = (nombre) => 'i1:' + crypto.createHmac('sha256', kIndice).update(normalizarNombre(nombre)).digest('hex');

// las sesiones se guardan como hash: quien copie la base no puede usar los tokens
const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

module.exports = { cargarLlave, cifrar, descifrar, estaCifrado, normalizarNombre, indiceNombre, hashToken, ARCHIVO_LLAVE };
