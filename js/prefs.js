/* ==========================================================================
   Zeus · preferencias de este dispositivo
   Qué se ve en Inicio y en qué orden. Se guardan aparte de los datos (clave
   propia): no van en las copias de seguridad ni se comparten al vincular, porque
   cada pantalla (teléfono, computador) puede querer su propia disposición.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const KEY = 'zeus:ui:v1';

  let memory = null; // respaldo si el navegador no deja guardar

  function read() {
    try {
      const text = localStorage.getItem(KEY);
      if (text === null) return memory || {}; // nunca se guardó, o el navegador no deja guardar
      const raw = JSON.parse(text);
      return raw && typeof raw === 'object' ? raw : {};
    } catch (e) {
      return memory || {};
    }
  }

  function write(data) {
    memory = data;
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) {
      /* sin almacenamiento: dura solo esta sesión */
    }
  }

  const factory = () => Z.config.homeWidgets.map((w) => ({ id: w.id, show: w.show, wide: w.wide }));

  /**
   * Lista completa de widgets en el orden elegido. Lo que ya no existe se descarta y lo nuevo
   * (por ejemplo, un widget añadido en una versión futura) se agrega al final con sus valores de fábrica.
   */
  function normalizeHome(raw) {
    const catalog = new Map(Z.config.homeWidgets.map((w) => [w.id, w]));
    const seen = new Set();
    const out = [];
    (Array.isArray(raw) ? raw : []).forEach((e) => {
      if (!e || typeof e.id !== 'string' || !catalog.has(e.id) || seen.has(e.id)) return;
      seen.add(e.id);
      const base = catalog.get(e.id);
      out.push({ id: e.id, show: typeof e.show === 'boolean' ? e.show : base.show, wide: typeof e.wide === 'boolean' ? e.wide : base.wide });
    });
    factory().forEach((w) => {
      if (!seen.has(w.id)) out.push(w);
    });
    return out;
  }

  const emit = () => document.dispatchEvent(new CustomEvent('zeus:prefs'));

  function home() {
    const stored = read();
    return normalizeHome(stored.home);
  }

  function setHome(list) {
    write(Object.assign(read(), { v: 1, home: normalizeHome(list) }));
    emit();
  }

  function resetHome() {
    const data = read();
    delete data.home;
    write(Object.assign(data, { v: 1 }));
    emit();
  }

  const isCustomized = () => JSON.stringify(home()) !== JSON.stringify(factory());

  Z.prefs = { home, setHome, resetHome, isCustomized };
})();
