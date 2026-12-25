//! Difuminado real del escritorio para el modo "Fondo translúcido".
//!
//! Portado de Crimson.Hov v0.97.1. En una ventana transparente de WebView2 el
//! `backdrop-filter` de CSS solo ve las capas de la propia página: no puede
//! desenfocar el escritorio real que queda detrás de la ventana. Por eso:
//!
//! 1. La ventana se excluye temporalmente de las capturas de pantalla con
//!    `SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE)` mientras el modo
//!    translúcido con difuminado está activo (se limpia al apagarlo).
//! 2. Cada tanto se toma una captura reducida de la pantalla justo detrás de
//!    la ventana (BitBlt a un DIB y reducción por bloques a un BMP chico) y se devuelve como
//!    data URL. Como la ventana está excluida, la captura muestra lo que hay
//!    detrás de verdad (escritorio, otras ventanas).
//! 3. El frontend muestra esa captura debajo del tinte de la app y le aplica
//!    `filter: blur(...)`, que sí se actualiza al mover el slider.
//!
//! La captura se pide solo cuando el modo translúcido está activo, el
//! difuminado es mayor que 0 y la ventana está visible; al ocultarse se pausa.

use serde::Serialize;
use std::sync::Mutex;
use tauri::{AppHandle, Manager};

#[derive(Serialize)]
pub struct BackdropFrame {
    /// Imagen BMP reducida como data URL (`data:image/bmp;base64,...`).
    /// Va vacía cuando `unchanged` es `true` (se reutiliza la anterior).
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
}

/// Última captura enviada al frontend: (hash FNV-1a de los píxeles, tamaño, data URL).
static LAST_FRAME: Mutex<Option<(u64, usize, String)>> = Mutex::new(None);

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
    #[cfg(windows)]
    {
        use windows::Win32::UI::WindowsAndMessaging::{
            SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE, WDA_NONE,
        };

        let Ok(hwnd) = root_hwnd(&app, &label) else {
            return false;
        };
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
/// relativos al viewport de la ventana; `scale` es `devicePixelRatio`.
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
) -> Result<BackdropFrame, String> {
    #[cfg(windows)]
    {
        capture_frame_windows(&app, &label, x, y, width, height, scale, blur)
    }
    #[cfg(not(windows))]
    {
        let _ = (app, label, x, y, width, height, scale, blur);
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
        GetClientRect, GetSystemMetrics, SM_CXVIRTUALSCREEN, SM_CYVIRTUALSCREEN, SM_XVIRTUALSCREEN,
        SM_YVIRTUALSCREEN,
    };

    if !(width.is_finite() && height.is_finite() && x.is_finite() && y.is_finite()) {
        return Err("rectángulo inválido".to_string());
    }
    let scale = if scale.is_finite() { scale.clamp(0.5, 4.0) } else { 1.0 };
    let hwnd = root_hwnd(app, label)?;

    // Origen del área cliente (donde empieza el viewport de la webview) en
    // coordenadas físicas de pantalla.
    let mut client_rect = RECT::default();
    unsafe { GetClientRect(hwnd, &mut client_rect) }.map_err(|e| e.to_string())?;
    let mut origin = POINT { x: 0, y: 0 };
    if !unsafe { ClientToScreen(hwnd, &mut origin) }.as_bool() {
        return Err("no se pudo obtener el origen de la ventana".to_string());
    }

    // Rectángulo físico del panel.
    let px = origin.x + (x * scale).round() as i32;
    let py = origin.y + (y * scale).round() as i32;
    let pw = ((width * scale).round() as i32).max(1);
    let ph = ((height * scale).round() as i32).max(1);

    // Resolución y margen adaptativos según el difuminado: cuanto más blur,
    // menos detalle hace falta (y más grande es el halo). Así el BMP pesa
    // bastante menos y cada captura llega antes (clave al mover la ventana).
    let blur = blur.filter(|b| b.is_finite()).unwrap_or(12.0).clamp(0.0, 40.0);
    let max_width = (160.0 + blur * 8.0).clamp(160.0, 380.0);
    let margin_css = (32.0 + blur * 3.5).clamp(36.0, 96.0);

    // Margen para que el blur de CSS tenga píxeles de sobra alrededor del
    // panel y no se vea un borde desvanecido.
    let margin = (margin_css * scale).round() as i32;
    let desired_left = px - margin;
    let desired_top = py - margin;
    let desired_right = px + pw + margin;
    let desired_bottom = py + ph + margin;

    // Recortar contra el escritorio virtual (si la ventana está pegada al
    // borde o maximizada, no existe escritorio más allá del monitor).
    let vx = unsafe { GetSystemMetrics(SM_XVIRTUALSCREEN) };
    let vy = unsafe { GetSystemMetrics(SM_YVIRTUALSCREEN) };
    let vw = unsafe { GetSystemMetrics(SM_CXVIRTUALSCREEN) };
    let vh = unsafe { GetSystemMetrics(SM_CYVIRTUALSCREEN) };
    let left = desired_left.max(vx);
    let top = desired_top.max(vy);
    let right = desired_right.min(vx + vw);
    let bottom = desired_bottom.min(vy + vh);
    let sw = right - left;
    let sh = bottom - top;
    if sw <= 0 || sh <= 0 {
        return Err("el panel está fuera de la pantalla".to_string());
    }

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

                let src = std::slice::from_raw_parts(bits as *const u8, (sw as usize) * (sh as usize) * 4);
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
    let frame_left = (left - px) as f64 / scale;
    let frame_top = (top - py) as f64 / scale;
    let frame_width = sw as f64 / scale;
    let frame_height = sh as f64 / scale;

    // Si el escritorio de atrás no cambió (mismo hash y tamaño), se devuelve una
    // respuesta mínima: el frontend conserva su imagen y no se codifica base64,
    // no se envían cientos de KB por IPC ni se vuelve a decodificar. Esto hace
    // barato el modo "Fluido" cuando el fondo está quieto.
    let hash = fnv1a(&bmp_bytes);
    let mut cache = LAST_FRAME.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    if let Some((cached_hash, cached_len, _)) = cache.as_ref() {
        if *cached_hash == hash && *cached_len == bmp_bytes.len() {
            return Ok(BackdropFrame {
                img: String::new(),
                left: frame_left,
                top: frame_top,
                width: frame_width,
                height: frame_height,
                unchanged: true,
            });
        }
    }
    let img = format!(
        "data:image/bmp;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(&bmp_bytes)
    );
    *cache = Some((hash, bmp_bytes.len(), img.clone()));
    Ok(BackdropFrame {
        img,
        left: frame_left,
        top: frame_top,
        width: frame_width,
        height: frame_height,
        unchanged: false,
    })
}


