# AccessH 0.14.1 — Personalización, transparencia real, animaciones y seguridad

Base: AccessH Tauri 2 (v1.0.0 del zip original). Esta entrega moderniza la
aplicación tomando ideas y técnicas probadas de **Crimson.Hov 0.97.1**:
perfiles de color, brillo de interfaz, fondo con imagen o translúcido con
difuminado real del escritorio, tipografía empaquetada, animaciones cortas y
seguridad reforzada. La versión pasa a **0.14.1** (esquema 0.MINOR.PATCH,
igual que Crimson.Hov).

## 1. Personalización (nuevo)

- **Acento**: 8 colores rápidos, selector de color, campo hexadecimal
  (`#RRGGBB`) y deslizador de **tono** que conserva saturación y luminosidad.
  El color de texto sobre botones/chips activos se calcula por contraste
  (`--on-ac`) para que un acento claro (amarillo, verde) siga siendo legible.
- **Perfiles de color**: Original, Midnight, Amethyst, Rosewood, Ember,
  Forest, Abyss, Amber y Creeper. Retiñen fondos, bordes y grises sin tocar el
  acento elegido.
- **Brillo de la interfaz** (60–140 %): aclara u oscurece solo las superficies
  (fondos, tarjetas, bordes), sin lavar textos ni acentos.
- **Color de fondo personalizado** opcional, con superficies derivadas
  automáticamente. Si el fondo elegido es claro, la interfaz cambia a tono
  claro (texto y bordes oscuros) para mantener el contraste. Botón para volver
  al fondo del perfil.
- Todos los ajustes se guardan en `accessh-data.json` y son compatibles con
  los datos existentes de versiones anteriores.

## 2. Fondo con imagen y fondo translúcido real (portado de Crimson.Hov 0.97.1)

- **Tres modos excluyentes**: Sólido, Imagen y Translúcido.
  - **Imagen**: se elige una imagen (PNG/JPG/WebP/GIF/BMP), se redimensiona y
    recomprime en canvas (máx. 2560 px, ~3,8 MB) antes de guardarse. Sliders de
    **brillo de imagen**, **transparencia** y **difuminado**. El difuminado se
    aplica directamente a la capa de la imagen, por lo que no se reinicia al
    animar tarjetas ni al cambiar de estado.
  - **Translúcido**: la ventana es transparente (`transparent`,
    `noRedirectionBitmap`, fondo alfa 0) y deja ver el escritorio real detrás
    del tinte de AccessH. Con **difuminado > 0** se usa el mismo mecanismo que
    Crimson.Hov 0.97.1: el backend (`src-tauri/src/translucent.rs`) excluye la
    ventana de las capturas (`WDA_EXCLUDEFROMCAPTURE`), toma capturas GDI
    reducidas (máx. 360 px) cada ~300 ms y el frontend las muestra debajo del
    tinte con `filter: blur(...)`. La captura se pausa sola al ocultar o
    minimizar la ventana y se restaura la exclusión al apagar el modo.
  - La barra de título, paneles, modales, menús y ventana de carpeta usan
    superficies semitransparentes con `backdrop-filter` en estos modos.
- **Marco redondeado** (12 px) con ventana sin marco nativo; al maximizar se
  quitan las esquinas redondeadas.

## 3. Animaciones e interfaz renovada

- Tipografía **Manrope** empaquetada en `src/assets/fonts/` (SIL OFL, con su
  licencia). Ya no se pide nada a Google Fonts: la app se ve igual sin
  internet y la CSP puede ser estricta.
- Animaciones cortas (150–260 ms, `cubic-bezier(.22,.8,.3,1)`): entrada
  escalonada de tarjetas, lift + glow de tarjetas, paneles, modales, menús
  contextuales, ventana de carpeta, barra de selección y toast. Todas se
  desactivan con el interruptor **Animaciones** o con `prefers-reduced-motion`.
- Barra de título rediseñada: marca con logo, chip de versión (abre "Acerca
  de"), buscador con atajo `Ctrl K` y botón de limpiar, botones con estados
  hover/activo y tooltips traducidos.
- Panel de configuración reorganizado en secciones (Idioma, Personalización,
  Fondo, Apariencia, Atajo global, Inicio, Ventana de carpeta, Panel de
  carpetas, Assets) con cabecera fija y pie con "Acerca de", "Refrescar
  íconos" y "Cerrar app".
- Panel Agregar: selección múltiple corregida, estados visuales, carga de
  iconos por lotes con caché, recuento de pestañas.
- Panel Carpetas y ventana flotante con estilos renovados, drag & drop
  corregido y sin acumulación de listeners.

## 4. "Acerca de AccessH" (nuevo)

- Modal con logo, versión real (leída del backend), descripción, tarjeta del
  creador **Hovilden** con avatar y enlaces (GitHub, novedades y descargas,
  linktr.ee/hovil, Ko-fi, PayPal) abiertos con el comando validado.
- **Novedades de la versión**, **atajos de teclado**, **Términos y
  condiciones** y **Descargo de responsabilidad** (iconos de apps, Manrope
  OFL, bibliotecas de terceros, marcas) en acordeones nativos, en español e
  inglés.
- Botón para abrir el registro de errores. También se abre desde la bandeja
  del sistema ("Acerca de AccessH").

## 5. Seguridad

- **CSP estricta** en `tauri.conf.json`: `script-src 'self'` (sin
  `unsafe-inline` ni `unsafe-eval`), `object-src 'none'`, sin orígenes remotos;
  `X-Content-Type-Options: nosniff`.
- **Frontend sin scripts inline**: `index.html` solo contiene marcado; la
  lógica se separó en `utils.js`, `i18n.js`, `tauri-bridge.js` y `app.js`, con
  eventos por `addEventListener` y delegación.
- **Capacidades mínimas**: solo `core:default`, permisos de ventana
  (arrastrar, maximizar, consultar estado) y `dialog:allow-confirm`.
- **Comandos validados** (`src-tauri/src/security.rs` con pruebas):
  `open_external_url` (solo http/https, sin credenciales, ≤ 2048),
  `launch_app` / `launch_multiple` (ruta ≤ 4096 sin controles, args ≤ 2048,
  lote ≤ 64), `save_data` (objeto JSON con forma esperada y ≤ 32 MB),
  `log_error` (línea limpia ≤ 2000).
- Se eliminó `open_path` arbitrario; ahora `open_assets_folder` solo abre la
  carpeta de assets empaquetada.
- Se quitó la feature `devtools` de release (antes F12/Inspeccionar quedaban
  habilitados también en producción).
- `esc()` ahora escapa también comillas (`"` y `'`), las imágenes solo se
  aceptan si son `data:image/...` y los colores se normalizan.
- Las imágenes subidas por el usuario se decodifican, redimensionan y
  recomprimen; nunca se guardan rutas ni marcado arbitrario.
- **Instancia única** (`tauri-plugin-single-instance`): abrir AccessH de nuevo
  trae al frente la ventana existente.

## 6. Optimizaciones y correcciones de bugs

- **Papelera sin PowerShell**: `recycle_bin_has_items` y `empty_recycle_bin`
  usan `SHQueryRecycleBinW` / `SHEmptyRecycleBinW` en proceso. Antes se abría
  un `powershell.exe` oculto cada 5 segundos.
- Guardar ajustes ya **no** vuelve a registrar el atajo global ni a ejecutar
  `schtasks` en cada cambio: solo cuando el atajo, el inicio automático o el
  retraso cambian realmente. `update_hotkey` ahora devuelve si el atajo quedó
  registrado y avisa si está ocupado.
- Guardado y renderizado con `DocumentFragment`; selección múltiple sin
  re-renderizar toda la grilla.
- **Bug corregido (selección en Agregar)**: las claves de la lista usaban
  `iconPath || exePath` mientras la selección usaba `exePath`; con apps cuya
  ruta de icono difiere (Steam/Epic) "Seleccionar todo" y los clics no
  coincidían. Ahora todo usa `exePath`.
- **Bug corregido (ventana de carpeta)**: `openFolderWindow` agregaba
  listeners de inactividad y de arrastre en cada apertura (se acumulaban).
  Ahora se inicializan una sola vez; además la ventana se mantiene dentro de
  la pantalla al mover/redimensionar.
- **Bug corregido**: "Agregar" quedaba habilitado con 0 seleccionados tras
  deseleccionar la última app y podía agregar la app equivocada.
- **Bug corregido**: IDs duplicados en botones de los paneles; `initAddPanel`
  y `setTab` reconstruían pestañas de forma redundante.
- **Bug corregido (Caché de iconos)**: el índice en disco no se guardaba si
  una clave cambiaba para el mismo hash.
- **Bug corregido (ventana al frente)**: al mostrarla desde la bandeja podía
  quedar detrás de otra ventana; ahora se fuerza el primer plano con la API
  nativa (misma técnica que Crimson.Hov 0.97.1).
- Textos en español neutro ("Escribe", "Elige") y claves i18n completas en ES
  y EN (con pruebas que verifican que no falte ninguna).
- Overlay de escaneo con retardo de 220 ms para evitar parpadeos en escaneos
  rápidos; relleno en segundo plano de iconos faltantes.
- `log_error` rota el archivo al superar 512 KB.

## 7. Empaquetado y pruebas

- Versión **0.14.1** sincronizada en `package.json`, `package-lock.json`,
  `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` y `Cargo.lock`.
- Instaladores **NSIS** (`AccessH_0.14.1_x64-setup.exe`, compresión zlib e
  icono propio) y **MSI** (`AccessH_0.14.1_x64_en-US.msi`), además de la
  versión portable (`AccessH_0.14.1_portable.zip`). Cada release incluye
  `SHA256SUMS.txt`.
- Pruebas: 25 pruebas de frontend con `node --test` (utilidades, i18n,
  seguridad estática), 12 pruebas Rust en `src-tauri` (seguridad,
  almacenamiento, caché de iconos, atajo, autostart) y 18 en `app-launcher`.
- Verificación en ejecución (build de depuración con WebView2 y CDP):
  personalización en vivo, fondo con imagen, fondo translúcido con captura
  GDI real y pausa al ocultar la ventana, instancia única que devuelve la
  ventana al frente, modales, menús contextuales, arrastrar y soltar,
  renombrar carpetas, cambiar idioma, maximizar/restaurar y atajos de
  teclado, sin errores de JavaScript ni de consola.
- Documentación: `README.md`, `SECURITY.md`, `THIRD_PARTY_LICENSES.txt` y
  `LICENSE.txt` (MIT).
