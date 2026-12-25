# AccessH 0.14.2 — Configuración con pestañas, gatito de donación y transparencia inmediata

Base: **0.14.1**. Esta entrega aplica tres cambios pedidos sobre la 0.14.1 y
mantiene intactas las funciones, los datos y la seguridad ya existentes.

## 1. Configuración centrada con pestañas (estilo Crimson.Hov)

- El panel lateral de configuración se reemplazó por un **modal centrado**
  (`700 px`, `max-height: 88vh`, scroll interno y botón de cerrar anclado
  arriba a la derecha), igual que el modal de configuración de Crimson.Hov.
- **Pestañas tipo navegador** (`.tabs-edge` / `.tab-edge`): la activa sobresale
  y se funde con el panel inferior; las inactivas quedan más bajas y comparten
  bordes. Se cambia con clic o con las flechas `←`/`→`, `Inicio`/`Fin`.
  1. **General**: Idioma, Atajo global, Inicio (Windows, minimizado, retraso),
     Publicidad (Ocultar publicidad), Ventana de carpeta, Panel de carpetas,
     Assets y acciones (Refrescar íconos / Cerrar app).
  2. **Personalización**: Color de acento (presets, selector, hexadecimal,
     tono), Color y superficies (perfil de color, brillo, fondo propio) y
     Fondo (Sólido / Imagen / Translúcido con todos sus sliders).
  3. **Apariencia**: Animaciones, tamaño de íconos, grosor de borde, nombres,
     insignias de origen, ocultar bloatware y alineación del grid.
  4. **Acerca de AccessH**: el contenido de "Acerca de" (cabecera, creador,
     enlaces, novedades, atajos, términos y descargo) ahora vive como pestaña
     dentro de Configuración, en tarjetas, igual que "Sobre Crimson".
- El chip de versión de la barra de título y el elemento "Acerca de AccessH"
  de la bandeja abren la configuración directamente en la pestaña Acerca de.
- Cada tarjeta de sección usa el fondo del panel; en modo imagen/translúcido
  las pestañas y el panel usan superficies semitransparentes sobre el modal
  con blur.
- El foco al abrir el modal va al propio diálogo (no a una pestaña concreta)
  para no dejar un anillo de foco visible al abrir con el mouse; Escape,
  clic afuera y la X cierran y limpian el estado del botón de la barra.
- Se eliminaron los estilos del antiguo panel lateral (`#fp-cfg`) y del modal
  separado `#mo-about`.

## 2. Gatito de donación (el mismo de Crimson.Hov)

- Se agregó `src/cat.js`, con el SVG y los datos de animación de
  `gatito-animado-mejorado.html` (el mismo gato de Crimson.Hov) y la lógica de
  `AdCat.tsx` portada a JavaScript clásico (sin React ni scripts inline):
  - Aparece **cada tanto en una esquina al azar** (izquierda o derecha, con
    el movimiento espejado sin voltear el dibujo): primera visita entre
    30–50 s y luego cada 4–8 minutos; animación de ~9,2 s + salida de 520 ms.
  - **Globo de saludo** con 9 frases en español y 9 en inglés (sin repetir la
    anterior), con ajuste automático de tipografía para que siempre entre.
  - Al pasar el mouse por encima, el gato se vuelve **translúcido** (fantasma)
    y la cajita de regalo se atenúa; la capa no bloquea clics.
  - La **cajita de regalo** abre un **menú de apoyo** (Ko-fi y PayPal) con
    cabecera, texto y enlaces que se abren con el comando validado
    `open_external_url` y cierran el menú; se cierra con clic afuera, Escape,
    su botón X o al elegir un enlace. El menú se coloca por encima del gato
    para no tapar su cara.
  - Se **oculta automáticamente** mientras haya un modal abierto (configuración,
    editar app/carpeta, nueva función, etc.) mediante `#app:has(.mo.show)` y
    tampoco se monta si hay un modal abierto al tocarle el turno.
  - **Pausa real**: si la ventana se oculta o minimiza con una visita en curso,
    se corta en el acto (sin RAF ni capas montadas) y se agenda la siguiente;
    al volver a mostrar la ventana no aparece de golpe. Si el turno llega con
    la ventana oculta, no se monta nada y se reprograma.
  - Nuevo ajuste **General → Publicidad → "Ocultar publicidad"**
    (`settings.hideAds`, por defecto `false`): al activarlo se cancelan
    timers/visitas y no vuelve a aparecer; queda guardado en
    `accessh-data.json` y se incluye en la copia de seguridad.
- Estilos `.ad-cat-*` y `.ad-donate-*` portados de Crimson.Hov adaptados a
  las variables de AccessH (incluye `prefers-reduced-motion` y el interruptor
  de animaciones).

## 3. Transparencia y difuminado inmediatos (sin retraso)

- **Sin transiciones de fondo**: se quitaron las transiciones de
  `background-color` de `#app`, `#tb` y `#content`, y al cambiar de modo
  (sólido/imagen/translúcido) o mover sliders de fondo/brillo se añade la
  clase temporal `html.bg-instant` que desactiva todas las transiciones
  durante el cambio. El tinte y las superficies cambian en el mismo frame.
- **Precarga ("warm") del fondo translúcido**: al pasar el mouse o enfocar el
  botón "Translúcido", `Backdrop` excluye la ventana de las capturas y toma
  una primera captura mientras la capa sigue oculta por CSS. Al hacer clic, el
  modo pasa a "live" reutilizando esa captura y la exclusión: el escritorio
  difuminado aparece **al instante** (en el mismo frame del clic). Si no se
  activa en 8 s o el mouse sale del botón, se suelta la exclusión y se limpia.
  - Corrección clave: la precarga mide `#app` (siempre visible) en lugar de
    `#tb-clip` (oculta en modo sólido, con rect 0×0), que era lo que impedía
    capturar durante "warm".
- **Arranque en frío más rápido**: si no hubo precarga, la primera captura se
  pide de inmediato; los primeros 1,5 s se refresca cada ~90 ms (luego ~250 ms)
  para que el fondo se sienta vivo desde el primer momento (≈75 ms medidos en
  frío, 0 ms con precarga).
- **Visibilidad sin falsos negativos**: `refreshWindowVisible` confirma con
  una segunda lectura (160 ms) antes de pausar la captura, y
  `window-will-show` aplica el estado visible al instante y reconfirma a los
  260 ms; ya no se pierde ~1 s esperando al siguiente sondeo.
- **Cambios de fondo no reconstruyen el grid**: `saveCfg` compara una firma de
  los ajustes que afectan a las tarjetas y solo vuelve a renderizarlas cuando
  cambian de verdad; cambiar de fondo, acento o brillo ya no recrea el DOM ni
  produce parpadeos.
- Al ocultar la ventana o desactivar el modo se restaura la exclusión de
  captura (`WDA_NONE`) y se limpia la imagen, como antes.

## 4. Versión, pruebas y empaquetado

- Versión **0.14.2** sincronizada en `package.json`, `package-lock.json`,
  `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `Cargo.lock` y
  `APP_VERSION` de `app.js`.
- Nuevas claves i18n ES/EN para pestañas, descripciones y "Ocultar
  publicidad"; novedades de la pestaña Acerca de actualizadas (9 puntos).
- Pruebas: 25 de frontend (`node --test`: utilidades, i18n, seguridad
  estática incluyendo `cat.js` en la lista blanca de `src/`), 12 de Rust en
  `src-tauri` y 18 en `app-launcher`.
- Verificación en ejecución (build de depuración + CDP sobre WebView2):
  modal centrado de 700 px con 4 pestañas y navegación por teclado; precarga
  y cambio a translúcido en el mismo frame; clic en frío ≈75 ms; gato
  automático a los ~30 s, lados izquierdo/derecho, globo ajustado, menú de
  donación, fantasma al hover, ocultación con modales, pausa al ocultar la
  ventana mostrándose de nuevo sin aparición repentina, "Ocultar
  publicidad" y saludo/menú en inglés; sin errores de JavaScript.
- Instaladores **NSIS** (`AccessH_0.14.2_x64-setup.exe`), **MSI**
  (`AccessH_0.14.2_x64_en-US.msi`), portable
  (`AccessH_0.14.2_portable.zip`) y `SHA256SUMS.txt` publicados en GitHub
  Releases.
