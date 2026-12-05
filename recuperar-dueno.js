// Si el dueño olvidó su contraseña: la borra y genera un código de activación para crear una nueva.
// En el local: apaga el servidor y haz doble clic en recuperar-dueno.bat (no borra ventas ni datos).
// En la nube: agrega la variable RESTAURANTE_RECUPERAR=1 en Railway (ver NUBE.md).
const { db, generarCodigo } = require('./db');
const { cifrar, descifrar } = require('./cifrado');

function recuperarDueno() {
  const duenos = db.prepare(`SELECT id, nombre FROM trabajadores WHERE cargo = 'dueno' AND activo = 1`).all();
  return duenos.map((d) => {
    const codigo = generarCodigo();
    db.prepare('UPDATE trabajadores SET sal = NULL, clave_hash = NULL, codigo = ? WHERE id = ?').run(cifrar(codigo), d.id);
    db.prepare('DELETE FROM sesiones WHERE trabajador_id = ?').run(d.id);
    return { nombre: descifrar(d.nombre), codigo };
  });
}

if (require.main === module) {
  const r = recuperarDueno();
  if (!r.length) console.log('\n  Aún no hay dueño registrado. Abre la app y crea la cuenta del dueño.\n');
  for (const d of r) {
    console.log(`\n  Listo: "${d.nombre}" puede entrar escribiendo su nombre.`);
    console.log(`  Código de activación: ${d.codigo}   (la app lo pedirá para crear la contraseña nueva)`);
  }
  console.log('');
}

module.exports = { recuperarDueno };
