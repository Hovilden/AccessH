// ─────────────────────────────────────────────────────────────────────────────
// AccessH 0.14.4 · lógica del frontend (vanilla JS, sin scripts inline)
//
// Secciones:
//   1. Utilidades y estado          6. Ventana de carpeta flotante
//   2. Apariencia y fondo           7. Lanzamiento y multiselección
//   3. Fondo translúcido (captura)  8. Panel Agregar app
//   4. Configuración                9. Modales (carpeta, app, función, acerca de)
//   5. Paneles y grid              10. Menús contextuales, papelera e inicio
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';

  const Bridge = window.AccessHBridge;
  const ipcRenderer = Bridge.ipcRenderer;
  const inv = (ch, ...args) => ipcRenderer.invoke(ch, ...args);
  const ipcSend = (ch, ...args) => ipcRenderer.send(ch, ...args);
  const U = window.AccessHUtils;
  const esc = U.esc;
  const tr = window.AccessHI18n.translate;

  const $ = (id) => document.getElementById(id);
  const mk = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  // Relleno del riel de los deslizadores (estilo Crimson.Hov): --range-progress
  // marca hasta dónde llega la parte teñida con el acento.
  function syncRangeProgress(el) {
    if (!el || el.type !== 'range') return;
    const min = Number(el.min === '' ? 0 : el.min);
    const max = Number(el.max === '' ? 100 : el.max);
    const val = Number(el.value);
    const pct = max > min && Number.isFinite(val) ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 0;
    el.style.setProperty('--range-progress', pct.toFixed(2) + '%');
  }
  const sv = (id, v) => { const e = $(id); if (e) { e.value = v; syncRangeProgress(e); } };
  const txt = (id, v) => { const e = $(id); if (e) e.textContent = v; };
  const css = (k, v) => document.documentElement.style.setProperty(k, v);

  // ── 1. Constantes y estado ────────────────────────────────────────────────
  let APP_VERSION = '0.15.0';
  let LANG = localStorage.getItem('accessh-lang') === 'en' ? 'en' : 'es';
  const t = (key) => tr(LANG, key);

  const PROFILES = ['original', 'midnight', 'amethyst', 'rosewood', 'ember', 'forest', 'abyss', 'amber', 'creeper'];
  const BG_MODES = ['solid', 'image', 'translucent'];
  const BG_PERFS = ['high', 'balanced', 'low'];
  const ALIGNS = ['left', 'center', 'right'];
  const FW_STYLES = ['none', 'border', 'dot', 'header', 'windowbg'];
  const FS_STYLES = ['none', 'border', 'header', 'windowbg'];
  const FOLD_BTN_STYLES = ['dot', 'border', 'fill'];

  const DEFAULT_SETTINGS = {
    accentColor: '#840000', bgColor: '#0d0d0d', customBg: false,
    colorProfile: 'original', uiBrightness: 100,
    bgMode: 'solid', bgImage: '', bgImageBrightness: 100, bgTransparency: 12, bgBlur: 8, bgPerf: 'high',
    animations: true,
    iconSize: 64, borderWidth: 2, showNames: true, showBadges: true, hideBloatware: true,
    gridAlign: 'left', fwGridAlign: 'left',
    fwColorStyle: 'border', fsColorStyle: 'none', fwBgOpacity: 0.18, fsBgOpacity: 0.18,
    folderIconSize: 64, folderBtnStyle: 'dot',
    startMinimized: false, hotkey: 'Alt+Space', autoStart: false, startDelay: 120,
    hideAds: false,
  };
  const CFG_TABS = ['general', 'personalizacion', 'apariencia', 'about'];

  const TABS = ['all', 'installed', 'steam', 'epic', 'msstore', 'xbox', 'extras', 'system'];
  const TAB_KEYS = {
    all: 'tabAll', installed: 'tabInstalled', steam: 'tabSteam', epic: 'tabEpic',
    msstore: 'tabMsstore', xbox: 'tabXbox', extras: 'tabExtras', system: 'tabSystem',
  };
  const FCOLS = ['transparent', '#840000', '#c0392b', '#e74c3c', '#e67e22', '#f1c40f', '#2ecc71', '#27ae60', '#1abc9c', '#3498db', '#2980b9', '#9b59b6', '#8e44ad', '#bdc3c7', '#7f8c8d', '#2c3e50'];

  // Accesos directos y carpetas especiales de Windows (Extras)
  const EXTRAS = [
    { name: 'Papelera de reciclaje', exePath: 'shell:RecycleBinFolder', source: 'extras', iconPath: null },
    { name: 'Documentos', exePath: 'shell:Personal', source: 'extras', iconPath: null },
    { name: 'Descargas', exePath: 'shell:Downloads', source: 'extras', iconPath: null },
    { name: 'Escritorio', exePath: 'shell:Desktop', source: 'extras', iconPath: null },
    { name: 'Imágenes', exePath: 'shell:My Pictures', source: 'extras', iconPath: null },
    { name: 'Música', exePath: 'shell:My Music', source: 'extras', iconPath: null },
    { name: 'Vídeos', exePath: 'shell:My Video', source: 'extras', iconPath: null },
    { name: 'Panel de control', exePath: 'shell:ControlPanelFolder', source: 'extras', iconPath: null },
    { name: 'Conexiones de red', exePath: 'C:\\Windows\\System32\\ncpa.cpl', source: 'extras', iconPath: 'C:\\Windows\\System32\\ncpa.cpl' },
    { name: 'Administrador de dispositivos', exePath: 'C:\\Windows\\System32\\devmgmt.msc', source: 'extras', iconPath: 'C:\\Windows\\System32\\devmgmt.msc' },
    { name: 'Administrador de tareas', exePath: 'C:\\Windows\\System32\\taskmgr.exe', source: 'extras', iconPath: 'C:\\Windows\\System32\\taskmgr.exe' },
    { name: 'CMD', exePath: 'C:\\Windows\\System32\\cmd.exe', source: 'extras', iconPath: 'C:\\Windows\\System32\\cmd.exe' },
    { name: 'PowerShell', exePath: 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe', source: 'extras', iconPath: 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe' },
    { name: 'Regedit', exePath: 'C:\\Windows\\regedit.exe', source: 'extras', iconPath: 'C:\\Windows\\regedit.exe' },
  ];

  const RECYCLE_EMPTY_SVG = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='10' fill='%23232323'/><g transform='translate(12,8)'><rect x='5' y='12' width='30' height='34' rx='3' fill='none' stroke='%23aaa' stroke-width='3'/><line x1='0' y1='12' x2='40' y2='12' stroke='%23aaa' stroke-width='3' stroke-linecap='round'/><rect x='13' y='5' width='14' height='7' rx='2' fill='none' stroke='%23aaa' stroke-width='2.5'/><line x1='14' y1='20' x2='14' y2='38' stroke='%23aaa' stroke-width='2.5' stroke-linecap='round'/><line x1='20' y1='20' x2='20' y2='38' stroke='%23aaa' stroke-width='2.5' stroke-linecap='round'/><line x1='26' y1='20' x2='26' y2='38' stroke='%23aaa' stroke-width='2.5' stroke-linecap='round'/></g></svg>";
  const RECYCLE_FULL_SVG = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='10' fill='%23232323'/><g transform='translate(12,8)'><rect x='5' y='12' width='30' height='34' rx='3' fill='%23444' stroke='%23ccc' stroke-width='3'/><line x1='0' y1='12' x2='40' y2='12' stroke='%23ccc' stroke-width='3' stroke-linecap='round'/><rect x='13' y='5' width='14' height='7' rx='2' fill='none' stroke='%23ccc' stroke-width='2.5'/><line x1='14' y1='20' x2='14' y2='38' stroke='%23ccc' stroke-width='2.5' stroke-linecap='round'/><line x1='20' y1='20' x2='20' y2='38' stroke='%23ccc' stroke-width='2.5' stroke-linecap='round'/><line x1='26' y1='20' x2='26' y2='38' stroke='%23ccc' stroke-width='2.5' stroke-linecap='round'/><rect x='9' y='14' width='22' height='8' rx='2' fill='%23888' stroke='none' opacity='0.7'/><rect x='11' y='24' width='18' height='5' rx='2' fill='%23888' stroke='none' opacity='0.5'/></g></svg>";

  let D = { apps: [], folders: [], settings: {} };
  let folderFilter = null;
  let sel = new Set();
  let ctxApp = null, ctxFolderObj = null;
  let detected = [], icCache = {}, apSel = null;
  let editFid = null, scanning = false, activeTab = 'all';
  let _bloatCache = new Set();
  let dragId = null, dragType = null;
  let fwFolderId = null;
  let openPnl = null;
  let apMultiSel = new Set();
  let _apListApps = [];
  let _editAppId = null, _editIcoData = null;
  let _foldImgData = null;
  let _autostartApplied = { enabled: null, delay: null };
  let _hotkeyApplied = null;
  let _dragDropPending = false;
  let _mergeTimer = null, _mergeTargetCard = null, _mergeTargetId = null, _mergeCompleted = false;
  let _mergePendingSrcId = null, _mergePendingTgtId = null;
  // Empieza en false: la captura del fondo translúcido solo arranca cuando el
  // backend confirma que la ventana está visible (evita capturas al iniciar oculto).
  let winVisible = false;
  let _prevBgPreview = null;
  let activeCfgTab = 'general';
  let _gridSig = '';
  let _bgInstantTimer = null;

  /** Desactiva transiciones unos ms: cambios de fondo/brillo se ven al instante. */
  function pulseBgInstant(ms) {
    const root = document.documentElement;
    root.classList.add('bg-instant');
    clearTimeout(_bgInstantTimer);
    _bgInstantTimer = setTimeout(() => root.classList.remove('bg-instant'), ms || 140);
  }

  const safeColor = (c, fallback) => (c === 'transparent' ? 'transparent' : (U.normalizeHex(c) || fallback));
  const motionOK = () => D.settings.animations !== false && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── 2. Apariencia y fondo ─────────────────────────────────────────────────
  function normalizeSettings(raw) {
    const s = Object.assign({}, DEFAULT_SETTINGS, raw || {});
    s.accentColor = U.normalizeHex(s.accentColor) || U.DEFAULT_ACCENT;
    s.bgColor = U.normalizeHex(s.bgColor) || '#0d0d0d';
    s.customBg = !!s.customBg;
    s.colorProfile = PROFILES.includes(s.colorProfile) ? s.colorProfile : 'original';
    s.uiBrightness = U.clampInt(s.uiBrightness, 60, 140, 100);
    s.bgMode = BG_MODES.includes(s.bgMode) ? s.bgMode : 'solid';
    s.bgImage = U.isImageDataUrl(s.bgImage) ? s.bgImage : '';
    s.bgImageBrightness = U.clampInt(s.bgImageBrightness, 20, 150, 100);
    s.bgTransparency = U.clampInt(s.bgTransparency, 0, 85, 12);
    s.bgBlur = U.clampInt(s.bgBlur, 0, 24, 8);
    s.bgPerf = BG_PERFS.includes(s.bgPerf) ? s.bgPerf : 'high';
    s.animations = s.animations !== false;
    s.iconSize = U.clampInt(s.iconSize, 40, 96, 64);
    s.borderWidth = U.clampInt(s.borderWidth, 0, 6, 2);
    s.folderIconSize = U.clampInt(s.folderIconSize, 28, 96, 64);
    s.showNames = s.showNames !== false;
    s.showBadges = s.showBadges !== false;
    s.hideBloatware = s.hideBloatware !== false;
    s.gridAlign = ALIGNS.includes(s.gridAlign) ? s.gridAlign : 'left';
    s.fwGridAlign = ALIGNS.includes(s.fwGridAlign) ? s.fwGridAlign : 'left';
    s.fwColorStyle = FW_STYLES.includes(s.fwColorStyle) ? s.fwColorStyle : 'border';
    s.fsColorStyle = FS_STYLES.includes(s.fsColorStyle) ? s.fsColorStyle : 'none';
    s.fwBgOpacity = U.clampNumber(s.fwBgOpacity, 0.03, 0.6, 0.18);
    s.fsBgOpacity = U.clampNumber(s.fsBgOpacity, 0.03, 0.6, 0.18);
    s.folderBtnStyle = FOLD_BTN_STYLES.includes(s.folderBtnStyle) ? s.folderBtnStyle : 'dot';
    s.autoStart = !!s.autoStart;
    s.startMinimized = !!s.startMinimized;
    s.startDelay = U.clampInt(s.startDelay, 0, 600, 120);
    s.hotkey = typeof s.hotkey === 'string' ? s.hotkey.slice(0, 64) : 'Alt+Space';
    s.hideAds = s.hideAds === true;
    return s;
  }

  function applyAppearance(s) {
    const root = document.documentElement;
    const accent = U.normalizeHex(s.accentColor) || U.DEFAULT_ACCENT;
    const strong = U.lighten(accent, 0.2);
    const [r, g, b] = U.hexToRgb(accent);
    css('--ac', accent);
    css('--ach', U.drk(accent, 24));
    css('--ac-strong', strong);
    css('--ac-rgb', `${r},${g},${b}`);
    css('--acg', `rgba(${r},${g},${b},.3)`);
    css('--acd', `rgba(${r},${g},${b},.14)`);
    css('--ac-h', `rgba(${r},${g},${b},.4)`);
    css('--ac-h2', `rgba(${r},${g},${b},.28)`);
    css('--on-ac', U.onAccent(strong));

    root.dataset.profile = s.colorProfile || 'original';
    root.dataset.animations = s.animations === false ? 'off' : 'on';

    // Superficies: se limpian los overrides inline y se lee la base del perfil.
    const SURF = ['--bg', '--bg2', '--bg3', '--bg4'];
    SURF.forEach((k) => root.style.removeProperty(k));
    const cs = getComputedStyle(root);
    let bg = cs.getPropertyValue('--bg').trim() || '#0d0d0d';
    let bg2 = cs.getPropertyValue('--bg2').trim() || '#131313';
    let bg3 = cs.getPropertyValue('--bg3').trim() || '#1a1a1a';
    let bg4 = cs.getPropertyValue('--bg4').trim() || '#222222';

    let toneLight = false;
    if (s.customBg && U.isValidHex(s.bgColor)) {
      const c = U.normalizeHex(s.bgColor);
      bg = c;
      bg2 = U.deriveSurface(c, 0.035);
      bg3 = U.deriveSurface(c, 0.07);
      bg4 = U.deriveSurface(c, 0.11);
      toneLight = U.relativeLuminance(c) > 0.45;
    }
    if (toneLight) root.dataset.tone = 'light';
    else delete root.dataset.tone;

    const br = U.clampInt(s.uiBrightness, 60, 140, 100);
    if (br !== 100) {
      bg = U.adjustSurfaceBrightness(bg, br);
      bg2 = U.adjustSurfaceBrightness(bg2, br);
      bg3 = U.adjustSurfaceBrightness(bg3, br);
      bg4 = U.adjustSurfaceBrightness(bg4, br);
    }
    css('--bg', bg);
    css('--bg2', bg2);
    css('--bg3', bg3);
    css('--bg4', bg4);

    const blur = U.clampInt(s.bgBlur, 0, 24, 8);
    const transparency = U.clampInt(s.bgTransparency, 0, 85, 12);
    const imgBrightness = U.clampInt(s.bgImageBrightness, 20, 150, 100);
    css('--bg-card-opacity', String((100 - transparency) / 100));
    css('--bg-card-blur', blur + 'px');
    css('--bg-image-brightness', String(imgBrightness / 100));

    const hasImage = U.isImageDataUrl(s.bgImage);
    const mode = BG_MODES.includes(s.bgMode) ? s.bgMode : 'solid';
    const effective = mode === 'image' && !hasImage ? 'solid' : mode;
    if (root.dataset.bg !== effective) pulseBgInstant(120);
    root.dataset.bg = effective;

    const bgImg = $('bg-img');
    if (bgImg) {
      if (effective === 'image') {
        if (bgImg.getAttribute('src') !== s.bgImage) bgImg.src = s.bgImage;
      } else if (bgImg.getAttribute('src')) {
        bgImg.removeAttribute('src');
      }
    }
    updateBackdrop();
  }

  function updateProfileDesc() {
    const el = $('profile-desc');
    if (el) el.textContent = t('profileDesc_' + (D.settings.colorProfile || 'original'));
  }

  function updateBgUi() {
    const s = D.settings;
    const mode = s.bgMode;
    document.querySelectorAll('#bg-mode-seg button').forEach((b) => b.classList.toggle('on', b.dataset.bgmode === mode));
    const descKey = mode === 'image' ? 'bgImageDesc' : mode === 'translucent' ? 'bgTranslucentDesc' : null;
    const desc = $('bg-mode-desc');
    if (desc) {
      desc.textContent = descKey ? t(descKey) : '';
      desc.style.display = descKey ? '' : 'none';
    }
    $('bg-image-block').classList.toggle('show', mode === 'image');
    $('bg-opts').classList.toggle('show', mode !== 'solid');
    $('bg-image-bright-row').style.display = mode === 'image' ? '' : 'none';
    txt('bg-blur-hint', t(mode === 'translucent' ? 'bgBlurTranslucentHint' : 'bgBlurImageHint'));

    // Rendimiento del fondo translúcido (solo aplica al modo translúcido)
    const perf = BG_PERFS.includes(s.bgPerf) ? s.bgPerf : 'high';
    const perfRow = $('bg-perf-row');
    if (perfRow) perfRow.style.display = mode === 'translucent' ? '' : 'none';
    document.querySelectorAll('#bg-perf-seg button').forEach((b) => b.classList.toggle('on', b.dataset.bgperf === perf));
    txt('bg-perf-desc', t(perf === 'low' ? 'perfLowDesc' : perf === 'balanced' ? 'perfBalancedDesc' : 'perfHighDesc'));

    const has = U.isImageDataUrl(s.bgImage);
    const prev = $('bg-prev');
    // La vista previa puede ser una imagen de varios MB: solo se reconstruye
    // cuando cambia de verdad (no en cada guardado de ajustes).
    const prevKey = has ? 'img:' + s.bgImage : 'none:' + LANG;
    if (prev && prevKey !== _prevBgPreview) {
      _prevBgPreview = prevKey;
      if (has) prev.innerHTML = `<img src="${esc(s.bgImage)}" alt="">`;
      else prev.innerHTML = `<span>${esc(t('noImage'))}</span>`;
    }
    $('bg-clear').style.display = has ? '' : 'none';
    txt('bg-pick', t(has ? 'changeImage' : 'chooseImage'));
    txt('bgimg-bright-lbl', s.bgImageBrightness + '%');
    txt('bg-trans-lbl', s.bgTransparency + '%');
    txt('bg-blur-lbl', s.bgBlur + ' px');
    txt('bright-lbl', s.uiBrightness + '%');
    const bgDesc = $('bg-color-desc');
    if (bgDesc) bgDesc.textContent = s.customBg ? '' : t('profileBgActive');
    const picker = $('s-bg');
    if (picker) {
      if (s.customBg && U.isValidHex(s.bgColor)) picker.value = U.normalizeHex(s.bgColor);
      else {
        const cur = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
        picker.value = U.normalizeHex(cur) || '#0d0d0d';
      }
    }
  }

  function updateLiveLabels() {
    const s = D.settings;
    txt('size-lbl', s.iconSize + 'px');
    txt('bw-lbl', s.borderWidth + 'px');
    txt('fw-sz-lbl', s.folderIconSize + 'px');
    txt('fw-opacity-lbl', Math.round(s.fwBgOpacity * 100) + '%');
    txt('fs-opacity-lbl', Math.round(s.fsBgOpacity * 100) + '%');
    txt('bright-lbl', s.uiBrightness + '%');
    txt('bgimg-bright-lbl', s.bgImageBrightness + '%');
    txt('bg-trans-lbl', s.bgTransparency + '%');
    txt('bg-blur-lbl', s.bgBlur + ' px');
    updateProfileDesc();
  }

  function applyGridAlign(align) {
    if (!ALIGNS.includes(align)) align = 'left';
    const grid = $('grid');
    const map = { left: 'flex-start', center: 'center', right: 'flex-end' };
    if (grid) grid.style.justifyContent = map[align] || 'flex-start';
    document.querySelectorAll('.albtn').forEach((b) => b.classList.toggle('on', b.dataset.align === align));
  }

  function applyFwGridAlign(align) {
    if (!ALIGNS.includes(align)) align = 'left';
    const map = { left: 'flex-start', center: 'center', right: 'flex-end' };
    const fwGrid = $('fw-grid');
    if (fwGrid) fwGrid.style.justifyContent = map[align] || 'flex-start';
    document.querySelectorAll('.fwalbtn').forEach((b) => b.classList.toggle('on', b.dataset.fwalign === align));
  }

  function applyFsColorStyle() {
    const content = $('content');
    const tb = $('tb');
    const bar = $('folder-view-bar');
    if (!content || !tb) return;
    const f = D.folders.find((x) => x.id === folderFilter);
    const color = f && f.color && f.color !== 'transparent' ? safeColor(f.color, '') : null;
    const style = D.settings.fsColorStyle || 'none';

    content.style.background = 'var(--wrap-bg)';
    content.style.borderLeft = 'none';
    content.style.borderRight = 'none';
    tb.style.background = 'var(--tb-bg)';
    tb.style.borderBottom = '1px solid var(--bo)';
    if (bar) {
      bar.style.background = 'var(--card-bg)';
      bar.style.border = '1px solid var(--bo)';
      bar.style.borderLeft = '1px solid var(--bo)';
      bar.style.borderRight = '1px solid var(--bo)';
    }
    if (!color || style === 'none' || !folderFilter) return;

    if (style === 'border') {
      content.style.borderLeft = `3px solid ${color}`;
      content.style.borderRight = `3px solid ${color}`;
      if (bar) {
        bar.style.borderLeft = `3px solid ${color}`;
        bar.style.borderRight = `3px solid ${color}`;
      }
    } else if (style === 'header') {
      tb.style.background = U.rga(color, 0.25);
      tb.style.borderBottom = `2px solid ${U.rga(color, 0.5)}`;
      if (bar) {
        bar.style.background = U.rga(color, 0.15);
        bar.style.border = `1px solid ${U.rga(color, 0.3)}`;
      }
    } else if (style === 'windowbg') {
      const opacity = D.settings.fsBgOpacity ?? 0.18;
      content.style.background = U.rga(color, opacity);
      tb.style.background = U.rga(color, Math.min(opacity + 0.1, 0.4));
      tb.style.borderBottom = `1px solid ${U.rga(color, 0.3)}`;
      if (bar) {
        bar.style.background = U.rga(color, Math.min(opacity + 0.05, 0.25));
        bar.style.border = `1px solid ${U.rga(color, 0.3)}`;
      }
    }
  }

  // ── 3. Fondo translúcido: difuminado real del escritorio ──────────────────
  // Máquina de estados con dos modos:
  //  - "warm": al pasar el mouse o enfocar el botón "Translúcido" se excluye la
  //    ventana de las capturas y se precarga una primera captura (la capa sigue
  //    oculta por CSS porque el modo aún no está activo).
  //  - "live": modo translúcido activo. Si ya estaba "warm", la captura y la
  //    exclusión se reutilizan al instante: el efecto aparece sin espera.
  const Backdrop = (() => {
    let gen = 0, mode = 'off'; // 'off' | 'warm' | 'live'
    let excluded = false, busy = false, timer = null, warmTimeout = null;
    let loopStart = 0, boostUntil = 0, pending = false;
    // Última captura: posición base relativa a la ventana y posición/tamaño de
    // la ventana al pedirla. Mientras la ventana se mueve, la imagen se
    // recoloca cada frame (parallax) para que el escritorio quede "pegado"
    // detrás sin esperar a la siguiente captura.
    let baseLeft = 0, baseTop = 0, capX = 0, capY = 0, capW = 0, capH = 0;
    let lastLeft = null, lastTop = null, rafId = 0;
    // Cadencia del modo "Fluido": solo si el escritorio lleva dos capturas
    // seguidas sin cambiar se aplica una pausa mínima (~22 ms) para no encender
    // la CPU. Si algo se mueve detrás (fondo animado), se captura sin pausa.
    let lastFrameDone = 0, unchangedStreak = 0;
    // Apagado diferido de WDA (como Crimson.Hov 0.98.0+): se espera 250 ms y
    // se cancela si la ventana se vuelve a activar enseguida, así una
    // activación vieja nunca apaga la exclusión de la nueva. El token
    // `activeOwner` identifica a la activación dueña actual.
    let releaseTimer = null;
    let ownerSeq = 0;
    let activeOwner = 0;

    function clearImg() {
      const el = $('tb-img');
      if (el) { el.style.display = 'none'; el.removeAttribute('src'); }
      lastLeft = null; lastTop = null;
    }

    function scheduleRelease() {
      if (activeOwner !== 0) return;
      if (releaseTimer) clearTimeout(releaseTimer);
      releaseTimer = setTimeout(() => {
        releaseTimer = null;
        if (activeOwner !== 0) return;
        inv('translucent-capture-set-active', 'main', false).catch(() => {});
      }, 250);
    }

    function cancelPendingRelease() {
      if (releaseTimer) { clearTimeout(releaseTimer); releaseTimer = null; }
    }

    function release() {
      if (!excluded) return;
      excluded = false;
      activeOwner = 0;
      scheduleRelease();
    }

    function applyPosition() {
      const el = $('tb-img');
      if (!el || !el.getAttribute('src')) return;
      const left = baseLeft - (window.screenX - capX);
      const top = baseTop - (window.screenY - capY);
      if (left !== lastLeft) { el.style.left = left + 'px'; lastLeft = left; }
      if (top !== lastTop) { el.style.top = top + 'px'; lastTop = top; }
    }

    function geometryTick() {
      rafId = 0;
      if (mode !== 'live') return;
      const sx = window.screenX, sy = window.screenY;
      const iw = window.innerWidth, ih = window.innerHeight;
      if (sx !== capX || sy !== capY || iw !== capW || ih !== capH) {
        // La ventana se movió o cambió de tamaño: recolocar la última captura
        // al instante y pedir otra cuanto antes (sin esperar el turno del timer).
        applyPosition();
        boostUntil = performance.now() + 420;
        requestFrame();
      }
      rafId = requestAnimationFrame(geometryTick);
    }

    function startGeometryLoop() { if (!rafId) rafId = requestAnimationFrame(geometryTick); }
    function stopGeometryLoop() { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } }

    async function ensureExcluded(my) {
      if (excluded) return true;
      cancelPendingRelease();
      const token = ++ownerSeq;
      activeOwner = token;
      let ok = false;
      try { ok = await inv('translucent-capture-set-active', 'main', true); } catch (_) { ok = false; }
      const stillOwner = activeOwner === token;
      if (my !== gen) {
        // Esta activación ya no es la actual: solo se suelta si nadie más
        // reclamó la ventana mientras tanto.
        if (stillOwner) { activeOwner = 0; scheduleRelease(); }
        return false;
      }
      if (!ok) {
        if (stillOwner) { activeOwner = 0; scheduleRelease(); }
        return false;
      }
      excluded = true;
      return true;
    }

    // Próximo intervalo según el ajuste "Rendimiento del fondo":
    //  - high ("Fluido"): sin pausa mientras el fondo cambia; si no cambia, se
    //    sondea cada ~22 ms con respuestas mínimas (sin base64 ni IPC pesado).
    //  - balanced ("Equilibrado"): ~10 capturas/s en reposo.
    //  - low ("Ahorro"): ~4 capturas/s en reposo.
    // Al mover/redimensionar (boost) todos pasan a capturar sin pausa.
    function scheduleNext() {
      if (mode === 'off') return;
      clearTimeout(timer); timer = null;
      const now = performance.now();
      let delay;
      if (pending) {
        pending = false;
        delay = 0;
      } else if (now < boostUntil) {
        delay = 0; // moviendo/redimensionando: lo antes posible
      } else if (mode === 'warm') {
        delay = 180; // precarga: solo mantener una referencia fresca
      } else {
        const perf = (D.settings || {}).bgPerf || 'high';
        const warming = now - loopStart < 1500;
        if (perf === 'low') delay = warming ? 70 : 250;
        else if (perf === 'balanced') delay = warming ? 45 : 95;
        else delay = unchangedStreak >= 2 ? Math.max(0, 22 - (now - lastFrameDone)) : 0;
      }
      if (delay <= 0) {
        // Microtarea en vez de setTimeout(0): evita el retardo mínimo de ~4 ms
        // de los temporizadores anidados y da una cadencia más pareja.
        Promise.resolve().then(() => capture(gen));
        return;
      }
      timer = setTimeout(() => capture(gen), delay);
    }

    /** Fuerza una captura inmediata (p. ej. al cambiar el rendimiento del fondo). */
    function kick() {
      if (mode !== 'live' && mode !== 'warm') return;
      requestFrame();
    }

    function requestFrame() {
      if (mode === 'off') return;
      if (busy) { pending = true; return; }
      clearTimeout(timer); timer = null;
      pending = false;
      capture(gen);
    }

    async function capture(my) {
      if (my !== gen || mode === 'off') return;
      if (busy) { pending = true; return; }
      busy = true;
      clearTimeout(timer); timer = null;
      let sawUnchanged = false;
      try {
        // Siempre se mide #app (no #tb-clip): en la precarga "warm" la capa de
        // captura todavía está oculta por CSS y su rect sería 0×0.
        const clip = $('app');
        if (clip) {
          const rect = clip.getBoundingClientRect();
          if (rect.width > 1 && rect.height > 1) {
            const sx = window.screenX, sy = window.screenY;
            const iw = window.innerWidth, ih = window.innerHeight;
            const blur = U.clampInt((D.settings || {}).bgBlur, 0, 24, 8);
            // Si no hay imagen que conservar (primer fotograma o tras reactivar),
            // se pide la captura completa aunque el escritorio no haya cambiado.
            const imgBefore = $('tb-img');
            const hasImage = !!(imgBefore && imgBefore.getAttribute('src'));
            const next = await inv('translucent-capture-frame', 'main', rect.left, rect.top, rect.width, rect.height, window.devicePixelRatio || 1, blur, !hasImage);
            if (my === gen && next && (mode === 'live' || mode === 'warm')) {
              if (next.suspended) {
                // La ventana se está ocultando o está minimizada: no tocar el
                // DOM; se sigue sondeando por si se vuelve a mostrar enseguida.
                sawUnchanged = true;
              } else if (next.unchanged && !next.img) {
                // El escritorio de atrás no cambió: no se decodifica ni se toca
                // la imagen; solo se actualiza la referencia de posición.
                sawUnchanged = true;
                const el = $('tb-img');
                if (el && el.getAttribute('src')) {
                  baseLeft = next.left; baseTop = next.top;
                  capX = sx; capY = sy; capW = iw; capH = ih;
                  lastLeft = null; lastTop = null;
                  applyPosition();
                }
              } else if (next.img) {
                await new Promise((resolve) => {
                  const im = new Image();
                  im.onload = () => resolve();
                  im.onerror = () => resolve();
                  im.src = next.img;
                });
                if (my === gen) {
                  const el = $('tb-img');
                  if (el) {
                    baseLeft = next.left; baseTop = next.top;
                    capX = sx; capY = sy; capW = iw; capH = ih;
                    el.style.width = next.width + 'px';
                    el.style.height = next.height + 'px';
                    el.style.display = 'block';
                    el.src = next.img;
                    // Alinearla ya con la posición actual de la ventana (pudo
                    // moverse durante la captura) antes de que se pinte.
                    lastLeft = null; lastTop = null;
                    applyPosition();
                  }
                }
              }
            }
          }
        }
      } catch (_) { /* la próxima vuelta reintenta */ }
      finally {
        unchangedStreak = sawUnchanged ? unchangedStreak + 1 : 0;
        lastFrameDone = performance.now();
        busy = false;
        // Si mientras tanto empezó otra activación (modo, blur, warm→live),
        // el pedido que quedó pendiente se atiende con la generación actual;
        // antes se perdía y el fondo podía quedarse sin actualizar.
        if (my === gen) scheduleNext();
        else if (mode !== 'off' && pending) requestFrame();
      }
    }

    async function begin(kind) {
      const my = ++gen;
      mode = kind;
      clearTimeout(warmTimeout); warmTimeout = null;
      pending = false;
      boostUntil = 0;
      if (!(await ensureExcluded(my))) {
        if (my === gen) mode = 'off';
        return;
      }
      if (my !== gen || mode !== kind) return;
      loopStart = performance.now();
      if (kind === 'live') startGeometryLoop();
      capture(my);
      if (kind === 'warm') {
        // Si nadie activa el modo en unos segundos, se suelta la exclusión.
        warmTimeout = setTimeout(() => { if (my === gen && mode === 'warm') cancelWarm(); }, 8000);
      }
    }

    function cancelWarm() {
      if (mode !== 'warm') return;
      gen++; mode = 'off';
      pending = false;
      clearTimeout(timer); timer = null;
      clearTimeout(warmTimeout); warmTimeout = null;
      clearImg();
      release();
    }

    function stopLive() {
      if (mode !== 'live') return;
      gen++; mode = 'off';
      pending = false;
      stopGeometryLoop();
      clearTimeout(timer); timer = null;
      clearTimeout(warmTimeout); warmTimeout = null;
      clearImg();
      release();
    }

    function setActive(flag) {
      if (flag) {
        if (mode === 'live') return;
        const now = performance.now();
        if (mode === 'warm' && excluded) {
          // Upgrade inmediato: la exclusión y la primera captura ya están
          // listas; se muestra ya mismo y se refresca en segundo plano. Si la
          // exclusión todavía no estaba lista se hace un begin('live') normal
          // (antes se cancelaba la exclusión recién pedida).
          const my = ++gen;
          mode = 'live';
          clearTimeout(warmTimeout); warmTimeout = null;
          pending = false;
          loopStart = now;
          boostUntil = now + 300;
          clearTimeout(timer); timer = null;
          applyPosition();
          startGeometryLoop();
          capture(my);
          return;
        }
        begin('live');
      } else {
        stopLive();
      }
    }

    function prewarm() {
      const s = D.settings || {};
      if (mode !== 'off' || !winVisible) return;
      if (U.clampInt(s.bgBlur, 0, 24, 8) <= 0) return;
      if (s.bgMode === 'translucent') return;
      begin('warm');
    }

    return { setActive, prewarm, cancelWarm, stopLive, kick };
  })();

  function updateBackdrop() {
    const s = D.settings || {};
    const blur = U.clampInt(s.bgBlur, 0, 24, 8);
    const want = s.bgMode === 'translucent' && blur > 0 && winVisible;
    Backdrop.setActive(want);
    if (!winVisible) Backdrop.cancelWarm();
  }

  let _visCheckBusy = false;
  async function refreshWindowVisible() {
    if (_visCheckBusy) return;
    _visCheckBusy = true;
    try {
      let v = false;
      try { v = await Bridge.isWindowVisible(); } catch (_) { v = true; }
      if (!v) {
        // Segunda lectura antes de pausar: evita falsos negativos mientras la
        // ventana se está mostrando (eso demoraba ~1 s la transparencia).
        await new Promise((r) => setTimeout(r, 160));
        try { v = await Bridge.isWindowVisible(); } catch (_) { v = true; }
      }
      if (v !== winVisible) {
        winVisible = v;
        updateBackdrop();
        if (window.AccessHCat) window.AccessHCat.refresh();
      }
    } finally { _visCheckBusy = false; }
  }

  let _maxTimer = null;
  async function refreshMaximizedClass() {
    try {
      const max = await Bridge.isWindowMaximized();
      document.body.classList.toggle('maximized', !!max);
    } catch (_) { /* sin backend */ }
  }

  // ── 4. Configuración ──────────────────────────────────────────────────────
  function setTog(id, on) {
    const e = $(id);
    if (!e) return;
    e.classList.toggle('on', !!on);
    e.setAttribute('aria-checked', on ? 'true' : 'false');
  }

  function applyCfg(s) {
    s = s || D.settings;
    applyAppearance(s);
    const accent = U.normalizeHex(s.accentColor) || U.DEFAULT_ACCENT;
    sv('s-ac', accent);
    sv('s-ac-hex', accent.toUpperCase());
    sv('s-ac-hue', Math.round(U.hexToHsl(accent).h));
    document.querySelectorAll('#accent-presets .preset').forEach((p) => p.classList.toggle('on', U.normalizeHex(p.dataset.accent) === accent));
    sv('s-profile', s.colorProfile);
    sv('s-brightness', s.uiBrightness);
    sv('s-sz', s.iconSize);
    sv('s-bw', s.borderWidth);
    sv('s-fw-sz', s.folderIconSize);
    sv('s-fw-color', s.fwColorStyle);
    sv('s-fs-color', s.fsColorStyle);
    sv('s-fw-opacity', s.fwBgOpacity);
    sv('s-fs-opacity', s.fsBgOpacity);
    sv('s-fold-btn-style', s.folderBtnStyle);
    sv('s-hk', s.hotkey || 'Alt+Space');
    sv('s-dl', s.startDelay ?? 120);
    sv('s-lang', LANG);
    sv('s-bgimg-bright', s.bgImageBrightness);
    sv('s-bg-trans', s.bgTransparency);
    sv('s-bg-blur', s.bgBlur);
    setTog('s-anim', s.animations !== false);
    setTog('s-nm', s.showNames !== false);
    setTog('s-badges', s.showBadges !== false);
    setTog('s-hide-bloat', s.hideBloatware !== false);
    setTog('s-au', !!s.autoStart);
    setTog('s-mn', !!s.startMinimized);
    setTog('s-hide-ads', s.hideAds === true);
    txt('size-lbl', s.iconSize + 'px');
    txt('bw-lbl', s.borderWidth + 'px');
    txt('fw-sz-lbl', s.folderIconSize + 'px');
    txt('fw-opacity-lbl', Math.round((s.fwBgOpacity ?? 0.18) * 100) + '%');
    txt('fs-opacity-lbl', Math.round((s.fsBgOpacity ?? 0.18) * 100) + '%');
    $('fw-opacity-row').style.display = s.fwColorStyle === 'windowbg' ? '' : 'none';
    $('fs-opacity-row').style.display = s.fsColorStyle === 'windowbg' ? '' : 'none';
    css('--iz', s.iconSize + 'px');
    css('--fiz', s.folderIconSize + 'px');
    css('--bw', s.borderWidth + 'px');
    updateProfileDesc();
    updateBgUi();
    applyGridAlign(s.gridAlign);
    applyFwGridAlign(s.fwGridAlign);
    applyFsColorStyle();
    if (fwFolderId) applyFwColorStyle();
    if (window.AccessHCat) window.AccessHCat.refresh();
  }

  function readSettingsFromControls() {
    const s = D.settings;
    const acc = U.normalizeHex($('s-ac').value);
    if (acc) s.accentColor = acc;
    s.colorProfile = PROFILES.includes($('s-profile').value) ? $('s-profile').value : 'original';
    s.uiBrightness = U.clampInt($('s-brightness').value, 60, 140, 100);
    s.iconSize = U.clampInt($('s-sz').value, 40, 96, 64);
    s.borderWidth = U.clampInt($('s-bw').value, 0, 6, 2);
    s.showNames = $('s-nm').classList.contains('on');
    s.showBadges = $('s-badges').classList.contains('on');
    s.hideBloatware = $('s-hide-bloat').classList.contains('on');
    s.hideAds = $('s-hide-ads').classList.contains('on');
    s.animations = $('s-anim').classList.contains('on');
    s.fwColorStyle = FW_STYLES.includes($('s-fw-color').value) ? $('s-fw-color').value : 'border';
    s.fsColorStyle = FS_STYLES.includes($('s-fs-color').value) ? $('s-fs-color').value : 'none';
    s.fwBgOpacity = U.clampNumber($('s-fw-opacity').value, 0.03, 0.6, 0.18);
    s.fsBgOpacity = U.clampNumber($('s-fs-opacity').value, 0.03, 0.6, 0.18);
    s.folderIconSize = U.clampInt($('s-fw-sz').value, 28, 96, 64);
    s.autoStart = $('s-au').classList.contains('on');
    s.startMinimized = $('s-mn').classList.contains('on');
    s.startDelay = U.clampInt($('s-dl').value, 0, 600, 120);
    s.folderBtnStyle = FOLD_BTN_STYLES.includes($('s-fold-btn-style').value) ? $('s-fold-btn-style').value : 'dot';
    s.bgImageBrightness = U.clampInt($('s-bgimg-bright').value, 20, 150, 100);
    s.bgTransparency = U.clampInt($('s-bg-trans').value, 0, 85, 12);
    s.bgBlur = U.clampInt($('s-bg-blur').value, 0, 24, 8);
    return s;
  }

  function previewFromControls() {
    const s = readSettingsFromControls();
    updateLiveLabels();
    pulseBgInstant(160);
    applyAppearance(s);
    applyFsColorStyle();
    if (fwFolderId) applyFwColorStyle();
  }

  function gridSignature(s) {
    return [s.iconSize, s.borderWidth, s.showNames, s.showBadges, s.folderIconSize, s.gridAlign, s.fwGridAlign, s.folderBtnStyle].join('|');
  }

  let _savingCfg = false;
  async function saveCfg(silent = true) {
    if (_savingCfg) { setTimeout(() => saveCfg(silent), 60); return; }
    _savingCfg = true;
    try {
      const s = readSettingsFromControls();
      const sig = gridSignature(s);
      const gridChanged = sig !== _gridSig;
      applyCfg(s);
      // Cambios de fondo, acento o brillo no reconstruyen las tarjetas: así el
      // cambio se ve al instante y sin parpadeos.
      if (gridChanged) {
        _gridSig = sig;
        renderGrid({ animate: false });
        if (fwFolderId) renderFolderWindow({ animate: false });
      }
      await inv('save-data', D);

      const hk = (s.hotkey || '').trim();
      if (hk !== _hotkeyApplied) {
        let ok = false;
        try { ok = await inv('update-hotkey', hk); } catch (_) { ok = false; }
        _hotkeyApplied = hk;
        if (!ok) showToast(t('hotkeyFailed'));
      }
      if (_autostartApplied.enabled !== s.autoStart || _autostartApplied.delay !== s.startDelay) {
        let ok = false;
        try { ok = await inv('set-autostart', s.autoStart, s.startDelay); } catch (_) { ok = false; }
        if (ok) _autostartApplied = { enabled: s.autoStart, delay: s.startDelay };
        else if (s.autoStart) showToast(t('taskError'));
      }
      if (!silent) showToast(t('configSaved'));
    } finally {
      _savingCfg = false;
    }
  }

  function syncAccentControls() {
    const a = U.normalizeHex(D.settings.accentColor) || U.DEFAULT_ACCENT;
    const color = $('s-ac'); if (color) color.value = a;
    const hx = $('s-ac-hex'); if (hx && document.activeElement !== hx) hx.value = a.toUpperCase();
    const hue = $('s-ac-hue'); if (hue) { hue.value = Math.round(U.hexToHsl(a).h); hue.classList.add('slid-hue'); }
    document.querySelectorAll('#accent-presets .preset').forEach((p) => p.classList.toggle('on', U.normalizeHex(p.dataset.accent) === a));
  }

  function setAccent(hex, persist) {
    const n = U.normalizeHex(hex);
    if (!n) return;
    D.settings.accentColor = n;
    syncAccentControls();
    applyAppearance(D.settings);
    if (persist) saveCfg(true);
  }

  function setAccentFromHue(h) {
    const cur = U.hexToHsl(D.settings.accentColor || U.DEFAULT_ACCENT);
    const s = cur.s < 0.05 ? 0.65 : cur.s;
    const l = cur.l < 0.08 ? 0.45 : cur.l > 0.92 ? 0.55 : cur.l;
    D.settings.accentColor = U.hslToHex(Number(h) || 0, s, l);
    syncAccentControls();
    const hue = $('s-ac-hue'); if (hue) { hue.value = Math.round(Number(h) || 0); }
    applyAppearance(D.settings);
  }

  function setBgMode(mode) {
    if (!BG_MODES.includes(mode)) return;
    D.settings.bgMode = mode;
    // Inmediato: dataset.bg, variables CSS y captura (si estaba precargada en
    // "warm" se reutiliza al instante). El guardado no reconstruye el grid.
    applyAppearance(D.settings);
    updateBgUi();
    saveCfg(true);
    if (mode === 'image' && !U.isImageDataUrl(D.settings.bgImage)) {
      setTimeout(() => { const f = $('bg-file'); if (f) f.click(); }, 60);
    }
  }

  // ── 5. Paneles, grid y selección ──────────────────────────────────────────
  const PMAP = { fold: 'fp-fold', add: 'fp-add' };
  const BMAP = { fold: 'btn-fold', add: 'btn-add' };

  function togglePanel(name) {
    if (name === 'cfg') { toggleConfig(); return; }
    if (!PMAP[name]) return;
    if (openPnl === name) { closeAllPanels(); return; }
    closeAllPanels();
    openPnl = name;
    $('fp-bd').classList.add('show');
    $(PMAP[name]).classList.add('show');
    const btn = $(BMAP[name]);
    if (btn) btn.classList.add('on');
    if (name === 'fold') renderFoldNav();
    if (name === 'add') initAddPanel();
  }

  function closeAllPanels() {
    openPnl = null;
    $('fp-bd').classList.remove('show');
    Object.values(PMAP).forEach((id) => { const e = $(id); if (e) e.classList.remove('show'); });
    Object.values(BMAP).forEach((id) => { const e = $(id); if (e) e.classList.remove('on'); });
  }

  // ── Configuración: modal centrado con pestañas (estilo Crimson.Hov) ───────
  function setCfgTab(name) {
    const tab = CFG_TABS.includes(name) ? name : 'general';
    activeCfgTab = tab;
    const mo = $('mo-cfg');
    if (!mo) return;
    mo.querySelectorAll('.tab-edge').forEach((b) => {
      const on = b.dataset.cfgTab === tab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
    mo.querySelectorAll('.cfg-pane').forEach((pane) => {
      const on = pane.dataset.cfgPane === tab;
      pane.hidden = !on;
      if (on) {
        // Reinicia la animación corta de entrada de la pestaña.
        pane.classList.remove('tab-pane');
        void pane.offsetWidth;
        pane.classList.add('tab-pane');
      }
    });
    const scroller = mo.querySelector('.cfg-scroll') || mo.querySelector('.config-modal-card');
    if (scroller) scroller.scrollTop = 0;
    if (tab === 'about') renderAboutDynamic();
  }

  function openConfig(tab) {
    const mo = $('mo-cfg');
    if (!mo) return;
    closeAllPanels();
    hideCtx();
    setCfgTab(tab || activeCfgTab || 'general');
    applyCfg(D.settings);
    mo.classList.add('show');
    const btn = $('btn-cfg');
    if (btn) btn.classList.add('on');
    inv('get-assets-path').then((p) => txt('ap-lbl', p)).catch(() => {});
    setTimeout(() => {
      // Foco en el diálogo (sin resaltar una pestaña concreta): Tab lleva a la X,
      // a las pestañas y a los controles; las flechas cambian de pestaña.
      const card = mo.querySelector('.config-modal-card');
      if (card && !card.contains(document.activeElement)) card.focus({ preventScroll: true });
    }, 80);
  }

  function closeConfig() {
    const mo = $('mo-cfg');
    if (!mo) return;
    mo.classList.remove('show');
    const btn = $('btn-cfg');
    if (btn) btn.classList.remove('on');
    Backdrop.cancelWarm();
  }

  function toggleConfig(tab) {
    const mo = $('mo-cfg');
    if (mo && mo.classList.contains('show') && !tab) { closeConfig(); return; }
    openConfig(tab || activeCfgTab || 'general');
  }

  function ensureGridOrder() {
    if (!D.settings.gridOrder) D.settings.gridOrder = [];
    const valid = new Set();
    for (const f of D.folders) valid.add('f:' + f.id);
    for (const a of D.apps) if (!a.folderId) valid.add(a.id);
    D.settings.gridOrder = D.settings.gridOrder.filter((id) => valid.has(id));
    for (const id of valid) if (!D.settings.gridOrder.includes(id)) D.settings.gridOrder.push(id);
    // La selección solo conserva apps existentes.
    const ids = new Set(D.apps.map((a) => a.id));
    sel = new Set([...sel].filter((id) => ids.has(id)));
  }

  function createAppCard(app, opts = {}) {
    const inFw = opts.inFw === true;
    const showNames = D.settings.showNames !== false;
    const showBadges = D.settings.showBadges !== false;
    const selected = !inFw && sel.has(app.id);
    const card = mk('div', 'acard' + (selected ? ' sel' : ''));
    card.dataset.id = app.id;
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.draggable = true;

    if (!inFw) {
      card.addEventListener('dragstart', (e) => onCardDragStart(e, 'app', app.id));
      card.addEventListener('dragend', onCardDragEnd);
      card.addEventListener('dragover', (e) => onCardDragOver(e, card));
      card.addEventListener('dragleave', (e) => onCardDragLeave(e, card));
      card.addEventListener('drop', (e) => onCardDrop(e, 'app', app.id));
    }

    let clicks = 0, timer = null, wasDrag = false;
    card.addEventListener('dragstart', () => { wasDrag = true; });
    card.addEventListener('dragend', () => { setTimeout(() => { wasDrag = false; }, 120); });
    card.addEventListener('click', (e) => {
      if (wasDrag) { wasDrag = false; return; }
      if (!inFw && (e.ctrlKey || e.shiftKey)) { toggleSelect(app.id, card); return; }
      clicks++;
      clearTimeout(timer);
      if (clicks >= 3) { clicks = 0; doLaunch(app, true); return; }
      timer = setTimeout(() => { const c = clicks; clicks = 0; if (c >= 1) doLaunch(app, false); }, 280);
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doLaunch(app, e.shiftKey); }
    });
    card.addEventListener('contextmenu', (e) => {
      e.preventDefault(); e.stopPropagation();
      openAppCtx(app, e);
    });

    let badge = '';
    if (app.alwaysAdmin) badge += '<div class="cbadge b-admin">ADMIN</div>';
    if (showBadges) {
      const map = { steam: 'b-steam', epic: 'b-epic', msstore: 'b-msstore', xbox: 'b-xbox', extras: 'b-extras' };
      if (map[app.source]) {
        const label = app.source === 'msstore' ? 'STORE' : app.source.toUpperCase();
        badge += `<div class="cbadge ${map[app.source]}">${label}</div>`;
      }
    }
    const ico = U.isImageDataUrl(app.iconDataUrl)
      ? `<img src="${esc(app.iconDataUrl)}" alt="" draggable="false">`
      : '<div class="ico-empty"></div>';
    const nameHtml = showNames ? `<div class="aname" title="${esc(app.name)}">${esc(app.name)}</div>` : '';
    const selDot = inFw ? '' : '<span class="seldot" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="5 12.5 10 17.5 19 7"/></svg></span>';
    card.innerHTML = `${selDot}<div class="hint3x">×3 admin</div>${badge}${ico}${nameHtml}`;
    card.setAttribute('aria-label', app.name || '');
    return card;
  }

  function createFolderCard(f) {
    const ct = D.apps.filter((a) => a.folderId === f.id).length;
    const card = mk('div', 'fcard');
    card.dataset.id = 'f:' + f.id;
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', f.name || '');
    const fcol = f.color && f.color !== 'transparent' ? safeColor(f.color, '') : null;
    if (fcol) card.style.setProperty('--fcard-hc', U.rga(fcol, 0.45));
    card.draggable = true;
    card.addEventListener('dragstart', (e) => onCardDragStart(e, 'folder', f.id));
    card.addEventListener('dragend', onCardDragEnd);
    card.addEventListener('dragover', (e) => onCardDragOver(e, card));
    card.addEventListener('dragleave', (e) => onCardDragLeave(e, card));
    card.addEventListener('drop', (e) => onCardDrop(e, 'folder', f.id));
    const isFn = f.type === 'function';
    const open = () => { if (isFn) launchFunctionApps(f.id); else openFolderWindow(f.id); };
    card.addEventListener('click', open);
    card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    card.addEventListener('contextmenu', (e) => {
      e.preventDefault(); e.stopPropagation();
      ctxFolderObj = f; showCtx('ctx-fold', e);
    });

    const hasColor = !!fcol;
    const borderColor = hasColor ? fcol : 'var(--ac)';
    const borderStyle = `var(--bw) solid ${borderColor}`;
    const shadowStyle = hasColor ? `0 0 0 1px ${U.rga(fcol, 0.3)}` : '0 0 0 1px var(--acg)';
    let icoHtml;
    if (U.isImageDataUrl(f.imageData)) {
      icoHtml = `<div class="fcard-ico" style="padding:0;border:${borderStyle};box-shadow:${shadowStyle};background:transparent">
        <img src="${esc(f.imageData)}" style="width:100%;height:100%;object-fit:cover;border-radius:8px;" draggable="false" alt=""></div>`;
    } else {
      const prevApps = D.apps.filter((a) => a.folderId === f.id).slice(0, 4);
      if (prevApps.length) {
        const cells = [];
        for (let pi = 0; pi < 4; pi++) {
          const pa = prevApps[pi];
          if (pa && U.isImageDataUrl(pa.iconDataUrl)) cells.push(`<img src="${esc(pa.iconDataUrl)}" draggable="false" alt="" title="${esc(pa.name)}">`);
          else cells.push('<div class="fp-empty"></div>');
        }
        icoHtml = `<div class="fcard-preview" style="border:${borderStyle};box-shadow:${shadowStyle}">${cells.join('')}</div>`;
      } else {
        const bgColor = hasColor ? U.rga(fcol, 0.12) : 'var(--bg3)';
        const iconColor = hasColor ? fcol : 'var(--txm)';
        icoHtml = `<div class="fcard-ico" style="background:${bgColor};border:${borderStyle};box-shadow:${shadowStyle}">
          <svg width="44%" height="44%" viewBox="0 0 24 24" fill="none" stroke="${iconColor}" stroke-width="1.5" stroke-linejoin="round">
            <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg></div>`;
      }
    }
    const fnBadge = isFn ? '<div class="fcard-badge b-fn">FN</div>' : '';
    card.innerHTML = `${fnBadge}${icoHtml}<div class="aname">${esc(f.name)}<span style="color:var(--txd);font-size:9px"> (${ct})</span></div>`;
    return card;
  }

  function renderGrid(opts = {}) {
    const g = $('grid'), em = $('empty');
    const animate = opts.animate !== false && motionOK();
    g.classList.toggle('no-anim', !animate);
    const q = ($('tb-search').value || '').toLowerCase().trim();
    const frag = document.createDocumentFragment();
    let idx = 0;
    applyGridAlign(D.settings.gridAlign || 'left');

    const addApp = (app) => {
      const card = createAppCard(app);
      if (animate) card.style.setProperty('--i', Math.min(idx, 22));
      idx++;
      frag.appendChild(card);
    };

    if (q) {
      const list = D.apps.filter((a) => a.name.toLowerCase().includes(q) && (folderFilter === null || a.folderId === folderFilter));
      list.forEach(addApp);
    } else if (folderFilter === null) {
      ensureGridOrder();
      for (const itemId of D.settings.gridOrder) {
        if (itemId.startsWith('f:')) {
          const f = D.folders.find((x) => x.id === itemId.slice(2));
          if (!f) continue;
          const card = createFolderCard(f);
          if (animate) card.style.setProperty('--i', Math.min(idx, 22));
          idx++;
          frag.appendChild(card);
        } else {
          const app = D.apps.find((a) => a.id === itemId);
          if (app) addApp(app);
        }
      }
    } else {
      D.apps.filter((a) => a.folderId === folderFilter).forEach(addApp);
    }

    g.replaceChildren(frag);
    em.style.display = g.children.length ? 'none' : 'flex';
    updMbar();
  }

  function toggleSelect(id, card) {
    if (sel.has(id)) { sel.delete(id); card.classList.remove('sel'); }
    else { sel.add(id); card.classList.add('sel'); }
    updMbar();
  }

  function updMbar() {
    const n = sel.size;
    txt('mc', n);
    $('mbar').classList.toggle('show', n > 0);
  }

  function clearSel() {
    sel.clear();
    document.querySelectorAll('.acard.sel').forEach((c) => c.classList.remove('sel'));
    updMbar();
  }

  function setFolderFilter(fid) {
    folderFilter = fid;
    const bar = $('folder-view-bar');
    if (fid) {
      const f = D.folders.find((x) => x.id === fid);
      if (!f) { folderFilter = null; }
    }
    if (folderFilter) {
      const f = D.folders.find((x) => x.id === folderFilter);
      if (f && bar) {
        txt('fview-name', f.name);
        const ct = D.apps.filter((a) => a.folderId === f.id).length;
        txt('fview-ct', `(${ct})`);
        bar.classList.add('show');
      }
    } else if (bar) bar.classList.remove('show');
    renderGrid();
    applyFsColorStyle();
    renderFoldNav();
    closeAllPanels();
  }

  function renderFoldNav() {
    const list = $('fold-list');
    list.innerHTML = '';
    const sorted = [...D.folders.filter((f) => f.type === 'function'), ...D.folders.filter((f) => f.type !== 'function')];
    const btnStyle = D.settings.folderBtnStyle || 'dot';
    for (const f of sorted) {
      const ct = D.apps.filter((a) => a.folderId === f.id).length;
      const isFn = f.type === 'function';
      const e = mk('div', 'fnav' + (folderFilter === f.id ? ' on' : ''));
      e.tabIndex = 0;
      e.setAttribute('role', 'button');
      const select = () => setFolderFilter(f.id);
      e.addEventListener('click', select);
      e.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); select(); } });
      e.addEventListener('contextmenu', (ev) => { ev.preventDefault(); ev.stopPropagation(); ctxFolderObj = f; showCtx('ctx-fold', ev); });
      const col = f.color && f.color !== 'transparent' ? safeColor(f.color, '') : null;
      if (btnStyle === 'border' && col) {
        e.style.borderLeft = `3px solid ${col}`;
        e.style.paddingLeft = '11px';
      } else if (btnStyle === 'fill' && col) {
        e.style.background = U.rga(col, 0.13);
        e.style.borderLeft = `3px solid ${col}`;
        e.style.paddingLeft = '11px';
      }
      const dotHtml = btnStyle === 'dot' ? `<div class="fdot" style="background:${col || 'var(--txd)'}"></div>` : '';
      const fnBadge = isFn ? '<span style="display:inline-block;font-size:8px;font-weight:800;padding:1px 4px;border-radius:3px;background:var(--acg);color:#ffd0d0;line-height:1.2;margin-right:4px">FN</span>' : '';
      const safeName = esc(f.name);
      e.innerHTML = `${dotHtml}<span class="fname" title="${safeName}">${fnBadge}${safeName}</span><span class="fct">(${ct})</span>`;
      list.appendChild(e);
    }
    const allEl = $('fnav-all');
    if (allEl) allEl.className = 'fnav' + (folderFilter === null ? ' on' : '');
    txt('fn-all-ct', `(${D.apps.length})`);
  }

  // ── 6. Arrastrar y soltar, merge de apps en carpeta ───────────────────────
  function onCardDragStart(e, type, id) {
    dragId = id; dragType = type; _dragDropPending = true;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
    const card = e.target;
    setTimeout(() => { if (card && card.classList) card.classList.add('dragging'); }, 0);
  }

  function onCardDragEnd(e) {
    const card = e.target;
    if (card && card.classList) card.classList.remove('dragging');
    document.querySelectorAll('.drag-over').forEach((el) => el.classList.remove('drag-over'));
    clearMerge();
    setTimeout(() => { dragId = null; dragType = null; _dragDropPending = false; }, 50);
  }

  function clearMerge() {
    clearTimeout(_mergeTimer); _mergeTimer = null;
    if (_mergeTargetCard) _mergeTargetCard.classList.remove('merge-pending', 'drag-over');
    _mergeTargetCard = null; _mergeTargetId = null; _mergeCompleted = false;
    _mergePendingSrcId = null; _mergePendingTgtId = null;
    const prev = $('folder-preview');
    if (prev) prev.classList.remove('show');
  }

  function onCardDragOver(e, card) {
    e.preventDefault(); e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    document.querySelectorAll('.drag-over').forEach((el) => { if (el !== card) el.classList.remove('drag-over'); });
    card.classList.add('drag-over');

    const targetId = card.dataset.id;
    if (dragType === 'app' && targetId && !targetId.startsWith('f:') && targetId !== dragId) {
      if (_mergeTargetId !== targetId) {
        clearMerge();
        _mergeTargetCard = card; _mergeTargetId = targetId;
        const capturedSrcId = dragId;
        const capturedTgtId = targetId;
        _mergeTimer = setTimeout(() => {
          if (!capturedSrcId || !capturedTgtId || capturedSrcId === capturedTgtId) return;
          const srcApp = D.apps.find((a) => a.id === capturedSrcId);
          const tgtApp = D.apps.find((a) => a.id === capturedTgtId);
          if (!srcApp || !tgtApp) return;
          _mergeCompleted = true;
          dragId = null; dragType = null; _dragDropPending = false;
          card.classList.add('merge-pending');
          _mergePendingSrcId = capturedSrcId;
          _mergePendingTgtId = capturedTgtId;
          const prev = $('folder-preview'), circle = $('fp-circle'), label = $('fp-label');
          const srcIco = U.isImageDataUrl(srcApp.iconDataUrl) ? `<img src="${esc(srcApp.iconDataUrl)}" draggable="false" alt="">` : '<div class="fp-e"></div>';
          const tgtIco = U.isImageDataUrl(tgtApp.iconDataUrl) ? `<img src="${esc(tgtApp.iconDataUrl)}" draggable="false" alt="">` : '<div class="fp-e"></div>';
          circle.innerHTML = `${srcIco}${tgtIco}<div class="fp-e"></div><div class="fp-e"></div>`;
          const defaultName = `${srcApp.name.slice(0, 12)} ${t('folderAnd')} ${tgtApp.name.slice(0, 12)}`;
          label.textContent = defaultName;
          const cardRect = card.getBoundingClientRect();
          prev.style.left = Math.max(8, cardRect.left + cardRect.width / 2 - 49) + 'px';
          prev.style.top = Math.max(48, cardRect.top - 128) + 'px';
          prev.classList.add('show');
        }, 1500);
      }
    } else if (_mergeTargetId && _mergeTargetId !== targetId) {
      clearMerge();
    }
  }

  function onCardDragLeave(e, card) {
    if (!card.contains(e.relatedTarget)) {
      card.classList.remove('drag-over');
      if (_mergeTargetCard === card) clearMerge();
    }
  }

  async function onCardDrop(e, targetType, targetId) {
    e.preventDefault(); e.stopPropagation();
    document.querySelectorAll('.drag-over').forEach((el) => el.classList.remove('drag-over'));
    const srcId = dragId || e.dataTransfer.getData('text/plain');
    const srcType = dragType;

    if (_mergeCompleted) {
      const srcApp = D.apps.find((a) => a.id === _mergePendingSrcId);
      const tgtApp = D.apps.find((a) => a.id === _mergePendingTgtId);
      if (srcApp && tgtApp) {
        const fid = gid();
        const defaultName = `${srcApp.name.slice(0, 12)} ${t('folderAnd')} ${tgtApp.name.slice(0, 12)}`;
        D.folders.push({ id: fid, name: defaultName, color: FCOLS[1] });
        srcApp.folderId = fid; tgtApp.folderId = fid;
        ensureGridOrder();
        await inv('save-data', D);
        renderGrid(); renderFoldNav();
        showToast(`"${defaultName}" · ${t('folderCreated')}`);
      }
      const prev = $('folder-preview'); if (prev) prev.classList.remove('show');
      clearMerge(); dragId = null; dragType = null; _dragDropPending = false;
      return;
    }

    clearMerge();
    dragId = null; dragType = null; _dragDropPending = false;
    if (!srcId || srcId === targetId) return;

    if (srcType === 'app' && targetType === 'folder') {
      const app = D.apps.find((a) => a.id === srcId);
      if (app) {
        const fId = targetId.startsWith('f:') ? targetId.slice(2) : targetId;
        if (app.folderId === fId) return;
        app.folderId = fId;
        ensureGridOrder();
        await inv('save-data', D);
        renderGrid();
        if (fwFolderId) renderFolderWindow();
        showToast(t('movedToFolder'));
      }
      return;
    }

    ensureGridOrder();
    const go = D.settings.gridOrder;
    let srcKey = srcId;
    if (srcType === 'folder' && !srcKey.startsWith('f:')) srcKey = 'f:' + srcKey;
    let tgtKey = targetId;
    if (targetType === 'folder' && !tgtKey.startsWith('f:')) tgtKey = 'f:' + tgtKey;
    const fromIdx = go.indexOf(srcKey);
    const toIdx = go.indexOf(tgtKey);
    if (fromIdx !== -1 && toIdx !== -1 && fromIdx !== toIdx) {
      const [moved] = go.splice(fromIdx, 1);
      go.splice(toIdx, 0, moved);
      await inv('save-data', D);
      renderGrid();
      if (fwFolderId) renderFolderWindow({ animate: false });
    }
  }

  function initGlobalDrop() {
    const grid = $('grid'), wrap = $('wrap');
    [grid, wrap].forEach((el) => {
      if (!el) return;
      el.addEventListener('dragover', (e) => {
        const srcId = dragId;
        const a = srcId ? D.apps.find((x) => x.id === srcId) : null;
        if (!a || !a.folderId) return;
        const folder = D.folders.find((f) => f.id === a.folderId);
        const isFn = folder && folder.type === 'function';
        if (isFn || folderFilter !== null || fwFolderId === null) return;
        if (e.target.closest('.acard,.fcard')) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
      });
      el.addEventListener('drop', async (e) => {
        if (e.target.closest('.acard,.fcard')) return;
        e.preventDefault();
        const srcId = dragId || e.dataTransfer.getData('text/plain');
        dragId = null; dragType = null; _dragDropPending = false;
        if (!srcId) return;
        const a = D.apps.find((x) => x.id === srcId);
        if (a && a.folderId) {
          const folder = D.folders.find((f) => f.id === a.folderId);
          const isFn = folder && folder.type === 'function';
          if (isFn || folderFilter !== null || fwFolderId === null) return;
          a.folderId = null;
          ensureGridOrder();
          await inv('save-data', D);
          if (fwFolderId) renderFolderWindow();
          renderGrid();
          showToast(t('movedToStart'));
        }
      });
    });
  }

  // ── 7. Ventana de carpeta flotante ────────────────────────────────────────
  let _fwIdleTimer = null;
  const FW_IDLE_MS = 60000;

  function resetFwIdle() {
    clearTimeout(_fwIdleTimer);
    if (!fwFolderId) return;
    _fwIdleTimer = setTimeout(() => { if (fwFolderId) closeFolderWindow(); }, FW_IDLE_MS);
  }

  function applyFwColorStyle() {
    const fw = $('fw'), hdr = $('fw-hdr'), dot = $('fw-color-dot');
    if (!fw || !hdr) return;
    const f = D.folders.find((x) => x.id === fwFolderId);
    const color = f && f.color && f.color !== 'transparent' ? safeColor(f.color, '') : null;
    const style = D.settings.fwColorStyle || 'border';

    fw.style.border = '1px solid var(--bo2)';
    fw.style.boxShadow = '0 26px 80px rgba(0,0,0,.78), 0 0 0 1px rgba(0,0,0,.4)';
    fw.style.background = 'var(--panel-bg)';
    hdr.style.background = 'var(--card-bg)';
    hdr.style.borderBottom = '1px solid var(--bo)';
    if (dot) { dot.style.display = 'none'; dot.style.background = ''; dot.style.boxShadow = ''; }
    if (!color || style === 'none') return;

    if (style === 'border') {
      fw.style.border = `2px solid ${color}`;
      fw.style.boxShadow = `0 26px 80px rgba(0,0,0,.78), 0 0 0 1px ${U.rga(color, 0.3)}`;
    } else if (style === 'dot') {
      if (dot) {
        dot.style.display = 'block';
        dot.style.background = color;
        dot.style.boxShadow = `0 0 6px ${color}`;
      }
    } else if (style === 'header') {
      hdr.style.background = U.rga(color, 0.25);
      hdr.style.borderBottom = `2px solid ${U.rga(color, 0.5)}`;
    } else if (style === 'windowbg') {
      const opacity = D.settings.fwBgOpacity ?? 0.18;
      fw.style.border = `1px solid ${U.rga(color, 0.4)}`;
      fw.style.background = U.rga(color, opacity);
      hdr.style.background = U.rga(color, Math.min(opacity + 0.1, 0.4));
      hdr.style.borderBottom = `1px solid ${U.rga(color, 0.3)}`;
    }
  }

  function openFolderWindow(fid) {
    fwFolderId = fid;
    const fw = $('fw');
    fw.style.opacity = '';
    fw.style.pointerEvents = '';
    renderFolderWindow();
    fw.classList.add('show');
    applyFwColorStyle();
    resetFwIdle();
  }

  function closeFolderWindow() {
    clearTimeout(_fwIdleTimer);
    const fw = $('fw');
    if (!fw) return;
    fw.classList.remove('show', 'dragging');
    fw.style.pointerEvents = '';
    fw.style.opacity = '';
    fwFolderId = null;
    delete fw.dataset.dragged;
  }

  function clampFolderWindow() {
    const fw = $('fw');
    if (!fw || !fw.classList.contains('show')) return;
    const r = fw.getBoundingClientRect();
    const margin = 12;
    if (fw.dataset.dragged) {
      const left = Math.min(Math.max(margin, r.left), Math.max(margin, window.innerWidth - r.width - margin));
      const top = Math.min(Math.max(48, r.top), Math.max(48, window.innerHeight - r.height - margin));
      fw.style.left = left + 'px';
      fw.style.top = top + 'px';
      fw.style.transform = 'none';
    } else {
      const maxTop = Math.max(48, window.innerHeight - r.height - margin);
      if (r.top > maxTop) fw.style.top = maxTop + 'px';
    }
  }

  function startEditFwTitle() {
    if (!fwFolderId) return;
    const titleEl = $('fw-ttl');
    if (!titleEl) return;
    const f = D.folders.find((x) => x.id === fwFolderId);
    if (!f) return;
    const inp = document.createElement('input');
    inp.id = 'fw-title-input';
    inp.type = 'text';
    inp.maxLength = 80;
    inp.value = f.name;
    titleEl.replaceWith(inp);
    inp.focus(); inp.select();
    let done = false;
    async function finishEdit(save) {
      if (done) return;
      done = true;
      if (save) {
        const newName = inp.value.trim().slice(0, 80);
        if (newName && newName !== f.name) {
          f.name = newName;
          await inv('save-data', D);
          renderFoldNav(); renderGrid({ animate: false });
        }
      }
      const span = document.createElement('span');
      span.id = 'fw-ttl';
      span.title = LANG === 'en' ? 'Double click to edit' : 'Doble clic para editar';
      span.textContent = f.name;
      span.addEventListener('dblclick', startEditFwTitle);
      inp.replaceWith(span);
    }
    inp.addEventListener('blur', () => finishEdit(true));
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); inp.blur(); }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finishEdit(false); }
    });
  }

  function renderFolderWindow(opts = {}) {
    const fw = $('fw');
    const f = D.folders.find((x) => x.id === fwFolderId);
    if (!f) { fw.classList.remove('show'); return; }
    txt('fw-ttl', f.name);
    const icoEl = $('fw-ico');
    const fcol = f.color && f.color !== 'transparent' ? safeColor(f.color, '') : null;
    if (U.isImageDataUrl(f.imageData)) {
      icoEl.innerHTML = `<img src="${esc(f.imageData)}" draggable="false" alt="">`;
      icoEl.style.background = 'transparent';
    } else {
      const ic = fcol || 'var(--txm)';
      icoEl.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${ic}" stroke-width="2" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`;
      icoEl.style.background = fcol ? U.rga(fcol, 0.15) : 'var(--bg3)';
    }
    applyFwColorStyle();

    const g = $('fw-grid'), em = $('fw-empty');
    const animate = opts.animate !== false && motionOK();
    g.classList.toggle('no-anim', !animate);
    const apps = D.apps.filter((a) => a.folderId === fwFolderId);
    if (!apps.length) {
      g.replaceChildren();
      em.style.display = 'flex'; g.style.display = 'none';
      return;
    }
    em.style.display = 'none'; g.style.display = 'flex';
    const fwAlignMap = { left: 'flex-start', center: 'center', right: 'flex-end' };
    g.style.justifyContent = fwAlignMap[D.settings.fwGridAlign || 'left'];

    const fiz = D.settings.folderIconSize || D.settings.iconSize || 64;
    const cardW = fiz + 26, gap = 9, pad = 22;
    const idealCols = Math.min(8, Math.max(4, apps.length));
    const idealWidth = idealCols * cardW + (idealCols - 1) * gap + pad;
    const clampedWidth = Math.min(idealWidth, window.innerWidth - 32);
    fw.style.width = Math.max(290, clampedWidth) + 'px';
    if (!fw.dataset.dragged) {
      fw.style.left = '50%';
      fw.style.top = '';
      fw.style.transform = 'translateX(-50%)';
    }

    const frag = document.createDocumentFragment();
    let idx = 0;
    for (const app of apps) {
      const card = createAppCard(app, { inFw: true });
      if (animate) card.style.setProperty('--i', Math.min(idx, 22));
      idx++;
      card.addEventListener('dragstart', (e) => {
        dragId = app.id; dragType = 'app'; _dragDropPending = true;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', app.id);
        setTimeout(() => card.classList.add('dragging'), 0);
      });
      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
        document.querySelectorAll('.drag-over').forEach((el) => el.classList.remove('drag-over'));
        const wasId = app.id, wasFolderId = app.folderId;
        const folder = wasFolderId ? D.folders.find((x) => x.id === wasFolderId) : null;
        const isFn = folder && folder.type === 'function';
        setTimeout(async () => {
          if (_dragDropPending && dragId === wasId) {
            dragId = null; dragType = null; _dragDropPending = false;
            if (isFn) return;
            const a = D.apps.find((x) => x.id === wasId);
            if (a && a.folderId) {
              a.folderId = null;
              ensureGridOrder();
              await inv('save-data', D);
              renderFolderWindow();
              renderGrid();
              showToast(t('movedToStart'));
            }
          }
        }, 200);
      });
      card.addEventListener('dragover', (e) => { e.preventDefault(); card.classList.add('drag-over'); });
      card.addEventListener('dragleave', (e) => { if (!card.contains(e.relatedTarget)) card.classList.remove('drag-over'); });
      card.addEventListener('drop', async (e) => {
        e.preventDefault(); e.stopPropagation(); card.classList.remove('drag-over');
        _dragDropPending = false;
        const src = dragId || e.dataTransfer.getData('text/plain');
        dragId = null; dragType = null;
        if (!src || src === app.id) return;
        const srcApp = D.apps.find((x) => x.id === src);
        if (!srcApp) return;
        if (srcApp.folderId !== fwFolderId) {
          const folder = D.folders.find((x) => x.id === fwFolderId);
          if (folder && folder.type === 'function') return;
          srcApp.folderId = fwFolderId;
          ensureGridOrder();
          await inv('save-data', D);
          renderFolderWindow(); renderGrid({ animate: false });
          showToast(t('movedToFolder'));
          return;
        }
        const fromIdx = D.apps.findIndex((a) => a.id === src);
        const toIdx = D.apps.findIndex((a) => a.id === app.id);
        if (fromIdx !== -1 && toIdx !== -1) {
          const [moved] = D.apps.splice(fromIdx, 1);
          D.apps.splice(toIdx, 0, moved);
          await inv('save-data', D);
          renderFolderWindow({ animate: false });
          renderGrid({ animate: false });
        }
      });
      frag.appendChild(card);
    }
    g.replaceChildren(frag);
    clampFolderWindow();
  }

  function onFwDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  }

  async function onFwDrop(e) {
    e.preventDefault();
    const srcId = dragId || e.dataTransfer.getData('text/plain');
    const srcType = dragType;
    dragId = null; dragType = null; _dragDropPending = false;
    if (srcType === 'app' && srcId && fwFolderId) {
      const app = D.apps.find((a) => a.id === srcId);
      const folder = D.folders.find((f) => f.id === fwFolderId);
      if (app && folder && folder.type !== 'function' && app.folderId !== fwFolderId) {
        app.folderId = fwFolderId;
        ensureGridOrder();
        await inv('save-data', D);
        renderFolderWindow();
        renderGrid({ animate: false });
        showToast(t('movedToFolder'));
      }
    }
  }

  function makeDraggable(panel, handle) {
    handle.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || e.target.closest('button, input, [role="button"]')) return;
      e.preventDefault();
      const startX = e.clientX, startY = e.clientY;
      const r = panel.getBoundingClientRect();
      const ox = r.left, oy = r.top;
      panel.style.transform = 'none';
      panel.style.left = ox + 'px';
      panel.style.top = oy + 'px';
      if (panel.id === 'fw') {
        panel.dataset.dragged = '1';
        panel.classList.add('dragging');
      }
      function onMove(ev) {
        const pr = panel.getBoundingClientRect();
        const margin = 8;
        const topLimit = 46;
        const maxX = Math.max(margin, window.innerWidth - pr.width - margin);
        const maxY = Math.max(topLimit, window.innerHeight - pr.height - margin);
        const nx = Math.min(maxX, Math.max(margin, ox + ev.clientX - startX));
        const ny = Math.min(maxY, Math.max(topLimit, oy + ev.clientY - startY));
        panel.style.left = nx + 'px';
        panel.style.top = ny + 'px';
      }
      function onUp() {
        panel.classList.remove('dragging');
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        resetFwIdle();
      }
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });
  }

  function initFolderWindow() {
    const fw = $('fw'), hdr = $('fw-hdr'), ico = $('fw-ico'), ttl = $('fw-ttl');
    makeDraggable(fw, hdr);
    ['click', 'mousemove', 'scroll', 'dragover'].forEach((ev) => fw.addEventListener(ev, resetFwIdle, { passive: true }));
    $('fw-x').addEventListener('click', closeFolderWindow);
    ico.addEventListener('click', openFwImagePicker);
    ico.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openFwImagePicker(); } });
    ttl.addEventListener('dblclick', startEditFwTitle);
    $('fw-img-input').addEventListener('change', onFwImageSelected);
    $('fw-grid').addEventListener('dragover', onFwDragOver);
    $('fw-grid').addEventListener('drop', onFwDrop);
  }

  function openFwImagePicker() {
    if (!fwFolderId) return;
    $('fw-img-input').click();
  }

  async function onFwImageSelected(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file || !fwFolderId) return;
    try {
      const dataUrl = await processImageFile(file, { maxDim: 1024, maxBytes: 1500000, jpeg: false });
      const f = D.folders.find((x) => x.id === fwFolderId);
      if (f) {
        f.imageData = dataUrl;
        await inv('save-data', D);
        renderGrid({ animate: false });
        renderFolderWindow({ animate: false });
      }
    } catch (err) {
      showToast(err && err.message === 'big' ? t('bgImageTooBig') : t('bgImageBad'));
    }
  }

  // ── 8. Lanzamiento y multiselección ───────────────────────────────────────
  function isLocalPath(p) {
    if (!p) return false;
    const l = p.toLowerCase();
    if (l.startsWith('shell:') || l.startsWith('steam://') || l.startsWith('com.epicgames.launcher://')) return false;
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(p)) return false;
    if (l.endsWith('.msc') || l.endsWith('.cpl')) return false;
    return true;
  }

  async function doLaunch(app, asAdmin) {
    if (app.exePath && isLocalPath(app.exePath)) {
      let exists = true;
      try { exists = await inv('check-app-exists', app.exePath); } catch (_) { exists = true; }
      if (!exists) {
        const remove = await askConfirm(LANG === 'en'
          ? `"${app.name}" does not appear to be installed.\n\nRemove it from the launcher?`
          : `"${app.name}" no parece estar instalada.\n\n¿Deseas eliminarla del launcher?`);
        if (remove) {
          const n = app.name;
          D.apps = D.apps.filter((a) => a.id !== app.id);
          sel.delete(app.id);
          ensureGridOrder();
          await inv('save-data', D);
          renderGrid({ animate: false });
          if (fwFolderId) renderFolderWindow({ animate: false });
          showToast(`"${n}" ${t('notInstalledRemoved')}`);
        } else {
          showToast(LANG === 'en' ? `"${app.name}" is not installed` : `"${app.name}" no está instalada`);
        }
        return;
      }
    }
    let ok = false;
    try { ok = await inv('launch-app', app.exePath, !!(asAdmin || app.alwaysAdmin), app.extraArgs || ''); } catch (_) { ok = false; }
    const isEpicLaunch = app.exePath && app.exePath.startsWith('com.epicgames.launcher://');
    if (isEpicLaunch && ok) showToast(t('epicLaunching'));
    else showToast(ok ? (asAdmin ? `Admin: ${app.name}` : `${app.name}`) : `Error: ${app.name}`);
    if (ok) {
      if (fwFolderId) {
        closeFolderWindow();
        requestAnimationFrame(() => ipcSend('window-hide'));
      } else {
        ipcSend('window-hide');
      }
    }
  }

  async function launchSelected(asAdmin) {
    const apps = [...sel].map((id) => D.apps.find((a) => a.id === id)).filter(Boolean);
    if (!apps.length) return;
    const items = apps.slice(0, 64).map((a) => ({ exePath: a.exePath, asAdmin: !!asAdmin || !!a.alwaysAdmin, extraArgs: a.extraArgs || '' }));
    try { await inv('launch-multiple', items); } catch (_) { /* se registra en el log */ }
    showToast(LANG === 'en' ? `${asAdmin ? `${apps.length} as admin` : `Opening ${apps.length}`}` : `${asAdmin ? `${apps.length} como admin` : `Abriendo ${apps.length}`}`);
    clearSel();
    ipcSend('window-hide');
  }

  function launchFunctionApps(fid) {
    const apps = D.apps.filter((a) => a.folderId === fid);
    if (!apps.length) { showToast(t('functionEmpty')); return; }
    showToast(t('launchingApps'));
    apps.forEach((app, i) => {
      setTimeout(() => { inv('launch-app', app.exePath, !!app.alwaysAdmin, app.extraArgs || '').catch(() => {}); }, i * 500);
    });
    setTimeout(() => { ipcSend('window-hide'); }, 300);
  }

  // ── 9. Panel Agregar app ──────────────────────────────────────────────────
  async function buildBloatCache() {
    _bloatCache.clear();
    if (!detected.length) return;
    try {
      const names = await inv('get-bloatware-names', detected);
      if (Array.isArray(names) && names.length) _bloatCache = new Set(names.map((n) => String(n).toLowerCase()));
    } catch (_) { /* sin lista */ }
  }

  function initAddPanel() {
    apSel = null;
    apMultiSel.clear();
    $('ap-q').value = '';
    updateAddButton();
    $('ap-adm').checked = false;
    const selAllCb = $('ap-selall');
    if (selAllCb) selAllCb.checked = false;
    const s = $('ap-fld');
    s.innerHTML = `<option value="">${esc(t('noFolder'))}</option>`;
    for (const f of D.folders) s.innerHTML += `<option value="${esc(f.id)}">${esc(f.name)}</option>`;
    if (folderFilter) s.value = folderFilter;
    buildTabs();
    setTab('all');
    updApStat();
  }

  function updateAddButton() {
    const count = apMultiSel.size;
    const btn = $('ap-ok');
    if (!btn) return;
    btn.disabled = count === 0;
    btn.textContent = count > 1 ? `${t('add')} (${count})` : t('add');
    apSel = count > 0 ? (_apListApps.find((a) => apMultiSel.has(a.exePath)) || apSel) : null;
  }

  function buildTabs() {
    const row = $('ap-tabs');
    if (!row) return;
    row.innerHTML = '';
    for (const src of TABS) {
      let ct;
      if (src === 'all') ct = detected.length;
      else if (src === 'extras') ct = EXTRAS.length;
      else ct = detected.filter((a) => a.source === src).length;
      if (src !== 'all' && src !== 'extras' && ct === 0) continue;
      const b = mk('button', 'aptab' + (src === activeTab ? ' on' : ''));
      b.type = 'button';
      b.dataset.src = src;
      b.addEventListener('click', () => setTab(src));
      b.innerHTML = `${esc(t(TAB_KEYS[src] || src))} <span style="opacity:.55;font-size:9px">(${ct})</span>`;
      row.appendChild(b);
    }
  }

  function setTab(src) {
    activeTab = src;
    document.querySelectorAll('.aptab').forEach((b) => b.classList.toggle('on', b.dataset.src === src));
    $('ap-q').value = '';
    apMultiSel.clear();
    apSel = null;
    updateAddButton();
    const selAllCb = $('ap-selall');
    if (selAllCb) selAllCb.checked = false;
    renderApList(getApps(''));
    const list = $('ap-list');
    if (list) list.scrollTop = 0;
  }

  function getApps(q) {
    let list;
    if (activeTab === 'extras') list = [...EXTRAS];
    else if (activeTab === 'all') list = detected;
    else list = detected.filter((a) => a.source === activeTab);
    if (q) {
      const ql = q.toLowerCase();
      list = list.filter((a) => (a.name || '').toLowerCase().includes(ql));
    }
    list = list.filter((a) => !a.name || !a.name.toLowerCase().startsWith('ms-resource:'));
    const hideBloat = D.settings.hideBloatware !== false;
    if (hideBloat && !q) list = list.filter((a) => !_bloatCache.has((a.name || '').toLowerCase().trim()));
    return list;
  }

  function filterAp(q) {
    apMultiSel.clear();
    apSel = null;
    const selAllCb = $('ap-selall');
    if (selAllCb) selAllCb.checked = false;
    updateAddButton();
    renderApList(getApps(q));
  }

  function updApStat() {
    const st = $('ap-stat');
    if (!st) return;
    if (scanning) st.innerHTML = `<div class="mspin"></div> ${esc(t('scanning'))}`;
    else st.textContent = `${detected.length} ${t('appsDetected')}`;
  }

  function renderApList(apps) {
    const list = $('ap-list');
    list.innerHTML = '';
    _apListApps = apps;
    if (!apps.length) {
      list.innerHTML = `<div style="padding:14px;color:var(--txd);text-align:center;font-size:11px">${esc(t('noResults'))}</div>`;
      return;
    }
    const frag = document.createDocumentFragment();
    for (const app of apps.slice(0, 2000)) {
      const item = mk('div', 'ap-item' + (apMultiSel.has(app.exePath) ? ' on' : ''));
      item.dataset.key = app.exePath;
      item.addEventListener('click', () => selAp(app, item));
      const k = app.iconPath || app.exePath;
      const ic = icCache[k];
      const icoH = U.isImageDataUrl(ic) ? `<img class="ap-ico" src="${esc(ic)}" alt="">` : '<div class="ap-ico-e"></div>';
      item.innerHTML = `${icoH}<div class="ap-info"><div class="ap-nm">${esc(app.name)}</div><div class="ap-pth">${esc(app.exePath)}</div></div><div class="ap-tag">${esc(app.source)}</div>`;
      frag.appendChild(item);
    }
    list.appendChild(frag);
    loadIcons(list, apps, 0);
  }

  async function loadIcons(list, apps, start) {
    const VISIBLE = 20;
    const batch = apps.slice(start, start + VISIBLE).filter((a) => !icCache[a.iconPath || a.exePath]);
    if (batch.length) {
      const CHUNK = 5;
      for (let i = 0; i < batch.length; i += CHUNK) {
        if (!list.isConnected) return;
        const slice = batch.slice(i, i + CHUNK);
        await Promise.all(slice.map((a) => patchIcon(list, a)));
      }
    }
    if (start + VISIBLE < apps.length) return loadRemainingIcons(list, apps.slice(start + VISIBLE, 2000));
  }

  async function patchIcon(list, a) {
    const k = a.iconPath || a.exePath;
    if (icCache[k]) return;
    try {
      const url = await inv('extract-icon', a.exePath, a.iconPath || null);
      if (url && U.isImageDataUrl(url)) icCache[k] = url;
      if (url && list.isConnected) {
        const item = list.querySelector(`[data-key="${CSS.escape(a.exePath)}"]`);
        if (item) {
          const ph = item.querySelector('.ap-ico-e');
          if (ph) {
            const img = document.createElement('img');
            img.className = 'ap-ico';
            img.src = url;
            img.alt = '';
            ph.replaceWith(img);
          }
        }
      }
    } catch (_) { /* icono no disponible */ }
  }

  async function loadRemainingIcons(list, apps) {
    const CHUNK = 3;
    for (let i = 0; i < apps.length; i += CHUNK) {
      if (!list.isConnected) return;
      const slice = apps.slice(i, i + CHUNK).filter((a) => !icCache[a.iconPath || a.exePath]);
      if (slice.length) await Promise.all(slice.map((a) => patchIcon(list, a)));
      await new Promise((r) => setTimeout(r, 30));
    }
  }

  function toggleSelectAllAp() {
    const cb = $('ap-selall');
    if (!cb) return;
    const selectAll = cb.checked;
    apMultiSel.clear();
    if (selectAll) for (const app of _apListApps) apMultiSel.add(app.exePath);
    document.querySelectorAll('.ap-item').forEach((item) => item.classList.toggle('on', apMultiSel.has(item.dataset.key)));
    apSel = selectAll && _apListApps.length ? _apListApps[0] : null;
    updateAddButton();
  }

  function selAp(app, el) {
    const key = app.exePath;
    if (apMultiSel.has(key)) { apMultiSel.delete(key); el.classList.remove('on'); }
    else { apMultiSel.add(key); el.classList.add('on'); }
    apSel = apMultiSel.has(key) ? app : null;
    updateAddButton();
  }

  function startRecycleBinMonitorIfNeeded() {
    if (D.apps.some((a) => a.exePath === 'shell:RecycleBinFolder')) startRecycleBinMonitor();
  }

  async function confirmAdd() {
    if (apMultiSel.size === 0 && !apSel) return;
    const fid = $('ap-fld').value;
    const adm = $('ap-adm').checked;
    let appsToAdd = [];
    if (apMultiSel.size > 0) appsToAdd = _apListApps.filter((a) => apMultiSel.has(a.exePath));
    else if (apSel) appsToAdd = [apSel];
    if (!appsToAdd.length) return;

    let addedCount = 0;
    let recycleAdded = false;
    for (const chosen of appsToAdd) {
      const k = chosen.iconPath || chosen.exePath;
      let ic = icCache[k] || null;
      const isRecycle = chosen.exePath === 'shell:RecycleBinFolder';
      if (isRecycle && !ic) ic = null;
      else if (!ic) {
        try { ic = await inv('extract-icon', chosen.exePath, chosen.iconPath || null); } catch (_) { ic = null; }
        if (ic) icCache[k] = ic;
      }
      const newApp = {
        id: gid(), name: chosen.name, exePath: chosen.exePath, iconPath: chosen.iconPath || null,
        iconDataUrl: ic, source: chosen.source, folderId: fid || null, alwaysAdmin: adm, extraArgs: '',
      };
      D.apps.push(newApp);
      addedCount++;
      if (isRecycle) {
        recycleAdded = true;
      } else if (!newApp.iconDataUrl) {
        inv('extract-icon', newApp.exePath, newApp.iconPath || null).then(async (ic2) => {
          if (ic2 && U.isImageDataUrl(ic2)) {
            newApp.iconDataUrl = ic2;
            await inv('save-data', D);
            renderGrid({ animate: false });
            if (fwFolderId) renderFolderWindow({ animate: false });
          }
        }).catch(() => {});
      }
    }
    if (!fid) ensureGridOrder();
    await inv('save-data', D);
    closeAllPanels();
    renderGrid();
    if (fwFolderId) renderFolderWindow({ animate: false });
    if (recycleAdded) {
      if (_rbMonitorInterval) { clearInterval(_rbMonitorInterval); _rbMonitorInterval = null; }
      _rbIconLoaded = false; _rbHasItems = undefined;
      startRecycleBinMonitor();
    }
    const addedName = appsToAdd[0].name;
    apMultiSel.clear();
    showToast(addedCount > 1 ? `${addedCount} ${t('appsAdded')}` : `"${addedName}" ${t('appAdded')}`);
  }

  async function refreshScan() {
    if (scanning) return;
    const btn = $('ap-ref');
    btn.disabled = true;
    scanning = true; updApStat(); buildTabs();
    try {
      const r = await inv('scan-apps');
      detected = (r && r.apps) || [];
      scanning = !!(r && r.scanning);
    } catch (_) { scanning = false; }
    await buildBloatCache();
    buildTabs();
    if (openPnl === 'add') renderApList(getApps($('ap-q').value));
    updApStat();
    btn.disabled = false;
  }

  async function browseManual() {
    let res = null;
    try { res = await inv('open-file-dialog'); } catch (_) { res = null; }
    if (!res) return;
    const { filePath, name, icon } = res;
    const fid = $('ap-fld').value;
    const adm = $('ap-adm').checked;
    D.apps.push({
      id: gid(), name, exePath: filePath, iconPath: filePath,
      iconDataUrl: U.isImageDataUrl(icon) ? icon : null, source: 'manual',
      folderId: fid || null, alwaysAdmin: adm, extraArgs: '',
    });
    if (!fid) ensureGridOrder();
    await inv('save-data', D);
    closeAllPanels();
    renderGrid();
    showToast(`"${name}" ${t('appAdded')}`);
  }

  // ── 10. Menús contextuales ────────────────────────────────────────────────
  function hideCtx() {
    document.querySelectorAll('.cmenu.show').forEach((m) => m.classList.remove('show'));
  }

  function showCtx(id, e) {
    hideCtx();
    const m = $(id);
    if (!m) return;
    m.classList.add('show');
    const r = m.getBoundingClientRect();
    const left = Math.max(8, Math.min(e.clientX, window.innerWidth - r.width - 8));
    const top = Math.max(8, Math.min(e.clientY, window.innerHeight - r.height - 8));
    m.style.left = left + 'px';
    m.style.top = top + 'px';
  }

  function openAppCtx(app, e) {
    ctxApp = app;
    txt('ctx-adm-tog-lbl', t(app.alwaysAdmin ? 'removeAlwaysAdmin' : 'alwaysAdmin'));
    const isRecycle = app.exePath === 'shell:RecycleBinFolder';
    $('ctx-empty-recycle').style.display = isRecycle ? '' : 'none';
    $('ctx-empty-recycle-sep').style.display = isRecycle ? '' : 'none';
    showCtx('ctx-app', e);
  }

  function onGridRCtx(e) {
    if (e.target.closest('.acard') || e.target.closest('.fcard')) return;
    e.preventDefault();
    showCtx('ctx-grid', e);
  }

  async function ctxTogAdm() {
    if (!ctxApp) return;
    const a = D.apps.find((x) => x.id === ctxApp.id);
    if (a) {
      a.alwaysAdmin = !a.alwaysAdmin;
      await inv('save-data', D);
      renderGrid({ animate: false });
      if (fwFolderId) renderFolderWindow({ animate: false });
    }
  }

  async function ctxDel() {
    if (!ctxApp) return;
    const n = ctxApp.name, id = ctxApp.id;
    D.apps = D.apps.filter((a) => a.id !== id);
    sel.delete(id);
    ensureGridOrder();
    await inv('save-data', D);
    renderGrid({ animate: false });
    if (fwFolderId) renderFolderWindow({ animate: false });
    renderFoldNav();
    showToast(`"${n}" ${t('appRemoved')}`);
  }

  async function ctxMove() {
    if (!ctxApp) return;
    if (!D.folders.length) { showToast(t('noFolders')); return; }
    const a = D.apps.find((x) => x.id === ctxApp.id);
    if (!a) return;
    const idx = D.folders.findIndex((f) => f.id === a.folderId);
    const next = D.folders[(idx + 1) % (D.folders.length + 1)];
    a.folderId = next ? next.id : null;
    ensureGridOrder();
    await inv('save-data', D);
    renderGrid({ animate: false });
    if (fwFolderId) renderFolderWindow({ animate: false });
    showToast(next ? `${t('movedTo')} "${next.name}"` : t('removedFromFolder'));
  }

  async function ctxFoldDel() {
    if (!ctxFolderObj) return;
    const n = ctxFolderObj.name, id = ctxFolderObj.id;
    D.apps.forEach((a) => { if (a.folderId === id) a.folderId = null; });
    D.folders = D.folders.filter((f) => f.id !== id);
    ensureGridOrder();
    await inv('save-data', D);
    if (folderFilter === id) { folderFilter = null; $('folder-view-bar').classList.remove('show'); applyFsColorStyle(); }
    if (fwFolderId === id) closeFolderWindow();
    renderGrid(); renderFoldNav();
    showToast(`${t('folderRemovedPre')} "${n}" ${t('folderRemovedPost')}`);
  }

  async function handleCtxAction(action) {
    switch (action) {
      case 'emptyRecycle': hideCtx(); emptyRecycleBin(); break;
      case 'ctxLaunch': hideCtx(); if (ctxApp) doLaunch(ctxApp, false); break;
      case 'ctxAdmin': hideCtx(); if (ctxApp) doLaunch(ctxApp, true); break;
      case 'ctxEditApp': hideCtx(); ctxEditApp(); break;
      case 'ctxTogAdm': hideCtx(); await ctxTogAdm(); break;
      case 'ctxMove': hideCtx(); await ctxMove(); break;
      case 'ctxDel': hideCtx(); await ctxDel(); break;
      case 'ctxFoldEdit': hideCtx(); if (ctxFolderObj) { editFid = ctxFolderObj.id; openEditFolder(ctxFolderObj); } break;
      case 'ctxFoldDel': hideCtx(); await ctxFoldDel(); break;
      case 'gridNewFolder': hideCtx(); openAddFolder(); break;
      case 'gridNewFunction': hideCtx(); createFuncFolder(); break;
      case 'gridAddApp': hideCtx(); togglePanel('add'); break;
      default: break;
    }
  }

  // ── 11. Modales de carpeta, app y función ─────────────────────────────────
  function closeMo(id) {
    const el = $(id);
    if (el) el.classList.remove('show');
    if (id === 'mo-cfg') {
      const btn = $('btn-cfg');
      if (btn) btn.classList.remove('on');
      Backdrop.cancelWarm();
    }
  }

  function openModal(id) {
    const el = $(id);
    if (!el) return;
    el.classList.add('show');
  }

  function parseColorLoose(sel) {
    if (sel === 'transparent') return 'transparent';
    return U.normalizeHex(sel) || FCOLS[0];
  }

  function renderCGrid(selColor) {
    const g = $('fold-cgrid');
    g.innerHTML = '';
    const cpick = $('fold-cpick');
    const safeSel = parseColorLoose(selColor);
    const isCustomColor = safeSel !== 'transparent' && !FCOLS.includes(safeSel.toLowerCase());
    if (cpick) {
      if (isCustomColor) { cpick.value = safeSel; cpick.classList.add('sel'); }
      else cpick.classList.remove('sel');
    }
    for (const col of FCOLS) {
      const sw = mk('div', 'csw' + (col === safeSel ? ' sel' : ''));
      sw.dataset.color = col;
      if (col === 'transparent') {
        sw.style.background = 'var(--bg3)';
        sw.style.border = '2px solid var(--txd)';
        sw.innerHTML = '<svg width="14" height="14" viewBox="0 0 14 14"><line x1="2" y1="12" x2="12" y2="2" stroke="var(--txd)" stroke-width="1.5"/></svg>';
        sw.title = LANG === 'en' ? 'No color' : 'Sin color';
        if (col === safeSel) sw.style.borderColor = '#fff';
      } else {
        sw.style.background = col;
      }
      sw.addEventListener('click', () => {
        document.querySelectorAll('.csw').forEach((s) => { s.style.borderColor = 'transparent'; s.classList.remove('sel'); });
        sw.classList.add('sel');
        if (col !== 'transparent') sw.style.borderColor = '#fff';
        if (cpick) cpick.classList.remove('sel');
      });
      g.appendChild(sw);
    }
    if (cpick) {
      const newPick = cpick.cloneNode(true);
      cpick.parentNode.replaceChild(newPick, cpick);
      newPick.addEventListener('input', () => {
        document.querySelectorAll('.csw').forEach((s) => { s.style.borderColor = 'transparent'; s.classList.remove('sel'); });
        newPick.classList.add('sel');
      });
    }
  }

  function setFoldPreview(dataUrl) {
    const prev = $('fold-img-prev');
    if (!prev) return;
    if (U.isImageDataUrl(dataUrl)) prev.innerHTML = `<img src="${esc(dataUrl)}" style="width:100%;height:100%;object-fit:cover;border-radius:8px" alt="">`;
    else prev.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--txd)" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>';
  }

  function clearFoldImg() {
    _foldImgData = null;
    setFoldPreview(null);
  }

  function openAddFolder() {
    editFid = null;
    _foldImgData = null;
    txt('fold-mtl', t('newFolder'));
    $('fold-nm').value = '';
    setFoldPreview(null);
    renderCGrid(FCOLS[0]);
    const cpick = $('fold-cpick');
    if (cpick) { cpick.value = '#840000'; cpick.classList.remove('sel'); }
    renderFoldAppIconPicker();
    openModal('mo-fold');
    setTimeout(() => $('fold-nm').focus(), 90);
  }

  function openEditFolder(f) {
    editFid = f.id;
    _foldImgData = U.isImageDataUrl(f.imageData) ? f.imageData : null;
    txt('fold-mtl', t('editFolder'));
    $('fold-nm').value = f.name;
    renderCGrid(f.color || FCOLS[0]);
    setFoldPreview(_foldImgData);
    renderFoldAppIconPicker();
    openModal('mo-fold');
    setTimeout(() => $('fold-nm').focus(), 90);
  }

  async function confirmFolder() {
    const name = $('fold-nm').value.trim().slice(0, 80);
    if (!name) { showToast(t('folderNameRequired')); $('fold-nm').focus(); return; }
    const cpick = $('fold-cpick');
    let color;
    if (cpick && cpick.classList.contains('sel')) color = U.normalizeHex(cpick.value) || FCOLS[1];
    else {
      const selSw = document.querySelector('#fold-cgrid .csw.sel');
      color = selSw && selSw.dataset.color ? selSw.dataset.color : FCOLS[0];
    }
    if (editFid) {
      const f = D.folders.find((x) => x.id === editFid);
      if (f) {
        f.name = name; f.color = color;
        if (_foldImgData) f.imageData = _foldImgData;
        else delete f.imageData;
      }
    } else {
      const newF = { id: gid(), name, color };
      if (_foldImgData) newF.imageData = _foldImgData;
      D.folders.push(newF);
    }
    ensureGridOrder();
    await inv('save-data', D);
    closeMo('mo-fold');
    renderGrid(); renderFoldNav();
    if (fwFolderId) renderFolderWindow();
    showToast(editFid ? t('folderUpdated') : t('folderCreated'));
    editFid = null;
  }

  function renderFoldAppIconPicker() {
    const picker = $('fold-app-ico-picker');
    if (!picker) return;
    picker.innerHTML = '';
    const appsWithIco = D.apps.filter((a) => U.isImageDataUrl(a.iconDataUrl));
    if (!appsWithIco.length) {
      picker.innerHTML = `<span style="font-size:10px;color:var(--txd)">${esc(t('noIconAvail'))}</span>`;
      return;
    }
    for (const app of appsWithIco) {
      const item = mk('div', 'aip-item');
      item.title = app.name || '';
      item.innerHTML = `<img src="${esc(app.iconDataUrl)}" alt="${esc(app.name)}">`;
      item.addEventListener('click', () => {
        picker.querySelectorAll('.aip-item').forEach((i) => i.classList.remove('sel'));
        item.classList.add('sel');
        _foldImgData = app.iconDataUrl;
        setFoldPreview(_foldImgData);
      });
      picker.appendChild(item);
    }
  }

  function onFoldImgSelected(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    processImageFile(file, { maxDim: 1024, maxBytes: 1500000, jpeg: false }).then((url) => {
      _foldImgData = url;
      setFoldPreview(url);
    }).catch((err) => showToast(err && err.message === 'big' ? t('bgImageTooBig') : t('bgImageBad')));
  }

  function createFuncFolder() {
    const input = $('func-nm');
    input.value = t('defaultFuncName');
    openModal('mo-func');
    setTimeout(() => { input.select(); input.focus(); }, 80);
  }

  async function confirmFuncFolder() {
    const input = $('func-nm');
    const name = input.value.trim().slice(0, 80);
    if (!name) { input.focus(); return; }
    closeMo('mo-func');
    const newF = { id: gid(), name, color: '#840000', type: 'function' };
    D.folders.push(newF);
    ensureGridOrder();
    await inv('save-data', D);
    renderGrid(); renderFoldNav();
    showToast(`${t('functionCreated')}: "${name}"`);
  }

  function ctxEditApp() {
    if (!ctxApp) return;
    _editAppId = ctxApp.id;
    const app = D.apps.find((a) => a.id === _editAppId);
    if (!app) return;
    _editIcoData = null;
    $('edit-app-name').value = app.name || '';
    setEditPreview(app.iconDataUrl);
    openModal('mo-edit-app');
    setTimeout(() => $('edit-app-name').focus(), 90);
  }

  function setEditPreview(dataUrl) {
    const prev = $('edit-ico-prev');
    if (!prev) return;
    if (U.isImageDataUrl(dataUrl)) prev.innerHTML = `<img src="${esc(dataUrl)}" alt="">`;
    else prev.innerHTML = '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--txd)" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>';
  }

  function onEditIcoSelected(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    processImageFile(file, { maxDim: 256, maxBytes: 600000, jpeg: false }).then((url) => {
      _editIcoData = url;
      setEditPreview(url);
    }).catch((err) => showToast(err && err.message === 'big' ? t('bgImageTooBig') : t('bgImageBad')));
  }

  async function resetEditIco() {
    if (!_editAppId) return;
    const app = D.apps.find((a) => a.id === _editAppId);
    if (!app) return;
    let ic = null;
    try { ic = await inv('extract-icon', app.exePath, app.iconPath || null); } catch (_) { ic = null; }
    _editIcoData = U.isImageDataUrl(ic) ? ic : '';
    setEditPreview(_editIcoData);
    showToast(t('iconRestored'));
  }

  async function confirmEditApp() {
    if (!_editAppId) return;
    const app = D.apps.find((a) => a.id === _editAppId);
    if (!app) return;
    const newName = $('edit-app-name').value.trim().slice(0, 120);
    if (newName) app.name = newName;
    if (_editIcoData !== null) app.iconDataUrl = _editIcoData || null;
    await inv('save-data', D);
    closeMo('mo-edit-app');
    renderGrid({ animate: false });
    if (fwFolderId) renderFolderWindow({ animate: false });
    showToast(t('appUpdated'));
  }

  // ── 12. Acerca de AccessH ─────────────────────────────────────────────────
  function setVersionLabels() {
    const v = 'v' + APP_VERSION;
    txt('btn-about-chip', v);
    txt('about-version', v);
    txt('cfg-ver', `AccessH ${v}`);
    txt('about-footer-text', `AccessH ${v} · ${t('aboutCreatedBy')} · ${t('aboutIndependent')}`);
  }

  function renderAboutDynamic() {
    setVersionLabels();
    const news = $('about-news');
    if (news) {
      news.innerHTML = '';
      for (let i = 1; i <= 13; i++) {
        const li = document.createElement('li');
        li.textContent = t('news' + i);
        news.appendChild(li);
      }
    }
    const keys = $('about-shortcuts');
    if (keys) {
      const shortcuts = [
        ['Ctrl K', 'scSearch'], ['Ctrl ,', 'scSettings'], ['Ctrl N', 'scAdd'], ['Ctrl B', 'scFolders'],
        ['Esc', 'scClose'], [LANG === 'en' ? 'Ctrl/Shift + click' : 'Ctrl/Shift + clic', 'scMulti'],
        [LANG === 'en' ? 'Triple click' : 'Triple clic', 'scAdmin'], [LANG === 'en' ? 'Double click title bar' : 'Doble clic en barra', 'scMax'],
      ];
      keys.innerHTML = shortcuts.map(([k, key]) =>
        `<div class="about-key"><span>${esc(t(key))}</span><span class="kbd">${esc(k)}</span></div>`).join('');
    }
    const termsEl = $('about-terms');
    if (termsEl) {
      const items = [1, 2, 3, 4, 5, 6].map((n) =>
        `<details class="acc-sub"><summary>${esc(t('term' + n + 'Title'))}</summary><p>${esc(t('term' + n + 'Body'))}</p></details>`).join('');
      termsEl.innerHTML = `<details class="acc"><summary><span>${esc(t('aboutTerms'))}<small>${esc(t('aboutTermsMeta'))}</small></span></summary>` +
        `<div class="acc-body">${items}<p class="acc-accept">${esc(t('aboutAccept'))}</p></div></details>`;
    }
    const discEl = $('about-disclaimer');
    if (discEl) {
      const items = [1, 2, 3, 4, 5].map((n) =>
        `<details class="acc-sub"><summary>${esc(t('disc' + n + 'Title'))}</summary><p>${esc(t('disc' + n + 'Body'))}</p></details>`).join('');
      discEl.innerHTML = `<details class="acc"><summary><span>${esc(t('aboutDisclaimer'))}<small>${esc(t('aboutDisclaimerMeta'))}</small></span></summary>` +
        `<div class="acc-body"><p class="acc-intro">${esc(t('aboutDisclaimerIntro'))}</p>${items}</div></details>`;
    }
  }

  // "Acerca de AccessH" ahora es una pestaña dentro del modal de configuración
  // (igual que "Sobre Crimson" en Crimson.Hov).
  function openAbout() {
    openConfig('about');
  }

  // ── 13. i18n en vivo ──────────────────────────────────────────────────────
  function applyLang() {
    document.documentElement.lang = LANG;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const k = el.getAttribute('data-i18n');
      if (k) el.textContent = t(k);
    });
    document.querySelectorAll('[data-i18n-ph]').forEach((el) => {
      const k = el.getAttribute('data-i18n-ph');
      if (k) el.setAttribute('placeholder', t(k));
    });
    document.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const k = el.getAttribute('data-i18n-title');
      if (k) el.setAttribute('title', t(k));
    });
    document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      const k = el.getAttribute('data-i18n-aria');
      if (k) el.setAttribute('aria-label', t(k));
    });
    const fwTtl = $('fw-ttl');
    if (fwTtl) fwTtl.title = LANG === 'en' ? 'Double click to edit' : 'Doble clic para editar';
    const selAllLbl = $('ap-selall-lbl');
    if (selAllLbl) selAllLbl.title = t('selectAll');
    updateProfileDesc();
    updateBgUi();
    buildTabs();
    updApStat();
    renderAboutDynamic();
    updateAddButton();
    if (openPnl === 'fold') renderFoldNav();
    if (window.AccessHCat) window.AccessHCat.refresh();
  }

  // ── 14. Imágenes (redimensionar antes de guardar) ─────────────────────────
  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ''));
      r.onerror = () => reject(new Error('bad'));
      r.readAsDataURL(file);
    });
  }

  async function processImageFile(file, { maxDim = 2560, maxBytes = 3800000, jpeg = true } = {}) {
    if (!file || !/^image\//i.test(file.type || '')) throw new Error('bad');
    const isIco = /\.ico$/i.test(file.name || '') || /x-icon|vnd\.microsoft\.icon/i.test(file.type || '');
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
      const w = Math.max(1, Math.round(bmp.width * scale));
      const h = Math.max(1, Math.round(bmp.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('bad');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bmp, 0, 0, w, h);
      if (typeof bmp.close === 'function') bmp.close();
      if (jpeg) {
        let q = 0.86;
        let url = canvas.toDataURL('image/jpeg', q);
        while (url.length > maxBytes && q > 0.45) { q -= 0.1; url = canvas.toDataURL('image/jpeg', q); }
        if (url.length > maxBytes) throw new Error('big');
        return url;
      }
      let url = canvas.toDataURL('image/png');
      if (url.length > maxBytes) {
        let q = 0.9;
        url = canvas.toDataURL('image/webp', q);
        while (url.length > maxBytes && q > 0.4) { q -= 0.1; url = canvas.toDataURL('image/webp', q); }
      }
      if (url.length > maxBytes) throw new Error('big');
      return url;
    } catch (err) {
      if (err && err.message === 'big') throw err;
      if (isIco) {
        const raw = await readFileAsDataUrl(file);
        if (U.isImageDataUrl(raw) && raw.length <= 1200000) return raw;
      }
      throw new Error('bad');
    }
  }

  // ── 15. Toast y papelera ──────────────────────────────────────────────────
  let _toastTimer = null;
  function showToast(msg) {
    const tEl = $('toast');
    if (!tEl) return;
    tEl.textContent = msg;
    tEl.classList.add('show');
    clearTimeout(_toastTimer);
    _toastTimer = setTimeout(() => tEl.classList.remove('show'), 2600);
  }

  let _rbHasItems;
  let _rbIconLoaded = false;
  let _rbMonitorInterval = null;

  async function updateRecycleBinIcon() {
    const recycleApps = D.apps.filter((a) => a.exePath === 'shell:RecycleBinFolder');
    if (!recycleApps.length) return;
    try {
      const r = await inv('recycle-bin-has-items');
      const nowHas = !!(r && r.hasItems);
      if (nowHas === _rbHasItems && _rbIconLoaded) return;
      _rbHasItems = nowHas;
      let ic = null;
      try { ic = await inv('extract-recycle-icon'); } catch (_) { ic = null; }
      const iconUrl = U.isImageDataUrl(ic) ? ic : (nowHas ? RECYCLE_FULL_SVG : RECYCLE_EMPTY_SVG);
      for (const app of recycleApps) app.iconDataUrl = iconUrl;
      _rbIconLoaded = true;
      renderGrid({ animate: false });
      if (fwFolderId) renderFolderWindow({ animate: false });
    } catch (_) { /* sin cambios */ }
  }

  function startRecycleBinMonitor() {
    if (_rbMonitorInterval) return;
    D.apps.filter((a) => a.exePath === 'shell:RecycleBinFolder').forEach((a) => { a.iconDataUrl = null; });
    _rbHasItems = undefined;
    _rbIconLoaded = false;
    updateRecycleBinIcon();
    _rbMonitorInterval = setInterval(updateRecycleBinIcon, 5000);
  }

  async function emptyRecycleBin() {
    showToast(t('emptyingBin'));
    let r = { ok: false };
    try { r = await inv('empty-recycle-bin'); } catch (_) { r = { ok: false }; }
    showToast(r && r.ok ? t('binEmptied') : t('binError'));
    setTimeout(() => { _rbIconLoaded = false; updateRecycleBinIcon(); }, 600);
  }

  async function updateAutostartTask() {
    const enabled = $('s-au').classList.contains('on');
    const delay = U.clampInt($('s-dl').value, 0, 600, 120);
    if (!enabled) { showToast(t('enableAutoStartFirst')); return; }
    let ok = false;
    try { ok = await inv('set-autostart', true, delay); } catch (_) { ok = false; }
    if (ok) {
      _autostartApplied = { enabled: true, delay };
      showToast(`${t('taskUpdated')} ${t('taskUpdatedDelay')} ${delay}s`);
    } else {
      showToast(t('taskError'));
    }
  }

  async function refreshAllIcons() {
    const btn = $('btn-refresh-icons');
    if (btn) { btn.disabled = true; btn.textContent = t('refreshingIcons'); }
    let updated = 0;
    const CHUNK = 3;
    for (let i = 0; i < D.apps.length; i += CHUNK) {
      const slice = D.apps.slice(i, i + CHUNK);
      await Promise.all(slice.map(async (app) => {
        try {
          const ic = await inv('extract-icon', app.exePath, app.iconPath || null, true);
          if (ic && U.isImageDataUrl(ic) && ic !== app.iconDataUrl) { app.iconDataUrl = ic; updated++; }
        } catch (_) { /* sin ícono */ }
      }));
    }
    await inv('save-data', D);
    icCache = {};
    renderGrid({ animate: false });
    if (fwFolderId) renderFolderWindow({ animate: false });
    if (btn) { btn.disabled = false; btn.textContent = t('refreshIcons'); }
    showToast(`${updated} ${updated === 1 ? t('iconUpdated') : t('iconsUpdated')}`);
  }

  // ── 16. Escaneo inicial ───────────────────────────────────────────────────
  let _scanOverlayTimer = null;
  function showScanOverlay() {
    if (_scanOverlayTimer) return;
    _scanOverlayTimer = setTimeout(() => {
      _scanOverlayTimer = null;
      if (scanning) $('scan-ov').classList.add('show');
    }, 220);
  }
  function hideScanOverlay() {
    if (_scanOverlayTimer) { clearTimeout(_scanOverlayTimer); _scanOverlayTimer = null; }
    $('scan-ov').classList.remove('show');
  }

  let _backfilling = false;
  async function backfillIcons() {
    if (_backfilling) return;
    const missing = D.apps.filter((a) => !U.isImageDataUrl(a.iconDataUrl) && a.exePath && a.exePath !== 'shell:RecycleBinFolder').slice(0, 30);
    if (!missing.length) return;
    _backfilling = true;
    let changed = false;
    const CHUNK = 3;
    for (let i = 0; i < missing.length; i += CHUNK) {
      await Promise.all(missing.slice(i, i + CHUNK).map(async (app) => {
        try {
          const ic = await inv('extract-icon', app.exePath, app.iconPath || null);
          if (ic && U.isImageDataUrl(ic)) { app.iconDataUrl = ic; changed = true; }
        } catch (_) { /* sin ícono */ }
      }));
    }
    _backfilling = false;
    if (changed) {
      await inv('save-data', D);
      renderGrid({ animate: false });
      if (fwFolderId) renderFolderWindow({ animate: false });
    }
  }

  let _syncBusy = false;
  async function afterScanSync() {
    if (_syncBusy) return;
    _syncBusy = true;
    try {
      await afterScanSyncInner();
    } finally {
      _syncBusy = false;
    }
  }

  async function afterScanSyncInner() {
    // Validar apps guardadas: quitar las que ya no existen en el sistema.
    try {
      const v = await inv('validate-saved-apps', D.apps);
      if (v && v.changed && Array.isArray(v.apps)) {
        D.apps = v.apps;
        ensureGridOrder();
        await inv('save-data', D);
        renderGrid({ animate: false });
        if (fwFolderId) renderFolderWindow({ animate: false });
        const removed = Array.isArray(v.removed) ? v.removed : [];
        if (removed.length) {
          const key = removed.length === 1 ? 'uninstalledRemovedOne' : 'uninstalledRemovedMany';
          showToast(`${removed.length} ${t(key)} ${removed.join(', ')}`);
        }
      }
    } catch (_) { /* sin validación */ }

    // Sincronizar rutas si el escáner encontró versiones actualizadas.
    try {
      const res = await inv('sync-saved-apps', D.apps, detected);
      if (res && res.changed && Array.isArray(res.apps)) {
        D.apps = res.apps;
        ensureGridOrder();
        await inv('save-data', D);
        renderGrid({ animate: false });
        if (fwFolderId) renderFolderWindow({ animate: false });
      }
    } catch (_) { /* sin cambios */ }
    buildTabs();
    updApStat();
    backfillIcons();
  }

  function startScanFlow() {
    scanning = true;
    updApStat();
    showScanOverlay();
    inv('scan-apps').then(async (r) => {
      detected = (r && r.apps) || [];
      scanning = !!(r && r.scanning);
      if (scanning) {
        // Ya había un escaneo en curso (p. ej. el del arranque): el evento
        // scan-complete completará la sincronización cuando termine.
        updApStat();
        return;
      }
      await buildBloatCache();
      hideScanOverlay();
      buildTabs();
      updApStat();
      if (openPnl === 'add') renderApList(getApps($('ap-q').value));
      await afterScanSync();
      startRecycleBinMonitorIfNeeded();
    }).catch(async () => {
      try {
        const r = await inv('get-cached-apps');
        detected = (r && r.apps) || [];
      } catch (_) { detected = []; }
      scanning = false;
      await buildBloatCache();
      hideScanOverlay();
      buildTabs();
      updApStat();
      startRecycleBinMonitorIfNeeded();
    });
  }

  // ── 17. Eventos y enlace de controles ─────────────────────────────────────
  function bindTitlebar() {
    $('btn-fold').addEventListener('click', () => togglePanel('fold'));
    $('btn-add').addEventListener('click', () => togglePanel('add'));
    $('btn-cfg').addEventListener('click', () => togglePanel('cfg'));
    $('btn-about-chip').addEventListener('click', openAbout);
    $('btn-min').addEventListener('click', () => ipcSend('window-minimize'));
    $('btn-max').addEventListener('click', () => ipcSend('window-maximize'));
    $('btn-close').addEventListener('click', () => ipcSend('window-hide'));

    const search = $('tb-search'), clearBtn = $('tb-clear'), sw = search.closest('.tb-sw');
    const syncSearchUi = () => {
      const has = search.value.length > 0;
      clearBtn.hidden = !has;
      sw.classList.toggle('has-query', has);
    };
    search.addEventListener('input', () => { syncSearchUi(); renderGrid({ animate: false }); });
    search.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (search.value) { search.value = ''; syncSearchUi(); renderGrid({ animate: false }); }
        else search.blur();
      }
    });
    clearBtn.addEventListener('click', () => { search.value = ''; syncSearchUi(); renderGrid({ animate: false }); search.focus(); });
    syncSearchUi();

    $('fview-x').addEventListener('click', () => setFolderFilter(null));
    $('wrap').addEventListener('contextmenu', onGridRCtx);
  }

  function bindPanelsAndNav() {
    document.querySelectorAll('[data-close-panels]').forEach((b) => b.addEventListener('click', closeAllPanels));
    $('fp-bd').addEventListener('click', closeAllPanels);
    document.addEventListener('click', (e) => {
      if (!openPnl) return;
      if (e.target.closest('.fpanel, .tibtn, .mo, .cmenu')) return;
      closeAllPanels();
    }, true);
    const fnavAll = $('fnav-all');
    fnavAll.addEventListener('click', () => setFolderFilter(null));
    fnavAll.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setFolderFilter(null); } });
    const fnavAdd = $('fnav-add');
    fnavAdd.addEventListener('click', openAddFolder);
    fnavAdd.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAddFolder(); } });
    $('mbar-open').addEventListener('click', () => launchSelected(false));
    $('mbar-admin').addEventListener('click', () => launchSelected(true));
    $('mbar-clear').addEventListener('click', clearSel);
  }

  function bindSettings() {
    const cfg = $('mo-cfg');
    // Pestañas del modal de configuración (clic + flechas del teclado)
    cfg.querySelectorAll('.tab-edge').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => setCfgTab(tabBtn.dataset.cfgTab));
      tabBtn.addEventListener('keydown', (e) => {
        const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
        if (!keys.includes(e.key)) return;
        e.preventDefault();
        const tabs = [...cfg.querySelectorAll('.tab-edge')];
        let idx = tabs.indexOf(tabBtn);
        if (e.key === 'ArrowRight') idx = (idx + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') idx = (idx - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') idx = 0;
        else idx = tabs.length - 1;
        tabs[idx].focus();
        setCfgTab(tabs[idx].dataset.cfgTab);
      });
      if (tabBtn.dataset.cfgTab !== activeCfgTab) tabBtn.tabIndex = -1;
    });

    // Toggles
    cfg.querySelectorAll('.tog').forEach((btn) => btn.addEventListener('click', () => {
      btn.classList.toggle('on');
      btn.setAttribute('aria-checked', btn.classList.contains('on') ? 'true' : 'false');
      if (btn.id === 's-anim') {
        D.settings.animations = btn.classList.contains('on');
        applyAppearance(D.settings);
      }
      saveCfg(true);
    }));

    // Cambios persistentes
    cfg.addEventListener('change', (e) => {
      const el = e.target;
      if (el.id === 's-ac-hue' || el.id === 's-ac' || el.id === 's-ac-hex' || el.id === 's-bg' || el.id === 's-lang') return;
      if (el.matches('input[type=color], input[type=number], input[type=range], select')) saveCfg(true);
    });

    // Vista previa en vivo (sin guardar) mientras se desliza o elige color
    cfg.addEventListener('input', (e) => {
      const el = e.target;
      if (el.matches('input[type=range]')) syncRangeProgress(el);
      if (!el.matches('input[type=color], input[type=range]')) return;
      if (el.id === 's-ac' || el.id === 's-bg') return;
      if (el.id === 's-ac-hue') { setAccentFromHue(el.value); return; }
      previewFromControls();
    });

    // Acento: color picker, hexadecimal, tono y presets
    $('s-ac').addEventListener('input', (e) => setAccent(e.target.value, false));
    $('s-ac').addEventListener('change', (e) => setAccent(e.target.value, true));
    const hex = $('s-ac-hex');
    hex.addEventListener('input', () => {
      const n = U.parseHexInput(hex.value);
      if (n) setAccent(n, false);
    });
    hex.addEventListener('change', () => {
      const n = U.parseHexInput(hex.value);
      if (n) { setAccent(n, true); hex.value = n.toUpperCase(); }
      else hex.value = (U.normalizeHex(D.settings.accentColor) || U.DEFAULT_ACCENT).toUpperCase();
    });
    hex.addEventListener('keydown', (e) => { if (e.key === 'Enter') hex.blur(); if (e.key === 'Escape') { hex.value = (D.settings.accentColor || '').toUpperCase(); hex.blur(); } });
    const hue = $('s-ac-hue');
    hue.classList.add('slid-hue');
    hue.addEventListener('change', () => saveCfg(true));
    document.querySelectorAll('#accent-presets .preset').forEach((p) => p.addEventListener('click', () => setAccent(p.dataset.accent, true)));

    // Perfil de color
    $('s-profile').addEventListener('change', (e) => {
      D.settings.colorProfile = PROFILES.includes(e.target.value) ? e.target.value : 'original';
      applyAppearance(D.settings);
      updateProfileDesc();
      updateBgUi();
      saveCfg(true);
    });

    // Fondo personalizado
    $('s-bg').addEventListener('input', (e) => {
      D.settings.customBg = true;
      D.settings.bgColor = U.normalizeHex(e.target.value) || '#0d0d0d';
      applyAppearance(D.settings);
      updateBgUi();
    });
    $('s-bg').addEventListener('change', () => saveCfg(true));
    $('s-bg-reset').addEventListener('click', () => {
      D.settings.customBg = false;
      applyAppearance(D.settings);
      updateBgUi();
      saveCfg(true);
    });

    // Modo de fondo
    // Rendimiento del fondo translúcido: Fluido / Equilibrado / Ahorro
    document.querySelectorAll('#bg-perf-seg button').forEach((b) => {
      b.addEventListener('click', () => {
        const v = BG_PERFS.includes(b.dataset.bgperf) ? b.dataset.bgperf : 'high';
        if (D.settings.bgPerf === v) return;
        D.settings.bgPerf = v;
        updateBgUi();
        Backdrop.kick();
        saveCfg(true);
      });
    });

    document.querySelectorAll('#bg-mode-seg button').forEach((b) => {
      b.addEventListener('click', () => setBgMode(b.dataset.bgmode));
      if (b.dataset.bgmode === 'translucent') {
        // Precarga la captura del escritorio al pasar el mouse o enfocar el
        // botón: al hacer clic, el fondo translúcido aparece sin retraso.
        b.addEventListener('pointerenter', () => Backdrop.prewarm());
        b.addEventListener('pointerleave', () => Backdrop.cancelWarm());
        b.addEventListener('focus', () => Backdrop.prewarm());
        b.addEventListener('blur', () => Backdrop.cancelWarm());
      }
    });
    $('bg-pick').addEventListener('click', () => $('bg-file').click());
    $('bg-file').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        const url = await processImageFile(file, { maxDim: 2560, maxBytes: 3800000, jpeg: true });
        D.settings.bgImage = url;
        D.settings.bgMode = 'image';
        applyAppearance(D.settings);
        updateBgUi();
        await saveCfg(true);
      } catch (err) {
        showToast(err && err.message === 'big' ? t('bgImageTooBig') : t('bgImageBad'));
      }
    });
    $('bg-clear').addEventListener('click', async () => {
      D.settings.bgImage = '';
      if (D.settings.bgMode === 'image') D.settings.bgMode = 'solid';
      applyAppearance(D.settings);
      updateBgUi();
      await saveCfg(true);
    });

    // Alineación del grid y de la ventana de carpeta
    document.querySelectorAll('.albtn').forEach((b) => b.addEventListener('click', () => {
      D.settings.gridAlign = ALIGNS.includes(b.dataset.align) ? b.dataset.align : 'left';
      applyGridAlign(D.settings.gridAlign);
      saveCfg(true);
    }));
    document.querySelectorAll('.fwalbtn').forEach((b) => b.addEventListener('click', () => {
      D.settings.fwGridAlign = ALIGNS.includes(b.dataset.fwalign) ? b.dataset.fwalign : 'left';
      applyFwGridAlign(D.settings.fwGridAlign);
      saveCfg(true);
    }));

    // Idioma
    $('s-lang').addEventListener('change', (e) => {
      LANG = e.target.value === 'en' ? 'en' : 'es';
      localStorage.setItem('accessh-lang', LANG);
      applyLang();
      saveCfg(true);
    });

    // Atajo global
    const hkInput = $('s-hk');
    const origPh = hkInput.placeholder;
    hkInput.addEventListener('focus', () => {
      hkInput.select();
      hkInput.placeholder = t('hotkeyPress');
      hkInput.value = '';
    });
    hkInput.addEventListener('keydown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') { hkInput.blur(); return; }
      const parts = [];
      if (e.ctrlKey) parts.push('Ctrl');
      if (e.altKey) parts.push('Alt');
      if (e.shiftKey) parts.push('Shift');
      if (e.metaKey) parts.push('Super');
      const key = e.key;
      const isMod = ['Control', 'Alt', 'Shift', 'Meta'].includes(key);
      if (!isMod) parts.push(key.length === 1 ? key.toUpperCase() : key);
      if (parts.length > 1 && !isMod) {
        hkInput.value = parts.join('+');
        hkInput.placeholder = origPh;
        D.settings.hotkey = hkInput.value;
        hkInput.blur();
        saveCfg(true);
      }
    });
    hkInput.addEventListener('blur', () => {
      hkInput.placeholder = origPh;
      hkInput.value = D.settings.hotkey || 'Alt+Space';
    });

    $('s-dl-refresh').addEventListener('click', updateAutostartTask);
    $('btn-open-assets').addEventListener('click', () => Bridge.openAssets().catch(() => {}));
    $('btn-refresh-icons').addEventListener('click', refreshAllIcons);
    $('btn-quit').addEventListener('click', confirmQuit);
  }

  async function confirmQuit() {
    if (await askConfirm(t('closeAccessH'))) ipcSend('quit-app');
  }

  function bindAddPanel() {
    $('ap-manual').addEventListener('click', browseManual);
    $('ap-manual').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); browseManual(); } });
    $('ap-q').addEventListener('input', (e) => filterAp(e.target.value));
    $('ap-ref').addEventListener('click', refreshScan);
    $('ap-selall').addEventListener('change', toggleSelectAllAp);
    $('ap-ok').addEventListener('click', confirmAdd);
  }

  function bindModals() {
    document.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', () => closeMo(b.dataset.closeModal)));
    document.querySelectorAll('.mo').forEach((mo) => mo.addEventListener('mousedown', (e) => { if (e.target === mo) closeMo(mo.id); }));

    // Editar app
    const editPrev = $('edit-ico-prev');
    editPrev.addEventListener('click', () => $('edit-ico-inp').click());
    editPrev.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('edit-ico-inp').click(); } });
    $('edit-ico-inp').addEventListener('change', onEditIcoSelected);
    $('edit-ico-reset').addEventListener('click', resetEditIco);
    $('edit-app-save').addEventListener('click', confirmEditApp);
    $('edit-app-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') confirmEditApp(); if (e.key === 'Escape') closeMo('mo-edit-app'); });

    // Carpeta
    const foldPrev = $('fold-img-prev');
    foldPrev.addEventListener('click', () => $('fold-img-inp').click());
    foldPrev.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('fold-img-inp').click(); } });
    $('fold-img-inp').addEventListener('change', onFoldImgSelected);
    $('fold-img-clear').addEventListener('click', clearFoldImg);
    $('fold-save').addEventListener('click', confirmFolder);
    $('fold-nm').addEventListener('keydown', (e) => { if (e.key === 'Enter') confirmFolder(); if (e.key === 'Escape') closeMo('mo-fold'); });

    // Función
    $('func-save').addEventListener('click', confirmFuncFolder);
    $('func-nm').addEventListener('keydown', (e) => { if (e.key === 'Enter') confirmFuncFolder(); if (e.key === 'Escape') closeMo('mo-func'); });

    // Acerca de: enlaces externos y registro
    document.querySelectorAll('[data-external]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      Bridge.openExternal(a.dataset.external).catch(() => {});
    }));
    $('about-open-log').addEventListener('click', () => Bridge.openErrorLog().catch(() => {}));
  }

  function bindContextMenus() {
    document.querySelectorAll('.cmenu .ci[data-action]').forEach((item) => {
      item.addEventListener('click', (e) => { e.stopPropagation(); handleCtxAction(item.dataset.action); });
    });
    document.addEventListener('click', hideCtx);
    document.addEventListener('contextmenu', (e) => {
      // Evitar el menú nativo del WebView fuera de las zonas permitidas.
      if (!e.target.closest('input, textarea, .about-tab')) e.preventDefault();
    });
  }

  function bindKeyboard() {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const openModalEl = [...document.querySelectorAll('.mo.show')].pop();
        if (openModalEl) { closeMo(openModalEl.id); return; }
        if (document.querySelector('.cmenu.show')) { hideCtx(); return; }
        if (fwFolderId) { closeFolderWindow(); return; }
        if (openPnl) { closeAllPanels(); return; }
      }
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const tag = (document.activeElement && document.activeElement.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
      const k = e.key.toLowerCase();
      if (k === 'k') {
        e.preventDefault();
        const s = $('tb-search');
        if (s) { s.focus(); s.select(); }
      } else if (k === ',') {
        e.preventDefault();
        togglePanel('cfg');
      } else if (k === 'n' && !typing) {
        e.preventDefault();
        togglePanel('add');
      } else if (k === 'b' && !typing) {
        e.preventDefault();
        togglePanel('fold');
      }
    });

    window.addEventListener('resize', () => {
      clearTimeout(_maxTimer);
      _maxTimer = setTimeout(() => { refreshMaximizedClass(); if (fwFolderId) clampFolderWindow(); }, 80);
    });
  }

  function bindIpcEvents() {
    ipcRenderer.on('scan-complete', async () => {
      scanning = false;
      hideScanOverlay();
      try {
        const r = await inv('get-cached-apps');
        detected = (r && r.apps) || [];
      } catch (_) { /* se conserva la lista previa */ }
      await buildBloatCache();
      updApStat(); buildTabs();
      if (openPnl === 'add') renderApList(getApps($('ap-q').value));
      await afterScanSync();
      startRecycleBinMonitorIfNeeded();
    });
    ipcRenderer.on('scan-started', () => { scanning = true; updApStat(); });
    ipcRenderer.on('window-will-show', () => {
      winVisible = true;
      updateBackdrop();
      // Reconfirma el estado real un instante después (la ventana se está mostrando).
      setTimeout(refreshWindowVisible, 260);
      if (window.AccessHCat) window.AccessHCat.refresh();
      if (fwFolderId) {
        const fw = $('fw');
        if (fw) { fw.style.pointerEvents = 'none'; fw.style.opacity = '0'; }
        closeFolderWindow();
      }
    });
    ipcRenderer.on('open-about', () => openAbout());
  }

  function bindAppEvents() {
    window.addEventListener('focus', refreshWindowVisible);
    window.addEventListener('blur', () => setTimeout(refreshWindowVisible, 350));
    document.addEventListener('visibilitychange', refreshWindowVisible);
    setInterval(refreshWindowVisible, 1000);
  }

  // ── 18. Inicio ────────────────────────────────────────────────────────────
  async function init() {
    try {
      const v = await inv('get-app-version');
      if (v) APP_VERSION = String(v);
    } catch (_) { /* versión por defecto */ }
    setVersionLabels();

    let raw = null;
    try { raw = await inv('get-data'); } catch (_) { raw = null; }
    D = { apps: [], folders: [], settings: {} };
    if (raw && typeof raw === 'object') {
      D.apps = Array.isArray(raw.apps) ? raw.apps : [];
      D.folders = Array.isArray(raw.folders) ? raw.folders : [];
      D.settings = Object.assign({}, DEFAULT_SETTINGS, raw.settings && typeof raw.settings === 'object' ? raw.settings : {});
    }
    D.settings = normalizeSettings(D.settings);
    _hotkeyApplied = D.settings.hotkey || '';
    _autostartApplied = { enabled: !!D.settings.autoStart, delay: D.settings.startDelay ?? 120 };

    applyCfg(D.settings);
    _gridSig = gridSignature(D.settings);
    applyLang();
    renderGrid();
    inv('get-assets-path').then((p) => txt('ap-lbl', p)).catch(() => {});

    // Gatito de donación (mismo comportamiento que Crimson.Hov): primera visita
    // a los 30–50 s, luego cada 4–8 min; se pausa si la ventana está oculta,
    // hay un modal abierto o el ajuste "Ocultar publicidad" está activo.
    if (window.AccessHCat) {
      window.AccessHCat.init({
        getLang: () => LANG,
        isHidden: () => D.settings.hideAds === true,
        isWindowVisible: () => winVisible,
        isModalOpen: () => !!document.querySelector('.mo.show'),
        openExternal: (url) => Bridge.openExternal(url),
      });
    }

    startScanFlow();
    refreshMaximizedClass();
    refreshWindowVisible();
  }

  function gid() {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  function boot() {
    bindTitlebar();
    bindPanelsAndNav();
    bindSettings();
    bindAddPanel();
    bindModals();
    bindContextMenus();
    bindKeyboard();
    bindIpcEvents();
    bindAppEvents();
    initFolderWindow();
    initGlobalDrop();
    init();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
