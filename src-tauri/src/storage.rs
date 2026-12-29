//! Persistencia en `%APPDATA%\accessh\` (misma carpeta y nombres de archivo que la versión Electron,
//! así que los datos existentes se conservan al actualizar).

use app_launcher::DetectedApp;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};

pub const DATA_FILE: &str = "accessh-data.json";
pub const CACHE_FILE: &str = "accessh-appcache.json";
pub const BOUNDS_FILE: &str = "accessh-bounds.json";

pub fn default_data() -> Value {
    json!({
        "apps": [],
        "folders": [],
        "settings": {
            "accentColor": "#840000",
            "bgColor": "#0d0d0d",
            "customBg": false,
            "colorProfile": "original",
            "uiBrightness": 100,
            "bgMode": "solid",
            "bgImage": "",
            "bgImageBrightness": 100,
            "bgTransparency": 12,
            "bgBlur": 8,
            "bgPerf": "high",
            "animations": true,
            "iconSize": 64,
            "borderWidth": 2,
            "showNames": true,
            "showBadges": true,
            "hideBloatware": true,
            "gridAlign": "left",
            "fwGridAlign": "left",
            "fwColorStyle": "border",
            "fsColorStyle": "none",
            "fwBgOpacity": 0.18,
            "fsBgOpacity": 0.18,
            "folderIconSize": 64,
            "folderBtnStyle": "dot",
            "startMinimized": false,
            "hotkey": "Alt+Space",
            "autoStart": false,
            "startDelay": 120
        }
    })
}

/// Escritura atómica (archivo temporal + rename) para no corromper el JSON si la app se cierra a mitad.
fn write_atomic(path: &Path, contents: &str) -> std::io::Result<()> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, contents)?;
    std::fs::rename(&tmp, path).or_else(|_| {
        // Fallback si rename falla (p. ej. antivirus bloqueando el destino un instante).
        let r = std::fs::write(path, contents);
        let _ = std::fs::remove_file(&tmp);
        r
    })
}

fn read_json(path: &Path) -> Option<Value> {
    let text = std::fs::read_to_string(path).ok()?;
    serde_json::from_str(text.trim_start_matches('\u{feff}')).ok()
}

pub fn load_data(dir: &Path) -> Value {
    read_json(&dir.join(DATA_FILE)).unwrap_or_else(default_data)
}

pub fn save_data(dir: &Path, data: &Value) {
    if let Ok(s) = serde_json::to_string_pretty(data) {
        let _ = write_atomic(&dir.join(DATA_FILE), &s);
    }
}

pub fn load_cache(dir: &Path) -> Option<Vec<DetectedApp>> {
    let v = read_json(&dir.join(CACHE_FILE))?;
    serde_json::from_value(v).ok()
}

pub fn save_cache(dir: &Path, apps: &[DetectedApp]) {
    if let Ok(s) = serde_json::to_string_pretty(apps) {
        let _ = write_atomic(&dir.join(CACHE_FILE), &s);
    }
}

#[derive(Debug, Clone, Copy, serde::Serialize, serde::Deserialize)]
pub struct Bounds {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

pub fn load_bounds(dir: &Path) -> Option<Bounds> {
    serde_json::from_value(read_json(&dir.join(BOUNDS_FILE))?).ok()
}

pub fn save_bounds(dir: &Path, b: &Bounds) {
    if let Ok(s) = serde_json::to_string(b) {
        let _ = write_atomic(&dir.join(BOUNDS_FILE), &s);
    }
}

/// `%APPDATA%\accessh` (Roaming). En otros SO, el equivalente de `data_dir`.
/// Solo en compilaciones debug la variable `ACCESSH_DATA_DIR` puede redirigirla
/// (pruebas aisladas); la build release la ignora para que el ejecutable
/// elevado no pueda ser desviado por variables de entorno.
pub fn data_dir(base: PathBuf) -> PathBuf {
    #[cfg(debug_assertions)]
    if let Ok(dir) = std::env::var("ACCESSH_DATA_DIR") {
        let dir = dir.trim();
        if !dir.is_empty() {
            return PathBuf::from(dir);
        }
    }
    base.join("accessh")
}

/// Carpeta `assets` editable por el usuario: recursos empaquetados → junto al .exe → carpeta del proyecto (dev).
pub fn find_assets_dir(resource_dir: Option<PathBuf>) -> PathBuf {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Some(r) = resource_dir {
        candidates.push(r.join("assets"));
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(d) = exe.parent() {
            candidates.push(d.join("assets"));
        }
    }
    candidates.push(Path::new(env!("CARGO_MANIFEST_DIR")).join("..").join("assets"));
    candidates
        .iter()
        .find(|c| c.is_dir())
        .cloned()
        .unwrap_or_else(|| candidates[0].clone())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roundtrip_data_and_cache() {
        let dir = std::env::temp_dir().join(format!("accessh_test_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        assert_eq!(load_data(&dir)["settings"]["hotkey"], "Alt+Space");

        let mut d = default_data();
        d["apps"] = json!([{"id": "1", "name": "X", "extra": {"a": 1}}]);
        save_data(&dir, &d);
        assert_eq!(load_data(&dir)["apps"][0]["extra"]["a"], 1);

        let apps = vec![DetectedApp {
            name: "A".into(),
            exe_path: "a.exe".into(),
            source: "installed".into(),
            icon_path: None,
            steam_app_id: None,
        }];
        save_cache(&dir, &apps);
        assert_eq!(load_cache(&dir).unwrap(), apps);

        let b = Bounds { x: 1.0, y: 2.0, width: 1100.0, height: 720.0 };
        save_bounds(&dir, &b);
        assert_eq!(load_bounds(&dir).unwrap().width, 1100.0);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn corrupt_file_falls_back_to_default() {
        let dir = std::env::temp_dir().join(format!("accessh_test_bad_{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join(DATA_FILE), "{ not json").unwrap();
        assert!(load_data(&dir)["apps"].as_array().unwrap().is_empty());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn defaults_include_appearance_settings() {
        let s = &default_data()["settings"];
        assert_eq!(s["colorProfile"], "original");
        assert_eq!(s["bgMode"], "solid");
        assert_eq!(s["uiBrightness"], 100);
        assert_eq!(s["animations"], true);
        assert_eq!(s["bgTransparency"], 12);
        assert_eq!(s["bgBlur"], 8);
        assert_eq!(s["bgPerf"], "high");
    }
}
