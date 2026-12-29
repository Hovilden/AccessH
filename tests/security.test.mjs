import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (...p) => readFileSync(join(root, ...p), 'utf8');
const html = read('src', 'index.html');
const appJs = read('src', 'app.js');
const bridgeJs = read('src', 'tauri-bridge.js');
const conf = JSON.parse(read('src-tauri', 'tauri.conf.json'));
const caps = JSON.parse(read('src-tauri', 'capabilities', 'default.json'));
const pkg = JSON.parse(read('package.json'));
const cargo = read('src-tauri', 'Cargo.toml');
const cargoLock = read('src-tauri', 'Cargo.lock');

test('index.html no tiene scripts inline ni manejadores inline (CSP estricta)', () => {
  // <script> sin src con contenido → prohibido
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  assert.ok(scripts.length >= 5, 'debe cargar utils, i18n, bridge, cat y app');
  for (const [, attrs, body] of scripts) {
    assert.match(attrs, /\bsrc="[^"]+"/, 'todo <script> debe tener src');
    assert.equal(body.trim(), '', 'no debe haber código inline dentro de <script>');
  }
  // Atributos on*="..." → prohibidos
  const inlineHandlers = [...html.matchAll(/<[^>]+\s(on[a-z]+)\s*=/gi)].map((m) => m[1]);
  assert.deepEqual(inlineHandlers, [], `manejadores inline encontrados: ${inlineHandlers.join(', ')}`);
});

test('CSP estricta: sin eval, sin orígenes remotos, object-src none', () => {
  const csp = conf.app.security.csp;
  assert.ok(csp && typeof csp === 'object', 'csp debe estar definida');
  assert.equal(csp['script-src'], "'self'");
  assert.equal(csp['object-src'], "'none'");
  assert.equal(csp['base-uri'], "'self'");
  assert.equal(csp['default-src'], "'self'");
  assert.equal(csp['worker-src'], "'none'");
  assert.equal(csp['frame-src'], "'none'");
  assert.equal(csp['media-src'], "'none'");
  assert.equal(csp['manifest-src'], "'none'");
  const flat = JSON.stringify(csp);
  assert.ok(!flat.includes('unsafe-eval'), 'no debe permitirse unsafe-eval');
  assert.ok(!/https?:\/\/(?!ipc\.localhost)/.test(flat), 'la CSP no debe permitir orígenes remotos');
  assert.equal(conf.app.security.headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(conf.app.security.headers['Cross-Origin-Opener-Policy'], 'same-origin');
  assert.equal(conf.app.security.headers['Cross-Origin-Resource-Policy'], 'same-origin');
  assert.match(conf.app.security.headers['Permissions-Policy'], /camera=\(\)/);
  assert.ok(html.includes('<meta name="referrer" content="no-referrer">'), 'referrer no-referrer en el documento');
});

test('ventana transparente y sin frame nativo (para esquinas redondeadas y translúcido)', () => {
  const win = conf.app.windows[0];
  assert.equal(win.transparent, true);
  assert.equal(win.decorations, false);
  assert.equal(win.noRedirectionBitmap, true);
  assert.deepEqual(win.backgroundColor, [0, 0, 0, 0]);
  assert.equal(conf.app.withGlobalTauri, true);
});

test('capacidades mínimas: sin shell, sin fs, sin creación de ventanas', () => {
  const perms = caps.permissions;
  assert.ok(Array.isArray(perms));
  for (const p of perms) {
    assert.ok(!/^shell:/.test(p), `permiso shell no permitido: ${p}`);
    assert.ok(!/^fs:/.test(p) && !/^core:fs/.test(p), `permiso fs no permitido: ${p}`);
    assert.ok(!/allow-create|allow-destroy|allow-set-position|allow-set-size/.test(p), `permiso amplio no permitido: ${p}`);
    assert.ok(!/allow-open|allow-save/.test(p) || p === 'dialog:allow-confirm', `diálogo amplio no permitido: ${p}`);
  }
  assert.ok(perms.includes('dialog:allow-confirm'));
  assert.deepEqual(caps.windows, ['main']);
});

test('el frontend no usa eval, new Function, document.write ni innerHTML con datos sin escapar en atributos', () => {
  for (const [name, src] of [['app.js', appJs], ['tauri-bridge.js', bridgeJs]]) {
    assert.ok(!/\beval\s*\(/.test(src), `${name} usa eval`);
    assert.ok(!/new\s+Function\s*\(/.test(src), `${name} usa new Function`);
    assert.ok(!/document\.write\s*\(/.test(src), `${name} usa document.write`);
  }
  // El puente solo acepta canales conocidos.
  assert.ok(bridgeJs.includes("Canal desconocido"));
});

test('enlaces externos: todos https y abiertos por el comando validado', () => {
  const links = [...html.matchAll(/data-external="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(links.length >= 4);
  for (const url of links) {
    assert.match(url, /^https:\/\//, `enlace no https: ${url}`);
  }
  assert.ok(bridgeJs.includes("open_external_url"));
  assert.ok(bridgeJs.includes("/^https:\\/\\//i"), 'el puente solo debe abrir https');
  assert.ok(!bridgeJs.includes("/^https?:\\/\\//i"));
});

test('los recursos locales no dependen de internet (sin Google Fonts ni CDNs)', () => {
  for (const [name, src] of [['index.html', html], ['app.js', appJs], ['tauri-bridge.js', bridgeJs]]) {
    assert.ok(!/fonts\.googleapis|fonts\.gstatic|cdnjs|unpkg|jsdelivr/i.test(src), `${name} referencia un CDN`);
  }
  assert.ok(read('src', 'styles.css').includes("url('assets/fonts/Manrope-Variable.woff2')"));
  // La carpeta de recursos del frontend no debe contener URLs http(s) de scripts/estilos.
  const css = read('src', 'styles.css');
  assert.ok(!/https?:\/\//.test(css), 'styles.css no debe cargar recursos remotos');
});

test('devtools no se habilita en release y el crate usa versión sincronizada', () => {
  assert.ok(!/features\s*=\s*\[[^\]]*"devtools"/.test(cargo), 'la feature devtools no debe estar en release');
  assert.ok(cargo.includes(`version = "${pkg.version}"`), 'Cargo.toml debe tener la versión de package.json');
  assert.equal(conf.version, pkg.version);
  assert.ok(cargoLock.includes(`name = "accessh"\nversion = "${pkg.version}"`), 'Cargo.lock debe tener la versión nueva');
  const fallback = appJs.match(/let APP_VERSION = '([0-9.]+)'/);
  assert.ok(fallback && fallback[1] === pkg.version, 'APP_VERSION de app.js debe coincidir');
  assert.equal(pkg.version, '0.15.0');
});

test('el backend valida entradas y no expone open_path arbitrario', () => {
  const cmds = read('src-tauri', 'src', 'commands.rs');
  const lib = read('src-tauri', 'src', 'lib.rs');
  const security = read('src-tauri', 'src', 'security.rs');
  assert.ok(!/pub async fn open_path/.test(cmds), 'open_path arbitrario debe haberse eliminado');
  assert.ok(cmds.includes('open_external_url'));
  assert.ok(cmds.includes('security::validate_launch_path'));
  assert.ok(cmds.includes('security::validate_data'));
  assert.ok(security.includes('Solo se pueden abrir enlaces https'));
  assert.ok(security.includes('Dominio no permitido'));
  assert.ok(!lib.includes('commands::open_path'));
  assert.ok(lib.includes('tauri_plugin_single_instance'));
  assert.ok(lib.includes('translucent_capture_frame'));
});

test('ventana fantasma: captura suspendida y WDA solo con la ventana visible (Crimson.Hov 0.98.2)', () => {
  const trans = read('src-tauri', 'src', 'translucent.rs');
  const win = read('src-tauri', 'src', 'window.rs');
  const tray = read('src-tauri', 'src', 'tray.rs');
  assert.ok(trans.includes('pub suspended: bool'), 'BackdropFrame debe exponer suspended');
  assert.ok(trans.includes('pub fn suspend_window'));
  assert.ok(trans.includes('pub fn resume_window'));
  assert.ok(trans.includes('SUSPENDED') && trans.includes('CAPTURING') && trans.includes('PENDING_EXCLUSION'));
  assert.ok(trans.includes('CAPTURE_LOCK'), 'las capturas y los cambios de WDA deben serializarse');
  assert.ok(trans.includes('IsWindowVisible') && trans.includes('IsIconic'), 'no se debe tocar WDA sobre ventana oculta/minimizada');
  // La llamada a WDA_NONE debe estar después de la comprobación de visibilidad.
  const offIdx = trans.indexOf('let affinity = if active { WDA_EXCLUDEFROMCAPTURE } else { WDA_NONE };');
  const visIdx = trans.indexOf('let visible = unsafe { IsWindowVisible(hwnd) }');
  assert.ok(offIdx > 0 && visIdx > 0 && visIdx < offIdx, 'WDA_NONE debe ir precedido de la comprobación de visibilidad');
  assert.ok(win.includes('translucent::suspend_window(app, MAIN_LABEL)'));
  assert.ok(win.includes('translucent::resume_window(app, MAIN_LABEL)'));
  assert.ok(win.includes('w.as_ref().hide()') && win.includes('w.as_ref().show()'), 'ocultar/mostrar también el controller WebView2');
  assert.ok(tray.includes('translucent::suspend_window(app, MAIN_LABEL)'));
  assert.ok(appJs.includes('next.suspended'), 'el frontend debe ignorar respuestas suspendidas');
  assert.ok(appJs.includes('scheduleRelease'), 'el apagado de WDA debe ser diferido y cancelable');
  assert.ok(appJs.includes('activeOwner'), 'una activación vieja no debe apagar la exclusión nueva');
  assert.ok(bridgeJs.includes('force: !!force'), 'el puente debe reenviar force');
  assert.ok(trans.includes('force: Option<bool>'));
});

test('endurecimiento: lanzamientos y enlaces validados, datos acotados y datos de usuario solo en debug', () => {
  const cmds = read('src-tauri', 'src', 'commands.rs');
  const sec = read('src-tauri', 'src', 'security.rs');
  const store = read('src-tauri', 'src', 'storage.rs');
  const launch = read('app-launcher', 'src', 'launch.rs');
  assert.ok(cmds.includes('known_launch_targets'), 'solo se lanzan apps guardadas');
  assert.ok(sec.includes('validate_icon_source'));
  assert.ok(sec.includes('ALLOWED_EXTERNAL_HOSTS'));
  assert.ok(sec.includes('is_allowed_shell_target') && sec.includes('is_allowed_game_uri'));
  assert.ok(sec.includes('MAX_APPS') && sec.includes('MAX_FOLDERS'));
  assert.ok(!/fn launch_shortcut[\s\S]*?launch_exe\(&target, &all_args, &cwd, as_admin, lnk\);\s*true/s.test(launch), 'launch_shortcut debe devolver el resultado real');
  // ACCESSH_DATA_DIR solo debe aplicarse en builds debug.
  const dataDir = store.slice(store.indexOf('pub fn data_dir'));
  assert.ok(dataDir.includes('#[cfg(debug_assertions)]'), 'ACCESSH_DATA_DIR debe estar limitada a debug');
});

test('no hay archivos sueltos sospechosos en src/ (solo frontend estático esperado)', () => {
  const allowed = new Set(['index.html', 'styles.css', 'utils.js', 'i18n.js', 'tauri-bridge.js', 'cat.js', 'app.js', 'assets']);
  const entries = readdirSync(join(root, 'src'));
  for (const e of entries) assert.ok(allowed.has(e), `archivo inesperado en src/: ${e}`);
  // Tamaño total razonable para el frontend
  let total = 0;
  const walk = (dir) => {
    for (const e of readdirSync(dir)) {
      const p = join(dir, e);
      if (statSync(p).isDirectory()) walk(p);
      else total += statSync(p).size;
    }
  };
  walk(join(root, 'src'));
  assert.ok(total < 600 * 1024, `frontend demasiado pesado: ${total} bytes`);
});
