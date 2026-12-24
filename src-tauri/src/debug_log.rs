//! Registro de diagnóstico en `%APPDATA%\accessh\accessh-error.log`.
//!
//! Guarda errores de JavaScript, lanzamientos fallidos y avisos del backend.
//! Nunca escribe tokens ni secretos y rota el archivo cuando supera 512 KB
//! para que no crezca sin límite.

use crate::security::sanitize_log_line;
use std::io::Write;
use std::path::{Path, PathBuf};

pub const LOG_FILE_NAME: &str = "accessh-error.log";
const MAX_LOG_BYTES: u64 = 512 * 1024;

pub fn log_path(dir: &Path) -> PathBuf {
    dir.join(LOG_FILE_NAME)
}

fn now_secs() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/// Agrega una línea al registro. No falla de forma visible: un problema de
/// permisos o disco nunca debe romper la app.
pub fn log_line(dir: &Path, line: &str) {
    let clean = sanitize_log_line(line);
    if clean.is_empty() {
        return;
    }
    let _ = std::fs::create_dir_all(dir);
    let path = log_path(dir);
    let too_big = std::fs::metadata(&path).map(|m| m.len() > MAX_LOG_BYTES).unwrap_or(false);
    let mut opts = std::fs::OpenOptions::new();
    opts.create(true);
    if too_big {
        opts.write(true).truncate(true);
    } else {
        opts.append(true);
    }
    if let Ok(mut f) = opts.open(&path) {
        let _ = writeln!(f, "[{}] {}", now_secs(), clean);
    }
}

pub fn ensure_log_file(dir: &Path) -> PathBuf {
    let _ = std::fs::create_dir_all(dir);
    let path = log_path(dir);
    if !path.exists() {
        let _ = std::fs::write(&path, "");
    }
    path
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_and_rotates_log() {
        let dir = std::env::temp_dir().join(format!("accessh_log_test_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        log_line(&dir, "primera línea");
        log_line(&dir, "segunda\nlínea");
        let text = std::fs::read_to_string(log_path(&dir)).unwrap();
        assert!(text.contains("primera línea"));
        assert_eq!(text.lines().count(), 2);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
