//! Difuminado real del escritorio para el modo "Fondo translúcido".
//!
//! Portado de Crimson.Hov v0.97.1 y actualizado con la corrección definitiva
//! del "recuadro fantasma" de Crimson.Hov v0.98.2 (Windows 11 26300+):
//!
//! En una ventana transparente de WebView2 el `backdrop-filter` de CSS solo ve
//! las capas de la propia página: no puede desenfocar el escritorio real que
//! queda detrás de la ventana. Por eso:
//!
//! 1. La ventana se excluye temporalmente de las capturas de pantalla con
//!    `SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE)` mientras el modo
//!    translúcido con difuminado está activo (se limpia al apagarlo, solo si la
//!    ventana sigue visible).
//! 2. Cada tanto se toma una captura reducida de la pantalla justo detrás de
//!    la ventana (`BitBlt` 1:1 a un DIB de 32 bpp + reducción por bloques
//!    promediados en Rust a un BMP de 24 bpp) y se devuelve como data URL. Si
//!    los píxeles no cambiaron (mismo hash FNV-1a) y no se fuerza una captura
//!    completa, el backend responde `unchanged: true` sin base64 ni imagen.
//! 3. El frontend muestra esa captura debajo del tinte de la app y le aplica
//!    `filter: blur(...)`, recolocándola cada frame al mover la ventana.
//!
//! **Recuadro fantasma (v0.98.2 de Crimson.Hov):** en Windows 11 26300+ llamar
//! `SetWindowDisplayAffinity(WDA_NONE)` sobre una ventana YA oculta o
//! minimizada hace que DWM deje pintado su marco como recuadro fantasma sobre
//! el escritorio hasta cerrar el proceso. Por eso:
//! - `suspend_window` (llamado ANTES de ocultar en `window.rs` / `tray.rs`)
//!   solo marca la etiqueta como suspendida, limpia la caché y anota que había
//!   captura activa; nunca toca WDA ni espera a una captura en curso.
//! - `translucent_capture_set_active(false)` omite `WDA_NONE` si la ventana no
//!   está visible o está minimizada.
//! - `resume_window` (llamado al mostrar la ventana, ya visible) levanta la
//!   suspensión y, si la ventana estaba capturando, vuelve a poner
//!   `WDA_EXCLUDEFROMCAPTURE` (Windows limpia la afinidad al ocultar).
//! - `CAPTURE_LOCK` serializa las capturas GDI con los cambios de WDA.
//! - Si la ventana está suspendida (o no visible / minimizada), la captura no
//!   toca la pantalla y devuelve `suspended: true` para que el frontend no
//!   modifique el DOM.

use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::sync::{Mutex, MutexGuard, OnceLock};
use tauri::{AppHandle, Manager};

/// AccessH tiene una única ventana; cualquier otra etiqueta se rechaza para no
/// poder ensuciar el estado interno ni tocar ventanas ajenas.
pub const MAIN_LABEL: &str = "main";

#[derive(Serialize)]
pub struct BackdropFrame {
    /// Imagen BMP reducida como data URL (`data:image/bmp;base64,...`).
    /// Va vacía cuando `unchanged` o `suspended` son `true`.
    pub img: String,
    /// Posición y tamaño de la captura en píxeles CSS, relativos a la
    /// esquina superior izquierda del panel translúcido.
    pub left: f64,
    pub top: f64,
    pub width: f64,
    pub height: f64,
    /// `true` si los píxeles capturados son idénticos a la última captura
    /// enviada: el frontend conserva la imagen y se ahorra base64 + IPC + decodificación.
    pub unchanged: bool,
    /// `true` si la captura está suspendida (ventana oculta/minimizada o a punto
    /// de ocultarse). El frontend no debe tocar el DOM con esta respuesta.
    pub suspended: bool,
}

struct CachedFrame {
    hash: u64,
    len: usize,
    width: i32,
    height: i32,
}

static LAST_FRAMES: OnceLock<Mutex<HashMap<String, CachedFrame>>> = OnceLock::new();

/// Ventanas cuya captura está suspendida porque se van a ocultar (o ya están
/// ocultas). Mientras una etiqueta está acá, `translucent_capture_frame` no
/// llama a `GetDC(NULL)`/`BitBlt` ni toca la pantalla.
static SUSPENDED: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();

/// Ventanas que tienen la captura activa ahora mismo (el frontend llamó a
/// `translucent_capture_set_active(true)` y todavía no la soltó).
static CAPTURING: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();

/// Ventanas que estaban capturando cuando se suspendieron. Windows limpia la
/// afinidad de captura (WDA) al ocultar la ventana; si se vuelve a mostrar
/// antes de que el frontend desmonte el fondo, hay que volver a poner
/// `WDA_EXCLUDEFROMCAPTURE` antes de reanudar las capturas para que el fondo
/// no se capture a sí mismo.
static PENDING_EXCLUSION: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();

/// Serializa las capturas de pantalla con los cambios de afinidad de captura
/// (WDA). `suspend_window` no toma este candado a propósito: se llama desde el
/// hilo principal al ocultar y no debe bloquearse esperando un BitBlt en curso.
static CAPTURE_LOCK: OnceLock<Mutex<()>> = OnceLock::new();

fn last_frames() -> &'static Mutex<HashMap<String, CachedFrame>> {
    LAST_FRAMES.get_or_init(|| Mutex::new(HashMap::new()))
}

fn suspended_windows() -> &'static Mutex<HashSet<String>> {
    SUSPENDED.get_or_init(|| Mutex::new(HashSet::new()))
}

fn capturing_windows() -> &'static Mutex<HashSet<String>> {
    CAPTURING.get_or_init(|| Mutex::new(HashSet::new()))
}

fn pending_exclusion() -> &'static Mutex<HashSet<String>> {
    PENDING_EXCLUSION.get_or_init(|| Mutex::new(HashSet::new()))
}

fn capture_lock() -> &'static Mutex<()> {
    CAPTURE_LOCK.get_or_init(|| Mutex::new(()))
}

fn lock_or_recover<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn is_suspended(label: &str) -> bool {
    lock_or_recover(suspended_windows()).contains(label)
}

fn empty_frame(suspended: bool) -> BackdropFrame {
    BackdropFrame {
        img: String::new(),
        left: 0.0,
        top: 0.0,
        width: 0.0,
        height: 0.0,
        unchanged: true,
        suspended,
    }
}

/// Valida el rectángulo y la escala que llegan del frontend. Devuelve la
/// escala normalizada o un error si los valores no son finitos o quedarían
/// fuera de límites razonables (defensa contra una webview comprometida).
fn validate_capture_geometry(
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    scale: f64,
) -> Result<f64, String> {
    if !(x.is_finite() && y.is_finite() && width.is_finite() && height.is_finite()) {
        return Err("rectángulo inválido".to_string());
    }
    if x.abs() > 100_000.0 || y.abs() > 100_000.0 {
        return Err("rectángulo inválido".to_string());
    }
    if !(1.0..=16_384.0).contains(&width) || !(1.0..=16_384.0).contains(&height) {
        return Err("rectángulo inválido".to_string());
    }
    let scale = if scale.is_finite() { scale.clamp(0.5, 4.0) } else { 1.0 };
    Ok(scale)
}

/// Suspende la captura de la ventana y olvida su último fotograma. Se llama
/// ANTES de ocultar la ventana.
///
/// No llama a `SetWindowDisplayAffinity` ni espera a `CAPTURE_LOCK`: llamar
/// `WDA_NONE` sobre una ventana oculta (o minimizada) es justamente lo que
/// deja el recuadro fantasma de DWM en Windows 11 26300+, y esperar una
/// captura en curso desde el hilo principal bloquearía la app al ocultar.
///
/// Devuelve `true` si la ventana estaba capturando (queda pendiente reponer la
/// exclusión cuando se vuelva a mostrar).
pub fn suspend_window(app: &AppHandle, label: &str) -> bool {
    let _ = app;
    if label != MAIN_LABEL {
        return false;
    }
    let was_capturing = lock_or_recover(capturing_windows()).remove(label);
    if was_capturing {
        lock_or_recover(pending_exclusion()).insert(label.to_string());
    }
    lock_or_recover(suspended_windows()).insert(label.to_string());
    lock_or_recover(last_frames()).remove(label);
    was_capturing
}

/// Levanta la suspensión y, si la ventana estaba capturando al ocultarse,
/// vuelve a poner `WDA_EXCLUDEFROMCAPTURE`. Debe llamarse con la ventana ya
/// visible (o desde `translucent_capture_set_active(true)`).
fn resume_window_locked(app: &AppHandle, label: &str) {
    if label != MAIN_LABEL {
        return;
    }
    lock_or_recover(suspended_windows()).remove(label);
    let should_exclude = lock_or_recover(pending_exclusion()).remove(label);
    if should_exclude {
        lock_or_recover(capturing_windows()).insert(label.to_string());
        #[cfg(windows)]
        {
            use windows::Win32::UI::WindowsAndMessaging::{
                SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE,
            };
            if let Ok(hwnd) = root_hwnd(app, label) {
                unsafe {
                    let _ = SetWindowDisplayAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE);
                }
            }
        }
    }
}

/// Versión pública de `resume_window_locked` que toma `CAPTURE_LOCK` para no
/// cambiar WDA mientras hay un BitBlt en curso.
pub fn resume_window(app: &AppHandle, label: &str) {
    let _guard = lock_or_recover(capture_lock());
    resume_window_locked(app, label);
}

fn fnv1a(bytes: &[u8]) -> u64 {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for &b in bytes {
        h ^= b as u64;
        h = h.wrapping_mul(0x0000_0100_0000_01b3);
    }
    h
}

#[cfg(windows)]
fn root_hwnd(app: &AppHandle, label: &str) -> Result<windows::Win32::Foundation::HWND, String> {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{GetAncestor, GA_ROOT};

    let window = app
        .get_webview_window(label)
        .ok_or_else(|| format!("ventana '{label}' no encontrada"))?;
    let raw = window.hwnd().map_err(|error| error.to_string())?;
    let mut hwnd = HWND(raw.0);
    let root = unsafe { GetAncestor(hwnd, GA_ROOT) };
    if !root.is_invalid() {
        hwnd = root;
    }
    Ok(hwnd)
}

#[cfg(windows)]
fn log_backend(app: &AppHandle, msg: &str) {
    if let Some(st) = app.try_state::<crate::state::AppState>() {
        crate::debug_log::log_line(&st.data_dir, msg);
    }
}

/// Activa o desactiva la exclusión de la ventana de las capturas de pantalla
/// mientras dura el difuminado translúcido. Devuelve `true` si la ventana
/// quedó (o sigue) excluida; en Windows anteriores a 2004 o si la API falla,
/// devuelve `false` para que el frontend no muestre una capa que se capturaría
/// a sí misma.
#[tauri::command(async)]
pub fn translucent_capture_set_active(app: AppHandle, label: String, active: bool) -> bool {
    if label != MAIN_LABEL {
        return false;
    }
    // Nunca cambiar WDA mientras hay una captura en curso.
    let _capture_guard = lock_or_recover(capture_lock());
    #[cfg(windows)]
    {
        use windows::Win32::UI::WindowsAndMessaging::{
            IsIconic, IsWindowVisible, SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE, WDA_NONE,
        };

        if active {
            // El frontend la está activando (p. ej. al volver a mostrar la
            // ventana): levanta la suspensión y vuelve a poner la exclusión.
            resume_window_locked(&app, &label);
            lock_or_recover(capturing_windows()).insert(label.clone());
        } else {
            // Al desactivar se olvida la última captura de ESTA ventana: si se
            // vuelve a activar más tarde, el frontend necesita una captura
            // completa, no una respuesta `unchanged` vacía.
            lock_or_recover(pending_exclusion()).remove(&label);
            lock_or_recover(capturing_windows()).remove(&label);
            lock_or_recover(last_frames()).remove(&label);
        }
        let Ok(hwnd) = root_hwnd(&app, &label) else {
            return false;
        };
        if !active {
            // CAUSA RAÍZ del recuadro fantasma: el frontend suelta la captura
            // poco después de ocultar la ventana. Llamar `WDA_NONE` sobre una
            // ventana oculta o minimizada deja su marco pintado por DWM en
            // Windows 11 26300+. Se omite el cambio de afinidad: la ventana
            // oculta no aparece en capturas de todos modos y la afinidad se
            // restaura al desactivar el efecto con la ventana visible.
            let visible = unsafe { IsWindowVisible(hwnd) }.as_bool();
            let minimized = unsafe { IsIconic(hwnd) }.as_bool();
            if !visible || minimized {
                return true;
            }
        }
        let affinity = if active { WDA_EXCLUDEFROMCAPTURE } else { WDA_NONE };
        match unsafe { SetWindowDisplayAffinity(hwnd, affinity) } {
            Ok(()) => true,
            Err(_) => {
                if !active {
                    true
                } else {
                    log_backend(
                        &app,
                        &format!("[translucido] no se pudo excluir la ventana {label} de las capturas"),
                    );
                    false
                }
            }
        }
    }
    #[cfg(not(windows))]
    {
        let _ = (app, label, active);
        false
    }
}

/// Toma una captura reducida de la pantalla detrás de la ventana y la devuelve
/// ya posicionada respecto del panel (en píxeles CSS).
///
/// `x`, `y`, `width`, `height` son el rectángulo del panel en píxeles CSS
/// relativos al viewport de la ventana; `scale` es `devicePixelRatio`; `blur`
/// es el difuminado configurado; `force` ignora la caché de "sin cambios"
/// cuando el frontend no tiene ninguna imagen que conservar.
#[tauri::command(async)]
pub fn translucent_capture_frame(
    app: AppHandle,
    label: String,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    scale: f64,
    blur: Option<f64>,
    force: Option<bool>,
) -> Result<BackdropFrame, String> {
    if label != MAIN_LABEL {
        return Err(format!("ventana '{label}' no encontrada"));
    }
    let force = force.unwrap_or(false);
    // La comprobación de suspensión y la captura van bajo el mismo candado que
    // usa `translucent_capture_set_active` para tocar WDA: nunca hay un BitBlt
    // en curso mientras se cambia la afinidad de captura.
    let _capture_guard = lock_or_recover(capture_lock());
    if is_suspended(&label) {
        return Ok(empty_frame(true));
    }
    #[cfg(windows)]
    {
        capture_frame_windows(&app, &label, x, y, width, height, scale, blur, force)
    }
    #[cfg(not(windows))]
    {
        let _ = (app, label, x, y, width, height, scale, blur, force);
        Err("La captura del fondo translúcido solo está disponible en Windows.".to_string())
    }
}

#[cfg(windows)]
fn capture_frame_windows(
    app: &AppHandle,
    label: &str,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    scale: f64,
    blur: Option<f64>,
    force: bool,
) -> Result<BackdropFrame, String> {
    use base64::Engine;
    use std::ffi::c_void;
    use windows::Win32::Foundation::{HWND, POINT, RECT};
    use windows::Win32::Graphics::Gdi::{
        BitBlt, ClientToScreen, CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject, GdiFlush,
        GetDC, ReleaseDC, SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, HGDIOBJ,
        SRCCOPY,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        GetClientRect, GetSystemMetrics, IsIconic, IsWindowVisible, SM_CXVIRTUALSCREEN,
        SM_CYVIRTUALSCREEN, SM_XVIRTUALSCREEN, SM_YVIRTUALSCREEN,
    };

    let scale = validate_capture_geometry(x, y, width, height, scale)?;
    let hwnd = root_hwnd(app, label)?;
    // Defensa extra: si la ventana no está visible o está minimizada, no se
    // captura nada y se avisa al frontend para que no toque el DOM.
    if !unsafe { IsWindowVisible(hwnd) }.as_bool() || unsafe { IsIconic(hwnd) }.as_bool() {
        return Ok(empty_frame(true));
    }

    // Origen del área cliente (donde empieza el viewport de la webview) en
    // coordenadas físicas de pantalla.
    let mut client_rect = RECT::default();
    unsafe { GetClientRect(hwnd, &mut client_rect) }.map_err(|e| e.to_string())?;
    let mut origin = POINT { x: 0, y: 0 };
    if !unsafe { ClientToScreen(hwnd, &mut origin) }.as_bool() {
        return Err("no se pudo obtener el origen de la ventana".to_string());
    }

    // Rectángulo físico del panel (en i64 para que no pueda desbordar i32).
    let px = origin.x as i64 + (x * scale).round() as i64;
    let py = origin.y as i64 + (y * scale).round() as i64;
    let pw = ((width * scale).round() as i64).max(1);
    let ph = ((height * scale).round() as i64).max(1);

    // Resolución y margen adaptativos según el difuminado: cuanto más blur,
    // menos detalle hace falta (y más grande es el halo). Así el BMP pesa
    // bastante menos y cada captura llega antes (clave al mover la ventana).
    let blur = blur.filter(|b| b.is_finite()).unwrap_or(12.0).clamp(0.0, 40.0);
    let max_width = (160.0 + blur * 8.0).clamp(160.0, 380.0);
    let margin_css = (32.0 + blur * 3.5).clamp(36.0, 96.0);

    // Margen para que el blur de CSS tenga píxeles de sobra alrededor del
    // panel y no se vea un borde desvanecido.
    let margin = (margin_css * scale).round() as i64;
    let desired_left = px - margin;
    let desired_top = py - margin;
    let desired_right = px + pw + margin;
    let desired_bottom = py + ph + margin;

    // Recortar contra el escritorio virtual (si la ventana está pegada al
    // borde o maximizada, no existe escritorio más allá del monitor).
    let vx = unsafe { GetSystemMetrics(SM_XVIRTUALSCREEN) } as i64;
    let vy = unsafe { GetSystemMetrics(SM_YVIRTUALSCREEN) } as i64;
    let vw = unsafe { GetSystemMetrics(SM_CXVIRTUALSCREEN) } as i64;
    let vh = unsafe { GetSystemMetrics(SM_CYVIRTUALSCREEN) } as i64;
    let left = desired_left.max(vx);
    let top = desired_top.max(vy);
    let right = desired_right.min(vx + vw);
    let bottom = desired_bottom.min(vy + vh);
    let sw = right - left;
    let sh = bottom - top;
    if sw <= 0 || sh <= 0 {
        return Err("el panel está fuera de la pantalla".to_string());
    }
    let (left, top, sw, sh) = (left as i32, top as i32, sw as i32, sh as i32);

    // Resolución de salida adaptativa (160–380 px de ancho): el blur tapa el
    // detalle y mantener el BMP pequeño reduce el tiempo de IPC y decodificación.
    let out_scale = (max_width / sw as f64).min(1.0);
    let dw = ((sw as f64 * out_scale).round() as i32).max(1);
    let dh = ((sh as f64 * out_scale).round() as i32).max(1);

    let bmp_bytes = unsafe {
        let screen_dc = GetDC(HWND(std::ptr::null_mut()));
        if screen_dc.is_invalid() {
            return Err("no se pudo obtener el DC de pantalla".to_string());
        }
        let result = (|| -> Result<Vec<u8>, String> {
            let mem_dc = CreateCompatibleDC(screen_dc);
            if mem_dc.is_invalid() {
                return Err("no se pudo crear el DC de captura".to_string());
            }
            // BitBlt 1:1 a un DIB de 32 bpp del tamaño real de la región (es
            // mucho más rápido que un StretchBlt directo desde el DC de pantalla)
            // y luego se reduce promediando bloques en Rust: el resultado tiene
            // calidad de filtro de área y cuesta una fracción de milisegundo.
            let src_bmi = BITMAPINFO {
                bmiHeader: BITMAPINFOHEADER {
                    biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                    biWidth: sw,
                    biHeight: -sh, // DIB top-down (la primera fila es la de arriba)
                    biPlanes: 1,
                    biBitCount: 32,
                    biCompression: BI_RGB.0,
                    ..Default::default()
                },
                bmiColors: [Default::default()],
            };
            let mut bits: *mut c_void = std::ptr::null_mut();
            let dib = CreateDIBSection(screen_dc, &src_bmi, DIB_RGB_COLORS, &mut bits, None, 0)
                .map_err(|_| "no se pudo crear el bitmap de captura".to_string())?;
            if dib.is_invalid() || bits.is_null() {
                return Err("no se pudo crear el bitmap de captura".to_string());
            }
            let old = SelectObject(mem_dc, HGDIOBJ(dib.0));

            let draw = (|| -> Result<Vec<u8>, String> {
                BitBlt(mem_dc, 0, 0, sw, sh, screen_dc, left, top, SRCCOPY)
                    .map_err(|_| "no se pudo capturar la pantalla detrás del panel".to_string())?;
                let _ = GdiFlush();

                let src = std::slice::from_raw_parts(
                    bits as *const u8,
                    (sw as usize) * (sh as usize) * 4,
                );
                let sw_u = sw as usize;
                let sh_u = sh as usize;
                let dw_u = dw as usize;
                let dh_u = dh as usize;
                let out_stride = ((dw_u * 3) + 3) / 4 * 4;
                let mut pixels = vec![0u8; out_stride * dh_u];
                // Límites de cada bloque de origen (una sola división por fila/columna).
                let x_bounds: Vec<(usize, usize)> = (0..dw_u)
                    .map(|ox| {
                        let x0 = ox * sw_u / dw_u;
                        (x0, (((ox + 1) * sw_u / dw_u).max(x0 + 1)).min(sw_u))
                    })
                    .collect();
                let y_bounds: Vec<(usize, usize)> = (0..dh_u)
                    .map(|oy| {
                        let y0 = oy * sh_u / dh_u;
                        (y0, (((oy + 1) * sh_u / dh_u).max(y0 + 1)).min(sh_u))
                    })
                    .collect();
                for oy in 0..dh_u {
                    // Filas de salida en orden bottom-up (formato BMP estándar).
                    let row_out = (dh_u - 1 - oy) * out_stride;
                    let (y0, y1) = y_bounds[oy];
                    for ox in 0..dw_u {
                        let (x0, x1) = x_bounds[ox];
                        let (mut sb, mut sg, mut sr) = (0u32, 0u32, 0u32);
                        let mut n = 0u32;
                        for sy in y0..y1 {
                            let mut idx = (sy * sw_u + x0) * 4;
                            for _ in x0..x1 {
                                // DIB de 32 bpp en memoria: B, G, R, X
                                sb += src[idx] as u32;
                                sg += src[idx + 1] as u32;
                                sr += src[idx + 2] as u32;
                                idx += 4;
                                n += 1;
                            }
                        }
                        let n = n.max(1);
                        let p = row_out + ox * 3;
                        pixels[p] = (sb / n) as u8;
                        pixels[p + 1] = (sg / n) as u8;
                        pixels[p + 2] = (sr / n) as u8;
                    }
                }

                let file_size = 54usize + pixels.len();
                let mut out = Vec::with_capacity(file_size);
                out.extend_from_slice(b"BM");
                out.extend_from_slice(&(file_size as u32).to_le_bytes());
                out.extend_from_slice(&0u32.to_le_bytes());
                out.extend_from_slice(&54u32.to_le_bytes());
                out.extend_from_slice(&40u32.to_le_bytes());
                out.extend_from_slice(&dw.to_le_bytes());
                out.extend_from_slice(&dh.to_le_bytes());
                out.extend_from_slice(&1u16.to_le_bytes());
                out.extend_from_slice(&24u16.to_le_bytes());
                out.extend_from_slice(&0u32.to_le_bytes());
                out.extend_from_slice(&(pixels.len() as u32).to_le_bytes());
                out.extend_from_slice(&2835i32.to_le_bytes());
                out.extend_from_slice(&2835i32.to_le_bytes());
                out.extend_from_slice(&0u32.to_le_bytes());
                out.extend_from_slice(&0u32.to_le_bytes());
                out.extend_from_slice(&pixels);
                Ok(out)
            })();

            let _ = SelectObject(mem_dc, old);
            let _ = DeleteObject(HGDIOBJ(dib.0));
            let _ = DeleteDC(mem_dc);
            draw
        })();
        let _ = ReleaseDC(HWND(std::ptr::null_mut()), screen_dc);
        result?
    };

    // Posición de la captura (recortada) respecto del panel, en píxeles CSS.
    let frame_left = (left as i64 - px) as f64 / scale;
    let frame_top = (top as i64 - py) as f64 / scale;
    let frame_width = sw as f64 / scale;
    let frame_height = sh as f64 / scale;

    // Si el escritorio de atrás no cambió (mismo hash, tamaño y dimensiones) y
    // no se fuerza la captura, se devuelve una respuesta mínima: el frontend
    // conserva su imagen y no se codifica base64 ni se reenvía por IPC.
    let hash = fnv1a(&bmp_bytes);
    let mut cache = lock_or_recover(last_frames());
    if !force {
        if let Some(cached) = cache.get(label) {
            if cached.hash == hash
                && cached.len == bmp_bytes.len()
                && cached.width == dw
                && cached.height == dh
            {
                return Ok(BackdropFrame {
                    img: String::new(),
                    left: frame_left,
                    top: frame_top,
                    width: frame_width,
                    height: frame_height,
                    unchanged: true,
                    suspended: false,
                });
            }
        }
    }
    let img = format!(
        "data:image/bmp;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(&bmp_bytes)
    );
    cache.insert(
        label.to_string(),
        CachedFrame {
            hash,
            len: bmp_bytes.len(),
            width: dw,
            height: dh,
        },
    );
    Ok(BackdropFrame {
        img,
        left: frame_left,
        top: frame_top,
        width: frame_width,
        height: frame_height,
        unchanged: false,
        suspended: false,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn geometry_is_validated_and_bounded() {
        assert_eq!(validate_capture_geometry(0.0, 0.0, 1100.0, 720.0, 1.0).unwrap(), 1.0);
        // La escala se acota a un rango seguro.
        assert_eq!(validate_capture_geometry(0.0, 0.0, 100.0, 100.0, 99.0).unwrap(), 4.0);
        assert_eq!(validate_capture_geometry(0.0, 0.0, 100.0, 100.0, 0.01).unwrap(), 0.5);
        assert_eq!(validate_capture_geometry(0.0, 0.0, 100.0, 100.0, f64::NAN).unwrap(), 1.0);
        // Valores no finitos o fuera de rango se rechazan.
        assert!(validate_capture_geometry(f64::NAN, 0.0, 100.0, 100.0, 1.0).is_err());
        assert!(validate_capture_geometry(0.0, f64::INFINITY, 100.0, 100.0, 1.0).is_err());
        assert!(validate_capture_geometry(0.0, 0.0, 0.0, 100.0, 1.0).is_err());
        assert!(validate_capture_geometry(0.0, 0.0, 100.0, -5.0, 1.0).is_err());
        assert!(validate_capture_geometry(0.0, 0.0, 100_000.0, 100.0, 1.0).is_err());
        assert!(validate_capture_geometry(200_000.0, 0.0, 100.0, 100.0, 1.0).is_err());
    }

    #[test]
    fn empty_frame_is_minimal_and_flagged() {
        let f = empty_frame(true);
        assert!(f.img.is_empty());
        assert!(f.unchanged);
        assert!(f.suspended);
        assert_eq!((f.left, f.top, f.width, f.height), (0.0, 0.0, 0.0, 0.0));
        let g = empty_frame(false);
        assert!(!g.suspended);
    }

    #[test]
    fn hash_is_deterministic_and_sensitive() {
        assert_eq!(fnv1a(b"accessh"), fnv1a(b"accessh"));
        assert_ne!(fnv1a(b"accessh"), fnv1a(b"accessh2"));
    }
}
