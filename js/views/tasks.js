/* ==========================================================================
   Zeus · vista Tareas
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon, fold } = Z.ui;
  const store = Z.store;
  const D = Z.dates;
  const C = Z.components;

  const state = { filter: 'pendientes', project: '', query: '' };

  const FILTERS = [
    { id: 'pendientes', label: 'Pendientes', test: (t) => t.status !== 'done' },
    { id: 'hoy', label: 'Hoy', test: (t) => t.date === D.todayISO() },
    { id: 'proximas', label: 'Próximas', test: (t) => t.status !== 'done' && !!t.date && t.date > D.todayISO() },
    { id: 'atrasadas', label: 'Atrasadas', test: (t) => C.isOverdue(t) },
    { id: 'hechas', label: 'Hechas', test: (t) => t.status === 'done' },
    { id: 'todas', label: 'Todas', test: () => true },
  ];

  const EMPTY = {
    pendientes: ['No tienes tareas pendientes', 'Escribe arriba para añadir una.'],
    hoy: ['Nada para hoy', 'Las tareas con fecha de hoy aparecerán aquí.'],
    proximas: ['No hay tareas próximas', 'Ponle fecha a una tarea para verla aquí.'],
    atrasadas: ['Estás al día', 'No tienes tareas atrasadas.'],
    hechas: ['Todavía no has completado tareas', 'Marca una con la casilla y aparecerá aquí.'],
    todas: ['Aún no hay tareas', 'Escribe arriba para añadir la primera.'],
  };

  /** Agrupa por cercanía a hoy; lo hecho va aparte. */
  function groupTasks(list) {
    const today = D.todayISO();
    const buckets = [
      { id: 'overdue', title: 'Atrasadas', items: [] },
      { id: 'today', title: 'Hoy', items: [] },
      { id: 'tomorrow', title: 'Mañana', items: [] },
      { id: 'week', title: 'Próximos 7 días', items: [] },
      { id: 'later', title: 'Más adelante', items: [] },
      { id: 'none', title: 'Sin fecha', items: [] },
      { id: 'done', title: 'Hechas', items: [] },
    ];
    const by = Object.fromEntries(buckets.map((b) => [b.id, b]));
    list.forEach((t) => {
      if (t.status === 'done' && !store.isLingering(t)) return by.done.items.push(t);
      if (!t.date) return by.none.items.push(t);
      const diff = D.diffDays(t.date, today);
      if (diff < 0) by.overdue.items.push(t);
      else if (diff === 0) by.today.items.push(t);
      else if (diff === 1) by.tomorrow.items.push(t);
      else if (diff <= 7) by.week.items.push(t);
      else by.later.items.push(t);
    });
    return buckets.filter((b) => b.items.length);
  }

  /** Las tareas diarias ya hechas descansan hasta su próximo día: solo se ven en «Hechas». */
  const inLists = (t) => !store.isResting(t) || state.filter === 'hechas';

  function visible() {
    const q = fold(state.query).trim();
    // Una tarea diaria recién marcada se sigue viendo, marcada, un momento (en las listas donde estaba)
    const forFilter = (t) => (store.isLingering(t) ? ['pendientes', 'hoy', 'todas'].includes(state.filter) : FILTERS.find((f) => f.id === state.filter).test(t));
    return store
      .visibleTasks()
      .filter((t) => t.type === 'tarea')
      .filter(inLists)
      .filter((t) => (state.project === '' ? true : state.project === 'none' ? !t.projectId : t.projectId === state.project))
      .filter(forFilter)
      .filter((t) => !q || fold(t.title + ' ' + t.notes).includes(q))
      .sort(store.compareTasks);
  }

  function listContent() {
    let list = visible();
    if (!list.length) {
      if (state.query.trim()) return C.emptyState('Sin resultados', 'No hay tareas que coincidan con «' + state.query.trim() + '».');
      const e = EMPTY[state.filter];
      return C.emptyState(e[0], e[1]);
    }
    if (state.filter === 'hechas') {
      list = list.sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
      return C.taskList(list);
    }
    if (state.filter === 'pendientes' || state.filter === 'todas') {
      return h(
        'div',
        { class: 'task-groups' },
        groupTasks(list).map((g) =>
          h(
            'section',
            { class: 'group group--' + g.id, 'aria-labelledby': 'g-' + g.id },
            h('h2', { class: 'group__title', id: 'g-' + g.id }, g.title, h('span', { class: 'count' }, g.items.length)),
            C.taskList(g.items, { showDate: g.id !== 'today' && g.id !== 'tomorrow' })
          )
        )
      );
    }
    return h('div', { class: 'task-groups' }, C.taskList(list));
  }

  function render() {
    const projects = store.get().projects;
    const base = store.visibleTasks().filter((t) => t.type === 'tarea').filter((t) => (state.project === '' ? true : state.project === 'none' ? !t.projectId : t.projectId === state.project));

    const results = h('div', { class: 'task-results' }, listContent());
    const refreshList = () => results.replaceChildren(listContent());

    const search = h('input', {
      class: 'input', type: 'search', placeholder: 'Buscar en tareas', 'aria-label': 'Buscar en tareas',
      value: state.query, autocomplete: 'off',
      oninput: () => {
        state.query = search.value;
        refreshList();
      },
    });

    const projectSelect = h(
      'select',
      { class: 'select', 'aria-label': 'Filtrar por proyecto', onchange: () => { state.project = projectSelect.value; Z.router.render({ keepScroll: true }); } },
      h('option', { value: '' }, 'Todos los proyectos'),
      h('option', { value: 'none' }, 'Sin proyecto'),
      projects.map((p) => h('option', { value: p.id }, p.name))
    );
    projectSelect.value = state.project;

    const tabs = FILTERS.map((f) =>
      h(
        'button',
        {
          class: 'segmented__btn', type: 'button', 'aria-pressed': String(state.filter === f.id),
          onclick: () => { state.filter = f.id; Z.router.render({ keepScroll: true }); },
        },
        f.label,
        h('span', null, base.filter((t) => f.id === 'hechas' || !store.isResting(t)).filter(f.test).length)
      )
    );

    return h(
      'div',
      { class: 'page' },
      h(
        'header',
        { class: 'page-head' },
        h('div', null, h('h1', null, 'Tareas'), h('p', { class: 'page-head__lead' }, 'Todo lo que tienes por hacer, ordenado por fecha.'))
      ),
      h('div', { style: { maxWidth: '820px' } }, C.quickAdd({ key: 'quick-tasks', placeholder: 'Añade una tarea y pulsa Enter', defaults: { projectId: state.project && state.project !== 'none' ? state.project : null } })),
      h('div', { class: 'filters' }, h('div', { class: 'seg-filter', role: 'group', 'aria-label': 'Filtrar tareas' }, tabs), projectSelect, h('div', { class: 'search' }, search)),
      results
    );
  }

  Z.views = Z.views || {};
  Z.views.tasks = {
    nav: 'tareas',
    title: 'Tareas',
    render,
    newTaskDefaults: () => ({ projectId: state.project && state.project !== 'none' ? state.project : null }),
  };
})();
