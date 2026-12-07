// NutriERP — servidor HTTP sin dependencias (Node 20+).
// Uso: node server.js   ->  http://localhost:8069
const http = require('http');
const fs = require('fs');
const path = require('path');
const { seed } = require('./src/seed');
const { createRules, mockSinGateway, ROLES } = require('./src/rules');
const { UserError } = require('./src/util');
const { createBridge } = require('./src/bridge');

const PORT = Number(process.env.PORT) || 8069;
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'db.json');
const PUBLIC = path.join(__dirname, 'public');

let db;
let rules;
let bridge;
function load(reset = false) {
  if (!reset && fs.existsSync(DATA_FILE)) db = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  else { db = seed(); persist(); }
  rules = createRules(db, persist);
  bridge = createBridge(db, rules, persist);
  rules.runCron();
}
function persist() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DATA_FILE + '.tmp', JSON.stringify(db, null, 1));
  fs.renameSync(DATA_FILE + '.tmp', DATA_FILE);
}

function snapshot() {
  const lots = db.lots.map((l) => ({ ...l, shelfLifePct: rules.shelfLifePct(l) }));
  const certificates = db.certificates.map((c) => ({ ...c, eval: rules.evaluate(c) }));
  const partners = db.partners.map((p) => ({ ...p, credit: rules.creditStatus(p.id) }));
  const orders = db.orders.map((o) => ({ ...o, total: rules.orderTotal(o), creditCheck: o.state === 'draft' ? rules.checkOrderCredit(o.id) : null }));
  const products = db.products.map((p) => ({ ...p, availability: rules.availability(p.id) }));
  return {
    today: new Date().toISOString().slice(0, 10), roles: ROLES, settings: db.settings, products, lots, certificates, routes: db.routes, partners, orders,
    pickings: db.pickings, plans: db.plans, invoices: db.invoices, payments: db.payments, productions: db.productions,
    activities: db.activities, mailQueue: db.mailQueue, log: db.log, aging: rules.aging(),
    waste: rules.wasteReport(), salesByDay: rules.salesByDay(14), bridge: bridge.state(),
  };
}

// Rutas de la API: [método, patrón, manejador(role, params, body)]
const R = (m, p, h) => ({ m, re: new RegExp('^' + p.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), h });
const routes = [
  R('GET', '/api/state', () => snapshot()),
  R('POST', '/api/reset', (role) => { if (role !== 'admin') throw new UserError('Solo el Administrador reinicia la demo.', 403); load(true); return { ok: true }; }),
  R('POST', '/api/cron', async (role) => { if (role !== 'admin') throw new UserError('Solo el Administrador ejecuta acciones programadas.', 403); return runAllCron(); }),
  R('POST', '/api/lots/:id/scrap', (role, p, b) => rules.scrapLot(role, p.id, b)),
  R('GET', '/api/lots/:id/trace', (_, p) => rules.trace(p.id)),
  R('POST', '/api/partners', (role, _, b) => rules.createPartner(role, b)),
  R('POST', '/api/routes', (role, _, b) => rules.createRoute(role, b)),
  R('PUT', '/api/settings', (role, _, b) => rules.updateSettings(role, b)),
  // Operaciones
  R('POST', '/api/receipts', (role, _, b) => rules.receiveRawMilk(role, b)),
  R('POST', '/api/certificates', (role, _, b) => rules.createCertificate(role, b)),
  R('PUT', '/api/certificates/:id', (role, p, b) => rules.updateCertificate(role, p.id, b)),
  R('POST', '/api/certificates/:id/approve', (role, p) => rules.approveCertificate(role, p.id)),
  R('POST', '/api/certificates/:id/reject', (role, p, b) => rules.rejectCertificate(role, p.id, b)),
  R('POST', '/api/productions', (role, _, b) => rules.produce(role, b)),
  // Ventas
  R('PUT', '/api/partners/:id', (role, p, b) => rules.updatePartner(role, p.id, b)),
  R('POST', '/api/orders', (role, _, b) => rules.saveOrder(role, null, b)),
  R('PUT', '/api/orders/:id', (role, p, b) => rules.saveOrder(role, p.id, b)),
  R('POST', '/api/orders/:id/confirm', (role, p) => rules.confirmOrder(role, p.id)),
  R('POST', '/api/orders/:id/override', (role, p, b) => rules.overrideCredit(role, p.id, b)),
  R('POST', '/api/orders/:id/cancel', (role, p) => rules.cancelOrder(role, p.id)),
  R('POST', '/api/orders/:id/invoice', (role, p) => rules.createInvoice(role, p.id)),
  // API pública para VentaSmart (equivalente a los métodos XML-RPC del módulo)
  R('GET', '/api/partners/:id/credit-status', (_, p) => rules.creditStatus(p.id)),
  R('POST', '/api/partners/:id/check-credit', (_, p, b) => rules.checkCredit(p.id, Number(b.amount) || 0)),
  R('POST', '/api/orders/:id/check-credit', (_, p) => rules.checkOrderCredit(p.id)),
  // Despacho
  R('POST', '/api/pickings/:id/pod', (role, p, b) => rules.savePod(role, p.id, b)),
  R('POST', '/api/pickings/:id/validate', (role, p) => rules.validatePicking(role, p.id)),
  R('POST', '/api/plans', (role, _, b) => rules.createPlan(role, b)),
  R('POST', '/api/plans/:id/load', (role, p) => rules.loadPlan(role, p.id)),
  R('POST', '/api/plans/:id/consolidate', (role, p) => rules.consolidatePlan(role, p.id)),
  R('POST', '/api/plans/:id/deliver', (role, p) => rules.deliverPlan(role, p.id)),
  R('POST', '/api/plans/:id/remove/:pid', (role, p) => rules.removeFromPlan(role, p.id, p.pid)),
  // Finanzas
  R('POST', '/api/invoices/:id/post', (role, p) => rules.postInvoice(role, p.id)),
  R('POST', '/api/invoices/:id/pay', (role, p, b) => rules.registerPayment(role, p.id, b)),
  R('POST', '/api/invoices/:id/sin', (role, p) => rules.sendToSin(role, p.id)),
  R('GET', '/api/invoices/:id/sin-document', (_, p) => rules.sinDocument(db.invoices.find((i) => i.id === Number(p.id)))),
  R('GET', '/api/aging', () => rules.aging()),
  R('POST', '/api/activities/:id/done', (role, p) => rules.completeActivity(role, p.id)),
  // Puente con NutriSCM: la API exige X-Api-Key y las escrituras, Idempotency-Key
  R('GET', '/api/bridge/snapshot', (_, __, ___, req) => { bridge.auth(req); return bridge.snapshot(); }),
  R('GET', '/api/bridge/events', (_, __, ___, req, url) => { bridge.auth(req); return bridge.events(url.searchParams.get('after')); }),
  R('GET', '/api/bridge/lots/:id/trace', (_, p, ___, req) => { bridge.auth(req); return rules.trace(p.id); }),
  R('POST', '/api/bridge/receipt-drafts', (_, __, b, req) => { bridge.auth(req); return bridge.idem(req, () => bridge.receiptDraft(b)); }),
  R('POST', '/api/bridge/production-drafts', (_, __, b, req) => { bridge.auth(req); return bridge.idem(req, () => bridge.productionDraft(b)); }),
  R('POST', '/api/bridge/purchase-drafts', (_, __, b, req) => { bridge.auth(req); return bridge.idem(req, () => bridge.purchaseDraft(b)); }),
  R('POST', '/api/bridge/review-requests', (_, __, b, req) => { bridge.auth(req); return bridge.idem(req, () => bridge.reviewRequest(b)); }),
  R('POST', '/api/bridge/pod', (_, __, b, req) => { bridge.auth(req); return bridge.idem(req, () => bridge.pod(b)); }),
  // Confirmación de borradores por usuarios de NutriERP
  R('POST', '/api/scm/receipts/:id/confirm', (role, p) => bridge.confirmReceipt(role, p.id)),
  R('POST', '/api/scm/receipts/:id/reject', (role, p) => bridge.setDraft(role, 'receiptDrafts', p.id, 'rejected', ['warehouse', 'warehouse_mgr'])),
  R('POST', '/api/scm/productions/:id/confirm', (role, p) => bridge.confirmProduction(role, p.id)),
  R('POST', '/api/scm/productions/:id/reject', (role, p) => bridge.setDraft(role, 'productionDrafts', p.id, 'rejected', ['warehouse_mgr'])),
  R('POST', '/api/scm/purchases/:id/confirm', (role, p) => bridge.setDraft(role, 'purchaseDrafts', p.id, 'confirmed', ['warehouse_mgr', 'accountant'])),
  R('POST', '/api/scm/purchases/:id/reject', (role, p) => bridge.setDraft(role, 'purchaseDrafts', p.id, 'rejected', ['warehouse_mgr', 'accountant'])),
  // Pasarela simulada (solo demo)
  R('POST', '/sin-mock', (_, __, b) => mockSinGateway(b)),
];

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > 3e6) { reject(new UserError('Cuerpo demasiado grande', 413)); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(new UserError('JSON inválido')); } });
    req.on('error', reject);
  });
}

const send = (res, status, data) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const route = routes.find((r) => r.m === req.method && r.re.test(url.pathname));
  if (route) {
    try {
      const role = String(req.headers['x-role'] || 'admin');
      if (!ROLES[role]) throw new UserError('Rol desconocido', 403);
      const body = req.method === 'GET' ? {} : await readBody(req);
      const out = await route.h(role, url.pathname.match(route.re).groups || {}, body, req, url);
      send(res, 200, out ?? { ok: true });
    } catch (e) {
      if (!(e instanceof UserError)) console.error(e);
      send(res, e.status || 500, { error: e instanceof UserError ? e.message : 'Error interno: ' + e.message });
    }
    return;
  }
  if (req.method !== 'GET') return send(res, 404, { error: 'No encontrado' });
  let file = path.normalize(path.join(PUBLIC, url.pathname === '/' ? 'index.html' : url.pathname));
  if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(PUBLIC, 'index.html');
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

// Acciones programadas: alertas de vida útil, cobranza y reintento de facturas pendientes en la pasarela.
async function runAllCron() {
  const r = rules.runCron();
  r.sinRetried = await rules.retryPendingSin();
  return r;
}

load();
setInterval(() => bridge.deliver().catch((e) => console.error('puente:', e.message)), 5000).unref();
setInterval(() => runAllCron().catch((e) => console.error('cron:', e.message)), 24 * 3600 * 1000).unref();
server.listen(PORT, () => console.log(`NutriERP listo en http://localhost:${PORT}`));
