/* ==========================================================================
   Zeus · enrutador por hash (#/inicio, #/calendario, #/proyectos/abc…)
   Funciona abriendo index.html directamente, sin servidor.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const routes = [];
  let current = null;
  let refreshQueued = false;

  function add(pattern, view) {
    const keys = [];
    const source = '^' + pattern.replace(/:([a-z]+)/g, (_, key) => {
      keys.push(key);
      return '([^/]+)';
    }) + '/?$';
    routes.push({ re: new RegExp(source), keys, view });
  }

  const currentPath = () => (location.hash || '').replace(/^#/, '') || '/inicio';

  function resolve(path) {
    for (const r of routes) {
      const m = r.re.exec(path);
      if (m) {
        const params = {};
        r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
        return { view: r.view, params, path };
      }
    }
    return null;
  }

  /* Al repintar se conserva el foco del teclado y lo que se estaba escribiendo */

  function capture(main) {
    const el = document.activeElement;
    const focusKey = el && main.contains(el) ? el.getAttribute('data-focus-key') : null;
    let selection = null;
    if (focusKey) {
      try {
        selection = [el.selectionStart, el.selectionEnd];
      } catch (e) {
        /* el elemento no admite selección */
      }
    }
    const values = {};
    main.querySelectorAll('[data-keep]').forEach((input) => (values[input.getAttribute('data-keep')] = input.value));
    return { focusKey, selection, values };
  }

  function restore(main, saved) {
    Object.keys(saved.values).forEach((key) => {
      const input = main.querySelector('[data-keep="' + key + '"]');
      if (input) input.value = saved.values[key];
    });
    if (!saved.focusKey) return;
    const target = main.querySelector('[data-focus-key="' + saved.focusKey + '"]');
    if (!target) return;
    target.focus({ preventScroll: true });
    if (saved.selection && saved.selection[0] !== null) {
      try {
        target.setSelectionRange(saved.selection[0], saved.selection[1]);
      } catch (e) {
        /* ignorar */
      }
    }
  }

  function markActive() {
    const nav = current && current.view.nav;
    document.querySelectorAll('[data-nav]').forEach((a) => {
      if (a.getAttribute('data-nav') === nav) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    const projectId = current && current.view === Z.views.project ? current.params.id : null;
    document.querySelectorAll('[data-project]').forEach((a) => {
      if (a.getAttribute('data-project') === projectId) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  function render(options) {
    const opts = options || {};
    const found = resolve(currentPath());
    if (!found) {
      go('/inicio', { replace: true });
      return;
    }
    const main = document.getElementById('main');
    const scroll = opts.keepScroll ? main.scrollTop : 0;
    const saved = opts.keepScroll ? capture(main) : null;

    current = found;
    let node;
    try {
      node = found.view.render(found.params);
    } catch (err) {
      console.error(err);
      node = Z.ui.h('div', { class: 'page' }, Z.components.emptyState('Algo salió mal al mostrar esta página', 'Recarga la página. Si el problema continúa, descarga una copia desde Ajustes.'));
    }
    if (node === null) return; // la vista redirigió a otra ruta

    main.replaceChildren(node);
    main.scrollTop = scroll;
    document.title = found.view.title + ' · Zeus';
    markActive();

    if (saved) restore(main, saved);
    else main.focus({ preventScroll: true });
  }

  /** Repintado diferido: varios cambios seguidos producen un solo pintado. */
  function refresh() {
    if (refreshQueued) return;
    refreshQueued = true;
    requestAnimationFrame(() => {
      refreshQueued = false;
      render({ keepScroll: true });
    });
  }

  function go(path, options) {
    const target = '#' + path;
    if (location.hash === target) {
      render();
      return;
    }
    if (options && options.replace) location.replace(target);
    else location.hash = target;
  }

  /** Valores iniciales para "Nueva tarea" según la vista en la que estés. */
  function newTaskDefaults() {
    if (current && current.view.newTaskDefaults) return current.view.newTaskDefaults(current.params) || {};
    return {};
  }

  /** Atajo de la app instalada: abre el formulario de nueva tarea y vuelve a Inicio. */
  const newTaskView = {
    nav: 'inicio',
    title: 'Nueva tarea',
    render() {
      go('/inicio', { replace: true });
      setTimeout(() => Z.taskDialog && Z.taskDialog.open({ date: Z.dates.todayISO() }), 80);
      return null;
    },
  };

  /** Destino del aviso de copia pendiente en el teléfono: vuelve a Inicio y abre Ajustes en «Tus datos». */
  const backupView = {
    nav: 'inicio',
    title: 'Copia de seguridad',
    render() {
      go('/inicio', { replace: true });
      setTimeout(() => Z.settings && Z.settings.open({ focus: 'data' }), 80);
      return null;
    },
  };

  function start() {
    add('/inicio', Z.views.dashboard);
    add('/nueva-tarea', newTaskView);
    add('/copia', backupView);
    add('/calendario', Z.views.calendar);
    add('/tareas', Z.views.tasks);
    add('/proyectos', Z.views.projects);
    add('/proyectos/:id', Z.views.project);
    add('/notas', Z.views.notes);
    add('/notas/:id', Z.views.notes);
    add('/libros', Z.views.books);
    add('/libros/:id', Z.views.books);
    add('/libros/:id/:chapter', Z.views.books);
    window.addEventListener('hashchange', () => render());
    render();
  }

  Z.router = { start, go, render, refresh, markActive, newTaskDefaults };
})();
