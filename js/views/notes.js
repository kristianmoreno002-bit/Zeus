/* ==========================================================================
   Zeus · vista Notas
   El editor guarda al escribir. Mientras escribes no se repinta la vista
   completa: solo se actualiza el elemento de la lista, para no perder el foco.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon, fold } = Z.ui;
  const store = Z.store;
  const D = Z.dates;

  const state = { query: '' };
  const isDesktop = () => window.matchMedia('(min-width: 861px)').matches;

  function noteItem(note, selectedId) {
    return h(
      'a',
      { class: 'note-item', href: '#/notas/' + note.id, 'data-note': note.id, 'aria-current': note.id === selectedId ? 'true' : null },
      h('span', { class: 'note-item__title' }, note.pinned ? icon('pin') : null, h('span', null, note.title || 'Nota sin título')),
      note.body ? h('span', { class: 'note-item__excerpt' }, note.body) : null,
      h('span', { class: 'note-item__when' }, D.stamp(note.updatedAt))
    );
  }

  function createNote() {
    const note = store.addNote({});
    Z.router.go('/notas/' + note.id);
    // el editor se pinta en el siguiente ciclo; el foco va al título
    setTimeout(() => {
      const title = document.getElementById('note-title');
      if (title) title.focus();
    }, 60);
  }

  function editor(note) {
    const stampEl = h('span', { class: 'spacer' }, 'Actualizada ' + D.stamp(note.updatedAt));

    // Actualiza en sitio el elemento de la lista y la marca de tiempo
    function touched() {
      const updated = store.getNote(note.id);
      stampEl.textContent = 'Actualizada ' + D.stamp(updated.updatedAt);
      const item = document.querySelector('[data-note="' + note.id + '"]');
      if (item) {
        item.querySelector('.note-item__title span:last-child').textContent = updated.title || 'Nota sin título';
        let excerpt = item.querySelector('.note-item__excerpt');
        if (updated.body && !excerpt) {
          excerpt = h('span', { class: 'note-item__excerpt' });
          item.insertBefore(excerpt, item.querySelector('.note-item__when'));
        }
        if (excerpt) excerpt.textContent = updated.body;
        item.querySelector('.note-item__when').textContent = D.stamp(updated.updatedAt);
      }
    }

    const title = h('input', {
      class: 'note-editor__title', type: 'text', id: 'note-title', maxlength: 120, autocomplete: 'off',
      value: note.title, placeholder: 'Título de la nota', 'aria-label': 'Título de la nota',
      oninput: () => {
        store.updateNote(note.id, { title: title.value }, { silent: true });
        touched();
      },
    });
    const body = h(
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

    return h(
      'article',
      { class: 'note-editor' },
      h('a', { class: 'back-link notes__back', href: '#/notas' }, icon('chevron-left'), 'Todas las notas'),
      title,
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
  }

  function render(params) {
    const all = store.sortedNotes();
    const selected = params.id ? store.getNote(params.id) : null;

    if (params.id && !selected) {
      Z.router.go('/notas', { replace: true });
      return null;
    }
    // En pantallas anchas siempre hay una nota abierta
    if (!selected && isDesktop() && all.length) {
      Z.router.go('/notas/' + all[0].id, { replace: true });
      return null;
    }

    const items = h('div', { class: 'notes__items' });
    const fillItems = () => {
      const q = fold(state.query).trim();
      const list = all.filter((n) => !q || fold(n.title + ' ' + n.body).includes(q));
      items.replaceChildren(
        ...(list.length
          ? list.map((n) => noteItem(n, selected && selected.id))
          : [Z.components.emptyState(q ? 'Sin resultados' : 'Aún no tienes notas', q ? 'No hay notas que coincidan con «' + state.query.trim() + '».' : 'Crea una para guardar ideas, listas o apuntes.')])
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

    const placeholder = h(
      'div',
      { class: 'note-editor' },
      Z.components.emptyState('Crea tu primera nota', 'Aquí puedes apuntar ideas, listas o cualquier cosa que quieras tener a mano.', h('button', { class: 'btn btn--primary', type: 'button', onclick: createNote }, icon('plus'), 'Nueva nota'))
    );

    return h(
      'div',
      { class: 'page' },
      h(
        'header',
        { class: 'page-head' },
        h('div', null, h('h1', null, 'Notas')),
        h('div', { class: 'page-head__actions' }, h('button', { class: 'btn btn--primary', type: 'button', onclick: createNote }, icon('plus'), 'Nueva nota'))
      ),
      h(
        'div',
        { class: 'notes', 'data-mode': selected ? 'editor' : 'list' },
        h('div', { class: 'notes__list' }, search, items),
        selected ? editor(selected) : placeholder
      )
    );
  }

  Z.views = Z.views || {};
  Z.views.notes = { nav: 'notas', title: 'Notas', render };
})();
