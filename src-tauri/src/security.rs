//! Validación de todo lo que llega desde el frontend.
//!
//! La webview es la única entrada de datos "externa" de AccessH, así que los
//! comandos que abren procesos, enlaces o escriben archivos comprueban tamaño,
//! caracteres de control y formato antes de tocar el sistema.
//!
//! v0.15.0 refuerza dos superficies que antes eran demasiado permisivas:
//! - `validate_launch_path` solo acepta rutas absolutas de Windows, las carpetas
//!   especiales conocidas del shell (`shell:AppsFolder\…`, Papelera, Documentos,
//!   Descargas, Escritorio, Imágenes, Música, Vídeos, Panel de control) y las
//!   dos URI de juegos que usa AccessH (`steam://rungameid/<id>` y
//!   `com.epicgames.launcher://apps/…`). Cualquier otro esquema (`ms-msdt:`,
//!   `http:`, `file:`, …) o ruta relativa se rechaza.
//! - `validate_external_url` exige https, sin credenciales ni puerto raro, y
//!   limita los dominios a los enlaces oficiales de AccessH.

use serde_json::Value;

pub const MAX_PATH_LEN: usize = 4096;
pub const MAX_ARGS_LEN: usize = 2048;
pub const MAX_URL_LEN: usize = 2048;
pub const MAX_DATA_BYTES: usize = 32 * 1024 * 1024;
pub const MAX_LOG_LEN: usize = 2000;
pub const MAX_LAUNCH_BATCH: usize = 64;
pub const MAX_APPS: usize = 5000;
pub const MAX_FOLDERS: usize = 1000;
pub const MAX_NAME_LEN: usize = 512;

/// Dominios que AccessH abre en el navegador (enlaces de "Acerca de" y del
/// gatito de donación). Cualquier otro se rechaza en el backend.
const ALLOWED_EXTERNAL_HOSTS: &[&str] = &["github.com", "linktr.ee", "ko-fi.com", "www.paypal.com"];

fn has_forbidden_control(s: &str, allow_newlines: bool) -> bool {
    s.chars().any(|c| {
        if c == '\0' {
            return true;
        }
        if allow_newlines && (c == '\n' || c == '\r' || c == '\t') {
            return false;
        }
        c.is_control()
    })
}

/// ¿Empieza con un esquema URI (`esquema:…`)? `C:\ruta` no cuenta como esquema.
fn looks_like_uri(s: &str) -> bool {
    let bytes = s.as_bytes();
    if bytes.is_empty() || !bytes[0].is_ascii_alphabetic() {
        return false;
    }
    let mut i = 1;
    while i < bytes.len()
        && (bytes[i].is_ascii_alphanumeric() || matches!(bytes[i], b'+' | b'-' | b'.'))
    {
        i += 1;
    }
    if i >= bytes.len() || bytes[i] != b':' {
        return false;
    }
    // "C:\..." o "C:/..." es una ruta con letra de unidad, no un esquema.
    if i == 1 && matches!(bytes.get(2), Some(b'\\') | Some(b'/')) {
        return false;
    }
    true
}

/// Ruta absoluta de Windows: `C:\…`, `C:/…` o UNC `\\servidor\…`.
fn is_absolute_windows_path(s: &str) -> bool {
    let b = s.as_bytes();
    if b.len() >= 3 && b[0].is_ascii_alphabetic() && b[1] == b':' && (b[2] == b'\\' || b[2] == b'/') {
        return true;
    }
    s.starts_with("\\\\")
}

/// Carpetas especiales del shell que AccessH usa en Extras/AppsFolder.
fn is_allowed_shell_target(lower: &str) -> bool {
    if matches!(
        lower,
        "shell:recyclebinfolder"
            | "shell:personal"
            | "shell:downloads"
            | "shell:desktop"
            | "shell:my pictures"
            | "shell:my music"
            | "shell:my video"
            | "shell:controlpanelfolder"
    ) {
        return true;
    }
    match lower.strip_prefix("shell:appsfolder\\") {
        Some(rest) => !rest.trim().is_empty(),
        None => false,
    }
}

/// URI de juegos permitidas (las genera el propio detector de AccessH).
fn is_allowed_game_uri(original: &str, lower: &str) -> bool {
    if let Some(rest) = lower.strip_prefix("steam://rungameid/") {
        return !rest.is_empty() && rest.len() <= 32 && rest.bytes().all(|b| b.is_ascii_digit());
    }
    if lower.starts_with("com.epicgames.launcher://apps/") {
        let Ok(parsed) = url::Url::parse(original) else { return false };
        if parsed.scheme() != "com.epicgames.launcher" || parsed.host_str() != Some("apps") {
            return false;
        }
        if !parsed.username().is_empty() || parsed.password().is_some() {
            return false;
        }
        return parsed.path().len() > 1 && original.len() <= MAX_URL_LEN;
    }
    false
}

/// Ruta/URI de una app a lanzar: formato permitido, acotada y sin controles.
pub fn validate_launch_path(path: &str) -> Result<&str, String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("ruta vacía".into());
    }
    if trimmed.len() > MAX_PATH_LEN {
        return Err("ruta demasiado larga".into());
    }
    if has_forbidden_control(trimmed, false) {
        return Err("la ruta contiene caracteres no permitidos".into());
    }
    let lower = trimmed.to_lowercase();
    if looks_like_uri(trimmed) {
        if is_allowed_shell_target(&lower) || is_allowed_game_uri(trimmed, &lower) {
            return Ok(trimmed);
        }
        return Err("tipo de destino no permitido".into());
    }
    if is_absolute_windows_path(trimmed) && !trimmed.contains('"') {
        return Ok(trimmed);
    }
    Err("la ruta debe ser absoluta de Windows".into())
}

/// Origen de un ícono (`extract_icon`): ruta absoluta, carpeta del shell o URI
/// de juego conocida. No se aceptan rutas relativas ni esquemas arbitrarios.
pub fn validate_icon_source(path: &str) -> Result<&str, String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("ruta vacía".into());
    }
    if trimmed.len() > MAX_PATH_LEN {
        return Err("ruta demasiado larga".into());
    }
    if has_forbidden_control(trimmed, false) {
        return Err("la ruta contiene caracteres no permitidos".into());
    }
    let lower = trimmed.to_lowercase();
    if looks_like_uri(trimmed) {
        if lower.starts_with("shell:") && lower.len() > "shell:".len() {
            return Ok(trimmed);
        }
        if is_allowed_game_uri(trimmed, &lower) {
            return Ok(trimmed);
        }
        return Err("origen de ícono no permitido".into());
    }
    if is_absolute_windows_path(trimmed) && !trimmed.contains('"') {
        return Ok(trimmed);
    }
    Err("la ruta del ícono debe ser absoluta de Windows".into())
}

/// Argumentos extra de una app: acotados y sin NUL ni controles.
pub fn validate_extra_args(args: &str) -> Result<(), String> {
    if args.len() > MAX_ARGS_LEN {
        return Err("argumentos demasiado largos".into());
    }
    if has_forbidden_control(args, true) {
        return Err("los argumentos contienen caracteres no permitidos".into());
    }
    Ok(())
}

/// Enlace externo: solo https, a los dominios oficiales de AccessH, acotado,
/// sin credenciales embebidas ni puertos no estándar.
pub fn validate_external_url(url: &str) -> Result<String, String> {
    let trimmed = url.trim();
    if trimmed.len() > MAX_URL_LEN {
        return Err("URL demasiado larga".into());
    }
    if has_forbidden_control(trimmed, false) {
        return Err("URL inválida".into());
    }
    let parsed = url::Url::parse(trimmed).map_err(|_| "URL inválida".to_string())?;
    if parsed.scheme() != "https" {
        return Err("Solo se pueden abrir enlaces https".into());
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("La URL no puede incluir credenciales".into());
    }
    if parsed.port().is_some() {
        return Err("La URL no puede usar un puerto personalizado".into());
    }
    let host = parsed.host_str().ok_or_else(|| "URL sin dominio".to_string())?.to_lowercase();
    if !ALLOWED_EXTERNAL_HOSTS.contains(&host.as_str()) {
        return Err("Dominio no permitido".into());
    }
    Ok(parsed.to_string())
}

fn check_optional_string(obj: &serde_json::Map<String, Value>, key: &str, max_len: usize) -> Result<(), String> {
    if let Some(v) = obj.get(key) {
        let s = v.as_str().ok_or_else(|| format!("'{key}' debe ser texto"))?;
        if s.len() > max_len {
            return Err(format!("'{key}' es demasiado largo"));
        }
        if has_forbidden_control(s, false) {
            return Err(format!("'{key}' contiene caracteres no permitidos"));
        }
    }
    Ok(())
}

/// Datos persistentes: objeto JSON con `apps`/`folders`/`settings`, listas
/// acotadas, apps con `exePath`/`iconPath` de formato permitido y tamaño máximo.
pub fn validate_data(data: &Value) -> Result<(), String> {
    let obj = data.as_object().ok_or_else(|| "los datos deben ser un objeto JSON".to_string())?;
    if let Some(v) = obj.get("apps") {
        let apps = v.as_array().ok_or_else(|| "'apps' debe ser una lista".to_string())?;
        if apps.len() > MAX_APPS {
            return Err("demasiadas aplicaciones".into());
        }
        for app in apps {
            let a = app.as_object().ok_or_else(|| "cada aplicación debe ser un objeto".to_string())?;
            check_optional_string(a, "id", MAX_NAME_LEN)?;
            check_optional_string(a, "name", MAX_NAME_LEN)?;
            check_optional_string(a, "exePath", MAX_PATH_LEN)?;
            check_optional_string(a, "iconPath", MAX_PATH_LEN)?;
            if let Some(exe) = a.get("exePath").and_then(|v| v.as_str()) {
                if !exe.trim().is_empty() {
                    validate_launch_path(exe)?;
                }
            }
            if let Some(icon) = a.get("iconPath").and_then(|v| v.as_str()) {
                if !icon.trim().is_empty() {
                    validate_icon_source(icon)?;
                }
            }
        }
    }
    if let Some(v) = obj.get("folders") {
        let folders = v.as_array().ok_or_else(|| "'folders' debe ser una lista".to_string())?;
        if folders.len() > MAX_FOLDERS {
            return Err("demasiadas carpetas".into());
        }
        for folder in folders {
            let f = folder.as_object().ok_or_else(|| "cada carpeta debe ser un objeto".to_string())?;
            check_optional_string(f, "id", MAX_NAME_LEN)?;
            check_optional_string(f, "name", MAX_NAME_LEN)?;
        }
    }
    if let Some(settings) = obj.get("settings") {
        if !settings.is_object() {
            return Err("'settings' debe ser un objeto".into());
        }
    }
    let size = serde_json::to_vec(data).map(|v| v.len()).unwrap_or(usize::MAX);
    if size > MAX_DATA_BYTES {
        return Err("los datos superan el tamaño máximo permitido".into());
    }
    Ok(())
}

/// Deja una línea de registro limpia (sin saltos ni controles) y acotada.
pub fn sanitize_log_line(msg: &str) -> String {
    let clean: String = msg
        .chars()
        .map(|c| if c.is_control() { ' ' } else { c })
        .take(MAX_LOG_LEN)
        .collect();
    clean.trim().to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn launch_paths_are_validated() {
        // Formatos reales que usa AccessH.
        assert!(validate_launch_path("  ").is_err());
        assert!(validate_launch_path("C:\\Windows\\notepad.exe").is_ok());
        assert!(validate_launch_path("C:/Program Files/App/app.exe").is_ok());
        assert!(validate_launch_path("\\\\server\\share\\app.exe").is_ok());
        assert!(validate_launch_path("shell:AppsFolder\\Microsoft.WindowsCalculator_8wekyb3d8bbwe!App").is_ok());
        assert!(validate_launch_path("shell:RecycleBinFolder").is_ok());
        assert!(validate_launch_path("shell:Downloads").is_ok());
        assert!(validate_launch_path("shell:My Pictures").is_ok());
        assert!(validate_launch_path("steam://rungameid/730").is_ok());
        assert!(validate_launch_path("com.epicgames.launcher://apps/fn%3Aabc%3AFortnite?action=launch&silent=true").is_ok());

        // Rechazos: rutas relativas, esquemas arbitrarios y controles.
        assert!(validate_launch_path("notepad.exe").is_err());
        assert!(validate_launch_path("..\\cmd.exe").is_err());
        assert!(validate_launch_path("file:///C:/Windows/System32/cmd.exe").is_err());
        assert!(validate_launch_path("ms-msdt:/id").is_err());
        assert!(validate_launch_path("search-ms:query=x").is_err());
        assert!(validate_launch_path("javascript:alert(1)").is_err());
        assert!(validate_launch_path("https://example.com/app.exe").is_err());
        assert!(validate_launch_path("shell:startup").is_err());
        assert!(validate_launch_path("shell:AppsFolder\\").is_err());
        assert!(validate_launch_path("steam://rungameid/abc").is_err());
        assert!(validate_launch_path("steam://open/console").is_err());
        assert!(validate_launch_path("com.epicgames.launcher://other/x").is_err());
        assert!(validate_launch_path("C:\\bad\0.exe").is_err());
        assert!(validate_launch_path("C:\\bad\n.exe").is_err());
        assert!(validate_launch_path(&"a".repeat(MAX_PATH_LEN + 1)).is_err());
        assert!(validate_extra_args("-windowed").is_ok());
        assert!(validate_extra_args(&"a".repeat(MAX_ARGS_LEN + 1)).is_err());
        assert!(validate_extra_args("a\0b").is_err());
    }

    #[test]
    fn icon_sources_are_validated() {
        assert!(validate_icon_source("C:\\Program Files\\App\\app.exe").is_ok());
        assert!(validate_icon_source("C:\\Users\\x\\logo.png").is_ok());
        assert!(validate_icon_source("shell:Desktop").is_ok());
        assert!(validate_icon_source("steam://rungameid/730").is_ok());
        assert!(validate_icon_source("powershell.exe").is_err());
        assert!(validate_icon_source("file:///C:/x.png").is_err());
        assert!(validate_icon_source("https://example.com/x.png").is_err());
        assert!(validate_icon_source("C:\\x\0.png").is_err());
    }

    #[test]
    fn external_urls_only_https_allowed_hosts() {
        assert_eq!(
            validate_external_url("https://github.com/Hovilden/AccessH").unwrap(),
            "https://github.com/Hovilden/AccessH"
        );
        assert!(validate_external_url("https://github.com/Hovilden/AccessH/releases").is_ok());
        assert!(validate_external_url("https://linktr.ee/hovil").is_ok());
        assert!(validate_external_url("https://ko-fi.com/hovilden").is_ok());
        assert!(validate_external_url("https://www.paypal.com/paypalme/hovilden").is_ok());
        // http, otros dominios, credenciales, puertos y esquemas raros: fuera.
        assert!(validate_external_url("http://github.com/Hovilden/AccessH").is_err());
        assert!(validate_external_url("http://example.com/a?b=1").is_err());
        assert!(validate_external_url("https://example.com/").is_err());
        assert!(validate_external_url("https://github.com.evil.example/").is_err());
        assert!(validate_external_url("https://user:pass@github.com/").is_err());
        assert!(validate_external_url("https://github.com:8443/").is_err());
        assert!(validate_external_url("file:///C:/Windows/System32/cmd.exe").is_err());
        assert!(validate_external_url("javascript:alert(1)").is_err());
        assert!(validate_external_url("ms-msdt:/id").is_err());
        assert!(validate_external_url("").is_err());
        assert!(validate_external_url(&format!("https://github.com/{}", "a".repeat(MAX_URL_LEN))).is_err());
    }

    #[test]
    fn data_shape_and_size_are_checked() {
        assert!(validate_data(&json!({"apps": [], "folders": [], "settings": {}})).is_ok());
        assert!(validate_data(&json!({"apps": [{"id":"1","name":"X","exePath":"steam://rungameid/730"}], "folders": [], "settings": {}})).is_ok());
        assert!(validate_data(&json!({"apps": [{"id":"1","name":"X","exePath":"shell:AppsFolder\\Spotify!App"}], "folders": [], "settings": {}})).is_ok());
        assert!(validate_data(&json!([1, 2, 3])).is_err());
        assert!(validate_data(&json!({"apps": "no"})).is_err());
        assert!(validate_data(&json!({"apps": ["no"]})).is_err());
        assert!(validate_data(&json!({"apps": [{"exePath": "ms-msdt:/id"}]})).is_err());
        assert!(validate_data(&json!({"apps": [{"exePath": "relativo.exe"}]})).is_err());
        assert!(validate_data(&json!({"apps": [{"name": 3}]})).is_err());
        assert!(validate_data(&json!({"folders": ["no"]})).is_err());
        assert!(validate_data(&json!({"settings": []})).is_err());
    }

    #[test]
    fn log_lines_are_single_and_bounded() {
        let out = sanitize_log_line("hola\nmundo\r\tfin");
        assert!(!out.contains('\n') && !out.contains('\r'));
        assert!(out.len() <= MAX_LOG_LEN);
        let long = sanitize_log_line(&"x".repeat(MAX_LOG_LEN * 3));
        assert_eq!(long.chars().count(), MAX_LOG_LEN);
    }
}
