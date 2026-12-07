"""Coloca cada línea del guion en el tiempo y arma la pista de voz completa.
Uso: python timeline.py demo|promo  ->  <which>/timeline.json y <which>/voice.wav
"""
import json, sys, pathlib, wave
import numpy as np

HERE = pathlib.Path(__file__).parent
which = sys.argv[1]
lines = json.loads((HERE / which / 'lines.json').read_text(encoding='utf-8'))
SR = 48000

# Silencio antes de cada línea (s). Pausas más largas donde hay cambio de escena.
GAPS = {
    'demo': {'d01': 1.2, 'd04': 0.6, 'd06': 0.4, 'd07': 0.6, 'd09': 0.55, 'd10': 0.6, 'd11': 0.5, 'd12': 0.6, 'd13': 0.5, 'd14': 0.8, '_': 0.32, 'tail': 2.6},
    'promo': {'p01': 0.9, 'p02': 0.55, 'p05': 1.5, 'p06': 0.35, 'p07': 0.8, 'p11': 0.7, 'p12': 1.2, 'p13': 0.45, '_': 0.5, 'tail': 2.8},
}[which]


def read(p):
    with wave.open(str(p)) as w:
        return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768


t = 0.0
items = []
for ln in lines:
    t += GAPS.get(ln['id'], GAPS['_'])
    items.append({**ln, 'start': round(t, 3), 'end': round(t + ln['dur'], 3)})
    t += ln['dur']
total = round(t + GAPS['tail'], 2)
voice = np.zeros(int(total * SR) + SR, dtype=np.float32)
for it in items:
    x = read(HERE / which / f"{it['id']}.wav")
    # recorta silencios de borde del TTS y aplica fundidos cortos
    i0 = int(it['start'] * SR)
    fade = int(0.01 * SR)
    x[:fade] *= np.linspace(0, 1, fade); x[-fade:] *= np.linspace(1, 0, fade)
    voice[i0:i0 + len(x)] += x
voice = voice[:int(total * SR)]
pk = np.max(np.abs(voice)) or 1
voice = voice / pk * 0.89  # normaliza a -1 dBFS aprox.
with wave.open(str(HERE / which / 'voice.wav'), 'w') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((voice * 32767).astype(np.int16).tobytes())
words = [{'w': wd['w'], 's': round(it['start'] + wd['s'], 3), 'e': round(it['start'] + wd['e'], 3), 'line': it['id']} for it in items for wd in it['words']]
json.dump({'total': total, 'lines': [{k: it[k] for k in ('id', 'text', 'start', 'end', 'dur')} for it in items], 'words': words},
          open(HERE / which / 'timeline.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(which, 'total', total)
for it in items: print(f"  {it['id']} {it['start']:7.2f} → {it['end']:7.2f}")
