/* ==========================================================================
   Zeus · recordatorios (lado de la página)
   Un aviso al día con lo que vence en los próximos N días (10 por defecto).
   - Con Zeus abierto: se revisa al abrir, al volver a la pestaña y cada 30 min.
   - Con Zeus cerrado: solo si el navegador lo permite (ver backgroundSupport).
   Todo ocurre en el dispositivo; no hay servidor que envíe nada.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const core = Z.remindersCore;
  const store = Z.store;
  const D = Z.dates;

  const KEY = 'zeus:reminders';
  const CHECK_EVERY = 30 * 60 * 1000;
  const SYNC_TAG = 'zeus-reminders';
  const supported = 'Notification' in window;

  const clampDays = (n) => {
    n = Math.round(Number(n));
    return n >= 1 && n <= 60 ? n : core.DEFAULTS.daysBefore;
  };

  function readSettings() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
      return { enabled: raw.enabled === true, daysBefore: clampDays(raw.daysBefore) };
    } catch (e) {
      return Object.assign({}, core.DEFAULTS);
    }
  }

  let settings = readSettings();
  let snapshotTimer = null;

  function persistSettings() {
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch (e) {
      /* sin almacenamiento: dura solo esta sesión */
    }
    return core.kv.set('settings', settings).catch(() => null);
  }

  /* ---------- Copia mínima para el service worker ---------- */

  function minimalSnapshot() {
    const s = store.get();
    return {
      tasks: s.tasks.map((t) => ({ id: t.id, title: t.title, type: t.type, date: t.date, time: t.time, status: t.status, projectId: t.projectId, r: t.repeat ? 1 : 0 })),
      projects: s.projects.map((p) => ({ id: p.id, name: p.name, dueDate: p.dueDate })),
    };
  }

  function writeSnapshot() {
    clearTimeout(snapshotTimer);
    return core.kv.set('snapshot', minimalSnapshot()).catch(() => null);
  }

  function scheduleSnapshot() {
    clearTimeout(snapshotTimer);
    snapshotTimer = setTimeout(writeSnapshot, 500);
  }

  /* ---------- Mostrar avisos ---------- */

  const withTimeout = (promise, ms) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);

  async function show(message) {
    // El sonido elegido suena desde la página; si pudo sonar, el aviso va sin el sonido del sistema para no repetirlo
    const sound = Z.sounds ? await Z.sounds.forNotification().catch(() => ({ silent: false })) : { silent: false };
    const options = {
      silent: sound.silent,
      body: message.body,
      tag: 'zeus-digest',
      requireInteraction: true, // se queda hasta que lo cierres (Chrome y Edge en ordenador)
      icon: 'assets/icon-192.png',
      badge: 'assets/badge-96.png',
      lang: 'es',
      data: { url: './#/inicio' },
    };
    const reg = 'serviceWorker' in navigator ? await withTimeout(navigator.serviceWorker.getRegistration(), 1500).catch(() => null) : null;
    if (reg && reg.active) return reg.showNotification(message.title, options);
    const n = new Notification(message.title, options);
    n.onclick = () => {
      window.focus();
      n.close();
    };
  }

  async function check(opts) {
    if (!supported) return { status: 'unsupported' };
    await writeSnapshot();
    try {
      return await core.run({ permission: Notification.permission, show, force: !!(opts && opts.force) });
    } catch (e) {
      console.error(e);
      return { status: 'error' };
    }
  }

  /* ---------- Segundo plano (solo Chrome y Edge con la app instalada) ---------- */

  async function readyRegistration() {
    if (!('serviceWorker' in navigator)) return null;
    return withTimeout(navigator.serviceWorker.ready, 1500).catch(() => null);
  }

  async function registerBackground() {
    try {
      const reg = await readyRegistration();
      if (!reg || !('periodicSync' in reg)) return false;
      const status = await navigator.permissions.query({ name: 'periodic-background-sync' });
      if (status.state !== 'granted') return false;
      await reg.periodicSync.register(SYNC_TAG, { minInterval: 12 * 3600 * 1000 });
      return true;
    } catch (e) {
      return false;
    }
  }

  async function unregisterBackground() {
    try {
      const reg = await readyRegistration();
      if (reg && 'periodicSync' in reg) await reg.periodicSync.unregister(SYNC_TAG);
    } catch (e) {
      /* nada que quitar */
    }
  }

  /** 'ready' | 'needs-install' | 'denied' | 'unsupported' */
  async function backgroundSupport() {
    const reg = await readyRegistration();
    if (!reg || !('periodicSync' in reg)) return 'unsupported';
    if (!Z.pwa.isStandalone()) return 'needs-install';
    try {
      const status = await navigator.permissions.query({ name: 'periodic-background-sync' });
      return status.state === 'granted' ? 'ready' : 'denied';
    } catch (e) {
      return 'unsupported';
    }
  }

  /* ---------- Acciones de la interfaz ---------- */

  async function enable() {
    if (!supported) return { ok: false, reason: 'unsupported' };
    let permission = Notification.permission;
    if (permission === 'default') permission = await Notification.requestPermission();
    if (permission !== 'granted') return { ok: false, reason: permission };
    settings.enabled = true;
    await persistSettings();
    await writeSnapshot();
    const background = await registerBackground();
    startTimers();
    const result = await check();
    return { ok: true, background, result };
  }

  async function disable() {
    settings.enabled = false;
    await persistSettings();
    await unregisterBackground();
    stopTimers();
  }

  async function setDays(n) {
    settings.daysBefore = clampDays(n);
    await persistSettings();
    scheduleSnapshot();
    document.dispatchEvent(new CustomEvent('zeus:reminders'));
  }

  async function sendTest() {
    if (!supported || Notification.permission !== 'granted') return false;
    const first = core.digest(core.collect(minimalSnapshot(), D.todayISO(), settings.daysBefore));
    await show(
      first
        ? { title: 'Aviso de prueba: ' + first.title, body: first.body }
        : { title: 'Zeus: aviso de prueba', body: 'Así verás tus recordatorios. Ahora mismo no tienes nada que venza en los próximos ' + settings.daysBefore + ' días.' }
    );
    return true;
  }

  /** Lo que vence pronto, para la lista de Inicio (funciona aunque los avisos estén apagados). */
  function dueSoon() {
    return core.collect(minimalSnapshot(), D.todayISO(), settings.daysBefore).filter((i) => i.kind !== 'event');
  }

  /* ---------- Revisiones periódicas con la página abierta ---------- */

  let interval = null;
  const onVisible = () => document.visibilityState === 'visible' && settings.enabled && check();

  function startTimers() {
    stopTimers();
    interval = setInterval(() => settings.enabled && check(), CHECK_EVERY);
    document.addEventListener('visibilitychange', onVisible);
  }

  function stopTimers() {
    clearInterval(interval);
    interval = null;
    document.removeEventListener('visibilitychange', onVisible);
  }

  function start() {
    store.subscribe(scheduleSnapshot);
    persistSettings();
    writeSnapshot();
    if (settings.enabled && supported && Notification.permission === 'granted') {
      startTimers();
      registerBackground();
      setTimeout(check, 1200);
    } else if (settings.enabled) {
      // El permiso se retiró desde el navegador
      settings.enabled = false;
      persistSettings();
    }
  }

  Z.reminders = {
    supported,
    permission: () => (supported ? Notification.permission : 'unsupported'),
    getSettings: () => Object.assign({}, settings),
    enable, disable, setDays, check, sendTest, dueSoon, backgroundSupport, start,
  };
})();
