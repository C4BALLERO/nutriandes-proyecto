# NutriERP — NutriAndes S.R.L.

Implementación ligera de NutriERP basada en el informe *ERP – Fase de Implementación*.
Cubre las tres áreas (Operaciones, Ventas, Finanzas) y las reglas RN-01 a RN-08,
sin Odoo: Node.js 20+ y cero dependencias.

## Arranque

Requisito: Node.js 20 o superior. En Windows basta con doble clic en `iniciar.bat`
(abre el navegador en http://localhost:8069). Desde la terminal:

```bash
node server.js          # http://localhost:8069
npm test                # pruebas de las reglas
node ventasmart_client.js 1 2 50   # cliente VentaSmart (caso con mora)
node ventasmart_client.js 2 2 30   # cliente VentaSmart (caso con crédito)
```

Los datos se guardan en `data/db.json`. Para volver a la demo: Ajustes ▸ «Reiniciar datos de demostración»,
o borrar `data/db.json`.

## Roles

El selector «Rol» (arriba a la derecha) simula los grupos del informe. El servidor aplica los permisos
con la cabecera `X-Role`:

| Rol | Puede |
|---|---|
| Calidad (analista) | Registrar, aprobar y rechazar certificados |
| Almacén / Jefe de almacén | Recepción, POD, validar entregas, planes de despacho; el jefe también produce |
| Preventista | Crear y confirmar pedidos (sin excepción de crédito) |
| Jefe de ventas | Autorizar excepciones de crédito, editar políticas de clientes |
| Facturación / Contabilidad | Facturar, cobrar, enviar a facturación electrónica |
| Administrador | Todo, más Ajustes y acciones programadas |

## Recorrido sugerido (escenarios PF del informe)

1. **Calidad**: abrir CL/2026/0001 (LC-2611-001) ▸ Aprobar → Liberado. CL/2026/0002 no conforme ▸ Rechazar con motivo.
2. **Pedidos**: S00001 (Hipermaxi, 70 días de mora) → bloqueado. Como Jefe de ventas ▸ Autorizar excepción ▸ Confirmar.
   La reserva toma YG-2611-B (vence antes) por FEFO.
3. **Entregas**: intentar validar sin POD → rechazo. Escribir receptor, firmar en pantalla, guardar, validar.
4. **Planes de despacho**: crear plan Cochabamba Norte ▸ Cargar órdenes ▸ Consolidar carga.
5. **Facturas**: desde el pedido ▸ Crear factura ▸ Publicar (asiento con IVA 13 % e IT 3 %).
   En Ajustes poner la URL `http://localhost:8069/sin-mock` y enviar a facturación electrónica → CUF.
6. **Cobranza**: antigüedad de saldos (cartera inicial 19.340 Bs.).
7. **Producción**: producir yogur → costo real (materiales + centro de trabajo + indirectos), lote nuevo en Cuarentena.

## Funciones adicionales (mejoras de la sección 9.4)

- **Mermas y vencimientos**: valor en riesgo (lotes sobre el % de vida útil), lotes vencidos o rechazados
  pendientes de baja e historial de bajas valorizado. Solo el Jefe de almacén da de baja, y solo lotes
  vencidos o rechazados sin reservas. FEFO nunca reserva lotes vencidos.
- **Trazabilidad por lote** (Lotes ▸ clic en un lote): origen (producción y leche consumida), certificados,
  bajas y clientes a los que se entregó, con entrega, pedido y factura. Etiqueta de lote imprimible.
- **Aviso al preventista** cuando su pedido queda bloqueado por crédito (sin repetir el aviso).
- **Reintento automático** de facturas «Pendiente de respuesta» en la acción programada diaria.
- **Panel con gráficos**: ventas de 14 días, cartera por tramo de mora y stock por estado de calidad.
- **Búsqueda y exportación CSV** (compatible con Excel) en lotes, clientes, pedidos, facturas, antigüedad y mermas.
- **Impresión**: factura, hoja de carga del plan de despacho (con casillas y firmas) y etiquetas de lote.
- **Altas**: nuevo cliente (valida NIT y duplicados) y nueva ruta de reparto.

## Integración con NutriSCM (módulo puente)

`src/bridge.js` cumple el papel del addon `nutri_scm_bridge` del diseño:

- **Lectura:** `GET /api/bridge/snapshot`, `GET /api/bridge/events?after=N`, `GET /api/bridge/lots/:id/trace`.
- **Borradores que crea NutriSCM:** `POST /api/bridge/receipt-drafts`, `production-drafts`, `purchase-drafts`,
  `review-requests` y `pod`. Exigen la cabecera `X-Api-Key` y una `Idempotency-Key`.
- **Confirmación en NutriERP:** menú *Integración NutriSCM*; cada borrador pasa por RN-01, RN-02 y RN-08.
- **Eventos firmados:** `lot.created`, `lot.quality`, `production.done`, `order.confirmed`, `picking.done`,
  `lot.scrapped` y `purchase.confirmed` se envían a NutriSCM con firma HMAC-SHA256 y reintentos.

## Estructura

```
server.js            Servidor HTTP + API REST
src/rules.js         Reglas de negocio RN-01..RN-08, despacho, facturación, cobranza, cron
src/seed.js          Datos de demostración
public/              Cliente web (HTML/CSS/JS sin dependencias)
src/bridge.js        Módulo puente con NutriSCM (API, borradores, eventos firmados)
public/icons.js      Iconos SVG embebidos estilo Lucide (licencia ISC); funcionan sin internet
iniciar.bat          Arranque en Windows con doble clic
test/rules.test.js   Pruebas (node:test)
ventasmart_client.js Cliente de integración de ejemplo
```

## Límites

- La pasarela `/sin-mock` es simulada: no calcula un CUF real ni emite ante el SIN.
- Los roles se eligen en pantalla; no hay inicio de sesión. Para producción hace falta autenticación real.
- El plan de cuentas usa códigos de referencia, no el `l10n_bo` completo de Odoo.
