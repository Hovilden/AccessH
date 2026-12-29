//! Lanzamiento de aplicaciones.
//!
//! Soporta: .exe (con argumentos), .lnk (resolviendo destino, argumentos y carpeta de trabajo),
//! URIs (`steam://`, `com.epicgames.launcher://` con arranque previo del launcher), rutas `shell:`
//! (incluye `shell:AppsFolder\…` de Microsoft Store), `.msc`/`.cpl` y ejecución como administrador.

use crate::paths::is_uri;
use crate::powershell::hidden_command;
use crate::shortcut::read_shortcut;
use serde::Deserialize;
use std::path::{Path, PathBuf};
use std::process::Stdio;

/// Petición de lanzamiento (formato JSON compatible con AccessH: `exePath`, `asAdmin`, `extraArgs`).
#[derive(Debug, Clone, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct LaunchRequest {
    pub exe_path: String,
    pub as_admin: bool,
    pub extra_args: String,
}

/// Separa una línea de argumentos respetando comillas simples/dobles (las comillas se eliminan).
#[cfg_attr(windows, allow(dead_code))]
pub fn parse_args(s: &str) -> Vec<String> {
    let mut args = Vec::new();
    let mut cur = String::new();
    let mut quote: Option<char> = None;
    for c in s.chars() {
        match quote {
            Some(q) => {
                if c == q {
                    quote = None;
                } else {
                    cur.push(c);
                }
            }
            None => match c {
                '"' | '\'' => quote = Some(c),
                ' ' => {
                    if !cur.is_empty() {
                        args.push(std::mem::take(&mut cur));
                    }
                }
                _ => cur.push(c),
            },
        }
    }
    if !cur.is_empty() {
        args.push(cur);
    }
    args
}

// ───────────────────────── primitivas ─────────────────────────

/// Abre con el manejador predeterminado del sistema (equivalente a `shell.openPath` / `shell.openExternal`).
fn shell_open(target: &str) -> bool {
    open::that_detached(target).is_ok()
}

/// Lanza un proceso desacoplado de AccessH (sin consola ni stdio).
fn spawn_detached(program: &str, args_raw: &str, cwd: &Path) -> std::io::Result<()> {
    let mut cmd = std::process::Command::new(program);
    cmd.current_dir(cwd)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const DETACHED_PROCESS: u32 = 0x0000_0008;
        const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;
        cmd.creation_flags(DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP);
        if !args_raw.trim().is_empty() {
            cmd.raw_arg(args_raw);
        }
    }
    #[cfg(not(windows))]
    {
        cmd.args(parse_args(args_raw));
    }
    cmd.spawn().map(|_| ())
}

/// `ShellExecuteW` con el verbo `runas` (elevación UAC). Si el proceso ya es administrador no pide UAC.
#[cfg(windows)]
fn run_as_admin(file: &str, args: &str, dir: &str) -> bool {
    use std::ffi::c_void;
    #[link(name = "shell32")]
    extern "system" {
        fn ShellExecuteW(
            hwnd: *mut c_void,
            operation: *const u16,
            file: *const u16,
            parameters: *const u16,
            directory: *const u16,
            show_cmd: i32,
        ) -> isize;
    }
    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }
    let (op, f, a, d) = (wide("runas"), wide(file), wide(args), wide(dir));
    let a_ptr = if args.trim().is_empty() { std::ptr::null() } else { a.as_ptr() };
    let d_ptr = if dir.is_empty() { std::ptr::null() } else { d.as_ptr() };
    // SW_SHOWNORMAL = 1. Valores > 32 indican éxito.
    unsafe { ShellExecuteW(std::ptr::null_mut(), op.as_ptr(), f.as_ptr(), a_ptr, d_ptr, 1) > 32 }
}

#[cfg(not(windows))]
fn run_as_admin(_file: &str, _args: &str, _dir: &str) -> bool {
    false
}

fn explorer_open(target: &str) -> bool {
    // Sin CREATE_NO_WINDOW: explorer.exe es un proceso GUI que delega en el shell en ejecución.
    std::process::Command::new("explorer.exe")
        .arg(target)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .is_ok()
}

// ───────────────────────── Epic Games ─────────────────────────

#[cfg(windows)]
fn find_epic_launcher() -> Option<PathBuf> {
    use winreg::enums::*;
    use winreg::RegKey;

    let keys: [(winreg::HKEY, &str); 3] = [
        (HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\EpicGames\EpicGamesLauncher"),
        (HKEY_LOCAL_MACHINE, r"SOFTWARE\EpicGames\EpicGamesLauncher"),
        (HKEY_CURRENT_USER, r"SOFTWARE\EpicGames\EpicGamesLauncher"),
    ];
    let exe_candidates = |base: &Path| -> Vec<PathBuf> {
        vec![
            base.join("Portal").join("Binaries").join("Win64").join("EpicGamesLauncher.exe"),
            base.join("Portal").join("Binaries").join("Win32").join("EpicGamesLauncher.exe"),
            base.join("EpicGamesLauncher.exe"),
        ]
    };
    // 1) Registro: AppDataPath, luego InstallDir.
    for value in ["AppDataPath", "InstallDir"] {
        for (hive, path) in keys {
            if let Ok(k) = RegKey::predef(hive).open_subkey(path) {
                if let Ok(v) = k.get_value::<String, _>(value) {
                    let base = PathBuf::from(v.trim().trim_matches(|c| c == '"' || c == '\''));
                    if let Some(c) = exe_candidates(&base).into_iter().find(|c| c.exists()) {
                        return Some(c);
                    }
                }
            }
        }
    }
    // 2) Rutas conocidas.
    let fixed = [
        r"C:\Program Files (x86)\Epic Games\Launcher\Portal\Binaries\Win32\EpicGamesLauncher.exe",
        r"C:\Program Files\Epic Games\Launcher\Portal\Binaries\Win64\EpicGamesLauncher.exe",
        r"C:\Program Files (x86)\Epic Games\Launcher\Portal\Binaries\Win64\EpicGamesLauncher.exe",
        r"C:\Program Files\Epic Games\Launcher\Portal\Binaries\Win32\EpicGamesLauncher.exe",
    ];
    if let Some(p) = fixed.iter().map(PathBuf::from).find(|p| p.exists()) {
        return Some(p);
    }
    // 3) Todas las unidades.
    for d in crate::paths::existing_drives() {
        let base = Path::new(&d).join("Epic Games").join("Launcher");
        if let Some(c) = exe_candidates(&base).into_iter().take(2).find(|c| c.exists()) {
            return Some(c);
        }
    }
    None
}

#[cfg(not(windows))]
fn find_epic_launcher() -> Option<PathBuf> {
    None
}

fn epic_launcher_running() -> bool {
    hidden_command("tasklist")
        .args(["/FI", "IMAGENAME eq EpicGamesLauncher.exe", "/NH", "/FO", "CSV"])
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .output()
        .map(|o| String::from_utf8_lossy(&o.stdout).to_lowercase().contains("epicgameslauncher.exe"))
        .unwrap_or(false)
}

/// Los juegos de Epic necesitan el launcher activo como host: se arranca en silencio, se espera a que
/// el proceso exista (máx. 60 s), se dan 4 s extra de inicialización y entonces se abre la URI.
fn launch_epic(uri: &str) -> bool {
    if epic_launcher_running() {
        return shell_open(uri);
    }
    match find_epic_launcher() {
        Some(exe) => {
            let cwd = exe.parent().map(|p| p.to_path_buf()).unwrap_or_default();
            let _ = spawn_detached(&exe.to_string_lossy(), "-silent", &cwd);
        }
        None => {
            shell_open("com.epicgames.launcher://");
        }
    }
    let uri = uri.to_string();
    std::thread::spawn(move || {
        let mut attempts = 0;
        loop {
            std::thread::sleep(std::time::Duration::from_secs(2));
            attempts += 1;
            if epic_launcher_running() || attempts >= 30 {
                break;
            }
        }
        std::thread::sleep(std::time::Duration::from_secs(4));
        shell_open(&uri);
    });
    true
}

// ───────────────────────── API pública ─────────────────────────

/// Lanza una app. Devuelve `true` si se pudo iniciar (o, para Epic, si se inició el proceso de arranque).
pub fn launch_app(exe_path: &str, as_admin: bool, extra_args: &str) -> bool {
    let clean = exe_path.trim();
    if clean.is_empty() {
        return false;
    }
    let lower = clean.to_lowercase();

    // shell: (Microsoft Store, Papelera, Documentos, Descargas…)
    if lower.starts_with("shell:") {
        return explorer_open(clean);
    }
    // .msc / .cpl
    if lower.ends_with(".msc") || lower.ends_with(".cpl") {
        return if as_admin { run_as_admin(clean, "", "") } else { explorer_open(clean) };
    }
    // URIs (steam://, com.epicgames.launcher://, …)
    if is_uri(clean) && !lower.starts_with("file://") {
        if lower.starts_with("com.epicgames.launcher://") {
            return launch_epic(clean);
        }
        return shell_open(clean);
    }
    // Accesos directos
    if lower.ends_with(".lnk") {
        return launch_shortcut(clean, as_admin, extra_args);
    }

    if !Path::new(clean).exists() {
        return false;
    }
    let cwd = Path::new(clean).parent().map(|p| p.to_path_buf()).unwrap_or_default();
    launch_exe(clean, extra_args, &cwd, as_admin, clean)
}

fn launch_exe(program: &str, args: &str, cwd: &Path, as_admin: bool, fallback_open: &str) -> bool {
    if as_admin {
        if run_as_admin(program, args, &cwd.to_string_lossy()) {
            return true;
        }
        return shell_open(fallback_open);
    }
    match spawn_detached(program, args, cwd) {
        Ok(()) => true,
        // 740 = ERROR_ELEVATION_REQUIRED (el exe exige administrador y AccessH no lo es).
        Err(e) if e.raw_os_error() == Some(740) => {
            run_as_admin(program, args, &cwd.to_string_lossy()) || shell_open(fallback_open)
        }
        Err(_) => shell_open(fallback_open),
    }
}

fn launch_shortcut(lnk: &str, as_admin: bool, extra_args: &str) -> bool {
    let Some(info) = read_shortcut(lnk) else {
        shell_open(lnk);
        return true;
    };
    let target = info.target.clone();
    if target.is_empty() || !Path::new(&target).exists() {
        shell_open(lnk);
        return true;
    }
    // Apps Squirrel (Discord, Slack…): el acceso directo usa Update.exe --processStart; se abre tal cual.
    let args_l = info.arguments.to_lowercase();
    if target.to_lowercase().ends_with("update.exe")
        || args_l.contains("--processstart")
        || args_l.contains("--processstartargs")
    {
        shell_open(lnk);
        return true;
    }
    let all_args = [info.arguments.as_str(), extra_args]
        .iter()
        .filter(|s| !s.is_empty())
        .cloned()
        .collect::<Vec<_>>()
        .join(" ")
        .trim()
        .to_string();
    let wd = PathBuf::from(&info.working_directory);
    let cwd = if !info.working_directory.is_empty() && wd.exists() {
        wd
    } else {
        Path::new(&target).parent().map(|p| p.to_path_buf()).unwrap_or_default()
    };
    // Devolver el resultado real del lanzamiento (antes se devolvía `true`
    // siempre, aunque el .lnk no se pudiera abrir).
    launch_exe(&target, &all_args, &cwd, as_admin, lnk)
}

/// Lanza varias apps en orden.
pub fn launch_multiple(items: &[LaunchRequest]) -> bool {
    for it in items {
        launch_app(&it.exe_path, it.as_admin, &it.extra_args);
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_quoted_args() {
        assert_eq!(parse_args(r#"-a "b c" 'd e' f"#), vec!["-a", "b c", "d e", "f"]);
        assert!(parse_args("   ").is_empty());
    }

    #[test]
    fn empty_path_fails() {
        assert!(!launch_app("  ", false, ""));
    }

    #[test]
    fn missing_exe_fails() {
        assert!(!launch_app(r"C:\no\existe\app.exe", false, ""));
    }
}
