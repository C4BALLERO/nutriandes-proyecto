// Escenario con "dispositivos" (ventana de escritorio y teléfono) y cámara virtual.
// Cada dispositivo: rig (pose 3D) > flt (flotación) > cam (zoom/encuadre) > marco > pantalla.
import { SHOTS, CAPTURE, esc, r3, icon } from './lib.mjs';

const EASE_CAM = 'power3.inOut';

export function actionBox(shot, label, nth = 0) {
  let c = 0;
  for (const a of CAPTURE.actions) if (a.shot === shot && a.label === label) { if (c++ === nth) { const ox = SHOTS[shot].ox; return { ...a.box, x: a.box.x - ox }; } }
  throw new Error(`acción no encontrada ${shot} ${label}`);
}

export class Device {
  // kind: 'desk' | 'phone'
  constructor(st, id, kind, shots, opt = {}) {
    Object.assign(this, { st, id, kind, shots, opt });
    const L = st.L;
    if (kind === 'desk') { this.sw = 1560; this.sh = 1080; this.offX = 0; this.offY = 44; this.ww = 1560; this.wh = 1124; this.smax = L.deskMax; }
    else { this.sw = 390; this.sh = 844; this.offX = 14; this.offY = 14; this.ww = 418; this.wh = 872; this.smax = L.phoneMax; }
    this.keys = []; this.rigX = 0; this.rigY = 0; this.z = 1; this.cur = { x: this.sw * 0.6, y: this.sh * 0.6 };
    this.extra = '';
  }
  html() {
    const id = this.id;
    const imgs = this.shots.map((s, i) => `<img id="${id}-${s}" class="shot" src="assets/shots/${s}.jpg" style="opacity:${i === 0 ? 1 : 0}" alt="">`).join('');
    const cursor = this.kind === 'desk'
      ? `<div id="${id}-cur" class="cursor"><svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2.5 19.5 13l-6.6 1.2 3.9 7.3-2.7 1.4-3.9-7.4L5 20Z" fill="#0b1a3d" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg></div>`
      : `<div id="${id}-cur" class="touch"></div>`;
    const frame = this.kind === 'desk'
      ? `<div class="win"><div class="chrome"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i><div class="url">${icon('lock', 14, '#8ea2cf', 2)}<span>${esc(this.opt.title || '')}</span></div></div><div id="${id}-scr" class="scr" style="width:${this.sw}px;height:${this.sh}px">${imgs}${this.extra}${cursor}</div></div>`
      : `<div class="phone"><div id="${id}-scr" class="scr pscr" style="width:${this.sw}px;height:${this.sh}px">${imgs}${this.extra}${cursor}</div><div class="notch"></div></div>`;
    return `<div id="${id}-rig" class="rig"><div id="${id}-flt" class="flt"><div id="${id}-cam" class="cam" style="width:${this.ww}px;height:${this.wh}px">${frame}</div></div></div>`;
  }
  // ----- cámara
  _state(s, cx, cy) {
    const L = this.st.L, R = L.R, W = L.W;
    let x = R.cx - s * cx, y = R.cy - s * cy;
    if (s * this.ww >= W) x = Math.min(0, Math.max(W - s * this.ww, x));
    if (s * this.wh >= R.h) y = Math.min(R.y, Math.max(R.y + R.h - s * this.wh, y));
    return { s, x, y };
  }
  overview(t, dur = 1.1, ease = EASE_CAM) {
    const L = this.st.L, R = L.R;
    const s = this.kind === 'desk' ? Math.min((R.w * 0.94) / this.ww, (R.h * 0.98) / this.wh) : L.phoneS;
    return this._go(this._state(s, this.ww / 2, this.wh / 2), t, dur, ease, true);
  }
  focus(box, t, dur = 1.0, o = {}) {
    const L = this.st.L, R = L.R;
    const pad = o.pad ?? 18;
    const bw = box.w + pad * 2, bh = box.h + pad * 2;
    let s = Math.min((R.w * (o.fw ?? 0.92)) / bw, (R.h * (o.fh ?? 0.78)) / bh);
    const smin = o.smin ?? (this.kind === 'desk' ? (L.deskMin ?? 0.5) : 0.5);
    s = Math.max(Math.min(s, o.smax ?? this.smax), smin);
    let cx = this.offX + box.x + box.w / 2;
    const vis = (R.w * 0.96) / s;                 // ancho visible en coordenadas de pantalla
    if (bw > vis) cx = this.offX + box.x - pad + vis / 2;   // caja más ancha que el encuadre: anclar al inicio
    const st = this._state(s, cx, this.offY + box.y + box.h / 2);
    return this._go(st, t, dur, o.ease ?? EASE_CAM, false);
  }
  _go(st, t, dur, ease, isOverview) {
    const tl = this.st.tl;
    if (!this.keys.length) { tl.set(`${this.id}-cam`, { x: st.x, y: st.y, scale: st.s, transformOrigin: '0 0' }, 0); tl.set(`${this.id}-cur`, { scale: this.cs(st.s), transformOrigin: this.kind === 'desk' ? '0 0' : '50% 50%' }, 0); this.keys.push({ t0: 0, t1: 0, ...st, from: st }); if (t <= 0.001) return st; }
    const prev = this.keys[this.keys.length - 1];
    if (t < prev.t1 - 1e-3) throw new Error(`cámara superpuesta ${this.id} @${t} < ${prev.t1}`);
    tl.to(`${this.id}-cam`, { x: r3(st.x), y: r3(st.y), scale: r3(st.s), duration: dur, ease }, t);
    tl.to(`${this.id}-cur`, { scale: r3(this.cs(st.s)), duration: dur, ease }, t);
    this.keys.push({ t0: t, t1: t + dur, ...st, from: { s: prev.s, x: prev.x, y: prev.y } });
    return st;
  }
  cs(s) { return (this.kind === 'desk' ? this.st.L.cursor : this.st.L.touch) / s; }
  camAt(t) {
    let k = this.keys[0];
    for (const x of this.keys) if (x.t0 <= t) k = x;
    if (t >= k.t1) return k;
    const p = (t - k.t0) / (k.t1 - k.t0);
    const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    return { s: k.from.s + (k.s - k.from.s) * e, x: k.from.x + (k.x - k.from.x) * e, y: k.from.y + (k.y - k.from.y) * e };
  }
  // caja de pantalla -> rectángulo en el escenario (tras el movimiento de cámara en t)
  stageRect(box, t) {
    const c = this.camAt(t);
    return { x: this.rigX + c.x + c.s * (this.offX + box.x), y: this.rigY + c.y + c.s * (this.offY + box.y), w: c.s * box.w, h: c.s * box.h };
  }
  // ----- pose del rig (3D)
  pose(t, dur, p, ease = 'power3.inOut') {
    const v = { x: p.x ?? 0, y: p.y ?? 0, z: p.z ?? 0, rotationX: p.rx ?? 0, rotationY: p.ry ?? 0, opacity: p.o ?? 1, duration: dur, ease };
    if (t <= 0 && dur === 0) { delete v.duration; delete v.ease; this.st.tl.set(`${this.id}-rig`, v, 0); }
    else this.st.tl.to(`${this.id}-rig`, v, t);
    this.rigX = p.x ?? 0; this.rigY = p.y ?? 0;
  }
  // ----- contenido
  show(shot, t, fade = 0.3) {
    if (!this.shots.includes(shot)) throw new Error('shot no cargado ' + shot);
    const tl = this.st.tl; this.z++;
    tl.set(`${this.id}-${shot}`, { zIndex: this.z, opacity: 0 }, t);
    tl.to(`${this.id}-${shot}`, { opacity: 1, duration: fade, ease: 'power1.out' }, t);
    if (this.curShot && this.curShot !== shot) tl.set(`${this.id}-${this.curShot}`, { opacity: 0 }, t + fade + 0.01);
    this.curShot = shot;
  }
  moveCursor(x, y, t, dur = 0.7) {
    const tl = this.st.tl;
    if (this.kind !== 'desk') { tl.set(`${this.id}-cur`, { x, y }, t); this.cur = { x, y }; return; }
    tl.to(`${this.id}-cur`, { x: r3(x), y: r3(y), duration: dur, ease: 'power2.inOut' }, t);
    this.cur = { x, y };
  }
  // clic en una caja: el cursor llega en t, onda + sonido
  click(box, t, o = {}) {
    const tl = this.st.tl;
    const x = box.x + box.w * (o.fx ?? 0.5), y = box.y + box.h * (o.fy ?? 0.55);
    const dist = Math.hypot(x - this.cur.x, y - this.cur.y);
    const md = o.move ?? Math.min(0.85, 0.35 + dist / 2200);
    if (this.kind === 'desk') {
      this.moveCursor(x, y, t - md - 0.04, md);
      tl.to(`${this.id}-cur`, { scale: r3(this.cs(this.camAt(t).s) * 0.82), duration: 0.08, ease: 'power2.out', yoyo: true, repeat: 1 }, t);
    } else {
      this.moveCursor(x, y, t - 0.3);
      tl.fromTo(`${this.id}-cur`, { opacity: 0, scale: r3(this.cs(this.camAt(t).s) * 1.4) }, { opacity: 1, scale: r3(this.cs(this.camAt(t).s)), duration: 0.22, ease: 'power2.out' }, t - 0.22);
      tl.to(`${this.id}-cur`, { opacity: 0, duration: 0.3, ease: 'power1.in' }, t + 0.25);
    }
    const rid = tl.id(`${this.id}-rp`), s = this.camAt(t).s, d = 54 / s;
    this.extra += `<div id="${rid}" class="ripple" style="left:${r3(x - d / 2)}px;top:${r3(y - d / 2)}px;width:${r3(d)}px;height:${r3(d)}px;border-width:${r3(3 / s)}px"></div>`;
    tl.set(rid, { scale: 0.2, opacity: 0.95 }, t);
    tl.to(rid, { scale: 1.5, opacity: 0, duration: 0.55, ease: 'power2.out' }, t + 0.001);
    tl.sfx(this.kind === 'desk' ? 'click' : 'pop', t, this.kind === 'desk' ? 0.55 : 0.35);
    // brillo breve sobre el botón
    const hid = tl.id(`${this.id}-hl`);
    this.extra += `<div id="${hid}" class="hl" style="left:${box.x - 3}px;top:${box.y - 3}px;width:${box.w + 6}px;height:${box.h + 6}px"></div>`;
    tl.fromTo(hid, { opacity: 0 }, { opacity: 1, duration: 0.1 }, t - 0.05);
    tl.to(hid, { opacity: 0, duration: 0.35 }, t + 0.2);
    return t;
  }
  // foco: atenúa todo menos la caja
  spot(box, t, until, o = {}) {
    const tl = this.st.tl, id = tl.id(`${this.id}-sp`), p = o.pad ?? 8, s = this.camAt(t + 0.6).s;
    this.extra += `<div id="${id}" class="spot" style="left:${box.x - p}px;top:${box.y - p}px;width:${box.w + 2 * p}px;height:${box.h + 2 * p}px;border-width:${r3(Math.max(1.5, 2.5 / s))}px;border-radius:${r3(10 / Math.max(1, s * 0.7))}px"></div>`;
    tl.fromTo(id, { opacity: 0 }, { opacity: 1, duration: 0.45, ease: 'power2.out' }, t);
    tl.to(id, { opacity: 0, duration: 0.4, ease: 'power2.in' }, until);
  }
  // escritura: revela la región `box` de la captura `shot` de izquierda a derecha
  reveal(shot, box, t, dur, o = {}) {
    const tl = this.st.tl, id = tl.id(`${this.id}-rv`);
    this.extra += `<div id="${id}" class="rv" style="left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px"><img src="assets/shots/${shot}.jpg" style="left:${-box.x}px;top:${-box.y}px;width:${this.sw}px;height:${this.sh}px" alt=""></div>`;
    tl.fromTo(id, { width: 0 }, { width: box.w, duration: dur, ease: o.ease ?? 'none' }, t);
    if (o.keys !== false) for (let k = t + 0.04; k < t + dur; k += 0.11) tl.sfx('key', k, 0.22);
    return id;
  }
  hide(id, t) { this.st.tl.set(id, { opacity: 0 }, t); }
}

export class Stage {
  constructor(tl, L) { this.tl = tl; this.L = L; this.dev = []; this.html = ''; this.notes = 0; this.chips = 0; }
  device(id, kind, shots, opt) { const d = new Device(this, id, kind, shots, opt); this.dev.push(d); return d; }
  devicesHTML() { return `<div id="world">${this.dev.map((d) => d.html()).join('')}</div>`; }
  // Nota flotante (vidrio) cerca de un rectángulo del escenario
  note(text, rect, t, until, o = {}) {
    const L = this.L, tl = this.tl, id = `note${this.notes++}`;
    const fs = L.noteFont, natural = Math.max(text.length * fs * 0.55, (o.sub || '').length * fs * 0.72 * 0.52) + fs * 2.6;
    const w = Math.min(L.W - 2 * L.safe, natural), wraps = natural > w;
    const h = o.sub ? fs * (wraps ? 3.5 : 2.6) + 26 : fs * 1.25 + 30;
    let x = rect.x + rect.w / 2 - w / 2, y;
    const below = rect.y + rect.h + 22, above = rect.y - 22 - h;
    if (o.place === 'above' && above > L.topSafe) y = above;
    else if (below + h < L.capTop - 16) y = below;
    else if (above > L.topSafe) y = above;
    else y = Math.min(L.capTop - 16 - h, Math.max(L.topSafe, rect.y + rect.h * 0.62));
    x = Math.max(L.safe, Math.min(L.W - L.safe - w, x));
    const sub = o.sub ? `<small>${esc(o.sub)}</small>` : '';
    this.html += `<div id="${id}" class="note ${o.tone || ''}" style="left:${r3(x)}px;top:${r3(y)}px;${wraps ? `width:${r3(w)}px;white-space:normal;box-sizing:border-box;` : ''}"><i class="dot"></i><div><b>${esc(text)}</b>${sub}</div></div>`;
    tl.fromTo(id, { opacity: 0, y: 18, scale: 0.94 }, { opacity: 1, y: 0, scale: 1, duration: 0.5, ease: 'back.out(1.6)' }, t);
    tl.to(id, { opacity: 0, y: -10, duration: 0.3, ease: 'power2.in' }, until);
    tl.set(id, { visibility: 'hidden' }, until + 0.32);
    tl.sfx('pop', t, 0.28);
  }
  // Rótulo de sección
  chip(num, text, t, until) {
    const tl = this.tl, id = `chip${this.chips++}`;
    this.html += `<div id="${id}" class="chip"><span class="chipn mono">${num}</span><span class="chipbar"></span><span id="${id}t" class="chipt disp">${esc(text)}</span></div>`;
    tl.fromTo(id, { opacity: 0, x: -24 }, { opacity: 1, x: 0, duration: 0.55, ease: 'power3.out' }, t);
    tl.fromTo(`${id}t`, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' }, t + 0.12);
    tl.to(id, { opacity: 0, x: -14, duration: 0.35, ease: 'power2.in' }, until);
    tl.set(id, { visibility: 'hidden' }, until + 0.36);
  }
}

export const stageCSS = (L) => `
#world{position:absolute;inset:0;perspective:2400px;perspective-origin:50% 45%;}
.rig{position:absolute;left:0;top:0;width:${L.W}px;height:${L.H}px;transform-style:preserve-3d;}
.flt{position:absolute;inset:0;}
.cam{position:absolute;left:0;top:0;}
.win{position:absolute;inset:0;border-radius:16px;overflow:hidden;background:#fff;box-shadow:0 40px 120px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.14),0 0 80px rgba(43,87,194,.25);}
.chrome{position:absolute;left:0;top:0;right:0;height:44px;background:linear-gradient(#18295a,#13234d);display:flex;align-items:center;gap:8px;padding-left:18px;box-sizing:border-box;}
.chrome i{display:block;width:12px;height:12px;border-radius:50%;opacity:.9}
.url{margin-left:22px;height:28px;padding:0 16px;border-radius:8px;background:rgba(255,255,255,.08);display:flex;align-items:center;gap:8px;color:#c9d6f5;font:500 14px 'Inter',sans-serif;}
.scr{position:absolute;left:0;top:44px;overflow:hidden;background:${'#f3f5fa'};}
.shot{position:absolute;left:0;top:0;width:100%;height:100%;display:block;}
.phone{position:absolute;inset:0;border-radius:58px;background:linear-gradient(145deg,#2a3346,#0c111c);box-shadow:0 50px 120px rgba(0,0,0,.6),0 0 0 2px rgba(255,255,255,.12),inset 0 0 0 2px rgba(255,255,255,.06);}
.pscr{left:14px;top:14px;border-radius:46px;}
.notch{position:absolute;left:50%;top:22px;width:110px;height:30px;margin-left:-55px;border-radius:20px;background:#05070c;}
.cursor{position:absolute;left:0;top:0;width:30px;height:30px;z-index:9000;filter:drop-shadow(0 4px 6px rgba(0,0,0,.35));}
.touch{position:absolute;left:-30px;top:-30px;width:60px;height:60px;border-radius:50%;background:rgba(255,255,255,.55);border:3px solid rgba(255,255,255,.95);box-shadow:0 0 0 6px rgba(29,63,145,.25),0 8px 24px rgba(0,0,0,.3);z-index:9000;opacity:0;}
.ripple{position:absolute;border-radius:50%;border:3px solid ${'#c8102e'};box-sizing:border-box;z-index:8999;opacity:0;}
.hl{position:absolute;border-radius:9px;box-shadow:0 0 0 3px rgba(200,16,46,.55),0 0 24px rgba(200,16,46,.45);z-index:8998;opacity:0;}
.spot{position:absolute;box-sizing:border-box;border:2px solid #c8102e;box-shadow:0 0 0 4000px rgba(7,16,41,.42),0 0 30px rgba(200,16,46,.35);z-index:8000;opacity:0;}
.rv{position:absolute;overflow:hidden;z-index:7000;}
.rv img{position:absolute;display:block;}
.note{position:absolute;display:flex;align-items:flex-start;gap:14px;padding:${L.noteFont * 0.55}px ${L.noteFont * 0.9}px;border-radius:${L.noteFont}px;background:rgba(9,20,52,.86);border:1px solid rgba(255,255,255,.16);box-shadow:0 20px 50px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.12);z-index:20000;opacity:0;white-space:nowrap;}
.note b{display:block;font:600 ${L.noteFont}px/1.25 'Inter Tight',sans-serif;color:#fff;letter-spacing:-.01em;}
.note small{display:block;margin-top:4px;font:500 ${L.noteFont * 0.72}px/1.3 'Inter',sans-serif;color:#b9c8ee;}
.note .dot{flex:none;width:${L.noteFont * 0.42}px;height:${L.noteFont * 0.42}px;margin-top:${L.noteFont * 0.42}px;border-radius:50%;background:#c8102e;box-shadow:0 0 0 5px rgba(200,16,46,.25);}
.note.ok .dot{background:#2fbf71;box-shadow:0 0 0 5px rgba(47,191,113,.25);}
.chip{position:absolute;${L.chipPos};display:flex;align-items:center;gap:14px;padding:12px 22px 12px 16px;border-radius:14px;background:rgba(9,20,52,.78);border:1px solid rgba(255,255,255,.14);z-index:20000;opacity:0;}
.chipn{font-size:${L.chipFont * 0.7}px;color:#ff8a9b;letter-spacing:.06em;}
.chipbar{width:2px;height:${L.chipFont}px;background:rgba(255,255,255,.25);}
.chipt{font-weight:700;font-size:${L.chipFont}px;letter-spacing:-.01em;color:#fff;}
.cap{position:absolute;left:0;right:0;${L.capPos};display:flex;justify-content:center;z-index:30000;opacity:0;pointer-events:none;}
.capin{max-width:${L.capMax}px;text-align:center;padding:${L.capFont * 0.28}px ${L.capFont * 0.55}px;border-radius:${L.capFont * 0.4}px;background:rgba(5,12,32,.74);box-shadow:0 10px 40px rgba(0,0,0,.35);font:600 ${L.capFont}px/1.28 'Inter Tight',sans-serif;letter-spacing:-.005em;}
.cw{color:rgba(255,255,255,.5);}
`;
