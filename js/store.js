/* ==========================================================================
   Zeus · datos
   Un único estado en memoria que se guarda en localStorage tras cada cambio.
   Las vistas se suscriben con subscribe() y se vuelven a pintar solas.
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
  const PRIORITY_WEIGHT = { alta: 0, media: 1, baja: 2 };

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
      createdAt: num(t.createdAt, Date.now()),
      completedAt: num(t.completedAt, null),
    };
  }

  function normalizeProject(p) {
    return {
      id: typeof p.id === 'string' && p.id ? p.id : uid('p'),
      name: text(p.name, 80).trim() || 'Proyecto sin nombre',
      description: text(p.description, 400),
      color: typeof p.color === 'string' && COLORS.includes(p.color.toLowerCase()) ? p.color.toLowerCase() : COLORS[0],
      createdAt: num(p.createdAt, Date.now()),
    };
  }

  function normalizeNote(n) {
    return {
      id: typeof n.id === 'string' && n.id ? n.id : uid('n'),
      title: text(n.title, 120),
      body: text(n.body, 20000),
      pinned: n.pinned === true,
      updatedAt: num(n.updatedAt, Date.now()),
    };
  }

  /** Limpia datos de cualquier origen (almacenamiento o archivo importado). */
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
    const notes = unique(data.notes, normalizeNote);
    const profile = data.profile && typeof data.profile === 'object' ? data.profile : {};
    return {
      version: 1,
      profile: { name: text(profile.name, 40).trim(), welcomed: profile.welcomed === true },
      projects,
      tasks,
      notes,
    };
  }

  /* ---------- Carga, guardado y datos de ejemplo ---------- */

  function load() {
    let raw = null;
    try {
      raw = localStorage.getItem(KEY);
    } catch (e) {
      return seed();
    }
    if (!raw) return seed();
    try {
      return normalize(JSON.parse(raw));
    } catch (e) {
      // Datos dañados: se conservan aparte antes de empezar de nuevo
      try {
        localStorage.setItem(KEY + ':dañado', raw);
      } catch (err) {
        /* nada más que hacer */
      }
      return seed();
    }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      saveFailed = false;
    } catch (e) {
      if (!saveFailed && Z.ui) {
        Z.ui.toast('No se pudo guardar en este navegador. Descarga una copia desde Ajustes para no perder tus datos.', { timeout: 8000 });
      }
      saveFailed = true;
    }
  }

  function seed() {
    const now = Date.now();
    const day = (n) => D.toISO(D.addDays(D.today(), n));
    const web = { id: 'p_web', name: 'Mi sitio personal', description: 'Publicar el portafolio antes de fin de año.', color: COLORS[0], createdAt: now };
    const casa = { id: 'p_casa', name: 'Casa', description: 'Pendientes del hogar y compras.', color: COLORS[1], createdAt: now };
    const estudio = { id: 'p_estudio', name: 'Estudio', description: 'Curso de inglés y lecturas del mes.', color: COLORS[3], createdAt: now };
    const t = (id, title, o) => Object.assign({ id: 't_' + id, title, notes: '', type: 'tarea', date: null, time: '', projectId: null, priority: 'media', status: 'todo', createdAt: now, completedAt: null }, o);

    return normalize({
      profile: { name: '', welcomed: false },
      projects: [web, casa, estudio],
      tasks: [
        t('1', 'Elegir las tipografías del portafolio', { projectId: 'p_web', date: day(0), status: 'done', completedAt: now }),
        t('2', 'Escribir la sección «Sobre mí»', { projectId: 'p_web', date: day(0), priority: 'alta', status: 'doing' }),
        t('3', 'Subir las fotos de los proyectos', { projectId: 'p_web', date: day(2) }),
        t('4', 'Revisar el sitio en el celular', { projectId: 'p_web', date: day(4), priority: 'baja' }),
        t('5', 'Revisión del portafolio con Laura', { projectId: 'p_web', type: 'evento', date: day(1), time: '10:00' }),
        t('6', 'Pagar la factura de internet', { projectId: 'p_casa', date: day(-2), priority: 'alta' }),
        t('7', 'Comprar los regalos de Navidad', { projectId: 'p_casa', date: day(3), priority: 'alta' }),
        t('8', 'Llamar al técnico de la lavadora', { projectId: 'p_casa', date: day(0), time: '17:00' }),
        t('9', 'Lección 12 de inglés', { projectId: 'p_estudio', date: day(1) }),
        t('10', 'Leer el capítulo 4', { projectId: 'p_estudio', date: day(5), priority: 'baja' }),
        t('11', 'Clase de inglés', { projectId: 'p_estudio', type: 'evento', date: day(2), time: '19:00' }),
        t('12', 'Ordenar el escritorio', { priority: 'baja' }),
        t('13', 'Planear la semana', { date: day(0), time: '08:30', status: 'done', completedAt: now }),
        t('14', 'Hacer copia de seguridad de las fotos', { date: day(7) }),
      ],
      notes: [
        { id: 'n_1', title: 'Ideas para el portafolio', body: '- Una página de contacto simple\n- Un caso de estudio por proyecto\n- Probar el modo oscuro', pinned: true, updatedAt: now },
        { id: 'n_2', title: 'Compras de la semana', body: 'Fruta\nPan\nCafé\nPapel de cocina', pinned: false, updatedAt: now - 3600000 },
      ],
    });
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

  /* Tareas y eventos */

  function addTask(data) {
    const task = normalizeTask(Object.assign({}, data, { id: undefined, createdAt: Date.now(), completedAt: null }));
    task.projectId = projectOrNull(task.projectId);
    if (task.status === 'done') task.completedAt = Date.now();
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
    if (prev.status !== 'done' && next.status === 'done') next.completedAt = Date.now();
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
    commit();
    return removed;
  }

  function restoreTask(task) {
    if (task && !getTask(task.id)) {
      state.tasks.push(normalizeTask(task));
      commit();
    }
  }

  const getTask = (id) => state.tasks.find((t) => t.id === id) || null;

  /* Proyectos */

  function addProject(data) {
    const project = normalizeProject(Object.assign({}, data, { id: undefined, createdAt: Date.now() }));
    state.projects.push(project);
    commit();
    return project;
  }

  function updateProject(id, patch) {
    const i = state.projects.findIndex((p) => p.id === id);
    if (i < 0) return null;
    state.projects[i] = normalizeProject(Object.assign({}, state.projects[i], patch, { id }));
    commit();
    return state.projects[i];
  }

  /** Quita el proyecto y deja sus tareas sin proyecto. Devuelve lo necesario para deshacer. */
  function removeProject(id) {
    const i = state.projects.findIndex((p) => p.id === id);
    if (i < 0) return null;
    const project = state.projects.splice(i, 1)[0];
    const affected = [];
    state.tasks.forEach((t) => {
      if (t.projectId === id) {
        t.projectId = null;
        affected.push(t.id);
      }
    });
    commit();
    return { project, affected };
  }

  function restoreProject(snapshot) {
    if (!snapshot || getProject(snapshot.project.id)) return;
    state.projects.push(normalizeProject(snapshot.project));
    snapshot.affected.forEach((tid) => {
      const t = getTask(tid);
      if (t) t.projectId = snapshot.project.id;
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

  /* Notas */

  function addNote(data) {
    const note = normalizeNote(Object.assign({ title: '', body: '' }, data, { id: undefined, updatedAt: Date.now() }));
    state.notes.push(note);
    commit();
    return note;
  }

  function updateNote(id, patch, opts) {
    const i = state.notes.findIndex((n) => n.id === id);
    if (i < 0) return null;
    const touchesContent = 'title' in patch || 'body' in patch;
    state.notes[i] = normalizeNote(Object.assign({}, state.notes[i], patch, { id, updatedAt: touchesContent ? Date.now() : state.notes[i].updatedAt }));
    commit(opts);
    return state.notes[i];
  }

  function removeNote(id) {
    const i = state.notes.findIndex((n) => n.id === id);
    if (i < 0) return null;
    const removed = state.notes.splice(i, 1)[0];
    commit();
    return removed;
  }

  function restoreNote(note) {
    if (note && !getNote(note.id)) {
      state.notes.push(normalizeNote(note));
      commit();
    }
  }

  const getNote = (id) => state.notes.find((n) => n.id === id) || null;

  const sortedNotes = () =>
    state.notes.slice().sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);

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

  function overdue() {
    const today = D.todayISO();
    return state.tasks.filter((t) => t.type === 'tarea' && t.status !== 'done' && t.date && t.date < today).sort(compareTasks);
  }

  /* ---------- Perfil, copias de seguridad y borrado ---------- */

  function setProfile(patch) {
    state.profile = Object.assign({}, state.profile, patch);
    state.profile.name = text(state.profile.name, 40).trim() === '' ? '' : text(state.profile.name, 40);
    commit();
  }

  const exportJSON = () => JSON.stringify(state, null, 2);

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

  Z.store = {
    get: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getTask, addTask, updateTask, toggleDone, removeTask, restoreTask,
    getProject, addProject, updateProject, removeProject, restoreProject, projectStats,
    getNote, addNote, updateNote, removeNote, restoreNote, sortedNotes,
    compareTasks, itemsOnDate, groupByDate, overdue,
    setProfile, exportJSON, importJSON, clearAll,
  };
})();
