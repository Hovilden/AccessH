//! Atajo global para mostrar/ocultar AccessH.

use crate::window;
use std::sync::Mutex;
use tauri::AppHandle;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

/// Último atajo registrado correctamente (normalizado). Sirve para no perder el
/// atajo anterior si el nuevo es inválido o está ocupado por otra app.
static CURRENT: Mutex<String> = Mutex::new(String::new());

/// Convierte el texto generado por el campo de atajo del frontend (`Ctrl+Alt+K`, `Alt+ `, `Super+ArrowUp`…)
/// al formato que entiende el plugin (`Ctrl+Alt+KeyK`-compatible).
pub fn normalize(hk: &str) -> String {
    let hk = hk.trim_end_matches(' ');
    // El frontend genera "Alt+ " al pulsar la barra espaciadora (la espacia se pierde al recortar).
    let space_key = hk.ends_with('+') && hk.len() > 1 && !hk.ends_with("++");
    let body = if space_key { &hk[..hk.len() - 1] } else { hk };
    let mut parts: Vec<String> = body
        .split('+')
        .map(|p| p.trim())
        .filter(|p| !p.is_empty())
        .map(|p| match p.to_lowercase().as_str() {
            "meta" | "win" | "windows" | "cmd" | "command" => "Super".to_string(),
            "commandorcontrol" | "cmdorctrl" => "CommandOrControl".to_string(),
            "up" => "ArrowUp".to_string(),
            "down" => "ArrowDown".to_string(),
            "left" => "ArrowLeft".to_string(),
            "right" => "ArrowRight".to_string(),
            "esc" => "Escape".to_string(),
            "return" => "Enter".to_string(),
            _ => p.to_string(),
        })
        .collect();
    if space_key {
        parts.push("Space".to_string());
    }
    parts.join("+")
}

/// Reemplaza el atajo registrado. Devuelve `false` si el texto no es válido o
/// el atajo está ocupado. Primero intenta registrar el nuevo; solo si funciona
/// da de baja el anterior, así un intento fallido no deja la app sin atajo.
pub fn register(app: &AppHandle, hotkey: &str) -> bool {
    let new = normalize(hotkey);
    let mut current = CURRENT.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    let gs = app.global_shortcut();
    if new.is_empty() {
        if !current.is_empty() {
            let _ = gs.unregister(current.as_str());
            current.clear();
        }
        return true;
    }
    if *current == new {
        return true; // ya está registrado con el mismo atajo
    }
    let ok = gs
        .on_shortcut(new.as_str(), |app, _shortcut, event| {
            if event.state == ShortcutState::Pressed {
                window::toggle_main(app);
            }
        })
        .is_ok();
    if !ok {
        return false;
    }
    if !current.is_empty() {
        let _ = gs.unregister(current.as_str());
    }
    *current = new;
    true
}

#[cfg(test)]
mod tests {
    use super::normalize;

    #[test]
    fn normalizes_frontend_strings() {
        assert_eq!(normalize("Alt+Space"), "Alt+Space");
        assert_eq!(normalize("Alt+ "), "Alt+Space");
        assert_eq!(normalize("Ctrl+Shift+K"), "Ctrl+Shift+K");
        assert_eq!(normalize("Super+Up"), "Super+ArrowUp");
        assert_eq!(normalize("Ctrl+Alt+Escape"), "Ctrl+Alt+Escape");
    }
}
