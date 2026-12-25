# AccessH 0.14.5 — Esquinas nativas sin doble borde, configuración al estilo Crimson.Hov y barra de desplazamiento contenida

Base: **0.14.4**. Esta entrega pule tres detalles visuales reportados tras la
0.14.4: el doble borde de las esquinas de la ventana, el aspecto de la
configuración (más cercano a Crimson.Hov) y la barra de desplazamiento del
modal de configuración, que sobresalía por las esquinas.

## El problema

- **Doble borde en las esquinas**: `#app` tenía `border-radius: 12px` en CSS,
  pero Windows 11 ya recorta la ventana con su propio radio nativo (~8 px en
  DWM). El arco CSS quedaba por dentro del arco de Windows y dejaba una cuña
  transparente entre ambos; con el borde interior de `#app::after` se veía como
  un doble borde, "más redondeado de lo que permite Windows". Al abrir
  configuración, el fondo del modal (`position: fixed`) tapaba las esquinas y
  el efecto desaparecía (y de paso las esquinas se volvían cuadradas).
- **Configuración poco parecida a Crimson.Hov**: el modal era más ancho
  (700 px), con radio 17 px, panel interior con otro marco, títulos de sección
  en mayúsculas y color de acento subrayados, toggles grandes y controles con
  radios y estilos propios de AccessH.
- **Barra de desplazamiento fuera del modal**: el scroll lo tenía el propio
  `.config-modal-card`; en WebView2 la barra se dibujaba en el borde del card
  sin respetar el `border-radius` y sobresalía por la esquina superior y
  inferior derechas.

## Cambios en 0.14.5

### 1. Esquinas nativas de Windows (sin doble borde)

- Se quitó el `border-radius` de `#app` (y el caso especial de maximizado).
  La ventana transparente llena todo el rectángulo y es **Windows** quien
  redondea las esquinas con su radio nativo, exactamente igual que
  Crimson.Hov. En Windows 10 (sin redondeo DWM) las esquinas quedan rectas,
  como corresponde al sistema.
- Los overlays `.mo` pasaron de `position: fixed` a `position: absolute` dentro
  de `#app`: al abrir configuración u otro modal ya no se pinta un rectángulo
  que tapa las esquinas redondeadas; la ventana sigue recortada por Windows.
- Verificado a nivel de píxel contra un fondo de color: el contorno visible de
  la ventana coincide con el radio nativo de 8 px, sin cuña transparente ni
  segundo arco, tanto con el modal cerrado como abierto.

### 2. Configuración al estilo Crimson.Hov

- **Modal**: 640 px de ancho, radio 8 px, fondo sólido del perfil (`--bg2`),
  borde sutil, botón de cerrar de 28 px arriba a la derecha (10 px) y overlay
  oscuro simple (`rgba(0,0,0,.55)`, sin desenfoque adicional).
- **Pestañas**: pestañas tipo carpeta (radio 8 px arriba), activa del mismo
  tono que las tarjetas, sin línea de acento; la primera tarjeta elimina su
  esquina superior izquierda para fundirse con la pestaña activa. Entrada
  suave al cambiar de pestaña.
- **Tarjetas**: directamente bajo las pestañas (se eliminó el panel-marco
  intermedio), fondo `--bg3`, radio 6 px, borde de 1 px, padding 14×16 px y
  separación de 10 px. Títulos de sección blancos de 15 px/700 (sin
  mayúsculas ni subrayado); etiquetas de fila de 12,5 px y descripciones de
  11,5 px en gris suave; etiquetas de campo apiladas en mayúsculas pequeñas
  (como los `label` de Crimson.Hov).
- **Controles**:
  - Toggles compactos de 32×18 px con punto de 13 px, borde y brillo del acento
    al activarse.
  - Segmentados con **pulgar deslizante** animado y degradado del acento
    (Modo de fondo y Rendimiento del fondo).
  - Deslizadores con riel de 5 px relleno con el acento hasta el valor
    (`--range-progress` se actualiza en cada cambio) y pulgar blanco con anillo
    del acento; el selector de tono usa el riel arcoíris de 12 px.
  - Selects, inputs, botones y muestras de color con radios de 5 px, botones
    secundarios transparentes con borde y foco por borde de acento.
- **Barra de desplazamiento** al estilo Crimson.Hov: 10 px, carril transparente
  y pulgar en píldora con degradado del acento (también en el scroll principal
  de la app, más angosto).
- **Acerca de AccessH** y demás pestañas heredan las mismas tarjetas, radios y
  tipografía; se actualizaron las capturas del README (`settings.png`,
  `personalizacion.png`, `about.png`, `rendimiento.png`).

### 3. Barra de desplazamiento dentro del modal

- El título y las pestañas quedan fijos y el contenido de la pestaña se
  desplaza en un contenedor propio (`.cfg-scroll`, debajo de las pestañas),
  con `scrollbar-gutter: stable`. La barra queda a ~20 px del borde derecho
  del modal, lejos de las esquinas y del botón de cerrar.
- El modal tiene `overflow: hidden` y radio 8 px, así que cualquier sobrante
  se recorta dentro de la tarjeta: la barra ya no puede sobresalir por las
  esquinas. El scroll vuelve arriba al cambiar de pestaña.
- Comprobado también al tamaño mínimo de ventana (700×460): pestañas, tarjetas
  y barra caben sin desbordamiento horizontal ni vertical fuera del modal.

### 4. Otros

- Nueva etiqueta "Modo de fondo" (ES/EN) sobre el segmentado de fondo.
- Noticia 12 en "Acerca de AccessH" y versión **0.14.5** sincronizada en
  `package.json`, `package-lock.json`, `src-tauri/tauri.conf.json`,
  `src-tauri/Cargo.toml`, `Cargo.lock`, `APP_VERSION` y pruebas.
- Pruebas: 25 de frontend (`node --test`), 12 de Rust en `src-tauri` y 18 en
  `app-launcher`.
- Verificación visual y funcional con build de desarrollo aislada sobre
  WebView2: pestañas, cambio de modo de fondo, rendimiento (Fluido /
  Equilibrado / Ahorro), sliders con relleno, toggles, navegación de pestañas
  con teclado, 12 novedades, sin errores de JavaScript.
- Instaladores **NSIS** (`AccessH_0.14.5_x64-setup.exe`), **MSI**
  (`AccessH_0.14.5_x64_en-US.msi`), portable (`AccessH_0.14.5_portable.zip`)
  y `SHA256SUMS.txt` publicados en GitHub Releases.
