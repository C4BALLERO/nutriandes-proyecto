// Cliente de ejemplo de VentaSmart (sección 6.6 del informe).
// Consulta el crédito, crea un pedido de preventa, lo pre-valida e intenta confirmarlo.
// Uso: node ventasmart_client.js [partnerId] [productId] [cantidad]
const BASE = process.env.NUTRI_URL || 'http://localhost:8069';
const [partnerId = 1, productId = 2, qty = 50] = process.argv.slice(2).map(Number);

async function call(method, path, body) {
  const res = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', 'X-Role': 'integration' }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json();
  if (!res.ok) { const e = new Error(data.error); e.status = res.status; throw e; }
  return data;
}

(async () => {
  console.log(`Conectado a ${BASE} como usuario de integración`);
  console.log('Estado de crédito:', await call('GET', `/api/partners/${partnerId}/credit-status`));
  const order = await call('POST', '/api/orders', { partnerId, lines: [{ productId, qty }] });
  console.log(`Pedido creado, id = ${order.id} (${order.name})`);
  const chk = await call('POST', `/api/orders/${order.id}/check-credit`);
  console.log('Pre-validación de crédito:', chk);
  try {
    console.log('Pedido confirmado:', await call('POST', `/api/orders/${order.id}/confirm`));
  } catch (e) {
    console.log('Pedido NO confirmado ->', e.message);
  }
})().catch((e) => { console.error('Error:', e.message); process.exit(1); });
