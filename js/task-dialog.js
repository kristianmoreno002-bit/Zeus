/* ==========================================================================
   Zeus · diálogo para crear y editar tareas y eventos
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon } = Z.ui;
  const store = Z.store;

  const DEFAULTS = { title: '', notes: '', type: 'tarea', date: null, time: '', projectId: null, priority: 'media', status: 'todo' };

  /**
   * open({ id })                       → editar
   * open({ date, projectId, type, … }) → crear con valores iniciales
   */
  function open(options) {
    const opts = options || {};
    const existing = opts.id ? store.getTask(opts.id) : null;
    if (opts.id && !existing) return;
    const draft = Object.assign({}, DEFAULTS, existing || opts);

    const title = h('input', {
      class: 'input', type: 'text', id: 'td-title', maxlength: 200, autocomplete: 'off',
      value: draft.title, placeholder: 'Por ejemplo, llamar al banco', autofocus: true,
    });
    const error = h('p', { class: 'field__error', id: 'td-error', role: 'alert' });

    const typeInputs = ['tarea', 'evento'].map((v) =>
      h(
        'label',
        { class: 'segmented__opt' },
        h('input', { type: 'radio', name: 'td-type', value: v, checked: draft.type === v, onchange: syncType }),
        h('span', null, v === 'tarea' ? 'Tarea' : 'Evento')
      )
    );

    const date = h('input', { class: 'input', type: 'date', id: 'td-date', value: draft.date || '', onchange: syncType });
    const time = h('input', { class: 'input', type: 'time', id: 'td-time', value: draft.time || '' });

    const project = h(
      'select', { class: 'select', id: 'td-project' },
      h('option', { value: '' }, 'Sin proyecto'),
      store.get().projects.map((p) => h('option', { value: p.id }, p.name))
    );
    project.value = draft.projectId || '';

    const priority = h(
      'select', { class: 'select', id: 'td-priority' },
      Z.config.priorities.map((p) => h('option', { value: p.id }, p.label))
    );
    priority.value = draft.priority;

    const status = h(
      'select', { class: 'select', id: 'td-status' },
      Z.config.statuses.map((s) => h('option', { value: s.id }, s.label))
    );
    status.value = draft.status;
    const statusField = field('Estado', status, 'td-status');

    const notes = h('textarea', { class: 'textarea', id: 'td-notes', maxlength: 5000, placeholder: 'Detalles, enlaces o lo que necesites recordar' }, draft.notes);
    const heading = h('h2', { id: 'td-heading' });

    const submitBtn = h('button', { class: 'btn btn--primary', type: 'submit' }, 'Guardar');

    const form = h(
      'form',
      { class: 'modal__body', novalidate: true, 'aria-labelledby': 'td-heading', onsubmit: onSubmit },
      h('div', { class: 'modal__head' }, heading, h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Cerrar', onclick: () => dlg.close() }, icon('x'))),
      h('div', { class: 'field' }, h('label', { class: 'field__label', for: 'td-title' }, 'Título'), title, error),
      h('div', { class: 'field' }, h('span', { class: 'field__label', id: 'td-type-label' }, 'Tipo'), h('div', { class: 'segmented', role: 'radiogroup', 'aria-labelledby': 'td-type-label' }, typeInputs)),
      h(
        'div', { class: 'form-grid' },
        field('Fecha', date, 'td-date'),
        field('Hora', time, 'td-time'),
        field('Proyecto', project, 'td-project'),
        field('Prioridad', priority, 'td-priority'),
        statusField
      ),
      field('Notas', notes, 'td-notes'),
      h(
        'div',
        { class: 'modal__foot' },
        existing ? h('button', { class: 'btn btn--danger spacer', type: 'button', onclick: onDelete }, icon('trash'), 'Eliminar') : null,
        h('button', { class: 'btn btn--ghost', type: 'button', onclick: () => dlg.close() }, 'Cancelar'),
        submitBtn
      )
    );

    const dlg = Z.ui.modal(form, { label: existing ? 'Editar' : 'Nueva tarea' });
    syncType();

    function field(label, control, id) {
      return h('div', { class: 'field' }, h('label', { class: 'field__label', for: id }, label), control);
    }

    function currentType() {
      const checked = typeInputs.find((l) => l.firstElementChild.checked);
      return checked ? checked.firstElementChild.value : 'tarea';
    }

    // Cambia los textos y los campos según sea tarea o evento
    function syncType() {
      const isEvent = currentType() === 'evento';
      statusField.hidden = isEvent;
      time.disabled = !date.value;
      time.title = date.value ? '' : 'Elige primero una fecha';
      if (!date.value) time.value = '';
      heading.textContent = (existing ? 'Editar ' : 'Nuevo ') + (isEvent ? 'evento' : 'tarea');
      if (!existing) heading.textContent = isEvent ? 'Nuevo evento' : 'Nueva tarea';
    }

    function onSubmit(e) {
      e.preventDefault();
      const value = title.value.trim();
      if (!value) {
        error.textContent = 'Escribe un título para guardar.';
        title.setAttribute('aria-invalid', 'true');
        title.setAttribute('aria-describedby', 'td-error');
        title.focus();
        return;
      }
      const data = {
        title: value,
        type: currentType(),
        date: date.value || null,
        time: date.value ? time.value : '',
        projectId: project.value || null,
        priority: priority.value,
        status: status.value,
        notes: notes.value.trim(),
      };
      if (existing) store.updateTask(existing.id, data);
      else store.addTask(data);
      dlg.close();
      Z.ui.toast('Guardado');
    }

    function onDelete() {
      const removed = store.removeTask(existing.id);
      dlg.close();
      Z.ui.toast(removed.type === 'evento' ? 'Evento eliminado' : 'Tarea eliminada', {
        action: { label: 'Deshacer', onClick: () => store.restoreTask(removed) },
      });
    }
  }

  Z.taskDialog = { open };
})();
