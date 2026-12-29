/* ==========================================================================
   Zeus · núcleo de recordatorios
   Lo cargan la página y el service worker (importScripts), por eso no toca el
   DOM ni window. Decide qué avisar y guarda su estado en IndexedDB, porque el
   service worker no puede leer localStorage.
   ========================================================================== */
(function (root) {
  'use strict';

  const Z = (root.Zeus = root.Zeus || {});
  const D = Z.dates;

  const MIN_HOUR = 8; // no se avisa antes de las 8:00 a. m.
  const GRACE_DAYS = 3; // lo atrasado se sigue avisando hasta 3 días
  const DEFAULTS = { enabled: false, daysBefore: 10 };

  /* ---------- Almacén clave/valor en IndexedDB ---------- */

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = root.indexedDB.open('zeus-reminders', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('kv');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function withStore(mode, fn) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('kv', mode);
      const request = fn(tx.objectStore('kv'));
      tx.oncomplete = () => {
        db.close();
        resolve(request ? request.result : undefined);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    });
  }

  const kv = {
    get: (key) => withStore('readonly', (s) => s.get(key)).catch(() => undefined),
    set: (key, value) => withStore('readwrite', (s) => s.put(value, key)),
  };

  /* ---------- Qué avisar ---------- */

  function isProjectComplete(projectId, tasks) {
    const own = tasks.filter((t) => t.type === 'tarea' && t.projectId === projectId);
    return own.length > 0 && own.every((t) => t.status === 'done');
  }

  /**
   * Tareas y proyectos que vencen dentro de `windowDays` días (o llevan hasta 3 días de atraso)
   * y eventos de hoy y mañana. Lo ya hecho no se avisa.
   */
  function collect(snap, todayISO, windowDays) {
    const tasks = (snap && snap.tasks) || [];
    const projects = (snap && snap.projects) || [];
    const items = [];

    tasks.forEach((t) => {
      if (!t.date || t.status === 'done') return;
      const d = D.diffDays(t.date, todayISO);
      // Una tarea que se repite cada día solo se avisa el día que toca: no diez avisos iguales de golpe
      if (t.r && t.type !== 'evento' && d !== 0) return;
      if (t.type === 'evento') {
        if (d === 0 || d === 1) items.push({ kind: 'event', id: t.id, title: t.title, time: t.time || '', daysLeft: d });
      } else if (d >= -GRACE_DAYS && d <= windowDays) {
        items.push({ kind: 'task', id: t.id, title: t.title, time: t.time || '', daysLeft: d });
      }
    });

    projects.forEach((p) => {
      if (!p.dueDate || isProjectComplete(p.id, tasks)) return;
      const d = D.diffDays(p.dueDate, todayISO);
      if (d >= -GRACE_DAYS && d <= windowDays) items.push({ kind: 'project', id: p.id, title: p.name, time: '', daysLeft: d });
    });

    const order = { project: 0, task: 1, event: 2 };
    return items.sort((a, b) => a.daysLeft - b.daysLeft || order[a.kind] - order[b.kind] || a.title.localeCompare(b.title, 'es'));
  }

  function when(item) {
    const d = item.daysLeft;
    if (d < 0) return item.kind === 'task' ? 'Atrasada' : 'Atrasado';
    if (d === 0) return 'Hoy';
    if (d === 1) return 'Mañana';
    return 'En ' + d + ' días';
  }

  function line(item) {
    const label = item.kind === 'project' ? 'Proyecto «' + item.title + '»' : item.title;
    const time = item.time ? ' (' + D.formatTime(item.time) + ')' : '';
    return when(item) + ': ' + label + time;
  }

  /** Un solo aviso al día con todo junto, para no llenar la pantalla de notificaciones. */
  function digest(items) {
    if (!items.length) return null;
    const MAX = 4;
    const lines = items.slice(0, MAX).map(line);
    if (items.length > MAX) lines.push('y ' + (items.length - MAX) + ' más');
    const n = items.length;
    return { title: 'Zeus: ' + n + (n === 1 ? ' pendiente por vencer' : ' pendientes por vencer'), body: lines.join('\n'), count: n };
  }

  const getSettings = async () => Object.assign({}, DEFAULTS, await kv.get('settings'));

  /* ---------- Historial de avisos ---------- */
  // Los avisos se quedan en pantalla hasta que los cierras (donde el navegador lo permite), y un aviso
  // cerrado sin querer no se puede recuperar. Por eso se guardan los últimos en Ajustes, sin molestar.

  const HISTORY_MAX = 20;

  async function history() {
    const list = await kv.get('history');
    return Array.isArray(list) ? list : [];
  }

  async function record(message) {
    try {
      const list = await history();
      list.unshift({ at: Date.now(), title: message.title, body: message.body });
      await kv.set('history', list.slice(0, HISTORY_MAX));
    } catch (e) {
      /* el historial es un extra: si falla, el aviso ya salió */
    }
  }

  const clearHistory = () => kv.set('history', []).catch(() => null);

  /**
   * Revisa y, si toca, muestra el aviso del día. Lo llama la página (al abrir, al volver a ella
   * y cada 30 min) y el service worker (sincronización periódica). `show` lo aporta quien llama.
   */
  async function run(opts) {
    const settings = await getSettings();
    if (!settings.enabled) return { status: 'off' };
    if (opts.permission !== 'granted') return { status: 'no-permission' };
    if (!opts.force && new Date().getHours() < MIN_HOUR) return { status: 'too-early' };

    const today = D.todayISO();
    if (!opts.force && (await kv.get('lastDigest')) === today) return { status: 'already' };

    const message = digest(collect(await kv.get('snapshot'), today, settings.daysBefore));
    if (!message) return { status: 'nothing' };

    await kv.set('lastDigest', today);
    await opts.show(message);
    await record(message);
    return { status: 'shown', count: message.count };
  }

  Z.remindersCore = { DEFAULTS, MIN_HOUR, kv, collect, digest, run, getSettings, history, clearHistory };
})(typeof self !== 'undefined' ? self : window);
