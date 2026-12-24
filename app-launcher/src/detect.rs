//! Orquestador de detección: Steam → Epic → Microsoft Store/Xbox → Menú Inicio → Registro.

use crate::epic;
use crate::paths::{alnum_lower, file_name_lower, prefix6};
use crate::powershell;
use crate::registry;
use crate::startmenu;
use crate::steam;
use crate::types::{DetectedApp, Source};
use regex::RegexSet;
use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::sync::OnceLock;
use std::time::Duration;

// ───────────────────────── Sistema vs instalado ─────────────────────────

fn sys_patterns() -> &'static RegexSet {
    static R: OnceLock<RegexSet> = OnceLock::new();
    R.get_or_init(|| {
        RegexSet::new([
            r"(?i)^microsoft ", r"(?i)^windows ", r"(?i)visual c\+\+", r"(?i)\.net framework",
            r"(?i)directx", r"(?i)windows defender", r"(?i)^xbox", r"(?i)^onedrive",
            r"(?i)windows media", r"(?i)^get help", r"(?i)^feedback hub", r"(?i)^narrator",
            r"(?i)^calculator", r"(?i)^clock", r"(?i)^notepad", r"(?i)^photos", r"(?i)^camera",
            r"(?i)^maps", r"(?i)^weather", r"(?i)^news", r"(?i)^tips", r"(?i)^cortana",
            r"(?i)redistributable", r"(?i)runtime", r"(?i) sdk$", r"(?i)hotfix",
            r"(?i)security update",
        ])
        .unwrap()
    })
}

/// ¿La app pertenece al sistema operativo (y no a un programa instalado por el usuario)?
pub fn is_system_app(name: &str, exe: &str) -> bool {
    let p = exe.to_lowercase();
    if p.contains("\\windows\\system32\\")
        || p.contains("\\windows\\syswow64\\")
        || p.contains("\\windowsapps\\microsoft.")
    {
        return true;
    }
    // Las apps en Program Files nunca se consideran del sistema, aunque su ruta contenga "windows".
    if p.contains("\\program files\\") || p.contains("\\program files (x86)\\") {
        return false;
    }
    sys_patterns().is_match(name)
}

// ───────────────────────── Microsoft Store / Xbox ─────────────────────────

fn ms_filters() -> &'static RegexSet {
    static R: OnceLock<RegexSet> = OnceLock::new();
    R.get_or_init(|| {
        RegexSet::new([
            r"(?i)^Microsoft\.Windows\.", r"(?i)^Microsoft\.WindowsTerminal", r"(?i)^Microsoft\.VCLibs",
            r"(?i)^Microsoft\.UI", r"(?i)^Microsoft\.NET", r"(?i)^Microsoft\.Win32",
            r"(?i)^Microsoft\.DesktopAppInstaller", r"(?i)^Microsoft\.StorePurchaseApp",
            r"(?i)^Microsoft\.WindowsSearch", r"(?i)^Microsoft\.SecHealthUI", r"(?i)^Microsoft\.MSPaint",
            r"(?i)^Microsoft\.XboxGameCallableUI", r"(?i)^Microsoft\.549981C3F5F10",
            r"(?i)^Microsoft\.WindowsFeedbackHub", r"(?i)^Microsoft\.WindowsAlarms",
            r"(?i)^Microsoft\.WindowsCalculator", r"(?i)^Microsoft\.WindowsCamera",
            r"(?i)^Microsoft\.WindowsMaps", r"(?i)^Microsoft\.WindowsSoundRecorder",
            r"(?i)^Microsoft\.MicrosoftStickyNotes", r"(?i)^Microsoft\.MicrosoftOfficeHub",
            r"(?i)^Microsoft\.SkypeApp", r"(?i)^Microsoft\.Zune", r"(?i)^Microsoft\.Bing",
            r"(?i)^Microsoft\.GetHelp", r"(?i)^Microsoft\.MicrosoftEdge", r"(?i)^Microsoft\.Edge",
            r"(?i)^Microsoft\.LanguageExperience", r"(?i)^Microsoft\.Corporation",
            r"(?i)^Microsoft\.MixedReality", r"(?i)^Microsoft\.3DBuilder", r"(?i)^Microsoft\.LockApp",
            r"(?i)^Microsoft\.People", r"(?i)^Microsoft\.HEIFImageExtension",
            r"(?i)^Microsoft\.RawImageExtension", r"(?i)^Microsoft\.WebpImageExtension",
            r"(?i)^Microsoft\.VP9VideoExtensions", r"(?i)^Microsoft\.AV1VideoExtension",
            r"(?i)^Microsoft\.MPEG2VideoExtension", r"(?i)^Microsoft\.StickyNotes",
            r"(?i)^Microsoft\.Office", r"(?i)^Microsoft\.WindowsStore",
        ])
        .unwrap()
    })
}

/// Parsea la salida de `appx.ps1` (`Nombre|URI|ruta del ícono` por línea).
pub(crate) fn parse_appx_output(out: &str) -> Vec<DetectedApp> {
    let mut results = Vec::new();
    for line in out.lines() {
        let t = line.trim();
        if t.is_empty() {
            continue;
        }
        let parts: Vec<&str> = t.split('|').collect();
        if parts.len() < 2 {
            continue;
        }
        let name = parts[0].trim();
        let exe = parts[1].trim();
        let icon = parts.get(2).map(|s| s.trim()).unwrap_or("");
        if ms_filters().is_match(name) {
            continue;
        }
        if name.is_empty() || name.to_lowercase().starts_with("ms-resource:") || name.chars().count() < 2 {
            continue;
        }
        let low = name.to_lowercase();
        let is_xbox = low.contains("xbox") || low.contains("gaming") || exe.to_lowercase().contains("xbox");
        results.push(DetectedApp {
            name: name.to_string(),
            exe_path: exe.to_string(),
            source: if is_xbox { Source::Xbox } else { Source::MsStore }.as_str().to_string(),
            icon_path: if icon.is_empty() { None } else { Some(icon.to_string()) },
            steam_app_id: None,
        });
    }
    results
}

/// Apps de Microsoft Store / Xbox (UWP). Usa `Get-AppxPackage` vía PowerShell.
pub fn detect_microsoft_store() -> Vec<DetectedApp> {
    if !cfg!(windows) {
        return Vec::new();
    }
    let out = powershell::run_script(
        include_str!("scripts/appx.ps1"),
        &[],
        Duration::from_secs(30),
    );
    match out {
        Some(o) => parse_appx_output(&o.stdout),
        None => Vec::new(),
    }
}

// ───────────────────────── Acumulador con deduplicación ─────────────────────────

#[derive(Default)]
pub(crate) struct Collector {
    apps: Vec<DetectedApp>,
    by_name: HashMap<String, usize>,
    by_exe: HashSet<String>,
}

impl Collector {
    pub(crate) fn add(
        &mut self,
        name: &str,
        exe_path: &str,
        source: Source,
        icon_path: Option<String>,
        steam_app_id: Option<String>,
    ) {
        if name.is_empty() || exe_path.is_empty() {
            return;
        }
        let exe_key = exe_path.to_lowercase().trim().to_string();
        let name_key = name.to_lowercase().trim().to_string();
        if self.by_exe.contains(&exe_key) {
            return;
        }
        let new_app = DetectedApp {
            name: name.trim().to_string(),
            exe_path: exe_path.trim().to_string(),
            source: source.as_str().to_string(),
            icon_path,
            steam_app_id,
        };
        if let Some(&idx) = self.by_name.get(&name_key) {
            let p_new = Source::priority(source.as_str());
            let p_old = Source::priority(&self.apps[idx].source);
            if p_new > p_old {
                let old_key = self.apps[idx].exe_path.to_lowercase().trim().to_string();
                self.by_exe.remove(&old_key);
                self.apps[idx] = new_app;
                self.by_exe.insert(exe_key);
            }
            return;
        }
        self.by_exe.insert(exe_key);
        self.by_name.insert(name_key, self.apps.len());
        self.apps.push(new_app);
    }

    pub(crate) fn into_sorted(mut self) -> Vec<DetectedApp> {
        self.apps.sort_by_key(|a| a.name.to_lowercase());
        self.apps
    }
}

fn steam_exe_excluded(f: &str) -> bool {
    ["unins", "crash", "setup", "redist", "vc_", "dxsetup", "vcredist", "_common", "launcher_helper", "eac", "easyanticheat", "battleye"]
        .iter()
        .any(|b| f.contains(b))
}

/// Mejor .exe del juego para extraer su ícono: busca hasta 2 niveles de profundidad; prefiere el que
/// coincide con el nombre de la carpeta y, si no, el más grande. Si no hay .exe usa el ícono
/// que Steam guarda en `appcache/librarycache/<appid>_icon.jpg`.
fn steam_icon_exe(game_dir: &Path, install_dir: &str, app_id: &str, steamapps: &Path) -> Option<String> {
    let exes = crate::paths::find_exes(game_dir, 2, &steam_exe_excluded);
    if !exes.is_empty() {
        let pre = prefix6(&alnum_lower(install_dir));
        let best = exes
            .iter()
            .find(|e| alnum_lower(&file_name_lower(e)).contains(&pre))
            .or_else(|| exes.iter().max_by_key(|e| std::fs::metadata(e).map(|m| m.len()).unwrap_or(0)))?;
        return Some(best.to_string_lossy().to_string());
    }
    let mut roots: Vec<std::path::PathBuf> = Vec::new();
    if let Some(r) = steamapps.parent() {
        roots.push(r.to_path_buf());
    }
    roots.push(std::path::PathBuf::from(r"C:\Program Files (x86)\Steam"));
    roots
        .iter()
        .map(|r| r.join("appcache").join("librarycache").join(format!("{app_id}_icon.jpg")))
        .find(|p| p.exists())
        .map(|p| p.to_string_lossy().to_string())
}

/// Detecta todas las apps: Steam, Epic, Microsoft Store/Xbox, Menú Inicio y Registro.
/// Es una operación bloqueante (puede tardar varios segundos); ejecútala en un hilo aparte.
pub fn detect_apps() -> Vec<DetectedApp> {
    let mut c = Collector::default();

    // 1. Steam
    for game in steam::build_steam_app_map().values() {
        let game_dir = game.steamapps.join("common").join(&game.install_dir);
        if !game_dir.exists() {
            continue;
        }
        let icon = steam_icon_exe(&game_dir, &game.install_dir, &game.app_id, &game.steamapps);
        c.add(
            &game.name,
            &format!("steam://rungameid/{}", game.app_id),
            Source::Steam,
            icon,
            Some(game.app_id.clone()),
        );
    }

    // 2. Epic Games
    for g in epic::detect_epic() {
        c.add(&g.name, &g.launch_uri, Source::Epic, g.icon_exe, None);
    }

    // 3. Microsoft Store / Xbox
    for a in detect_microsoft_store() {
        let src = if a.source == "xbox" { Source::Xbox } else { Source::MsStore };
        c.add(&a.name, &a.exe_path, src, a.icon_path, None);
    }

    // 4. Menú Inicio (.lnk)
    for (name, lnk) in startmenu::detect_start_menu() {
        let lnk_s = lnk.to_string_lossy().to_string();
        let src = if is_system_app(&name, &lnk_s) { Source::System } else { Source::Installed };
        c.add(&name, &lnk_s, src, Some(lnk_s.clone()), None);
    }

    // 5. Registro de Windows
    for app in registry::detect_registry_apps() {
        let exe = app.exe.to_string_lossy().to_string();
        let src = if is_system_app(&app.name, &exe) { Source::System } else { Source::Installed };
        c.add(&app.name, &exe, src, Some(exe.clone()), None);
    }

    c.into_sorted()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dedupe_prefers_higher_priority() {
        let mut c = Collector::default();
        c.add("Game", r"C:\lnk\Game.lnk", Source::Installed, None, None);
        c.add("game", "steam://rungameid/1", Source::Steam, None, Some("1".into()));
        c.add("Game", r"C:\other\game.exe", Source::System, None, None);
        let apps = c.into_sorted();
        assert_eq!(apps.len(), 1);
        assert_eq!(apps[0].source, "steam");
    }

    #[test]
    fn dedupe_same_exe() {
        let mut c = Collector::default();
        c.add("A", r"C:\a.exe", Source::Installed, None, None);
        c.add("B", r"C:\A.EXE", Source::Installed, None, None);
        assert_eq!(c.into_sorted().len(), 1);
    }

    #[test]
    fn system_detection() {
        assert!(is_system_app("Notepad", r"C:\Windows\System32\notepad.exe"));
        assert!(is_system_app("Microsoft Edge", r"C:\Users\x\Start Menu\Edge.lnk"));
        assert!(!is_system_app("Windows Something", r"C:\Program Files\Foo\foo.exe"));
        assert!(!is_system_app("Affinity Photo", r"C:\Program Files\Affinity\Photo.exe"));
    }

    #[test]
    fn parses_appx() {
        let out = "Spotify|shell:AppsFolder\\Spotify!App|C:\\x\\logo.png\nMicrosoft.Windows.Foo|shell:x|\nXbox Game Bar|shell:y|\nms-resource:thing|shell:z|\n";
        let apps = parse_appx_output(out);
        assert_eq!(apps.len(), 2);
        assert_eq!(apps[0].source, "msstore");
        assert_eq!(apps[0].icon_path.as_deref(), Some("C:\\x\\logo.png"));
        assert_eq!(apps[1].source, "xbox");
    }
}
