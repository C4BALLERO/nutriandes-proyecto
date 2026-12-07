// Seguridad de NutriSCM: contraseñas con scrypt, sesiones, permisos por rol, cifrado por campo,
// bitácora encadenada y verificación HMAC de los eventos de NutriERP.
const crypto = require('crypto');
const { UserError } = require('./util');

const FIELD_KEY = crypto.createHash('sha256').update(process.env.NUTRI_SCM_KEY || 'demo-field-key').digest(); // valor de prueba
const WEBHOOK_SECRET = process.env.NUTRI_WEBHOOK_SECRET || 'demo-webhook-secret';                             // valor de prueba
const SESSION_HOURS = 8, MAX_FAILS = 5, LOCK_MIN = 5;

const ROLES = {
  admin: 'Administrador', gerencia: 'Gerencia', planificador: 'Planificador', acopio: 'Encargado de acopio',
  calidad: 'Calidad', despacho: 'Despacho', transportista: 'Transportista', recolector: 'Recolector',
};

// Permisos: acción → roles (el administrador tiene todos).
const PERMS = {
  'view.office': ['gerencia', 'planificador', 'acopio', 'calidad', 'despacho'],
  'producers.manage': ['acopio'], 'producers.pii': ['acopio'], 'collections.schedule': ['acopio'],
  'collections.record': ['recolector', 'acopio'], 'collections.send': ['acopio'], 'settlement.view': ['acopio', 'gerencia'],
  'plan.edit': ['planificador'], 'plan.approve': ['planificador'],
  'supplies.manage': ['planificador', 'despacho'],
  'trips.manage': ['despacho'], 'trips.release': ['calidad'], 'readings.add': ['transportista', 'despacho'], 'pod.capture': ['transportista'],
  'recall.manage': ['calidad'], 'mobile.trip': ['transportista'], 'mobile.collect': ['recolector'],
  'users.manage': [], 'settings.manage': [], 'audit.view': ['gerencia'],
};
const can = (user, action) => !!user && (user.role === 'admin' || (PERMS[action] || []).includes(user.role));
const must = (user, action) => { if (!can(user, action)) throw new UserError(`Acceso denegado: ${ROLES[user?.role] || 'sin sesión'} no puede realizar esta acción.`, 403); };

function hashPassword(pw, salt = crypto.randomBytes(16).toString('hex')) {
  return { salt, hash: crypto.scryptSync(pw, salt, 32, { N: 16384, r: 8, p: 1 }).toString('hex') };
}
function checkPassword(pw, user) {
  const h = crypto.scryptSync(pw, user.salt, 32, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(h, Buffer.from(user.hash, 'hex'));
}

function createSessions() {
  const map = new Map();
  return {
    create(userId) { const t = crypto.randomBytes(24).toString('hex'); map.set(t, { userId, exp: Date.now() + SESSION_HOURS * 3600e3 }); return t; },
    get(t) { const s = t && map.get(t); if (!s) return null; if (s.exp < Date.now()) { map.delete(t); return null; } s.exp = Date.now() + SESSION_HOURS * 3600e3; return s; },
    drop(t) { map.delete(t); },
  };
}

function login(db, sessions, username, password) {
  const u = db.users.find((x) => x.username === String(username || '').trim().toLowerCase());
  const fail = () => new UserError('Usuario o contraseña incorrectos.', 401);
  if (!u || !u.active) throw fail();
  if (u.lockedUntil && u.lockedUntil > Date.now()) throw new UserError(`Usuario bloqueado por intentos fallidos. Intente en ${Math.ceil((u.lockedUntil - Date.now()) / 60000)} min.`, 423);
  if (!checkPassword(String(password || ''), u)) {
    u.failed = (u.failed || 0) + 1;
    if (u.failed >= MAX_FAILS) { u.lockedUntil = Date.now() + LOCK_MIN * 60e3; u.failed = 0; }
    throw fail();
  }
  u.failed = 0; u.lockedUntil = 0; u.lastLogin = new Date().toISOString();
  return sessions.create(u.id);
}

// AES-256-GCM para datos sensibles (CI/NIT y cuenta bancaria del productor).
function encrypt(text) {
  if (!text) return '';
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', FIELD_KEY, iv);
  const enc = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join(':');
}
function decrypt(blob) {
  if (!blob) return '';
  const [, iv, tag, data] = blob.split(':');
  const d = crypto.createDecipheriv('aes-256-gcm', FIELD_KEY, Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8');
}
const mask = (s) => (s ? '•••• ' + String(s).slice(-3) : '');

// Cadena de resúmenes: alterar un registro anterior rompe la cadena (bitácora y lecturas de frío).
function chain(list, entry) {
  const prevHash = list.length ? list[list.length - 1].hash : '0'.repeat(64);
  const body = JSON.stringify({ ...entry, prevHash });
  const rec = { ...entry, prevHash, hash: crypto.createHash('sha256').update(body).digest('hex') };
  list.push(rec);
  return rec;
}
function verifyChain(list) {
  let prev = '0'.repeat(64);
  for (let i = 0; i < list.length; i++) {
    const { hash, ...rest } = list[i];
    if (rest.prevHash !== prev) return { ok: false, index: i };
    if (crypto.createHash('sha256').update(JSON.stringify(rest)).digest('hex') !== hash) return { ok: false, index: i };
    prev = hash;
  }
  return { ok: true, count: list.length };
}

function verifyWebhook(headers, rawBody) {
  const ts = Number(headers['x-nutri-timestamp']), sig = String(headers['x-nutri-signature'] || '');
  if (!ts || Math.abs(Date.now() - ts) > 5 * 60e3) throw new UserError('Evento vencido o sin marca de tiempo', 401);
  const exp = crypto.createHmac('sha256', WEBHOOK_SECRET).update(`${ts}.${rawBody}`).digest('hex');
  if (sig.length !== exp.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(exp))) throw new UserError('Firma de evento inválida', 401);
}

module.exports = { ROLES, PERMS, can, must, hashPassword, checkPassword, createSessions, login, encrypt, decrypt, mask, chain, verifyChain, verifyWebhook };
