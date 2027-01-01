'use strict';

/* =========================================================
   Restaurante El Amiguito — dueño, mozo, cocina y caja
   ========================================================= */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const miles = (n) => String(Math.abs(Math.round(Number(n) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const clp = (n) => (Number(n) < 0 ? '-$' : '$') + miles(n);
const hora = (ms) => new Date(ms).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
const reducido = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const ALERGENOS = { pescado: 'Pescado', mariscos: 'Mariscos', mani: 'Maní', gluten: 'Gluten', lacteos: 'Lácteos', huevo: 'Huevo', picante: 'Picante' };
const EXCEPCIONES = {
  alergia_mariscos: { t: 'Alérgico a mariscos', choca: ['mariscos'], alergia: true },
  alergia_pescado: { t: 'Alérgico al pescado', choca: ['pescado'], alergia: true },
  alergia_mani: { t: 'Alérgico al maní', choca: ['mani'], alergia: true },
  sin_gluten: { t: 'Sin gluten', choca: ['gluten'], alergia: true },
  sin_lacteos: { t: 'Sin lácteos', choca: ['lacteos'], alergia: true },
  sin_huevo: { t: 'Sin huevo', choca: ['huevo'], alergia: false },
  sin_picante: { t: 'Sin picante', choca: ['picante'], alergia: false },
  sin_cebolla: { t: 'Sin cebolla', choca: [], alergia: false },
  vegetariano: { t: 'Vegetariano', choca: ['pescado', 'mariscos'], alergia: false },
};
const METODOS = { efectivo: { t: 'Efectivo', s: 'calcula el vuelto' }, tarjeta: { t: 'Tarjeta', s: 'débito o crédito' } };
const ESTADOS = { pendiente: 'En espera', preparando: 'Preparando', listo: 'Listo', servido: 'Servido' };
const CARGOS = { dueno: 'Dueño', mozo: 'Mozo', cocina: 'Cocina', caja: 'Caja' };
// metas de tiempo que fija el dueño (minutos): cocina = boleto hasta que sale; mozo = plato listo hasta la mesa
const tiemposMeta = () => S.datos?.tiempos || { cocina: 15, mozo: 3 };
// la mesa llega al rojo cuando la espera supera lo prometido (cocina + mozo)
const calorDe = (desde) => Math.min(1, Math.max(0, (ahora() - desde) / 60000 / (tiemposMeta().cocina + tiemposMeta().mozo)));

const ICONOS = {
  panel: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>',
  historial: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  rendimiento: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4v3h-4z"/>',
  personal: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5"/><circle cx="17" cy="9" r="2.4"/><path d="M16.5 14.6c2.4.2 4 1.9 4.5 4.6"/>',
  carta: '<path d="M12 6c-2-1.5-5-2-8-1.5v14c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-14c-3-.5-6 0-8 1.5zM12 6v14"/>',
  propinas: '<path d="M4 11h16v9H4zM4 11l2-3h12l2 3M9 15h6"/><circle cx="12" cy="4.5" r="2"/>',
  pagos: '<path d="M7 2h10v20H7zM9.5 5h5v5h-5zM10 13.5h.1M12 13.5h.1M14 13.5h.1M10 16h.1M12 16h.1M14 16h.1M10 18.5h4"/>',
  mesas: '<ellipse cx="12" cy="9" rx="9" ry="3.5"/><path d="M5 11v8M19 11v8M12 12.5V20"/>',
  mozo: '<path d="M6 3h9l3 3v15H6zM9 9h6M9 13h6M9 17h4"/>',
  cocina: '<path d="M7 14a4 4 0 1 1 1.5-7.7A4.5 4.5 0 0 1 16 6.2 4 4 0 1 1 17 14v6H7z M7 17h10"/>',
  caja: '<path d="M3 10h18v10H3zM6 10V6h12v4M7 14h2M11 14h2M15 14h2M7 17h10"/>',
  salir: '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/>',
  pantalla: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  pantallaSalir: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  entregar: '<path d="M4 18h16M5 15a7 7 0 0 1 14 0zM12 8V6"/>',
  campana: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4"/>',
  campanaNo: '<path d="M6 16V11a6 6 0 0 1 9.5-4.9M18 11v5l1.5 2H9M10 20.5h4M4 4l16 16"/>',
  instalar: '<path d="M12 3v11M7.5 10l4.5 4.5L16.5 10M4 16v4h16v-4"/>',
  seguridad: '<path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
};
const icono = (n) => `<svg class="icono" viewBox="0 0 24 24" aria-hidden="true">${ICONOS[n] || ''}</svg>`;
const NOMBRE_VISTA = { panel: 'Hoy', historial: 'Ingresos', cobros: 'Cobros', rendimiento: 'Rendimiento', propinas: 'Propinas', pagos: 'Pagos', personal: 'Personal', carta: 'Carta', mesas: 'Mesas', seguridad: 'Seguridad', reservas: 'Reservas', mozo: 'Mozo', cocina: 'Cocina', caja: 'Caja' };
// el menú del dueño: cuatro apartados; cada uno muestra sus secciones debajo
const GRUPOS_DUENO = [
  { id: 'hoy', nombre: 'Hoy', icono: 'panel', vistas: ['panel'] },
  { id: 'ventas', nombre: 'Ventas', icono: 'historial', vistas: ['historial', 'cobros', 'rendimiento', 'propinas'] },
  { id: 'local', nombre: 'Local', icono: 'carta', vistas: ['carta', 'mesas', 'personal', 'pagos', 'seguridad'] },
  { id: 'salon', nombre: 'Salón', icono: 'mozo', vistas: ['mozo', 'cocina', 'caja', 'reservas'] },
];
const grupoDe = (v) => GRUPOS_DUENO.find((g) => g.vistas.includes(v));
const VISTAS_DUENO = GRUPOS_DUENO.flatMap((g) => g.vistas);

const guardado = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } },
  quitar(k) { try { localStorage.removeItem(k); } catch { /* sin almacenamiento */ } },
};

const S = {
  sesion: guardado.get('sesion', null),
  turno: { inicio: '10:00', fin: '20:00' },
  vista: null,
  animarTitulo: true,
  datos: null, desfase: 0,
  cuentas: [], ventas: null, ingresos: null, trabajadores: [],
  hist: { tipo: 'mes', anio: new Date().getFullYear(), mes: new Date().getMonth() + 1 }, historial: null,
  rendPeriodo: 'mes', rendimiento: null,
  mesaSel: null, catSel: null, buscar: '',
  borradores: guardado.get('borradores', {}),
  hojaAbierta: false,
  ultimaDe: {}, // la última sección que se vio en cada apartado del dueño
  verTodas: false, // mozo: ver también las mesas de los demás
  vistoEn: {}, cocinaPrimera: true, ticketSel: null, marcados: {}, ocultarTicket: null,
  cajaSel: null, recibido: '', propina: '', propinaDe: '', posAparte: false, pagoOk: null, enviandoTarjeta: null, esperaMin: null, // esperaMin: cobro cuya pantalla de espera se dejó a un lado
  errorMp: '', cartaLista: null, diaCobros: null, filtroCobros: 'todos', cobros: null, // diaCobros: null = hoy propinas: null, pagos: null, maquinas: null, reparto: {},
  modalPlato: null, lineaNueva: null,
  reservas: null, reservaSel: null, formReserva: null, mesaLlegada: null,
  odos: new Map(),
  eventos: null,
};

const ahora = () => Date.now() + S.desfase;
const minutosDesde = (ms) => Math.max(0, Math.floor((ahora() - ms) / 60000));
const yo = () => S.sesion?.usuario;
const esDueno = () => yo()?.cargo === 'dueno';
const vistasPermitidas = () => (esDueno() ? VISTAS_DUENO : yo()?.cargo === 'caja' ? ['caja', 'reservas'] : [yo()?.cargo]);

/* ---------- animación: split text ---------- */
function letras(texto) {
  let i = 0;
  return String(texto).split(' ').map((p) => `<span class="palabra">${[...p].map((c) => `<span class="letra" style="--i:${i++}">${esc(c)}</span>`).join('')}</span>`).join(' ');
}
function titulo(texto) {
  return `<h1 class="titulo-vista split ${S.animarTitulo ? 'animar' : ''}">${letras(texto)}</h1>`;
}

/* ---------- animación: odómetro ---------- */
const DIGITOS = Array.from({ length: 10 }, (_, d) => `<span>${d}</span>`).join('');
function odo(clave, valor, desdeCero = false) {
  const txt = clp(valor);
  return `<span class="odo" data-odo="${esc(clave)}" data-valor="${Math.round(valor)}" ${desdeCero ? 'data-cero' : ''} aria-label="${txt}">${[...txt].map((c) => (/\d/.test(c)
    ? `<span class="odo-d" aria-hidden="true"><span class="odo-c" data-d="${c}" style="--d:${c}">${DIGITOS}</span></span>`
    : `<span class="odo-s" aria-hidden="true">${esc(c)}</span>`)).join('')}</span>`;
}
function animarOdos(raiz = document) {
  for (const el of $$('.odo[data-odo]', raiz)) {
    const clave = el.dataset.odo;
    const valor = Number(el.dataset.valor);
    let previo = S.odos.get(clave);
    S.odos.set(clave, valor);
    if (previo == null && el.hasAttribute('data-cero')) previo = 0;
    if (previo == null || previo === valor || reducido()) continue;
    const nuevo = clp(valor);
    const viejo = clp(previo);
    const cols = $$('.odo-c', el);
    let k = 0;
    [...nuevo].forEach((c, i) => {
      if (!/\d/.test(c)) return;
      const desdeDerecha = nuevo.length - 1 - i;
      const cv = viejo[viejo.length - 1 - desdeDerecha];
      const col = cols[k++];
      col.style.transition = 'none';
      col.style.setProperty('--d', /\d/.test(cv || '') ? cv : 0);
    });
    void el.offsetWidth;
    cols.forEach((col, j) => {
      col.style.transition = `transform 1.4s cubic-bezier(.22,.8,.24,1) ${j * 40}ms`;
      col.style.setProperty('--d', col.dataset.d);
    });
  }
}

/* ---------- colores de mesa ---------- */
function estadoMesa(m) {
  if (m.espera_desde) {
    const calor = calorDe(m.espera_desde);
    return { clase: `estado-esperando${calor > 0.55 ? ' estado-caliente' : ''}`, attrs: `data-espera="${m.espera_desde}" style="--calor:${calor.toFixed(3)}"` };
  }
  if (m.cuenta_id && m.entregados > 0) return { clase: 'estado-entregada', attrs: '' };
  return { clase: '', attrs: '' };
}
const LEYENDA = `<div class="leyenda">
  <span><i style="background:#4A3A14"></i>Esperando su plato</span>
  <span><i style="background:#8E2B1F"></i>Espera larga</span>
  <span><i style="background:#29401D"></i>Plato entregado</span>
  <span><i style="background:var(--papel)"></i>Libre o ya pagó</span>
</div>`;

/* ---------- red ---------- */
async function api(metodo, url, cuerpo) {
  let r;
  const headers = {};
  if (cuerpo) headers['Content-Type'] = 'application/json';
  if (S.sesion?.token) headers.Authorization = `Bearer ${S.sesion.token}`;
  try {
    r = await fetch(url, { method: metodo, headers, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  } catch {
    throw new Error('Sin conexión con el servidor');
  }
  const d = await r.json().catch(() => ({}));
  if (r.status === 403 && d.dispositivo === false) { location.reload(); throw new Error(d.error); }
  if (r.status === 401 && S.sesion && !url.startsWith('/api/entrar') && !url.startsWith('/api/mi-clave')) {
    terminarSesion(d.error || 'Tu sesión terminó. Vuelve a entrar.');
    throw new Error(d.error || 'Sesión terminada');
  }
  if (!r.ok) { const e = new Error(d.error || 'Algo salió mal'); e.datos = d; e.status = r.status; throw e; }
  return d;
}

async function hacer(fn, okMsg) {
  try {
    const r = await fn();
    if (okMsg) toast(okMsg, 'ok');
    await refrescar();
    return r ?? true;
  } catch (e) {
    if (S.sesion) toast(e.message, 'error');
    return null;
  }
}

let refrescando = null;
let pendienteRefresco = false;
async function refrescar() {
  if (!S.sesion) return;
  if (refrescando) { pendienteRefresco = true; return refrescando; }
  refrescando = (async () => {
    try {
      const antes = Date.now();
      const v = S.vista;
      const t = {
        datos: api('GET', '/api/estado'),
        cuentas: v === 'mozo' || v === 'caja' ? api('GET', '/api/cuentas') : null,
        ventas: v === 'caja' ? api('GET', '/api/ventas') : null,
        ingresos: v === 'panel' ? api('GET', '/api/ingresos') : null,
        cobros: v === 'cobros' ? api('GET', `/api/cobros/${S.diaCobros || fechaIso(ahora())}`) : null,
        historial: v === 'historial' ? api('GET', S.hist.tipo === 'mes' ? `/api/historial/mes/${S.hist.anio}/${S.hist.mes}` : `/api/historial/anio/${S.hist.anio}`) : null,
        rendimiento: v === 'rendimiento' ? api('GET', `/api/rendimiento/${S.rendPeriodo}`) : null,
        trabajadores: v === 'personal' || v === 'mesas' ? api('GET', '/api/trabajadores') : null,
        cartaLista: v === 'carta' && !S.cartaLista?.cargada ? api('GET', '/api/carta/lista') : null,
        reservas: v === 'reservas' ? api('GET', '/api/reservas') : null,
        propinas: v === 'propinas' ? api('GET', '/api/propinas') : null,
        pagos: v === 'pagos' ? api('GET', '/api/pagos') : null,
        seguridad: v === 'seguridad' ? api('GET', '/api/seguridad') : null,
        disp: v === 'seguridad' ? api('GET', '/api/dispositivos') : null,
      };
      const claves = Object.keys(t);
      const res = await Promise.all(claves.map((k) => t[k]));
      claves.forEach((k, i) => { if (res[i]) S[k] = res[i]; });
      S.desfase = S.datos.ahora - Math.round((antes + Date.now()) / 2);
      render();
    } catch (e) {
      if (S.sesion && !S.datos) $('#vista').innerHTML = `<div class="vacio"><b>No se pudo cargar</b>${esc(e.message)}</div>`;
    }
  })();
  await refrescando;
  refrescando = null;
  if (pendienteRefresco) { pendienteRefresco = false; return refrescar(); }
}
let temporizador;
function programarRefresco() { clearTimeout(temporizador); temporizador = setTimeout(refrescar, 150); }

function conectar() {
  S.eventos?.close();
  const es = new EventSource(`/api/eventos?token=${encodeURIComponent(S.sesion.token)}`);
  S.eventos = es;
  es.onopen = () => refrescar();
  es.addEventListener('hola', () => { setConexion(true); pararSondeo(); });
  clearTimeout(S.esperaHola);
  S.esperaHola = setTimeout(sondear, 5000);
  es.onerror = () => { if (!S.sondeo) setConexion(false); verificarSesion(); clearTimeout(S.esperaHola); S.esperaHola = setTimeout(sondear, 5000); };
  es.addEventListener('sesion', () => terminarSesion('Tu turno terminó. Vuelve a entrar mañana.'));
  es.addEventListener('cambio', (e) => {
    try { alCambio(JSON.parse(e.data)); } catch { programarRefresco(); }
  });
}
// si los avisos en vivo no llegan, se pregunta cada 3 segundos qué cambió
function pararSondeo() { clearTimeout(S.esperaHola); clearTimeout(S.sondeo); S.sondeo = null; S.ultimoAviso = 0; }
async function sondear() {
  if (!S.sesion) return;
  S.sondeo = setTimeout(sondear, 3000);
  try {
    const primera = !S.ultimoAviso;
    const r = await api('GET', `/api/cambios/${S.ultimoAviso || 0}`);
    if (!S.sondeo) return; // mientras tanto llegó la conexión en vivo
    S.ultimoAviso = r.n;
    setConexion(true);
    r.avisos.forEach(alCambio);
    if (primera) refrescar();
  } catch { if (S.sondeo) setConexion(false); }
}
function alCambio(d) {
    if (d.tipo === 'nuevo_pedido' && S.vista === 'cocina') { sonar('cocina'); notificar(`Nuevo boleto · Mesa ${d.mesa}`, 'Llegó un pedido a cocina', `nuevo-${d.id}`); cartel(`Nuevo boleto · Mesa ${d.mesa}`, 'info'); }
    if (d.tipo === 'cuenta_corregida' && d.enCocina && S.vista === 'cocina') { sonar('demora'); toast(`Mesa ${d.mesa}: quitaron 1 ${d.plato}`, 'error', 9000); }
  if (d.tipo === 'demora') avisoDemora(d);
    if (d.tipo === 'pedido_listo' && S.vista === 'mozo' && meToca(d)) {
      const mio = d.mozo_id === yo()?.id;
      sonar('mozo');
      notificar(`Mesa ${d.mesa}: listo para servir`, d.platos || '', `listo-${d.id}`);
      cartel(`${mio ? (d.parcial ? 'Ya salió parte de tu pedido' : 'Tu pedido está listo') : (d.parcial ? 'Salió parte de un pedido' : 'Pedido listo')} · Mesa ${d.mesa}: ${d.platos || ''}`, 'ok', 8000);
    }
    if (d.tipo === 'cuenta_lista' && S.vista === 'caja') { sonar('mozo'); cartel(`Mesa ${d.mesa} va a pagar ${clp(d.monto)}`, 'ok', 7000); }
    if (d.tipo === 'pago_tarjeta' && ['caja', 'reservas'].includes(S.vista) && d.id) pagoCambio(d);
  programarRefresco();
}
function setConexion(ok) {
  const el = $('#conexion');
  if (!el) return;
  el.classList.toggle('ok', ok);
  el.classList.toggle('mal', !ok);
  el.title = ok ? 'Conectado' : 'Sin conexión';
}
async function verificarSesion() {
  if (!S.sesion) return;
  if (S.sesion.expira_en <= Date.now()) terminarSesion('Tu turno terminó. Vuelve a entrar.');
}

/* ---------- sonido ---------- */
let audio;
function prepararAudio() {
  try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); } catch { /* sin audio */ }
}
// silencio: ni sonido, ni vibración, ni notificaciones, ni carteles que saltan. Los pedidos igual aparecen en su lista.
// Se quita solo al volver a entrar
const enSilencio = () => guardado.get('silencio', false);
function botonSilencio() {
  const s = enSilencio();
  return `<button class="btn-pantalla btn-silencio ${s ? 'en-silencio' : ''}" data-accion="silencio" aria-pressed="${s}" title="${s ? 'Activar los avisos' : 'Silenciar los avisos'}" aria-label="${s ? 'Avisos silenciados. Activar los avisos' : 'Silenciar los avisos'}">${icono(s ? 'campanaNo' : 'campana')}</button>`;
}
// cartel de un aviso; en silencio no sale (los resultados de lo que uno mismo toca usan toast)
function cartel(...datos) { if (!enSilencio()) toast(...datos); }
function sonar(tipo) {
  if (enSilencio()) return;
  try {
    prepararAudio();
    if (!audio) return;
    const notas = tipo === 'cocina' ? [659, 880, 659] : tipo === 'demora' ? [988, 740, 988, 740] : [880, 1047, 1319];
    notas.forEach((f, i) => {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      const t = audio.currentTime + i * 0.2;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.35, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
      o.connect(g).connect(audio.destination);
      o.start(t);
      o.stop(t + 0.2);
    });
    navigator.vibrate?.([140, 70, 140]);
  } catch { /* sin audio */ }
}
document.addEventListener('pointerdown', prepararAudio, { once: true });

/* ---------- avisos de demora ---------- */
// un boleto le toca al mozo de la mesa y a quien lo tomó; si la mesa no tiene mozo, a todos
const meToca = (p) => esDueno() || p.mesa_mozo_id === yo()?.id || p.mozo_id === yo()?.id || p.mesa_mozo_id == null;
const puedeNotificar = () => 'Notification' in window && window.isSecureContext;
// notificación del sistema: se ve aunque la app esté detrás de otra (mientras siga abierta)
async function notificar(titulo, texto, etiqueta) {
  if (enSilencio() || !puedeNotificar() || Notification.permission !== 'granted' || !document.hidden) return;
  const opciones = { body: texto, tag: etiqueta, renotify: true, icon: '/img/icono-192.png', vibrate: [200, 100, 200] };
  try {
    const sw = await navigator.serviceWorker?.getRegistration();
    if (sw) await sw.showNotification(titulo, opciones);
    else new Notification(titulo, opciones);
  } catch { /* el aviso en pantalla y el sonido ya salieron */ }
}
function avisoDemora(d) {
  let t = '';
  if (d.para === 'cocina' && S.vista === 'cocina') t = `Mesa ${d.mesa}: lleva ${d.minutos} min ${d.sinTomar ? 'y nadie toma el boleto' : 'en cocina'}`;
  else if (d.para === 'cocina' && S.vista === 'mozo' && d.primera && meToca(d)) t = `Mesa ${d.mesa}: cocina se está demorando (${d.minutos} min). Avísale al cliente`;
  else if (d.para === 'mozo' && S.vista === 'mozo' && meToca(d)) t = `Mesa ${d.mesa}: el plato lleva ${d.minutos} min listo. Llévalo ya`;
  if (!t) return;
  sonar('demora');
  cartel(t, 'error', 10000);
  notificar('Se está demorando', t, `demora-${d.id}`);
}
// franja fija con lo que está demorado ahora mismo
function franjaDemoras() {
  if (enSilencio()) return '';
  const cocina = S.vista === 'cocina';
  const tarde = (S.datos?.pedidos || []).filter((p) => p.estado !== 'listo' && (cocina || meToca(p))).map((p) => {
    const min = minutosDesde(p.creado_en);
    return min >= tiemposMeta().cocina ? { mesa: p.mesa, min, desde: p.creado_en } : null;
  }).filter(Boolean).sort((a, b) => b.min - a.min);
  if (!tarde.length) return '';
  return `<div class="franja-demora" role="status"><b>${cocina ? 'Van con demora' : 'Cocina se está demorando'}</b>
    <span>${tarde.slice(0, 5).map((x) => `Mesa ${x.mesa} (${tiempoTexto(x.desde)})`).join(' · ')}${tarde.length > 5 ? ` · y ${tarde.length - 5} más` : ''}</span></div>`;
}
function bloqueAvisos() {
  const mudo = enSilencio() ? '<div class="pedir-avisos mudo"><span><b>Avisos silenciados.</b> Los pedidos llegan sin avisar.</span><button class="btn btn-sec" data-accion="silencio">Activar avisos</button></div>' : '';
  const pedir = puedeNotificar() && Notification.permission === 'default'
    ? '<div class="pedir-avisos"><span>Recibe los avisos aunque estés en otra app.</span><button class="btn btn-sec" data-accion="activar-avisos">Activar avisos</button></div>' : '';
  return `${mudo}<div id="demoras">${franjaDemoras()}</div>${mudo ? '' : pedir}`;
}

/* ---------- avisos y modal ---------- */
function toast(msg, tipo = 'info', dur = 4200) {
  const el = document.createElement('div');
  el.className = `toast ${tipo}`;
  el.textContent = msg;
  const quitar = () => { el.classList.add('sale'); setTimeout(() => el.remove(), 520); };
  el.addEventListener('click', quitar);
  $('#toasts').append(el);
  setTimeout(quitar, dur);
}

let alCerrarModal = null;
let cierreModal = null;
function abrirModal(html, clase = '') {
  clearTimeout(cierreModal);
  $('#modal').classList.remove('cerrando');
  const caja = $('#modal .modal-caja');
  caja.className = `modal-caja ${clase}`;
  caja.innerHTML = html;
  $('#modal').hidden = false;
  document.body.style.overflow = 'hidden';
  animarOdos(caja);
  setTimeout(() => caja.querySelector('[autofocus]')?.focus(), 60);
}
function cerrarModal() {
  const m = $('#modal');
  S.modalPlato = null;
  if (!m.hidden && !reducido()) {
    m.classList.add('cerrando');
    clearTimeout(cierreModal);
    cierreModal = setTimeout(() => { m.hidden = true; m.classList.remove('cerrando'); }, 400);
  } else m.hidden = true;
  document.body.style.overflow = '';
  S.modalPlato = null;
  const fn = alCerrarModal; alCerrarModal = null;
  fn?.(false);
}
function confirmar(tituloTxt, mensaje, textoSi = 'Sí, continuar', peligro = false) {
  return new Promise((resolve) => {
    abrirModal(`
      <div class="modal-cab"><h2>${esc(tituloTxt)}</h2></div>
      <div class="modal-cuerpo">${String(mensaje).split('\n').map((l) => `<p class="confirmar-linea">${esc(l)}</p>`).join('')}</div>
      <div class="modal-pie">
        <button class="btn btn-sec" data-accion="cerrar-modal">Volver</button>
        <button class="btn ${peligro ? 'btn-peligro' : 'btn-principal'}" data-accion="confirmar-si" autofocus>${esc(textoSi)}</button>
      </div>`);
    alCerrarModal = resolve;
  });
}

/* =========================================================
   BIENVENIDA, ENTRADA Y SESIÓN
   ========================================================= */
function bienvenida() {
  return new Promise((resolve) => {
    const capa = $('#bienvenida');
    // la bienvenida se muestra una sola vez por sesión del navegador; al recargar o volver, la app aparece de inmediato
    let vista = false;
    try { vista = sessionStorage.getItem('bienvenida') === '1'; sessionStorage.setItem('bienvenida', '1'); } catch { /* sin almacenamiento */ }
    if (vista || !capa) { capa?.remove(); return resolve(); }
    $$('[data-split]', capa).forEach((el, n) => {
      el.classList.add('split', 'animar');
      el.style.setProperty('--base', n === 0 ? '0ms' : '650ms');
      el.innerHTML = letras(el.textContent);
    });
    let listo = false;
    const salir = () => {
      if (listo) return;
      listo = true;
      capa.classList.add('sale');
      setTimeout(() => { capa.remove(); }, 450);
      resolve();
    };
    capa.addEventListener('click', salir);
    setTimeout(salir, reducido() ? 300 : 3000);
  });
}

async function iniciar() {
  let info = { necesitaDueno: false, turno: S.turno };
  try { info = await api('GET', '/api/inicio'); } catch { /* se intentará al entrar */ }
  S.turno = info.turno || S.turno;
  if (info.necesitaDueno) { S.sesion = null; guardado.quitar('sesion'); return pantallaEntrada('configurar'); }
  if (S.sesion && S.sesion.expira_en > Date.now()) {
    try {
      const r = await api('GET', '/api/yo');
      S.sesion.usuario = r.usuario;
      S.sesion.expira_en = r.expira_en;
      guardado.set('sesion', S.sesion);
      return montarApp();
    } catch { /* sesión inválida: volver a entrar */ }
  }
  S.sesion = null;
  guardado.quitar('sesion');
  pantallaEntrada('entrar');
}

let modoEntrada = { modo: 'entrar', nombre: '' };
// dentro de la app Android (WebView) existe el puente window.ElAmiguitoApp
let instalable = null; // aviso de Chrome de que ya se puede instalar (solo con HTTPS)
const instalada = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches && !document.fullscreenElement || navigator.standalone === true;
const esIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const puedeInstalar = () => window.isSecureContext && !enApp() && !instalada();
// en la cabecera solo se ofrece cuando de verdad se puede con un toque o, en iPhone, con la guía
const ofreceInstalar = () => puedeInstalar() && (!!instalable || esIos());
function actualizarInstalar() {
  const b = $('.btn-instalar');
  if (b) b.hidden = !ofreceInstalar();
}
function ayudaInstalar() {
  const pasos = esIos()
    ? ['Abre esta página en <b>Safari</b>.', 'Toca <b>Compartir</b>: el cuadrado con una flecha hacia arriba.', 'Baja y elige <b>Agregar a inicio</b>, y luego <b>Agregar</b>.', 'Ábrela desde su ícono. Si pide acceso, el dueño debe aprobarla una vez más: el iPhone la trata como otro equipo.']
    : /Android/i.test(navigator.userAgent)
      ? ['Abre esta página en <b>Chrome</b>.', 'Toca el menú <b>⋮</b>, arriba a la derecha.', 'Elige <b>Instalar app</b> o <b>Agregar a pantalla principal</b>.', 'Confirma y ábrela desde su ícono.']
      : ['Abre esta página en <b>Chrome</b> o <b>Edge</b>.', 'Toca el ícono de instalar, a la derecha de la dirección, o el menú <b>⋮</b>.', 'Elige <b>Instalar El Amiguito</b>.'];
  abrirModal(`<div class="modal-cab"><h2>Instalar la app</h2><button class="cerrar" data-accion="cerrar-modal" aria-label="Cerrar">×</button></div>
    <div class="modal-cuerpo"><ol class="pasos-mp">${pasos.map((p) => `<li>${p}</li>`).join('')}</ol>${esIos() ? '' : '<p class="subtitulo">Si no aparece la opción, puede que ya esté instalada: búscala entre tus apps.</p>'}</div>
    <div class="modal-pie"><button class="btn btn-principal" data-accion="cerrar-modal">Entendido</button></div>`);
}
const enApp = () => typeof window.ElAmiguitoApp === 'object' && window.ElAmiguitoApp !== null;

function pantallaEntrada(modo, mensaje = '', nombre = '') {
  modoEntrada = { modo, nombre };
  document.body.classList.remove('con-nav');
  const t = {
    configurar: { h: 'Bienvenido', p: 'Primero crea la cuenta del dueño. Después podrás registrar a tu personal.', boton: 'Crear cuenta del dueño' },
    entrar: { h: 'Inicia tu turno', p: `Escribe tu nombre y tu contraseña. La sesión queda abierta hasta las ${S.turno.fin}.`, boton: 'Entrar' },
    primera: { h: `Hola, ${nombre.split(' ')[0]}`, p: 'Es tu primera vez. Escribe el código que te dio el dueño e inventa una contraseña.', boton: 'Activar y entrar' },
    registrar: { h: 'Registrarme', p: 'Escribe tu nombre, el código que te dio el dueño e inventa una contraseña.', boton: 'Entrar' },
  }[modo];
  const pestañas = modo === 'entrar' || modo === 'registrar';
  const conNombre = modo !== 'primera';
  const conCodigo = modo === 'primera' || modo === 'registrar';
  $('#app').innerHTML = `
    <div class="entrada-pantalla">
      <div class="entrada-caja">
        <img class="entrada-logo" src="img/logo.webp" alt="Restaurante El Amiguito" width="1000" height="489">
        <form id="form-entrada" class="placa entrada-form" autocomplete="on" novalidate>
          ${pestañas ? `<div class="pestanas-entrada" role="tablist" aria-label="Tipo de entrada">
            <button type="button" role="tab" aria-selected="${modo === 'entrar'}" data-accion="modo-entrada" data-modo="entrar">Ya estoy registrado</button>
            <button type="button" role="tab" aria-selected="${modo === 'registrar'}" data-accion="modo-entrada" data-modo="registrar">Registrarme</button>
          </div>` : ''}
          <h1 class="split animar">${letras(t.h)}</h1>
          <p>${esc(t.p)}</p>
          ${mensaje ? `<div class="mensaje ${modo === 'primera' ? 'info' : 'error'}" role="alert">${esc(mensaje)}</div>` : ''}
          ${conNombre ? `<label class="campo">Tu nombre
            <input name="nombre" autocomplete="name" required maxlength="80" placeholder="Ej.: Rosa" value="${esc(nombre)}" autofocus></label>` : `<input type="hidden" name="nombre" value="${esc(nombre)}">`}
          ${conCodigo ? `<label class="campo">Código de activación
            <input name="codigo" class="entrada-codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required placeholder="000 000" ${modo === 'primera' ? 'autofocus' : ''}>
            ${modo === 'registrar' ? '<small class="campo-ayuda">Te lo da el dueño cuando te agrega en Personal.</small>' : ''}</label>` : ''}
          <label class="campo">${modo === 'entrar' ? 'Contraseña' : 'Nueva contraseña'}
            <span class="clave-campo"><input name="clave" type="${modo === 'entrar' ? 'password' : 'text'}" required autocapitalize="none" spellcheck="false" autocomplete="${modo === 'entrar' ? 'current-password' : 'new-password'}"><button type="button" class="btn-texto" data-accion="ver-clave">${modo === 'entrar' ? 'Ver' : 'Ocultar'}</button></span>
            ${modo !== 'entrar' ? `<small class="campo-ayuda">${modo === 'configurar' ? 'Mínimo 6 letras o números.' : 'Mínimo 4 letras o números. Evita 1234 o 0000.'}</small>` : ''}</label>
          <button class="btn btn-principal btn-ancho" type="submit">${t.boton}</button>
          ${modo === 'primera' ? '<button class="btn-texto" type="button" data-accion="volver-entrada">No soy yo</button>' : ''}
        </form>
        ${enApp() ? '<button class="btn-texto entrada-extra" type="button" data-accion="cambiar-servidor">Conectar con otro servidor</button>'
          : puedeInstalar() ? `<button class="btn btn-sec entrada-extra" type="button" data-accion="instalar-app">${icono('instalar')}Instalar en este equipo</button>`
          : (/Android/i.test(navigator.userAgent) && !window.isSecureContext && modo !== 'configurar' ? '<a class="btn-texto entrada-extra" href="el-amiguito.apk" download>Instalar la app para Android</a>' : '')}
      </div>
    </div>`;
  setTimeout(() => $('#form-entrada [autofocus]')?.focus(), 80);
}

async function enviarEntrada(f) {
  const fd = new FormData(f);
  const boton = f.querySelector('[type=submit]');
  const cuerpo = { nombre: fd.get('nombre'), clave: fd.get('clave') };
  f.clave.type = 'password'; // así el navegador ofrece guardarla
  if (modoEntrada.modo === 'primera' || modoEntrada.modo === 'registrar') cuerpo.codigo = fd.get('codigo');
  if (modoEntrada.modo === 'registrar') cuerpo.registrar = true;
  boton.disabled = true;
  try {
    const url = modoEntrada.modo === 'configurar' ? '/api/configurar' : '/api/entrar';
    const r = await api('POST', url, cuerpo);
    S.sesion = r;
    guardado.set('sesion', r);
    guardado.quitar('silencio');
    montarApp();
  } catch (e) {
    boton.disabled = false;
    if (e.datos?.yaRegistrado) return pantallaEntrada('entrar', e.message, cuerpo.nombre);
    if (e.datos?.primeraVez && modoEntrada.modo !== 'registrar') return pantallaEntrada('primera', modoEntrada.modo === 'primera' ? e.message : '', e.datos.nombre);
    pantallaEntrada(modoEntrada.modo, e.message, cuerpo.nombre || modoEntrada.nombre);
    const c = $('#form-entrada [name=codigo]');
    if (c && cuerpo.codigo) c.value = cuerpo.codigo; // no hay que escribirlo otra vez
  }
}

let relojSesion;
function terminarSesion(mensaje) {
  if (!S.sesion) return;
  S.sesion = null;
  guardado.quitar('sesion');
  S.eventos?.close();
  S.eventos = null;
  clearTimeout(relojSesion);
  cerrarModal();
  S.datos = null; S.mesaSel = null; S.odos.clear();
  pantallaEntrada('entrar', mensaje);
}

function montarApp() {
  const permitidas = vistasPermitidas();
  const deHash = location.hash.slice(1);
  S.vista = permitidas.includes(deHash) ? deHash : (esDueno() ? 'panel' : permitidas[0]);
  history.replaceState(null, '', `#${S.vista}`);
  S.animarTitulo = true;
  document.body.classList.toggle('con-nav', esDueno());
  const u = yo();
  $('#app').innerHTML = `
    <header class="cabecera">
      <img class="cabecera-logo" src="img/logo-cabecera.webp" alt="Restaurante El Amiguito" width="420" height="205">
      ${esDueno() ? `<nav class="nav" aria-label="Secciones">
        ${GRUPOS_DUENO.map((g) => `<button data-grupo="${g.id}">${icono(g.icono)}<span>${g.nombre}</span></button>`).join('')}
      </nav>` : `<div class="seccion-unica">${icono(u.cargo)}${esc(CARGOS[u.cargo])}</div>`}
      <div class="usuario">
        <span class="conexion" id="conexion" role="status" title="Conectando"></span>
        <div class="usuario-datos"><b>${esc(u.nombre)}</b><small>${esc(CARGOS[u.cargo])} · hasta las ${hora(S.sesion.expira_en)}</small></div>
        ${botonSilencio()}
        <button class="btn-pantalla btn-instalar" data-accion="instalar-app" title="Instalar la app" aria-label="Instalar la app" ${ofreceInstalar() ? '' : 'hidden'}>${icono('instalar')}</button>
        ${document.fullscreenEnabled && !enApp() ? `<button class="btn-pantalla" data-accion="pantalla-completa" title="Pantalla completa" aria-label="Pantalla completa">${icono(document.fullscreenElement ? 'pantallaSalir' : 'pantalla')}</button>` : ''}
        <button class="btn-salir" data-accion="salir" title="Cerrar sesión">${icono('salir')}<span>Salir</span></button>
      </div>
    </header>
    ${vistasPermitidas().length > 1 ? '<nav class="subnav" id="subnav" aria-label="Secciones del apartado"></nav>' : ''}
    <main id="vista" class="vista"><div class="vacio"><b>Cargando…</b></div></main>`;
  marcarNav();
  clearTimeout(relojSesion);
  relojSesion = setTimeout(() => terminarSesion('Tu turno terminó. Vuelve a entrar.'), Math.min(2 ** 31 - 1, S.sesion.expira_en - Date.now()));
  conectar();
}
function marcarNav() {
  const g = esDueno() ? grupoDe(S.vista) : { id: yo().cargo, vistas: vistasPermitidas() };
  $$('.nav [data-grupo]').forEach((b) => { if (b.dataset.grupo === g?.id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  const sub = $('#subnav');
  if (!sub) return;
  S.ultimaDe[g.id] = S.vista;
  sub.hidden = g.vistas.length < 2;
  sub.innerHTML = g.vistas.map((v) => `<button data-vista="${v}" ${v === S.vista ? 'aria-current="page"' : ''}>${NOMBRE_VISTA[v]}</button>`).join('');
  sub.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}
function cambiarVista(v) {
  if (!vistasPermitidas().includes(v) || v === S.vista) return;
  S.vista = v;
  S.animarTitulo = true;
  S.hojaAbierta = false;
  history.replaceState(null, '', `#${v}`);
  marcarNav();
  window.scrollTo({ top: 0 });
  render();
  refrescar();
}

/* ---------- utilidades de datos ---------- */
const platoPorId = (id) => S.datos?.platos.find((p) => p.id === id);
const mesaPorId = (id) => S.datos?.mesas.find((m) => m.id === id);
const choques = (plato, excs) => {
  if (!plato) return [];
  const out = new Set();
  for (const e of excs) for (const a of EXCEPCIONES[e]?.choca || []) if (plato.alergenos.includes(a)) out.add(a);
  return [...out];
};
const etiquetasExc = (excs) => excs.map((e) => {
  const x = EXCEPCIONES[e];
  return x ? `<span class="etq ${x.alergia ? 'etq-alergia' : 'etq-aviso'}">${esc(x.t)}</span>` : '';
}).join('');

function borrador(mesaId) { return (S.borradores[mesaId] ||= { items: [], nota: '' }); }
function guardarBorradores() {
  for (const k of Object.keys(S.borradores)) { const b = S.borradores[k]; if (!b.items.length && !b.nota) delete S.borradores[k]; }
  guardado.set('borradores', S.borradores);
}
const totalBorrador = (b) => b.items.reduce((s, it) => s + (platoPorId(it.plato_id)?.precio || 0) * it.cantidad, 0);
const cantBorrador = (b) => b.items.reduce((s, it) => s + it.cantidad, 0);

/* ---------- render principal ---------- */
function render() {
  const vista = $('#vista');
  if (!S.datos || !vista || !S.sesion) return;
  const activo = document.activeElement;
  const foco = activo?.id && vista.contains(activo) ? { id: activo.id, ini: activo.selectionStart, fin: activo.selectionEnd } : null;
  const conservar = {};
  $$('[data-conservar]', vista).forEach((el) => { if (el.id) conservar[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
  const scrolls = {};
  $$('[data-scroll]', vista).forEach((el) => { scrolls[el.dataset.scroll] = el.scrollLeft; });

  const entrada = S.animarTitulo && !reducido();
  const fns = { panel: vistaPanel, historial: vistaHistorial, cobros: vistaCobros, rendimiento: vistaRendimiento, propinas: vistaPropinas, pagos: vistaPagos, personal: vistaPersonal, carta: vistaCarta, mesas: vistaMesasAdmin, seguridad: vistaSeguridad, mozo: vistaMozo, cocina: vistaCocina, caja: vistaCaja, reservas: vistaReservas };
  vista.innerHTML = (fns[S.vista] || vistaMozo)();
  S.animarTitulo = false;
  if (entrada) {
    vista.classList.remove('entrando');
    void vista.offsetWidth;
    vista.classList.add('entrando');
    clearTimeout(render.t);
    render.t = setTimeout(() => vista.classList.remove('entrando'), 2800);
  }
  if (S.cambioCat) {
    S.cambioCat = false;
    const g = vista.querySelector('.platos');
    if (g && !reducido()) g.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.32,.72,0,1)' });
  }

  for (const [id, v] of Object.entries(conservar)) {
    const el = document.getElementById(id);
    if (el) { if (el.type === 'checkbox') el.checked = v; else el.value = v; }
  }
  $$('[data-scroll]', vista).forEach((el) => { if (scrolls[el.dataset.scroll] != null) el.scrollLeft = scrolls[el.dataset.scroll]; });
  if (foco) {
    const el = document.getElementById(foco.id);
    if (el) { el.focus({ preventScroll: true }); try { el.setSelectionRange(foco.ini, foco.fin); } catch { /* no aplica */ } }
  }
  animarOdos(vista);
  if (S.modalPlato) pintarModalPlato();
}

/* ---------- piezas comunes del dueño: gráficos, comparaciones y selectores ---------- */
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const mayuscula = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
// montos abreviados para las etiquetas de los gráficos: $845k, $1,2M
function corto(n) {
  const v = Math.round(Number(n) || 0);
  if (v >= 1e6) return `$${(v / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace('.', ',')}M`;
  if (v >= 1e3) return `$${Math.round(v / 1e3)}k`;
  return clp(v);
}
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// variación contra el período anterior, siempre con palabras además del color
function variacion(actual, anterior, contra) {
  if (!anterior) return actual ? `<span class="var var-neutra">Sin ventas ${esc(contra)} para comparar</span>` : '';
  const p = Math.round(((actual - anterior) / anterior) * 100);
  if (p === 0) return `<span class="var var-neutra">Igual que ${esc(contra)}</span>`;
  const sube = p > 0;
  return `<span class="var ${sube ? 'var-sube' : 'var-baja'}"><b>${sube ? '▲' : '▼'} ${Math.abs(p)}%</b> ${sube ? 'más' : 'menos'} que ${esc(contra)}</span>`;
}

// gráfico de barras con líneas guía, monto máximo y tabla para leer los números exactos
function grafico({ id, datos, etiqueta, accionBarra, resaltar, resumen }) {
  const max = Math.max(1, ...datos.map((d) => d.total));
  const pocas = datos.length <= 14;
  const guias = [1, 0.5].map((f) => `<span class="guia" style="--y:${f * 100}%"><small>${corto(max * f)}</small></span>`).join('');
  return `<div class="grafico ${pocas ? '' : 'grafico-denso'}" role="img" aria-label="${esc(resumen)}">
    <div class="grafico-area">${guias}
      <div class="barras">${datos.map((d, i) => {
        const etq = etiqueta(d, i);
        const tag = accionBarra && d.total ? 'button' : 'div';
        const extra = tag === 'button' ? ` type="button" data-accion="${accionBarra}" data-n="${d.n}" aria-label="Ver ${esc(etq.largo)}"` : '';
        return `<${tag} class="barra ${resaltar?.(d) ? 'hoy' : ''} ${d.futuro ? 'futuro' : ''}"${extra} title="${esc(etq.largo)} · ${clp(d.total)}">
          <b>${pocas && d.total ? corto(d.total) : ''}</b><i style="--h:${(d.total / max) * 100}%;--i:${i}"></i><small>${esc(etq.corto)}</small></${tag}>`;
      }).join('')}</div>
    </div>
  </div>`;
}
function tablaDatos(titulo, columnas, filas) {
  return `<details class="tabla-datos"><summary>${esc(titulo)}</summary>
    <div class="tabla-scroll"><table><thead><tr>${columnas.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${filas.map((f) => `<tr>${f.map((c, i) => `<td${i ? ' class="n"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  </details>`;
}
function segmentos(accion, actual, opciones, etiqueta) {
  return `<div class="segmentos" role="group" aria-label="${esc(etiqueta)}">${opciones.map(([v, t]) =>
    `<button type="button" data-accion="${accion}" data-valor="${v}" aria-pressed="${v === actual}">${esc(t)}</button>`).join('')}</div>`;
}
const encabezado = (texto, ayuda) => `<div class="grupo-titulo seccion-titulo"><h2>${esc(texto)}</h2>${ayuda ? `<p>${esc(ayuda)}</p>` : ''}</div>`;
function rankingPlatos(platos, vacio) {
  if (!platos.length) return `<p class="subtitulo">${esc(vacio)}</p>`;
  const max = Math.max(1, ...platos.map((p) => p.monto));
  return `<ol class="ranking ranking-num">${platos.map((p) => `<li><span><b>${p.cantidad}×</b> ${esc(p.nombre)}</span><b>${clp(p.monto)}</b><span class="riel-barra"><i style="--w:${(p.monto / max) * 100}%"></i></span></li>`).join('')}</ol>`;
}
function bloqueMetodos(porMetodo, ventas, propinas = 0, abonos = 0) {
  const total = ventas - abonos;
  const efe = porMetodo.efectivo || 0;
  const tar = porMetodo.tarjeta || 0;
  const pctEfe = total ? Math.round((efe / total) * 100) : 0;
  return `<div class="metodo-barra" role="img" aria-label="Efectivo ${pctEfe}%, tarjeta ${total ? 100 - pctEfe : 0}%"><i style="width:${pctEfe}%;background:var(--verde)"></i><i style="width:${total ? 100 - pctEfe : 0}%;background:var(--ambar-osc)"></i></div>
    <div class="metodos-leyenda">
      <span><i style="background:var(--verde)"></i>Efectivo <b>${clp(efe)}</b> <small>${pctEfe}%</small></span>
      <span><i style="background:var(--ambar-osc)"></i>Tarjeta <b>${clp(tar)}</b> <small>${total ? 100 - pctEfe : 0}%</small></span>
    </div>
    ${abonos ? `<p class="nota-propina">Otros <b>${clp(abonos)}</b> ya estaban pagados con abonos de reservas.</p>` : ''}
    ${propinas ? `<p class="nota-propina">Además, <b>${clp(propinas)}</b> en propinas para los mozos (no cuentan como ingreso).</p>` : ''}`;
}

/* =========================================================
   DUEÑO · HOY
   ========================================================= */
function vistaPanel() {
  const r = S.ingresos;
  const cab = `<div class="barra-vista"><div>${titulo('Hoy')}<div class="subtitulo">${mayuscula(new Date(ahora()).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' }))} · se actualiza solo con cada cobro</div></div></div>`;
  if (!r) return cab + '<div class="vacio"><b>Cargando…</b></div>';
  const diaSemana = new Date(r.semanaPasada.dia).toLocaleDateString('es-CL', { weekday: 'long' });

  const [hi] = S.turno.inicio.split(':').map(Number);
  const [hf] = S.turno.fin.split(':').map(Number);
  let desde = hi; let hasta = hf;
  r.porHora.forEach((v, h) => { if (v) { desde = Math.min(desde, h); hasta = Math.max(hasta, h); } });
  const horas = [];
  for (let h = desde; h <= hasta; h++) horas.push({ n: h, total: r.porHora[h] });
  const horaActual = new Date(ahora()).getHours();
  const mejorHora = horas.reduce((a, b) => (b.total > a.total ? b : a), { total: 0 });

  return `<div class="dueno">${cab}
    <div class="tarjetas">
      <div class="tarjeta placa grande"><small>Cobrado hoy</small><strong>${odo('ing-total', r.total, true)}</strong>
        <span>${plural(r.cuentas, 'cuenta cobrada', 'cuentas cobradas')}</span>
        ${variacion(r.total, r.semanaPasada.total, `el ${diaSemana} pasado a esta hora`)}</div>
      <div class="tarjeta placa"><small>Ticket promedio</small><strong>${odo('ing-prom', r.promedio, true)}</strong><span>lo que gasta cada mesa</span></div>
      <div class="tarjeta placa"><small>Por cobrar ahora</small><strong>${odo('ing-curso', r.enCurso.total, true)}</strong><span>${plural(r.enCurso.mesas, 'mesa abierta', 'mesas abiertas')}</span></div>
    </div>

    ${encabezado('Cómo va el día', 'Cuándo se vende más y qué pasa en el salón ahora mismo.')}
    <div class="rejilla-2">
      <section class="panel placa"><h3>Ventas por hora</h3>
        <p class="panel-ayuda">${mejorHora.total ? `La hora más fuerte fue <b>${mejorHora.n}:00</b> con ${clp(mejorHora.total)}.` : 'Todavía no hay cobros hoy.'}</p>
        ${grafico({ datos: horas, etiqueta: (d) => ({ corto: `${d.n}h`, largo: `${d.n}:00 a ${d.n + 1}:00` }), resaltar: (d) => d.n === horaActual,
          resumen: `Ventas por hora de hoy. Máximo ${corto(mejorHora.total)} a las ${mejorHora.n}:00.` })}
        <p class="nota-grafico"><i class="punto-hoy"></i> En rojo, la hora actual.</p>
      </section>
      <section class="panel placa"><h3>Mesas en este momento</h3>
        <p class="panel-ayuda">Monto de lo pedido en cada mesa que aún no paga.</p>
        <div class="mini-mesas">${S.datos.mesas.map((m) => { const e = estadoMesa(m); return `<div class="mini-mesa ${e.clase}" ${e.attrs}><b>${m.numero}</b><small>${m.cuenta_id ? clp(m.total) : 'Libre'}</small></div>`; }).join('')}</div>
        ${LEYENDA}
      </section>
    </div>

    ${encabezado('Detalle de hoy', 'Lo que más se vendió, cómo pagaron y cada cobro.')}
    <div class="rejilla-2">
      <section class="panel placa"><h3>Platos más vendidos</h3>${rankingPlatos(r.platosTop, 'Aún no hay ventas cobradas hoy.')}</section>
      <section class="panel placa"><h3>Cómo pagaron</h3>${bloqueMetodos(r.porMetodo, r.total, r.propinas, r.abonos)}
        <h3 class="h3-sec">Últimos cobros</h3>
        ${r.pagadas.length ? `<ul class="lista-cobros">${r.pagadas.slice(0, 6).map(filaCobro).join('')}</ul><a class="btn btn-sec btn-ancho" href="#cobros">Ver todos los cobros</a>` : '<p class="subtitulo">Todavía no se cobra ninguna mesa hoy.</p>'}
      </section>
    </div>
    <p class="pie-dueno">¿Quieres ver meses o años anteriores? Entra a <a href="#historial">Ingresos</a>. ¿Cómo trabaja cada uno? Mira <a href="#rendimiento">Rendimiento</a>.</p>
  </div>`;
}

/* =========================================================
   DUEÑO · INGRESOS (mes y año, guardado para siempre)
   ========================================================= */
function vistaHistorial() {
  const h = S.hist;
  const r = S.historial;
  const esMes = h.tipo === 'mes';
  const nombre = esMes ? `${mayuscula(MESES[h.mes - 1])} ${h.anio}` : String(h.anio);
  const hoy = new Date(ahora());
  const enElFuturo = esMes ? (h.anio > hoy.getFullYear() || (h.anio === hoy.getFullYear() && h.mes >= hoy.getMonth() + 1)) : h.anio >= hoy.getFullYear();
  const primerAnio = r?.primerAnio ?? hoy.getFullYear();
  const enElPasado = esMes ? (h.anio < primerAnio || (h.anio === primerAnio && h.mes <= 1)) : h.anio <= primerAnio;
  const cab = `<div class="barra-vista"><div>${titulo('Ingresos')}<div class="subtitulo">Todo lo cobrado queda guardado. Elige un mes o un año para verlo y compararlo.</div></div>
    <div class="controles-periodo">
      ${segmentos('hist-tipo', h.tipo, [['mes', 'Por mes'], ['anio', 'Por año']], 'Ver por')}
      <div class="navegar-periodo">
        <button class="btn btn-sec" type="button" data-accion="hist-mover" data-paso="-1" aria-label="${esMes ? 'Mes' : 'Año'} anterior" ${enElPasado ? 'disabled' : ''}>‹</button>
        <b>${esc(nombre)}</b>
        <button class="btn btn-sec" type="button" data-accion="hist-mover" data-paso="1" aria-label="${esMes ? 'Mes' : 'Año'} siguiente" ${enElFuturo ? 'disabled' : ''}>›</button>
      </div>
    </div></div>`;
  const listo = r && r.tipo === h.tipo && r.anio === h.anio && (!esMes || r.mes === h.mes);
  if (!listo) return `<div class="dueno">${cab}<div class="vacio"><b>Cargando ${esc(nombre)}…</b></div></div>`;

  const unidad = esMes ? 'día' : 'mes';
  const contra = esMes ? (r.anterior.parcial ? 'el mes anterior a esta fecha' : 'el mes anterior') : (r.anterior.parcial ? 'el año anterior a esta fecha' : 'el año anterior');
  const etiqueta = esMes
    ? (d) => ({ corto: String(d.n), largo: new Date(d.desde).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' }) })
    : (d) => ({ corto: MESES_CORTOS[d.n - 1], largo: `${mayuscula(MESES[d.n - 1])} ${r.anio}` });
  const esHoy = (d) => (esMes ? new Date(d.desde).toDateString() === hoy.toDateString() : r.enCurso && d.n === hoy.getMonth() + 1);
  const mejor = r.mejor ? etiqueta(r.mejor).largo : null;
  const filas = r.serie.filter((d) => !d.futuro).map((d) => [esc(mayuscula(etiqueta(d).largo)), d.cuentas, d.cuentas ? clp(Math.round(d.total / d.cuentas)) : '—', clp(d.total)]);

  return `<div class="dueno">${cab}
    <div class="tarjetas">
      <div class="tarjeta placa grande"><small>Total ${esMes ? 'del mes' : 'del año'}${r.enCurso ? ' hasta hoy' : ''}</small><strong>${odo(`hist-total-${h.tipo}`, r.total, true)}</strong>
        <span>${plural(r.cuentas, 'cuenta cobrada', 'cuentas cobradas')}</span>
        ${variacion(r.total, r.anterior.total, contra)}</div>
      <div class="tarjeta placa"><small>Promedio por ${unidad}</small><strong>${odo(`hist-unidad-${h.tipo}`, r.promedioPorUnidad, true)}</strong><span>${r.enCurso ? `contando hasta hoy` : `en ${esMes ? 'los días del mes' : 'los 12 meses'}`}</span></div>
      <div class="tarjeta placa"><small>Ticket promedio</small><strong>${odo(`hist-ticket-${h.tipo}`, r.promedio, true)}</strong><span>lo que gasta cada mesa</span></div>
      <div class="tarjeta placa"><small>Mejor ${unidad}</small><strong class="texto-tarjeta">${mejor ? esc(mayuscula(mejor)) : '—'}</strong><span>${r.mejor ? clp(r.mejor.total) : 'Sin ventas todavía'}</span></div>
    </div>

    <section class="panel placa">
      <h3>Ventas por ${unidad}</h3>
      <p class="panel-ayuda">${esMes ? 'Cada barra es un día del mes.' : 'Cada barra es un mes. <b>Toca un mes</b> para ver sus días.'}${r.anterior.completo ? ` ${esMes ? 'El mes' : 'El año'} anterior completo sumó ${clp(r.anterior.completo)}.` : ''}</p>
      ${grafico({ datos: r.serie, etiqueta, resaltar: esHoy, accionBarra: esMes ? null : 'hist-abrir-mes',
        resumen: `Ventas por ${unidad} de ${r.nombre}. Total ${clp(r.total)}.${mejor ? ` Mejor ${unidad}: ${mejor}.` : ''}` })}
      <p class="nota-grafico"><i class="punto-hoy"></i> En rojo, ${esMes ? 'hoy' : 'el mes actual'}.</p>
      ${tablaDatos(`Ver los números de cada ${unidad}`, [mayuscula(unidad), 'Cuentas', 'Ticket', 'Total'], filas)}
    </section>

    <div class="rejilla-2">
      <section class="panel placa"><h3>Cómo pagaron</h3>${bloqueMetodos(r.porMetodo, r.total, r.propinas, r.abonos)}</section>
      <section class="panel placa"><h3>Platos más vendidos ${esMes ? 'del mes' : 'del año'}</h3>${rankingPlatos(r.platosTop, `No hay ventas en ${r.nombre}.`)}</section>
    </div>
    <div class="acciones-pie">
      <button class="btn btn-sec" type="button" data-accion="hist-csv" ${r.cuentas ? '' : 'disabled'}>Descargar ${esc(nombre)} en Excel (CSV)</button>
      <span class="subtitulo">Los datos se guardan en el sistema y en los respaldos diarios.</span>
    </div>
  </div>`;
}

function descargarHistorialCsv() {
  const r = S.historial;
  if (!r) return;
  const esMes = r.tipo === 'mes';
  const lineas = [[esMes ? 'Día' : 'Mes', 'Cuentas cobradas', 'Total (CLP)']];
  for (const d of r.serie) {
    if (d.futuro) continue;
    const f = esMes ? new Date(d.desde).toLocaleDateString('es-CL') : `${mayuscula(MESES[d.n - 1])} ${r.anio}`;
    lineas.push([f, d.cuentas, d.total]);
  }
  lineas.push(['Total', r.cuentas, r.total]);
  const csv = '﻿' + lineas.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `ingresos-${esMes ? `${r.anio}-${String(r.mes).padStart(2, '0')}` : r.anio}.csv`;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

/* =========================================================
   DUEÑO · RENDIMIENTO DEL EQUIPO
   ========================================================= */
const PERIODOS = { hoy: 'hoy', semana: 'esta semana', mes: 'este mes' };
const MEDALLAS = ['1.º', '2.º', '3.º'];
function tablaEquipo({ titulo: tit, ayuda, lista, columnas, vacio }) {
  if (!lista.length) return `<section class="panel placa equipo"><h3>${esc(tit)}</h3><p class="subtitulo">${esc(vacio)}</p></section>`;
  // el mejor valor de cada columna se marca con texto, no solo con color
  const mejores = columnas.map((c) => {
    const vals = lista.map((x) => c.valor(x)).filter((v) => v != null);
    if (!vals.length || lista.length < 2) return null;
    return c.menorEsMejor ? Math.min(...vals) : Math.max(...vals);
  });
  const lider = lista.find((x) => x.activo); // el destacado es alguien que sigue en el equipo
  return `<section class="panel placa equipo">
    <div class="equipo-cab"><h3>${esc(tit)}</h3><p class="panel-ayuda">${esc(ayuda)}</p></div>
    ${lider && lista.length > 1 ? `<div class="lider"><span class="lider-medalla" aria-hidden="true">${icono('rendimiento')}</span><div><small>Mejor ${esc(PERIODOS[S.rendPeriodo])}</small><b>${esc(lider.nombre)}</b></div><strong>${lider.puntaje}<em> / 100</em></strong></div>` : ''}
    <div class="tabla-scroll"><table class="comparar">
      <thead><tr><th>Puesto</th><th>Trabajador</th><th>Puntaje</th>${columnas.map((c) => `<th>${esc(c.titulo)}</th>`).join('')}</tr></thead>
      <tbody>${lista.map((x) => `<tr class="${x.puesto === 1 && lista.length > 1 ? 'primero' : ''}">
        <td class="puesto">${MEDALLAS[x.puesto - 1] || `${x.puesto}.º`}</td>
        <td class="quien">${esc(x.nombre)}${x.activo ? '' : ' <small>(ya no trabaja)</small>'}</td>
        <td class="puntaje"><span class="puntaje-barra" aria-hidden="true"><i style="--w:${x.puntaje}%"></i></span><b>${x.puntaje}</b></td>
        ${columnas.map((c, k) => {
          const v = c.valor(x);
          const mejor = v != null && mejores[k] != null && v === mejores[k];
          return `<td class="n ${mejor ? 'mejor' : ''}">${v == null ? '<span class="sin-dato">Sin datos</span>' : c.formato(v)}${mejor ? '<small class="mejor-etq">mejor</small>' : ''}</td>`;
        }).join('')}
      </tr>`).join('')}</tbody>
    </table></div>
  </section>`;
}
function vistaRendimiento() {
  const r = S.rendimiento;
  const cab = `<div class="barra-vista"><div>${titulo('Rendimiento')}<div class="subtitulo">Compara a cada trabajador con los de su mismo cargo para ver quién rinde mejor.</div></div>
    ${segmentos('rend-periodo', S.rendPeriodo, [['hoy', 'Hoy'], ['semana', 'Esta semana'], ['mes', 'Este mes']], 'Período')}</div>`;
  if (!r || r.periodo !== S.rendPeriodo) return `<div class="dueno">${cab}<div class="vacio"><b>Cargando…</b></div></div>`;
  const pct = (v) => `${v}%`;
  const minutos = (v) => `${String(v).replace('.', ',')} min`;
  return `<div class="dueno">${cab}
    <details class="placa explica">
      <summary>¿Cómo se calcula el puntaje?</summary>
      <ul>
        <li><b>Mozos:</b> mitad por lo que vendió en cuentas ya cobradas (comparado con el que más vendió) y mitad por puntualidad: qué parte de los platos llevó a la mesa en ${minutos(r.meta.mozo)} o menos.</li>
        <li><b>Cocina:</b> mitad por los platos que preparó (comparado con el que más preparó) y mitad por puntualidad: qué parte de los boletos salió en ${minutos(r.meta.cocina)} o menos.</li>
        <li><b>Caja:</b> según las cuentas que cobró, comparado con quien más cobró.</li>
        <li>El puntaje va de 0 a 100. Solo se compara a personas del mismo cargo. Las metas de tiempo se cambian en <a href="#personal">Personal</a>.</li>
      </ul>
    </details>
    ${tablaEquipo({ titulo: 'Mozos', ayuda: 'Ventas, mesas atendidas y rapidez para llevar el plato listo a la mesa.', lista: r.mozos, vacio: `Ningún mozo tomó pedidos ${PERIODOS[r.periodo]}.`,
      columnas: [
        { titulo: 'Vendió', valor: (x) => x.ventas, formato: clp },
        { titulo: 'Propinas', valor: (x) => x.propinas, formato: clp },
        { titulo: 'Mesas', valor: (x) => x.mesas, formato: String },
        { titulo: 'Ticket promedio', valor: (x) => x.ticket || null, formato: clp },
        { titulo: 'Tarda en llevar', valor: (x) => x.espera, formato: minutos, menorEsMejor: true },
        { titulo: 'A tiempo', valor: (x) => x.puntualidad, formato: pct },
      ] })}
    ${tablaEquipo({ titulo: 'Cocina', ayuda: 'Boletos y platos preparados, y cuánto tarda cada boleto desde que llega hasta que sale.', lista: r.cocina, vacio: `Nadie de cocina despachó boletos ${PERIODOS[r.periodo]}.`,
      columnas: [
        { titulo: 'Platos', valor: (x) => x.platos, formato: String },
        { titulo: 'Boletos', valor: (x) => x.boletos, formato: String },
        { titulo: 'Tarda por boleto', valor: (x) => x.prep, formato: minutos, menorEsMejor: true },
        { titulo: 'A tiempo', valor: (x) => x.puntualidad, formato: pct },
      ] })}
    ${tablaEquipo({ titulo: 'Caja', ayuda: 'Cuentas cobradas y monto total.', lista: r.caja, vacio: `No se cobró ninguna cuenta ${PERIODOS[r.periodo]}.`,
      columnas: [
        { titulo: 'Cobros', valor: (x) => x.cobros, formato: String },
        { titulo: 'Monto', valor: (x) => x.monto, formato: clp },
        { titulo: 'Efectivo', valor: (x) => x.efectivo, formato: String },
        { titulo: 'Tarjeta', valor: (x) => x.tarjeta, formato: String },
      ] })}
  </div>`;
}

/* =========================================================
   DUEÑO · SEGURIDAD
   ========================================================= */
function fechaRespaldo(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });
}
function vistaDispositivos() {
  const d = S.disp;
  const fecha = (ms) => ms ? new Date(ms).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
  return `<section class="panel placa">
    <h3>Dispositivos autorizados</h3>
    <p class="subtitulo" style="margin-top:0">Solo estos dispositivos pueden abrir el sistema. Uno nuevo muestra un código de 6 letras: escríbelo aquí para aprobarlo.${d.pendientes ? ` <b>${d.pendientes} esperando aprobación.</b>` : ''}</p>
    <form id="form-dispositivo" class="form-dispositivo" autocomplete="off">
      <label class="campo">Código que muestra el dispositivo<input name="codigo" class="entrada-codigo" maxlength="7" placeholder="ABC-123" required autocapitalize="characters" spellcheck="false"></label>
      <label class="campo">Nombre<input name="nombre" maxlength="60" placeholder="Ej.: Tablet cocina" required></label>
      <button class="btn btn-principal" type="submit">Aprobar</button>
    </form>
    <ul class="lista-dispositivos">
      ${d.lista.map((x) => `<li>
        <div><b>${esc(x.nombre)}</b>${x.actual ? ' <span class="etq etq-aviso">Este dispositivo</span>' : ''}
          <small>${esc(x.equipo)} · aprobado ${fecha(x.aprobado_en)} · último uso ${fecha(x.ultimo_uso)}</small></div>
        ${x.actual ? '' : `<button class="btn btn-peligro" data-accion="quitar-dispositivo" data-id="${x.id}" data-nombre="${esc(x.nombre)}">Quitar</button>`}
      </li>`).join('')}
    </ul>
  </section>`;
}

function vistaSeguridad() {
  const g = S.seguridad;
  const activas = g ? g.sesiones.reduce((n, x) => n + x.n, 0) : 0;
  return `<div class="dueno">
    <div class="barra-vista"><div>${titulo('Seguridad')}<div class="subtitulo">Tu contraseña, las sesiones abiertas y cómo se protegen los datos del personal.</div></div></div>
    <div class="rejilla-2">
      <section class="panel placa">
        <h3>Mi contraseña</h3>
        <p class="subtitulo" style="margin-top:0">Al cambiarla se cierran tus otras sesiones abiertas.</p>
        <form id="form-mi-clave" class="form-col" autocomplete="off">
          <label class="campo">Contraseña actual<input type="password" name="actual" required autocomplete="current-password"></label>
          <label class="campo">Nueva contraseña<span class="clave-campo"><input type="text" name="clave" required minlength="6" autocomplete="new-password" autocapitalize="none" spellcheck="false"><button type="button" class="btn-texto" data-accion="ver-clave">Ocultar</button></span><small class="campo-ayuda">Mínimo 6 letras o números.</small></label>
          <button class="btn btn-principal" type="submit">Cambiar contraseña</button>
        </form>
      </section>
      <section class="panel placa">
        <h3>Sesiones abiertas</h3>
        ${g ? `<p class="dato-grande">${activas}<small> sesión${activas === 1 ? '' : 'es'} activa${activas === 1 ? '' : 's'}</small></p>
          <ul class="lista-simple">${g.sesiones.map((x) => `<li><span class="cargo cargo-${x.cargo}">${CARGOS[x.cargo]}</span> ${x.n}</li>`).join('') || '<li class="subtitulo">Solo la tuya.</li>'}</ul>
          ${g.sinClave ? `<p class="aviso-suave">${g.sinClave} trabajador${g.sinClave === 1 ? '' : 'es'} aún no activa${g.sinClave === 1 ? '' : 'n'} su cuenta (ver Personal).</p>` : ''}` : '<p class="subtitulo">Cargando…</p>'}
        <p class="subtitulo">Si perdiste una tablet o crees que alguien conoce una contraseña, cierra todas las sesiones: cada persona tendrá que volver a entrar.</p>
        <button class="btn btn-peligro" data-accion="cerrar-sesiones">Cerrar todas las demás sesiones</button>
      </section>
    </div>
    <div class="rejilla-2">
      <section class="panel placa">
        <h3>Conectar tablets y celulares</h3>
        <p class="subtitulo" style="margin-top:0">${g?.nube ? 'Desde cualquier lugar con internet, abre Chrome o Safari y escribe:' : 'Con el mismo WiFi del local, abre Chrome y escribe:'}</p>
        ${g ? (g.red.length ? g.red.map((d) => `<p class="direccion-red">${esc(d)}</p>`).join('') : '<p class="aviso-suave">Esta computadora no está conectada a ninguna red.</p>') : '<p class="subtitulo">Cargando…</p>'}
        ${g?.nube ? `<p class="subtitulo">Luego toca <b>Instalar app</b> (Chrome: menú ⋮ → Instalar app · iPhone: Compartir → Agregar a inicio). El dispositivo mostrará un código: apruébalo abajo, en <b>Dispositivos autorizados</b>.</p>
          ${puedeInstalar() ? '<button class="btn btn-sec" data-accion="instalar-app">Instalar en este equipo</button>' : ''}` : ''}
        <div class="descarga-app"${g?.nube ? ' hidden' : ''}>
          <b>App para Android</b>
          <p>En cada tablet o celular Android, abre en Chrome:</p>
          ${g && g.red.length ? `<p class="direccion-red">${esc(g.red[0])}/el-amiguito.apk</p>` : ''}
          <p class="subtitulo">Descarga el archivo, tócalo y elige <b>Instalar</b> (la primera vez Android pide permitir "instalar apps de esta fuente"). La app encuentra sola este sistema en el WiFi.</p>
          <a class="btn btn-sec" href="el-amiguito.apk" download>Descargar el APK</a>
        </div>
        <p class="subtitulo">En iPhone o iPad: abre la dirección en Safari y elige <b>Compartir → Agregar a inicio</b>.</p>
      </section>
      <section class="panel placa">
        <h3>Respaldos</h3>
        ${g ? (g.respaldo.ultimo
          ? `<p class="dato-grande">${g.respaldo.cantidad}<small> copia${g.respaldo.cantidad === 1 ? '' : 's'} guardada${g.respaldo.cantidad === 1 ? '' : 's'}</small></p>
             <p>Última: <b>${esc(fechaRespaldo(g.respaldo.ultimo))}</b></p>`
          : '<p class="aviso-suave">Todavía no hay respaldos: se crea uno al encender el servidor.</p>') : '<p class="subtitulo">Cargando…</p>'}
        <p class="subtitulo">${g?.nube
          ? 'Se guarda una copia cada día (las últimas 30) en el disco del servidor. Una vez por semana, descarga una copia y guárdala en tu computadora o pendrive.'
          : 'Se guarda una copia cifrada cada día (las últimas 30) en la carpeta <b>datos\\respaldos</b>. Una vez por semana, ejecuta <b>respaldo-a-pendrive.bat</b> en la computadora del local.'}</p>
        <button class="btn btn-sec" data-accion="descargar-respaldo">Descargar respaldo ahora</button>
      </section>
    </div>
    ${S.disp?.activo ? vistaDispositivos() : ''}
    <section class="panel placa">
      <h3>Cómo se protegen los datos</h3>
      <ul class="lista-proteccion">
        <li><b>Nombres cifrados.</b> Los nombres del personal se guardan cifrados (AES-256). Quien copie la base de datos no puede leerlos.</li>
        <li><b>Contraseñas irrecuperables.</b> Se guardan con scrypt: ni el dueño ni el sistema pueden verlas.</li>
        <li><b>Sesiones protegidas.</b> Las sesiones se guardan como huella (hash) y se cierran solas al terminar el turno.</li>
        <li><b>Código de activación.</b> Nadie puede crear la contraseña de un trabajador sin el código que le das tú.</li>
        <li><b>Freno a intentos.</b> Tras 5 contraseñas erradas, ese nombre se bloquea unos minutos.</li>
        ${g?.nube
          ? `<li><b>Llave aparte.</b> La llave de cifrado es una variable secreta del servidor, separada de la base de datos. Guarda una copia en un pendrive: está explicado en NUBE.md.</li>
             <li><b>Solo dispositivos autorizados.</b> Quien abra la dirección desde otro equipo solo ve "Acceso restringido", sin el nombre del restaurante.</li>
             <li><b>Conexión cifrada.</b> Todo viaja por HTTPS y el sistema no aparece en buscadores.</li>`
          : '<li><b>Llave aparte.</b> La llave de cifrado está fuera de la carpeta del proyecto (no se sube a OneDrive). Guarda una copia en un pendrive: está explicado en LEEME.</li>'}
      </ul>
    </section>
  </div>`;
}

/* =========================================================
   DUEÑO · PERSONAL
   ========================================================= */
function vistaPersonal() {
  const lista = S.trabajadores;
  return `<div class="dueno">
    <div class="barra-vista"><div>${titulo('Personal')}<div class="subtitulo">Registra a cada trabajador con su cargo. Recibirá un código de activación para crear su propia contraseña la primera vez que entre.</div></div></div>
    <section class="panel placa">
      <h3>Agregar trabajador</h3>
      <form id="form-trabajador" class="form-linea" autocomplete="off">
        <label class="campo">Nombre<input id="t-nombre" name="nombre" data-conservar required maxlength="80" placeholder="Ej.: Luis"></label>
        <label class="campo corto">Cargo<select id="t-cargo" name="cargo" data-conservar>
          <option value="mozo">Mozo</option><option value="cocina">Cocina</option><option value="caja">Caja</option><option value="dueno">Dueño / administrador</option>
        </select></label>
        <button class="btn btn-principal" type="submit">Agregar</button>
      </form>
    </section>
    <section class="panel placa">
      <h3>Equipo (${lista.length})</h3>
      ${lista.length ? `<div class="filas">${lista.map((t) => `
        <div class="fila">
          <div>
            <div class="fila-nombre">${esc(t.nombre)}${t.id === yo().id ? ' <small class="subtitulo">(tú)</small>' : ''}</div>
            <div class="fila-etqs"><span class="cargo cargo-${t.cargo}">${CARGOS[t.cargo]}</span>
              ${t.conectado ? '<span class="etq"><span class="punto"></span>En turno</span>' : ''}
              ${t.tiene_clave ? '' : '<span class="etq etq-aviso">Aún no crea su contraseña</span>'}</div>
            ${!t.tiene_clave && t.codigo ? `<div class="codigo-activacion"><span>Código de activación</span><b>${esc(t.codigo.replace(/(\d{3})(\d{3})/, '$1 $2'))}</b><small>Dáselo en persona: lo pedirá la primera vez que entre.</small></div>` : ''}
          </div>
          <div></div>
          <div class="fila-acc">
            <button class="btn btn-sec" data-accion="editar-trabajador" data-id="${t.id}">Editar</button>
            ${t.id !== yo().id ? `${t.tiene_clave ? `<button class="btn btn-sec" data-accion="reiniciar-clave" data-id="${t.id}">Reiniciar contraseña</button>` : ''}
            <button class="btn btn-peligro" data-accion="borrar-trabajador" data-id="${t.id}">Eliminar</button>` : ''}
          </div>
        </div>`).join('')}</div>` : '<p class="subtitulo">Aún no hay trabajadores.</p>'}
    </section>
    <section class="panel placa">
      <h3>Tiempos de entrega</h3>
      <p class="subtitulo" style="margin-top:0">Cuánto debería tardar cada parte. Los boletos de cocina y los platos listos se marcan en rojo al pasarse, y las mesas cambian de amarillo a rojo según la suma de ambos.</p>
      <form id="form-tiempos" class="form-linea">
        <label class="campo corto">Cocina (min)<input type="number" name="cocina" min="1" max="120" step="1" inputmode="numeric" value="${tiemposMeta().cocina}" required><small class="campo-ayuda">del boleto al plato listo</small></label>
        <label class="campo corto">Mozo (min)<input type="number" name="mozo" min="1" max="60" step="1" inputmode="numeric" value="${tiemposMeta().mozo}" required><small class="campo-ayuda">del plato listo a la mesa</small></label>
        <button class="btn btn-sec" type="submit">Guardar tiempos</button>
      </form>
    </section>
    <div class="rejilla-1">
      <section class="panel placa">
        <h3>Horario del turno</h3>
        <p class="subtitulo" style="margin-top:0">Las sesiones quedan abiertas todo el día y se cierran solas a la hora de cierre.</p>
        <form id="form-turno" class="form-linea">
          <label class="campo corto">Apertura<input type="time" name="inicio" value="${esc(S.turno.inicio)}" required></label>
          <label class="campo corto">Cierre<input type="time" name="fin" value="${esc(S.turno.fin)}" required></label>
          <button class="btn btn-sec" type="submit">Guardar horario</button>
        </form>
      </section>
    </div>
  </div>`;
}

function formTrabajador(t) {
  abrirModal(`
    <form id="form-editar-trabajador" data-id="${t.id}" autocomplete="off">
      <div class="modal-cab"><h2>Editar trabajador</h2><button type="button" class="cerrar" data-accion="cerrar-modal" aria-label="Cerrar">×</button></div>
      <div class="modal-cuerpo">
        <label class="campo">Nombre<input name="nombre" required maxlength="80" value="${esc(t.nombre)}" autofocus></label>
        <label class="campo">Cargo<select name="cargo">${Object.entries(CARGOS).map(([k, v]) => `<option value="${k}" ${k === t.cargo ? 'selected' : ''}>${k === 'dueno' ? 'Dueño / administrador' : v}</option>`).join('')}</select></label>
        <p class="subtitulo" style="margin:0">Si cambias el cargo, su sesión se cierra y al volver a entrar verá su nueva sección.</p>
      </div>
      <div class="modal-pie"><button type="button" class="btn btn-sec" data-accion="cerrar-modal">Cancelar</button><button type="submit" class="btn btn-principal">Guardar</button></div>
    </form>`);
}

/* =========================================================
   DUEÑO · CARTA
   ========================================================= */
function cargarCarta() {
  const c = S.cartaLista;
  if (!c || c.cargada) return '';
  return `<section class="panel placa"><h3>Tu carta está lista para cargar</h3>
    <p class="panel-ayuda">${c.total} productos en ${c.secciones} secciones, sacados de la carta impresa.${c.sinPrecio ? ` ${c.sinPrecio} no tienen precio impreso: quedan como agotados hasta que lo pongas.` : ''}</p>
    ${c.cambian.length ? `<p class="aviso-suave">Cambia de precio: ${c.cambian.map((x) => `${esc(x.nombre)}, de ${clp(x.antes)} a ${clp(x.ahora)}`).join('; ')}.</p>` : ''}
    <button class="btn btn-principal" data-accion="cargar-carta">Cargar la carta</button></section>`;
}
// los platos sin precio se completan todos juntos
function preciosPendientes() {
  const faltan = S.datos.platos.filter((p) => !p.precio);
  if (!faltan.length) return '';
  return `<section class="panel placa"><h3>Faltan ${plural(faltan.length, 'precio', 'precios')}</h3>
    <p class="panel-ayuda">Mientras no tengan precio, los mozos no pueden pedirlos. Puedes guardar los que sepas ahora.</p>
    <form id="form-precios" autocomplete="off"><ul class="reparto-lista">${faltan.map((p) => `<li><label for="precio-${p.id}">${esc(p.nombre)}</label>
      <input id="precio-${p.id}" class="entrada" data-conservar name="${p.id}" type="number" inputmode="numeric" min="0" step="10" placeholder="Precio"></li>`).join('')}</ul>
      <button class="btn btn-principal" type="submit">Guardar precios</button></form></section>`;
}
function vistaCarta() {
  const { categorias, platos } = S.datos;
  return `<div class="dueno">
    <div class="barra-vista">
      <div>${titulo('Carta')}<div class="subtitulo">Los cambios llegan al instante a todas las tablets.</div></div>
      <button class="btn btn-principal" data-accion="nuevo-plato">+ Nuevo plato</button>
    </div>
    ${cargarCarta()}${preciosPendientes()}
    <nav class="secciones" data-scroll="ir-seccion" aria-label="Ir a una sección">${categorias.map((c) => `<button class="seccion" data-accion="ir-seccion" data-id="${c.id}">${esc(c.nombre)}</button>`).join('')}</nav>
    ${categorias.map((c) => {
      const lista = platos.filter((p) => p.categoria_id === c.id);
      return `<section class="panel placa seccion-carta" id="seccion-${c.id}">
        <header>
          <h3>${esc(c.nombre)}</h3>
          ${c.es_ninos ? '<span class="etq etq-ninos">Niños</span>' : ''}
          <span class="etq">${lista.length} plato${lista.length === 1 ? '' : 's'}</span>
          <div class="acciones-sec">
            <button class="btn-texto" data-accion="nuevo-plato" data-cat="${c.id}">+ Agregar aquí</button>
            <button class="btn-texto" data-accion="editar-cat" data-id="${c.id}">Renombrar</button>
            ${lista.length ? '' : `<button class="btn-texto" data-accion="borrar-cat" data-id="${c.id}">Quitar sección</button>`}
          </div>
        </header>
        ${lista.length ? `<div class="filas">${lista.map((p) => `
          <div class="fila ${p.disponible ? '' : 'agotado'}">
            <div>
              <div class="fila-nombre">${esc(p.nombre)}</div>
              ${p.descripcion ? `<div class="fila-desc">${esc(p.descripcion)}</div>` : ''}
              ${p.alergenos.length ? `<div class="fila-etqs">${p.alergenos.map((a) => `<span class="etq">${esc(ALERGENOS[a] || a)}</span>`).join('')}</div>` : ''}
            </div>
            <div class="fila-precio">${p.precio ? clp(p.precio) : 'Falta precio'}</div>
            <div class="fila-acc">
              <button class="interruptor" aria-pressed="${p.disponible}" data-accion="disponible" data-id="${p.id}"><i></i>${p.disponible ? 'Disponible' : 'Agotado'}</button>
              <button class="btn btn-sec" data-accion="editar-plato" data-id="${p.id}">Editar</button>
              <button class="btn btn-peligro" data-accion="borrar-plato" data-id="${p.id}" aria-label="Eliminar ${esc(p.nombre)}">Eliminar</button>
            </div>
          </div>`).join('')}</div>`
          : `<div class="vacio" style="padding:18px"><button class="btn btn-sec" data-accion="nuevo-plato" data-cat="${c.id}">+ Agregar el primer plato</button></div>`}
      </section>`;
    }).join('')}
    <section class="panel placa">
      <h3>Nueva sección</h3>
      <form id="form-cat" class="form-linea" autocomplete="off">
        <label class="campo">Nombre<input id="cat-nombre" name="nombre" data-conservar required maxlength="40" placeholder="Ej.: Postres, Entradas, Sopas"></label>
        <label class="check"><input id="cat-ninos" type="checkbox" name="es_ninos" data-conservar> Sección para niños</label>
        <button class="btn btn-principal" type="submit">Agregar sección</button>
      </form>
    </section>
  </div>`;
}

function formPlato(plato, catId) {
  const { categorias } = S.datos;
  const p = plato || { nombre: '', descripcion: '', precio: '', categoria_id: catId || categorias[0]?.id, alergenos: [], disponible: true };
  abrirModal(`
    <form id="form-plato" data-id="${plato?.id || ''}" autocomplete="off">
      <div class="modal-cab"><h2>${plato ? 'Editar plato' : 'Nuevo plato'}</h2><button type="button" class="cerrar" data-accion="cerrar-modal" aria-label="Cerrar">×</button></div>
      <div class="modal-cuerpo">
        <label class="campo">Nombre<input name="nombre" required maxlength="80" value="${esc(p.nombre)}" placeholder="Ej.: Lomo saltado" autofocus></label>
        <label class="campo">Descripción<textarea name="descripcion" maxlength="240" rows="2" placeholder="Ingredientes o acompañamiento">${esc(p.descripcion)}</textarea></label>
        <div class="form-linea">
          <label class="campo">Precio (pesos chilenos)<input name="precio" type="number" inputmode="numeric" min="0" step="10" required value="${p.precio}" placeholder="12990"></label>
          <label class="campo">Sección<select name="categoria_id">${categorias.map((c) => `<option value="${c.id}" ${c.id === p.categoria_id ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select></label>
        </div>
        <div>
          <div class="grupo-titulo">Contiene (para avisar alergias)</div>
          <div class="chips">${Object.entries(ALERGENOS).map(([k, a]) => `<label class="chip"><input type="checkbox" name="alergenos" value="${k}" ${p.alergenos.includes(k) ? 'checked' : ''}>${a}</label>`).join('')}</div>
        </div>
        <label class="check"><input type="checkbox" name="disponible" ${p.disponible ? 'checked' : ''}> Disponible hoy</label>
      </div>
      <div class="modal-pie"><button type="button" class="btn btn-sec" data-accion="cerrar-modal">Cancelar</button><button type="submit" class="btn btn-principal">${plato ? 'Guardar cambios' : 'Agregar a la carta'}</button></div>
    </form>`, 'ancho');
}

function formCategoria(c) {
  abrirModal(`
    <form id="form-editar-cat" data-id="${c.id}" autocomplete="off">
      <div class="modal-cab"><h2>Renombrar sección</h2><button type="button" class="cerrar" data-accion="cerrar-modal" aria-label="Cerrar">×</button></div>
      <div class="modal-cuerpo">
        <label class="campo">Nombre<input name="nombre" required maxlength="40" value="${esc(c.nombre)}" autofocus></label>
        <label class="check"><input type="checkbox" name="es_ninos" ${c.es_ninos ? 'checked' : ''}> Sección para niños</label>
      </div>
      <div class="modal-pie"><button type="button" class="btn btn-sec" data-accion="cerrar-modal">Cancelar</button><button type="submit" class="btn btn-principal">Guardar</button></div>
    </form>`);
}

/* =========================================================
   DUEÑO · MESAS
   ========================================================= */
function formMesa() {
  const usados = new Set(S.datos.mesas.map((m) => m.numero));
  let sugerido = 1;
  while (usados.has(sugerido)) sugerido++;
  abrirModal(`
    <div class="modal-cab"><h2>Agregar mesa</h2><button class="cerrar" data-accion="cerrar-modal" aria-label="Cerrar">×</button></div>
    <form id="form-mesa">
      <div class="modal-cuerpo">
        <label class="campo">Número de la mesa
          <input name="numero" type="number" min="1" max="999" step="1" inputmode="numeric" required value="${sugerido}" autofocus class="entrada-numero">
          <small class="campo-ayuda">Puedes usar el número de una mesa que eliminaste antes.</small></label>
      </div>
      <div class="modal-pie">
        <button class="btn btn-sec" type="button" data-accion="cerrar-modal">Cancelar</button>
        <button class="btn btn-principal" type="submit">Continuar</button>
      </div>
    </form>`);
}
function mostrarCodigo(nombre, codigo, texto) {
  if (!codigo) return;
  abrirModal(`
    <div class="modal-cab"><h2>${esc(nombre)}</h2><button class="cerrar" data-accion="cerrar-modal" aria-label="Cerrar">×</button></div>
    <div class="modal-cuerpo">
      <p style="margin:0">${esc(nombre.split(' ')[0])} ${esc(texto)}. Dale este código <b>en persona</b>: lo escribirá la primera vez que entre, junto con su nueva contraseña.</p>
      <div class="codigo-grande" aria-label="Código ${esc(codigo)}">${esc(codigo.replace(/(\d{3})(\d{3})/, '$1 $2'))}</div>
      <p class="subtitulo" style="margin:0">También queda visible en Personal hasta que lo use.</p>
    </div>
    <div class="modal-pie"><button class="btn btn-principal" data-accion="cerrar-modal" autofocus>Listo</button></div>`);
}

function vistaMesasAdmin() {
  const { mesas } = S.datos;
  return `<div class="dueno">
    <div class="barra-vista"><div>${titulo('Mesas')}<div class="subtitulo">${mesas.length} mesas en el salón. Solo se puede eliminar una mesa libre.</div></div>
      <button class="btn btn-principal" data-accion="agregar-mesa">+ Agregar mesa</button></div>
    ${LEYENDA}
    ${asignarMesas(mesas)}
    <section class="panel placa">
      <h3>Agregar o quitar mesas</h3>
      <div class="mesas-admin">
        ${mesas.map((m) => { const e = estadoMesa(m); return `<span class="mesa-chip ${e.clase}" ${e.attrs}>Mesa ${m.numero}${m.cuenta_id ? ` · ${clp(m.total)}` : ''}
          ${m.cuenta_id ? '<button disabled title="Tiene cuenta abierta" aria-label="Mesa ocupada">·</button>' : `<button data-accion="borrar-mesa" data-id="${m.id}" aria-label="Eliminar mesa ${m.numero}" title="Eliminar">×</button>`}</span>`; }).join('')}
      </div>
    </section>
  </div>`;
}

// quién atiende cada mesa
function asignarMesas(mesas) {
  const mozos = S.trabajadores.filter((t) => t.cargo === 'mozo');
  const cab = '<h3>Mesas de cada mozo</h3>';
  if (!mozos.length) return `<section class="panel placa">${cab}<p class="subtitulo">No hay mozos. Agrégalos en <a href="#personal">Personal</a> y las mesas se reparten solas.</p></section>`;
  const grupos = [...mozos.map((t) => ({ id: t.id, nombre: t.nombre, conectado: t.conectado })), { id: null, nombre: 'Sin mozo' }]
    .map((g) => ({ ...g, mesas: mesas.filter((m) => m.mozo_id === g.id) })).filter((g) => g.id || g.mesas.length);
  return `<section class="panel placa">${cab}
    <p class="panel-ayuda mp-ayuda">Cada mozo ve sus mesas y recibe los avisos de ellas. Al agregar o quitar un mozo se reparten de nuevo, salvo que las hayas cambiado a mano.</p>
    <div class="acciones-mp"><button class="btn btn-principal" data-accion="repartir-mesas">Repartir entre todos</button>
      <button class="btn btn-sec" data-accion="repartir-mesas" data-turno="1">Solo entre los que están en turno</button></div>
    <div class="reparto-mesas">${grupos.map((g) => `<div class="grupo-mozo">
      <div class="reparto-cab"><b>${esc(g.nombre)}</b><small class="subtitulo">${plural(g.mesas.length, 'mesa', 'mesas')}${g.conectado ? ' · en turno' : ''}</small></div>
      ${g.mesas.map((m) => `<label class="mesa-asignada"><span>Mesa ${m.numero}</span>
        <select data-mesa-mozo="${m.id}" aria-label="Mozo de la mesa ${m.numero}">${mozos.map((t) => `<option value="${t.id}" ${t.id === m.mozo_id ? 'selected' : ''}>${esc(t.nombre)}</option>`).join('')}
        <option value="" ${m.mozo_id == null ? 'selected' : ''}>Sin mozo</option></select></label>`).join('') || '<p class="subtitulo">Sin mesas asignadas.</p>'}
    </div>`).join('')}</div>
  </section>`;
}

/* =========================================================
   MOZO
   ========================================================= */
function vistaMozo() {
  const listos = S.datos.pedidos.filter((p) => p.estado === 'listo' && (S.verTodas || meToca(p)));
  const bandeja = listos.length ? `
    <section class="bandeja" aria-label="Platos listos para llevar">
      <h2>Llevar a la mesa</h2>
      ${listos.map((p) => `
        <article class="listo ${mozoAtrasado(p.listo_en) ? 'atrasado' : ''}" data-listo="${p.listo_en}">
          <strong class="listo-mesa">Mesa ${p.mesa}</strong>
          <div class="listo-que">${p.items.map((i) => `${i.cantidad}× ${esc(i.nombre)}`).join(', ')}<small>Listo <span data-desde="${p.listo_en}" data-formato="hace">${tiempoTexto(p.listo_en, 'hace')}</span></small></div>
          <button class="btn btn-verde" data-accion="servido" data-id="${p.id}">${icono('entregar')}Entregar</button>
        </article>`).join('')}
    </section>` : '';
  const mesa = S.mesaSel && mesaPorId(S.mesaSel);
  if (!mesa) { S.mesaSel = null; return bloqueAvisos() + bandeja + vistaMesas(); }
  const otras = [...new Set(listos.filter((p) => p.mesa_id !== mesa.id).map((p) => p.mesa))];
  return (otras.length ? `<button class="btn btn-verde btn-ancho por-entregar" data-accion="volver">${icono('entregar')}Por entregar: ${otras.length === 1 ? 'mesa' : 'mesas'} ${otras.join(', ')}</button>` : '') + vistaMesa(mesa);
}

function vistaMesas() {
  const mias = S.datos.mesas.filter((m) => m.mozo_id === yo().id);
  const propias = !esDueno() && mias.length > 0;
  const mesas = propias && !S.verTodas ? mias : S.datos.mesas;
  const ayuda = propias ? (S.verTodas ? 'Todas las mesas del salón, por si cubres a un compañero' : 'Estas son tus mesas. Toca una para tomar su pedido')
    : esDueno() ? 'Toca una mesa para tomar su pedido' : 'Aún no tienes mesas asignadas: puedes atender cualquiera';
  return `
    <div class="barra-vista"><div>${titulo(propias && !S.verTodas ? 'Mis mesas' : 'Mesas')}<div class="subtitulo">${ayuda}</div></div>
      ${propias ? segmentos('ver-mesas', S.verTodas ? 'todas' : 'mias', [['mias', `Mis mesas (${mias.length})`], ['todas', 'Todas']], 'Mesas que se muestran') : ''}</div>
    ${mesas.length ? `<div class="mesas">${mesas.map((m) => {
      const b = S.borradores[m.id];
      const e = estadoMesa(m);
      const situacion = b?.items.length ? 'Pedido sin enviar' : m.confirmada_en && m.cuenta_id ? 'Pagando en caja' : m.listos ? 'Llevar plato'
        : m.espera_desde ? `Espera <span data-desde="${m.espera_desde}">${tiempoTexto(m.espera_desde)}</span>` : m.cuenta_id ? 'Servida' : m.reserva ? `Llegó ${esc(m.reserva.nombre)}` : m.proxima ? `Reserva ${hora(m.proxima.en)}` : 'Libre';
      return `<button class="mesa ${e.clase} ${mesaLibre(m) ? 'libre' : ''}" ${e.attrs} data-accion="abrir-mesa" data-id="${m.id}">
        <span class="mesa-num">${m.numero}</span>
        <span class="mesa-situacion">${situacion}</span>
        <span class="mesa-info">${m.cuenta_id ? odo(`mesa-${m.id}`, m.total) : ''}</span>
        ${(S.verTodas || esDueno()) && m.mozo ? `<span class="mesa-mozo">${m.mozo_id === yo().id ? 'Tuya' : esc(m.mozo)}</span>` : ''}
      </button>`;
    }).join('')}</div>` : '<div class="vacio"><b>No hay mesas</b>El dueño puede agregarlas.</div>'}`;
}

function vistaMesa(mesa) {
  const { categorias } = S.datos;
  if (!categorias.some((c) => c.id === S.catSel)) S.catSel = categorias[0]?.id ?? null;
  const b = borrador(mesa.id);
  const total = totalBorrador(b);
  const cant = cantBorrador(b);
  const nueva = S.lineaNueva;
  S.lineaNueva = null;

  return `
  <div class="mesa-vista">
    <section>
      <div class="mesa-cab">
        <button class="btn btn-sec" data-accion="volver">← Mesas</button>
        <h1>Mesa ${mesa.numero}</h1>
      </div>
      ${avisoReservaMesa(mesa)}
      ${resumenCuentaMesa(mesa)}
      <div class="carta-cab"><h2>${mesa.cuenta_id ? 'Agregar a la mesa' : '¿Qué van a pedir?'}</h2><p class="subtitulo">Toca <b>+</b> para sumar uno. Toca el plato si hay alergias o una nota.</p></div>
      <div class="buscador"><input id="buscar-plato" class="entrada" data-campo="buscar-plato" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Buscar plato o bebida" aria-label="Buscar plato o bebida" value="${esc(S.buscar)}">
        <button class="btn-texto" data-accion="borrar-busqueda" ${S.buscar ? '' : 'hidden'}>Borrar</button></div>
      <div id="carta-mozo">${cartaMozo()}</div>
    </section>

    <aside class="boleto-col ${S.hojaAbierta ? 'abierta' : ''}" aria-label="Boleto de la mesa">
      <div class="cerrar-hoja"><b>Pedido · Mesa ${mesa.numero}</b><button class="cerrar" data-accion="cerrar-hoja" aria-label="Cerrar">×</button></div>
      <div class="boleto" id="boleto-papel">
        <h2 class="boleto-titulo">Pedido nuevo</h2>
        ${b.items.length ? `<ul class="lineas">${b.items.map((it, i) => lineaBorrador(it, i, i === nueva)).join('')}</ul>
        <label class="campo">Nota para cocina
          <textarea id="nota-boleto" data-campo="nota-boleto" rows="2" maxlength="200" placeholder="Ej.: traer todo junto">${esc(b.nota)}</textarea>
        </label>
        <div class="boleto-total"><span>Total</span><strong>${odo(`boleto-${mesa.id}`, total)}</strong></div>
        <button class="btn btn-principal btn-ancho" data-accion="enviar">Enviar a cocina</button>
        <button class="btn btn-sec btn-ancho btn-entregado" data-accion="enviar-entregado">Ya lo entregué: sumar a la cuenta</button>`
          : '<p class="subtitulo">Lo que elijas de la carta aparecerá aquí.</p>'}
      </div>
    </aside>

    <div class="barra-boleto" id="barra-boleto" ${cant ? '' : 'data-vacia'}>
      <div><small>${plural(cant, 'plato', 'platos')} por enviar</small><strong>${odo(`barra-${mesa.id}`, total)}</strong></div>
      <button class="btn btn-principal" data-accion="abrir-hoja">Ver y enviar</button>
    </div>
  </div>`;
}

// sin tildes ni mayúsculas, para encontrar "aji" o "limena"
const paraBuscar = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
function buscarPlatos(texto) {
  const { categorias, platos } = S.datos;
  const palabras = paraBuscar(texto).split(' ').filter(Boolean);
  const seccion = new Map(categorias.map((c) => [c.id, paraBuscar(c.nombre)]));
  const puntos = (p) => {
    const nombre = paraBuscar(p.nombre);
    const junto = nombre.replace(/ /g, '');
    let total = p.disponible ? 0 : 10; // los agotados al final
    for (const w of palabras) {
      if (nombre.split(' ').some((x) => x.startsWith(w))) total += nombre.startsWith(w) ? 0 : 1;
      else if (nombre.includes(w) || junto.includes(w)) total += 2;
      else if (seccion.get(p.categoria_id)?.split(' ').some((x) => x.startsWith(w))) total += 4;
      else return null;
    }
    return total;
  };
  return platos.map((p) => [puntos(p), p]).filter(([n]) => n != null).sort((a, b) => a[0] - b[0]).map(([, p]) => p);
}
// la carta por secciones o, si hay algo escrito, los resultados de toda la carta
function cartaMozo() {
  const { categorias, platos } = S.datos;
  const cat = categorias.find((c) => c.id === S.catSel);
  if (paraBuscar(S.buscar)) {
    const r = buscarPlatos(S.buscar);
    return r.length ? `<p class="subtitulo resultados" role="status">${plural(r.length, 'resultado', 'resultados')} en toda la carta</p>
      <div class="platos">${r.map((p) => tarjetaPlato(p, categorias.find((c) => c.id === p.categoria_id))).join('')}</div>`
      : `<div class="vacio"><b>No hay nada con “${esc(S.buscar)}”</b>Prueba con menos letras o borra la búsqueda para ver las secciones.</div>`;
  }
  const enCat = platos.filter((p) => p.categoria_id === S.catSel);
  return `<nav class="secciones" data-scroll="secciones" aria-label="Secciones de la carta">
        ${categorias.map((c) => `<button class="seccion" aria-pressed="${c.id === S.catSel}" data-accion="cat" data-id="${c.id}">${esc(c.nombre)} <small>${platos.filter((p) => p.categoria_id === c.id).length}</small></button>`).join('')}
      </nav>
      ${enCat.length ? `<div class="platos">${enCat.map((p) => tarjetaPlato(p, cat)).join('')}</div>`
        : `<div class="vacio"><b>Sin platos en ${esc(cat?.nombre || 'esta sección')}</b>El dueño puede agregarlos desde Carta.</div>`}`;
}
function tarjetaPlato(p, cat) {
  const ninos = cat?.es_ninos;
  const enPedido = (S.borradores[S.mesaSel]?.items || []).filter((it) => it.plato_id === p.id).reduce((s, it) => s + it.cantidad, 0);
  return `<article class="plato-caja ${enPedido ? 'elegido' : ''}">
    <button class="plato" data-accion="elegir-plato" data-id="${p.id}" ${p.disponible ? '' : 'disabled'}>
      <span class="plato-nombre">${esc(p.nombre)}</span>
      ${p.descripcion ? `<span class="plato-desc">${esc(p.descripcion)}</span>` : ''}
      ${p.alergenos.length || ninos ? `<span class="plato-alergenos">${ninos ? 'Para niños. ' : ''}${p.alergenos.length ? `Contiene ${p.alergenos.map((x) => (ALERGENOS[x] || x).toLowerCase()).join(', ')}` : ''}</span>` : ''}
      <span class="precio">${p.disponible ? clp(p.precio) : 'Agotado'}</span>
    </button>
    ${p.disponible ? `<button class="plato-mas" data-accion="sumar-plato" data-id="${p.id}" aria-label="Agregar ${esc(p.nombre)}">${enPedido ? enPedido : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>'}</button>` : ''}
  </article>`;
}

function lineaBorrador(it, i, nueva) {
  const p = platoPorId(it.plato_id);
  const problema = !p ? 'Este plato ya no está en la carta' : !p.disponible ? 'Agotado: quítalo del boleto' : '';
  const ch = choques(p, it.excepciones);
  return `<li class="linea ${problema ? 'problema' : ''} ${nueva ? 'nueva' : ''}">
    <div class="linea-top">
      <span class="cant"><button data-accion="menos" data-i="${i}" aria-label="Quitar uno">−</button><b>${it.cantidad}</b><button data-accion="mas" data-i="${i}" aria-label="Agregar uno">+</button></span>
      <span class="linea-nombre">${esc(p?.nombre || 'Plato eliminado')}</span>
      <span class="linea-precio">${clp((p?.precio || 0) * it.cantidad)}</span>
    </div>
    ${it.excepciones.length ? `<div class="linea-extra">${etiquetasExc(it.excepciones)}</div>` : ''}
    ${ch.length ? `<div class="linea-alerta">Atención: contiene ${ch.map((a) => ALERGENOS[a].toLowerCase()).join(', ')}</div>` : ''}
    ${it.nota ? `<div class="linea-nota">“${esc(it.nota)}”</div>` : ''}
    ${problema ? `<div class="linea-alerta">${problema}</div>` : ''}
    <div class="linea-acc">
      ${p ? `<button class="btn-texto" data-accion="editar-linea" data-i="${i}">Editar</button>` : ''}
      <button class="btn-texto" data-accion="quitar-linea" data-i="${i}">Quitar</button>
    </div>
  </li>`;
}

// lo que pidió la mesa, sumando los platos repetidos
function platosDeCuenta(c, quitar = false) {
  const grupos = new Map();
  for (const p of c.pedidos) for (const it of p.items) {
    const k = `${it.nombre}|${it.precio}`;
    const g = grupos.get(k) || { plato_id: it.plato_id, nombre: it.nombre, precio: it.precio, cantidad: 0 };
    g.cantidad += it.cantidad;
    grupos.set(k, g);
  }
  return `<ul class="cuenta-platos">${[...grupos.values()].map((g) => `<li><span><b>${g.cantidad}×</b> ${esc(g.nombre)}</span><b>${clp(g.precio * g.cantidad)}</b>${quitar ? `<button class="btn btn-peligro" data-accion="quitar-plato" data-id="${c.id}" data-plato="${g.plato_id}" data-precio="${g.precio}" aria-label="Eliminar un ${esc(g.nombre)}">Eliminar</button>` : ''}</li>`).join('')}</ul>`;
}
const diezPorCiento = (total) => Math.round(total / 100) * 10; // redondeado a $10, porque no hay monedas menores
const propinaCuenta = () => Math.max(0, Math.round(Number(S.modalCuenta?.propina) || 0));

// el mozo muestra la cuenta, imprime el papel y, si el cliente está de acuerdo, la manda a caja
function pintarCuenta() {
  const c = S.cuentas.find((x) => x.id === S.modalCuenta?.id);
  if (!c) return;
  const diez = diezPorCiento(c.total);
  const p = propinaCuenta();
  abrirModal(`
    <div class="modal-cab"><h2>Cuenta · Mesa ${c.mesa}</h2><button class="cerrar" data-accion="cerrar-modal" aria-label="Cerrar">×</button></div>
    <div class="modal-cuerpo">
      ${platosDeCuenta(c)}
      <div class="cuenta-fila"><span>Total de la cuenta</span><b>${clp(c.total)}</b></div>
      <div class="propina"><label class="campo" for="cuenta-propina">Propina</label>
        <div class="propina-fila">
          <button class="btn btn-sec" data-accion="cuenta-propina" data-monto="${diez}" aria-pressed="${p === diez && diez > 0}">10% · ${clp(diez)}</button>
          <button class="btn btn-sec" data-accion="cuenta-propina" data-monto="0" aria-pressed="${p === 0}">Sin propina</button>
          <input id="cuenta-propina" class="entrada" data-campo="cuenta-propina" type="number" inputmode="numeric" min="0" step="100" placeholder="Otro monto" value="${p && p !== diez ? p : ''}">
        </div></div>
      ${c.abono ? `<div class="cuenta-fila"><span>Abono de la reserva</span><b>−${clp(c.abono)}</b></div>` : ''}
      <div class="a-pagar"><span>${c.abono ? 'Le falta pagar' : 'El cliente paga'}</span><strong id="cuenta-paga">${clp(Math.max(0, aPagarDe(c, p)))}</strong></div>
      ${c.pendientes ? `<div class="mensaje error" role="status">Falta servir ${plural(c.pendientes, 'boleto', 'boletos')}. Cuando esté todo servido podrás mandarla a caja.</div>` : ''}
    </div>
    <div class="modal-pie cuenta-pie">
      <button class="btn btn-sec" data-accion="imprimir" data-id="${c.id}">Imprimir papel</button>
      <button class="btn btn-verde" data-accion="confirmar-cuenta" data-id="${c.id}" ${c.pendientes ? 'disabled' : ''}>Cliente conforme · a caja</button>
    </div>`);
}
// lo que la mesa ya pidió, con su estado. "Otro" repite un plato en el pedido nuevo
function resumenCuentaMesa(mesa) {
  const cuenta = S.cuentas.find((c) => c.mesa_id === mesa.id);
  if (!cuenta || !cuenta.pedidos.length) return '';
  const grupos = new Map();
  for (const p of cuenta.pedidos) for (const it of p.items) {
    const g = grupos.get(it.plato_id) || { id: it.plato_id, nombre: it.nombre, cantidad: 0, estados: new Map(), exc: false };
    // el que se quitaría primero: el que cocina tenga menos avanzado
    const orden = ['pendiente', 'preparando', 'listo', 'servido'].indexOf(p.estado);
    if (g.orden == null || orden < g.orden) { g.orden = orden; g.precio = it.precio; }
    g.cantidad += it.cantidad;
    g.exc ||= it.excepciones.length > 0 || !!it.nota;
    g.estados.set(p.estado, (g.estados.get(p.estado) || 0) + it.cantidad);
    grupos.set(it.plato_id, g);
  }
  const PALABRA = { pendiente: 'por preparar', preparando: 'en cocina', listo: 'listo para llevar', servido: 'servido' };
  const estados = (g) => (g.estados.size === 1 ? mayuscula(PALABRA[[...g.estados.keys()][0]]) : [...g.estados].map(([e, n]) => `${n} ${PALABRA[e]}`).join(', '));
  const listos = cuenta.pedidos.filter((p) => p.estado === 'listo');
  const cancelables = cuenta.pedidos.filter((p) => p.estado === 'pendiente');
  const queTrae = (p) => p.items.map((i) => `${i.cantidad}× ${esc(i.nombre)}`).join(', ');
  return `<section class="ya-pedido placa">
    <div class="ya-cab"><h2>Ya pidieron</h2><strong>${clp(cuenta.total)}</strong></div>
    ${listos.map((p) => `<div class="ya-listo"><span>${queTrae(p)}</span><button class="btn btn-verde" data-accion="servido" data-id="${p.id}">${icono('entregar')}Entregar</button></div>`).join('')}
    <ul class="ya-lista">${[...grupos.values()].map((g) => `<li>
      <span><b>${g.cantidad}×</b> ${esc(g.nombre)}<small>${estados(g)}</small></span>
      <div class="ya-botones">${esDueno() ? `<button class="btn btn-peligro" data-accion="quitar-plato" data-id="${cuenta.id}" data-plato="${g.id}" data-precio="${g.precio}" aria-label="Eliminar un ${esc(g.nombre)}">Eliminar</button>` : ''}
      ${platoPorId(g.id)?.disponible ? `<button class="btn btn-sec" data-accion="otro-plato" data-id="${g.id}" ${g.exc ? 'data-revisar="1"' : ''} aria-label="Otro ${esc(g.nombre)}">+ Otro</button>` : ''}</div>
    </li>`).join('')}</ul>
    ${mesa.confirmada_en ? `<div class="ya-caja"><span>La cuenta está en caja. Si piden algo más, vuelve a ti para confirmarla.</span><button class="btn btn-sec" data-accion="reabrir-cuenta" data-id="${cuenta.id}">Corregir</button></div>`
      : `<button class="btn ${cuenta.pendientes ? 'btn-sec' : 'btn-principal'} btn-ancho" data-accion="ver-cuenta" data-id="${cuenta.id}">Pedir la cuenta</button>`}
    ${cancelables.length ? `<details class="caja-mas"><summary>Cancelar un pedido completo</summary>
      ${cancelables.map((p) => `<div class="ya-listo"><span>${queTrae(p)}</span><button class="btn btn-peligro" data-accion="cancelar-pedido" data-id="${p.id}">Cancelar</button></div>`).join('')}</details>` : ''}
  </section>`;
}

/* --- elegir cantidad y excepciones --- */
function abrirPlato(platoId, indice = null) {
  const p = platoPorId(platoId);
  if (!p) return;
  const base = indice != null ? borrador(S.mesaSel).items[indice] : null;
  S.modalPlato = { plato_id: p.id, indice, cantidad: base?.cantidad || 1, excepciones: [...(base?.excepciones || [])], nota: base?.nota || '' };
  pintarModalPlato(true);
}

function pintarModalPlato(nuevo = false) {
  const m = S.modalPlato;
  const p = platoPorId(m.plato_id);
  if (!p) { cerrarModal(); toast('Ese plato ya no está en la carta', 'error'); return; }
  const ch = choques(p, m.excepciones);
  const html = `
    <div class="modal-cab">
      <div><h2>${esc(p.nombre)}</h2>${p.descripcion ? `<div class="subtitulo">${esc(p.descripcion)}</div>` : ''}</div>
      <button class="cerrar" data-accion="cerrar-modal" aria-label="Cerrar">×</button>
    </div>
    <div class="modal-cuerpo">
      ${p.alergenos.length ? `<div class="chips">${p.alergenos.map((a) => `<span class="etq">Contiene ${esc((ALERGENOS[a] || a).toLowerCase())}</span>`).join('')}</div>` : ''}
      <div class="cant-grande">
        <span class="cant"><button data-accion="m-menos" aria-label="Quitar uno">−</button><b>${m.cantidad}</b><button data-accion="m-mas" aria-label="Agregar uno">+</button></span>
        <span class="precio">${odo('modal-plato', p.precio * m.cantidad)}</span>
      </div>
      <div>
        ${[['¿El cliente tiene alguna alergia?', true], ['¿Algún cambio?', false]].map(([t, esAlergia]) => `<div class="grupo-titulo">${t}</div>
        <div class="chips">${Object.entries(EXCEPCIONES).filter(([, x]) => !!x.alergia === esAlergia).map(([k, x]) => `<button class="chip ${x.alergia ? 'alergia' : ''}" aria-pressed="${m.excepciones.includes(k)}" data-accion="m-exc" data-exc="${k}">${esc(x.t)}</button>`).join('')}</div>`).join('')}
      </div>
      ${ch.length ? `<div class="alerta-choque">Este plato contiene ${ch.map((a) => ALERGENOS[a].toLowerCase()).join(' y ')}. Avisa al cliente o confirma con cocina antes de enviarlo.</div>` : ''}
      <label class="campo">Nota para este plato
        <input id="m-nota" class="entrada" data-campo="m-nota" maxlength="200" placeholder="Ej.: término medio, sin cilantro…" value="${esc(m.nota)}">
      </label>
    </div>
    <div class="modal-pie">
      <button class="btn btn-sec" data-accion="cerrar-modal">Cancelar</button>
      <button class="btn btn-principal" data-accion="m-agregar">${m.indice != null ? 'Guardar cambios' : 'Agregar'}</button>
    </div>`;
  if (nuevo || $('#modal').hidden) { S.odos.delete('modal-plato'); abrirModal(html); return; }
  const caja = $('#modal .modal-caja');
  const scroll = caja.scrollTop;
  const enfocado = document.activeElement?.id === 'm-nota';
  caja.innerHTML = html;
  caja.scrollTop = scroll;
  animarOdos(caja);
  if (enfocado) $('#m-nota').focus();
}

function agregarDesdeModal() {
  const m = S.modalPlato;
  const b = borrador(S.mesaSel);
  const item = { plato_id: m.plato_id, cantidad: m.cantidad, excepciones: m.excepciones, nota: m.nota.trim() };
  let indice;
  if (m.indice != null) { b.items[m.indice] = item; indice = m.indice; }
  else {
    const igual = b.items.findIndex((it) => it.plato_id === item.plato_id && it.nota === item.nota && it.excepciones.slice().sort().join() === item.excepciones.slice().sort().join());
    if (igual >= 0) { b.items[igual].cantidad = Math.min(99, b.items[igual].cantidad + item.cantidad); indice = igual; }
    else { b.items.push(item); indice = b.items.length - 1; }
  }
  guardarBorradores();
  const nombre = platoPorId(m.plato_id)?.nombre || '';
  const editando = m.indice != null;
  // origen del vuelo: la tarjeta del plato en la carta (o el modal si no se ve)
  const tarjeta = $(`.plato[data-id="${m.plato_id}"]`);
  const r = tarjeta?.getBoundingClientRect();
  const origen = r && r.bottom > 0 && r.top < innerHeight ? r : $('#modal .modal-caja').getBoundingClientRect();
  cerrarModal();
  S.lineaNueva = indice;
  if (editando || reducido()) { render(); return; }
  volarAlBoleto(origen, m.cantidad, nombre, () => render());
}

/* el pedido vuela de la carta al boleto */
function volarAlBoleto(origen, cantidad, nombre, alLlegar) {
  const barra = $('#barra-boleto');
  const destinoEl = barra && getComputedStyle(barra).display !== 'none' ? barra : $('#boleto-papel');
  if (!destinoEl) { alLlegar(); return; }
  const g = document.createElement('div');
  g.className = 'vuelo';
  g.innerHTML = `<b>${cantidad}×</b> ${esc(nombre)}`;
  document.body.append(g);
  const gr = g.getBoundingClientRect();
  const x0 = origen.left + origen.width / 2 - gr.width / 2;
  const y0 = origen.top + origen.height / 2 - gr.height / 2;
  g.style.left = `${x0}px`;
  g.style.top = `${y0}px`;
  const d = destinoEl.getBoundingClientRect();
  const dx = d.left + d.width / 2 - (x0 + gr.width / 2);
  const dy = d.top + Math.min(d.height / 2, 70) - (y0 + gr.height / 2);
  const anim = g.animate([
    { transform: 'translate(0, 0) scale(.6) rotate(0deg)', opacity: 0 },
    { transform: 'translate(0, -16px) scale(1.05) rotate(-3deg)', opacity: 1, offset: 0.15 },
    { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 150}px) scale(.95) rotate(-9deg)`, opacity: 1, offset: 0.55 },
    { transform: `translate(${dx}px, ${dy}px) scale(.35) rotate(5deg)`, opacity: 0.2 },
  ], { duration: 1300, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'forwards' });
  anim.onfinish = () => {
    g.remove();
    alLlegar();
    const nuevoDestino = barra && getComputedStyle($('#barra-boleto') || barra).display !== 'none' ? $('#barra-boleto') : $('#boleto-papel');
    nuevoDestino?.classList.add('recibe');
    setTimeout(() => nuevoDestino?.classList.remove('recibe'), 950);
  };
}

// suma uno sin abrir nada: el caso más común
function sumarPlato(platoId, boton) {
  const b = borrador(S.mesaSel);
  const r = boton.getBoundingClientRect();
  const i = b.items.findIndex((it) => it.plato_id === platoId && !it.nota && !it.excepciones.length);
  if (i >= 0) b.items[i].cantidad = Math.min(99, b.items[i].cantidad + 1);
  else b.items.push({ plato_id: platoId, cantidad: 1, excepciones: [], nota: '' });
  S.lineaNueva = i >= 0 ? i : b.items.length - 1;
  guardarBorradores();
  render();
  if (!reducido()) volarAlBoleto(r, 1, platoPorId(platoId)?.nombre || '', () => {});
}

// lo que el mozo ya llevó (una bebida, por ejemplo) entra directo a la cuenta, sin boleto para cocina
async function sumarEntregado(boton) {
  const mesaId = S.mesaSel;
  const b = borrador(mesaId);
  if (b.items.some((it) => !platoPorId(it.plato_id)?.disponible)) { toast('Hay platos agotados en el pedido. Quítalos primero.', 'error'); return; }
  const que = b.items.map((it) => `${it.cantidad}× ${platoPorId(it.plato_id).nombre}`).join(', ');
  if (!(await confirmar('¿Ya está en la mesa?', `${que}\nSe suma a la cuenta y cocina no lo recibe.`, 'Sí, ya lo entregué'))) return;
  boton.disabled = true;
  const r = await hacer(() => api('POST', '/api/pedidos', { mesa_id: mesaId, nota: b.nota, items: b.items, entregado: true }), 'Sumado a la cuenta como entregado');
  if (!r) { if (boton.isConnected) boton.disabled = false; return; }
  delete S.borradores[mesaId];
  guardarBorradores();
  S.hojaAbierta = false;
  render();
  window.scrollTo({ top: 0 });
}
async function enviarBoleto(boton) {
  const mesaId = S.mesaSel;
  const b = borrador(mesaId);
  if (b.items.some((it) => !platoPorId(it.plato_id)?.disponible)) { toast('Hay platos agotados en el pedido. Quítalos primero.', 'error'); return; }
  boton.disabled = true;
  boton.textContent = 'Enviando…';
  try {
    await api('POST', '/api/pedidos', { mesa_id: mesaId, nota: b.nota, items: b.items });
  } catch (e) {
    toast(e.message, 'error');
    boton.disabled = false;
    boton.textContent = 'Enviar a cocina';
    return;
  }
  delete S.borradores[mesaId];
  guardarBorradores();
  $('#boleto-papel')?.classList.add('sale');
  setTimeout(() => {
    cerrarModal();
    S.mesaSel = null;
    S.hojaAbierta = false;
    S.animarTitulo = true;
    toast(`Pedido de la mesa ${mesaPorId(mesaId)?.numero ?? ''} enviado a cocina`, 'ok');
    refrescar();
    window.scrollTo({ top: 0 });
  }, reducido() ? 0 : 850);
}

/* =========================================================
   COCINA
   ========================================================= */
const DURACION_LLEGADA = 1800;
function vistaCocina() {
  const espera = S.datos.pedidos.filter((p) => p.estado === 'pendiente');
  const prep = S.datos.pedidos.filter((p) => p.estado === 'preparando');
  const t = Date.now();
  let escalon = 0;
  const marcar = (p) => { if (S.vistoEn[p.id] == null) S.vistoEn[p.id] = t + (S.cocinaPrimera ? escalon++ * 160 : 0); };
  espera.forEach(marcar);
  prep.forEach(marcar);
  S.cocinaPrimera = false;
  return `
    ${bloqueAvisos()}
    <div class="cocina-cab">
      <div>${titulo('Cocina')}</div>
    </div>
    ${prep.length && espera.length ? `<button class="btn btn-sec ir-espera" data-accion="ir-espera">${plural(espera.length, 'boleto', 'boletos')} en espera, más abajo</button>` : ''}
    <div class="rieles ${prep.length ? 'con-prep' : ''}">
    <section class="riel" id="riel-espera">
      <h3>En espera <span class="cuenta-riel">${espera.length}</span></h3>
      <div class="riel-marco"><div class="riel-pista" data-scroll="espera">
        ${espera.length ? espera.map((p, i) => ticket(p, i)).join('') : '<div class="riel-vacio">Sin boletos en espera.</div>'}
      </div></div>
    </section>
    <section class="riel riel-prep">
      <h3>En preparación <span class="cuenta-riel">${prep.length}</span></h3>
      <div class="riel-marco"><div class="riel-pista" data-scroll="prep">
        ${prep.length ? prep.map((p, i) => ticket(p, i)).join('') : '<div class="riel-vacio">Toma un boleto de la fila de espera.</div>'}
      </div></div>
    </section>
    </div>`;
}

function ticket(p, i) {
  const alergia = p.items.some((it) => it.excepciones.some((e) => EXCEPCIONES[e]?.alergia));
  const transcurrido = Date.now() - S.vistoEn[p.id];
  const entra = transcurrido < DURACION_LLEGADA;
  const pendiente = p.estado === 'pendiente';
  const marcados = S.marcados[p.id] || new Set();
  const nMarcados = p.items.filter((it) => marcados.has(it.id)).length;
  const oculto = S.ocultarTicket === p.id ? 'visibility:hidden;' : '';
  return `<article class="ticket ${p.estado} ${alergia ? 'con-alergia' : ''} ${entra ? 'entra' : ''} ${S.ticketSel === p.id ? 'seleccionado' : ''}"
      data-accion="sel-ticket" data-id="${p.id}" style="${oculto}${entra ? `animation-delay:${-transcurrido}ms` : ''}">
    <span class="ticket-gancho" aria-hidden="true"></span>
    ${pendiente && i === 0 ? '<span class="cinta-siguiente">Siguiente</span>' : ''}
    <div class="ticket-papel dentado">
      <div class="t-cab">
        <div class="t-mesa"><small>Mesa</small><b>${p.mesa}</b></div>
        <span class="t-tiempo ${claseUrgencia(p.creado_en)}" data-desde="${p.creado_en}" data-urgencia>${tiempoTexto(p.creado_en)}</span>
      </div>
      <div class="t-meta">#${p.id} · ${hora(p.creado_en)}${p.mozo ? ` · ${esc(p.mozo)}` : ''}</div>
      ${p.agregado ? '<div class="t-agregado">La mesa pidió algo más</div>' : ''}
      ${alergia ? '<div class="t-alerta">Cliente con alergia</div>' : ''}
      <ul class="t-items">
        ${p.items.map((it) => { const ok = marcados.has(it.id); const cuerpo = `<span class="t-plato"><b>${it.cantidad}×</b> ${esc(it.nombre)}</span>
          ${it.excepciones.length ? `<div class="linea-extra">${etiquetasExc(it.excepciones)}</div>` : ''}
          ${it.nota ? `<div class="linea-nota">“${esc(it.nota)}”</div>` : ''}`;
          return pendiente ? `<li>${cuerpo}</li>`
            : `<li class="${ok ? 'hecho' : ''}"><button class="t-casilla" data-accion="t-check" data-id="${p.id}" data-item="${it.id}" role="checkbox" aria-checked="${ok}" aria-label="${esc(it.nombre)} listo">
                <span class="caja-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><span class="t-texto">${cuerpo}</span></button></li>`; }).join('')}
      </ul>
      ${p.nota ? `<div class="t-nota">Nota: ${esc(p.nota)}</div>` : ''}
      <div class="t-acciones">
        ${pendiente
          ? `<button class="btn btn-ambar" data-accion="tomar" data-id="${p.id}">Tomar pedido</button>`
          : `<button class="btn btn-sec" data-accion="devolver" data-id="${p.id}" title="Devolver a la fila de espera">Devolver</button>
             <button class="btn btn-verde" data-accion="entregar" data-id="${p.id}">${icono('entregar')}${nMarcados && nMarcados < p.items.length ? `Entregar ${nMarcados} listo${nMarcados === 1 ? '' : 's'}` : 'Entregar todo'}</button>`}
      </div>
    </div>
  </article>`;
}

function platosMarcados(p) {
  const m = S.marcados[p.id];
  return m ? p.items.filter((it) => m.has(it.id)) : [];
}
async function enviarListos(id, boton) {
  const p = S.datos.pedidos.find((x) => x.id === id);
  if (!p) return;
  const marcados = platosMarcados(p);
  const todos = !marcados.length || marcados.length === p.items.length;
  const salen = todos ? p.items : marcados;
  const lista = salen.map((it) => `${it.cantidad}× ${it.nombre}`).join('\n');
  const quedan = todos ? '' : `\nSiguen en preparación: ${p.items.filter((it) => !marcados.includes(it)).map((it) => `${it.cantidad}× ${it.nombre}`).join(', ')}`;
  if (!(await confirmar(`¿Enviar al mozo? · Mesa ${p.mesa}`, lista + quedan, todos ? 'Sí, enviar todo' : `Sí, enviar ${salen.length === 1 ? 'este plato' : 'estos platos'}`))) return;
  boton.disabled = true;
  const cuerpo = todos ? {} : { items: marcados.map((it) => ({ id: it.id, cantidad: it.cantidad })) };
  const r = await hacer(() => api('POST', `/api/pedidos/${p.id}/entregar`, cuerpo), todos ? `Mesa ${p.mesa}: pedido enviado al mozo` : `Mesa ${p.mesa}: ${salen.length === 1 ? 'plato enviado' : 'platos enviados'} al mozo`);
  if (r) { delete S.marcados[p.id]; if (todos && S.ticketSel === p.id) S.ticketSel = null; render(); } else if (boton.isConnected) boton.disabled = false;
}

// el boleto tomado vuela de la fila de espera a la de preparación con un sello
async function tomarPedido(id, boton) {
  const art = boton.closest('.ticket');
  const r0 = art?.getBoundingClientRect();
  let fantasma = null;
  if (art && !reducido()) {
    fantasma = art.cloneNode(true);
    fantasma.classList.remove('entra', 'seleccionado');
    fantasma.classList.add('ticket-vuelo');
    Object.assign(fantasma.style, { left: `${r0.left}px`, top: `${r0.top}px`, width: `${r0.width}px`, animation: 'none' });
    fantasma.querySelector('.cinta-siguiente')?.remove();
    fantasma.querySelector('.ticket-papel').insertAdjacentHTML('beforeend', '<span class="sello-tomado">Tomado</span>');
    document.body.appendChild(fantasma);
    fantasma.animate([{ transform: 'none' }, { transform: 'translateY(-14px) rotate(-2deg) scale(1.04)' }], { duration: 260, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'forwards' });
    art.style.visibility = 'hidden';
  }
  boton.disabled = true;
  S.ticketSel = id;
  S.ocultarTicket = fantasma ? id : null;
  const ok = await hacer(() => api('POST', `/api/pedidos/${id}/tomar`));
  const destino = $(`.ticket[data-id="${id}"]`);
  if (!fantasma) return;
  if (!ok || !destino) { fantasma.remove(); S.ocultarTicket = null; render(); return; }
  destino.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const r1 = destino.getBoundingClientRect();
  const dx = r1.left - r0.left;
  const dy = r1.top - r0.top;
  await fantasma.animate([
    { transform: 'translateY(-14px) rotate(-2deg) scale(1.04)' },
    { transform: `translate(${dx * 0.55}px, ${dy * 0.45 - 30}px) rotate(2deg) scale(1.05)`, offset: 0.5 },
    { transform: `translate(${dx}px, ${dy}px) rotate(0) scale(1)` },
  ], { duration: 820, easing: 'cubic-bezier(.45,.05,.25,1)', fill: 'forwards' }).finished.catch(() => {});
  fantasma.remove();
  S.ocultarTicket = null;
  const real = $(`.ticket[data-id="${id}"]`);
  if (real) {
    real.style.visibility = '';
    real.animate([{ transform: 'scale(1.03)' }, { transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.32,.72,0,1)' });
  }
}

function claseUrgencia(desde) { const m = minutosDesde(desde); const meta = tiemposMeta().cocina; return m >= meta ? 'tarde' : m >= meta * 0.6 ? 'medio' : ''; }
const mozoAtrasado = (listoEn) => minutosDesde(listoEn) >= tiemposMeta().mozo;
function tiempoTexto(desde, formato) {
  const m = minutosDesde(desde);
  if (formato === 'hace') return m < 1 ? 'recién' : `hace ${m} min`;
  if (m < 1) return 'recién';
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}
setInterval(() => {
  $$('[data-desde]').forEach((el) => {
    const d = Number(el.dataset.desde);
    el.textContent = tiempoTexto(d, el.dataset.formato);
    if (el.hasAttribute('data-urgencia')) el.className = `t-tiempo ${claseUrgencia(d)}`;
  });
  $$('[data-espera]').forEach((el) => {
    const calor = calorDe(Number(el.dataset.espera));
    el.style.setProperty('--calor', calor.toFixed(3));
    el.classList.toggle('estado-caliente', calor > 0.55);
  });
  const dem = $('#demoras');
  if (dem && S.datos) dem.innerHTML = franjaDemoras();
  $$('[data-listo]').forEach((el) => el.classList.toggle('atrasado', mozoAtrasado(Number(el.dataset.listo))));
}, 15000);

/* =========================================================
   CAJA
   ========================================================= */
function vistaCaja() {
  // solo lo que el mozo ya confirmó con el cliente
  const cuentas = S.cuentas.filter((c) => c.confirmada_en).sort((a, b) => a.confirmada_en - b.confirmada_en);
  const comiendo = S.cuentas.length - cuentas.length;
  if (!cuentas.some((c) => c.id === S.cajaSel)) S.cajaSel = cuentas[0]?.id ?? null;
  const sel = cuentas.find((c) => c.id === S.cajaSel);
  const clave = sel ? `${sel.id}:${sel.confirmada_en}:${sel.propina}` : '';
  if (S.propinaDe !== clave) { S.propinaDe = clave; S.propina = sel?.propina ? String(sel.propina) : ''; S.recibido = ''; S.posAparte = false; }
  return `
  <div class="barra-vista"><div>${titulo('Caja')}<div class="subtitulo">${comiendo ? `${plural(comiendo, 'mesa sigue', 'mesas siguen')} atendiéndose. Aparecen aquí cuando el mozo manda la cuenta` : 'Aquí aparecen las mesas que ya pidieron la cuenta'}</div></div></div>
  ${alertasPago(S.ventas?.alertas)}
  <div class="caja">
    <section>
      <h2>Por cobrar</h2>
      ${cuentas.length ? `<div class="lista-cuentas">${cuentas.map((c) => `
        <button class="cuenta-btn" aria-pressed="${c.id === S.cajaSel}" data-accion="sel-cuenta" data-id="${c.id}">
          <span class="cuenta-mesa">${c.mesa}</span>
          <span class="cuenta-info">${esc(nombreMozo(c.mozo_id))}${c.tarjeta?.activo ? '<br><b>Pagando con tarjeta</b>' : ''}</span>
          <span class="cuenta-total">${odo(`cuenta-${c.id}`, Math.max(0, aPagarDe(c, c.propina)))}</span>
        </button>`).join('')}</div>` : '<div class="vacio"><b>Nada por cobrar</b>Cuando un mozo mande una cuenta, aparecerá aquí.</div>'}
    </section>
    <section>${sel ? detalleCaja(sel) : ''}</section>
    ${resumenVentas()}
  </div>
  ${pantallaPago(sel)}`;
}
const nombreMozo = (id) => S.ventas?.mozos.find((m) => m.id === id)?.nombre || 'Sin mozo';

// el abono de la reserva ya está pagado. Negativo = hay que devolverle la diferencia
const aPagarDe = (c, propina = propinaActual()) => c.total + propina - (c.abono || 0);
const propinaActual = () => Math.max(0, Math.round(Number(S.propina) || 0));
const nombreTarjeta = (p) => ({ debit_card: 'Débito', credit_card: 'Crédito', qr: 'Código QR', voucher_card: 'Tarjeta de alimentación' }[p.tipo] || 'Tarjeta')
  + (p.ultimos ? ` terminada en ${p.ultimos}` : '');
const MOTIVOS_TARJETA = {
  rejected_by_issuer: 'El banco rechazó la tarjeta', insufficient_amount: 'La tarjeta no tiene saldo suficiente', card_disabled: 'La tarjeta está bloqueada',
  amount_limit_exceeded: 'El monto supera el límite de la tarjeta', high_risk: 'Mercado Pago lo rechazó por seguridad', bad_filled_card_data: 'Los datos de la tarjeta no son correctos',
  required_call_for_authorize: 'El cliente debe llamar a su banco para autorizarlo', max_attempts_exceeded: 'Se superó el número de intentos', invalid_installments: 'El número de cuotas no es válido',
  no_cobrado: 'Se marcó como no cobrado', sin_conexion: 'No había conexión con Mercado Pago',
};
function motivoTarjeta(p) {
  if (p.estado === 'cancelado' && p.detalle !== 'no_cobrado') return 'El cobro se canceló';
  if (p.estado === 'vencido') return 'Pasó el tiempo y nadie pagó';
  return MOTIVOS_TARJETA[p.detalle] || (p.estado === 'error' ? 'No se pudo enviar a la máquina' : 'El pago no se aprobó');
}

// el pago ya está guardado: el aviso se quita solo y caja sigue con la próxima mesa
const cerrarPagoOkSolo = (id) => setTimeout(() => { if (S.pagoOk?.id === id) { S.pagoOk = null; if (['caja', 'reservas'].includes(S.vista)) render(); } }, 8000);
// en celular el cobro puede quedar fuera de la pantalla
const verPago = () => $('.caja .pago')?.scrollIntoView({ block: 'center', behavior: reducido() ? 'auto' : 'smooth' });
// cambió un cobro con tarjeta: el servidor avisa en cuanto Mercado Pago responde
const MOTIVOS_QUITAR = { no_servido: 'No se sirvió', cliente: 'El cliente ya no lo quiso', error: 'Se anotó por error', cortesia: 'Cortesía de la casa' };
// quitar un plato pide el motivo, que es a la vez la confirmación
function pedirQuitar(cuentaId, platoId, precio) {
  const c = S.cuentas.find((x) => x.id === cuentaId);
  const it = c?.pedidos.flatMap((p) => p.items).find((i) => i.plato_id === platoId && i.precio === precio);
  if (!it) return;
  // si cocina todavía no lo empieza basta confirmar; si ya lo empezó, hay que decir por qué
  const sinEmpezar = c.pedidos.some((p) => p.estado === 'pendiente' && p.items.some((i) => i.plato_id === platoId && i.precio === precio));
  const boton = (texto, motivo, clase = 'btn-sec') => `<button class="btn ${clase}" data-accion="confirmar-quitar" data-id="${c.id}" data-plato="${platoId}" data-precio="${precio}" data-total="${c.total}" ${motivo ? `data-motivo="${motivo}"` : ''}>${texto}</button>`;
  abrirModal(`<div class="modal-cab"><h2>Eliminar 1 ${esc(it.nombre)}</h2><button class="cerrar" data-accion="cerrar-modal" aria-label="Cerrar">×</button></div>
    <div class="modal-cuerpo"><p class="quitar-monto">${c.total - precio > 0 ? `La cuenta de la mesa ${c.mesa} baja de ${clp(c.total)} a <b>${clp(c.total - precio)}</b>.` : `Es lo único de la mesa ${c.mesa}: queda libre, sin nada que cobrar.`}</p>
      ${sinEmpezar ? `<div class="motivos">${boton('Sí, eliminar', '', 'btn-peligro')}</div><p class="subtitulo">Cocina todavía no lo empieza y verá el cambio al instante.</p>`
        : `<div class="grupo-titulo">¿Por qué se elimina?</div>
      <div class="motivos">${Object.entries(MOTIVOS_QUITAR).map(([k, t]) => boton(t, k)).join('')}</div>
      <p class="subtitulo">Queda registrado con tu nombre y el dueño puede verlo.</p>`}</div>
    <div class="modal-pie"><button class="btn btn-sec" data-accion="cerrar-modal">No eliminar nada</button></div>`);
}
const listaQuitados = (lista, conMesa) => `<ul class="mov-lista">${lista.map((q) => `<li><span>${conMesa ? `Mesa ${q.mesa} · ` : ''}${esc(q.nombre)}<small>${MOTIVOS_QUITAR[q.motivo] || ''} · ${esc(q.quien || '')} · ${hora(q.creado_en)}</small></span><b>−${clp(q.precio)}</b></li>`).join('')}</ul>`;
async function cobrarAqui(c, metodo, propina, recibido = null) {
  const r = await hacer(() => api('POST', `/api/cuentas/${c.id}/cobrar`, { metodo, total: c.total, propina, recibido, abono: c.abono }));
  if (!r) return;
  const vuelto = recibido != null ? recibido - r.aPagar : 0;
  if (metodo === 'abono') toast(`Mesa ${c.mesa} cerrada con su abono${r.aPagar < 0 ? `. Devuelve ${clp(-r.aPagar)} en efectivo` : ''}`, 'ok', 9000);
  else toast(`Mesa ${c.mesa} cobrada: ${clp(r.aPagar)}${vuelto > 0 ? ` · vuelto ${clp(vuelto)}` : ''}`, 'ok', 6000);
  S.cajaSel = null; S.propinaDe = ''; render(); // la mesa siguiente carga su propia propina
}
function pagoCambio(d) {
  // el servidor puede repetir el mismo resultado: se avisa una sola vez
  const clave = `${d.id}:${d.estado}`;
  if (d.estado !== 'esperando' && pagoCambio.ultimo === clave) return;
  pagoCambio.ultimo = clave;
  const aqui = d.reserva ? S.vista === 'reservas' && S.reservaSel === d.reserva : S.vista === 'caja' && S.cajaSel === d.cuenta;
  if (d.estado === 'aprobado') {
    sonar('mozo');
    if (aqui) { S.pagoOk = { ...d, tipo: d.tarjeta }; if (!d.reserva) { S.cajaSel = null; S.propinaDe = ''; } render(); cerrarPagoOkSolo(d.id); }
    toast(`${d.quien}: pago aprobado por ${clp(d.monto)}`, 'ok', 8000);
  } else if (['rechazado', 'vencido', 'cancelado'].includes(d.estado)) {
    toast(`${d.quien}: ${motivoTarjeta(d).toLowerCase()}`, 'error', 8000);
    if (aqui) setTimeout(verPago, 700); // vuelve a la mesa para intentar de nuevo
  }
}

function pagoConfirmado(p) {
  return `<div class="pago placa pago-ok" role="status">
    <span class="pago-ok-marca" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
    <h3>Pago aprobado</h3>
    <strong class="pago-monto">${clp(p.monto)}</strong>
    <p>${esc(p.quien)} · ${esc(nombreTarjeta(p))}</p>
    ${p.reserva ? '<p>La reserva quedó confirmada.</p>' : ''}
    ${p.propina ? `<p>Incluye ${clp(p.propina)} de propina, que ya está en el fondo de los mozos.</p>` : ''}
    <p class="subtitulo">Guardado. No tienes que hacer nada más.</p>
    <button class="btn btn-sec" data-accion="cerrar-pago-ok">Cerrar aviso</button>
  </div>`;
}
// ocupa toda la pantalla mientras la máquina cobra: primero espera, después muestra el resultado
function pantallaPago(sel) {
  let dentro = '';
  if (S.pagoOk) dentro = pagoConfirmado(S.pagoOk);
  else if (S.enviandoTarjeta) dentro = pagoEnCurso(S.enviandoTarjeta);
  else if (sel?.tarjeta?.activo && S.esperaMin !== sel.tarjeta.id) dentro = pagoEnCurso(sel);
  return dentro ? `<div class="pantalla-pago ${$('.pantalla-pago') ? '' : 'entra'}" role="dialog" aria-modal="true" aria-label="Pago con tarjeta">${dentro}</div>` : '';
}
function alertasPago(alertas) {
  return (alertas || []).map((x) => `<div class="mensaje error alerta-pago" role="alert">
    <div>${x.alerta === 'duplicado'
      ? `<b>Revisa este cobro: ${esc(x.quien)}.</b> Mercado Pago cobró ${clp(x.monto)} (${fechaHora(x.creado_en)}), pero ya se había pagado de otra forma, se canceló o cambió. Si es un cobro de más, devuélvelo desde la app de Mercado Pago.`
      : `<b>Revisa este cobro: ${esc(x.quien)}.</b> Se marcó como pagado con tarjeta (${clp(x.monto)}, ${fechaHora(x.creado_en)}), pero Mercado Pago dice que ese pago no se hizo.`}</div>
    <button class="btn btn-sec" data-accion="alerta-vista" data-id="${x.id}">Ya lo revisé</button>
  </div>`).join('');
}

// mientras la máquina cobra: la pantalla queda en este estado hasta tener el resultado
function pagoEnCurso(c, aparte = false) {
  const p = c.tarjeta;
  const revisar = p.porRevisar;
  const paso = p.estado === 'creando' ? 'Enviando el cobro a la máquina…'
    : p.cancelando || p.detalle === 'cancellation_requested' ? 'Cancelando en la máquina…'
      : 'Esperando el pago en la máquina';
  return `<div class="pago placa pago-curso" role="status">
    <h3>${revisar ? 'Mira la máquina' : paso}</h3>
    <strong class="pago-monto">${clp(p.monto)}</strong>
    <p>${esc(c.quien || `Mesa ${c.mesa}`)}${p.propina ? ` · incluye ${clp(p.propina)} de propina` : ''}</p>
    ${revisar ? `
      <div class="mensaje error"><b>${p.sinContacto ? 'Mercado Pago no responde.' : p.detalle === 'monto_distinto' ? 'El monto pagado no coincide.' : 'Mercado Pago no pudo confirmar el resultado.'}</b>
        Revisa en la máquina o en la app de Mercado Pago si el pago de ${clp(p.monto)} salió aprobado. Confirma solo si lo ves aprobado.</div>
      <div class="acciones-pago">
        <button class="btn btn-peligro" data-accion="tarjeta-resolver" data-id="${p.id}" data-ok="0">No se cobró</button>
        <button class="btn btn-verde" data-accion="tarjeta-resolver" data-id="${p.id}" data-ok="1">Salió aprobado</button>
      </div>` : `
      <div class="riel-espera" aria-hidden="true"><i></i></div>
      <p class="subtitulo">El cliente pasa su tarjeta y el pago se guarda solo. Si no aparece en la máquina, toca <b>Actualizar</b> en ella.</p>
      ${p.id ? `<button class="btn btn-sec" data-accion="tarjeta-cancelar" data-id="${p.id}" ${p.cancelando ? 'disabled' : ''}>Cancelar cobro</button>` : ''}`}
    ${!p.id ? '' : aparte ? `<button class="btn-texto" data-accion="espera-abrir">Ver en pantalla completa</button>` : `<button class="btn-texto" data-accion="espera-aparte" data-id="${p.id}">${c.quien ? 'Seguir con otra cosa' : 'Atender otra mesa'} mientras tanto</button>`}
  </div>`;
}

const sugeridosPago = (aPagar) => [...new Set([1000, 5000, 10000, 20000].map((m) => Math.ceil(aPagar / m) * m))].filter((v) => v > aPagar).slice(0, 3);
const rapidosPago = (aPagar) => `<button class="btn btn-sec" data-accion="recibido" data-monto="${aPagar}">Exacto</button>
  ${sugeridosPago(aPagar).map((v) => `<button class="btn btn-sec" data-accion="recibido" data-monto="${v}">${clp(v)}</button>`).join('')}`;
const conMaquina = () => (S.vista === 'reservas' ? S.reservas : S.ventas)?.maquina && !S.posAparte;
function resumenAPagar(c) {
  const p = propinaActual();
  const falta = aPagarDe(c);
  return `<span>${p || c.abono ? `Cuenta ${clp(c.total)}${p ? ` + propina ${clp(p)}` : ''}${c.abono ? ` − abono ${clp(c.abono)}` : ''}` : 'Total a pagar'}</span><strong>${clp(Math.max(0, falta))}</strong>`;
}
const textoEfectivo = (c) => `Cobrar en efectivo ${clp(aPagarDe(c))}`;
const textoTarjeta = (c) => `Cobrar con tarjeta ${clp(aPagarDe(c))}`;
const cubierta = (c) => c.abono > 0 && aPagarDe(c) <= 0; // el abono alcanza para todo
const textoCubierta = (c) => (aPagarDe(c) < 0 ? `Devolver ${clp(-aPagarDe(c))} y cerrar` : 'Cerrar la cuenta');
const propinaExcesiva = (c) => propinaActual() > c.total;
const puedeTarjeta = (c) => !S.enviandoTarjeta && !propinaExcesiva(c);
const puedeEfectivo = (c) => puedeTarjeta(c) && (S.recibido === '' || Number(S.recibido) >= aPagarDe(c));

// actualiza los montos mientras se escribe, sin redibujar la vista
function actualizarPago() {
  const c = S.cuentas.find((x) => x.id === S.cajaSel);
  if (!c) return;
  const aPagar = aPagarDe(c);
  if (cubierta(c) !== !!$('#btn-cubierta')) { render(); return; }
  const poner = (sel, html) => { const el = $(sel); if (el) el.innerHTML = html; return el; };
  poner('#a-pagar', resumenAPagar(c));
  poner('#rapidos-pago', rapidosPago(aPagar));
  const vu = poner('#vuelto', vueltoHtml(aPagar));
  vu?.classList.toggle('falta', S.recibido !== '' && Number(S.recibido) < aPagar);
  const rec = $('#recibido');
  if (rec) rec.placeholder = aPagar;
  const ay = $('#propina-ayuda');
  if (ay) ay.hidden = !propinaExcesiva(c);
  $$('[data-accion="propina"]').forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.monto) === propinaActual()));
  const cub = $('#btn-cubierta');
  if (cub) { cub.disabled = propinaExcesiva(c); cub.textContent = textoCubierta(c); }
  const efe = $('#btn-cobrar');
  if (efe) { efe.disabled = !puedeEfectivo(c); efe.textContent = textoEfectivo(c); }
  const tar = $('#btn-tarjeta');
  if (tar) { tar.disabled = !puedeTarjeta(c); tar.textContent = textoTarjeta(c); }
}

function detalleCaja(c) {
  const enCurso = c.tarjeta?.activo;
  if (enCurso) return pagoEnCurso(c, true);
  const fallido = c.tarjeta && c.tarjeta.estado !== 'aprobado' ? c.tarjeta : null;
  const aPagar = aPagarDe(c);
  const mozos = S.ventas?.mozos || [];
  return `
    <div class="pago placa">
      <div class="caja-cab"><h3>Mesa ${c.mesa}</h3>
        <label class="caja-mozo">Atendió <select data-cuenta-mozo="${c.id}">${mozos.some((m) => m.id === c.mozo_id) ? '' : '<option value="" selected disabled>Elige el mozo</option>'}
          ${mozos.map((m) => `<option value="${m.id}" ${m.id === c.mozo_id ? 'selected' : ''}>${esc(m.nombre)}</option>`).join('')}</select></label></div>
      <details class="caja-mas caja-platos" data-mas="platos" ${S.platosCerrados ? '' : 'open'}><summary>Platos de la cuenta</summary>${platosDeCuenta(c, true)}</details>
      <div class="a-pagar" id="a-pagar">${resumenAPagar(c)}</div>
      ${fallido ? `<div class="mensaje error" role="status"><b>${esc(motivoTarjeta(fallido))}.</b> No se cobraron los ${clp(fallido.monto)}. Intenta de nuevo o usa otro método.</div>` : ''}
      ${cubierta(c) ? `<p class="aviso-suave">${aPagar < 0 ? `El abono de la reserva es mayor que la cuenta: devuélvele <b>${clp(-aPagar)}</b> en efectivo.` : 'El abono de la reserva cubre toda la cuenta.'}</p>
      <button class="btn btn-verde btn-cobrar" id="btn-cubierta" data-accion="cobrar-cubierta" data-id="${c.id}" ${propinaExcesiva(c) ? 'disabled' : ''}>${textoCubierta(c)}</button>` : `
      <button class="btn btn-principal btn-cobrar" data-accion="cobrar-tarjeta" data-id="${c.id}" id="btn-tarjeta" ${puedeTarjeta(c) ? '' : 'disabled'}>${textoTarjeta(c)}</button>
      ${conMaquina() ? '' : `<p class="subtitulo">${S.ventas?.maquina ? 'Usando otro terminal' : 'Falta elegir la máquina de Mercado Pago'}: cobra en otro terminal y toca el botón cuando salga aprobado.${!S.ventas?.maquina && esDueno() ? ' <a href="#pagos">Conectarla ahora</a>.' : !S.ventas?.maquina ? ' El dueño la conecta en Local → Pagos.' : ''}</p>`}
      <div class="separa-pago"><span>o en efectivo</span></div>
      <label class="campo">Con cuánto paga
        <input id="recibido" class="entrada" data-campo="recibido" type="number" inputmode="numeric" min="0" step="100" placeholder="${aPagar}" value="${esc(S.recibido)}">
      </label>
      <div class="rapidos" id="rapidos-pago">${rapidosPago(aPagar)}</div>
      <div class="vuelto ${S.recibido !== '' && Number(S.recibido) < aPagar ? 'falta' : ''}" id="vuelto">${vueltoHtml(aPagar)}</div>
      <button class="btn btn-verde btn-cobrar" data-accion="cobrar" data-id="${c.id}" id="btn-cobrar" ${puedeEfectivo(c) ? '' : 'disabled'}>${textoEfectivo(c)}</button>`}
      <details class="caja-mas" ${S.cajaMas ? 'open' : ''}><summary>Corregir la propina o reimprimir</summary>
        <label class="campo">Propina<input id="propina" class="entrada" data-campo="propina" type="number" inputmode="numeric" min="0" step="100" placeholder="0" value="${esc(S.propina)}"></label>
        <small class="campo-ayuda falta-texto" id="propina-ayuda" ${propinaExcesiva(c) ? '' : 'hidden'}>La propina es mayor que la cuenta. Revisa el monto.</small>
        <div class="acciones-mp"><button class="btn btn-sec" data-accion="imprimir" data-id="${c.id}">Imprimir otra vez</button>
          <button class="btn btn-sec" data-accion="reabrir-cuenta" data-id="${c.id}">Devolver al mozo</button></div>
        ${S.ventas?.maquina ? `<button class="btn-texto" data-accion="pos-aparte">${S.posAparte ? 'Volver a la máquina de Mercado Pago' : 'La máquina falla: usar otro terminal'}</button>` : ''}
      </details>
    </div>`;
}

function vueltoHtml(total) {
  if (S.recibido === '') return '<span>Vuelto</span><strong>—</strong>';
  const v = Number(S.recibido) - total;
  return v >= 0 ? `<span>Vuelto</span><strong>${clp(v)}</strong>` : `<span>Falta</span><strong>${clp(-v)}</strong>`;
}

function tablaMozos(lista) {
  if (!lista?.length) return '<p class="subtitulo">Aún no hay cuentas cobradas.</p>';
  return `<ul class="mov-lista mozos-dia">${lista.map((m) => `<li><span>${esc(m.nombre)}<small>${plural(m.mesas, 'mesa', 'mesas')} · propinas ${clp(m.propinas)}</small></span><b>${clp(m.ventas)}</b></li>`).join('')}</ul>`;
}
function resumenVentas() {
  const v = S.ventas;
  if (!v) return '<aside class="ventas"><h2>Cobrado hoy</h2></aside>';
  return `<aside class="ventas">
    <h2>Cobrado hoy</h2>
    <div class="ventas-total">${odo('ventas-hoy', v.total, true)}</div>
    <div class="ventas-sub">${plural(v.cuentas, 'cuenta cobrada', 'cuentas cobradas')}</div>
    <h3 class="ventas-mozos">Cómo va cada mozo</h3>
    ${tablaMozos(v.porMozo)}
    <details class="caja-mas" ${S.ventasMas ? 'open' : ''} data-mas="ventas"><summary>Más detalles</summary>
      <div class="ventas-metodos">${Object.entries(METODOS).map(([k, m]) => `<div><span>${m.t}</span><b>${clp(v.porMetodo[k] || 0)}</b></div>`).join('')}
        ${v.abonos ? `<div><span>Ya pagado con abonos</span><b>${clp(v.abonos)}</b></div>` : ''}
        <div><span>Propinas (aparte)</span><b>${clp(v.propinas)}</b></div></div>
      ${v.reservas.lista.length || v.reservas.devueltos.length ? `<h3 class="ventas-mozos">Abonos de reservas de hoy</h3>${movimientosReservas(v.reservas)}` : ''}
      <div class="fondo-caja"><div><span>Fondo de propinas</span><b>${odo('fondo-caja', v.fondo)}</b></div>
        <button class="btn btn-sec" data-accion="propina-suelta">Agregar propina</button></div>
      ${v.pagadas.length ? `<ul class="ventas-lista">${v.pagadas.map((c) => `<li><span>${hora(c.pagada_en)} · Mesa ${c.mesa} · ${esc(medioPago(c))}${c.propina ? `<small>+ ${clp(c.propina)} de propina</small>` : ''}</span><b>${clp(c.total)}</b></li>`).join('')}</ul>` : ''}
    </details>
  </aside>`;
}

/* =========================================================
   RESERVAS CON ABONO (caja y dueño)
   ========================================================= */
const ESTADO_RESERVA = { pendiente: 'Falta el abono', confirmada: 'Confirmada', llego: 'En la mesa', no_llego: 'No llegó', cancelada: 'Cancelada' };
const MEDIO_ABONO = { efectivo: 'efectivo', tarjeta: 'tarjeta', transferencia: 'transferencia' };
const medioAbono = (r) => MEDIO_ABONO[r.abono_metodo || 'transferencia'];
const medioDevuelto = (r) => ({ efectivo: 'en efectivo', mercado_pago: 'a su tarjeta' }[r.devuelto_metodo] || 'por transferencia');
const estadoReserva = (r) => (r.atendida ? 'Atendida' : ESTADO_RESERVA[r.estado]);
const totalItems = (items) => items.reduce((s, i) => s + i.precio * i.cantidad, 0);
const reservaSel = () => S.reservas?.lista.find((r) => r.id === S.reservaSel);
const mesaLibre = (m) => !m.cuenta_id && !m.reserva;
function diaReserva(ms) {
  const dia = fechaIso(ms);
  const hoy = fechaIso(ahora());
  if (dia === hoy) return 'Hoy';
  if (dia === moverDia(hoy, 1)) return 'Mañana';
  return mayuscula(new Date(ms).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' }));
}
const filaReserva = (r) => `<button class="cuenta-btn reserva-btn" aria-pressed="${r.id === S.reservaSel}" data-accion="sel-reserva" data-id="${r.id}">
    <span class="reserva-hora">${hora(r.en)}</span>
    <span class="cuenta-info"><b>${esc(r.nombre)}</b>${plural(r.personas, 'persona', 'personas')}${r.mesa ? ` · mesa ${r.mesa}` : ''}</span>
    <span class="etq ${r.estado === 'pendiente' ? 'etq-aviso' : ''}">${estadoReserva(r)}</span>
  </button>`;
function vistaReservas() {
  const d = S.reservas;
  const cab = `<div class="barra-vista"><div>${titulo('Reservas')}<div class="subtitulo">La mesa queda confirmada cuando el cliente paga su abono. Se descuenta solo al cobrar.</div></div>
    <button class="btn btn-principal" data-accion="nueva-reserva">Nueva reserva</button></div>`;
  if (!d) return `${cab}<div class="vacio"><b>Cargando…</b></div>`;
  const cerrada = (r) => r.atendida || ['no_llego', 'cancelada'].includes(r.estado) || (r.estado === 'pendiente' && fechaIso(r.en) < fechaIso(ahora()));
  const activas = d.lista.filter((r) => !cerrada(r));
  const pasadas = d.lista.filter(cerrada);
  const sel = reservaSel();
  const dias = new Map();
  for (const r of activas) { const k = diaReserva(r.en); if (!dias.has(k)) dias.set(k, []); dias.get(k).push(r); }
  return `${cab}${alertasPago(d.alertas)}
  <div class="caja reservas">
    <section>
      ${dias.size ? [...dias].map(([dia, rs]) => `<h2 class="reserva-dia">${esc(dia)}</h2><div class="lista-cuentas">${rs.map(filaReserva).join('')}</div>`).join('')
        : '<div class="vacio"><b>No hay reservas</b>Toca “Nueva reserva” para anotar la primera.</div>'}
      ${pasadas.length ? `<details class="caja-mas" data-mas="reservas" ${S.reservasMas ? 'open' : ''}><summary>Anteriores y canceladas</summary>
        <div class="lista-cuentas">${pasadas.map((r) => `<small class="reserva-fecha">${diaReserva(r.en)}</small>${filaReserva(r)}`).join('')}</div></details>` : ''}
    </section>
    <section id="reserva-detalle">${sel ? detalleReserva(sel) : activas.length ? '<div class="vacio"><b>Elige una reserva</b>Aquí verás su abono, lo que pidió y a qué mesa va.</div>' : ''}</section>
  </div>
  ${pantallaPago(sel && { quien: `Reserva de ${sel.nombre}`, tarjeta: sel.tarjeta })}`;
}
function detalleReserva(r) {
  const quien = `Reserva de ${r.nombre}`;
  if (r.tarjeta?.activo) return pagoEnCurso({ quien, tarjeta: r.tarjeta }, true);
  const editable = ['pendiente', 'confirmada'].includes(r.estado);
  const datos = [
    ['Cuándo', `${diaReserva(r.en)}, ${hora(r.en)}`], ['Personas', r.personas], ['Mesa', r.mesa || 'Se elige al llegar'],
    ...(r.telefono ? [['Teléfono', `<a href="tel:${esc(r.telefono.replace(/[^\d+]/g, ''))}">${esc(r.telefono)}</a>`]] : []),
    ...(r.abonado_en ? [['Abono', `${clp(r.abono)} · ${medioAbono(r)}`], ['Pagado', `${fechaHora(r.abonado_en)}${r.cajero ? `, anotó ${esc(r.cajero)}` : ''}`]] : []),
    ...(r.devuelto ? [['Devuelto', `${clp(r.devuelto)} ${medioDevuelto(r)}`]] : []),
  ];
  return `<div class="pago placa">
    <div class="caja-cab"><h3>${esc(r.nombre)}</h3><span class="etq ${r.estado === 'pendiente' ? 'etq-aviso' : ''}">${estadoReserva(r)}</span></div>
    <dl class="datos-cobro">${datos.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    ${r.nota ? `<div class="t-nota">${esc(r.nota)}</div>` : ''}
    ${r.items.length ? `<div><div class="grupo-titulo">Dejó pedido · ${clp(totalItems(r.items))}</div>
      <ul class="cuenta-platos">${r.items.map((i) => `<li><span><b>${i.cantidad}×</b> ${esc(i.nombre)}</span><b>${clp(i.precio * i.cantidad)}</b></li>`).join('')}</ul></div>`
      : '<p class="subtitulo">Pide al llegar.</p>'}
    ${r.estado === 'pendiente' ? abonoReserva(r) : ''}
    ${['confirmada', 'no_llego'].includes(r.estado) ? llegadaReserva(r) : ''}
    ${r.estado === 'llego' && !r.atendida ? `<p class="aviso-suave">${r.conBoletos ? `Sus pedidos están en la mesa ${r.mesa}.` : `Está en la mesa ${r.mesa} y el mozo puede tomar su pedido.`} El abono se descuenta al cobrar.</p>
      ${r.conBoletos ? '' : `<button class="btn btn-sec" data-accion="reserva-deshacer" data-id="${r.id}">Deshacer la llegada</button>`}` : ''}
    ${editable || r.estado === 'no_llego' ? `<div class="acciones-mp">
      ${editable ? `<button class="btn btn-sec" data-accion="editar-reserva" data-id="${r.id}">Cambiar datos</button>` : ''}
      ${r.estado === 'confirmada' && r.en < ahora() ? `<button class="btn btn-sec" data-accion="reserva-no-llego" data-id="${r.id}">No llegó</button>` : ''}
      <button class="btn btn-peligro" data-accion="cancelar-reserva" data-id="${r.id}">${r.estado === 'no_llego' ? 'Devolver el abono' : 'Cancelar reserva'}</button></div>` : ''}
  </div>`;
}
function abonoReserva(r) {
  const fallido = r.tarjeta && r.tarjeta.estado !== 'aprobado' ? r.tarjeta : null;
  return `<div class="a-pagar"><span>Abono por pagar</span><strong>${clp(r.abono)}</strong></div>
    ${fallido ? `<div class="mensaje error" role="status"><b>${esc(motivoTarjeta(fallido))}.</b> No se cobraron los ${clp(fallido.monto)}. Intenta de nuevo o usa otro método.</div>` : ''}
    <button class="btn btn-principal btn-cobrar" data-accion="abono-tarjeta" data-id="${r.id}" ${S.enviandoTarjeta ? 'disabled' : ''}>Cobrar abono con tarjeta</button>
    ${conMaquina() ? '' : `<p class="subtitulo">${S.reservas?.maquina ? 'Usando otro terminal' : 'La máquina de Mercado Pago no está conectada'}: cobra en otro terminal y toca el botón cuando salga aprobado.</p>`}
    <button class="btn btn-verde btn-cobrar" data-accion="abono-efectivo" data-id="${r.id}">Recibir abono en efectivo</button>
    <button class="btn btn-sec btn-ancho" data-accion="abono-listo" data-id="${r.id}">El abono ya está pagado</button>
    ${S.reservas?.maquina ? `<button class="btn-texto" data-accion="pos-aparte">${S.posAparte ? 'Volver a la máquina de Mercado Pago' : 'La máquina falla: usar otro terminal'}</button>` : ''}`;
}
function llegadaReserva(r) {
  const libres = S.datos.mesas.filter(mesaLibre);
  const suya = S.datos.mesas.find((m) => m.id === r.mesa_id);
  const elegida = libres.some((m) => m.id === S.mesaLlegada) ? S.mesaLlegada : libres.find((m) => m.id === r.mesa_id)?.id;
  const hoy = fechaIso(r.en) <= fechaIso(ahora());
  if (!hoy) return '';
  return `${suya && !mesaLibre(suya) ? `<p class="aviso-suave">La mesa ${suya.numero} todavía está ocupada. Espera a que se libere o elige otra.</p>` : ''}
    <label class="campo" for="reserva-mesa">Se sientan en<select id="reserva-mesa" data-mesa-llegada>
      ${elegida ? '' : '<option value="" selected disabled>Elige una mesa libre</option>'}
      ${libres.map((m) => `<option value="${m.id}" ${m.id === elegida ? 'selected' : ''}>Mesa ${m.numero}${m.proxima && m.proxima.id !== r.id ? ` (reservada ${hora(m.proxima.en)})` : ''}</option>`).join('')}</select></label>
    <button class="btn btn-verde btn-cobrar" data-accion="reserva-llego" data-id="${r.id}">${r.items.length ? 'Ya llegó: enviar a cocina' : 'Ya llegó'}</button>`;
}
async function recibirReserva(id, mesa_id, nombre) {
  const r = await hacer(() => api('POST', `/api/reservas/${id}/llegada`, { mesa_id }));
  if (!r) return;
  toast(`${nombre} en la mesa ${r.mesa}${r.enviado ? '. Su pedido ya está en cocina' : ''}`, 'ok', 6000);
  if (r.agotados.length) toast(`Se agotó y no fue a cocina: ${r.agotados.join(', ')}. Avísale al cliente.`, 'error', 15000);
}
// aviso para el mozo dentro de la mesa
const notaReserva = (r) => (r.nota ? `<div class="t-nota">${esc(r.nota)}</div>` : '');
function avisoReservaMesa(mesa) {
  if (mesa.reserva) return `<div class="aviso-reserva placa"><div><b>Reserva de ${esc(mesa.reserva.nombre)}</b><small>${plural(mesa.reserva.personas, 'persona', 'personas')} · abonó ${clp(mesa.reserva.abono)}, se descuenta de la cuenta</small>${notaReserva(mesa.reserva)}</div></div>`;
  const p = mesa.proxima;
  if (!p) return '';
  return `<div class="aviso-reserva placa"><div><b>Reservada a las ${hora(p.en)}</b><small>${esc(p.nombre)}, ${plural(p.personas, 'persona', 'personas')}${p.conPedido ? '. Ya dejó su pedido' : ''}</small>${notaReserva(p)}</div>
    ${mesaLibre(mesa) ? `<button class="btn btn-verde" data-accion="reserva-llego" data-id="${p.id}" data-mesa="${mesa.id}" data-nombre="${esc(p.nombre)}">Ya llegó</button>` : ''}</div>`;
}

/* --- crear o cambiar una reserva --- */
function formReserva(r) {
  S.formReserva = { id: r?.id || null, items: (r?.items || []).map((i) => ({ ...i })), antes: !!r?.items.length, buscar: '', pagada: !!r?.abonado_en };
  const en = r ? new Date(r.en) : null;
  abrirModal(`<form id="form-reserva" autocomplete="off">
    <div class="modal-cab"><h2>${r ? 'Cambiar reserva' : 'Nueva reserva'}</h2><button type="button" class="cerrar" data-accion="cerrar-modal" aria-label="Cerrar">×</button></div>
    <div class="modal-cuerpo">
      <label class="campo">A nombre de<input name="nombre" required maxlength="80" value="${esc(r?.nombre || '')}" ${r ? '' : 'autofocus'}></label>
      <div class="form-linea">
        <label class="campo">Día<input name="fecha" type="date" required min="${fechaIso(ahora())}" value="${r ? fechaIso(r.en) : fechaIso(ahora())}"></label>
        <label class="campo">Hora<input name="hora" type="time" required value="${en ? `${String(en.getHours()).padStart(2, '0')}:${String(en.getMinutes()).padStart(2, '0')}` : ''}"></label>
      </div>
      <div class="form-linea">
        <label class="campo">Personas<input name="personas" type="number" inputmode="numeric" min="1" max="200" required value="${r?.personas || 2}"></label>
        <label class="campo">Mesa<select name="mesa_id"><option value="">Elegir al llegar</option>${S.datos.mesas.map((m) => `<option value="${m.id}" ${m.id === r?.mesa_id ? 'selected' : ''}>Mesa ${m.numero}</option>`).join('')}</select></label>
      </div>
      <label class="campo">Teléfono (opcional)<input name="telefono" type="tel" inputmode="tel" maxlength="20" value="${esc(r?.telefono || '')}"></label>
      <div><div class="grupo-titulo">¿Qué van a pedir?</div>
        <div id="reserva-modo"></div><div id="reserva-pedido"></div></div>
      <label class="campo">Nota (opcional)<textarea name="nota" rows="2" maxlength="200" placeholder="Ej.: cumpleaños, alergia a los mariscos">${esc(r?.nota || '')}</textarea></label>
      ${S.formReserva.pagada ? `<p class="aviso-suave">El abono de ${clp(r.abono)} ya está pagado y no cambia.</p>` : `<div>
        <label class="campo">Abono<input id="reserva-abono" name="abono" type="number" inputmode="numeric" min="100" max="5000000" step="1" required value="${r?.abono || ''}" placeholder="10000"></label>
        <div class="rapidos" id="reserva-rapidos"></div></div>
        <label class="campo">¿Ya pagó el abono?<select name="abonado"><option value="">Todavía no</option><option value="transferencia">Sí, por transferencia</option><option value="efectivo">Sí, en efectivo</option><option value="tarjeta">Sí, con tarjeta</option></select></label>`}
    </div>
    <div class="modal-pie"><button type="button" class="btn btn-sec" data-accion="cerrar-modal">Volver</button>
      <button type="submit" class="btn btn-principal">${S.formReserva.pagada ? 'Guardar cambios' : 'Guardar reserva'}</button></div>
  </form>`, 'ancho');
  pintarPedidoReserva();
}
// solo redibuja la parte del pedido: lo ya escrito en el formulario no se toca
function pintarPedidoReserva() {
  const f = S.formReserva;
  if (!f || !$('#reserva-modo')) return;
  $('#reserva-modo').innerHTML = segmentos('reserva-modo', f.antes ? 'antes' : 'llegar', [['llegar', 'Piden al llegar'], ['antes', 'Dejan el pedido']], 'Cuándo piden');
  $('#reserva-pedido').innerHTML = f.antes ? `
    <div id="reserva-elegidos"></div>
    <input id="reserva-buscar" class="entrada" data-campo="reserva-buscar" type="search" autocomplete="off" placeholder="Buscar plato o bebida" aria-label="Buscar plato o bebida" value="${esc(f.buscar)}">
    <div class="reserva-carta" id="reserva-carta"></div>` : '<p class="subtitulo">El mozo toma el pedido cuando estén en la mesa.</p>';
  pintarElegidosReserva();
  pintarCartaReserva();
}
function pintarElegidosReserva() {
  const f = S.formReserva;
  const total = f.antes ? totalItems(f.items) : 0;
  const el = $('#reserva-elegidos');
  if (el) {
    el.innerHTML = f.items.length ? `<ul class="reserva-lineas">${f.items.map((i, n) => `<li>
        <span class="cant"><button type="button" data-accion="reserva-menos" data-i="${n}" aria-label="Quitar un ${esc(i.nombre)}">−</button><b>${i.cantidad}</b><button type="button" data-accion="reserva-mas" data-i="${n}" aria-label="Agregar un ${esc(i.nombre)}">+</button></span>
        <span>${esc(i.nombre)}</span><b>${clp(i.precio * i.cantidad)}</b></li>`).join('')}</ul>
      <div class="a-pagar"><span>Total del pedido</span><strong>${clp(total)}</strong></div>` : '<p class="subtitulo">Toca los platos que van a querer. Salen a cocina cuando marques que llegaron.</p>';
  }
  const rapidos = $('#reserva-rapidos');
  const boton = (monto, t) => `<button type="button" class="btn btn-sec" data-accion="reserva-monto" data-monto="${monto}">${t}</button>`;
  if (rapidos) rapidos.innerHTML = total >= 200 ? boton(Math.ceil(total / 200) * 100, `Mitad ${clp(Math.ceil(total / 200) * 100)}`) + boton(total, `Todo ${clp(total)}`)
    : [5000, 10000, 20000].map((m) => boton(m, clp(m))).join('');
}
function pintarCartaReserva() {
  const el = $('#reserva-carta');
  if (!el) return;
  const orden = new Map(S.datos.categorias.map((c, n) => [c.id, n]));
  const platos = (paraBuscar(S.formReserva.buscar) ? buscarPlatos(S.formReserva.buscar) : [...S.datos.platos].sort((a, b) => orden.get(a.categoria_id) - orden.get(b.categoria_id))).filter((p) => p.disponible);
  el.innerHTML = platos.length ? platos.map((p) => `<button type="button" data-accion="reserva-plato" data-id="${p.id}"><span>${esc(p.nombre)}</span><b>${clp(p.precio)}</b></button>`).join('') : '<p class="subtitulo">No hay platos con ese nombre.</p>';
}
const verDetalleReserva = () => { if (matchMedia('(max-width: 760px)').matches) $('#reserva-detalle')?.scrollIntoView({ block: 'start', behavior: reducido() ? 'auto' : 'smooth' }); };
function pedirCancelarReserva(r) {
  const boton = (texto, extra, clase = 'btn-sec') => `<button class="btn ${clase}" data-accion="confirmar-cancelar-reserva" data-id="${r.id}" ${extra}>${texto}</button>`;
  const noLlego = r.estado === 'no_llego';
  abrirModal(`<div class="modal-cab"><h2>${noLlego ? 'Devolver el abono' : 'Cancelar la reserva'}</h2><button class="cerrar" data-accion="cerrar-modal" aria-label="Cerrar">×</button></div>
    <div class="modal-cuerpo"><p class="quitar-monto">${esc(r.nombre)}, ${diaReserva(r.en).toLowerCase()} a las ${hora(r.en)}.${r.abonado_en ? ` Abonó <b>${clp(r.abono)}</b> ${r.abono_metodo ? 'con' : 'por'} ${medioAbono(r)}.` : ''}</p>
      ${r.abonado_en ? `<div class="motivos">
        ${boton('Devolver en efectivo', 'data-metodo="efectivo"')}
        ${r.abono_metodo === 'tarjeta' ? boton('Devolver a su tarjeta', 'data-metodo="mercado_pago"') : ''}
        ${r.abono_metodo ? '' : boton('Devolver por transferencia', 'data-metodo="transferencia"')}
        ${noLlego ? '' : boton('Cancelar sin devolver', 'data-metodo=""', 'btn-peligro')}</div>
        <p class="subtitulo">${r.abono_metodo === 'tarjeta' ? 'La devolución a la tarjeta se hace en la app de Mercado Pago o en el terminal que usaste. Aquí solo queda anotada.' : !r.abono_metodo ? 'Haz la devolución desde tu banco o entrega el dinero de la caja.' : 'Entrega el dinero de la caja. Aquí queda anotado.'}</p>`
        : `<div class="motivos">${boton('Sí, cancelar', 'data-metodo=""', 'btn-peligro')}</div>`}</div>
    <div class="modal-pie"><button class="btn btn-sec" data-accion="cerrar-modal">Volver</button></div>`);
}
// abonos que entraron y salieron en el día: no son ventas hasta que el cliente viene
function movimientosReservas(r) {
  return `<ul class="mov-lista">${r.lista.map((x) => `<li><span>${esc(x.nombre)}<small>${mayuscula(medioAbono(x))}, ${hora(x.abonado_en)} · reserva para ${diaReserva(x.en).toLowerCase()}</small></span><b>${clp(x.abono)}</b></li>`).join('')}
    ${r.devueltos.map((x) => `<li><span>${esc(x.nombre)}<small>Devuelto ${medioDevuelto(x)}, ${hora(x.devuelto_en)}</small></span><b>−${clp(x.devuelto)}</b></li>`).join('')}</ul>`;
}

/* =========================================================
   DUEÑO · COBROS (cada pago del día y su detalle)
   ========================================================= */
const fechaIso = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const moverDia = (iso, n) => { const [a, m, d] = iso.split('-').map(Number); return fechaIso(new Date(a, m - 1, d + n)); };
const medioPago = (c) => (c.metodo_pago === 'tarjeta' ? nombreTarjeta(c) : c.metodo_pago ? 'Efectivo' : 'Abono de reserva');
const filaCobro = (c) => `<li><button data-accion="ver-cobro" data-id="${c.id}" aria-label="Ver el cobro de la mesa ${c.mesa}, ${clp(c.total + c.propina)}">
  <span><b>Mesa ${c.mesa}</b><small>${hora(c.pagada_en)} · ${esc(medioPago(c))}${c.mozo ? ` · ${esc(c.mozo)}` : ''}</small></span><strong>${clp(c.total + c.propina)}</strong></button></li>`;
function vistaCobros() {
  const hoy = fechaIso(ahora());
  const dia = S.diaCobros || hoy;
  const [a, m, d] = dia.split('-').map(Number);
  const r = S.cobros?.dia === dia ? S.cobros : null;
  const lista = (r?.cobros || []).filter((c) => S.filtroCobros === 'todos' || c.metodo_pago === S.filtroCobros);
  return `<div class="dueno"><div class="barra-vista"><div>${titulo('Cobros')}<div class="subtitulo">Toca un cobro para ver qué pidieron y cómo pagaron.</div></div>
      <div class="navegar-periodo"><button class="btn btn-sec" data-accion="dia-cobros" data-n="-1" aria-label="Día anterior">‹</button>
        <input id="dia-cobros" class="entrada" type="date" data-dia-cobros max="${hoy}" value="${dia}" aria-label="Día">
        <button class="btn btn-sec" data-accion="dia-cobros" data-n="1" aria-label="Día siguiente" ${dia >= hoy ? 'disabled' : ''}>›</button></div></div>
    ${!r ? '<div class="vacio"><b>Cargando…</b></div>' : `
    <div class="tarjetas">
      <div class="tarjeta placa grande"><small>${dia === hoy ? 'Ventas de hoy' : `Ventas del ${d} de ${MESES[m - 1]}${a === new Date(ahora()).getFullYear() ? '' : ` de ${a}`}`}</small><strong>${clp(r.total)}</strong><span>${plural(r.cuentas, 'cuenta cobrada', 'cuentas cobradas')}</span></div>
      <div class="tarjeta placa"><small>Propinas</small><strong>${clp(r.propinas)}</strong><span>aparte de las ventas</span></div>
    </div>
    <section class="panel placa">
      ${segmentos('filtro-cobros', S.filtroCobros, [['todos', 'Todos'], ['efectivo', 'Efectivo'], ['tarjeta', 'Tarjeta']], 'Medio de pago')}
      ${lista.length ? `<ul class="lista-cobros">${lista.map(filaCobro).join('')}</ul><p class="subtitulo">Cada monto es lo que pagó el cliente, con la propina incluida${r.abonos ? ' y el abono de su reserva' : ''}.</p>`
        : `<p class="subtitulo sin-cobros">${r.cuentas ? 'No hay cobros con ese medio de pago.' : 'No se cobró ninguna mesa este día.'}</p>`}
    </section>
    ${r.reservas.lista.length || r.reservas.devueltos.length ? `<section class="panel placa"><h3>Abonos de reservas</h3><p class="panel-ayuda">Dinero que entró o se devolvió este día. Cuenta como venta cuando el cliente viene y se cobra su mesa.</p>${movimientosReservas(r.reservas)}</section>` : ''}
    ${r.quitados.length ? `<section class="panel placa"><h3>Platos eliminados</h3><p class="panel-ayuda">${plural(r.quitados.length, 'plato', 'platos')} por ${clp(r.quitados.reduce((t, q) => t + q.precio, 0))}, que no se cobraron.</p>${listaQuitados(r.quitados, true)}</section>` : ''}`}
  </div>`;
}
function irDiaCobros(iso) {
  const hoy = fechaIso(ahora());
  S.diaCobros = !iso || iso >= hoy ? null : iso; // null sigue siendo "hoy" aunque cambie el día
  render();
  refrescar();
}
async function verCobro(id) {
  let c;
  try { c = await api('GET', `/api/cobros/detalle/${id}`); } catch (e) { toast(e.message, 'error'); return; }
  const t = c.tarjeta;
  const datos = [
    ['Fecha', `${new Date(c.pagada_en).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' })}, ${hora(c.pagada_en)}`],
    ['Atendió', esc(c.mozo || 'Sin mozo')], ['Cobró', esc(c.cajero || 'Sin registro')],
    ['En la mesa', `desde las ${hora(c.abierta_en)}`],
    ['Medio de pago', esc(medioPago({ ...c, ...(t || {}) }))],
    ...(c.metodo_pago === 'tarjeta' && !t ? [['Terminal', 'Otro terminal, confirmado a mano']] : []),
    ...(t?.marca ? [['Marca', esc(t.marca)]] : []), ...(t?.cuotas > 1 ? [['Cuotas', t.cuotas]] : []),
    ...(t?.manual ? [['Confirmación', 'A mano, mirando la máquina']] : []), ...(t?.orden_id ? [['N.º en Mercado Pago', `<span class="codigo-mp">${esc(t.orden_id)}</span>`]] : []),
    ...(c.recibido != null ? [['Pagó con', clp(c.recibido)], ['Vuelto', clp(c.recibido - (c.total + c.propina - c.abono))]] : []),
  ];
  const notas = c.pedidos.flatMap((p) => [...(p.nota ? [esc(p.nota)] : []), ...p.items.filter((i) => i.nota || i.excepciones.length)
    .map((i) => `${esc(i.nombre)}: ${[...i.excepciones.map((e) => esc(EXCEPCIONES[e]?.t || e)), ...(i.nota ? [esc(i.nota)] : [])].join(', ')}`)]);
  abrirModal(`<div class="modal-cab"><h2>Mesa ${c.mesa}</h2><button class="cerrar" data-accion="cerrar-modal" aria-label="Cerrar">×</button></div>
    <div class="modal-cuerpo">
      <div class="a-pagar cobro-total"><span>Pagó</span><strong>${clp(c.total + c.propina)}</strong></div>
      ${platosDeCuenta(c)}
      <dl class="datos-cobro"><div><dt>Cuenta</dt><dd>${clp(c.total)}</dd></div><div><dt>Propina</dt><dd>${clp(c.propina)}</dd></div>
        ${c.abono ? `<div><dt>Abono, reserva de ${esc(c.reserva || 'cliente')}</dt><dd>−${clp(c.abono)}</dd></div><div><dt>Pagó al final</dt><dd>${clp(c.total + c.propina - c.abono)}</dd></div>` : ''}</dl>
      <dl class="datos-cobro">${datos.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
      ${notas.length ? `<div class="t-nota">${notas.join('<br>')}</div>` : ''}
      ${c.quitados.length ? `<div class="grupo-titulo">Eliminado de la cuenta</div>${listaQuitados(c.quitados)}` : ''}
    </div>
    <div class="modal-pie"><button class="btn btn-principal" data-accion="cerrar-modal">Cerrar</button></div>`);
}

/* =========================================================
   DUEÑO · PROPINAS
   ========================================================= */
const fechaHora = (ms) => new Date(ms).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const sumaReparto = () => (S.propinas?.mozos || []).reduce((s, m) => s + Math.max(0, Math.round(Number(S.reparto[m.id]) || 0)), 0);
function estadoReparto() {
  const fondo = S.propinas.fondo;
  const suma = sumaReparto();
  if (!suma) return { html: '<span>Escribe cuánto recibe cada uno</span>', ok: false };
  if (suma > fondo) return { html: `<span>Te pasas del fondo por</span><strong>${clp(suma - fondo)}</strong>`, ok: false, falta: true };
  return { html: `<span>Repartes <b>${clp(suma)}</b>. Queda en el fondo</span><strong>${clp(fondo - suma)}</strong>`, ok: true };
}
function actualizarReparto() {
  const e = estadoReparto();
  const el = $('#reparto-suma');
  if (el) { el.innerHTML = e.html; el.classList.toggle('falta', !!e.falta); }
  const b = $('#btn-repartir');
  if (b) b.disabled = !e.ok;
}
function vistaPropinas() {
  const p = S.propinas;
  const cab = `<div class="barra-vista"><div>${titulo('Propinas')}<div class="subtitulo">Caja suma las propinas a un fondo común y tú lo repartes entre los mozos.</div></div></div>`;
  if (!p) return `<div class="dueno">${cab}<div class="vacio"><b>Cargando…</b></div></div>`;
  const e = estadoReparto();
  return `<div class="dueno">${cab}
    <div class="rejilla-2">
      <section class="panel placa">
        <h3>Fondo por repartir</h3>
        <p class="fondo-total">${odo('fondo-propinas', p.fondo, true)}</p>
        <p class="panel-ayuda fondo-ayuda">${p.ultimo ? `Último reparto: ${fechaHora(p.ultimo)}.` : 'Todavía no se ha hecho ningún reparto.'} Las propinas no cuentan como ventas del restaurante.</p>
        ${!p.mozos.length ? '<p class="aviso-suave">No hay mozos activos. Agrégalos en <a href="#personal">Personal</a>.</p>'
          : !p.fondo ? '<p class="subtitulo">Cuando caja cobre una mesa con propina, el dinero aparecerá aquí para repartir.</p>' : `
        <form id="form-reparto" autocomplete="off">
          <div class="reparto-cab"><b>Reparto entre ${plural(p.mozos.length, 'mozo', 'mozos')}</b>
            <button class="btn btn-sec" type="button" data-accion="reparto-igual">Partes iguales</button></div>
          <ul class="reparto-lista">${p.mozos.map((m) => `<li><label for="rep-${m.id}">${esc(m.nombre)}</label>
            <input id="rep-${m.id}" class="entrada" data-campo="reparto" data-id="${m.id}" type="number" inputmode="numeric" min="0" step="10" placeholder="0" value="${esc(S.reparto[m.id] ?? '')}"></li>`).join('')}</ul>
          <div class="vuelto ${e.falta ? 'falta' : ''}" id="reparto-suma">${e.html}</div>
          <button class="btn btn-principal" type="submit" id="btn-repartir" ${e.ok ? '' : 'disabled'}>Repartir</button>
        </form>`}
      </section>
      <section class="panel placa">
        <h3>Propinas recibidas</h3>
        ${p.movimientos.length ? `<ul class="mov-lista">${p.movimientos.map((x) => `<li>
          <span>${x.suelta ? 'Agregada por caja' : `Mesa ${x.mesa} · ${METODOS[x.metodo]?.t || 'Abono de reserva'}`}<small>${fechaHora(x.en)}${x.cajero ? ` · ${esc(x.cajero)}` : ''}</small></span>
          <b>${clp(x.monto)}</b>${x.suelta ? `<button class="btn-texto" data-accion="quitar-suelta" data-id="${x.id}" data-monto="${x.monto}">Quitar</button>` : ''}</li>`).join('')}</ul>`
          : '<p class="subtitulo">Aún no se registran propinas.</p>'}
      </section>
    </div>
    ${encabezado('Repartos anteriores', 'Queda guardado cuánto recibió cada mozo en cada reparto.')}
    ${p.repartos.length ? `<div class="repartos">${p.repartos.map((r) => `<section class="panel placa ${r.anulado_en ? 'anulado' : ''}">
      <div class="reparto-cab"><div><b>${fechaHora(r.creado_en)}</b>${r.anulado_en ? '<small>Anulado: volvió al fondo</small>' : ''}</div><strong>${clp(r.total)}</strong></div>
      <ul class="mov-lista">${r.partes.map((x) => `<li><span>${esc(x.nombre)}</span><b>${clp(x.monto)}</b></li>`).join('')}</ul>
      ${r.anulado_en ? '' : `<button class="btn-texto" data-accion="anular-reparto" data-id="${r.id}" data-monto="${r.total}">Anular reparto</button>`}
    </section>`).join('')}</div>` : '<p class="subtitulo">Cuando hagas el primer reparto aparecerá aquí.</p>'}
  </div>`;
}
async function repartir() {
  const p = S.propinas;
  const partes = p.mozos.map((m) => ({ id: m.id, nombre: m.nombre, monto: Math.max(0, Math.round(Number(S.reparto[m.id]) || 0)) })).filter((x) => x.monto);
  const suma = partes.reduce((s, x) => s + x.monto, 0);
  if (!(await confirmar(`¿Repartir ${clp(suma)}?`, [...partes.map((x) => `${x.nombre}: ${clp(x.monto)}`), 'El sistema lo registra; el dinero lo entregas tú.'].join('\n'), 'Sí, repartir'))) return;
  const r = await hacer(() => api('POST', '/api/propinas/repartir', { fondo: p.fondo, partes: partes.map(({ id, monto }) => ({ id, monto })) }), `Reparto guardado: ${clp(suma)}`);
  if (r) { S.reparto = {}; render(); }
}

/* =========================================================
   DUEÑO · PAGOS (conexión con Mercado Pago)
   ========================================================= */
const ESTADO_PAGO = { creando: 'Enviando', esperando: 'En la máquina', revisar: 'Por revisar', aprobado: 'Aprobado', rechazado: 'Rechazado', cancelado: 'Cancelado', vencido: 'Vencido', error: 'No se envió' };
async function elegirMaquina(id) {
  S.errorMp = '';
  try {
    const r = await api('PUT', '/api/pagos/maquina', { id });
    S.maquinas = null;
    S.reiniciarMp = r.reiniciar;
    toast('Máquina lista: caja ya puede cobrar con ella', 'ok', 7000);
    await refrescar();
  } catch (e) { S.errorMp = e.message; }
  render();
}
const serieMaquina = (id) => String(id).split('__').pop();
function vistaPagos() {
  const p = S.pagos;
  const cab = `<div class="barra-vista"><div>${titulo('Pagos')}<div class="subtitulo">Conecta la máquina de Mercado Pago para que caja cobre débito y crédito desde el sistema.</div></div></div>`;
  if (!p) return `<div class="dueno">${cab}<div class="vacio"><b>Cargando…</b></div></div>`;
  const lista = p.conectado && p.maquina ? 'Lista para cobrar' : p.conectado ? 'Falta elegir la máquina' : 'Sin conectar';
  return `<div class="dueno">${cab}${alertasPago(p.alertas)}
    <div class="rejilla-2">
      <section class="panel placa">
        <h3>Mercado Pago</h3>
        <p class="estado-mp ${p.conectado && p.maquina ? 'ok' : ''}"><b>${lista}</b>${p.maquina ? ` · máquina ${esc(serieMaquina(p.maquina))}` : ''}</p>
        ${S.errorMp ? `<div class="mensaje error" role="alert"><b>No quedó lista.</b> ${esc(S.errorMp)}</div>` : ''}
        ${S.reiniciarMp && p.maquina ? '<p class="aviso-suave">Ahora <b>apaga la máquina y vuelve a encenderla</b>. Hasta que lo hagas no recibirá los cobros.</p>' : ''}
        ${p.conectado ? `
          <p class="panel-ayuda mp-ayuda">Elige la máquina que está en caja. El número es el que aparece en la etiqueta de atrás. Al elegirla queda en modo integrado: recibe los cobros desde este sistema.</p>
          ${S.maquinas ? (S.maquinas.length ? `<ul class="mov-lista">${S.maquinas.map((m) => `<li><span>${esc(serieMaquina(m.id))}<small>${m.modo === 'PDV' ? 'Modo integrado' : 'Modo normal'}</small></span>
            ${m.id === p.maquina ? '<b>En uso</b>' : `<button class="btn btn-sec" data-accion="elegir-maquina" data-maquina="${esc(m.id)}">Usar esta</button>`}</li>`).join('')}</ul>`
            : '<p class="aviso-suave">Tu cuenta no tiene máquinas. Enciende la Point, inicia sesión con tu cuenta de Mercado Pago y vuelve a buscar.</p>') : ''}
          <div class="acciones-mp"><button class="btn btn-principal" data-accion="buscar-maquinas">Buscar máquinas</button>
          ${p.porVariable ? '' : '<button class="btn btn-peligro" data-accion="desconectar-mp">Desconectar</button>'}</div>`
        : `<form id="form-mp-token" class="form-col" autocomplete="off">
            <label class="campo">Access Token de producción<input type="password" name="token" required minlength="20" autocomplete="off" spellcheck="false" placeholder="APP_USR-…">
              <small class="campo-ayuda">Se guarda cifrado y nunca se vuelve a mostrar. No lo compartas: da acceso a tu cuenta de Mercado Pago.</small></label>
            <button class="btn btn-principal" type="submit">Conectar</button>
          </form>`}
      </section>
      <section class="panel placa">
        <h3>Cómo conectarla</h3>
        <ol class="pasos-mp">
          <li>Compra una máquina <b>Point Smart 2</b> y enciéndela con tu cuenta de vendedor de Mercado Pago.</li>
          <li>En <a href="https://www.mercadopago.cl/developers/panel/app" target="_blank" rel="noopener noreferrer">Tus integraciones</a>, crea una aplicación para pagos presenciales con Point.</li>
          <li>En esa cuenta crea tu local y una caja, y asocia la máquina a esa caja.</li>
          <li>Copia el <b>Access Token de producción</b> y pégalo aquí.</li>
          <li>Toca <b>Buscar máquinas</b>, elige la tuya y haz un cobro pequeño de prueba.</li>
        </ol>
        <p class="subtitulo">Mientras no esté conectada, caja puede cobrar con cualquier otro terminal y confirmar a mano.</p>
      </section>
    </div>
    ${encabezado('Últimos cobros con tarjeta', 'Todos los intentos enviados a la máquina, también los que no se aprobaron.')}
    <section class="panel placa">${p.ultimos.length ? `<div class="tabla-scroll"><table class="tabla-pagos"><thead><tr><th>Fecha</th><th>Mesa</th><th>Resultado</th><th>Tarjeta</th><th class="n">Propina</th><th class="n">Cobrado</th></tr></thead>
      <tbody>${p.ultimos.map((x) => `<tr><td>${fechaHora(x.creado_en)}</td><td>${x.mesa ?? 'Reserva'}</td><td class="res-${x.estado}">${ESTADO_PAGO[x.estado] || x.estado}${x.manual ? ' <small>(a mano)</small>' : ''}</td>
        <td>${x.tipo ? esc(nombreTarjeta(x)) : '—'}</td><td class="n">${clp(x.propina)}</td><td class="n">${clp(x.monto)}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="subtitulo">Aún no se envían cobros a la máquina.</p>'}</section>
  </div>`;
}

/* =========================================================
   EVENTOS
   ========================================================= */
document.addEventListener('click', async (e) => {
  const grupo = e.target.closest('[data-grupo]');
  if (grupo) { const g = GRUPOS_DUENO.find((x) => x.id === grupo.dataset.grupo); cambiarVista(S.ultimaDe[g.id] || g.vistas[0]); return; }
  const nav = e.target.closest('[data-vista]');
  if (nav) { cambiarVista(nav.dataset.vista); return; }
  const el = e.target.closest('[data-accion]');
  if (!el || el.disabled) return;
  const id = Number(el.dataset.id);
  const i = Number(el.dataset.i);
  const acc = el.dataset.accion;

  switch (acc) {
    case 'cerrar-modal': cerrarModal(); break;
    case 'confirmar-si': { const fn = alCerrarModal; alCerrarModal = null; cerrarModal(); fn?.(true); break; }
    case 'cambiar-servidor':
      if (enApp()) window.ElAmiguitoApp.cambiarServidor();
      break;
    case 'pantalla-completa':
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      } catch { toast('Este navegador no permite pantalla completa', 'error'); }
      break;
    case 'salir':
      if (await confirmar('¿Cerrar sesión?', 'Tendrás que escribir tu nombre y contraseña para volver a entrar.', 'Cerrar sesión')) {
        try { await api('POST', '/api/salir'); } catch { /* igual se cierra */ }
        terminarSesion('Sesión cerrada.');
      }
      break;
    case 'ver-clave': {
      const c = el.parentElement.querySelector('input');
      c.type = c.type === 'password' ? 'text' : 'password';
      el.textContent = c.type === 'password' ? 'Ver' : 'Ocultar';
      break;
    }
    case 'volver-entrada': pantallaEntrada('entrar'); break;
    // dueño · ingresos por mes / año
    case 'hist-tipo': {
      if (el.dataset.valor === S.hist.tipo) break;
      S.hist.tipo = el.dataset.valor;
      S.animarTitulo = true; render(); refrescar();
      break;
    }
    case 'hist-mover': {
      const paso = Number(el.dataset.paso);
      if (S.hist.tipo === 'anio') S.hist.anio += paso;
      else {
        const d = new Date(S.hist.anio, S.hist.mes - 1 + paso, 1);
        S.hist.anio = d.getFullYear(); S.hist.mes = d.getMonth() + 1;
      }
      S.animarTitulo = true; render(); refrescar();
      break;
    }
    case 'hist-abrir-mes': {
      S.hist = { tipo: 'mes', anio: S.hist.anio, mes: Number(el.dataset.n) };
      S.animarTitulo = true; render(); refrescar();
      window.scrollTo({ top: 0, behavior: reducido() ? 'auto' : 'smooth' });
      break;
    }
    case 'hist-csv': descargarHistorialCsv(); break;
    case 'rend-periodo': {
      if (el.dataset.valor === S.rendPeriodo) break;
      S.rendPeriodo = el.dataset.valor;
      S.animarTitulo = true; render(); refrescar();
      break;
    }
    case 'modo-entrada': {
      const nombreEscrito = $('#form-entrada [name=nombre]')?.value || '';
      if (el.dataset.modo !== modoEntrada.modo) pantallaEntrada(el.dataset.modo, '', nombreEscrito);
      break;
    }

    // mozo
    case 'borrar-busqueda': S.buscar = ''; render(); $('#buscar-plato')?.focus(); break;
    case 'abrir-mesa': S.mesaSel = id; S.buscar = ''; S.hojaAbierta = false; S.animarTitulo = true; render(); window.scrollTo({ top: 0 }); break;
    case 'volver': S.mesaSel = null; S.hojaAbierta = false; S.animarTitulo = true; render(); break;
    case 'cat': if (S.catSel !== id) S.cambioCat = true; S.catSel = id; render(); break;
    case 'elegir-plato': abrirPlato(id); break;
    case 'abrir-hoja': S.hojaAbierta = true; render(); break;
    case 'cerrar-hoja': S.hojaAbierta = false; render(); break;
    case 'mas': case 'menos': {
      const b = borrador(S.mesaSel);
      const it = b.items[i];
      if (!it) break;
      it.cantidad = Math.min(99, it.cantidad + (acc === 'mas' ? 1 : -1));
      if (it.cantidad < 1) b.items.splice(i, 1);
      guardarBorradores(); render(); break;
    }
    case 'quitar-linea': borrador(S.mesaSel).items.splice(i, 1); guardarBorradores(); render(); break;
    case 'editar-linea': { const it = borrador(S.mesaSel).items[i]; if (it) abrirPlato(it.plato_id, i); break; }
    case 'm-mas': S.modalPlato.cantidad = Math.min(99, S.modalPlato.cantidad + 1); pintarModalPlato(); break;
    case 'm-menos': S.modalPlato.cantidad = Math.max(1, S.modalPlato.cantidad - 1); pintarModalPlato(); break;
    case 'm-exc': {
      const lista = S.modalPlato.excepciones;
      const k = lista.indexOf(el.dataset.exc);
      if (k >= 0) lista.splice(k, 1); else lista.push(el.dataset.exc);
      pintarModalPlato(); break;
    }
    case 'm-agregar': agregarDesdeModal(); break;
    case 'sumar-plato': sumarPlato(id, el); break;
    case 'otro-plato': {
      // si antes hubo una alergia o nota, se abre el plato para no pasarla por alto
      if (!el.dataset.revisar) { sumarPlato(id, el); break; }
      const antes = S.cuentas.find((c) => c.mesa_id === S.mesaSel)?.pedidos.flatMap((p) => p.items).filter((it) => it.plato_id === id).pop();
      abrirPlato(id);
      S.modalPlato.excepciones = [...(antes?.excepciones || [])];
      S.modalPlato.nota = antes?.nota || '';
      pintarModalPlato();
      break;
    }
    case 'enviar': enviarBoleto(el); break;
    case 'enviar-entregado': await sumarEntregado(el); break;
    case 'servido': el.disabled = true; await hacer(() => api('POST', `/api/pedidos/${id}/servido`)); break;
    case 'cancelar-pedido':
      if (await confirmar('¿Cancelar este boleto?', 'Cocina aún no lo ha tomado. Se quitará de la cola y de la cuenta.', 'Sí, cancelar', true)) {
        await hacer(() => api('POST', `/api/pedidos/${id}/cancelar`), 'Boleto cancelado');
      }
      break;

    // cocina
    case 'sel-ticket': S.ticketSel = S.ticketSel === id ? null : id; render(); break;
    case 'tomar': await tomarPedido(id, el); break;
    case 'devolver': el.disabled = true; await hacer(() => api('POST', `/api/pedidos/${id}/devolver`)); break;
    case 'entregar': await enviarListos(id, el); break;
    case 't-check': {
      const item = Number(el.dataset.item);
      const m = S.marcados[id] || (S.marcados[id] = new Set());
      if (m.has(item)) m.delete(item); else m.add(item);
      render(); break;
    }

    // caja
    case 'sel-cuenta': S.cajaSel = id; S.pagoOk = null; S.esperaMin = null; render(); break;
    case 'recibido': S.recibido = String(Math.round(Number(el.dataset.monto))); render(); break;
    case 'ver-cuenta': {
      const c = S.cuentas.find((x) => x.id === id);
      if (!c) break;
      S.modalCuenta = { id, propina: diezPorCiento(c.total) };
      pintarCuenta();
      break;
    }
    case 'cuenta-propina': S.modalCuenta.propina = Number(el.dataset.monto); pintarCuenta(); break;
    case 'confirmar-cuenta': {
      const c = S.cuentas.find((x) => x.id === id);
      if (!c) break;
      el.disabled = true;
      const r = await hacer(() => api('POST', `/api/cuentas/${id}/confirmar`, { total: c.total, propina: propinaCuenta() }), `Mesa ${c.mesa}: la cuenta ya está en caja`);
      if (r) { cerrarModal(); S.modalCuenta = null; S.mesaSel = null; render(); } else pintarCuenta();
      break;
    }
    case 'reabrir-cuenta':
      if (await confirmar('¿Corregir la cuenta?', 'Sale de caja hasta que el mozo la confirme otra vez con el cliente.', 'Sí, corregir')) {
        await hacer(() => api('POST', `/api/cuentas/${id}/reabrir`), 'La cuenta volvió al mozo');
      }
      break;
    case 'pos-aparte': S.posAparte = !S.posAparte; render(); break;
    case 'cerrar-pago-ok': S.pagoOk = null; render(); break;
    case 'imprimir':
      // sale por la impresora de la máquina de Mercado Pago, sin abrir ninguna ventana
      el.disabled = true; el.textContent = 'Imprimiendo…';
      await hacer(() => api('POST', `/api/cuentas/${id}/imprimir`, { propina: S.vista === 'caja' ? propinaActual() : propinaCuenta() }), 'El papel sale por la máquina de caja');
      if (el.isConnected) { el.disabled = false; el.textContent = 'Imprimir otra vez'; }
      break;
    case 'ver-mesas': S.verTodas = el.dataset.valor === 'todas'; render(); break;
    case 'activar-avisos': {
      const p = await Notification.requestPermission();
      toast(p === 'granted' ? 'Avisos activados en este dispositivo' : 'No se activaron. Puedes permitirlos en los ajustes del navegador.', p === 'granted' ? 'ok' : 'info');
      render();
      break;
    }
    case 'repartir-mesas': {
      const enTurno = !!el.dataset.turno;
      if (await confirmar('¿Repartir las mesas de nuevo?', `Se dividen en partes iguales entre ${enTurno ? 'los mozos que ya iniciaron sesión' : 'todos los mozos'}. Reemplaza el reparto actual.`, 'Sí, repartir')) {
        await hacer(() => api('POST', '/api/mesas/repartir', { enTurno }), 'Mesas repartidas');
      }
      break;
    }
    case 'cobrar-tarjeta': {
      const c = S.cuentas.find((x) => x.id === id);
      if (!c || !puedeTarjeta(c)) break;
      const propina = propinaActual();
      if (!conMaquina()) {
        if (await confirmar('¿El pago salió aprobado en tu terminal?', `Mesa ${c.mesa}: ${clp(aPagarDe(c))}`, 'Sí, salió aprobado')) await cobrarAqui(c, 'tarjeta', propina);
        break;
      }
      // un solo toque: el monto se va a la máquina y la pantalla queda esperando
      S.esperaMin = null;
      S.enviandoTarjeta = { mesa: c.mesa, tarjeta: { estado: 'creando', monto: aPagarDe(c), propina } };
      render();
      const ok = await hacer(() => api('POST', `/api/cuentas/${id}/tarjeta`, { total: c.total, propina, abono: c.abono }));
      S.enviandoTarjeta = null;
      if (!ok) await refrescar();
      render();
      break;
    }
    case 'espera-aparte': {
      S.esperaMin = id;
      const otra = S.vista === 'caja' && S.cuentas.find((x) => x.confirmada_en && !x.tarjeta?.activo);
      if (otra) S.cajaSel = otra.id;
      render();
      break;
    }
    case 'espera-abrir': S.esperaMin = null; render(); break;
    case 'cobrar': {
      const c = S.cuentas.find((x) => x.id === id);
      if (!c || !puedeEfectivo(c)) break;
      const propina = propinaActual();
      const aPagar = aPagarDe(c);
      const recibido = S.recibido !== '' ? Number(S.recibido) : null;
      const detalle = [propina || c.abono ? `Cuenta ${clp(c.total)}${propina ? ` + propina ${clp(propina)}` : ''}${c.abono ? ` − abono ${clp(c.abono)}` : ''} = ${clp(aPagar)}` : `Total: ${clp(c.total)}`];
      if (recibido != null) detalle.push(`Recibido: ${clp(recibido)} · Vuelto: ${clp(recibido - aPagar)}`);
      if (await confirmar(`¿Cobrar en efectivo la mesa ${c.mesa}?`, detalle.join('\n'), `Sí, cobrar ${clp(aPagar)}`)) await cobrarAqui(c, 'efectivo', propina, recibido);
      break;
    }
    case 'cobrar-cubierta': {
      const c = S.cuentas.find((x) => x.id === id);
      if (!c || !cubierta(c)) break;
      const sobra = -aPagarDe(c);
      if (await confirmar(`¿Cerrar la mesa ${c.mesa}?`, sobra > 0 ? `Entrega ${clp(sobra)} en efectivo al cliente: es lo que sobró de su abono.` : 'El abono cubre toda la cuenta.', sobra > 0 ? 'Ya lo devolví, cerrar' : 'Sí, cerrar')) await cobrarAqui(c, 'abono', propinaActual());
      break;
    }

    // reservas
    case 'nueva-reserva': formReserva(null); break;
    case 'editar-reserva': { const r = S.reservas.lista.find((x) => x.id === id); if (r) formReserva(r); break; }
    case 'sel-reserva': S.reservaSel = id; S.pagoOk = null; S.esperaMin = null; S.mesaLlegada = null; S.posAparte = false; render(); verDetalleReserva(); break;
    case 'reserva-modo': S.formReserva.antes = el.dataset.valor === 'antes'; pintarPedidoReserva(); break;
    case 'reserva-plato': {
      const p = platoPorId(id);
      const it = S.formReserva.items.find((x) => x.plato_id === id);
      if (it) it.cantidad = Math.min(99, it.cantidad + 1);
      else if (p) S.formReserva.items.push({ plato_id: id, nombre: p.nombre, precio: p.precio, cantidad: 1 });
      pintarElegidosReserva();
      break;
    }
    case 'reserva-mas': case 'reserva-menos': {
      const it = S.formReserva.items[i];
      if (!it) break;
      it.cantidad = Math.min(99, it.cantidad + (acc === 'reserva-mas' ? 1 : -1));
      if (it.cantidad < 1) S.formReserva.items.splice(i, 1);
      pintarElegidosReserva();
      break;
    }
    case 'reserva-monto': $('#reserva-abono').value = el.dataset.monto; break;
    case 'abono-tarjeta': {
      const r = S.reservas.lista.find((x) => x.id === id);
      if (!r || S.enviandoTarjeta) break;
      if (!conMaquina()) {
        if (await confirmar('¿El pago salió aprobado en tu terminal?', `Abono de ${r.nombre}: ${clp(r.abono)}`, 'Sí, salió aprobado')) {
          await hacer(() => api('POST', `/api/reservas/${id}/abonar`, { metodo: 'tarjeta', abono: r.abono }), 'Abono pagado. La reserva quedó confirmada');
        }
        break;
      }
      S.esperaMin = null;
      S.enviandoTarjeta = { quien: `Reserva de ${r.nombre}`, tarjeta: { estado: 'creando', monto: r.abono, propina: 0 } };
      render();
      const ok = await hacer(() => api('POST', `/api/reservas/${id}/tarjeta`, { abono: r.abono }));
      S.enviandoTarjeta = null;
      if (!ok) await refrescar();
      render();
      break;
    }
    case 'abono-listo': {
      const r = S.reservas.lista.find((x) => x.id === id);
      if (!r) break;
      const boton = (t, metodo) => `<button class="btn btn-sec" data-accion="confirmar-abono-listo" data-id="${id}" data-abono="${r.abono}" data-metodo="${metodo}">${t}</button>`;
      abrirModal(`<div class="modal-cab"><h2>El abono ya está pagado</h2><button class="cerrar" data-accion="cerrar-modal" aria-label="Cerrar">×</button></div>
        <div class="modal-cuerpo"><p class="quitar-monto">¿Cómo pagó ${esc(r.nombre)} los <b>${clp(r.abono)}</b>?</p>
          <div class="motivos">${boton('Por transferencia', 'transferencia')}${boton('En efectivo', 'efectivo')}${boton('Con tarjeta', 'tarjeta')}</div>
          <p class="subtitulo">Revisa antes que el dinero haya llegado. No se cobra nada: la reserva queda confirmada.</p></div>
        <div class="modal-pie"><button class="btn btn-sec" data-accion="cerrar-modal">Volver</button></div>`);
      break;
    }
    case 'confirmar-abono-listo':
      $$('.motivos .btn').forEach((b) => { b.disabled = true; });
      await hacer(() => api('POST', `/api/reservas/${id}/abonar`, { metodo: el.dataset.metodo, abono: Number(el.dataset.abono) }), 'Abono anotado. La reserva quedó confirmada');
      cerrarModal();
      break;
    case 'abono-efectivo': {
      const r = S.reservas.lista.find((x) => x.id === id);
      if (r && await confirmar(`¿Recibiste ${clp(r.abono)} en efectivo?`, `Es el abono de ${r.nombre}. La reserva queda confirmada.`, 'Sí, lo recibí')) {
        await hacer(() => api('POST', `/api/reservas/${id}/abonar`, { metodo: 'efectivo', abono: r.abono }), 'Abono recibido. La reserva quedó confirmada');
      }
      break;
    }
    case 'reserva-llego': {
      const mesa = Number(el.dataset.mesa || $('#reserva-mesa')?.value);
      if (!mesa) { toast('Elige en qué mesa se sientan', 'error'); break; }
      el.disabled = true;
      await recibirReserva(id, mesa, el.dataset.nombre || reservaSel()?.nombre || 'La reserva');
      if (el.isConnected) el.disabled = false;
      break;
    }
    case 'reserva-deshacer':
      if (await confirmar('¿Deshacer la llegada?', 'La mesa queda libre y la reserva vuelve a esperar al cliente. El abono sigue pagado.', 'Sí, deshacer')) await hacer(() => api('POST', `/api/reservas/${id}/deshacer-llegada`), 'La reserva volvió a la lista');
      break;
    case 'reserva-no-llego':
      if (await confirmar('¿El cliente no llegó?', 'El abono se queda en el local. Si aparece más tarde, igual puedes recibirlo.', 'No llegó', true)) await hacer(() => api('POST', `/api/reservas/${id}/no-llego`), 'Marcada como no llegó');
      break;
    case 'cancelar-reserva': { const r = S.reservas.lista.find((x) => x.id === id); if (r) pedirCancelarReserva(r); break; }
    case 'confirmar-cancelar-reserva': {
      $$('.motivos .btn').forEach((b) => { b.disabled = true; });
      const metodo = el.dataset.metodo;
      await hacer(() => api('POST', `/api/reservas/${id}/cancelar`, { devolver: !!metodo, metodo: metodo || null }), metodo ? 'Reserva cancelada y devolución anotada' : 'Reserva cancelada');
      cerrarModal();
      break;
    }
    case 'tarjeta-cancelar': {
      el.disabled = true;
      const r = await hacer(() => api('POST', `/api/tarjeta/${id}/cancelar`));
      if (r?.mensaje) toast(r.mensaje, 'info', 9000);
      break;
    }
    case 'tarjeta-resolver': {
      const aprobado = el.dataset.ok === '1';
      if (!(await confirmar(aprobado ? '¿La máquina muestra el pago aprobado?' : '¿Seguro que no se cobró?',
        aprobado ? 'Quedará pagado con tarjeta.' : 'Seguirá pendiente para cobrarlo de nuevo.', aprobado ? 'Sí, salió aprobado' : 'Sí, no se cobró', !aprobado))) break;
      await hacer(() => api('POST', `/api/tarjeta/${id}/resolver`, { aprobado }));
      break;
    }
    case 'alerta-vista': await hacer(() => api('POST', `/api/tarjeta/${id}/alerta-vista`)); break;
    case 'propina-suelta':
      abrirModal(`<form id="form-propina-suelta" autocomplete="off">
        <div class="modal-cab"><h2>Agregar propina al fondo</h2></div>
        <div class="modal-cuerpo"><label class="campo">Monto<input name="monto" type="number" inputmode="numeric" min="1" max="5000000" step="1" required autofocus>
          <small class="campo-ayuda">Para propinas que quedaron en la mesa. Las que sumaste al cobrar ya están en el fondo.</small></label></div>
        <div class="modal-pie"><button class="btn btn-sec" type="button" data-accion="cerrar-modal">Volver</button><button class="btn btn-principal" type="submit">Agregar</button></div>
      </form>`);
      break;

    // dueño: propinas y pagos
    case 'reparto-igual': {
      // cada parte se redondea a $10 hacia abajo, porque no hay monedas menores; lo que sobra queda en el fondo
      const n = S.propinas.mozos.length;
      const parte = Math.floor(S.propinas.fondo / n / 10) * 10;
      S.reparto = Object.fromEntries(S.propinas.mozos.map((m) => [m.id, parte ? String(parte) : '']));
      render();
      break;
    }
    case 'anular-reparto':
      if (await confirmar('¿Anular este reparto?', `${clp(Number(el.dataset.monto))} vuelven al fondo. El reparto queda en el historial marcado como anulado.`, 'Sí, anular', true)) {
        await hacer(() => api('POST', `/api/propinas/repartos/${id}/anular`), 'Reparto anulado');
      }
      break;
    case 'quitar-suelta':
      if (await confirmar('¿Quitar esta propina?', `Se descuentan ${clp(Number(el.dataset.monto))} del fondo. Úsalo solo si caja se equivocó.`, 'Sí, quitar', true)) {
        await hacer(() => api('DELETE', `/api/propinas/sueltas/${id}`), 'Propina quitada');
      }
      break;
    case 'buscar-maquinas': {
      el.disabled = true; el.textContent = 'Buscando…';
      S.errorMp = '';
      try {
        S.maquinas = (await api('GET', '/api/pagos/maquinas')).maquinas;
        if (S.maquinas.length === 1 && S.maquinas[0].id !== S.pagos.maquina) await elegirMaquina(S.maquinas[0].id);
      } catch (e) { S.errorMp = e.message; }
      render();
      break;
    }
    case 'elegir-maquina': {
      el.disabled = true;
      await elegirMaquina(el.dataset.maquina);
      break;
    }
    case 'desconectar-mp':
      if (await confirmar('¿Desconectar Mercado Pago?', 'Se borra el Access Token guardado. Caja tendrá que confirmar las tarjetas a mano.', 'Sí, desconectar', true)) {
        await hacer(() => api('DELETE', '/api/pagos/token'), 'Mercado Pago desconectado');
        S.maquinas = null; render();
      }
      break;

    // dueño: carta
    case 'silencio': {
      const s = !enSilencio();
      guardado.set('silencio', s);
      const b = $('.btn-silencio');
      if (b) b.outerHTML = botonSilencio();
      $$('#toasts .toast').forEach((t) => t.remove()); // también los que ya estaban a la vista
      toast(s ? 'Avisos silenciados en este equipo' : 'Avisos activados', s ? 'info' : 'ok', 2500);
      if (!s) sonar('mozo');
      render();
      break;
    }
    case 'quitar-plato': pedirQuitar(id, Number(el.dataset.plato), Number(el.dataset.precio)); break;
    case 'confirmar-quitar': {
      $$('.motivos .btn').forEach((b) => { b.disabled = true; });
      await hacer(() => api('POST', `/api/cuentas/${id}/quitar`, { plato_id: Number(el.dataset.plato), precio: Number(el.dataset.precio), total: Number(el.dataset.total), motivo: el.dataset.motivo ?? null }), 'Plato eliminado de la cuenta');
      cerrarModal();
      render();
      break;
    }
    case 'ver-cobro': await verCobro(id); break;
    case 'filtro-cobros': S.filtroCobros = el.dataset.valor; render(); break;
    case 'dia-cobros': irDiaCobros(moverDia(S.diaCobros || fechaIso(ahora()), Number(el.dataset.n))); break;
    case 'ir-espera': $('#riel-espera')?.scrollIntoView({ block: 'start', behavior: reducido() ? 'auto' : 'smooth' }); break;
    case 'ir-seccion': document.getElementById(`seccion-${id}`)?.scrollIntoView({ block: 'start', behavior: reducido() ? 'auto' : 'smooth' }); break;
    case 'cargar-carta': {
      const c = S.cartaLista;
      if (!(await confirmar('¿Cargar la carta?', `Se agregan ${c.total} productos en ${c.secciones} secciones. Los platos que ya creaste no se borran.`, 'Sí, cargar'))) break;
      el.disabled = true;
      if (await hacer(() => api('POST', '/api/carta/cargar'), 'Carta cargada')) { S.cartaLista = { cargada: true }; render(); } else el.disabled = false;
      break;
    }
    case 'nuevo-plato': formPlato(null, Number(el.dataset.cat) || null); break;
    case 'editar-plato': formPlato(platoPorId(id)); break;
    case 'disponible': {
      const p = platoPorId(id);
      // se ve el cambio al instante (el interruptor se desliza y la fila se apaga o se enciende) y se redibuja al terminar
      el.setAttribute('aria-pressed', String(!p.disponible));
      el.lastChild.textContent = p.disponible ? 'Agotado' : 'Disponible';
      el.closest('.fila')?.classList.toggle('agotado', p.disponible);
      const pausa = new Promise((ok) => setTimeout(ok, reducido() ? 0 : 750));
      const listo = await hacer(() => Promise.all([api('POST', `/api/platos/${id}/disponible`, { disponible: !p.disponible }), pausa]), p.disponible ? `${p.nombre}: marcado como agotado` : `${p.nombre}: disponible otra vez`);
      if (!listo) render(); // si falló, el interruptor vuelve a su estado real
      break;
    }
    case 'borrar-plato': {
      const p = platoPorId(id);
      if (await confirmar(`¿Eliminar “${p.nombre}”?`, 'Saldrá de la carta. Los pedidos anteriores conservan su registro.', 'Eliminar', true)) {
        await hacer(() => api('DELETE', `/api/platos/${id}`), 'Plato eliminado');
      }
      break;
    }
    case 'editar-cat': formCategoria(S.datos.categorias.find((c) => c.id === id)); break;
    case 'borrar-cat': await hacer(() => api('DELETE', `/api/categorias/${id}`), 'Sección quitada'); break;

    // dueño: mesas
    case 'agregar-mesa': formMesa(); break;
    case 'quitar-dispositivo':
      if (await confirmar(`¿Quitarle el acceso a "${el.dataset.nombre}"?`, 'Ese dispositivo dejará de abrir el sistema de inmediato. Para volver a usarlo tendrá que pedir acceso otra vez.', 'Sí, quitar acceso', true)) {
        await hacer(() => api('DELETE', `/api/dispositivos/${id}`), 'Acceso quitado');
      }
      break;
    case 'descargar-respaldo': {
      el.disabled = true;
      try {
        const r = await fetch('/api/respaldo', { headers: { Authorization: `Bearer ${S.sesion.token}` } });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'No se pudo descargar');
        const nombre = (r.headers.get('Content-Disposition') || '').match(/filename="([^"]+)"/)?.[1] || 'el-amiguito.db';
        const enlace = document.createElement('a');
        enlace.href = URL.createObjectURL(await r.blob());
        enlace.download = nombre;
        document.body.append(enlace);
        enlace.click();
        setTimeout(() => { URL.revokeObjectURL(enlace.href); enlace.remove(); }, 1000);
        toast('Respaldo descargado. Guárdalo en un lugar seguro.', 'ok');
      } catch (err) { toast(err.message, 'error'); }
      el.disabled = false;
      break;
    }
    case 'instalar-app':
      if (instalable) {
        const aviso = instalable;
        instalable = null; // Chrome solo permite usarlo una vez
        aviso.prompt();
        await aviso.userChoice;
        actualizarInstalar();
      } else ayudaInstalar();
      break;
    case 'cerrar-sesiones':
      if (await confirmar('¿Cerrar todas las demás sesiones?', 'Todas las tablets y celulares tendrán que volver a entrar con su nombre y contraseña. Tu sesión sigue abierta.', 'Sí, cerrar sesiones', true)) {
        const r = await hacer(() => api('POST', '/api/seguridad/cerrar-sesiones'));
        if (r) toast(`Se cerraron ${r.cerradas} sesión${r.cerradas === 1 ? '' : 'es'}`, 'ok');
      }
      break;
    case 'borrar-mesa': {
      const m = mesaPorId(id);
      if (await confirmar(`¿Eliminar la mesa ${m.numero}?`, 'Dejará de aparecer para mozos y caja. Puedes volver a agregarla después con el mismo número.', 'Sí, eliminar', true)) {
        await hacer(() => api('DELETE', `/api/mesas/${id}`), `Mesa ${m.numero} eliminada`);
      }
      break;
    }

    // dueño: personal
    case 'editar-trabajador': formTrabajador(S.trabajadores.find((t) => t.id === id)); break;
    case 'reiniciar-clave': {
      const t = S.trabajadores.find((x) => x.id === id);
      if (await confirmar(`¿Reiniciar la contraseña de ${t.nombre}?`, 'Se cerrará su sesión y recibirá un código de activación nuevo para crear otra contraseña.', 'Reiniciar', true)) {
        const r = await hacer(() => api('POST', `/api/trabajadores/${id}/reiniciar-clave`));
        if (r) mostrarCodigo(t.nombre, r.codigo, 'ya puede crear una contraseña nueva');
      }
      break;
    }
    case 'borrar-trabajador': {
      const t = S.trabajadores.find((x) => x.id === id);
      if (await confirmar(`¿Eliminar a ${t.nombre}?`, 'Ya no podrá entrar. Sus ventas anteriores se conservan en los registros.', 'Eliminar', true)) {
        await hacer(() => api('DELETE', `/api/trabajadores/${id}`), 'Trabajador eliminado');
      }
      break;
    }
  }
});

document.addEventListener('input', (e) => {
  const campo = e.target.dataset?.campo;
  if (!campo) return;
  const v = e.target.value;
  if (campo === 'nota-boleto') { borrador(S.mesaSel).nota = v; guardarBorradores(); }
  if (campo === 'm-nota' && S.modalPlato) S.modalPlato.nota = v;
  if (campo === 'buscar-plato') {
    // solo cambia la lista: si se redibujara todo, en el celular se cerraría el teclado
    S.buscar = v;
    $('#carta-mozo').innerHTML = cartaMozo();
    $('[data-accion="borrar-busqueda"]').hidden = !v;
  }
  if (campo === 'reserva-buscar' && S.formReserva) { S.formReserva.buscar = v; pintarCartaReserva(); }
  if (campo === 'recibido') { S.recibido = v; actualizarPago(); }
  if (campo === 'propina') { S.propina = v; actualizarPago(); }
  if (campo === 'cuenta-propina' && S.modalCuenta) {
    const c = S.cuentas.find((x) => x.id === S.modalCuenta.id);
    S.modalCuenta.propina = v;
    if (c) $('#cuenta-paga').textContent = clp(Math.max(0, aPagarDe(c, propinaCuenta())));
    $$('[data-accion="cuenta-propina"]').forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.monto) === propinaCuenta()));
  }
  if (campo === 'reparto') { S.reparto[e.target.dataset.id] = v; actualizarReparto(); }
});

// los apartados plegables de caja recuerdan si estaban abiertos al redibujarse
document.addEventListener('toggle', (e) => {
  if (!e.target.classList?.contains('caja-mas')) return;
  if (e.target.dataset.mas === 'platos') S.platosCerrados = !e.target.open;
  else if (e.target.dataset.mas === 'reservas') S.reservasMas = e.target.open;
  else S[e.target.dataset.mas ? 'ventasMas' : 'cajaMas'] = e.target.open;
}, true);
document.addEventListener('change', async (e) => {
  if (e.target.matches?.('[data-dia-cobros]')) { irDiaCobros(e.target.value); return; }
  if (e.target.matches?.('[data-mesa-llegada]')) { S.mesaLlegada = Number(e.target.value); return; }
  const cuentaMozo = e.target.dataset?.cuentaMozo;
  if (cuentaMozo) { await hacer(() => api('PUT', `/api/cuentas/${cuentaMozo}/mozo`, { mozo_id: Number(e.target.value) }), 'Mozo actualizado'); render(); return; }
  const mesa = e.target.dataset?.mesaMozo;
  if (!mesa) return;
  e.target.disabled = true;
  if (!(await hacer(() => api('PUT', `/api/mesas/${mesa}/mozo`, { mozo_id: e.target.value || null }), 'Mesa reasignada'))) render();
});

document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const fd = new FormData(f);
  const boton = f.querySelector('[type=submit]');
  const limpiar = (ids) => ids.forEach((k) => { const el = document.getElementById(k); if (el) { if (el.type === 'checkbox') el.checked = false; else if (el.tagName !== 'SELECT') el.value = ''; } });

  if (f.id === 'form-entrada') return enviarEntrada(f);
  if (boton) boton.disabled = true;
  let r = null;

  if (f.id === 'form-reserva') {
    const { id, items, antes, pagada } = S.formReserva;
    if (antes && !items.length) { toast('Elige al menos un plato o marca “Piden al llegar”', 'error'); boton.disabled = false; return; }
    const cuerpo = { ...Object.fromEntries(fd), personas: Number(fd.get('personas')), mesa_id: fd.get('mesa_id') || null, abono: pagada ? undefined : Math.round(Number(fd.get('abono'))),
      items: antes ? items.map((i) => ({ plato_id: i.plato_id, cantidad: i.cantidad })) : [] };
    r = await hacer(() => (id ? api('PUT', `/api/reservas/${id}`, cuerpo) : api('POST', '/api/reservas', cuerpo)), pagada ? 'Reserva actualizada' : cuerpo.abonado ? 'Reserva confirmada con su abono' : 'Reserva anotada. Ahora cobra el abono');
    if (r) { S.reservaSel = r.id; S.pagoOk = null; S.mesaLlegada = null; cerrarModal(); render(); verDetalleReserva(); }
  }
  if (f.id === 'form-plato') {
    const cuerpo = { nombre: fd.get('nombre'), descripcion: fd.get('descripcion'), precio: Number(fd.get('precio')), categoria_id: Number(fd.get('categoria_id')), alergenos: fd.getAll('alergenos'), disponible: fd.get('disponible') === 'on' };
    const id = f.dataset.id;
    r = await hacer(() => (id ? api('PUT', `/api/platos/${id}`, cuerpo) : api('POST', '/api/platos', cuerpo)), id ? 'Plato actualizado' : `“${cuerpo.nombre}” agregado a la carta`);
    if (r) cerrarModal();
  }
  if (f.id === 'form-precios') {
    const precios = [...fd].filter(([, v]) => Number(v) > 0).map(([id, v]) => ({ id: Number(id), precio: Math.round(Number(v)) }));
    if (!precios.length) toast('Escribe al menos un precio', 'error');
    else r = await hacer(() => api('PUT', '/api/platos/precios', { precios }), `${plural(precios.length, 'precio guardado', 'precios guardados')}`);
  }
  if (f.id === 'form-cat') {
    r = await hacer(() => api('POST', '/api/categorias', { nombre: fd.get('nombre'), es_ninos: fd.get('es_ninos') === 'on' }), 'Sección agregada');
    if (r) limpiar(['cat-nombre', 'cat-ninos']);
  }
  if (f.id === 'form-editar-cat') {
    r = await hacer(() => api('PUT', `/api/categorias/${f.dataset.id}`, { nombre: fd.get('nombre'), es_ninos: fd.get('es_ninos') === 'on' }), 'Sección actualizada');
    if (r) cerrarModal();
  }
  if (f.id === 'form-trabajador') {
    const nombre = fd.get('nombre');
    r = await hacer(() => api('POST', '/api/trabajadores', { nombre, cargo: fd.get('cargo') }));
    if (r) { limpiar(['t-nombre']); mostrarCodigo(nombre, r.codigo, 'fue agregado al equipo'); }
  }
  if (f.id === 'form-editar-trabajador') {
    r = await hacer(() => api('PUT', `/api/trabajadores/${f.dataset.id}`, { nombre: fd.get('nombre'), cargo: fd.get('cargo') }), 'Trabajador actualizado');
    if (r) {
      cerrarModal();
      if (r.codigo) mostrarCodigo(fd.get('nombre'), r.codigo, 'ahora es dueño y debe crear una contraseña nueva');
      if (Number(f.dataset.id) === yo().id) { S.sesion.usuario = { ...yo(), nombre: fd.get('nombre'), cargo: fd.get('cargo') }; guardado.set('sesion', S.sesion); montarApp(); }
    }
  }
  if (f.id === 'form-turno') {
    const turno = { inicio: fd.get('inicio'), fin: fd.get('fin') };
    r = await hacer(() => api('PUT', '/api/turno', turno), 'Horario guardado. Se aplica a las próximas sesiones.');
    if (r) { S.turno = turno; render(); }
  }
  if (f.id === 'form-tiempos') {
    r = await hacer(() => api('PUT', '/api/tiempos', { cocina: Number(fd.get('cocina')), mozo: Number(fd.get('mozo')) }), 'Tiempos guardados: ya se aplican en todas las tablets');
  }
  if (f.id === 'form-mesa') {
    const numero = Number(fd.get('numero'));
    if (!Number.isInteger(numero) || numero < 1 || numero > 999) { toast('Escribe un número de mesa entre 1 y 999', 'error'); if (boton) boton.disabled = false; return; }
    if (S.datos.mesas.some((m) => m.numero === numero)) { toast(`La mesa ${numero} ya existe`, 'error'); if (boton) boton.disabled = false; return; }
    cerrarModal();
    if (await confirmar(`¿Agregar la mesa ${numero}?`, 'Aparecerá de inmediato para mozos y caja.', 'Sí, agregar')) {
      r = await hacer(() => api('POST', '/api/mesas', { numero }), `Mesa ${numero} agregada`);
    }
    return;
  }
  if (f.id === 'form-propina-suelta') {
    const monto = Math.round(Number(fd.get('monto')));
    cerrarModal();
    if (!(await confirmar(`¿Agregar ${clp(monto)} al fondo de propinas?`, 'Úsalo para propinas que no se sumaron al cobrar una mesa. No cuenta como venta.', 'Sí, agregar'))) return;
    await hacer(() => api('POST', '/api/propinas/sueltas', { monto }), `${clp(monto)} agregados al fondo de propinas`);
    return;
  }
  if (f.id === 'form-reparto') { await repartir(); if (boton?.isConnected) actualizarReparto(); return; }
  if (f.id === 'form-mp-token') {
    try {
      const d = await api('PUT', '/api/pagos/token', { token: fd.get('token') });
      f.reset(); S.maquinas = d.maquinas;
      S.errorMp = '';
      await refrescar();
      if (d.maquinas.length === 1) await elegirMaquina(d.maquinas[0].id);
      else toast('Cuenta de Mercado Pago conectada. Ahora elige la máquina.', 'ok');
    } catch (err) { S.errorMp = err.message; render();  if (boton?.isConnected) boton.disabled = false; }
    return;
  }
  if (f.id === 'form-dispositivo') {
    r = await hacer(() => api('POST', '/api/dispositivos/aprobar', { codigo: fd.get('codigo'), nombre: fd.get('nombre') }), `"${fd.get('nombre')}" ya puede usar el sistema`);
    if (r) f.reset();
    return;
  }
  if (f.id === 'form-mi-clave') {
    try {
      await api('POST', '/api/mi-clave', { actual: fd.get('actual'), clave: fd.get('clave') });
      toast('Tu contraseña fue cambiada. Tus otras sesiones se cerraron.', 'ok');
      f.reset();
      r = true;
    } catch (err) { toast(err.message, 'error'); }
  }
  if (!r && boton && boton.isConnected) boton.disabled = false;
});

document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').hidden) cerrarModal(); });
window.addEventListener('hashchange', () => { if (S.sesion) cambiarVista(location.hash.slice(1)); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) verificarSesion(); });

/* ---------- app instalable y sin internet ---------- */
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); instalable = e; actualizarInstalar(); });
window.addEventListener('appinstalled', () => { instalable = null; actualizarInstalar(); toast('App instalada. Ábrela desde su ícono.', 'ok', 7000); });
if ('serviceWorker' in navigator && window.isSecureContext && !enApp()) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
function avisoRed() {
  let a = $('#aviso-red');
  if (navigator.onLine) { a?.remove(); return; }
  if (!a) {
    a = document.createElement('div');
    a.id = 'aviso-red';
    a.className = 'aviso-red';
    a.setAttribute('role', 'alert');
    a.textContent = 'Sin internet. Los cambios no se guardarán hasta que vuelva la conexión.';
    document.body.append(a);
  }
}
window.addEventListener('offline', avisoRed);
window.addEventListener('online', () => { avisoRed(); if (S.sesion) refrescar(); });

/* ---------- inicio ---------- */
// la bienvenida cubre la pantalla mientras la app se prepara debajo
bienvenida();
iniciar();

// el ícono del botón de pantalla completa sigue el estado real (también si se sale con el gesto del sistema)
document.addEventListener('fullscreenchange', () => {
  const b = document.querySelector('.btn-pantalla');
  if (b) b.innerHTML = icono(document.fullscreenElement ? 'pantallaSalir' : 'pantalla');
});
