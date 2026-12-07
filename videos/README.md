# Videos NutriSCM: demo y comercial

Dos videos hechos con código a partir de la aplicación real NutriSCM + NutriERP.

| Archivo (`final/`) | Formato | Duración |
|---|---|---|
| `nutriscm-demo-16x9.mp4` | 1920×1080, H.264, 60 fps, AAC 48 kHz | 1:55,9 |
| `nutriscm-demo-9x16.mp4` | 1080×1920, H.264, 60 fps, AAC 48 kHz | 1:55,9 |
| `nutriscm-promo-16x9.mp4` | 1920×1080, H.264, 60 fps, AAC 48 kHz | 1:15,5 |
| `nutriscm-promo-9x16.mp4` | 1080×1920, H.264, 60 fps, AAC 48 kHz | 1:15,5 |

`final/` también tiene los subtítulos `.srt` de cada video y `GUIONES.md`, con los dos guiones y sus tiempos. Los subtítulos animados ya vienen dentro del video. Los `.srt` sirven para subirlos aparte a YouTube o LinkedIn.

## Estructura

```
videos/
├── capture/               capturas reales (Playwright) + capture.json (cajas de cada clic, trazo de la firma)
├── audio/
│   ├── guiones.json       textos y voces de la narración
│   ├── tts.py             narración (edge-tts) con tiempos por palabra
│   ├── timeline.py        coloca las líneas en el tiempo -> voice.wav + timeline.json
│   ├── synth.py           música y efectos sintetizados en código (numpy)
│   ├── mix.py             mezcla final: voz + música con ducking + efectos -> assets/master.wav (-16 LUFS)
│   ├── demo/ promo/       pistas intermedias
│   └── sfx/               efectos
├── _tools/
│   ├── capture.mjs        recorrido automático de la app (Playwright)
│   ├── runtime/           copias aisladas de las apps usadas para capturar
│   └── build/
│       ├── prep_assets.py recorta capturas, copia fuentes y GSAP a cada proyecto
│       ├── lib.mjs        fondo, tipografía, subtítulos palabra a palabra, utilidades
│       ├── stage.mjs      escenario 3D: ventanas, teléfono, cámara virtual, cursor, clics, focos, notas
│       ├── build-demo.mjs guion visual del demo (16:9 y 9:16)
│       ├── build-promo.mjs guion visual del comercial (16:9 y 9:16)
│       └── docs.py        GUIONES.md y .srt
├── nutriscm-demo/  nutriscm-demo-9x16/  nutriscm-promo/  nutriscm-promo-9x16/
│                          proyectos HyperFrames (index.html editable + assets/)
└── final/                 entregables
```

## Volver a generar todo

Requisitos: Node 18 o superior, Python 3.10 o superior con `numpy`, `Pillow` y `edge-tts`, FFmpeg en el PATH y Google Chrome.

```powershell
cd videos/_tools; npm install
```

1. Capturas (opcional: ya están en `capture/`). Levanta las copias aisladas en los puertos 18069 y 18070 y luego:
   ```powershell
   node videos/_tools/capture.mjs
   ```
2. Narración y tiempos:
   ```powershell
   cd videos/audio; python tts.py demo; python tts.py promo; python timeline.py demo; python timeline.py promo
   ```
3. Música y efectos:
   ```powershell
   cd videos/audio; python synth.py sfx; python synth.py demo; python synth.py promo
   ```
4. Composiciones y eventos de sonido:
   ```powershell
   cd videos/_tools/build; python prep_assets.py; node build-demo.mjs; node build-promo.mjs; python docs.py
   ```
   Si `prep_assets.py` se ejecutó antes de crear las carpetas `-9x16`, copia `nutriscm-demo/assets` a `nutriscm-demo-9x16/assets` (lo mismo para el promo).
5. Mezcla final:
   ```powershell
   cd videos/audio; python mix.py demo; python mix.py promo
   ```
6. Render (60 fps, calidad alta). Ejecuta en cada carpeta de proyecto:
   ```powershell
   npx hyperframes@0.8.136 render . --fps 60 --quality high -o r/o.mp4
   ```
   Usa un nombre de salida corto. En Windows, si la carpeta está muy anidada, el archivo temporal del render puede pasar de 260 caracteres y fallar con `ENAMETOOLONG`.
   Vista previa editable: `npx hyperframes@0.8.136 preview`.

Para cambiar textos, tiempos o encuadres, edita `build-demo.mjs` o `build-promo.mjs` y vuelve a correr los pasos 4 a 6. Los `index.html` generados también se pueden abrir y editar en HyperFrames Studio.

## Metodología

1. **Análisis del código**: se leyeron rutas, roles, reglas (RS-01 a RS-07), la cola sin señal (`public/m/m.js`) y la bitácora con huellas SHA-256 encadenadas (`src/security.js`). Cada afirmación del video sale de ahí.
2. **Ejecución aislada**: las dos apps corrieron en copias aparte (puertos 18069 y 18070) con datos de demostración. Los datos y el código originales no se tocaron.
3. **Captura real con Playwright**: 31 pantallas (escritorio a 2× y móvil a 3×) recorriendo el flujo completo. Se guardaron las coordenadas de cada clic y el trazo de la firma.
4. **Guiones**: uno para mostrar (demo) y otro para vender (comercial), con gancho en los primeros 3 s.
5. **Narración**: voces neuronales latinoamericanas con marcas de tiempo por palabra.
6. **Música y efectos**: compuestos y sintetizados en código, sin muestras de terceros.
7. **Composición**: HTML + GSAP en HyperFrames, con cámara virtual, profundidad 3D, cursor y ondas de clic, focos, notas de vidrio, tipografía cinética y subtítulos palabra a palabra.
8. **Versión vertical**: cada video tiene su propio encuadre 9:16 (zoom mayor y elementos reubicados), no un recorte.
9. **Control de calidad**: `lint` sin errores y revisión de cuadros clave en ambas orientaciones. Se corrigieron solapes, legibilidad y textos cortados.
10. **Exportación**: render a 60 fps con HyperFrames (Chrome + FFmpeg), H.264 + AAC, audio a -16 LUFS, y copia en `final/`.

## Licencias y avisos

- **Música y efectos**: sintetizados en este proyecto (`synth.py`). Son propios y no usan muestras ni librerías de audio de terceros.
- **Voz**: generada con el servicio de lectura de Microsoft Edge (`edge-tts`). Sirve para uso académico y para revisión interna. Para publicidad comercial, conviene regenerarla con Azure AI Speech, que tiene las mismas voces (`es-MX-DaliaNeural`, `es-MX-JorgeNeural`) bajo licencia comercial. Basta con cambiar `tts.py` y repetir los pasos 2, 5 y 6.
- **Fuentes**: Inter, Inter Tight y JetBrains Mono, bajo licencia SIL Open Font License (paquetes @fontsource).
- **GSAP**: licencia estándar gratuita de GSAP.
- **Íconos**: trazos estilo Lucide (licencia ISC), redibujados en SVG.
- Todo lo que aparece en pantalla son capturas de la aplicación real con datos de demostración. No hay funciones inventadas.
