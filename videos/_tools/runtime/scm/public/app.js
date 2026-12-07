// NutriSCM — interfaz web de oficina (sin dependencias)
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const bs = (n) => Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qty = (n) => Number(n || 0).toLocaleString('es-BO', { maximumFractionDigits: 1 });
const dt = (d) => (d ? new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');
const hm = (d) => (d ? new Date(d).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' }) : '—');
let S = null, PREVIEW = null, TRACE = null;

async function api(method, url, body) {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && url !== '/api/login') { showLogin(); throw new Error(data.error || 'Sesión vencida'); }
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
  return data;
}
async function refresh() { S = await api('GET', '/api/state'); render(); }
async function act(method, url, body, msg) {
  try { const r = await api(method, url, body); if (msg) toast(typeof msg === 'function' ? msg(r) : msg); await refresh(); return r; }
  catch (e) { toast(e.message, true); return null; }
}
function toast(m, err) { const el = document.createElement('div'); el.className = 'toast' + (err ? ' err' : ''); el.innerHTML = ic(err ? 'alertc' : 'checkc', 18) + `<span>${esc(m)}</span>`; $('#toasts').append(el); setTimeout(() => el.remove(), err ? 7000 : 3500); }
const can = (a) => S?.me?.perms.includes(a);
const badge = (t, c) => `<span class="badge ${c}">${esc(t)}</span>`;
const card = (title, body, { tools = '', flush = false, icon = 'file' } = {}) => `<section class="card"><div class="hd"><h2><span class="chip">${ic(icon, 16)}</span><span>${title}</span></h2>${tools ? `<div class="actions">${tools}</div>` : ''}</div><div class="bd${flush ? ' flush' : ''}">${body}</div></section>`;
const table = (heads, rows, foot = '') => rows.length ? `<table><thead><tr>${heads.map((h) => `<th class="${h.startsWith('#') ? 'n' : ''}">${h.replace(/^#/, '')}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody>${foot}</table>` : `<div class="empty">${ic('inbox', 28, 'empty-ic')}Sin registros.</div>`;
const kpi = (l, v, s, i, t) => `<div class="card kpi"><span class="kpi-ic t-${t}">${ic(i, 20)}</span><div><div class="l">${l}</div><div class="v">${v}</div><small>${s}</small></div></div>`;
const erpTag = '<span class="badge b-bad" title="Dato de NutriERP">NutriERP</span>';
const QS = { quarantine: ['Cuarentena', 'b-warn'], released: ['Liberado', 'b-ok'], rejected: ['Rechazado', 'b-bad'] };
const COL = { scheduled: ['Programada', 'b-info'], received: ['Recibida', 'b-ok'], observed: ['Observada', 'b-bad'], sent: ['Enviada al ERP', 'b-warn'], in_erp: ['Lote creado', 'b-ok'], closed: ['Cerrada', 'b-mute'] };
const prodName = (id) => S.erpData.products.find((p) => p.id === Number(id))?.name || '—';
const lotName = (id) => S.erpData.lots.find((l) => l.id === Number(id))?.name || id;

// ---------- Inicio de sesión ----------
function showLogin() {
  $('#side').hidden = true; $('#main').hidden = true;
  $('#loginBox').innerHTML = `<div class="login"><form id="lf"><h1>NutriSCM</h1><p class="muted" style="margin:0">Gestión de la cadena de suministro de NutriAndes</p>
    <label>Usuario<input name="username" autocomplete="username" required></label><label>Contraseña<input name="password" type="password" autocomplete="current-password" required></label>
    <button class="pri">Ingresar</button><small class="muted">Demo: usuarios admin, gerencia, planificador, acopio, calidad, despacho. Contraseña en el README.</small></form></div>`;
  $('#lf').onsubmit = async (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    try { await api('POST', '/api/login', { username: f.get('username'), password: f.get('password') }); $('#loginBox').innerHTML = ''; boot(); }
    catch (err) { toast(err.message, true); }
  };
}

// ---------- Navegación ----------
const NAV = [['torre', 'Torre de control', 'dashboard'], ['acopio', 'Acopio y productores', 'milk'], ['planificacion', 'Planificación', 'chart'], ['inventario', 'Vida útil e insumos', 'package'], ['distribucion', 'Distribución y frío', 'truck'], ['trazabilidad', 'Trazabilidad y retiro', 'tree'], ['integracion', 'Integración NutriERP', 'plug'], ['auditoria', 'Bitácora', 'shield']];
const route = () => location.hash.replace(/^#\/?/, '').split('/')[0] || 'torre';
function render() {
  if (!S) return;
  const v = route();
  $('#nav').innerHTML = NAV.filter(([k]) => k !== 'auditoria' || can('audit.view')).map(([k, l, i]) => {
    const n = k === 'torre' ? S.alerts.filter((a) => a.level === 'bad').length : k === 'integracion' ? S.erp.pending + S.erp.rejected : 0;
    return `<a href="#/${k}" class="${v === k ? 'on' : ''}">${ic(i, 18)}<span class="lbl">${l}</span>${n ? `<span class="cnt">${n}</span>` : ''}</a>`;
  }).join('');
  const off = !!S.erp.error;
  $('#erpbar').innerHTML = `<span class="dot ${off ? 'off' : ''}"></span>NutriERP ${off ? 'sin conexión' : 'conectado'} · ${hm(S.erp.syncedAt)}`;
  $('#who').innerHTML = `${ic('user', 14)} ${esc(S.me.name)} · ${esc(S.me.roleName)}`;
  $('#erpfoot').innerHTML = `Integrado con NutriERP<br><span>${esc(S.erp.base)}</span>`;
  const view = VIEWS[v] || VIEWS.torre;
  $('#title').textContent = NAV.find((n) => n[0] === v)?.[1] || 'Torre de control';
  $('#view').innerHTML = (off ? `<div class="alert bad">${ic('alert', 18, 'alert-ic')}<div>NutriERP no responde (${esc(S.erp.error)}). Se muestran los últimos datos sincronizados; las escrituras quedan en cola y se reintentan.</div></div>` : '') + view();
  (HOOKS[v] || (() => {}))();
  document.body.classList.remove('nav-open');
}
const VIEWS = {}, HOOKS = {};

// ---------- Torre de control (M6) ----------
VIEWS.torre = () => {
  const k = S.kpis;
  const f = (v, u) => (v === null || v === undefined ? '—' : `${String(v).replace('.', ',')} ${u}`);
  const lvl = { bad: 'b-bad', warn: 'b-warn', info: 'b-info' };
  return `<div class="stack"><div class="grid g3">
    ${kpi('Merma', f(k.merma, '%'), `${bs(k.scrapped)} Bs. dados de baja`, 'trash', k.merma > 3 ? 'bad' : 'ok')}
    ${kpi('Entregas a tiempo (OTIF)', f(k.otif, '%'), `${k.deliveries} entregas de planes`, 'truck', k.otif !== null && k.otif < 90 ? 'warn' : 'ok')}
    ${kpi('Frío en rango', f(k.cold, '%'), `${k.readings} lecturas`, 'thermo', k.cold !== null && k.cold < 95 ? 'warn' : 'ok')}
    ${kpi('Error de pronóstico (WAPE)', f(k.wape, '%'), esc(k.method), 'chart', 'info')}
    ${kpi('Calidad de productores', f(k.quality, '%'), 'lotes conformes, 30 días', 'flask', k.quality !== null && k.quality < 95 ? 'warn' : 'ok')}
    ${kpi('Último simulacro de retiro', k.recallMinutes === null ? '—' : f(k.recallMinutes, 'min'), 'tiempo hasta avisar a todos', 'tree', 'info')}</div>
    ${card('Alertas por valor en riesgo', table(['Regla', 'Alerta', '#Riesgo Bs.', 'Acción', ''], S.alerts.map((a) => `<tr><td>${badge(a.rule, lvl[a.level])}</td><td>${esc(a.text)}</td><td class="n">${a.value ? bs(a.value) : '—'}</td><td>${esc(a.action)}</td><td><a class="btn" href="${a.link}">Abrir</a></td></tr>`)), { flush: true, icon: 'bell' })}
  </div>`;
};

// ---------- Acopio (M1) ----------
VIEWS.acopio = () => {
  const today = S.collections.filter((c) => c.date === S.today);
  const prod = (id) => S.producers.find((p) => p.id === id);
  const rows = today.map((c) => `<tr><td>${esc(c.time)}</td><td>${esc(c.ref)}</td><td>${esc(prod(c.producerId)?.code)}</td><td class="n">${c.liters ? qty(c.liters) : '—'}</td><td class="n">${c.tempC ?? '—'}${c.tempC !== null && c.tempC > S.settings.milkTempMax ? ' °C ' + badge('RS-02', 'b-bad') : c.tempC !== null ? ' °C' : ''}</td>
    <td>${badge(...COL[c.state])}</td><td>${c.lotName ? esc(c.lotName) : '—'}</td><td>${c.quality ? badge(...QS[c.quality]) : '—'}</td>
    <td>${c.state === 'scheduled' && can('collections.record') ? `<button data-rec="${c.id}">Registrar</button>` : ''}${['received', 'observed'].includes(c.state) && can('collections.send') ? `<button class="pri" data-send="${c.id}">Enviar a planta</button>` : ''}</td></tr>`);
  const prow = S.producers.map((p) => { const r = p.rating; return `<tr><td><b>${esc(p.code)}</b><br><small>${esc(p.zone)}</small></td><td>${p.enabled ? badge('Habilitado', 'b-ok') : badge('Inhabilitado', 'b-mute')}</td>
    <td>${dt(p.docsValidUntil)} ${p.docsDays < 0 ? badge('Vencidos', 'b-bad') : p.docsDays <= S.settings.docsWarnDays ? badge(`${p.docsDays} días`, 'b-warn') : ''}</td>
    <td class="n">${r.lots}</td><td class="n">${r.pct === null ? '—' : String(r.pct).replace('.', ',') + ' %'}</td><td class="n">${String(r.factor).replace('.', ',')}</td><td class="n">${qty(r.liters)}</td><td class="n">${bs(r.amount)}</td>
    <td><small>${esc(p.ci)}<br>${esc(p.bank)}</small></td><td>${can('producers.manage') ? `<button data-edp="${p.id}">Editar</button>` : ''}</td></tr>`; });
  const tot = today.reduce((s, c) => s + (c.liters || 0), 0);
  return `<div class="stack"><div class="grid g4">${kpi('Programadas hoy', today.length, 'recolecciones', 'calendar', 'info')}${kpi('Recibido', qty(tot) + ' L', today.filter((c) => c.liters).length + ' registradas', 'milk', 'ok')}
    ${kpi('Observadas', today.filter((c) => c.state === 'observed' || c.sentState === 'observed').length, 'fuera de rango (RS-02)', 'thermo', 'warn')}${kpi('Productores habilitados', S.producers.filter((p) => p.enabled).length, `de ${S.producers.length}`, 'users', 'ok')}</div>
    ${card('Recolecciones de hoy', table(['Hora', 'Recolección', 'Productor', '#Litros', '#Temp.', 'Estado', 'Lote ' + erpTag, 'Calidad ' + erpTag, ''], rows), { flush: true, icon: 'milk' })}
    ${can('collections.schedule') ? card('Programar recolección', `<form id="sch" class="form"><label>Productor<select name="producerId">${S.producers.map((p) => `<option value="${p.id}">${esc(p.code)} · ${esc(p.zone)}</option>`).join('')}</select></label><label>Fecha<input type="date" name="date" value="${S.today}"></label><label>Hora<input type="time" name="time" value="08:00"></label><div class="fld" style="justify-content:end"><button class="pri">Programar</button></div></form>`, { icon: 'calendar' }) : ''}
    ${card('Productores: calificación y liquidación de 30 días', table(['Productor', 'Estado', 'Documentos', '#Lotes', '#Conformes', '#Factor', '#Litros pagables', '#Liquidación Bs.', 'CI / cuenta', ''], prow), { flush: true, icon: 'users', tools: can('producers.manage') ? '<button class="pri" data-newp="1">Nuevo productor</button>' : '' })}
    <small class="muted">Liquidación = litros liberados × ${bs(S.settings.basePrice)} Bs./L × factor por calidad (98 % o más: 1,05 · 95 %: 1,00 · 90 %: 0,96 · menos: 0,92). Los datos sensibles se guardan cifrados y solo Acopio los ve completos.</small></div>`;
};
HOOKS.acopio = () => {
  $$('[data-rec]').forEach((b) => b.onclick = () => modal('Registrar recolección', `<form id="rf" class="form"><label>Litros<input type="number" step="any" name="liters" required></label><label>Temperatura (°C)<input type="number" step="0.1" name="tempC" required></label></form><p class="muted">RS-02: sobre ${S.settings.milkTempMax} °C la leche queda Observada y Calidad decide en NutriERP.</p>`, () => act('POST', `/api/collections/${b.dataset.rec}/record`, Object.fromEntries(new FormData($('#rf'))), 'Recolección registrada')));
  $$('[data-send]').forEach((b) => b.onclick = () => act('POST', `/api/collections/${b.dataset.send}/send`, {}, 'Enviada: NutriERP la recibe como recepción en borrador'));
  const f = $('#sch'); if (f) f.onsubmit = (e) => { e.preventDefault(); act('POST', '/api/collections', Object.fromEntries(new FormData(f)), 'Recolección programada'); };
  const pf = (p = {}) => `<form id="pf" class="form"><label>Código<input name="code" value="${esc(p.code || '')}" required></label><label>Nombre<input name="name" value="${esc(p.name || '')}" required></label><label>Zona<input name="zone" value="${esc(p.zone || '')}"></label>
    <label>Documentos vigentes hasta<input type="date" name="docsValidUntil" value="${p.docsValidUntil || S.today}"></label><label>CI${p.id ? ' (vacío = sin cambio)' : ''}<input name="ci" inputmode="numeric"></label><label>Cuenta bancaria${p.id ? ' (vacío = sin cambio)' : ''}<input name="bank"></label>
    <label class="chk"><input type="checkbox" name="enabled" ${p.enabled !== false ? 'checked' : ''}> Habilitado</label></form>`;
  const save = (id) => { const d = Object.fromEntries(new FormData($('#pf'))); d.enabled = !!d.enabled; return act(id ? 'PUT' : 'POST', id ? `/api/producers/${id}` : '/api/producers', d, 'Productor guardado'); };
  $$('[data-edp]').forEach((b) => b.onclick = () => { const p = S.producers.find((x) => x.id === Number(b.dataset.edp)); modal('Editar productor', pf(p), () => save(p.id)); });
  const n = $('[data-newp]'); if (n) n.onclick = () => modal('Nuevo productor', pf(), () => save(null));
};

// ---------- Planificación (M2) ----------
VIEWS.planificacion = () => {
  if (!PREVIEW) { api('GET', '/api/plan/preview').then((p) => { PREVIEW = p; render(); }).catch((e) => toast(e.message, true)); return '<div class="empty">Calculando pronóstico…</div>'; }
  const P = PREVIEW;
  const blocks = P.lines.map((l) => { const max = Math.max(1, ...l.daily);
    return card(`${esc(l.product)}: propuesta ${qty(l.P)} u`, `<div class="grid g2"><table class="calc"><tr><td>Demanda pronosticada (${P.horizonDays} días)</td><td class="n">${qty(l.Dh)}</td></tr><tr><td>+ Stock de seguridad</td><td class="n">${qty(l.Ss)}</td></tr>
      <tr><td>− Liberado no reservado ${erpTag}</td><td class="n">${qty(l.L)}</td></tr><tr><td>− Cuarentena por liberar (${qty(S.settings.releaseRate * 100)} %) ${erpTag}</td><td class="n">${qty(l.C)}</td></tr>
      <tr class="tot"><td>= Necesidad</td><td class="n">${qty(l.need)} u</td></tr><tr><td>Tope por leche (RS-03): ${qty(l.M)} L ÷ ${String(l.b).replace('.', ',')} L/u</td><td class="n">${qty(l.byMilk)} u</td></tr>
      <tr><td>Tope por vida útil (RS-04)</td><td class="n">${qty(l.byLife)} u</td></tr><tr class="tot"><td>Propuesta · límite: ${esc(l.limit)}</td><td class="n">${qty(l.P)} u</td></tr></table>
      <div><div class="mini-bars">${l.daily.map((v, i) => `<div>${v}<i style="height:${(v / max) * 52}px"></i>${dt(l.dates[i]).slice(0, 5)}</div>`).join('')}</div>
      <p class="muted" style="margin:10px 0 4px">Método elegido: <b>${esc(l.forecast.method)}</b> (WAPE ${l.forecast.wape ?? '—'} %).</p>
      <small class="muted">${l.forecast.compared.map((c) => `${esc(c.method)}: ${c.wape} %`).join(' · ')}</small>
      ${can('plan.edit') ? `<label class="fld" style="margin-top:10px">Ajuste del planificador (u)<input type="number" min="0" data-adj="${l.productId}" placeholder="${l.P}"></label>` : ''}</div></div>`, { icon: 'chart' }); }).join('');
  const st = { draft: badge('Borrador', 'b-warn'), approved: badge('Aprobado', 'b-ok'), superseded: badge('Reemplazado', 'b-mute') };
  const plans = S.plans.map((p) => `<tr><td><b>${esc(p.ref)}</b></td><td>${dt(p.start)}</td><td>${p.lines.map((l) => `${esc(l.product)}: ${qty(l.final)} u${l.adjusted ? ' (ajustado)' : ''}`).join('<br>')}</td><td>${st[p.state] || p.state}</td>
    <td><small>${p.erp ? Object.entries(p.erp).map(([k, v]) => `${esc(prodName(k))}: ${esc(v)}`).join('<br>') : '—'}</small></td><td>${p.state === 'draft' && can('plan.approve') ? `<button class="pri" data-appr="${p.id}">Aprobar y enviar a NutriERP</button>` : ''}</td></tr>`);
  return `<div class="stack"><div class="alert info">${ic('info', 18, 'alert-ic')}<div>Horizonte desde ${dt(P.start)} por ${P.horizonDays} días. Leche liberada ${erpTag} ${qty(P.milkReleased)} L + acopio confirmado de hoy ${qty(P.confirmedCollections)} L. La leche se asigna primero al yogur y luego al queso.</div></div>
    ${blocks}<div class="actions" style="justify-content:flex-end"><button data-recalc="1">Recalcular</button>${can('plan.edit') ? '<button class="pri" data-saveplan="1">Guardar versión del plan</button>' : ''}</div>
    ${card('Versiones del plan', table(['Plan', 'Desde', 'Cantidades', 'Estado', 'Resultado en NutriERP', ''], plans), { flush: true, icon: 'history' })}</div>`;
};
HOOKS.planificacion = () => {
  const r = $('[data-recalc]'); if (r) r.onclick = () => { PREVIEW = null; render(); };
  const s = $('[data-saveplan]'); if (s) s.onclick = () => { const adjustments = {}; $$('[data-adj]').forEach((i) => { if (i.value !== '') adjustments[i.dataset.adj] = i.value; }); act('POST', '/api/plans', { adjustments }, (p) => `Plan ${p.ref} guardado`); };
  $$('[data-appr]').forEach((b) => b.onclick = () => act('POST', `/api/plans/${b.dataset.appr}/approve`, {}, 'Plan aprobado: órdenes en borrador enviadas a NutriERP'));
};

// ---------- Vida útil e insumos (M3) ----------
VIEWS.inventario = () => {
  const risk = S.risk.map((r) => `<tr><td><b>${esc(r.lot)}</b></td><td>${esc(r.product)}</td><td class="n">${qty(r.free)}</td><td>${dt(r.expiryDate)}</td><td>${dt(r.d70)} <small class="muted">(${r.daysTo70} d)</small></td><td class="n">${qty(r.demandUntil)}</td><td class="n">${r.atRisk ? badge(qty(r.atRisk) + ' u', 'b-warn') : badge('0', 'b-ok')}</td><td class="n">${bs(r.value)}</td></tr>`);
  const sup = S.supplies.map((s) => `<tr><td><b>${esc(s.name)}</b></td><td class="n">${qty(s.stock)} ${esc(s.uom)}</td><td class="n">${qty(s.dailyUse)}</td><td class="n">${s.leadDays} d</td><td class="n">${qty(s.reorderPoint)}</td><td class="n">${qty(s.stock / s.dailyUse)} d</td>
    <td>${s.stock <= s.reorderPoint ? (s.pendingOrder ? badge('Compra en borrador', 'b-info') : badge('Reponer', 'b-bad')) : badge('Suficiente', 'b-ok')}</td><td>${can('supplies.manage') ? `<button data-sup="${s.id}">Actualizar</button>` : ''}</td></tr>`);
  return `<div class="stack">
    ${card('Lotes liberados y riesgo de vencer (RS-04, FEFO)', table(['Lote ' + erpTag, 'Producto', '#Libre', 'Vence', 'Día del 70 %', '#Demanda hasta el 70 %', '#En riesgo', '#Valor Bs.'], risk), { flush: true, icon: 'clock' })}
    <small class="muted">Los lotes que vencen antes se venden primero. "En riesgo" son las unidades que, con el pronóstico, no se venderían antes del 70 % de vida útil (umbral de RN-04).</small>
    ${card('Insumos y punto de reorden (RS-05)', table(['Insumo', '#Stock', '#Uso diario', '#Plazo', '#Punto de reorden', '#Cobertura', 'Estado', ''], sup), { flush: true, icon: 'package', tools: can('supplies.manage') ? '<button data-chk="1">Revisar reorden</button>' : '' })}
    <small class="muted">Punto de reorden = uso diario × plazo de entrega + stock de seguridad. Al alcanzarlo, NutriSCM envía una compra en borrador a NutriERP.</small></div>`;
};
HOOKS.inventario = () => {
  const c = $('[data-chk]'); if (c) c.onclick = () => act('POST', '/api/supplies/check', {}, (r) => (r.length ? `${r.length} compra(s) en borrador enviadas` : 'Nada que reponer'));
  $$('[data-sup]').forEach((b) => b.onclick = () => { const s = S.supplies.find((x) => x.id === Number(b.dataset.sup));
    modal(`Actualizar ${esc(s.name)}`, `<form id="uf" class="form"><label>Stock (${esc(s.uom)})<input type="number" step="any" name="stock" value="${s.stock}"></label><label>Uso diario<input type="number" step="any" name="dailyUse" value="${s.dailyUse}"></label><label>Plazo (días)<input type="number" name="leadDays" value="${s.leadDays}"></label><label>Stock de seguridad<input type="number" step="any" name="safety" value="${s.safety}"></label><label class="chk"><input type="checkbox" name="received"> Llegó la compra pendiente</label></form>`,
      () => { const d = Object.fromEntries(new FormData($('#uf'))); d.received = !!d.received; return act('PUT', `/api/supplies/${s.id}`, d, 'Insumo actualizado'); }); });
};

// ---------- Distribución y frío (M4) ----------
VIEWS.distribucion = () => {
  const free = S.erpData.plans.filter((p) => p.state !== 'delivered' && p.pickingIds.some((id) => S.erpData.pickings.find((k) => k.id === id)?.state === 'assigned') && !S.trips.some((t) => t.planId === p.id && t.state !== 'closed'));
  const st = { open: badge('En ruta', 'b-info'), held: badge('Detenido (RS-06)', 'b-bad'), closed: badge('Cerrado', 'b-ok') };
  const trips = S.trips.map((t) => {
    const rd = S.readings.filter((r) => r.tripId === t.id);
    return card(`Viaje ${esc(t.plan)} · ${esc(t.plate)}`, `<div class="grid g2"><div><dl class="kv"><dt>Estado</dt><dd>${st[t.state]}</dd><dt>Carga</dt><dd>${qty(t.units)} u</dd><dt>Recorrido estimado</dt><dd>${String(t.km).replace('.', ',')} km</dd><dt>Transportista</dt><dd>${esc(t.driver)}</dd></dl>
      ${t.hold ? `<div class="alert ${t.state === 'held' ? 'bad' : 'ok'}" style="margin-top:10px">${ic(t.state === 'held' ? 'alert' : 'checkc', 18, 'alert-ic')}<div>${esc(t.hold.reason)}${t.hold.release ? `<br>Liberado por Calidad: ${esc(t.hold.release.decision)}` : '<br>Revisión pedida a Calidad en NutriERP.'}</div></div>` : ''}
      <div class="stops" style="margin-top:8px">${t.stops.map((s) => `<div class="stop"><b class="n">${s.seq}</b><div style="flex:1"><b>${esc(s.partner)}</b><br><small>${esc(s.picking)} · ${qty(s.units)} u · ${String(s.km).replace('.', ',')} km</small></div>${s.done ? badge('Entregado ' + '(NutriERP)', 'b-ok') : s.captured ? badge('POD en cola', 'b-warn') : badge('Pendiente', 'b-mute')}</div>`).join('')}</div></div>
      <div><b>Temperatura de la carga</b> <small class="muted">(${S.settings.coldMin}–${S.settings.coldMax} °C)</small><div class="spark" style="margin:8px 0">${rd.slice(-40).map((r) => `<i class="${r.inRange ? '' : 'out'}" title="${hm(r.at)} ${r.tempC} °C" style="height:${Math.max(6, Math.min(44, r.tempC * 4))}px"></i>`).join('') || '<small class="muted">Sin lecturas</small>'}</div>
      ${rd.length ? `<small>Última: <b>${rd[rd.length - 1].tempC} °C</b> a las ${hm(rd[rd.length - 1].at)} · ${rd.length} lecturas encadenadas</small>` : ''}
      <div class="actions" style="margin-top:10px">${t.state !== 'closed' && can('readings.add') ? `<button data-read="${t.id}">Registrar lectura</button><button data-sim="${t.id}">Simular sensor 20 min</button>` : ''}${t.state === 'held' && can('trips.release') ? `<button class="pri" data-rel="${t.id}">Resolver (Calidad)</button>` : ''}${t.state === 'open' && can('trips.manage') ? `<button data-close="${t.id}">Cerrar viaje</button>` : ''}</div></div></div>`, { icon: 'truck' });
  }).join('');
  return `<div class="stack">${can('trips.manage') ? card('Nuevo viaje desde un plan de despacho de NutriERP', free.length ? `<form id="tf" class="form"><label>Plan ${erpTag}<select name="planId">${free.map((p) => `<option value="${p.id}">${esc(p.name)} · ${esc(S.erpData.routes.find((r) => r.id === p.routeId)?.name)} · ${p.pickingIds.length} entregas</option>`).join('')}</select></label>
      <label>Vehículo<select name="vehicleId">${S.vehicles.map((v) => `<option value="${v.id}">${esc(v.plate)} · ${v.capacity} u</option>`).join('')}</select></label><div class="fld" style="justify-content:end"><button class="pri">Crear viaje y ordenar paradas</button></div></form>` : '<div class="empty">No hay planes de despacho con entregas libres. Créelos y cargue órdenes en NutriERP.</div>', { icon: 'route' }) : ''}
    ${trips || card('Viajes', '<div class="empty">Sin viajes.</div>', { icon: 'truck' })}</div>`;
};
HOOKS.distribucion = () => {
  const f = $('#tf'); if (f) f.onsubmit = (e) => { e.preventDefault(); act('POST', '/api/trips', Object.fromEntries(new FormData(f)), 'Viaje creado con paradas ordenadas'); };
  $$('[data-read]').forEach((b) => b.onclick = () => modal('Lectura de temperatura', '<form id="tr" class="form"><label>Temperatura (°C)<input type="number" step="0.1" name="tempC" required></label></form>', () => act('POST', `/api/trips/${b.dataset.read}/readings`, { tempC: $('#tr').tempC.value, source: 'manual' }, 'Lectura registrada')));
  $$('[data-sim]').forEach((b) => b.onclick = async () => { // sensor simulado: 5 lecturas en 20 minutos; las últimas 4 fuera de rango (15 min)
    const base = Date.now() - 20 * 60000, vals = [4.2, 6.9, 7.4, 7.8, 8.1];
    for (let i = 0; i < vals.length; i++) await api('POST', `/api/trips/${b.dataset.sim}/readings`, { tempC: vals[i], source: 'sensor (simulado)', at: new Date(base + i * 5 * 60000).toISOString() }).catch((e) => toast(e.message, true));
    toast('Lecturas del sensor registradas'); refresh(); });
  $$('[data-rel]').forEach((b) => b.onclick = () => modal('Resolver viaje detenido', '<label class="fld">Decisión de Calidad (p. ej. "Producto evaluado: apto, temperatura recuperada")<textarea id="dec" rows="3"></textarea></label>', () => act('POST', `/api/trips/${b.dataset.rel}/release`, { decision: $('#dec').value }, 'Viaje liberado')));
  $$('[data-close]').forEach((b) => b.onclick = () => act('POST', `/api/trips/${b.dataset.close}/close`, {}, 'Viaje cerrado'));
};

// ---------- Trazabilidad y retiro (M5) ----------
VIEWS.trazabilidad = () => {
  const lots = S.erpData.lots.filter((l) => !l.scrapped);
  const t = TRACE;
  let tr = '';
  if (t) {
    const e = t.erp;
    tr = card(`Rastreo del lote ${esc(t.lot?.name)}`, `<div class="flow">
      <div><h3>Fincas</h3>${t.farms.length ? t.farms.map((f) => `<div class="tnode">${ic('milk', 16)}<div><b>${esc(f.producer)}</b> · ${esc(f.ref)}<br><small>${qty(f.liters)} L · ${f.tempC} °C · ${dt(f.date)}</small></div></div>`).join('') : '<small class="muted">Sin recolecciones registradas en NutriSCM (lote de carga inicial)</small>'}</div><div class="arrow">${ic('arrowr', 20)}</div>
      <div><h3>Leche ${erpTag}</h3>${(e.origin || []).map((o) => `<div class="tnode">${ic('package', 16)}<div><b>${esc(o.lot)}</b><br><small>${qty(o.qty)} L</small></div></div>`).join('') || `<div class="tnode">${ic('package', 16)}<div><b>${esc(t.lot?.name)}</b></div></div>`}</div><div class="arrow">${ic('arrowr', 20)}</div>
      <div><h3>Producto ${erpTag}</h3><div class="tnode">${ic('cup', 16)}<div><b>${esc(t.lot?.name)}</b> ${badge(...QS[t.lot?.qualityState] || ['—', 'b-mute'])}<br><small>${esc(prodName(t.lot?.productId))} · vence ${dt(t.lot?.expiryDate)}</small></div></div>${(e.usedIn || []).map((u) => `<div class="tnode">${ic('factory', 16)}<div>Usado en ${esc(u.production)} → <b>${esc(lotName(u.lotId))}</b></div></div>`).join('')}</div><div class="arrow">${ic('arrowr', 20)}</div>
      <div><h3>Clientes ${erpTag}</h3>${(e.deliveries || []).map((d) => `<div class="tnode">${ic('truck', 16)}<div><b>${esc(d.partner)}</b> · ${qty(d.qty)} u<br><small>${esc(d.picking)} · ${d.state === 'done' ? 'entregado' : 'reservado'}${d.receiver ? ' · recibió ' + esc(d.receiver) : ''}</small></div></div>`).join('') || '<small class="muted">Aún sin entregas</small>'}</div></div>
      ${can('recall.manage') ? `<form id="rcf" class="form" style="margin-top:14px"><label>Motivo<input name="reason" required placeholder="p. ej. sospecha de contaminación"></label><label>Tipo<select name="kind"><option value="simulacro">Simulacro</option><option value="real">Retiro real</option></select></label><div class="fld" style="justify-content:end"><button class="dng">Iniciar retiro (RS-07)</button></div></form>` : ''}`, { icon: 'tree' });
  }
  const rec = S.recalls.map((r) => card(`${r.kind === 'real' ? 'Retiro' : 'Simulacro'} del lote ${esc(r.lot)}`, `<dl class="kv"><dt>Motivo</dt><dd>${esc(r.reason)}</dd><dt>Alcance</dt><dd>${r.lots.map(esc).join(', ')}</dd><dt>Inicio</dt><dd>${dt(r.startedAt)} ${hm(r.startedAt)}</dd><dt>Estado</dt><dd>${r.state === 'closed' ? badge(`Cerrado en ${String(r.minutes).replace('.', ',')} min`, 'b-ok') : badge('Abierto', 'b-warn')}</dd></dl>
    ${table(['Cliente', '#Unidades', 'Lotes', 'Avisado', ''], r.customers.map((c) => `<tr><td>${esc(c.partner)}</td><td class="n">${qty(c.qty)}</td><td>${c.lots.map(esc).join(', ')}</td><td>${c.notifiedAt ? hm(c.notifiedAt) : '—'}</td><td>${!c.notifiedAt && r.state === 'open' && can('recall.manage') ? `<button data-notif="${r.id}" data-p="${esc(c.partner)}">Marcar avisado</button>` : ''}</td></tr>`))}
    ${r.kind === 'real' ? '<small class="muted">Se pidió revisión de cada lote a Calidad en NutriERP; el estado del lote solo cambia allí.</small>' : ''}`, { icon: 'alert' })).join('');
  return `<div class="stack">${card('Rastrear un lote', `<form id="tq" class="form"><label>Lote ${erpTag}<select name="lot">${lots.map((l) => `<option value="${l.id}" ${t?.lot?.id === l.id ? 'selected' : ''}>${esc(l.name)} · ${esc(prodName(l.productId))}</option>`).join('')}</select></label><div class="fld" style="justify-content:end"><button class="pri">Rastrear</button></div></form>`, { icon: 'search' })}${tr}${rec}</div>`;
};
HOOKS.trazabilidad = () => {
  const f = $('#tq'); if (f) f.onsubmit = async (e) => { e.preventDefault(); try { TRACE = await api('GET', `/api/trace/${f.lot.value}`); render(); } catch (err) { toast(err.message, true); } };
  const r = $('#rcf'); if (r) r.onsubmit = (e) => { e.preventDefault(); act('POST', '/api/recalls', { lotId: TRACE.lot.id, ...Object.fromEntries(new FormData(r)) }, (x) => `Retiro iniciado: ${x.customers.length} cliente(s), ${x.lots.length} lote(s)`); };
  $$('[data-notif]').forEach((b) => b.onclick = () => act('POST', `/api/recalls/${b.dataset.notif}/notify`, { partner: b.dataset.p }, 'Cliente avisado'));
};

// ---------- Integración y bitácora ----------
VIEWS.integracion = () => {
  const st = { done: badge('Aceptado', 'b-ok'), pending: badge('En cola', 'b-warn'), retry: badge('Reintentando', 'b-warn'), rejected: badge('Rechazado', 'b-bad') };
  const k = { receipt: 'Recepción de leche', production: 'Orden de producción', purchase: 'Compra de insumo', review: 'Revisión a Calidad', pod: 'Comprobante de entrega' };
  return `<div class="stack"><div class="alert info">${ic('info', 18, 'alert-ic')}<div>NutriSCM solo escribe en NutriERP borradores, solicitudes de revisión y el POD (RS-08). Cada envío lleva una clave de idempotencia: si se repite, NutriERP devuelve el mismo resultado. Los eventos del ERP llegan firmados con HMAC.</div></div>
    ${card('Escrituras hacia NutriERP', table(['Tipo', 'Clave', 'Intentos', 'Estado', 'Resultado'], S.outbox.map((o) => `<tr><td>${k[o.kind] || o.kind}</td><td><code>${esc(o.key)}</code></td><td class="n">${o.attempts}</td><td>${st[o.status]}</td><td><small>${esc(o.error || (o.result?.id ? 'N.º ' + o.result.id : o.result?.state || ''))}</small></td></tr>`)), { flush: true, icon: 'send', tools: '<button data-sync="1">Sincronizar ahora</button>' })}
    ${card('Eventos recibidos de NutriERP', table(['#', 'Evento', 'Emitido', 'Recibido'], S.erpEvents.map((e) => `<tr><td>${e.seq}</td><td><code>${esc(e.type)}</code></td><td>${hm(e.at)}</td><td>${hm(e.receivedAt)}</td></tr>`)), { flush: true, icon: 'download' })}</div>`;
};
HOOKS.integracion = () => { const b = $('[data-sync]'); if (b) b.onclick = () => act('POST', '/api/erp/sync', {}, 'Sincronizado'); };
VIEWS.auditoria = () => {
  if (!VIEWS._aud) { api('GET', '/api/audit').then((a) => { VIEWS._aud = a; render(); }).catch((e) => toast(e.message, true)); return '<div class="empty">Cargando…</div>'; }
  const a = VIEWS._aud; VIEWS._aud = null;
  return `<div class="stack"><div class="grid g2">${kpi('Bitácora', a.chain.ok ? 'Íntegra' : 'Alterada', `${a.chain.count ?? '—'} registros encadenados`, 'shield', a.chain.ok ? 'ok' : 'bad')}${kpi('Lecturas de frío', a.readingsChain.ok ? 'Íntegras' : 'Alteradas', `${a.readingsChain.count ?? '—'} lecturas encadenadas`, 'thermo', a.readingsChain.ok ? 'ok' : 'bad')}</div>
    ${card('Últimas acciones', table(['Fecha', 'Usuario', 'Acción', 'Detalle', 'Resumen'], a.entries.map((e) => `<tr><td>${dt(e.at)} ${hm(e.at)}</td><td>${esc(e.user)}</td><td><code>${esc(e.action)}</code></td><td>${esc(e.detail)}</td><td><code>${esc(e.hash.slice(0, 10))}…</code></td></tr>`)), { flush: true, icon: 'history' })}</div>`;
};

// ---------- Utilidades ----------
function modal(title, body, onOk) {
  const m = $('#modal');
  m.innerHTML = `<div class="box" role="dialog" aria-modal="true"><div class="hd"><h2>${title}</h2><button data-x aria-label="Cerrar">${ic('x', 15)}</button></div><div class="bd">${body}</div><div class="ft"><button data-x>Cancelar</button><button class="pri" data-ok>Aceptar</button></div></div>`;
  m.hidden = false; const close = () => { m.hidden = true; m.innerHTML = ''; };
  $$('[data-x]', m).forEach((b) => b.onclick = close); m.onclick = (e) => { if (e.target === m) close(); };
  $('[data-ok]', m).onclick = async () => { const r = await onOk(); if (r !== null) close(); };
  setTimeout(() => $('input,textarea,select', m)?.focus(), 30);
}
async function boot() {
  try { S = await api('GET', '/api/state'); } catch { return showLogin(); }
  if (!can('view.office')) { location.href = '/m/'; return; }
  $('#side').hidden = false; $('#main').hidden = false; render();
}
$('#logout').onclick = async () => { await api('POST', '/api/logout', {}); S = null; showLogin(); };
$('#menuBtn').onclick = () => document.body.classList.toggle('nav-open');
window.addEventListener('hashchange', () => { if (S) refresh().catch(() => {}); });
setInterval(() => { if (S && !$('#modal').innerHTML) refresh().catch(() => {}); }, 15000);
boot();
