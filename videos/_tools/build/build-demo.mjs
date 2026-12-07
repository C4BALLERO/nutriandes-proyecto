// Video 1 · Demo de producto NutriSCM (recorrido real). Uso: node build-demo.mjs
// Genera nutriscm-demo/index.html (16:9) y nutriscm-demo/vertical.html (9:16) + audio/demo/events.json
import fs from 'node:fs';
import path from 'node:path';
import { VID, COL, readJSON, TL, voice, background, baseCSS, captions, doc, aguayo, logoMark, icon, esc, r3, CAPTURE } from './lib.mjs';
import { Stage, stageCSS, actionBox as A } from './stage.mjs';

const TLJ = readJSON(path.join(VID, 'audio', 'demo', 'timeline.json'));
const D = TLJ.total;
const OUT = path.join(VID, 'nutriscm-demo');

const LAYOUTS = {
  index: { W: 1920, H: 1080, R: { x: 40, y: 40, w: 1840, h: 900, cx: 960, cy: 500 }, deskMax: 2.0, phoneMax: 1.9, phoneS: 1.0, cursor: 1.0, touch: 1.0, noteFont: 26, chipFont: 26, chipPos: 'left:56px;top:36px', capPos: 'bottom:40px', capFont: 38, capMax: 1500, capTop: 958, safe: 48, topSafe: 100, capChars: 50, k: 1 },
  vertical: { W: 1080, H: 1920, R: { x: 20, y: 330, w: 1040, h: 1060, cx: 540, cy: 860 }, deskMax: 2.0, deskMin: 1.12, phoneMax: 2.3, phoneS: 1.3, cursor: 1.3, touch: 1.25, noteFont: 33, chipFont: 34, chipPos: 'left:0;right:0;margin:0 auto;width:max-content;top:150px', capPos: 'bottom:250px', capFont: 50, capMax: 960, capTop: 1500, safe: 40, topSafe: 250, capChars: 30, k: 0.82 },
};

const SCM_SHOTS = ['d01-login', 'd02-login-filled', 'd03-torre', 'd04-acopio', 'd05-acopio-enviada', 'd06-acopio-lote', 'd07-plan', 'd08-plan-version', 'd09-plan-aprobado', 'd10-inventario', 'd11-dist-nuevo', 'd12-dist-viaje', 'd13-dist-detenido', 'd14-dist-calidad', 'd15-dist-liberado', 'd16-traza-buscar', 'd17-traza', 'd18-retiro', 'd19-retiro-cerrado', 'd20-bitacora'];

function build(name) {
  const L = LAYOUTS[name], V = name === 'vertical';
  const { W, H } = L;
  const tl = new TL();
  const v = voice(TLJ);
  const S = new Stage(tl, L);
  const bg = background(tl, W, H, D, 11, V ? 40 : 46);

  const scm = S.device('scm', 'desk', SCM_SHOTS, { title: 'NutriSCM · Cadena de suministro' });
  const erp = S.device('erp', 'desk', ['e01-erp-borrador', 'e02-erp-confirmado', 'e03-erp-lotes', 'e04-erp-produccion'], { title: 'NutriERP · Gestión empresarial' });
  const ph = S.device('ph', 'phone', ['m01-recolector', 'm02-recolector-lleno', 'm03-recolector-observada', 'm04-transportista', 'm05-transportista-firma', 'm06-transportista-entregado']);

  // Poses
  const P = V
    ? { front: { o: 1 }, tilt: { rx: 5, ry: -6, o: 1 }, away: { y: -560, z: -520, rx: -16, o: 0.4 }, enter: { y: 420, z: -500, rx: 24, o: 0 }, hideL: { x: -1150, z: -600, ry: 35, o: 0 }, hideR: { x: 1150, z: -600, ry: -35, o: 0 }, phFront: { y: 40, ry: -4, o: 1 }, phHide: { y: 1500, rx: 28, o: 0 }, out: { z: -1100, ry: 14, o: 0 } }
    : { front: { o: 1 }, tilt: { rx: 4, ry: -6, o: 1 }, away: { x: -360, z: -480, ry: 24, o: 0.5 }, enter: { y: 320, z: -500, rx: 22, o: 0 }, hideL: { x: -1000, z: -600, ry: 35, o: 0 }, hideR: { x: 1000, z: -600, ry: -35, o: 0 }, phFront: { x: 330, ry: -7, o: 1 }, phHide: { x: 1250, ry: -40, o: 0 }, out: { z: -1100, ry: 14, o: 0 } };

  // estado inicial
  scm.pose(0, 0, P.enter); erp.pose(0, 0, P.hideR); ph.pose(0, 0, P.phHide);
  scm.overview(0); erp.overview(0); ph.overview(0);
  tl.set('scm-cur', { x: 1100, y: 700 }, 0); tl.set('erp-cur', { x: 1300, y: 700 }, 0);
  scm.cur = { x: 1100, y: 700 }; erp.cur = { x: 1300, y: 700 };
  // flotación sutil (capa aparte de la cámara)
  for (const d of ['scm', 'erp', 'ph']) tl.to(`${d}-flt`, { y: -10, duration: 3.2, ease: 'sine.inOut', yoyo: true, repeat: Math.floor(D / 3.2) - 1 }, 0);

  // ======================== INTRO (0 – 8.6)
  const k = L.k, dW = V ? 960 : 1320;
  const nodes = [['milk', 'Finca'], ['factory', 'Planta'], ['truck', 'Ruta y frío'], ['coins', 'Cliente']];
  const nx = (i) => (dW / 3) * i;
  const introHTML = `
<div id="intro">
  <div id="ilock">
    <div id="ilm">${logoMark(V ? 150 : 132)}</div>
    <div id="iword" class="disp">${[...'NutriSCM'].map((c, i) => `<span id="il${i}" class="ich">${c}</span>`).join('')}</div>
    <div id="isub">Cadena de suministro · NutriAndes S.R.L.</div>
  </div>
  <div id="iag">${aguayo(V ? 900 : 1500, 16)}</div>
  <div id="idia" style="width:${dW}px">
    <svg id="isvg" width="${dW}" height="${V ? 520 : 440}" viewBox="0 0 ${dW} ${V ? 520 : 440}" style="position:absolute;left:0;top:0;overflow:visible">
      <path id="iline" d="M0 90 H${dW}" stroke="rgba(255,255,255,.55)" stroke-width="3" fill="none" stroke-dasharray="${dW}" stroke-dashoffset="${dW}"/>
      <path id="iarcA" d="M0 130 C0 ${V ? 330 : 280}, ${dW / 2 - 140} ${V ? 360 : 300}, ${dW / 2 - 140} ${V ? 360 : 300}" stroke="${COL.red}" stroke-width="3" fill="none" stroke-dasharray="900" stroke-dashoffset="900"/>
      <path id="iarcB" d="M${dW} 130 C${dW} ${V ? 330 : 280}, ${dW / 2 + 140} ${V ? 360 : 300}, ${dW / 2 + 140} ${V ? 360 : 300}" stroke="${COL.red}" stroke-width="3" fill="none" stroke-dasharray="900" stroke-dashoffset="900"/>
    </svg>
    ${nodes.map(([ic, lb], i) => `<div id="in${i}" class="inode" style="left:${nx(i) - 60}px">${icon(ic, 44, '#fff', 1.8)}<span>${lb}</span></div>`).join('')}
    <div id="ierp" class="ierp" style="left:${dW / 2 - 140}px;top:${V ? 330 : 270}px">${icon('db', 30, '#fff', 1.8)}<b class="disp">NutriERP</b></div>
    <i id="ispark" class="spark"></i>
  </div>
</div>`;
  tl.fromTo('iag', { scaleX: 0, opacity: 0 }, { scaleX: 1, opacity: 1, duration: 1.4, ease: 'expo.out' }, 0.25);
  tl.fromTo('ilm', { scale: 0.4, rotation: -10, opacity: 0 }, { scale: 1, rotation: 0, opacity: 1, duration: 0.9, ease: 'back.out(1.7)' }, 0.45);
  tl.sfx('shimmer', 0.45, 0.5); tl.sfx('impact', 0.42, 0.35);
  [...'NutriSCM'].forEach((c, i) => tl.fromTo(`il${i}`, { y: 70, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, ease: 'power4.out' }, 0.75 + i * 0.045));
  tl.fromTo('isub', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out' }, 1.45);
  tl.to('ilock', { y: V ? -330 : -250, scale: 0.62, duration: 1.1, ease: 'power3.inOut' }, 4.1);
  tl.to('iag', { y: V ? -330 : -250, opacity: 0, duration: 0.8, ease: 'power2.inOut' }, 4.0);
  tl.to('iline', { strokeDashoffset: 0, duration: 1.6, ease: 'power2.inOut' }, 4.6);
  nodes.forEach((_, i) => { tl.fromTo(`in${i}`, { opacity: 0, y: 26, scale: 0.85 }, { opacity: 1, y: 0, scale: 1, duration: 0.6, ease: 'back.out(1.8)' }, 4.6 + i * 0.4); tl.sfx('pop', 4.6 + i * 0.4, 0.22); });
  const tERP = Math.max(6.4, v.w('d01', 'erp') - 0.35);
  tl.to('iarcA', { strokeDashoffset: 0, duration: 0.9, ease: 'power2.out' }, tERP - 0.5);
  tl.to('iarcB', { strokeDashoffset: 0, duration: 0.9, ease: 'power2.out' }, tERP - 0.5);
  tl.fromTo('ierp', { opacity: 0, y: 20, scale: 0.9 }, { opacity: 1, y: 0, scale: 1, duration: 0.6, ease: 'back.out(1.6)' }, tERP);
  tl.sfx('success', tERP, 0.25);
  tl.fromTo('ispark', { x: 0, opacity: 0 }, { x: dW, opacity: 1, duration: 1.6, ease: 'power1.inOut' }, 5.0);
  tl.to('ispark', { opacity: 0, duration: 0.2 }, 6.6);
  tl.to('intro', { opacity: 0, scale: 1.06, duration: 0.6, ease: 'power2.in' }, 8.25);
  tl.set('intro', { visibility: 'hidden' }, 8.9);

  // ======================== d02 · acceso por rol
  const T = (id) => v.s(id);
  tl.sfx('whoosh', 8.3, 0.4);
  scm.pose(8.35, 1.4, P.tilt, 'power3.out');
  const loginCard = { x: 590, y: 360, w: 380, h: 340 };
  scm.focus(loginCard, 9.9, 1.2, { smax: V ? 1.6 : 1.45 });
  scm.pose(9.9, 1.2, P.front);
  const U = { x: 618, y: 495, w: 324, h: 35 }, PW = { x: 618, y: 566, w: 324, h: 35 };
  const tU = Math.max(10.5, v.w('d02', 'usuario') - 0.1);
  scm.click(U, tU, { fx: 0.3 });
  const rv1 = scm.reveal('d02-login-filled', { x: U.x + 6, y: U.y + 4, w: 210, h: 27 }, tU + 0.12, 0.45);
  scm.click(PW, tU + 0.85, { fx: 0.3 });
  const rv2 = scm.reveal('d02-login-filled', { x: PW.x + 6, y: PW.y + 4, w: 210, h: 27 }, tU + 0.97, 0.55);
  S.note('Acceso por rol', scm.stageRect(loginCard, 11.6), tU + 0.3, 13.4, { sub: '8 perfiles: gerencia, acopio, calidad, despacho…' });
  const tIn = Math.max(tU + 1.9, v.w('d02', 'rol') - 0.2);
  scm.click(A('d02-login-filled', 'Ingresar'), tIn);
  scm.show('d03-torre', tIn + 0.25); scm.hide(rv1, tIn + 0.3); scm.hide(rv2, tIn + 0.3);
  tl.sfx('swish', tIn + 0.25, 0.2);
  scm.overview(tIn + 0.35, 1.0);

  // ======================== d03 · torre de control
  S.chip('01', 'Torre de control', T('d03') - 0.1, v.e('d03') + 0.2);
  const kpis = A('d03-torre', 'kpis'), alerts = A('d03-torre', 'alertas');
  const tK = Math.max(tIn + 1.45, v.w('d03', 'indicadores') - 0.5);
  scm.focus(kpis, tK, 1.1);
  scm.spot(kpis, tK + 0.8, v.w('d03', 'ordena') - 0.5);
  S.note('6 indicadores de toda la cadena', scm.stageRect(kpis, tK + 1.2), tK + 1.0, v.w('d03', 'ordena') - 0.5, { sub: 'merma · entregas a tiempo · frío · pronóstico · calidad · retiro' });
  const tA = v.w('d03', 'ordena') - 0.35;
  scm.focus(alerts, tA, 1.1);
  scm.spot(alerts, tA + 0.8, v.e('d03') - 0.1);
  S.note('Alertas ordenadas por valor en riesgo', scm.stageRect(alerts, tA + 1.2), v.w('d03', 'dinero') - 0.2, v.e('d03') - 0.1, { sub: 'en bolivianos, con la acción sugerida' });

  // ======================== d04 · recolector en finca (móvil)
  const tPh = v.e('d03') + 0.05;
  tl.sfx('whoosh', tPh, 0.4);
  scm.pose(tPh, 1.2, P.away); scm.overview(tPh, 1.2);
  ph.pose(tPh, 1.2, P.phFront, 'power3.out');
  S.chip('02', 'Acopio en la finca', T('d04') - 0.1, v.e('d05') + 0.2);
  const F = A('m01-recolector', 'formulario');
  ph.focus(F, T('d04') + 0.6, 1.0);
  const tL = v.w('d04', 'litros') - 0.15;
  ph.click({ x: F.x, y: F.y + 30, w: F.w, h: 40 }, tL - 0.1);
  const rvp = ph.reveal('m02-recolector-lleno', F, tL, 1.2);
  const tReg = Math.max(tL + 1.5, v.w('d04', 'telefono'));
  ph.click(A('m02-recolector-lleno', 'Registrar recolección'), tReg);
  ph.show('m03-recolector-observada', tReg + 0.3); ph.hide(rvp, tReg + 0.36);
  const cards = { x: 15, y: 122, w: 370, h: 240 };
  ph.focus(cards, tReg + 0.45, 0.9);
  S.note('Funciona sin señal', ph.stageRect(cards, tReg + 1.4), v.w('d04', 'senal') - 0.5, v.e('d04') + 0.25, { sub: 'guarda en cola y sincroniza al volver la red' });
  // d05
  const C2 = { x: 15, y: 253, w: 370, h: 105 };
  ph.focus(C2, T('d05') - 0.1, 0.9);
  ph.spot(C2, T('d05') + 0.5, v.e('d05') - 0.1);
  S.note('9,8 °C: queda Observada', ph.stageRect(C2, T('d05') + 1.0), v.w('d05', 'observada') - 0.2, v.e('d05') - 0.05, { sub: 'Calidad decide si se acepta', place: 'above' });

  // ======================== d06 · a planta y a NutriERP
  const t6 = v.e('d05') + 0.05;
  tl.sfx('whoosh', t6, 0.35);
  ph.pose(t6, 1.0, P.phHide, 'power3.in'); scm.pose(t6, 1.1, P.front);
  S.chip('03', 'Integración con NutriERP', T('d06') - 0.05, v.e('d06') + 0.2);
  scm.click(A('d03-torre', 'Acopio y productores'), t6 + 1.0);
  scm.show('d04-acopio', t6 + 1.22); tl.sfx('swish', t6 + 1.22, 0.18);
  const acRow = { x: 290, y: 292, w: 1250, h: 100 };
  scm.focus(acRow, t6 + 1.3, 1.0);
  const tSend = Math.max(t6 + 2.4, v.w('d06', 'viaja'));
  scm.click(A('d04-acopio', 'Enviar a planta'), tSend);
  scm.show('d05-acopio-enviada', tSend + 0.25);
  S.note('Enviada a planta', scm.stageRect(acRow, tSend + 0.3), tSend + 0.3, tSend + 1.6, { tone: 'ok' });
  const tE = tSend + 1.55;
  tl.sfx('whoosh', tE, 0.4);
  scm.pose(tE, 1.2, P.hideL); erp.pose(tE, 1.2, P.front, 'power3.out');
  const eTop = { x: 280, y: 150, w: 1260, h: 190 };
  erp.focus(eTop, tE + 0.2, 1.1);
  S.note('NutriERP la recibe como borrador', erp.stageRect(eTop, tE + 1.3), Math.max(tE + 1.1, v.w('d06', 'borrador') - 0.2), v.w('d06', 'confirmarla') + 0.4, { sub: 'recepción de leche cruda' });
  const tConf = Math.max(tE + 2.0, v.w('d06', 'confirmarla') + 0.15);
  erp.click(A('e01-erp-borrador', 'Confirmar'), tConf);
  erp.show('e02-erp-confirmado', tConf + 0.25); tl.sfx('success', tConf + 0.3, 0.25);
  const lote = A('e02-erp-confirmado', 'lote');
  erp.spot(lote, tConf + 0.5, v.e('d06') - 1.4);
  S.note('Nace el lote, en cuarentena', erp.stageRect(lote, tConf + 0.6), Math.max(tConf + 0.5, v.w('d06', 'lote') - 0.1), v.e('d06') - 1.3);
  const tLots = v.e('d06') - 1.2;
  erp.show('e03-erp-lotes', tLots, 0.35); tl.sfx('swish', tLots, 0.18);
  const ln = A('e03-erp-lotes', 'lote nuevo');
  erp.focus(ln, tLots + 0.1, 1.0);
  erp.spot(ln, tLots + 0.7, v.e('d06') + 0.6);

  // ======================== d07 · planificación
  const t7 = v.e('d06') + 0.15;
  scm.show('d06-acopio-lote', t7 - 0.3, 0.05);
  tl.sfx('whoosh', t7, 0.35);
  erp.pose(t7, 1.1, P.hideR); scm.pose(t7, 1.1, P.front, 'power3.out'); scm.overview(t7, 1.1);
  S.chip('04', 'Planificación', T('d07') - 0.05, v.e('d08') + 0.2);
  const tPl = t7 + 1.35;
  scm.click(A('d06-acopio-lote', 'Planificación'), tPl);
  scm.show('d07-plan', tPl + 0.25); tl.sfx('swish', tPl + 0.25, 0.18);
  const calc = A('d07-plan', 'cálculo');
  const tC = Math.max(tPl + 0.45, v.w('d07', 'calculada') - 0.5);
  scm.focus(calc, tC, 1.1);
  const tTop = v.w('d07', 'topes') - 0.3;
  scm.spot({ x: calc.x, y: calc.y, w: calc.w, h: 200 }, tC + 0.8, tTop);
  S.note('Producción ya calculada', scm.stageRect(calc, tC + 1.2), Math.max(tC + 1.0, v.w('d07', 'demanda') - 0.3), tTop, { sub: 'demanda pronosticada menos stock liberado' });
  const topes = { x: 293, y: 436, w: 607, h: 62 };
  scm.focus(topes, tTop, 0.9, { smax: 1.9 });
  scm.spot(topes, tTop + 0.7, v.e('d07') - 0.4);
  S.note('Dos topes: leche disponible y vida útil', scm.stageRect(topes, tTop + 1.0), v.w('d07', 'leche') - 0.3, v.e('d07') - 0.4);
  const tOv = v.e('d07') - 0.4;
  scm.overview(tOv, 0.8);
  const tSave = tOv + 0.95;
  scm.click(A('d07-plan', 'Guardar versión del plan'), tSave);
  scm.show('d08-plan-version', tSave + 0.25);
  // d08
  const tAp = Math.max(tSave + 0.9, v.w('d08', 'aprueba'));
  scm.click(A('d08-plan-version', 'Aprobar y enviar a NutriERP'), tAp);
  scm.show('d09-plan-aprobado', tAp + 0.25); tl.sfx('success', tAp + 0.3, 0.28);
  const vers = A('d09-plan-aprobado', 'versiones');
  scm.focus(vers, tAp + 0.4, 0.9);
  scm.spot(vers, tAp + 1.0, tAp + 2.0);
  S.note('Plan aprobado', scm.stageRect(vers, tAp + 1.3), tAp + 0.7, tAp + 2.0, { tone: 'ok' });
  const tE2 = tAp + 1.85;
  erp.show('e04-erp-produccion', tE2 - 0.2, 0.05);
  tl.sfx('whoosh', tE2, 0.4);
  scm.pose(tE2, 1.1, P.hideL); erp.pose(tE2, 1.1, P.front, 'power3.out');
  const ord = A('e04-erp-produccion', 'orden');
  erp.focus(ord, tE2 + 0.1, 1.1);
  erp.spot(ord, tE2 + 0.9, v.e('d08') + 0.2);
  S.note('Orden de producción en NutriERP', erp.stageRect(ord, tE2 + 1.3), tE2 + 1.0, v.e('d08') + 0.25, { sub: 'lista para confirmar' });

  // ======================== d09 · vida útil e insumos
  const t9 = v.e('d08') + 0.3;
  tl.sfx('whoosh', t9, 0.35);
  erp.pose(t9, 1.0, P.hideR); scm.pose(t9, 1.0, P.front, 'power3.out'); scm.overview(t9, 1.0);
  S.chip('05', 'Vida útil e insumos', T('d09') - 0.05, v.e('d09') + 0.2);
  const tVu = t9 + 1.15;
  scm.click(A('d09-plan-aprobado', 'Vida útil e insumos'), tVu);
  scm.show('d10-inventario', tVu + 0.25); tl.sfx('swish', tVu + 0.25, 0.18);
  const risk = A('d10-inventario', 'riesgo'), ins = A('d10-inventario', 'insumos');
  scm.focus(risk, tVu + 0.4, 1.0);
  const tIns = v.w('d09', 'pide') - 0.4;
  scm.spot(risk, tVu + 1.0, tIns);
  S.note('Lotes que no se venderían a tiempo', scm.stageRect(risk, tVu + 1.4), Math.max(tVu + 1.1, v.w('d09', 'lotes') - 0.2), tIns, { sub: 'riesgo en Bs. y acción sugerida' });
  scm.focus(ins, tIns, 0.9);
  scm.click(A('d10-inventario', 'Revisar reorden'), tIns + 1.0);
  scm.spot(ins, tIns + 1.2, v.e('d09') + 0.1);
  S.note('Reorden de envases a tiempo', scm.stageRect(ins, tIns + 1.0), v.w('d09', 'envases') - 0.2, v.e('d09') + 0.15);

  // ======================== d10 · distribución y frío
  const t10 = v.e('d09') + 0.2;
  scm.overview(t10, 0.75);
  S.chip('06', 'Distribución y cadena de frío', T('d10') - 0.05, v.e('d10') + 0.2);
  const tDi = t10 + 0.85;
  scm.click(A('d10-inventario', 'Distribución y frío'), tDi);
  scm.show('d11-dist-nuevo', tDi + 0.25); tl.sfx('swish', tDi + 0.25, 0.18);
  const tCr = Math.max(tDi + 0.9, v.w('d10', 'viaje') - 0.1);
  scm.click(A('d11-dist-nuevo', 'Crear viaje'), tCr);
  scm.show('d12-dist-viaje', tCr + 0.25);
  const stops = A('d12-dist-viaje', 'paradas');
  scm.focus(stops, tCr + 0.35, 0.9);
  const tSim = Math.max(tCr + 2.4, v.w('d10', 'quince') - 0.5);
  scm.spot(stops, tCr + 0.9, tSim - 0.9);
  S.note('Paradas ya ordenadas', scm.stageRect(stops, tCr + 1.3), Math.max(tCr + 1.0, v.w('d10', 'paradas') - 0.2), tSim - 0.9, { sub: 'Restaurante El Prado 0,93 km · Hipermaxi 3,06 km' });
  const cold = { x: 293, y: 340, w: 1240, h: 250 };
  scm.focus(cold, tSim - 0.9, 0.85);
  scm.click(A('d12-dist-viaje', 'Simular sensor 20 min'), tSim);
  scm.show('d13-dist-detenido', tSim + 0.3); tl.sfx('alert', tSim + 0.4, 0.3);
  const held = A('d13-dist-detenido', 'detenido');
  const tRes = Math.max(tSim + 2.4, v.w('d10', 'libera') - 0.3);
  scm.spot(held, tSim + 0.45, tRes - 0.2);
  S.note('Viaje detenido: 15 min fuera de 2–6 °C', scm.stageRect(held, tSim + 0.5), Math.max(tSim + 0.5, v.w('d10', 'detiene') - 0.2), tRes - 0.1, { sub: 'espera la decisión de Calidad' });
  scm.click(A('d13-dist-detenido', 'Resolver (Calidad)'), tRes);
  scm.show('d14-dist-calidad', tRes + 0.25);
  scm.click(A('d14-dist-calidad', 'Aceptar'), tRes + 1.0);
  scm.show('d15-dist-liberado', tRes + 1.25); tl.sfx('success', tRes + 1.3, 0.25);

  // ======================== d11 · entrega con firma (móvil)
  const t11 = v.e('d10') + 0.1;
  ph.show('m04-transportista', t11 - 0.4, 0.05); ph.overview(t11 - 0.4, 0.3);
  tl.sfx('whoosh', t11, 0.4);
  scm.pose(t11, 1.2, P.away); scm.overview(t11, 1.2);
  ph.pose(t11, 1.2, P.phFront, 'power3.out');
  S.chip('07', 'Entrega con firma', T('d11') - 0.05, v.e('d11') + 0.2);
  const sig = CAPTURE.signature;
  const podBox = { x: 20, y: 440, w: 350, h: 290 };
  ph.focus(podBox, t11 + 0.5, 1.0);
  const nameBox = { x: 30, y: 462, w: 330, h: 46 };
  const tName = Math.max(t11 + 1.2, v.w('d11', 'cliente') - 0.3);
  ph.click(nameBox, tName - 0.05);
  const rvn = ph.reveal('m05-transportista-firma', nameBox, tName + 0.1, 0.6);
  const tSig = Math.max(tName + 0.8, v.w('d11', 'firma') - 0.1);
  const pts = sig.points.map(([x, y]) => `${x},${y}`).join(' ');
  let plen = 0; for (let i = 1; i < sig.points.length; i++) plen += Math.hypot(sig.points[i][0] - sig.points[i - 1][0], sig.points[i][1] - sig.points[i - 1][1]);
  ph.extra += `<svg id="sigsvg" class="sig" width="390" height="844" viewBox="0 0 390 844"><polyline id="sigline" points="${pts}" fill="none" stroke="#1d2f6f" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${r3(plen)}" stroke-dashoffset="${r3(plen)}"/></svg>`;
  tl.to('sigline', { strokeDashoffset: 0, duration: 1.3, ease: 'power1.inOut' }, tSig);
  const tSigEnd = tSig + 1.35;
  ph.show('m05-transportista-firma', tSigEnd, 0.1); ph.hide(rvn, tSigEnd + 0.15); tl.set('sigsvg', { opacity: 0 }, tSigEnd + 0.15);
  ph.focus({ x: 20, y: 600, w: 350, h: 236 }, tSigEnd + 0.1, 0.7);
  const tClose = Math.max(tSigEnd + 0.9, v.w('d11', 'valida') - 0.9);
  ph.click(A('m05-transportista-firma', 'Cerrar entrega'), tClose);
  ph.show('m06-transportista-entregado', tClose + 0.3); tl.sfx('success', tClose + 0.35, 0.3);
  ph.overview(tClose + 0.35, 0.9);
  S.note('Entrega validada en NutriERP', ph.stageRect({ x: 20, y: 120, w: 350, h: 200 }, tClose + 1.3), tClose + 0.5, v.e('d11') + 0.3, { tone: 'ok' });

  // ======================== d12 · trazabilidad y retiro
  const t12 = v.e('d11') + 0.15;
  tl.sfx('whoosh', t12, 0.35);
  ph.pose(t12, 1.0, P.phHide, 'power3.in'); scm.pose(t12, 1.1, P.front, 'power3.out');
  S.chip('08', 'Trazabilidad y retiro', T('d12') - 0.05, v.e('d12') + 0.2);
  const tTr = t12 + 1.05;
  scm.click(A('d15-dist-liberado', 'Trazabilidad y retiro'), tTr);
  scm.show('d16-traza-buscar', tTr + 0.25); tl.sfx('swish', tTr + 0.25, 0.18);
  const tRa = tTr + 0.95;
  scm.click(A('d16-traza-buscar', 'Rastrear'), tRa);
  scm.show('d17-traza', tRa + 0.25);
  const flow = A('d17-traza', 'flujo');
  scm.focus(flow, tRa + 0.35, 1.0);
  const tRet = Math.max(tRa + 3.0, v.w('d12', 'mide') - 0.5);
  scm.spot(flow, tRa + 0.95, tRet - 0.3);
  S.note('De la finca a cada cliente', scm.stageRect(flow, tRa + 1.4), Math.max(tRa + 1.0, v.w('d12', 'finca') - 0.2), tRet - 0.3, { sub: 'YG-2611-B: El Prado 30 u · Hipermaxi 120 u' });
  scm.overview(tRet - 0.75, 0.7);
  scm.click(A('d17-traza', 'Iniciar retiro (RS-07)'), tRet);
  scm.show('d18-retiro', tRet + 0.25);
  scm.show('d19-retiro-cerrado', tRet + 1.0, 0.3); tl.sfx('success', tRet + 1.1, 0.25);
  const closed = A('d19-retiro-cerrado', 'cerrado');
  scm.focus(closed, tRet + 1.05, 0.9);
  scm.spot(closed, tRet + 1.6, v.e('d12') + 0.25);
  S.note('Simulacro cerrado en 0,2 min', scm.stageRect(closed, tRet + 2.0), Math.max(tRet + 1.4, v.w('d12', 'avisarles') - 0.4), v.e('d12') + 0.3, { tone: 'ok', sub: 'tiempo hasta avisar a todos los clientes' });

  // ======================== d13 · bitácora
  const t13 = v.e('d12') + 0.1;
  scm.overview(t13, 0.7);
  S.chip('09', 'Bitácora', T('d13') - 0.05, v.e('d13') + 0.3);
  const tBi = t13 + 0.8;
  scm.click(A('d19-retiro-cerrado', 'Bitácora'), tBi);
  scm.show('d20-bitacora', tBi + 0.25); tl.sfx('swish', tBi + 0.25, 0.18);
  const integ = A('d20-bitacora', 'integridad');
  scm.focus(integ, tBi + 0.4, 1.0);
  scm.spot(integ, tBi + 1.0, v.e('d13') + 0.3);
  S.note('Íntegra: cadena de huellas SHA-256', scm.stageRect(integ, tBi + 1.4), Math.max(tBi + 1.1, v.w('d13', 'bitacora') - 0.2), v.e('d13') + 0.35, { sub: 'cualquier alteración rompe la cadena' });

  // ======================== d14 · cierre
  const tO = v.e('d13') + 0.25;
  tl.sfx('whoosh', tO, 0.4);
  scm.pose(tO, 1.3, P.out, 'power3.in');
  const gal = V
    ? [['d03-torre', -300, -560, -380, 18, 0], ['d07-plan', 300, -300, -300, -18, 0], ['d13-dist-detenido', -300, -20, -150, 18, 0], ['d17-traza', 300, 260, -300, -18, 0], ['e03-erp-lotes', -300, 540, -380, 18, 0]]
    : [['d03-torre', -760, -40, -420, 32, 0], ['d07-plan', -390, 60, -160, 16, 0], ['d13-dist-detenido', 0, -30, 0, 0, 0], ['d17-traza', 390, 60, -160, -16, 0], ['e03-erp-lotes', 760, -40, -420, -32, 0]];
  const gw = V ? 560 : 600, gh = gw * (1080 / 1560);
  const galHTML = `<div id="galw"><div id="gal">${gal.map(([s, x, y, z, ry], i) => `<div id="g${i}" class="gcard" style="left:${W / 2 - gw / 2 + x}px;top:${H * (V ? 0.47 : 0.45) - gh / 2 + y}px;width:${gw}px;height:${gh}px"><img src="assets/shots/${s}.jpg" alt=""></div>`).join('')}</div></div>`;
  gal.forEach(([, , , z, ry], i) => {
    tl.fromTo(`g${i}`, { opacity: 0, z: z - 700, rotationY: ry * 1.6 }, { opacity: 1, z, rotationY: ry, duration: 1.1, ease: 'power3.out' }, tO + 0.25 + i * 0.1);
  });
  tl.fromTo('gal', { rotationY: 6 }, { rotationY: -6, duration: D - tO, ease: 'none' }, tO);
  const tLogo = v.s('d14');
  tl.to('galw', { opacity: 0.22, duration: 1.0, ease: 'power2.inOut' }, tLogo - 0.3);
  const tag = TLJ.words.filter((w) => w.line === 'd14');
  const tagWords = 'De la finca al cliente, sin perder la cadena.'.split(' ');
  const outHTML = `<div id="outro"><div id="olock"><div id="olm">${logoMark(V ? 150 : 140)}</div><div id="oword" class="disp">NutriSCM</div></div>
  <div id="otag" class="disp">${tagWords.map((w, i) => `<span id="ot${i}" class="otw">${esc(w)}</span>`).join(' ')}</div>
  <div id="oag">${aguayo(V ? 700 : 900, 14)}</div>
  <div id="ofoot">NutriAndes S.R.L. · Integrado con NutriERP</div></div><div id="fade"></div>`;
  tl.fromTo('olm', { scale: 0.5, opacity: 0, rotation: -8 }, { scale: 1, opacity: 1, rotation: 0, duration: 0.9, ease: 'back.out(1.7)' }, tLogo - 0.05);
  tl.fromTo('oword', { opacity: 0, x: -30 }, { opacity: 1, x: 0, duration: 0.8, ease: 'power4.out' }, tLogo + 0.1);
  tl.sfx('impact', tLogo - 0.05, 0.5); tl.sfx('shimmer', tLogo, 0.45);
  const tagW = tag.slice(1); // la primera palabra es "NutriSCM."
  tagWords.forEach((w, i) => tl.fromTo(`ot${i}`, { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' }, (tagW[i] ? tagW[i].s : tLogo + 1.5 + i * 0.2) - 0.08));
  tl.fromTo('oag', { scaleX: 0, opacity: 0 }, { scaleX: 1, opacity: 1, duration: 1.2, ease: 'expo.out' }, v.e('d14') + 0.1);
  tl.fromTo('ofoot', { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out' }, v.e('d14') + 0.35);
  tl.fromTo('fade', { opacity: 0 }, { opacity: 1, duration: 0.75, ease: 'power1.in' }, D - 0.8);

  // ======================== subtítulos
  const capHTML = captions(tl, TLJ, { skip: ['d14'], maxChars: L.capChars });

  const css = baseCSS(W, H) + stageCSS(L) + `
#intro{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;z-index:100;}
#ilock{position:absolute;left:0;right:0;top:${H / 2 - (V ? 210 : 170)}px;display:flex;flex-direction:column;align-items:center;}
#ilm{margin-bottom:${V ? 34 : 26}px;}
#iword{font-weight:800;font-size:${V ? 150 : 150}px;line-height:1;letter-spacing:-.045em;display:flex;}
.ich{display:inline-block;}
#isub{margin-top:${V ? 26 : 22}px;font:500 ${V ? 34 : 30}px 'Inter',sans-serif;color:#b9c8ee;letter-spacing:.01em;}
#iag{position:absolute;left:0;right:0;top:${H / 2 + (V ? 330 : 250)}px;display:flex;justify-content:center;transform-origin:50% 50%;opacity:0;}
#idia{position:absolute;left:${(W - dW) / 2}px;top:${H / 2 - (V ? 60 : 110)}px;height:${V ? 520 : 440}px;}
.inode{position:absolute;top:30px;width:120px;display:flex;flex-direction:column;align-items:center;gap:14px;opacity:0;}
.inode svg{box-sizing:content-box;padding:${V ? 16 : 14}px;border-radius:22px;background:linear-gradient(145deg,${COL.blue2},${COL.blue});box-shadow:0 14px 40px rgba(43,87,194,.45),inset 0 1px 0 rgba(255,255,255,.3);}
.inode span{font:600 ${V ? 30 : 26}px 'Inter Tight',sans-serif;color:#fff;white-space:nowrap;}
.ierp{position:absolute;width:280px;height:${V ? 84 : 76}px;border-radius:20px;display:flex;align-items:center;justify-content:center;gap:14px;background:rgba(200,16,46,.16);border:1.5px solid rgba(255,120,140,.6);box-shadow:0 0 50px rgba(200,16,46,.35);opacity:0;}
.ierp b{font-weight:700;font-size:${V ? 36 : 32}px;}
.spark{position:absolute;left:-10px;top:80px;width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 0 24px 8px rgba(160,190,255,.9);opacity:0;}
.sig{position:absolute;left:0;top:0;z-index:7500;}
#galw{position:absolute;inset:0;perspective:2000px;z-index:5;}
#gal{position:absolute;inset:0;transform-style:preserve-3d;}
.gcard{position:absolute;border-radius:14px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.15);opacity:0;}
.gcard img{width:100%;height:100%;display:block;}
#outro{position:absolute;inset:0;z-index:200;display:flex;flex-direction:column;align-items:center;justify-content:center;}
#olock{display:flex;align-items:center;gap:${V ? 30 : 34}px;}
#olm{opacity:0;}
#oword{font-weight:800;font-size:${V ? 128 : 150}px;letter-spacing:-.045em;line-height:1;opacity:0;}
#otag{margin-top:${V ? 50 : 40}px;max-width:${V ? 900 : 1500}px;text-align:center;font-weight:600;font-size:${V ? 64 : 58}px;line-height:1.15;letter-spacing:-.02em;}
.otw{display:inline-block;opacity:0;}
#oag{margin-top:${V ? 60 : 48}px;transform-origin:50% 50%;opacity:0;}
#ofoot{margin-top:${V ? 34 : 28}px;font:500 ${V ? 30 : 26}px 'Inter',sans-serif;color:#b9c8ee;opacity:0;}
#fade{position:absolute;inset:0;background:#000;z-index:40000;opacity:0;pointer-events:none;}
`;
  const body = `${bg}\n${galHTML}\n${S.devicesHTML()}\n${introHTML}\n${outHTML.replace('<div id="fade"></div>', '')}\n${S.html}\n${capHTML}\n<div id="fade"></div>\n<audio id="master" src="assets/master.wav" data-start="0" data-duration="${D}" data-track-index="10"></audio>`;
  const html = doc({ id: name === 'index' ? 'nutriscm-demo' : 'nutriscm-demo-vertical', W, H, D, css, body, code: tl.code() });
  fs.writeFileSync(path.join(name === 'index' ? OUT : OUT + '-9x16', 'index.html'), html);
  return tl.events;
}

const ev = build('index');
build('vertical');
fs.writeFileSync(path.join(VID, 'audio', 'demo', 'events.json'), JSON.stringify(ev.sort((a, b) => a.t - b.t), null, 0));
console.log('demo ok', D, 's · eventos sfx', ev.length);
