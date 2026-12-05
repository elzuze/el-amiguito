// Página de acceso para dispositivos no autorizados (modo nube).
(() => {
  const $ = (s) => document.querySelector(s);
  const mostrar = (id) => { for (const s of ['inicio', 'esperando', 'instalar']) $(`#${s}`).hidden = s !== id; };
  let sondeo = null;

  async function pedir(metodo, url, cuerpo) {
    const r = await fetch(url, {
      method: metodo,
      headers: cuerpo ? { 'Content-Type': 'application/json' } : {},
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      credentials: 'same-origin',
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'No se pudo conectar');
    return d;
  }

  function esperar(codigo) {
    $('#codigo').textContent = codigo;
    mostrar('esperando');
    clearInterval(sondeo);
    sondeo = setInterval(async () => {
      try {
        const d = await pedir('GET', '/api/dispositivo');
        if (d.estado === 'aprobado') location.replace('/');
        else if (d.estado === 'ninguno') { clearInterval(sondeo); mostrar('inicio'); }
      } catch { /* sin conexión: se reintenta en el próximo ciclo */ }
    }, 4000);
  }

  async function arrancar() {
    try {
      const d = await pedir('GET', '/api/dispositivo');
      if (d.estado === 'aprobado') return location.replace('/');
      $('#ver-instalar').hidden = !d.instalacion;
      if (d.estado === 'pendiente') esperar(d.codigo);
      else if (d.instalacion) mostrar('instalar');
      else mostrar('inicio');
    } catch {
      mostrar('inicio');
    }
  }

  $('#pedir').addEventListener('click', async (e) => {
    e.currentTarget.disabled = true;
    try {
      const d = await pedir('POST', '/api/dispositivo/solicitar');
      if (d.estado === 'aprobado') return location.replace('/');
      esperar(d.codigo);
    } catch (err) {
      alert(err.message);
    } finally {
      e.currentTarget.disabled = false;
    }
  });

  $('#ver-instalar').addEventListener('click', () => { clearInterval(sondeo); mostrar('instalar'); $('#codigo-admin').focus(); });

  $('#form-instalar').addEventListener('submit', async (e) => {
    e.preventDefault();
    const boton = e.target.querySelector('button');
    boton.disabled = true;
    $('#error').textContent = '';
    try {
      await pedir('POST', '/api/dispositivo/instalar', { codigo: $('#codigo-admin').value });
      location.replace('/');
    } catch (err) {
      $('#error').textContent = err.message;
      boton.disabled = false;
    }
  });

  arrancar();
})();
