/* ==========================================================================
   Zeus · tema (claro / oscuro / automático)
   Se carga en el <head>, sin defer, para fijar el tema antes del primer pintado.
   ========================================================================== */
(function () {
  'use strict';

  var Z = (window.Zeus = window.Zeus || {});
  var KEY = 'zeus:theme';
  var media = window.matchMedia('(prefers-color-scheme: dark)');

  function stored() {
    try {
      var v = localStorage.getItem(KEY);
      return v === 'light' || v === 'dark' ? v : 'auto';
    } catch (e) {
      return 'auto';
    }
  }

  function effective(mode) {
    return mode === 'auto' ? (media.matches ? 'dark' : 'light') : mode;
  }

  function apply() {
    var mode = stored();
    var eff = effective(mode);
    document.documentElement.setAttribute('data-theme', eff);
    document.dispatchEvent(new CustomEvent('zeus:theme', { detail: { mode: mode, effective: eff } }));
  }

  Z.theme = {
    get: stored,
    effective: function () {
      return effective(stored());
    },
    set: function (mode) {
      try {
        if (mode === 'auto') localStorage.removeItem(KEY);
        else localStorage.setItem(KEY, mode);
      } catch (e) {
        /* sin almacenamiento: el cambio dura solo esta sesión */
      }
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
})();
