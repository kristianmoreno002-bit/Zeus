/* ==========================================================================
   Zeus · vistas Proyectos (cuadrícula) y Proyecto (tablero)
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon, plural } = Z.ui;
  const store = Z.store;
  const D = Z.dates;
  const C = Z.components;

  /* ---------- Cuadrícula de proyectos ---------- */

  function renderGrid() {
    const projects = store.get().projects;

    const cards = projects.map((p) => {
      const stats = store.projectStats(p.id);
      const showDue = p.dueDate && !store.projectComplete(p.id);
      return h(
        'a',
        { class: 'proj-card', href: '#/proyectos/' + p.id, style: { '--c': p.color } },
        h('h2', null, p.name),
        p.description ? h('p', { class: 'proj-card__desc' }, p.description) : null,
        h(
          'div',
          { class: 'proj-card__foot' },
          showDue ? h('span', { class: 'proj-card__due' }, icon('flag'), D.dueText(p.dueDate)) : null,
          C.segments(stats),
          h('span', null, stats.total ? stats.done + ' de ' + stats.total + ' ' + plural(stats.total, 'tarea hecha', 'tareas hechas') : 'Sin tareas todavía')
        )
      );
    });

    cards.push(
      h('button', { class: 'proj-add', type: 'button', onclick: () => Z.projectDialog.open() }, icon('plus'), 'Nuevo proyecto')
    );

    return h(
      'div',
      { class: 'page' },
      h('header', { class: 'page-head' }, h('div', null, h('h1', null, 'Proyectos'), h('p', { class: 'page-head__lead' }, 'Agrupa tareas por objetivo y mira cuánto llevas.'))),
      h('div', { class: 'proj-grid' }, cards)
    );
  }

  /* ---------- Tablero de un proyecto ---------- */

  function card(task) {
    const meta = [];
    if (task.date) meta.push(h('span', { class: 'meta' + (C.isOverdue(task) ? ' is-overdue' : '') }, icon('calendar'), D.relative(task.date)));
    if (task.time) meta.push(h('span', { class: 'meta' }, icon('clock'), D.formatTime(task.time)));
    const prio = C.priorityTag(task);
    if (prio) meta.push(prio);

    const node = h(
      'li',
      { class: 'k-card' + (task.status === 'done' ? ' is-done' : ''), 'data-id': task.id },
      C.checkButton(task),
      h(
        'button',
        { class: 'k-card__main', type: 'button', onclick: () => Z.taskDialog.open({ id: task.id }) },
        h('span', { class: 'k-card__title' }, task.title),
        meta.length ? h('span', { class: 'k-card__meta' }, meta) : null
      )
    );
    C.draggable(node, task.id);
    return node;
  }

  function lane(project, status, tasks) {
    const label = Z.config.statuses.find((s) => s.id === status).label;
    const column = h(
      'section',
      { class: 'lane', 'aria-labelledby': 'lane-' + status },
      h('div', { class: 'lane__head' }, h('h2', { id: 'lane-' + status }, label), h('span', { class: 'count' }, tasks.length)),
      h('ul', { class: 'lane__cards' }, tasks.map(card)),
      C.quickAdd({ key: 'quick-lane-' + status, placeholder: 'Añadir a «' + label + '»', defaults: { projectId: project.id, status } })
    );
    C.dropZone(column, (task) => {
      if (task.status === status) return;
      store.updateTask(task.id, { status });
    });
    return column;
  }

  function renderBoard(params) {
    const project = store.getProject(params.id);
    if (!project) {
      Z.router.go('/proyectos', { replace: true });
      Z.ui.toast('Ese proyecto ya no existe.');
      return null;
    }
    const stats = store.projectStats(project.id);
    const tasks = store
      .get()
      .tasks.filter((t) => t.type === 'tarea' && t.projectId === project.id)
      .sort(store.compareTasks);

    return h(
      'div',
      { class: 'page', style: { '--c': project.color } },
      h('a', { class: 'back-link', href: '#/proyectos' }, icon('chevron-left'), 'Todos los proyectos'),
      h(
        'header',
        { class: 'page-head' },
        h(
          'div',
          null,
          h('div', { class: 'proj-title' }, h('i', { class: 'dot', 'aria-hidden': 'true' }), h('h1', null, project.name)),
          project.description ? h('p', { class: 'page-head__lead' }, project.description) : null,
          project.dueDate
            ? h(
                'p',
                { class: 'proj-due' + (!store.projectComplete(project.id) && project.dueDate < D.todayISO() ? ' is-overdue' : '') },
                icon('flag'),
                D.dueText(project.dueDate) + ', ' + D.long(project.dueDate)
              )
            : null
        ),
        h('div', { class: 'page-head__actions' }, h('button', { class: 'btn btn--subtle', type: 'button', onclick: () => Z.projectDialog.open({ id: project.id }) }, icon('edit'), 'Editar proyecto'))
      ),
      h(
        'div',
        { class: 'proj-stats' },
        C.segments(stats, project.color),
        h('span', null, stats.total ? stats.done + ' de ' + stats.total + ' ' + plural(stats.total, 'tarea hecha', 'tareas hechas') : 'Todavía no hay tareas en este proyecto')
      ),
      h('div', { class: 'board' }, Z.config.statuses.map((s) => lane(project, s.id, tasks.filter((t) => t.status === s.id))))
    );
  }

  Z.views = Z.views || {};
  Z.views.projects = { nav: 'proyectos', title: 'Proyectos', render: renderGrid };
  Z.views.project = {
    nav: 'proyectos',
    title: 'Proyecto',
    render: renderBoard,
    newTaskDefaults: (params) => ({ projectId: params.id }),
  };
})();
