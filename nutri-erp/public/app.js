// NutriERP — cliente web (vanilla JS, sin dependencias)
const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const bs = (n) => Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qty = (n) => Number(n || 0).toLocaleString('es-BO', { maximumFractionDigits: 2 });
const dt = (d) => (d ? new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');
const dtt = (d) => (d ? new Date(d).toLocaleString('es-BO', { dateStyle: 'short', timeStyle: 'short' }) : '—');

let S = null; // estado del servidor
let role = localStorage.getItem('nutri.role') || 'admin';
const ui = { tab: {} };

async function api(method, url, body) {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json', 'X-Role': role }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
  return data;
}
async function refresh() { S = await api('GET', '/api/state'); render(); }
async function act(method, url, body, okMsg) {
  try { const r = await api(method, url, body); if (okMsg) toast(typeof okMsg === 'function' ? okMsg(r) : okMsg); await refresh(); return r; }
  catch (e) { toast(e.message, true); await refresh(); return null; }
}
function toast(msg, err) {
  const el = document.createElement('div'); el.className = 'toast' + (err ? ' err' : '');
  el.innerHTML = ic(err ? 'alertc' : 'checkc', 18) + `<span>${esc(msg)}</span>`;
  $('#toasts').append(el); setTimeout(() => el.remove(), err ? 7000 : 3500);
}

const get = (coll, id) => S[coll].find((x) => x.id === Number(id));
const prodName = (id) => get('products', id)?.name || '—';
const lotName = (id) => get('lots', id)?.name || '—';
const partnerName = (id) => get('partners', id)?.name || '—';
const routeName = (id) => get('routes', id)?.name || '—';
const can = (...roles) => role === 'admin' || roles.includes(role);

const QS = { quarantine: ['Cuarentena', 'b-warn'], released: ['Liberado', 'b-ok'], rejected: ['Rechazado', 'b-bad'] };
const badge = (txt, cls) => `<span class="badge ${cls}">${esc(txt)}</span>`;
const qBadge = (s) => badge(...QS[s]);
const stateBadge = (s) => ({
  draft: badge('Borrador', 'b-mute'), sale: badge('Confirmado', 'b-ok'), cancel: badge('Cancelado', 'b-mute'),
  assigned: badge('Reservada', 'b-info'), done: badge('Hecha', 'b-ok'), posted: badge('Publicada', 'b-ok'),
  approved: badge('Aprobado', 'b-ok'), rejected: badge('Rechazado', 'b-bad'), loaded: badge('Carga consolidada', 'b-info'), delivered: badge('Entregado', 'b-ok'),
}[s] || badge(s, 'b-mute'));
const sinBadge = (s) => ({ none: badge('Sin enviar', 'b-mute'), pending: badge('Pendiente', 'b-warn'), accepted: badge('Aceptada', 'b-ok'), rejected: badge('Rechazada', 'b-bad') }[s]);
const lifeBar = (p) => `<span class="bar"><i class="${p >= 90 ? 'b' : p >= S.settings.shelfLifeAlertPct ? 'w' : ''}" style="width:${p}%"></i></span>${qty(p)} %`;
// Icono de cada tarjeta según su título (prefijo de documento o palabra clave).
const CARD_ICONS = [
  [/^CL\//, 'flask'], [/^S\d/, 'cart'], [/^NA\/OUT/, 'truck'], [/^PD\//, 'route'], [/^(FAC\/|Borrador)/, 'receipt'],
  [/preparación de carga/i, 'layers'], [/materiales/i, 'factory'], [/recepción/i, 'milk'], [/certificad|calidad/i, 'flask'], [/producción/i, 'factory'],
  [/lote/i, 'package'], [/cliente/i, 'users'], [/pedido|ventas/i, 'cart'], [/línea/i, 'list'], [/entrega|despacho/i, 'truck'], [/ruta|plan/i, 'route'],
  [/factura|finanzas/i, 'receipt'], [/antigüedad/i, 'wallet'], [/correo/i, 'mail'], [/actividad/i, 'bell'], [/regla/i, 'book'], [/registro/i, 'history'],
  [/integración|nutriscm|propuest|eventos/i, 'plug'], [/demostración/i, 'play'],
];
CARD_ICONS.unshift([/trazabilidad/i, 'tree'], [/merma|baja|riesgo|vencid/i, 'trash'], [/ventas de los|gráfico|stock por/i, 'chart'], [/cartera por/i, 'wallet'], [/etiqueta/i, 'tag']);

// Herramientas genéricas de tarjeta: búsqueda, exportación CSV e impresión.
const SEARCH = '<label class="tsearch">' + '<span class="sr">Buscar</span><input type="search" placeholder="Buscar…" data-search></label>';
const CSV = (name) => `<button type="button" data-csv="${name}" title="Exportar a CSV (Excel)">CSV</button>`;
document.addEventListener('input', (e) => {
  if (!e.target.matches('[data-search]')) return;
  const q = e.target.value.trim().toLowerCase();
  e.target.closest('.card').querySelectorAll('tbody tr').forEach((tr) => { tr.hidden = q && !tr.textContent.toLowerCase().includes(q); });
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-csv]'); if (!b) return;
  const tbl = b.closest('.card').querySelector('table'); if (!tbl) return toast('No hay datos para exportar', true);
  const cell = (c) => `"${c.innerText.replace(/\s+/g, ' ').trim().replace(/"/g, '""')}"`;
  const rows = [[...tbl.tHead.rows[0].cells].map(cell).join(';')]
    .concat([...tbl.tBodies[0].rows].filter((r) => !r.hidden).map((r) => [...r.cells].map(cell).join(';')));
  if (tbl.tFoot) rows.push([...tbl.tFoot.rows[0].cells].map(cell).join(';'));
  const url = URL.createObjectURL(new Blob(['﻿' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `${b.dataset.csv}_${S.today}.csv` });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('CSV exportado');
});
function printDoc(title, html) {
  const w = window.open('', '_blank', 'width=900,height=700');
  if (!w) return toast('Permita ventanas emergentes para imprimir', true);
  w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
    body{font:13px/1.45 "Segoe UI",system-ui,sans-serif;color:#18241f;margin:28px}h1{font-size:20px;margin:0}h2{font-size:14px;margin:18px 0 6px}
    .hd{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #1f5f4a;padding-bottom:10px;margin-bottom:14px}
    .muted{color:#66736c}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #ddd;padding:6px 8px;text-align:left}th{background:#f3f1ea;font-size:11px;text-transform:uppercase}
    .n{text-align:right;font-variant-numeric:tabular-nums}tfoot td{font-weight:700}.kv td{border:0;padding:2px 12px 2px 0}.box{border:1px solid #ccc;border-radius:8px;padding:10px 12px}
    .label{width:90mm;border:2px solid #18241f;border-radius:6px;padding:10px 12px;margin:0 0 12px}.label .big{font:800 26px/1.1 ui-monospace,Consolas,monospace;letter-spacing:.03em;margin:6px 0}
    @media print{body{margin:10mm}}</style></head><body>${html}<script>window.onload=()=>{window.print()}<\/script></body></html>`);
  w.document.close();
}
const companyHd = (title, sub) => `<div class="hd"><div><h1>${esc(S.settings.company)}</h1><div class="muted">Industria láctea · Cochabamba, Bolivia</div></div><div style="text-align:right"><h1>${title}</h1><div class="muted">${sub}</div></div></div>`;
const cardIcon = (t) => (CARD_ICONS.find(([re]) => re.test(t.replace(/<[^>]+>/g, ''))) || [, 'file'])[1];
const card = (title, body, { tools = '', flush = false, icon } = {}) => `<section class="card"><div class="hd"><h2><span class="chip">${ic(icon || cardIcon(title), 16)}</span><span>${title}</span></h2>${tools ? `<div class="actions">${tools}</div>` : ''}</div><div class="bd${flush ? ' flush' : ''}">${body}</div></section>`;
const table = (heads, rows, foot = '') => rows.length
  ? `<table><thead><tr>${heads.map((h) => `<th class="${h.startsWith('#') ? 'n' : ''}">${esc(h.replace(/^#/, ''))}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody>${foot}</table>`
  : `<div class="empty">Sin registros.</div>`;

// ---------------- Navegación ----------------
const NAV = [
  ['', [['panel', 'Panel', 'dashboard']]],
  ['Operaciones', [['calidad', 'Certificados de calidad', 'flask'], ['lotes', 'Lotes y trazabilidad', 'package'], ['produccion', 'Producción', 'factory'], ['mermas', 'Mermas y vencimientos', 'trash']]],
  ['Ventas', [['clientes', 'Clientes y crédito', 'users'], ['pedidos', 'Pedidos', 'cart']]],
  ['Despacho', [['entregas', 'Entregas (POD)', 'truck'], ['planes', 'Planes de despacho', 'route']]],
  ['Finanzas', [['facturas', 'Facturas', 'receipt'], ['cobranza', 'Cobranza y antigüedad', 'wallet']]],
  ['Sistema', [['integracion', 'Integración NutriSCM', 'plug'], ['actividades', 'Actividades', 'bell'], ['ajustes', 'Ajustes NutriERP', 'settings']]],
];
const route = () => { const [v, id] = location.hash.replace(/^#\/?/, '').split('/'); return { v: v || 'panel', id }; };

function renderNav() {
  const { v } = route();
  const counts = {
    calidad: S.certificates.filter((c) => c.state === 'draft').length,
    entregas: S.pickings.filter((p) => p.state === 'assigned').length,
    mermas: S.waste.toScrap.length,
    integracion: ['receiptDrafts', 'productionDrafts', 'purchaseDrafts'].reduce((n, k) => n + S.bridge[k].filter((d) => d.state === 'draft').length, 0),
    actividades: S.activities.filter((a) => !a.done).length,
  };
  $('#nav').innerHTML = NAV.map(([g, items]) => (g ? `<div class="grp">${g}</div>` : '') + items.map(([k, l, i]) =>
    `<a href="#/${k}" class="${v === k ? 'on' : ''}" ${v === k ? 'aria-current="page"' : ''}>${ic(i, 18)}<span class="lbl">${l}</span>${counts[k] ? `<span class="cnt">${counts[k]}</span>` : ''}</a>`).join('')).join('');
  $('#role').innerHTML = Object.entries(S.roles).map(([k, l]) => `<option value="${k}" ${k === role ? 'selected' : ''}>${l}</option>`).join('');
  $('#today').innerHTML = ic('calendar', 14) + 'Hoy: ' + dt(S.today);
}

function render() {
  if (!S) return;
  renderNav();
  const { v, id } = route();
  const view = VIEWS[v] || VIEWS.panel;
  const label = NAV.flatMap((g) => g[1]).find((x) => x[0] === v)?.[1] || 'Panel';
  $('#title').textContent = label;
  document.title = `${label} · NutriERP`;
  $('#view').innerHTML = view(id);
  decorate($('#view'));
  afterRender.forEach((f) => f()); afterRender.length = 0;
  document.body.classList.remove('nav-open');
}
const afterRender = [];

// Agrega iconos a botones, avisos, enlaces de retorno y estados vacíos después de cada render.
const BTN_ACT = { confirm: 'check', override: 'key', edit: 'pen', cancel: 'ban', invoice: 'receipt', validate: 'checkc', load: 'download', consolidate: 'layers',
  deliver: 'truck', post: 'check', pay: 'coins', sin: 'send', cron: 'play', reset: 'refresh', approve: 'shield', reject: 'x' };
const BTN_TXT = [[/^(Registrar|Crear|Nuevo|Agregar)/, 'plus'], [/^Guardar/, 'save'], [/^Producir/, 'factory'], [/^Limpiar/, 'eraser'], [/^Marcar hecha/, 'check'],
  [/^Editar/, 'pen'], [/^Aceptar/, 'check'], [/^Cancelar$/, 'x'], [/^Reintentar/, 'refresh'], [/^CSV$/, 'sheet'], [/^Imprimir/, 'printer'],
  [/^Dar de baja/, 'trash'], [/^Etiqueta/, 'tag'], [/^Ver trazabilidad/, 'tree']];
const ALERT_IC = { ok: 'checkc', bad: 'alert', warn: 'alertc', info: 'info' };
function decorate(root) {
  root.querySelectorAll('button:not([data-ic]), a.btn:not([data-ic])').forEach((b) => {
    b.dataset.ic = '1';
    const t = b.textContent.trim();
    if (t === '✕') { b.innerHTML = ic('x', 15); b.classList.add('icon-only'); b.setAttribute('aria-label', b.getAttribute('aria-label') || 'Quitar'); return; }
    const name = BTN_ACT[b.dataset.a] || (BTN_TXT.find(([re]) => re.test(t)) || [])[1] || (b.dataset.tab ? null : null);
    if (name) b.insertAdjacentHTML('afterbegin', ic(name, 15));
  });
  root.querySelectorAll('.alert:not([data-ic])').forEach((el) => {
    el.dataset.ic = '1';
    const k = Object.keys(ALERT_IC).find((c) => el.classList.contains(c));
    el.innerHTML = `${ic(ALERT_IC[k] || 'info', 18, 'alert-ic')}<div>${el.innerHTML}</div>`;
  });
  root.querySelectorAll('a:not([data-ic])').forEach((a) => {
    if (a.textContent.startsWith('←')) { a.dataset.ic = '1'; a.classList.add('back'); a.innerHTML = ic('chevl', 16) + esc(a.textContent.slice(1).trim()); }
  });
  root.querySelectorAll('.empty:not([data-ic])').forEach((el) => { el.dataset.ic = '1'; el.insertAdjacentHTML('afterbegin', ic('inbox', 28, 'empty-ic')); });
}

// ---------------- Vistas ----------------
const VIEWS = {};

VIEWS.panel = () => {
  const P = (code) => S.products.find((p) => p.code === code);
  const cartera = S.aging.reduce((s, r) => s + r.total, 0);
  const vencida = S.aging.reduce((s, r) => s + r.total - r.current, 0);
  const blocked = S.orders.filter((o) => o.state === 'draft' && o.creditCheck && !o.creditCheck.ok).length;
  const pend = S.certificates.filter((c) => c.state === 'draft').length;
  const pk = S.pickings.filter((p) => p.state === 'assigned').length;
  const kpis = [
    ['Yogur liberado', qty(P('YG').availability.released), 'u', `${qty(P('YG').availability.quarantine)} u en cuarentena`, 'cup', 'ok', '#/lotes'],
    ['Queso liberado', qty(P('QF').availability.released), 'u', `${qty(P('QF').availability.quarantine)} u en cuarentena`, 'cheese', 'ok', '#/lotes'],
    ['Leche cruda liberada', qty(P('LC').availability.released), 'L', `${qty(P('LC').availability.quarantine)} L en cuarentena`, 'milk', 'ok', '#/lotes'],
    ['Certificados pendientes', pend, '', 'por aprobar o rechazar', 'flask', pend ? 'warn' : 'ok', '#/calidad'],
    ['Pedidos bloqueados', blocked, '', 'por crédito o mora', 'lock', blocked ? 'bad' : 'ok', '#/pedidos'],
    ['Entregas pendientes', pk, '', 'sin POD validado', 'truck', pk ? 'warn' : 'ok', '#/entregas'],
    ['Cartera total', bs(cartera), 'Bs.', 'cuentas por cobrar', 'wallet', 'info', '#/cobranza'],
    ['Cartera vencida', bs(vencida), 'Bs.', cartera ? `${qty((vencida / cartera) * 100)} % del total` : '', 'trend', vencida ? 'bad' : 'ok', '#/cobranza'],
  ];
  const acts = S.activities.filter((a) => !a.done).slice(0, 8);
  return `<div class="stack">
    <div class="grid g4">${kpis.map(([l, v, u, s, i, tone, href]) => `<a class="card kpi" href="${href}"><span class="kpi-ic t-${tone}">${ic(i, 20)}</span>
      <div><div class="l">${l}</div><div class="v">${v}${u ? ` <span class="u">${u}</span>` : ''}</div><small>${s}</small></div></a>`).join('')}</div>
    <div class="grid gauto">${chartSales()}${chartAging()}${chartStock()}</div>
    <div class="grid g2">
      ${card('Actividades pendientes', acts.length ? table(['Para', 'Actividad'], acts.map((a) => `<tr><td>${esc(a.assignee)}</td><td>${esc(a.summary)}</td></tr>`)) : '<div class="empty">Sin actividades pendientes.</div>', { flush: true, tools: '<a class="btn" href="#/actividades">Ver todas</a>' })}
      ${card('Reglas de negocio activas', `<div class="rn">
        <b>RN-01</b><span>Todo lote con control de calidad nace en <i>Cuarentena</i>.</span>
        <b>RN-02</b><span>Solo un lote <i>Liberado</i> se reserva, vende o consume.</span>
        <b>RN-03</b><span>Salida FEFO: primero vence, primero sale.</span>
        <b>RN-04</b><span>Alerta al ${S.settings.shelfLifeAlertPct} % de vida útil.</span>
        <b>RN-05</b><span>Bloqueo por límite de crédito y mora &gt; ${S.settings.maxOverdueDays} días, con excepción autorizada.</span>
        <b>RN-06</b><span>Sin POD firmado no se entrega ni factura (${S.settings.podRequired ? 'activo' : 'desactivado'}).</span>
        <b>RN-07</b><span>Períodos cerrados hasta el ${dt(S.settings.lockDate)}.</span>
        <b>RN-08</b><span>Costo real de producción: materiales + centro de trabajo + costo adicional.</span></div>`)}
    </div>
    ${card('Registro de operaciones', S.log.length ? table(['Fecha', 'Usuario', 'Operación'], S.log.slice(0, 12).map((l) => `<tr><td>${dtt(l.at)}</td><td>${esc(l.user)}</td><td>${esc(l.msg)}</td></tr>`)) : '<div class="empty">Aún no hay operaciones. Empiece por Certificados de calidad o Pedidos.</div>', { flush: true })}
  </div>`;
};

// ---- Gráficos del panel (HTML/CSS, sin librerías)
function chartSales() {
  const d = S.salesByDay; const max = Math.max(1, ...d.map((x) => x.total)); const tot = d.reduce((s, x) => s + x.total, 0);
  return card('Ventas de los últimos 14 días', `<div class="vbars" role="img" aria-label="Ventas facturadas por día">${d.map((x) => `<div class="vb" title="${dt(x.date)}: ${bs(x.total)} Bs.">
      <i style="height:${x.total ? Math.max(4, (x.total / max) * 100) : 0}%"></i><span>${x.date.slice(8)}</span></div>`).join('')}</div>
    <div class="chart-foot"><span>Total facturado</span><b>${bs(tot)} Bs.</b></div>`);
}
function chartAging() {
  const cols = [['current', 'Vigente', 'var(--ok)'], ['d30', '1–30 d', '#c9a227'], ['d60', '31–60 d', '#d97f2b'], ['d90', '61–90 d', '#c4512f'], ['over90', '+90 d', 'var(--bad)']];
  const v = cols.map(([k]) => S.aging.reduce((s, r) => s + r[k], 0)); const max = Math.max(1, ...v);
  return card('Cartera por tramo de mora', `<div class="hbars">${cols.map(([, l, c], i) => `<div class="hb"><span>${l}</span><div><i style="width:${(v[i] / max) * 100}%;background:${c}"></i></div><b>${bs(v[i])}</b></div>`).join('')}</div>
    <div class="chart-foot"><span>Total cartera</span><b>${bs(v.reduce((a, b) => a + b, 0))} Bs.</b></div>`, { tools: '<a class="btn" href="#/cobranza">Detalle</a>' });
}
function chartStock() {
  const rows = S.products.map((p) => ({ p, a: p.availability })); const max = Math.max(1, ...rows.map((r) => r.a.released + r.a.quarantine + r.a.rejected));
  const seg = (v, c, l) => (v ? `<i style="width:${(v / max) * 100}%;background:${c}" title="${l}: ${qty(v)}"></i>` : '');
  return card('Stock por producto y estado', `<div class="hbars stacked">${rows.map(({ p, a }) => `<div class="hb"><span>${esc(p.name.replace(/ \d.*$/, ''))}</span>
      <div>${seg(a.released, 'var(--ok)', 'Liberado')}${seg(a.quarantine, '#d79a1c', 'Cuarentena')}${seg(a.rejected, 'var(--bad)', 'Rechazado')}</div><b>${qty(a.released + a.quarantine + a.rejected)} ${p.uom}</b></div>`).join('')}</div>
    <div class="legend"><span><i style="background:var(--ok)"></i>Liberado</span><span><i style="background:#d79a1c"></i>Cuarentena</span><span><i style="background:var(--bad)"></i>Rechazado</span></div>`);
}

// ---- Calidad
const PARAMS = {
  raw_milk: [['acidity', 'Acidez (°D)', 'number'], ['alcohol', 'Prueba de alcohol', 'select'], ['fat', 'Grasa (%)', 'number'], ['somatic', 'Células somáticas (/mL)', 'number'], ['temp', 'Temperatura (°C)', 'number']],
  finished: [['coliforms', 'Coliformes (UFC/g)', 'number'], ['molds', 'Mohos y levaduras (UFC/g)', 'number']],
};
function paramFields(profile, values = {}, disabled = false) {
  return PARAMS[profile].map(([k, l, t]) => t === 'select'
    ? `<label>${l}<select name="${k}" ${disabled ? 'disabled' : ''}><option value="">—</option>${['negativo', 'positivo'].map((o) => `<option ${values[k] === o ? 'selected' : ''}>${o}</option>`).join('')}</select></label>`
    : `<label>${l}<input type="number" step="any" name="${k}" value="${esc(values[k] ?? '')}" ${disabled ? 'disabled' : ''}></label>`).join('');
}
const formData = (form) => Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, v]));

VIEWS.calidad = (id) => {
  if (id) return certDetail(get('certificates', id));
  const qLots = S.lots.filter((l) => l.qualityState === 'quarantine' && !S.certificates.some((c) => c.lotId === l.id && c.state === 'draft'));
  const rows = S.certificates.map((c) => {
    const lot = get('lots', c.lotId);
    return `<tr class="click" data-go="#/calidad/${c.id}"><td>${esc(c.name)}</td><td>${esc(lot.name)}</td><td>${esc(prodName(lot.productId))}</td><td>${dt(c.date)}</td>
      <td>${c.eval.conforme ? badge('Conforme', 'b-ok') : badge('No conforme', 'b-bad')}</td><td>${stateBadge(c.state)}</td><td>${qBadge(lot.qualityState)}</td></tr>`;
  });
  return `<div class="stack">
    ${can('quality') ? card('Nuevo certificado de liberación', qLots.length ? `<form id="newCert" class="form">
        <label>Lote en cuarentena<select name="lotId" id="certLot">${qLots.map((l) => `<option value="${l.id}">${esc(l.name)} · ${esc(prodName(l.productId))}</option>`).join('')}</select></label>
        <div id="certParams" style="display:contents"></div>
        <div class="fld" style="justify-content:end"><button class="pri">Registrar certificado</button></div></form>`
      : '<div class="empty">No hay lotes en Cuarentena sin certificado. Registre una recepción de leche en Lotes e inventario o una producción.</div>')
      : `<div class="alert info">Solo el rol <b>Calidad (analista)</b> registra, aprueba y rechaza certificados. Cambie el rol arriba a la derecha.</div>`}
    ${card('Certificados de liberación', table(['Certificado', 'Lote', 'Producto', 'Fecha', 'Evaluación', 'Estado', 'Estado del lote'], rows), { flush: true })}
  </div>`;
};
afterRenderHook('calidad', () => {
  const sel = $('#certLot'); if (!sel) return;
  const upd = () => { const lot = get('lots', sel.value); $('#certParams').innerHTML = paramFields(get('products', lot.productId).profile); };
  sel.onchange = upd; upd();
  $('#newCert').onsubmit = async (e) => {
    e.preventDefault(); const d = formData(e.target); const lotId = d.lotId; delete d.lotId;
    const r = await act('POST', '/api/certificates', { lotId, params: d }, 'Certificado registrado');
    if (r) location.hash = '#/calidad/' + r.id;
  };
});

function certDetail(c) {
  if (!c) return '<div class="empty">Certificado no encontrado.</div>';
  const lot = get('lots', c.lotId); const prod = get('products', lot.productId);
  const editable = c.state === 'draft' && can('quality');
  return `<div class="stack"><a href="#/calidad">← Certificados</a>
    ${card(`${esc(c.name)} · Lote ${esc(lot.name)}`, `
      ${c.eval.conforme ? `<div class="alert ok"><b>Conforme.</b> Todos los parámetros están dentro de los rangos configurados.</div>`
        : `<div class="alert bad"><b>No conforme.</b> No puede aprobarse:<ul>${c.eval.fails.map((f) => `<li>${esc(f)}</li>`).join('')}</ul></div>`}
      ${c.state === 'rejected' ? `<div class="alert warn"><b>Motivo del rechazo:</b> ${esc(c.reason)}</div>` : ''}
      <dl class="kv"><dt>Producto</dt><dd>${esc(prod.name)} (perfil: ${prod.profile === 'raw_milk' ? 'leche cruda' : 'producto terminado'})</dd>
        <dt>Estado del lote</dt><dd>${qBadge(lot.qualityState)}</dd><dt>Cantidad</dt><dd>${qty(lot.qty)} ${prod.uom}</dd>
        <dt>Vence</dt><dd>${dt(lot.expiryDate)}</dd><dt>Registrado por</dt><dd>${esc(c.user)} · ${dt(c.date)}</dd>
        ${c.resolvedAt ? `<dt>Resuelto</dt><dd>${esc(c.resolvedBy)} · ${dtt(c.resolvedAt)}</dd>` : ''}</dl>
      <h3 style="margin:16px 0 8px">Resultados del análisis</h3>
      <form id="certForm" class="form">${paramFields(prod.profile, c.params, !editable)}
        ${editable ? '<div class="fld" style="justify-content:end"><button>Guardar y reevaluar</button></div>' : ''}</form>`,
      { tools: `${stateBadge(c.state)} ${editable ? `<button class="pri" data-act="approve" ${c.eval.conforme ? '' : 'disabled'}>Aprobar y liberar lote</button><button class="dng" data-act="reject">Rechazar lote</button>` : ''}` })}
  </div>`;
}
afterRenderHook('calidad', () => {
  const f = $('#certForm'); if (!f) return; const { id } = route();
  f.onsubmit = (e) => { e.preventDefault(); act('PUT', `/api/certificates/${id}`, { params: formData(f) }, 'Certificado reevaluado'); };
  $('[data-act=approve]') && ($('[data-act=approve]').onclick = () => act('POST', `/api/certificates/${id}/approve`, null, 'Lote liberado'));
  $('[data-act=reject]') && ($('[data-act=reject]').onclick = () => promptModal('Rechazar lote', 'Motivo del rechazo', (reason) => act('POST', `/api/certificates/${id}/reject`, { reason }, 'Lote rechazado; aviso enviado a producción'),
    get('certificates', id).eval.fails.join('; ')));
});

// ---- Lotes
VIEWS.lotes = (id) => {
  if (id) return lotDetail(get('lots', id));
  const rows = [...S.lots].sort((a, b) => a.productId - b.productId || a.expiryDate.localeCompare(b.expiryDate)).map((l) => {
    const p = get('products', l.productId); const expired = l.expiryDate < S.today;
    return `<tr class="click" data-go="#/lotes/${l.id}"><td>${esc(l.name)}${l.scrapped ? ' ' + badge('De baja', 'b-mute') : ''}</td><td>${esc(p.name)}</td><td>${qBadge(l.qualityState)}${expired ? ' ' + badge('Vencido', 'b-bad') : ''}</td>
      <td class="n">${qty(l.qty)} ${p.uom}</td><td class="n">${qty(l.reserved)}</td><td class="n">${qty(l.qty - l.reserved)}</td>
      <td>${dt(l.mfgDate)}</td><td>${dt(l.expiryDate)}</td><td>${lifeBar(l.shelfLifePct)}</td><td class="n">${bs(l.unitCost)}</td></tr>`;
  });
  return `<div class="stack">
    <div class="alert info">El estado de calidad no se edita a mano: cambia solo con un certificado (RN-01). Las reservas toman lotes <b>Liberados</b> en orden <b>FEFO</b> (RN-02, RN-03).</div>
    ${can('warehouse', 'warehouse_mgr') ? card('Recepción de leche cruda', `<form id="rcv" class="form">
      <label>Litros recibidos<input type="number" name="qty" min="1" step="any" required value="1000"></label>
      <label>Proveedor / acopio<input name="supplier" value="Acopio Tiquipaya"></label>
      <div class="fld" style="justify-content:end"><button class="pri">Registrar recepción</button></div></form>`) : ''}
    ${card('Lotes', table(['Lote', 'Producto', 'Estado', '#Stock', '#Reservado', '#Disponible', 'Elaboración', 'Vencimiento', 'Vida útil consumida', '#Costo u.'], rows), { flush: true, tools: SEARCH + CSV('lotes') })}
  </div>`;
};

// Ficha del lote con trazabilidad hacia atrás (origen) y hacia adelante (clientes).
function lotDetail(l) {
  if (!l) return '<div class="empty">Lote no encontrado.</div>';
  const p = get('products', l.productId); const expired = l.expiryDate < S.today;
  const canScrap = can('warehouse_mgr') && l.qty > 0 && (expired || l.qualityState === 'rejected');
  return `<div class="stack"><a href="#/lotes">← Lotes</a>
    ${expired && l.qty > 0 ? `<div class="alert bad"><b>Lote vencido</b> el ${dt(l.expiryDate)} con ${qty(l.qty)} ${p.uom} en stock. No se reserva ni se vende; corresponde darlo de baja.</div>` : ''}
    ${card(`Lote ${esc(l.name)} · ${esc(p.name)}`, `<div class="grid g2"><dl class="kv">
        <dt>Estado de calidad</dt><dd>${qBadge(l.qualityState)}${l.scrapped ? ' ' + badge('De baja', 'b-mute') : ''}</dd>
        <dt>Stock</dt><dd>${qty(l.qty)} ${p.uom} (reservado ${qty(l.reserved)})</dd><dt>Elaboración</dt><dd>${dt(l.mfgDate)}</dd>
        <dt>Vencimiento</dt><dd>${dt(l.expiryDate)}</dd><dt>Vida útil consumida</dt><dd>${lifeBar(l.shelfLifePct)}</dd>
        <dt>Costo unitario</dt><dd>${bs(l.unitCost)} Bs.</dd><dt>Valor en stock</dt><dd>${bs(l.qty * l.unitCost)} Bs.</dd></dl>
      <div class="stamp"><div class="stamp-code">${esc(l.name)}</div><small>${esc(p.name)} · vence ${dt(l.expiryDate)}</small></div></div>`,
      { tools: `<button data-a="label">Etiqueta del lote</button>${canScrap ? '<button class="dng" data-a="scrap">Dar de baja</button>' : ''}` })}
    <div id="trace"><div class="empty">Cargando trazabilidad…</div></div>
  </div>`;
}
afterRenderHook('lotes', () => {
  const { id } = route(); if (!id) return;
  const l = get('lots', id); if (!l) return;
  const p = get('products', l.productId);
  const lb = $('[data-a=label]'); if (lb) lb.onclick = () => printDoc(`Etiqueta ${l.name}`, [1, 2, 3, 4].map(() => `<div class="label"><div class="muted">${esc(S.settings.company)}</div>
    <div class="big">${esc(l.name)}</div><b>${esc(p.name)}</b><table class="kv"><tr><td>Elaboración</td><td>${dt(l.mfgDate)}</td></tr><tr><td>Vence</td><td><b>${dt(l.expiryDate)}</b></td></tr>
    <tr><td>Calidad</td><td>${QS[l.qualityState][0]}</td></tr><tr><td>Cantidad</td><td>${qty(l.qty)} ${p.uom}</td></tr></table></div>`).join(''));
  const sb = $('[data-a=scrap]'); if (sb) sb.onclick = () => promptModal(`Dar de baja ${esc(l.name)}`, 'Motivo / destino (p. ej. alimento animal, destrucción)',
    (reason) => act('POST', `/api/lots/${id}/scrap`, { reason }, `Baja registrada: ${bs(l.qty * l.unitCost)} Bs.`), '',
    `<div class="alert warn">Se registra la merma de ${qty(l.qty)} ${p.uom} por ${bs(l.qty * l.unitCost)} Bs. El stock del lote queda en cero.</div>`);
  api('GET', `/api/lots/${id}/trace`).then((t) => {
    const box = $('#trace'); if (!box) return;
    const link = (lid, txt) => lid ? `<a href="#/lotes/${lid}">${esc(txt)}</a>` : esc(txt);
    box.innerHTML = `<div class="stack">${card('Trazabilidad del lote', `<div class="trace">
      <div class="tcol"><h3>Origen</h3>${t.madeBy ? `<div class="tnode">${ic('factory', 16)}<div><b>${esc(t.madeBy.name)}</b> · ${dt(t.madeBy.date)}<br><small>costo u. ${bs(t.madeBy.cost.unitCost)} Bs.</small></div></div>
          ${t.origin.map((o) => `<div class="tnode sub">${ic('milk', 16)}<div>${link(o.lotId, o.lot)}<br><small>${qty(o.qty)} L consumidos</small></div></div>`).join('')}`
        : `<div class="tnode">${ic(p.code === 'LC' ? 'milk' : 'package', 16)}<div>${p.code === 'LC' ? 'Recepción de leche cruda' : 'Carga inicial de inventario'}<br><small>${dt(l.mfgDate)}</small></div></div>`}</div>
      <div class="tarrow">${ic('arrowr', 20)}</div>
      <div class="tcol"><h3>Calidad</h3>${t.certificates.length ? t.certificates.map((c) => `<div class="tnode">${ic('flask', 16)}<div><a href="#/calidad/${c.id}">${esc(c.name)}</a> ${stateBadge(c.state)}<br><small>${dt(c.date)}</small></div></div>`).join('') : '<small class="muted">Sin certificados</small>'}
        ${t.usedIn.map((u) => `<div class="tnode">${ic('factory', 16)}<div>Usado en ${esc(u.production)} → ${link(u.lotId, lotName(u.lotId))}<br><small>${qty(u.qty)} L</small></div></div>`).join('')}
        ${t.scrap ? `<div class="tnode">${ic('trash', 16)}<div>Baja ${dt(t.scrap.date)} · ${bs(t.scrap.value)} Bs.<br><small>${esc(t.scrap.cause)}${t.scrap.reason ? ': ' + esc(t.scrap.reason) : ''}</small></div></div>` : ''}</div>
      <div class="tarrow">${ic('arrowr', 20)}</div>
      <div class="tcol"><h3>Clientes</h3>${t.deliveries.length ? t.deliveries.map((d) => `<div class="tnode">${ic('truck', 16)}<div><b>${esc(d.partner)}</b> · ${qty(d.qty)} ${p.uom}<br>
          <small><a href="#/entregas/${d.pickingId}">${esc(d.picking)}</a> ${stateBadge(d.state)} · <a href="#/pedidos/${d.orderId}">${esc(d.order)}</a>${d.receiver ? ' · recibió ' + esc(d.receiver) : ''}
          ${d.invoices.map((i) => ` · <a href="#/facturas/${i.id}">${esc(i.name)}</a>`).join('')}</small></div></div>`).join('') : '<small class="muted">Aún no se despachó a clientes</small>'}</div>
    </div>`)}</div>`;
    decorate(box);
  }).catch((e) => { const box = $('#trace'); if (box) box.innerHTML = `<div class="alert bad">${esc(e.message)}</div>`; });
});

// ---- Mermas y vencimientos
VIEWS.mermas = () => {
  const W = S.waste;
  const lotRow = (x, extra) => { const l = get('lots', x.lotId); const p = get('products', l.productId);
    return `<tr class="click" data-go="#/lotes/${l.id}"><td>${esc(l.name)}</td><td>${esc(p.name)}</td><td>${dt(l.expiryDate)}</td><td class="n">${qty(x.qty)} ${p.uom}</td>${extra}<td class="n">${bs(x.value)}</td></tr>`; };
  const k = (l, v, s, i, t) => `<div class="card kpi"><span class="kpi-ic t-${t}">${ic(i, 20)}</span><div><div class="l">${l}</div><div class="v">${bs(v)} <span class="u">Bs.</span></div><small>${s}</small></div></div>`;
  return `<div class="stack">
    <div class="grid g3">${k('En riesgo de vencer', W.totals.risk, `${W.risk.length} lotes sobre el ${S.settings.shelfLifeAlertPct} % de vida útil`, 'clock', W.risk.length ? 'warn' : 'ok')}
      ${k('Pendiente de baja', W.totals.toScrap, `${W.toScrap.length} lotes vencidos o rechazados`, 'alert', W.toScrap.length ? 'bad' : 'ok')}
      ${k('Merma registrada', W.totals.scrapped, `${W.scraps.length} bajas`, 'trash', 'info')}</div>
    ${card('Lotes pendientes de baja', table(['Lote', 'Producto', 'Vencimiento', '#Stock', 'Causa', '#Valor Bs.'], W.toScrap.map((x) => lotRow(x, `<td>${badge(x.cause, x.cause === 'Vencido' ? 'b-bad' : 'b-warn')}</td>`))), { flush: true })}
    ${card('Lotes en riesgo: priorizar su venta (FEFO)', table(['Lote', 'Producto', 'Vencimiento', '#Disponible', 'Vida útil', '#Valor Bs.'], W.risk.map((x) => lotRow(x, `<td>${lifeBar(x.pct)} · ${x.daysLeft} d</td>`))), { flush: true })}
    ${card('Historial de bajas', table(['Fecha', 'Lote', 'Producto', '#Cantidad', 'Causa', 'Motivo', 'Usuario', '#Valor Bs.'], W.scraps.map((s) => `<tr><td>${dt(s.date)}</td><td>${esc(lotName(s.lotId))}</td><td>${esc(prodName(s.productId))}</td>
      <td class="n">${qty(s.qty)}</td><td>${esc(s.cause)}</td><td>${esc(s.reason)}</td><td>${esc(s.user)}</td><td class="n">${bs(s.value)}</td></tr>`)), { flush: true, tools: CSV('mermas') })}
  </div>`;
};
afterRenderHook('lotes', () => { const f = $('#rcv'); if (f) f.onsubmit = (e) => { e.preventDefault(); act('POST', '/api/receipts', formData(f), (l) => `Lote ${l.name} creado en Cuarentena`); }; });

// ---- Producción
VIEWS.produccion = () => {
  const fin = S.products.filter((p) => p.bom);
  const rows = S.productions.map((m) => `<tr><td>${esc(m.name)}</td><td>${dt(m.date)}</td><td>${esc(prodName(m.productId))}</td><td class="n">${qty(m.qty)}</td><td>${esc(lotName(m.lotId))}</td>
    <td>${m.consumed.map((c) => `${esc(c.lot)}: ${qty(c.qty)} L`).join('<br>')}</td><td class="n">${bs(m.cost.materials)}</td><td class="n">${bs(m.cost.labor)}</td><td class="n">${bs(m.cost.extra)}</td><td class="n"><b>${bs(m.cost.total)}</b></td><td class="n">${bs(m.cost.unitCost)}</td></tr>`);
  return `<div class="stack">
    ${card('Lista de materiales y centro de trabajo', table(['Producto', 'Componente', '#Por unidad', '#Horas por unidad', '#Costo adicional u.', '#Costo promedio actual'],
      fin.map((p) => `<tr><td>${esc(p.name)}</td><td>${esc(prodName(p.bom.componentId))}</td><td class="n">${p.bom.qtyPerUnit} L</td><td class="n">${p.bom.hoursPerUnit} h</td><td class="n">${bs(p.bom.extraCostPerUnit)}</td><td class="n">${bs(p.avgCost)} Bs.</td></tr>`))
      + `<div class="bd"><small>Centro de trabajo: ${esc(S.settings.workcenter.name)} · ${bs(S.settings.workcenter.costPerHour)} Bs./h. Solo se consume leche cruda <b>Liberada</b> (RN-02); el lote producido nace en Cuarentena (RN-01).</small></div>`, { flush: true })}
    ${can('warehouse_mgr') ? card('Nueva orden de producción', `<form id="mo" class="form">
      <label>Producto<select name="productId">${fin.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label>
      <label>Cantidad (u)<input type="number" name="qty" min="1" value="200" required></label>
      <div class="fld" style="justify-content:end"><button class="pri">Producir</button></div></form>`) : '<div class="alert info">Solo el <b>Jefe de almacén</b> (o Administrador) registra producción.</div>'}
    ${card('Órdenes de producción y costo real (RN-08)', table(['Orden', 'Fecha', 'Producto', '#Cant.', 'Lote', 'Leche consumida', '#Materiales', '#Mano de obra', '#Indirectos', '#Total Bs.', '#Costo u.'], rows), { flush: true })}
  </div>`;
};
afterRenderHook('produccion', () => { const f = $('#mo'); if (f) f.onsubmit = (e) => { e.preventDefault(); act('POST', '/api/productions', formData(f), (m) => `${m.name}: costo unitario ${bs(m.cost.unitCost)} Bs.`); }; });

// ---- Clientes
VIEWS.clientes = () => {
  const rows = S.partners.map((p) => {
    const c = p.credit;
    return `<tr><td><b>${esc(p.name)}</b><br><small>NIT ${esc(p.nit)} · ${esc(p.channel)}</small></td><td>${esc(routeName(p.routeId))}</td><td>${esc(p.salesperson)}</td>
      <td class="n">${bs(c.credit_limit)}</td><td class="n">${bs(c.receivable)}</td><td class="n">${bs(c.credit_available)}</td>
      <td class="n">${c.overdue_days > c.max_overdue_days ? badge(c.overdue_days + ' d', 'b-bad') : c.overdue_days ? badge(c.overdue_days + ' d', 'b-warn') : '0'} <small>/ ${c.max_overdue_days}</small></td>
      <td>${!c.credit_check ? badge('Sin control', 'b-mute') : c.blocked ? badge('Bloqueado', 'b-bad') : badge('Habilitado', 'b-ok')}</td>
      <td>${can('sales_mgr') ? `<button data-edit="${p.id}">Editar</button>` : ''}</td></tr>`;
  });
  return `<div class="stack">
    <div class="alert info">El saldo, el crédito disponible y los días de mora se calculan en línea desde las facturas abiertas. La política se aplica en el servidor, también para VentaSmart (RN-05).</div>
    ${card('Clientes y situación de crédito', table(['Cliente', 'Ruta', 'Vendedor', '#Límite Bs.', '#Saldo Bs.', '#Disponible Bs.', '#Mora', 'Crédito', ''], rows),
      { flush: true, tools: SEARCH + CSV('clientes') + (can('sales_mgr') ? '<button class="pri" data-a="newp">Nuevo cliente</button>' : '') })}
  </div>`;
};
afterRenderHook('clientes', () => {
  const b = $('[data-a=newp]'); if (!b) return;
  b.onclick = () => modal('Nuevo cliente', `<form id="np" class="form">
    <label style="grid-column:1/-1">Razón social<input name="name" required></label><label>NIT<input name="nit" inputmode="numeric" required></label>
    <label>Canal<select name="channel">${['Supermercado', 'HORECA', 'Mayorista', 'Tienda de barrio', 'Institucional'].map((c) => `<option>${c}</option>`).join('')}</select></label>
    <label>Ruta<select name="routeId">${S.routes.map((r) => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select></label>
    <label>Vendedor<input name="salesperson" value="Carlos Rojas"></label><label>Límite de crédito (Bs.)<input type="number" name="creditLimit" value="5000"></label>
    <label>Plazo de pago (días)<input type="number" name="paymentTermDays" value="30"></label><label style="grid-column:1/-1">Correo<input type="email" name="email"></label></form>`,
    async () => (await act('POST', '/api/partners', formData($('#np')), (p) => `Cliente ${p.name} creado`)) ? true : false, 'Crear cliente');
});
afterRenderHook('clientes', () => document.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => {
  const p = get('partners', b.dataset.edit);
  modal(`Política de crédito · ${esc(p.name)}`, `<form id="pf" class="form">
    <label>Límite de crédito (Bs.)<input type="number" name="creditLimit" value="${p.creditLimit}"></label>
    <label>Mora máxima (días; vacío = Ajustes)<input type="number" name="maxOverdueDays" value="${p.maxOverdueDays ?? ''}"></label>
    <label>Plazo de pago (días)<input type="number" name="paymentTermDays" value="${p.paymentTermDays}"></label>
    <label>Ruta<select name="routeId">${S.routes.map((r) => `<option value="${r.id}" ${r.id === p.routeId ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
    <label class="chk"><input type="checkbox" name="creditCheck" ${p.creditCheck ? 'checked' : ''}> Controlar crédito</label></form>`,
  async () => { const d = formData($('#pf')); d.creditCheck = !!d.creditCheck; await act('PUT', `/api/partners/${p.id}`, d, 'Cliente actualizado'); });
}));

// ---- Pedidos
VIEWS.pedidos = (id) => {
  if (id === 'nuevo') return orderForm();
  if (id) return orderDetail(get('orders', id));
  const rows = S.orders.map((o) => `<tr class="click" data-go="#/pedidos/${o.id}"><td>${esc(o.name)}</td><td>${dt(o.date)}</td><td>${esc(partnerName(o.partnerId))}</td><td class="n">${bs(o.total)}</td>
    <td>${stateBadge(o.state)} ${o.state === 'draft' && o.creditCheck && !o.creditCheck.ok ? badge('Bloqueo de crédito', 'b-bad') : ''} ${o.creditOverride ? badge('Excepción autorizada', 'b-warn') : ''}</td></tr>`);
  return card('Pedidos de venta', table(['Pedido', 'Fecha', 'Cliente', '#Total Bs.', 'Estado'], rows), { flush: true, tools: SEARCH + CSV('pedidos') + (can('salesman', 'sales_mgr') ? '<a class="btn pri" href="#/pedidos/nuevo">Nuevo pedido</a>' : '') });
};

function orderForm(o) {
  const sell = S.products.filter((p) => p.sellable);
  const lines = o ? o.lines : [{ productId: sell[0].id, qty: 10, price: sell[0].price }];
  return `<div class="stack"><a href="#/pedidos">← Pedidos</a>
  ${card(o ? `Editar ${esc(o.name)}` : 'Nuevo pedido', `<form id="of">
    <div class="form"><label>Cliente<select name="partnerId" id="ofPartner">${S.partners.map((p) => `<option value="${p.id}" ${o && o.partnerId === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label></div>
    <div id="ofCredit" style="margin-top:12px"></div>
    <table style="margin-top:8px"><thead><tr><th>Producto</th><th class="n">Cantidad</th><th class="n">Precio Bs.</th><th class="n">Disponible liberado</th><th></th></tr></thead>
    <tbody id="ofLines">${lines.map((l) => lineRow(l)).join('')}</tbody></table>
    <div class="actions" style="margin-top:12px"><button type="button" id="addLine">Agregar línea</button><span style="flex:1"></span><b id="ofTotal"></b><button class="pri">Guardar borrador</button></div>
  </form>`)}</div>`;
}
function lineRow(l) {
  const sell = S.products.filter((p) => p.sellable);
  return `<tr><td><select name="productId">${sell.map((p) => `<option value="${p.id}" data-price="${p.price}" ${p.id === l.productId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></td>
    <td class="n"><input type="number" name="qty" min="0" value="${l.qty}" style="width:90px"></td><td class="n"><input type="number" step="any" name="price" value="${l.price}" style="width:90px"></td>
    <td class="n avail"></td><td><button type="button" class="dng rm">✕</button></td></tr>`;
}
afterRenderHook('pedidos', () => {
  const f = $('#of'); if (!f) return;
  const readLines = () => [...$('#ofLines').rows].map((tr) => ({ productId: Number(tr.querySelector('[name=productId]').value), qty: Number(tr.querySelector('[name=qty]').value), price: Number(tr.querySelector('[name=price]').value) }));
  const upd = async () => {
    const lines = readLines(); const total = lines.reduce((s, l) => s + l.qty * l.price, 0);
    $('#ofTotal').textContent = `Total: ${bs(total)} Bs.`;
    [...$('#ofLines').rows].forEach((tr, i) => { tr.querySelector('.avail').textContent = qty(get('products', lines[i].productId).availability.released) + ' u'; });
    const pid = $('#ofPartner').value;
    try {
      const [st, chk] = await Promise.all([api('GET', `/api/partners/${pid}/credit-status`), api('POST', `/api/partners/${pid}/check-credit`, { amount: total })]);
      $('#ofCredit').innerHTML = `<div class="alert ${chk.ok ? 'ok' : 'bad'}">Límite ${bs(st.credit_limit)} Bs. · saldo ${bs(st.receivable)} Bs. · disponible ${bs(st.credit_available)} Bs. · mora ${st.overdue_days} días (máx. ${st.max_overdue_days}).
        ${chk.ok ? ' <b>Pedido dentro de la política.</b>' : `<br><b>Se bloqueará al confirmar:</b> ${esc(chk.reason)}`}</div>`;
    } catch (e) { $('#ofCredit').innerHTML = ''; }
  };
  f.addEventListener('input', upd); f.addEventListener('change', (e) => {
    if (e.target.name === 'productId') e.target.closest('tr').querySelector('[name=price]').value = e.target.selectedOptions[0].dataset.price;
    upd();
  });
  $('#addLine').onclick = () => { $('#ofLines').insertAdjacentHTML('beforeend', lineRow({ productId: S.products.find((p) => p.sellable).id, qty: 10, price: 15 })); upd(); };
  $('#ofLines').onclick = (e) => { if (e.target.classList.contains('rm')) { e.target.closest('tr').remove(); upd(); } };
  f.onsubmit = async (e) => {
    e.preventDefault(); const { id } = route();
    const body = { partnerId: $('#ofPartner').value, lines: readLines() };
    const r = await api(id === 'nuevo' ? 'POST' : 'PUT', id === 'nuevo' ? '/api/orders' : `/api/orders/${id}`, body).catch((err) => { toast(err.message, true); return null; });
    if (!r) return;
    toast('Pedido guardado'); ui.editOrder = null;
    S = await api('GET', '/api/state');
    if (location.hash === '#/pedidos/' + r.id) render(); else location.hash = '#/pedidos/' + r.id;
  };
  upd();
});

function orderDetail(o) {
  if (!o) return '<div class="empty">Pedido no encontrado.</div>';
  if (ui.editOrder === o.id && o.state === 'draft') return orderForm(o);
  const c = get('partners', o.partnerId).credit;
  const pks = o.pickingIds.map((i) => get('pickings', i));
  const invs = o.invoiceIds.map((i) => get('invoices', i));
  const chk = o.creditCheck;
  const tools = [];
  if (o.state === 'draft' && can('salesman', 'sales_mgr')) tools.push('<button data-a="edit">Editar</button>', '<button class="pri" data-a="confirm">Confirmar pedido</button>');
  if (o.state === 'draft' && chk && !chk.ok && !o.creditOverride && can('sales_mgr')) tools.push('<button data-a="override">Autorizar excepción de crédito</button>');
  if (o.state === 'sale' && can('accountant')) tools.push('<button class="pri" data-a="invoice">Crear factura</button>');
  if (['draft', 'sale'].includes(o.state) && !o.invoiceIds.length && can('salesman', 'sales_mgr')) tools.push('<button class="dng" data-a="cancel">Cancelar</button>');
  return `<div class="stack"><a href="#/pedidos">← Pedidos</a>
    ${o.state === 'draft' && chk && !chk.ok && !o.creditOverride ? `<div class="alert bad"><b>Pedido bloqueado por política de crédito.</b> ${esc(chk.reason)}<br><small>Un Jefe de ventas puede autorizar una excepción justificada.</small></div>` : ''}
    ${o.creditOverride ? `<div class="alert warn"><b>Excepción de crédito autorizada</b> por ${esc(o.creditOverride.user)} el ${dtt(o.creditOverride.date)}.<br>Bloqueo original: ${esc(o.creditOverride.blockedReason || '—')}<br>Motivo: ${esc(o.creditOverride.reason)}</div>` : ''}
    ${card(`${esc(o.name)} · ${esc(partnerName(o.partnerId))}`, `
      <dl class="kv"><dt>Estado</dt><dd>${stateBadge(o.state)}</dd><dt>Fecha</dt><dd>${dt(o.date)}</dd><dt>Ruta</dt><dd>${esc(routeName(get('partners', o.partnerId).routeId))}</dd>
      <dt>Crédito del cliente</dt><dd>límite ${bs(c.credit_limit)} · saldo ${bs(c.receivable)} · disponible ${bs(c.credit_available)} · mora ${c.overdue_days} d</dd></dl>`, { tools: tools.join('') })}
    ${card('Líneas', table(['Producto', '#Cantidad', '#Precio', '#Subtotal Bs.'], o.lines.map((l) => `<tr><td>${esc(prodName(l.productId))}</td><td class="n">${qty(l.qty)}</td><td class="n">${bs(l.price)}</td><td class="n">${bs(l.qty * l.price)}</td></tr>`),
      `<tfoot><tr><td colspan="3">Total (IVA incluido)</td><td class="n">${bs(o.total)}</td></tr></tfoot>`), { flush: true })}
    ${pks.length ? card('Entregas y reserva FEFO', table(['Entrega', 'Estado', 'Producto · lote · cantidad', 'POD'], pks.map((p) => `<tr class="click" data-go="#/entregas/${p.id}"><td>${esc(p.name)}</td><td>${stateBadge(p.state)}</td>
      <td>${p.lines.map((l) => `${esc(prodName(l.productId))} · <b>${esc(lotName(l.lotId))}</b> (vence ${dt(get('lots', l.lotId).expiryDate)}) · ${qty(l.qty)}`).join('<br>')}</td><td>${p.pod?.signature ? badge('Firmado', 'b-ok') : badge('Falta', 'b-warn')}</td></tr>`)), { flush: true }) : ''}
    ${invs.length ? card('Facturas', table(['Factura', 'Estado', '#Total'], invs.map((i) => `<tr class="click" data-go="#/facturas/${i.id}"><td>${esc(i.name)}</td><td>${stateBadge(i.state)}</td><td class="n">${bs(i.total)}</td></tr>`)), { flush: true }) : ''}
  </div>`;
}
afterRenderHook('pedidos', () => {
  const { id } = route(); if (!id || id === 'nuevo') return;
  const on = (a, f) => { const b = $(`[data-a=${a}]`); if (b) b.onclick = f; };
  on('edit', () => { ui.editOrder = Number(id); render(); });
  on('confirm', () => act('POST', `/api/orders/${id}/confirm`, null, 'Pedido confirmado; stock reservado por FEFO'));
  on('override', () => promptModal('Autorizar excepción de crédito', 'Justificación (obligatoria)', (reason) => act('POST', `/api/orders/${id}/override`, { reason }, 'Excepción registrada; ya puede confirmar'),
    '', `<div class="alert bad"><b>Motivo del bloqueo:</b> ${esc(get('orders', id).creditCheck?.reason)}</div>`));
  on('invoice', async () => { const r = await act('POST', `/api/orders/${id}/invoice`, null, 'Factura en borrador creada'); if (r) location.hash = '#/facturas/' + r.id; });
  on('cancel', () => confirmModal('¿Cancelar el pedido? Se liberan las reservas.', () => act('POST', `/api/orders/${id}/cancel`, null, 'Pedido cancelado')));
});
window.addEventListener('hashchange', () => { ui.editOrder = null; });

// ---- Entregas
VIEWS.entregas = (id) => {
  if (id) return pickingDetail(get('pickings', id));
  const rows = S.pickings.map((p) => `<tr class="click" data-go="#/entregas/${p.id}"><td>${esc(p.name)}</td><td>${esc(get('orders', p.orderId).name)}</td><td>${esc(partnerName(p.partnerId))}</td><td>${esc(routeName(p.routeId))}</td>
    <td>${p.planId ? esc(get('plans', p.planId).name) : '—'}</td><td>${stateBadge(p.state)}</td><td>${p.pod?.signature ? badge('Firmado', 'b-ok') : badge('Falta', 'b-warn')}</td></tr>`);
  return card('Entregas a clientes', table(['Entrega', 'Pedido', 'Cliente', 'Ruta', 'Plan', 'Estado', 'POD'], rows), { flush: true, tools: SEARCH });
};
function pickingDetail(p) {
  if (!p) return '<div class="empty">Entrega no encontrada.</div>';
  const edit = p.state === 'assigned' && can('warehouse', 'warehouse_mgr');
  const tab = ui.tab.pk || 'pod';
  return `<div class="stack"><a href="#/entregas">← Entregas</a>
    ${card(`${esc(p.name)} · ${esc(partnerName(p.partnerId))}`, `<dl class="kv"><dt>Pedido</dt><dd><a href="#/pedidos/${p.orderId}">${esc(get('orders', p.orderId).name)}</a></dd><dt>Ruta</dt><dd>${esc(routeName(p.routeId))}</dd>
      <dt>Plan de despacho</dt><dd>${p.planId ? esc(get('plans', p.planId).name) : '—'}</dd><dt>Estado</dt><dd>${stateBadge(p.state)}${p.doneAt ? ' · ' + dtt(p.doneAt) : ''}</dd></dl>`,
      { tools: edit ? '<button class="pri" data-a="validate">Validar entrega</button>' : '' })}
    <section class="card"><div class="tabs"><button data-tab="pod" class="${tab === 'pod' ? 'on' : ''}">Entrega (POD)</button><button data-tab="lines" class="${tab === 'lines' ? 'on' : ''}">Operaciones detalladas</button></div>
    <div class="bd">${tab === 'lines' ? table(['Producto', 'Lote', 'Vence', '#Cantidad'], p.lines.map((l) => `<tr><td>${esc(prodName(l.productId))}</td><td>${esc(lotName(l.lotId))}</td><td>${dt(get('lots', l.lotId).expiryDate)}</td><td class="n">${qty(l.qty)}</td></tr>`))
      : edit ? `<form id="podf" class="stack"><div class="form"><label>Recibido por<input name="receiver" value="${esc(p.pod?.receiver || '')}" placeholder="Nombre de quien recibe"></label></div>
          <div class="fld">Firma del cliente (trace en pantalla)<canvas class="sig" id="sig" width="920" height="340"></canvas></div>
          ${p.pod?.signature ? `<div class="fld">Firma guardada<img class="sig-img" src="${p.pod.signature}" alt="Firma guardada"></div>` : ''}
          <div class="actions"><button type="button" id="sigClear">Limpiar firma</button><button class="pri">Guardar comprobante</button></div></form>`
      : p.pod ? `<dl class="kv"><dt>Recibido por</dt><dd>${esc(p.pod.receiver)}</dd><dt>Fecha y hora</dt><dd>${dtt(p.pod.at)}</dd><dt>Firma</dt><dd>${p.pod.signature ? `<img class="sig-img" src="${p.pod.signature}" alt="Firma">` : '—'}</dd></dl>`
      : '<div class="empty">Sin comprobante de entrega.</div>'}</div></section></div>`;
}
afterRenderHook('entregas', () => {
  const { id } = route(); if (!id) return;
  document.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { ui.tab.pk = b.dataset.tab; render(); });
  const v = $('[data-a=validate]'); if (v) v.onclick = () => act('POST', `/api/pickings/${id}/validate`, null, 'Entrega validada con POD');
  const cv = $('#sig'); if (!cv) return;
  const ctx = cv.getContext('2d'); ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.strokeStyle = '#1b2a6b';
  let drawing = false, dirty = false;
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * (cv.width / r.width), (e.clientY - r.top) * (cv.height / r.height)]; };
  cv.onpointerdown = (e) => { drawing = true; dirty = true; cv.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(...pos(e)); };
  cv.onpointermove = (e) => { if (drawing) { ctx.lineTo(...pos(e)); ctx.stroke(); } };
  cv.onpointerup = () => { drawing = false; };
  $('#sigClear').onclick = () => { ctx.clearRect(0, 0, cv.width, cv.height); dirty = false; };
  $('#podf').onsubmit = (e) => {
    e.preventDefault(); const pk = get('pickings', id);
    const signature = dirty ? cv.toDataURL('image/png') : (pk.pod?.signature || '');
    act('POST', `/api/pickings/${id}/pod`, { receiver: e.target.receiver.value, signature }, 'Comprobante guardado');
  };
});

// ---- Planes de despacho
VIEWS.planes = (id) => {
  if (id) return planDetail(get('plans', id));
  const rows = S.plans.map((p) => `<tr class="click" data-go="#/planes/${p.id}"><td>${esc(p.name)}</td><td>${esc(routeName(p.routeId))}</td><td>${dt(p.date)}</td><td class="n">${p.pickingIds.length}</td><td>${stateBadge(p.state)}</td></tr>`);
  return `<div class="stack">
    ${can('warehouse', 'warehouse_mgr') ? card('Nuevo plan de despacho', `<form id="npl" class="form"><label>Ruta<select name="routeId">${S.routes.map((r) => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select></label>
      <label>Fecha<input type="date" name="date" value="${S.today}"></label><div class="fld" style="justify-content:end"><button class="pri">Crear plan</button></div></form>`) : ''}
    ${card('Planes de despacho', table(['Plan', 'Ruta', 'Fecha', '#Órdenes', 'Estado'], rows), { flush: true })}
    ${card('Rutas de reparto', table(['Ruta', 'Transportista', 'Vehículo', '#Clientes'], S.routes.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.driver)}</td><td>${esc(r.vehicle)}</td><td class="n">${S.partners.filter((p) => p.routeId === r.id).length}</td></tr>`))
      + (can('warehouse_mgr') ? `<form id="nrt" class="form bd-pad"><label>Nueva ruta<input name="name" placeholder="Ej.: Sacaba" required></label><label>Transportista<input name="driver"></label>
        <label>Vehículo<input name="vehicle" placeholder="Placa"></label><div class="fld" style="justify-content:end"><button>Agregar ruta</button></div></form>` : ''), { flush: true })}
  </div>`;
};
function planDetail(p) {
  if (!p) return '<div class="empty">Plan no encontrado.</div>';
  const ed = can('warehouse', 'warehouse_mgr') && p.state !== 'delivered';
  const pks = p.pickingIds.map((i) => get('pickings', i));
  return `<div class="stack"><a href="#/planes">← Planes</a>
    ${card(`${esc(p.name)} · ${esc(routeName(p.routeId))} · ${dt(p.date)}`, `<dl class="kv"><dt>Estado</dt><dd>${stateBadge(p.state)}</dd><dt>Transportista</dt><dd>${esc(get('routes', p.routeId).driver)} · ${esc(get('routes', p.routeId).vehicle)}</dd></dl>`,
      { tools: (p.loadList.length ? '<button data-a="print">Imprimir hoja de carga</button>' : '') + (ed ? '<button data-a="load">Cargar órdenes</button><button data-a="consolidate">Consolidar carga</button><button class="pri" data-a="deliver">Marcar entregado</button>' : '') })}
    ${card('Órdenes del plan', table(['Entrega', 'Pedido', 'Cliente', 'Estado', 'POD'], pks.map((k) => `<tr class="click" data-go="#/entregas/${k.id}"><td>${esc(k.name)}</td><td>${esc(get('orders', k.orderId).name)}</td><td>${esc(partnerName(k.partnerId))}</td><td>${stateBadge(k.state)}</td><td>${k.pod?.signature ? badge('Firmado', 'b-ok') : badge('Falta', 'b-warn')}</td></tr>`)), { flush: true })}
    ${card('Lista de preparación de carga', p.loadList.length ? table(['Producto', 'Lote', 'Vence', '#Cantidad', 'Detalle por pedido'], p.loadList.map((l) => `<tr><td>${esc(prodName(l.productId))}</td><td><b>${esc(lotName(l.lotId))}</b></td><td>${dt(get('lots', l.lotId).expiryDate)}</td><td class="n">${qty(l.qty)}</td><td>${esc(l.orders.join(' · '))}</td></tr>`)) : '<div class="empty">Pulse «Consolidar carga» para generar la lista por producto y lote.</div>', { flush: true })}
  </div>`;
}
afterRenderHook('planes', () => {
  const f = $('#npl'); if (f) f.onsubmit = async (e) => { e.preventDefault(); const r = await act('POST', '/api/plans', formData(f), 'Plan creado'); if (r) location.hash = '#/planes/' + r.id; };
  const nr = $('#nrt'); if (nr) nr.onsubmit = (e) => { e.preventDefault(); act('POST', '/api/routes', formData(nr), (r) => `Ruta ${r.name} creada`); };
  const { id } = route(); if (!id) return;
  const on = (a, url, msg) => { const b = $(`[data-a=${a}]`); if (b) b.onclick = () => act('POST', `/api/plans/${id}/${url}`, null, msg); };
  on('load', 'load', 'Órdenes de la ruta cargadas'); on('consolidate', 'consolidate', 'Carga consolidada'); on('deliver', 'deliver', 'Plan entregado');
  const pr = $('[data-a=print]'); if (pr) pr.onclick = () => {
    const p = get('plans', id); const r = get('routes', p.routeId);
    printDoc(`Hoja de carga ${p.name}`, `${companyHd('HOJA DE CARGA', `${esc(p.name)} · ${dt(p.date)}`)}
      <table class="kv"><tr><td class="muted">Ruta</td><td><b>${esc(r.name)}</b></td></tr><tr><td class="muted">Transportista</td><td>${esc(r.driver)}</td></tr><tr><td class="muted">Vehículo</td><td>${esc(r.vehicle)}</td></tr></table>
      <h2>Lista de preparación (por producto y lote, FEFO)</h2><table><thead><tr><th>Producto</th><th>Lote</th><th>Vence</th><th class="n">Cantidad</th><th>Pedidos</th><th>✓</th></tr></thead>
      <tbody>${p.loadList.map((l) => `<tr><td>${esc(prodName(l.productId))}</td><td><b>${esc(lotName(l.lotId))}</b></td><td>${dt(get('lots', l.lotId).expiryDate)}</td><td class="n">${qty(l.qty)}</td><td>${esc(l.orders.join(' · '))}</td><td>☐</td></tr>`).join('')}</tbody></table>
      <h2>Entregas</h2><table><thead><tr><th>Entrega</th><th>Cliente</th><th>Recibido por</th><th>Firma</th></tr></thead>
      <tbody>${p.pickingIds.map((i) => get('pickings', i)).map((k) => `<tr><td>${esc(k.name)}</td><td>${esc(partnerName(k.partnerId))}</td><td style="height:36px"></td><td></td></tr>`).join('')}</tbody></table>
      <p class="muted" style="margin-top:28px">Despachado por: ____________________ &nbsp;&nbsp; Transportista: ____________________</p>`);
  };
});

// ---- Facturas
VIEWS.facturas = (id) => {
  if (id) return invoiceDetail(get('invoices', id));
  const rows = S.invoices.map((i) => `<tr class="click" data-go="#/facturas/${i.id}"><td>${esc(i.name)}</td><td>${esc(partnerName(i.partnerId))}</td><td>${dt(i.date)}</td><td>${dt(i.dueDate)}</td>
    <td class="n">${bs(i.total)}</td><td class="n">${bs(i.residual)}</td><td>${stateBadge(i.state)}</td><td>${sinBadge(i.sin.state)}</td></tr>`);
  return card('Facturas de cliente', table(['Número', 'Cliente', 'Fecha', 'Vencimiento', '#Total Bs.', '#Saldo Bs.', 'Estado', 'Fact. electrónica'], rows), { flush: true, tools: SEARCH + CSV('facturas') });
};
function invoiceDetail(i) {
  if (!i) return '<div class="empty">Factura no encontrada.</div>';
  const acc = can('accountant'); const tab = ui.tab.inv || 'lines';
  const tools = [];
  if (i.state === 'posted') tools.push('<button data-a="print">Imprimir</button>');
  if (acc && i.state === 'draft') tools.push('<button class="pri" data-a="post">Publicar</button>');
  if (acc && i.state === 'posted' && i.residual > 0) tools.push('<button data-a="pay">Registrar cobro</button>');
  if (acc && i.state === 'posted' && i.sin.state !== 'accepted') tools.push(`<button data-a="sin">${i.sin.state === 'pending' ? 'Reintentar envío' : 'Enviar a facturación electrónica'}</button>`);
  const iva = i.total * 0.13;
  return `<div class="stack"><a href="#/facturas">← Facturas</a>
    ${i.entry?.note ? `<div class="alert warn">${esc(i.entry.note)} (RN-07)</div>` : ''}
    ${card(`${esc(i.name)} · ${esc(partnerName(i.partnerId))}`, `<dl class="kv"><dt>Estado</dt><dd>${stateBadge(i.state)}</dd><dt>Pedido</dt><dd>${i.orderId ? `<a href="#/pedidos/${i.orderId}">${esc(get('orders', i.orderId).name)}</a>` : '—'}</dd>
      <dt>Fecha</dt><dd>${dt(i.date)}</dd><dt>Vencimiento</dt><dd>${dt(i.dueDate)}</dd><dt>Total</dt><dd>${bs(i.total)} Bs.</dd><dt>Saldo</dt><dd>${bs(i.residual)} Bs.</dd></dl>`, { tools: tools.join('') })}
    <section class="card"><div class="tabs">${[['lines', 'Líneas'], ['entry', 'Asiento contable'], ['sin', 'Facturación electrónica (SIN)']].map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="bd${tab === 'sin' ? '' : ' flush'}">${tab === 'lines' ? table(['Descripción', '#Cantidad', '#Precio', '#Subtotal'], i.lines.map((l) => `<tr><td>${esc(l.description)}</td><td class="n">${qty(l.qty)}</td><td class="n">${bs(l.price)}</td><td class="n">${bs(l.qty * l.price)}</td></tr>`),
        `<tfoot><tr><td colspan="3">Total (incluye IVA 13 %: ${bs(iva)})</td><td class="n">${bs(i.total)}</td></tr></tfoot>`)
      : tab === 'entry' ? (i.entry ? table(['Cuenta', '#Debe', '#Haber'], i.entry.lines.map((l) => `<tr><td>${esc(l.account)}</td><td class="n">${l.debit ? bs(l.debit) : ''}</td><td class="n">${l.credit ? bs(l.credit) : ''}</td></tr>`),
        `<tfoot><tr><td>Totales</td><td class="n">${bs(i.entry.lines.reduce((s, l) => s + l.debit, 0))}</td><td class="n">${bs(i.entry.lines.reduce((s, l) => s + l.credit, 0))}</td></tr></tfoot>`) : '<div class="empty">El asiento se genera al publicar.</div>')
      : `<dl class="kv"><dt>Estado</dt><dd>${sinBadge(i.sin.state)}</dd><dt>CUF</dt><dd><code>${esc(i.sin.cuf || '—')}</code></dd><dt>Mensaje</dt><dd>${esc(i.sin.message || '—')}</dd>${i.sin.at ? `<dt>Último envío</dt><dd>${dtt(i.sin.at)}</dd>` : ''}
        <dt>Pasarela</dt><dd>${S.settings.sinGatewayUrl ? `<code>${esc(S.settings.sinGatewayUrl)}</code>` : 'No configurada (Ajustes ▸ NutriERP)'}</dd></dl>
        <p class="muted" style="margin-top:12px">El adaptador arma el documento JSON y lo envía a la pasarela; no calcula el CUF ni firma ante el SIN. <a href="/api/invoices/${i.id}/sin-document" target="_blank">Ver documento JSON</a></p>`}</div></section></div>`;
}
afterRenderHook('facturas', () => {
  const { id } = route(); if (!id) return;
  document.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { ui.tab.inv = b.dataset.tab; render(); });
  const on = (a, f) => { const b = $(`[data-a=${a}]`); if (b) b.onclick = f; };
  on('post', () => act('POST', `/api/invoices/${id}/post`, null, 'Factura publicada; asiento generado'));
  on('print', () => {
    const i = get('invoices', id); const p = get('partners', i.partnerId); const iva = i.total * 0.13;
    printDoc(`Factura ${i.name}`, `${companyHd('FACTURA', `${esc(i.name)}<br>Fecha ${dt(i.date)}`)}
      <table class="kv"><tr><td class="muted">Señor(es)</td><td><b>${esc(p.name)}</b></td></tr><tr><td class="muted">NIT/CI</td><td>${esc(p.nit)}</td></tr>
      <tr><td class="muted">Vencimiento</td><td>${dt(i.dueDate)}</td></tr>${i.orderId ? `<tr><td class="muted">Pedido</td><td>${esc(get('orders', i.orderId).name)}</td></tr>` : ''}</table>
      <h2>Detalle</h2><table><thead><tr><th>Descripción</th><th class="n">Cantidad</th><th class="n">Precio u.</th><th class="n">Subtotal Bs.</th></tr></thead>
      <tbody>${i.lines.map((l) => `<tr><td>${esc(l.description)}</td><td class="n">${qty(l.qty)}</td><td class="n">${bs(l.price)}</td><td class="n">${bs(l.qty * l.price)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="3">TOTAL Bs.</td><td class="n">${bs(i.total)}</td></tr><tr><td colspan="3" class="muted">Importe base para crédito fiscal (IVA 13 %: ${bs(iva)})</td><td class="n">${bs(i.total)}</td></tr></tfoot></table>
      <h2>Facturación electrónica</h2><div class="box">Estado: <b>${({ none: 'Sin enviar', pending: 'Pendiente', accepted: 'Aceptada', rejected: 'Rechazada' })[i.sin.state]}</b>${i.sin.cuf ? `<br>CUF: <code>${esc(i.sin.cuf)}</code>` : ''}</div>
      <p class="muted" style="margin-top:24px">Documento generado por NutriERP. Sin validez fiscal si no cuenta con CUF emitido por una pasarela autorizada.</p>`);
  });
  on('sin', () => act('POST', `/api/invoices/${id}/sin`, null, (r) => `Facturación electrónica: ${({ accepted: 'ACEPTADA', rejected: 'RECHAZADA', pending: 'pendiente de respuesta' })[r.sin.state]}`));
  on('pay', () => promptModal('Registrar cobro', 'Monto (Bs.)', (amount) => act('POST', `/api/invoices/${id}/pay`, { amount }, 'Cobro registrado'), String(get('invoices', id).residual), '', 'number'));
});

// ---- Cobranza
VIEWS.cobranza = () => {
  const tot = (k) => S.aging.reduce((s, r) => s + r[k], 0);
  const cols = [['current', 'Vigente'], ['d30', '1–30'], ['d60', '31–60'], ['d90', '61–90'], ['over90', '+90']];
  const rows = S.aging.map((r) => `<tr><td><b>${esc(r.partner)}</b><br><small>${r.invoices.map((i) => `${esc(i.name)} (${i.days} d)`).join(' · ')}</small></td><td>${esc(r.salesperson)}</td>${cols.map(([k]) => `<td class="n">${r[k] ? bs(r[k]) : ''}</td>`).join('')}<td class="n"><b>${bs(r.total)}</b></td></tr>`);
  return `<div class="stack">
    ${card('Antigüedad de saldos', table(['Cliente', 'Vendedor', ...cols.map((c) => '#' + c[1]), '#Total Bs.'], rows, `<tfoot><tr><td colspan="2">Total cartera</td>${cols.map(([k]) => `<td class="n">${bs(tot(k))}</td>`).join('')}<td class="n">${bs(tot('total'))}</td></tr></tfoot>`), { flush: true, tools: CSV('antiguedad_saldos') })}
    ${card('Correos de recordatorio en cola', table(['Fecha', 'Para', 'Asunto', 'Mensaje'], S.mailQueue.slice(0, 20).map((m) => `<tr><td>${dt(m.date)}</td><td>${esc(m.to)}</td><td>${esc(m.subject)}</td><td>${esc(m.body)}</td></tr>`)), { flush: true })}
  </div>`;
};

// ---- Actividades
// ---- Integración con NutriSCM (módulo puente)
VIEWS.integracion = () => {
  const B = S.bridge;
  const st = (x) => ({ draft: badge('Borrador', 'b-warn'), done: badge('Confirmado', 'b-ok'), confirmed: badge('Confirmado', 'b-ok'), rejected: badge('Rechazado', 'b-mute') }[x] || badge(x, 'b-mute'));
  const btns = (kind, d, roles) => d.state === 'draft' && can(...roles) ? `<button class="pri" data-scm="${kind}/${d.id}/confirm">Confirmar</button> <button data-scm="${kind}/${d.id}/reject">Rechazar</button>` : '';
  return `<div class="stack">
    <div class="alert info">NutriSCM no escribe stock ni lotes: solo propone borradores. Cada borrador se confirma aquí y pasa por las reglas de NutriERP (RN-01, RN-02, RN-08).</div>
    ${card('Recepciones de leche propuestas por el acopio', table(['N.º', 'Recolección', 'Productor', '#Litros', '#Temp. °C', 'Estado', 'Lote', ''], B.receiptDrafts.map((d) => `<tr><td>${d.id}</td><td>${esc(d.collectionRef)}</td><td>${esc(d.supplier)}</td><td class="n">${qty(d.liters)}</td><td class="n">${d.tempC ?? '—'}${d.observed ? ' ' + badge('Observada', 'b-bad') : ''}</td><td>${st(d.state)}</td><td>${d.lotId ? `<a href="#/lotes/${d.lotId}">${esc(lotName(d.lotId))}</a>` : '—'}</td><td>${btns('receipts', d, ['warehouse', 'warehouse_mgr'])}</td></tr>`)), { flush: true })}
    ${card('Órdenes de producción propuestas por la planificación', table(['N.º', 'Plan', 'Producto', '#Cantidad', 'Fecha', 'Estado', ''], B.productionDrafts.map((d) => `<tr><td>${d.id}</td><td>${esc(d.planRef)}</td><td>${esc(prodName(d.productId))}</td><td class="n">${qty(d.qty)}</td><td>${dt(d.date)}</td><td>${st(d.state)}</td><td>${btns('productions', d, ['warehouse_mgr'])}</td></tr>`)), { flush: true })}
    ${card('Compras de insumos propuestas (punto de reorden)', table(['N.º', 'Insumo', '#Cantidad', 'Motivo', 'Estado', ''], B.purchaseDrafts.map((d) => `<tr><td>${d.id}</td><td>${esc(d.item)}</td><td class="n">${qty(d.qty)} ${esc(d.uom)}</td><td>${esc(d.reason)}</td><td>${st(d.state)}</td><td>${btns('purchases', d, ['warehouse_mgr', 'accountant'])}</td></tr>`)), { flush: true })}
    ${card('Eventos enviados a NutriSCM', `<div class="bd-pad" style="border:0">Destino: <code>${esc(B.webhook)}</code> · último evento: ${B.lastEvent}</div>` + table(['Evento', 'Intentos', 'Estado', 'Error'], B.outbox.slice().reverse().map((o) => `<tr><td>#${o.seq}</td><td class="n">${o.attempts}</td><td>${o.status === 'sent' ? badge('Enviado', 'b-ok') : o.status === 'failed' ? badge('Fallido', 'b-bad') : badge('Pendiente', 'b-warn')}</td><td>${esc(o.error)}</td></tr>`)), { flush: true })}
  </div>`;
};
afterRenderHook('integracion', () => document.querySelectorAll('[data-scm]').forEach((b) => b.onclick = () => act('POST', `/api/scm/${b.dataset.scm}`, null, 'Borrador resuelto')));

VIEWS.actividades = () => card('Actividades', table(['Fecha', 'Para', 'Actividad', ''], S.activities.map((a) => `<tr><td>${dt(a.date)}</td><td>${esc(a.assignee)}</td><td>${a.done ? `<s class="muted">${esc(a.summary)}</s>` : esc(a.summary)}</td>
  <td>${a.done ? badge('Hecha', 'b-ok') : `<button data-done="${a.id}">Marcar hecha</button>`}</td></tr>`)), { flush: true, tools: can() ? '<button data-a="cron">Ejecutar acciones programadas</button>' : '' });
afterRenderHook('actividades', () => {
  document.querySelectorAll('[data-done]').forEach((b) => b.onclick = () => act('POST', `/api/activities/${b.dataset.done}/done`));
  const c = $('[data-a=cron]'); if (c) c.onclick = () => act('POST', '/api/cron', null, (r) => `Alertas de vida útil: ${r.shelfLife} · recordatorios de cobranza: ${r.reminders} · facturas reintentadas: ${r.sinRetried}`);
});

// ---- Ajustes
VIEWS.ajustes = () => {
  const s = S.settings; const r = s.ranges; const dis = can() ? '' : 'disabled';
  const n = (name, label, val, step = 'any') => `<label>${label}<input type="number" step="${step}" name="${name}" value="${val}" ${dis}></label>`;
  return `<div class="stack">
    ${can() ? '' : '<div class="alert info">Solo el <b>Administrador</b> modifica los ajustes.</div>'}
    <form id="setf" class="stack">
    ${card('Calidad (RN-01, RN-02, RN-04)', `<div class="form">${n('ranges.acidityMin', 'Acidez mínima (°D)', r.acidityMin)}${n('ranges.acidityMax', 'Acidez máxima (°D)', r.acidityMax)}${n('ranges.fatMin', 'Grasa mínima (%)', r.fatMin)}
      ${n('ranges.somaticMax', 'Células somáticas máx. (/mL)', r.somaticMax)}${n('ranges.tempMax', 'Temperatura máx. (°C)', r.tempMax)}${n('ranges.coliformsMax', 'Coliformes máx. (UFC/g)', r.coliformsMax)}
      ${n('ranges.moldsMax', 'Mohos y levaduras máx. (UFC/g)', r.moldsMax)}${n('shelfLifeAlertPct', 'Alerta de vida útil (%)', s.shelfLifeAlertPct)}</div>`)}
    ${card('Ventas y despacho (RN-05, RN-06)', `<div class="form">${n('maxOverdueDays', 'Mora máxima por defecto (días)', s.maxOverdueDays, 1)}
      <label class="chk"><input type="checkbox" name="podRequired" ${s.podRequired ? 'checked' : ''} ${dis}> POD obligatorio para validar entregas</label>
      <label class="chk"><input type="checkbox" name="invoiceRequiresPod" ${s.invoiceRequiresPod ? 'checked' : ''} ${dis}> Facturar solo con POD firmado</label></div>`)}
    ${card('Finanzas y producción (RN-07, RN-08)', `<div class="form"><label>Fecha de bloqueo de períodos<input type="date" name="lockDate" value="${s.lockDate}" ${dis}></label>
      ${n('reminderIntervalDays', 'Intervalo entre recordatorios (días)', s.reminderIntervalDays, 1)}${n('workcenter.costPerHour', 'Costo del centro de trabajo (Bs./h)', s.workcenter.costPerHour)}
      <label style="grid-column:1/-1">URL de la pasarela de facturación electrónica<input name="sinGatewayUrl" value="${esc(s.sinGatewayUrl)}" placeholder="vacío = sin pasarela" ${dis}></label></div>
      <small>Para probar con la pasarela simulada use <code>${location.origin}/sin-mock</code>. Una URL inexistente deja la factura en «Pendiente de respuesta».</small>`)}
    ${can() ? '<div class="actions"><button class="pri">Guardar ajustes</button></div>' : ''}
    </form>
    ${card('Integración VentaSmart (API)', `<p class="muted" style="margin-top:0">Equivalente a los métodos públicos del módulo. La confirmación aplica la política en el servidor.</p>
      <pre>GET  /api/partners/{id}/credit-status     → nutri_credit_status()
POST /api/partners/{id}/check-credit      {"amount": 2920}   → nutri_check_credit(monto)
POST /api/orders                          {"partnerId":1,"lines":[{"productId":2,"qty":120}]}
POST /api/orders/{id}/check-credit        → nutri_check_order_credit()
POST /api/orders/{id}/confirm             → action_confirm()
Cabecera: X-Role: integration</pre><p class="muted">Cliente de ejemplo: <code>node ventasmart_client.js</code></p>`)}
    ${can() ? card('Demostración', `<div class="actions"><button data-a="cron">Ejecutar acciones programadas</button><button class="dng" data-a="reset">Reiniciar datos de demostración</button></div>`) : ''}
  </div>`;
};
afterRenderHook('ajustes', () => {
  const f = $('#setf'); if (!f) return;
  f.onsubmit = (e) => {
    e.preventDefault(); const body = { ranges: {}, workcenter: {} };
    for (const el of f.querySelectorAll('input')) {
      const v = el.type === 'checkbox' ? el.checked : el.value;
      const [a, b] = el.name.split('.'); if (b) body[a][b] = v; else body[a] = v;
    }
    act('PUT', '/api/settings', body, 'Ajustes guardados');
  };
  const c = $('[data-a=cron]'); if (c) c.onclick = () => act('POST', '/api/cron', null, (r) => `Alertas de vida útil: ${r.shelfLife} · recordatorios: ${r.reminders} · facturas reintentadas: ${r.sinRetried}`);
  const r = $('[data-a=reset]'); if (r) r.onclick = () => confirmModal('Se borran todos los cambios y se cargan los datos de demostración. ¿Continuar?', () => act('POST', '/api/reset', null, 'Demo reiniciada'));
});

// ---------------- Utilidades UI ----------------
function afterRenderHook(viewName, fn) { const orig = VIEWS[viewName]; VIEWS[viewName] = (id) => { afterRender.push(fn); return orig(id); }; }

function modal(title, body, onOk, okLabel = 'Aceptar') {
  const m = $('#modal');
  m.innerHTML = `<div class="box" role="dialog" aria-modal="true"><div class="hd"><h2>${title}</h2><button data-x aria-label="Cerrar">✕</button></div><div class="bd">${body}</div>
    <div class="ft"><button data-x>Cancelar</button><button class="pri" data-ok>${okLabel}</button></div></div>`;
  m.hidden = false;
  decorate(m);
  const close = () => { m.hidden = true; m.innerHTML = ''; };
  m.querySelectorAll('[data-x]').forEach((b) => b.onclick = close);
  m.onclick = (e) => { if (e.target === m) close(); };
  m.querySelector('[data-ok]').onclick = async () => { const r = await onOk(); if (r !== false) close(); };
  setTimeout(() => m.querySelector('input,textarea,select')?.focus(), 30);
}
function promptModal(title, label, cb, def = '', extra = '', type = 'text') {
  modal(title, `${extra}<label class="fld">${label}${type === 'number' ? `<input type="number" step="any" id="pm" value="${esc(def)}">` : `<textarea id="pm" rows="3">${esc(def)}</textarea>`}</label>`,
    () => { const v = $('#pm').value.trim(); if (!v) { toast('El campo es obligatorio', true); return false; } return cb(v); });
}
function confirmModal(msg, cb) { modal('Confirmar', `<p style="margin:0">${esc(msg)}</p>`, cb); }

document.addEventListener('click', (e) => {
  const tr = e.target.closest('[data-go]');
  if (tr && !e.target.closest('button,a,input,select')) location.hash = tr.dataset.go;
});
$('#role').onchange = (e) => { role = e.target.value; localStorage.setItem('nutri.role', role); toast('Rol: ' + S.roles[role]); render(); };
$('#menuBtn').onclick = () => document.body.classList.toggle('nav-open');
window.addEventListener('hashchange', () => { render(); refresh().catch(() => {}); });
refresh().catch((e) => { $('#view').innerHTML = `<div class="alert bad">No se pudo conectar con el servidor: ${esc(e.message)}</div>`; });
