// Reglas de NutriSCM (RS-01 a RS-08) y operaciones de los seis módulos.
const { today, addDays, diffDays, round2, UserError } = require('./util');
const { must, can, encrypt, decrypt, mask, chain, ROLES } = require('./security');
const { forecast } = require('./forecast');

function createScm(db, erp, save) {
  const nextSeq = (k) => db.seq[k]++;
  const audit = (user, action, detail) => { chain(db.audit, { at: new Date().toISOString(), user: user ? user.username : 'sistema', action, detail }); };
  const S = () => erp.snap() || { products: [], lots: [], certificates: [], partners: [], routes: [], orders: [], pickings: [], plans: [], waste: {}, productions: [] };
  const prod = (id) => S().products.find((p) => p.id === Number(id));
  const producer = (id) => { const p = db.producers.find((x) => x.id === Number(id)); if (!p) throw new UserError('Productor no encontrado', 404); return p; };

  // ---------------- M1 Acopio y productores ----------------
  function producerView(user, p) {
    const pii = can(user, 'producers.pii');
    return { ...p, ci: pii ? decrypt(p.ci) : mask(decrypt(p.ci)), bank: pii ? decrypt(p.bank) : mask(decrypt(p.bank)), rating: rating(p.id), docsDays: diffDays(p.docsValidUntil, today()) };
  }

  function rating(producerId, days = 30) {
    const from = addDays(today(), -days);
    const list = db.collections.filter((c) => c.producerId === producerId && c.date >= from && (c.quality === 'released' || c.quality === 'rejected'));
    const ok = list.filter((c) => c.quality === 'released').length;
    const pct = list.length ? Math.round((ok / list.length) * 1000) / 10 : null;
    const factor = pct === null ? 1 : pct >= 98 ? 1.05 : pct >= 95 ? 1 : pct >= 90 ? 0.96 : 0.92;
    const liters = db.collections.filter((c) => c.producerId === producerId && c.date >= from && c.quality === 'released').reduce((s, c) => s + (c.liters || 0), 0);
    return { lots: list.length, ok, pct, factor, liters, amount: round2(liters * db.settings.basePrice * factor) };
  }

  function saveProducer(user, id, b) {
    must(user, 'producers.manage');
    if (!b.name || !b.code) throw new UserError('Código y nombre son obligatorios.');
    if (!/^\d{5,10}$/.test(String(b.ci || '').trim()) && !id) throw new UserError('CI inválido (solo dígitos, 5 a 10).');
    let p;
    if (id) { p = producer(id); } else {
      if (db.producers.some((x) => x.code === b.code)) throw new UserError('Ya existe un productor con ese código.');
      p = { id: nextSeq('producer') }; db.producers.push(p);
    }
    Object.assign(p, { code: b.code.trim(), name: b.name.trim(), zone: b.zone || '', docsValidUntil: b.docsValidUntil || today(), enabled: b.enabled !== false, lat: Number(b.lat) || p.lat || null, lng: Number(b.lng) || p.lng || null });
    if (b.ci && /^\d{5,10}$/.test(String(b.ci).trim())) p.ci = encrypt(String(b.ci).trim());
    if (b.bank) p.bank = encrypt(String(b.bank).trim());
    audit(user, 'productor.guardar', p.code); save();
    return producerView(user, p);
  }

  // RS-01: solo productores habilitados y con documentos vigentes.
  function canCollect(p, date) {
    if (!p.enabled) return 'el productor no está habilitado';
    if (p.docsValidUntil < date) return `sus documentos vencieron el ${p.docsValidUntil}`;
    return '';
  }
  function scheduleCollection(user, { producerId, date, time }) {
    must(user, 'collections.schedule');
    const p = producer(producerId); date = date || today();
    const why = canCollect(p, date);
    if (why) throw new UserError(`RS-01: no se puede programar a ${p.code}: ${why}.`);
    if (db.collections.some((c) => c.producerId === p.id && c.date === date && c.state !== 'cancelled')) throw new UserError('El productor ya tiene una recolección ese día.');
    const c = { id: nextSeq('collection'), ref: `RC-${date.replace(/-/g, '').slice(2)}-${p.id}`, producerId: p.id, date, time: time || '07:00', liters: null, tempC: null, state: 'scheduled', quality: null, lotName: null };
    db.collections.push(c); audit(user, 'recoleccion.programar', c.ref); save();
    return c;
  }

  // RS-02: litros, hora y temperatura obligatorios; fuera de rango queda Observada (Calidad decide en el ERP).
  function recordCollection(user, id, { liters, tempC, at, offlineId }) {
    must(user, 'collections.record');
    const c = db.collections.find((x) => x.id === Number(id));
    if (!c) throw new UserError('Recolección no encontrada', 404);
    if (offlineId && c.offlineId === offlineId) return c; // reenvío desde el modo sin conexión
    if (c.state !== 'scheduled') throw new UserError('La recolección ya fue registrada.');
    const p = producer(c.producerId);
    const why = canCollect(p, c.date);
    if (why) throw new UserError(`RS-01: ${p.code} no puede entregar: ${why}.`);
    const L = Number(liters), t = Number(tempC);
    if (!(L > 0) || L > 5000) throw new UserError('RS-02: indique los litros recibidos (entre 1 y 5.000).');
    if (tempC === '' || tempC === null || tempC === undefined || isNaN(t) || t < -2 || t > 40) throw new UserError('RS-02: indique la temperatura de la leche en °C.');
    Object.assign(c, { liters: L, tempC: t, at: at || new Date().toISOString(), collector: user.username, offlineId: offlineId || null, state: t > db.settings.milkTempMax ? 'observed' : 'received' });
    audit(user, 'recoleccion.registrar', `${c.ref} ${L} L ${t} °C`); save();
    return c;
  }

  // Envía la recolección a NutriERP como recepción en BORRADOR (RS-08).
  function sendCollection(user, id) {
    must(user, 'collections.send');
    const c = db.collections.find((x) => x.id === Number(id));
    if (!c || !['received', 'observed'].includes(c.state)) throw new UserError('Solo se envía una recolección registrada.');
    const p = producer(c.producerId);
    erp.enqueue('receipt', { supplier: p.code, collectionRef: c.ref, liters: c.liters, tempC: c.tempC, collectedAt: c.at, observed: c.state === 'observed' }, `receipt:${c.ref}`, { collectionId: c.id });
    c.sentState = c.state; c.state = 'sent'; audit(user, 'recoleccion.enviar_erp', c.ref); save();
    return c;
  }

  // ---------------- M2 Demanda y planificación ----------------
  function series(productId, routeId) {
    const map = new Map();
    for (const r of db.demand) if (r.productId === productId && (!routeId || r.routeId === routeId)) map.set(r.date, (map.get(r.date) || 0) + r.qty);
    // Pedidos confirmados en NutriERP de días ya cerrados se suman al historial real.
    for (const o of S().orders) {
      if (o.date >= today()) continue;
      const pr = S().partners.find((x) => x.id === o.partnerId);
      if (routeId && pr?.routeId !== routeId) continue;
      for (const l of o.lines) if (l.productId === productId && !db.demand.some((d) => d.date === o.date)) map.set(o.date, (map.get(o.date) || 0) + l.qty);
    }
    const dates = [...map.keys()].sort();
    if (!dates.length) return [];
    const out = [];
    for (let d = dates[0]; d < today(); d = addDays(d, 1)) out.push({ date: d, qty: map.get(d) || 0 });
    return out;
  }

  function computePlan() {
    const snap = S(), st = db.settings, h = st.horizonDays, start = addDays(today(), 1);
    const milk = snap.products.find((p) => p.code === 'LC');
    const avail = (pid, state) => snap.lots.filter((l) => l.productId === pid && l.qualityState === state && !l.scrapped && (state !== 'released' || l.expiryDate >= today())).reduce((s, l) => s + l.qty - l.reserved, 0);
    const milkReleased = milk ? avail(milk.id, 'released') : 0;
    const confirmedCollections = db.collections.filter((c) => c.date === today() && ['received', 'sent', 'in_erp'].includes(c.state) && c.quality !== 'released').reduce((s, c) => s + (c.liters || 0), 0);
    let M = Math.round(milkReleased + confirmedCollections * st.releaseRate);
    const lines = [];
    for (const p of snap.products.filter((x) => x.bom)) {
      const ser = series(p.id);
      const f = forecast(ser, Math.max(h, Math.floor(p.shelfLifeDays * 0.7)));
      const Dh = f.values.slice(0, h).reduce((a, b) => a + b, 0);
      const D70 = f.values.slice(0, Math.floor(p.shelfLifeDays * 0.7)).reduce((a, b) => a + b, 0);
      const Ss = st.safety[p.id] ?? 0;
      const L = avail(p.id, 'released'), C = Math.round(avail(p.id, 'quarantine') * st.releaseRate), b = p.bom.qtyPerUnit;
      const need = Math.max(0, Dh + Ss - L - C);
      const byMilk = Math.floor(M / b + 1e-9);                  // RS-03 (tolerancia por coma flotante: 110 ÷ 1,1)
      const byLife = Math.max(0, D70 + Ss - L - C);             // RS-04
      const P = Math.min(need, byMilk, byLife);
      const limit = P === need ? 'Ninguno' : P === byMilk ? 'Leche (RS-03)' : 'Vida útil (RS-04)';
      lines.push({ productId: p.id, product: p.name, Dh, Ss, L, C, M, b, D70, need, byMilk, byLife, P, limit, milkUse: round2(P * b), forecast: f, daily: f.values.slice(0, h), dates: Array.from({ length: h }, (_, k) => addDays(start, k)) });
      M = Math.max(0, M - P * b);
    }
    return { start, horizonDays: h, milkReleased, confirmedCollections, lines };
  }

  function isoWeek(d) { const t = new Date(d + 'T12:00:00Z'); const day = (t.getUTCDay() + 6) % 7; t.setUTCDate(t.getUTCDate() - day + 3); const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 4)); return `${t.getUTCFullYear()}-${String(1 + Math.round(((t - y) / 864e5 - 3 + ((y.getUTCDay() + 6) % 7)) / 7)).padStart(2, '0')}`; }

  function savePlan(user, { adjustments = {} } = {}) {
    must(user, 'plan.edit');
    const calc = computePlan();
    const week = isoWeek(calc.start);
    const v = db.plans.filter((p) => p.week === week).length + 1;
    const lines = calc.lines.map((l) => {
      const adj = adjustments[l.productId];
      if (adj === undefined || adj === '' || adj === null) return { ...l, final: l.P, adjusted: false };
      const q = Math.round(Number(adj));
      // El ajuste del planificador también respeta RS-03 y RS-04.
      if (!(q >= 0)) throw new UserError('Cantidad ajustada inválida.');
      if (q > l.byMilk) throw new UserError(`RS-03: ${l.product}: ${q} u necesitan ${round2(q * l.b)} L y solo alcanzan para ${l.byMilk} u.`);
      if (q > l.byLife) throw new UserError(`RS-04: ${l.product}: ${q} u no se venderían antes del 70 % de su vida útil (máximo ${l.byLife} u).`);
      return { ...l, final: q, adjusted: q !== l.P };
    });
    const plan = { id: nextSeq('plan'), ref: `PL-${week}-v${v}`, week, createdAt: new Date().toISOString(), by: user.username, start: calc.start, horizonDays: calc.horizonDays, lines: lines.map(({ forecast: f, ...l }) => ({ ...l, method: f.method, wape: f.wape })), state: 'draft' };
    db.plans.unshift(plan); audit(user, 'plan.guardar', plan.ref); save();
    return plan;
  }

  function approvePlan(user, id) {
    must(user, 'plan.approve');
    const plan = db.plans.find((p) => p.id === Number(id));
    if (!plan || plan.state !== 'draft') throw new UserError('Solo se aprueba un plan en borrador.');
    for (const l of plan.lines.filter((x) => x.final > 0)) {
      erp.enqueue('production', { productId: l.productId, qty: l.final, planRef: plan.ref, date: plan.start, note: `Límite: ${l.limit}` }, `production:${plan.ref}:${l.productId}`, { planId: plan.id, productId: l.productId });
    }
    db.plans.filter((p) => p.week === plan.week && p.state === 'approved').forEach((p) => { p.state = 'superseded'; });
    plan.state = 'approved'; plan.approvedBy = user.username; plan.approvedAt = new Date().toISOString();
    audit(user, 'plan.aprobar', plan.ref); save();
    return plan;
  }

  // ---------------- M3 Inventario, vida útil e insumos ----------------
  function lifeRisk() {
    const snap = S(), out = [];
    for (const p of snap.products.filter((x) => x.sellable)) {
      const f = forecast(series(p.id), p.shelfLifeDays);
      const lots = snap.lots.filter((l) => l.productId === p.id && l.qualityState === 'released' && !l.scrapped && l.qty - l.reserved > 0 && l.expiryDate >= today()).sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
      let cum = 0;
      for (const l of lots) {
        const total = diffDays(l.expiryDate, l.mfgDate), d70 = addDays(l.mfgDate, Math.floor(total * 0.7));
        const days = Math.max(0, diffDays(d70, today()));
        const demandUntil = f.values.slice(0, days).reduce((a, b) => a + b, 0);
        const free = l.qty - l.reserved;
        const atRisk = Math.max(0, Math.min(free, cum + free - demandUntil)); // FEFO: los lotes que vencen antes se venden primero
        cum += free;
        out.push({ lotId: l.id, lot: l.name, productId: p.id, product: p.name, free, expiryDate: l.expiryDate, d70, daysTo70: diffDays(d70, today()), shelfLifePct: l.shelfLifePct, demandUntil, atRisk, value: round2(atRisk * l.unitCost) });
      }
    }
    return out;
  }

  // RS-05: insumo en punto de reorden → compra en borrador en NutriERP (una sola vez hasta resolverse).
  const reorderPoint = (s) => Math.ceil(s.dailyUse * s.leadDays + s.safety);
  function checkSupplies(user) {
    const created = [];
    for (const s of db.supplies) {
      if (s.stock <= reorderPoint(s) && !s.pendingOrder) {
        const o = erp.enqueue('purchase', { item: s.name, qty: s.orderQty, uom: s.uom, reason: `RS-05: stock ${s.stock} ${s.uom} ≤ punto de reorden ${reorderPoint(s)} ${s.uom}` }, `purchase:${s.id}:${today()}`, { supplyId: s.id });
        s.pendingOrder = true; s.lastOrderAt = new Date().toISOString(); created.push(o.key);
      }
    }
    if (created.length) { audit(user, 'insumos.reorden', created.join(', ')); save(); }
    return created;
  }
  function updateSupply(user, id, b) {
    must(user, 'supplies.manage');
    const s = db.supplies.find((x) => x.id === Number(id)); if (!s) throw new UserError('Insumo no encontrado', 404);
    for (const k of ['stock', 'dailyUse', 'leadDays', 'safety', 'orderQty']) if (b[k] !== undefined && b[k] !== '') { const v = Number(b[k]); if (!(v >= 0)) throw new UserError(`Valor inválido: ${k}`); s[k] = v; }
    if (b.received) s.pendingOrder = false;
    audit(user, 'insumo.actualizar', s.name); save();
    checkSupplies(user);
    return s;
  }

  // ---------------- M4 Distribución y frío ----------------
  const dist = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 106);
  function sequence(stops) {
    let cur = db.plant, left = stops.slice(), out = [], km = 0;
    while (left.length) {
      left.sort((x, y) => dist(cur, x.loc) - dist(cur, y.loc));
      const n = left.shift(); km += dist(cur, n.loc); cur = n.loc; out.push({ ...n, seq: out.length + 1, km: round2(km) });
    }
    return { stops: out, km: round2(km + dist(cur, db.plant)) };
  }
  function createTrip(user, { planId, vehicleId }) {
    must(user, 'trips.manage');
    const snap = S(), plan = snap.plans.find((p) => p.id === Number(planId));
    if (!plan) throw new UserError('Plan de despacho no encontrado en NutriERP.');
    if (db.trips.some((t) => t.planId === plan.id && t.state !== 'closed')) throw new UserError('Ese plan ya tiene un viaje abierto.');
    const v = db.vehicles.find((x) => x.id === Number(vehicleId)); if (!v) throw new UserError('Vehículo no encontrado.');
    const pks = plan.pickingIds.map((id) => snap.pickings.find((p) => p.id === id)).filter((p) => p && p.state !== 'cancel');
    if (!pks.length) throw new UserError('El plan no tiene entregas. Cárguelas en NutriERP.');
    if (pks.every((p) => p.state === 'done')) throw new UserError('Todas las entregas de ese plan ya están hechas.');
    const units = pks.reduce((s, p) => s + p.lines.reduce((a, l) => a + l.qty, 0), 0);
    if (units > v.capacity) throw new UserError(`La carga (${units} u) supera la capacidad del vehículo ${v.plate} (${v.capacity} u).`);
    const seq = sequence(pks.map((p) => ({ pickingId: p.id, picking: p.name, partnerId: p.partnerId, partner: snap.partners.find((x) => x.id === p.partnerId)?.name || '', loc: db.locations[p.partnerId] || db.plant, units: p.lines.reduce((a, l) => a + l.qty, 0), done: p.state === 'done' })));
    const trip = { id: nextSeq('trip'), planId: plan.id, plan: plan.name, routeId: plan.routeId, vehicleId: v.id, plate: v.plate, driver: v.driver, date: today(), state: 'open', units, km: seq.km, stops: seq.stops, hold: null, createdAt: new Date().toISOString() };
    db.trips.unshift(trip); audit(user, 'viaje.crear', `${plan.name} ${v.plate}`); save();
    return trip;
  }

  // RS-06: fuera de rango más minutos que la tolerancia → viaje detenido y revisión pedida a Calidad en NutriERP.
  function addReading(user, tripId, { tempC, at, source, offlineId }) {
    must(user, 'readings.add');
    const t = db.trips.find((x) => x.id === Number(tripId)); if (!t) throw new UserError('Viaje no encontrado', 404);
    if (offlineId && db.readings.some((r) => r.offlineId === offlineId)) return db.readings.find((r) => r.offlineId === offlineId);
    const v = Number(tempC); if (isNaN(v) || v < -10 || v > 40) throw new UserError('Temperatura inválida.');
    const st = db.settings;
    const rec = chain(db.readings, { id: nextSeq('reading'), tripId: t.id, at: at || new Date().toISOString(), tempC: v, source: source || 'manual', user: user.username, offlineId: offlineId || null, inRange: v >= st.coldMin && v <= st.coldMax });
    const mine = db.readings.filter((r) => r.tripId === t.id).sort((a, b) => a.at.localeCompare(b.at));
    let outSince = null;
    for (const r of mine) { if (!r.inRange) outSince = outSince || r.at; else outSince = null; }
    if (outSince && !t.hold) {
      const minutes = Math.round((new Date(mine[mine.length - 1].at) - new Date(outSince)) / 60000);
      if (minutes >= st.coldToleranceMin) {
        t.state = 'held'; t.hold = { since: outSince, minutes, reason: `RS-06: ${minutes} min fuera de ${st.coldMin}–${st.coldMax} °C` };
        const lots = [...new Set(t.stops.flatMap((s) => (S().pickings.find((p) => p.id === s.pickingId)?.lines || []).map((l) => l.lotId)))];
        for (const lotId of lots) erp.enqueue('review', { lotId, reason: `Carga del viaje ${t.plan} (${t.plate}) ${minutes} min fuera de rango de frío`, rule: 'RS-06' }, `review:trip${t.id}:lot${lotId}`, { tripId: t.id });
        audit(null, 'viaje.detener', t.hold.reason);
      }
    }
    save();
    return rec;
  }
  function releaseTrip(user, id, { decision }) {
    must(user, 'trips.release');
    const t = db.trips.find((x) => x.id === Number(id)); if (!t || t.state !== 'held') throw new UserError('El viaje no está detenido.');
    if (!decision) throw new UserError('Registre la decisión de Calidad.');
    t.hold.release = { by: user.username, at: new Date().toISOString(), decision }; t.state = 'open';
    audit(user, 'viaje.liberar', decision); save();
    return t;
  }
  function capturePod(user, tripId, pickingId, { receiver, signature, offlineId }) {
    must(user, 'pod.capture');
    const t = db.trips.find((x) => x.id === Number(tripId)); if (!t) throw new UserError('Viaje no encontrado', 404);
    if (t.state === 'held') throw new UserError('RS-06: el viaje está detenido hasta que Calidad lo libere.');
    const s = t.stops.find((x) => x.pickingId === Number(pickingId)); if (!s) throw new UserError('Parada no encontrada');
    if (!receiver || !String(receiver).trim()) throw new UserError('RN-06: indique quién recibe.');
    if (!/^data:image\/png;base64,/.test(signature || '')) throw new UserError('RN-06: falta la firma del cliente.');
    erp.enqueue('pod', { pickingId: s.pickingId, receiver: String(receiver).trim(), signature }, `pod:${s.pickingId}`, { tripId: t.id, pickingId: s.pickingId });
    s.captured = { receiver: String(receiver).trim(), at: new Date().toISOString(), offlineId: offlineId || null }; // la firma se guarda solo en NutriERP
    audit(user, 'pod.capturar', `${s.picking} ${receiver}`); save();
    return s;
  }
  function closeTrip(user, id) {
    must(user, 'trips.manage');
    const t = db.trips.find((x) => x.id === Number(id)); if (!t) throw new UserError('Viaje no encontrado', 404);
    const pend = t.stops.filter((s) => !s.done); if (pend.length) throw new UserError(`Faltan entregas confirmadas por NutriERP: ${pend.map((s) => s.picking).join(', ')}.`);
    t.state = 'closed'; t.closedAt = new Date().toISOString(); audit(user, 'viaje.cerrar', t.plan); save();
    return t;
  }

  // ---------------- M5 Trazabilidad y retiro ----------------
  function collectionsForLot(lotName) { return db.collections.filter((c) => c.lotName === lotName); }
  async function trace(lotId) {
    const t = await erp.trace(lotId);
    const snap = S(), lot = snap.lots.find((l) => l.id === Number(lotId));
    const milkLots = t.origin?.length ? t.origin.map((o) => o.lot) : (lot && prod(lot.productId)?.code === 'LC' ? [lot.name] : []);
    const farms = milkLots.flatMap((n) => collectionsForLot(n).map((c) => ({ milkLot: n, ref: c.ref, producer: producer(c.producerId).code, liters: c.liters, tempC: c.tempC, date: c.date })));
    return { lot, erp: t, farms };
  }
  // RS-07: el retiro alcanza al lote, a sus derivados y a todos los clientes que los recibieron.
  async function startRecall(user, { lotId, reason, kind }) {
    must(user, 'recall.manage');
    if (!reason) throw new UserError('Indique el motivo del retiro.');
    const scope = new Map(); const queue = [Number(lotId)];
    while (queue.length && scope.size < 30) {
      const id = queue.shift(); if (scope.has(id)) continue;
      const tr = await erp.trace(id); scope.set(id, tr);
      for (const u of tr.usedIn || []) queue.push(u.lotId);
    }
    const snap = S();
    const customers = new Map();
    for (const [id, tr] of scope) for (const d of tr.deliveries || []) {
      const k = d.partner; const c = customers.get(k) || { partner: d.partner, qty: 0, lots: [], pickings: [], notifiedAt: null, recovered: 0 };
      c.qty += d.qty; c.lots.push(snap.lots.find((l) => l.id === id)?.name || id); c.pickings.push(d.picking); customers.set(k, c);
    }
    const r = { id: nextSeq('recall'), kind: kind === 'real' ? 'real' : 'simulacro', lotId: Number(lotId), lot: snap.lots.find((l) => l.id === Number(lotId))?.name || lotId, reason, startedAt: new Date().toISOString(), by: user.username, lots: [...scope.keys()].map((id) => snap.lots.find((l) => l.id === id)?.name || id), customers: [...customers.values()], state: 'open' };
    if (r.kind === 'real') for (const id of scope.keys()) erp.enqueue('review', { lotId: id, reason: `Retiro de producto ${r.lot}: ${reason}`, rule: 'RS-07' }, `review:recall${r.id}:lot${id}`, { recallId: r.id });
    db.recalls.unshift(r); audit(user, 'retiro.iniciar', `${r.kind} ${r.lot}`); save();
    return r;
  }
  function notifyRecall(user, id, partner, { recovered }) {
    must(user, 'recall.manage');
    const r = db.recalls.find((x) => x.id === Number(id)); if (!r || r.state !== 'open') throw new UserError('Retiro no disponible.');
    const c = r.customers.find((x) => x.partner === partner); if (!c) throw new UserError('Cliente no incluido en el retiro.');
    c.notifiedAt ||= new Date().toISOString(); if (recovered !== undefined) c.recovered = Math.min(c.qty, Math.max(0, Number(recovered) || 0));
    if (r.customers.every((x) => x.notifiedAt)) { r.state = 'closed'; r.closedAt = new Date().toISOString(); r.minutes = Math.round((new Date(r.closedAt) - new Date(r.startedAt)) / 6000) / 10; }
    audit(user, 'retiro.avisar', `${r.lot} ${partner}`); save();
    return r;
  }

  // ---------------- M6 Torre de control ----------------
  function kpis() {
    const snap = S();
    const produced = (snap.productions || []).reduce((s, p) => s + p.qty * (p.cost?.unitCost || 0), 0);
    const scrapped = snap.waste?.scrapped || 0;
    const inPlans = snap.pickings.filter((p) => p.planId && p.state === 'done');
    const onTime = inPlans.filter((p) => { const pl = snap.plans.find((x) => x.id === p.planId); return pl && (p.doneAt || '').slice(0, 10) <= pl.date; }).length;
    const readings = db.readings; const inRange = readings.filter((r) => r.inRange).length;
    const f = forecast(series(2), 1);
    const ratings = db.producers.filter((p) => p.enabled).map((p) => rating(p.id).pct).filter((x) => x !== null);
    return {
      merma: produced ? round2((scrapped / produced) * 100) : null, scrapped, produced: round2(produced),
      otif: inPlans.length ? Math.round((onTime / inPlans.length) * 100) : null, deliveries: inPlans.length,
      cold: readings.length ? Math.round((inRange / readings.length) * 1000) / 10 : null, readings: readings.length,
      wape: f.wape, method: f.method,
      quality: ratings.length ? Math.round(ratings.reduce((a, b) => a + b, 0) / ratings.length * 10) / 10 : null,
      recallMinutes: db.recalls.find((r) => r.state === 'closed')?.minutes ?? null,
    };
  }
  function alerts() {
    const out = [], st = db.settings;
    for (const r of lifeRisk().filter((x) => x.atRisk > 0)) out.push({ rule: 'RS-04', level: 'warn', value: r.value, text: `${r.lot}: ${r.atRisk} u de ${r.product} no se venderían antes del 70 % de vida útil`, action: 'Ofrecer a clientes de la ruta o frenar producción', link: '#/inventario' });
    for (const t of db.trips.filter((x) => x.state === 'held')) out.push({ rule: 'RS-06', level: 'bad', value: t.units * 7, text: `Viaje ${t.plan} (${t.plate}): ${t.hold.reason}`, action: 'Calidad debe resolver la revisión', link: '#/distribucion' });
    for (const p of db.producers.filter((x) => x.enabled)) { const d = diffDays(p.docsValidUntil, today()); if (d <= st.docsWarnDays) out.push({ rule: 'RS-01', level: d < 0 ? 'bad' : 'warn', value: rating(p.id).liters * st.basePrice / 30, text: `${p.code}: documentos ${d < 0 ? 'vencidos' : `vencen en ${d} días`}`, action: 'Pedir renovación al productor', link: '#/acopio' }); }
    for (const s of db.supplies.filter((x) => x.stock <= reorderPoint(x))) out.push({ rule: 'RS-05', level: 'info', value: 0, text: `${s.name}: ${s.stock} ${s.uom}, punto de reorden ${reorderPoint(s)} ${s.uom}`, action: s.pendingOrder ? 'Compra en borrador enviada a NutriERP' : 'Crear compra', link: '#/inventario' });
    for (const c of db.collections.filter((x) => x.state === 'observed')) out.push({ rule: 'RS-02', level: 'warn', value: (c.liters || 0) * st.basePrice, text: `${c.ref}: leche a ${c.tempC} °C (máximo ${st.milkTempMax} °C)`, action: 'Enviar a planta; Calidad decide', link: '#/acopio' });
    for (const o of db.outbox.filter((x) => x.status === 'rejected')) out.push({ rule: 'RS-08', level: 'bad', value: 0, text: `NutriERP rechazó ${o.kind}: ${o.error}`, action: 'Revisar en Integración', link: '#/integracion' });
    return out.sort((a, b) => b.value - a.value);
  }

  // ---------------- Eventos de NutriERP ----------------
  function applyEvent(ev) {
    if (db.erpEvents.some((e) => e.seq === ev.seq)) return false;
    db.erpEvents.push({ seq: ev.seq, type: ev.type, at: ev.at, receivedAt: new Date().toISOString() });
    if (db.erpEvents.length > 1000) db.erpEvents.splice(0, db.erpEvents.length - 1000);
    db.erp.lastSeq = Math.max(db.erp.lastSeq || 0, ev.seq);
    const d = ev.data || {};
    if (ev.type === 'lot.created' && d.origin?.collectionRef) {
      const c = db.collections.find((x) => x.ref === d.origin.collectionRef);
      if (c) { c.state = 'in_erp'; c.lotName = d.lotName; c.lotId = d.lotId; c.quality = 'quarantine'; }
    }
    if (ev.type === 'lot.quality') {
      for (const c of db.collections.filter((x) => x.lotId === d.lotId)) c.quality = d.state;  // alimenta la calificación del productor
    }
    if (ev.type === 'picking.done') {
      for (const t of db.trips) for (const s of t.stops) if (s.pickingId === d.pickingId) s.done = true;
    }
    if (ev.type === 'purchase.confirmed') {
      const s = db.supplies.find((x) => x.name === d.item); if (s) s.orderConfirmedAt = ev.at;
    }
    save();
    return true;
  }
  function onOutboxResult(o) {
    if (o.kind === 'pod' && o.status === 'done') for (const t of db.trips) for (const s of t.stops) if (s.pickingId === o.meta.pickingId) s.done = true;
    if (o.kind === 'production') { const p = db.plans.find((x) => x.id === o.meta.planId); if (p) { p.erp ||= {}; p.erp[o.meta.productId] = o.status === 'done' ? `Borrador N.º ${o.result?.id}` : o.error; } }
    if (o.kind === 'receipt' && o.status === 'rejected') { const c = db.collections.find((x) => x.id === o.meta.collectionId); if (c) c.state = c.sentState || 'received'; }
    if (o.kind === 'purchase' && o.status === 'rejected') { const s = db.supplies.find((x) => x.id === o.meta.supplyId); if (s) s.pendingOrder = false; }
  }

  return {
    ROLES, audit, producerView, rating, saveProducer, scheduleCollection, recordCollection, sendCollection,
    series, computePlan, savePlan, approvePlan, lifeRisk, checkSupplies, updateSupply, reorderPoint,
    createTrip, addReading, releaseTrip, capturePod, closeTrip, trace, startRecall, notifyRecall,
    kpis, alerts, applyEvent, onOutboxResult,
  };
}

module.exports = { createScm };
