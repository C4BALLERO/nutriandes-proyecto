"""Genera los íconos de NutriSCM (adaptativo + heredado) en todas las densidades.

Uso: python tools/make_icons.py   (requiere Pillow)
"""
import math
import os
from PIL import Image, ImageDraw, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..'))
# Prefijo de ruta larga de Windows: la carpeta del proyecto puede pasar de 260 caracteres.
if os.name == 'nt' and not ROOT.startswith(chr(92) * 2):
    ROOT = chr(92) * 2 + '?' + chr(92) + ROOT
RES = os.path.join(ROOT, 'app', 'src', 'main', 'res')
S = 4096  # lienzo de trabajo = 108 dp
DENS = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
RED_A, RED_B = (224, 35, 63), (142, 11, 32)
NAVY = (15, 35, 80)


def k(v):  # unidades de diseño (lienzo 1024) a píxeles de trabajo
    return int(round(v * S / 1024))


def background():
    # Degradado diagonal rojo andino + franja de aguayo tenue abajo.
    g = Image.new('RGB', (256, 256))
    px = g.load()
    for y in range(256):
        for x in range(256):
            t = min(1, max(0, (x * 0.45 + y * 0.9) / (256 * 1.35)))
            px[x, y] = tuple(int(a + (b - a) * t) for a, b in zip(RED_A, RED_B))
    img = g.resize((S, S), Image.BICUBIC).convert('RGBA')
    over = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(over)
    y0, h = k(800), k(34)
    step = k(68)
    for i in range(-1, S // step + 2):
        cx = i * step + step // 2
        d.polygon([(cx, y0), (cx + h, y0 + h), (cx, y0 + 2 * h), (cx - h, y0 + 2 * h - h)], fill=(255, 255, 255, 46))
    d.rectangle([0, y0 - k(16), S, y0 - k(10)], fill=(255, 255, 255, 40))
    d.rectangle([0, y0 + 2 * h + k(10), S, y0 + 2 * h + k(16)], fill=(255, 255, 255, 40))
    return Image.alpha_composite(img, over)


def foreground():
    # Camión blanco centrado dentro de la zona segura (círculo de 66 dp).
    m = Image.new('L', (S, S), 0)
    d = ImageDraw.Draw(m)
    sc, cx, cy = 0.97, 512, 500

    def p(x, y):
        return (k(cx + (x - 512) * sc), k(cy + (y - 500) * sc))

    def rr(x0, y0, x1, y1, r, fill):
        a, b = p(x0, y0), p(x1, y1)
        d.rounded_rectangle([a, b], radius=k(r * sc), fill=fill)

    rr(236, 330, 566, 610, 34, 255)                      # caja de carga
    cab = [p(586, 410), p(706, 410), p(792, 512), p(792, 610), p(586, 610)]
    d.polygon(cab, fill=255)
    rr(586, 410, 640, 610, 20, 255)
    d.polygon([p(618, 446), p(690, 446), p(746, 512), p(618, 512)], fill=0)  # ventana
    # hoja (alimento) calada en la caja: lente entre dos arcos, girada 45°
    lx, ly, L, W = 401, 470, 112, 50
    R = (L * L + W * W) / (2 * W)
    upper, lower = [], []
    for i in range(41):
        t = -L + 2 * L * i / 40
        h = math.sqrt(max(0.0, R * R - t * t)) - (R - W)
        upper.append((t, -h))
        lower.append((t, h))
    ang = math.radians(-45)
    leaf = [p(lx + x * math.cos(ang) - y * math.sin(ang), ly + x * math.sin(ang) + y * math.cos(ang))
            for x, y in upper + lower[::-1]]
    d.polygon(leaf, fill=0)
    tip = lambda t: p(lx + t * math.cos(ang), ly + t * math.sin(ang))
    d.line([tip(-L - 34), tip(L - 34)], fill=255, width=k(14 * sc))     # nervio y tallo
    # ruedas con separación del chasis
    for wx in (338, 690):
        c = p(wx, 616)
        for r, f in ((80, 0), (58, 255), (24, 0)):
            rr_ = k(r * sc)
            d.ellipse([c[0] - rr_, c[1] - rr_, c[0] + rr_, c[1] + rr_], fill=f)
    img = Image.new('RGBA', (S, S), (255, 255, 255, 0))
    img.putalpha(m)
    # sombra suave para separar del fondo
    sh = Image.new('RGBA', (S, S), (60, 0, 10, 0))
    sh.putalpha(m.point(lambda v: v * 0.28).resize((S // 16, S // 16), Image.BILINEAR).resize((S, S), Image.BICUBIC))
    sh = ImageChops.offset(sh, 0, k(14))
    return Image.alpha_composite(sh, img)


def save(img, folder, name, size):
    out = os.path.join(RES, folder)
    os.makedirs(out, exist_ok=True)
    img.resize((size, size), Image.LANCZOS).save(os.path.join(out, name + '.png'), optimize=True)


def main():
    bg, fg = background(), foreground()
    full = Image.alpha_composite(bg, fg)
    # ícono heredado: centro de 72 dp del adaptativo
    c = S * 18 // 108
    legacy = full.crop((c, c, S - c, S - c))
    L = legacy.size[0]
    sq = Image.new('L', (L, L), 0)
    ImageDraw.Draw(sq).rounded_rectangle([0, 0, L - 1, L - 1], radius=int(L * 0.22), fill=255)
    ci = Image.new('L', (L, L), 0)
    ImageDraw.Draw(ci).ellipse([0, 0, L - 1, L - 1], fill=255)
    sq_icon, round_icon = legacy.copy(), legacy.copy()
    sq_icon.putalpha(sq)
    round_icon.putalpha(ci)
    for dname, f in DENS.items():
        folder = 'mipmap-' + dname
        save(bg, folder, 'ic_launcher_background', int(108 * f))
        save(fg, folder, 'ic_launcher_foreground', int(108 * f))
        save(sq_icon, folder, 'ic_launcher', int(48 * f))
        save(round_icon, folder, 'ic_launcher_round', int(48 * f))
    # vista previa para la documentación
    prev = Image.new('L', (S, S), 0)
    ImageDraw.Draw(prev).rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.22), fill=255)
    p = full.copy()
    p.putalpha(prev)
    p.resize((512, 512), Image.LANCZOS).save(os.path.join(ROOT, 'icono-512.png'), optimize=True)
    print('íconos listos')


if __name__ == '__main__':
    main()
