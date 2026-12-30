/* ==========================================================================
   Zeus · widgets de Inicio
   Cada widget es una tarjeta independiente. Inicio los pinta según lo que cada
   persona haya elegido en «Personalizar Inicio» (ver prefs.js y home-dialog.js).
   Un widget puede devolver null cuando no tiene nada que enseñar (p. ej. Atrasadas).
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon, plural, capitalize } = Z.ui;
  const store = Z.store;
  const D = Z.dates;
  const C = Z.components;

  const LIST_LIMIT = 6; // los widgets enseñan un resumen: lo demás está en su sección

  /** Estructura común: tarjeta con título (y algo a la derecha) y contenido. */
  function card(id, titleId, title, aside, ...body) {
    return h(
      'section',
      { class: 'panel widget', 'data-widget': id, 'aria-labelledby': titleId },
      h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: titleId }, title), aside || null),
      body
    );
  }

  const link = (href, text) => h('a', { class: 'muted', href }, text);

  /* ---------- Hoy ---------- */

  function hoy() {
    const todayISO = D.todayISO();
    const all = store.itemsOnDate(todayISO);
    // Las tareas diarias que ya hiciste hoy descansan: no se quedan aquí, vuelven mañana
    const items = all.filter((t) => !store.isResting(t));
    return card(
      'hoy', 'dash-today', 'Hoy', h('span', { class: 'muted' }, capitalize(D.long(todayISO))),
      C.quickAdd({ key: 'quick-dashboard', placeholder: 'Añade una tarea para hoy', defaults: { date: todayISO } }),
      items.length
        ? C.taskList(items, { showDate: false })
        : all.length
          ? C.emptyState('Todo listo por hoy', 'Las tareas diarias que marcaste volverán mañana.')
          : C.emptyState('Nada programado para hoy', 'Escribe arriba para añadir una tarea o mira lo que viene en el calendario.')
    );
  }

  /* ---------- Atrasadas ---------- */

  function atrasadas() {
    const overdue = store.overdue();
    if (!overdue.length) return null;
    return card('atrasadas', 'dash-overdue', 'Atrasadas', h('span', { class: 'muted' }, overdue.length + ' ' + plural(overdue.length, 'tarea', 'tareas')), C.taskList(overdue.slice(0, LIST_LIMIT + 2)), overdue.length > LIST_LIMIT + 2 ? link('#/tareas', 'y ' + (overdue.length - LIST_LIMIT - 2) + ' más en Tareas') : null);
  }

  /* ---------- Vencen pronto ---------- */

  function vencen() {
    // Lo de hoy y lo atrasado ya tiene su bloque; aquí van las tareas de mañana en adelante y los proyectos.
    // Los proyectos van primero: son pocos y su fecha pesa más que la de una tarea suelta.
    const all = Z.reminders.dueSoon().filter((i) => i.kind === 'project' || i.daysLeft >= 1);
    const items = all.filter((i) => i.kind === 'project').concat(all.filter((i) => i.kind !== 'project'));
    const days = Z.reminders.getSettings().daysBefore;
    const enabled = Z.reminders.getSettings().enabled && Z.reminders.permission() === 'granted';

    const rows = items.slice(0, 7).map((item) => {
      const iso = D.toISO(D.addDays(D.today(), item.daysLeft));
      const late = item.daysLeft < 0;
      const isProject = item.kind === 'project';
      return h(
        'li',
        { class: 'due-row' + (late ? ' is-overdue' : '') },
        h('span', { class: 'due-row__mark', 'aria-hidden': 'true' }, icon(isProject ? 'flag' : 'check')),
        h(
          isProject ? 'a' : 'button',
          isProject ? { class: 'due-row__main', href: '#/proyectos/' + item.id } : { class: 'due-row__main', type: 'button', onclick: () => Z.taskDialog.open({ id: item.id }) },
          h('span', { class: 'due-row__title' }, isProject ? 'Proyecto «' + item.title + '»' : item.title),
          h('span', { class: 'due-row__when' }, D.dueText(iso))
        )
      );
    });

    const hidden = items.length - rows.length;
    return card(
      'vencen', 'dash-due', 'Vencen pronto', h('span', { class: 'muted' }, 'próximos ' + days + ' días'),
      rows.length ? h('ul', { class: 'due-list' }, rows) : C.emptyState('Nada por vencer', 'Las tareas y proyectos con fecha aparecen aquí con tiempo de sobra.'),
      hidden > 0 ? h('a', { class: 'muted due-more', href: '#/tareas' }, 'y ' + hidden + ' más en Tareas') : null,
      Z.reminders.supported && !enabled
        ? h('button', { class: 'btn btn--subtle btn--sm due-notify', type: 'button', onclick: () => Z.settings.open({ focus: 'reminders' }) }, icon('clock'), 'Activar avisos')
        : null
    );
  }

  /* ---------- Esta semana ---------- */

  function semana() {
    const start = D.startOfWeek(D.today());
    const byDate = store.groupByDate();
    const todayISO = D.todayISO();
    const days = [];
    for (let i = 0; i < 7; i++) {
      const date = D.addDays(start, i);
      const iso = D.toISO(date);
      const items = byDate.get(iso) || [];
      const bars = items.slice(0, 4).map((t) => h('i', { style: { '--c': C.projectColor(t.projectId) || 'var(--neutral)' } }));
      days.push(
        h(
          'a',
          {
            class: 'wk-day' + (iso === todayISO ? ' is-today' : ''),
            href: '#/calendario',
            'aria-label': capitalize(D.long(iso)) + ', ' + items.length + ' ' + plural(items.length, 'elemento', 'elementos'),
            onclick: (e) => {
              e.preventDefault();
              Z.views.calendar.focusDate(iso);
              Z.router.go('/calendario');
            },
          },
          h('span', { class: 'wk-day__name' }, D.WEEKDAYS_MON_FIRST[i]),
          h('span', { class: 'wk-day__num' }, date.getDate()),
          h('span', { class: 'wk-day__bars' }, bars)
        )
      );
    }
    return card('semana', 'dash-week', 'Esta semana', link('#/calendario', 'Abrir calendario'), h('div', { class: 'week-strip' }, days));
  }

  /* ---------- Calendario (el mes entero) ---------- */

  let miniMonth = D.startOfMonth(D.today()); // el mes que se ve se recuerda mientras no recargues

  function calendario() {
    const title = h('h2', { class: 'section-title', id: 'dash-cal' });
    const grid = h('div', { class: 'mini-cal__grid' });
    const todayBtn = h('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => go(D.startOfMonth(D.today())) }, 'Hoy');

    function go(month) {
      miniMonth = month;
      paint();
    }

    function paint() {
      title.textContent = capitalize(D.monthTitle(miniMonth));
      todayBtn.hidden = miniMonth.getTime() === D.startOfMonth(D.today()).getTime();
      const byDate = store.groupByDate();
      const deadlines = store.deadlinesByDate();
      const todayISO = D.todayISO();
      grid.replaceChildren(
        ...D.WEEKDAYS_MON_FIRST.map((n) => h('span', { class: 'mini-cal__dow', 'aria-hidden': 'true' }, n)),
        ...D.monthGrid(miniMonth).map((date) => {
          const iso = D.toISO(date);
          const items = byDate.get(iso) || [];
          const due = deadlines.get(iso) || [];
          const count = items.length + due.length;
          const colors = [];
          items.forEach((t) => {
            const c = C.projectColor(t.projectId) || 'var(--neutral)';
            if (!colors.includes(c) && colors.length < 3) colors.push(c);
          });
          return h(
            'button',
            {
              class: 'mini-day' + (date.getMonth() !== miniMonth.getMonth() ? ' is-other' : '') + (iso === todayISO ? ' is-today' : '') + (due.length ? ' has-deadline' : ''),
              type: 'button',
              'aria-label': (iso === todayISO ? 'Hoy, ' + D.long(iso) : capitalize(D.long(iso))) + (count ? ', ' + count + ' ' + plural(count, 'elemento', 'elementos') : ', sin nada') + (due.length ? ', vence un proyecto' : ''),
              title: due.length ? 'Vence un proyecto' : null,
              onclick: () => {
                Z.views.calendar.focusDate(iso);
                Z.router.go('/calendario');
              },
            },
            h('span', { class: 'mini-day__num' }, date.getDate()),
            h('span', { class: 'mini-day__dots', 'aria-hidden': 'true' }, colors.map((c) => h('i', { style: { '--c': c } })))
          );
        })
      );
    }

    paint();
    return h(
      'section',
      { class: 'panel widget', 'data-widget': 'calendario', 'aria-labelledby': 'dash-cal' },
      h(
        'div',
        { class: 'section-head' },
        title,
        h(
          'div',
          { class: 'mini-cal__nav' },
          todayBtn,
          h('button', { class: 'icon-btn icon-btn--sm', type: 'button', 'aria-label': 'Mes anterior', onclick: () => go(D.addMonths(miniMonth, -1)) }, icon('chevron-left')),
          h('button', { class: 'icon-btn icon-btn--sm', type: 'button', 'aria-label': 'Mes siguiente', onclick: () => go(D.addMonths(miniMonth, 1)) }, icon('chevron-right'))
        )
      ),
      h('div', { class: 'mini-cal' }, grid),
      link('#/calendario', 'Abrir el calendario completo')
    );
  }

  /* ---------- Tareas ---------- */

  function tareas() {
    const open = store.visibleTasks().filter((t) => t.type === 'tarea' && (t.status !== 'done' || store.isLingering(t))).sort(store.compareTasks);
    return card(
      'tareas', 'dash-tasks', 'Tareas', h('span', { class: 'muted' }, open.length + ' ' + plural(open.length, 'pendiente', 'pendientes')),
      open.length ? C.taskList(open.slice(0, LIST_LIMIT)) : C.emptyState('Todo al día', 'No tienes tareas pendientes.'),
      open.length > LIST_LIMIT ? link('#/tareas', 'y ' + (open.length - LIST_LIMIT) + ' más en Tareas') : link('#/tareas', 'Abrir Tareas')
    );
  }

  /* ---------- Proyectos ---------- */

  function proyectos() {
    const projects = store.get().projects;
    return card(
      'proyectos', 'dash-projects', 'Proyectos', link('#/proyectos', 'Ver todos'),
      projects.length
        ? h(
            'div',
            { class: 'proj-lines' },
            projects.slice(0, 8).map((p) => {
              const stats = store.projectStats(p.id);
              return h('a', { class: 'proj-line', href: '#/proyectos/' + p.id }, C.projectPill(p), h('span', { class: 'proj-line__count' }, stats.done + ' de ' + stats.total), C.segments(stats, p.color));
            })
          )
        : C.emptyState('Aún no tienes proyectos', 'Agrupa tareas relacionadas para ver cuánto avanzas.', h('button', { class: 'btn btn--subtle', type: 'button', onclick: () => Z.projectDialog.open() }, 'Crear proyecto'))
    );
  }

  /* ---------- Notas ---------- */

  function notas() {
    const list = store.sortedNotes().slice(0, 4); // las fijadas primero, luego las más recientes
    return card(
      'notas', 'dash-note', 'Notas', link('#/notas', 'Abrir notas'),
      list.length
        ? h(
            'ul',
            { class: 'mini-notes' },
            list.map((n) => {
              const color = store.noteColor(n);
              const cat = n.categoryId ? store.getCategory(n.categoryId) : null;
              const kind = n.type && n.type !== 'texto' ? Z.noteTypes.info(n.type) : null;
              return h(
                'li',
                null,
                h(
                  'a',
                  { class: 'mini-note' + (color ? ' has-color' : ''), href: '#/notas/' + n.id, style: color ? { '--c': color } : null },
                  h('span', { class: 'mini-note__title' }, kind ? icon(kind.icon) : null, n.pinned ? icon('pin') : null, h('span', null, n.title || 'Nota sin título')),
                  n.body ? h('span', { class: 'mini-note__body' }, n.body) : kind ? h('span', { class: 'mini-note__body' }, kind.name) : null,
                  cat ? h('span', { class: 'mini-note__cat' }, h('i', { class: 'dot', style: { '--c': cat.color }, 'aria-hidden': 'true' }), cat.name) : null
                )
              );
            })
          )
        : C.emptyState('Aún no tienes notas', 'Guarda ideas, listas o apuntes.', h('button', { class: 'btn btn--subtle', type: 'button', onclick: () => Z.router.go('/notas') }, 'Ir a Notas'))
    );
  }

  const RENDERERS = { hoy, atrasadas, vencen, semana, calendario, tareas, proyectos, notas };

  /** Pinta un widget por su id. Devuelve null si no existe o no tiene nada que mostrar. */
  function render(id) {
    const fn = RENDERERS[id];
    if (!fn) return null;
    try {
      return fn();
    } catch (err) {
      console.error(err); // un widget roto no debe dejar Inicio en blanco
      return null;
    }
  }

  Z.widgets = { render, ids: Object.keys(RENDERERS) };
})();
