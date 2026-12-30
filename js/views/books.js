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
  const RT = Z.richText;
  const CM = Z.comic;

  const SAVE_DELAY = 700;
  const isDesktop = () => window.matchMedia('(min-width: 861px)').matches;

  const nf = (n) => n.toLocaleString('es');
  const wordsText = (n) => nf(n) + ' ' + plural(n, 'palabra', 'palabras');
  const pagesText = (words) => {
    const p = DB.pagesOf(words);
    return p ? '≈ ' + nf(p) + ' ' + plural(p, 'página', 'páginas') : 'sin texto';
  };
  const bookName = (b) => b.title.trim() || 'Libro sin título';
  const pagesCount = (n) => nf(n) + ' ' + plural(n, 'página', 'páginas');
  const isComicBook = (book) => !!book && CM.isComic(book.kind);
  const statsText = (bookId) => {
    const s = store.bookStats(bookId);
    const chapters = s.chapters + ' ' + plural(s.chapters, 'capítulo', 'capítulos');
    if (s.comic) return chapters + ' · ' + (s.pages ? pagesCount(s.pages) : 'sin páginas');
    return chapters + ' · ' + wordsText(s.words) + ' · ' + pagesText(s.words);
  };

  /* ---------- Guardado del capítulo abierto ---------- */

  let session = null; // { id, text, dirty, timer, saving, paint, editor, sel }
  let focusTitleOf = null; // capítulo recién creado: el foco va a su título
  let warned = false;

  /** Pone al día s.text con lo que hay en la hoja (si la hoja ya no está en pantalla, queda lo último que se tenía). */
  function snap(s) {
    if (s.editor) {
      const t = s.editor.string();
      if (t !== null) s.text = t;
    }
    return s.text;
  }

  function save(s) {
    clearTimeout(s.timer);
    s.timer = null;
    if (!store.getChapter(s.id)) {
      s.dirty = false;
      return Promise.resolve();
    }
    snap(s);
    if (!RT.fits(s.text)) {
      // demasiado formato: no se pierde nada de lo escrito, pero no se puede guardar así
      s.dirty = true;
      if (s.paint) s.paint('big');
      if (!warned) {
        warned = true;
        Z.ui.toast(CM.isDoc(s.text) ? 'Este capítulo tiene demasiado contenido para guardarlo. Pasa páginas a otro capítulo o borra trazos y globos.' : 'El capítulo tiene demasiado formato para guardarlo. Quita colores o tamaños con «Quitar formato» o pasa parte a otro capítulo.', { timeout: 10000 });
        setTimeout(() => (warned = false), 30000);
      }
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
    if (session && session.dirty) {
      snap(session);
      if (typeof session.text === 'string') DB.saveDraft(session.id, session.text);
    }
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
      h('span', { class: 'book-card__spine', 'aria-hidden': 'true' }, icon(s.comic ? 'image' : 'book')),
      h(
        'span',
        { class: 'book-card__body' },
        s.comic ? h('span', { class: 'book-card__kind', 'data-kind': book.kind }, CM.kind(book.kind).name) : null,
        h('span', { class: 'book-card__title' }, bookName(book)),
        book.author ? h('span', { class: 'book-card__author' }, book.author) : null,
        s.comic
          ? h('span', { class: 'book-card__stats' }, s.chapters + ' ' + plural(s.chapters, 'capítulo', 'capítulos') + ' · ' + (s.pages ? pagesCount(s.pages) : 'sin páginas'))
          : h('span', { class: 'book-card__stats' }, s.chapters + ' ' + plural(s.chapters, 'capítulo', 'capítulos') + ' · ' + wordsText(s.words)),
        h('span', { class: 'book-card__stats' }, (s.comic ? '' : pagesText(s.words) + ' · ') + D.stamp(s.last))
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
        h('div', null, h('h1', null, 'Libros'), h('p', { class: 'page-head__lead' }, 'Escribe textos largos por capítulos o dibuja historietas, cómics y manga. Todo se guarda solo en este dispositivo.')),
        h('div', { class: 'page-head__actions' }, h('button', { class: 'btn btn--primary', type: 'button', id: 'book-new', onclick: create }, icon('plus'), 'Nuevo libro'))
      ),
      books.length
        ? h('div', { class: 'book-grid' }, books.map(bookCard))
        : Z.components.emptyState(
            'Aún no tienes libros',
            'Crea uno, ponle título y empieza por el primer capítulo. También puedes hacer una historieta, un cómic o un manga.',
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
      const raw = await store.getChapterText(list[i].id);
      const body = CM.isDoc(raw) ? CM.script(CM.parse(raw), CM.kind(book.kind).rtl) : RT.plainOf(raw);
      parts.push('\n\n' + chapterHeading(list[i], i) + '\n\n' + body.replace(/\s+$/, ''));
    }
    return parts.join('\n') + '\n';
  }

  const fileName = (book) => bookName(book).replace(/[^\p{L}\p{N} _.-]+/gu, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'libro';

  function saveBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /** El libro como datos para el .docx: portada y capítulos con su formato. */
  async function bookModel(bookId) {
    const book = store.getBook(bookId);
    if (!book) return null;
    await flush();
    const list = store.chaptersOf(bookId);
    const chapters = [];
    for (let i = 0; i < list.length; i++) {
      chapters.push({ title: chapterHeading(list[i], i), doc: RT.parse(await store.getChapterText(list[i].id)) });
    }
    return { title: bookName(book), author: book.author, chapters };
  }

  const DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

  /** Todas las páginas de una historieta como imágenes PNG, para el archivo .cbz (el formato de los lectores de cómics). */
  async function downloadComic(bookId) {
    const book = store.getBook(bookId);
    if (!book) return;
    await flush();
    const kind = CM.kind(book.kind);
    const list = store.chaptersOf(bookId);
    const files = [];
    Z.ui.toast('Preparando las páginas…');
    try {
      for (let i = 0; i < list.length; i++) {
        const doc = CM.parse(await store.getChapterText(list[i].id));
        const images = await Z.comicRender.loadImages(doc.pages);
        for (let j = 0; j < doc.pages.length; j++) {
          const blob = await Z.comicRender.toPng(doc.pages[j], { size: kind.page, images }, 1.5);
          files.push({ name: 'c' + String(i + 1).padStart(2, '0') + '_p' + String(j + 1).padStart(3, '0') + '.png', data: new Uint8Array(await blob.arrayBuffer()) });
        }
      }
    } catch (e) {
      console.error(e);
      Z.ui.toast('No se pudieron crear las imágenes de las páginas.');
      return;
    }
    if (!files.length) {
      Z.ui.toast('Esta obra todavía no tiene páginas.');
      return;
    }
    saveBlob(new Blob([Z.docx.zip(files)], { type: 'application/vnd.comicbook+zip' }), fileName(book) + '.cbz');
    Z.ui.toast(files.length + ' ' + plural(files.length, 'página descargada', 'páginas descargadas') + ' en un archivo .cbz');
  }

  /** format: 'txt' (texto sin formato; en una historieta, el guion), 'docx' (Word, solo libros) o 'cbz' (páginas como imágenes). */
  async function downloadBook(bookId, format) {
    const book = store.getBook(bookId);
    if (!book) return;
    if (format === 'cbz') return downloadComic(bookId);
    if (format === 'docx') {
      const model = await bookModel(bookId);
      if (!model) return;
      let bytes;
      try {
        bytes = Z.docx.build(model);
      } catch (e) {
        console.error(e);
        Z.ui.toast('No se pudo crear el archivo de Word. Prueba con el texto o con Imprimir / PDF.');
        return;
      }
      saveBlob(new Blob([bytes], { type: DOCX_TYPE }), fileName(book) + '.docx');
      Z.ui.toast('Libro descargado como documento de Word');
      return;
    }
    const text = await bookText(bookId);
    saveBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), fileName(book) + '.txt');
    Z.ui.toast(isComicBook(book) ? 'Guion descargado como texto' : 'Libro descargado como texto');
  }

  /** Prepara una versión del libro pensada para el papel (portada y un capítulo por página nueva), con el formato del texto. */
  async function buildPrint(bookId) {
    const book = store.getBook(bookId);
    if (!book) return null;
    await flush();
    const list = store.chaptersOf(bookId);
    const sections = [];
    for (let i = 0; i < list.length; i++) {
      const body = h('div', { class: 'print-body' });
      const raw = await store.getChapterText(list[i].id);
      if (CM.isDoc(raw)) {
        // Historieta: una página del libro por cada página dibujada
        const doc = CM.parse(raw);
        const images = await Z.comicRender.loadImages(doc.pages);
        doc.pages.forEach((pg) => body.append(Z.comicRender.buildPage(pg, { size: CM.kind(book.kind).page, images })));
        body.classList.add('print-body--comic');
      } else {
        RT.render(RT.parse(raw), body);
      }
      sections.push(h('section', { class: 'print-chapter' + (CM.isDoc(raw) ? ' print-chapter--comic' : '') }, h('h2', null, chapterHeading(list[i], i)), body));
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

  const rowText = (book, c) => (isComicBook(book) ? (c.pages ? pagesCount(c.pages) : 'vacío') : c.words ? wordsText(c.words) : 'vacío');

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
          h('span', { class: 'chapter-row__words', 'data-row-words': c.id }, rowText(book, c))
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
        isComicBook(book) ? h('p', { class: 'book-head__kind' }, CM.kind(book.kind).name) : null,
        h('h2', { class: 'book-head__title', id: 'book-title' }, bookName(book)),
        book.author ? h('p', { class: 'book-head__author' }, book.author) : null,
        h('p', { class: 'book-head__stats', id: 'book-stats' }, statsText(book.id))
      ),
      h(
        'div',
        { class: 'book-actions' },
        h('button', { class: 'btn btn--primary btn--sm', type: 'button', id: 'book-add-chapter', onclick: () => newChapter(book) }, icon('plus'), 'Capítulo nuevo'),
        h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'book-edit', onclick: () => Z.bookDialog.open({ id: book.id }) }, icon('edit'), 'Editar libro'),
        isComicBook(book) ? h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'book-download-cbz', onclick: () => downloadBook(book.id, 'cbz') }, icon('download'), 'Descargar páginas (.cbz)') : h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'book-download-docx', onclick: () => downloadBook(book.id, 'docx') }, icon('download'), 'Descargar Word (.docx)'),
        h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'book-download', onclick: () => downloadBook(book.id, 'txt') }, icon('download'), isComicBook(book) ? 'Descargar guion (.txt)' : 'Descargar texto (.txt)'),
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
    const bk = store.getBook(bookId);
    if (c && row) row.textContent = rowText(bk, c);
    const stats = document.getElementById('book-stats');
    if (stats) stats.textContent = statsText(bookId);
  }

  /* ---------- Zoom del texto ---------- */

  const TEXT_ZOOMS = [0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2];
  const ZOOM_KEY = 'zeus:text-zoom';
  const BASE_ZOOM = 1.1875; // el mismo valor que --rt-zoom en views.css
  let textZoom = (() => {
    try {
      const v = parseFloat(localStorage.getItem(ZOOM_KEY));
      return TEXT_ZOOMS.includes(v) ? v : 1;
    } catch (e) {
      return 1;
    }
  })();

  /** Botones «A−  100 %  A+» que cambian cómo se ve el texto de la hoja en pantalla. */
  function textZoomControl(surface) {
    const label = h('span', { class: 'text-zoom__val', id: 'text-zoom', role: 'status', 'aria-live': 'polite' });
    const apply = () => {
      surface.style.setProperty('--rt-zoom', String(+(BASE_ZOOM * textZoom).toFixed(4)));
      label.textContent = Math.round(textZoom * 100) + ' %';
      out.disabled = textZoom <= TEXT_ZOOMS[0];
      inn.disabled = textZoom >= TEXT_ZOOMS[TEXT_ZOOMS.length - 1];
    };
    const step = (d) => {
      const k = Math.max(0, Math.min(TEXT_ZOOMS.length - 1, TEXT_ZOOMS.indexOf(textZoom) + d));
      textZoom = TEXT_ZOOMS[k];
      try {
        localStorage.setItem(ZOOM_KEY, String(textZoom));
      } catch (e) {
        /* sin almacenamiento: el zoom vale solo para esta pantalla */
      }
      apply();
    };
    const out = h('button', { class: 'icon-btn icon-btn--sm', type: 'button', id: 'text-zoom-out', title: 'Letra más pequeña en pantalla', 'aria-label': 'Reducir el texto en pantalla', onclick: () => step(-1) }, icon('minus'));
    const inn = h('button', { class: 'icon-btn icon-btn--sm', type: 'button', id: 'text-zoom-in', title: 'Letra más grande en pantalla', 'aria-label': 'Ampliar el texto en pantalla', onclick: () => step(1) }, icon('plus'));
    const node = h('div', { class: 'text-zoom', role: 'group', 'aria-label': 'Zoom del texto', title: 'Solo cambia cómo lo ves aquí: no cambia el tamaño de letra del libro' }, out, label, inn);
    apply();
    return { node, sync: apply };
  }

  /* ---------- Editor de capítulo ---------- */

  function chapterEditor(book, chapter, list) {
    const i = list.findIndex((c) => c.id === chapter.id);
    if (!session || session.id !== chapter.id) {
      flush();
      session = { id: chapter.id, text: null, dirty: false, timer: null, saving: null, paint: null, editor: null, sel: null };
    } else if (session.editor && session.editor.surface.isConnected) {
      // La pantalla se pinta de nuevo con este mismo capítulo abierto: se conserva lo escrito y dónde estaba el cursor
      if (session.dirty) snap(session);
      session.sel = document.activeElement === session.editor.surface ? session.editor.offsets() : null;
      session.editor.destroy();
    }
    const s = session;

    const status = h('span', { class: 'chapter-status', id: 'chapter-status', 'aria-live': 'off' });
    const counts = h('span', { class: 'chapter-counts', id: 'chapter-counts' });
    const paint = (kind) => {
      status.textContent = { saving: 'Guardando…', saved: 'Guardado', dirty: 'Sin guardar…', error: 'No se pudo guardar', big: 'Demasiado formato para guardar' }[kind] || '';
      status.classList.toggle('is-error', kind === 'error' || kind === 'big');
      if (kind === 'saved') refreshIndex(book.id, chapter.id);
    };
    s.paint = paint;
    const comic = isComicBook(book);
    const showCount = (w) => {
      counts.textContent = wordsText(w) + ' · ' + pagesText(w);
    };
    const showComicCount = () => {
      const st = editor.stats();
      counts.textContent = pagesCount(st.pages) + ' · ' + wordsText(st.words);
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

    // Contar palabras recorre todo el texto: se hace un momento después de dejar de escribir
    let countTimer = null;
    const countSoon = () => {
      clearTimeout(countTimer);
      countTimer = setTimeout(() => {
        if (!editor.surface.isConnected) return;
        if (comic) showComicCount();
        else showCount(DB.countWords(editor.plain()));
      }, 250);
    };
    let limitWarned = false;
    const editor = (comic ? Z.comicEditor.create : Z.richEditor.create)({
      kindId: book.kind,
      placeholder: s.text === null ? 'Cargando el capítulo…' : 'Escribe aquí. Se guarda solo.',
      onChange: () => editorInput(),
      onInput: () => editorInput(),
      onLimit: () => {
        if (limitWarned) return;
        limitWarned = true;
        setTimeout(() => (limitWarned = false), 8000);
        Z.ui.toast('Este capítulo llegó al máximo de ' + nf(DB.limits.chars) + ' caracteres. Sigue en un capítulo nuevo.');
      },
    });
    function editorInput() {
      s.dirty = true;
      paint('dirty');
      countSoon();
      clearTimeout(s.timer);
      s.timer = setTimeout(() => save(s), SAVE_DELAY);
    }
    s.editor = editor;

    const ready = (text) => {
      const loaded = editor.load(text); // la hoja de historieta carga sus imágenes y termina un poco después
      if (!comic) editor.surface.setAttribute('data-placeholder', 'Escribe aquí. Se guarda solo.');
      editor.setEditable(true);
      if (comic) Promise.resolve(loaded).then(() => editor.surface.isConnected && showComicCount());
      else showCount(RT.words(text));
      if (s.sel) {
        editor.restoreOffsets(s.sel);
        s.sel = null;
        setTimeout(() => editor.restoreOffsets(null), 600);
      }
    };
    if (s.text !== null) ready(s.text);
    else {
      if (comic) counts.textContent = '';
      else showCount(0);
      store.getChapterText(chapter.id).then((text) => {
        if (s.text === null) s.text = text;
        if (session === s && editor.surface.isConnected) {
          ready(s.text);
          if (!comic && isDesktop() && !RT.plainOf(s.text) && focusTitleOf !== chapter.id) editor.focus();
        }
      });
    }

    // Zoom del texto (solo cómo se ve en pantalla; no cambia el tamaño de letra del libro)
    const zoomBox = comic ? null : textZoomControl(editor.surface);

    const prev = list[i - 1];
    const next = list[i + 1];
    const hop = (c, dir) => h('a', { class: 'btn btn--ghost btn--sm', href: '#/libros/' + book.id + '/' + c.id }, dir < 0 ? icon('chevron-left') : null, dir < 0 ? 'Capítulo anterior' : 'Capítulo siguiente', dir > 0 ? icon('chevron-right') : null);

    const article = h('article', { class: 'chapter-editor', 'aria-label': 'Capítulo ' + (i + 1) });
    // «Ampliar»: el capítulo a toda la pantalla (para escribir o dibujar mejor desde el teléfono)
    const expandBtn = Z.expand.attach(article, (isOn) => {
      if (zoomBox) zoomBox.sync();
    });
    const parts = [
      h(
        'div',
        { class: 'chapter-editor__bar' },
        h('a', { class: 'back-link books__back', href: '#/libros/' + book.id }, icon('chevron-left'), 'Índice'),
        counts,
        status,
        zoomBox ? zoomBox.node : null,
        expandBtn
      ),
      comic ? null : editor.toolbar,
      comic
        ? h('div', { class: 'cm-sheet' }, h('p', { class: 'paper__kicker' }, 'Capítulo ' + (i + 1)), title, editor.node)
        : h('div', { class: 'paper' }, h('p', { class: 'paper__kicker' }, 'Capítulo ' + (i + 1)), title, editor.surface),
      h(
        'div',
        { class: 'chapter-editor__foot' },
        prev ? hop(prev, -1) : null,
        next ? hop(next, 1) : null,
        h('span', { class: 'spacer' }),
        h('button', { class: 'btn btn--danger btn--sm', type: 'button', id: 'chapter-delete', onclick: () => removeChapter(book, chapter) }, icon('trash'), 'Eliminar capítulo')
      ),
    ];
    article.append(...parts.filter(Boolean));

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
    if (fresh && (fresh.words > 0 || fresh.pages > 0)) {
      const ok = await Z.ui.confirm({
        title: 'Eliminar el capítulo',
        message: 'Se eliminará «' + (fresh.title.trim() || 'Sin título') + '» (' + (isComicBook(book) ? pagesCount(fresh.pages) : wordsText(fresh.words)) + '). Puedes deshacerlo justo después, pero no más tarde.',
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
