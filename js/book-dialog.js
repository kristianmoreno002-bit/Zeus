/* ==========================================================================
   Zeus · diálogo para crear y editar libros
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon } = Z.ui;
  const store = Z.store;

  /** open() crea un libro; open({ id }) lo edita. */
  function open(options) {
    const opts = options || {};
    const existing = opts.id ? store.getBook(opts.id) : null;
    if (opts.id && !existing) return;
    if (!existing && store.get().books.length >= Z.booksDb.limits.books) {
      Z.ui.toast('Zeus admite hasta ' + Z.booksDb.limits.books + ' libros. Borra alguno para crear otro.');
      return;
    }

    const used = store.get().books.map((b) => b.color);
    const firstFree = Z.config.colors.find((c) => !used.includes(c.hex)) || Z.config.colors[0];
    const selected = existing ? existing.color : firstFree.hex;

    const title = h('input', {
      class: 'input', type: 'text', id: 'bd-title', maxlength: 120, autocomplete: 'off',
      value: existing ? existing.title : '', placeholder: 'Por ejemplo, Mi novela', autofocus: true,
    });
    const error = h('p', { class: 'field__error', id: 'bd-error', role: 'alert' });
    const author = h('input', { class: 'input', type: 'text', id: 'bd-author', maxlength: 80, autocomplete: 'off', value: existing ? existing.author : '', placeholder: 'Opcional' });

    // Tipo de obra: solo se elige al crear (un libro de texto y una historieta guardan cosas distintas)
    const kindInputs = Z.comic.KINDS.map((k) =>
      h(
        'label',
        { class: 'kind-opt' },
        h('input', { type: 'radio', name: 'bd-kind', value: k.id, checked: k.id === 'libro', 'aria-describedby': 'bd-kind-hint' }),
        h('span', { class: 'kind-opt__body' }, h('span', { class: 'kind-opt__name' }, k.name), h('span', { class: 'kind-opt__desc' }, k.desc))
      )
    );

    const swatches = Z.config.colors.map((c) =>
      h(
        'label',
        { class: 'swatch', style: { '--c': c.hex }, title: c.name },
        h('input', { type: 'radio', name: 'bd-color', value: c.hex, checked: c.hex === selected, 'aria-label': c.name }),
        h('span', null, icon('check'))
      )
    );

    const form = h(
      'form',
      { class: 'modal__body', novalidate: true, 'aria-labelledby': 'bd-heading', onsubmit: onSubmit },
      h(
        'div', { class: 'modal__head' },
        h('h2', { id: 'bd-heading' }, existing ? 'Editar ' + (Z.comic.isComic(existing.kind) ? 'obra' : 'libro') : 'Nuevo libro'),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Cerrar', onclick: () => dlg.close() }, icon('x'))
      ),
      existing
        ? Z.comic.isComic(existing.kind)
          ? h('p', { class: 'field__hint', id: 'bd-kind-fixed' }, 'Tipo de obra: ' + Z.comic.kind(existing.kind).name + '.')
          : null
        : h('div', { class: 'field' }, h('span', { class: 'field__label', id: 'bd-kind-label' }, 'Qué quieres crear'), h('div', { class: 'kind-grid', role: 'radiogroup', 'aria-labelledby': 'bd-kind-label' }, kindInputs), h('p', { class: 'field__hint', id: 'bd-kind-hint' }, 'Los cómics y manga se dibujan por páginas con viñetas, imágenes y globos de texto. El tipo no se puede cambiar después.')),
      h('div', { class: 'field' }, h('label', { class: 'field__label', for: 'bd-title' }, 'Título'), title, error),
      h('div', { class: 'field' }, h('label', { class: 'field__label', for: 'bd-author' }, 'Autor o autora'), author),
      h('div', { class: 'field' }, h('span', { class: 'field__label' }, 'Color de la portada'), h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Color de la portada' }, swatches)),
      h(
        'div', { class: 'modal__foot' },
        existing ? h('button', { class: 'btn btn--danger spacer', type: 'button', id: 'bd-delete', onclick: onDelete }, icon('trash'), 'Eliminar') : null,
        h('button', { class: 'btn btn--ghost', type: 'button', onclick: () => dlg.close() }, 'Cancelar'),
        h('button', { class: 'btn btn--primary', type: 'submit' }, existing ? 'Guardar' : 'Crear')
      )
    );

    const dlg = Z.ui.modal(form, { label: existing ? 'Editar libro' : 'Nuevo libro' });

    function onSubmit(e) {
      e.preventDefault();
      const value = title.value.trim();
      if (!value) {
        error.textContent = 'Escribe un título para guardar.';
        title.setAttribute('aria-invalid', 'true');
        title.setAttribute('aria-describedby', 'bd-error');
        title.focus();
        return;
      }
      const checked = swatches.map((l) => l.firstElementChild).find((i) => i.checked);
      const data = { title: value, author: author.value.trim(), color: checked ? checked.value : selected };
      if (!existing) {
        const k = kindInputs.map((l) => l.firstElementChild).find((i) => i.checked);
        data.kind = k ? k.value : 'libro';
      }
      dlg.close();
      if (existing) {
        store.updateBook(existing.id, data);
        Z.ui.toast('Guardado');
        return;
      }
      const created = store.addBook(data);
      if (!created) return;
      const first = store.chaptersOf(created.id)[0];
      Z.router.go('/libros/' + created.id + (first ? '/' + first.id : ''));
    }

    function onDelete() {
      const stats = store.bookStats(existing.id);
      dlg.close();
      Z.ui
        .confirm({
          title: 'Eliminar «' + (existing.title.trim() || 'Libro sin título') + '»',
          message: stats.chapters
            ? 'Se eliminarán sus ' + stats.chapters + ' ' + Z.ui.plural(stats.chapters, 'capítulo', 'capítulos') + ' (' + stats.words.toLocaleString('es') + ' palabras). Puedes deshacerlo justo después, pero no más tarde. Si vinculas un dispositivo que aún lo tenga, el borrado se aplica allí también.'
            : 'Este libro no tiene capítulos. Puedes deshacerlo justo después.',
          confirmLabel: 'Eliminar libro',
          danger: true,
        })
        .then((ok) => {
          if (!ok) return;
          if (Z.views.books && Z.views.books.flush) Z.views.books.flush();
          const snapshot = store.removeBook(existing.id);
          Z.router.go('/libros');
          Z.ui.toast('Libro eliminado', { timeout: 9000, action: { label: 'Deshacer', onClick: () => store.restoreBook(snapshot) } });
        });
    }
  }

  Z.bookDialog = { open };
})();
