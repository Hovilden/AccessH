// ─────────────────────────────────────────────────────────────────────────────
// Glue para Tauri 2: copia este archivo a `src-tauri/src/launcher_commands.rs`, añade
//   app-launcher = { path = "../app-launcher" }      (en Cargo.toml)
//   tauri = { version = "2", features = [...] } + tokio = { version = "1", features = ["sync"] }
// y registra los comandos:
//   mod launcher_commands;
//   .invoke_handler(tauri::generate_handler![
//       launcher_commands::detect_apps, launcher_commands::launch_app,
//       launcher_commands::launch_multiple, launcher_commands::extract_icon,
//       launcher_commands::check_app_exists, launcher_commands::validate_saved_apps,
//       launcher_commands::sync_saved_apps, launcher_commands::bloatware_names,
//   ])
// Con `app.withGlobalTauri: true` el frontend los llama con `launcher-api.js`.
// ─────────────────────────────────────────────────────────────────────────────
use app_launcher::launch::LaunchRequest;
use app_launcher::DetectedApp;
use serde_json::Value;
use tauri::async_runtime::spawn_blocking;

#[tauri::command]
pub async fn detect_apps() -> Vec<DetectedApp> {
    spawn_blocking(app_launcher::detect::detect_apps).await.unwrap_or_default()
}

#[tauri::command]
pub async fn launch_app(exe_path: String, as_admin: Option<bool>, extra_args: Option<String>) -> bool {
    spawn_blocking(move || {
        app_launcher::launch::launch_app(&exe_path, as_admin.unwrap_or(false), extra_args.as_deref().unwrap_or(""))
    })
    .await
    .unwrap_or(false)
}

#[tauri::command]
pub async fn launch_multiple(items: Vec<LaunchRequest>) -> bool {
    spawn_blocking(move || app_launcher::launch::launch_multiple(&items)).await.unwrap_or(false)
}

/// Devuelve `data:image/png;base64,…` o `null`. Cada llamada lanza PowerShell: limita la concurrencia
/// desde el frontend (p. ej. 6 a la vez) o con un `tokio::sync::Semaphore`.
#[tauri::command]
pub async fn extract_icon(exe_path: Option<String>, icon_path: Option<String>) -> Option<String> {
    let main = icon_path.clone().filter(|s| !s.is_empty()).or(exe_path.filter(|s| !s.is_empty()));
    spawn_blocking(move || app_launcher::icons::extract_icon(main.as_deref(), icon_path.as_deref()))
        .await
        .ok()
        .flatten()
}

#[tauri::command]
pub fn check_app_exists(exe_path: String) -> bool {
    app_launcher::sync::app_path_exists(&exe_path)
}

#[tauri::command]
pub fn validate_saved_apps(saved: Vec<Value>) -> Value {
    serde_json::to_value(app_launcher::sync::validate_saved_apps(saved)).unwrap_or(Value::Null)
}

#[tauri::command]
pub fn sync_saved_apps(mut saved: Vec<Value>, fresh: Vec<DetectedApp>) -> Value {
    let changed = app_launcher::sync::sync_saved_apps(&mut saved, &fresh);
    serde_json::json!({ "apps": saved, "changed": changed })
}

#[tauri::command]
pub fn bloatware_names(names: Vec<String>) -> Vec<String> {
    app_launcher::bloatware::bloatware_names(names.iter().map(|s| s.as_str()))
}
