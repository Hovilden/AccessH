//! Detección de juegos de Steam leyendo `libraryfolders.vdf` y los `appmanifest_*.acf`.

use crate::paths::{self, env_path};
use regex::Regex;
use std::collections::{BTreeSet, HashMap};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

#[derive(Debug, Clone)]
pub(crate) struct SteamGame {
    pub app_id: String,
    pub name: String,
    pub install_dir: String,
    /// Carpeta `steamapps` que contiene el manifiesto.
    pub steamapps: PathBuf,
}

fn re_lib_path() -> &'static Regex {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| Regex::new(r#""path"\s+"([^"]+)""#).unwrap())
}
fn re_lib_numbered() -> &'static Regex {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| Regex::new(r#""[0-9]+"\s+"([A-Za-z]:[^"]+)""#).unwrap())
}
fn re_appid() -> &'static Regex {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| Regex::new(r#"(?i)"appid"\s+"(\d+)""#).unwrap())
}
fn re_name() -> &'static Regex {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| Regex::new(r#"(?i)"name"\s+"([^"]+)""#).unwrap())
}
fn re_installdir() -> &'static Regex {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| Regex::new(r#"(?i)"installdir"\s+"([^"]+)""#).unwrap())
}

fn read(p: &Path) -> String {
    std::fs::read_to_string(p).unwrap_or_default()
}

/// Rutas de librerías declaradas en un `libraryfolders.vdf`.
pub(crate) fn library_paths_from_vdf(content: &str) -> Vec<String> {
    let mut out = Vec::new();
    for re in [re_lib_path(), re_lib_numbered()] {
        for c in re.captures_iter(content) {
            out.push(c[1].replace("\\\\", "\\").trim().to_string());
        }
    }
    out
}

/// Campos relevantes de un `appmanifest_*.acf`: (appid, name, installdir).
pub(crate) fn parse_manifest(content: &str) -> Option<(String, String, String)> {
    let id = re_appid().captures(content)?[1].to_string();
    let name = re_name().captures(content)?[1].to_string();
    let dir = re_installdir().captures(content)?[1].to_string();
    Some((id, name, dir))
}

fn steam_roots() -> Vec<PathBuf> {
    let mut roots: Vec<PathBuf> = vec![
        PathBuf::from(r"C:\Program Files (x86)\Steam"),
        PathBuf::from(r"C:\Program Files\Steam"),
    ];
    // Ruta real de Steam según el registro (instalaciones en ubicaciones no estándar).
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;
        if let Ok(k) = RegKey::predef(HKEY_CURRENT_USER).open_subkey(r"Software\Valve\Steam") {
            if let Ok(p) = k.get_value::<String, _>("SteamPath") {
                roots.push(PathBuf::from(p.replace('/', "\\")));
            }
        }
    }
    for d in paths::existing_drives() {
        roots.push(PathBuf::from(format!("{d}SteamLibrary")));
        roots.push(PathBuf::from(format!("{d}Steam")));
    }
    roots.push(env_path("USERPROFILE", "").join("Steam"));
    roots
}

/// Devuelve los juegos instalados indexados por `installdir` en minúsculas.
pub(crate) fn build_steam_app_map() -> HashMap<String, SteamGame> {
    let mut steamapps: BTreeSet<PathBuf> = BTreeSet::new();
    for root in steam_roots() {
        let sa = root.join("steamapps");
        if sa.exists() {
            steamapps.insert(sa);
        }
        let vdf = root.join("steamapps").join("libraryfolders.vdf");
        if vdf.exists() {
            for p in library_paths_from_vdf(&read(&vdf)) {
                let sa2 = Path::new(&p).join("steamapps");
                if sa2.exists() {
                    steamapps.insert(sa2);
                }
            }
        }
    }

    let mut map = HashMap::new();
    for sa in steamapps {
        for e in paths::sorted_entries(&sa) {
            let fname = e.file_name().to_string_lossy().to_string();
            let fl = fname.to_lowercase();
            if !fl.starts_with("appmanifest_") || !fname.ends_with(".acf") {
                continue;
            }
            let content = read(&e.path());
            if content.is_empty() {
                continue;
            }
            if let Some((app_id, name, install_dir)) = parse_manifest(&content) {
                let key = install_dir.to_lowercase().trim().to_string();
                map.entry(key).or_insert(SteamGame {
                    app_id,
                    name,
                    install_dir,
                    steamapps: sa.clone(),
                });
            }
        }
    }
    map
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_manifest() {
        let acf = "\"AppState\"\n{\n\t\"appid\"\t\t\"730\"\n\t\"name\"\t\t\"Counter-Strike 2\"\n\t\"installdir\"\t\t\"Counter-Strike Global Offensive\"\n}";
        let (id, name, dir) = parse_manifest(acf).unwrap();
        assert_eq!(id, "730");
        assert_eq!(name, "Counter-Strike 2");
        assert_eq!(dir, "Counter-Strike Global Offensive");
    }

    #[test]
    fn parses_library_folders() {
        let vdf = "\"libraryfolders\"\n{\n\t\"0\"\n\t{\n\t\t\"path\"\t\t\"C:\\\\Program Files (x86)\\\\Steam\"\n\t}\n\t\"1\"\n\t{\n\t\t\"path\"\t\t\"D:\\\\SteamLibrary\"\n\t}\n}";
        let p = library_paths_from_vdf(vdf);
        assert!(p.contains(&r"C:\Program Files (x86)\Steam".to_string()));
        assert!(p.contains(&r"D:\SteamLibrary".to_string()));
    }
}
