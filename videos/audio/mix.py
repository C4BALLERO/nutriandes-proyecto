"""Mezcla final: voz + música (con ducking bajo la voz) + efectos en los tiempos de la animación.
Uso: python mix.py demo|promo   ->  <proyecto>/assets/master.wav  (48 kHz estéreo, ~-16 LUFS)"""
import sys, json, wave, subprocess, pathlib
import numpy as np
SR = 48000
HERE = pathlib.Path(__file__).parent
which = sys.argv[1]
PROJ = HERE.parent / ('nutriscm-' + which)

def read(p):
    with wave.open(str(p)) as w:
        ch = w.getnchannels(); x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
    x = x.reshape(-1, ch)
    return np.repeat(x, 2, 1) if ch == 1 else x

tl = json.loads((HERE / which / 'timeline.json').read_text(encoding='utf-8'))
n = int(tl['total'] * SR)
voice = read(HERE / which / 'voice.wav')[:n]
music = read(HERE / which / 'music.wav')[:n]
out = np.zeros((n, 2), np.float32)
out[:len(voice)] += voice * 1.0
# ducking: envolvente según líneas de voz
env = np.ones(n, np.float32)
lo = 0.30 if which == 'demo' else 0.38
for l in tl['lines']:
    a, b = int((l['start'] - 0.25) * SR), int((l['end'] + 0.35) * SR)
    env[max(0, a):min(n, b)] = lo
k = int(0.25 * SR); c = np.concatenate([[0], np.cumsum(env, dtype=np.float64)])
idx = np.clip(np.arange(n) + k // 2, k, n); env = ((c[idx] - c[idx - k]) / k).astype(np.float32)
base = 0.42 if which == 'demo' else 0.55
out[:len(music)] += music * (base * env[:len(music), None])
ev = json.loads((HERE / which / 'events.json').read_text())
cache = {}
GAIN = {'click': 0.55, 'key': 0.35, 'pop': 0.45, 'swish': 0.5, 'whoosh': 0.55, 'shimmer': 0.5, 'impact': 0.85, 'success': 0.45, 'alert': 0.45, 'tick': 0.4}
for e in ev:
    s = e['s']
    if s not in cache: cache[s] = read(HERE / 'sfx' / f'{s}.wav')
    x = cache[s] * GAIN.get(s, 0.5) * e['g']
    i = int(e['t'] * SR)
    if i >= n: continue
    j = min(n, i + len(x)); out[i:j] += x[:j - i]
# limitador suave
out = np.tanh(out * 1.1) / np.tanh(1.1)
tmp = HERE / which / 'mix_raw.wav'
with wave.open(str(tmp), 'w') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.clip(out, -1, 1) * 32767).astype(np.int16).tobytes())
dst = PROJ / 'assets' / 'master.wav'
import shutil
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(tmp), '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '48000', '-ac', '2', str(dst)], check=True)
v = PROJ.parent / (PROJ.name + '-9x16') / 'assets'
if v.exists(): shutil.copy(dst, v / 'master.wav')
print(which, 'master ->', dst, len(ev), 'efectos')
