"""Prepara assets de las composiciones: recorta/convierte capturas, copia fuentes y GSAP.
Uso: python prep_assets.py   (desde videos/_tools/build)"""
import json, shutil, pathlib
from PIL import Image
V = pathlib.Path(__file__).resolve().parents[2]
CAP = V / 'capture'; NM = V / '_tools' / 'node_modules'
LOGIN = {'d01-login', 'd02-login-filled'}
meta = {}

LONG = chr(92) * 2 + '?' + chr(92)
def lp(src, dst):
    # rutas largas de Windows (>260 caracteres): prefijo extendido
    shutil.copy(LONG + str(src), LONG + str(dst))

for proj in ['nutriscm-demo', 'nutriscm-promo']:
    A = V / proj / 'assets'; (A / 'shots').mkdir(parents=True, exist_ok=True); (A / 'fonts').mkdir(exist_ok=True)
    for p in sorted(CAP.glob('*.png')):
        n = p.stem
        if n.startswith('_'): continue
        im = Image.open(p).convert('RGB')
        if n.startswith('m'):
            ox = 0; out = im
        else:
            ox = 180 if n in LOGIN else 0
            out = im.crop((ox * 2, 0, (ox + 1560) * 2, 2160))
        out.save(A / 'shots' / f'{n}.jpg', quality=91, optimize=True)
        meta[n] = {'ox': ox, 'kind': 'phone' if n.startswith('m') else 'desk'}
    for fam, ws in (('inter-tight', (500, 600, 700, 800)), ('inter', (400, 500, 600)), ('jetbrains-mono', (500,))):
        for w in ws:
            lp(NM / '@fontsource' / fam / 'files' / f'{fam}-latin-{w}-normal.woff2', A / 'fonts')
    lp(NM / 'gsap' / 'dist' / 'gsap.min.js', A)
json.dump(meta, open(V / '_tools' / 'build' / 'shots.json', 'w'), indent=1)
print('ok', len(meta))
