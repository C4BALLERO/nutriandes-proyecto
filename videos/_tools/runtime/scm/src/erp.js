// Adaptador ERP: único componente que conoce la API de NutriERP.
// Lecturas: copia en caché del snapshot. Escrituras: bandeja de salida con clave de idempotencia
// y reintentos con espera creciente (lección del defecto D-02 del informe del ERP).
// Para Odoo real, solo este archivo cambia (XML-RPC hoy, JSON-2 desde Odoo 19).
const crypto = require('crypto');

const BASE = process.env.NUTRI_ERP_URL || 'http://localhost:8069';
const KEY = process.env.NUTRI_BRIDGE_KEY || 'demo-bridge-key'; // valor de prueba

// Las únicas escrituras permitidas hacia el ERP (RS-08): borradores, solicitudes de revisión y POD.
const WRITE_PATHS = { receipt: '/api/bridge/receipt-drafts', production: '/api/bridge/production-drafts', purchase: '/api/bridge/purchase-drafts', review: '/api/bridge/review-requests', pod: '/api/bridge/pod' };

function createErp(db, save, { fetchImpl = fetch, base = BASE } = {}) {
  db.outbox ||= []; db.erp ||= { snapshot: null, syncedAt: null, error: '', lastSeq: 0 };
  const headers = (extra = {}) => ({ 'Content-Type': 'application/json', 'X-Api-Key': KEY, ...extra });

  async function get(path) {
    const r = await fetchImpl(base + path, { headers: headers(), signal: AbortSignal.timeout(6000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
    return j;
  }

  async function refresh() {
    try {
      db.erp.snapshot = await get('/api/bridge/snapshot');
      db.erp.syncedAt = new Date().toISOString(); db.erp.error = '';
    } catch (e) { db.erp.error = e.message; }
    save();
    return db.erp;
  }

  // Encola una escritura. kind ∈ WRITE_PATHS. key: clave estable (misma operación = misma clave).
  function enqueue(kind, body, key, meta = {}) {
    if (!WRITE_PATHS[kind]) throw new Error('Escritura no permitida hacia el ERP: ' + kind);
    const exists = db.outbox.find((o) => o.key === key);
    if (exists) return exists;
    const o = { id: crypto.randomUUID(), kind, body, key, meta, attempts: 0, nextAt: 0, status: 'pending', error: '', result: null, createdAt: new Date().toISOString() };
    db.outbox.push(o); save();
    return o;
  }

  let busy = false, onResult = () => {};
  async function flush() {
    if (busy) return; busy = true;
    try {
      for (const o of db.outbox.filter((x) => (x.status === 'pending' || x.status === 'retry') && x.nextAt <= Date.now())) {
        try {
          const r = await fetchImpl(base + WRITE_PATHS[o.kind], { method: 'POST', headers: headers({ 'Idempotency-Key': o.key }), body: JSON.stringify(o.body), signal: AbortSignal.timeout(8000) });
          const j = await r.json().catch(() => ({}));
          if (r.status >= 400 && r.status < 500) { o.status = 'rejected'; o.error = j.error || 'HTTP ' + r.status; } // error de negocio: no se reintenta
          else if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
          else { o.status = 'done'; o.result = j; o.error = ''; }
          onResult(o);
        } catch (e) {
          o.attempts++; o.status = 'retry'; o.error = e.message;
          o.nextAt = Date.now() + Math.min(300000, 3000 * 2 ** (o.attempts - 1));
        }
      }
      save();
    } finally { busy = false; }
  }

  return {
    refresh, enqueue, flush, get, WRITE_PATHS,
    trace: (lotId) => get(`/api/bridge/lots/${Number(lotId)}/trace`),
    events: (after) => get(`/api/bridge/events?after=${Number(after) || 0}`),
    onResult: (fn) => { onResult = fn; },
    snap: () => db.erp.snapshot,
    status: () => ({ syncedAt: db.erp.syncedAt, error: db.erp.error, base, pending: db.outbox.filter((o) => o.status === 'pending' || o.status === 'retry').length, rejected: db.outbox.filter((o) => o.status === 'rejected').length }),
  };
}

module.exports = { createErp, WRITE_PATHS };
