/* ==========================================================================
   Zeus · componentes compartidos entre vistas
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon } = Z.ui;
  const store = Z.store;
  const D = Z.dates;

  const DND_TYPE = 'application/x-zeus-task';

  function projectColor(projectId) {
    const p = projectId ? store.getProject(projectId) : null;
    return p ? p.color : null;
  }

  function projectPill(project) {
    return h('span', { class: 'proj', style: { '--c': project.color } }, h('i', { class: 'dot', 'aria-hidden': 'true' }), h('span', null, project.name));
  }

  function priorityTag(task) {
    if (task.priority === 'media') return null;
    return h('span', { class: 'prio prio--' + task.priority }, icon('flag'), task.priority === 'alta' ? 'Alta' : 'Baja');
  }

  function isOverdue(task) {
    // Las que se repiten no se «atrasan»: un día sin hacer queda en el calendario, no se acumula
    return task.type === 'tarea' && !task.repeat && task.status !== 'done' && !!task.date && task.date < D.todayISO();
  }

  /** Al marcar una tarea diaria: se dice cuándo vuelve y se puede deshacer. */
  function repeatDoneToast(task) {
    const next = store.nextOccurrence(task);
    const when = !next ? 'Era la última de la serie.' : next.date === D.toISO(D.addDays(D.today(), 1)) ? 'Vuelve mañana.' : 'Vuelve el ' + D.short(next.date) + '.';
    Z.ui.toast('«' + task.title + '» hecha por hoy. ' + when, { action: { label: 'Deshacer', onClick: () => store.toggleDone(task.id) } });
  }

  function checkButton(task) {
    const done = task.status === 'done';
    return h(
      'button',
      {
        class: 'check' + (done ? ' is-on' : ''),
        type: 'button',
        role: 'checkbox',
        'aria-checked': String(done),
        'aria-label': task.title,
        'data-focus-key': 'check-' + task.id,
        onclick: (e) => {
          e.stopPropagation();
          const marking = !!task.repeat && task.status !== 'done';
          store.toggleDone(task.id);
          if (marking) repeatDoneToast(task);
        },
      },
      icon('check')
    );
  }

  /** Fila de tarea o evento para listas. */
  function taskRow(task, options) {
    const opts = options || {};
    const showDate = opts.showDate !== false;
    const showProject = opts.showProject !== false;
    const project = task.projectId ? store.getProject(task.projectId) : null;
    const isEvent = task.type === 'evento';
    const done = !isEvent && task.status === 'done';

    const meta = [];
    if (showDate && task.date) {
      meta.push(h('span', { class: 'meta' + (isOverdue(task) ? ' is-overdue' : '') }, icon('calendar'), D.relative(task.date)));
    }
    if (task.time) meta.push(h('span', { class: 'meta' }, icon('clock'), D.formatTime(task.time)));
    if (task.repeat) meta.push(h('span', { class: 'meta meta--repeat', title: 'Se repite todos los días' }, icon('repeat'), 'Diaria'));
    if (!isEvent && task.status === 'doing') meta.push(h('span', { class: 'meta meta--status' }, 'En curso'));
    if (showProject && project) meta.push(projectPill(project));
    const prio = priorityTag(task);
    if (prio) meta.push(prio);

    const lead = isEvent
      ? h('span', { class: 'event-mark' }, icon('clock'), h('span', { class: 'sr-only' }, 'Evento'))
      : checkButton(task);

    return h(
      'li',
      { class: 'task-row' + (done ? ' is-done' : ''), 'data-id': task.id },
      lead,
      h(
        'button',
        { class: 'task-row__main', type: 'button', onclick: () => Z.taskDialog.open({ id: task.id }) },
        h('span', { class: 'task-row__title' }, task.title),
        meta.length ? h('span', { class: 'task-row__meta' }, meta) : null
      )
    );
  }

  function taskList(items, options) {
    return h('ul', { class: 'task-list' }, items.map((t) => taskRow(t, options)));
  }

  /** Campo para crear una tarea escribiendo y pulsando Enter. */
  function quickAdd(options) {
    const placeholder = options.placeholder || 'Escribe una tarea y pulsa Enter';
    const input = h('input', {
      class: 'input',
      type: 'text',
      placeholder,
      'aria-label': placeholder,
      maxlength: 200,
      autocomplete: 'off',
      'data-keep': options.key,
      'data-focus-key': options.key,
    });
    return h(
      'form',
      {
        class: 'quick-add',
        onsubmit: (e) => {
          e.preventDefault();
          const title = input.value.trim();
          if (!title) {
            input.focus();
            return;
          }
          input.value = '';
          store.addTask(Object.assign({}, options.defaults, { title }));
        },
      },
      icon('plus'),
      input,
      h('button', { class: 'btn btn--subtle btn--sm', type: 'submit' }, 'Añadir')
    );
  }

  /** Una marca por tarea; sirve de barra de progreso. */
  function segments(stats, color) {
    const n = Math.min(stats.total, 24);
    let on = stats.total ? Math.round((stats.done / stats.total) * n) : 0;
    if (stats.done > 0 && on === 0) on = 1;
    const marks = [];
    for (let i = 0; i < Math.max(n, 1); i++) marks.push(h('span', { class: 'seg' + (i < on ? ' is-on' : '') }));
    return h(
      'div',
      { class: 'segments', style: color ? { '--c': color } : null, role: 'img', 'aria-label': stats.done + ' de ' + stats.total + ' tareas hechas' },
      marks
    );
  }

  function emptyState(title, text, action) {
    return h('div', { class: 'empty' }, h('p', { class: 'empty__title' }, title), text ? h('p', { class: 'empty__text' }, text) : null, action || null);
  }

  /* ---------- Arrastrar y soltar ---------- */

  function draggable(el, id) {
    el.draggable = true;
    el.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData(DND_TYPE, id);
      e.dataTransfer.effectAllowed = 'move';
      requestAnimationFrame(() => el.classList.add('is-dragging'));
    });
    el.addEventListener('dragend', () => el.classList.remove('is-dragging'));
  }

  function dropZone(el, onDrop) {
    const accepts = (e) => e.dataTransfer && Array.from(e.dataTransfer.types).includes(DND_TYPE);
    el.addEventListener('dragover', (e) => {
      if (!accepts(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      el.classList.add('is-drop');
    });
    el.addEventListener('dragleave', (e) => {
      if (!el.contains(e.relatedTarget)) el.classList.remove('is-drop');
    });
    el.addEventListener('drop', (e) => {
      if (!accepts(e)) return;
      e.preventDefault();
      el.classList.remove('is-drop');
      const task = store.getTask(e.dataTransfer.getData(DND_TYPE));
      if (task) onDrop(task);
    });
  }

  Z.components = {
    projectColor, projectPill, priorityTag, isOverdue, checkButton,
    taskRow, taskList, quickAdd, segments, emptyState, draggable, dropZone,
  };
})();
