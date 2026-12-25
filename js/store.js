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
  const KINDS = ['task', 'project', 'note', 'category'];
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
    return {
      id: typeof t.id === 'string' && t.id ? t.id : uid('t'),
      title: text(t.title, 200).trim() || 'Sin título',
      notes: text(t.notes, 5000),
      type,
      date,
      time: date && isTime(t.time) ? t.time : '',
      projectId: typeof t.projectId === 'string' && t.projectId ? t.projectId : null,
      priority: PRIORITIES.includes(t.priority) ? t.priority : 'media',
      status: type === 'evento' ? 'todo' : STATUSES.includes(t.status) ? t.status : 'todo',
      createdAt,
      completedAt: num(t.completedAt, null),
      modifiedAt: num(t.modifiedAt, createdAt),
    };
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
    const seenTomb = new Set();
    const deleted = (Array.isArray(data.deleted) ? data.deleted : [])
      .filter((d) => d && typeof d.id === 'string' && KINDS.includes(d.kind) && typeof d.at === 'number' && isFinite(d.at))
      .map((d) => ({ id: d.id, kind: d.kind, at: d.at }))
      .filter((d) => !seenTomb.has(d.id) && seenTomb.add(d.id));
    const profile = data.profile && typeof data.profile === 'object' ? data.profile : {};
    return {
      version: 3,
      profile: { name: text(profile.name, 40).trim(), welcomed: profile.welcomed === true },
      projects,
      tasks,
      notes,
      categories,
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
    const task = normalizeTask(Object.assign({}, data, { id: undefined, createdAt: now, completedAt: null, modifiedAt: now }));
    task.projectId = projectOrNull(task.projectId);
    if (task.status === 'done') task.completedAt = now;
    state.tasks.push(task);
    commit();
    return task;
  }

  function updateTask(id, patch, opts) {
    const i = state.tasks.findIndex((t) => t.id === id);
    if (i < 0) return null;
    const prev = state.tasks[i];
    const next = normalizeTask(Object.assign({}, prev, patch, { id: prev.id, createdAt: prev.createdAt }));
    next.projectId = projectOrNull(next.projectId);
    next.modifiedAt = Date.now();
    if (prev.status !== 'done' && next.status === 'done') next.completedAt = next.modifiedAt;
    if (prev.status === 'done' && next.status !== 'done') next.completedAt = null;
    state.tasks[i] = next;
    commit(opts);
    return next;
  }

  function toggleDone(id) {
    const t = getTask(id);
    if (t) updateTask(id, { status: t.status === 'done' ? 'todo' : 'done' });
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
    return state.tasks.filter((t) => t.type === 'tarea' && t.status !== 'done' && t.date && t.date < today).sort(compareTasks);
  }

  /* ---------- Perfil, copias de seguridad y borrado ---------- */

  function setProfile(patch) {
    state.profile = Object.assign({}, state.profile, patch);
    state.profile.name = text(state.profile.name, 40).trim();
    commit();
  }

  const exportJSON = () => JSON.stringify(state, null, 2);

  /** Lo que se envía a otro dispositivo vinculado. */
  const snapshot = () => JSON.parse(JSON.stringify(state));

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
    state = normalize(data);
    state.profile.welcomed = true;
    commit();
  }

  function clearAll() {
    state = normalize({ profile: { name: state.profile.name, welcomed: true } });
    commit();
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
    commit();
  }

  /**
   * Combina los datos de otro dispositivo con los de este.
   * Gana la versión modificada más recientemente; lo borrado después de su
   * última modificación se mantiene borrado. Devuelve un resumen por tipo.
   */
  function mergeRemote(raw) {
    const remote = normalize(raw);
    // Un dispositivo con una versión anterior no envía categorías: no se tratan como «las de fábrica» del otro
    if (!raw || !Array.isArray(raw.categories)) remote.categories = [];
    const before = {};
    const collections = ['tasks', 'projects', 'notes', 'categories'];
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

    commit();
    return summary;
  }

  Z.store = {
    get: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getTask, addTask, updateTask, toggleDone, removeTask, restoreTask,
    getProject, addProject, updateProject, removeProject, restoreProject, projectStats, projectComplete,
    getNote, addNote, updateNote, removeNote, restoreNote, sortedNotes,
    getCategory, addCategory, updateCategory, removeCategory, restoreCategory, noteColor,
    compareTasks, itemsOnDate, groupByDate, deadlinesByDate, overdue,
    setProfile, exportJSON, importJSON, clearAll, loadSample, snapshot, mergeRemote,
  };
})();
