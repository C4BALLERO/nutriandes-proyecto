// Captura real de NutriSCM + NutriERP con Playwright: recorre la app con clics y teclado reales,
// guarda una captura 2x por estado y la caja de cada elemento sobre el que actúa el cursor.
// Requiere ERP en 18069 y SCM en 18070 (copias aisladas). Uso: node capture.mjs <dirSalida>
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
const ERP = 'http://localhost:18069', SCM = 'http://localhost:18070', PW = 'NutriSCM-2026';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = { shots: {}, actions: [] };
const J = { 'Content-Type': 'application/json' };
const erp = async (role, method, p, body) => { const r = await fetch(ERP + p, { method, headers: { ...J, 'X-Role': role }, body: body ? JSON.stringify(body) : undefined }); const j = await r.json(); if (!r.ok) throw new Error(p + ': ' + j.error); return j; };

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const desk = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2, locale: 'es-BO' });
const phoneOpts = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'es-BO' };

async function shot(page, name, note = '') {
  await sleep(450);
  await page.screenshot({ path: path.join(OUT, name + '.png') });
  const vp = page.viewportSize();
  log.shots[name] = { w: vp.width, h: vp.height, note };
  console.log('shot', name);
}
async function box(loc) { const b = await loc.boundingBox(); return b && { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; }
async function mark(page, shotName, label, loc, kind = 'focus') { log.actions.push({ shot: shotName, kind, label, box: await box(loc) }); }
async function click(page, shotName, label, loc) { await loc.scrollIntoViewIfNeeded(); await mark(page, shotName, label, loc, 'click'); await loc.click(); }

// ---------- Escritorio: ingreso ----------
const d = await desk.newPage();
await d.goto(SCM + '/'); await d.waitForSelector('#lf');
await shot(d, 'd01-login');
const u = d.locator('#lf input[name=username]'), p = d.locator('#lf input[name=password]');
await mark(d, 'd01-login', 'usuario', u, 'type'); await u.click(); await u.type('admin', { delay: 60 });
await p.click(); await p.type(PW, { delay: 30 });
await shot(d, 'd02-login-filled');
await click(d, 'd02-login-filled', 'Ingresar', d.getByRole('button', { name: 'Ingresar' }));
await d.waitForSelector('#nav a'); await sleep(1500);
await shot(d, 'd03-torre');
await mark(d, 'd03-torre', 'kpis', d.locator('.grid.g3').first());
await mark(d, 'd03-torre', 'alertas', d.locator('section.card').first());

// ---------- Móvil: recolector ----------
const mrc = await browser.newContext(phoneOpts); const m1 = await mrc.newPage();
await m1.goto(SCM + '/m/'); await m1.waitForSelector('#lf');
await m1.fill('input[name=u]', 'recolector'); await m1.fill('input[name=p]', PW); await m1.click('#lf button'); await m1.waitForSelector('[data-col]'); await sleep(800);
await shot(m1, 'm01-recolector');
let f = m1.locator('[data-col]').first();
await mark(m1, 'm01-recolector', 'formulario', f);
await f.locator('input[name=liters]').fill('280'); await f.locator('input[name=tempC]').fill('4.6');
await shot(m1, 'm02-recolector-lleno');
await click(m1, 'm02-recolector-lleno', 'Registrar recolección', f.locator('button'));
await sleep(1500);
f = m1.locator('[data-col]').first();
await f.scrollIntoViewIfNeeded();
await f.locator('input[name=liters]').fill('190'); await f.locator('input[name=tempC]').fill('9.8');
await click(m1, 'm03-recolector-observada', 'Registrar recolección', f.locator('button'));
await sleep(1500);
await m1.evaluate(() => window.scrollTo(0, 0)); await sleep(300);
await shot(m1, 'm03-recolector-observada');
await mark(m1, 'm03-recolector-observada', 'Observada', m1.locator('.badge.bad').first());

// ---------- Escritorio: acopio y envío a planta ----------
await click(d, 'd03-torre', 'Acopio y productores', d.locator('#nav a[href="#/acopio"]'));
await sleep(1600);
await shot(d, 'd04-acopio');
await mark(d, 'd04-acopio', 'RS-02', d.locator('td .badge.b-bad', { hasText: 'RS-02' }).first());
const send = d.locator('[data-send]').first();
await click(d, 'd04-acopio', 'Enviar a planta', send);
await sleep(4500);
await shot(d, 'd05-acopio-enviada');

// ---------- NutriERP: confirmar borrador de recepción ----------
const e = await desk.newPage();
await e.goto(ERP + '/'); await e.evaluate(() => localStorage.setItem('nutri.role', 'warehouse'));
await e.goto(ERP + '/#/integracion'); await sleep(1800);
await shot(e, 'e01-erp-borrador');
const conf = e.locator('[data-scm^="receipts/"][data-scm$="/confirm"]').first();
await click(e, 'e01-erp-borrador', 'Confirmar', conf);
await sleep(1800);
await shot(e, 'e02-erp-confirmado');
await mark(e, 'e02-erp-confirmado', 'lote', e.locator('section.card').first());
await e.goto(ERP + '/#/lotes'); await sleep(1500);
await shot(e, 'e03-erp-lotes');
await mark(e, 'e03-erp-lotes', 'lote nuevo', e.locator('tr', { hasText: 'LC-2612' }).first());

// ---------- Escritorio: lote creado en SCM ----------
await sleep(3000);
await d.goto(SCM + '/#/torre'); await sleep(800); await d.goto(SCM + '/#/acopio'); await sleep(1800);
await shot(d, 'd06-acopio-lote');
await mark(d, 'd06-acopio-lote', 'Lote creado', d.locator('td .badge', { hasText: 'Lote creado' }).first());

// ---------- Planificación ----------
await click(d, 'd06-acopio-lote', 'Planificación', d.locator('#nav a[href="#/planificacion"]'));
await sleep(2600);
await shot(d, 'd07-plan');
await mark(d, 'd07-plan', 'cálculo', d.locator('table.calc').first());
await mark(d, 'd07-plan', 'pronóstico', d.locator('.mini-bars').first());
await click(d, 'd07-plan', 'Guardar versión del plan', d.locator('[data-saveplan]'));
await sleep(1800);
const appr = d.locator('[data-appr]').first();
await appr.scrollIntoViewIfNeeded(); await sleep(400);
await shot(d, 'd08-plan-version');
await click(d, 'd08-plan-version', 'Aprobar y enviar a NutriERP', appr);
await sleep(4500);
await d.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await sleep(500);
await shot(d, 'd09-plan-aprobado');
await mark(d, 'd09-plan-aprobado', 'versiones', d.locator('section.card').last());
await e.evaluate(() => localStorage.setItem('nutri.role', 'warehouse_mgr'));
await e.goto(ERP + '/#/integracion'); await e.reload(); await sleep(1800);
await shot(e, 'e04-erp-produccion');
await mark(e, 'e04-erp-produccion', 'orden', e.locator('section.card').nth(1));

// ---------- Vida útil e insumos ----------
await d.evaluate(() => window.scrollTo(0, 0));
await click(d, 'd09-plan-aprobado', 'Vida útil e insumos', d.locator('#nav a[href="#/inventario"]'));
await sleep(1600);
const chk = d.locator('[data-chk]');
await click(d, 'd10-inventario', 'Revisar reorden', chk);
await sleep(2500);
await shot(d, 'd10-inventario');
await mark(d, 'd10-inventario', 'riesgo', d.locator('section.card').nth(0));
await mark(d, 'd10-inventario', 'insumos', d.locator('section.card').nth(1));

// ---------- Distribución y frío ----------
await erp('sales_mgr', 'POST', '/api/orders/1/override', { reason: 'Cliente estratégico' });
await erp('salesman', 'POST', '/api/orders/1/confirm'); await erp('salesman', 'POST', '/api/orders/2/confirm');
const plan = await erp('warehouse', 'POST', '/api/plans', { routeId: 1 }); await erp('warehouse', 'POST', `/api/plans/${plan.id}/load`);
await sleep(21000); // conciliación de NutriSCM (cada 20 s)
await click(d, 'd10-inventario', 'Distribución y frío', d.locator('#nav a[href="#/distribucion"]'));
await sleep(1800);
await d.reload(); await d.waitForSelector('#tf button'); await sleep(800);
await shot(d, 'd11-dist-nuevo');
await click(d, 'd11-dist-nuevo', 'Crear viaje', d.locator('#tf button'));
await sleep(2000);
await shot(d, 'd12-dist-viaje');
await mark(d, 'd12-dist-viaje', 'paradas', d.locator('.stops').first());
await click(d, 'd12-dist-viaje', 'Simular sensor 20 min', d.locator('[data-sim]').first());
await sleep(3500);
await shot(d, 'd13-dist-detenido');
await mark(d, 'd13-dist-detenido', 'detenido', d.locator('.alert.bad').first());
await mark(d, 'd13-dist-detenido', 'frío', d.locator('.spark').first());
await click(d, 'd13-dist-detenido', 'Resolver (Calidad)', d.locator('[data-rel]').first());
await d.locator('#dec').type('Producto evaluado por Calidad: apto, temperatura recuperada', { delay: 15 });
await shot(d, 'd14-dist-calidad');
await click(d, 'd14-dist-calidad', 'Aceptar', d.locator('[data-ok]'));
await sleep(2200);
await shot(d, 'd15-dist-liberado');

// ---------- Móvil: transportista firma el POD ----------
const mtc = await browser.newContext(phoneOpts); const m2 = await mtc.newPage();
await m2.goto(SCM + '/m/'); await m2.fill('input[name=u]', 'transportista'); await m2.fill('input[name=p]', PW); await m2.click('#lf button'); await m2.waitForSelector('[data-pod]'); await sleep(800);
await shot(m2, 'm04-transportista');
const pod = m2.locator('[data-pod]').first();
await pod.locator('input[name=r]').fill('María López');
const cv = pod.locator('canvas'); await cv.scrollIntoViewIfNeeded(); await sleep(300);
const cb = await cv.boundingBox();
const sig = [];
for (let i = 0; i <= 60; i++) { const t = i / 60; sig.push([cb.x + 30 + t * (cb.width - 60), cb.y + cb.height * (0.55 - 0.28 * Math.sin(t * Math.PI * 3.2) * (1 - t * 0.4))]); }
await m2.mouse.move(...sig[0]); await m2.mouse.down();
for (const pt of sig.slice(1)) await m2.mouse.move(pt[0], pt[1], { steps: 2 });
await m2.mouse.up();
log.signature = { box: await box(cv), points: sig.map(([x, y]) => [Math.round(x), Math.round(y)]) };
await shot(m2, 'm05-transportista-firma');
await mark(m2, 'm05-transportista-firma', 'firma', cv);
await click(m2, 'm05-transportista-firma', 'Cerrar entrega', pod.locator('button.pri'));
await sleep(5000);
await m2.reload(); await sleep(1500); await m2.evaluate(() => window.scrollTo(0, 0));
await shot(m2, 'm06-transportista-entregado');

// ---------- Trazabilidad y retiro ----------
await click(d, 'd15-dist-liberado', 'Trazabilidad y retiro', d.locator('#nav a[href="#/trazabilidad"]'));
await sleep(1500);
await d.reload(); await d.waitForSelector('#tq select');
const pickYG = () => d.evaluate(() => { const s = document.querySelector('#tq select'); s.value = [...s.options].find((o) => o.text.startsWith('YG-2611-B')).value; });
await pickYG(); await d.screenshot({ path: path.join(OUT, 'd16-traza-buscar.png') }); log.shots['d16-traza-buscar'] = { w: 1920, h: 1080 };
await mark(d, 'd16-traza-buscar', 'Rastrear', d.locator('#tq button'), 'click');
await pickYG(); await d.evaluate(() => document.querySelector('#tq button').click());
await sleep(2200);
await shot(d, 'd17-traza');
await mark(d, 'd17-traza', 'flujo', d.locator('.flow').first());
await d.locator('#rcf input[name=reason]').fill('Simulacro trimestral de retiro');
await click(d, 'd17-traza', 'Iniciar retiro (RS-07)', d.locator('#rcf button'));
await sleep(2000);
const rc = d.locator('section.card', { hasText: 'Simulacro del lote' }).first();
await rc.scrollIntoViewIfNeeded(); await sleep(400);
await shot(d, 'd18-retiro');
for (let i = 0; i < 4; i++) { const b = d.locator('[data-notif]').first(); if (!(await b.count())) break; await b.click(); await sleep(1500); }
const rc2 = d.locator('section.card', { hasText: 'Simulacro del lote' }).first(); await rc2.scrollIntoViewIfNeeded(); await sleep(400);
await shot(d, 'd19-retiro-cerrado');
await mark(d, 'd19-retiro-cerrado', 'cerrado', rc2);

// ---------- Bitácora y torre final ----------
await d.evaluate(() => window.scrollTo(0, 0));
await click(d, 'd19-retiro-cerrado', 'Bitácora', d.locator('#nav a[href="#/auditoria"]'));
await sleep(2600);
await shot(d, 'd20-bitacora');
await mark(d, 'd20-bitacora', 'integridad', d.locator('.grid.g2').first());
await d.goto(SCM + '/#/torre'); await d.reload(); await sleep(2000);
await shot(d, 'd21-torre-final');

fs.writeFileSync(path.join(OUT, 'capture.json'), JSON.stringify(log, null, 1));
await browser.close();
console.log('ok', Object.keys(log.shots).length, 'capturas,', log.actions.length, 'acciones');
