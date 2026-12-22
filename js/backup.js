/* ==========================================================================
   Zeus · copias de seguridad
   Como todo vive en el navegador, la única protección real es un archivo
   descargado. Aquí se descarga la copia y se recuerda cuándo fue la última,
   para avisar cuando pasa demasiado tiempo.

   La fecha de la última copia se guarda aparte de los datos (clave propia) y
   no se comparte al vincular dispositivos: cada dispositivo tiene la suya.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h } = Z.ui;
  const D = Z.dates;

  const KEY = 'zeus:backup:v1';
  const STALE_DAYS = 14; // desde aquí la copia se considera vieja
  const FIRST_NUDGE_DAYS = 3; // con datos y sin ninguna copia, se avisa pasados 3 días
  const SNOOZE_DAYS = 3; // «Recordármelo luego»
  const DAY = 86400000;

  function read() {
    try {
      const value = JSON.parse(localStorage.getItem(KEY));
      return value && typeof value === 'object' ? value : {};
    } catch (e) {
      return {};
    }
  }

  function write(patch) {
    try {
      localStorage.setItem(KEY, JSON.stringify(Object.assign(read(), patch)));
    } catch (e) {
      /* sin almacenamiento: la copia se descarga igual, solo no se recuerda */
    }
  }

  const notify = () => document.dispatchEvent(new CustomEvent('zeus:backup'));

  /** Antigüedad (en días) de lo más viejo que hay guardado. */
  function dataAgeDays() {
    const s = Z.store.get();
    const stamps = [].concat(s.tasks.map((t) => t.createdAt), s.projects.map((p) => p.createdAt), s.notes.map((n) => n.updatedAt)).filter((n) => typeof n === 'number');
    if (!stamps.length) return 0;
    return Math.floor((Date.now() - Math.min.apply(null, stamps)) / DAY);
  }

  /**
   * level: empty (nada que proteger) · new (datos recientes, aún sin copia) · ok ·
   *        never (con datos de hace días y ninguna copia) · old (última copia de hace 14 días o más)
   */
  function status() {
    const meta = read();
    const s = Z.store.get();
    const hasData = s.tasks.length + s.projects.length + s.notes.length > 0;
    const lastAt = typeof meta.lastAt === 'number' ? meta.lastAt : null;
    const days = lastAt === null ? null : Math.max(0, D.diffDays(D.todayISO(), D.toISO(new Date(lastAt))));
    let level = 'ok';
    if (!hasData) level = 'empty';
    else if (lastAt === null) level = dataAgeDays() >= FIRST_NUDGE_DAYS ? 'never' : 'new';
    else if (days >= STALE_DAYS) level = 'old';
    const snoozedUntil = typeof meta.snoozedUntil === 'number' ? meta.snoozedUntil : 0;
    return { lastAt, days, hasData, level, needsBackup: level === 'never' || level === 'old', snoozed: snoozedUntil > Date.now() };
  }

  /** Frase corta con el estado, para Ajustes y el asistente. */
  function describe(st) {
    const info = st || status();
    if (info.level === 'empty') return 'Todavía no hay datos que respaldar.';
    if (info.lastAt === null) return 'Todavía no has descargado ninguna copia.';
    if (info.days === 0) return 'Última copia: hoy.';
    if (info.days === 1) return 'Última copia: ayer.';
    return 'Última copia: hace ' + info.days + ' días.';
  }

  function mark() {
    write({ lastAt: Date.now(), snoozedUntil: 0 });
    notify();
  }

  function snooze() {
    write({ snoozedUntil: Date.now() + SNOOZE_DAYS * DAY });
    notify();
  }

  /** Descarga todos los datos en un archivo .json y recuerda la fecha. */
  function download() {
    const url = URL.createObjectURL(new Blob([Z.store.exportJSON()], { type: 'application/json' }));
    const a = h('a', { href: url, download: 'zeus-copia-' + D.todayISO() + '.json' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    mark();
    Z.ui.toast('Copia descargada. Guárdala fuera del navegador (otra carpeta, un USB o tu correo).', { timeout: 6000 });
  }

  Z.backup = { STALE_DAYS, status, describe, mark, snooze, download };
})();
