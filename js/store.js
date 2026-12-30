/* ==========================================================================
   Zeus · datos
   Un único estado en memoria que se guarda en localStorage tras cada cambio.
   Las vistas se suscriben con subscribe() y se vuelven a pintar solas.

   Para poder combinar los datos de dos dispositivos, cada tarea, proyecto,
   nota y categoría lleva `modifiedAt`, y lo que se borra deja una "lápida" en `deleted`.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const D = Z.dates;
  const KEY = Z.config.storageKey;
  const COLORS = Z.config.colors.map((c) => c.hex);

  const PRIORITIES = ['alta', 'media', 'baja'];
  const STATUSES = ['todo', 'doing', 'done'];
  const TYPES = ['tarea', 'evento'];
  const KINDS = ['task', 'project', 'note', 'category', 'book', 'chapter'];
  const PRIORITY_WEIGHT = { alta: 0, media: 1, baja: 2 };
  const TOMBSTONE_TTL = 90 * 86400000; // las lápidas se olvidan a los 90 días
  const MAX_CATEGORY_NAME = 30;

  const listeners = new Set();
  let state = null; // se carga más abajo, cuando ya existen todas las funciones auxiliares
  let saveFailed = false;

  /* ---------- Validación ---------- */

  const isISO = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const isTime = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
  const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const num = (v, fallback) => (typeof v === 'number' && isFinite(v) ? v : fallback);
  const uid = (prefix) => prefix + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

  function normalizeTask(t) {
    const type = TYPES.includes(t.type) ? t.type : 'tarea';
    const date = isISO(t.date) ? t.date : null;
    const createdAt = num(t.createdAt, Date.now());
    const repeat = normalizeRepeat(t.repeat, date);
    return {
      id: typeof t.id === 'string' && t.id ? t.id : uid('t'),
      title: text(t.title, 200).trim() || 'Sin título',
      notes: text(t.notes, 5000),
      type,
      date,
      time: date && isTime(t.time) ? t.time : '',
      projectId: repeat ? null : typeof t.projectId === 'string' && t.projectId ? t.projectId : null,
      priority: PRIORITIES.includes(t.priority) ? t.priority : 'media',
      status: type === 'evento' ? 'todo' : STATUSES.includes(t.status) ? t.status : 'todo',
      repeat,
      createdAt,
      completedAt: num(t.completedAt, null),
      modifiedAt: num(t.modifiedAt, createdAt),
    };
  }

  /**
   * Repetición diaria: cada día es una tarea de verdad (así el calendario, las listas y los avisos no
   * necesitan nada especial). `id` es la serie, `from` el primer día y `until` el último (null = sin fin).
   * Solo una tarea con fecha puede repetirse. Un proyecto no: su progreso contaría cada día.
   */
  function normalizeRepeat(r, date) {
    if (!date || !r || typeof r !== 'object' || typeof r.id !== 'string' || !/^[A-Za-z0-9]{1,16}$/.test(r.id)) return null;
    const from = isISO(r.from) && r.from <= date ? r.from : date;
    const until = isISO(r.until) && r.until >= from ? r.until : null;
    return { id: r.id, from, until };
  }

  function normalizeProject(p) {
    const createdAt = num(p.createdAt, Date.now());
    return {
      id: typeof p.id === 'string' && p.id ? p.id : uid('p'),
      name: text(p.name, 80).trim() || 'Proyecto sin nombre',
      description: text(p.description, 400),
      color: typeof p.color === 'string' && COLORS.includes(p.color.toLowerCase()) ? p.color.toLowerCase() : COLORS[0],
      dueDate: isISO(p.dueDate) ? p.dueDate : null,
      createdAt,
      modifiedAt: num(p.modifiedAt, createdAt),
    };
  }

  /** Solo se aceptan colores de la paleta: el valor acaba en estilos y no debe poder traer otra cosa. */
  const paletteColor = (v) => (typeof v === 'string' && COLORS.includes(v.toLowerCase()) ? v.toLowerCase() : null);

  function normalizeNote(n) {
    const updatedAt = num(n.updatedAt, Date.now());
    // Tipo de nota: texto (lo de siempre) o uno artístico, cuyo contenido valida Z.noteTypes
    const type = Z.noteTypes.has(n.type) ? n.type : 'texto';
    const note = {
      id: typeof n.id === 'string' && n.id ? n.id : uid('n'),
      title: text(n.title, 120),
      type,
      body: text(n.body, 20000),
      pinned: n.pinned === true,
      // Que la categoría exista se comprueba en normalize() y al guardar; aquí solo la forma
      categoryId: typeof n.categoryId === 'string' && n.categoryId ? n.categoryId : null,
      color: paletteColor(n.color), // color propio de la nota; si no tiene, usa el de su categoría
      updatedAt,
      modifiedAt: num(n.modifiedAt, updatedAt),
    };
    if (type !== 'texto') {
      note.data = Z.noteTypes.normalize(type, n.data);
      note.body = text(Z.noteTypes.toText(type, note.data), 20000); // siempre se deriva del contenido
    }
    return note;
  }

  function normalizeCategory(c) {
    return {
      id: typeof c.id === 'string' && c.id ? c.id : uid('c'),
      name: text(c.name, MAX_CATEGORY_NAME).trim() || 'Categoría',
      color: paletteColor(c.color) || COLORS[0],
      modifiedAt: num(c.modifiedAt, 0),
    };
  }

  const BL = () => Z.booksDb.limits;

  function normalizeBook(b) {
    const createdAt = num(b.createdAt, Date.now());
    return {
      id: typeof b.id === 'string' && b.id ? b.id : uid('b'),
      title: text(b.title, 120),
      author: text(b.author, 80),
      kind: Z.comic.kindIds.includes(b.kind) ? b.kind : 'libro', // libro de texto o historieta, cómic, manga…
      color: paletteColor(b.color) || COLORS[0],
      createdAt,
      modifiedAt: num(b.modifiedAt, createdAt),
    };
  }

  /** La ficha de un capítulo (el texto está aparte, en IndexedDB). `textAt` dice cuándo se cambió el texto por última vez. */
  function normalizeChapter(c) {
    const createdAt = num(c.createdAt, Date.now());
    return {
      id: typeof c.id === 'string' && c.id ? c.id : uid('k'),
      bookId: typeof c.bookId === 'string' ? c.bookId : '',
      title: text(c.title, 120),
      order: num(c.order, 0),
      words: Math.max(0, Math.min(BL().chars, Math.round(num(c.words, 0)))),
      pages: Math.max(0, Math.min(Z.comic.LIMITS.pages, Math.round(num(c.pages, 0)))), // solo historietas
      textAt: num(c.textAt, 0),
      createdAt,
      modifiedAt: num(c.modifiedAt, createdAt),
    };
  }

  /** Las de fábrica llevan modifiedAt 0: cualquier cambio o borrado real las supera al combinar datos. */
  const defaultCategories = () => Z.config.defaultCategories.map((c) => normalizeCategory(Object.assign({}, c, { modifiedAt: 0 })));

  /** Limpia datos de cualquier origen (almacenamiento, archivo o dispositivo vinculado). */
  function normalize(raw) {
    const data = raw && typeof raw === 'object' ? raw : {};
    const unique = (list, fn) => {
      const seen = new Set();
      return (Array.isArray(list) ? list : [])
        .filter((x) => x && typeof x === 'object')
        .map(fn)
        .filter((x) => !seen.has(x.id) && seen.add(x.id));
    };
    const projects = unique(data.projects, normalizeProject);
    const ids = new Set(projects.map((p) => p.id));
    const tasks = unique(data.tasks, normalizeTask).map((t) => (t.projectId && !ids.has(t.projectId) ? Object.assign(t, { projectId: null }) : t));
    // Los datos de antes de las categorías (o una copia vieja) no traen la lista: empiezan con las de fábrica.
    // Una lista vacía sí cuenta: la persona las borró y no deben volver.
    const categories = Array.isArray(data.categories) ? unique(data.categories, normalizeCategory) : defaultCategories();
    const categoryIds = new Set(categories.map((c) => c.id));
    const notes = unique(data.notes, normalizeNote).map((n) => (n.categoryId && !categoryIds.has(n.categoryId) ? Object.assign(n, { categoryId: null }) : n));
    // Libros y capítulos: un capítulo sin libro no tiene dónde estar, y cada libro tiene un máximo
    const books = unique(data.books, normalizeBook).slice(0, BL().books);
    const bookIds = new Set(books.map((b) => b.id));
    const perBook = new Map();
    const chapters = unique(data.chapters, normalizeChapter).filter((c) => {
      if (!bookIds.has(c.bookId)) return false;
      const n = (perBook.get(c.bookId) || 0) + 1;
      perBook.set(c.bookId, n);
      return n <= BL().chapters;
    });
    const seenTomb = new Set();
    const deleted = (Array.isArray(data.deleted) ? data.deleted : [])
      .filter((d) => d && typeof d.id === 'string' && KINDS.includes(d.kind) && typeof d.at === 'number' && isFinite(d.at))
      .map((d) => ({ id: d.id, kind: d.kind, at: d.at }))
      .filter((d) => !seenTomb.has(d.id) && seenTomb.add(d.id));
    const profile = data.profile && typeof data.profile === 'object' ? data.profile : {};
    return {
      version: 4,
      profile: { name: text(profile.name, 40).trim(), welcomed: profile.welcomed === true },
      projects,
      tasks,
      notes,
      categories,
      books,
      chapters,
      deleted,
    };
  }

  /* ---------- Carga, guardado y datos de ejemplo ---------- */

  const emptyState = () => normalize({ profile: { name: '', welcomed: false } });

  function load() {
    let raw = null;
    try {
      raw = localStorage.getItem(KEY);
    } catch (e) {
      return emptyState();
    }
    if (!raw) return emptyState();
    try {
      return normalize(JSON.parse(raw));
    } catch (e) {
      // Datos dañados: se conservan aparte antes de empezar de nuevo
      try {
        localStorage.setItem(KEY + ':dañado', raw);
      } catch (err) {
        /* nada más que hacer */
      }
      return emptyState();
    }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      saveFailed = false;
    } catch (e) {
      if (!saveFailed && Z.ui) {
        Z.ui.toast('No se pudo guardar en este dispositivo. Descarga una copia desde Ajustes para no perder tus datos.', { timeout: 8000 });
      }
      saveFailed = true;
    }
  }

  /** Texto de ejemplo con formato: así se ve de entrada lo que se puede hacer en un capítulo. */
  function richSample() {
    const r = (t, o) => Object.assign({ t, b: false, i: false, u: false, c: null, s: null, f: null }, o || {});
    return Z.richText.serialize({
      p: [
        { r: [r('Cómo empezar', { b: true, s: 20, f: 'display' })] },
        { r: [r('Este es un libro de ejemplo. Cada capítulo es una hoja en la que puedes escribir todo lo que quieras: el texto se guarda solo.')] },
        { r: [r('Con la barra de arriba puedes poner '), r('negritas', { b: true }), r(', '), r('cursivas', { i: true }), r(' y '), r('subrayado', { u: true }), r(', cambiar el '), r('color', { c: '#c2410c' }), r(', el '), r('tamaño', { s: 16 }), r(' y el '), r('estilo de letra', { f: 'hand' }), r('.')] },
        { r: [r('A la izquierda ves el índice. Con las flechas de cada capítulo cambias su orden, y con «Capítulo nuevo» añades otro.')] },
        { r: [r('Cuando termines, descarga el libro (texto o Word) o imprímelo para guardarlo en PDF.')] },
      ],
    });
  }

  /** Contenido de ejemplo, con fechas relativas a hoy. Los ids llevan "ej_" para no repetirse. */
  function sampleData() {
    const now = Date.now();
    const day = (n) => D.toISO(D.addDays(D.today(), n));
    const p = (id, name, description, color, dueDate) => ({ id: 'ej_p_' + id, name, description, color, dueDate: dueDate || null, createdAt: now, modifiedAt: now });
    const t = (id, title, o) =>
      Object.assign({ id: 'ej_t_' + id, title, notes: '', type: 'tarea', date: null, time: '', projectId: null, priority: 'media', status: 'todo', createdAt: now, completedAt: null, modifiedAt: now }, o);
    const pid = (k) => 'ej_p_' + k;
    return {
      projects: [
        p('web', 'Mi sitio personal', 'Publicar el portafolio antes de fin de año.', COLORS[0], day(9)),
        p('casa', 'Casa', 'Pendientes del hogar y compras.', COLORS[1]),
        p('estudio', 'Estudio', 'Curso de inglés y lecturas del mes.', COLORS[3], day(21)),
      ],
      tasks: [
        t('1', 'Elegir las tipografías del portafolio', { projectId: pid('web'), date: day(0), status: 'done', completedAt: now }),
        t('2', 'Escribir la sección «Sobre mí»', { projectId: pid('web'), date: day(0), priority: 'alta', status: 'doing' }),
        t('3', 'Subir las fotos de los proyectos', { projectId: pid('web'), date: day(2) }),
        t('4', 'Revisar el sitio en el celular', { projectId: pid('web'), date: day(4), priority: 'baja' }),
        t('5', 'Revisión del portafolio con Laura', { projectId: pid('web'), type: 'evento', date: day(1), time: '10:00' }),
        t('6', 'Pagar la factura de internet', { projectId: pid('casa'), date: day(-2), priority: 'alta' }),
        t('7', 'Comprar los regalos de Navidad', { projectId: pid('casa'), date: day(3), priority: 'alta' }),
        t('8', 'Llamar al técnico de la lavadora', { projectId: pid('casa'), date: day(0), time: '17:00' }),
        t('9', 'Lección 12 de inglés', { projectId: pid('estudio'), date: day(1) }),
        t('10', 'Leer el capítulo 4', { projectId: pid('estudio'), date: day(5), priority: 'baja' }),
        t('11', 'Clase de inglés', { projectId: pid('estudio'), type: 'evento', date: day(2), time: '19:00' }),
        t('12', 'Ordenar el escritorio', { priority: 'baja' }),
        t('13', 'Planear la semana', { date: day(0), time: '08:30', status: 'done', completedAt: now }),
        t('14', 'Hacer copia de seguridad de las fotos', { date: day(7) }),
      ],
      notes: [
        { id: 'ej_n_1', title: 'Ideas para el portafolio', body: '- Una página de contacto simple\n- Un caso de estudio por proyecto\n- Probar el modo oscuro', pinned: true, categoryId: 'cat_ideas', updatedAt: now, modifiedAt: now },
        { id: 'ej_n_3', title: 'Mapa: mi sitio personal', type: 'mapa', categoryId: 'cat_ideas', updatedAt: now - 7200000, modifiedAt: now - 7200000, data: { nodes: [
          { id: 'a', text: 'Mi sitio personal', x: 600, y: 400, color: '#2f55d4' },
          { id: 'b', text: 'Portafolio', x: 300, y: 230, color: null },
          { id: 'c', text: 'Blog', x: 900, y: 230, color: null },
          { id: 'd', text: 'Contacto', x: 300, y: 580, color: null },
          { id: 'e', text: 'Modo oscuro', x: 900, y: 580, color: null },
        ], links: [{ from: 'a', to: 'b' }, { from: 'a', to: 'c' }, { from: 'a', to: 'd' }, { from: 'a', to: 'e' }] } },
        { id: 'ej_n_4', title: 'Inglés: vocabulario', type: 'tarjetas', categoryId: 'cat_estudio', updatedAt: now - 10800000, modifiedAt: now - 10800000, data: { cards: [
          { id: 'c1', front: 'Deadline', back: 'Fecha límite', box: 1, due: null },
          { id: 'c2', front: 'Schedule', back: 'Horario, programar', box: 1, due: null },
          { id: 'c3', front: 'Reminder', back: 'Recordatorio', box: 1, due: null },
          { id: 'c4', front: 'To postpone', back: 'Aplazar', box: 1, due: null },
        ] } },
        { id: 'ej_n_2', title: 'Compras de la semana', body: 'Fruta\nPan\nCafé\nPapel de cocina', pinned: false, categoryId: 'cat_casa', updatedAt: now - 3600000, modifiedAt: now - 3600000 },
      ],
      books: [{ id: 'ej_b_1', title: 'Mi primer libro', author: '', color: COLORS[2], createdAt: now, modifiedAt: now }],
      chapters: [
        { id: 'ej_k_1', bookId: 'ej_b_1', title: 'Cómo empezar', order: 1000, createdAt: now, modifiedAt: now - 5400000 },
        { id: 'ej_k_2', bookId: 'ej_b_1', title: 'Un capítulo más', order: 2000, createdAt: now, modifiedAt: now - 5400000 },
      ],
      chapterTexts: {
        ej_k_1: richSample(),
        ej_k_2: 'Aquí puedes seguir con la historia. Zeus cuenta las palabras y calcula cuántas páginas de libro serían.\n\nBorra este libro cuando quieras desde la lista de libros.',
      },
    };
  }

  state = load();

  /* ---------- Cambios ---------- */

  function emit() {
    listeners.forEach((fn) => {
      try {
        fn(state);
      } catch (e) {
        console.error(e);
      }
    });
  }

  function commit(opts) {
    save();
    if (!(opts && opts.silent)) emit();
  }

  const projectOrNull = (id) => (id && state.projects.some((p) => p.id === id) ? id : null);
  const categoryOrNull = (id) => (id && state.categories.some((c) => c.id === id) ? id : null);

  function addTombstone(id, kind) {
    state.deleted = state.deleted.filter((d) => d.id !== id);
    state.deleted.push({ id, kind, at: Date.now() });
  }

  const clearTombstone = (id) => {
    state.deleted = state.deleted.filter((d) => d.id !== id);
  };

  /* Tareas y eventos */

  function addTask(data) {
    const now = Date.now();
    const wants = data && data.repeat && typeof data.repeat === 'object' ? data.repeat : null;
    const task = normalizeTask(Object.assign({}, data, { id: undefined, repeat: null, createdAt: now, completedAt: null, modifiedAt: now }));
    task.projectId = projectOrNull(task.projectId);
    if (task.status === 'done') task.completedAt = now;
    if (wants && task.date) startSeries(task, wants.until);
    state.tasks.push(task);
    if (task.repeat) fillSeries();
    commit();
    return task;
  }

  function updateTask(id, patch, opts) {
    const i = state.tasks.findIndex((t) => t.id === id);
    if (i < 0) return null;
    const prev = state.tasks[i];
    // Una tarea suelta puede pasar a repetirse; una que ya se repite cambia su serie con setSeriesEnd / updateSeries
    const wants = patch && patch.repeat && typeof patch.repeat === 'object' && !prev.repeat ? patch.repeat : null;
    const detach = patch && 'repeat' in patch && patch.repeat === null;
    const next = normalizeTask(Object.assign({}, prev, patch, { id: prev.id, createdAt: prev.createdAt, repeat: detach ? null : prev.repeat }));
    next.projectId = projectOrNull(next.projectId);
    next.modifiedAt = Date.now();
    if (prev.status !== 'done' && next.status === 'done') next.completedAt = next.modifiedAt;
    if (prev.status === 'done' && next.status !== 'done') next.completedAt = null;
    if (wants && next.date) startSeries(next, wants.until, true);
    state.tasks[i] = next;
    if (next.repeat) fillSeries();
    commit(opts);
    return next;
  }

  function toggleDone(id) {
    const t = getTask(id);
    if (!t) return;
    const done = t.status !== 'done';
    if (t.repeat) {
      if (done) {
        // se sigue viendo marcada un momento y luego sale de las listas
        lingering.set(id, Date.now() + LINGER_MS);
        setTimeout(() => {
          lingering.delete(id);
          emit();
        }, LINGER_MS + 40);
      } else lingering.delete(id);
    }
    updateTask(id, { status: done ? 'done' : 'todo' });
  }

  function removeTask(id) {
    const i = state.tasks.findIndex((t) => t.id === id);
    if (i < 0) return null;
    const removed = state.tasks.splice(i, 1)[0];
    addTombstone(id, 'task');
    commit();
    return removed;
  }

  function restoreTask(task) {
    if (task && !getTask(task.id)) {
      clearTombstone(task.id);
      state.tasks.push(Object.assign(normalizeTask(task), { modifiedAt: Date.now() }));
      commit();
    }
  }

  const getTask = (id) => state.tasks.find((t) => t.id === id) || null;

  /* Tareas que se repiten cada día
     Cada día es una tarea de verdad con id fijo (o<serie>_<fecha>): dos dispositivos que crean el mismo
     día obtienen la misma tarea, y al vincularlos no se duplica nada. Solo se mantienen creados los próximos
     HORIZON días (más unos pocos hacia atrás si Zeus estuvo cerrado); el resto se crea al avanzar el tiempo.
     Lo creado automáticamente lleva modifiedAt 0: cualquier cambio real, de cualquier dispositivo, lo supera. */

  const HORIZON = 60;
  const BACKFILL = 30;
  const MAX_CREATED = 3000;
  const occurrenceId = (sid, iso) => 'o' + sid + '_' + iso.replace(/-/g, '');
  const newSeriesId = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

  function startSeries(task, until, keepId) {
    const sid = newSeriesId();
    task.repeat = normalizeRepeat({ id: sid, from: task.date, until: isISO(until) ? until : null }, task.date);
    task.projectId = null;
    if (!keepId) task.id = occurrenceId(sid, task.date);
  }

  /** Crea los días que falten de cada serie. Devuelve cuántos creó; quien llama guarda. */
  function fillSeries() {
    const todayDate = D.today();
    const lo = D.toISO(D.addDays(todayDate, -BACKFILL));
    const hi = D.toISO(D.addDays(todayDate, HORIZON));
    const series = new Map();
    state.tasks.forEach((t) => {
      if (!t.repeat) return;
      let s = series.get(t.repeat.id);
      if (!s) series.set(t.repeat.id, (s = { last: t, ids: new Set(), dates: new Set() }));
      s.ids.add(t.id);
      s.dates.add(t.date);
      if (t.date > s.last.date) s.last = t;
    });
    if (!series.size) return 0;
    const tomb = new Set(state.deleted.map((d) => d.id));
    const now = Date.now();
    let added = 0;
    series.forEach((s, sid) => {
      const r = s.last.repeat;
      const first = r.from > lo ? r.from : lo;
      const last = r.until && r.until < hi ? r.until : hi;
      for (let d = D.parse(first), iso = first; iso <= last && added < MAX_CREATED; d = D.addDays(d, 1), iso = D.toISO(d)) {
        const id = occurrenceId(sid, iso);
        if (s.ids.has(id) || s.dates.has(iso) || tomb.has(id)) continue;
        state.tasks.push(
          normalizeTask(Object.assign({}, s.last, { id, date: iso, status: 'todo', completedAt: null, createdAt: now, modifiedAt: 0, repeat: { id: sid, from: r.from, until: r.until } }))
        );
        added++;
      }
    });
    return added;
  }

  function ensureSeries() {
    if (fillSeries()) commit();
  }

  const seriesOf = (sid) => state.tasks.filter((t) => t.repeat && t.repeat.id === sid);
  const isoMinus1 = (iso) => D.toISO(D.addDays(D.parse(iso), -1));
  const stamp = (x) => ({ id: x.id, repeat: x.repeat, modifiedAt: x.modifiedAt });

  /**
   * Cambia título, notas, hora, prioridad o tipo de una tarea; con scope 'following' también de las
   * siguientes de su serie. La fecha y el estado solo cambian en la tarea elegida.
   */
  function updateSeries(id, patch, scope) {
    const t = getTask(id);
    if (!t) return null;
    if (t.repeat && scope === 'following') {
      const own = {};
      ['title', 'notes', 'time', 'priority', 'type'].forEach((k) => {
        if (k in patch) own[k] = patch[k];
      });
      const now = Date.now();
      state.tasks.forEach((x, i) => {
        if (x.id === id || !x.repeat || x.repeat.id !== t.repeat.id || x.date < t.date) return;
        state.tasks[i] = Object.assign(normalizeTask(Object.assign({}, x, own, { id: x.id, createdAt: x.createdAt })), { modifiedAt: now });
      });
    }
    return updateTask(id, patch);
  }

  /**
   * Quita una tarea que se repite: 'one' solo esa, 'following' esa y las siguientes (la serie termina el día
   * anterior) o 'all' toda la serie. Devuelve lo necesario para deshacer con restoreOccurrences.
   */
  function removeOccurrences(id, scope) {
    const t = getTask(id);
    if (!t) return null;
    if (!t.repeat || scope === 'one') {
      const removed = removeTask(id);
      return removed ? { removed: [removed], reset: [] } : null;
    }
    const all = seriesOf(t.repeat.id);
    const doomed = new Set((scope === 'all' ? all : all.filter((x) => x.date >= t.date)).map((x) => x.id));
    const kept = all.filter((x) => !doomed.has(x.id));
    const removed = all.filter((x) => doomed.has(x.id));
    const reset = kept.map(stamp);
    const now = Date.now();
    const until = isoMinus1(t.date);
    state.tasks = state.tasks.filter((x) => !doomed.has(x.id));
    removed.forEach((x) => addTombstone(x.id, 'task'));
    kept.forEach((x) => {
      x.repeat = { id: x.repeat.id, from: x.repeat.from, until: x.repeat.until && x.repeat.until < until ? x.repeat.until : until };
      x.modifiedAt = now;
    });
    commit();
    return { removed, reset };
  }

  /** Deshace removeOccurrences o setSeriesEnd. */
  function restoreOccurrences(token) {
    if (!token) return;
    const now = Date.now();
    token.removed.forEach((x) => {
      if (getTask(x.id)) return;
      clearTombstone(x.id);
      state.tasks.push(Object.assign(normalizeTask(x), { modifiedAt: now }));
    });
    token.reset.forEach((r) => {
      const t = getTask(r.id);
      if (t) {
        t.repeat = r.repeat;
        t.modifiedAt = now;
      }
    });
    commit();
  }

  /** Cambia el último día de toda la serie (null = sin fin). Devuelve lo necesario para deshacer. */
  function setSeriesEnd(id, until) {
    const t = getTask(id);
    if (!t || !t.repeat) return null;
    const sid = t.repeat.id;
    const cutoff = isISO(until) && until >= t.repeat.from ? until : null;
    const current = t.repeat.until;
    if (cutoff === current) return { removed: [], reset: [] };
    const all = seriesOf(sid);
    const reset = all.map(stamp);
    const now = Date.now();
    const removed = cutoff ? all.filter((x) => x.date > cutoff) : [];
    if (removed.length) {
      const gone = new Set(removed.map((x) => x.id));
      state.tasks = state.tasks.filter((x) => !gone.has(x.id));
      removed.forEach((x) => addTombstone(x.id, 'task'));
    } else {
      // Si se alarga, los días que vuelven a entrar no deben seguir marcados como borrados
      const from = current || t.date;
      const to = cutoff && cutoff < D.toISO(D.addDays(D.today(), HORIZON)) ? cutoff : D.toISO(D.addDays(D.today(), HORIZON));
      for (let d = D.addDays(D.parse(from), 1), iso = D.toISO(d); iso <= to; d = D.addDays(d, 1), iso = D.toISO(d)) clearTombstone(occurrenceId(sid, iso));
    }
    seriesOf(sid).forEach((x) => {
      x.repeat = { id: sid, from: x.repeat.from, until: cutoff };
      x.modifiedAt = now;
    });
    fillSeries();
    commit();
    return { removed, reset };
  }

  /**
   * Lo que enseñan las listas (Tareas, Inicio, búsqueda, asistente): de cada serie, SOLO la de hoy; si hoy no
   * hay (la serie empieza más adelante, o ese día se borró), la próxima. La de mañana no se adelanta: una tarea
   * diaria que ya hiciste hoy vuelve a aparecer mañana, no antes. Los demás días solo se ven en el calendario.
   */
  function visibleTasks() {
    const today = D.todayISO();
    const pick = new Map();
    state.tasks.forEach((t) => {
      if (!t.repeat || t.date < today) return;
      const c = pick.get(t.repeat.id);
      if (!c || t.date < c.date) pick.set(t.repeat.id, t);
    });
    return state.tasks.filter((t) => !t.repeat || pick.get(t.repeat.id) === t);
  }

  /*
   * Una tarea diaria ya hecha «descansa»: sale de las listas (queda en «Hechas» y en el calendario) hasta que
   * llegue su próximo día. Justo al marcarla se sigue viendo marcada un momento, para que se note que se hizo.
   */
  const LINGER_MS = 1600;
  const lingering = new Map(); // id → hasta cuándo se sigue enseñando

  const isLingering = (t) => !!t.repeat && t.status === 'done' && (lingering.get(t.id) || 0) > Date.now();
  const isResting = (t) => !!t.repeat && t.status === 'done' && !isLingering(t);

  /** La siguiente ocurrencia de la serie después de hoy (o null si ya no hay más). */
  function nextOccurrence(t) {
    const today = D.todayISO();
    let best = null;
    state.tasks.forEach((x) => {
      if (x.repeat && t.repeat && x.repeat.id === t.repeat.id && x.date > today && (!best || x.date < best.date)) best = x;
    });
    return best;
  }

  /* Proyectos */

  function addProject(data) {
    const now = Date.now();
    const project = normalizeProject(Object.assign({}, data, { id: undefined, createdAt: now, modifiedAt: now }));
    state.projects.push(project);
    commit();
    return project;
  }

  function updateProject(id, patch) {
    const i = state.projects.findIndex((p) => p.id === id);
    if (i < 0) return null;
    state.projects[i] = Object.assign(normalizeProject(Object.assign({}, state.projects[i], patch, { id })), { modifiedAt: Date.now() });
    commit();
    return state.projects[i];
  }

  /** Quita el proyecto y deja sus tareas sin proyecto. Devuelve lo necesario para deshacer. */
  function removeProject(id) {
    const i = state.projects.findIndex((p) => p.id === id);
    if (i < 0) return null;
    const project = state.projects.splice(i, 1)[0];
    const now = Date.now();
    const affected = [];
    state.tasks.forEach((t) => {
      if (t.projectId === id) {
        t.projectId = null;
        t.modifiedAt = now;
        affected.push(t.id);
      }
    });
    addTombstone(id, 'project');
    commit();
    return { project, affected };
  }

  function restoreProject(snapshot) {
    if (!snapshot || getProject(snapshot.project.id)) return;
    const now = Date.now();
    clearTombstone(snapshot.project.id);
    state.projects.push(Object.assign(normalizeProject(snapshot.project), { modifiedAt: now }));
    snapshot.affected.forEach((tid) => {
      const t = getTask(tid);
      if (t) {
        t.projectId = snapshot.project.id;
        t.modifiedAt = now;
      }
    });
    commit();
  }

  const getProject = (id) => state.projects.find((p) => p.id === id) || null;

  function projectStats(id) {
    const own = state.tasks.filter((t) => t.type === 'tarea' && t.projectId === id);
    return {
      total: own.length,
      done: own.filter((t) => t.status === 'done').length,
      doing: own.filter((t) => t.status === 'doing').length,
    };
  }

  /** Un proyecto está completo cuando tiene tareas y todas están hechas. */
  function projectComplete(id) {
    const s = projectStats(id);
    return s.total > 0 && s.done === s.total;
  }

  /* Notas */

  function addNote(data) {
    const now = Date.now();
    const note = normalizeNote(Object.assign({ title: '', body: '' }, data, { id: undefined, updatedAt: now, modifiedAt: now }));
    note.categoryId = categoryOrNull(note.categoryId);
    state.notes.push(note);
    commit();
    return note;
  }

  function updateNote(id, patch, opts) {
    const i = state.notes.findIndex((n) => n.id === id);
    if (i < 0) return null;
    const now = Date.now();
    const touchesContent = 'title' in patch || 'body' in patch || 'data' in patch;
    const next = normalizeNote(Object.assign({}, state.notes[i], patch, { id, updatedAt: touchesContent ? now : state.notes[i].updatedAt, modifiedAt: now }));
    next.categoryId = categoryOrNull(next.categoryId);
    state.notes[i] = next;
    commit(opts);
    return state.notes[i];
  }

  function removeNote(id) {
    const i = state.notes.findIndex((n) => n.id === id);
    if (i < 0) return null;
    const removed = state.notes.splice(i, 1)[0];
    addTombstone(id, 'note');
    commit();
    return removed;
  }

  function restoreNote(note) {
    if (note && !getNote(note.id)) {
      clearTombstone(note.id);
      const restored = Object.assign(normalizeNote(note), { modifiedAt: Date.now() });
      restored.categoryId = categoryOrNull(restored.categoryId);
      state.notes.push(restored);
      commit();
    }
  }

  const getNote = (id) => state.notes.find((n) => n.id === id) || null;

  const sortedNotes = () => state.notes.slice().sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);

  /* Categorías de notas */

  const getCategory = (id) => state.categories.find((c) => c.id === id) || null;

  /** Color con el que se pinta una nota: el suyo, si lo eligió, o el de su categoría. */
  function noteColor(note) {
    if (!note) return null;
    if (note.color) return note.color;
    const c = note.categoryId ? getCategory(note.categoryId) : null;
    return c ? c.color : null;
  }

  function addCategory(data) {
    const category = normalizeCategory(Object.assign({}, data, { id: undefined, modifiedAt: Date.now() }));
    state.categories.push(category);
    commit();
    return category;
  }

  function updateCategory(id, patch) {
    const i = state.categories.findIndex((c) => c.id === id);
    if (i < 0) return null;
    state.categories[i] = normalizeCategory(Object.assign({}, state.categories[i], patch, { id, modifiedAt: Date.now() }));
    commit();
    return state.categories[i];
  }

  /** Quita la categoría y deja sus notas sin categoría (conservan su color propio). Devuelve lo necesario para deshacer. */
  function removeCategory(id) {
    const i = state.categories.findIndex((c) => c.id === id);
    if (i < 0) return null;
    const category = state.categories.splice(i, 1)[0];
    const now = Date.now();
    const affected = [];
    state.notes.forEach((n) => {
      if (n.categoryId === id) {
        n.categoryId = null;
        n.modifiedAt = now;
        affected.push(n.id);
      }
    });
    addTombstone(id, 'category');
    commit();
    return { category, affected };
  }

  function restoreCategory(snapshot) {
    if (!snapshot || getCategory(snapshot.category.id)) return;
    const now = Date.now();
    clearTombstone(snapshot.category.id);
    state.categories.push(Object.assign(normalizeCategory(snapshot.category), { modifiedAt: now }));
    snapshot.affected.forEach((nid) => {
      const n = getNote(nid);
      if (n) {
        n.categoryId = snapshot.category.id;
        n.modifiedAt = now;
      }
    });
    commit();
  }

  /* ---------- Libros y capítulos ----------
     Las fichas están en el estado; el texto de cada capítulo, en IndexedDB (books-db.js).
     Al borrar se quita la ficha y se deja una lápida, pero el texto se conserva hasta el
     siguiente arranque: así «Deshacer» recupera el capítulo con todo su texto. */

  const getBook = (id) => state.books.find((b) => b.id === id) || null;
  const getChapter = (id) => state.chapters.find((c) => c.id === id) || null;
  const chaptersOf = (bookId) => state.chapters.filter((c) => c.bookId === bookId).sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);

  /** Palabras y último cambio de un libro, para las tarjetas de la lista. */
  function bookStats(bookId) {
    const list = chaptersOf(bookId);
    const words = list.reduce((n, c) => n + c.words, 0);
    const last = list.reduce((m, c) => Math.max(m, c.modifiedAt), (getBook(bookId) || { modifiedAt: 0 }).modifiedAt);
    const book = getBook(bookId);
    // En una historieta las «páginas» son las dibujadas; en un libro, una estimación según las palabras
    const comic = !!book && Z.comic.isComic(book.kind);
    return { chapters: list.length, words, pages: comic ? list.reduce((n, c) => n + c.pages, 0) : Z.booksDb.pagesOf(words), last, comic };
  }

  const sortedBooks = () => state.books.slice().sort((a, b) => bookStats(b.id).last - bookStats(a.id).last);

  /** Crea un libro con su primer capítulo, listo para escribir. Devuelve null si ya hay el máximo de libros. */
  function addBook(data) {
    if (state.books.length >= BL().books) return null;
    const now = Date.now();
    const book = normalizeBook(Object.assign({}, data, { id: undefined, createdAt: now, modifiedAt: now }));
    state.books.push(book);
    state.chapters.push(normalizeChapter({ bookId: book.id, title: '', order: 1000, createdAt: now, modifiedAt: now }));
    commit();
    return book;
  }

  function updateBook(id, patch, opts) {
    const i = state.books.findIndex((b) => b.id === id);
    if (i < 0) return null;
    const prev = state.books[i];
    state.books[i] = normalizeBook(Object.assign({}, prev, patch, { id, createdAt: prev.createdAt, modifiedAt: Date.now() }));
    commit(opts);
    return state.books[i];
  }

  /** Quita el libro y sus capítulos. Devuelve lo necesario para deshacer. */
  function removeBook(id) {
    const i = state.books.findIndex((b) => b.id === id);
    if (i < 0) return null;
    const book = state.books.splice(i, 1)[0];
    const chapters = chaptersOf(id);
    state.chapters = state.chapters.filter((c) => c.bookId !== id);
    addTombstone(id, 'book');
    chapters.forEach((c) => addTombstone(c.id, 'chapter'));
    commit();
    return { book, chapters };
  }

  function restoreBook(snap) {
    if (!snap || !snap.book || getBook(snap.book.id) || state.books.length >= BL().books) return;
    const now = Date.now();
    clearTombstone(snap.book.id);
    state.books.push(Object.assign(normalizeBook(snap.book), { modifiedAt: now }));
    snap.chapters.forEach((c) => {
      if (getChapter(c.id)) return;
      clearTombstone(c.id);
      state.chapters.push(Object.assign(normalizeChapter(c), { modifiedAt: now }));
    });
    commit();
  }

  /** Añade un capítulo al final del libro. Devuelve null si ya hay el máximo. */
  function addChapter(bookId, data) {
    if (!getBook(bookId)) return null;
    const list = chaptersOf(bookId);
    if (list.length >= BL().chapters) return null;
    const now = Date.now();
    const order = list.length ? list[list.length - 1].order + 1000 : 1000;
    const chapter = normalizeChapter(Object.assign({}, data, { id: undefined, bookId, order, words: 0, textAt: 0, createdAt: now, modifiedAt: now }));
    state.chapters.push(chapter);
    commit();
    return chapter;
  }

  /** Cambia el título (o el orden) de un capítulo. El texto se guarda con saveChapterText. */
  function updateChapter(id, patch, opts) {
    const i = state.chapters.findIndex((c) => c.id === id);
    if (i < 0) return null;
    const prev = state.chapters[i];
    const allowed = {};
    if ('title' in patch) allowed.title = patch.title;
    if ('order' in patch) allowed.order = patch.order;
    state.chapters[i] = normalizeChapter(Object.assign({}, prev, allowed, { id, bookId: prev.bookId, words: prev.words, pages: prev.pages, textAt: prev.textAt, createdAt: prev.createdAt, modifiedAt: Date.now() }));
    commit(opts);
    return state.chapters[i];
  }

  /** Sube (-1) o baja (+1) un capítulo intercambiando su sitio con el vecino. */
  function moveChapter(id, dir) {
    const c = getChapter(id);
    if (!c) return false;
    const list = chaptersOf(c.bookId);
    const i = list.findIndex((x) => x.id === id);
    const j = i + (dir < 0 ? -1 : 1);
    if (j < 0 || j >= list.length) return false;
    const a = list[i];
    const b = list[j];
    // Si por algún motivo tienen el mismo número de orden, se renumera todo el libro
    if (a.order === b.order) list.forEach((x, k) => (x.order = (k + 1) * 1000));
    const now = Date.now();
    const oa = a.order;
    a.order = b.order;
    b.order = oa;
    a.modifiedAt = b.modifiedAt = now;
    commit();
    return true;
  }

  function removeChapter(id) {
    const i = state.chapters.findIndex((c) => c.id === id);
    if (i < 0) return null;
    const chapter = state.chapters.splice(i, 1)[0];
    addTombstone(id, 'chapter');
    commit();
    return chapter;
  }

  function restoreChapter(chapter) {
    if (!chapter || getChapter(chapter.id) || !getBook(chapter.bookId)) return;
    clearTombstone(chapter.id);
    state.chapters.push(Object.assign(normalizeChapter(chapter), { modifiedAt: Date.now() }));
    commit();
  }

  /** Texto de un capítulo ('' si todavía no tiene). */
  async function getChapterText(id) {
    const t = await Z.booksDb.get(id);
    const draft = Z.booksDb.readDraft(id);
    const c = getChapter(id);
    if (draft && c) {
      if (draft.t > c.textAt) {
        // Quedó texto sin guardar de una salida brusca: se recupera y se guarda ahora
        saveChapterText(id, draft.text).catch(() => {});
        return Z.richText.clean(draft.text);
      }
      Z.booksDb.clearDraft(id);
    }
    return typeof t === 'string' ? Z.richText.clean(t) : '';
  }

  /** Recupera borradores de capítulos que quedaron sin guardar (cierre brusco) y limpia los que ya no hacen falta. */
  async function recoverDrafts() {
    for (const id of Z.booksDb.draftIds()) {
      const draft = Z.booksDb.readDraft(id);
      const c = getChapter(id);
      if (draft && c && draft.t > c.textAt) {
        try {
          await saveChapterText(id, draft.text);
        } catch (e) {
          /* se reintentará al abrir el capítulo */
        }
      } else {
        Z.booksDb.clearDraft(id);
      }
    }
  }

  const textChain = new Map(); // un guardado tras otro por capítulo, para que no se crucen

  /**
   * Guarda el texto de un capítulo y actualiza su ficha (palabras y fecha) sin repintar la pantalla.
   * Resuelve cuando el texto ya está escrito; se rechaza si el navegador no pudo guardarlo.
   */
  function saveChapterText(id, content) {
    if (!Z.richText.fits(content)) return Promise.reject(new Error('El capítulo tiene demasiado formato para guardarlo.'));
    // El editor ya vigila el máximo; el texto plano que llegara a pasarse se recorta aquí
    const isComic = Z.comic.isDoc(content);
    const clean = typeof content !== 'string' ? '' : isComic || Z.richText.isRich(content) ? content : content.slice(0, BL().chars);
    const startedAt = Date.now();
    const prev = textChain.get(id) || Promise.resolve();
    const next = prev
      .catch(() => {})
      .then(() => {
        if (!getChapter(id)) throw new Error('El capítulo ya no existe.');
        return Z.booksDb.put(id, clean);
      })
      .then(() => {
        const c = getChapter(id);
        if (!c) return null;
        const now = Date.now();
        c.words = Z.richText.words(clean);
        c.pages = isComic ? Z.comic.pageCount(clean) : 0;
        c.textAt = now;
        c.modifiedAt = now;
        commit({ silent: true });
        // El borrador anotado antes de empezar este guardado ya no hace falta (uno posterior, sí)
        const draft = Z.booksDb.readDraft(id);
        if (draft && draft.t <= startedAt) Z.booksDb.clearDraft(id);
        return c;
      });
    textChain.set(id, next);
    return next;
  }

  /** Quita de IndexedDB los textos de capítulos borrados (los que tienen lápida y ya no existen). */
  function purgeTexts() {
    const alive = new Set(state.chapters.map((c) => c.id));
    const ids = state.deleted.filter((d) => d.kind === 'chapter' && !alive.has(d.id)).map((d) => d.id);
    return ids.length ? Z.booksDb.remove(ids) : Promise.resolve();
  }

  /**
   * Quita las imágenes que ya ningún capítulo usa (y que tienen más de un día, para no tocar una recién
   * puesta cuyo capítulo aún no se guardó). Si falta el texto de algún capítulo de historieta, no toca nada.
   */
  async function purgeImages() {
    const texts = await Z.booksDb.all();
    const comicBooks = new Set(state.books.filter((b) => Z.comic.isComic(b.kind)).map((b) => b.id));
    const used = new Set();
    for (const c of state.chapters) {
      if (!comicBooks.has(c.bookId)) continue;
      const t = texts.get(c.id);
      if (t === undefined) {
        if (c.pages > 0) return;
        continue;
      }
      Z.comic.imageIds(Z.comic.parse(t)).forEach((id) => used.add(id));
    }
    const limit = Date.now() - 86400000;
    const stale = [];
    (await Z.booksDb.allImages()).forEach((im, id) => {
      if (!used.has(id) && im.at < limit) stale.push(id);
    });
    await Z.booksDb.removeImages(stale);
  }

  /* ---------- Consultas ---------- */

  /** Orden de trabajo: fecha, hora (sin hora al final), prioridad y creación. */
  function compareTasks(a, b) {
    if (a.date !== b.date) {
      if (!a.date) return 1;
      if (!b.date) return -1;
      return a.date < b.date ? -1 : 1;
    }
    if (a.time !== b.time) {
      if (!a.time) return 1;
      if (!b.time) return -1;
      return a.time < b.time ? -1 : 1;
    }
    if (a.priority !== b.priority) return PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
    return a.createdAt - b.createdAt;
  }

  /** Dentro de un mismo día lo hecho va al final. */
  function compareWithinDay(a, b) {
    const da = a.status === 'done' ? 1 : 0;
    const db = b.status === 'done' ? 1 : 0;
    return da - db || compareTasks(a, b);
  }

  function itemsOnDate(iso) {
    return state.tasks.filter((t) => t.date === iso).sort(compareWithinDay);
  }

  /** Mapa fecha → elementos, para pintar un mes entero sin repetir filtros. */
  function groupByDate() {
    const map = new Map();
    state.tasks.forEach((t) => {
      if (!t.date) return;
      if (!map.has(t.date)) map.set(t.date, []);
      map.get(t.date).push(t);
    });
    map.forEach((list) => list.sort(compareWithinDay));
    return map;
  }

  /** Mapa fecha → proyectos que vencen ese día. */
  function deadlinesByDate() {
    const map = new Map();
    state.projects.forEach((p) => {
      if (!p.dueDate) return;
      if (!map.has(p.dueDate)) map.set(p.dueDate, []);
      map.get(p.dueDate).push(p);
    });
    return map;
  }

  function overdue() {
    const today = D.todayISO();
    return state.tasks.filter((t) => t.type === 'tarea' && !t.repeat && t.status !== 'done' && t.date && t.date < today).sort(compareTasks);
  }

  /* ---------- Perfil, copias de seguridad y borrado ---------- */

  function setProfile(patch) {
    state.profile = Object.assign({}, state.profile, patch);
    state.profile.name = text(state.profile.name, 40).trim();
    commit();
  }

  /** Solo las fichas, sin el texto de los capítulos (los textos están en IndexedDB: ver exportFull). */
  const exportJSON = () => JSON.stringify(state, null, 2);

  /** Lo que se envía a otro dispositivo vinculado, sin el texto de los capítulos. */
  const snapshot = () => JSON.parse(JSON.stringify(state));

  // Quien esté escribiendo un capítulo registra aquí cómo guardar lo pendiente antes de una copia o de vincular
  const flushHooks = new Set();
  const onFlush = (fn) => flushHooks.add(fn);

  /** Fichas más el texto de cada capítulo: es lo que contiene una copia de seguridad. */
  async function fullData() {
    await Promise.all(Array.from(flushHooks).map((fn) => fn()));
    await recoverDrafts();
    const out = snapshot();
    out.chapterTexts = {};
    if (state.chapters.length) {
      const texts = await Z.booksDb.all();
      state.chapters.forEach((c) => {
        if (texts.has(c.id)) out.chapterTexts[c.id] = texts.get(c.id);
      });
      // Las imágenes de las historietas viajan en la copia, solo las que algún capítulo usa
      const used = new Set();
      Object.values(out.chapterTexts).forEach((t) => Z.comic.isDoc(t) && Z.comic.imageIds(Z.comic.parse(t)).forEach((id) => used.add(id)));
      if (used.size) {
        out.images = {};
        const stored = await Z.booksDb.allImages();
        used.forEach((id) => stored.has(id) && (out.images[id] = stored.get(id).data));
      }
    }
    return out;
  }

  const exportFull = async () => JSON.stringify(await fullData(), null, 2);
  const snapshotFull = async () => JSON.stringify(await fullData());

  /** Textos que llegan de fuera (copia o dispositivo vinculado): solo cadenas con id válido, recortadas al máximo. */
  function cleanTexts(raw) {
    const out = new Map();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).forEach((id) => {
      if (typeof raw[id] === 'string' && id.length <= 40) out.set(id, Z.richText.clean(raw[id]));
    });
    return out;
  }

  /** Imágenes que llegan de fuera: solo las que usa alguna historieta recibida, con id y formato válidos y un tamaño razonable. */
  function cleanImages(raw, entries) {
    const out = [];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    const used = new Set();
    entries.forEach((e) => Z.comic.isDoc(e.text) && Z.comic.imageIds(Z.comic.parse(e.text)).forEach((id) => used.add(id)));
    used.forEach((id) => {
      const d = raw[id];
      if (typeof d === 'string' && Z.comic.validId(id) && d.length <= Z.comic.LIMITS.imageChars && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(d)) out.push({ id, data: d });
    });
    return out;
  }

  /** Restaura una copia. Los errores de formato se lanzan enseguida; devuelve una promesa que termina al guardar los textos. */
  function importJSON(raw) {
    let data;
    try {
      data = JSON.parse(raw);
    } catch (e) {
      throw new Error('El archivo no es una copia válida de Zeus.');
    }
    if (!data || typeof data !== 'object' || !Array.isArray(data.tasks)) {
      throw new Error('El archivo no es una copia válida de Zeus.');
    }
    const incoming = normalize(data);
    incoming.profile.welcomed = true;
    const oldIds = state.chapters.map((c) => c.id);
    const keep = new Set(incoming.chapters.map((c) => c.id));
    const texts = cleanTexts(data.chapterTexts);
    const entries = incoming.chapters.filter((c) => texts.has(c.id)).map((c) => ({ id: c.id, text: texts.get(c.id) }));
    // Los capítulos cuyo texto viene en la copia se anotan con ese texto; los demás no tienen texto que enseñar
    const written = new Set(entries.map((e) => e.id));
    const current = new Map(state.chapters.map((c) => [c.id, c]));
    incoming.chapters.forEach((c) => {
      if (written.has(c.id)) {
        c.words = Z.richText.words(texts.get(c.id));
        c.pages = Z.comic.pageCount(texts.get(c.id));
      } else if (!current.has(c.id)) {
        c.words = 0;
        c.pages = 0;
        c.textAt = 0;
      }
    });
    const images = cleanImages(data.images, entries);
    const apply = () => {
      state = incoming;
      fillSeries();
      commit();
      const stale = oldIds.filter((id) => !keep.has(id));
      return stale.length ? Z.booksDb.remove(stale) : undefined;
    };
    // Sin textos que escribir todo es inmediato; con textos primero se escriben (todo o nada) y luego se cambia el estado
    if (!entries.length) return Promise.resolve(apply());
    return Z.booksDb.putImages(images).then(() => Z.booksDb.putMany(entries)).then(apply);
  }

  function clearAll() {
    state = normalize({ profile: { name: state.profile.name, welcomed: true } });
    commit();
    return Z.booksDb.clear();
  }

  /** Añade el contenido de ejemplo sin tocar lo que ya existe. */
  function loadSample() {
    const sample = sampleData();
    sample.projects.forEach((p) => !getProject(p.id) && state.projects.push(normalizeProject(p)));
    sample.tasks.forEach((t) => !getTask(t.id) && state.tasks.push(normalizeTask(t)));
    sample.notes.forEach((n) => {
      if (getNote(n.id)) return;
      const note = normalizeNote(n);
      note.categoryId = categoryOrNull(note.categoryId); // si borraste esa categoría, la nota queda sin ella
      state.notes.push(note);
    });
    const entries = [];
    sample.books.forEach((b) => {
      if (getBook(b.id) || state.books.length >= BL().books) return;
      state.books.push(normalizeBook(b));
      sample.chapters.filter((c) => c.bookId === b.id).forEach((c) => {
        const text = sample.chapterTexts[c.id];
        const chapter = normalizeChapter(Object.assign({}, c, { words: Z.richText.words(text), pages: Z.comic.pageCount(text), textAt: c.modifiedAt }));
        state.chapters.push(chapter);
        entries.push({ id: c.id, text });
      });
    });
    commit();
    return Z.booksDb.putMany(entries).catch(() => {});
  }

  /**
   * Combina los datos de otro dispositivo con los de este.
   * Gana la versión modificada más recientemente; lo borrado después de su
   * última modificación se mantiene borrado. Devuelve un resumen por tipo.
   */
  function mergeRemote(raw, textInfo) {
    const remote = normalize(raw);
    // Un dispositivo con una versión anterior no envía categorías: no se tratan como «las de fábrica» del otro
    if (!raw || !Array.isArray(raw.categories)) remote.categories = [];
    const before = {};
    const collections = ['tasks', 'projects', 'notes', 'categories', 'books', 'chapters'];
    collections.forEach((c) => (before[c] = new Map(state[c].map((x) => [x.id, x.modifiedAt]))));

    const tombs = new Map();
    state.deleted.concat(remote.deleted).forEach((d) => {
      const known = tombs.get(d.id);
      if (!known || known.at < d.at) tombs.set(d.id, d);
    });

    collections.forEach((c) => {
      const merged = new Map(state[c].map((x) => [x.id, x]));
      remote[c].forEach((r) => {
        const l = merged.get(r.id);
        if (!l || r.modifiedAt > l.modifiedAt) merged.set(r.id, r);
      });
      merged.forEach((item, id) => {
        const t = tombs.get(id);
        if (t && t.at >= item.modifiedAt) merged.delete(id);
      });
      state[c] = Array.from(merged.values());
    });

    // Un capítulo cuyo libro ya no existe se va con él (y su texto se limpia después)
    const bookIds = new Set(state.books.map((b) => b.id));
    state.chapters = state.chapters.filter((c) => {
      if (bookIds.has(c.bookId)) return true;
      tombs.set(c.id, { id: c.id, kind: 'chapter', at: Date.now() });
      return false;
    });
    // De cada capítulo se queda con el texto más reciente: su fecha y sus palabras no tienen por qué ser las de la ficha ganadora
    if (textInfo) {
      state.chapters.forEach((c) => {
        const t = textInfo.get(c.id);
        if (t) {
          c.textAt = t.textAt;
          c.words = t.words;
          c.pages = t.pages || 0;
        }
      });
    }

    // Una lápida solo se conserva si nada la ha superado y no ha caducado
    const alive = new Set([].concat(...collections.map((c) => state[c].map((x) => x.id))));
    const limit = Date.now() - TOMBSTONE_TTL;
    state.deleted = Array.from(tombs.values()).filter((d) => !alive.has(d.id) && d.at > limit);

    const projectIds = new Set(state.projects.map((p) => p.id));
    state.tasks.forEach((t) => {
      if (t.projectId && !projectIds.has(t.projectId)) t.projectId = null;
    });
    const categoryIds = new Set(state.categories.map((c) => c.id));
    state.notes.forEach((n) => {
      if (n.categoryId && !categoryIds.has(n.categoryId)) n.categoryId = null;
    });

    if (!state.profile.name && remote.profile.name) state.profile.name = remote.profile.name;
    state.profile.welcomed = state.profile.welcomed || remote.profile.welcomed;

    const summary = { added: 0, updated: 0, removed: 0 };
    collections.forEach((c) => {
      const after = new Map(state[c].map((x) => [x.id, x.modifiedAt]));
      after.forEach((mod, id) => {
        if (!before[c].has(id)) summary.added++;
        else if (before[c].get(id) !== mod) summary.updated++;
      });
      before[c].forEach((mod, id) => {
        if (!after.has(id)) summary.removed++;
      });
    });

    fillSeries();
    commit();
    return summary;
  }

  /**
   * Combina los datos de otro dispositivo, texto de los capítulos incluido. Primero escribe los textos
   * que ganan (todo o nada) y solo después cambia las fichas, así un fallo no deja datos a medias.
   */
  async function mergeRemoteFull(raw) {
    const remote = normalize(raw);
    const texts = cleanTexts(raw && raw.chapterTexts);
    const local = new Map(state.chapters.map((c) => [c.id, c]));
    const info = new Map();
    const entries = [];
    remote.chapters.forEach((r) => {
      const l = local.get(r.id);
      if (texts.has(r.id) && (!l || r.textAt > l.textAt)) {
        entries.push({ id: r.id, text: texts.get(r.id) });
        info.set(r.id, { textAt: r.textAt, words: Z.richText.words(texts.get(r.id)), pages: Z.comic.pageCount(texts.get(r.id)) });
      } else if (l) {
        info.set(r.id, { textAt: l.textAt, words: l.words, pages: l.pages });
      } else {
        info.set(r.id, { textAt: 0, words: 0, pages: 0 });
      }
    });
    // Imágenes de las historietas que llegan: solo las que faltan aquí
    const wanted = cleanImages(raw && raw.images, entries);
    if (wanted.length) {
      const have = await Z.booksDb.allImages();
      await Z.booksDb.putImages(wanted.filter((im) => !have.has(im.id)));
    }
    await Z.booksDb.putMany(entries);
    const summary = mergeRemote(raw, info);
    purgeTexts();
    return summary;
  }

  Z.store = {
    get: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getTask, addTask, updateTask, toggleDone, removeTask, restoreTask,
    updateSeries, removeOccurrences, restoreOccurrences, setSeriesEnd, ensureSeries, visibleTasks, isResting, isLingering, nextOccurrence,
    getProject, addProject, updateProject, removeProject, restoreProject, projectStats, projectComplete,
    getNote, addNote, updateNote, removeNote, restoreNote, sortedNotes,
    getCategory, addCategory, updateCategory, removeCategory, restoreCategory, noteColor,
    compareTasks, itemsOnDate, groupByDate, deadlinesByDate, overdue,
    getBook, getChapter, chaptersOf, bookStats, sortedBooks, addBook, updateBook, removeBook, restoreBook,
    addChapter, updateChapter, moveChapter, removeChapter, restoreChapter, getChapterText, saveChapterText, purgeTexts, recoverDrafts,
    setProfile, exportJSON, importJSON, clearAll, loadSample, snapshot, mergeRemote,
    exportFull, snapshotFull, mergeRemoteFull, onFlush, purgeImages,
  };

  /**
   * Si cambió el día con Zeus abierto, crea lo que falte y avisa a las pantallas para que se repinten:
   * la tarea diaria que marcaste ayer vuelve hoy sin marcar, sin tener que recargar.
   */
  let lastDay = D.todayISO();
  function dayChanged() {
    const now = D.todayISO();
    if (now === lastDay) return false;
    lastDay = now;
    ensureSeries();
    emit();
    return true;
  }
  function armMidnight() {
    const n = new Date();
    const next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 3);
    setTimeout(() => {
      dayChanged();
      armMidnight();
    }, Math.max(60 * 1000, next - n));
  }

  // Las tareas que se repiten crean sus próximos días al arrancar, al volver a la pestaña y cada media hora
  ensureSeries();
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && !dayChanged() && ensureSeries());
  setInterval(() => !dayChanged() && ensureSeries(), 30 * 60 * 1000);
  armMidnight();

  // Al arrancar, se limpian los textos de capítulos que se borraron en una sesión anterior
  setTimeout(() => {
    purgeTexts();
    recoverDrafts().then(() => purgeImages()).catch(() => {});
  }, 1500);
})();
