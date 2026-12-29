//! Ventana principal: mostrar/ocultar, persistencia de tamaño/posición, traer
//! al frente desde la bandeja y comportamiento de cierre.

use crate::state::AppState;
use crate::storage::{self, Bounds};
use crate::translucent::{self, MAIN_LABEL};
use std::sync::atomic::Ordering;
use std::time::{Duration, Instant};
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, WebviewWindow, Window, WindowEvent,
};

pub fn main_window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window(MAIN_LABEL)
}

/// Trae la ventana al frente de verdad (portado de Crimson.Hov v0.97.1):
/// `set_focus()` de Tauri no siempre gana el bloqueo de primer plano de
/// Windows, así que se usa la API nativa (TOPMOST→NOTOPMOST + AttachThreadInput).
#[cfg(windows)]
fn force_foreground(win: &WebviewWindow) {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::System::Threading::{AttachThreadInput, GetCurrentThreadId};
    use windows::Win32::UI::Input::KeyboardAndMouse::SetActiveWindow;
    use windows::Win32::UI::WindowsAndMessaging::{
        BringWindowToTop, GetAncestor, GetForegroundWindow, GetWindowThreadProcessId, IsIconic,
        SetForegroundWindow, SetWindowPos, ShowWindow, GA_ROOT, HWND_NOTOPMOST, HWND_TOPMOST,
        SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW, SW_RESTORE, SW_SHOW,
    };

    let Ok(raw) = win.hwnd() else { return };
    unsafe {
        let mut hwnd = HWND(raw.0);
        let root = GetAncestor(hwnd, GA_ROOT);
        if !root.is_invalid() {
            hwnd = root;
        }
        if IsIconic(hwnd).as_bool() {
            let _ = ShowWindow(hwnd, SW_RESTORE);
        }
        let _ = ShowWindow(hwnd, SW_SHOW);
        // Subir/bajar de la banda topmost sin mover ni redimensionar: es el
        // truco clásico para que Windows acepte traer la ventana al frente.
        let _ = SetWindowPos(
            hwnd,
            HWND_TOPMOST,
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW,
        );
        let _ = SetWindowPos(
            hwnd,
            HWND_NOTOPMOST,
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW,
        );

        let foreground = GetForegroundWindow();
        let foreground_thread = if foreground.is_invalid() {
            0
        } else {
            GetWindowThreadProcessId(foreground, None)
        };
        let current_thread = GetCurrentThreadId();
        let attached = foreground_thread != 0
            && foreground_thread != current_thread
            && AttachThreadInput(current_thread, foreground_thread, true).as_bool();
        let _ = BringWindowToTop(hwnd);
        let _ = SetForegroundWindow(hwnd);
        let _ = SetActiveWindow(hwnd);
        if attached {
            let _ = AttachThreadInput(current_thread, foreground_thread, false);
        }
    }
}

#[cfg(not(windows))]
fn force_foreground(_win: &WebviewWindow) {}

/// Muestra la ventana y la trae al frente.
///
/// v0.15.0 (portado de Crimson.Hov 0.98.1/0.98.2):
/// - Se vuelve a mostrar también el controller de WebView2 (`w.as_ref().show()`):
///   `WebviewWindow::show()` solo mostraba la ventana padre.
/// - Recién con la ventana ya visible se levanta la suspensión del fondo
///   translúcido (`resume_window`); si seguía capturando, eso vuelve a poner
///   `WDA_EXCLUDEFROMCAPTURE` (Windows limpia la afinidad al ocultar) antes de
///   que el frontend reanude las capturas.
/// - Después se avisa al frontend (`window-will-show`) para que cierre la
///   carpeta flotante y actualice su estado de visibilidad.
pub fn show_main(app: &AppHandle) {
    if let Some(w) = main_window(app) {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.as_ref().show();
        translucent::resume_window(app, MAIN_LABEL);
        let _ = w.emit("window-will-show", ());
        force_foreground(&w);
        let _ = w.set_focus();
        if let Some(st) = app.try_state::<AppState>() {
            st.shown_once.store(true, Ordering::SeqCst);
        }
    }
}

/// Oculta la ventana principal sin cerrar el proceso (queda viva en la bandeja).
///
/// Orden importante para no dejar el recuadro fantasma de DWM en Windows 11
/// 26300+: primero se suspende la captura del fondo translúcido (sin tocar WDA),
/// después se oculta el controller de WebView2 y por último la ventana. El
/// `translucent_capture_set_active(false)` diferido del frontend ya no puede
/// llamar `WDA_NONE` sobre la ventana oculta (ver `translucent.rs`).
pub fn hide_main(app: &AppHandle) {
    if let Some(w) = main_window(app) {
        save_bounds_now(&w);
        translucent::suspend_window(app, MAIN_LABEL);
        // Ocultar también el controller de WebView2: `win.hide()` solo ocultaba
        // la ventana padre y el controller podía quedar pintado como fantasma.
        let _ = w.as_ref().hide();
        let _ = w.hide();
    }
}

pub fn toggle_main(app: &AppHandle) {
    if let Some(w) = main_window(app) {
        if w.is_visible().unwrap_or(false) {
            hide_main(app);
        } else {
            show_main(app);
        }
    }
}

fn current_bounds(w: &WebviewWindow) -> Option<Bounds> {
    if w.is_minimized().unwrap_or(false) || w.is_maximized().unwrap_or(false) {
        return None;
    }
    let scale = w.scale_factor().ok()?;
    let pos = w.outer_position().ok()?.to_logical::<f64>(scale);
    let size = w.inner_size().ok()?.to_logical::<f64>(scale);
    Some(Bounds { x: pos.x, y: pos.y, width: size.width, height: size.height })
}

/// Guarda tamaño/posición (en píxeles lógicos, igual que `getBounds()` de Electron).
pub fn save_bounds_now(w: &WebviewWindow) {
    let app = w.app_handle();
    let Some(st) = app.try_state::<AppState>() else { return };
    if let Some(b) = current_bounds(w) {
        storage::save_bounds(&st.data_dir, &b);
        if let Ok(mut last) = st.last_bounds_write.lock() {
            *last = Instant::now();
        }
    }
}

/// Igual que `save_bounds_now` pero como máximo una escritura cada 400 ms.
fn save_bounds_throttled(w: &WebviewWindow) {
    let app = w.app_handle();
    let Some(st) = app.try_state::<AppState>() else { return };
    let due = st
        .last_bounds_write
        .lock()
        .map(|last| last.elapsed() >= Duration::from_millis(400))
        .unwrap_or(true);
    if due {
        save_bounds_now(w);
    }
}

/// Restaura tamaño y posición guardados. Si la posición cae fuera de todos los monitores, centra la ventana.
pub fn restore_bounds(w: &WebviewWindow, saved: Option<Bounds>) {
    let Some(b) = saved else { return };
    if b.width >= 700.0 && b.height >= 460.0 {
        let _ = w.set_size(LogicalSize::new(b.width, b.height));
    }
    let scale = w.scale_factor().unwrap_or(1.0);
    let target = LogicalPosition::new(b.x, b.y).to_physical::<i32>(scale);
    let visible_somewhere = w
        .available_monitors()
        .map(|ms| {
            ms.iter().any(|m| {
                let (p, s) = (m.position(), m.size());
                target.x + 100 > p.x
                    && target.x < p.x + s.width as i32 - 100
                    && target.y >= p.y - 10
                    && target.y < p.y + s.height as i32 - 100
            })
        })
        .unwrap_or(false);
    if visible_somewhere {
        let _ = w.set_position(target);
    } else {
        let _ = w.center();
    }
}

/// Cerrar y minimizar ocultan la ventana en la bandeja (como en la versión Electron).
pub fn on_window_event(window: &Window, event: &WindowEvent) {
    if window.label() != "main" {
        return;
    }
    let app = window.app_handle();
    let Some(w) = app.get_webview_window("main") else { return };
    match event {
        WindowEvent::CloseRequested { api, .. } => {
            let quitting = app
                .try_state::<AppState>()
                .map(|s| s.quitting.load(Ordering::SeqCst))
                .unwrap_or(false);
            if !quitting {
                api.prevent_close();
                // Mismo camino que el botón X / bandeja: suspende la captura y
                // oculta controller + ventana (antes ocultaba solo la ventana y
                // podía quedar el marco fantasma).
                hide_main(app);
            } else {
                save_bounds_now(&w);
            }
        }
        WindowEvent::Resized(_) => {
            if w.is_minimized().unwrap_or(false) {
                // Minimizar desde el sistema (Win+↓, Win+D, botón de la barra de
                // tareas) → a la bandeja. Se suspende la captura antes de tocar
                // la ventana y se oculta controller + ventana.
                translucent::suspend_window(app, MAIN_LABEL);
                let _ = w.unminimize();
                hide_main(app);
            } else {
                save_bounds_throttled(&w);
            }
        }
        WindowEvent::Moved(_) => save_bounds_throttled(&w),
        _ => {}
    }
}
