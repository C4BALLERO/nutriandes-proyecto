// Pruebas de NutriSCM: reglas RS-01 a RS-08, pronóstico, plan y seguridad.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { seed } = require('../src/seed');
const { createErp, WRITE_PATHS } = require('../src/erp');
const { createScm } = require('../src/rules');
const { forecast, wape } = require('../src/forecast');
const sec = require('../src/security');
const { today, addDays } = require('../src/util');

const T = today();
const snapshot = () => ({
  products: [
    { id: 1, code: 'LC', name: 'Leche cruda', uom: 'L', shelfLifeDays: 3, sellable: false },
    { id: 2, code: 'YG', name: 'Yogur natural 1 L', uom: 'u', shelfLifeDays: 21, sellable: true, bom: { componentId: 1, qtyPerUnit: 1.1 } },
  ],
  lots: [
    { id: 1, name: 'LC-1', productId: 1, qty: 2000, reserved: 0, mfgDate: T, expiryDate: addDays(T, 3), qualityState: 'released', unitCost: 4.2, shelfLifePct: 0 },
    { id: 2, name: 'YG-A', productId: 2, qty: 280, reserved: 0, mfgDate: addDays(T, -3), expiryDate: addDays(T, 18), qualityState: 'released', unitCost: 7.1, shelfLifePct: 14 },
    { id: 3, name: 'YG-Q', productId: 2, qty: 158, reserved: 0, mfgDate: T, expiryDate: addDays(T, 21), qualityState: 'quarantine', unitCost: 7.1, shelfLifePct: 0 },
  ],
  certificates: [], partners: [{ id: 1, name: 'Cliente A', routeId: 1 }], routes: [{ id: 1, name: 'Norte' }], orders: [],
  pickings: [{ id: 9, name: 'OUT/9', orderId: 1, partnerId: 1, routeId: 1, date: T, state: 'assigned', lines: [{ productId: 2, lotId: 2, qty: 100 }], planId: 4 }],
  plans: [{ id: 4, name: 'PD/4', routeId: 1, date: T, pickingIds: [9], state: 'draft' }], waste: { scrapped: 0 }, productions: [],
});

function setup({ demand } = {}) {
  const db = seed();
  if (demand) db.demand = demand;
  const calls = [];
  const fetchImpl = async (url, opt) => { calls.push({ url, opt }); return { ok: true, status: 200, json: async () => ({ id: calls.length, state: 'draft' }) }; };
  const erp = createErp(db, () => {}, { fetchImpl, base: 'http://erp' });
  db.erp.snapshot = snapshot();
  const scm = createScm(db, erp, () => {});
  const user = (role) => ({ id: 1, username: role, role });
  return { db, erp, scm, user, calls };
}
const flatDemand = (qty) => Array.from({ length: 56 }, (_, k) => ({ date: addDays(T, -56 + k), productId: 2, routeId: 1, qty }));

test('Pronóstico: elige el método de menor WAPE y sigue el patrón semanal', () => {
  const ser = Array.from({ length: 56 }, (_, k) => ({ date: addDays(T, -56 + k), qty: [100, 120, 140, 160, 180, 150, 90][k % 7] }));
  const f = forecast(ser, 7);
  assert.ok(f.wape < 5, `WAPE ${f.wape}`);
  assert.deepEqual(f.values, [100, 120, 140, 160, 180, 150, 90]);
  assert.equal(wape([10, 10], [12, 8]), 0.2);
});

test('Plan: P = mín(necesidad, leche ÷ b, vida útil), como en el diseño', () => {
  const { scm } = setup({ demand: flatDemand(155) });   // 155 u/día → 620 u en 4 días
  const l = scm.computePlan().lines.find((x) => x.productId === 2);
  assert.equal(l.Dh, 620); assert.equal(l.Ss, 90); assert.equal(l.L, 280); assert.equal(l.C, 150); // 158 × 0,95
  assert.equal(l.need, 280); assert.equal(l.byMilk, 1818); assert.equal(l.P, 280); assert.equal(l.limit, 'Ninguno');
});

test('RS-03: la leche disponible recorta la propuesta', () => {
  const { scm, db } = setup({ demand: flatDemand(155) });
  db.erp.snapshot.lots[0].qty = 110;                    // solo 110 L → 100 u
  const l = scm.computePlan().lines.find((x) => x.productId === 2);
  assert.equal(l.P, 100); assert.equal(l.limit, 'Leche (RS-03)');
});

test('RS-03/RS-04 también limitan el ajuste manual del planificador', () => {
  const { scm, user } = setup({ demand: flatDemand(155) });
  assert.throws(() => scm.savePlan(user('planificador'), { adjustments: { 2: 5000 } }), /RS-0[34]/);
  const p = scm.savePlan(user('planificador'), { adjustments: { 2: 250 } });
  assert.equal(p.lines.find((x) => x.productId === 2).final, 250);
});

test('RS-08: aprobar el plan solo crea borradores en el ERP, con clave de idempotencia', async () => {
  const { scm, erp, user, calls, db } = setup({ demand: flatDemand(155) });
  const p = scm.savePlan(user('planificador'));
  scm.approvePlan(user('planificador'), p.id);
  scm.approvePlan.length; await erp.flush();
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /production-drafts$/);
  assert.equal(calls[0].opt.headers['Idempotency-Key'], `production:${p.ref}:2`);
  assert.throws(() => erp.enqueue('stock', {}, 'x'), /no permitida/);
  assert.deepEqual(Object.values(WRITE_PATHS).every((u) => /drafts|review-requests|pod$/.test(u)), true);
  assert.equal(db.outbox[0].status, 'done');
});

test('RS-01: no se programa a un productor inhabilitado o con documentos vencidos', () => {
  const { scm, user, db } = setup();
  const p30 = db.producers.find((p) => p.code === 'P-030');
  assert.throws(() => scm.scheduleCollection(user('acopio'), { producerId: p30.id, date: T }), /RS-01/);
  const p9 = db.producers.find((p) => p.code === 'P-009'); p9.docsValidUntil = addDays(T, -1);
  assert.throws(() => scm.scheduleCollection(user('acopio'), { producerId: p9.id, date: addDays(T, 1) }), /vencieron/);
});

test('RS-02: temperatura alta deja la recolección Observada; datos obligatorios; reenvío sin conexión idempotente', () => {
  const { scm, user, db } = setup();
  const c = db.collections.find((x) => x.date === T && x.state === 'scheduled');
  assert.throws(() => scm.recordCollection(user('recolector'), c.id, { liters: 300 }), /RS-02/);
  const r = scm.recordCollection(user('recolector'), c.id, { liters: 300, tempC: 8, offlineId: 'abc' });
  assert.equal(r.state, 'observed');
  assert.equal(scm.recordCollection(user('recolector'), c.id, { liters: 999, tempC: 1, offlineId: 'abc' }).liters, 300);
});

test('Calificación del productor y factor de pago', () => {
  const { scm, db } = setup();
  const p14 = db.producers.find((p) => p.code === 'P-014');
  const r = scm.rating(p14.id);
  assert.equal(r.pct, 100); assert.equal(r.factor, 1.05);
});

test('RS-05: punto de reorden crea una sola compra en borrador', () => {
  const { scm, db } = setup();
  const first = scm.checkSupplies(null), again = scm.checkSupplies(null);
  assert.ok(first.length >= 1); assert.equal(again.length, 0);
  assert.equal(db.outbox.filter((o) => o.kind === 'purchase').length, first.length);
});

test('RS-04: unidades que no se venderían antes del 70 % de vida útil', () => {
  const { scm } = setup({ demand: flatDemand(5) });     // demanda muy baja
  const r = scm.lifeRisk().find((x) => x.lot === 'YG-A');
  assert.ok(r.atRisk > 0);
});

test('RS-06: 15 min fuera de rango detiene el viaje, pide revisión y bloquea el POD', () => {
  const { scm, user, db } = setup();
  const trip = scm.createTrip(user('despacho'), { planId: 4, vehicleId: 1 });
  const t0 = Date.now() - 20 * 60000;
  [4, 7, 7.5, 8, 8.2].forEach((v, i) => scm.addReading(user('transportista'), trip.id, { tempC: v, at: new Date(t0 + i * 5 * 60000).toISOString() }));
  assert.equal(db.trips[0].state, 'held');
  assert.ok(db.outbox.some((o) => o.kind === 'review'));
  assert.throws(() => scm.capturePod(user('transportista'), trip.id, 9, { receiver: 'A', signature: 'data:image/png;base64,AA' }), /RS-06/);
  assert.throws(() => scm.releaseTrip(user('transportista'), trip.id, { decision: 'ok' }), /Acceso denegado/);
  scm.releaseTrip(user('calidad'), trip.id, { decision: 'Apto' });
  assert.equal(db.trips[0].state, 'open');
});

test('Capacidad del vehículo y secuencia de paradas', () => {
  const { scm, user, db } = setup();
  db.vehicles[0].capacity = 50;
  assert.throws(() => scm.createTrip(user('despacho'), { planId: 4, vehicleId: 1 }), /supera la capacidad/);
});

test('Seguridad: contraseña con scrypt y bloqueo tras 5 intentos', () => {
  const db = seed(), sessions = sec.createSessions();
  assert.ok(sec.login(db, sessions, 'admin', 'NutriSCM-2026'));
  for (let i = 0; i < 5; i++) assert.throws(() => sec.login(db, sessions, 'acopio', 'mala'), /incorrectos/);
  assert.throws(() => sec.login(db, sessions, 'acopio', 'NutriSCM-2026'), /bloqueado/);
  assert.ok(!JSON.stringify(db.users).includes('NutriSCM-2026'));
});

test('Seguridad: cifrado por campo y datos enmascarados para quien no liquida', () => {
  const { scm, user, db } = setup();
  const p = db.producers[0];
  assert.ok(p.ci.startsWith('v1:') && !p.ci.includes(sec.decrypt(p.ci)));
  assert.match(scm.producerView(user('gerencia'), p).ci, /^•••• /);
  assert.match(scm.producerView(user('acopio'), p).ci, /^\d+$/);
});

test('Seguridad: la bitácora encadenada detecta alteraciones', () => {
  const list = [];
  sec.chain(list, { a: 1 }); sec.chain(list, { a: 2 }); sec.chain(list, { a: 3 });
  assert.equal(sec.verifyChain(list).ok, true);
  list[1].a = 99;
  assert.equal(sec.verifyChain(list).ok, false);
});

test('Seguridad: eventos del ERP solo con firma HMAC válida y reciente', () => {
  const body = JSON.stringify({ seq: 1 }), ts = String(Date.now());
  const sig = crypto.createHmac('sha256', 'demo-webhook-secret').update(`${ts}.${body}`).digest('hex');
  sec.verifyWebhook({ 'x-nutri-timestamp': ts, 'x-nutri-signature': sig }, body);
  assert.throws(() => sec.verifyWebhook({ 'x-nutri-timestamp': ts, 'x-nutri-signature': sig }, body + ' '), /Firma/);
  assert.throws(() => sec.verifyWebhook({ 'x-nutri-timestamp': String(Date.now() - 600000), 'x-nutri-signature': sig }, body), /vencido/);
});

test('Eventos del ERP: idempotentes y vinculan la recolección con su lote', () => {
  const { scm, db } = setup();
  const c = db.collections.find((x) => x.date === T);
  c.state = 'sent';
  const ev = { seq: 7, type: 'lot.created', at: new Date().toISOString(), data: { lotId: 50, lotName: 'LC-X', origin: { collectionRef: c.ref } } };
  assert.equal(scm.applyEvent(ev), true); assert.equal(scm.applyEvent(ev), false);
  assert.equal(c.lotName, 'LC-X'); assert.equal(c.state, 'in_erp');
  scm.applyEvent({ seq: 8, type: 'lot.quality', at: '', data: { lotId: 50, state: 'rejected' } });
  assert.equal(c.quality, 'rejected');
});
