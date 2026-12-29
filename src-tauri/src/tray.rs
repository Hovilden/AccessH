//! Ícono y menú de la bandeja del sistema.

use crate::state::AppState;
use crate::translucent::{self, MAIN_LABEL};
use crate::window;
use std::sync::atomic::Ordering;
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{App, AppHandle, Emitter, Manager};

/// Busca el ícono de bandeja en la carpeta `assets` (el usuario puede reemplazarlo) y, si no hay,
/// usa el ícono de la ventana. Orden igual que en la versión Electron.
fn load_icon<'a>(app: &'a App, assets: &std::path::Path) -> Option<Image<'a>> {
    for name in ["tray-icon.ico", "tray-icon.png", "icon.ico", "icon.png"] {
        let p = assets.join(name);
        if p.exists() {
            if let Ok(img) = Image::from_path(&p) {
                return Some(img);
            }
        }
    }
    app.default_window_icon().cloned()
}

/// Salida explícita ("Salir" de la bandeja o botón "Cerrar app").
///
/// Suspende la captura del fondo translúcido, oculta el controller de WebView2
/// y la ventana, y recién entonces termina el proceso. No se llama
/// `SetWindowDisplayAffinity(WDA_NONE)` sobre una ventana oculta, así que no
/// queda recuadro fantasma (Crimson.Hov 0.98.2).
pub fn quit(app: &AppHandle) {
    if let Some(st) = app.try_state::<AppState>() {
        st.quitting.store(true, Ordering::SeqCst);
    }
    if let Some(w) = window::main_window(app) {
        translucent::suspend_window(app, MAIN_LABEL);
        let _ = w.as_ref().hide();
        let _ = w.hide();
    }
    app.exit(0);
}

pub fn create(app: &App, assets: &std::path::Path) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "Mostrar AccessH", true, None::<&str>)?;
    let about = MenuItem::with_id(app, "about", "Acerca de AccessH", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let exit = MenuItem::with_id(app, "quit", "Salir", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &about, &sep, &exit])?;

    let mut builder = TrayIconBuilder::with_id("main")
        .tooltip("AccessH")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "show" => window::show_main(app),
            "about" => {
                // Muestra la ventana y pide abrir el panel "Acerca de AccessH".
                window::show_main(app);
                let _ = app.emit("open-about", ());
            }
            "quit" => quit(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                window::toggle_main(tray.app_handle());
            }
        });
    if let Some(icon) = load_icon(app, assets) {
        builder = builder.icon(icon);
    }
    builder.build(app)?;
    Ok(())
}
