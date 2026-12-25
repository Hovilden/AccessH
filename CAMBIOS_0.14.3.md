# AccessH 0.14.3 — Fondo translúcido fluido al mover la ventana

Base: **0.14.2**. Esta entrega corrige el retraso del fondo translúcido al
mover o redimensionar la ventana: el escritorio que se ve detrás ahora sigue
a la ventana en cada frame y se vuelve a capturar de inmediato.

## El problema

- La captura se refrescaba con un temporizador de ~250 ms y la imagen quedaba
  anclada a la ventana: al arrastrarla, el fondo se movía junto con ella y
  solo "saltaba" a su sitio en la siguiente captura (hasta 4 veces por
  segundo). Se percibía como un retraso grande al mover la ventana.
- Cada captura pesaba ~367 KB (BMP 360 px de ancho + margen fijo de 80 px)
  aunque el difuminado tapara todo el detalle, lo que alargaba el viaje
  IPC → decodificación → pintado.

## Cambios en 0.14.3

### 1. Parallax en cada frame (el escritorio queda "pegado" detrás)

- `Backdrop` mantiene un bucle `requestAnimationFrame` (`geometryTick`) solo
  mientras el modo translúcido está activo. En cada frame lee
  `window.screenX`, `window.screenY`, `innerWidth` e `innerHeight`.
- Si la ventana se movió, recoloca **al instante** la última captura con el
  desplazamiento inverso: `left = baseLeft − (screenX − capX)`,
  `top = baseTop − (screenY − capY)`. Los píxeles del escritorio dejan de
  viajar con la ventana y se quedan fijos en su sitio real a 60 fps, sin
  esperar a ninguna captura nueva.
- Se guarda la posición de la ventana en el momento de **pedir** cada captura
  y, al recibirla, se aplica el desplazamiento actual antes de pintarla: si
  la ventana se movió durante el viaje IPC no hay salto.
- También detecta cambios de tamaño (`innerWidth`/`innerHeight`) y pide una
  captura inmediata al redimensionar.

### 2. Captura bajo demanda y ráfaga durante el movimiento

- Al detectar movimiento o redimensionado se cancela el temporizador y se
  lanza una captura **ya** (`requestFrame`), con una sola captura pendiente en
  cola (nunca se solapan).
- Se activa una ráfaga de 420 ms desde el último movimiento: durante ella se
  captura en cuanto termina la anterior (~30 capturas por segundo, una cada
  ~33 ms) y el refresco de arranque pasa a 70 ms.
- En reposo se mantiene el ritmo de 250 ms para no gastar CPU de más.
- Mientras la ventana está oculta/minimizada no se ejecuta ni el rAF ni la
  captura (se conserva la pausa real de 0.14.2).

### 3. Captura adaptativa según el difuminado

- `translucent_capture_frame` recibe un nuevo parámetro `blur` (0–40):
  - Ancho de salida: `160 + blur × 8` px, acotado a 160–380 px.
  - Margen alrededor de la ventana: `32 + blur × 3.5` px, acotado a 36–96 px
    (el halo del `blur` crece con el radio; también cubre el desplazamiento
    durante el arrastre).
- Con el difuminado típico (12 px) la captura pasa de ~367 KB a ~182 KB
  (−50 %): menos tiempo de GDI/base64/IPC/decodificación. La primera captura
  en frío bajó de ~75 ms a ~44 ms. Con difuminado 24 se mantiene la calidad
  (~350 KB, margen 96 px); con difuminado 4 pesa ~100 KB.
- El puente (`tauri-bridge.js`) pasa `blur` al comando.

### 4. Otros

- `ACCESSH_DATA_DIR` (variable de entorno opcional) permite redirigir la
  carpeta de datos (`%APPDATA%\accessh`) para pruebas o uso portable. Los
  datos del usuario no cambian si no se define.
- Versión **0.14.3** sincronizada en `package.json`, `package-lock.json`,
  `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `Cargo.lock` y
  `APP_VERSION`. Novedades de "Acerca de AccessH" actualizadas (10 puntos).
- Pruebas: 25 de frontend (`node --test`), 12 de Rust en `src-tauri` y 18 en
  `app-launcher`.

## Verificación (build de depuración + CDP + arrastre real simulado)

- **Arrastre nativo real** (eventos de mouse sobre la barra de título, 45
  pasos): 693 frames de rAF en 4,2 s (60 fps sostenidos durante el arrastre),
  42 de 45 frames con desplazamiento parallax exacto (p. ej. ventana
  `418,157 → 424,159` e imagen `−74,−74 → −80,−76` en el mismo frame), 62
  cambios de captura en total y ~30 por segundo durante el arrastre
  (intervalos de ~33 ms); al soltar, el ritmo vuelve a 250 ms.
- **Movimiento programático** (60 pasos de `SetWindowPos`): 41 de 42 frames
  con parallax, 53 capturas en 2,4 s, sin errores.
- **Cambio de modo**: con precarga (hover) el fondo aparece en el mismo frame
  del clic; en frío ~44 ms. Ocultar la ventana limpia la captura y mostrarla
  la reanuda. `blur 4 → 100 KB / margen 46 px`, `blur 12 → 182 KB / 74 px`,
  `blur 24 → 349 KB / 96 px`.
- Sin errores de JavaScript ni de consola.
- Instaladores **NSIS** (`AccessH_0.14.3_x64-setup.exe`), **MSI**
  (`AccessH_0.14.3_x64_en-US.msi`), portable (`AccessH_0.14.3_portable.zip`)
  y `SHA256SUMS.txt` publicados en GitHub Releases.
