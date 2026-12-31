// Conexión con Mercado Pago Point (la máquina de tarjetas) mediante la API de Orders.
// Documentación: https://www.mercadopago.cl/developers/es/docs/mp-point/payment-processing
// Los datos de la tarjeta nunca pasan por este sistema: solo se envía el monto y se lee el resultado.
const BASE = (process.env.MP_API_URL || 'https://api.mercadopago.com').replace(/\/+$/, '');
const ESPERA_MS = Number(process.env.MP_ESPERA_MS) || 15000;

class ErrorMp extends Error {
  // enviado = false: la petición nunca salió, así que en Mercado Pago no existe nada
  constructor(mensaje, { status = 0, codigo = '', enviado = true } = {}) {
    super(mensaje);
    this.status = status;
    this.codigo = codigo;
    this.enviado = enviado;
  }
}
const SIN_ENVIAR = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT']);

function crearCliente(token) {
  async function pedir(metodo, ruta, { cuerpo, llave, cabeceras, sinRespuesta } = {}) {
    let r;
    let datos;
    try {
      r = await fetch(BASE + ruta, {
        method: metodo,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          ...(llave ? { 'X-Idempotency-Key': llave } : {}),
          ...cabeceras,
        },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
        signal: AbortSignal.timeout(ESPERA_MS),
      });
      datos = await r.json().catch(() => null);
    } catch (e) {
      throw new ErrorMp('No hay conexión con Mercado Pago', { enviado: !SIN_ENVIAR.has(e?.cause?.code || e?.code) });
    }
    if (!r.ok) {
      const e = datos?.errors?.[0];
      const codigo = String(e?.code || datos?.errorKey || datos?.error || datos?.code || '').slice(0, 80);
      const motivo = String(e?.details?.[0] || e?.message || datos?.message || '').slice(0, 200);
      throw new ErrorMp(`Mercado Pago respondió ${r.status}${codigo || motivo ? ` (${[codigo, motivo].filter(Boolean).join(': ')})` : ''}`, { status: r.status, codigo });
    }
    if (!datos && !sinRespuesta) throw new ErrorMp('Mercado Pago dio una respuesta que no se entiende', { status: r.status });
    return datos;
  }

  return {
    async maquinas() {
      const d = await pedir('GET', '/terminals/v1/list?limit=50&offset=0');
      return (d.data?.terminals || []).map((t) => ({ id: String(t.id), modo: String(t.operating_mode || '') }));
    },
    // modo PDV: la máquina espera los cobros que le manda este sistema
    activarPdv: (id) => pedir('PATCH', '/terminals/v1/setup', { cuerpo: { terminals: [{ id, operating_mode: 'PDV' }] }, sinRespuesta: true }),
    // repetir la misma llave no crea un segundo cobro
    crearOrden: ({ llave, referencia, monto, maquina, descripcion }) => pedir('POST', '/v1/orders', {
      llave,
      cuerpo: {
        type: 'point',
        external_reference: referencia,
        expiration_time: 'PT10M',
        transactions: { payments: [{ amount: String(monto) }] },
        config: { point: { terminal_id: maquina, print_on_terminal: 'seller_ticket' } },
        description: descripcion,
      },
    }),
    // la máquina imprime el texto; Mercado Pago exige entre 100 y 4096 caracteres
    imprimir: ({ llave, referencia, maquina, contenido }) => pedir('POST', '/terminals/v1/actions', {
      llave,
      cuerpo: { type: 'print', external_reference: referencia, config: { point: { terminal_id: maquina, subtype: 'custom' } }, content: contenido },
    }),
    verOrden: (id) => pedir('GET', `/v1/orders/${encodeURIComponent(id)}`),
    // con la orden ya en la máquina la cancelación es solo una solicitud: hay que volver a consultar el estado
    cancelarOrden: (id, llave) => pedir('POST', `/v1/orders/${encodeURIComponent(id)}/cancel`, {
      llave, cabeceras: { 'x-allow-cancelable-status': 'at_terminal' },
    }),
  };
}

module.exports = { crearCliente, ErrorMp };
