// Módulo puente NutriERP ↔ NutriSCM (equivalente al addon nutri_scm_bridge del diseño).
// - NutriSCM solo crea BORRADORES; NutriERP los confirma con sus reglas (RS-08).
// - Eventos firmados con HMAC-SHA256 hacia NutriSCM, con bandeja de salida y reintentos.
// - Claves de idempotencia: repetir una solicitud devuelve el mismo resultado.
const crypto = require('crypto');
const { today, UserError } = require('./util');

const API_KEY = process.env.NUTRI_BRIDGE_KEY || 'demo-bridge-key';            // valor de prueba
const SECRET = process.env.NUTRI_WEBHOOK_SECRET || 'demo-webhook-secret';      // valor de prueba

function sign(ts, body) { return crypto.createHmac('sha256', SECRET).update(`${ts}.${body}`).digest('hex'); }

function createBridge(db, rules, save) {
  db.bridge ||= { seq: 1, events: [], outbox: [], idem: {}, receiptDrafts: [], productionDrafts: [], purchaseDrafts: [] };
  db.settings.scmWebhookUrl ??= process.env.NUTRI_SCM_WEBHOOK || 'http://localhost:8070/webhooks/erp';
  const B = db.bridge;
  const byId = (coll, id) => B[coll].find((x) => x.id === Number(id));

  function emit(type, data) {
    const ev = { seq: B.seq++, type, at: new Date().toISOString(), data };
    B.events.push(ev); if (B.events.length > 2000) B.events.splice(0, B.events.length - 2000);
    if (db.settings.scmWebhookUrl) B.outbox.push({ seq: ev.seq, attempts: 0, nextAt: 0, status: 'pending', error: '' });
    save();
    return ev;
  }

  // Envío de la bandeja de salida con espera creciente (5 s, 10 s, 20 s… hasta 10 min).
  let busy = false;
  async function deliver() {
    if (busy || !db.settings.scmWebhookUrl) return; busy = true;
    try {
      for (const ob of B.outbox.filter((o) => o.status !== 'sent' && o.nextAt <= Date.now()).slice(0, 50)) {
        const ev = B.events.find((e) => e.seq === ob.seq);
        if (!ev) { ob.status = 'sent'; continue; }
        const body = JSON.stringify(ev), ts = String(Date.now());
        try {
          const r = await fetch(db.settings.scmWebhookUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Nutri-Timestamp': ts, 'X-Nutri-Signature': sign(ts, body) }, body, signal: AbortSignal.timeout(5000) });
          if (!r.ok) throw new Error('HTTP ' + r.status);
          ob.status = 'sent'; ob.error = '';
        } catch (e) {
          ob.attempts++; ob.status = ob.attempts >= 12 ? 'failed' : 'retry'; ob.error = e.message;
          ob.nextAt = Date.now() + Math.min(600000, 5000 * 2 ** (ob.attempts - 1));
        }
      }
      B.outbox = B.outbox.filter((o) => o.status !== 'sent' || o.seq > B.seq - 200);
      save();
    } finally { busy = false; }
  }

  function auth(req) {
    const k = req.headers['x-api-key'];
    if (!k || k.length !== API_KEY.length || !crypto.timingSafeEqual(Buffer.from(k), Buffer.from(API_KEY))) throw new UserError('Clave de integración inválida', 401);
  }
  function idem(req, fn) {
    const key = String(req.headers['idempotency-key'] || '');
    if (!key) throw new UserError('Falta Idempotency-Key');
    if (B.idem[key]) return { ...B.idem[key], replay: true };
    const out = fn();
    B.idem[key] = out; save();
    return out;
  }
  const num = (v, label) => { const n = Number(v); if (!(n > 0)) throw new UserError(`${label} inválido`); return n; };

  // ---------- Lectura para NutriSCM ----------
  function snapshot() {
    return {
      at: new Date().toISOString(), today: today(), lastEvent: B.seq - 1,
      settings: { shelfLifeAlertPct: db.settings.shelfLifeAlertPct, maxOverdueDays: db.settings.maxOverdueDays },
      products: db.products.map(({ id, code, name, uom, shelfLifeDays, bom, price, avgCost, sellable }) => ({ id, code, name, uom, shelfLifeDays, bom, price, avgCost, sellable })),
      lots: db.lots.map((l) => ({ id: l.id, name: l.name, productId: l.productId, qty: l.qty, reserved: l.reserved, mfgDate: l.mfgDate, expiryDate: l.expiryDate, qualityState: l.qualityState, unitCost: l.unitCost, origin: l.origin || null, scrapped: !!l.scrapped, shelfLifePct: rules.shelfLifePct(l) })),
      certificates: db.certificates.map((c) => ({ id: c.id, name: c.name, lotId: c.lotId, state: c.state, date: c.date, conforme: rules.evaluate(c).conforme })),
      partners: db.partners.map(({ id, name, routeId, salesperson }) => ({ id, name, routeId, salesperson })),
      routes: db.routes,
      orders: db.orders.filter((o) => o.state === 'sale').map(({ id, name, partnerId, date, state, lines, confirmedAt }) => ({ id, name, partnerId, date: (confirmedAt || date).slice(0, 10), state, lines })),
      pickings: db.pickings.map((p) => ({ id: p.id, name: p.name, orderId: p.orderId, partnerId: p.partnerId, routeId: p.routeId, date: p.date, state: p.state, lines: p.lines, planId: p.planId, doneAt: p.doneAt, pod: p.pod ? { receiver: p.pod.receiver, at: p.pod.at, signed: !!p.pod.signature } : null })),
      plans: db.plans,
      waste: rules.wasteReport().totals,
      productions: db.productions.map(({ id, name, date, productId, qty, lotId, cost }) => ({ id, name, date, productId, qty, lotId, cost })),
    };
  }

  // ---------- Borradores que crea NutriSCM ----------
  function receiptDraft(b) {
    const d = { id: B.receiptDrafts.length + 1, state: 'draft', createdAt: new Date().toISOString(), supplier: String(b.supplier || ''), collectionRef: String(b.collectionRef || ''), liters: num(b.liters, 'Litros'), tempC: b.tempC ?? null, collectedAt: b.collectedAt || null, observed: !!b.observed, lotId: null };
    if (!d.collectionRef) throw new UserError('Falta la referencia de recolección');
    B.receiptDrafts.unshift(d); save(); return d;
  }
  function productionDraft(b) {
    const prod = db.products.find((p) => p.id === Number(b.productId));
    if (!prod || !prod.bom) throw new UserError('Producto sin lista de materiales');
    const d = { id: B.productionDrafts.length + 1, state: 'draft', createdAt: new Date().toISOString(), productId: prod.id, qty: num(b.qty, 'Cantidad'), planRef: String(b.planRef || ''), date: b.date || today(), note: String(b.note || ''), productionId: null };
    B.productionDrafts.unshift(d); save(); return d;
  }
  function purchaseDraft(b) {
    const d = { id: B.purchaseDrafts.length + 1, state: 'draft', createdAt: new Date().toISOString(), item: String(b.item || ''), qty: num(b.qty, 'Cantidad'), uom: String(b.uom || 'u'), reason: String(b.reason || '') };
    if (!d.item) throw new UserError('Falta el insumo');
    B.purchaseDrafts.unshift(d); save(); return d;
  }
  function reviewRequest(b) {
    if (!b.reason) throw new UserError('Falta el motivo');
    db.activities.unshift({ id: db.seq.activity++, date: today(), assignee: 'Calidad', summary: `Revisión pedida por NutriSCM (${b.rule || 'SCM'}): ${b.reason}`, ref: { type: b.lotId ? 'lot' : 'picking', id: Number(b.lotId || b.pickingId) || null }, done: false });
    save(); return { ok: true };
  }
  function pod(b) {
    rules.savePod('warehouse', b.pickingId, { receiver: b.receiver, signature: b.signature });
    const pk = rules.validatePicking('warehouse', b.pickingId); // RN-06 sigue vigente: sin firma y receptor, se rechaza
    return { id: pk.id, name: pk.name, state: pk.state };
  }

  // ---------- Confirmaciones en NutriERP (usuarios del ERP) ----------
  function confirmReceipt(role, id) {
    const d = byId('receiptDrafts', id); if (!d || d.state !== 'draft') throw new UserError('Borrador no disponible');
    const lot = rules.receiveRawMilk(role, { qty: d.liters, supplier: d.supplier, origin: { supplier: d.supplier, collectionRef: d.collectionRef, tempC: d.tempC, collectedAt: d.collectedAt, observed: d.observed } });
    d.state = 'done'; d.lotId = lot.id; save(); return d;
  }
  function confirmProduction(role, id) {
    const d = byId('productionDrafts', id); if (!d || d.state !== 'draft') throw new UserError('Borrador no disponible');
    const mo = rules.produce(role, { productId: d.productId, qty: d.qty, planRef: d.planRef });
    d.state = 'done'; d.productionId = mo.id; save(); return d;
  }
  function setDraft(role, coll, id, state, allowed) {
    if (role !== 'admin' && !allowed.includes(role)) throw new UserError('Acceso denegado para este rol', 403);
    const d = byId(coll, id); if (!d || d.state !== 'draft') throw new UserError('Borrador no disponible');
    d.state = state; d.resolvedAt = new Date().toISOString(); save();
    if (coll === 'purchaseDrafts' && state === 'confirmed') emit('purchase.confirmed', { draftId: d.id, item: d.item, qty: d.qty });
    if (coll === 'productionDrafts' && state === 'rejected') emit('production.rejected', { draftId: d.id, planRef: d.planRef });
    return d;
  }

  // Eventos a partir de las operaciones del ERP (envoltura de las reglas existentes).
  const wrap = (name, fn) => { const f = rules[name]; rules[name] = (...a) => { const r = f(...a); fn(r, a); return r; }; };
  wrap('receiveRawMilk', (lot) => emit('lot.created', { lotId: lot.id, lotName: lot.name, productId: lot.productId, qty: lot.qty, origin: lot.origin || null }));
  wrap('approveCertificate', (c) => emit('lot.quality', { lotId: c.lotId, state: 'released', certificate: c.name }));
  wrap('rejectCertificate', (c) => emit('lot.quality', { lotId: c.lotId, state: 'rejected', certificate: c.name, reason: c.reason }));
  wrap('produce', (mo, a) => emit('production.done', { productionId: mo.id, lotId: mo.lotId, productId: mo.productId, qty: mo.qty, planRef: (a[1] || {}).planRef || '', unitCost: mo.cost.unitCost }));
  wrap('confirmOrder', (o, a) => emit('order.confirmed', { orderId: Number(a[1]) }));
  wrap('validatePicking', (p) => emit('picking.done', { pickingId: p.id, orderId: p.orderId, receiver: p.pod?.receiver || '' }));
  wrap('scrapLot', (l) => emit('lot.scrapped', { lotId: l.id }));

  return {
    API_KEY, sign, emit, deliver, auth, idem, snapshot, confirmReceipt, confirmProduction, setDraft,
    receiptDraft, productionDraft, purchaseDraft, reviewRequest, pod,
    events: (after) => B.events.filter((e) => e.seq > Number(after || 0)).slice(0, 500),
    state: () => ({ receiptDrafts: B.receiptDrafts, productionDrafts: B.productionDrafts, purchaseDrafts: B.purchaseDrafts, outbox: B.outbox.slice(-30), lastEvent: B.seq - 1, webhook: db.settings.scmWebhookUrl }),
  };
}

module.exports = { createBridge, sign };
