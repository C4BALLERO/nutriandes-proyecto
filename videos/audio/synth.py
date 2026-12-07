"""Síntesis de música y efectos 100 % propios (numpy). Sin muestras ni licencias de terceros.
Uso: python synth.py demo|promo|sfx
"""
import sys, json, wave, pathlib
import numpy as np

SR = 48000
HERE = pathlib.Path(__file__).parent
rng = np.random.default_rng(20261207)


def save(path, x):
    x = np.asarray(x, dtype=np.float32)
    if x.ndim == 1: x = np.stack([x, x], 1)
    pk = np.max(np.abs(x)) or 1
    x = x / pk * 0.89
    with wave.open(str(path), 'w') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype(np.int16).tobytes())


def hz(n): return 440.0 * 2 ** ((n - 69) / 12)
def env_adsr(n, a, d, s, r, sus):
    a, d, r = int(a * SR), int(d * SR), int(r * SR)
    e = np.full(n, s, np.float32)
    e[:a] = np.linspace(0, 1, a, False) if a else e[:a]
    e[a:a + d] = np.linspace(1, s, d, False)[:max(0, min(d, n - a))]
    if r and n > r: e[-r:] *= np.linspace(1, 0, r)
    return e


def pad(notes, dur, amp=0.12, bright=6):
    n = int(dur * SR); t = np.arange(n) / SR; L = np.zeros(n, np.float32); R = np.zeros(n, np.float32)
    for k, m in enumerate(notes):
        f = hz(m)
        for h in range(1, bright + 1):
            a = amp / h ** 1.35
            for det, pan in ((-0.11, 0.2), (0.09, 0.8)):
                ph = rng.uniform(0, 2 * np.pi)
                s = a * np.sin(2 * np.pi * f * h * (1 + det / 1200 * 100 / 100) * t + ph + 0.6 * np.sin(2 * np.pi * 0.21 * t + k))
                L += s * (1 - pan); R += s * pan
    e = env_adsr(n, min(1.2, dur * 0.4), 0.5, 0.85, min(1.4, dur * 0.4), 0.85)
    return np.stack([L * e, R * e], 1)


def pluck(m, dur=0.5, amp=0.16):
    n = int(dur * SR); t = np.arange(n) / SR; f = hz(m); x = np.zeros(n, np.float32)
    for h in range(1, 9):
        x += amp / h ** 1.1 * np.sin(2 * np.pi * f * h * t) * np.exp(-t * (5 + h * 4.5))
    x *= np.minimum(1, t / 0.003)
    return x


def kick(amp=0.9):
    n = int(0.55 * SR); t = np.arange(n) / SR
    f = 46 + 110 * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return amp * np.sin(ph) * np.exp(-t * 7.5) + 0.15 * amp * rng.standard_normal(n) * np.exp(-t * 180)


def bandnoise(n, lo, hi):
    X = np.fft.rfft(rng.standard_normal(n)); fr = np.fft.rfftfreq(n, 1 / SR)
    X[(fr < lo) | (fr > hi)] = 0
    y = np.fft.irfft(X, n); return y / (np.max(np.abs(y)) or 1)


HAT = bandnoise(int(0.09 * SR), 6500, 16000) * np.exp(-np.arange(int(0.09 * SR)) / SR * 55)
SHAKER = bandnoise(int(0.12 * SR), 4000, 11000) * np.sin(np.linspace(0, np.pi, int(0.12 * SR))) ** 2


def bass(m, dur, amp=0.32):
    n = int(dur * SR); t = np.arange(n) / SR; f = hz(m)
    x = amp * (np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t) + 0.08 * np.sin(6 * np.pi * f * t))
    return x * env_adsr(n, 0.01, 0.2, 0.7, 0.08, 0.7)


def place(buf, x, t, gain=1.0, pan=0.5):
    i = int(t * SR)
    if i >= len(buf): return
    if x.ndim == 1: x = np.stack([x * (1 - pan) * 1.4142 * 0.7071 * 2 * 0.5 + 0 * x, x * pan * 2 * 0.5], 1) if pan != 0.5 else np.stack([x, x], 1)
    j = min(len(buf), i + len(x)); buf[i:j] += gain * x[:j - i]


def reverb(x, secs=2.6, mix=0.28, damp=3.2):
    n = int(secs * SR); t = np.arange(n) / SR
    ir = np.stack([rng.standard_normal(n), rng.standard_normal(n)], 1) * np.exp(-t * damp)[:, None]
    ir[:, :] *= np.linspace(1, 0.35, n)[:, None]  # menos agudos con el tiempo
    out = np.zeros_like(x)
    N = 1 << int(np.ceil(np.log2(len(x) + n)))
    for c in range(2):
        y = np.fft.irfft(np.fft.rfft(x[:, c], N) * np.fft.rfft(ir[:, c], N), N)[:len(x)]
        out[:, c] = y / (np.max(np.abs(y)) or 1) * np.max(np.abs(x[:, c]))
    return x * (1 - mix) + out * mix


def delay(x, secs, fb=0.38, reps=4):
    y = x.copy(); d = int(secs * SR)
    for k in range(1, reps + 1):
        y[k * d:] += (fb ** k) * x[:len(x) - k * d][:, ::-1] if k % 2 else (fb ** k) * x[:len(x) - k * d]
    return y


def lowpass_sweep(x, f0, f1):
    """Filtro de barrido por bloques (FFT por bloque)."""
    out = np.zeros_like(x); B = 4096; nb = int(np.ceil(len(x) / B))
    for b in range(nb):
        seg = x[b * B:(b + 1) * B]
        fc = f0 * (f1 / f0) ** (b / max(1, nb - 1))
        X = np.fft.rfft(seg, axis=0); fr = np.fft.rfftfreq(len(seg), 1 / SR)
        X *= (1 / np.sqrt(1 + (fr / fc) ** 4))[:, None]
        out[b * B:b * B + len(seg)] = np.fft.irfft(X, len(seg), axis=0)
    return out


# ------------------------------------------------------------------ DEMO
def demo():
    tl = json.loads((HERE / 'demo' / 'timeline.json').read_text(encoding='utf-8'))
    total = tl['total']; n = int(total * SR)
    bpm = 100; beat = 60 / bpm; bar = 4 * beat
    prog = [(62, [50, 57, 62, 64, 66, 69]), (59, [47, 54, 59, 62, 66, 69]), (55, [43, 50, 55, 59, 62, 66]), (57, [45, 52, 57, 61, 64, 69])]
    music = np.zeros((n + SR * 4, 2), np.float32); perc = np.zeros_like(music)
    nbars = int(total / bar) + 1
    for b in range(nbars):
        t0 = b * bar; root, ch = prog[(b // 2) % 4]
        if b % 2 == 0: place(music, pad(ch[1:], bar * 2 + 0.6, 0.05), t0, 1.0)
        if b >= 2:
            pat = [ch[2], ch[4], ch[3], ch[5], ch[4], ch[3], ch[5] + 12 if ch[5] < 72 else ch[5], ch[4]]
            for k, m in enumerate(pat):
                place(music, pluck(m + 12, 0.45, 0.07), t0 + k * beat / 2, 1.0)
        if b >= 4 and t0 < total - bar * 2:
            for k in range(4):
                place(music, bass(root - 12, beat * 0.9, 0.18), t0 + k * beat, 1.0)
                if k in (0, 2): place(perc, kick(0.55), t0 + k * beat)
            for k in range(8): place(perc, HAT * (0.10 if k % 2 else 0.05), t0 + k * beat / 2)
            for k in range(16): place(perc, SHAKER * 0.03, t0 + k * beat / 4)
    music = reverb(delay(music, beat * 0.75, 0.3, 3), 2.8, 0.33)
    mix = (music + perc * 0.9)[:n]
    fade_in = int(1.5 * SR); mix[:fade_in] *= np.linspace(0, 1, fade_in)[:, None]
    fo = int(3.5 * SR); mix[-fo:] *= np.linspace(1, 0, fo)[:, None] ** 1.5
    save(HERE / 'demo' / 'music.wav', mix)
    print('demo music', total)


# ------------------------------------------------------------------ PROMO
def promo():
    tl = json.loads((HERE / 'promo' / 'timeline.json').read_text(encoding='utf-8'))
    total = tl['total']; n = int(total * SR)
    starts = {l['id']: l['start'] for l in tl['lines']}
    reveal = starts['p05'] - 0.25      # golpe: "Por eso creamos NutriSCM"
    logo = starts['p12'] - 0.35        # golpe: logotipo final
    music = np.zeros((n + SR * 5, 2), np.float32); perc = np.zeros_like(music)
    # 1) Problema: dron grave + reloj que marca el tiempo (72 horas)
    drone = pad([38, 45, 50], reveal + 0.5, 0.06, 4)
    place(music, lowpass_sweep(drone, 300, 1400), 0.0)
    tick = bandnoise(int(0.04 * SR), 2500, 7000) * np.exp(-np.arange(int(0.04 * SR)) / SR * 140)
    t = 0.3
    while t < reveal - 1.2:
        place(perc, tick * (0.35 if int(t / 0.75) % 2 == 0 else 0.22), t); t += 0.75
    # subida de tensión hacia la revelación
    rl = 3.2; rn = int(rl * SR); rt = np.arange(rn) / SR
    riser = (bandnoise(rn, 800, 9000) * (rt / rl) ** 2.2)[:, None] * np.ones((1, 2))
    riser = lowpass_sweep(riser.astype(np.float32), 600, 12000) * 0.5
    sweep = 0.08 * np.sin(2 * np.pi * np.cumsum(110 + 330 * (rt / rl) ** 2) / SR) * (rt / rl) ** 2
    place(music, riser, reveal - rl); place(music, sweep, reveal - rl)
    # golpes cinematográficos
    def impact(amp=1.0):
        m = int(2.2 * SR); tt = np.arange(m) / SR
        f = 32 + 70 * np.exp(-tt * 9)
        boom = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 2.2)
        hit = bandnoise(m, 60, 3000) * np.exp(-tt * 9) * 0.5
        return amp * (boom + hit)
    place(perc, impact(1.0), 0.25); place(perc, impact(1.0), reveal); place(perc, impact(0.9), logo)
    # 2) Solución: pulso brillante, 112 BPM
    bpm = 112; beat = 60 / bpm; bar = 4 * beat
    prog = [(57, [45, 52, 57, 60, 64, 67]), (53, [41, 48, 53, 57, 60, 64]), (60, [48, 55, 60, 64, 67, 71]), (55, [43, 50, 55, 59, 62, 67])]
    b = 0; t0 = reveal
    while t0 < logo - 0.1:
        root, ch = prog[b % 4]
        place(music, pad(ch[1:], bar + 0.5, 0.045, 7), t0)
        for k in range(8):
            if t0 + k * beat / 2 < logo - 0.2:
                place(music, pluck(ch[[2, 4, 3, 5, 4, 3, 5, 4][k]] + 12, 0.4, 0.06), t0 + k * beat / 2)
        if b >= 1:
            for k in range(4):
                tk = t0 + k * beat
                if tk < logo - 0.3:
                    place(perc, kick(0.6), tk); place(music, bass(root - 12, beat * 0.85, 0.16), tk)
                    place(perc, HAT * 0.09, tk + beat / 2)
        b += 1; t0 += bar
    # 3) Cierre: acorde amplio y cola larga
    place(music, pad([45, 52, 57, 61, 64, 69, 73], total - logo + 1, 0.06, 7), logo)
    music = reverb(delay(music, beat * 0.75, 0.28, 3), 3.4, 0.38)
    perc = reverb(perc, 1.8, 0.18)
    mix = (music + perc)[:n]
    fo = int(2.2 * SR); mix[-fo:] *= np.linspace(1, 0, fo)[:, None] ** 1.5
    save(HERE / 'promo' / 'music.wav', mix)
    print('promo music', total, 'reveal', reveal, 'logo', logo)


# ------------------------------------------------------------------ SFX
def sfx():
    d = HERE / 'sfx'; d.mkdir(exist_ok=True)
    def wnd(n): return np.sin(np.linspace(0, np.pi, n)) ** 2
    # clic de interfaz
    n = int(0.05 * SR); t = np.arange(n) / SR
    save(d / 'click.wav', (0.6 * np.sin(2 * np.pi * 2300 * t) + 0.3 * np.sin(2 * np.pi * 4600 * t)) * np.exp(-t * 90))
    # tecla
    n = int(0.03 * SR); save(d / 'key.wav', bandnoise(n, 1500, 6000) * np.exp(-np.arange(n) / SR * 160))
    # whoosh (barrido de ruido con paneo)
    n = int(0.75 * SR); x = bandnoise(n, 300, 7000) * wnd(n) ** 1.3
    st = np.stack([x * np.linspace(1, 0.3, n), x * np.linspace(0.3, 1, n)], 1).astype(np.float32)
    save(d / 'whoosh.wav', lowpass_sweep(st, 900, 7000))
    # whoosh suave
    n = int(0.6 * SR); x = bandnoise(n, 200, 3500) * wnd(n) ** 1.6; save(d / 'swish.wav', np.stack([x * 0.8, x], 1))
    # pop / aparición de tarjeta
    n = int(0.18 * SR); t = np.arange(n) / SR; f = 600 + 900 * np.exp(-t * 40)
    save(d / 'pop.wav', np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 26))
    # brillo (campanas)
    n = int(1.6 * SR); t = np.arange(n) / SR; x = np.zeros(n)
    for k, m in enumerate([88, 93, 95, 100]):
        x += np.sin(2 * np.pi * hz(m) * t) * np.exp(-t * (3 + k)) * (t > k * 0.05)
    save(d / 'shimmer.wav', reverb(np.stack([x, x], 1).astype(np.float32), 1.5, 0.4))
    # alerta suave (dos tonos)
    n = int(0.5 * SR); t = np.arange(n) / SR
    x = np.sin(2 * np.pi * 880 * t) * (t < 0.18) + np.sin(2 * np.pi * 660 * t) * (t >= 0.2)
    save(d / 'alert.wav', x * np.exp(-((t % 0.2) * 12)))
    # confirmación (ding ascendente)
    n = int(0.7 * SR); t = np.arange(n) / SR
    x = np.sin(2 * np.pi * hz(84) * t) * np.exp(-t * 7) + 0.7 * np.sin(2 * np.pi * hz(91) * t) * np.exp(-(t - 0.09).clip(0) * 6) * (t > 0.09)
    save(d / 'success.wav', x)
    # golpe grave
    n = int(1.6 * SR); t = np.arange(n) / SR; f = 34 + 60 * np.exp(-t * 10)
    save(d / 'impact.wav', np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.8) + 0.3 * bandnoise(n, 80, 2500) * np.exp(-t * 12))
    # tic de texto
    n = int(0.025 * SR); t = np.arange(n) / SR; save(d / 'tick.wav', np.sin(2 * np.pi * 3200 * t) * np.exp(-t * 220))
    print('sfx ok')


{'demo': demo, 'promo': promo, 'sfx': sfx}[sys.argv[1]]()
