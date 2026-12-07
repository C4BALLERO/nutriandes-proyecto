---
workflow: product-launch-video
flow: automation
storyboard: no
message: "NutriSCM conecta la cadena láctea de punta a punta sobre NutriERP, y se puede ver funcionando"
angle: show-it-as-is (site tour of the real app)
destination: [youtube, tiktok-reels-shorts]
aspect: [16:9 1920x1080, 9:16 1080x1920]
fps: 60
language: es-419
audience: gerencia y jefaturas de una empresa láctea; docente y evaluadores
length: 90-110s
voice: es-MX-DaliaNeural (edge-tts)
music: procedural, owned (calm modern electronic)
captions: animated, word-level
---
## Intent
Video demo (mostrar): recorrido real por NutriSCM y su integración con NutriERP, con cursor, clics, zooms y transiciones. Solo funciones reales, capturadas con Playwright sobre la app en ejecución.

## Decisions (autonomous run, receipts)
- Route product-launch-video, show-it intent: el pedido pide "navegación real" y "no funcionalidades ficticias".
- Capture: Playwright sobre instancias aisladas (18069/18070) para no tocar los datos del usuario; `hyperframes capture` no aplica porque la app exige sesión.
- Voice: edge-tts es-MX-DaliaNeural (HeyGen sin sesión; Kokoro sin dependencias y sin voz latinoamericana).
- Music/SFX: sintetizados en código (propiedad plena, sin licencias de terceros).
- Design: identidad andina de la app (azul #1d3f91, blanco, rojo #c8102e, franja de aguayo) sobre escenario oscuro premium.
