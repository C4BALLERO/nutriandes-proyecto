"""Genera GUIONES.md y subtítulos .srt en videos/final a partir de los timelines de voz."""
import json, pathlib
V = pathlib.Path(__file__).resolve().parents[2]; F = V / 'final'; F.mkdir(exist_ok=True)
def tc(t, sep=','):
    h, r = divmod(t, 3600); m, s = divmod(r, 60)
    return f"{int(h):02d}:{int(m):02d}:{int(s):02d}{sep}{int(round((s % 1) * 1000)) % 1000:03d}"
def mmss(t): return f"{int(t // 60)}:{t % 60:05.2f}"
md = ['# Guiones de narración · NutriSCM', '',
      'Español latinoamericano. Voz neuronal de Microsoft Edge (edge-tts). Tiempos medidos sobre el audio final.', '']
for which, title, voice in (('demo', 'Video 1 · Demo de producto (115,9 s)', 'es-MX-DaliaNeural, -4 % velocidad'),
                            ('promo', 'Video 2 · Comercial (75,5 s)', 'es-MX-JorgeNeural, -8 % velocidad')):
    tl = json.loads((V / 'audio' / which / 'timeline.json').read_text(encoding='utf-8'))
    md += [f'## {title}', '', f'Voz: {voice}.', '', '| Inicio | Fin | Línea |', '|---|---|---|']
    md += [f"| {mmss(l['start'])} | {mmss(l['end'])} | {l['text']} |" for l in tl['lines']]
    md.append('')
    srt = []
    for i, l in enumerate(tl['lines'], 1):
        srt += [str(i), f"{tc(l['start'])} --> {tc(l['end'] + 0.25)}", l['text'], '']
    for suf in ('16x9', '9x16'):
        (F / f'nutriscm-{which}-{suf}.srt').write_text('\n'.join(srt), encoding='utf-8')
(F / 'GUIONES.md').write_text('\n'.join(md), encoding='utf-8')
print('ok')
