// Video 2 · Comercial NutriSCM (cinematográfico). Uso: node build-promo.mjs
// Genera nutriscm-promo/index.html (16:9) y nutriscm-promo-9x16/index.html (9:16) + audio/promo/events.json
import fs from 'node:fs';
import path from 'node:path';
import { VID, COL, readJSON, TL, voice, background, baseCSS, captions, doc, aguayo, logoMark, icon, esc, r3 } from './lib.mjs';

const TLJ = readJSON(path.join(VID, 'audio', 'promo', 'timeline.json'));
const D = TLJ.total;

const LAY = {
  index: { W: 1920, H: 1080, V: false, capPos: 'bottom:42px', capFont: 34, capMax: 1400, capChars: 54, hero: 330, h1: 92, h2: 40, safe: 60 },
  vertical: { W: 1080, H: 1920, V: true, capPos: 'bottom:230px', capFont: 46, capMax: 940, capChars: 30, hero: 300, h1: 84, h2: 38, safe: 50 },
};

function build(name) {
  const L = LAY[name], V = L.V, { W, H } = L;
  const tl = new TL(), v = voice(TLJ);
  const bg = background(tl, W, H, D, 23, V ? 38 : 50);
  let html = '';
  const cx = W / 2, cy = H / 2;
  const scene = (id, t0, t1, inner, o = {}) => {
    html += `<div id="${id}" class="scn">${inner}</div>`;
    tl.fromTo(id, { opacity: 0 }, { opacity: 1, duration: o.fin ?? 0.35, ease: 'power1.out' }, t0);
    tl.to(id, { opacity: 0, duration: o.fout ?? 0.4, ease: 'power1.in' }, t1);
    tl.set(id, { visibility: 'hidden' }, t1 + (o.fout ?? 0.4) + 0.02);
  };
  // texto cinético: palabras que suben desde una máscara, sincronizadas a la voz o a tiempos dados
  const kin = (id, words, times, o = {}) => {
    const cls = o.cls || 'h1';
    const inner = words.map((w, i) => `<span class="mk"><span id="${id}w${i}" class="kw ${o.em?.includes(i) ? 'em' : ''} ${o.red?.includes(i) ? 'red' : ''}">${esc(w)}</span></span>`).join(' ');
    words.forEach((_, i) => tl.fromTo(`${id}w${i}`, { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.55, ease: 'power4.out' }, times[i]));
    return `<div id="${id}" class="kin ${cls}" style="${o.style || ''}">${inner}</div>`;
  };
  const lw = (id) => TLJ.words.filter((w) => w.line === id).map((w) => w.s - 0.06);

  // ============ 1 · Gancho: 72 horas (0 – 3.9)
  const R = V ? 300 : 250, C = 2 * Math.PI * R;
  scene('s1', 0.15, 8.0, `
    <svg id="ring" class="ring" width="${R * 2 + 40}" height="${R * 2 + 40}" viewBox="0 0 ${R * 2 + 40} ${R * 2 + 40}" style="left:${cx - R - 20}px;top:${(V ? cy - 260 : cy) - R - 20}px">
      <circle cx="${R + 20}" cy="${R + 20}" r="${R}" stroke="rgba(255,255,255,.12)" stroke-width="3" fill="none"/>
      <circle id="ringp" cx="${R + 20}" cy="${R + 20}" r="${R}" stroke="${COL.red}" stroke-width="6" fill="none" stroke-linecap="round" stroke-dasharray="${r3(C)}" stroke-dashoffset="${r3(C)}" transform="rotate(-90 ${R + 20} ${R + 20})"/>
    </svg>
    <div id="n72" class="n72 disp" style="top:${(V ? cy - 260 : cy) - L.hero * 0.62}px">72</div>
    <div id="hrs" class="hrs disp" style="top:${(V ? cy - 260 : cy) + L.hero * 0.36}px">horas</div>
    <div id="clock" class="clock mono" style="top:${V ? cy + 200 : cy + R + 60}px">72:00:00</div>
    ${kin('k2', ['Es', 'lo', 'que', 'dura', 'la', 'leche', 'cruda'], lw('p02').slice(0, 7), { cls: 'h2k', em: [5, 6], style: V ? `top:${cy + 330}px` : `top:${cy - 40}px;left:${cx - 330}px;right:${L.safe}px` })}
  `, { fin: 0.1 });
  tl.fromTo('n72', { scale: 1.35, opacity: 0 }, { scale: 1, opacity: 1, duration: 1.0, ease: 'expo.out' }, 0.25);
  tl.sfx('impact', 0.25, 0.9);
  tl.fromTo('ringp', { strokeDashoffset: C }, { strokeDashoffset: 0, duration: 1.3, ease: 'power3.out' }, 0.35);
  tl.fromTo('hrs', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' }, v.w('p01', 'horas') - 0.1);
  // p02: el tiempo corre
  const t2 = v.s('p02') - 0.3;
  if (!V) { tl.to('n72', { x: -600, scale: 0.55, duration: 0.9, ease: 'power3.inOut' }, t2); tl.to('hrs', { x: -600, y: -110, scale: 0.6, duration: 0.9, ease: 'power3.inOut' }, t2); tl.to('ring', { x: -600, scale: 0.55, duration: 0.9, ease: 'power3.inOut' }, t2); tl.to('clock', { x: -600, y: -170, duration: 0.9, ease: 'power3.inOut' }, t2); }
  else { tl.to('n72', { y: -170, scale: 0.7, duration: 0.9, ease: 'power3.inOut' }, t2); tl.to('hrs', { y: -205, scale: 0.7, duration: 0.9, ease: 'power3.inOut' }, t2); tl.to('ring', { y: -170, scale: 0.7, duration: 0.9, ease: 'power3.inOut' }, t2); tl.to('clock', { y: -140, duration: 0.9, ease: 'power3.inOut' }, t2); }
  tl.fromTo('clock', { opacity: 0 }, { opacity: 1, duration: 0.4 }, t2 + 0.3);
  tl.raw(`(function(){const o={v:72*3600};const el=document.getElementById('clock');const f=(s)=>{s=Math.max(0,Math.round(s));const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+':'+String(x).padStart(2,'0');};tl.to(o,{v:0,duration:${r3(v.s('p04') + 3.2 - (t2 + 0.3))},ease:'power2.in',onUpdate(){el.textContent=f(o.v);}},${r3(t2 + 0.3)});})();`);
  tl.to('ringp', { strokeDashoffset: C * 0.999, duration: v.e('p02') - t2, ease: 'power1.in' }, t2 + 0.2);
  tl.fromTo('perd', { opacity: 0, filter: 'blur(0px)' }, { opacity: 1, duration: 0.5 }, v.w('p02', 'perderse') - 0.1);
  html = html.replace('<div id="clock"', `<div id="perd" class="h2k red disp" style="${V ? `top:${cy + 430}px` : `top:${cy + 40}px;left:${cx - 330}px;right:${L.safe}px`}">antes de perderse.</div><div id="clock"`);

  // ============ 2 · La cadena: 6 pasos (8.0 – 21.5)
  const steps = [['milk', 'Recoger', 'recogerla'], ['flask', 'Analizar', 'analizarla'], ['factory', 'Producir', 'producir'], ['snow', 'Enfriar', 'enfriar'], ['truck', 'Despachar', 'despachar'], ['coins', 'Cobrar', 'cobrar']];
  const cols = V ? 2 : 6, sp = V ? 380 : 270, rowH = V ? 330 : 0;
  const pos = (i) => V ? { x: cx + (i % 2 === 0 ? -sp / 2 : sp / 2), y: cy - 420 + Math.floor(i / 2) * rowH } : { x: cx - (sp * 5) / 2 + i * sp, y: cy - 20 };
  let links = '';
  for (let i = 0; i < 5; i++) { const a = pos(i), b = pos(i + 1); links += `<line id="lk${i}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="rgba(160,190,255,.55)" stroke-width="3" stroke-dasharray="${r3(Math.hypot(b.x - a.x, b.y - a.y))}" stroke-dashoffset="${r3(Math.hypot(b.x - a.x, b.y - a.y))}"/>`; }
  scene('s2', v.s('p03') - 0.4, 21.3, `
    <div id="s2t" class="eyebrow mono" style="top:${V ? 260 : 190}px">EN 72 HORAS</div>
    <svg class="full" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${links}</svg>
    ${steps.map(([ic, lb], i) => { const p = pos(i); return `<div id="st${i}" class="step" style="left:${p.x - 90}px;top:${p.y - 62}px"><div id="sti${i}" class="stic">${icon(ic, V ? 58 : 50, '#fff', 1.7)}</div><b class="disp">${lb}</b></div>`; }).join('')}
    <div id="merma" class="merma disp" style="top:${V ? cy + 380 : cy + 170}px">merma.</div>
  `);
  tl.fromTo('s2t', { opacity: 0, scaleX: 1.3 }, { opacity: 1, scaleX: 1, duration: 0.8, ease: 'power3.out' }, v.s('p03') - 0.2);
  steps.forEach(([, , w], i) => {
    const t = v.w('p03', w) - 0.08;
    tl.fromTo(`st${i}`, { opacity: 0, y: 40, scale: 0.8 }, { opacity: 1, y: 0, scale: 1, duration: 0.55, ease: 'back.out(1.8)' }, t);
    tl.sfx('pop', t, 0.35);
    if (i > 0) tl.to(`lk${i - 1}`, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.out' }, t - 0.2);
  });
  // falla: el eslabón "Enfriar" se rompe
  const tF = v.w('p04', 'falla') - 0.05;
  tl.to('sti3', { backgroundColor: COL.red, boxShadow: '0 0 0 10px rgba(200,16,46,.25), 0 0 60px rgba(200,16,46,.8)', duration: 0.3 }, tF);
  tl.to('st3', { x: 8, duration: 0.05, yoyo: true, repeat: 7, ease: 'none' }, tF);
  tl.sfx('alert', tF, 0.5);
  const tB = v.w('p04', 'cadena') - 0.1;
  for (let i = 0; i < 5; i++) tl.to(`lk${i}`, { stroke: 'rgba(200,16,46,.7)', strokeDashoffset: (i % 2 ? 1 : -1) * 120, opacity: 0.25, duration: 0.6, ease: 'power2.in' }, tB + i * 0.04);
  steps.forEach((_, i) => { if (i !== 3) tl.to(`st${i}`, { y: 70 + (i % 3) * 30, rotation: (i % 2 ? 1 : -1) * (6 + i), opacity: 0.18, duration: 1.1, ease: 'power3.in' }, tB + 0.1 + i * 0.05); });
  tl.sfx('impact', tB + 0.2, 0.45);
  const tM = v.w('p04', 'merma') - 0.08;
  tl.fromTo('merma', { opacity: 0, scale: 1.25, filter: 'blur(14px)' }, { opacity: 1, scale: 1, filter: 'blur(0px)', duration: 0.7, ease: 'expo.out' }, tM);

  // ============ 3 · Revelación (22.08 – 25.6)
  const tR = 22.084;
  html += `<div id="flash" class="flash"></div><div id="sweep" class="sweep"></div>`;
  tl.fromTo('flash', { opacity: 0 }, { opacity: 0.85, duration: 0.08, ease: 'none' }, tR - 0.02);
  tl.to('flash', { opacity: 0, duration: 1.1, ease: 'power2.out' }, tR + 0.08);
  tl.fromTo('sweep', { xPercent: -120, opacity: 1 }, { xPercent: 120, opacity: 1, duration: 1.0, ease: 'power2.inOut' }, tR);
  tl.sfx('shimmer', tR + 0.1, 0.6);
  tl.set('sweep', { opacity: 0 }, tR + 1.02);
  scene('s3', tR - 0.05, v.e('p05') + 0.15, `
    ${kin('k5', ['Por', 'eso', 'creamos'], lw('p05').slice(0, 3), { cls: 'h2k', style: `top:${cy - (V ? 300 : 250)}px` })}
    <div id="rlock" class="rlock"><div id="rlm">${logoMark(V ? 150 : 160)}</div><div id="rword" class="disp">NutriSCM</div></div>
    <div id="rag" class="ag" style="top:${cy + (V ? 190 : 170)}px">${aguayo(V ? 820 : 1100, 16)}</div>
  `, { fin: 0.05 });
  const tN = v.w('p05', 'nutriscm') - 0.1;
  tl.fromTo('rlm', { scale: 0.3, opacity: 0, rotation: -14 }, { scale: 1, opacity: 1, rotation: 0, duration: 0.9, ease: 'back.out(1.8)' }, tN);
  tl.fromTo('rword', { opacity: 0, x: -40 }, { opacity: 1, x: 0, duration: 0.9, ease: 'expo.out' }, tN + 0.08);
  tl.fromTo('rag', { scaleX: 0 }, { scaleX: 1, duration: 1.2, ease: 'expo.out' }, tN + 0.2);
  tl.sfx('success', tN, 0.3);

  // ============ paneles 3D reutilizables
  const panel = (id, shot, crop, w, extra = '') => {
    const k = w / crop.w, h = crop.h * k, phone = shot.startsWith('m');
    const sw = (phone ? 390 : 1560) * k, sh = (phone ? 844 : 1080) * k;
    return `<div id="${id}" class="pnl ${phone ? 'ppn' : ''}" style="width:${r3(w)}px;height:${r3(h)}px;left:${r3(-w / 2)}px;top:${r3(-h / 2)}px"><img id="${id}i" src="assets/shots/${shot}.jpg" style="width:${r3(sw)}px;height:${r3(sh)}px;left:${r3(-crop.x * k)}px;top:${r3(-crop.y * k)}px" alt="">${extra}</div>`;
  };
  const BASE = {};
  const enter = (id, t, to, from = {}) => { BASE[id] = { ...to, t1: t + 1.2 }; return tl.fromTo(id, { opacity: 0, x: to.x + (from.dx ?? 0), y: to.y + (from.dy ?? 120), z: (to.z ?? 0) - 500, rotationY: (to.ry ?? 0) + (from.dry ?? 0), rotationX: (to.rx ?? 0) + 18 }, { opacity: 1, x: to.x, y: to.y, z: to.z ?? 0, rotationY: to.ry ?? 0, rotationX: to.rx ?? 0, duration: 1.2, ease: 'power3.out' }, t); };
  const drift = (id, t0, t1, d) => { const b = BASE[id], s = Math.max(t0, b.t1 + 0.02); tl.to(id, { x: b.x + (d.x ?? 0), y: b.y + (d.y ?? 0), rotationY: (b.ry ?? 0) + (d.ry ?? 0), duration: t1 - s, ease: 'none' }, s); };
  const kenburns = (id, t0, t1, s = 1.08) => tl.fromTo(`${id}i`, { scale: 1 }, { scale: s, duration: t1 - t0, ease: 'none', transformOrigin: '30% 30%' }, t0);
  const tag = (id, text, sub, style, tone = '') => `<div id="${id}" class="tag ${tone}" style="${style}"><i></i><div><b>${esc(text)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div></div>`;
  const pop = (id, t) => { tl.fromTo(id, { opacity: 0, y: 20, scale: 0.92 }, { opacity: 1, y: 0, scale: 1, duration: 0.5, ease: 'back.out(1.7)' }, t); tl.sfx('pop', t, 0.3); };
  const headline = (id, words, t, o = {}) => kin(id, words, words.map((_, i) => t + i * 0.07), { cls: 'h1', ...o });

  // ============ 4 · Conectada con su ERP (25.6 – 31.9)
  const t6 = v.s('p06') - 0.3, t6e = v.e('p06') + 0.2;
  const full = { x: 0, y: 0, w: 1560, h: 1080 };
  const pw = V ? 760 : 780;
  const pA = V ? { x: cx, y: cy - 370, ry: 0, rx: 8 } : { x: cx - 450, y: cy - 10, ry: 20 };
  const pB = V ? { x: cx, y: cy + 260, ry: 0, rx: -8 } : { x: cx + 450, y: cy - 10, ry: -20 };
  scene('s4', t6, t6e, `
    ${headline('h6', ['Conectada', 'con', 'su', 'ERP'], v.w('p06', 'conectada') - 0.1, { em: [3], style: `top:${V ? 200 : 70}px` })}
    <div class="p3d">${panel('pA', 'd03-torre', full, pw)}${panel('pB', 'e01-erp-borrador', full, pw)}</div>
    <div id="beam" class="beam" style="${V ? `left:${cx - 3}px;top:${cy - 120}px;width:6px;height:130px` : `left:${cx - 120}px;top:${cy - 33}px;width:240px;height:6px`}"><i id="beamd" class="${V ? 'bdv' : 'bdh'}"></i></div>
    ${tag('t6a', 'NutriSCM', 'cadena de suministro', V ? `left:${L.safe}px;top:${cy - 140}px` : `left:${cx - 900}px;top:${cy + 270}px`)}
    ${tag('t6b', 'NutriERP', 'stock, lotes y facturación', V ? `left:${cx + 60}px;top:${cy - 40}px` : `left:${cx + 520}px;top:${cy + 270}px`)}
  `);
  enter('pA', t6 + 0.1, pA, { dx: V ? 0 : -300 }); enter('pB', t6 + 0.3, pB, { dx: V ? 0 : 300 });
  tl.sfx('whoosh', t6 + 0.1, 0.5);
  drift('pA', t6 + 1.3, t6e, { ry: V ? 0 : -6, y: -10 }); drift('pB', t6 + 1.5, t6e, { ry: V ? 0 : 6, y: -10 });
  kenburns('pA', t6, t6e); kenburns('pB', t6, t6e);
  const tErp = v.w('p06', 'erp') - 0.3;
  tl.fromTo('beam', { opacity: 0, scaleX: V ? 1 : 0, scaleY: V ? 0 : 1 }, { opacity: 1, scaleX: 1, scaleY: 1, duration: 0.5, ease: 'power3.out' }, v.w('p06', 'punta') - 0.2);
  tl.fromTo('beamd', V ? { y: 0 } : { x: 0 }, V ? { y: 120, duration: 0.9, ease: 'none', repeat: 5 } : { x: 230, duration: 0.9, ease: 'none', repeat: 5 }, v.w('p06', 'punta'));
  pop('t6a', t6 + 1.2); pop('t6b', tErp);

  // ============ 5 · Productor y calidad (31.9 – 38.0)
  const t7 = v.s('p07') - 0.45, t7e = v.e('p07') + 0.25;
  const acop = { x: 276, y: 85, w: 1264, h: 560 };
  scene('s5', t7, t7e, `
    ${headline('h7', ['Cada', 'litro,', 'con', 'nombre'], t7 + 0.25, { em: [1], style: `top:${V ? 200 : 70}px` })}
    <div class="p3d">${panel('pC', 'd04-acopio', acop, V ? 900 : 1080)}${panel('pD', 'm03-recolector-observada', { x: 0, y: 0, w: 390, h: 844 }, V ? 360 : 330)}</div>
    ${tag('t7a', 'Pago por calidad', 'por litro, según el análisis', V ? `left:${L.safe}px;top:${cy + 330}px` : `left:${cx - 300}px;top:${cy + 330}px`, 'ok')}
    ${tag('t7b', '9,8 °C · Observada', 'Calidad decide', V ? `left:${L.safe}px;top:${cy + 110}px` : `left:${cx + 560}px;top:${cy - 330}px`)}
  `);
  enter('pC', t7 + 0.05, V ? { x: cx, y: cy - 330, rx: 8 } : { x: cx - 250, y: cy + 10, ry: 16 }, { dx: V ? 0 : -200 });
  enter('pD', t7 + 0.3, V ? { x: cx + 230, y: cy + 250, ry: -10 } : { x: cx + 560, y: cy + 20, ry: -14 }, { dx: V ? 0 : 260, dy: 200 });
  tl.sfx('whoosh', t7 + 0.05, 0.45);
  drift('pC', t7 + 1.25, t7e, { ry: V ? 0 : -4, y: -12 }); drift('pD', t7 + 1.5, t7e, { ry: V ? -6 : 5, y: -18 });
  kenburns('pC', t7, t7e, 1.12);
  pop('t7b', v.w('p07', 'litro')); pop('t7a', v.w('p07', 'paga') - 0.1);

  // ============ 6 · Producción con topes (38.0 – 44.1)
  const t8 = v.s('p08') - 0.3, t8e = v.e('p08') + 0.25;
  const plan = { x: 276, y: 200, w: 660, h: 560 };
  scene('s6', t8, t8e, `
    ${headline('h8', ['Producir', 'lo', 'justo'], t8 + 0.25, { em: [2], style: `top:${V ? 200 : 70}px` })}
    <div class="p3d">${panel('pE', 'd07-plan', plan, V ? 820 : 760)}</div>
    <div id="caps8" class="caps" style="${V ? `left:${L.safe}px;right:${L.safe}px;top:${cy + 360}px` : `left:${cx + 120}px;top:${cy - 190}px;width:640px`}">
      <div id="lim1" class="limit"><span class="mono">RS-03</span><b>Tope por leche disponible</b><em class="disp">3.110 u</em><i id="bar1" class="lbar"></i></div>
      <div id="lim2" class="limit"><span class="mono">RS-04</span><b>Tope por vida útil</b><em class="disp">1.345 u</em><i id="bar2" class="lbar"></i></div>
    </div>
  `);
  enter('pE', t8 + 0.05, V ? { x: cx, y: cy - 160, rx: 8 } : { x: cx - 380, y: cy + 30, ry: 18 }, { dx: V ? 0 : -250 });
  tl.sfx('whoosh', t8 + 0.05, 0.45);
  drift('pE', t8 + 1.25, t8e, { ry: V ? 0 : -5, y: -12 }); kenburns('pE', t8, t8e, 1.1);
  [['lim1', 'bar1', v.w('p08', 'leche') - 0.2], ['lim2', 'bar2', v.w('p08', 'vida') - 0.2]].forEach(([c, b, t]) => { pop(c, t); tl.fromTo(b, { scaleX: 0 }, { scaleX: 1, duration: 0.8, ease: 'power3.out' }, t + 0.15); });

  // ============ 7 · Frío en ruta (44.1 – 50.5)
  const t9 = v.s('p09') - 0.3, t9e = v.e('p09') + 0.25;
  const trip = { x: 276, y: 280, w: 1264, h: 360 };
  scene('s7', t9, t9e, `
    ${headline('h9', ['El', 'frío,', 'vigilado'], t9 + 0.25, { em: [1], style: `top:${V ? 200 : 70}px` })}
    <div class="p3d">${panel('pF', 'd13-dist-detenido', trip, V ? 960 : 1240)}</div>
    <div id="temp" class="temp disp" style="${V ? `left:0;right:0;top:${cy + 140}px` : `left:${cx + 260}px;top:${cy + 160}px`}">8,1 °C</div>
    ${tag('t9a', 'Viaje detenido', '15 min fuera de 2–6 °C', V ? `left:${L.safe}px;top:${cy + 380}px` : `left:${cx - 560}px;top:${cy + 210}px`, 'bad')}
  `);
  enter('pF', t9 + 0.05, V ? { x: cx, y: cy - 220, rx: 10 } : { x: cx, y: cy - 60, rx: 14 }, {});
  tl.sfx('whoosh', t9 + 0.05, 0.45);
  drift('pF', t9 + 1.25, t9e, { y: -14 }); kenburns('pF', t9, t9e, 1.08);
  tl.fromTo('temp', { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.6, ease: 'back.out(1.6)' }, v.w('p09', 'ruta') - 0.1);
  tl.to('temp', { color: '#ff4d64', textShadow: '0 0 40px rgba(255,60,90,.8)', duration: 0.35 }, v.w('p09', 'detiene') - 0.2);
  pop('t9a', v.w('p09', 'detiene') - 0.1); tl.sfx('alert', v.w('p09', 'detiene') - 0.1, 0.4);

  // ============ 8 · Trazabilidad en minutos (50.5 – 56.4)
  const t10 = v.s('p10') - 0.3, t10e = v.e('p10') + 0.3;
  const flow = { x: 293, y: 340, w: 1240, h: 190 };
  scene('s8', t10, t10e, `
    ${headline('h10', ['De', 'la', 'finca', 'al', 'cliente'], t10 + 0.25, { em: [2, 4], style: `top:${V ? 200 : 70}px` })}
    <div class="p3d">${panel('pG', 'd17-traza', flow, V ? 1000 : 1500)}</div>
    <div id="mins" class="mins" style="${V ? `left:0;right:0;top:${cy + 150}px` : `left:0;right:0;top:${cy + 160}px`}"><b class="disp">0,2 min</b><span>simulacro de retiro cerrado</span></div>
  `);
  enter('pG', t10 + 0.05, V ? { x: cx, y: cy - 200, rx: 10 } : { x: cx, y: cy - 60, rx: 12 }, {});
  tl.sfx('whoosh', t10 + 0.05, 0.45);
  drift('pG', t10 + 1.25, t10e, { y: -10 }); kenburns('pG', t10, t10e, 1.06);
  tl.fromTo('mins', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' }, v.w('p10', 'minutos') - 0.25);
  tl.sfx('success', v.w('p10', 'minutos') - 0.2, 0.35);

  // ============ 9 · Sin señal. Sin papeles. Sin duplicados. (56.4 – 63.6)
  const t11 = v.s('p11') - 0.25, t11e = v.e('p11') + 0.35;
  const trio = [['wifiOff', 'Sin señal', 'senal'], ['file', 'Sin papeles', 'papeles'], ['copy', 'Sin duplicados', 'duplicados']];
  scene('s9', t11, t11e, `
    <div id="fx" class="eyebrow mono" style="top:${V ? 330 : 200}px">FUNCIONA</div>
    ${trio.map(([ic, txt], i) => `<div id="tr${i}" class="trio" style="${V ? `left:0;right:0;top:${cy - 430 + i * 310}px` : `left:${cx - 840 + i * 560}px;top:${cy - 110}px;width:560px`}"><div class="tric">${icon(ic, V ? 64 : 58, '#fff', 1.7)}</div><b class="disp">${txt}.</b></div>`).join('')}
  `);
  tl.fromTo('fx', { opacity: 0, scaleX: 1.3 }, { opacity: 1, scaleX: 1, duration: 0.7, ease: 'power3.out' }, v.w('p11', 'funciona') - 0.1);
  trio.forEach(([, , w], i) => { const t = v.w('p11', w, 0) - 0.32; tl.fromTo(`tr${i}`, { opacity: 0, scale: 1.4, filter: 'blur(10px)' }, { opacity: 1, scale: 1, filter: 'blur(0px)', duration: 0.45, ease: 'expo.out' }, t); tl.sfx('impact', t, 0.32); });

  // ============ 10 · Cierre de marca (64.0 – 69.6) y CTA (69.6 – 75.45)
  const tL = 64.022;
  tl.fromTo('flash', { opacity: 0 }, { opacity: 0.6, duration: 0.08, ease: 'none', immediateRender: false }, tL - 0.02);
  tl.to('flash', { opacity: 0, duration: 1.0, ease: 'power2.out' }, tL + 0.08);
  const p12 = TLJ.words.filter((w) => w.line === 'p12');
  const tagW = ['Cada', 'litro,', 'en', 'su', 'lugar.'];
  scene('s10', tL - 0.05, D + 1, `
    <div id="flock" class="rlock" style="top:${cy - (V ? 330 : 250)}px"><div id="flm">${logoMark(V ? 150 : 150)}</div><div id="fword" class="disp">NutriSCM</div></div>
    ${kin('k12', tagW, p12.slice(1).map((w) => w.s - 0.06), { cls: 'h1', em: [1, 4], style: `top:${cy - (V ? 60 : 40)}px` })}
    <div id="fag" class="ag" style="top:${cy + (V ? 110 : 110)}px">${aguayo(V ? 760 : 900, 14)}</div>
    <div id="cta" class="cta" style="top:${cy + (V ? 220 : 190)}px"><span id="ctab" class="ctab"><b class="disp">Solicita una demostración</b>${icon('arrow', V ? 40 : 34, '#fff', 2.4)}<i id="ctash" class="ctash"></i></span></div>
    <div id="ffoot" class="ffoot" style="top:${cy + (V ? 400 : 340)}px">NutriAndes S.R.L. · Integrado con NutriERP</div>
  `, { fin: 0.05 });
  tl.fromTo('flm', { scale: 0.4, opacity: 0, rotation: -12 }, { scale: 1, opacity: 1, rotation: 0, duration: 0.9, ease: 'back.out(1.8)' }, tL);
  tl.fromTo('fword', { opacity: 0, x: -40 }, { opacity: 1, x: 0, duration: 0.9, ease: 'expo.out' }, tL + 0.1);
  tl.sfx('shimmer', tL + 0.05, 0.55);
  tl.fromTo('fag', { scaleX: 0 }, { scaleX: 1, duration: 1.2, ease: 'expo.out' }, v.e('p12') - 0.4);
  const tC = v.w('p13', 'solicita') - 0.25;
  tl.fromTo('cta', { opacity: 0, y: 30, scale: 0.92 }, { opacity: 1, y: 0, scale: 1, duration: 0.7, ease: 'back.out(1.6)' }, tC);
  tl.sfx('success', tC + 0.05, 0.4);
  tl.fromTo('ctash', { xPercent: -150 }, { xPercent: 250, duration: 1.1, ease: 'power2.inOut', repeat: 2, repeatDelay: 0.6 }, tC + 0.6);
  tl.fromTo('ffoot', { opacity: 0 }, { opacity: 1, duration: 0.8 }, tC + 0.7);
  html += `<div id="fade" class="fadek"></div>`;
  tl.fromTo('fade', { opacity: 0 }, { opacity: 1, duration: 0.8, ease: 'power1.in' }, D - 0.85);

  const capHTML = captions(tl, TLJ, { skip: ['p01', 'p05', 'p11', 'p12', 'p13'], maxChars: L.capChars });
  const css = baseCSS(W, H) + `
.scn{position:absolute;inset:0;opacity:0;}
.full{position:absolute;left:0;top:0;}
.n72{position:absolute;left:0;right:0;text-align:center;font-weight:800;font-size:${L.hero}px;line-height:1;letter-spacing:-.05em;background:linear-gradient(180deg,#fff 30%,#a9c1ff);-webkit-background-clip:text;background-clip:text;color:transparent;}
.hrs{position:absolute;left:0;right:0;text-align:center;font-weight:600;font-size:${L.hero * 0.2}px;letter-spacing:.35em;text-transform:uppercase;color:#cfdcff;opacity:0;}
.ring{position:absolute;}
.clock{position:absolute;left:0;right:0;text-align:center;font-size:${V ? 54 : 46}px;color:#ff8a9b;letter-spacing:.08em;opacity:0;}
.kin{position:absolute;left:${L.safe}px;right:${L.safe}px;text-align:center;}
.mk{display:inline-block;overflow:hidden;vertical-align:bottom;padding:0 .02em .08em;}
.kw{display:inline-block;}
.h1{font:700 ${L.h1}px/1.08 'Inter Tight',sans-serif;letter-spacing:-.035em;}
.h2k{position:absolute;left:${L.safe}px;right:${L.safe}px;text-align:center;font:600 ${L.h1 * 0.78}px/1.1 'Inter Tight',sans-serif;letter-spacing:-.03em;}
.em{background:linear-gradient(90deg,#9fb9ff,#fff);-webkit-background-clip:text;background-clip:text;color:transparent;}
.red,.kw.red{color:#ff4d64;}
#perd{opacity:0;}
.eyebrow{position:absolute;left:0;right:0;text-align:center;font-size:${V ? 30 : 26}px;color:#ff8a9b;letter-spacing:.3em;opacity:0;}
.step{position:absolute;width:180px;display:flex;flex-direction:column;align-items:center;gap:16px;opacity:0;}
.stic{padding:${V ? 26 : 22}px;border-radius:28px;background:linear-gradient(145deg,${COL.blue2},${COL.blue});box-shadow:0 16px 44px rgba(43,87,194,.5),inset 0 1px 0 rgba(255,255,255,.3);}
.step b{font-weight:600;font-size:${V ? 36 : 30}px;}
.merma{position:absolute;left:0;right:0;text-align:center;font-weight:800;font-size:${V ? 170 : 150}px;letter-spacing:-.05em;color:#ff3b55;text-shadow:0 0 60px rgba(255,40,70,.5);opacity:0;}
.flash{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 50%,#fff 0%,rgba(170,200,255,.9) 30%,rgba(43,87,194,0) 75%);opacity:0;z-index:500;pointer-events:none;}
.sweep{position:absolute;top:0;bottom:0;left:0;width:60%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.18),transparent);z-index:501;opacity:0;}
.rlock{position:absolute;left:0;right:0;display:flex;align-items:center;justify-content:center;gap:${V ? 30 : 36}px;}
#rlock{top:${cy - (V ? 140 : 100)}px;}
#rword,#fword{font-weight:800;font-size:${V ? 128 : 170}px;letter-spacing:-.045em;line-height:1;}
.ag{position:absolute;left:0;right:0;display:flex;justify-content:center;transform-origin:50% 50%;}
.p3d{position:absolute;left:0;top:0;width:${W}px;height:${H}px;perspective:2000px;transform-style:preserve-3d;}
.pnl{position:absolute;overflow:hidden;border-radius:18px;background:#f3f5fa;box-shadow:0 40px 110px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.18),0 0 90px rgba(43,87,194,.28);opacity:0;}
.pnl.ppn{border-radius:44px;box-shadow:0 40px 110px rgba(0,0,0,.6),0 0 0 10px #151b29,0 0 0 11px rgba(255,255,255,.15);}
.pnl img{position:absolute;display:block;}
.beam{position:absolute;border-radius:6px;overflow:hidden;background:linear-gradient(90deg,rgba(200,16,46,.2),rgba(126,166,255,.9),rgba(200,16,46,.2));box-shadow:0 0 30px rgba(126,166,255,.8);opacity:0;}
.bdh,.bdv{position:absolute;display:block;width:14px;height:14px;border-radius:50%;background:#fff;box-shadow:0 0 18px 6px #fff;}
.bdh{left:-10px;top:-4px;}.bdv{top:-10px;left:-4px;}
.tag{position:absolute;display:flex;align-items:flex-start;gap:14px;padding:16px 26px 16px 20px;border-radius:22px;background:rgba(10,22,56,.72);border:1px solid rgba(255,255,255,.18);box-shadow:0 24px 60px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.14);opacity:0;white-space:nowrap;z-index:50;}
.tag i{flex:none;width:14px;height:14px;margin-top:12px;border-radius:50%;background:${COL.sky};box-shadow:0 0 0 6px rgba(126,166,255,.25);}
.tag.ok i{background:#2fbf71;box-shadow:0 0 0 6px rgba(47,191,113,.25);}
.tag.bad i{background:${COL.red};box-shadow:0 0 0 6px rgba(200,16,46,.3);}
.tag b{display:block;font:700 ${V ? 40 : 34}px/1.2 'Inter Tight',sans-serif;letter-spacing:-.02em;}
.tag small{display:block;margin-top:4px;font:500 ${V ? 27 : 22}px 'Inter',sans-serif;color:#b9c8ee;}
.caps{position:absolute;display:flex;flex-direction:column;gap:22px;}
.limit{position:relative;display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:18px;padding:22px 28px 28px;border-radius:20px;background:rgba(10,22,56,.75);border:1px solid rgba(255,255,255,.16);opacity:0;overflow:hidden;}
.limit span{font-size:${V ? 22 : 18}px;color:#ff8a9b;}
.limit b{font:600 ${V ? 34 : 30}px 'Inter Tight',sans-serif;}
.limit em{font-style:normal;font-weight:800;font-size:${V ? 46 : 40}px;}
.lbar{position:absolute;left:0;right:0;bottom:0;height:6px;background:linear-gradient(90deg,${COL.red},#ff8a9b);transform-origin:0 50%;}
.temp{position:absolute;text-align:center;font-weight:800;font-size:${V ? 150 : 130}px;letter-spacing:-.04em;color:#fff;opacity:0;}
.mins{position:absolute;display:flex;flex-direction:column;align-items:center;gap:6px;opacity:0;}
.mins b{font-weight:800;font-size:${V ? 150 : 140}px;letter-spacing:-.045em;line-height:1;background:linear-gradient(180deg,#fff,#8fffbf);-webkit-background-clip:text;background-clip:text;color:transparent;}
.mins span{font:500 ${V ? 32 : 28}px 'Inter',sans-serif;color:#b9c8ee;}
.trio{position:absolute;display:flex;flex-direction:column;align-items:center;gap:22px;opacity:0;}
.tric{padding:${V ? 28 : 24}px;border-radius:30px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);}
.trio b{font-weight:800;font-size:${V ? 84 : 66}px;letter-spacing:-.035em;}
.cta{position:absolute;left:0;right:0;display:flex;justify-content:center;opacity:0;}
.ctab{position:relative;overflow:hidden;display:flex;align-items:center;gap:20px;padding:${V ? '30px 50px' : '26px 48px'};border-radius:999px;background:linear-gradient(135deg,${COL.red2},#a30d25);box-shadow:0 24px 70px rgba(200,16,46,.55),inset 0 1px 0 rgba(255,255,255,.35);}
.ctab b{font-weight:700;font-size:${V ? 50 : 44}px;letter-spacing:-.02em;}
.ctash{position:absolute;top:0;bottom:0;left:0;width:40%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.45),transparent);}
.ffoot{position:absolute;left:0;right:0;text-align:center;font:500 ${V ? 30 : 26}px 'Inter',sans-serif;color:#b9c8ee;opacity:0;}
.fadek{position:absolute;inset:0;background:#000;opacity:0;z-index:40000;pointer-events:none;}
.cap{position:absolute;left:0;right:0;${L.capPos};display:flex;justify-content:center;z-index:30000;opacity:0;}
.capin{max-width:${L.capMax}px;text-align:center;padding:${L.capFont * 0.28}px ${L.capFont * 0.6}px;border-radius:${L.capFont * 0.4}px;background:rgba(5,12,32,.6);font:600 ${L.capFont}px/1.28 'Inter Tight',sans-serif;}
.cw{color:rgba(255,255,255,.5);}
`;
  const body = `${bg}\n${html}\n${capHTML}\n<audio id="master" src="assets/master.wav" data-start="0" data-duration="${D}" data-track-index="10"></audio>`;
  const out = name === 'index' ? path.join(VID, 'nutriscm-promo') : path.join(VID, 'nutriscm-promo-9x16');
  fs.writeFileSync(path.join(out, 'index.html'), doc({ id: name === 'index' ? 'nutriscm-promo' : 'nutriscm-promo-vertical', W, H, D, css, body, code: tl.code() }));
  return tl.events;
}

const ev = build('index');
build('vertical');
fs.writeFileSync(path.join(VID, 'audio', 'promo', 'events.json'), JSON.stringify(ev.sort((a, b) => a.t - b.t)));
console.log('promo ok', D, 's · eventos sfx', ev.length);
