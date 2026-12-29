//! Comandos expuestos al frontend.
//!
//! Todas las entradas que abren procesos, enlaces o escriben datos pasan por
//! `security::*` (tamaño, caracteres de control, esquema http/https y forma
//! del JSON) para reducir la superficie de ataque si la webview se viera
//! comprometida.

use crate::state::AppState;
use crate::security;
use crate::{autostart, debug_log, hotkey, storage, tray, window};
use app_launcher::launch::LaunchRequest;
use app_launcher::DetectedApp;
use serde_json::{json, Value};
use std::collections::HashSet;
use std::sync::atomic::Ordering;
use tauri::async_runtime::spawn_blocking;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_dialog::DialogExt;

fn st(app: &AppHandle) -> tauri::State<'_, AppState> {
    app.state::<AppState>()
}

/// Rutas de lanzamiento que el usuario tiene guardadas en su launcher
/// (`apps[].exePath`, en minúsculas). `launch_app`/`launch_multiple` solo
/// aceptan destinos de esta lista: una webview comprometida no puede lanzar un
/// ejecutable arbitrario que no esté en los datos del usuario.
fn known_launch_targets(app: &AppHandle) -> HashSet<String> {
    let s = st(app);
    let data = s.data.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    let mut set = HashSet::new();
    if let Some(apps) = data.get("apps").and_then(|v| v.as_array()) {
        for a in apps {
            if let Some(p) = a.get("exePath").and_then(|v| v.as_str()) {
                let p = p.trim();
                if !p.is_empty() {
                    set.insert(p.to_lowercase());
                }
            }
        }
    }
    set
}

fn apps_json(apps: &Option<Vec<DetectedApp>>) -> Value {
    serde_json::to_value(apps.clone().unwrap_or_default()).unwrap_or_else(|_| json!([]))
}

// ─────────────────────────── datos y app ───────────────────────────

#[tauri::command]
pub async fn get_data(app: AppHandle) -> Value {
    st(&app).data.lock().unwrap().clone()
}

#[tauri::command]
pub async fn save_data(app: AppHandle, data: Value) -> bool {
    if let Err(e) = security::validate_data(&data) {
        debug_log::log_line(&st(&app).data_dir, &format!("save_data rechazado: {e}"));
        return false;
    }
    let s = st(&app);
    storage::save_data(&s.data_dir, &data);
    *s.data.lock().unwrap() = data;
    true
}

#[tauri::command]
pub fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[tauri::command]
pub async fn get_assets_path(app: AppHandle) -> String {
    st(&app).assets_dir.to_string_lossy().to_string()
}

/// Abre un enlace externo en el navegador del sistema. Solo http/https.
#[tauri::command]
pub async fn open_external_url(app: AppHandle, url: String) -> Result<(), String> {
    let target = security::validate_external_url(&url)?;
    open::that_detached(&target).map_err(|e| {
        debug_log::log_line(&st(&app).data_dir, &format!("open_external_url falló: {e}"));
        e.to_string()
    })
}

/// Abre la carpeta de assets empaquetada (no acepta rutas arbitrarias).
#[tauri::command]
pub async fn open_assets_folder(app: AppHandle) -> bool {
    let dir = st(&app).assets_dir.clone();
    open::that_detached(dir).is_ok()
}

/// Abre el registro de errores con el programa de texto predeterminado.
#[tauri::command]
pub async fn open_error_log(app: AppHandle) -> Result<(), String> {
    let path = debug_log::ensure_log_file(&st(&app).data_dir);
    open::that_detached(path).map_err(|e| e.to_string())
}

// ─────────────────────────── detección ───────────────────────────

#[tauri::command]
pub async fn get_cached_apps(app: AppHandle) -> Value {
    let s = st(&app);
    let apps = s.cached_apps.lock().unwrap().clone();
    json!({ "apps": apps_json(&apps), "scanning": s.scan_in_progress.load(Ordering::SeqCst) })
}

/// Ejecuta la detección completa y emite `scan-started` / `scan-complete`.
pub async fn run_scan(app: AppHandle) -> Value {
    let s = st(&app);
    if s.scan_in_progress.swap(true, Ordering::SeqCst) {
        let apps = s.cached_apps.lock().unwrap().clone();
        return json!({ "apps": apps_json(&apps), "scanning": true });
    }
    let _ = app.emit("scan-started", ());
    let detected = spawn_blocking(app_launcher::detect::detect_apps).await.ok();
    if let Some(apps) = detected {
        storage::save_cache(&s.data_dir, &apps);
        prune_icons(&s, &apps);
        *s.cached_apps.lock().unwrap() = Some(apps);
    }
    s.scan_in_progress.store(false, Ordering::SeqCst);
    let _ = app.emit("scan-complete", ());
    let apps = s.cached_apps.lock().unwrap().clone();
    json!({ "apps": apps_json(&apps), "scanning": false })
}

#[tauri::command]
pub async fn scan_apps(app: AppHandle) -> Value {
    run_scan(app).await
}

#[tauri::command]
pub async fn sync_saved_apps(saved: Option<Vec<Value>>, fresh: Option<Vec<DetectedApp>>) -> Value {
    match (saved, fresh) {
        (Some(mut saved), Some(fresh)) => {
            let changed = app_launcher::sync::sync_saved_apps(&mut saved, &fresh);
            json!({ "apps": saved, "changed": changed })
        }
        (saved, _) => json!(saved),
    }
}

#[tauri::command]
pub async fn check_app_exists(exe_path: Option<String>) -> bool {
    app_launcher::sync::app_path_exists(exe_path.as_deref().unwrap_or(""))
}

#[tauri::command]
pub async fn get_bloatware_names(detected_apps: Option<Vec<Value>>) -> Vec<String> {
    let apps = detected_apps.unwrap_or_default();
    app_launcher::bloatware::bloatware_names(apps.iter().filter_map(|a| a.get("name").and_then(|n| n.as_str())))
}

#[tauri::command]
pub async fn validate_saved_apps(saved_apps: Option<Vec<Value>>) -> Value {
    match saved_apps {
        Some(list) if !list.is_empty() => {
            serde_json::to_value(app_launcher::sync::validate_saved_apps(list)).unwrap_or(Value::Null)
        }
        _ => json!({ "removed": [], "changed": false }),
    }
}

// ─────────────────────────── íconos ───────────────────────────

#[tauri::command]
pub async fn extract_icon(
    app: AppHandle,
    exe_path: Option<String>,
    icon_path: Option<String>,
    force: Option<bool>,
) -> Option<String> {
    let main = icon_path.clone().filter(|s| !s.is_empty()).or(exe_path.filter(|s| !s.is_empty()))?;
    if security::validate_icon_source(&main).is_err() {
        return None;
    }
    if let Some(ip) = icon_path.as_deref().filter(|s| !s.is_empty()) {
        if security::validate_icon_source(ip).is_err() {
            return None;
        }
    }
    let s = st(&app);
    if !force.unwrap_or(false) {
        if let Some(cached) = s.icon_cache.get(&main) {
            return Some(cached);
        }
    }
    let slots = s.icon_slots.clone();
    let _permit = slots.acquire_owned().await.ok()?;
    let key = main.clone();
    let mut url = {
        let (m, ip) = (main.clone(), icon_path.clone());
        spawn_blocking(move || app_launcher::icons::extract_icon(Some(&m), ip.as_deref())).await.ok().flatten()
    };
    // Un fallo puntual (PowerShell ocupado, timeout) se reintenta una vez antes de rendirse.
    if url.is_none() {
        let (m, ip) = (main, icon_path);
        url = spawn_blocking(move || app_launcher::icons::extract_icon(Some(&m), ip.as_deref())).await.ok().flatten();
    }
    if let Some(u) = &url {
        s.icon_cache.put(&key, u);
    }
    url
}

/// Borra del caché los íconos de apps que ya no están detectadas ni guardadas por el usuario.
fn prune_icons(s: &AppState, detected: &[DetectedApp]) {
    if detected.is_empty() {
        return; // una detección fallida no debe vaciar el caché
    }
    let mut keep: std::collections::HashSet<String> = std::collections::HashSet::new();
    let mut add = |p: &str| {
        if !p.trim().is_empty() {
            keep.insert(p.trim().to_lowercase());
        }
    };
    for a in detected {
        add(&a.exe_path);
        if let Some(ip) = &a.icon_path {
            add(ip);
        }
    }
    if let Some(apps) = s.data.lock().unwrap()["apps"].as_array() {
        for a in apps {
            for k in ["exePath", "iconPath"] {
                if let Some(v) = a.get(k).and_then(|v| v.as_str()) {
                    add(v);
                }
            }
        }
    }
    s.icon_cache.prune(&keep);
}

// ─────────────────────────── lanzamiento ───────────────────────────

#[tauri::command]
pub async fn launch_app(app: AppHandle, exe_path: String, as_admin: Option<bool>, extra_args: Option<String>) -> bool {
    let args = extra_args.unwrap_or_default();
    let clean = match security::validate_launch_path(&exe_path) {
        Ok(p) => p.to_string(),
        Err(e) => {
            debug_log::log_line(&st(&app).data_dir, &format!("launch_app rechazado: {e}"));
            return false;
        }
    };
    if !known_launch_targets(&app).contains(&clean.to_lowercase()) {
        debug_log::log_line(&st(&app).data_dir, "launch_app rechazado: destino fuera de las apps guardadas");
        return false;
    }
    if let Err(e) = security::validate_extra_args(&args) {
        debug_log::log_line(&st(&app).data_dir, &format!("launch_app rechazado: {e}"));
        return false;
    }
    let path = clean.clone();
    let ok = spawn_blocking(move || {
        app_launcher::launch::launch_app(&clean, as_admin.unwrap_or(false), &args)
    })
    .await
    .unwrap_or(false);
    if !ok {
        debug_log::log_line(&st(&app).data_dir, &format!("launch_app falló: {path}"));
    }
    ok
}

#[tauri::command]
pub async fn launch_multiple(app: AppHandle, items: Vec<LaunchRequest>) -> bool {
    if items.is_empty() || items.len() > security::MAX_LAUNCH_BATCH {
        debug_log::log_line(&st(&app).data_dir, "launch_multiple rechazado: lote inválido");
        return false;
    }
    let known = known_launch_targets(&app);
    let mut clean = Vec::with_capacity(items.len());
    for it in items {
        let Ok(path) = security::validate_launch_path(&it.exe_path) else {
            debug_log::log_line(&st(&app).data_dir, "launch_multiple rechazado: ruta inválida");
            return false;
        };
        if !known.contains(&path.to_lowercase()) {
            debug_log::log_line(&st(&app).data_dir, "launch_multiple rechazado: destino fuera de las apps guardadas");
            return false;
        }
        if security::validate_extra_args(&it.extra_args).is_err() {
            debug_log::log_line(&st(&app).data_dir, "launch_multiple rechazado: argumentos inválidos");
            return false;
        }
        clean.push(LaunchRequest {
            exe_path: path.to_string(),
            as_admin: it.as_admin,
            extra_args: it.extra_args,
        });
    }
    spawn_blocking(move || app_launcher::launch::launch_multiple(&clean)).await.unwrap_or(false)
}

#[tauri::command]
pub async fn open_file_dialog(app: AppHandle) -> Value {
    let mut dialog = app
        .dialog()
        .file()
        .set_title("Seleccionar aplicación")
        .add_filter("Aplicaciones", &["exe", "lnk"])
        .add_filter("Scripts", &["bat", "cmd", "ps1"])
        .add_filter("Utilidades", &["msc", "cpl", "url"]);
    if let Some(w) = window::main_window(&app) {
        dialog = dialog.set_parent(&w);
    }
    let picked = spawn_blocking(move || dialog.blocking_pick_file()).await.ok().flatten();
    let Some(path) = picked.and_then(|p| p.into_path().ok()) else { return Value::Null };

    let file_path = path.to_string_lossy().to_string();
    let file_name = path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    let lower = file_name.to_lowercase();
    // Solo se aceptan los mismos formatos que AccessH sabe lanzar (el diálogo
    // tiene un filtro "Todos"; si el usuario elige otra cosa, no se agrega).
    let ext = [".exe", ".lnk", ".bat", ".cmd", ".ps1", ".msc", ".cpl", ".url"]
        .iter()
        .find(|ext| lower.ends_with(*ext));
    let Some(ext) = ext else { return Value::Null };
    if security::validate_launch_path(&file_path).is_err() {
        return Value::Null;
    }
    let name = file_name[..file_name.len() - ext.len()].to_string();
    let fp = file_path.clone();
    let icon = spawn_blocking(move || app_launcher::icons::extract_icon(Some(&fp), None)).await.ok().flatten();
    json!({ "filePath": file_path, "name": name, "icon": icon })
}

// ─────────────────────────── Papelera (Extras) ───────────────────────────

#[tauri::command]
pub async fn empty_recycle_bin() -> Value {
    match spawn_blocking(app_launcher::extras::empty_recycle_bin).await {
        Ok(Ok(())) => json!({ "ok": true }),
        Ok(Err(e)) => json!({ "ok": false, "error": e }),
        Err(e) => json!({ "ok": false, "error": e.to_string() }),
    }
}

#[tauri::command]
pub async fn recycle_bin_has_items() -> Value {
    let (has, count) = spawn_blocking(app_launcher::extras::recycle_bin_has_items).await.unwrap_or((false, 0));
    json!({ "hasItems": has, "count": count })
}

#[tauri::command]
pub async fn extract_recycle_icon(app: AppHandle) -> Option<String> {
    let slots = st(&app).icon_slots.clone();
    let _permit = slots.acquire_owned().await.ok()?;
    spawn_blocking(app_launcher::extras::recycle_bin_icon).await.ok().flatten()
}

// ─────────────────────────── sistema ───────────────────────────

#[tauri::command]
pub async fn set_autostart(enable: Option<bool>, delay: Option<u32>) -> bool {
    let (enable, delay) = (enable.unwrap_or(false), delay.unwrap_or(120).min(3600));
    spawn_blocking(move || autostart::set_autostart(enable, delay)).await.unwrap_or(false)
}

/// Reemplaza el atajo global y devuelve `true` si quedó registrado.
#[tauri::command]
pub async fn update_hotkey(app: AppHandle, hotkey: Option<String>) -> bool {
    let hk = hotkey.unwrap_or_default();
    if hk.chars().count() > 64 {
        return false;
    }
    let (tx, rx) = std::sync::mpsc::channel::<bool>();
    let handle = app.clone();
    // El registro de atajos globales debe hacerse en el hilo principal.
    if app
        .run_on_main_thread(move || {
            let ok = hotkey::register(&handle, &hk);
            let _ = tx.send(ok);
        })
        .is_err()
    {
        return false;
    }
    spawn_blocking(move || rx.recv_timeout(std::time::Duration::from_secs(2)).unwrap_or(false))
        .await
        .unwrap_or(false)
}

// ─────────────────────────── ventana ───────────────────────────

#[tauri::command]
pub fn quit_app(app: AppHandle) {
    tray::quit(&app);
}

#[tauri::command]
pub fn window_minimize(app: AppHandle) {
    window::hide_main(&app);
}

#[tauri::command]
pub fn window_hide(app: AppHandle) {
    window::hide_main(&app);
}

#[tauri::command]
pub fn window_maximize(app: AppHandle) {
    if let Some(w) = window::main_window(&app) {
        if w.is_maximized().unwrap_or(false) {
            let _ = w.unmaximize();
        } else {
            let _ = w.maximize();
        }
    }
}

/// El frontend avisa cuando terminó de cargar (equivalente a `ready-to-show`): evita mostrar una ventana en blanco.
#[tauri::command]
pub fn frontend_ready(app: AppHandle) {
    let s = st(&app);
    if !s.start_hidden && !s.shown_once.swap(true, Ordering::SeqCst) {
        if let Some(w) = window::main_window(&app) {
            window::show_main(&app);
            let _ = w.set_focus();
        }
    }
}

// ─────────────────────────── diagnóstico ───────────────────────────

#[tauri::command]
pub fn log_error(app: AppHandle, message: String) {
    debug_log::log_line(&st(&app).data_dir, &message);
}
