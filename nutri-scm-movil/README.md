# NutriSCM para Android

App instalable (APK) para el **recolector** y el **transportista** de NutriAndes S.R.L. Es la misma app móvil de NutriSCM (`/m/`), ahora como aplicación de Android con ícono propio.

| | |
|---|---|
| Archivo | `dist/NutriSCM-1.0.0.apk` (≈ 230 KB) |
| Paquete | `bo.com.nutriandes.scm` |
| Android | 7.0 o superior (API 24), compilada para Android 15 (API 35) |
| Permisos | Internet y estado de la red. Nada más. |
| Firma | APK Signature Scheme v2 y v3 |

## Cómo funciona

- La app abre `http://<servidor>:8070/m/` dentro de una vista web nativa. Todo lo de la versión web sigue igual: inicio de sesión, acopio en finca, registro de frío, entrega con firma (POD) y la cola sin conexión.
- Sin señal, los registros se guardan en el teléfono y se envían solos cuando vuelve la conexión, igual que en el navegador.
- La dirección del servidor se guarda en el teléfono. Se pide la primera vez y se cambia en cualquier momento: mantenga presionado el ícono de la app y elija **Cambiar servidor**.
- Si el servidor no responde, aparece una pantalla con el error, el botón **Reintentar** y la opción de cambiar la dirección.
- Los enlaces a otros sitios se abren en el navegador del teléfono.
- La aplicación NutriSCM original no se modificó.

## Instalar y probar

1. **Inicie NutriSCM en la computadora**:
   ```powershell
   cd nutri-scm-app; npm start
   ```
2. **Busque la IP de la computadora**. Use la «Dirección IPv4» del adaptador Wi-Fi, por ejemplo `192.168.1.20`:
   ```powershell
   ipconfig
   ```
3. **Permita el puerto 8070 en el firewall de Windows**. Ejecute esto una sola vez, en PowerShell como administrador:
   ```powershell
   New-NetFirewallRule -DisplayName "NutriSCM 8070" -Direction Inbound -Protocol TCP -LocalPort 8070 -Action Allow -Profile Private
   ```
   La red Wi-Fi debe estar marcada como **Privada** en Windows.
4. **Copie el APK al teléfono** (cable USB, Drive o WhatsApp) y ábralo. Android pedirá permitir *instalar apps desconocidas* para esa app: acéptelo.
   Con depuración USB activada, también puede usar:
   ```powershell
   adb install -r nutri-scm-movil\dist\NutriSCM-1.0.0.apk
   ```
5. **Abra NutriSCM** en el teléfono, escriba `192.168.1.20:8070` (con su IP) y toque **Conectar**. El teléfono debe estar en la misma red Wi-Fi que la computadora.
6. **Ingrese** con un usuario de prueba. La contraseña de todos es `NutriSCM-2026`:
   - `recolector`: Pedro Rojas, registro de acopio en finca.
   - `transportista`: Juan Mamani, cadena de frío y entrega con firma.

Para probar el modo sin conexión, active el modo avión con la app abierta, registre algo y vuelva a conectar. El registro se envía solo.

## Volver a compilar

Requisitos:

- JDK 17 o superior.
- Android SDK con `platforms;android-35` y `build-tools;35.0.0`, en `%LOCALAPPDATA%\Android\Sdk` o en la ruta de `ANDROID_HOME`.

No hace falta Gradle ni Android Studio.

```powershell
cd nutri-scm-movil; powershell -ExecutionPolicy Bypass -File build.ps1 -VersionName 1.0.1 -VersionCode 2
```

El script compila los recursos, el código Java y el dex, empaqueta, alinea, firma y verifica la firma. El APK queda en `dist/`.

Para una actualización, suba `-VersionCode` y mantenga la misma llave de firma. Así Android la instala encima de la versión anterior sin borrar los datos.

Para cambiar los íconos, edite `tools/make_icons.py` y ejecútelo (requiere Pillow).

### Llave de firma

- La primera compilación crea `nutriscm-release.jks` y `keystore.properties` con una contraseña aleatoria.
- Guarde los dos archivos en un lugar seguro.
- No los publique: quien los tenga puede firmar actualizaciones de la app.
- Si se pierden, las versiones nuevas no se podrán instalar encima de las anteriores.

## Estructura

```
nutri-scm-movil/
├── app/src/main/
│   ├── AndroidManifest.xml
│   ├── java/bo/com/nutriandes/scm/MainActivity.java   vista web, servidor configurable, errores, atrás
│   ├── assets/setup.html                              pantalla de servidor y de error (funciona sin red)
│   └── res/                                           tema azul marino, íconos, atajo, red local por HTTP
├── tools/make_icons.py                                genera los íconos en todas las densidades
├── build.ps1                                          compilación y firma
├── icono-512.png                                      ícono en alta resolución
└── dist/NutriSCM-1.0.0.apk
```

## Seguridad y producción

- El servidor de la demo usa HTTP en la red local, así que la app permite tráfico sin cifrar (`res/xml/network_security_config.xml`).
- En producción, publique NutriSCM con HTTPS y cambie `cleartextTrafficPermitted` a `false`.
- La pantalla de configuración solo acepta órdenes (`nscm://`) desde la propia app. Las páginas del servidor no pueden cambiar la dirección guardada.
- La app no tiene acceso a archivos ni a contenido del teléfono.
- Las cookies de terceros están bloqueadas.
