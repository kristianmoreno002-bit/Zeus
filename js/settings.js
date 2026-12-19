/* ==========================================================================
   Zeus · ajustes: nombre, tema y copias de seguridad
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon } = Z.ui;
  const store = Z.store;

  function download(filename, content) {
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
    const a = h('a', { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function open() {
    const name = h('input', {
      class: 'input', type: 'text', id: 'st-name', maxlength: 40, autocomplete: 'given-name',
      value: store.get().profile.name, placeholder: 'Cómo quieres que te salude',
      oninput: () => store.setProfile({ name: name.value.trim() }),
    });

    const themes = [
      { id: 'auto', label: 'Automático' },
      { id: 'light', label: 'Claro' },
      { id: 'dark', label: 'Oscuro' },
    ].map((t) =>
      h(
        'label',
        { class: 'segmented__opt' },
        h('input', { type: 'radio', name: 'st-theme', value: t.id, checked: Z.theme.get() === t.id, onchange: () => Z.theme.set(t.id) }),
        h('span', null, t.label)
      )
    );

    const fileInput = h('input', {
      type: 'file', accept: 'application/json,.json', hidden: true,
      onchange: () => {
        const file = fileInput.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => restore(String(reader.result));
        reader.onerror = () => Z.ui.toast('No se pudo leer el archivo.');
        reader.readAsText(file);
        fileInput.value = '';
      },
    });

    function restore(raw) {
      Z.ui
        .confirm({
          title: 'Restaurar copia',
          message: 'Esto reemplaza todo lo que tienes ahora en Zeus por el contenido del archivo.',
          confirmLabel: 'Restaurar',
          danger: true,
        })
        .then((ok) => {
          if (!ok) return;
          try {
            store.importJSON(raw);
            Z.ui.toast('Copia restaurada');
          } catch (err) {
            Z.ui.toast(err.message);
          }
        });
    }

    function wipe() {
      Z.ui
        .confirm({
          title: 'Borrar todos los datos',
          message: 'Se eliminarán tus tareas, proyectos y notas de este navegador. Descarga una copia antes si quieres conservarlos.',
          confirmLabel: 'Borrar todo',
          danger: true,
        })
        .then((ok) => {
          if (!ok) return;
          store.clearAll();
          Z.router.go('/inicio');
          Z.ui.toast('Datos borrados');
        });
    }

    const dlg = Z.ui.modal(
      h(
        'div',
        { class: 'modal__body' },
        h('div', { class: 'modal__head' }, h('h2', null, 'Ajustes'), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Cerrar', onclick: () => dlg.close() }, icon('x'))),
        h('div', { class: 'field' }, h('label', { class: 'field__label', for: 'st-name' }, 'Tu nombre'), name),
        h('div', { class: 'field' }, h('span', { class: 'field__label', id: 'st-theme-label' }, 'Tema'), h('div', { class: 'segmented', role: 'radiogroup', 'aria-labelledby': 'st-theme-label' }, themes)),
        h(
          'div',
          { class: 'settings-block' },
          h('h3', null, 'Tus datos'),
          h('p', { class: 'modal__text' }, 'Zeus guarda todo en este navegador. Descarga una copia para tener un respaldo o para pasar tus datos a otro equipo.'),
          h(
            'div',
            { class: 'settings-row' },
            h('button', { class: 'btn btn--subtle', type: 'button', onclick: () => download('zeus-copia-' + Z.dates.todayISO() + '.json', store.exportJSON()) }, icon('download'), 'Descargar copia'),
            h('button', { class: 'btn btn--subtle', type: 'button', onclick: () => fileInput.click() }, icon('upload'), 'Restaurar copia'),
            h('button', { class: 'btn btn--danger', type: 'button', onclick: wipe }, icon('trash'), 'Borrar todo')
          ),
          fileInput
        ),
        h(
          'div',
          { class: 'settings-block' },
          h('h3', null, 'Sobre Zeus'),
          h('p', { class: 'modal__text' }, 'Zeus es una herramienta poderosa y versátil para gestionar tus proyectos y tareas de manera eficiente.')
        )
      ),
      { label: 'Ajustes' }
    );
  }

  Z.settings = { open };
})();
