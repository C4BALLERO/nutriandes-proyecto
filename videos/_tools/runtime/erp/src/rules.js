// Reglas de negocio de NutriERP (RN-01 a RN-08) y operaciones del sistema.
// Equivalente funcional del módulo nutri_erp descrito en el informe, sin Odoo.
const crypto = require('crypto');
const { today, addDays, diffDays, round2, UserError } = require('./util');

const ROLES = {
  admin: 'Administrador',
  quality: 'Calidad (analista)',
  warehouse: 'Almacén',
  warehouse_mgr: 'Jefe de almacén',
  salesman: 'Preventista',
  sales_mgr: 'Jefe de ventas',
  accountant: 'Facturación / Contabilidad',
  integration: 'Integración VentaSmart',
};

const STATE_LABEL = { quarantine: 'Cuarentena', released: 'Liberado', rejected: 'Rechazado' };

function createRules(db, save) {
  // Migración de bases creadas con versiones anteriores.
  db.scraps ||= []; db.seq.scrap ||= 1;
  const byId = (coll, id) => db[coll].find((x) => x.id === Number(id));
  const must = (coll, id, label) => { const r = byId(coll, id); if (!r) throw new UserError(`${label} no encontrado`, 404); return r; };
  const nextSeq = (k) => db.seq[k]++;
  const pad = (n, w = 4) => String(n).padStart(w, '0');
  const allow = (role, ...roles) => {
    if (role === 'admin' || roles.includes(role)) return;
    throw new UserError(`Acceso denegado: el rol "${ROLES[role] || role}" no puede realizar esta operación.`, 403);
  };
  const log = (role, msg) => { db.log.unshift({ at: new Date().toISOString(), user: ROLES[role] || role, msg }); db.log.length = Math.min(db.log.length, 200); };
  const activity = (assignee, summary, ref) => {
    db.activities.unshift({ id: nextSeq('activity'), date: today(), assignee, summary, ref, done: false });
  };

  // ---------- Operaciones: calidad y lotes ----------
  function shelfLifePct(lot) {
    const total = diffDays(lot.expiryDate, lot.mfgDate);
    if (total <= 0) return 100;
    return Math.max(0, Math.min(100, round2((diffDays(today(), lot.mfgDate) / total) * 100)));
  }

  function evaluate(cert) {
    const lot = must('lots', cert.lotId, 'Lote');
    const prod = byId('products', lot.productId);
    const r = db.settings.ranges;
    const p = cert.params || {};
    const fails = [];
    const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));
    if (prod.profile === 'raw_milk') {
      const a = num(p.acidity), f = num(p.fat), s = num(p.somatic), t = num(p.temp);
      if (!(a >= r.acidityMin && a <= r.acidityMax)) fails.push(`Acidez ${isNaN(a) ? 'sin dato' : a + ' °D'} fuera de rango (${r.acidityMin}–${r.acidityMax} °D)`);
      if (p.alcohol !== 'negativo') fails.push(`Prueba de alcohol ${p.alcohol || 'sin dato'} (debe ser negativa)`);
      if (!(f >= r.fatMin)) fails.push(`Grasa ${isNaN(f) ? 'sin dato' : f + ' %'} bajo el mínimo (${r.fatMin} %)`);
      if (!(s <= r.somaticMax)) fails.push(`Células somáticas ${isNaN(s) ? 'sin dato' : s.toLocaleString('es-BO')} sobre el máximo (${r.somaticMax.toLocaleString('es-BO')}/mL)`);
      if (!(t <= r.tempMax)) fails.push(`Temperatura ${isNaN(t) ? 'sin dato' : t + ' °C'} sobre el máximo (${r.tempMax} °C)`);
    } else {
      const c = num(p.coliforms), m = num(p.molds);
      if (!(c <= r.coliformsMax)) fails.push(`Coliformes ${isNaN(c) ? 'sin dato' : c + ' UFC/g'} sobre el máximo (${r.coliformsMax} UFC/g)`);
      if (!(m <= r.moldsMax)) fails.push(`Mohos y levaduras ${isNaN(m) ? 'sin dato' : m + ' UFC/g'} sobre el máximo (${r.moldsMax} UFC/g)`);
    }
    return { conforme: fails.length === 0, fails };
  }

  function createLot(productId, qty, { mfgDate = today(), unitCost } = {}) {
    const prod = must('products', productId, 'Producto');
    const yymm = mfgDate.slice(2, 4) + mfgDate.slice(5, 7);
    const n = db.lots.filter((l) => l.name.startsWith(`${prod.code}-${yymm}-`)).length;
    const suffix = prod.code === 'LC' ? pad(n, 3) : String.fromCharCode(65 + n);
    const lot = {
      id: nextSeq('lot'), name: `${prod.code}-${yymm}-${suffix}`, productId: prod.id, qty: Number(qty), reserved: 0,
      mfgDate, expiryDate: addDays(mfgDate, prod.shelfLifeDays),
      // RN-01: todo lote de un producto con control de calidad nace en Cuarentena.
      qualityState: prod.requiresQuality ? 'quarantine' : 'released',
      unitCost: unitCost ?? prod.avgCost, alertSent: false,
    };
    db.lots.push(lot);
    return lot;
  }

  function receiveRawMilk(role, { qty, supplier, origin }) {
    allow(role, 'warehouse', 'warehouse_mgr');
    if (!(Number(qty) > 0)) throw new UserError('Indique la cantidad recibida en litros.');
    const lot = createLot(1, qty);
    if (origin) lot.origin = origin; // procedencia registrada por NutriSCM (productor y recolección)
    log(role, `Recepción de ${qty} L de leche cruda${supplier ? ' de ' + supplier : ''}: lote ${lot.name} en Cuarentena.`);
    save();
    return lot;
  }

  function createCertificate(role, { lotId, params }) {
    allow(role, 'quality');
    const lot = must('lots', lotId, 'Lote');
    if (lot.qualityState !== 'quarantine') throw new UserError(`El lote ${lot.name} no está en Cuarentena.`);
    const cert = { id: nextSeq('cert'), name: `CL/2026/${pad(db.seq.cert - 1)}`, lotId: lot.id, date: today(), state: 'draft', reason: '', user: ROLES[role], params: params || {} };
    db.certificates.unshift(cert);
    log(role, `Certificado ${cert.name} registrado para el lote ${lot.name}.`);
    save();
    return cert;
  }

  function updateCertificate(role, id, { params }) {
    allow(role, 'quality');
    const cert = must('certificates', id, 'Certificado');
    if (cert.state !== 'draft') throw new UserError('Solo se edita un certificado en borrador.');
    cert.params = { ...cert.params, ...params };
    save();
    return cert;
  }

  function approveCertificate(role, id) {
    allow(role, 'quality');
    const cert = must('certificates', id, 'Certificado');
    if (cert.state !== 'draft') throw new UserError('El certificado ya fue resuelto.');
    const ev = evaluate(cert);
    if (!ev.conforme) throw new UserError('No se puede aprobar: el certificado no es conforme. ' + ev.fails.join('; ') + '.');
    const lot = byId('lots', cert.lotId);
    cert.state = 'approved'; cert.resolvedAt = new Date().toISOString(); cert.resolvedBy = ROLES[role];
    lot.qualityState = 'released';
    log(role, `Lote ${lot.name} liberado con el certificado ${cert.name}.`);
    save();
    return cert;
  }

  function rejectCertificate(role, id, { reason }) {
    allow(role, 'quality');
    const cert = must('certificates', id, 'Certificado');
    if (cert.state !== 'draft') throw new UserError('El certificado ya fue resuelto.');
    if (!reason || !reason.trim()) throw new UserError('Escriba el motivo del rechazo.');
    const lot = byId('lots', cert.lotId);
    cert.state = 'rejected'; cert.reason = reason.trim(); cert.resolvedAt = new Date().toISOString(); cert.resolvedBy = ROLES[role];
    lot.qualityState = 'rejected';
    activity('Responsable de producción', `Lote ${lot.name} rechazado por Calidad: ${cert.reason}`, { type: 'lot', id: lot.id });
    log(role, `Lote ${lot.name} rechazado (${cert.reason}).`);
    save();
    return cert;
  }

  // RN-02 + RN-03: solo lotes Liberados y no vencidos se reservan, en orden FEFO.
  function planReservation(productId, qty) {
    const prod = byId('products', productId);
    const T = today();
    const lots = db.lots
      .filter((l) => l.productId === prod.id && (!prod.requiresQuality || l.qualityState === 'released') && l.expiryDate >= T && l.qty - l.reserved > 0)
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
    let rest = Number(qty);
    const plan = [];
    for (const l of lots) {
      if (rest <= 0) break;
      const take = Math.min(rest, l.qty - l.reserved);
      plan.push({ lotId: l.id, qty: take });
      rest -= take;
    }
    if (rest > 0) {
      const avail = lots.reduce((s, l) => s + l.qty - l.reserved, 0);
      throw new UserError(`Stock liberado insuficiente de ${prod.name}: se piden ${qty} ${prod.uom}, disponibles ${avail} ${prod.uom} (los lotes en Cuarentena o Rechazados no se reservan).`);
    }
    return plan;
  }

  function availability(productId) {
    const lots = db.lots.filter((l) => l.productId === productId);
    const sum = (f) => lots.filter(f).reduce((s, l) => s + l.qty - l.reserved, 0);
    return { released: sum((l) => l.qualityState === 'released' && l.expiryDate >= today()), quarantine: sum((l) => l.qualityState === 'quarantine'), rejected: sum((l) => l.qualityState === 'rejected') };
  }

  // ---------- RN-08: producción con costo real ----------
  function produce(role, { productId, qty, planRef }) {
    allow(role, 'warehouse_mgr');
    const prod = must('products', productId, 'Producto');
    if (!prod.bom) throw new UserError('El producto no tiene lista de materiales.');
    qty = Number(qty);
    if (!(qty > 0)) throw new UserError('Indique la cantidad a producir.');
    const comp = byId('products', prod.bom.componentId);
    const need = round2(qty * prod.bom.qtyPerUnit);
    const plan = planReservation(comp.id, need); // RN-02: solo leche liberada
    let materials = 0;
    const consumed = plan.map((p) => {
      const lot = byId('lots', p.lotId);
      lot.qty = round2(lot.qty - p.qty);
      materials += p.qty * lot.unitCost;
      return { lot: lot.name, qty: p.qty };
    });
    const hours = round2(qty * prod.bom.hoursPerUnit);
    const labor = round2(hours * db.settings.workcenter.costPerHour);
    const extra = round2(qty * prod.bom.extraCostPerUnit);
    materials = round2(materials);
    const total = round2(materials + labor + extra);
    const unitCost = round2(total / qty);
    const stockQty = db.lots.filter((l) => l.productId === prod.id).reduce((s, l) => s + l.qty, 0);
    prod.avgCost = round2((stockQty * prod.avgCost + total) / (stockQty + qty)); // costeo promedio
    const lot = createLot(prod.id, qty, { unitCost });
    const mo = { id: nextSeq('prod'), name: `MO/${pad(db.seq.prod - 1)}`, date: today(), productId: prod.id, qty, lotId: lot.id, consumed, hours,
      cost: { materials, labor, extra, total, unitCost } };
    db.productions.unshift(mo);
    log(role, `Producción ${mo.name}: ${qty} ${prod.uom} de ${prod.name}, lote ${lot.name} (Cuarentena), costo unitario ${unitCost} Bs.`);
    save();
    return mo;
  }

  // ---------- Ventas: crédito (RN-05) ----------
  function creditStatus(partnerId) {
    const p = must('partners', partnerId, 'Cliente');
    const open = db.invoices.filter((i) => i.partnerId === p.id && i.state === 'posted' && i.residual > 0.001);
    const receivable = round2(open.reduce((s, i) => s + i.residual, 0));
    const overdue = open.reduce((m, i) => Math.max(m, diffDays(today(), i.dueDate)), 0);
    const maxOverdue = p.maxOverdueDays ?? db.settings.maxOverdueDays;
    const available = round2(p.creditLimit - receivable);
    return {
      partner_id: p.id, credit_check: p.creditCheck, credit_limit: p.creditLimit, receivable,
      credit_available: available, overdue_days: Math.max(0, overdue), max_overdue_days: maxOverdue,
      blocked: p.creditCheck && (overdue > maxOverdue || available <= 0),
    };
  }

  function checkCredit(partnerId, amount) {
    const st = creditStatus(partnerId);
    if (!st.credit_check) return { ok: true, reason: '' };
    if (st.overdue_days > st.max_overdue_days) return { ok: false, reason: `Tiene facturas con ${st.overdue_days} días de mora (máximo permitido: ${st.max_overdue_days}).` };
    if (st.receivable + amount > st.credit_limit) {
      return { ok: false, reason: `Saldo pendiente ${fmt(st.receivable)} Bs. + pedido ${fmt(amount)} Bs. supera el límite de crédito de ${fmt(st.credit_limit)} Bs.` };
    }
    return { ok: true, reason: '' };
  }

  const orderTotal = (o) => round2(o.lines.reduce((s, l) => s + l.qty * l.price, 0));

  function saveOrder(role, id, { partnerId, lines }) {
    allow(role, 'salesman', 'sales_mgr', 'integration');
    must('partners', partnerId, 'Cliente');
    const clean = (lines || []).filter((l) => l.productId && Number(l.qty) > 0).map((l) => {
      const prod = must('products', l.productId, 'Producto');
      if (!prod.sellable) throw new UserError(`${prod.name} no es un producto de venta.`);
      return { productId: prod.id, qty: Number(l.qty), price: l.price === undefined || l.price === '' ? prod.price : Number(l.price) };
    });
    if (!clean.length) throw new UserError('Agregue al menos una línea con cantidad.');
    let o;
    if (id) {
      o = must('orders', id, 'Pedido');
      if (o.state !== 'draft') throw new UserError('Solo se modifica un pedido en borrador.');
      o.partnerId = Number(partnerId); o.lines = clean; o.creditBlockReason = ''; o.creditOverride = null;
    } else {
      o = { id: nextSeq('order'), name: `S${pad(db.seq.order - 1, 5)}`, partnerId: Number(partnerId), date: today(), state: 'draft', lines: clean, creditBlockReason: '', creditOverride: null, pickingIds: [], invoiceIds: [] };
      db.orders.unshift(o);
    }
    save();
    return o;
  }

  function checkOrderCredit(id) {
    const o = must('orders', id, 'Pedido');
    if (o.creditOverride) return { ok: true, reason: '', override: true };
    return checkCredit(o.partnerId, orderTotal(o));
  }

  function confirmOrder(role, id) {
    allow(role, 'salesman', 'sales_mgr', 'integration');
    const o = must('orders', id, 'Pedido');
    if (o.state !== 'draft') throw new UserError('El pedido no está en borrador.');
    const chk = checkOrderCredit(id);
    if (!chk.ok) {
      if (o.creditBlockReason !== chk.reason) {
        // Mejora 9.4: aviso al preventista cuando su pedido queda bloqueado.
        const p = byId('partners', o.partnerId);
        activity(p.salesperson, `Pedido ${o.name} de ${p.name} bloqueado por crédito: ${chk.reason}`, { type: 'order', id: o.id });
      }
      o.creditBlockReason = chk.reason;
      save();
      throw new UserError('Pedido bloqueado por política de crédito: ' + chk.reason + ' Un Jefe de ventas puede autorizar una excepción.');
    }
    // Reserva FEFO de todas las líneas (todo o nada).
    const plans = o.lines.map((l) => ({ l, plan: planReservation(l.productId, l.qty) }));
    const partner = byId('partners', o.partnerId);
    const picking = { id: nextSeq('picking'), name: `NA/OUT/${pad(db.seq.picking - 1, 5)}`, orderId: o.id, partnerId: o.partnerId, routeId: partner.routeId, date: today(), state: 'assigned', lines: [], pod: null, planId: null, doneAt: null };
    for (const { l, plan } of plans) {
      for (const p of plan) {
        byId('lots', p.lotId).reserved += p.qty;
        picking.lines.push({ productId: l.productId, lotId: p.lotId, qty: p.qty });
      }
    }
    db.pickings.unshift(picking);
    o.pickingIds.push(picking.id);
    o.state = 'sale'; o.creditBlockReason = ''; o.confirmedAt = new Date().toISOString();
    log(role, `Pedido ${o.name} confirmado; entrega ${picking.name} reservada por FEFO.`);
    save();
    return { id: o.id, name: o.name, state: o.state };
  }

  function overrideCredit(role, id, { reason }) {
    allow(role, 'sales_mgr');
    const o = must('orders', id, 'Pedido');
    if (o.state !== 'draft') throw new UserError('Solo se autoriza la excepción en un pedido en borrador.');
    if (!reason || !reason.trim()) throw new UserError('La excepción exige una justificación.');
    const chk = checkCredit(o.partnerId, orderTotal(o));
    o.creditOverride = { user: ROLES[role], date: new Date().toISOString(), reason: reason.trim(), blockedReason: chk.reason };
    log(role, `Excepción de crédito autorizada en ${o.name}: ${reason.trim()}`);
    save();
    return o;
  }

  function cancelOrder(role, id) {
    allow(role, 'salesman', 'sales_mgr');
    const o = must('orders', id, 'Pedido');
    if (o.invoiceIds.length) throw new UserError('El pedido ya tiene facturas.');
    for (const pid of o.pickingIds) {
      const pk = byId('pickings', pid);
      if (pk.state === 'done') throw new UserError('El pedido tiene entregas realizadas.');
      pk.lines.forEach((ln) => { byId('lots', ln.lotId).reserved -= ln.qty; });
      pk.state = 'cancel';
    }
    o.state = 'cancel';
    save();
    return o;
  }

  // ---------- Entregas y POD (RN-06) ----------
  function savePod(role, id, { receiver, signature }) {
    allow(role, 'warehouse', 'warehouse_mgr');
    const pk = must('pickings', id, 'Entrega');
    if (pk.state !== 'assigned') throw new UserError('La entrega no está pendiente.');
    if (signature && !/^data:image\/png;base64,/.test(signature)) throw new UserError('Firma inválida.');
    pk.pod = { receiver: (receiver || '').trim(), signature: signature || '', at: new Date().toISOString() };
    save();
    return pk;
  }

  function validatePicking(role, id) {
    allow(role, 'warehouse', 'warehouse_mgr');
    const pk = must('pickings', id, 'Entrega');
    if (pk.state !== 'assigned') throw new UserError('La entrega no está pendiente.');
    if (db.settings.podRequired) {
      if (!pk.pod || !pk.pod.signature) throw new UserError('No se puede validar la entrega: falta el comprobante de entrega (POD) con la firma del cliente.');
      if (!pk.pod.receiver) throw new UserError('No se puede validar la entrega: indique quién recibió la mercadería.');
    }
    for (const ln of pk.lines) {
      const lot = byId('lots', ln.lotId);
      if (lot.qualityState !== 'released') throw new UserError(`El lote ${lot.name} no está Liberado; no puede salir a clientes.`); // RN-02
      lot.reserved = round2(lot.reserved - ln.qty);
      lot.qty = round2(lot.qty - ln.qty);
    }
    pk.state = 'done'; pk.doneAt = new Date().toISOString();
    log(role, `Entrega ${pk.name} validada${pk.pod ? ' con POD de ' + pk.pod.receiver : ''}.`);
    save();
    return pk;
  }

  // ---------- Despacho ----------
  function createPlan(role, { routeId, date }) {
    allow(role, 'warehouse', 'warehouse_mgr');
    must('routes', routeId, 'Ruta');
    const plan = { id: nextSeq('plan'), name: `PD/${pad(db.seq.plan - 1)}`, routeId: Number(routeId), date: date || today(), state: 'draft', pickingIds: [], loadList: [] };
    db.plans.unshift(plan);
    save();
    return plan;
  }

  function loadPlan(role, id) {
    allow(role, 'warehouse', 'warehouse_mgr');
    const plan = must('plans', id, 'Plan');
    if (plan.state === 'delivered') throw new UserError('El plan ya fue entregado.');
    const pks = db.pickings.filter((p) => p.routeId === plan.routeId && p.state === 'assigned' && !p.planId);
    pks.forEach((p) => { p.planId = plan.id; plan.pickingIds.push(p.id); });
    if (!plan.pickingIds.length) throw new UserError('No hay entregas pendientes para esta ruta.');
    save();
    return plan;
  }

  function consolidatePlan(role, id) {
    allow(role, 'warehouse', 'warehouse_mgr');
    const plan = must('plans', id, 'Plan');
    const map = new Map();
    for (const pid of plan.pickingIds) {
      const pk = byId('pickings', pid);
      for (const ln of pk.lines) {
        const k = `${ln.productId}-${ln.lotId}`;
        const cur = map.get(k) || { productId: ln.productId, lotId: ln.lotId, qty: 0, orders: [] };
        cur.qty += ln.qty; cur.orders.push(`${byId('orders', pk.orderId).name}: ${ln.qty}`);
        map.set(k, cur);
      }
    }
    plan.loadList = [...map.values()];
    plan.state = 'loaded';
    save();
    return plan;
  }

  function deliverPlan(role, id) {
    allow(role, 'warehouse', 'warehouse_mgr');
    const plan = must('plans', id, 'Plan');
    const pending = plan.pickingIds.map((i) => byId('pickings', i)).filter((p) => p.state !== 'done');
    if (pending.length) throw new UserError(`No se puede cerrar el plan: hay entregas pendientes (${pending.map((p) => p.name).join(', ')}).`);
    plan.state = 'delivered';
    save();
    return plan;
  }

  function removeFromPlan(role, planId, pickingId) {
    allow(role, 'warehouse_mgr');
    const plan = must('plans', planId, 'Plan');
    const pk = must('pickings', pickingId, 'Entrega');
    plan.pickingIds = plan.pickingIds.filter((x) => x !== pk.id);
    pk.planId = null;
    save();
    return plan;
  }

  // ---------- Finanzas ----------
  function createInvoice(role, orderId) {
    allow(role, 'accountant');
    const o = must('orders', orderId, 'Pedido');
    if (o.state !== 'sale') throw new UserError('El pedido no está confirmado.');
    const invoiced = new Map();
    o.invoiceIds.map((i) => byId('invoices', i)).filter((i) => i.state !== 'cancel').forEach((i) => i.lines.forEach((l) => invoiced.set(l.productId, (invoiced.get(l.productId) || 0) + l.qty)));
    const delivered = new Map();
    o.pickingIds.map((i) => byId('pickings', i)).filter((p) => p.state === 'done').forEach((p) => p.lines.forEach((l) => delivered.set(l.productId, (delivered.get(l.productId) || 0) + l.qty)));
    const lines = o.lines.map((l) => {
      const q = (delivered.get(l.productId) || 0) - (invoiced.get(l.productId) || 0);
      return { productId: l.productId, description: byId('products', l.productId).name, qty: Math.max(0, q), price: l.price };
    }).filter((l) => l.qty > 0);
    if (!lines.length) throw new UserError('No hay cantidades entregadas pendientes de facturar. Valide primero la entrega con su POD.');
    const total = round2(lines.reduce((s, l) => s + l.qty * l.price, 0));
    const inv = { id: nextSeq('invoice'), name: 'Borrador', partnerId: o.partnerId, orderId: o.id, date: today(), dueDate: null, state: 'draft', lines, total, residual: total, entry: null, sin: { state: 'none', cuf: '', message: '' }, lastReminder: null };
    db.invoices.unshift(inv);
    o.invoiceIds.push(inv.id);
    save();
    return inv;
  }

  function postInvoice(role, id) {
    allow(role, 'accountant');
    const inv = must('invoices', id, 'Factura');
    if (inv.state !== 'draft') throw new UserError('La factura no está en borrador.');
    if (inv.orderId && db.settings.invoiceRequiresPod) {
      const o = byId('orders', inv.orderId);
      const pks = o.pickingIds.map((i) => byId('pickings', i)).filter((p) => p.state !== 'cancel');
      const bad = pks.filter((p) => p.state !== 'done' || !p.pod || !p.pod.signature);
      if (bad.length) throw new UserError(`No se puede publicar la factura: las entregas ${bad.map((p) => p.name).join(', ')} no están hechas con POD firmado.`);
    }
    // RN-07: un asiento con fecha en período cerrado se contabiliza en el primer día abierto.
    let date = inv.date;
    let note = '';
    if (db.settings.lockDate && date <= db.settings.lockDate) { date = addDays(db.settings.lockDate, 1); note = `Fecha ${inv.date} en período cerrado; contabilizada el ${date}.`; }
    const p = byId('partners', inv.partnerId);
    const n = db.invoices.filter((i) => i.state !== 'draft').length + 1;
    inv.name = `FAC/${date.slice(0, 4)}/${pad(n)}`;
    inv.date = date;
    inv.dueDate = addDays(date, p.paymentTermDays || 0);
    inv.state = 'posted';
    const iva = round2(inv.total * 0.13), it = round2(inv.total * 0.03), net = round2(inv.total - iva);
    inv.entry = {
      note,
      lines: [
        { account: '1.1.3.01 Cuentas por cobrar clientes', debit: inv.total, credit: 0 },
        { account: '4.1.1.01 Ventas de productos lácteos', debit: 0, credit: net },
        { account: '2.1.4.01 IVA Débito Fiscal (13 %)', debit: 0, credit: iva },
        { account: '5.3.1.01 Impuesto a las Transacciones (3 %)', debit: it, credit: 0 },
        { account: '2.1.4.02 IT por pagar', debit: 0, credit: it },
      ],
    };
    log(role, `Factura ${inv.name} publicada por ${fmt(inv.total)} Bs.${note ? ' ' + note : ''}`);
    save();
    return inv;
  }

  function registerPayment(role, id, { amount }) {
    allow(role, 'accountant');
    const inv = must('invoices', id, 'Factura');
    if (inv.state !== 'posted') throw new UserError('Solo se cobran facturas publicadas.');
    amount = Number(amount);
    if (!(amount > 0) || amount > inv.residual + 0.001) throw new UserError(`Monto inválido (saldo: ${fmt(inv.residual)} Bs.).`);
    inv.residual = round2(inv.residual - amount);
    db.payments.unshift({ id: nextSeq('payment'), invoiceId: inv.id, date: today(), amount });
    log(role, `Cobro de ${fmt(amount)} Bs. en ${inv.name}.`);
    save();
    return inv;
  }

  function sinDocument(inv) {
    const p = byId('partners', inv.partnerId);
    return {
      emisor: { razonSocial: db.settings.company, nit: '1020304050' },
      cliente: { razonSocial: p.name, nit: p.nit, email: p.email },
      factura: { numero: inv.name, fecha: inv.date, moneda: db.settings.currency, montoTotal: inv.total, iva: round2(inv.total * 0.13) },
      detalle: inv.lines.map((l) => ({ descripcion: l.description, cantidad: l.qty, precioUnitario: l.price, subtotal: round2(l.qty * l.price) })),
    };
  }

  async function sendToSin(role, id) {
    allow(role, 'accountant');
    const inv = must('invoices', id, 'Factura');
    if (inv.state !== 'posted') throw new UserError('Publique la factura antes de enviarla.');
    if (inv.sin.state === 'accepted') throw new UserError('La factura ya fue aceptada.');
    const url = db.settings.sinGatewayUrl;
    if (!url) throw new UserError('No hay pasarela de facturación electrónica configurada. Defina la URL en Ajustes ▸ NutriERP.');
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sinDocument(inv)), signal: AbortSignal.timeout(8000) });
      const data = await res.json();
      if (data.estado === 'ACEPTADA') inv.sin = { state: 'accepted', cuf: data.cuf, message: data.mensaje || 'Aceptada', at: new Date().toISOString() };
      else inv.sin = { state: 'rejected', cuf: '', message: data.mensaje || 'Rechazada', at: new Date().toISOString() };
    } catch (e) {
      // D-02: el estado pendiente no se pierde si la pasarela no responde.
      inv.sin = { state: 'pending', cuf: '', message: `Pendiente de respuesta: la pasarela no respondió (${e.message}). Reintente cuando el servicio se restablezca.`, at: new Date().toISOString() };
    }
    log(role, `Factura ${inv.name} enviada a facturación electrónica: ${inv.sin.state}.`);
    save();
    return inv;
  }

  function aging() {
    const rows = new Map();
    const T = today();
    for (const inv of db.invoices.filter((i) => i.state === 'posted' && i.residual > 0.001)) {
      const d = diffDays(T, inv.dueDate);
      const b = d <= 0 ? 'current' : d <= 30 ? 'd30' : d <= 60 ? 'd60' : d <= 90 ? 'd90' : 'over90';
      const p = byId('partners', inv.partnerId);
      const r = rows.get(p.id) || { partnerId: p.id, partner: p.name, salesperson: p.salesperson, current: 0, d30: 0, d60: 0, d90: 0, over90: 0, total: 0, invoices: [] };
      r[b] = round2(r[b] + inv.residual); r.total = round2(r.total + inv.residual);
      r.invoices.push({ id: inv.id, name: inv.name, dueDate: inv.dueDate, days: Math.max(0, d), residual: inv.residual, bucket: b });
      rows.set(p.id, r);
    }
    return [...rows.values()].sort((a, b) => b.total - a.total);
  }

  // ---------- Acciones programadas (cron diario) ----------
  function runCron() {
    const out = { shelfLife: 0, reminders: 0 };
    // RN-04: alerta al % de vida útil configurado.
    for (const lot of db.lots) {
      if (lot.qualityState === 'released' && lot.qty > 0 && !lot.alertSent && shelfLifePct(lot) >= db.settings.shelfLifeAlertPct) {
        activity('Jefe de almacén', `Lote ${lot.name} superó el ${db.settings.shelfLifeAlertPct} % de su vida útil (${shelfLifePct(lot)} %; vence ${lot.expiryDate}). Priorizar su salida.`, { type: 'lot', id: lot.id });
        lot.alertSent = true; out.shelfLife++;
      }
    }
    // Cobranza: tarea al vendedor y correo al cliente por factura vencida, sin repetir antes del intervalo.
    const T = today();
    for (const inv of db.invoices.filter((i) => i.state === 'posted' && i.residual > 0.001 && i.dueDate < T)) {
      if (inv.lastReminder && diffDays(T, inv.lastReminder) < db.settings.reminderIntervalDays) continue;
      const p = byId('partners', inv.partnerId);
      activity(p.salesperson, `Cobrar ${inv.name} de ${p.name}: ${fmt(inv.residual)} Bs. con ${diffDays(T, inv.dueDate)} días de mora.`, { type: 'invoice', id: inv.id });
      db.mailQueue.unshift({ id: nextSeq('mail'), date: T, to: p.email || '(sin correo)', subject: `Recordatorio de pago ${inv.name}`, body: `Estimado cliente, la factura ${inv.name} por ${fmt(inv.residual)} Bs. venció el ${inv.dueDate}.` });
      inv.lastReminder = T; out.reminders++;
    }
    save();
    return out;
  }

  function updateSettings(role, patch) {
    allow(role);
    const s = db.settings;
    for (const k of ['shelfLifeAlertPct', 'maxOverdueDays', 'reminderIntervalDays']) if (patch[k] !== undefined) s[k] = Number(patch[k]);
    for (const k of ['podRequired', 'invoiceRequiresPod']) if (patch[k] !== undefined) s[k] = !!patch[k];
    if (patch.lockDate !== undefined) s.lockDate = patch.lockDate;
    if (patch.sinGatewayUrl !== undefined) s.sinGatewayUrl = String(patch.sinGatewayUrl).trim();
    if (patch.ranges) for (const k of Object.keys(s.ranges)) if (patch.ranges[k] !== undefined) s.ranges[k] = Number(patch.ranges[k]);
    if (patch.workcenter?.costPerHour !== undefined) s.workcenter.costPerHour = Number(patch.workcenter.costPerHour);
    log(role, 'Ajustes de NutriERP actualizados.');
    save();
    return s;
  }

  function updatePartner(role, id, patch) {
    allow(role, 'sales_mgr');
    const p = must('partners', id, 'Cliente');
    for (const k of ['creditLimit', 'paymentTermDays']) if (patch[k] !== undefined) p[k] = Number(patch[k]);
    if (patch.maxOverdueDays !== undefined) p.maxOverdueDays = patch.maxOverdueDays === '' || patch.maxOverdueDays === null ? null : Number(patch.maxOverdueDays);
    if (patch.creditCheck !== undefined) p.creditCheck = !!patch.creditCheck;
    if (patch.routeId !== undefined) p.routeId = Number(patch.routeId);
    if (patch.channel !== undefined) p.channel = patch.channel;
    save();
    return p;
  }

  function completeActivity(role, id) {
    const a = must('activities', id, 'Actividad');
    a.done = true; save(); return a;
  }

  // ---------- Mermas por vencimiento o rechazo (mejora 9.4) ----------
  function scrapLot(role, id, { reason }) {
    allow(role, 'warehouse_mgr');
    const lot = must('lots', id, 'Lote');
    const expired = lot.expiryDate < today();
    if (!expired && lot.qualityState !== 'rejected') throw new UserError(`El lote ${lot.name} no está vencido ni rechazado; no corresponde darlo de baja.`);
    if (lot.reserved > 0) throw new UserError(`El lote ${lot.name} tiene ${lot.reserved} unidades reservadas; cancele primero esas entregas.`);
    if (!(lot.qty > 0)) throw new UserError('El lote no tiene stock.');
    const value = round2(lot.qty * lot.unitCost);
    db.scraps.unshift({ id: nextSeq('scrap'), date: today(), lotId: lot.id, productId: lot.productId, qty: lot.qty, unitCost: lot.unitCost, value,
      cause: expired ? 'Vencimiento' : 'Rechazo de calidad', reason: (reason || '').trim(), user: ROLES[role] });
    log(role, `Baja del lote ${lot.name}: ${lot.qty} unidades, ${fmt(value)} Bs. (${expired ? 'vencido' : 'rechazado'}).`);
    lot.qty = 0; lot.scrapped = true;
    save();
    return lot;
  }

  function wasteReport() {
    const T = today();
    const withStock = db.lots.filter((l) => l.qty > 0);
    const risk = withStock.filter((l) => l.qualityState === 'released' && l.expiryDate >= T && shelfLifePct(l) >= db.settings.shelfLifeAlertPct)
      .map((l) => ({ lotId: l.id, qty: l.qty - l.reserved, value: round2((l.qty - l.reserved) * l.unitCost), daysLeft: diffDays(l.expiryDate, T), pct: shelfLifePct(l) }));
    const toScrap = withStock.filter((l) => l.expiryDate < T || l.qualityState === 'rejected')
      .map((l) => ({ lotId: l.id, qty: l.qty, value: round2(l.qty * l.unitCost), cause: l.expiryDate < T ? 'Vencido' : 'Rechazado' }));
    const sum = (a) => round2(a.reduce((s, x) => s + x.value, 0));
    return { risk, toScrap, scraps: db.scraps, totals: { risk: sum(risk), toScrap: sum(toScrap), scrapped: sum(db.scraps) } };
  }

  // ---------- Trazabilidad por lote (TraceQR) ----------
  function trace(id) {
    const lot = must('lots', id, 'Lote');
    const madeBy = db.productions.find((m) => m.lotId === lot.id) || null;
    const origin = madeBy ? madeBy.consumed.map((c) => ({ ...c, lotId: db.lots.find((l) => l.name === c.lot)?.id })) : [];
    const usedIn = db.productions.filter((m) => m.consumed.some((c) => c.lot === lot.name))
      .map((m) => ({ production: m.name, lotId: m.lotId, qty: m.consumed.find((c) => c.lot === lot.name).qty }));
    const deliveries = db.pickings.filter((p) => p.state !== 'cancel' && p.lines.some((l) => l.lotId === lot.id)).map((p) => {
      const o = byId('orders', p.orderId);
      return { pickingId: p.id, picking: p.name, state: p.state, orderId: o.id, order: o.name, partner: byId('partners', p.partnerId).name,
        qty: p.lines.filter((l) => l.lotId === lot.id).reduce((s, l) => s + l.qty, 0), receiver: p.pod?.receiver || '', doneAt: p.doneAt,
        invoices: o.invoiceIds.map((i) => byId('invoices', i)).filter((i) => i.state === 'posted').map((i) => ({ id: i.id, name: i.name })) };
    });
    return { lotId: lot.id, certificates: db.certificates.filter((c) => c.lotId === lot.id).map((c) => ({ id: c.id, name: c.name, state: c.state, date: c.date })),
      madeBy: madeBy && { id: madeBy.id, name: madeBy.name, date: madeBy.date, cost: madeBy.cost }, origin, usedIn, deliveries,
      scrap: db.scraps.find((s) => s.lotId === lot.id) || null };
  }

  // ---------- Reintento automático de facturación electrónica (mejora 9.4) ----------
  async function retryPendingSin() {
    let n = 0;
    for (const inv of db.invoices.filter((i) => i.state === 'posted' && i.sin.state === 'pending')) { await sendToSin('accountant', inv.id); n++; }
    return n;
  }

  // ---------- Altas de maestros ----------
  function createPartner(role, d) {
    allow(role, 'sales_mgr');
    if (!d.name || !d.name.trim()) throw new UserError('Indique la razón social del cliente.');
    if (!d.nit || !/^\d{5,13}$/.test(String(d.nit).trim())) throw new UserError('NIT inválido (solo dígitos, 5 a 13).');
    if (db.partners.some((p) => p.nit === String(d.nit).trim())) throw new UserError('Ya existe un cliente con ese NIT.');
    must('routes', d.routeId, 'Ruta');
    const p = { id: Math.max(0, ...db.partners.map((x) => x.id)) + 1, name: d.name.trim(), nit: String(d.nit).trim(), channel: d.channel || 'Tienda de barrio', routeId: Number(d.routeId),
      salesperson: (d.salesperson || '').trim() || 'Sin asignar', creditCheck: true, creditLimit: Number(d.creditLimit) || 0, maxOverdueDays: null,
      paymentTermDays: Number(d.paymentTermDays) || 0, email: (d.email || '').trim() };
    db.partners.push(p);
    log(role, `Cliente ${p.name} creado.`);
    save();
    return p;
  }

  function createRoute(role, d) {
    allow(role, 'warehouse_mgr');
    if (!d.name || !d.name.trim()) throw new UserError('Indique el nombre de la ruta.');
    const r = { id: Math.max(0, ...db.routes.map((x) => x.id)) + 1, name: d.name.trim(), driver: (d.driver || '').trim(), vehicle: (d.vehicle || '').trim() };
    db.routes.push(r);
    save();
    return r;
  }

  // Ventas por día de los últimos n días (facturas publicadas con pedido).
  function salesByDay(n = 14) {
    const T = today();
    const out = [];
    for (let i = n - 1; i >= 0; i--) {
      const d = addDays(T, -i);
      out.push({ date: d, total: round2(db.invoices.filter((x) => x.state === 'posted' && x.date === d).reduce((s, x) => s + x.total, 0)) });
    }
    return out;
  }

  return {
    scrapLot, wasteReport, trace, retryPendingSin, createPartner, createRoute, salesByDay,
    ROLES, STATE_LABEL, evaluate, shelfLifePct, availability, creditStatus, checkCredit, checkOrderCredit, orderTotal, aging, sinDocument,
    receiveRawMilk, createCertificate, updateCertificate, approveCertificate, rejectCertificate, produce,
    saveOrder, confirmOrder, overrideCredit, cancelOrder, savePod, validatePicking,
    createPlan, loadPlan, consolidatePlan, deliverPlan, removeFromPlan,
    createInvoice, postInvoice, registerPayment, sendToSin, runCron, updateSettings, updatePartner, completeActivity,
  };
}

const fmt = (n) => Number(n).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Pasarela simulada de facturación electrónica (solo para la demo; no emite ante el SIN).
function mockSinGateway(doc) {
  if (!doc?.cliente?.nit) return { estado: 'RECHAZADA', mensaje: 'NIT del cliente ausente.' };
  if (!(doc?.factura?.montoTotal > 0)) return { estado: 'RECHAZADA', mensaje: 'Monto total inválido.' };
  return { estado: 'ACEPTADA', cuf: crypto.randomBytes(16).toString('hex').toUpperCase(), mensaje: 'Factura aceptada (pasarela simulada).' };
}

module.exports = { createRules, mockSinGateway, ROLES };
