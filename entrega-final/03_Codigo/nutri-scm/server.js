// NutriSCM — gestión de la cadena de suministro de NutriAndes, integrada con NutriERP.
// Sin dependencias (Node 20+).  Uso: node server.js  ->  http://localhost:8070  (móvil: /m/)
const http = require('http');
const fs = require('fs');
const path = require('path');
const { seed } = require('./src/seed');
const { createErp } = require('./src/erp');
const { createScm } = require('./src/rules');
const sec = require('./src/security');
const { UserError, today } = require('./src/util');

const PORT = Number(process.env.PORT) || 8070;
const DATA_FILE = path.join(__dirname, 'data', 'scm.json');
const PUBLIC = path.join(__dirname, 'public');

let db, erp, scm;
const sessions = sec.createSessions();
function persist() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE + '.tmp', JSON.stringify(db));
  fs.renameSync(DATA_FILE + '.tmp', DATA_FILE);
}
function load(reset = false) {
  db = !reset && fs.existsSync(DATA_FILE) ? JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) : seed();
  erp = createErp(db, persist);
  scm = createScm(db, erp, persist);
  erp.onResult((o) => scm.onOutboxResult(o));
  persist();
}

const userView = (u) => u && { id: u.id, username: u.username, name: u.name, role: u.role, roleName: sec.ROLES[u.role], perms: Object.keys(sec.PERMS).filter((a) => sec.can(u, a)) };

function state(user) {
  const snap = erp.snap() || {};
  return {
    today: today(), me: userView(user), erp: erp.status(), settings: db.settings, roles: sec.ROLES,
    producers: db.producers.map((p) => scm.producerView(user, p)),
    collections: db.collections.filter((c) => !c.history || c.date >= new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10)).slice(-60),
    plans: db.plans.slice(0, 12), supplies: db.supplies.map((s) => ({ ...s, reorderPoint: scm.reorderPoint(s) })),
    vehicles: db.vehicles, trips: db.trips.slice(0, 20), readings: db.readings.slice(-200), recalls: db.recalls.slice(0, 10),
    outbox: db.outbox.slice(-40).reverse(), erpEvents: db.erpEvents.slice(-30).reverse(),
    erpData: { products: snap.products || [], lots: snap.lots || [], partners: snap.partners || [], routes: snap.routes || [], plans: snap.plans || [], pickings: snap.pickings || [] },
    kpis: scm.kpis(), alerts: scm.alerts(), risk: scm.lifeRisk(),
  };
}

const R = (m, p, perm, h) => ({ m, re: new RegExp('^' + p.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), perm, h });
const routes = [
  R('GET', '/api/state', 'any', (u) => state(u)),
  R('GET', '/api/plan/preview', 'view.office', () => scm.computePlan()),
  R('POST', '/api/plans', 'plan.edit', (u, _, b) => scm.savePlan(u, b)),
  R('POST', '/api/plans/:id/approve', 'plan.approve', (u, p) => scm.approvePlan(u, p.id)),
  R('POST', '/api/producers', 'producers.manage', (u, _, b) => scm.saveProducer(u, null, b)),
  R('PUT', '/api/producers/:id', 'producers.manage', (u, p, b) => scm.saveProducer(u, p.id, b)),
  R('POST', '/api/collections', 'collections.schedule', (u, _, b) => scm.scheduleCollection(u, b)),
  R('POST', '/api/collections/:id/record', 'collections.record', (u, p, b) => scm.recordCollection(u, p.id, b)),
  R('POST', '/api/collections/:id/send', 'collections.send', (u, p) => scm.sendCollection(u, p.id)),
  R('PUT', '/api/supplies/:id', 'supplies.manage', (u, p, b) => scm.updateSupply(u, p.id, b)),
  R('POST', '/api/supplies/check', 'supplies.manage', (u) => scm.checkSupplies(u)),
  R('POST', '/api/trips', 'trips.manage', (u, _, b) => scm.createTrip(u, b)),
  R('POST', '/api/trips/:id/readings', 'readings.add', (u, p, b) => scm.addReading(u, p.id, b)),
  R('POST', '/api/trips/:id/release', 'trips.release', (u, p, b) => scm.releaseTrip(u, p.id, b)),
  R('POST', '/api/trips/:id/stops/:pid/pod', 'pod.capture', (u, p, b) => scm.capturePod(u, p.id, p.pid, b)),
  R('POST', '/api/trips/:id/close', 'trips.manage', (u, p) => scm.closeTrip(u, p.id)),
  R('GET', '/api/trace/:lotId', 'view.office', (u, p) => scm.trace(p.lotId)),
  R('POST', '/api/recalls', 'recall.manage', (u, _, b) => scm.startRecall(u, b)),
  R('POST', '/api/recalls/:id/notify', 'recall.manage', (u, p, b) => scm.notifyRecall(u, p.id, b.partner, b)),
  R('POST', '/api/erp/sync', 'view.office', async () => { await erp.refresh(); await erp.flush(); return erp.status(); }),
  R('GET', '/api/audit', 'audit.view', () => ({ chain: sec.verifyChain(db.audit), readingsChain: sec.verifyChain(db.readings), entries: db.audit.slice(-100).reverse() })),
  R('PUT', '/api/settings', 'settings.manage', (u, _, b) => { for (const k of ['milkTempMax', 'coldMin', 'coldMax', 'coldToleranceMin', 'horizonDays', 'releaseRate', 'basePrice']) if (b[k] !== undefined) db.settings[k] = Number(b[k]); scm.audit(u, 'ajustes', JSON.stringify(b)); persist(); return db.settings; }),
  R('POST', '/api/reset', 'settings.manage', () => { load(true); erp.refresh(); return { ok: true }; }),
];

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const SEC_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'" };
const send = (res, status, data, extra = {}) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SEC_HEADERS, ...extra }); res.end(JSON.stringify(data)); };
const cookie = (req, n) => (req.headers.cookie || '').split(';').map((s) => s.trim().split('=')).find(([k]) => k === n)?.[1];
function raw(req) {
  return new Promise((ok, ko) => { let size = 0; const ch = []; req.on('data', (c) => { size += c.length; if (size > 3e6) { ko(new UserError('Cuerpo demasiado grande', 413)); req.destroy(); } else ch.push(c); }); req.on('end', () => ok(Buffer.concat(ch).toString('utf8'))); req.on('error', ko); });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    // Eventos firmados de NutriERP
    if (req.method === 'POST' && url.pathname === '/webhooks/erp') {
      const body = await raw(req);
      sec.verifyWebhook(req.headers, body);
      const ev = JSON.parse(body);
      const fresh = scm.applyEvent(ev);
      if (fresh) erp.refresh();
      return send(res, 200, { ok: true, duplicate: !fresh });
    }
    if (url.pathname === '/api/login' && req.method === 'POST') {
      const b = JSON.parse((await raw(req)) || '{}');
      const token = sec.login(db, sessions, b.username, b.password); persist();
      const u = db.users.find((x) => x.id === sessions.get(token).userId);
      scm.audit(u, 'sesion.iniciar', ''); persist();
      return send(res, 200, userView(u), { 'Set-Cookie': `sid=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800` });
    }
    if (url.pathname === '/api/logout' && req.method === 'POST') { sessions.drop(cookie(req, 'sid')); return send(res, 200, { ok: true }, { 'Set-Cookie': 'sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' }); }
    const route = routes.find((r) => r.m === req.method && r.re.test(url.pathname));
    if (route) {
      const s = sessions.get(cookie(req, 'sid'));
      const user = s && db.users.find((u) => u.id === s.userId && u.active);
      if (!user) throw new UserError('Sesión no iniciada o vencida.', 401);
      if (route.perm !== 'any') sec.must(user, route.perm);
      if (req.method !== 'GET' && !(req.headers['content-type'] || '').includes('application/json')) throw new UserError('Se espera JSON', 415);
      const text = req.method === 'GET' ? '' : await raw(req);
      let body = {}; try { body = text ? JSON.parse(text) : {}; } catch { throw new UserError('JSON inválido'); }
      const out = await route.h(user, url.pathname.match(route.re).groups || {}, body);
      if (req.method !== 'GET') erp.flush();
      return send(res, 200, out ?? { ok: true });
    }
    if (req.method !== 'GET') return send(res, 404, { error: 'No encontrado' });
    let file = path.normalize(path.join(PUBLIC, url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname));
    if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(PUBLIC, url.pathname.startsWith('/m') ? 'm/index.html' : 'index.html');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', ...SEC_HEADERS, ...(file.endsWith('sw.js') ? { 'Service-Worker-Allowed': '/m/' } : {}) });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    if (!(e instanceof UserError)) console.error(e);
    send(res, e.status || 500, { error: e instanceof UserError ? e.message : 'Error interno: ' + e.message });
  }
});

if (require.main === module) {
  load();
  erp.refresh().then(() => erp.events(db.erp.lastSeq).then((evs) => evs.forEach((e) => scm.applyEvent(e))).catch(() => {}));
  setInterval(() => erp.flush(), 3000).unref();
  setInterval(async () => {  // conciliación: copia del ERP y eventos perdidos
    await erp.refresh();
    try { (await erp.events(db.erp.lastSeq)).forEach((e) => scm.applyEvent(e)); } catch { /* ERP sin conexión */ }
    scm.checkSupplies(null);
  }, 20000).unref();
  server.listen(PORT, () => console.log(`NutriSCM listo en http://localhost:${PORT}  (móvil: /m/)`));
}

module.exports = { server, load: (r) => load(r), get db() { return db; } };
