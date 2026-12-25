import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const { I18N } = require('../src/i18n.js');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'src', 'index.html'), 'utf8');
const appJs = readFileSync(join(root, 'src', 'app.js'), 'utf8');
const bridgeJs = readFileSync(join(root, 'src', 'tauri-bridge.js'), 'utf8');

const es = Object.keys(I18N.es);
const en = Object.keys(I18N.en);

test('es y en tienen exactamente las mismas claves', () => {
  assert.deepEqual([...es].sort(), [...en].sort());
});

test('no hay claves vacías ni texto con mojibake', () => {
  for (const lang of ['es', 'en']) {
    for (const [key, value] of Object.entries(I18N[lang])) {
      assert.ok(typeof value === 'string' && value.trim().length > 0, `${lang}.${key} vacío`);
      assert.ok(!/Ã|Â|â€/.test(value), `posible mojibake en ${lang}.${key}`);
    }
  }
});

test('todas las claves data-i18n* de index.html existen en ambos idiomas', () => {
  const attrs = ['data-i18n', 'data-i18n-ph', 'data-i18n-title', 'data-i18n-aria'];
  for (const attr of attrs) {
    const re = new RegExp(`${attr}="([^"]+)"`, 'g');
    let m;
    while ((m = re.exec(html))) {
      const key = m[1];
      assert.ok(key in I18N.es, `falta es.${key} (${attr})`);
      assert.ok(key in I18N.en, `falta en.${key} (${attr})`);
    }
  }
});

test('todas las llamadas t(\'clave\') de app.js existen en ambos idiomas', () => {
  const re = /\bt\('([A-Za-z0-9_]+)'\)/g;
  let m, count = 0;
  while ((m = re.exec(appJs))) {
    count++;
    const key = m[1];
    assert.ok(key in I18N.es, `falta es.${key} en app.js`);
    assert.ok(key in I18N.en, `falta en.${key} en app.js`);
  }
  assert.ok(count > 50, 'se esperaban muchas llamadas t() en app.js');
});

test('las claves dinámicas (perfil, términos, noticias) existen', () => {
  const profiles = ['original', 'midnight', 'amethyst', 'rosewood', 'ember', 'forest', 'abyss', 'amber', 'creeper'];
  for (const p of profiles) {
    assert.ok(`profileDesc_${p}` in I18N.es, `falta profileDesc_${p}`);
    assert.ok(`profileDesc_${p}` in I18N.en, `falta profileDesc_${p} en en`);
  }
  for (let n = 1; n <= 6; n++) {
    assert.ok(`term${n}Title` in I18N.es && `term${n}Body` in I18N.es);
    assert.ok(`term${n}Title` in I18N.en && `term${n}Body` in I18N.en);
  }
  for (let n = 1; n <= 5; n++) {
    assert.ok(`disc${n}Title` in I18N.es && `disc${n}Body` in I18N.es);
    assert.ok(`disc${n}Title` in I18N.en && `disc${n}Body` in I18N.en);
  }
  for (let n = 1; n <= 10; n++) {
    assert.ok(`news${n}` in I18N.es && `news${n}` in I18N.en);
  }
});

test('translate cae a español y luego a la clave', () => {
  const { translate } = require('../src/i18n.js');
  assert.equal(translate('en', 'settings'), 'Settings');
  assert.equal(translate('es', 'settings'), 'Configuración');
  assert.equal(translate('xx', 'settings'), 'Configuración');
  assert.equal(translate('es', 'clave_inexistente_123'), 'clave_inexistente_123');
});

test('el puente declara todos los canales usados por app.js', () => {
  const used = new Set();
  for (const m of appJs.matchAll(/\binv\('([a-z0-9-]+)'/g)) used.add(m[1]);
  for (const m of bridgeJs.matchAll(/'([a-z0-9-]+)':\s*\[/g)) used.add('__declared__' + m[1]);
  const declared = new Set([...used].filter((x) => x.startsWith('__declared__')).map((x) => x.replace('__declared__', '')));
  for (const ch of used) {
    if (ch.startsWith('__declared__')) continue;
    assert.ok(declared.has(ch), `canal invocado sin declarar en el puente: ${ch}`);
  }
});
