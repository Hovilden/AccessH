//! Extracción de íconos como `data:image/png;base64,…`.
//!
//! Usa PowerShell + System.Drawing/Win32 (`PrivateExtractIcons`, `SHGetImageList`) para obtener
//! íconos de hasta 256 px, igual que AccessH original. Es bloqueante: llámala desde un hilo
//! de trabajo (p. ej. `tokio::task::spawn_blocking` / `tauri::async_runtime::spawn_blocking`).

use crate::paths::{env_path, file_name_lower, is_uri, sorted_entries};
use crate::powershell;
use crate::shortcut::read_shortcut;
use base64::Engine;
use std::path::{Path, PathBuf};
use std::time::Duration;

pub(crate) fn png_data_url(path: &Path) -> Option<String> {
    let bytes = std::fs::read(path).ok()?;
    Some(format!("data:image/png;base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes)))
}

fn file_data_url(path: &Path, mime: &str) -> Option<String> {
    let bytes = std::fs::read(path).ok()?;
    Some(format!("data:image/{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes)))
}

// ───────────────────────── shell: paths ─────────────────────────

enum ShellResolved {
    Path(String),
    Dll { dll: &'static str, idx: i32 },
}

fn resolve_shell_path(p: &str) -> Option<ShellResolved> {
    let k = p.to_lowercase();
    let k = k.trim();
    let home = env_path("USERPROFILE", "");
    let h = |sub: &str| home.join(sub).to_string_lossy().to_string();
    match k {
        "shell:desktop" => Some(ShellResolved::Path(h("Desktop"))),
        "shell:personal" => Some(ShellResolved::Path(h("Documents"))),
        "shell:downloads" => Some(ShellResolved::Path(h("Downloads"))),
        "shell:my pictures" => Some(ShellResolved::Path(h("Pictures"))),
        "shell:my music" => Some(ShellResolved::Path(h("Music"))),
        "shell:my video" => Some(ShellResolved::Path(h("Videos"))),
        "shell:profile" => Some(ShellResolved::Path(home.to_string_lossy().to_string())),
        "shell:recyclebinfolder" => Some(ShellResolved::Dll { dll: "shell32.dll", idx: 31 }),
        "shell:controlpanelfolder" => Some(ShellResolved::Dll { dll: "shell32.dll", idx: 137 }),
        "shell:drives" => Some(ShellResolved::Dll { dll: "shell32.dll", idx: 8 }),
        "shell:network" => Some(ShellResolved::Dll { dll: "shell32.dll", idx: 17 }),
        "shell:printers" => Some(ShellResolved::Dll { dll: "shell32.dll", idx: 138 }),
        "shell:appsfolder" => Some(ShellResolved::Dll { dll: "shell32.dll", idx: 4 }),
        _ if k.starts_with("shell:appsfolder\\") => Some(ShellResolved::Dll { dll: "shell32.dll", idx: 4 }),
        _ => None,
    }
}

/// Ejecuta `shell_icon.ps1` y devuelve el PNG resultante como data URL.
pub(crate) fn run_shell_icon(mode: &str, target: &str, index: i32, alt: &str, timeout: Duration) -> Option<String> {
    let out = powershell::temp_path("accessh_shi", "png");
    let idx = index.to_string();
    let out_s = out.to_string_lossy().to_string();
    // No se pasa -Alt vacío: PowerShell -File no siempre acepta argumentos vacíos.
    let mut args: Vec<(&str, &str)> = vec![("Mode", mode), ("Target", target), ("Index", &idx), ("OutPath", &out_s)];
    if !alt.is_empty() {
        args.push(("Alt", alt));
    }
    let res = powershell::run_script(include_str!("scripts/shell_icon.ps1"), &args, timeout);
    let data = match res {
        Some(r) if r.success && out.exists() => png_data_url(&out),
        _ => None,
    };
    let _ = std::fs::remove_file(&out);
    data
}

/// Ícono de una carpeta/objeto del shell (`shell:RecycleBinFolder`, `shell:Downloads`, …).
pub fn extract_shell_icon(shell_path: &str) -> Option<String> {
    if !shell_path.to_lowercase().starts_with("shell:") {
        return None;
    }
    let timeout = Duration::from_secs(20);
    match resolve_shell_path(shell_path) {
        Some(ShellResolved::Dll { dll, idx }) => {
            let sys32 = env_path("SystemRoot", r"C:\Windows").join("System32").join(dll);
            run_shell_icon("dll", &sys32.to_string_lossy(), idx, shell_path, timeout)
        }
        Some(ShellResolved::Path(p)) => run_shell_icon("path", &p, 0, shell_path, timeout),
        None => run_shell_icon("path", shell_path, 0, "", timeout),
    }
}

// ───────────────────────── archivos / accesos directos ─────────────────────────

/// Ícono en alta resolución de un .exe / .dll / archivo cualquiera.
pub fn extract_file_icon_hires(path: &str) -> Option<String> {
    let out = powershell::temp_path("accessh_ico", "png");
    let out_s = out.to_string_lossy().to_string();
    let res = powershell::run_script(
        include_str!("scripts/icon_file.ps1"),
        &[("InPath", path), ("OutPath", &out_s)],
        Duration::from_secs(8),
    );
    let data = match res {
        Some(r) if r.success && out.exists() => png_data_url(&out),
        _ => None,
    };
    let _ = std::fs::remove_file(&out);
    data
}

/// Discord (y otras apps Squirrel) apuntan a `Update.exe`: buscar el exe real en `app-x.y.z`.
fn resolve_squirrel_target(target: &Path) -> Option<PathBuf> {
    let dir = target.parent()?;
    let mut subs: Vec<String> = sorted_entries(dir)
        .into_iter()
        .filter(|e| e.file_type().map(|t| t.is_dir()).unwrap_or(false))
        .map(|e| e.file_name().to_string_lossy().to_string())
        .filter(|n| {
            n.strip_prefix("app-")
                .map(|v| !v.is_empty() && v.chars().all(|c| c.is_ascii_digit() || c == '.'))
                .unwrap_or(false)
        })
        .collect();
    subs.sort();
    subs.reverse();
    for s in subs {
        let candidate = dir.join(&s).join("discord.exe");
        if candidate.exists() {
            return Some(candidate);
        }
        let exes: Vec<PathBuf> = sorted_entries(&dir.join(&s))
            .into_iter()
            .map(|e| e.path())
            .filter(|p| {
                let f = file_name_lower(p);
                f.ends_with(".exe") && !f.contains("update") && !f.contains("unins")
            })
            .collect();
        if let Some(first) = exes.into_iter().next() {
            return Some(first);
        }
    }
    None
}

/// Extrae el ícono de una app.
///
/// * `file_path`: ruta principal (normalmente `iconPath || exePath`).
/// * `icon_path_override`: si apunta a un .png/.jpg se devuelve tal cual (íconos de Microsoft Store).
///
/// Devuelve `None` si no hay ícono (la UI deja el espacio vacío).
pub fn extract_icon(file_path: Option<&str>, icon_path_override: Option<&str>) -> Option<String> {
    let file_path = file_path.filter(|s| !s.is_empty());
    let icon_path = icon_path_override.filter(|s| !s.is_empty()).or(file_path);

    // PNG/JPG directo (íconos de UWP).
    if let Some(ip) = icon_path {
        let l = ip.to_lowercase();
        if !is_uri(ip) && (l.ends_with(".png") || l.ends_with(".jpg")) {
            let p = Path::new(ip);
            if p.exists() {
                let mime = if l.ends_with(".jpg") { "jpeg" } else { "png" };
                if let Some(d) = file_data_url(p, mime) {
                    return Some(d);
                }
            }
        }
    }

    let file_path = file_path?;
    if file_path.to_lowercase().starts_with("shell:") {
        return extract_shell_icon(file_path);
    }
    if is_uri(file_path) && !file_path.starts_with("file") {
        return None;
    }

    let mut target = PathBuf::from(file_path);
    if file_path.to_lowercase().ends_with(".lnk") {
        if let Some(info) = read_shortcut(file_path) {
            if !info.target.is_empty() {
                target = PathBuf::from(info.target);
            }
        }
    }
    if file_name_lower(&target) == "update.exe" {
        if let Some(t) = resolve_squirrel_target(&target) {
            target = t;
        }
    }
    if !target.exists() {
        if let Some(dir) = target.parent().filter(|d| d.exists()) {
            let exe = sorted_entries(dir).into_iter().map(|e| e.path()).find(|p| {
                let f = file_name_lower(p);
                f.ends_with(".exe") && !f.contains("unins") && !f.contains("update")
            });
            if let Some(e) = exe {
                target = e;
            }
        }
    }
    if !target.exists() {
        return None;
    }
    extract_file_icon_hires(&target.to_string_lossy())
}
