#![cfg_attr(not(windows), allow(dead_code))]

//! # app-launcher
//!
//! Sistema aislado de **detección de aplicaciones instaladas** y **lanzamiento de apps**
//! extraído de AccessH. No depende de Tauri ni de ningún framework de UI: solo devuelve
//! estructuras serializables (`serde`) para que cualquier app (Tauri, egui, CLI…) las use.
//!
//! Módulos principales:
//!
//! * [`detect`]    – `detect_apps()`: Steam, Epic Games, Microsoft Store/Xbox, Menú Inicio y Registro.
//! * [`icons`]     – `extract_icon()`: íconos en alta resolución como `data:image/png;base64,…`.
//! * [`launch`]    – `launch_app()` / `launch_multiple()`: .exe, .lnk, URIs (steam://, Epic), shell:, .msc/.cpl, admin.
//! * [`sync`]      – `sync_saved_apps()`, `validate_saved_apps()`, `app_path_exists()` para listas guardadas.
//! * [`bloatware`] – lista de apps "basura" conocidas para ocultarlas en la UI.
//! * [`extras`]    – Papelera de reciclaje (vaciar / contar / ícono). Opcional.
//!
//! En plataformas que no son Windows el crate compila (para tests/CI) pero la detección
//! devuelve listas vacías y las operaciones específicas de Windows devuelven `false`/`None`.

pub mod bloatware;
pub mod detect;
pub mod extras;
pub mod icons;
pub mod launch;
pub mod sync;

mod epic;
mod paths;
mod powershell;
mod registry;
mod shortcut;
mod startmenu;
mod steam;
mod types;

pub use types::{DetectedApp, Source};
