/* ==========================================================================
   Zeus · copias de seguridad
   Como todo vive en el navegador, la única protección real es un archivo
   descargado. Aquí se descarga la copia y se recuerda cuándo fue la última.

   Es el único momento en que Zeus avisa por su cuenta: al intentar salir, y
   solo si hay cambios sin copiar y la última copia ya es antigua. En Inicio
   no aparece ningún aviso; el estado se ve en Ajustes y en el asistente.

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
  const FIRST_NUDGE_DAYS = 3; // con datos y sin ninguna copia, se considera pendiente pasados 3 días
  const EXIT_DAYS = 7; // al salir, se avisa si la última copia tiene 7 días o más (y hay cambios sin copiar)
  const PHONE_GAP_DAYS = 3; // en el teléfono, como mucho un aviso cada 3 días
  const STAY_OFFER_GAP = 60000; // tras «Quedarme», no se vuelve a ofrecer la copia antes de un minuto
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
    const stamps = [].concat(s.tasks.map((t) => t.createdAt), s.projects.map((p) => p.createdAt), s.notes.map((n) => n.updatedAt), s.books.map((b) => b.createdAt)).filter((n) => typeof n === 'number');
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
    const hasData = s.tasks.length + s.projects.length + s.notes.length + s.books.length > 0;
    const lastAt = typeof meta.lastAt === 'number' ? meta.lastAt : null;
    const days = lastAt === null ? null : Math.max(0, D.diffDays(D.todayISO(), D.toISO(new Date(lastAt))));
    let level = 'ok';
    if (!hasData) level = 'empty';
    else if (lastAt === null) level = dataAgeDays() >= FIRST_NUDGE_DAYS ? 'never' : 'new';
    else if (days >= STALE_DAYS) level = 'old';
    return { lastAt, days, hasData, level, needsBackup: level === 'never' || level === 'old' };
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
    write({ lastAt: Date.now() });
    notify();
  }

  /** Descarga todos los datos (con el texto de los libros) en un archivo .json y recuerda la fecha. */
  async function download() {
    let json;
    try {
      json = await Z.store.exportFull();
    } catch (err) {
      Z.ui.toast('No se pudo preparar la copia. Vuelve a intentarlo.', { timeout: 6000 });
      return;
    }
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = h('a', { href: url, download: 'zeus-copia-' + D.todayISO() + '.json' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    mark();
    Z.ui.toast('Copia descargada. Guárdala fuera del navegador (otra carpeta, un USB o tu correo).', { timeout: 6000 });
  }

  /* ---------- Aviso al salir ---------- */

  /**
   * Cuándo se tocaron los datos por última vez. Mira las fechas de cada elemento y, además, la última vez
   * que cambió algo en el almacén: así también cuenta lo que llega al vincular otro dispositivo, aunque
   * sus elementos sean más viejos que la última copia.
   */
  function latestChange() {
    const s = Z.store.get();
    const stamps = [].concat(
      s.tasks.map((t) => t.modifiedAt),
      s.projects.map((p) => p.modifiedAt),
      s.notes.map((n) => n.modifiedAt),
      s.categories.map((c) => c.modifiedAt),
      s.books.map((b) => b.modifiedAt),
      s.chapters.map((c) => c.modifiedAt),
      s.deleted.map((d) => d.at),
      [read().changedAt]
    );
    return stamps.filter((n) => typeof n === 'number' && isFinite(n)).reduce((a, b) => Math.max(a, b), 0);
  }

  /** ¿Conviene avisar si la persona intenta salir ahora? */
  function shouldWarnOnExit() {
    const st = status();
    if (!st.hasData) return false;
    if (st.lastAt === null) return dataAgeDays() >= FIRST_NUDGE_DAYS;
    return st.days >= EXIT_DAYS && latestChange() > st.lastAt;
  }

  let stayTimer = null;
  let lastOffer = 0;

  /**
   * Ordenadores: el navegador pregunta si quieres salir (su texto no se puede cambiar ni añadirle botones).
   * Si eliges «Quedarte», un instante después Zeus te ofrece descargar la copia en ese mismo momento,
   * con un aviso pequeño que no bloquea nada.
   */
  function onBeforeUnload(event) {
    if (!shouldWarnOnExit()) return;
    event.preventDefault();
    event.returnValue = ''; // algunos navegadores lo exigen
    clearTimeout(stayTimer);
    stayTimer = setTimeout(offerAfterStay, 500);
  }

  function offerAfterStay() {
    if (document.visibilityState !== 'visible' || Date.now() - lastOffer < STAY_OFFER_GAP) return;
    lastOffer = Date.now();
    Z.ui.toast('Te quedaste en Zeus. ¿Descargas ahora una copia de seguridad?', { action: { label: 'Descargar copia', onClick: download }, timeout: 12000 });
  }

  /**
   * Teléfono con Zeus instalado: ahí el navegador casi nunca deja preguntar al salir. Si ya diste permiso
   * para los avisos, al dejar la aplicación sale un solo aviso silencioso (como mucho cada 3 días).
   */
  function onLeave() {
    if (document.visibilityState !== 'hidden') return null;
    if (!shouldWarnOnExit()) return null;
    if (!(Z.pwa && Z.pwa.isStandalone())) return null;
    if (!window.matchMedia('(pointer: coarse)').matches) return null;
    if (!('Notification' in window) || Notification.permission !== 'granted') return null;
    if (!Z.reminders || !Z.reminders.getSettings().enabled) return null;
    if (!('serviceWorker' in navigator)) return null;
    const meta = read();
    if (typeof meta.leaveNoticeAt === 'number' && Date.now() - meta.leaveNoticeAt < PHONE_GAP_DAYS * DAY) return null;

    write({ leaveNoticeAt: Date.now() });
    const st = status();
    const body = (st.lastAt === null ? 'Todavía no has descargado ninguna copia.' : 'Tu última copia es de hace ' + st.days + ' días.') + ' Ábrelo y descárgala desde Ajustes.';
    return navigator.serviceWorker
      .getRegistration()
      .then((reg) =>
        reg && reg.active
          ? reg.showNotification('Zeus: copia de seguridad pendiente', {
              body,
              tag: 'zeus-backup',
              silent: true,
              icon: 'assets/icon-192.png',
              badge: 'assets/badge-96.png',
              lang: 'es',
              data: { url: './#/copia' },
            })
          : null
      )
      .catch(() => null);
  }

  window.addEventListener('beforeunload', onBeforeUnload);
  document.addEventListener('visibilitychange', onLeave);
  Z.store.subscribe(() => write({ changedAt: Date.now() }));

  Z.backup = { STALE_DAYS, EXIT_DAYS, status, describe, mark, download, shouldWarnOnExit, latestChange, onLeave };
})();
