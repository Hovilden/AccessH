# AccessH 0.15.0 — Ventana fantasma corregida, ventana transparente robusta y seguridad reforzada

Base: **0.14.5**. Esta entrega nace de analizar el Crimson.Hov más reciente
(**0.99.2**, con la corrección de la ventana transparente de 0.98.0–0.98.2) y
de reproducir en esta PC (Windows 11 26300) el recuadro fantasma que dejaba
AccessH al ocultarse o minimizarse con el fondo translúcido. Además se
corrigieron carreras del fondo translúcido, se endurecieron los comandos que
reciben datos de la webview y se arreglaron varios bugs de lanzamiento y del
atajo global.

## 1. Ventana fantasma al volver al escritorio (Win+D / minimizar / ocultar / salir)

**Síntoma.** Con el fondo translúcido activo, al ocultar AccessH (X, botón de
minimizar, Win+D / Win+M o "Salir"), quedaba pintado sobre el escritorio el
marco de la ventana como un recuadro semitransparente de ~2 px, en la posición
que ocupaba. Solo desaparecía al cerrar el proceso o desactivar el efecto. Se
notaba sobre todo al volver al escritorio con Win+D, porque Windows minimiza la
ventana y AccessH la manda a la bandeja.

**Causa raíz (confirmada por Crimson.Hov 0.98.2 en Windows 11 26300+).** Llamar
`SetWindowDisplayAffinity(hwnd, WDA_NONE)` sobre una ventana **ya oculta o
minimizada** hace que DWM deje pintado su marco como recuadro fantasma. El flujo
de AccessH 0.14.5 era:

1. Se ocultaba la ventana (solo la ventana padre; el controller de WebView2
   seguía visible).
2. El frontend detectaba la ventana oculta ~1 s después, desmontaba el fondo y
   llamaba a `translucent_capture_set_active(false)`.
3. El backend ejecutaba `SetWindowDisplayAffinity(WDA_NONE)` sobre la ventana
   oculta → recuadro fantasma.

**Reproducción medida en esta PC (0.14.5, build debug aislada, translúcido con
blur 18 sobre fondo uniforme):** tras ocultar con `window-hide`, la captura GDI
del área de la ventana mostraba **7 268 píxeles** distintos del fondo, todos
sobre las líneas del marco (borde inferior y laterales).

**Solución (portada de Crimson.Hov 0.98.1/0.98.2 + mejoras):**

- **`src-tauri/src/translucent.rs`** reescrito:
  - `BackdropFrame.suspended` indica al frontend que no toque el DOM.
  - `SUSPENDED`, `CAPTURING`, `PENDING_EXCLUSION` y caché `LAST_FRAMES` por
    ventana; `CAPTURE_LOCK` serializa las capturas GDI con los cambios de WDA.
  - `suspend_window` (se llama antes de ocultar) solo marca la suspensión,
    limpia la caché y anota si estaba capturando; **no toca WDA ni espera** una
    captura en curso.
  - `translucent_capture_set_active(false)` **omite `WDA_NONE`** si la ventana
    no está visible o está minimizada (devuelve `true`). Al desactivar el modo
    con la ventana visible sí limpia la afinidad.
  - `resume_window` (al mostrar, con la ventana ya visible) levanta la
    suspensión y, si estaba capturando, vuelve a poner
    `WDA_EXCLUDEFROMCAPTURE` (Windows limpia la afinidad al ocultar).
  - `capture_frame_windows` comprueba `IsWindowVisible` e `IsIconic`, admite
    `force` para pedir una captura completa cuando el frontend no tiene imagen
    y guarda `hash`, tamaño y dimensiones en la caché.
  - Endurecimiento: etiqueta fija `main`, rectángulo y escala finitos y
    acotados, aritmética en `i64` para evitar desbordes.
- **`src-tauri/src/window.rs` / `tray.rs`**:
  - `hide_main` suspende la captura, guarda bounds, oculta **también el
    controller de WebView2** (`w.as_ref().hide()`) y luego la ventana.
  - `show_main` hace `unminimize` → `show` → `w.as_ref().show()` →
    `resume_window` → avisa `window-will-show` → trae al frente.
  - `CloseRequested` (Alt+F4 / X del sistema) y el minimizado del sistema
    (`Resized` con `is_minimized`, que es lo que dispara Win+D / Win+M / el
    botón de la barra de tareas) pasan por el mismo camino de suspensión y
    ocultado de controller + ventana.
  - `quit` (Salir / "Cerrar app") suspende, oculta controller + ventana y
    recién entonces llama a `app.exit(0)`.
- **`src/app.js` (máquina de estados `Backdrop`)**:
  - El apagado de WDA es **diferido 250 ms y cancelable** (Crimson.Hov 0.98.0):
    si la ventana se reactiva enseguida no se envía un `set_active(false)`
    tardío; un token `activeOwner` impide que una activación vieja apague la
    exclusión de la nueva.
  - Si el backend responde `suspended`, no se toca la imagen ni la geometría.
  - En `unchanged` sin imagen solo se actualiza la geometría si realmente hay
    una imagen cargada.
  - Se envía `force: !hasImage` para que el primer fotograma o una reactivación
    reciban siempre la captura completa.

**Verificación (misma build debug aislada, tras la corrección):**

- Ocultar con `window-hide`: **0 de 866 400 píxeles** distintos del fondo
  (antes 7 268). La app sigue viva en la bandeja.
- Minimizar con `SW_MINIMIZE` (mismo evento que Win+D/Win+M): **0 píxeles** de
  residuo; la ventana queda oculta en la bandeja y el proceso sigue vivo.
- Cerrar con `WM_CLOSE`: **0 píxeles** de residuo.
- "Salir" (`quit-app`) con la ventana visible y el fondo activo: el proceso
  termina y **0 píxeles** de residuo.
- Volver a mostrar (segunda instancia → `show_main`): ventana visible,
  `WDA_EXCLUDEFROMCAPTURE` (`0x11`) restaurado y captura del fondo restaurada
  (270 046 bytes de BMP en el data URL), sin errores de JavaScript.

## 2. Ventana transparente: qué se revisó de Crimson.Hov 0.99.2

Se analizaron `translucent.rs`, `tray.rs`/`main.rs` y
`TranslucentBackdrop.tsx` de Crimson.Hov 0.99.2 (que ya incluye lo de 0.98.2):

- Se mantiene el mismo esquema de ventana transparente (`decorations: false`,
  `shadow: true`, `transparent: true`, `noRedirectionBitmap: true`,
  `backgroundColor` transparente) y las esquinas nativas de Windows 11 de
  AccessH 0.14.5.
- Se portó lo que faltaba en AccessH: suspensión/reanudación de capturas,
  WDA solo con ventana visible, `CAPTURE_LOCK`, caché por ventana con `force`,
  `suspended`, apagado diferido con dueño de activación, `hide/show` del
  controller de WebView2 y comprobación de visibilidad/minimizado antes de
  capturar.
- Crimson.Hov tiene tres ventanas translúcidas (principal, chat y OBS);
  AccessH conserva una sola ventana (`main`) y por eso además restringe la
  etiqueta a `main`, sin perder la estructura por ventana de la caché.

## 3. Seguridad reforzada

- **Lanzamiento de apps (`security.rs`, `commands.rs`):**
  - `validate_launch_path` ahora exige un formato permitido: ruta absoluta de
    Windows (`C:\…`, `C:/…`, UNC `\\servidor\…`), carpeta del shell conocida
    (`shell:AppsFolder\…`, Papelera, Documentos, Descargas, Escritorio,
    Imágenes, Música, Vídeos, Panel de control) o URI de juego
    (`steam://rungameid/<dígitos>` o `com.epicgames.launcher://apps/…`).
    Rechaza rutas relativas y esquemas arbitrarios (`ms-msdt:`, `search-ms:`,
    `file:`, `http:`, `javascript:`, `shell:startup`, etc.).
  - `launch_app` y `launch_multiple` solo aceptan destinos que estén en las
    **apps guardadas** del usuario (`apps[].exePath` en los datos del backend).
  - El selector de archivos ya no ofrece "Todos (*)" y solo acepta `.exe`,
    `.lnk`, `.bat`, `.cmd`, `.ps1`, `.msc`, `.cpl` y `.url` (se valida también
    en Rust).
  - `extract_icon` valida sus rutas con `validate_icon_source` (ruta absoluta,
    carpeta `shell:` conocida o URI de juego; sin rutas relativas ni esquemas
    arbitrarios).
- **Enlaces externos:** `open_external_url` exige **https**, sin credenciales,
  sin puertos personalizados y con dominio en la lista oficial
  (`github.com`, `linktr.ee`, `ko-fi.com`, `www.paypal.com`). El puente del
  frontend también rechaza cualquier URL que no sea `https://`.
- **CSP y cabeceras:** se añadieron `worker-src`, `frame-src`, `child-src`,
  `media-src` y `manifest-src` en `'none'`; cabeceras
  `Cross-Origin-Opener-Policy: same-origin`,
  `Cross-Origin-Resource-Policy: same-origin` y
  `Permissions-Policy: camera=(), microphone=(), geolocation=()`; y
  `<meta name="referrer" content="no-referrer">`.
- **Datos persistentes:** `validate_data` limita a 5000 apps y 1000 carpetas,
  exige que cada app/carpeta sea objeto, comprueba tipos y longitudes de
  `id`/`name`/`exePath`/`iconPath` y valida `exePath` e `iconPath` con las
  reglas anteriores (máx. 32 MB en total).
- **Carpeta de datos:** `ACCESSH_DATA_DIR` solo se respeta en compilaciones
  debug; la build release elevada ignora variables de entorno y usa siempre
  `%APPDATA%\accessh`.
- **Fondo translúcido:** etiqueta `main`, geometría finita y acotada, sin
  desbordes de enteros, y capturas/WDA serializados.

## 4. Otros bugs corregidos y fortalecimiento

- **Carrera warm → live del fondo translúcido:** si se pasaba el mouse por
  "Translúcido" y se hacía clic antes de que terminara la precarga, la
  activación vieja podía liberar la exclusión recién pedida y dejar la captura
  sin WDA (la ventana se capturaba a sí misma). Ahora el upgrade inmediato solo
  se usa si la exclusión ya está lista; si no, se hace una activación `live`
  normal.
- **Captura que quedaba pendiente entre generaciones:** si una captura estaba
  en curso al cambiar de modo, blur o rendimiento, el pedido pendiente de la
  nueva generación se perdía y el fondo podía quedar congelado. Ahora al
  terminar la captura vieja se atiende el pedido de la generación actual.
- **Atajo global:** `hotkey::register` registra primero el atajo nuevo y solo
  da de baja el anterior si tuvo éxito; si el nuevo es inválido u está ocupado,
  se conserva el atajo que ya funcionaba (antes se hacía `unregister_all()`
  antes de probar y la app podía quedarse sin atajo).
- **Accesos directos (.lnk):** `launch_shortcut` devuelve el resultado real de
  `launch_exe` (antes devolvía `true` siempre aunque fallara el lanzamiento).
- **Frontend:** corregido el prefijo `com.epicgames://` por
  `com.epicgames.launcher://` en `isLocalPath`.

## 5. Pruebas

- `npm run check`: **27 pruebas** de frontend (2 nuevas de seguridad estática
  para la ventana fantasma y el endurecimiento; versión 0.15.0 y noticia 13).
- `cargo test` en `src-tauri`: **16 pruebas** (4 nuevas: geometría de captura,
  frame vacío, hash, validaciones de lanzamiento/íconos/URLs/datos).
- `cargo test` en `app-launcher`: **18 pruebas**.
- QA con build **release** aislada (sin admin, identificador `.qa`, carpeta de
  datos temporal) sobre WebView2, translúcido blur 18:
  - Carga con la CSP y cabeceras nuevas: `get-data` OK, 0 errores/excepciones
    de consola, 13 novedades, modal de configuración operativo (radio 8 px,
    fila de rendimiento visible en Translúcido).
  - Seguridad viva: `openExternal("https://example.com/")` → `false`,
    `openExternal("http://github.com/…")` → `false`, `launch-app` con
    `C:\Windows\System32\where.exe` (no guardada) → `false`,
    `extract-icon` con ruta relativa → `null`.
  - Fantasma: ocultar con `window-hide` → **0 de 934 800 píxeles** de residuo;
    minimizar (`SW_MINIMIZE`) → **0**; salir con `quit-app` → proceso
    terminado y **0**. Desactivar translúcido con la ventana visible limpia WDA
    (`0x0`); reactivarlo la vuelve a poner (`0x11`) y restaura la imagen
    (278 558 bytes de BMP).
  - Fondo animado (WinForms a ~33 fps): 64 cambios de imagen en 2 s (~32 fps de
    salida), sin errores.
- QA con build debug aislada: mismos resultados de fantasma (0 residuo al
  ocultar, minimizar, `WM_CLOSE` y salir), mostrar de nuevo restaura
  `WDA 0x11` + captura, y la prueba de carrera warm → live termina con el fondo
  activo y sin errores.

## 6. Versión y publicación

- Versión **0.15.0** sincronizada en `package.json`, `package-lock.json`,
  `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `Cargo.lock` y
  `APP_VERSION`; noticia 13 en "Acerca de AccessH".
- Instaladores **NSIS** (`AccessH_0.15.0_x64-setup.exe`), **MSI**
  (`AccessH_0.15.0_x64_en-US.msi`), portable (`AccessH_0.15.0_portable.zip`)
  y `SHA256SUMS.txt` publicados en GitHub Releases.
