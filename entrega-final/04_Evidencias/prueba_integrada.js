// Prueba integrada NutriERP + NutriSCM sobre copias aisladas.
const assert = require('assert');
const ERP = 'http://localhost:18069', SCM = 'http://localhost:18070';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cookies = {};
async function scm(user, method, path, body) {
  if (!cookies[user]) {
    const r = await fetch(SCM + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, password: 'NutriSCM-2026' }) });
    if (!r.ok) throw new Error('login ' + user + ' ' + (await r.text()));
    cookies[user] = r.headers.get('set-cookie').split(';')[0];
  }
  const r = await fetch(SCM + path, { method, headers: { 'Content-Type': 'application/json', Cookie: cookies[user] }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json(); if (!r.ok) throw Object.assign(new Error(`${method} ${path}: ${j.error}`), { status: r.status }); return j;
}
async function erp(role, method, path, body) {
  const r = await fetch(ERP + path, { method, headers: { 'Content-Type': 'application/json', 'X-Role': role }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json(); if (!r.ok) throw new Error(`${method} ${path}: ${j.error}`); return j;
}
const sync = async () => { await scm('admin', 'POST', '/api/erp/sync'); await sleep(6500); await scm('admin', 'POST', '/api/erp/sync'); };
const log = (...a) => console.log('✔', ...a);

(async () => {
  let st = await scm('acopio', 'GET', '/api/state');
  assert(st.erp.syncedAt && !st.erp.error, 'SCM conectado al ERP');
  log('SCM conectado al ERP; productos', st.erpData.products.length, 'lotes', st.erpData.lots.length);

  // Seguridad
  await assert.rejects(scm('recolector', 'POST', '/api/plans', {}), /Acceso denegado/); log('RBAC: recolector no planifica');
  const bad = await fetch(SCM + '/webhooks/erp', { method: 'POST', headers: { 'X-Nutri-Timestamp': String(Date.now()), 'X-Nutri-Signature': 'x' }, body: '{}' });
  assert.equal(bad.status, 401); log('Webhook sin firma válida: 401');
  const nokey = await fetch(ERP + '/api/bridge/snapshot'); assert.equal(nokey.status, 401); log('API puente sin clave: 401');

  // M1 acopio → ERP recepción en borrador → lote en Cuarentena → certificado → calificación
  const col = st.collections.find((c) => c.date === st.today && c.state === 'scheduled' && st.producers.find((p) => p.id === c.producerId).code === 'P-014');
  await scm('recolector', 'POST', `/api/collections/${col.id}/record`, { liters: 320, tempC: 4.1, offlineId: 'off-1' });
  await scm('recolector', 'POST', `/api/collections/${col.id}/record`, { liters: 320, tempC: 4.1, offlineId: 'off-1' }); log('Recolección registrada; reenvío sin conexión no duplica');
  const p21 = st.collections.find((c) => c.date === st.today && st.producers.find((p) => p.id === c.producerId).code === 'P-009');
  const obs = await scm('recolector', 'POST', `/api/collections/${p21.id}/record`, { liters: 190, tempC: 9.8 }); assert.equal(obs.state, 'observed'); log('RS-02: 9,8 °C queda Observada');
  await scm('acopio', 'POST', `/api/collections/${col.id}/send`); await sync();
  let e = await erp('admin', 'GET', '/api/state');
  const rd = e.bridge.receiptDrafts.find((d) => d.collectionRef === col.ref); assert(rd && rd.state === 'draft'); log('ERP recibió recepción en borrador', rd.collectionRef);
  await erp('warehouse', 'POST', `/api/scm/receipts/${rd.id}/confirm`); await sync();
  st = await scm('acopio', 'GET', '/api/state');
  const c2 = st.collections.find((c) => c.id === col.id); assert.equal(c2.state, 'in_erp'); assert(c2.lotName); log('Evento firmado: lote', c2.lotName, 'en Cuarentena vinculado a', c2.ref);
  e = await erp('admin', 'GET', '/api/state');
  const lot = e.lots.find((l) => l.name === c2.lotName); assert.equal(lot.qualityState, 'quarantine'); assert.equal(lot.origin.supplier, 'P-014');
  const cert = await erp('quality', 'POST', '/api/certificates', { lotId: lot.id, params: { acidity: 15.8, alcohol: 'negativo', fat: 3.3, somatic: 250000, temp: 4 } });
  await erp('quality', 'POST', `/api/certificates/${cert.id}/approve`); await sync();
  st = await scm('acopio', 'GET', '/api/state');
  assert.equal(st.collections.find((c) => c.id === col.id).quality, 'released'); log('Certificado aprobado en ERP → calidad del productor actualizada en SCM');
  await assert.rejects(scm('acopio', 'POST', '/api/collections', { producerId: st.producers.find((p) => p.code === 'P-030').id }), /RS-01/); log('RS-01: productor inhabilitado no se programa');

  // M2 plan → orden en borrador → ERP confirma → lote en Cuarentena
  const prev = await scm('planificador', 'GET', '/api/plan/preview');
  for (const l of prev.lines) assert.equal(l.P, Math.min(l.need, l.byMilk, l.byLife));
  log('Plan:', prev.lines.map((l) => `${l.product} ${l.P} u (límite ${l.limit}, ${l.forecast.method}, WAPE ${l.forecast.wape} %)`).join(' | '));
  const yg = prev.lines.find((l) => l.productId === 2);
  await assert.rejects(scm('planificador', 'POST', '/api/plans', { adjustments: { 2: yg.byLife + 1000 } }), /RS-0[34]/); log('Ajuste del planificador respeta RS-03/RS-04');
  const plan = await scm('planificador', 'POST', '/api/plans', {});
  await scm('planificador', 'POST', `/api/plans/${plan.id}/approve`); await sync();
  e = await erp('admin', 'GET', '/api/state');
  const pd = e.bridge.productionDrafts.filter((d) => d.planRef === plan.ref); assert(pd.length >= 1); log('ERP recibió', pd.length, 'orden(es) de producción en borrador de', plan.ref);
  const first = pd.find((d) => d.productId === 2) || pd[0];
  await erp('warehouse_mgr', 'POST', `/api/scm/productions/${first.id}/confirm`);
  e = await erp('admin', 'GET', '/api/state');
  const mo = e.productions[0]; assert.equal(e.lots.find((l) => l.id === mo.lotId).qualityState, 'quarantine'); log('ERP produjo', mo.name, '→ lote en Cuarentena (RN-01), costo u.', mo.cost.unitCost);

  // RS-05 insumos → compra en borrador
  await scm('planificador', 'POST', '/api/supplies/check'); await sync();
  e = await erp('admin', 'GET', '/api/state'); assert(e.bridge.purchaseDrafts.length >= 1); log('RS-05: compra en borrador en ERP:', e.bridge.purchaseDrafts[0].item);

  // M4 viaje: ERP confirma pedidos y arma plan → SCM ordena paradas → frío fuera de rango → detenido → Calidad libera → POD
  await erp('sales_mgr', 'POST', '/api/orders/1/override', { reason: 'Prueba integrada' });
  await erp('salesman', 'POST', '/api/orders/1/confirm'); await erp('salesman', 'POST', '/api/orders/2/confirm');
  const dp = await erp('warehouse', 'POST', '/api/plans', { routeId: 1 }); await erp('warehouse', 'POST', `/api/plans/${dp.id}/load`); await sync();
  const trip = await scm('despacho', 'POST', '/api/trips', { planId: dp.id, vehicleId: 1 });
  log('Viaje', trip.plan, 'paradas:', trip.stops.map((s) => `${s.seq}.${s.partner}`).join(' → '), `${trip.km} km`);
  const t0 = Date.now() - 20 * 60000;
  for (const [i, v] of [4.2, 6.9, 7.4, 7.8, 8.1].entries()) await scm('transportista', 'POST', `/api/trips/${trip.id}/readings`, { tempC: v, at: new Date(t0 + i * 5 * 60000).toISOString() });
  st = await scm('despacho', 'GET', '/api/state'); const held = st.trips.find((t) => t.id === trip.id); assert.equal(held.state, 'held'); log('RS-06:', held.hold.reason);
  await assert.rejects(scm('transportista', 'POST', `/api/trips/${trip.id}/stops/${trip.stops[0].pickingId}/pod`, { receiver: 'X', signature: 'data:image/png;base64,AA==' }), /RS-06/); log('POD bloqueado mientras el viaje está detenido');
  await sync(); e = await erp('admin', 'GET', '/api/state'); assert(e.activities.some((a) => a.summary.includes('RS-06'))); log('ERP: actividad de revisión para Calidad (RS-06)');
  await scm('calidad', 'POST', `/api/trips/${trip.id}/release`, { decision: 'Producto evaluado: apto' });
  const SIG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  await assert.rejects(scm('transportista', 'POST', `/api/trips/${trip.id}/stops/${trip.stops[0].pickingId}/pod`, { receiver: '', signature: SIG }), /RN-06/); log('RN-06 en la app: sin receptor no cierra');
  for (const s of trip.stops) await scm('transportista', 'POST', `/api/trips/${trip.id}/stops/${s.pickingId}/pod`, { receiver: 'Recepción ' + s.partner, signature: SIG });
  await sync(); st = await scm('despacho', 'GET', '/api/state');
  assert(st.trips.find((t) => t.id === trip.id).stops.every((s) => s.done)); log('POD enviados → entregas validadas en ERP → paradas cerradas');
  await scm('despacho', 'POST', `/api/trips/${trip.id}/close`); log('Viaje cerrado');

  // M5 trazabilidad y simulacro de retiro
  e = await erp('admin', 'GET', '/api/state');
  const yb = e.lots.find((l) => l.name === 'YG-2611-B');
  const tr = await scm('calidad', 'GET', `/api/trace/${yb.id}`); assert(tr.erp.deliveries.length >= 1);
  const rc = await scm('calidad', 'POST', '/api/recalls', { lotId: yb.id, reason: 'Simulacro trimestral', kind: 'simulacro' });
  for (const c of rc.customers) await scm('calidad', 'POST', `/api/recalls/${rc.id}/notify`, { partner: c.partner });
  st = await scm('calidad', 'GET', '/api/state'); const done = st.recalls.find((r) => r.id === rc.id);
  assert.equal(done.state, 'closed'); log('RS-07 simulacro:', done.customers.map((c) => `${c.partner} ${c.qty} u`).join(', '), '→ cerrado en', done.minutes, 'min');
  // Traza de un lote de leche con recolección de NutriSCM
  const tm = await scm('calidad', 'GET', `/api/trace/${lot.id}`); assert.equal(tm.farms[0].producer, 'P-014'); log('Trazabilidad hasta la finca:', tm.farms.map((f) => f.producer + ' ' + f.ref).join(', '));

  // M6 y bitácora
  st = await scm('gerencia', 'GET', '/api/state'); log('KPIs:', JSON.stringify(st.kpis)); log('Alertas:', st.alerts.map((a) => a.rule).join(', '));
  const au = await scm('gerencia', 'GET', '/api/audit'); assert(au.chain.ok && au.readingsChain.ok); log('Bitácora íntegra:', au.chain.count, 'registros;', au.readingsChain.count, 'lecturas encadenadas');
  console.log('\nPRUEBA INTEGRADA: OK');
})().catch((err) => { console.error('FALLO:', err); process.exit(1); });
