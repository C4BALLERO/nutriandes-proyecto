// NutriSCM móvil: recolector (acopio en finca) y transportista (frío y POD), con modo sin conexión.
// Lo registrado sin señal queda en una cola local y se envía al volver la conexión; cada registro lleva
// un identificador único, así un reenvío no se duplica en el servidor.
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } } };
let S = store.get('nscm.state', null);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(16).slice(2));

function toast(m, err) { const t = $('#toast'); t.textContent = m; t.className = 'toast' + (err ? ' err' : ''); t.hidden = false; clearTimeout(t._h); t._h = setTimeout(() => (t.hidden = true), 3500); }
function net() { const on = navigator.onLine; $('#net').textContent = on ? 'En línea' : 'Sin señal'; $('#net').className = 'net' + (on ? '' : ' off'); }

async function api(method, url, body) {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { S = null; store.set('nscm.state', null); render(); throw Object.assign(new Error(j.error || 'Sesión vencida'), { business: true }); }
  if (!r.ok) throw Object.assign(new Error(j.error || 'Error ' + r.status), { business: r.status < 500 });
  return j;
}
// Envía o encola. Un error de negocio (4xx) no se reintenta: se muestra.
async function send(url, body, label) {
  const item = { id: uid(), url, body: { ...body, offlineId: body.offlineId || uid() }, label, at: new Date().toISOString() };
  try { await api('POST', item.url, item.body); toast(label + ': enviado'); await load(); }
  catch (e) {
    if (e.business) { toast(e.message, true); return; }
    const q = store.get('nscm.queue', []); q.push(item); store.set('nscm.queue', q); toast(label + ': guardado sin señal'); render();
  }
}
async function flush() {
  const q = store.get('nscm.queue', []); if (!q.length || !navigator.onLine) return;
  const left = [];
  for (const it of q) { try { await api('POST', it.url, it.body); } catch (e) { if (!e.business) left.push(it); else toast(`${it.label}: ${e.message}`, true); } }
  store.set('nscm.queue', left); if (left.length < q.length) { toast(`${q.length - left.length} registro(s) sincronizado(s)`); await load(); }
}
async function load() { try { S = await api('GET', '/api/state'); store.set('nscm.state', S); } catch (e) { if (!S) return; } render(); }

function render() {
  net();
  const app = $('#app'), q = store.get('nscm.queue', []);
  if (!S) {
    app.innerHTML = `<div class="card"><h2>Ingresar</h2><form id="lf"><label>Usuario<input name="u" autocomplete="username" required></label><label>Contraseña<input name="p" type="password" autocomplete="current-password" required></label><button class="pri">Ingresar</button></form></div>`;
    $('#lf').onsubmit = async (e) => { e.preventDefault(); try { await api('POST', '/api/login', { username: e.target.u.value, password: e.target.p.value }); await load(); } catch (err) { toast(err.message, true); } };
    return;
  }
  const head = `<div class="row"><div><b>${esc(S.me.name)}</b><div class="muted">${esc(S.me.roleName)} · ${esc(S.today)}</div></div><button id="out" style="width:auto;margin:0">Salir</button></div>` + (q.length ? `<div class="queue">${q.length} registro(s) esperan señal para enviarse.</div>` : '');
  if (S.me.perms.includes('mobile.collect')) app.innerHTML = head + collector();
  else if (S.me.perms.includes('mobile.trip')) app.innerHTML = head + driver();
  else app.innerHTML = head + `<div class="card">Este usuario trabaja en la web de oficina. <a href="/">Abrir NutriSCM</a></div>`;
  $('#out').onclick = async () => { await api('POST', '/api/logout', {}).catch(() => {}); S = null; store.set('nscm.state', null); render(); };
  wire();
}

function collector() {
  const list = S.collections.filter((c) => c.date === S.today);
  const pr = (id) => S.producers.find((p) => p.id === id);
  return list.map((c) => `<div class="card"><div class="row"><h2>${esc(c.time)} · ${esc(pr(c.producerId)?.code)}</h2><span class="badge ${c.state === 'scheduled' ? '' : c.state === 'observed' ? 'bad' : 'ok'}">${c.state === 'scheduled' ? 'Pendiente' : c.state === 'observed' ? 'Observada' : 'Registrada'}</span></div>
    <div class="muted">${esc(pr(c.producerId)?.zone)} · ${esc(c.ref)}</div>
    ${c.state === 'scheduled' ? `<form data-col="${c.id}"><label>Litros<input name="liters" type="number" inputmode="decimal" step="any" required></label><label>Temperatura (°C)<input name="tempC" type="number" inputmode="decimal" step="0.1" required></label><button class="pri">Registrar recolección</button></form>` : `<div>${c.liters} L · ${c.tempC} °C</div>`}</div>`).join('') || '<div class="card">No hay recolecciones programadas hoy.</div>';
}

function driver() {
  const trips = S.trips.filter((t) => t.state !== 'closed' && t.driver === S.me.username);
  if (!trips.length) return '<div class="card">No tiene viajes abiertos hoy.</div>';
  return trips.map((t) => {
    const last = S.readings.filter((r) => r.tripId === t.id).slice(-1)[0];
    const next = t.stops.find((s) => !s.done && !s.captured);
    return `<div class="card"><div class="row"><h2>${esc(t.plan)} · ${esc(t.plate)}</h2><span class="badge ${t.state === 'held' ? 'bad' : 'ok'}">${t.state === 'held' ? 'Detenido' : 'En ruta'}</span></div>
      ${t.state === 'held' ? `<div class="queue" style="background:#fae0dc;color:#7b2118">${esc(t.hold.reason)}. Espere la decisión de Calidad.</div>` : ''}
      <div class="muted">Carga: ${last ? `<b>${last.tempC} °C</b> a las ${new Date(last.at).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' })}` : 'sin lecturas'}</div>
      <form data-temp="${t.id}"><label>Temperatura de la carga (°C)<input name="t" type="number" inputmode="decimal" step="0.1" required></label><button>Registrar temperatura</button></form></div>
      ${t.stops.map((s) => `<div class="card"><div class="row"><h2>${s.seq}. ${esc(s.partner)}</h2><span class="badge ${s.done ? 'ok' : s.captured ? 'warn' : ''}">${s.done ? 'Entregado' : s.captured ? 'POD en cola' : 'Pendiente'}</span></div><div class="muted">${esc(s.picking)} · ${s.units} u</div>
        ${s === next && t.state !== 'held' ? `<form data-pod="${t.id}/${s.pickingId}"><label>Recibido por<input name="r" required autocomplete="off"></label><label>Firma del cliente<canvas width="600" height="260"></canvas></label><button type="button" data-clear>Limpiar firma</button><button class="pri">Cerrar entrega</button></form>` : ''}</div>`).join('')}`;
  }).join('');
}

function wire() {
  document.querySelectorAll('[data-col]').forEach((f) => f.onsubmit = (e) => { e.preventDefault(); send(`/api/collections/${f.dataset.col}/record`, { liters: f.liters.value, tempC: f.tempC.value, at: new Date().toISOString() }, 'Recolección'); });
  document.querySelectorAll('[data-temp]').forEach((f) => f.onsubmit = (e) => { e.preventDefault(); send(`/api/trips/${f.dataset.temp}/readings`, { tempC: f.t.value, at: new Date().toISOString(), source: 'app móvil' }, 'Temperatura'); f.reset(); });
  document.querySelectorAll('[data-pod]').forEach((f) => {
    const cv = f.querySelector('canvas'), ctx = cv.getContext('2d'); let draw = false, dirty = false;
    ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.strokeStyle = '#1b2a6b';
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
    cv.onpointerdown = (e) => { draw = dirty = true; cv.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(...pos(e)); };
    cv.onpointermove = (e) => { if (draw) { ctx.lineTo(...pos(e)); ctx.stroke(); } };
    cv.onpointerup = () => { draw = false; };
    f.querySelector('[data-clear]').onclick = () => { ctx.clearRect(0, 0, cv.width, cv.height); dirty = false; };
    f.onsubmit = (e) => { e.preventDefault(); if (!dirty) return toast('Falta la firma del cliente (RN-06)', true); const [t, p] = f.dataset.pod.split('/'); send(`/api/trips/${t}/stops/${p}/pod`, { receiver: f.r.value, signature: cv.toDataURL('image/png') }, 'Entrega'); };
  });
}

window.addEventListener('online', () => { net(); flush(); });
window.addEventListener('offline', net);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/m/sw.js', { scope: '/m/' }).catch(() => {});
setInterval(() => { flush(); if (navigator.onLine) load(); }, 20000);
render(); load().then(flush);
