/* ==========================================================================
   Zeus · vista Inicio
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon, plural, capitalize } = Z.ui;
  const store = Z.store;
  const D = Z.dates;
  const C = Z.components;

  function summary(items, overdue) {
    const tasks = items.filter((t) => t.type === 'tarea' && t.status !== 'done').length;
    const events = items.filter((t) => t.type === 'evento').length;
    const parts = [];
    if (tasks) parts.push(tasks + ' ' + plural(tasks, 'tarea', 'tareas'));
    if (events) parts.push(events + ' ' + plural(events, 'evento', 'eventos'));

    let text = parts.length ? 'Hoy tienes ' + parts.join(' y ') + '.' : 'No tienes nada pendiente para hoy.';
    if (overdue) {
      text += overdue === 1 ? ' Hay 1 tarea atrasada.' : ' Hay ' + overdue + ' tareas atrasadas.';
    }
    if (!parts.length && !overdue) text += ' Añade una tarea o revisa el calendario.';
    return text;
  }

  function welcome() {
    const name = h('input', { class: 'input', type: 'text', id: 'wl-name', maxlength: 40, autocomplete: 'given-name', placeholder: 'Tu nombre' });
    return h(
      'section',
      { class: 'welcome', 'aria-labelledby': 'wl-title' },
      h(
        'div',
        null,
        h('h2', { id: 'wl-title' }, 'Bienvenido a Zeus'),
        h('p', null, 'Zeus es una herramienta poderosa y versátil para gestionar tus proyectos y tareas de manera eficiente.'),
        h('p', null, 'Todo lo que escribas se queda en este navegador: no hay cuentas ni servidores. Por eso conviene hacer copias de seguridad.'),
        h(
          'button',
          {
            class: 'btn btn--ghost welcome__sample',
            type: 'button',
            onclick: () => {
              store.loadSample();
              Z.ui.toast('Datos de ejemplo cargados. Puedes borrarlos desde Ajustes.');
            },
          },
          'Cargar datos de ejemplo'
        ),
        h('button', { class: 'btn btn--ghost welcome__sample', type: 'button', id: 'wl-guide', onclick: () => Z.guide.open() }, 'Leer la guía de uso')
      ),
      h(
        'form',
        {
          class: 'welcome__form',
          onsubmit: (e) => {
            e.preventDefault();
            store.setProfile({ name: name.value.trim(), welcomed: true });
          },
        },
        h('label', { for: 'wl-name' }, '¿Cómo te llamas?'),
        h('div', { class: 'welcome__row' }, name, h('button', { class: 'btn btn--primary', type: 'submit' }, 'Empezar'))
      )
    );
  }

  /** Recordatorio discreto cuando pasa demasiado tiempo sin descargar una copia. */
  function backupNotice() {
    const st = Z.backup.status();
    if (!st.needsBackup || st.snoozed) return null;
    const text =
      st.lastAt === null
        ? 'Aún no has descargado ninguna copia de seguridad. Tus datos solo están en este navegador y pueden borrarse.'
        : 'Hace ' + st.days + ' días que no descargas una copia de seguridad. Tus datos solo están en este navegador y pueden borrarse.';
    return h(
      'section',
      { class: 'notice', id: 'backup-notice', 'aria-label': 'Copia de seguridad' },
      h('span', { class: 'notice__mark', 'aria-hidden': 'true' }, icon('alert')),
      h('p', { class: 'notice__text' }, text),
      h(
        'div',
        { class: 'notice__actions' },
        h('button', { class: 'btn btn--primary btn--sm', type: 'button', id: 'notice-download', onclick: () => Z.backup.download() }, icon('download'), 'Descargar copia'),
        h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'notice-later', onclick: () => Z.backup.snooze() }, 'Recordármelo luego')
      )
    );
  }

  function weekStrip() {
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
    return h('div', { class: 'week-strip' }, days);
  }

  function projectLines() {
    const projects = store.get().projects;
    if (!projects.length) {
      return C.emptyState('Aún no tienes proyectos', 'Agrupa tareas relacionadas para ver cuánto avanzas.', h('button', { class: 'btn btn--subtle', type: 'button', onclick: () => Z.projectDialog.open() }, 'Crear proyecto'));
    }
    return h(
      'div',
      { class: 'proj-lines' },
      projects.map((p) => {
        const stats = store.projectStats(p.id);
        return h(
          'a',
          { class: 'proj-line', href: '#/proyectos/' + p.id },
          C.projectPill(p),
          h('span', { class: 'proj-line__count' }, stats.done + ' de ' + stats.total),
          C.segments(stats, p.color)
        );
      })
    );
  }

  /** Tareas y proyectos que vencen dentro del plazo de aviso (10 días por defecto). */
  function dueSoonPanel() {
    // Lo de hoy y lo atrasado ya tiene su bloque; aquí van las tareas de mañana en adelante y los proyectos
    // Los proyectos van primero: son pocos y su fecha pesa más que la de una tarea suelta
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
          isProject
            ? { class: 'due-row__main', href: '#/proyectos/' + item.id }
            : { class: 'due-row__main', type: 'button', onclick: () => Z.taskDialog.open({ id: item.id }) },
          h('span', { class: 'due-row__title' }, isProject ? 'Proyecto «' + item.title + '»' : item.title),
          h('span', { class: 'due-row__when' }, D.dueText(iso))
        )
      );
    });

    const hidden = items.length - rows.length;
    const canNotify = Z.reminders.supported;

    return h(
      'section',
      { class: 'panel', 'aria-labelledby': 'dash-due' },
      h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'dash-due' }, 'Vencen pronto'), h('span', { class: 'muted' }, 'próximos ' + days + ' días')),
      rows.length
        ? h('ul', { class: 'due-list' }, rows)
        : C.emptyState('Nada por vencer', 'Las tareas y proyectos con fecha aparecen aquí con tiempo de sobra.'),
      hidden > 0 ? h('a', { class: 'muted due-more', href: '#/tareas' }, 'y ' + hidden + ' más en Tareas') : null,
      canNotify && !enabled
        ? h(
            'button',
            { class: 'btn btn--subtle btn--sm due-notify', type: 'button', onclick: () => Z.settings.open({ focus: 'reminders' }) },
            icon('clock'),
            'Activar avisos'
          )
        : null
    );
  }

  function render() {
    const s = store.get();
    const todayISO = D.todayISO();
    const items = store.itemsOnDate(todayISO);
    const overdue = store.overdue();
    const name = s.profile.name;
    const pinned = store.sortedNotes().find((n) => n.pinned);

    const todayBlock = h(
      'section',
      { 'aria-labelledby': 'dash-today' },
      h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'dash-today' }, 'Hoy'), h('span', { class: 'muted' }, capitalize(D.long(todayISO)))),
      C.quickAdd({ key: 'quick-dashboard', placeholder: 'Añade una tarea para hoy', defaults: { date: todayISO } }),
      items.length
        ? C.taskList(items, { showDate: false })
        : C.emptyState('Nada programado para hoy', 'Escribe arriba para añadir una tarea o mira lo que viene en el calendario.')
    );

    const overdueBlock = overdue.length
      ? h(
          'section',
          { 'aria-labelledby': 'dash-overdue' },
          h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'dash-overdue' }, 'Atrasadas'), h('span', { class: 'muted' }, overdue.length + ' ' + plural(overdue.length, 'tarea', 'tareas'))),
          C.taskList(overdue)
        )
      : null;

    return h(
      'div',
      { class: 'page' },
      h(
        'header',
        { class: 'page-head' },
        h('div', null, h('h1', null, D.greeting() + (name ? ', ' + name : '') + '.'), h('p', { class: 'page-head__lead' }, summary(items, overdue.length)))
      ),
      s.profile.welcomed ? backupNotice() : welcome(),
      h(
        'div',
        { class: 'dash' },
        h('div', { class: 'dash__main' }, todayBlock, overdueBlock),
        h(
          'div',
          { class: 'dash__side' },
          dueSoonPanel(),
          h('section', { class: 'panel', 'aria-labelledby': 'dash-week' }, h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'dash-week' }, 'Esta semana'), h('a', { class: 'muted', href: '#/calendario' }, 'Abrir calendario')), weekStrip()),
          h('section', { class: 'panel', 'aria-labelledby': 'dash-projects' }, h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'dash-projects' }, 'Proyectos')), projectLines()),
          pinned
            ? h(
                'section',
                { class: 'panel', 'aria-labelledby': 'dash-note' },
                h('div', { class: 'section-head' }, h('h2', { class: 'section-title', id: 'dash-note' }, 'Nota fijada')),
                h('a', { class: 'pinned-note', href: '#/notas/' + pinned.id }, h('p', { class: 'pinned-note__title' }, pinned.title || 'Nota sin título'), h('p', { class: 'pinned-note__body' }, pinned.body))
              )
            : null
        )
      )
    );
  }

  Z.views = Z.views || {};
  Z.views.dashboard = {
    nav: 'inicio',
    title: 'Inicio',
    render,
    newTaskDefaults: () => ({ date: D.todayISO() }),
  };
})();
