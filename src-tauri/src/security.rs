//! Validación de todo lo que llega desde el frontend.
//!
//! La webview es la única entrada de datos "externa" de AccessH, así que los
//! comandos que abren procesos, enlaces o escriben archivos comprueban tamaño,
//! caracteres de control y formato antes de tocar el sistema.

use serde_json::Value;

pub const MAX_PATH_LEN: usize = 4096;
pub const MAX_ARGS_LEN: usize = 2048;
pub const MAX_URL_LEN: usize = 2048;
pub const MAX_DATA_BYTES: usize = 32 * 1024 * 1024;
pub const MAX_LOG_LEN: usize = 2000;
pub const MAX_LAUNCH_BATCH: usize = 64;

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

/// Ruta/URI de una app a lanzar: no vacía, acotada y sin caracteres de control.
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
    Ok(trimmed)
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

/// Enlace externo: solo http/https, acotado y sin credenciales embebidas.
pub fn validate_external_url(url: &str) -> Result<String, String> {
    let trimmed = url.trim();
    if trimmed.len() > MAX_URL_LEN {
        return Err("URL demasiado larga".into());
    }
    if has_forbidden_control(trimmed, false) {
        return Err("URL inválida".into());
    }
    let parsed = url::Url::parse(trimmed).map_err(|_| "URL inválida".to_string())?;
    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return Err("Solo se pueden abrir enlaces http o https".into());
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("La URL no puede incluir credenciales".into());
    }
    Ok(parsed.to_string())
}

/// Datos persistentes: objeto JSON con `apps`/`folders`/`settings` y tamaño acotado.
pub fn validate_data(data: &Value) -> Result<(), String> {
    let obj = data.as_object().ok_or_else(|| "los datos deben ser un objeto JSON".to_string())?;
    for key in ["apps", "folders"] {
        if let Some(v) = obj.get(key) {
            if !v.is_array() {
                return Err(format!("'{key}' debe ser una lista"));
            }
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
        assert!(validate_launch_path("  ").is_err());
        assert!(validate_launch_path("C:\\Windows\\notepad.exe").is_ok());
        assert!(validate_launch_path("shell:AppsFolder\\Microsoft.WindowsCalculator_8wekyb3d8bbwe!App").is_ok());
        assert!(validate_launch_path("steam://rungameid/730").is_ok());
        assert!(validate_launch_path("C:\\bad\0.exe").is_err());
        assert!(validate_launch_path("C:\\bad\n.exe").is_err());
        assert!(validate_launch_path(&"a".repeat(MAX_PATH_LEN + 1)).is_err());
        assert!(validate_extra_args("-windowed").is_ok());
        assert!(validate_extra_args(&"a".repeat(MAX_ARGS_LEN + 1)).is_err());
        assert!(validate_extra_args("a\0b").is_err());
    }

    #[test]
    fn external_urls_only_http_and_https() {
        assert_eq!(validate_external_url("https://github.com/Hovilden/AccessH").unwrap(), "https://github.com/Hovilden/AccessH");
        assert!(validate_external_url("http://example.com/a?b=1").is_ok());
        assert!(validate_external_url("file:///C:/Windows/System32/cmd.exe").is_err());
        assert!(validate_external_url("javascript:alert(1)").is_err());
        assert!(validate_external_url("ms-msdt:/id").is_err());
        assert!(validate_external_url("https://user:pass@example.com").is_err());
        assert!(validate_external_url("").is_err());
        assert!(validate_external_url(&format!("https://example.com/{}", "a".repeat(MAX_URL_LEN))).is_err());
    }

    #[test]
    fn data_shape_and_size_are_checked() {
        assert!(validate_data(&json!({"apps": [], "folders": [], "settings": {}})).is_ok());
        assert!(validate_data(&json!([1, 2, 3])).is_err());
        assert!(validate_data(&json!({"apps": "no"})).is_err());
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
