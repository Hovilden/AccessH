//! Detección de apps a partir de los accesos directos del Menú Inicio.

use crate::paths::{all_files_with_ext, env_path};
use std::path::PathBuf;

pub(crate) fn start_menu_dirs() -> Vec<PathBuf> {
    vec![
        env_path("APPDATA", "")
            .join("Microsoft")
            .join("Windows")
            .join("Start Menu")
            .join("Programs"),
        env_path("ProgramData", r"C:\ProgramData")
            .join("Microsoft")
            .join("Windows")
            .join("Start Menu")
            .join("Programs"),
    ]
}

/// ¿Es un acceso directo auxiliar (desinstalar, ayuda, léame…) que no queremos listar?
pub(crate) fn is_auxiliary_shortcut(name: &str) -> bool {
    let l = name.to_lowercase();
    [
        "uninstall", "desinstalar", "help", "readme", "manual", "release notes", "website",
        "support", "documentation",
    ]
    .iter()
    .any(|b| l.contains(b))
}

/// (nombre, ruta del .lnk) de todos los accesos directos útiles del Menú Inicio.
pub(crate) fn detect_start_menu() -> Vec<(String, PathBuf)> {
    let mut out = Vec::new();
    for dir in start_menu_dirs() {
        if !dir.exists() {
            continue;
        }
        for lnk in all_files_with_ext(&dir, ".lnk") {
            let name = lnk
                .file_stem()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_default();
            if name.is_empty() || is_auxiliary_shortcut(&name) {
                continue;
            }
            out.push((name, lnk));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn filters_auxiliary() {
        assert!(is_auxiliary_shortcut("Uninstall Foo"));
        assert!(is_auxiliary_shortcut("Foo Readme"));
        assert!(!is_auxiliary_shortcut("Foo"));
    }
}
