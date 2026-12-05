// Si el dueño olvidó su contraseña: la borra y genera un código de activación para crear una nueva.
// Uso: apaga el servidor, doble clic en recuperar-dueno.bat (o `node recuperar-dueno.js`). No borra ventas ni datos.
const { db, generarCodigo } = require('./db');
const { cifrar, descifrar } = require('./cifrado');

const duenos = db.prepare(`SELECT id, nombre FROM trabajadores WHERE cargo = 'dueno' AND activo = 1`).all();
if (!duenos.length) {
  console.log('\n  Aún no hay dueño registrado. Abre la app y crea la cuenta del dueño.\n');
} else {
  for (const d of duenos) {
    const codigo = generarCodigo();
    db.prepare('UPDATE trabajadores SET sal = NULL, clave_hash = NULL, codigo = ? WHERE id = ?').run(cifrar(codigo), d.id);
    db.prepare('DELETE FROM sesiones WHERE trabajador_id = ?').run(d.id);
    console.log(`\n  Listo: "${descifrar(d.nombre)}" puede entrar escribiendo su nombre.`);
    console.log(`  Código de activación: ${codigo}   (la app lo pedirá para crear la contraseña nueva)`);
  }
  console.log('');
}
