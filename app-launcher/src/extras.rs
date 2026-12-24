//! Extras opcionales: Papelera de reciclaje (vaciar, contar elementos, ícono según estado).
//!
//! v0.14.1: `recycle_bin_has_items` y `empty_recycle_bin` usan la API nativa de
//! Windows (`SHQueryRecycleBinW` / `SHEmptyRecycleBinW`), sin lanzar PowerShell.
//! Antes cada comprobación (cada 5 s) abría un proceso `powershell.exe` oculto;
//! ahora es una llamada directa en proceso (mucho menos CPU y sin parpadeos).

use crate::icons::run_shell_icon;
use std::time::Duration;

/// Cantidad de elementos en la Papelera. `(hay_elementos, cantidad)`.
#[cfg(windows)]
pub fn recycle_bin_has_items() -> (bool, u32) {
    use windows::Win32::UI::Shell::{SHQueryRecycleBinW, SHQUERYRBINFO};
    let mut info = SHQUERYRBINFO {
        cbSize: std::mem::size_of::<SHQUERYRBINFO>() as u32,
        i64Size: 0,
        i64NumItems: 0,
    };
    let hr = unsafe { SHQueryRecycleBinW(windows::core::PCWSTR::null(), &mut info) };
    if hr.is_ok() {
        let n = info.i64NumItems.max(0).min(u32::MAX as i64) as u32;
        (n > 0, n)
    } else {
        (false, 0)
    }
}

#[cfg(not(windows))]
pub fn recycle_bin_has_items() -> (bool, u32) {
    (false, 0)
}

/// Vacía la Papelera sin confirmación (no requiere administrador).
#[cfg(windows)]
pub fn empty_recycle_bin() -> Result<(), String> {
    use windows::Win32::UI::Shell::{
        SHEmptyRecycleBinW, SHERB_NOCONFIRMATION, SHERB_NOPROGRESSUI, SHERB_NOSOUND,
    };
    let flags = SHERB_NOCONFIRMATION | SHERB_NOPROGRESSUI | SHERB_NOSOUND;
    unsafe { SHEmptyRecycleBinW(None, windows::core::PCWSTR::null(), flags) }
        .map_err(|e| format!("No se pudo vaciar la Papelera (0x{:08X})", e.code().0 as u32))
}

#[cfg(not(windows))]
pub fn empty_recycle_bin() -> Result<(), String> {
    Err("La Papelera solo está disponible en Windows".into())
}

/// Ícono actual de la Papelera (vacía o llena), 256 px, como data URL PNG.
/// Se consulta el CLSID directamente: Windows resuelve el estado vacía/llena.
pub fn recycle_bin_icon() -> Option<String> {
    run_shell_icon("path", "::{645FF040-5081-101B-9F08-00AA002F954E}", 0, "", Duration::from_secs(15))
}
