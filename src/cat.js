// ─────────────────────────────────────────────────────────────────────────────
// AccessH · Gatito animado de donación (mismo gato que Crimson.Hov 0.97.1).
//
// Basado en `gatito-animado-mejorado.html` (SVG + datos de animación) y en la
// lógica de AdCat.tsx de Crimson.Hov: aparece cada tanto en una esquina al
// azar (izquierda/derecha), saluda con un globo, se vuelve translúcido al
// pasar el mouse, tiene una cajita con menú de donación (Ko-fi / PayPal) y se
// pausa por completo cuando la ventana está oculta/minimizada o cuando el
// ajuste "Ocultar publicidad" está activo.
//
// Script clásico (expone window.AccessHCat). No usa React ni scripts inline.
// ─────────────────────────────────────────────────────────────────────────────
(function (root) {
  'use strict';

  const CAT_SVG = "<svg id=\"scene\" viewBox=\"0 0 520 320\" xmlns=\"http://www.w3.org/2000/svg\" preserveAspectRatio=\"xMaxYMax meet\"><clipPath id=\"sceneclip\"><rect width=\"520\" height=\"320\"/></clipPath><g id=\"clipg\" clip-path=\"url(#sceneclip)\"><defs><radialGradient id=\"blush\" cx=\"50%\" cy=\"50%\" r=\"50%\"><stop offset=\"0\" stop-color=\"#d0707f\" stop-opacity=\"0.75\"/><stop offset=\"0.55\" stop-color=\"#c0687a\" stop-opacity=\"0.55\"/><stop offset=\"1\" stop-color=\"#c0687a\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"fur\" cx=\"50%\" cy=\"32%\" r=\"70%\"><stop offset=\"0\" stop-color=\"#453e55\"/><stop offset=\"1\" stop-color=\"#302b3c\"/></radialGradient><radialGradient id=\"belly\" cx=\"50%\" cy=\"40%\" r=\"60%\"><stop offset=\"0\" stop-color=\"#746781\"/><stop offset=\"1\" stop-color=\"#5b5069\"/></radialGradient><clipPath id=\"mouth-clip\"><path id=\"jaw-clip\" d=\"\"/></clipPath></defs><g id=\"cat-root\" transform=\"translate(240 35)\"><g class=\"cat-motion\" transform=\"translate(278 534) rotate(4) scale(0.94 1.06) translate(-214 -330)\" opacity=\"1\"><g id=\"tail\" fill=\"none\" stroke-linecap=\"round\" transform=\"translate(270 298.8101586733802) rotate(8.84162869206783) scale(1 1) translate(-270 -300)\" opacity=\"1\"><path d=\"M270 300 C304 312 322 292 314 272 C308 257 312 246 320 240\" stroke=\"#554d68\" stroke-width=\"19\"/><path d=\"M270 300 C304 312 322 292 314 272 C308 257 312 246 320 240\" stroke=\"#373145\" stroke-width=\"16.5\"/><path d=\"M312.5 250 C314 246 317 243 320 240\" stroke=\"#cbbfd3\" stroke-width=\"16.5\"/></g><g id=\"ears\" transform=\"translate(214 320) rotate(0) scale(1 1) translate(-214 -320)\" opacity=\"1\"><g class=\"ears-inner\"><g class=\"ear ear-left\" transform=\"translate(174 180) rotate(0) scale(1 1) translate(-174 -180)\" opacity=\"1\"><path d=\"M150 186 C144 164 149 142 161 128 C173 142 186 156 198 170 L192 205 L156 212 L150 186 Z\" fill=\"#373145\" stroke=\"#554d68\" stroke-width=\"1\" stroke-linejoin=\"round\"/><path d=\"M158 181 C157 161 159 145 164 134 C172 146 181 156 189 166 L184 196 L162 201 L158 181 Z\" fill=\"#b97284\" stroke=\"#dc98a8\" stroke-width=\"0.8\" stroke-opacity=\"0.55\" stroke-linejoin=\"round\"/></g><g class=\"ear ear-right\" transform=\"translate(254 180) rotate(0) scale(1 1) translate(-254 -180)\" opacity=\"1\"><path d=\"M278 186 C284 164 279 142 267 128 C255 142 242 156 230 170 L236 205 L272 212 L278 186 Z\" fill=\"#373145\" stroke=\"#554d68\" stroke-width=\"1\" stroke-linejoin=\"round\"/><path d=\"M270 181 C271 161 269 145 264 134 C256 146 247 156 239 166 L244 196 L266 201 L270 181 Z\" fill=\"#b97284\" stroke=\"#dc98a8\" stroke-width=\"0.8\" stroke-opacity=\"0.55\" stroke-linejoin=\"round\"/></g></g></g><g id=\"torso\" transform=\"translate(214 320) rotate(0) scale(1 1) translate(-214 -320)\" opacity=\"1\"><path d=\"M204 156 C204 145 208 139 213 136 C213 142 215 145 218 146 C220 141 224 139 229 139 C226 144 225 150 226 156 Z\" fill=\"#3f394e\" stroke=\"#554d68\" stroke-width=\"1\" stroke-linejoin=\"round\"/><circle cx=\"214\" cy=\"236\" r=\"84\" fill=\"url(#fur)\" stroke=\"#554d68\" stroke-width=\"1\"/><ellipse cx=\"214\" cy=\"281\" rx=\"47\" ry=\"35\" fill=\"url(#belly)\"/></g><g id=\"legs\" transform=\"translate(214 312) rotate(0) scale(1 1) translate(-214 -312)\" opacity=\"1\"><g transform=\"rotate(14 170 312)\"><ellipse cx=\"170\" cy=\"312\" rx=\"25\" ry=\"22\" fill=\"#373145\" stroke=\"#5d5471\" stroke-width=\"1.2\"/><g fill=\"#e39aa8\"><ellipse cx=\"170\" cy=\"319\" rx=\"10\" ry=\"8\"/><circle cx=\"158\" cy=\"307\" r=\"3.8\"/><circle cx=\"166\" cy=\"300.5\" r=\"3.8\"/><circle cx=\"175\" cy=\"300.5\" r=\"3.8\"/><circle cx=\"183\" cy=\"307\" r=\"3.8\"/></g></g><g transform=\"rotate(-14 258 312)\"><ellipse cx=\"258\" cy=\"312\" rx=\"25\" ry=\"22\" fill=\"#373145\" stroke=\"#5d5471\" stroke-width=\"1.2\"/><g fill=\"#e39aa8\"><ellipse cx=\"258\" cy=\"319\" rx=\"10\" ry=\"8\"/><circle cx=\"246\" cy=\"307\" r=\"3.8\"/><circle cx=\"254\" cy=\"300.5\" r=\"3.8\"/><circle cx=\"263\" cy=\"300.5\" r=\"3.8\"/><circle cx=\"271\" cy=\"307\" r=\"3.8\"/></g></g></g><g id=\"upper\" transform=\"translate(214 320) rotate(0) scale(1 1) translate(-214 -320)\" opacity=\"1\"><ellipse cx=\"162\" cy=\"230\" rx=\"29\" ry=\"29\" fill=\"url(#blush)\"/><ellipse cx=\"267\" cy=\"230\" rx=\"29\" ry=\"29\" fill=\"url(#blush)\"/><g id=\"eyes\" transform=\"translate(214 206) rotate(0) scale(1 1) translate(-214 -206)\" opacity=\"1\"><g id=\"eye-l\" transform=\"translate(173 206) rotate(0) scale(1 1) translate(-173 -206)\" opacity=\"1\"><g class=\"eye-open\" transform=\"translate(214 206) rotate(0) scale(1 1) translate(-214 -206)\" opacity=\"1\"><rect x=\"161\" y=\"201\" width=\"24\" height=\"10\" rx=\"5\" fill=\"#c23c42\"/><circle cx=\"167\" cy=\"204\" r=\"1.9\" fill=\"#fff\" opacity=\"0.85\"/></g><path class=\"eye-happy\" d=\"M163 210 Q173 197 183 210\" fill=\"none\" stroke=\"#c23c42\" stroke-width=\"6\" stroke-linecap=\"round\" opacity=\"0\" transform=\"translate(214 206) rotate(0) scale(1 1) translate(-214 -206)\"/></g><g id=\"eye-r\" transform=\"translate(255 206) rotate(0) scale(1 1) translate(-255 -206)\" opacity=\"1\"><g class=\"eye-open\" transform=\"translate(214 206) rotate(0) scale(1 1) translate(-214 -206)\" opacity=\"1\"><rect x=\"243\" y=\"201\" width=\"24\" height=\"10\" rx=\"5\" fill=\"#c23c42\"/><circle cx=\"249\" cy=\"204\" r=\"1.9\" fill=\"#fff\" opacity=\"0.85\"/></g><path class=\"eye-happy\" d=\"M245 210 Q255 197 265 210\" fill=\"none\" stroke=\"#c23c42\" stroke-width=\"6\" stroke-linecap=\"round\" opacity=\"0\" transform=\"translate(214 206) rotate(0) scale(1 1) translate(-214 -206)\"/></g></g><g id=\"mouth\" transform=\"translate(214 204) rotate(0) scale(1 1) translate(-214 -204)\" opacity=\"1\"><path d=\"M210 188.5 Q214 186.5 218 188.5 Q217 193 214 194 Q211 193 210 188.5 Z\" fill=\"#e39aa8\"/><path id=\"jaw\" d=\"\" fill=\"#241f2e\" stroke=\"#f2f2f5\" stroke-width=\"3.8\" stroke-linejoin=\"round\" opacity=\"0\"/><g clip-path=\"url(#mouth-clip)\"><ellipse id=\"tongue\" cx=\"214\" cy=\"216\" rx=\"6.5\" ry=\"4\" fill=\"#e39aa8\" opacity=\"0\"/></g><path d=\"M193 200 C197 206 203 207 207 202 C211 197 217 197 221 202 C225 207 231 206 235 200\" fill=\"none\" stroke=\"#f2f2f5\" stroke-width=\"4.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></g><g class=\"whiskers whiskers-left\" fill=\"none\" stroke=\"#e8e8ed\" stroke-width=\"1.8\" stroke-linecap=\"round\" opacity=\"1\" transform=\"translate(152 226) rotate(0) scale(1 1) translate(-152 -226)\"><path d=\"M152 215 C137 210 120 205 105 200\"/><path d=\"M149 226 C134 226 115 225 101 223\"/><path d=\"M152 237 C138 241 121 245 108 250\"/></g><g class=\"whiskers whiskers-right\" fill=\"none\" stroke=\"#e8e8ed\" stroke-width=\"1.8\" stroke-linecap=\"round\" opacity=\"1\" transform=\"translate(276 226) rotate(0) scale(1 1) translate(-276 -226)\"><path d=\"M276 215 C291 210 308 205 323 200\"/><path d=\"M279 226 C294 226 313 225 327 223\"/><path d=\"M276 237 C290 241 307 245 320 250\"/></g><g class=\"paw paw-left\" transform=\"translate(174 276) rotate(0) scale(1 1) translate(-174 -276)\" opacity=\"1\"><g transform=\"rotate(-24 174 265)\"><ellipse cx=\"174\" cy=\"265\" rx=\"16\" ry=\"20\" fill=\"#423b51\" stroke=\"#665c7b\" stroke-width=\"1.2\"/><path d=\"M168 278 v5 M179 278 v5\" stroke=\"#8d81a0\" stroke-width=\"1.6\" stroke-linecap=\"round\"/></g></g><g class=\"paw paw-right\" transform=\"translate(254 276) rotate(0) scale(1 1) translate(-254 -276)\" opacity=\"1\"><g transform=\"rotate(24 254 265)\"><ellipse cx=\"254\" cy=\"265\" rx=\"16\" ry=\"20\" fill=\"#423b51\" stroke=\"#665c7b\" stroke-width=\"1.2\"/><path d=\"M248 278 v5 M259 278 v5\" stroke=\"#8d81a0\" stroke-width=\"1.6\" stroke-linecap=\"round\"/></g></g></g></g></g><g id=\"bubble\" transform=\"translate(339 240) rotate(0) scale(0.25 0.25) translate(-339 -240)\" opacity=\"0\"><rect id=\"brect\" x=\"93.186279296875\" y=\"218\" width=\"232.813720703125\" height=\"44\" rx=\"14\" fill=\"#fbf3f6\"/><path d=\"M325 231 L339 240 L325 249 Z\" fill=\"#fbf3f6\"/><text id=\"btext\" x=\"107.186279296875\" y=\"241\" fill=\"#2f2a3b\" font-family=\"ui-sans-serif,system-ui,Segoe UI,sans-serif\" font-weight=\"600\" font-size=\"15\" dominant-baseline=\"middle\">¡Hola! 💜</text></g></g></svg>";
  const CAT_LAYERS = [{"id":"body","sel":".cat-motion","p":[214,330]},{"id":"tail","sel":"#tail","p":[272,300]},{"id":"ears","sel":"#ears","p":[214,320]},{"id":"earL","sel":".ear-left","p":[174,180]},{"id":"earR","sel":".ear-right","p":[254,180]},{"id":"torso","sel":"#torso","p":[214,320]},{"id":"legs","sel":"#legs","p":[214,312]},{"id":"upper","sel":"#upper","p":[214,320]},{"id":"pawL","sel":".paw-left","p":[174,262]},{"id":"pawR","sel":".paw-right","p":[254,262]},{"id":"eyes","sel":"#eyes","p":[214,206]},{"id":"eyeL","sel":"#eye-l","p":[173,206]},{"id":"eyeR","sel":"#eye-r","p":[255,206]},{"id":"open","sel":".eye-open","p":[214,206]},{"id":"happy","sel":".eye-happy","p":[214,206],"def":{"o":0}},{"id":"mouth","sel":"#mouth","p":[214,204]},{"id":"whL","sel":".whiskers-left","p":[152,226]},{"id":"whR","sel":".whiskers-right","p":[276,226]},{"id":"bubble","sel":"#bubble","p":[339,240]}];
  const CAT_PIVOTS = {"pawL":[174,276],"pawR":[254,276],"tail":[270,300]};
  const CAT_KEYS = {"upper":[{"t":1.55,"v":{"y":0,"r":0},"e":"suave"},{"t":2.15,"v":{"y":-1.6,"r":-1.1},"e":"suave"},{"t":2.9,"v":{"y":-1.1,"r":0.8},"e":"suave"},{"t":3.65,"v":{"y":-1.8,"r":-1},"e":"suave"},{"t":4.45,"v":{"y":-0.8,"r":0.7},"e":"suave"},{"t":5.4,"v":{"y":0,"r":0},"e":"suave"}],"body":[{"t":0,"v":{"x":64,"y":204,"r":4,"sx":0.94,"sy":1.06},"e":"salida"},{"t":0.72,"v":{"x":-3,"y":-7,"r":-7,"sx":1.04,"sy":0.96},"e":"rebote"},{"t":1.15,"v":{"x":0,"y":0,"r":-3,"sx":1,"sy":1},"e":"suave"},{"t":2.1,"v":{"y":2,"r":-2,"sx":1.008,"sy":0.992},"e":"suave"},{"t":3.1,"v":{"y":-1,"r":-3,"sx":0.995,"sy":1.005},"e":"suave"},{"t":4.2,"v":{"y":2,"r":-2,"sx":1.008,"sy":0.992},"e":"suave"},{"t":5.3,"v":{"y":-1,"r":-3,"sx":0.995,"sy":1.005},"e":"suave"},{"t":6.5,"v":{"y":1,"r":-2,"sx":1.005,"sy":0.995},"e":"suave"},{"t":7.4,"v":{"y":0,"r":-3,"sx":1,"sy":1},"e":"suave"},{"t":8.35,"v":{"x":-3,"y":-6,"r":-6,"sx":1.03,"sy":0.97},"e":"rebote"},{"t":9.2,"v":{"x":64,"y":204,"r":4,"sx":0.94,"sy":1.06},"e":"suave"}],"tail":[{"t":0,"v":{"r":-7,"y":0},"e":"suave"},{"t":0.8,"v":{"r":7,"y":-2},"e":"suave"},{"t":1.6,"v":{"r":13,"y":0},"e":"suave"},{"t":2.4,"v":{"r":4,"y":2},"e":"suave"},{"t":3.2,"v":{"r":-11,"y":1},"e":"suave"},{"t":4,"v":{"r":-13,"y":-1},"e":"suave"},{"t":4.8,"v":{"r":-3,"y":-2},"e":"suave"},{"t":5.6,"v":{"r":10,"y":0},"e":"suave"},{"t":6.4,"v":{"r":13,"y":2},"e":"suave"},{"t":7.2,"v":{"r":3,"y":1},"e":"suave"},{"t":8,"v":{"r":-9,"y":-1},"e":"suave"},{"t":9.2,"v":{"r":-7,"y":0},"e":"suave"}],"pawL":[{"t":0,"v":{"x":0,"y":0,"r":0},"e":"suave"},{"t":1.25,"v":{"x":0,"y":0,"r":0},"e":"suave"},{"t":1.75,"v":{"x":-29,"y":-56,"r":145},"e":"rebote"},{"t":2.15,"v":{"x":-30,"y":-61,"r":170},"e":"suave"},{"t":2.55,"v":{"x":-34,"y":-58,"r":150},"e":"suave"},{"t":2.95,"v":{"x":-30,"y":-61,"r":170},"e":"suave"},{"t":3.35,"v":{"x":-34,"y":-58,"r":150},"e":"suave"},{"t":3.75,"v":{"x":-30,"y":-61,"r":170},"e":"suave"},{"t":4.15,"v":{"x":-34,"y":-58,"r":150},"e":"suave"},{"t":4.55,"v":{"x":-30,"y":-61,"r":170},"e":"suave"},{"t":5.05,"v":{"x":-29,"y":-56,"r":145},"e":"suave"},{"t":5.65,"v":{"x":0,"y":0,"r":0},"e":"rebote"},{"t":9.2,"v":{"x":0,"y":0,"r":0},"e":"suave"}],"pawR":[{"t":0,"v":{"x":0,"y":0,"r":0},"e":"suave"},{"t":1.2,"v":{"x":1,"y":1,"r":-2},"e":"suave"},{"t":3.5,"v":{"x":2,"y":2,"r":2},"e":"suave"},{"t":6.2,"v":{"x":0,"y":1,"r":-2},"e":"suave"},{"t":9.2,"v":{"x":0,"y":0,"r":0},"e":"suave"}],"open":[{"t":0,"v":{"o":1},"e":"escalon"},{"t":1.05,"v":{"o":0},"e":"escalon"},{"t":1.22,"v":{"o":1},"e":"escalon"},{"t":3.25,"v":{"o":0},"e":"escalon"},{"t":3.43,"v":{"o":1},"e":"escalon"},{"t":5.65,"v":{"o":0},"e":"escalon"},{"t":5.83,"v":{"o":1},"e":"escalon"},{"t":7.7,"v":{"o":0},"e":"escalon"},{"t":7.9,"v":{"o":1},"e":"escalon"}],"happy":[{"t":0,"v":{"o":0},"e":"escalon"},{"t":1.05,"v":{"o":1},"e":"escalon"},{"t":1.22,"v":{"o":0},"e":"escalon"},{"t":3.25,"v":{"o":1},"e":"escalon"},{"t":3.43,"v":{"o":0},"e":"escalon"},{"t":5.65,"v":{"o":1},"e":"escalon"},{"t":5.83,"v":{"o":0},"e":"escalon"},{"t":7.7,"v":{"o":1},"e":"escalon"},{"t":7.9,"v":{"o":0},"e":"escalon"}],"bubble":[{"t":0,"v":{"sx":0.2,"sy":0.2,"o":0},"e":"suave"},{"t":1.35,"v":{"sx":0.2,"sy":0.2,"o":0},"e":"salida"},{"t":1.8,"v":{"sx":1.05,"sy":1.05,"o":1},"e":"rebote"},{"t":2.1,"v":{"sx":1,"sy":1,"o":1},"e":"suave"},{"t":6.8,"v":{"sx":1,"sy":1,"o":1},"e":"suave"},{"t":7.25,"v":{"sx":0.2,"sy":0.2,"o":0},"e":"entrada"}],"earL":[{"t":0,"v":{"r":0},"e":"suave"},{"t":3.5,"v":{"r":-12},"e":"rebote"},{"t":3.95,"v":{"r":3},"e":"suave"},{"t":4.35,"v":{"r":0},"e":"suave"},{"t":6.1,"v":{"r":-7},"e":"suave"},{"t":6.5,"v":{"r":0},"e":"suave"}],"earR":[{"t":0,"v":{"r":0},"e":"suave"},{"t":2.8,"v":{"r":7},"e":"suave"},{"t":3.2,"v":{"r":-3},"e":"suave"},{"t":3.6,"v":{"r":0},"e":"suave"},{"t":6.1,"v":{"r":5},"e":"suave"},{"t":6.5,"v":{"r":0},"e":"suave"}],"mouth":[{"t":0,"v":{"y":0,"sy":1},"e":"suave"},{"t":1.8,"v":{"y":-1,"sy":1.08},"e":"suave"},{"t":2.4,"v":{"y":0,"sy":1},"e":"suave"},{"t":5.7,"v":{"y":-1,"sy":1.05},"e":"suave"},{"t":6.3,"v":{"y":0,"sy":1},"e":"suave"}],"whL":[{"t":0,"v":{"r":0},"e":"suave"},{"t":2,"v":{"r":-4},"e":"suave"},{"t":2.8,"v":{"r":3},"e":"suave"},{"t":3.6,"v":{"r":-3},"e":"suave"},{"t":4.4,"v":{"r":2},"e":"suave"},{"t":5.2,"v":{"r":0},"e":"suave"}],"whR":[{"t":0,"v":{"r":0},"e":"suave"},{"t":2,"v":{"r":4},"e":"suave"},{"t":2.8,"v":{"r":-3},"e":"suave"},{"t":3.6,"v":{"r":3},"e":"suave"},{"t":4.4,"v":{"r":-2},"e":"suave"},{"t":5.2,"v":{"r":0},"e":"suave"}]};
  const CAT_GREETINGS_ES = ["¡Hola! ¿Un café? 💜","Apoya a Crimson 💜","¿Me invitas un café?","Ko-fi te espera 💜","PayPal también 💜","Donar ayuda mucho 💜","Gracias por tu apoyo","Tu donación motiva ✨","¡Invítame un café! ☕"];
  const CAT_GREETINGS_EN = ["Hi! Coffee? 💜","Support Crimson 💜","Buy me a coffee?","Ko-fi is waiting 💜","PayPal works too 💜","Donations help 💜","Thanks for the help 💜","You keep me going ✨","Treat me to coffee ☕"];
  const CAT_DURATION = 9.2;

  const GREETINGS = { es: CAT_GREETINGS_ES, en: CAT_GREETINGS_EN };

  const EASE = {
    suave: (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
    entrada: (u) => u * u * u,
    salida: (u) => 1 - Math.pow(1 - u, 3),
    rebote: (u) => 1 + 2.70158 * Math.pow(u - 1, 3) + 1.70158 * Math.pow(u - 1, 2),
    escalon: () => 0,
  };

  const PROPS = [['x', 0], ['y', 0], ['r', 0], ['sx', 1], ['sy', 1], ['o', 1]];

  // Capas cuyo movimiento se intercambia con su par al espejar (la pata que
  // saluda, la oreja, los bigotes): las piezas se dibujan igual, solo se
  // invierte el movimiento para el lado izquierdo.
  const MIRROR_PAIR = { pawL: 'pawR', pawR: 'pawL', earL: 'earR', earR: 'earL', whL: 'whR', whR: 'whL' };

  const MIRRORED_KEYS = (() => {
    const out = {};
    for (const id of Object.keys(CAT_KEYS)) {
      const source = CAT_KEYS[MIRROR_PAIR[id] || id] || CAT_KEYS[id] || [];
      out[id] = source.map((key) => {
        const v = Object.assign({}, key.v);
        if ('x' in v) v.x = -v.x;
        if ('r' in v) v.r = -v.r;
        return Object.assign({}, key, { v });
      });
    }
    return out;
  })();

  function valueAt(keys, prop, t, fallback) {
    let a = null, b = null;
    for (const key of keys) {
      if (!(prop in key.v)) continue;
      if (key.t <= t) a = key;
      else { b = key; break; }
    }
    if (!a) return b ? (b.v[prop] != null ? b.v[prop] : fallback) : fallback;
    if (!b) return a.v[prop] != null ? a.v[prop] : fallback;
    const aa = a.v[prop] != null ? a.v[prop] : fallback;
    const bb = b.v[prop] != null ? b.v[prop] : fallback;
    const ease = EASE[a.e || 'suave'] || EASE.suave;
    const span = b.t - a.t;
    const u = span > 0 ? (t - a.t) / span : 1;
    return aa + (bb - aa) * ease(Math.min(1, Math.max(0, u)));
  }

  function valuesOf(layer, keys, t) {
    const list = keys[layer.id] || [];
    const out = {};
    for (const [prop, def] of PROPS) {
      const fallback = layer.def && layer.def[prop] != null ? layer.def[prop] : def;
      out[prop] = valueAt(list, prop, t, fallback);
    }
    return out;
  }

  const BUBBLE_FONT = 15;
  const BUBBLE_MIN_FONT = 10.5;
  const BUBBLE_PAD_X = 13;
  const BUBBLE_MAX_W = 134;

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  const GIFT_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/></svg>';
  const CLOSE_SVG = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>';

  const DONATION_LINKS = [
    { id: 'kofi', label: 'Ko-fi', url: 'https://ko-fi.com/hovilden', title: { es: 'Apoyar en Ko-fi', en: 'Support on Ko-fi' }, subtitle: { es: 'Invítame un café', en: 'Buy me a coffee' } },
    { id: 'paypal', label: 'PayPal', url: 'https://www.paypal.com/paypalme/hovilden', title: { es: 'Donar con PayPal', en: 'Donate with PayPal' }, subtitle: { es: 'Enviar una donación', en: 'Send a donation' } },
  ];

  const DURATION_MS = Math.round(CAT_DURATION * 1000) + 150; // 9.35 s
  const LEAVE_MS = 520;
  const MENU_LEAVE_MS = 170;
  // Primera visita entre 30–50 s; luego cada 4–8 minutos.
  const FIRST_MIN_MS = 30000;
  const FIRST_MAX_MS = 50000;
  const NEXT_MIN_MS = 4 * 60 * 1000;
  const NEXT_MAX_MS = 8 * 60 * 1000;
  const RETRY_MODAL_MIN_MS = 45000;
  const RETRY_MODAL_MAX_MS = 80000;

  const randomBetween = (min, max) => min + Math.random() * (max - min);

  let opts = null;
  let host = null;
  let layerEl = null;
  let popEl = null;
  let visualCleanup = null;
  let visit = null; // { key, side, textIndex }
  let catFinished = false;
  let leaving = false;
  let menuOpen = false;
  let menuClosing = false;
  let hovered = false;
  let sequence = 0;
  let lastGreeting = -1;
  let startTimer = null, endTimer = null, leaveTimer = null, menuLeaveTimer = null;
  let hiddenState = true;
  let visibleState = true;
  let listenersBound = false;

  const lang = () => {
    try { return opts && opts.getLang() === 'en' ? 'en' : 'es'; } catch (_) { return 'es'; }
  };
  const supportLabel = () => (lang() === 'en' ? 'Support AccessH' : 'Apoyar a AccessH');
  const menuIntro = () => (lang() === 'en'
    ? 'If you like AccessH, you can support the project here:'
    : 'Si te gusta AccessH, puedes apoyar el proyecto aquí:');
  const closeLabel = () => (lang() === 'en' ? 'Close' : 'Cerrar');

  // ── Animación del SVG (una visita) ─────────────────────────────────────────
  function mountCatVisual(hostEl, side, greeting) {
    const svg = hostEl && hostEl.querySelector('svg');
    if (!svg) return null;
    svg.setAttribute('viewBox', side === 'right' ? '185 140 335 180' : '0 140 335 180');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    const catRoot = svg.querySelector('#cat-root');
    if (catRoot) catRoot.setAttribute('transform', side === 'left' ? 'translate(-150 35)' : 'translate(240 35)');

    const bt = svg.querySelector('#btext');
    const br = svg.querySelector('#brect');
    const tip = svg.querySelector('#bubble > path');
    if (bt) bt.textContent = greeting;
    if (bt && br) {
      bt.setAttribute('font-size', String(BUBBLE_FONT));
      let textWidth = 0;
      try { textWidth = bt.getComputedTextLength(); } catch (_) { textWidth = 0; }
      if (!textWidth) textWidth = Math.max(0, greeting.length * 7.2);
      let fontSize = BUBBLE_FONT;
      const available = BUBBLE_MAX_W - BUBBLE_PAD_X * 2;
      if (textWidth > available) {
        fontSize = Math.max(BUBBLE_MIN_FONT, (BUBBLE_FONT * available) / textWidth);
        bt.setAttribute('font-size', fontSize.toFixed(2));
        try { textWidth = bt.getComputedTextLength(); } catch (_) { textWidth = (textWidth * fontSize) / BUBBLE_FONT; }
      }
      const w = Math.min(BUBBLE_MAX_W, Math.max(60, textWidth + BUBBLE_PAD_X * 2));
      if (side === 'right') {
        br.setAttribute('x', String(326 - w));
        br.setAttribute('width', String(w));
        bt.setAttribute('x', String(326 - w + BUBBLE_PAD_X));
        if (tip) tip.setAttribute('d', 'M325 231 L339 240 L325 249 Z');
      } else {
        br.setAttribute('x', '194');
        br.setAttribute('width', String(w));
        bt.setAttribute('x', String(194 + BUBBLE_PAD_X));
        if (tip) tip.setAttribute('d', 'M195 231 L181 240 L195 249 Z');
      }
    }

    const keys = side === 'left' ? MIRRORED_KEYS : CAT_KEYS;
    const bound = CAT_LAYERS.map((layer) => ({
      layer,
      nodes: Array.from(svg.querySelectorAll(layer.sel)),
      lastTransform: '',
      lastOpacity: -1,
    }));

    const apply = (t) => {
      for (const item of bound) {
        const layer = item.layer;
        const v = valuesOf(layer, keys, t);
        const pivot = layer.id === 'bubble' && side === 'left' ? [181, 240] : (CAT_PIVOTS[layer.id] || layer.p);
        const transform = `translate(${pivot[0] + v.x} ${pivot[1] + v.y}) rotate(${v.r}) scale(${v.sx} ${v.sy}) translate(${-pivot[0]} ${-pivot[1]})`;
        const opacity = Math.min(1, Math.max(0, v.o));
        if (item.lastTransform !== transform) {
          for (const node of item.nodes) node.setAttribute('transform', transform);
          item.lastTransform = transform;
        }
        if (item.lastOpacity !== opacity) {
          for (const node of item.nodes) node.setAttribute('opacity', String(opacity));
          item.lastOpacity = opacity;
        }
      }
    };

    apply(0);
    let raf = 0, last = 0, t = 0, stopped = false;
    const tick = (now) => {
      if (stopped) return;
      if (!last) last = now;
      t += Math.min((now - last) / 1000, 0.1);
      last = now;
      if (t >= CAT_DURATION) {
        apply(CAT_DURATION);
        raf = 0;
        return;
      }
      apply(t);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      stopped = true;
      if (raf) cancelAnimationFrame(raf);
    };
  }

  // ── DOM de la visita: capa del gato + cajita + menú de donación ────────────
  function removePopover() {
    if (popEl && popEl.parentNode) popEl.parentNode.removeChild(popEl);
    popEl = null;
    updateBoxAria();
  }

  function removeVisitDom() {
    if (visualCleanup) {
      try { visualCleanup(); } catch (_) { /* sin animación previa */ }
      visualCleanup = null;
    }
    removePopover();
    if (layerEl && layerEl.parentNode) layerEl.parentNode.removeChild(layerEl);
    layerEl = null;
  }

  function updateBoxAria() {
    if (!layerEl) return;
    const box = layerEl.querySelector('.ad-cat-box');
    if (box) box.setAttribute('aria-expanded', menuOpen && !menuClosing ? 'true' : 'false');
  }

  function buildVisitDom(side, greeting) {
    removeVisitDom();
    if (!host) host = document.getElementById('app');
    if (!host) return;
    const layer = document.createElement('div');
    layer.className = 'ad-cat-layer ad-cat-' + side;
    layer.innerHTML = '<div class="ad-cat-visual" aria-hidden="true">' + CAT_SVG + '</div>' +
      '<button type="button" class="ad-cat-box" aria-haspopup="dialog" aria-expanded="false" aria-label="' + esc(supportLabel()) + '">' + GIFT_SVG + '</button>';
    host.appendChild(layer);
    layerEl = layer;
    const box = layer.querySelector('.ad-cat-box');
    box.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleMenu();
    });
    visualCleanup = mountCatVisual(layer.querySelector('.ad-cat-visual'), side, greeting);
  }

  function buildPopover() {
    if (popEl || !host || !visit) return;
    const l = lang();
    const pop = document.createElement('div');
    pop.className = 'ad-donate-popover ad-donate-' + visit.side;
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', supportLabel());
    pop.innerHTML =
      '<div class="ad-donate-head"><strong>' + esc(supportLabel()) + '</strong>' +
      '<button type="button" class="ad-donate-close" title="' + esc(closeLabel()) + '" aria-label="' + esc(closeLabel()) + '">' + CLOSE_SVG + '</button></div>' +
      '<p class="ad-donate-intro">' + esc(menuIntro()) + '</p>' +
      '<div class="ad-donate-links"></div>';
    const linksEl = pop.querySelector('.ad-donate-links');
    for (const link of DONATION_LINKS) {
      const a = document.createElement('a');
      a.className = 'ad-donate-link';
      a.href = link.url;
      a.title = link.title[l] || link.title.es;
      a.innerHTML = '<span class="ad-donate-link-label">' + esc(link.label) + '</span>' +
        '<span class="ad-donate-link-sub">' + esc(link.subtitle[l] || link.subtitle.es) + '</span>';
      a.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        try { if (opts && opts.openExternal) opts.openExternal(link.url); } catch (_) { /* sin backend */ }
        requestCloseMenu();
      });
      linksEl.appendChild(a);
    }
    pop.querySelector('.ad-donate-close').addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      requestCloseMenu();
    });
    host.appendChild(pop);
    popEl = pop;
    updateBoxAria();
  }

  function requestCloseMenu() {
    if (!menuOpen || menuClosing) return;
    menuClosing = true;
    if (popEl) popEl.classList.add('is-closing');
    clearTimeout(menuLeaveTimer);
    menuLeaveTimer = setTimeout(() => {
      menuLeaveTimer = null;
      menuOpen = false;
      menuClosing = false;
      removePopover();
      maybeLeave();
    }, MENU_LEAVE_MS);
  }

  function toggleMenu() {
    if (!visit) return;
    if (menuOpen) { requestCloseMenu(); return; }
    clearTimeout(menuLeaveTimer);
    menuLeaveTimer = null;
    menuClosing = false;
    menuOpen = true;
    buildPopover();
    updateBoxAria();
  }

  function maybeLeave() {
    if (!visit || !catFinished || menuOpen || menuClosing || leaving) return;
    leaving = true;
    if (layerEl) layerEl.classList.add('is-leaving');
    clearTimeout(leaveTimer);
    leaveTimer = setTimeout(() => {
      leaveTimer = null;
      finishVisit(true);
    }, LEAVE_MS);
  }

  function finishVisit(scheduleMore) {
    clearTimeout(endTimer); endTimer = null;
    clearTimeout(leaveTimer); leaveTimer = null;
    clearTimeout(menuLeaveTimer); menuLeaveTimer = null;
    visit = null;
    catFinished = false;
    leaving = false;
    menuOpen = false;
    menuClosing = false;
    hovered = false;
    removeVisitDom();
    if (scheduleMore && opts && !hiddenState && !opts.isHidden()) scheduleNext();
  }

  function startVisit(side, textIndex) {
    const list = GREETINGS[lang()] || GREETINGS.es;
    const greeting = list[textIndex] || list[0];
    const key = ++sequence;
    visit = { key, side, textIndex };
    catFinished = false;
    leaving = false;
    menuOpen = false;
    menuClosing = false;
    hovered = false;
    buildVisitDom(side, greeting);
    clearTimeout(endTimer);
    endTimer = setTimeout(() => {
      endTimer = null;
      if (!visit || visit.key !== key) return;
      catFinished = true;
      maybeLeave();
    }, DURATION_MS);
  }

  function scheduleNext() { schedule(randomBetween(NEXT_MIN_MS, NEXT_MAX_MS)); }

  function schedule(delay) {
    if (!opts) return;
    clearTimeout(startTimer);
    startTimer = setTimeout(() => {
      startTimer = null;
      if (!opts || hiddenState || opts.isHidden()) return;
      // Cada visita programada cuenta aunque la ventana esté oculta o haya un
      // modal abierto: no se monta nada (sin RAF ni CPU) y se agenda la próxima.
      if (!opts.isWindowVisible() || (opts.isModalOpen && opts.isModalOpen())) {
        schedule(opts.isWindowVisible ? randomBetween(RETRY_MODAL_MIN_MS, RETRY_MODAL_MAX_MS) : randomBetween(NEXT_MIN_MS, NEXT_MAX_MS));
        return;
      }
      const list = GREETINGS[lang()] || GREETINGS.es;
      let textIndex = Math.floor(Math.random() * list.length);
      if (list.length > 1 && textIndex === lastGreeting) textIndex = (textIndex + 1) % list.length;
      lastGreeting = textIndex;
      const side = Math.random() < 0.5 ? 'left' : 'right';
      startVisit(side, textIndex);
    }, delay);
  }

  // ── Hover (fantasma), clic afuera y Escape ─────────────────────────────────
  function bindGlobalListeners() {
    if (listenersBound) return;
    listenersBound = true;
    window.addEventListener('pointermove', (e) => {
      if (!layerEl || !visit) return;
      const r = layerEl.getBoundingClientRect();
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (inside !== hovered) {
        hovered = inside;
        layerEl.classList.toggle('is-ghost', inside);
      }
    }, { passive: true });
    document.addEventListener('pointerdown', (e) => {
      if (!menuOpen) return;
      const target = e.target;
      if (popEl && popEl.contains(target)) return;
      if (layerEl && layerEl.querySelector('.ad-cat-box') && layerEl.querySelector('.ad-cat-box').contains(target)) return;
      requestCloseMenu();
    }, true);
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menuOpen) {
        e.stopPropagation();
        requestCloseMenu();
      }
    }, true);
  }

  // ── API pública ────────────────────────────────────────────────────────────
  function init(options) {
    opts = options || {};
    host = document.getElementById('app');
    hiddenState = !!(opts.isHidden && opts.isHidden());
    visibleState = opts.isWindowVisible ? !!opts.isWindowVisible() : true;
    bindGlobalListeners();
    if (!hiddenState) schedule(randomBetween(FIRST_MIN_MS, FIRST_MAX_MS));
  }

  /** Sincroniza el estado (ajuste "Ocultar publicidad", idioma, ventana visible/oculta). */
  function refresh() {
    if (!opts) return;
    const nowHidden = !!(opts.isHidden && opts.isHidden());
    const nowVisible = opts.isWindowVisible ? !!opts.isWindowVisible() : true;
    const wasHidden = hiddenState;
    const wasVisible = visibleState;
    hiddenState = nowHidden;
    visibleState = nowVisible;

    if (nowHidden) {
      clearTimeout(startTimer); startTimer = null;
      finishVisit(false);
      return;
    }
    if (!nowVisible) {
      // Al ocultar/minimizar con una visita en curso se corta en el acto y se
      // agenda la siguiente con el intervalo normal (sin animar de fondo).
      const hadVisit = !!visit;
      finishVisit(false);
      if ((wasVisible || hadVisit) && !startTimer) scheduleNext();
      return;
    }
    // Visible y con la publicidad permitida: si antes estaba bloqueada, se
    // programa la próxima visita (sin aparecer de golpe).
    if ((wasHidden && !nowHidden) || (!wasVisible && nowVisible)) {
      if (!startTimer && !visit) schedule(randomBetween(FIRST_MIN_MS, FIRST_MAX_MS));
    }
  }

  root.AccessHCat = {
    init,
    refresh,
    /** Solo para pruebas/depuración: lanza una visita ahora mismo. */
    playNow() {
      if (!opts || hiddenState || opts.isHidden() || !visibleState) return false;
      const list = GREETINGS[lang()] || GREETINGS.es;
      const textIndex = Math.floor(Math.random() * list.length);
      startVisit(Math.random() < 0.5 ? 'left' : 'right', textIndex);
      return true;
    },
    get active() { return !!visit; },
  };
})(typeof window !== 'undefined' ? window : globalThis);
