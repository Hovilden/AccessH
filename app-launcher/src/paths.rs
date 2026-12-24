//! Utilidades de rutas/archivos compartidas por los módulos.

use std::path::{Path, PathBuf};

/// `^[a-z][a-z0-9+\-.]*://` (URIs tipo `steam://`, `com.epicgames.launcher://`, `http://`).
pub(crate) fn is_uri(s: &str) -> bool {
    let b = s.as_bytes();
    if b.is_empty() || !b[0].is_ascii_alphabetic() {
        return false;
    }
    for (i, c) in s.char_indices() {
        if c == ':' {
            return s[i..].starts_with("://");
        }
        if !(c.is_ascii_alphanumeric() || c == '+' || c == '-' || c == '.') {
            return false;
        }
    }
    false
}

/// Letras de unidad existentes (C:\ … Z:\).
pub(crate) fn existing_drives() -> Vec<String> {
    (b'C'..=b'Z')
        .map(|c| format!("{}:\\", c as char))
        .filter(|d| Path::new(d).exists())
        .collect()
}

pub(crate) fn env_path(var: &str, fallback: &str) -> PathBuf {
    std::env::var_os(var)
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(fallback))
}

/// Entradas de un directorio ordenadas por nombre (sin distinguir mayúsculas).
pub(crate) fn sorted_entries(dir: &Path) -> Vec<std::fs::DirEntry> {
    let mut v: Vec<_> = match std::fs::read_dir(dir) {
        Ok(rd) => rd.filter_map(|e| e.ok()).collect(),
        Err(_) => return Vec::new(),
    };
    v.sort_by_key(|e| e.file_name().to_string_lossy().to_lowercase());
    v
}

/// Recorre `dir` recursivamente y devuelve los archivos con la extensión dada (con punto, p. ej. ".lnk").
pub(crate) fn all_files_with_ext(dir: &Path, ext: &str) -> Vec<PathBuf> {
    let mut res = Vec::new();
    for e in sorted_entries(dir) {
        let p = e.path();
        let is_dir = e.file_type().map(|t| t.is_dir()).unwrap_or(false);
        if is_dir {
            res.extend(all_files_with_ext(&p, ext));
        } else if e.file_name().to_string_lossy().to_lowercase().ends_with(ext) {
            res.push(p);
        }
    }
    res
}

/// Solo letras y dígitos en minúscula (para comparar nombres de exe con nombres de apps).
pub(crate) fn alnum_lower(s: &str) -> String {
    s.to_lowercase()
        .chars()
        .filter(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
        .collect()
}

pub(crate) fn prefix6(s: &str) -> String {
    s.chars().take(6).collect()
}

/// Busca .exe hasta `depth` niveles, excluyendo instaladores/updaters/crash handlers.
pub(crate) fn find_exes(dir: &Path, depth: u32, exclude: &dyn Fn(&str) -> bool) -> Vec<PathBuf> {
    let mut found = Vec::new();
    for e in sorted_entries(dir) {
        let ft = match e.file_type() {
            Ok(t) => t,
            Err(_) => continue,
        };
        let name = e.file_name().to_string_lossy().to_lowercase();
        if ft.is_file() {
            if name.ends_with(".exe") && !exclude(&name) {
                found.push(e.path());
            }
        } else if ft.is_dir() && depth > 0 {
            found.extend(find_exes(&e.path(), depth - 1, exclude));
        }
    }
    found
}

pub(crate) fn file_name_lower(p: &Path) -> String {
    p.file_name()
        .map(|n| n.to_string_lossy().to_lowercase())
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn uri_detection() {
        assert!(is_uri("steam://rungameid/10"));
        assert!(is_uri("com.epicgames.launcher://apps/x?action=launch"));
        assert!(is_uri("file:///C:/x"));
        assert!(!is_uri(r"C:\Windows\notepad.exe"));
        assert!(!is_uri("shell:Downloads"));
        assert!(!is_uri(""));
    }
}
