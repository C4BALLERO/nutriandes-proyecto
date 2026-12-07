// Pruebas de las reglas RN-01 a RN-08 sobre los datos de demostración.
const test = require('node:test');
const assert = require('node:assert/strict');
const { seed } = require('../src/seed');
const { createRules } = require('../src/rules');

const fresh = () => { const db = seed(); return { db, r: createRules(db, () => {}) }; };
const SIG = 'data:image/png;base64,iVBORw0KGgo=';

test('RN-01: lote recibido nace en Cuarentena', () => {
  const { r } = fresh();
  assert.equal(r.receiveRawMilk('warehouse', { qty: 500 }).qualityState, 'quarantine');
});

test('RN-01/02: certificado conforme libera; no conforme no se aprueba; rechazo exige motivo', () => {
  const { db, r } = fresh();
  r.approveCertificate('quality', 1);
  assert.equal(db.lots.find((l) => l.name === 'LC-2611-001').qualityState, 'released');
  assert.throws(() => r.approveCertificate('quality', 2), /no es conforme/);
  assert.throws(() => r.rejectCertificate('quality', 2, { reason: '' }), /motivo/);
  r.rejectCertificate('quality', 2, { reason: 'Acidez 21,5 °D y alcohol positivo' });
  assert.equal(db.lots.find((l) => l.name === 'LC-2611-002').qualityState, 'rejected');
  assert.ok(db.activities.some((a) => a.assignee === 'Responsable de producción'));
});

test('Seguridad: preventista no aprueba certificados ni autoriza excepciones', () => {
  const { r } = fresh();
  assert.throws(() => r.approveCertificate('salesman', 1), /Acceso denegado/);
  assert.throws(() => r.overrideCredit('salesman', 1, { reason: 'x' }), /Acceso denegado/);
});

test('RN-05: mora bloquea; excepción del Jefe de ventas permite confirmar', () => {
  const { r } = fresh();
  assert.equal(r.creditStatus(1).overdue_days, 70);
  assert.throws(() => r.confirmOrder('salesman', 1), /70 días de mora/);
  r.overrideCredit('sales_mgr', 1, { reason: 'Cliente estratégico, compromiso de pago' });
  assert.equal(r.confirmOrder('salesman', 1).state, 'sale');
});

test('RN-05: cliente sin crédito (límite 0) es rechazado por límite', () => {
  const { r } = fresh();
  const o = r.saveOrder('salesman', null, { partnerId: 5, lines: [{ productId: 2, qty: 1 }] });
  assert.throws(() => r.confirmOrder('salesman', o.id), /supera el límite/);
});

test('RN-02/03: FEFO reserva YG-2611-B antes que YG-2611-A y nunca YG-2611-C (cuarentena)', () => {
  const { db, r } = fresh();
  r.overrideCredit('sales_mgr', 1, { reason: 'ok' });
  r.confirmOrder('salesman', 1);
  const pk = db.pickings[0];
  const yg = pk.lines.filter((l) => l.productId === 2).map((l) => [db.lots.find((x) => x.id === l.lotId).name, l.qty]);
  assert.deepEqual(yg, [['YG-2611-B', 120]]);
  // 900 u piden más que lo liberado (YG-2611-C en cuarentena no cuenta)
  const big = r.saveOrder('salesman', null, { partnerId: 2, lines: [{ productId: 2, qty: 900 }] });
  r.overrideCredit('sales_mgr', big.id, { reason: 'prueba' });
  assert.throws(() => r.confirmOrder('salesman', big.id), /insuficiente/);
});

test('RN-06: sin POD no se entrega ni factura; con POD sí; plan consolida carga', () => {
  const { db, r } = fresh();
  r.overrideCredit('sales_mgr', 1, { reason: 'ok' });
  r.confirmOrder('salesman', 1); r.confirmOrder('salesman', 2);
  const plan = r.createPlan('warehouse', { routeId: 1 });
  r.loadPlan('warehouse', plan.id); r.consolidatePlan('warehouse', plan.id);
  const yb = plan.loadList.find((l) => l.productId === 2);
  assert.equal(yb.qty, 150); // 120 Hipermaxi + 30 El Prado del lote YG-2611-B
  const pk = db.pickings.find((p) => p.orderId === 1);
  assert.throws(() => r.validatePicking('warehouse', pk.id), /POD/);
  assert.throws(() => r.deliverPlan('warehouse', plan.id), /pendientes/);
  assert.throws(() => r.createInvoice('accountant', 1), /entregadas/);
  r.savePod('warehouse', pk.id, { receiver: 'María López', signature: SIG });
  r.validatePicking('warehouse', pk.id);
  const inv = r.createInvoice('accountant', 1);
  const posted = r.postInvoice('accountant', inv.id);
  assert.equal(posted.state, 'posted');
  const e = posted.entry.lines; assert.equal(e.reduce((s, l) => s + l.debit, 0).toFixed(2), e.reduce((s, l) => s + l.credit, 0).toFixed(2));
});

test('RN-04: alerta de vida útil para YG-2611-B, sin repetirse', () => {
  const { db, r } = fresh();
  r.runCron(); r.runCron();
  assert.equal(db.activities.filter((a) => a.summary.includes('YG-2611-B')).length, 1);
});

test('Cobranza: antigüedad suma 19.340 Bs. en tramos', () => {
  const { r } = fresh();
  const ag = r.aging();
  const t = (k) => ag.reduce((s, x) => s + x[k], 0);
  assert.equal(t('total'), 19340);
  assert.deepEqual([t('current'), t('d30'), t('d60'), t('d90')], [3400, 3540, 2600, 9800]);
});

test('RN-08: costo real de producción y lote nuevo en Cuarentena', () => {
  const { db, r } = fresh();
  const mo = r.produce('warehouse_mgr', { productId: 2, qty: 100 });
  // 105 L * 4,2 + 2 h * 60 + 100 * 0,9
  assert.deepEqual(mo.cost, { materials: 441, labor: 120, extra: 90, total: 651, unitCost: 6.51 });
  assert.equal(db.lots.find((l) => l.id === mo.lotId).qualityState, 'quarantine');
});

test('SIN: sin URL informa configuración; pasarela caída deja Pendiente', async () => {
  const { db, r } = fresh();
  await assert.rejects(r.sendToSin('accountant', 1), /pasarela/);
  db.settings.sinGatewayUrl = 'http://127.0.0.1:9/no-existe';
  const inv = await r.sendToSin('accountant', 1);
  assert.equal(inv.sin.state, 'pending');
});

test('Mermas: solo se da de baja un lote vencido o rechazado; registra el valor', () => {
  const { db, r } = fresh();
  const fresco = db.lots.find((l) => l.name === 'YG-2611-A');
  assert.throws(() => r.scrapLot('warehouse_mgr', fresco.id, {}), /no está vencido ni rechazado/);
  const venc = db.lots.find((l) => l.name === 'YG-2610-Z');
  assert.throws(() => r.scrapLot('warehouse', venc.id, {}), /Acceso denegado/);
  assert.equal(r.wasteReport().toScrap.length, 1);
  r.scrapLot('warehouse_mgr', venc.id, { reason: 'Alimento animal' });
  assert.equal(venc.qty, 0);
  assert.equal(r.wasteReport().totals.scrapped, 284); // 40 u * 7,10 Bs.
  assert.equal(r.wasteReport().toScrap.length, 0);
});

test('FEFO no reserva lotes vencidos aunque estén Liberados', () => {
  const { db, r } = fresh();
  const o = r.saveOrder('salesman', null, { partnerId: 2, lines: [{ productId: 2, qty: 10 }] });
  r.confirmOrder('salesman', o.id);
  const names = db.pickings[0].lines.map((l) => db.lots.find((x) => x.id === l.lotId).name);
  assert.ok(!names.includes('YG-2610-Z'));
});

test('Trazabilidad: del lote de yogur producido hasta el cliente', () => {
  const { db, r } = fresh();
  const mo = r.produce('warehouse_mgr', { productId: 2, qty: 50 });
  const t = r.trace(mo.lotId);
  assert.equal(t.madeBy.name, mo.name);
  assert.equal(t.origin[0].lot, 'LC-2611-000');
  assert.equal(r.trace(1).usedIn[0].production, mo.name);
  r.overrideCredit('sales_mgr', 1, { reason: 'ok' }); r.confirmOrder('salesman', 1);
  const yb = db.lots.find((l) => l.name === 'YG-2611-B');
  assert.equal(r.trace(yb.id).deliveries[0].partner, 'Supermercados Hipermaxi S.A.');
});

test('Aviso al preventista cuando su pedido queda bloqueado (sin repetir)', () => {
  const { db, r } = fresh();
  assert.throws(() => r.confirmOrder('salesman', 1));
  assert.throws(() => r.confirmOrder('salesman', 1));
  assert.equal(db.activities.filter((a) => a.assignee === 'Carlos Rojas' && a.summary.includes('S00001')).length, 1);
});

test('Reintento automático de facturas pendientes en la pasarela', async () => {
  const { db, r } = fresh();
  db.settings.sinGatewayUrl = 'http://127.0.0.1:9/no-existe';
  await r.sendToSin('accountant', 1);
  assert.equal(await r.retryPendingSin(), 1);
  assert.equal(db.invoices.find((i) => i.id === 1).sin.state, 'pending');
});

test('Alta de cliente valida NIT y duplicados', () => {
  const { r } = fresh();
  assert.throws(() => r.createPartner('sales_mgr', { name: 'X', nit: 'abc', routeId: 1 }), /NIT inválido/);
  assert.throws(() => r.createPartner('sales_mgr', { name: 'X', nit: '1023456027', routeId: 1 }), /Ya existe/);
  assert.throws(() => r.createPartner('salesman', { name: 'X', nit: '123456', routeId: 1 }), /Acceso denegado/);
  const p = r.createPartner('sales_mgr', { name: 'Hotel Cochabamba', nit: '1122334455', routeId: 1, creditLimit: 4000 });
  assert.equal(r.creditStatus(p.id).credit_available, 4000);
});
