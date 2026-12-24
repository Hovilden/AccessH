//! Caché persistente de íconos en `%APPDATA%\accessh\icons\`.
//!
//! Cada ícono se guarda como `<hash>.url` (data URL completa) y un `index.json` asocia hash → clave
//! (ruta de la app). Solo se eliminan entradas cuando la app ya no se detecta en el sistema
//! (ver `prune`) o cuando el usuario pulsa "Refrescar íconos".

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub struct IconCache {
    dir: PathBuf,
    index: Mutex<HashMap<String, String>>, // hash -> clave original
}

fn hash(key: &str) -> String {
    // FNV-1a 64 bits sobre la clave en minúsculas.
    let mut h: u64 = 0xcbf29ce484222325;
    for b in key.trim().to_lowercase().bytes() {
        h ^= b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    format!("{h:016x}")
}

impl IconCache {
    pub fn new(base: &Path) -> Self {
        let dir = base.join("icons");
        let index = std::fs::read_to_string(dir.join("index.json"))
            .ok()
            .and_then(|t| serde_json::from_str(&t).ok())
            .unwrap_or_default();
        Self { dir, index: Mutex::new(index) }
    }

    fn save_index(&self, idx: &HashMap<String, String>) {
        if let Ok(s) = serde_json::to_string(idx) {
            let tmp = self.dir.join("index.json.tmp");
            if std::fs::write(&tmp, &s).is_ok() && std::fs::rename(&tmp, self.dir.join("index.json")).is_err() {
                let _ = std::fs::write(self.dir.join("index.json"), s);
                let _ = std::fs::remove_file(&tmp);
            }
        }
    }

    pub fn get(&self, key: &str) -> Option<String> {
        let h = hash(key);
        if !self.index.lock().unwrap().contains_key(&h) {
            return None;
        }
        std::fs::read_to_string(self.dir.join(format!("{h}.url")))
            .ok()
            .filter(|s| s.starts_with("data:image/"))
    }

    pub fn put(&self, key: &str, url: &str) {
        if !url.starts_with("data:image/") {
            return;
        }
        let _ = std::fs::create_dir_all(&self.dir);
        let h = hash(key);
        if std::fs::write(self.dir.join(format!("{h}.url")), url).is_err() {
            return;
        }
        let mut idx = self.index.lock().unwrap();
        let new_key = key.trim().to_lowercase();
        let changed = match idx.insert(h, new_key.clone()) {
            None => true,
            Some(old_key) => old_key != new_key,
        };
        if changed {
            self.save_index(&idx);
        }
    }

    #[allow(dead_code)]
    pub fn remove(&self, key: &str) {
        let h = hash(key);
        let mut idx = self.index.lock().unwrap();
        if idx.remove(&h).is_some() {
            let _ = std::fs::remove_file(self.dir.join(format!("{h}.url")));
            self.save_index(&idx);
        }
    }

    /// Elimina los íconos cuya clave no está en `keep` (claves en minúsculas). Devuelve cuántos borró.
    pub fn prune(&self, keep: &HashSet<String>) -> usize {
        let mut idx = self.index.lock().unwrap();
        let stale: Vec<String> = idx.iter().filter(|(_, k)| !keep.contains(*k)).map(|(h, _)| h.clone()).collect();
        for h in &stale {
            idx.remove(h);
            let _ = std::fs::remove_file(self.dir.join(format!("{h}.url")));
        }
        if !stale.is_empty() {
            self.save_index(&idx);
        }
        stale.len()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn put_get_prune() {
        let dir = std::env::temp_dir().join(format!("accessh_ic_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let c = IconCache::new(&dir);
        assert!(c.get(r"C:\A.exe").is_none());
        c.put(r"C:\A.exe", "data:image/png;base64,AAA");
        c.put(r"C:\B.exe", "data:image/png;base64,BBB");
        c.put(r"C:\bad.exe", "no-es-imagen");
        assert_eq!(c.get(r"c:\a.EXE").unwrap(), "data:image/png;base64,AAA");
        // persiste entre instancias
        assert!(IconCache::new(&dir).get(r"C:\B.exe").is_some());
        let keep: HashSet<String> = [r"c:\a.exe".to_string()].into_iter().collect();
        assert_eq!(c.prune(&keep), 1);
        assert!(c.get(r"C:\B.exe").is_none());
        assert!(c.get(r"C:\A.exe").is_some());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
