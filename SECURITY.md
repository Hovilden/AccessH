# Seguridad de AccessH

AccessH es un lanzador **local** para Windows. No tiene cuentas, servidores
propios, telemetría ni conexiones de red entrantes. Este documento resume el
modelo de seguridad de la versión **0.14.3** y cómo reportar problemas.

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

## Defensas en 0.14.3

| Área | Medida |
|---|---|
| CSP | `default-src 'self'`, `script-src 'self'` (sin `unsafe-inline` ni `unsafe-eval`), `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'self'` y `X-Content-Type-Options: nosniff`. |
| Sin scripts inline | `index.html` no tiene `<script>` con código ni atributos `onclick`/`onload`; toda la lógica está en `utils.js`, `i18n.js`, `tauri-bridge.js` y `app.js`, y todos los eventos se enlazan con `addEventListener`. |
| Capacidades mínimas | La ventana `main` solo tiene `core:default`, permisos de ventana para arrastrar/maximizar/consultar estado y `dialog:allow-confirm`. No hay permisos de shell, fs, creación de ventanas ni diálogos de archivo/guardado desde JS (el selector de archivos pasa por un comando Rust con filtros). |
| Puente estricto | `tauri-bridge.js` rechaza cualquier comando que no esté en su lista blanca (`Canal desconocido`) y solo escucha eventos permitidos. |
| Enlaces externos | `open_external_url` valida `http`/`https`, longitud máxima 2048, sin credenciales embebidas y sin caracteres de control. `open_path` arbitrario fue eliminado; solo se puede abrir la carpeta `assets` empaquetada. |
| Lanzamiento de apps | `launch_app` y `launch_multiple` validan ruta (≤ 4096, sin controles), argumentos extra (≤ 2048) y lote máximo de 64 elementos antes de llamar a `app-launcher`. |
| Datos persistentes | `save_data` exige un objeto JSON con `apps`/`folders`/`settings` y tamaño máximo de 32 MB; la escritura es atómica (temporal + rename). |
| Registro | `log_error` limpia caracteres de control, acota a 2000 caracteres por línea y rota `accessh-error.log` al superar 512 KB. |
| DevTools | La feature `devtools` ya no se compila en release: no hay F12 ni Inspeccionar en la versión distribuida (solo en builds debug). |
| Gatito de donación | El SVG y la animación van incluidos en `src/cat.js` (no se descarga nada de internet). Su menú solo abre los enlaces oficiales de Ko-fi y PayPal mediante `open_external_url` (validación http/https); el ajuste "Ocultar publicidad" lo desactiva por completo y no se muestra sobre modales. |
| Escapado | Todo texto dinámico pasa por `esc()` (escapa `& < > " '`). Las imágenes solo se aceptan si son `data:image/...`; los colores se normalizan a `#rrggbb` o `transparent`. |
| Imágenes del usuario | Las portadas, iconos y fondos se decodifican con `createImageBitmap`, se redimensionan en canvas y se recomprimen antes de guardarse; nunca se guardan rutas arbitrarias ni HTML/SVG del usuario. |
| Instancia única | `tauri-plugin-single-instance` evita ejecuciones duplicadas y trae la ventana existente al frente. |
| Ventana | Sin marco nativo (`decorations: false`), con instancia única y cierre/minimizar enviados a la bandeja; no se habilita drag & drop de archivos externos (`dragDropEnabled: false`). |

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
  ocultar la ventana o desactivar el modo se restaura la exclusión.
- **Log de errores.** `%APPDATA%\accessh\accessh-error.log` puede contener
  rutas y mensajes de error locales; no incluye tokens porque AccessH no
  maneja credenciales. Puedes abrirlo o borrarlo cuando quieras desde
  "Acerca de AccessH".
- **Instaladores.** Los instaladores se generan con Tauri (NSIS y MSI) y se
  publican junto a un archivo `SHA256SUMS.txt` en cada release de GitHub.
  Verifica el hash antes de ejecutar si descargas desde otro sitio.
