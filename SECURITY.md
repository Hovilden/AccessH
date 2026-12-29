# Seguridad de AccessH

AccessH es un lanzador **local** para Windows. No tiene cuentas, servidores
propios, telemetría ni conexiones de red entrantes. Este documento resume el
modelo de seguridad de la versión **0.15.0** y cómo reportar problemas.

## Reportar una vulnerabilidad

No abras un issue público con detalles explotables. Usa
[GitHub Security Advisories](https://github.com/Hovilden/AccessH/security/advisories/new)
o contacta a Hovilden por sus canales oficiales
([linktr.ee/hovil](https://linktr.ee/hovil)). Se intentará responder y publicar
un parche lo antes posible.

## Modelo de confianza

- **Todo corre en tu PC.** Los datos viven en `%APPDATA%\accessh\`
  (`accessh-data.json`, `accessh-appcache.json`, `accessh-bounds.json`,
  `icons/`, `accessh-error.log`). Nada se envía a internet.
- **Sin contenido remoto.** La interfaz es estática y se sirve desde los
  recursos empaquetados de la app. La tipografía Manrope va incluida en el
  binario; no se cargan fuentes, scripts ni hojas de estilo de CDNs.
- **La webview es la única entrada de datos.** Aunque un script malicioso
  lograra ejecutarse dentro de la webview, el daño está acotado por las
  defensas siguientes.

## Defensas en 0.15.0

| Área | Medida |
|---|---|
| CSP y cabeceras | `default-src 'self'`, `script-src 'self'` (sin `unsafe-inline` ni `unsafe-eval`), `worker-src/frame-src/child-src/media-src/manifest-src 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'self'`; cabeceras `X-Content-Type-Options: nosniff`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()` y `<meta name="referrer" content="no-referrer">`. |
| Sin scripts inline | `index.html` no tiene `<script>` con código ni atributos `onclick`/`onload`; toda la lógica está en `utils.js`, `i18n.js`, `tauri-bridge.js` y `app.js`, y todos los eventos se enlazan con `addEventListener`. |
| Capacidades mínimas | La ventana `main` solo tiene `core:default`, permisos de ventana para arrastrar/maximizar/consultar estado y `dialog:allow-confirm`. No hay permisos de shell, fs, creación de ventanas ni diálogos de archivo/guardado desde JS (el selector de archivos pasa por un comando Rust con filtros). |
| Puente estricto | `tauri-bridge.js` rechaza cualquier comando que no esté en su lista blanca (`Canal desconocido`) y solo escucha eventos permitidos. |
| Enlaces externos | `open_external_url` exige **https**, longitud máxima 2048, sin credenciales, sin puertos personalizados y con dominio en la lista oficial (`github.com`, `linktr.ee`, `ko-fi.com`, `www.paypal.com`). El puente del frontend también rechaza cualquier URL que no sea https. `open_path` arbitrario fue eliminado; solo se puede abrir la carpeta `assets` empaquetada. |
| Lanzamiento de apps | `launch_app` y `launch_multiple` exigen que el destino esté guardado en las apps del usuario y que su formato sea permitido: ruta absoluta de Windows sin controles (≤ 4096), carpeta del shell conocida (`shell:AppsFolder\…`, Papelera, Documentos, Descargas, Escritorio, Imágenes, Música, Vídeos, Panel de control) o URI de juego (`steam://rungameid/<dígitos>`, `com.epicgames.launcher://apps/…`). Se rechazan rutas relativas y esquemas arbitrarios (`ms-msdt:`, `file:`, `http:`, …). Argumentos extra ≤ 2048 y lote máximo de 64. |
| Datos persistentes | `save_data` exige un objeto JSON con `apps`/`folders`/`settings` (máx. 32 MB, 5000 apps, 1000 carpetas), comprueba tipos y longitudes de `id`/`name`/`exePath`/`iconPath` y valida `exePath` e `iconPath` con las mismas reglas de lanzamiento/íconos; la escritura es atómica (temporal + rename). `ACCESSH_DATA_DIR` solo se respeta en builds debug: la build release elevada ignora variables de entorno para la carpeta de datos. |
| Registro | `log_error` limpia caracteres de control, acota a 2000 caracteres por línea y rota `accessh-error.log` al superar 512 KB. |
| Atajo global | Si el atajo nuevo es inválido u ocupa otra app, se mantiene registrado el anterior (antes se daba de baja primero y la app podía quedar sin atajo). |
| Fondo translúcido | La etiqueta de ventana debe ser `main` y el rectángulo/escala se validan (finitos y acotados); las capturas GDI y los cambios de WDA se serializan con `CAPTURE_LOCK`. Al ocultar/minimizar/cerrar/salir se suspende la captura antes de ocultar; `WDA_NONE` solo se aplica con la ventana visible, evitando el recuadro fantasma de DWM en Windows 11 26300+. |
| DevTools | La feature `devtools` ya no se compila en release: no hay F12 ni Inspeccionar en la versión distribuida (solo en builds debug). |
| Gatito de donación | El SVG y la animación van incluidos en `src/cat.js` (no se descarga nada de internet). Su menú solo abre los enlaces oficiales de Ko-fi y PayPal mediante `open_external_url` (validación http/https); el ajuste "Ocultar publicidad" lo desactiva por completo y no se muestra sobre modales. |
| Escapado | Todo texto dinámico pasa por `esc()` (escapa `& < > " '`). Las imágenes solo se aceptan si son `data:image/...`; los colores se normalizan a `#rrggbb` o `transparent`. |
| Imágenes del usuario | Las portadas, iconos y fondos se decodifican con `createImageBitmap`, se redimensionan en canvas y se recomprimen antes de guardarse; nunca se guardan rutas arbitrarias ni HTML/SVG del usuario. |
| Instancia única | `tauri-plugin-single-instance` evita ejecuciones duplicadas y trae la ventana existente al frente. |
| Ventana | Sin marco nativo (`decorations: false`), con instancia única y cierre/minimizar enviados a la bandeja; al ocultar se ocultan también el controller de WebView2 y la ventana, y al mostrar se restauran ambos; no se habilita drag & drop de archivos externos (`dragDropEnabled: false`). |

## Notas y límites conocidos

- **Ejecución como administrador.** AccessH se compila con manifiesto
  `requireAdministrator` (igual que la versión original) para poder lanzar
  apps elevadas y crear la tarea de inicio. Esto es una decisión de diseño de
  la app; si no necesitas esa función, puedes compilar con el manifiesto por
  defecto (`build.rs`) y usar las apps sin elevación.
- **Lanzar apps es lanzar código.** AccessH ejecuta las rutas, accesos directos
  y URIs que tú agregas al lanzador, con los permisos indicados. Agrega solo
  apps de confianza.
- **Extracción de iconos.** Algunos iconos se obtienen con PowerShell oculto
  (`-NoProfile -NonInteractive -ExecutionPolicy Bypass -File <script temporal>`)
  sobre rutas detectadas del sistema o elegidas por ti. Los scripts van
  empaquetados y no interpolan texto del usuario en su código. La Papelera de
  reciclaje ya no usa PowerShell: usa `SHQueryRecycleBinW` /
  `SHEmptyRecycleBinW` en proceso.
- **Fondo translúcido.** Mientras el modo translúcido con difuminado está
  activo, la ventana se excluye temporalmente de las capturas con
  `SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE)` y se toman capturas
  reducidas del escritorio para mostrarlo difuminado detrás de la interfaz.
  Esas capturas solo viven en memoria de la app y no se guardan en disco. Al
  desactivar el modo con la ventana visible se quita la exclusión
  (`WDA_NONE`); si la ventana está oculta o minimizada no se toca WDA (se
  restaura al volver a mostrarla), evitando el marco fantasma de DWM.
- **Log de errores.** `%APPDATA%\accessh\accessh-error.log` puede contener
  rutas y mensajes de error locales; no incluye tokens porque AccessH no
  maneja credenciales. Puedes abrirlo o borrarlo cuando quieras desde
  "Acerca de AccessH".
- **Instaladores.** Los instaladores se generan con Tauri (NSIS y MSI) y se
  publican junto a un archivo `SHA256SUMS.txt` en cada release de GitHub.
  Verifica el hash antes de ejecutar si descargas desde otro sitio.
