//! Detección de juegos de Epic Games a partir de los manifiestos `.item` del launcher.

use crate::paths::env_path;
use serde_json::Value;
use std::path::PathBuf;

#[derive(Debug, Clone)]
pub(crate) struct EpicGame {
    pub name: String,
    /// URI `com.epicgames.launcher://apps/...` (los juegos de Epic deben lanzarse vía el launcher).
    pub launch_uri: String,
    /// .exe del juego, solo para extraer el ícono.
    pub icon_exe: Option<String>,
}

pub(crate) fn manifests_dir() -> PathBuf {
    env_path("ProgramData", r"C:\ProgramData")
        .join("Epic")
        .join("EpicGamesLauncher")
        .join("Data")
        .join("Manifests")
}

pub(crate) fn parse_item(d: &Value) -> Option<EpicGame> {
    let s = |k: &str| d.get(k).and_then(|v| v.as_str()).filter(|v| !v.is_empty());
    let name = s("DisplayName")?;
    let install = s("InstallLocation")?;
    let (ns, item, app) = (s("CatalogNamespace")?, s("CatalogItemId")?, s("AppName")?);
    let launch_uri =
        format!("com.epicgames.launcher://apps/{ns}%3A{item}%3A{app}?action=launch&silent=true");
    let icon_exe = s("LaunchExecutable").and_then(|exe| {
        let p = PathBuf::from(install).join(exe);
        p.exists().then(|| p.to_string_lossy().to_string())
    });
    Some(EpicGame { name: name.to_string(), launch_uri, icon_exe })
}

pub(crate) fn detect_epic() -> Vec<EpicGame> {
    let dir = manifests_dir();
    let mut out = Vec::new();
    for e in crate::paths::sorted_entries(&dir) {
        if !e.file_name().to_string_lossy().ends_with(".item") {
            continue;
        }
        let Ok(text) = std::fs::read_to_string(e.path()) else { continue };
        // Algunos manifiestos traen BOM.
        let text = text.trim_start_matches('\u{feff}');
        if let Ok(v) = serde_json::from_str::<Value>(text) {
            if let Some(g) = parse_item(&v) {
                out.push(g);
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_launch_uri() {
        let v: Value = serde_json::json!({
            "DisplayName": "Fortnite", "InstallLocation": "C:\\Games\\Fortnite",
            "CatalogNamespace": "fn", "CatalogItemId": "abc", "AppName": "Fortnite"
        });
        let g = parse_item(&v).unwrap();
        assert_eq!(g.launch_uri, "com.epicgames.launcher://apps/fn%3Aabc%3AFortnite?action=launch&silent=true");
        assert!(g.icon_exe.is_none());
    }
}
