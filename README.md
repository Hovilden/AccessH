# AccessH

**AccessH** es un lanzador de aplicaciones moderno y ligero para Windows,
construido con **Tauri 2 + Rust**. Detecta automáticamente lo que tienes
instalado (Menú Inicio, Registro, Steam, Epic Games, Microsoft Store, Xbox),
lo organiza en un grid con carpetas y funciones, y lo abre con un clic, con un
atajo global o desde la bandeja del sistema.

> Versión actual: **0.14.2** — ver [CAMBIOS_0.14.2.md](./CAMBIOS_0.14.2.md)
> y [CAMBIOS_0.14.1.md](./CAMBIOS_0.14.1.md).

![AccessH](docs/screenshots/main.png)

## Novedades principales de 0.14.2

- **Configuración renovada**: modal centrado con **pestañas** tipo navegador
  (General, Personalización, Apariencia y Acerca de AccessH), al estilo de
  Crimson.Hov, con navegación por teclado y "Acerca de AccessH" integrado como
  pestaña.
- **Gatito de donación** (el mismo de Crimson.Hov): aparece cada tanto en una
  esquina al azar, saluda con un globo, se vuelve translúcido al pasar el
  mouse y su cajita abre el menú de apoyo (Ko-fi / PayPal). Se pausa al
  ocultar la ventana, se esconde con los modales y se puede desactivar con
  **General → Ocultar publicidad**.
- **Transparencia inmediata**: el fondo translúcido y el difuminado se aplican
  al instante. Al pasar el mouse por "Translúcido" se precarga la captura del
  escritorio y, al hacer clic, el efecto aparece en el mismo frame (sin
  fundidos de 200 ms ni esperas de ~1 s).
- **Base 0.14.1**: personalización completa (perfiles de color, brillo, acento
  y tono), fondos con imagen o translúcido real, animaciones, tipografía
  Manrope empaquetada, seguridad reforzada, instancia única, papelera nativa y
  correcciones de selección múltiple y ventana de carpeta.

## Funciones

- Detección automática de apps instaladas, accesos directos, apps de Steam,
  Epic Games, Microsoft Store, Xbox y accesos útiles de Windows (Extras).
- Carpetas normales (ventana flotante con vista previa 2×2, color, portada e
  icono propio) y **funciones** (abren varias apps en secuencia con retardo).
- Crear una carpeta arrastrando una app sobre otra durante 1,5 s (con vista
  previa estilo Android), reordenar arrastrando, mover entre carpetas.
- Clic para abrir, **triple clic** o `Shift+Enter` para abrir como
  administrador, `Ctrl/Shift+clic` para selección múltiple y barra de acciones.
- Menú contextual con editar nombre/icono, mover a carpeta, eliminar, vaciar
  la Papelera de reciclaje (con icono que cambia según su estado).
- Atajo global configurable para mostrar/ocultar, inicio con Windows con
  retraso configurable (Programador de tareas con alternativa en Registro),
  inicio minimizado, bandeja del sistema con "Mostrar", "Acerca de" y "Salir".
- Búsqueda global (`Ctrl+K`), filtro por carpetas, ocultar bloatware al
  agregar, refrescar íconos, selección múltiple al agregar apps.
- Configuración centrada con pestañas, "Acerca de AccessH" integrado y gatito
  de donación opcional (**Ocultar publicidad** en General).
- Español e inglés.

## Capturas

| Configuración (General) | Personalización | Acerca de AccessH |
|---|---|---|
| ![Configuración](docs/screenshots/settings.png) | ![Personalización](docs/screenshots/personalizacion.png) | ![Acerca de](docs/screenshots/about.png) |

| Gatito de donación | Fondo translúcido (difuminado real) |
|---|---|
| ![Gatito de donación](docs/screenshots/cat.png) | ![Translúcido](docs/screenshots/translucent.png) |

## Descargar e instalar

Los instaladores se publican en
[GitHub Releases](https://github.com/Hovilden/AccessH/releases):

| Archivo | Descripción |
|---|---|
| `AccessH_0.14.2_x64-setup.exe` | Instalador NSIS (recomendado, perMachine) |
| `AccessH_0.14.2_x64_en-US.msi` | Instalador MSI (Windows Installer) |
| `AccessH_0.14.2_portable.zip` | Versión portable (`AccessH.exe` + `assets/`, sin instalador) |
| `SHA256SUMS.txt` | Hashes SHA-256 de los archivos anteriores |

> AccessH pide privilegios de administrador al ejecutarse (igual que la
> versión original) para poder lanzar apps elevadas y crear la tarea de
> inicio. Requiere Windows 10/11 con WebView2.

## Compilar

Requisitos: Windows 10/11 con WebView2, [Rust](https://rustup.rs) estable,
Node.js 20+ y Visual Studio Build Tools con "Desarrollo para el escritorio con
C++".

```powershell
npm install
npm run dev              # desarrollo (ventana con DevTools)
npm run check            # sintaxis + pruebas de frontend y seguridad estática
npm run build            # instaladores NSIS y MSI en src-tauri/target/release/bundle/
npm run build-portable   # solo el .exe en src-tauri/target/release/accessh.exe
cd app-launcher; cargo test
cd src-tauri;    cargo test
```

## Estructura

```
AccessH/
├─ src/                  Frontend estático (HTML + CSS + JS sin bundler)
│  ├─ index.html         Marcado (sin scripts ni manejadores inline)
│  ├─ styles.css         Tema, perfiles, fondos, animaciones
│  ├─ utils.js           Utilidades puras (color, texto, clamps) — testeable en Node
│  ├─ i18n.js            Textos ES/EN
│  ├─ tauri-bridge.js    Puente con lista blanca de comandos y eventos
│  ├─ cat.js             Gatito animado de donación (SVG + animación + menú)
│  ├─ app.js             Lógica de la interfaz
│  └─ assets/            Manrope (OFL) y avatar del creador
├─ src-tauri/            Backend Rust (Tauri 2)
│  ├─ src/commands.rs    Comandos expuestos al frontend
│  ├─ src/security.rs    Validación de entradas + pruebas
│  ├─ src/translucent.rs Captura GDI y exclusión WDA para el difuminado real
│  ├─ src/window.rs      Ventana, bandeja, primer plano y bounds
│  ├─ src/tray.rs        Bandeja (Mostrar / Acerca de / Salir)
│  ├─ src/hotkey.rs      Atajo global
│  ├─ src/autostart.rs   Tarea programada / Registro
│  ├─ src/storage.rs     JSON atómico en %APPDATA%\accessh
│  ├─ src/icon_cache.rs  Caché de iconos en disco
│  └─ capabilities/      Permisos mínimos de la ventana
├─ app-launcher/         Crate aislado: detección, iconos, lanzamiento y papelera
├─ tests/                Pruebas de Node (utilidades, i18n, seguridad estática)
├─ docs/screenshots/     Capturas para el README
├─ SECURITY.md           Modelo de seguridad
├─ CAMBIOS_0.14.2.md     Notas de la versión actual
├─ CAMBIOS_0.14.1.md     Notas de la versión anterior
└─ THIRD_PARTY_LICENSES.txt
```

## Datos del usuario

Se guardan en `%APPDATA%\accessh\` con los mismos nombres que en versiones
anteriores, así que **tus apps, carpetas y ajustes se conservan**:

- `accessh-data.json` — apps, carpetas y ajustes (incluida la apariencia).
- `accessh-appcache.json` — última detección de apps instaladas.
- `accessh-bounds.json` — tamaño y posición de la ventana.
- `icons/` — caché de iconos extraídos.
- `accessh-error.log` — registro de errores (se rota a 512 KB).

## Seguridad

Consulta [SECURITY.md](./SECURITY.md). Resumen: sin servidores ni telemetría,
CSP estricta, sin scripts inline, permisos mínimos, comandos Rust validados,
enlaces externos solo `http/https`, sin DevTools en release y datos solo en
local.

## Créditos

- Creado y mantenido por **Hovilden** — [linktr.ee/hovil](https://linktr.ee/hovil).
- Técnicas de translucidez/difuminado, perfiles de color, apariencia,
  seguridad, pestañas de configuración y el gatito de donación inspirados en
  **Crimson.Hov 0.97.1** (mismo autor). El SVG del gatito y sus datos de
  animación provienen de `gatito-animado-mejorado.html` (aportado por el
  autor del proyecto) y se usan con su permiso.
- Tipografía [Manrope](https://fonts.google.com/specimen/Manrope) (SIL OFL 1.1).
- Construido con [Tauri 2](https://tauri.app), [Rust](https://www.rust-lang.org)
  y WebView2. Licencias de terceros en
  [THIRD_PARTY_LICENSES.txt](./THIRD_PARTY_LICENSES.txt).

## Licencia

[MIT](./LICENSE.txt) © 2026 Hovilden.
