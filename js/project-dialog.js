/* ==========================================================================
   Zeus · diálogo para crear y editar proyectos
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon } = Z.ui;
  const store = Z.store;

  /** open() crea un proyecto; open({ id }) lo edita. */
  function open(options) {
    const opts = options || {};
    const existing = opts.id ? store.getProject(opts.id) : null;
    if (opts.id && !existing) return;

    const used = store.get().projects.map((p) => p.color);
    const firstFree = Z.config.colors.find((c) => !used.includes(c.hex)) || Z.config.colors[0];
    const selected = existing ? existing.color : firstFree.hex;

    const name = h('input', {
      class: 'input', type: 'text', id: 'pd-name', maxlength: 80, autocomplete: 'off',
      value: existing ? existing.name : '', placeholder: 'Por ejemplo, Mudanza de casa', autofocus: true,
    });
    const error = h('p', { class: 'field__error', id: 'pd-error', role: 'alert' });
    const description = h('textarea', { class: 'textarea', id: 'pd-description', maxlength: 400, placeholder: 'Para qué es este proyecto (opcional)' }, existing ? existing.description : '');

    const due = h('input', { class: 'input', type: 'date', id: 'pd-due', value: existing && existing.dueDate ? existing.dueDate : '' });
    const clearDue = h(
      'button',
      { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => { due.value = ''; due.focus(); } },
      'Quitar fecha'
    );

    const swatches = Z.config.colors.map((c) =>
      h(
        'label',
        { class: 'swatch', style: { '--c': c.hex }, title: c.name },
        h('input', { type: 'radio', name: 'pd-color', value: c.hex, checked: c.hex === selected, 'aria-label': c.name }),
        h('span', null, icon('check'))
      )
    );

    const form = h(
      'form',
      { class: 'modal__body', novalidate: true, 'aria-labelledby': 'pd-heading', onsubmit: onSubmit },
      h(
        'div', { class: 'modal__head' },
        h('h2', { id: 'pd-heading' }, existing ? 'Editar proyecto' : 'Nuevo proyecto'),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Cerrar', onclick: () => dlg.close() }, icon('x'))
      ),
      h('div', { class: 'field' }, h('label', { class: 'field__label', for: 'pd-name' }, 'Nombre'), name, error),
      h('div', { class: 'field' }, h('label', { class: 'field__label', for: 'pd-description' }, 'Descripción'), description),
      h(
        'div',
        { class: 'field' },
        h('label', { class: 'field__label', for: 'pd-due' }, 'Fecha límite (opcional)'),
        h('div', { class: 'field-inline' }, due, clearDue),
        h('p', { class: 'field__hint' }, 'Si la pones, aparece en el calendario y Zeus te avisa desde unos días antes.')
      ),
      h('div', { class: 'field' }, h('span', { class: 'field__label' }, 'Color'), h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Color' }, swatches)),
      h(
        'div', { class: 'modal__foot' },
        existing ? h('button', { class: 'btn btn--danger spacer', type: 'button', onclick: onDelete }, icon('trash'), 'Eliminar') : null,
        h('button', { class: 'btn btn--ghost', type: 'button', onclick: () => dlg.close() }, 'Cancelar'),
        h('button', { class: 'btn btn--primary', type: 'submit' }, 'Guardar')
      )
    );

    const dlg = Z.ui.modal(form, { label: existing ? 'Editar proyecto' : 'Nuevo proyecto' });

    function onSubmit(e) {
      e.preventDefault();
      const value = name.value.trim();
      if (!value) {
        error.textContent = 'Escribe un nombre para guardar.';
        name.setAttribute('aria-invalid', 'true');
        name.setAttribute('aria-describedby', 'pd-error');
        name.focus();
        return;
      }
      const checked = swatches.map((l) => l.firstElementChild).find((i) => i.checked);
      const data = { name: value, description: description.value.trim(), color: checked ? checked.value : selected, dueDate: due.value || null };
      dlg.close();
      Z.ui.toast('Guardado');
      if (existing) {
        store.updateProject(existing.id, data);
      } else {
        const created = store.addProject(data);
        Z.router.go('/proyectos/' + created.id);
      }
    }

    function onDelete() {
      const count = store.get().tasks.filter((t) => t.projectId === existing.id).length;
      dlg.close();
      Z.ui
        .confirm({
          title: 'Eliminar «' + existing.name + '»',
          message: count
            ? 'Sus ' + count + ' ' + Z.ui.plural(count, 'tarea se conservará', 'tareas se conservarán') + ' sin proyecto. Puedes deshacerlo justo después.'
            : 'Este proyecto no tiene tareas. Puedes deshacerlo justo después.',
          confirmLabel: 'Eliminar proyecto',
          danger: true,
        })
        .then((ok) => {
          if (!ok) return;
          const snapshot = store.removeProject(existing.id);
          Z.router.go('/proyectos');
          Z.ui.toast('Proyecto eliminado', { action: { label: 'Deshacer', onClick: () => store.restoreProject(snapshot) } });
        });
    }
  }

  Z.projectDialog = { open };
})();
