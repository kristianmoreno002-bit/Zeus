/* ==========================================================================
   Zeus · diálogo para gestionar las categorías de las notas
   Cada categoría tiene un nombre y un color. Se pueden crear, renombrar,
   recolorear y quitar las que quieras; quitar una deja sus notas sin categoría.
   El diálogo actualiza sus propias filas (no se repinta entero) para no
   quitarte el foco mientras escribes.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon, fold, plural } = Z.ui;
  const store = Z.store;

  const MAX_NAME = 30;

  function open() {
    if (document.querySelector('.modal--categories')) return;

    const error = h('p', { class: 'field__error', id: 'cd-error', role: 'alert' });
    const say = (message) => {
      error.textContent = message || '';
    };
    const list = h('ul', { class: 'cat-list', 'aria-label': 'Tus categorías' });

    const nameTaken = (name, exceptId) => {
      const wanted = fold(name).trim();
      return store.get().categories.some((c) => c.id !== exceptId && fold(c.name).trim() === wanted);
    };
    const countText = (id) => {
      const n = store.get().notes.filter((x) => x.categoryId === id).length;
      return n + ' ' + plural(n, 'nota', 'notas');
    };

    function emptyRow() {
      return h('li', { class: 'cat-empty', id: 'cd-empty' }, 'No tienes categorías. Crea la primera aquí abajo.');
    }

    function syncEmpty() {
      const existing = list.querySelector('#cd-empty');
      const hasRows = list.querySelector('.cat-row');
      if (!hasRows && !existing) list.appendChild(emptyRow());
      if (hasRows && existing) existing.remove();
    }

    function row(cat) {
      let current = cat;
      const dot = h('button', {
        class: 'cat-dot', type: 'button', style: { '--c': cat.color }, 'aria-expanded': 'false', title: 'Cambiar el color',
        'aria-label': 'Cambiar el color de ' + cat.name,
        onclick: () => {
          panel.hidden = !panel.hidden;
          dot.setAttribute('aria-expanded', String(!panel.hidden));
        },
      });

      const input = h('input', {
        class: 'input', type: 'text', maxlength: MAX_NAME, value: cat.name, autocomplete: 'off', 'aria-label': 'Nombre de la categoría',
        onchange: () => {
          const value = input.value.trim();
          const live = store.getCategory(cat.id);
          if (!live) return;
          if (!value) {
            input.value = live.name;
            say('Una categoría necesita un nombre.');
            return;
          }
          if (nameTaken(value, cat.id)) {
            input.value = live.name;
            say('Ya tienes una categoría llamada «' + value + '».');
            return;
          }
          say('');
          if (value !== live.name) {
            current = store.updateCategory(cat.id, { name: value }) || current;
            dot.setAttribute('aria-label', 'Cambiar el color de ' + value);
            panel.setAttribute('aria-label', 'Color de ' + value);
            remove.setAttribute('aria-label', 'Eliminar la categoría ' + value);
          }
          input.value = value;
        },
      });

      const remove = h(
        'button',
        {
          class: 'icon-btn', type: 'button', title: 'Eliminar', 'aria-label': 'Eliminar la categoría ' + cat.name,
          onclick: () => {
            const live = store.getCategory(cat.id);
            if (!live) return;
            const count = store.get().notes.filter((n) => n.categoryId === cat.id).length;
            Z.ui
              .confirm({
                title: 'Eliminar «' + live.name + '»',
                message: count
                  ? 'Sus ' + count + ' ' + plural(count, 'nota se conservará', 'notas se conservarán') + ' sin categoría. Las notas que tengan un color propio lo mantienen.'
                  : 'Esta categoría no tiene notas.',
                confirmLabel: 'Eliminar categoría',
                danger: true,
              })
              .then((ok) => {
                if (!ok || !store.getCategory(cat.id)) return;
                store.removeCategory(cat.id);
                li.remove();
                syncEmpty();
                say('');
              });
          },
        },
        icon('trash')
      );

      const panel = h(
        'div',
        { class: 'swatches swatches--sm', role: 'radiogroup', 'aria-label': 'Color de ' + cat.name, hidden: true },
        Z.config.colors.map((c) =>
          h(
            'label',
            { class: 'swatch swatch--sm', style: { '--c': c.hex }, title: c.name },
            h('input', {
              type: 'radio', name: 'cd-color-' + cat.id, value: c.hex, checked: c.hex === cat.color, 'aria-label': c.name,
              onchange: () => {
                current = store.updateCategory(cat.id, { color: c.hex }) || current;
                dot.style.setProperty('--c', c.hex);
              },
            }),
            h('span', null, icon('check'))
          )
        )
      );

      const li = h('li', { class: 'cat-row', 'data-cat': cat.id }, h('div', { class: 'cat-row__main' }, dot, input, h('span', { class: 'cat-row__count' }, countText(cat.id)), remove), panel);
      return { li, panel, dot };
    }

    store.get().categories.forEach((c) => list.appendChild(row(c).li));
    syncEmpty();

    const newName = h('input', {
      class: 'input', type: 'text', id: 'cd-new', maxlength: MAX_NAME, autocomplete: 'off',
      placeholder: 'Nueva categoría, por ejemplo Salud', 'aria-label': 'Nombre de la nueva categoría',
    });

    function add(e) {
      e.preventDefault();
      const value = newName.value.trim();
      const categories = store.get().categories;
      if (!value) {
        say('Escribe un nombre para la categoría.');
        newName.focus();
        return;
      }
      if (categories.length >= Z.config.maxCategories) {
        say('Llegaste al máximo de ' + Z.config.maxCategories + ' categorías. Elimina alguna para crear otra.');
        return;
      }
      if (nameTaken(value)) {
        say('Ya tienes una categoría llamada «' + value + '».');
        newName.focus();
        return;
      }
      say('');
      const used = categories.map((c) => c.color);
      const free = Z.config.colors.find((c) => !used.includes(c.hex)) || Z.config.colors[categories.length % Z.config.colors.length];
      const created = store.addCategory({ name: value, color: free.hex });
      const r = row(created);
      list.appendChild(r.li);
      syncEmpty();
      // Se deja abierto el selector de color para elegirlo enseguida, pero el foco sigue en el campo por si quieres crear más
      r.panel.hidden = false;
      r.dot.setAttribute('aria-expanded', 'true');
      r.li.scrollIntoView({ block: 'nearest' });
      newName.value = '';
      newName.focus();
    }

    const dlg = Z.ui.modal(
      h(
        'div',
        { class: 'modal__body' },
        h('div', { class: 'modal__head' }, h('h2', null, 'Categorías de notas'), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Cerrar', onclick: () => dlg.close() }, icon('x'))),
        h('p', { class: 'modal__text' }, 'Agrupa tus notas con un nombre y un color. Cambia, quita o crea las que quieras: por ejemplo Trabajo, Casa, Estudio o Salud.'),
        list,
        h('form', { class: 'cat-add', novalidate: true, onsubmit: add }, newName, h('button', { class: 'btn btn--subtle', type: 'submit' }, icon('plus'), 'Añadir')),
        error,
        h('div', { class: 'modal__foot' }, h('button', { class: 'btn btn--primary', type: 'button', onclick: () => dlg.close() }, 'Listo'))
      ),
      { label: 'Categorías de notas', className: 'modal--categories' }
    );
    return dlg;
  }

  Z.categoryDialog = { open };
})();
