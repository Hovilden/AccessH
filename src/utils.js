// ─────────────────────────────────────────────────────────────────────────────
// AccessH · utilidades puras (colores, números y texto).
//
// Se carga como script clásico (expone window.AccessHUtils) y también se puede
// importar desde Node para las pruebas (module.exports). No toca el DOM ni Tauri.
// ─────────────────────────────────────────────────────────────────────────────
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AccessHUtils = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_ACCENT = '#840000';
  const DEFAULT_BG = '#0d0d0d';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isValidHex(v) {
    return typeof v === 'string' && /^#([0-9a-f]{6}|[0-9a-f]{3})$/i.test(v.trim());
  }

  /** Devuelve "#rrggbb" (expandido) o null si no es un color hexadecimal válido. */
  function normalizeHex(v) {
    if (typeof v !== 'string') return null;
    let h = v.trim();
    if (!h.startsWith('#')) h = '#' + h;
    if (!isValidHex(h)) return null;
    h = h.slice(1).toLowerCase();
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    return '#' + h;
  }

  function hexToRgb(hex) {
    const n = normalizeHex(hex || '');
    if (!n) return [132, 0, 0];
    const v = parseInt(n.slice(1), 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }

  function rgbToHex(r, g, b) {
    const c = (x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0');
    return '#' + c(r) + c(g) + c(b);
  }

  /** Color con alfa: acepta #rgb, #rrggbb, rgb(...), rgba(...) y "transparent". */
  function rga(color, alpha) {
    const a = Number.isFinite(alpha) ? alpha : 1;
    if (!color || color === 'transparent') return 'rgba(0,0,0,0)';
    const s = String(color).trim();
    const m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*[\d.]+)?\s*\)$/i);
    if (m) return `rgba(${m[1]},${m[2]},${m[3]},${a})`;
    const n = normalizeHex(s);
    if (!n) return `rgba(0,0,0,${a})`;
    const [r, g, b] = hexToRgb(n);
    return `rgba(${r},${g},${b},${a})`;
  }

  /** Oscurece cada canal en `amount` (24 por defecto, como el --ach original). */
  function drk(hex, amount) {
    const n = normalizeHex(hex) || DEFAULT_ACCENT;
    const d = Number.isFinite(amount) ? amount : 24;
    const [r, g, b] = hexToRgb(n);
    return rgbToHex(r - d, g - d, b - d);
  }

  /** Mezcla cada canal hacia blanco en `amount` (0..1). */
  function lighten(hex, amount) {
    const [r, g, b] = hexToRgb(hex);
    const t = Math.max(0, Math.min(1, Number(amount) || 0));
    return rgbToHex(r + (255 - r) * t, g + (255 - g) * t, b + (255 - b) * t);
  }

  /** Mezcla lineal entre dos colores hex (t = 0 → a, t = 1 → b). */
  function mix(a, b, t) {
    const [r1, g1, b1] = hexToRgb(a);
    const [r2, g2, b2] = hexToRgb(b);
    const k = Math.max(0, Math.min(1, Number(t) || 0));
    return rgbToHex(r1 + (r2 - r1) * k, g1 + (g2 - g1) * k, b1 + (b2 - b1) * k);
  }

  /** Luminancia relativa WCAG. */
  function relativeLuminance(hex) {
    const [r, g, b] = hexToRgb(hex).map((value) => {
      const c = value / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  /** Color de texto legible encima de un relleno del color indicado. */
  function onAccent(hex) {
    return relativeLuminance(hex) > 0.2 ? '#141418' : '#ffffff';
  }

  function hexToHsl(hex) {
    const [r255, g255, b255] = hexToRgb(hex);
    const r = r255 / 255, g = g255 / 255, b = b255 / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const delta = max - min;
    let h = 0;
    if (delta !== 0) {
      if (max === r) h = ((g - b) / delta) % 6;
      else if (max === g) h = (b - r) / delta + 2;
      else h = (r - g) / delta + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    const l = (max + min) / 2;
    const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
    return { h, s, l };
  }

  function hslToHex(h, s, l) {
    const hue = ((h % 360) + 360) % 360;
    const sat = Math.max(0, Math.min(1, s));
    const light = Math.max(0, Math.min(1, l));
    const c = (1 - Math.abs(2 * light - 1)) * sat;
    const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
    const m = light - c / 2;
    let r = 0, g = 0, b = 0;
    if (hue < 60) [r, g, b] = [c, x, 0];
    else if (hue < 120) [r, g, b] = [x, c, 0];
    else if (hue < 180) [r, g, b] = [0, c, x];
    else if (hue < 240) [r, g, b] = [0, x, c];
    else if (hue < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    const toHex = (value) => Math.round((value + m) * 255).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  /** Ajusta el brillo de una superficie: mezcla con blanco (>100) o negro (<100),
   *  limitado a 18% para no perder el contraste del texto. */
  function adjustSurfaceBrightness(hex, brightness) {
    const n = normalizeHex(hex);
    if (!n || brightness === 100 || !Number.isFinite(brightness)) return n || hex;
    const amount = Math.min(0.18, (Math.abs(brightness - 100) / 100) * 0.45);
    const target = brightness > 100 ? 255 : 0;
    const [r, g, b] = hexToRgb(n);
    const mixCh = (c) => Math.round(c + (target - c) * amount);
    return rgbToHex(mixCh(r), mixCh(g), mixCh(b));
  }

  /** Superficie derivada de un fondo personalizado (bg2/bg3/bg4). */
  function deriveSurface(baseHex, step) {
    const base = normalizeHex(baseHex) || DEFAULT_BG;
    const light = relativeLuminance(base) > 0.45;
    return mix(base, light ? '#000000' : '#ffffff', step);
  }

  function clampNumber(value, min, max, fallback) {
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function clampInt(value, min, max, fallback) {
    return Math.round(clampNumber(value, min, max, fallback));
  }

  /** Solo acepta data URLs de imagen (para atributos src). */
  function isImageDataUrl(url) {
    return typeof url === 'string' && /^data:image\/[a-z0-9.+-]+[;,]/i.test(url);
  }

  function formatVersion(v) {
    const parts = String(v || '').split('.');
    if (parts.length === 3 && parts[2] === '0') return `${parts[0]}.${parts[1]}`;
    return String(v || '');
  }

  function parseHexInput(text) {
    if (typeof text !== 'string') return null;
    return normalizeHex(text.trim());
  }

  /** Normaliza un atajo del frontend (Ctrl+Alt+K, Alt+ , Super+Up…) a la forma del plugin. */
  function normalizeHotkeyText(hk) {
    const s = String(hk || '').trimEnd();
    // El frontend genera "Alt+ " al pulsar la barra espaciadora (el espacio se pierde al recortar).
    const spaceKey = s.endsWith('+') && s.length > 1 && !s.endsWith('++');
    const body = spaceKey ? s.slice(0, -1).trim() : s;
    const parts = body.split('+').map((p) => p.trim()).filter(Boolean).map((p) => {
      const l = p.toLowerCase();
      if (['meta', 'win', 'windows', 'cmd', 'command'].includes(l)) return 'Super';
      if (['commandorcontrol', 'cmdorctrl'].includes(l)) return 'CommandOrControl';
      if (l === 'up') return 'ArrowUp';
      if (l === 'down') return 'ArrowDown';
      if (l === 'left') return 'ArrowLeft';
      if (l === 'right') return 'ArrowRight';
      if (l === 'esc') return 'Escape';
      if (l === 'return') return 'Enter';
      return p;
    });
    if (spaceKey) parts.push('Space');
    return parts.join('+');
  }

  return {
    DEFAULT_ACCENT, DEFAULT_BG,
    esc, isValidHex, normalizeHex, hexToRgb, rgbToHex, rga, drk, lighten, mix,
    relativeLuminance, onAccent, hexToHsl, hslToHex, adjustSurfaceBrightness,
    deriveSurface, clampNumber, clampInt, isImageDataUrl, formatVersion,
    parseHexInput, normalizeHotkeyText,
  };
});
