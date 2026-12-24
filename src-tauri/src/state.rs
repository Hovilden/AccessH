use crate::icon_cache::IconCache;
use app_launcher::DetectedApp;
use serde_json::Value;
use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};
use std::time::Instant;
use tokio::sync::Semaphore;

/// Estado global de la aplicación (equivalente a las variables de módulo de `main.js`).
pub struct AppState {
    /// Contenido de `accessh-data.json` (apps, carpetas, ajustes). Se trata como JSON opaco
    /// para conservar cualquier campo que guarde el frontend.
    pub data: Mutex<Value>,
    /// Caché de la última detección (`accessh-appcache.json`).
    pub cached_apps: Mutex<Option<Vec<DetectedApp>>>,
    pub scan_in_progress: AtomicBool,
    /// `true` cuando el usuario eligió salir (tray → Salir / botón de cerrar AccessH).
    pub quitting: AtomicBool,
    /// Arranque sin mostrar ventana (`--hidden` o ajuste "Iniciar minimizado").
    pub start_hidden: bool,
    /// La ventana ya se mostró al menos una vez (evita mostrarla dos veces al arrancar).
    pub shown_once: AtomicBool,
    pub data_dir: PathBuf,
    pub assets_dir: PathBuf,
    pub last_bounds_write: Mutex<Instant>,
    /// Limita los procesos PowerShell simultáneos al extraer íconos.
    pub icon_slots: Arc<Semaphore>,
    /// Caché de íconos en disco.
    pub icon_cache: IconCache,
}
