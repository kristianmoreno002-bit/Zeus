/* ==========================================================================
   Zeus · vista Libros
   Un libro tiene capítulos; cada capítulo es una hoja grande para escribir.
   - La lista de libros está en #/libros.
   - Un libro, con su índice de capítulos, en #/libros/<libro>, y el editor en #/libros/<libro>/<capítulo>.
   El texto se guarda solo en IndexedDB (ver books-db.js) un instante después de dejar de escribir,
   y también al cambiar de capítulo, de pestaña o al cerrar. Escribir no repinta la pantalla.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon, plural } = Z.ui;
  const store = Z.store;
  const D = Z.dates;
  const DB = Z.booksDb;

  const SAVE_DELAY = 700;
  const isDesktop = () => window.matchMedia('(min-width: 861px)').matches;

  const nf = (n) => n.toLocaleString('es');
  const wordsText = (n) => nf(n) + ' ' + plural(n, 'palabra', 'palabras');
  const pagesText = (words) => {
    const p = DB.pagesOf(words);
    return p ? '≈ ' + nf(p) + ' ' + plural(p, 'página', 'páginas') : 'sin texto';
  };
  const bookName = (b) => b.title.trim() || 'Libro sin título';
  const statsText = (bookId) => {
    const s = store.bookStats(bookId);
    return s.chapters + ' ' + plural(s.chapters, 'capítulo', 'capítulos') + ' · ' + wordsText(s.words) + ' · ' + pagesText(s.words);
  };

  /* ---------- Guardado del capítulo abierto ---------- */

  let session = null; // { id, text, dirty, timer, saving, paint }
  let focusTitleOf = null; // capítulo recién creado: el foco va a su título
  let warned = false;

  function save(s) {
    clearTimeout(s.timer);
    s.timer = null;
    if (!store.getChapter(s.id)) {
      s.dirty = false;
      return Promise.resolve();
    }
    s.dirty = false;
    if (s.paint) s.paint('saving');
    s.saving = store.saveChapterText(s.id, s.text).then(
      () => {
        if (!s.dirty && s.paint) s.paint('saved');
      },
      () => {
        s.dirty = true;
        if (s.paint) s.paint('error');
        if (!warned) {
          warned = true;
          Z.ui.toast('No se pudo guardar el capítulo en este dispositivo. Copia el texto o descarga una copia desde Ajustes.', { timeout: 9000 });
          setTimeout(() => (warned = false), 30000);
        }
      }
    );
    return s.saving;
  }

  /** Guarda ya lo que esté pendiente. Devuelve una promesa que termina cuando está escrito. */
  function flush() {
    if (!session) return Promise.resolve();
    if (session.dirty) return save(session);
    return session.saving || Promise.resolve();
  }

  /** Al salir o cambiar de pestaña: se anota el texto pendiente (síncrono, no se pierde) y se intenta guardar. */
  function leaving() {
    if (session && session.dirty && typeof session.text === 'string') DB.saveDraft(session.id, session.text);
    flush();
  }

  window.addEventListener('hashchange', flush);
  window.addEventListener('pagehide', leaving);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') leaving();
  });
  if (store.onFlush) store.onFlush(flush);

  /* ---------- Lista de libros ---------- */

  function bookCard(book) {
    const s = store.bookStats(book.id);
    const first = store.chaptersOf(book.id)[0];
    return h(
      'a',
      { class: 'book-card', href: '#/libros/' + book.id + (isDesktop() && first ? '/' + first.id : ''), 'data-book': book.id, style: { '--c': book.color } },
      h('span', { class: 'book-card__spine', 'aria-hidden': 'true' }, icon('book')),
      h(
        'span',
        { class: 'book-card__body' },
        h('span', { class: 'book-card__title' }, bookName(book)),
        book.author ? h('span', { class: 'book-card__author' }, book.author) : null,
        h('span', { class: 'book-card__stats' }, s.chapters + ' ' + plural(s.chapters, 'capítulo', 'capítulos') + ' · ' + wordsText(s.words)),
        h('span', { class: 'book-card__stats' }, pagesText(s.words) + ' · ' + D.stamp(s.last))
      )
    );
  }

  function renderList() {
    const books = store.sortedBooks();
    const create = () => Z.bookDialog.open();
    return h(
      'div',
      { class: 'page' },
      h(
        'header',
        { class: 'page-head' },
        h('div', null, h('h1', null, 'Libros'), h('p', { class: 'page-head__lead' }, 'Escribe textos largos por capítulos: una novela, una tesis, un diario. Se guardan solos en este dispositivo.')),
        h('div', { class: 'page-head__actions' }, h('button', { class: 'btn btn--primary', type: 'button', id: 'book-new', onclick: create }, icon('plus'), 'Nuevo libro'))
      ),
      books.length
        ? h('div', { class: 'book-grid' }, books.map(bookCard))
        : Z.components.emptyState(
            'Aún no tienes libros',
            'Crea uno, ponle título y empieza por el primer capítulo.',
            h('button', { class: 'btn btn--primary', type: 'button', id: 'book-new-empty', onclick: create }, icon('plus'), 'Crear mi primer libro')
          )
    );
  }

  /* ---------- Descargar e imprimir ---------- */

  const chapterHeading = (c, i) => (c.title.trim() ? 'Capítulo ' + (i + 1) + '. ' + c.title.trim() : 'Capítulo ' + (i + 1));

  async function bookText(bookId) {
    const book = store.getBook(bookId);
    if (!book) return '';
    await flush();
    const list = store.chaptersOf(bookId);
    const parts = [bookName(book).toUpperCase()];
    if (book.author) parts.push(book.author);
    for (let i = 0; i < list.length; i++) {
      parts.push('\n\n' + chapterHeading(list[i], i) + '\n\n' + (await store.getChapterText(list[i].id)).replace(/\s+$/, ''));
    }
    return parts.join('\n') + '\n';
  }

  async function downloadBook(bookId) {
    const book = store.getBook(bookId);
    if (!book) return;
    const text = await bookText(bookId);
    const name = bookName(book).replace(/[^\p{L}\p{N} _.-]+/gu, '').trim().slice(0, 60) || 'libro';
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const a = h('a', { href: url, download: name + '.txt' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    Z.ui.toast('Libro descargado como texto');
  }

  const paragraphs = (text) =>
    text
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => h('p', null, p));

  /** Prepara una versión del libro pensada para el papel (portada y un capítulo por página nueva). */
  async function buildPrint(bookId) {
    const book = store.getBook(bookId);
    if (!book) return null;
    await flush();
    const list = store.chaptersOf(bookId);
    const sections = [];
    for (let i = 0; i < list.length; i++) {
      const text = await store.getChapterText(list[i].id);
      sections.push(h('section', { class: 'print-chapter' }, h('h2', null, chapterHeading(list[i], i)), paragraphs(text)));
    }
    const root = h(
      'div',
      { id: 'print-book', 'aria-hidden': 'true' },
      h('section', { class: 'print-cover' }, h('h1', null, bookName(book)), book.author ? h('p', null, book.author) : null),
      sections
    );
    const old = document.getElementById('print-book');
    if (old) old.remove();
    document.body.appendChild(root);
    return root;
  }

  async function printBook(bookId) {
    const root = await buildPrint(bookId);
    if (!root) return;
    document.body.classList.add('is-printing-book');
    const done = () => {
      document.body.classList.remove('is-printing-book');
      root.remove();
      window.removeEventListener('afterprint', done);
    };
    window.addEventListener('afterprint', done);
    window.print();
  }

  /* ---------- Índice de capítulos ---------- */

  function chapterRow(book, c, i, list, currentId) {
    const label = c.title.trim() || 'Sin título';
    return h(
      'li',
      { class: 'chapter-row' + (c.id === currentId ? ' is-current' : ''), 'data-chapter': c.id },
      h(
        'a',
        { class: 'chapter-row__main', href: '#/libros/' + book.id + '/' + c.id, 'aria-current': c.id === currentId ? 'true' : null },
        h('span', { class: 'chapter-row__num', 'aria-hidden': 'true' }, i + 1),
        h(
          'span',
          { class: 'chapter-row__text' },
          h('span', { class: 'chapter-row__title' + (c.title.trim() ? '' : ' is-empty'), 'data-row-title': c.id }, label),
          h('span', { class: 'chapter-row__words', 'data-row-words': c.id }, c.words ? wordsText(c.words) : 'vacío')
        )
      ),
      h(
        'span',
        { class: 'chapter-row__move' },
        // aria-disabled y no disabled: tras mover un capítulo hasta el extremo su botón debe poder conservar el foco
        h('button', {
          class: 'icon-btn icon-btn--sm' + (i === 0 ? ' is-inert' : ''), type: 'button', 'aria-disabled': i === 0 ? 'true' : null, 'data-focus-key': 'mv-up-' + c.id,
          'aria-label': 'Subir el capítulo ' + (i + 1) + (c.title.trim() ? ', ' + c.title.trim() : ''),
          onclick: () => i > 0 && store.moveChapter(c.id, -1),
        }, icon('arrow-up')),
        h('button', {
          class: 'icon-btn icon-btn--sm' + (i === list.length - 1 ? ' is-inert' : ''), type: 'button', 'aria-disabled': i === list.length - 1 ? 'true' : null, 'data-focus-key': 'mv-down-' + c.id,
          'aria-label': 'Bajar el capítulo ' + (i + 1) + (c.title.trim() ? ', ' + c.title.trim() : ''),
          onclick: () => i < list.length - 1 && store.moveChapter(c.id, 1),
        }, icon('arrow-down'))
      )
    );
  }

  function newChapter(book) {
    const c = store.addChapter(book.id, { title: '' });
    if (!c) {
      Z.ui.toast('Un libro admite hasta ' + DB.limits.chapters + ' capítulos.');
      return;
    }
    focusTitleOf = c.id;
    Z.router.go('/libros/' + book.id + '/' + c.id);
  }

  function indexPanel(book, list, currentId) {
    return h(
      'aside',
      { class: 'books__index', 'aria-label': 'Índice del libro' },
      h('a', { class: 'back-link', href: '#/libros' }, icon('chevron-left'), 'Todos los libros'),
      h(
        'div',
        { class: 'book-head', style: { '--c': book.color } },
        h('h2', { class: 'book-head__title', id: 'book-title' }, bookName(book)),
        book.author ? h('p', { class: 'book-head__author' }, book.author) : null,
        h('p', { class: 'book-head__stats', id: 'book-stats' }, statsText(book.id))
      ),
      h(
        'div',
        { class: 'book-actions' },
        h('button', { class: 'btn btn--primary btn--sm', type: 'button', id: 'book-add-chapter', onclick: () => newChapter(book) }, icon('plus'), 'Capítulo nuevo'),
        h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'book-edit', onclick: () => Z.bookDialog.open({ id: book.id }) }, icon('edit'), 'Editar libro'),
        h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'book-download', onclick: () => downloadBook(book.id) }, icon('download'), 'Descargar texto'),
        h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'book-print', onclick: () => printBook(book.id) }, icon('print'), 'Imprimir o PDF')
      ),
      list.length
        ? h('ol', { class: 'chapter-list' }, list.map((c, i) => chapterRow(book, c, i, list, currentId)))
        : h('p', { class: 'settings-note' }, 'Este libro todavía no tiene capítulos.')
    );
  }

  /** Pone al día, sin repintar, las palabras del índice mientras se escribe. */
  function refreshIndex(bookId, chapterId) {
    const c = store.getChapter(chapterId);
    const row = document.querySelector('[data-row-words="' + chapterId + '"]');
    if (c && row) row.textContent = c.words ? wordsText(c.words) : 'vacío';
    const stats = document.getElementById('book-stats');
    if (stats) stats.textContent = statsText(bookId);
  }

  /* ---------- Editor de capítulo ---------- */

  function chapterEditor(book, chapter, list) {
    const i = list.findIndex((c) => c.id === chapter.id);
    if (!session || session.id !== chapter.id) {
      flush();
      session = { id: chapter.id, text: null, dirty: false, timer: null, saving: null, paint: null };
    }
    const s = session;

    const status = h('span', { class: 'chapter-status', id: 'chapter-status', 'aria-live': 'off' });
    const counts = h('span', { class: 'chapter-counts', id: 'chapter-counts' });
    const paint = (kind) => {
      status.textContent = { saving: 'Guardando…', saved: 'Guardado', dirty: 'Sin guardar…', error: 'No se pudo guardar' }[kind] || '';
      status.classList.toggle('is-error', kind === 'error');
      if (kind === 'saved') refreshIndex(book.id, chapter.id);
    };
    s.paint = paint;
    const count = (text) => {
      const w = DB.countWords(text);
      counts.textContent = wordsText(w) + ' · ' + pagesText(w);
    };

    const title = h('input', {
      class: 'paper__title', type: 'text', id: 'chapter-title', maxlength: 120, autocomplete: 'off',
      value: chapter.title, placeholder: 'Título del capítulo ' + (i + 1), 'aria-label': 'Título del capítulo',
      'data-focus-key': 'chapter-title',
      oninput: () => {
        store.updateChapter(chapter.id, { title: title.value }, { silent: true });
        const row = document.querySelector('[data-row-title="' + chapter.id + '"]');
        if (row) {
          row.textContent = title.value.trim() || 'Sin título';
          row.classList.toggle('is-empty', !title.value.trim());
        }
      },
    });

    const ta = h('textarea', {
      class: 'paper__text', id: 'chapter-text', maxlength: DB.limits.chars, spellcheck: true,
      'aria-label': 'Texto del capítulo', placeholder: s.text === null ? 'Cargando el capítulo…' : 'Escribe aquí. Se guarda solo.',
      disabled: s.text === null, 'data-focus-key': 'chapter-text', 'data-keep': 'chapter-text',
      oninput: () => {
        s.text = ta.value;
        s.dirty = true;
        paint('dirty');
        count(s.text);
        clearTimeout(s.timer);
        s.timer = setTimeout(() => save(s), SAVE_DELAY);
      },
    });

    const ready = (text) => {
      ta.disabled = false;
      ta.placeholder = 'Escribe aquí. Se guarda solo.';
      if (ta.value !== text) ta.value = text;
      count(text);
    };
    if (s.text !== null) ready(s.text);
    else {
      count('');
      store.getChapterText(chapter.id).then((text) => {
        if (s.text === null) s.text = text;
        if (session === s && ta.isConnected) {
          ready(s.text);
          if (isDesktop() && !s.text && focusTitleOf !== chapter.id) ta.focus();
        }
      });
    }

    const prev = list[i - 1];
    const next = list[i + 1];
    const hop = (c, dir) => h('a', { class: 'btn btn--ghost btn--sm', href: '#/libros/' + book.id + '/' + c.id }, dir < 0 ? icon('chevron-left') : null, dir < 0 ? 'Capítulo anterior' : 'Capítulo siguiente', dir > 0 ? icon('chevron-right') : null);

    const article = h(
      'article',
      { class: 'chapter-editor', 'aria-label': 'Capítulo ' + (i + 1) },
      h(
        'div',
        { class: 'chapter-editor__bar' },
        h('a', { class: 'back-link books__back', href: '#/libros/' + book.id }, icon('chevron-left'), 'Índice'),
        counts,
        status
      ),
      h('div', { class: 'paper' }, h('p', { class: 'paper__kicker' }, 'Capítulo ' + (i + 1)), title, ta),
      h(
        'div',
        { class: 'chapter-editor__foot' },
        prev ? hop(prev, -1) : null,
        next ? hop(next, 1) : null,
        h('span', { class: 'spacer' }),
        h('button', { class: 'btn btn--danger btn--sm', type: 'button', id: 'chapter-delete', onclick: () => removeChapter(book, chapter) }, icon('trash'), 'Eliminar capítulo')
      )
    );

    if (focusTitleOf === chapter.id) {
      // Se busca el título «vivo» un instante después: al crear el capítulo la pantalla se pinta dos veces
      setTimeout(() => {
        const live = document.getElementById('chapter-title');
        if (live && focusTitleOf === chapter.id) {
          focusTitleOf = null;
          live.focus();
        }
      }, 120);
    }
    return article;
  }

  async function removeChapter(book, chapter) {
    const current = store.getChapter(chapter.id);
    if (!current) return;
    await flush();
    const fresh = store.getChapter(chapter.id);
    if (fresh && fresh.words > 0) {
      const ok = await Z.ui.confirm({
        title: 'Eliminar el capítulo',
        message: 'Se eliminará «' + (fresh.title.trim() || 'Sin título') + '» (' + wordsText(fresh.words) + '). Puedes deshacerlo justo después, pero no más tarde.',
        confirmLabel: 'Eliminar capítulo',
        danger: true,
      });
      if (!ok) return;
    }
    const removed = store.removeChapter(chapter.id);
    if (!removed) return;
    session = null;
    Z.router.go('/libros/' + book.id);
    Z.ui.toast('Capítulo eliminado', { timeout: 9000, action: { label: 'Deshacer', onClick: () => store.restoreChapter(removed) } });
  }

  /* ---------- Un libro: índice y editor ---------- */

  function renderBook(params) {
    const book = store.getBook(params.id);
    if (!book) {
      Z.router.go('/libros', { replace: true });
      return null;
    }
    const list = store.chaptersOf(book.id);
    const chapter = params.chapter ? list.find((c) => c.id === params.chapter) : null;
    if (params.chapter && !chapter) {
      Z.router.go('/libros/' + book.id, { replace: true });
      return null;
    }
    // En pantallas anchas siempre hay un capítulo abierto
    if (!chapter && isDesktop() && list.length) {
      Z.router.go('/libros/' + book.id + '/' + list[0].id, { replace: true });
      return null;
    }
    if (!chapter) flush();

    const editorPane = chapter
      ? chapterEditor(book, chapter, list)
      : h(
          'div',
          { class: 'chapter-editor chapter-editor--empty' },
          Z.components.emptyState(
            list.length ? 'Elige un capítulo' : 'Este libro aún no tiene capítulos',
            list.length ? 'Toca uno del índice para escribir o leerlo.' : 'Añade el primero y empieza a escribir.',
            list.length ? null : h('button', { class: 'btn btn--primary', type: 'button', onclick: () => newChapter(book) }, icon('plus'), 'Capítulo nuevo')
          )
        );

    return h(
      'div',
      { class: 'page page--book' },
      h('div', { class: 'books', 'data-mode': chapter ? 'editor' : 'index', style: { '--c': book.color } }, indexPanel(book, list, chapter && chapter.id), editorPane)
    );
  }

  function render(params) {
    document.title = 'Libros · Zeus';
    if (!params.id) {
      flush();
      return renderList();
    }
    return renderBook(params);
  }

  Z.views = Z.views || {};
  Z.views.books = { nav: 'libros', title: 'Libros', render, flush, bookText, buildPrint, printBook, downloadBook };
})();
