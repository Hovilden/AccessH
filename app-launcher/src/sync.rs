//! Utilidades para listas de apps guardadas por el usuario (JSON arbitrario con `name`, `source`,
//! `exePath`, `iconPath` + los campos propios de cada app).

use crate::paths::is_uri;
use crate::types::DetectedApp;
use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::path::Path;

/// ¿La ruta de una app se considera "presente"?
///
/// `shell:`, URIs (`steam://`…), `.msc` y `.cpl` siempre cuentan como presentes: no son archivos
/// locales normales. El resto se comprueba en disco.
pub fn app_path_exists(exe_path: &str) -> bool {
    let p = exe_path.trim();
    if p.is_empty() {
        return false;
    }
    let l = p.to_lowercase();
    if l.starts_with("shell:") || is_uri(p) || l.ends_with(".msc") || l.ends_with(".cpl") {
        return true;
    }
    Path::new(p).exists()
}

fn str_field<'a>(v: &'a Value, k: &str) -> &'a str {
    v.get(k).and_then(|x| x.as_str()).unwrap_or("")
}

/// Actualiza `exePath`/`iconPath` de las apps guardadas con los datos recién detectados
/// (emparejando por `nombre|source`). Devuelve `true` si algo cambió.
pub fn sync_saved_apps(saved: &mut [Value], fresh: &[DetectedApp]) -> bool {
    let mut by_key: HashMap<String, &DetectedApp> = HashMap::new();
    for f in fresh {
        by_key.insert(format!("{}|{}", f.name, f.source).to_lowercase(), f);
    }
    let mut changed = false;
    for sa in saved.iter_mut() {
        let key = format!("{}|{}", str_field(sa, "name"), str_field(sa, "source")).to_lowercase();
        let Some(f) = by_key.get(&key) else { continue };
        let Some(obj) = sa.as_object_mut() else { continue };
        if obj.get("exePath").and_then(|x| x.as_str()) != Some(f.exe_path.as_str()) {
            obj.insert("exePath".into(), Value::String(f.exe_path.clone()));
            changed = true;
        }
        if let Some(ip) = f.icon_path.as_deref().filter(|s| !s.is_empty()) {
            if obj.get("iconPath").and_then(|x| x.as_str()) != Some(ip) {
                obj.insert("iconPath".into(), Value::String(ip.to_string()));
                changed = true;
            }
        }
    }
    changed
}

#[derive(Debug, Clone, Serialize)]
pub struct ValidateResult {
    pub apps: Vec<Value>,
    /// Nombres de las apps que ya no existen en el sistema.
    pub removed: Vec<String>,
    pub changed: bool,
}

/// Separa las apps guardadas cuya ruta ya no existe. URIs, `shell:`, `.msc` y `.cpl` nunca se eliminan.
pub fn validate_saved_apps(saved: Vec<Value>) -> ValidateResult {
    let mut kept = Vec::new();
    let mut removed = Vec::new();
    for app in saved {
        if app_path_exists(str_field(&app, "exePath")) {
            kept.push(app);
        } else {
            removed.push(str_field(&app, "name").to_string());
        }
    }
    let changed = !removed.is_empty();
    ValidateResult { apps: kept, removed, changed }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn special_paths_always_exist() {
        assert!(app_path_exists("shell:Downloads"));
        assert!(app_path_exists("steam://rungameid/1"));
        assert!(app_path_exists(r"C:\nope\devmgmt.msc"));
        assert!(!app_path_exists(r"C:\definitely\not\here.exe"));
        assert!(!app_path_exists(""));
    }

    #[test]
    fn sync_updates_paths_and_keeps_extra_fields() {
        let mut saved = vec![json!({"id":"1","name":"Game","source":"steam","exePath":"old","alwaysAdmin":true})];
        let fresh = vec![DetectedApp {
            name: "game".into(),
            exe_path: "steam://rungameid/5".into(),
            source: "steam".into(),
            icon_path: Some(r"C:\g.exe".into()),
            steam_app_id: Some("5".into()),
        }];
        assert!(sync_saved_apps(&mut saved, &fresh));
        assert_eq!(saved[0]["exePath"], "steam://rungameid/5");
        assert_eq!(saved[0]["iconPath"], r"C:\g.exe");
        assert_eq!(saved[0]["alwaysAdmin"], true);
        assert!(!sync_saved_apps(&mut saved, &fresh));
    }

    #[test]
    fn validate_removes_missing() {
        let r = validate_saved_apps(vec![
            json!({"name":"A","exePath":"shell:Personal"}),
            json!({"name":"B","exePath":r"C:\gone\b.exe"}),
        ]);
        assert_eq!(r.apps.len(), 1);
        assert_eq!(r.removed, vec!["B".to_string()]);
        assert!(r.changed);
    }
}
