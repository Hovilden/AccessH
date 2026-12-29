// ─────────────────────────────────────────────────────────────────────────────
// Puente Tauri 2 ⇄ frontend de AccessH (v0.14.1).
//
// Expone `window.AccessHBridge` con los comandos permitidos por el backend.
// Los canales desconocidos se rechazan: el frontend no puede invocar comandos
// arbitrarios aunque la webview se comprometiera.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const T = window.__TAURI__;

  const clip = (value, max) => String(value == null ? '' : value).replace(/[\r\n]+/g, ' ').slice(0, max || 2000);

  const logErr = (msg) => {
    try {
      if (T && T.core) T.core.invoke('log_error', { message: clip(msg) }).catch(() => {});
    } catch (_) { /* sin backend: nada que registrar */ }
  };
  window.addEventListener('error', (e) => {
    logErr('JS error: ' + clip(e.message, 400) + ' @' + clip(e.filename, 200) + ':' + e.lineno + ':' + e.colno +
      ' ' + (e.error && e.error.stack ? clip(e.error.stack, 900) : ''));
  });
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    logErr('Promesa rechazada: ' + clip(r && r.message ? r.message : r, 700));
  });

  const invokeCmd = (cmd, args) => {
    if (!T || !T.core) return Promise.reject(new Error('Tauri no está disponible'));
    return T.core.invoke(cmd, args || {}).catch((e) => {
      if (cmd !== 'log_error') logErr('invoke ' + cmd + ' → ' + (e && e.message ? e.message : e));
      throw e;
    });
  };

  // canal lógico → [comando de Rust, conversor de argumentos posicionales a nombrados]
  const INVOKE = {
    'get-data': ['get_data', () => ({})],
    'save-data': ['save_data', (data) => ({ data })],
    'get-app-version': ['get_app_version', () => ({})],
    'get-assets-path': ['get_assets_path', () => ({})],
    'get-cached-apps': ['get_cached_apps', () => ({})],
    'scan-apps': ['scan_apps', () => ({})],
    'sync-saved-apps': ['sync_saved_apps', (saved, fresh) => ({ saved, fresh })],
    'check-app-exists': ['check_app_exists', (exePath) => ({ exePath })],
    'get-bloatware-names': ['get_bloatware_names', (detectedApps) => ({ detectedApps })],
    'validate-saved-apps': ['validate_saved_apps', (savedApps) => ({ savedApps })],
    'extract-icon': ['extract_icon', (exePath, iconPath, force) => ({ exePath, iconPath, force: !!force })],
    'launch-app': ['launch_app', (exePath, asAdmin, extraArgs) => ({ exePath, asAdmin: !!asAdmin, extraArgs: extraArgs || '' })],
    'launch-multiple': ['launch_multiple', (items) => ({ items })],
    'open-file-dialog': ['open_file_dialog', () => ({})],
    'empty-recycle-bin': ['empty_recycle_bin', () => ({})],
    'recycle-bin-has-items': ['recycle_bin_has_items', () => ({})],
    'extract-recycle-icon': ['extract_recycle_icon', () => ({})],
    'set-autostart': ['set_autostart', (enable, delay) => ({ enable: !!enable, delay })],
    'update-hotkey': ['update_hotkey', (hotkey) => ({ hotkey: hotkey || '' })],
    'translucent-capture-set-active': ['translucent_capture_set_active', (label, active) => ({ label: label || 'main', active: !!active })],
    'translucent-capture-frame': ['translucent_capture_frame', (label, x, y, width, height, scale, blur, force) => ({ label: label || 'main', x, y, width, height, scale, blur, force: !!force })],
    'open-external-url': ['open_external_url', (url) => ({ url })],
    'open-assets-folder': ['open_assets_folder', () => ({})],
    'open-error-log': ['open_error_log', () => ({})],
  };

  const SEND = {
    'quit-app': 'quit_app',
    'window-minimize': 'window_minimize',
    'window-hide': 'window_hide',
    'window-maximize': 'window_maximize',
  };

  const EVENTS = new Set(['scan-started', 'scan-complete', 'window-will-show', 'open-about']);

  const ipcRenderer = {
    invoke(channel, ...args) {
      const entry = INVOKE[channel];
      if (!entry) return Promise.reject(new Error('Canal desconocido: ' + channel));
      return invokeCmd(entry[0], entry[1](...args));
    },
    send(channel, ...args) {
      const cmd = SEND[channel];
      if (!cmd) return;
      invokeCmd(cmd, args.length ? { args } : {}).catch(() => {});
    },
    on(channel, handler) {
      if (!EVENTS.has(channel) || !T || !T.event) return Promise.resolve(() => {});
      return T.event.listen(channel, (e) => handler(e, e.payload));
    },
  };

  let appWindow = null;
  try {
    if (T && T.window) appWindow = T.window.getCurrentWindow();
  } catch (_) { appWindow = null; }

  async function openExternal(url) {
    const target = String(url || '').trim();
    if (!/^https:\/\//i.test(target)) return false;
    try {
      await invokeCmd('open_external_url', { url: target });
      return true;
    } catch (_) {
      return false;
    }
  }

  async function askConfirm(message) {
    const en = document.documentElement.lang === 'en';
    try {
      return await T.dialog.confirm(String(message || ''), {
        title: 'AccessH',
        kind: 'warning',
        okLabel: en ? 'OK' : 'Aceptar',
        cancelLabel: en ? 'Cancel' : 'Cancelar',
      });
    } catch (_) {
      return false;
    }
  }

  function setupTitlebarDrag() {
    const tb = document.getElementById('tb');
    if (!tb || !appWindow) return;
    const interactive = 'button, input, select, textarea, a, .tb-sw, [data-no-drag]';
    tb.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || e.target.closest(interactive)) return;
      if (e.detail === 2) appWindow.toggleMaximize().catch(() => {});
      else appWindow.startDragging().catch(() => {});
    });
  }

  async function isWindowVisible() {
    if (!appWindow) return true;
    try {
      const [visible, minimized] = await Promise.all([appWindow.isVisible(), appWindow.isMinimized()]);
      return !!visible && !minimized;
    } catch (_) {
      return true;
    }
  }

  async function isWindowMaximized() {
    if (!appWindow) return false;
    try {
      return !!(await appWindow.isMaximized());
    } catch (_) {
      return false;
    }
  }

  window.AccessHBridge = {
    ipcRenderer,
    askConfirm,
    openExternal,
    openAssets: () => invokeCmd('open_assets_folder', {}),
    openErrorLog: () => invokeCmd('open_error_log', {}),
    getAppVersion: () => invokeCmd('get_app_version', {}),
    isWindowVisible,
    isWindowMaximized,
    get appWindow() { return appWindow; },
  };

  function ready() {
    setupTitlebarDrag();
    // Equivalente a ready-to-show: mostrar la ventana cuando ya se pintó la primera vez.
    requestAnimationFrame(() => requestAnimationFrame(() => invokeCmd('frontend_ready', {}).catch(() => {})));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();
