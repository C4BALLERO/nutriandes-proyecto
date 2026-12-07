"""Narración: genera un WAV por línea del guion y las marcas de tiempo de cada palabra.
Uso: python tts.py demo|promo
Voz: Microsoft Edge Neural TTS (edge-tts). Para uso comercial, regenerar con Azure Speech (mismas voces).
"""
import asyncio, json, subprocess, sys, pathlib
import edge_tts

HERE = pathlib.Path(__file__).parent
which = sys.argv[1]
cfg = json.loads((HERE / 'guiones.json').read_text(encoding='utf-8'))[which]
out = HERE / which
out.mkdir(exist_ok=True)


async def one(lid, text):
    mp3 = out / f'{lid}.mp3'
    words = []
    com = edge_tts.Communicate(text, cfg['voice'], rate=cfg['rate'], pitch=cfg['pitch'], boundary='WordBoundary')
    with open(mp3, 'wb') as f:
        async for ch in com.stream():
            if ch['type'] == 'audio':
                f.write(ch['data'])
            elif ch['type'] == 'WordBoundary':
                words.append({'w': ch['text'], 's': ch['offset'] / 1e7, 'e': (ch['offset'] + ch['duration']) / 1e7})
    wav = out / f'{lid}.wav'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(mp3), '-ar', '48000', '-ac', '1', str(wav)], check=True)
    dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(wav)], capture_output=True, text=True).stdout)
    return {'id': lid, 'text': text, 'dur': round(dur, 3), 'words': words}


async def main():
    res = []
    for lid, text in cfg['lines']:
        r = await one(lid, text)
        res.append(r)
        print(lid, r['dur'], len(r['words']))
    (out / 'lines.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')

asyncio.run(main())
