import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const U = require('../src/utils.js');

test('normalizeHex expande colores cortos y rechaza valores inválidos', () => {
  assert.equal(U.normalizeHex('#abc'), '#aabbcc');
  assert.equal(U.normalizeHex('840000'), '#840000');
  assert.equal(U.normalizeHex('  #AABBCC '), '#aabbcc');
  assert.equal(U.normalizeHex('#12345'), null);
  assert.equal(U.normalizeHex('red'), null);
  assert.equal(U.normalizeHex(null), null);
  assert.equal(U.parseHexInput(' #FF4F9D '), '#ff4f9d');
  assert.equal(U.parseHexInput('zzz'), null);
});

test('esc escapa también comillas (atributos HTML seguros)', () => {
  assert.equal(U.esc('a"b\'c<d>e&f'), 'a&quot;b&#39;c&lt;d&gt;e&amp;f');
  assert.equal(U.esc(null), '');
});

test('rga, drk y lighten convierten colores correctamente', () => {
  assert.equal(U.rga('#840000', 0.3), 'rgba(132,0,0,0.3)');
  assert.equal(U.rga('rgb(10, 20, 30)', 0.5), 'rgba(10,20,30,0.5)');
  assert.equal(U.rga('transparent', 0.4), 'rgba(0,0,0,0)');
  assert.equal(U.rga('no-es-color', 0.2), 'rgba(0,0,0,0.2)');
  assert.equal(U.drk('#840000'), '#6c0000');
  assert.equal(U.drk('#ffffff', 300), '#000000');
  assert.equal(U.lighten('#000000', 0.5), '#808080');
});

test('HSL y conversión de acento conservan el tono', () => {
  const hsl = U.hexToHsl('#ff0000');
  assert.ok(Math.abs(hsl.h - 0) < 0.01);
  assert.ok(Math.abs(hsl.s - 1) < 0.01);
  assert.equal(U.hslToHex(0, 1, 0.5), '#ff0000');
  assert.equal(U.hslToHex(120, 1, 0.5), '#00ff00');
  assert.equal(U.hslToHex(240, 1, 0.5), '#0000ff');
  const round = U.hslToHex(U.hexToHsl('#840000').h, U.hexToHsl('#840000').s, U.hexToHsl('#840000').l);
  assert.equal(round, '#840000');
});

test('contraste: texto legible sobre acentos claros y oscuros', () => {
  // Colores claros (amarillo, verde, azul claro, rosa claro) → texto oscuro.
  assert.equal(U.onAccent('#f5b301'), '#141418');
  assert.equal(U.onAccent('#43b581'), '#141418');
  assert.equal(U.onAccent('#62a0f8'), '#141418');
  assert.equal(U.onAccent('#ff85b8'), '#141418');
  // Colores oscuros → texto blanco.
  assert.equal(U.onAccent('#840000'), '#ffffff');
  assert.equal(U.onAccent('#1e3a8a'), '#ffffff');
  assert.equal(U.onAccent('#202020'), '#ffffff');
  assert.ok(U.relativeLuminance('#ffffff') > U.relativeLuminance('#000000'));
});

test('brillo de superficie y superficies derivadas', () => {
  assert.equal(U.adjustSurfaceBrightness('#808080', 100), '#808080');
  const lighter = U.adjustSurfaceBrightness('#808080', 140);
  const darker = U.adjustSurfaceBrightness('#808080', 60);
  assert.notEqual(lighter, '#808080');
  assert.notEqual(darker, '#808080');
  assert.ok(U.relativeLuminance(lighter) > U.relativeLuminance('#808080'));
  assert.ok(U.relativeLuminance(darker) < U.relativeLuminance('#808080'));
  // El brillo no debe lavar el fondo por completo (tope 18%).
  assert.equal(U.adjustSurfaceBrightness('#000000', 140), '#2e2e2e');
  assert.equal(U.deriveSurface('#0d0d0d', 0), '#0d0d0d');
  assert.ok(U.relativeLuminance(U.deriveSurface('#0d0d0d', 0.07)) > U.relativeLuminance('#0d0d0d'));
});

test('clamps y utilidades varias', () => {
  assert.equal(U.clampNumber('abc', 0, 10, 5), 5);
  assert.equal(U.clampNumber(20, 0, 10, 5), 10);
  assert.equal(U.clampInt(NaN, 40, 96, 64), 64);
  assert.equal(U.clampInt(64.6, 40, 96, 64), 65);
  assert.equal(U.formatVersion('0.14.0'), '0.14');
  assert.equal(U.formatVersion('0.14.1'), '0.14.1');
  assert.equal(U.isImageDataUrl('data:image/png;base64,AAAA'), true);
  assert.equal(U.isImageDataUrl('data:text/html;base64,AAAA'), false);
  assert.equal(U.isImageDataUrl('https://example.com/a.png'), false);
  assert.equal(U.isImageDataUrl(null), false);
});

test('normalizeHotkeyText reproduce la normalización de Rust', () => {
  assert.equal(U.normalizeHotkeyText('Alt+Space'), 'Alt+Space');
  assert.equal(U.normalizeHotkeyText('Alt+ '), 'Alt+Space');
  assert.equal(U.normalizeHotkeyText('Ctrl+Shift+K'), 'Ctrl+Shift+K');
  assert.equal(U.normalizeHotkeyText('Super+Up'), 'Super+ArrowUp');
  assert.equal(U.normalizeHotkeyText('Win+Down'), 'Super+ArrowDown');
  assert.equal(U.normalizeHotkeyText('Ctrl+Alt+Escape'), 'Ctrl+Alt+Escape');
});
