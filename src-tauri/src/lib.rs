mod autostart;
mod commands;
mod debug_log;
mod hotkey;
mod icon_cache;
mod security;
mod state;
mod storage;
mod translucent;
mod tray;
mod window;

use state::AppState;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{Manager, RunEvent};

pub fn run() {
    let app = tauri::Builder::default()
        // Instancia única: si AccessH ya está abierto (p. ej. en la bandeja), un
        // segundo lanzamiento solo trae la ventana existente al frente.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            window::show_main(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            commands::get_data,
            commands::save_data,
            commands::get_app_version,
            commands::get_assets_path,
            commands::open_external_url,
            commands::open_assets_folder,
            commands::open_error_log,
            commands::get_cached_apps,
            commands::scan_apps,
            commands::sync_saved_apps,
            commands::check_app_exists,
            commands::get_bloatware_names,
            commands::validate_saved_apps,
            commands::extract_icon,
            commands::launch_app,
            commands::launch_multiple,
            commands::open_file_dialog,
            commands::empty_recycle_bin,
            commands::recycle_bin_has_items,
            commands::extract_recycle_icon,
            commands::set_autostart,
            commands::update_hotkey,
            commands::quit_app,
            commands::window_minimize,
            commands::window_hide,
            commands::window_maximize,
            commands::frontend_ready,
            commands::log_error,
            translucent::translucent_capture_set_active,
            translucent::translucent_capture_frame,
        ])
        .on_window_event(window::on_window_event)
        .setup(|app| {
            let handle = app.handle().clone();

            // ── Datos persistentes (%APPDATA%\accessh) ──
            let base = app.path().data_dir()?;
            let data_dir = storage::data_dir(base);
            let data = storage::load_data(&data_dir);
            let cache = storage::load_cache(&data_dir);
            let bounds = storage::load_bounds(&data_dir);
            let assets_dir = storage::find_assets_dir(app.path().resource_dir().ok());

            // Arranque oculto: `--hidden` (inicio con Windows) o ajuste "Iniciar minimizado".
            // No se modifica el ajuste guardado del usuario.
            let hidden_flag = std::env::args().any(|a| a == "--hidden");
            let setting_hidden = data["settings"]["startMinimized"].as_bool().unwrap_or(false);
            let hotkey_setting = data["settings"]["hotkey"].as_str().unwrap_or("Alt+Space").to_string();
            let need_scan = cache.is_none();

            app.manage(AppState {
                data: Mutex::new(data),
                cached_apps: Mutex::new(cache),
                scan_in_progress: AtomicBool::new(false),
                quitting: AtomicBool::new(false),
                start_hidden: hidden_flag || setting_hidden,
                shown_once: AtomicBool::new(false),
                icon_cache: icon_cache::IconCache::new(&data_dir),
                data_dir,
                assets_dir: assets_dir.clone(),
                last_bounds_write: Mutex::new(Instant::now()),
                icon_slots: Arc::new(tokio::sync::Semaphore::new(6)),
            });

            // ── Ventana, bandeja y atajo ──
            if let Some(w) = window::main_window(&handle) {
                window::restore_bounds(&w, bounds);
            }
            tray::create(app, &assets_dir)?;
            hotkey::register(&handle, &hotkey_setting);

            // Si el frontend no avisa (error de carga), mostrar igualmente tras unos segundos.
            {
                let h = handle.clone();
                tauri::async_runtime::spawn(async move {
                    tokio::time::sleep(Duration::from_secs(5)).await;
                    let s = h.state::<AppState>();
                    if !s.start_hidden && !s.shown_once.swap(true, Ordering::SeqCst) {
                        window::show_main(&h);
                    }
                });
            }

            // Primera ejecución (sin caché): detectar apps en segundo plano.
            if need_scan {
                let h = handle.clone();
                tauri::async_runtime::spawn(async move {
                    commands::run_scan(h).await;
                });
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error al construir AccessH");

    app.run(|app_handle, event| {
        if let RunEvent::ExitRequested { code, api, .. } = event {
            // `code == None`: se cerró la última ventana → seguir vivo en la bandeja.
            // `Some(_)`: salida explícita (Salir) → permitir.
            let quitting = app_handle.state::<AppState>().quitting.load(Ordering::SeqCst);
            if code.is_none() && !quitting {
                api.prevent_exit();
            }
        }
    });
}
