# NutriAndes S.R.L.: NutriERP, NutriSCM y PETI

Proyecto académico (UNIVALLE). Equipo: Nicole Patiño y Joel Illanes.

| Carpeta | Contenido |
|---|---|
| `nutri-erp/` | NutriERP: ERP web (Node.js), puerto 8069 |
| `nutri-scm-app/` | NutriSCM: cadena de suministro web y app móvil `/m/` (recolector y transportista), puerto 8070. Se integra con NutriERP mediante la API puente |
| `nutri-scm-movil/` | App Android (APK) de NutriSCM para recolector y transportista. Ver su `README.md` |
| `nutri-scm/` | Documento de diseño de NutriSCM y figuras |
| `peti/` | Borrador del PETI y figuras |
| `entrega-final/` | Entrega final: PETI, documento de análisis, diseño e implementación, código, evidencias y anexos |
| `videos/` | Video demo y comercial (16:9 y 9:16), con guiones, subtítulos y todo lo necesario para volver a generarlos. Ver `videos/README.md` |

## Iniciar las aplicaciones

Requiere Node.js 20 o superior.

**Con un clic:** abra `INICIAR_NutriAndes.bat`. Inicia NutriERP y NutriSCM en sus propias ventanas, espera a que respondan, los abre en el navegador y muestra la dirección para el teléfono. Para detenerlos, cierre esas dos ventanas.

A mano, en dos terminales:

```powershell
cd nutri-erp; npm start
```

```powershell
cd nutri-scm-app; npm start
```

- NutriERP: http://localhost:8069
- NutriSCM: http://localhost:8070
- App móvil: http://localhost:8070/m/

Todos los usuarios de demostración usan la contraseña de prueba `NutriSCM-2026`. Los datos se crean desde `src/seed.js` la primera vez que arranca cada app.

## Archivos del release

Algunos archivos superan el límite de tamaño de GitHub y no están en el repositorio. Se descargan desde **Releases**:

- Los cuatro videos finales en MP4.
- `NutriAndes_Entrega_Final.zip`.
- `NutriERP_entrega.zip`.
- El APK de Android.

No están en el repositorio:

- La llave de firma del APK (`*.jks`, `keystore.properties`).
- `node_modules/`.
- Los datos de ejecución (`data/`).
