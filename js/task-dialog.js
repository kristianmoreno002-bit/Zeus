/* ==========================================================================
   Zeus · diálogo para crear y editar tareas y eventos
   Incluye «Repetir»: una tarea o evento puede repetirse cada día durante una semana,
   un mes, un año, hasta un día concreto o sin fin (ver store.js, «Tareas que se repiten»).
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon } = Z.ui;
  const store = Z.store;
  const D = Z.dates;

  const DEFAULTS = { title: '', notes: '', type: 'tarea', date: null, time: '', projectId: null, priority: 'media', status: 'todo' };

  const END_PRESETS = [
    { id: 'semana', label: 'Después de 1 semana' },
    { id: 'mes', label: 'Después de 1 mes' },
    { id: 'anio', label: 'Después de 1 año' },
    { id: 'nunca', label: 'Nunca (sin fin)' },
    { id: 'fecha', label: 'El día que elija' },
  ];

  /** Pregunta a qué parte de una serie se aplica algo. Devuelve 'one' | 'following' | 'all' o null si se cancela. */
  function askScope(options) {
    return new Promise((resolve) => {
      let answer = null;
      const pick = (v) => () => {
        answer = v;
        dlg.close();
      };
      const dlg = Z.ui.modal(
        h(
          'div',
          { class: 'modal__body' },
          h('h2', { class: 'section-title' }, options.title),
          h('p', { class: 'modal__text' }, options.message),
          h(
            'div',
            { class: 'scope-choices' },
            options.choices.map((c) => h('button', { class: 'btn ' + (c.danger ? 'btn--danger-solid' : 'btn--ghost'), type: 'button', 'data-scope': c.id, onclick: pick(c.id) }, c.label))
          ),
          h('div', { class: 'modal__foot' }, h('button', { class: 'btn btn--ghost', type: 'button', autofocus: true, onclick: () => dlg.close() }, 'Cancelar'))
        ),
        { label: options.title, onClose: () => resolve(answer) }
      );
    });
  }

  /**
   * open({ id })                       → editar
   * open({ date, projectId, type, … }) → crear con valores iniciales
   */
  function open(options) {
    const opts = options || {};
    const existing = opts.id ? store.getTask(opts.id) : null;
    if (opts.id && !existing) return;
    const draft = Object.assign({}, DEFAULTS, existing || opts);
    const inSeries = !!(existing && existing.repeat);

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

    /* ---------- Repetir ---------- */

    const repeatSel = h(
      'select', { class: 'select', id: 'td-repeat', onchange: syncRepeat },
      h('option', { value: 'no' }, 'No se repite'),
      h('option', { value: 'dia' }, 'Todos los días')
    );
    repeatSel.value = inSeries ? 'dia' : 'no';

    // Al crear hay atajos (1 semana, 1 mes…); al editar una serie el final se ve como día concreto
    const endOptions = inSeries ? END_PRESETS.filter((p) => p.id === 'nunca' || p.id === 'fecha') : END_PRESETS;
    const endSel = h('select', { class: 'select', id: 'td-end', onchange: syncRepeat }, endOptions.map((p) => h('option', { value: p.id }, p.label)));
    const endDate = h('input', { class: 'input', type: 'date', id: 'td-end-date', 'aria-label': 'Último día de la repetición', onchange: syncRepeat });
    const repeatNote = h('p', { class: 'repeat__note', id: 'td-repeat-note', role: 'status' });
    const originalUntil = inSeries ? existing.repeat.until : null;
    if (inSeries) {
      endSel.value = originalUntil ? 'fecha' : 'nunca';
      endDate.value = originalUntil || '';
    } else {
      endSel.value = 'mes';
    }

    const endField = h('div', { class: 'field', id: 'td-end-field' }, h('label', { class: 'field__label', for: 'td-end' }, 'Termina'), h('div', { class: 'repeat__end' }, endSel, endDate));
    const repeatBox = h(
      'div',
      { class: 'repeat' },
      h('div', { class: 'form-grid' }, field('Repetir', repeatSel, 'td-repeat'), endField),
      repeatNote
    );

    const scopeName = 'td-scope';
    const scopeBox = inSeries
      ? h(
          'div',
          { class: 'field', id: 'td-scope-field' },
          h('span', { class: 'field__label', id: 'td-scope-label' }, 'Los cambios de título, hora, prioridad y notas se aplican a'),
          h(
            'div',
            { class: 'segmented', role: 'radiogroup', 'aria-labelledby': 'td-scope-label' },
            [['one', 'Solo esta'], ['following', 'Esta y las siguientes']].map(([v, label]) =>
              h('label', { class: 'segmented__opt' }, h('input', { type: 'radio', name: scopeName, value: v, checked: v === 'one' }), h('span', null, label))
            )
          )
        )
      : null;
    const scope = () => {
      const c = scopeBox && scopeBox.querySelector('input:checked');
      return c ? c.value : 'one';
    };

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
      repeatBox,
      scopeBox,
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

    /** Último día de la repetición según lo elegido: una fecha, null (sin fin) o undefined si falta. */
    function chosenEnd() {
      const preset = endSel.value;
      if (preset === 'nunca') return null;
      if (preset === 'fecha') return endDate.value || undefined;
      return date.value ? D.repeatEnd(date.value, preset) : undefined;
    }

    function syncRepeat() {
      const hasDate = !!date.value;
      repeatSel.disabled = inSeries || !hasDate;
      repeatSel.title = inSeries ? 'Para dejar de repetirla, cambia cuándo termina o elimina la serie' : hasDate ? '' : 'Elige primero una fecha';
      if (!hasDate && !inSeries) repeatSel.value = 'no';
      const on = repeatSel.value === 'dia';
      endField.hidden = !on;
      endDate.hidden = !(on && endSel.value === 'fecha');
      if (!endDate.hidden && !endDate.value && date.value) endDate.value = D.toISO(D.addDays(D.parse(date.value), 6));
      endDate.min = date.value || '';
      // Una tarea que se repite no pertenece a un proyecto: su progreso contaría cada día
      project.disabled = on;
      project.title = on ? 'Las tareas que se repiten no se asignan a un proyecto' : '';
      if (on) project.value = '';
      else if (!existing && !project.value) project.value = draft.projectId || '';

      let note = '';
      if (on && hasDate) {
        const end = chosenEnd();
        if (end === null) note = 'Se repetirá todos los días desde el ' + D.long(date.value) + ', sin fin. Zeus crea siempre los próximos 60 días y sigue añadiendo.';
        else if (end) {
          const days = D.diffDays(end, date.value) + 1;
          note = days < 1 ? '' : 'Se repetirá todos los días, del ' + D.short(date.value) + ' al ' + D.short(end) + ' (' + days + (days === 1 ? ' día' : ' días') + ').';
        }
      } else if (!hasDate && !inSeries) {
        note = 'Elige una fecha para poder repetir la tarea.';
      }
      repeatNote.textContent = note;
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
      syncRepeat();
    }

    function fail(message, control) {
      error.textContent = message;
      control.setAttribute('aria-invalid', 'true');
      control.setAttribute('aria-describedby', 'td-error');
      control.focus();
    }

    function onSubmit(e) {
      e.preventDefault();
      const value = title.value.trim();
      if (!value) return fail('Escribe un título para guardar.', title);
      const repeats = repeatSel.value === 'dia' && !!date.value;
      const end = repeats ? chosenEnd() : null;
      if (repeats) {
        if (end === undefined) return fail('Elige el último día de la repetición.', endDate);
        if (end !== null && end < date.value) return fail('El último día no puede ser antes de la fecha de la tarea.', endDate);
      }
      const data = {
        title: value,
        type: currentType(),
        date: date.value || null,
        time: date.value ? time.value : '',
        projectId: repeats ? null : project.value || null,
        priority: priority.value,
        status: status.value,
        notes: notes.value.trim(),
      };
      if (!existing) {
        if (repeats) data.repeat = { until: end };
        store.addTask(data);
        dlg.close();
        Z.ui.toast(repeats ? 'Guardado: se repetirá cada día' : 'Guardado');
        return;
      }
      if (inSeries) {
        store.updateSeries(existing.id, data, scope());
        if (repeats && end !== originalUntil) {
          const token = store.setSeriesEnd(existing.id, end);
          dlg.close();
          if (token && token.removed.length) {
            Z.ui.toast('La repetición ahora termina antes', { action: { label: 'Deshacer', onClick: () => store.restoreOccurrences(token) } });
            return;
          }
        } else {
          dlg.close();
        }
        Z.ui.toast('Guardado');
        return;
      }
      if (repeats) data.repeat = { until: end };
      store.updateTask(existing.id, data);
      dlg.close();
      Z.ui.toast(repeats ? 'Guardado: se repetirá cada día' : 'Guardado');
    }

    async function onDelete() {
      if (inSeries) {
        const choice = await askScope({
          title: 'Eliminar una tarea que se repite',
          message: '«' + existing.title + '» se repite cada día. ¿Qué quieres eliminar?',
          choices: [
            { id: 'one', label: 'Solo este día' },
            { id: 'following', label: 'Este día y los siguientes' },
            { id: 'all', label: 'Toda la serie', danger: true },
          ],
        });
        if (!choice) return;
        const token = store.removeOccurrences(existing.id, choice);
        dlg.close();
        if (token) {
          Z.ui.toast(choice === 'one' ? (existing.type === 'evento' ? 'Evento eliminado' : 'Tarea eliminada') : 'Repetición eliminada', {
            action: { label: 'Deshacer', onClick: () => store.restoreOccurrences(token) },
          });
        }
        return;
      }
      const removed = store.removeTask(existing.id);
      dlg.close();
      Z.ui.toast(removed.type === 'evento' ? 'Evento eliminado' : 'Tarea eliminada', {
        action: { label: 'Deshacer', onClick: () => store.restoreTask(removed) },
      });
    }
  }

  Z.taskDialog = { open, askScope };
})();
