# app-launcher

Sistema de **detección de aplicaciones instaladas** y **lanzamiento de apps** extraído de AccessH
(Windows). Es un crate de Rust **independiente de Tauri**: lo puedes usar desde Tauri, egui, una CLI, etc.

## Qué incluye

| Módulo | Función principal | Qué hace |
|---|---|---|
| `detect` | `detect_apps()` | Steam (`libraryfolders.vdf` + `appmanifest_*.acf`, incluida la ruta del registro), Epic Games (manifiestos `.item`), Microsoft Store / Xbox (`Get-AppxPackage`), accesos directos del Menú Inicio y claves `Uninstall` del Registro. Deduplica por nombre y por ruta con prioridad Steam > Epic/Store > instalada > acceso directo > sistema. |
| `icons` | `extract_icon(file_path, icon_override)` | Devuelve `data:image/png;base64,…` (hasta 256 px) para .exe/.lnk/.dll, PNG de apps UWP y rutas `shell:`. Resuelve .lnk y Discord/Squirrel. |
| `launch` | `launch_app(path, as_admin, extra_args)` / `launch_multiple(&[LaunchRequest])` | .exe con argumentos, .lnk (destino + argumentos + carpeta de trabajo), URIs (`steam://…`), Epic (arranca el launcher y espera a que esté listo), `shell:AppsFolder\…`, `.msc`/`.cpl`, administrador (UAC). |
| `sync` | `app_path_exists`, `validate_saved_apps`, `sync_saved_apps` | Mantienen una lista guardada por el usuario al día con lo detectado. Trabajan con `serde_json::Value`, así que **no pisan los campos propios** de tu app. |
| `bloatware` | `is_bloatware`, `bloatware_names` | Lista de apps preinstaladas/OEM/adware para ocultarlas. |
| `extras` | `recycle_bin_has_items`, `empty_recycle_bin`, `recycle_bin_icon` | Opcional (Papelera). Desde 0.2.0, contar y vaciar usan la API nativa de Windows (`SHQueryRecycleBinW` / `SHEmptyRecycleBinW`), sin PowerShell. Puedes borrar el módulo si no lo necesitas. |

`DetectedApp` se serializa en camelCase: `{ name, exePath, source, iconPath?, steamAppId? }`.
`source` es `steam | epic | msstore | xbox | installed | system`.

## Uso en Rust

```toml
# Cargo.toml
app-launcher = { path = "../app-launcher" }
```

```rust
let apps = app_launcher::detect::detect_apps();          // bloqueante: úsalo en un hilo aparte
let icon = app_launcher::icons::extract_icon(Some(&apps[0].exe_path), apps[0].icon_path.as_deref());
app_launcher::launch::launch_app(&apps[0].exe_path, false, "");
```

Probar sin escribir código (en Windows):

```
cargo run --example scan
cargo run --example launch -- "C:\Windows\notepad.exe"
cargo run --example launch -- steam://rungameid/730
```

## Integración con Tauri 2

1. Añade la dependencia en `src-tauri/Cargo.toml`.
2. Copia `integration/tauri_commands.rs` a `src-tauri/src/launcher_commands.rs` y registra los comandos
   (las instrucciones están en la cabecera del archivo).
3. Con `"withGlobalTauri": true`, copia `integration/launcher-api.js` al frontend y usa
   `Launcher.detectApps()`, `Launcher.launch(path)`, `Launcher.icon(exePath, iconPath)`, etc.
   El cliente limita a 6 los procesos de extracción de íconos simultáneos.

No requiere permisos de capabilities: son comandos propios de la app, no de plugins.

## Notas de diseño

* **Bloqueante a propósito**: la detección y los íconos hacen E/S y lanzan procesos; ejecútalos con
  `spawn_blocking` (el glue ya lo hace).
* **PowerShell oculto** (`CREATE_NO_WINDOW`) solo para dos cosas: lista de apps UWP (`appx.ps1`, que omite
  paquetes de sistema con nombre GUID ilegible) y extracción de íconos de alta resolución. Los scripts
  están en `src/scripts/*.ps1` y reciben parámetros con nombre (no se interpolan rutas dentro del script).
  La Papelera usa API nativa (`shell32`) desde 0.2.0.
* **COM / registro nativos**: los .lnk se leen con `IShellLink` (resuelve accesos MSI "advertised") y el
  Registro con `winreg`; ShellExecute con verbo `runas` para administrador.
* **Fuera de Windows** el crate compila (los tests de parseo/deduplicación corren en cualquier SO) pero
  `detect_apps()` devuelve solo lo que sea posible sin APIs de Windows (nada) y los lanzamientos
  específicos devuelven `false`.
* Tests: `cargo test` (18 tests: parseo de VDF/ACF/Epic/appx, deduplicación, sync/validate, etc.).

## Licencia

MIT.
