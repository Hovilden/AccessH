//! Detección de programas instalados leyendo las claves `Uninstall` del Registro de Windows.

use crate::paths::{alnum_lower, file_name_lower, find_exes, prefix6};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone)]
pub(crate) struct RegistryApp {
    pub name: String,
    pub exe: PathBuf,
}

/// Nombres que no interesan como "app lanzable".
pub(crate) fn is_noise_name(lower: &str) -> bool {
    const BAD: &[&str] = &[
        "uninstall", "redistributable", "runtime", "framework", " sdk", "visual c++", "directx",
        "update for", "hotfix", "security update", "service pack", "driver",
    ];
    BAD.iter().any(|b| lower.contains(b))
}

/// Limpia un valor `DisplayIcon` (`"C:\x\app.exe",0` → `C:\x\app.exe`).
pub(crate) fn clean_display_icon(raw: &str) -> String {
    let mut s = raw.trim().trim_start_matches('"').to_string();
    if let Some(i) = s.find('"') {
        s.truncate(i);
    }
    let first = s.split(',').next().unwrap_or("").trim().to_string();
    first.trim_matches(|c| c == '"' || c == '\'').trim().to_string()
}

fn exe_exclude_install(n: &str) -> bool {
    ["unins", "crash", "setup", "redist", "helper", "update", "repair"].iter().any(|b| n.contains(b))
}
fn exe_exclude_icon_dir(n: &str) -> bool {
    ["unins", "crash", "setup", "redist", "update", "repair"].iter().any(|b| n.contains(b))
}

/// Dado el bloque de una clave Uninstall, intenta resolver el .exe principal.
pub(crate) fn resolve_exe(
    name: &str,
    display_icon: Option<&str>,
    install_location: Option<&str>,
) -> Option<PathBuf> {
    // 1) DisplayIcon apunta directamente a un .exe existente.
    if let Some(di) = display_icon {
        let raw = clean_display_icon(di);
        if raw.to_lowercase().ends_with(".exe") && Path::new(&raw).exists() {
            return Some(PathBuf::from(raw));
        }
    }
    // 2) InstallLocation: buscar .exe hasta 2 niveles de profundidad.
    if let Some(loc) = install_location {
        let loc = loc.trim().trim_matches('"').trim_end_matches('\\').to_string();
        if !loc.is_empty() && Path::new(&loc).exists() {
            let name_key = alnum_lower(name);
            let exes = find_exes(Path::new(&loc), 2, &exe_exclude_install);
            if !exes.is_empty() {
                let pre = prefix6(&name_key);
                let best = exes
                    .iter()
                    .find(|e| alnum_lower(&file_name_lower(e)).contains(&pre))
                    .cloned()
                    .unwrap_or_else(|| {
                        // El exe menos profundo.
                        exes.iter()
                            .min_by_key(|e| e.parent().map(|p| p.components().count()).unwrap_or(usize::MAX))
                            .cloned()
                            .unwrap()
                    });
                return Some(best);
            }
        }
    }
    // 3) DisplayIcon apunta a una .dll/recurso: buscar .exe en esa carpeta (1 nivel de subcarpetas).
    if let Some(di) = display_icon {
        let raw = clean_display_icon(di);
        if !raw.is_empty() && Path::new(&raw).exists() {
            if let Some(dir) = Path::new(&raw).parent() {
                let exes = find_exes(dir, 1, &exe_exclude_icon_dir);
                if let Some(first) = exes.into_iter().next() {
                    return Some(first);
                }
            }
        }
    }
    None
}

#[cfg(windows)]
pub(crate) fn detect_registry_apps() -> Vec<RegistryApp> {
    use winreg::enums::*;
    use winreg::RegKey;

    let roots: [(winreg::HKEY, &str); 3] = [
        (HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
        (HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"),
        (HKEY_CURRENT_USER, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
    ];
    let mut out = Vec::new();
    for (hive, path) in roots {
        let Ok(root) = RegKey::predef(hive).open_subkey_with_flags(path, KEY_READ) else { continue };
        for sub in root.enum_keys().filter_map(|k| k.ok()) {
            let Ok(key) = root.open_subkey_with_flags(&sub, KEY_READ) else { continue };
            let Ok(name) = key.get_value::<String, _>("DisplayName") else { continue };
            let name = name.trim().to_string();
            if name.is_empty() || is_noise_name(&name.to_lowercase()) {
                continue;
            }
            let icon = key.get_value::<String, _>("DisplayIcon").ok();
            let loc = key.get_value::<String, _>("InstallLocation").ok();
            if let Some(exe) = resolve_exe(&name, icon.as_deref(), loc.as_deref()) {
                out.push(RegistryApp { name, exe });
            }
        }
    }
    out
}

#[cfg(not(windows))]
pub(crate) fn detect_registry_apps() -> Vec<RegistryApp> {
    Vec::new()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cleans_display_icon() {
        assert_eq!(clean_display_icon(r#""C:\Program Files\X\x.exe",0"#), r"C:\Program Files\X\x.exe");
        assert_eq!(clean_display_icon(r"C:\X\x.exe,1"), r"C:\X\x.exe");
        assert_eq!(clean_display_icon(r"  C:\X\x.exe "), r"C:\X\x.exe");
    }

    #[test]
    fn noise_filter() {
        assert!(is_noise_name("microsoft visual c++ 2015 redistributable"));
        assert!(is_noise_name("nvidia graphics driver"));
        assert!(!is_noise_name("affinity photo"));
    }
}
