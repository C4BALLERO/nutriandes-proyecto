# NutriSCM — Cadena de suministro de NutriAndes integrada con NutriERP

NutriSCM gestiona lo que NutriERP no cubre: el acopio de leche y los productores, el pronóstico y la
propuesta de producción, la vida útil y los insumos, la distribución con control de frío y la
trazabilidad con retiro de producto. Aplica las reglas RS-01 a RS-08 sin reemplazar las reglas
RN-01 a RN-08 del ERP: NutriSCM **propone borradores** y NutriERP los confirma.

## Arranque

Requisito: Node.js 20 o superior. Sin dependencias externas.

1. Inicie NutriERP (carpeta `nutri-erp`): `node server.js` → http://localhost:8069
2. Inicie NutriSCM (esta carpeta): `node server.js` → http://localhost:8070 (móvil: http://localhost:8070/m/)

En Windows, `iniciar.bat` de la carpeta de código arranca ambos.

### Usuarios de demostración

Todos usan la contraseña de prueba **NutriSCM-2026** (cámbiela antes de cualquier uso real).

| Usuario | Rol | Dónde trabaja |
|---|---|---|
| admin | Administrador | Web, todo |
| gerencia | Gerencia | Torre de control y bitácora |
| planificador | Planificador | Planificación, insumos |
| acopio | Encargado de acopio | Productores, recolecciones, liquidación |
| calidad | Calidad | Liberar viajes detenidos, trazabilidad y retiro |
| despacho | Jefe de despacho | Viajes, paradas, insumos |
| transportista | Transportista | App móvil `/m/`: frío y POD |
| recolector | Recolector | App móvil `/m/`: registro en finca |

## Pruebas

```bash
npm test          # 17 pruebas de reglas, pronóstico y seguridad
```

## Variables de entorno

| Variable | Uso | Valor de prueba por defecto |
|---|---|---|
| `PORT` | Puerto de NutriSCM | 8070 |
| `NUTRI_ERP_URL` | Dirección de NutriERP | http://localhost:8069 |
| `NUTRI_BRIDGE_KEY` | Clave de la API puente (igual en ambos sistemas) | demo-bridge-key |
| `NUTRI_WEBHOOK_SECRET` | Secreto HMAC de los eventos (igual en ambos) | demo-webhook-secret |
| `NUTRI_SCM_KEY` | Clave de cifrado de CI y cuenta bancaria | demo-field-key |

Los valores por defecto son solo para la demostración. En producción se definen por variable de entorno.

## Estructura

```
server.js           Servidor HTTP, sesiones, permisos y webhook de eventos
src/rules.js        Módulos M1 a M6 y reglas RS-01 a RS-08
src/forecast.js     Pronóstico (ingenuo estacional y suavizamiento exponencial) con selección por WAPE
src/erp.js          Adaptador ERP: caché del snapshot y bandeja de salida con idempotencia y reintentos
src/security.js     scrypt, bloqueo por intentos, AES-256-GCM, bitácora encadenada, HMAC
src/seed.js         Datos de demostración
public/             Web de oficina
public/m/           App móvil sin conexión (recolector y transportista)
test/scm.test.js    Pruebas automáticas
```

Iconos: estilo Lucide (licencia ISC), embebidos.
