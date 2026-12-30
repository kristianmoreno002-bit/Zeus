/* ==========================================================================
   Zeus · vista Notas
   El editor guarda al escribir. Mientras escribes no se repinta la vista
   completa: solo se actualiza el elemento de la lista, para no perder el foco.

   Cada nota puede tener una categoría (con su color) y, si quieres, un color
   propio que manda sobre el de la categoría.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon, fold } = Z.ui;
  const store = Z.store;
  const D = Z.dates;

  const NONE = '__none'; // filtro «Sin categoría»
  const state = { query: '', cat: '' };
  let wide = false; // «Ampliar» del mapa: ocupa todo el ancho (solo en pantallas grandes). El dibujo tiene su propio «Ampliar» a pantalla completa (js/expand.js)
  const isCanvasType = (t) => t === 'mapa';
  const isDesktop = () => window.matchMedia('(min-width: 861px)').matches;

  function noteItem(note, selectedId) {
    const color = store.noteColor(note);
    const cat = note.categoryId ? store.getCategory(note.categoryId) : null;
    const kind = note.type && note.type !== 'texto' ? Z.noteTypes.info(note.type) : null;
    return h(
      'a',
      {
        class: 'note-item' + (color ? ' has-color' : ''),
        href: '#/notas/' + note.id,
        'data-note': note.id,
        style: color ? { '--c': color } : null,
        'aria-current': note.id === selectedId ? 'true' : null,
      },
      h('span', { class: 'note-item__title' }, note.pinned ? icon('pin') : null, h('span', null, note.title || 'Nota sin título')),
      note.body ? h('span', { class: 'note-item__excerpt' }, note.body) : kind ? h('span', { class: 'note-item__excerpt' }, kind.name) : null,
      h(
        'span',
        { class: 'note-item__foot' },
        kind ? h('span', { class: 'note-item__kind', title: kind.name }, icon(kind.icon), kind.name) : null,
        cat ? h('span', { class: 'note-item__cat' }, h('i', { class: 'dot', style: { '--c': cat.color }, 'aria-hidden': 'true' }), cat.name) : null,
        h('span', { class: 'note-item__when' }, D.stamp(note.updatedAt))
      )
    );
  }

  function createNote(type) {
    // Si hay una categoría elegida en el filtro, la nota nueva nace en ella
    const cat = state.cat && state.cat !== NONE ? store.getCategory(state.cat) : null;
    const note = store.addNote({ type: Z.noteTypes.has(type) ? type : 'texto', categoryId: cat ? cat.id : null });
    Z.router.go('/notas/' + note.id);
    // el editor se pinta en el siguiente ciclo; el foco va al título
    setTimeout(() => {
      const title = document.getElementById('note-title');
      if (title) title.focus();
    }, 60);
  }

  /** Diálogo para elegir qué tipo de nota crear. */
  function chooseType() {
    if (document.querySelector('.modal--types')) return;
    const dlg = Z.ui.modal(
      h(
        'div',
        { class: 'modal__body' },
        h('div', { class: 'modal__head' }, h('h2', null, 'Nueva nota'), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Cerrar', onclick: () => dlg.close() }, icon('x'))),
        h('p', { class: 'modal__text' }, 'Elige cómo quieres apuntar. Cada tipo ayuda a pensar o a recordar de una forma distinta. El tipo se elige al crear la nota y no se puede cambiar después.'),
        h(
          'ul',
          { class: 'type-list' },
          Z.noteTypes.list.map((t) =>
            h(
              'li',
              null,
              h(
                'button',
                {
                  class: 'type-card', type: 'button', 'data-type': t.id,
                  onclick: () => {
                    dlg.close();
                    createNote(t.id);
                  },
                },
                h('span', { class: 'type-card__icon', 'aria-hidden': 'true' }, icon(t.icon)),
                h('span', { class: 'type-card__text' }, h('span', { class: 'type-card__name' }, t.name), h('span', { class: 'type-card__desc' }, t.description))
              )
            )
          )
        )
      ),
      { label: 'Elegir el tipo de nota', className: 'modal--types' }
    );
    return dlg;
  }

  /** Los dos botones para crear: texto directo, o elegir entre todos los tipos. */
  function newButtons(withIds) {
    return [
      h('button', { class: 'btn btn--subtle', type: 'button', id: withIds ? 'note-types-btn' : null, onclick: chooseType }, icon('brush'), 'Nota artística'),
      h('button', { class: 'btn btn--primary', type: 'button', id: withIds ? 'note-new-btn' : null, onclick: () => createNote('texto') }, icon('plus'), 'Nueva nota'),
    ];
  }

  /** Texto de lo que significa el color de una nota, para el resumen del selector. */
  function colorLabel(note) {
    if (note.color) {
      const c = Z.config.colors.find((x) => x.hex === note.color);
      return c ? c.name : 'Personalizado';
    }
    const cat = note.categoryId ? store.getCategory(note.categoryId) : null;
    return cat ? 'Automático (el de ' + cat.name + ')' : 'Sin color';
  }

  function colorPicker(note, onPick) {
    const dot = h('i', { class: 'dot dot--lg', 'aria-hidden': 'true' });
    const label = h('span', null);
    const summary = h('summary', { class: 'note-color__summary' }, dot, h('span', { class: 'note-color__title' }, 'Color:'), label);

    const options = [{ hex: '', name: 'Automático' }].concat(Z.config.colors).map((c) =>
      h(
        'label',
        { class: 'swatch swatch--sm' + (c.hex ? '' : ' swatch--auto'), style: c.hex ? { '--c': c.hex } : null, title: c.hex ? c.name : 'Automático: usa el color de la categoría' },
        h('input', {
          type: 'radio', name: 'note-color', value: c.hex, checked: (note.color || '') === c.hex,
          'aria-label': c.hex ? c.name : 'Automático, usa el color de la categoría',
          onchange: () => onPick(c.hex || null),
        }),
        h('span', null, icon('check'))
      )
    );

    const node = h('details', { class: 'note-color', id: 'note-color' }, summary, h('div', { class: 'swatches swatches--sm', role: 'radiogroup', 'aria-label': 'Color de la nota' }, options));

    function paint(current) {
      const color = store.noteColor(current);
      if (color) dot.style.setProperty('--c', color);
      else dot.style.removeProperty('--c');
      dot.classList.toggle('dot--empty', !color);
      label.textContent = colorLabel(current);
    }
    paint(note);
    return { node, paint };
  }

  function expandBtn() {
    const btn = h('button', {
      class: 'btn btn--ghost btn--sm note-expand', type: 'button', id: 'note-expand', 'aria-pressed': String(wide),
      onclick: () => {
        wide = !wide;
        const notes = document.querySelector('.notes');
        if (notes) notes.classList.toggle('is-wide', wide);
        btn.setAttribute('aria-pressed', String(wide));
        btn.lastChild.textContent = wide ? 'Reducir' : 'Ampliar';
      },
    }, icon('chevron-right'), h('span', null, wide ? 'Reducir' : 'Ampliar'));
    return btn;
  }

  function editor(note) {
    const stampEl = h('span', { class: 'spacer' }, 'Actualizada ' + D.stamp(note.updatedAt));
    const article = h('article', { class: 'note-editor' });

    // Actualiza en sitio el elemento de la lista, el acento de color y la marca de tiempo
    function touched() {
      const updated = store.getNote(note.id);
      if (!updated) return;
      stampEl.textContent = 'Actualizada ' + D.stamp(updated.updatedAt);
      const color = store.noteColor(updated);
      article.classList.toggle('has-color', !!color);
      if (color) article.style.setProperty('--c', color);
      else article.style.removeProperty('--c');
      picker.paint(updated);
      const item = document.querySelector('[data-note="' + note.id + '"]');
      if (item) item.replaceWith(noteItem(updated, updated.id));
    }

    const title = h('input', {
      class: 'note-editor__title', type: 'text', id: 'note-title', maxlength: 120, autocomplete: 'off',
      value: note.title, placeholder: 'Título de la nota', 'aria-label': 'Título de la nota',
      oninput: () => {
        store.updateNote(note.id, { title: title.value }, { silent: true });
        touched();
      },
    });
    const kind = note.type && note.type !== 'texto' ? Z.noteTypes.info(note.type) : null;
    let body;
    if (!kind) {
      body = h(
        'textarea',
        {
          class: 'note-editor__body', id: 'note-body', maxlength: 20000, 'aria-label': 'Contenido de la nota',
          placeholder: 'Escribe lo que quieras recordar. Se guarda solo.',
          oninput: () => {
            store.updateNote(note.id, { body: body.value }, { silent: true });
            touched();
          },
        },
        note.body
      );
    } else {
      // Los tipos artísticos pintan su propio editor; guardan todo su contenido con save(data)
      const build = Z.noteEditors[note.type];
      const api = {
        save(data) {
          store.updateNote(note.id, { data }, { silent: true });
          touched();
        },
      };
      body = h('div', { class: 'note-editor__art', 'data-kind': note.type }, build ? build(note, api) : h('p', { class: 'modal__text' }, 'Este tipo de nota no está disponible en esta versión de Zeus.'));
    }

    const categories = store.get().categories;
    const catSelect = h(
      'select',
      {
        class: 'select', id: 'note-cat', 'aria-label': 'Categoría de la nota',
        onchange: () => {
          store.updateNote(note.id, { categoryId: catSelect.value || null }, { silent: true });
          touched();
        },
      },
      h('option', { value: '' }, 'Sin categoría'),
      categories.map((c) => h('option', { value: c.id, selected: c.id === note.categoryId }, c.name))
    );
    const picker = colorPicker(note, (hex) => {
      store.updateNote(note.id, { color: hex }, { silent: true });
      touched();
    });

    article.append(
      h('a', { class: 'back-link notes__back', href: '#/notas' }, icon('chevron-left'), 'Todas las notas'),
      title,
      h(
        'div',
        { class: 'note-editor__meta' },
        kind ? h('span', { class: 'note-kind', id: 'note-kind' }, icon(kind.icon), kind.name) : null,
        isCanvasType(note.type) ? expandBtn() : null,
        h('label', { class: 'note-field', for: 'note-cat' }, h('span', null, 'Categoría'), catSelect),
        h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'note-manage-cats', onclick: () => Z.categoryDialog.open() }, icon('edit'), 'Editar categorías'),
        picker.node
      ),
      body,
      h(
        'div',
        { class: 'note-editor__foot' },
        stampEl,
        h(
          'button',
          { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => store.updateNote(note.id, { pinned: !note.pinned }) },
          icon('pin'),
          note.pinned ? 'Quitar de fijadas' : 'Fijar nota'
        ),
        h(
          'button',
          {
            class: 'btn btn--danger btn--sm', type: 'button',
            onclick: () => {
              const removed = store.removeNote(note.id);
              Z.router.go('/notas');
              Z.ui.toast('Nota eliminada', { action: { label: 'Deshacer', onClick: () => store.restoreNote(removed) } });
            },
          },
          icon('trash'),
          'Eliminar'
        )
      )
    );
    const color = store.noteColor(note);
    if (color) {
      article.classList.add('has-color');
      article.style.setProperty('--c', color);
    }
    return article;
  }

  /** Fila de chips para filtrar por categoría. */
  function categoryFilter(all, onChange) {
    const categories = store.get().categories;
    if (!categories.length && !all.length) return null;
    const hasLoose = all.some((n) => !n.categoryId);

    const chip = (value, label, color) =>
      h(
        'button',
        {
          class: 'cat-chip', type: 'button', 'data-cat': value, 'aria-pressed': String(state.cat === value),
          onclick: () => {
            state.cat = state.cat === value ? '' : value;
            // Se marcan en sitio (sin repintar la fila) para no perder el foco del teclado
            chips.forEach((c) => c.setAttribute('aria-pressed', String(state.cat === c.getAttribute('data-cat'))));
            onChange();
          },
        },
        color ? h('i', { class: 'dot', style: { '--c': color }, 'aria-hidden': 'true' }) : null,
        label
      );

    const chips = [chip('', 'Todas')].concat(categories.map((c) => chip(c.id, c.name, c.color)));
    if (categories.length && hasLoose) chips.push(chip(NONE, 'Sin categoría'));

    return h(
      'div',
      { class: 'cat-filter', role: 'group', 'aria-label': 'Filtrar por categoría' },
      chips,
      h('button', { class: 'cat-chip cat-chip--manage', type: 'button', id: 'notes-manage-cats', onclick: () => Z.categoryDialog.open() }, icon('edit'), 'Categorías')
    );
  }

  function render(params) {
    const all = store.sortedNotes();
    const selected = params.id ? store.getNote(params.id) : null;

    if (params.id && !selected) {
      Z.router.go('/notas', { replace: true });
      return null;
    }
    // Un filtro que apunta a una categoría borrada se quita solo
    if (state.cat && state.cat !== NONE && !store.getCategory(state.cat)) state.cat = '';
    if (state.cat === NONE && !all.some((n) => !n.categoryId)) state.cat = '';

    // En pantallas anchas siempre hay una nota abierta
    if (!selected && isDesktop() && all.length) {
      Z.router.go('/notas/' + all[0].id, { replace: true });
      return null;
    }

    const items = h('div', { class: 'notes__items' });
    const fillItems = () => {
      const q = fold(state.query).trim();
      const list = all.filter((n) => {
        if (state.cat === NONE ? n.categoryId : state.cat && n.categoryId !== state.cat) return false;
        if (!q) return true;
        const cat = n.categoryId ? store.getCategory(n.categoryId) : null;
        return fold(n.title + ' ' + n.body + ' ' + (cat ? cat.name : '')).includes(q);
      });
      const filtering = q || state.cat;
      items.replaceChildren(
        ...(list.length
          ? list.map((n) => noteItem(n, selected && selected.id))
          : [
              Z.components.emptyState(
                filtering ? 'Sin resultados' : 'Aún no tienes notas',
                q ? 'No hay notas que coincidan con «' + state.query.trim() + '».' : state.cat ? 'No hay notas en esta categoría.' : 'Crea una para guardar ideas, listas o apuntes.'
              ),
            ])
      );
    };
    fillItems();

    const search = h('input', {
      class: 'input', type: 'search', placeholder: 'Buscar en notas', 'aria-label': 'Buscar en notas', autocomplete: 'off', value: state.query,
      oninput: () => {
        state.query = search.value;
        fillItems();
      },
    });

    const filter = categoryFilter(all, fillItems);

    const placeholder = h(
      'div',
      { class: 'note-editor' },
      Z.components.emptyState('Crea tu primera nota', 'Aquí puedes apuntar ideas, listas o cualquier cosa que quieras tener a mano, o armar un mapa conceptual, tarjetas de estudio y más.', h('div', { class: 'empty__actions' }, newButtons()))
    );

    return h(
      'div',
      { class: 'page' },
      h(
        'header',
        { class: 'page-head' },
        h('div', null, h('h1', null, 'Notas')),
        h('div', { class: 'page-head__actions' }, newButtons(true))
      ),
      h(
        'div',
        { class: 'notes' + (wide && selected && isCanvasType(selected.type) ? ' is-wide' : ''), 'data-mode': selected ? 'editor' : 'list' },
        h('div', { class: 'notes__list' }, search, filter, items),
        selected ? editor(selected) : placeholder
      )
    );
  }

  Z.views = Z.views || {};
  Z.views.notes = { nav: 'notas', title: 'Notas', render, chooseType, createNote };
})();
