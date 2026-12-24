/* ==========================================================================
   Zeus · tema: modo (claro / oscuro / automático) y paleta de fondo
   Se carga en el <head>, sin defer, para fijar el tema antes del primer pintado.
   La paleta se guarda aparte del modo: cada persona elige «claro u oscuro» y,
   además, con qué color de fondo (las versiones están en css/themes.css).
   ========================================================================== */
(function () {
  'use strict';

  var Z = (window.Zeus = window.Zeus || {});
  var KEY = 'zeus:theme';
  var PALETTE_KEY = 'zeus:palette';
  // Debe coincidir con las paletas de css/themes.css (las genera tools/make-themes.js)
  var PALETTES = [
    { id: 'tormenta', name: 'Tormenta' },
    { id: 'rubi', name: 'Rubí' },
    { id: 'atardecer', name: 'Atardecer' },
    { id: 'bosque', name: 'Bosque' },
    { id: 'oceano', name: 'Océano' },
    { id: 'amatista', name: 'Amatista' },
    { id: 'rosa', name: 'Rosa' },
    { id: 'grafito', name: 'Grafito' },
  ];
  var media = window.matchMedia('(prefers-color-scheme: dark)');

  var chosenMode = null; // lo elegido en esta sesión: vale aunque el navegador no deje guardar

  function stored() {
    if (chosenMode) return chosenMode;
    try {
      var v = localStorage.getItem(KEY);
      return v === 'light' || v === 'dark' ? v : 'auto';
    } catch (e) {
      return 'auto';
    }
  }

  var chosen = null;

  function storedPalette() {
    if (chosen) return chosen;
    try {
      var v = localStorage.getItem(PALETTE_KEY);
      return PALETTES.some(function (p) { return p.id === v; }) ? v : 'tormenta';
    } catch (e) {
      return 'tormenta';
    }
  }

  function applyPalette() {
    var id = storedPalette();
    if (id === 'tormenta') document.documentElement.removeAttribute('data-palette');
    else document.documentElement.setAttribute('data-palette', id);
    return id;
  }

  function effective(mode) {
    return mode === 'auto' ? (media.matches ? 'dark' : 'light') : mode;
  }

  function apply() {
    var mode = stored();
    var eff = effective(mode);
    document.documentElement.setAttribute('data-theme', eff);
    var palette = applyPalette();
    document.dispatchEvent(new CustomEvent('zeus:theme', { detail: { mode: mode, effective: eff, palette: palette } }));
  }

  Z.theme = {
    get: stored,
    effective: function () {
      return effective(stored());
    },
    set: function (mode) {
      chosenMode = mode === 'light' || mode === 'dark' ? mode : 'auto';
      try {
        if (mode === 'auto') localStorage.removeItem(KEY);
        else localStorage.setItem(KEY, mode);
      } catch (e) {
        /* sin almacenamiento: el cambio dura solo esta sesión */
      }
      apply();
    },
    palettes: PALETTES,
    getPalette: storedPalette,
    setPalette: function (id) {
      if (!PALETTES.some(function (p) { return p.id === id; })) return;
      try {
        if (id === 'tormenta') localStorage.removeItem(PALETTE_KEY);
        else localStorage.setItem(PALETTE_KEY, id);
      } catch (e) {
        /* sin almacenamiento: el cambio dura solo esta sesión */
      }
      chosen = id;
      apply();
    },
    toggle: function () {
      this.set(this.effective() === 'dark' ? 'light' : 'dark');
    },
  };

  if (media.addEventListener) {
    media.addEventListener('change', function () {
      if (stored() === 'auto') apply();
    });
  }

  document.documentElement.setAttribute('data-theme', effective(stored()));
  applyPalette();
})();
