// Librería común para generar composiciones HyperFrames de NutriSCM.
// Todo es determinista: azar con semilla, sin relojes ni red.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const VID = path.resolve(HERE, '..', '..');
export const COL = { ink: '#071029', navy: '#0b1a3d', navy2: '#10255a', blue: '#1d3f91', blue2: '#2b57c2', sky: '#7ea6ff', red: '#c8102e', red2: '#e0243f', white: '#ffffff', paper: '#f3f5fa' };

export const readJSON = (p) => JSON.parse(fs.readFileSync(p, 'utf-8'));
export const SHOTS = readJSON(path.join(HERE, 'shots.json'));
export const CAPTURE = readJSON(path.join(VID, 'capture', 'capture.json'));

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const r3 = (n) => Math.round(n * 1000) / 1000;
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9ñ]/g, '');

// ---------------------------------------------------------------- timeline de voz
export function voice(timeline) {
  const L = Object.fromEntries(timeline.lines.map((l) => [l.id, l]));
  const ws = timeline.words;
  return {
    L,
    s: (id) => L[id].start,
    e: (id) => L[id].end,
    // inicio de la palabra `word` (n-ésima) dentro de la línea `id`
    w(id, word, nth = 0) {
      const k = norm(word); let c = 0;
      for (const x of ws) if (x.line === id && norm(x.w) === k) { if (c++ === nth) return x.s; }
      throw new Error(`palabra no encontrada: ${id} "${word}"`);
    },
  };
}

// ---------------------------------------------------------------- constructor de timeline GSAP
export class TL {
  constructor() { this.c = []; this.events = []; this.n = 0; }
  _a(sel) { return sel.startsWith('#') || sel.startsWith('.') ? JSON.stringify(sel) : JSON.stringify('#' + sel); }
  to(sel, v, t) { this.c.push(`tl.to(${this._a(sel)},${JSON.stringify(v)},${r3(t)});`); return this; }
  set(sel, v, t) { this.c.push(`tl.set(${this._a(sel)},${JSON.stringify(v)},${r3(t)});`); return this; }
  fromTo(sel, a, b, t) { this.c.push(`tl.fromTo(${this._a(sel)},${JSON.stringify(a)},${JSON.stringify(b)},${r3(t)});`); return this; }
  raw(js) { this.c.push(js); return this; }
  sfx(name, t, gain = 1) { this.events.push({ s: name, t: r3(t), g: gain }); return this; }
  id(p = 'e') { return `${p}${++this.n}`; }
  code() { return this.c.join('\n'); }
}

// ---------------------------------------------------------------- fuentes y estilos base
export function fontCSS() {
  const f = (fam, file, w) => `@font-face{font-family:'${fam}';src:url('assets/fonts/${file}.woff2') format('woff2');font-weight:${w};font-style:normal;font-display:block;}`;
  return [
    ...[500, 600, 700, 800].map((w) => f('Inter Tight', `inter-tight-latin-${w}-normal`, w)),
    ...[400, 500, 600].map((w) => f('Inter', `inter-latin-${w}-normal`, w)),
    f('JetBrains Mono', 'jetbrains-mono-latin-500-normal', 500),
  ].join('\n');
}

// Franja de aguayo (zigzag andino) como SVG en línea.
export function aguayo(w, h = 18, opts = {}) {
  const tri = h * 1.1; const n = Math.ceil(w / tri) + 1;
  let d1 = '', d2 = '';
  for (let i = 0; i < n; i++) {
    const x = i * tri;
    const seg = `M${x} ${h}L${x + tri / 2} ${h * 0.18}L${x + tri} ${h}Z`; if (i % 2) d2 += seg; else d1 += seg;
  }
  const lines = opts.lines !== false ? `<rect x="0" y="0" width="${w}" height="${h * 0.09}" fill="#fff" opacity=".85"/><rect x="0" y="${h * 0.91}" width="${w}" height="${h * 0.09}" fill="#fff" opacity=".85"/>` : '';
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" style="display:block">${lines}<path d="${d1}" fill="${COL.red}"/><path d="${d2}" fill="${COL.blue2}"/></svg>`;
}

export const ICON = {
  truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  milk: '<path d="M8 2h8"/><path d="M9 2v2.789a4 4 0 0 1-.672 2.219l-.656.984A4 4 0 0 0 7 10.212V20a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-9.789a4 4 0 0 0-.672-2.219l-.656-.984A4 4 0 0 1 15 4.788V2"/><path d="M7 15a6.47 6.47 0 0 1 5 0 6.47 6.47 0 0 0 5 0"/>',
  flask: '<path d="M10 2v7.31"/><path d="M14 9.3V1.99"/><path d="M8.5 2h7"/><path d="M14 9.3a6.5 6.5 0 1 1-4 0"/><path d="M5.52 16h12.96"/>',
  factory: '<path d="M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 5V8l-7 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M17 18h1"/><path d="M12 18h1"/><path d="M7 18h1"/>',
  snow: '<line x1="2" x2="22" y1="12" y2="12"/><line x1="12" x2="12" y1="2" y2="22"/><path d="m20 16-4-4 4-4"/><path d="m4 8 4 4-4 4"/><path d="m16 4-4 4-4-4"/><path d="m8 20 4-4 4 4"/>',
  coins: '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/><path d="m16.71 13.88.7.71-2.82 2.82"/>',
  route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  wifiOff: '<path d="M12 20h.01"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/><path d="M5 12.859a10 10 0 0 1 5.17-2.69"/><path d="M19 12.859a10 10 0 0 0-2.007-1.523"/><path d="M2 8.82a15 15 0 0 1 4.177-2.643"/><path d="M22 8.82a15 15 0 0 0-11.288-3.764"/><path d="m2 2 20 20"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="m9 15 2 2 4-4"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  db: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/>',
};
export const icon = (name, size = 24, stroke = 'currentColor', sw = 2) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" style="display:block">${ICON[name]}</svg>`;

// Marca: cuadro rojo con camión + palabra NutriSCM.
export function logoMark(size) {
  return `<div class="lm" style="width:${size}px;height:${size}px;border-radius:${size * 0.27}px">${icon('truck', size * 0.56, '#fff', 2)}</div>`;
}

// ---------------------------------------------------------------- fondo: degradados, brillos, partículas
export function background(tl, W, H, D, seed = 7, nPart = 44) {
  const R = rng(seed);
  let parts = '';
  for (let i = 0; i < nPart; i++) {
    const x = R() * W, y = R() * H, s = 1.5 + R() * 3, o = 0.12 + R() * 0.4;
    const id = `pt${i}`;
    parts += `<i id="${id}" class="pt" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;width:${s.toFixed(1)}px;height:${s.toFixed(1)}px;opacity:${o.toFixed(2)}"></i>`;
    tl.to(id, { y: -(80 + R() * 220), x: (R() - 0.5) * 120, duration: D, ease: 'none' }, 0);
  }
  const big = Math.max(W, H);
  const html = `
<div id="bg">
  <div id="glowA" class="glow" style="width:${big * 0.9}px;height:${big * 0.9}px;left:${-big * 0.2}px;top:${-big * 0.35}px;background:radial-gradient(closest-side,rgba(43,87,194,.55),rgba(43,87,194,0))"></div>
  <div id="glowB" class="glow" style="width:${big * 0.75}px;height:${big * 0.75}px;left:${W - big * 0.45}px;top:${H - big * 0.45}px;background:radial-gradient(closest-side,rgba(200,16,46,.30),rgba(200,16,46,0))"></div>
  <div id="glowC" class="glow" style="width:${big * 0.6}px;height:${big * 0.6}px;left:${W * 0.5 - big * 0.3}px;top:${H * 0.45 - big * 0.3}px;background:radial-gradient(closest-side,rgba(126,166,255,.16),rgba(126,166,255,0))"></div>
  <div id="grid"></div>
  ${parts}
  <div id="vig"></div>
</div>`;
  tl.to('glowA', { x: big * 0.12, y: big * 0.08, duration: D / 2, ease: 'sine.inOut', yoyo: true, repeat: 1 }, 0);
  tl.to('glowB', { x: -big * 0.1, y: -big * 0.06, duration: D / 2, ease: 'sine.inOut', yoyo: true, repeat: 1 }, 0);
  tl.to('glowC', { scale: 1.25, duration: D / 2, ease: 'sine.inOut', yoyo: true, repeat: 1 }, 0);
  return html;
}

export const baseCSS = (W, H) => `
${fontCSS()}
html,body{margin:0;padding:0;background:${COL.ink};}
body{width:${W}px;height:${H}px;overflow:hidden;font-family:'Inter',sans-serif;color:#fff;-webkit-font-smoothing:antialiased;}
#root{position:relative;width:100%;height:100%;overflow:hidden;background:${COL.ink};}
#bg{position:absolute;inset:0;overflow:hidden;background:linear-gradient(160deg,#060f27 0%,#0b1a3d 48%,#081333 100%);}
.glow{position:absolute;border-radius:50%;}
#grid{position:absolute;inset:0;opacity:.07;background-image:linear-gradient(rgba(255,255,255,.6) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.6) 1px,transparent 1px);background-size:64px 64px;-webkit-mask-image:radial-gradient(ellipse at 50% 55%,#000 10%,transparent 70%);mask-image:radial-gradient(ellipse at 50% 55%,#000 10%,transparent 70%);}
.pt{position:absolute;display:block;border-radius:50%;background:#cfe0ff;}
#vig{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 45%,rgba(0,0,0,0) 45%,rgba(2,6,18,.62) 100%);}
.lm{display:flex;align-items:center;justify-content:center;background:linear-gradient(145deg,${COL.red2},#9e0b23);box-shadow:0 18px 50px rgba(200,16,46,.45),inset 0 1px 0 rgba(255,255,255,.35);}
.disp{font-family:'Inter Tight',sans-serif;}
.mono{font-family:'JetBrains Mono',monospace;}
`;

// ---------------------------------------------------------------- subtítulos animados palabra a palabra
export function captions(tl, timeline, o) {
  const { skip = [], maxChars = 42, cls = 'cap' } = o;
  let html = '';
  const chunks = [];
  for (const line of timeline.lines) {
    if (skip.includes(line.id)) continue;
    const toks = line.text.split(/\s+/);
    const ws = timeline.words.filter((w) => w.line === line.id);
    if (toks.length !== ws.length) throw new Error('alineación de palabras ' + line.id);
    let cur = [];
    const flush = () => { if (cur.length) chunks.push({ line: line.id, items: cur, lineEnd: line.end }); cur = []; };
    toks.forEach((tok, i) => {
      const len = cur.reduce((a, x) => a + x.tok.length + 1, 0);
      if (cur.length && len + tok.length > maxChars) flush();
      cur.push({ tok, s: ws[i].s, e: ws[i].e });
      if (/[.,:;?!…]$/.test(tok) && len + tok.length > maxChars * 0.45) flush();
    });
    flush();
  }
  chunks.forEach((c, i) => {
    const id = `cap${i}`;
    const st = c.items[0].s - 0.12;
    const next = chunks[i + 1];
    let en = Math.min(c.items[c.items.length - 1].e + 0.55, c.lineEnd + 0.45);
    if (next && next.items[0].s - 0.12 < en) en = next.items[0].s - 0.14;
    html += `<div id="${id}" class="${cls}"><div class="capin">${c.items.map((x, k) => `<span id="${id}w${k}" class="cw">${esc(x.tok)}</span>`).join(' ')}</div></div>`;
    tl.fromTo(id, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.24, ease: 'power3.out' }, st);
    c.items.forEach((x, k) => tl.to(`${id}w${k}`, { color: '#ffffff', duration: 0.12, ease: 'none' }, x.s));
    tl.to(id, { opacity: 0, y: -8, duration: 0.16, ease: 'power2.in' }, en);
    tl.set(id, { visibility: 'hidden' }, en + 0.17);
  });
  return html;
}

// ---------------------------------------------------------------- HTML del documento
export function doc({ id, W, H, D, css, body, code }) {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=${W}, height=${H}" />
<title>${id}</title>
<script src="assets/gsap.min.js"></script>
<style>
${css}
</style>
</head>
<body>
<div id="root" data-composition-id="${id}" data-start="0" data-width="${W}" data-height="${H}" data-duration="${D}">
${body}
</div>
<script>
const tl = gsap.timeline({ paused: true });
${code}
window.__timelines["${id}"] = tl;
</script>
</body>
</html>
`;
}
