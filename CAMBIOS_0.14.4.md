# AccessH 0.14.4 — Fondo translúcido siempre fluido y opción de rendimiento

Base: **0.14.3**. Esta entrega corrige el aspecto "entrecortado" del fondo
translúcido cuando el contenido de atrás cambia solo (fondos de pantalla
animados, video, ventanas moviéndose) y añade un ajuste de rendimiento dentro
de la propia opción de fondo.

## El problema

- En 0.14.3 el fondo se actualizaba sin pausa solo mientras la ventana se
  movía/redimensionaba; en reposo volvía a capturarse cada 250 ms (~4 fps).
  Si lo que había detrás cambiaba por su cuenta (un wallpaper animado), la
  animación se veía a trompicones.
- Además, cada captura usaba `StretchBlt` directamente desde el DC de pantalla
  (~10–25 ms por captura) y reenviaba siempre la imagen completa aunque el
  escritorio no hubiera cambiado.

## Cambios en 0.14.4

### 1. Actualización continua en modo "Fluido" (por defecto)

- El modo translúcido captura **sin pausa** mientras la ventana está visible:
  no espera al temporizador de 250 ms. En pruebas con un fondo animado a
  60 fps se mantuvieron **51,5 actualizaciones por segundo** de salida
  (intervalo medio 19,5 ms), frente a las ~4 de antes.
- Cuando el escritorio de atrás **no cambia**, se detecta en Rust (hash
  FNV-1a de los píxeles) y se devuelve una respuesta mínima sin base64, sin
  imagen y sin decodificación en el frontend. Tras dos capturas seguidas sin
  cambios se aplica una pausa mínima (~22 ms) para no encender la CPU; en
  cuanto algo cambia se vuelve a capturar sin pausa. En estático: 0 imágenes
  reenviadas y ~0,14–0,19 núcleos de CPU.
- El parallax a 60 fps al mover/redimensionar (0.14.3) se mantiene igual.

### 2. Nuevo ajuste "Rendimiento del fondo"

- En **Configuración → Personalización → Fondo** (visible cuando el modo es
  **Translúcido**) aparece un control segmentado con tres niveles:
  - **Fluido** (por defecto): actualización continua, hasta ~50 fps según el
    contenido de atrás. Usa más CPU; ideal para fondos animados.
  - **Equilibrado**: ~10 actualizaciones por segundo en reposo (≈8,8 fps
    medidos con fondo animado).
  - **Ahorro**: ~4 actualizaciones por segundo en reposo (≈3,7 fps medidos);
    consumo mínimo.
- Se guarda en `accessh-data.json` como `settings.bgPerf`
  (`"high" | "balanced" | "low"`, por defecto `"high"`).
- Al mover o redimensionar la ventana, los tres niveles pasan a captura
  continua + parallax durante el arrastre y 420 ms después.
- Los textos descriptivos (español/inglés) explican el consumo de cada nivel.

### 3. Captura más rápida (BitBlt + reducción por bloques en Rust)

- La captura ya no hace `StretchBlt` desde el DC de pantalla. Ahora hace
  **BitBlt 1:1** de la región a un DIB de 32 bpp del tamaño real y reduce en
  Rust promediando cada bloque de origen (filtro de área) a un BMP de 24 bpp,
  con los límites de bloque precalculados. El resultado conserva la calidad
  (mejor que el vecino más cercano) y reduce el coste de captura de ~25–28 ms
  a ~16–18 ms por llamada en release (el resto es IPC + decodificación).
- Se mantiene el tamaño/margen adaptativos según el difuminado y la caché de
  fotograma sin cambios (`unchanged: true`).

### 4. Otros

- Versión **0.14.4** sincronizada en `package.json`, `package-lock.json`,
  `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `Cargo.lock` y
  `APP_VERSION`. Novedades de "Acerca de AccessH" actualizadas (11 puntos) y
  captura nueva en `docs/screenshots/rendimiento.png`.
- Pruebas: 25 de frontend (`node --test`), 12 de Rust en `src-tauri` y 18 en
  `app-launcher`.
- Verificación con el build de release (sin manifiesto de administrador y con
  carpeta de datos aislada) sobre WebView2:
  - Fondo estático en Fluido: 0 imágenes reenviadas, 52 respuestas `unchanged`
    en 2 s (~26 sondeos/s), CPU ≈ 0,14–0,19 núcleos.
  - Fondo animado a 60 fps: 51,5 fps de salida (103 cambios de imagen en 2 s),
    intervalo medio 19,5 ms, 0 errores.
  - Equilibrado: 8,8 fps; Ahorro: 3,7 fps; vuelta a Fluido: 51,5 fps.
  - La fila "Rendimiento del fondo" se muestra solo en modo Translúcido.
- Instaladores **NSIS** (`AccessH_0.14.4_x64-setup.exe`), **MSI**
  (`AccessH_0.14.4_x64_en-US.msi`), portable (`AccessH_0.14.4_portable.zip`)
  y `SHA256SUMS.txt` publicados en GitHub Releases.
