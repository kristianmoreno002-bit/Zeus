/* ==========================================================================
   Zeus · vista Calendario (mes y semana)
   Arrastra una marca a otro día para reprogramarla.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon, plural, capitalize } = Z.ui;
  const store = Z.store;
  const D = Z.dates;
  const C = Z.components;

  const MODE_KEY = 'zeus:calendar-mode';
  const MAX_CHIPS = 3;

  const state = { mode: loadMode(), cursor: D.today(), selected: D.todayISO() };

  function loadMode() {
    try {
      return localStorage.getItem(MODE_KEY) === 'week' ? 'week' : 'month';
    } catch (e) {
      return 'month';
    }
  }

  function setMode(mode) {
    state.mode = mode;
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch (e) {
      /* solo se pierde la preferencia */
    }
    state.selected = pickSelected(state.cursor);
    redraw();
  }

  const redraw = () => Z.router.render({ keepScroll: true });

  function focusDate(iso) {
    state.selected = iso;
    state.cursor = D.parse(iso);
  }

  /** Al cambiar de rango se elige hoy si está dentro; si no, el primer día. */
  function pickSelected(cursor) {
    const today = D.today();
    if (state.mode === 'month') {
      return cursor.getFullYear() === today.getFullYear() && cursor.getMonth() === today.getMonth() ? D.toISO(today) : D.toISO(D.startOfMonth(cursor));
    }
    const start = D.startOfWeek(cursor);
    const inWeek = D.diffDays(D.toISO(today), D.toISO(start));
    return inWeek >= 0 && inWeek < 7 ? D.toISO(today) : D.toISO(start);
  }

  function shift(direction) {
    state.cursor = state.mode === 'month' ? D.addMonths(state.cursor, direction) : D.addDays(state.cursor, direction * 7);
    state.selected = pickSelected(state.cursor);
    redraw();
  }

  function goToday() {
    focusDate(D.todayISO());
    redraw();
  }

  /* ---------- Piezas ---------- */

  function chip(task) {
    const isEvent = task.type === 'evento';
    const done = !isEvent && task.status === 'done';
    const color = C.projectColor(task.projectId);
    const label = (task.time ? D.formatTime(task.time) + ', ' : '') + task.title;
    const node = h(
      'button',
      {
        class: 'chip' + (isEvent ? ' chip--event' : '') + (done ? ' is-done' : ''),
        type: 'button',
        style: color ? { '--c': color } : null,
        'aria-label': (isEvent ? 'Evento: ' : 'Tarea: ') + label,
        title: task.title,
        onclick: (e) => {
          e.stopPropagation();
          Z.taskDialog.open({ id: task.id });
        },
      },
      task.time ? h('span', { class: 'chip__time' }, D.formatTime(task.time, true)) : null,
      h('span', { class: 'chip__title' }, task.title)
    );
    C.draggable(node, task.id);
    return node;
  }

  /** Marca de fecha límite de un proyecto: con borde en vez de relleno y sin arrastrar. */
  function deadlineChip(project) {
    const done = store.projectComplete(project.id);
    return h(
      'a',
      {
        class: 'chip chip--deadline' + (done ? ' is-done' : ''),
        href: '#/proyectos/' + project.id,
        style: { '--c': project.color },
        'aria-label': 'Vence el proyecto ' + project.name,
        title: 'Vence el proyecto ' + project.name,
        onclick: (e) => e.stopPropagation(),
      },
      icon('flag'),
      h('span', { class: 'chip__title' }, project.name)
    );
  }

  function reschedule(iso) {
    return (task) => {
      if (task.date === iso) return;
      const previous = task.date;
      store.updateTask(task.id, { date: iso });
      Z.ui.toast('Cambiado al ' + D.short(iso), {
        action: { label: 'Deshacer', onClick: () => store.updateTask(task.id, { date: previous }) },
      });
    };
  }

  function select(iso) {
    state.selected = iso;
    redraw();
  }

  function dayLabel(iso, count) {
    return capitalize(D.long(iso)) + ', ' + (count ? count + ' ' + plural(count, 'elemento', 'elementos') : 'sin elementos');
  }

  function monthCell(day, items, deadlines, cursor) {
    const iso = D.toISO(day);
    const today = D.todayISO();
    const entries = deadlines.map((p) => () => deadlineChip(p)).concat(items.map((t) => () => chip(t)));
    const shown = entries.length > MAX_CHIPS ? entries.slice(0, MAX_CHIPS - 1) : entries;
    const more = entries.length - shown.length;
    const total = entries.length;

    const cell = h(
      'div',
      {
        class:
          'cal-cell' +
          (day.getMonth() !== cursor.getMonth() ? ' is-outside' : '') +
          (iso === today ? ' is-today' : '') +
          (iso === state.selected ? ' is-selected' : ''),
        'data-date': iso,
        onclick: () => select(iso),
        ondblclick: () => Z.taskDialog.open({ date: iso }),
      },
      h(
        'div',
        { class: 'cal-cell__top' },
        h(
          'button',
          {
            class: 'cal-cell__num', type: 'button', 'aria-label': dayLabel(iso, total),
            'aria-pressed': String(iso === state.selected), 'aria-current': iso === today ? 'date' : null,
            'data-focus-key': 'day-' + iso,
          },
          day.getDate()
        ),
        h(
          'button',
          { class: 'cal-cell__add', type: 'button', 'aria-label': 'Añadir al ' + D.long(iso), onclick: (e) => { e.stopPropagation(); Z.taskDialog.open({ date: iso }); } },
          icon('plus')
        )
      ),
      h(
        'div',
        { class: 'cal-cell__items' },
        shown.map((make) => make()),
        more ? h('button', { class: 'cal-cell__more', type: 'button', onclick: (e) => { e.stopPropagation(); select(iso); } }, '+' + more + ' más') : null
      )
    );
    C.dropZone(cell, reschedule(iso));
    return cell;
  }

  function monthView() {
    const byDate = store.groupByDate();
    const limits = store.deadlinesByDate();
    return h(
      'div',
      { class: 'cal', role: 'group', 'aria-label': 'Calendario de ' + D.monthTitle(state.cursor) },
      h('div', { class: 'cal__weekdays', 'aria-hidden': 'true' }, D.WEEKDAYS_MON_FIRST.map((d) => h('span', null, d))),
      h(
        'div',
        { class: 'cal__grid' },
        D.monthGrid(state.cursor).map((day) => monthCell(day, byDate.get(D.toISO(day)) || [], limits.get(D.toISO(day)) || [], state.cursor))
      )
    );
  }

  function weekView() {
    const byDate = store.groupByDate();
    const limits = store.deadlinesByDate();
    const start = D.startOfWeek(state.cursor);
    const today = D.todayISO();
    const cols = [];
    for (let i = 0; i < 7; i++) {
      const day = D.addDays(start, i);
      const iso = D.toISO(day);
      const items = byDate.get(iso) || [];
      const deadlines = limits.get(iso) || [];
      const col = h(
        'section',
        { class: 'wk-col' + (iso === today ? ' is-today' : ''), 'aria-label': dayLabel(iso, items.length + deadlines.length) },
        h('div', { class: 'wk-col__head' }, h('span', { class: 'cal-cell__num' }, day.getDate()), h('span', { class: 'wk-col__name' }, D.DAYS_SHORT[day.getDay()])),
        deadlines.map(deadlineChip),
        items.map(chip),
        h('button', { class: 'btn btn--ghost btn--sm', type: 'button', 'aria-label': 'Añadir al ' + D.long(iso), onclick: () => Z.taskDialog.open({ date: iso }) }, icon('plus'), 'Añadir')
      );
      C.dropZone(col, reschedule(iso));
      cols.push(col);
    }
    return h('div', { class: 'wk' }, cols);
  }

  function dayPanel() {
    const iso = state.selected;
    const items = store.itemsOnDate(iso);
    const deadlines = store.deadlinesByDate().get(iso) || [];
    const limitRows = deadlines.map((p) =>
      h(
        'li',
        { class: 'task-row' },
        h('span', { class: 'event-mark', style: { color: p.color } }, icon('flag'), h('span', { class: 'sr-only' }, 'Fecha límite')),
        h(
          'a',
          { class: 'task-row__main', href: '#/proyectos/' + p.id },
          h('span', { class: 'task-row__title' }, 'Vence el proyecto «' + p.name + '»'),
          h('span', { class: 'task-row__meta' }, C.projectPill(p))
        )
      )
    );
    return h(
      'aside',
      { class: 'day-panel', 'aria-label': 'Detalle del día' },
      h('div', null, h('h2', null, capitalize(D.long(iso))), h('p', { class: 'day-panel__sub' }, D.distance(iso))),
      C.quickAdd({ key: 'quick-calendar', placeholder: 'Añade una tarea', defaults: { date: iso } }),
      limitRows.length ? h('ul', { class: 'task-list' }, limitRows) : null,
      items.length
        ? C.taskList(items, { showDate: false })
        : limitRows.length
          ? null
          : C.emptyState('Sin nada este día', 'Escribe una tarea arriba o arrastra una desde otro día.'),
      h('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => Z.taskDialog.open({ date: iso, type: 'evento' }) }, icon('clock'), 'Añadir un evento')
    );
  }

  function render() {
    const isWeek = state.mode === 'week';
    const title = isWeek ? D.weekTitle(D.startOfWeek(state.cursor), D.addDays(D.startOfWeek(state.cursor), 6)) : D.monthTitle(state.cursor);
    const span = isWeek ? 'semana' : 'mes';

    const modeButtons = [
      ['month', 'Mes'],
      ['week', 'Semana'],
    ].map(([id, label]) => h('button', { class: 'segmented__btn', type: 'button', 'aria-pressed': String(state.mode === id), onclick: () => state.mode !== id && setMode(id) }, label));

    return h(
      'div',
      { class: 'page' },
      h(
        'header',
        { class: 'cal-bar' },
        h('h1', { 'aria-live': 'polite' }, title),
        h(
          'div',
          { class: 'cal-bar__controls' },
          h(
            'div',
            { class: 'cal-bar__nav' },
            h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Ir al ' + span + ' anterior', onclick: () => shift(-1) }, icon('chevron-left')),
            h('button', { class: 'btn btn--subtle', type: 'button', onclick: goToday }, 'Hoy'),
            h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Ir al ' + span + ' siguiente', onclick: () => shift(1) }, icon('chevron-right'))
          ),
          h('div', { class: 'segmented', role: 'group', 'aria-label': 'Vista' }, modeButtons)
        )
      ),
      h('div', { class: 'cal-layout' + (isWeek ? ' is-week' : '') }, isWeek ? weekView() : monthView(), isWeek ? null : dayPanel())
    );
  }

  Z.views = Z.views || {};
  Z.views.calendar = {
    nav: 'calendario',
    title: 'Calendario',
    render,
    focusDate,
    newTaskDefaults: () => ({ date: state.selected }),
  };
})();
