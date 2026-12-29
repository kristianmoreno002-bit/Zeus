/* ==========================================================================
   Zeus · cerebro del asistente
   No es una inteligencia artificial ni usa internet: reconoce de qué se
   pregunta por palabras clave y responde calculando sobre los datos de este
   dispositivo. No toca el DOM: recibe un "contexto" y devuelve mensajes.

   Mensaje = {
     text,                       texto (admite **negrita**)
     items: [{ kind, id, title, meta, tone, color }],   elementos que se pueden abrir
     chips: [{ label, ask | action }]                    sugerencias para seguir
   }
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const D = Z.dates;
  const { fold, plural } = Z.ui;

  const PRIORITY_BONUS = { alta: 2, media: 0, baja: -1 }; // días que "adelanta" o "atrasa" la prioridad
  const URGENT_WINDOW = 7; // lo que vence dentro de una semana cuenta como urgente
  const MAX_ITEMS = 6;

  const CHIPS = {
    summary: { label: '¿Qué tengo pendiente?', ask: '¿Qué tengo pendiente?' },
    urgent: { label: '¿Qué es lo más urgente?', ask: '¿Qué es lo más urgente?' },
    today: { label: '¿Qué tengo hoy?', ask: '¿Qué tengo hoy?' },
    week: { label: 'Próximos 7 días', ask: '¿Qué tengo esta semana?' },
    overdue: { label: 'Atrasadas', ask: '¿Qué tengo atrasado?' },
    soon: { label: 'Vence pronto', ask: '¿Qué vence pronto?' },
    projects: { label: 'Proyectos', ask: '¿Cómo van mis proyectos?' },
    notes: { label: 'Mis notas', ask: '¿Qué notas tengo?' },
    books: { label: 'Mis libros', ask: '¿Qué libros tengo?' },
    progress: { label: '¿Cómo voy?', ask: '¿Cómo voy esta semana?' },
    backup: { label: 'Copia de seguridad', ask: '¿Tengo copia de seguridad?' },
    reminders: { label: 'Avisos', ask: '¿Cómo están mis avisos?' },
    help: { label: 'Ayuda', ask: 'Ayuda' },
  };
  const DEFAULT_CHIPS = [CHIPS.summary, CHIPS.urgent, CHIPS.today, CHIPS.overdue, CHIPS.soon, CHIPS.projects, CHIPS.notes, CHIPS.books, CHIPS.backup];

  /* ---------- Contexto ---------- */

  /** Todo lo que el asistente necesita saber, tomado de la aplicación. Las pruebas pueden pasar el suyo. */
  function context() {
    const s = Z.store.get();
    return {
      state: Object.assign({}, s, { tasks: Z.store.visibleTasks() }),
      today: D.todayISO(),
      name: s.profile.name,
      reminders: {
        supported: !!Z.reminders.supported,
        permission: Z.reminders.permission(),
        enabled: Z.reminders.getSettings().enabled,
        daysBefore: Z.reminders.getSettings().daysBefore,
        dueSoon: Z.reminders.dueSoon(),
      },
      backup: Z.backup.status(),
    };
  }

  /* ---------- Cálculos ---------- */

  const openTasks = (c) => c.state.tasks.filter((t) => t.type === 'tarea' && t.status !== 'done');
  const daysLeft = (iso, c) => D.diffDays(iso, c.today);
  const projectName = (c, id) => {
    const p = id && c.state.projects.find((x) => x.id === id);
    return p ? p.name : '';
  };
  const projectColor = (c, id) => {
    const p = id && c.state.projects.find((x) => x.id === id);
    return p ? p.color : '';
  };

  function isProjectComplete(c, id) {
    const own = c.state.tasks.filter((t) => t.type === 'tarea' && t.projectId === id);
    return own.length > 0 && own.every((t) => t.status === 'done');
  }

  /** Cuanto más bajo, más urgente: días que faltan, menos el peso de la prioridad. */
  function urgency(task, c) {
    return daysLeft(task.date, c) - PRIORITY_BONUS[task.priority] - (task.status === 'doing' ? 0.5 : 0);
  }

  function whenText(date, time, c) {
    if (!date) return 'Sin fecha';
    const d = daysLeft(date, c);
    let text;
    if (d < -1) text = 'Atrasada hace ' + -d + ' días';
    else if (d === -1) text = 'Atrasada desde ayer';
    else if (d === 0) text = 'Hoy';
    else if (d === 1) text = 'Mañana';
    else text = 'En ' + d + ' días · ' + D.short(date);
    return time ? text + ' · ' + D.formatTime(time) : text;
  }

  function toneFor(date, c) {
    if (!date) return '';
    const d = daysLeft(date, c);
    return d < 0 ? 'late' : d === 0 ? 'today' : '';
  }

  function taskItem(t, c) {
    const parts = [t.type === 'evento' ? 'Evento · ' + whenText(t.date, t.time, c) : whenText(t.date, t.time, c)];
    const proj = projectName(c, t.projectId);
    if (proj) parts.push(proj);
    if (t.type === 'tarea' && t.priority === 'alta') parts.push('Prioridad alta');
    if (t.status === 'doing') parts.push('En curso');
    if (t.repeat) parts.push('Se repite cada día');
    return { kind: 'task', id: t.id, title: t.title, meta: parts.join(' · '), tone: t.type === 'tarea' ? toneFor(t.date, c) : '', color: projectColor(c, t.projectId) };
  }

  function projectItem(p, c) {
    const own = c.state.tasks.filter((t) => t.type === 'tarea' && t.projectId === p.id);
    const done = own.filter((t) => t.status === 'done').length;
    const parts = [];
    if (p.dueDate) {
      const d = daysLeft(p.dueDate, c);
      parts.push(d < 0 ? 'Venció ' + (d === -1 ? 'ayer' : 'hace ' + -d + ' días') : D.dueText(p.dueDate));
    }
    parts.push(own.length ? done + ' de ' + own.length + ' ' + plural(own.length, 'tarea', 'tareas') : 'Sin tareas');
    return { kind: 'project', id: p.id, title: p.name, meta: parts.join(' · '), tone: p.dueDate && daysLeft(p.dueDate, c) < 0 && !isProjectComplete(c, p.id) ? 'late' : '', color: p.color };
  }

  /** Tareas y proyectos con fecha, de lo más a lo menos urgente. */
  function ranked(c) {
    const list = [];
    openTasks(c).forEach((t) => t.date && list.push({ score: urgency(t, c), days: daysLeft(t.date, c), item: () => taskItem(t, c), task: t }));
    c.state.projects.forEach((p) => {
      if (!p.dueDate || isProjectComplete(c, p.id)) return;
      list.push({ score: daysLeft(p.dueDate, c) - 1, days: daysLeft(p.dueDate, c), item: () => projectItem(p, c), project: p });
    });
    return list.sort((a, b) => a.score - b.score || a.days - b.days);
  }

  const count = (n, one, many) => n + ' ' + plural(n, one, many);

  function joinList(parts) {
    if (parts.length <= 1) return parts.join('');
    return parts.slice(0, -1).join(', ') + ' y ' + parts[parts.length - 1];
  }

  /* ---------- Respuestas ---------- */

  function msg(text, extra) {
    return Object.assign({ text, items: [], chips: [] }, extra || {});
  }

  function backupLine(c) {
    return c.backup.needsBackup ? '**Ojo con tus datos:** ' + Z.backup.describe(c.backup) + ' Descarga una copia desde Ajustes.' : '';
  }

  function summary(c, greet) {
    const open = openTasks(c);
    const overdue = open.filter((t) => t.date && daysLeft(t.date, c) < 0);
    const today = open.filter((t) => t.date && daysLeft(t.date, c) === 0);
    const week = open.filter((t) => t.date && daysLeft(t.date, c) >= 1 && daysLeft(t.date, c) <= 6);
    const later = open.filter((t) => t.date && daysLeft(t.date, c) > 6);
    const undated = open.filter((t) => !t.date);
    const events = c.state.tasks.filter((t) => t.type === 'evento' && t.date && daysLeft(t.date, c) >= 0 && daysLeft(t.date, c) <= 1);
    const lines = [];

    if (greet) lines.push(D.greeting() + (c.name ? ', ' + c.name : '') + '.');

    if (!open.length) {
      lines.push('No tienes tareas pendientes.');
    } else {
      const parts = [];
      if (overdue.length) parts.push(count(overdue.length, 'atrasada', 'atrasadas'));
      if (today.length) parts.push(today.length + ' para hoy');
      if (week.length) parts.push(week.length + ' en los próximos 6 días');
      if (later.length) parts.push(later.length + ' más adelante');
      if (undated.length) parts.push(undated.length + ' sin fecha');
      lines.push('Tienes **' + count(open.length, 'tarea pendiente', 'tareas pendientes') + '**: ' + joinList(parts) + '.');
    }

    if (events.length) {
      const e0 = events.filter((e) => daysLeft(e.date, c) === 0).length;
      const e1 = events.length - e0;
      lines.push('Eventos: ' + joinList([e0 ? e0 + ' hoy' : '', e1 ? e1 + ' mañana' : ''].filter(Boolean)) + '.');
    }

    const dueProjects = c.state.projects.filter((p) => p.dueDate && !isProjectComplete(c, p.id) && daysLeft(p.dueDate, c) <= c.reminders.daysBefore);
    if (dueProjects.length) {
      lines.push('Proyectos por vencer: ' + joinList(dueProjects.slice(0, 2).map((p) => '«' + p.name + '»')) + (dueProjects.length > 2 ? ' y ' + (dueProjects.length - 2) + ' más' : '') + '.');
    }

    const warn = backupLine(c);
    if (warn) lines.push(warn);

    const top = ranked(c)
      .filter((r) => r.days <= URGENT_WINDOW)
      .slice(0, 3)
      .map((r) => r.item());
    if (top.length) lines.push('Lo más urgente:');
    else if (open.length || dueProjects.length) lines.push('Nada urgente en los próximos 7 días.');
    else lines.push('Añade una tarea con el botón «Nueva tarea» o pulsando N.');

    return msg(lines.join('\n'), { items: top, chips: [CHIPS.urgent, CHIPS.today, CHIPS.week, CHIPS.overdue, CHIPS.projects] });
  }

  function urgent(c) {
    const all = ranked(c);
    const near = all.filter((r) => r.days <= URGENT_WINDOW);
    const alta = openTasks(c).filter((t) => !t.date && t.priority === 'alta');
    const extra = alta.length ? '\nAdemás, tienes ' + count(alta.length, 'tarea de prioridad alta', 'tareas de prioridad alta') + ' sin fecha: ponle una para no olvidarla.' : '';

    if (near.length) {
      return msg(
        'Esto es lo más urgente, ordenado por fecha y prioridad (las de prioridad alta pesan más):' + extra,
        { items: near.slice(0, MAX_ITEMS).map((r) => r.item()), chips: [CHIPS.today, CHIPS.overdue, CHIPS.soon, CHIPS.summary] }
      );
    }
    if (all.length) {
      return msg('No hay nada urgente en los próximos 7 días. Lo siguiente que viene es:' + extra, { items: all.slice(0, 3).map((r) => r.item()), chips: [CHIPS.soon, CHIPS.projects, CHIPS.summary] });
    }
    return msg('No tienes nada con fecha, así que nada es urgente por ahora.' + extra, { chips: [CHIPS.summary, CHIPS.help] });
  }

  function day(c, offset) {
    const iso = D.toISO(D.addDays(D.parse(c.today), offset));
    const items = c.state.tasks.filter((t) => t.date === iso).sort(Z.store.compareTasks);
    const label = offset === 0 ? 'hoy' : 'mañana';
    const tasks = items.filter((t) => t.type === 'tarea' && t.status !== 'done').length;
    const events = items.filter((t) => t.type === 'evento').length;
    const done = items.filter((t) => t.type === 'tarea' && t.status === 'done').length;

    const parts = [];
    if (tasks) parts.push('**' + count(tasks, 'tarea', 'tareas') + '**');
    if (events) parts.push('**' + count(events, 'evento', 'eventos') + '**');
    let text = parts.length ? 'Para ' + label + ' tienes ' + joinList(parts) + '.' : 'No tienes nada programado para ' + label + '.';
    if (done) text += ' Ya completaste ' + done + '.';
    const late = openTasks(c).filter((t) => t.date && daysLeft(t.date, c) < 0).length;
    if (offset === 0 && late) text += '\nAdemás, tienes ' + count(late, 'tarea atrasada', 'tareas atrasadas') + '.';
    return msg(text, {
      items: items.filter((t) => t.status !== 'done' || t.type === 'evento').slice(0, MAX_ITEMS + 2).map((t) => taskItem(t, c)),
      chips: offset === 0 ? [CHIPS.urgent, CHIPS.overdue, CHIPS.week] : [CHIPS.today, CHIPS.week, CHIPS.urgent],
    });
  }

  function week(c) {
    const items = c.state.tasks
      .filter((t) => t.date && daysLeft(t.date, c) >= 0 && daysLeft(t.date, c) <= 6 && (t.type === 'evento' || t.status !== 'done'))
      .sort(Z.store.compareTasks);
    const tasks = items.filter((t) => t.type === 'tarea').length;
    const events = items.length - tasks;
    if (!items.length) return msg('No tienes nada programado en los próximos 7 días.', { chips: [CHIPS.summary, CHIPS.projects] });
    const parts = [];
    if (tasks) parts.push('**' + count(tasks, 'tarea', 'tareas') + '**');
    if (events) parts.push('**' + count(events, 'evento', 'eventos') + '**');
    const more = items.length - MAX_ITEMS;
    return msg('En los próximos 7 días tienes ' + joinList(parts) + '.' + (more > 0 ? ' Te muestro los primeros ' + MAX_ITEMS + '; el resto está en el Calendario.' : ''), {
      items: items.slice(0, MAX_ITEMS).map((t) => taskItem(t, c)),
      chips: [CHIPS.urgent, CHIPS.overdue, CHIPS.projects],
    });
  }

  function overdue(c) {
    const items = openTasks(c).filter((t) => t.date && daysLeft(t.date, c) < 0).sort(Z.store.compareTasks);
    if (!items.length) return msg('No tienes nada atrasado. Vas al día.', { chips: [CHIPS.today, CHIPS.urgent, CHIPS.soon] });
    const oldest = items[0];
    return msg(
      'Tienes **' + count(items.length, 'tarea atrasada', 'tareas atrasadas') + '**. La más antigua es «' + oldest.title + '» (' + whenText(oldest.date, '', c).toLowerCase() + '). Ábrela para cambiar su fecha o marcarla como hecha.',
      { items: items.slice(0, MAX_ITEMS + 2).map((t) => taskItem(t, c)), chips: [CHIPS.urgent, CHIPS.today, CHIPS.summary] }
    );
  }

  /** Lo que vence dentro del plazo de aviso de Ajustes (10 días por defecto), igual que el panel de Inicio. */
  function soon(c) {
    const days = c.reminders.daysBefore;
    // Igual que el panel «Vencen pronto» de Inicio: primero los proyectos, que son pocos y pesan más
    const all = c.reminders.dueSoon.filter((i) => i.daysLeft >= 0);
    const due = all.filter((i) => i.kind === 'project').concat(all.filter((i) => i.kind !== 'project'));
    if (!due.length) return msg('No hay nada que venza en los próximos ' + days + ' días.', { chips: [CHIPS.summary, CHIPS.projects] });
    const items = due.slice(0, MAX_ITEMS + 2).map((i) => {
      if (i.kind === 'project') {
        const p = c.state.projects.find((x) => x.id === i.id);
        return p ? projectItem(p, c) : null;
      }
      const t = c.state.tasks.find((x) => x.id === i.id);
      return t ? taskItem(t, c) : null;
    }).filter(Boolean);
    return msg('En los próximos ' + days + ' días vencen **' + count(due.length, 'elemento', 'elementos') + '** (tareas y proyectos con fecha):', { items, chips: [CHIPS.urgent, CHIPS.projects, CHIPS.reminders] });
  }

  function noDate(c) {
    const items = openTasks(c).filter((t) => !t.date).sort(Z.store.compareTasks);
    if (!items.length) return msg('Todas tus tareas pendientes tienen fecha.', { chips: [CHIPS.summary, CHIPS.urgent] });
    return msg('Tienes **' + count(items.length, 'tarea sin fecha', 'tareas sin fecha') + '**. Ponles una para que entren en los avisos y el calendario:', {
      items: items.slice(0, MAX_ITEMS + 2).map((t) => taskItem(t, c)),
      chips: [CHIPS.urgent, CHIPS.summary],
    });
  }

  function projects(c) {
    const list = c.state.projects.slice().sort((a, b) => (a.dueDate || '9999') < (b.dueDate || '9999') ? -1 : 1);
    if (!list.length) return msg('Aún no tienes proyectos. Crea uno desde «Nuevo proyecto» para agrupar tareas y ver cuánto avanzas.', { chips: [CHIPS.summary, CHIPS.help] });
    const complete = list.filter((p) => isProjectComplete(c, p.id)).length;
    return msg('Tienes **' + count(list.length, 'proyecto', 'proyectos') + '**' + (complete ? ', ' + complete + ' ya ' + plural(complete, 'completo', 'completos') : '') + ':', {
      items: list.slice(0, MAX_ITEMS + 2).map((p) => projectItem(p, c)),
      chips: [CHIPS.soon, CHIPS.urgent, CHIPS.progress],
    });
  }

  function events(c) {
    const items = c.state.tasks.filter((t) => t.type === 'evento' && t.date && daysLeft(t.date, c) >= 0 && daysLeft(t.date, c) <= 7).sort(Z.store.compareTasks);
    if (!items.length) return msg('No tienes eventos en los próximos 7 días.', { chips: [CHIPS.week, CHIPS.summary] });
    return msg('Tienes **' + count(items.length, 'evento', 'eventos') + '** en los próximos 7 días:', { items: items.slice(0, MAX_ITEMS + 2).map((t) => taskItem(t, c)), chips: [CHIPS.week, CHIPS.urgent] });
  }

  function progress(c) {
    const weekAgo = Date.now() - 7 * 86400000;
    const tasks = c.state.tasks.filter((t) => t.type === 'tarea');
    const done = tasks.filter((t) => t.status === 'done');
    const lastWeek = done.filter((t) => typeof t.completedAt === 'number' && t.completedAt >= weekAgo).length;
    const open = tasks.length - done.length;
    if (!tasks.length) return msg('Todavía no tienes tareas, así que no hay avance que medir.', { chips: [CHIPS.help] });
    const complete = c.state.projects.filter((p) => isProjectComplete(c, p.id));
    const lines = [
      lastWeek ? 'En los últimos 7 días completaste **' + count(lastWeek, 'tarea', 'tareas') + '**.' : 'En los últimos 7 días no has completado ninguna tarea.',
      'En total llevas ' + done.length + ' de ' + tasks.length + ' hechas y te quedan ' + open + '.',
    ];
    if (complete.length) lines.push('Proyectos completos: ' + joinList(complete.slice(0, 3).map((p) => '«' + p.name + '»')) + '.');
    return msg(lines.join('\n'), { chips: [CHIPS.urgent, CHIPS.projects, CHIPS.summary] });
  }

  function backup(c) {
    const b = c.backup;
    const lines = [];
    const chips = [{ label: 'Descargar copia ahora', action: 'download-backup' }, { label: 'Abrir la guía de uso', action: 'open-guide' }];
    if (b.level === 'empty') {
      lines.push('Todavía no tienes datos que respaldar. Cuando los tengas, descarga una copia desde Ajustes → Tus datos.');
    } else {
      lines.push(Z.backup.describe(b));
      lines.push(
        b.needsBackup
          ? '**Te recomiendo descargar una copia ahora.** Tus datos solo están en este navegador y se pierden si lo limpias, usas una ventana privada o se acaba el espacio.'
          : 'Está bien, pero repite cada semana (como mínimo cada dos) y guarda el archivo fuera del navegador: en otra carpeta, un USB o tu correo.'
      );
    }
    return msg(lines.join('\n'), { chips });
  }

  function reminders(c) {
    const r = c.reminders;
    const chips = [{ label: 'Abrir ajustes de avisos', action: 'open-reminders' }, CHIPS.soon];
    if (!r.supported) {
      return msg('Este navegador no admite notificaciones, pero en Inicio verás siempre lo que vence pronto. Para algo importante, pon también una alarma en tu teléfono.', { chips: [CHIPS.soon] });
    }
    if (r.enabled && r.permission === 'granted') {
      return msg(
        'Los avisos están **activados**: recibes uno al día, desde las 8:00, con lo que vence en los próximos ' + r.daysBefore + ' días. Ahora mismo hay ' + count(r.dueSoon.length, 'elemento dentro', 'elementos dentro') + ' de ese plazo.\nSalen con Zeus abierto o instalado; para algo que no puedes olvidar, pon también una alarma en tu teléfono.',
        { chips }
      );
    }
    if (r.permission === 'denied') {
      return msg('Los avisos están **bloqueados** por el navegador. Permite las notificaciones de este sitio en la configuración del navegador y luego actívalos en Ajustes.', { chips });
    }
    return msg('Los avisos están **desactivados**. Actívalos en Ajustes para recibir un aviso al día cuando algo esté por vencer (con 10 días de antelación por defecto).', { chips });
  }

  function help() {
    return msg(
      'Soy el asistente de Zeus. No uso internet ni inteligencia artificial: respondo con reglas sobre las tareas, proyectos, notas y libros de este dispositivo. Puedes preguntarme, por ejemplo:\n• qué tienes pendiente, hoy, mañana o esta semana\n• qué es lo más urgente o está atrasado\n• qué vence pronto, tus proyectos y tu avance\n• tus notas: «mis notas», «notas fijadas», «notas de esta semana», «notas de trabajo» (por categoría)\n• tus libros y también tus cómics, mangas, historietas, webtoons, cuentos ilustrados y fotonovelas: «mis libros», «mis mangas», «busca en mis libros viaje» (busco en los títulos de las obras y de los capítulos y en los autores, no dentro del texto)\n• tus tareas que se repiten cada día: «tareas diarias», «qué se repite»\n• cómo están tus copias de seguridad y tus avisos\n• buscar algo por su nombre o contenido («busca factura», «busca en mis notas portafolio»)\nPor ahora solo consulto: para crear o cambiar cosas usa los botones de la app.',
      { chips: DEFAULT_CHIPS }
    );
  }


  /* ---------- Notas ---------- */

  /** La línea de la nota que mejor la describe: la que contiene lo buscado o, si no, la primera. */
  function excerpt(body, words) {
    const lines = String(body || '').split('\n').map((l) => l.trim().replace(/^[-*•]\s+/, '')).filter(Boolean);
    if (!lines.length) return '';
    const line = (words && words.length && lines.find((l) => words.some((w) => fold(l).includes(w)))) || lines[0];
    return line.length > 70 ? line.slice(0, 67).trimEnd() + '…' : line;
  }

  const noteCategory = (n) => (n.categoryId ? Z.store.getCategory(n.categoryId) : null);
  // Lo que se busca en una nota: título, contenido y nombre de su categoría («notas de trabajo»)
  const noteText = (n) => {
    const cat = noteCategory(n);
    return n.title + ' ' + n.body + ' ' + (cat ? cat.name : '');
  };

  function noteItem(n, words) {
    const parts = [];
    if (n.pinned) parts.push('Fijada');
    const cat = noteCategory(n);
    if (cat) parts.push(cat.name);
    if (n.type && n.type !== 'texto' && Z.noteTypes) parts.push(Z.noteTypes.label(n.type));
    parts.push(D.stamp(n.updatedAt));
    const ex = excerpt(n.body, words);
    if (ex) parts.push(ex);
    return { kind: 'note', id: n.id, title: n.title || 'Nota sin título', meta: parts.join(' · '), tone: '', color: Z.store.noteColor(n) || '' };
  }

  // Palabras que acompañan a «notas» en la pregunta pero no son lo que se busca
  const NOTE_FILLER = new Set(['fijada', 'fijadas', 'fijado', 'fijados', 'reciente', 'recientes', 'ultima', 'ultimas', 'ultimo', 'ultimos', 'nueva', 'nuevas', 'cuantas', 'cuales', 'hay', 'hoy', 'semana', 'dias', 'escribi', 'guarde', 'apunte', 'apuntes', 'tienes', 'revisa', 'revisar', 'muestrame', 'mostrar', 'dime', 'dame', 'ver', 'lista', 'listar']);

  const openNotesChip = { label: 'Abrir Notas', action: 'open-notes' };

  /** «mis notas», «notas fijadas», «notas de hoy / de esta semana», «notas sobre viaje»: solo lee, no cambia nada. */
  function notes(c, text) {
    const all = c.state.notes.slice().sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
    if (!all.length) return msg('Todavía no tienes notas. Crea una en la sección Notas para guardar ideas, listas o apuntes.', { chips: [openNotesChip, CHIPS.summary] });

    const onlyPinned = /\bfijad\w*/.test(text);
    const period = /\bhoy\b/.test(text) ? 'today' : /\b(semana|ultimos dias)\b/.test(text) ? 'week' : null;
    const words = tokens(text).filter((w) => !NOTE_FILLER.has(w));
    const since = period === 'today' ? D.parse(c.today).getTime() : period === 'week' ? D.parse(D.toISO(D.addDays(D.parse(c.today), -6))).getTime() : null;

    let list = all;
    if (onlyPinned) list = list.filter((n) => n.pinned);
    if (since !== null) list = list.filter((n) => n.updatedAt >= since);
    if (words.length) list = list.filter((n) => words.every((w) => fold(noteText(n)).includes(w)));

    const filtered = onlyPinned || since !== null || words.length > 0;
    const chips = filtered ? [CHIPS.notes, openNotesChip, CHIPS.summary] : [openNotesChip, CHIPS.summary, CHIPS.urgent];
    const periodText = period === 'today' ? 'hoy' : 'en los últimos 7 días';

    if (!list.length) {
      let text0;
      if (words.length) text0 = 'No encontré notas con «' + words.join(' ') + '»' + (onlyPinned ? ' entre las fijadas' : '') + (period ? ' ' + (period === 'today' ? 'de hoy' : 'de esta semana') : '') + '.';
      else if (onlyPinned) text0 = 'No tienes notas fijadas. Fija las importantes desde la propia nota y quedarán siempre arriba.';
      else text0 = 'No actualizaste ninguna nota ' + periodText + '.';
      return msg(text0, { chips });
    }

    let head;
    if (words.length) head = 'Encontré **' + count(list.length, 'nota', 'notas') + '** con «' + words.join(' ') + '»';
    else if (onlyPinned) head = 'Tienes **' + count(list.length, 'nota fijada', 'notas fijadas') + '**';
    else if (period) head = 'Actualizaste **' + count(list.length, 'nota', 'notas') + '** ' + periodText;
    else {
      const pinned = all.filter((n) => n.pinned).length;
      head = 'Tienes **' + count(all.length, 'nota', 'notas') + '**' + (pinned ? ' (' + count(pinned, 'fijada', 'fijadas') + ')' : '');
    }
    const shown = MAX_ITEMS + 2;
    const more = list.length - shown;
    return msg(head + ':' + (more > 0 ? ' Te muestro las primeras ' + shown + '; el resto está en Notas.' : ''), { items: list.slice(0, shown).map((n) => noteItem(n, words)), chips });
  }

  /* ---------- Libros ---------- */

  const booksOf = (c) => c.state.books || [];
  const chaptersOfBook = (c, id) => (c.state.chapters || []).filter((ch) => ch.bookId === id).sort((a, b) => a.order - b.order);
  const bookName = (b) => (b.title || '').trim() || 'Libro sin título';
  const chapterLabel = (ch, i) => (ch.title.trim() ? 'Capítulo ' + (i + 1) + ': ' + ch.title.trim() : 'Capítulo ' + (i + 1));
  const bookWords = (c, id) => chaptersOfBook(c, id).reduce((n, ch) => n + (ch.words || 0), 0);
  const bookLast = (c, b) => chaptersOfBook(c, b.id).reduce((t, ch) => Math.max(t, ch.modifiedAt || 0), b.modifiedAt || 0);

  // Tipos de obra de la sección Libros: nombre en singular y plural, y las palabras con que se pregunta por ellos
  const KIND_NAMES = {
    libro: ['libro', 'libros'], comic: ['cómic', 'cómics'], manga: ['manga', 'mangas'], historieta: ['historieta', 'historietas'],
    webtoon: ['webtoon', 'webtoons'], cuento: ['cuento ilustrado', 'cuentos ilustrados'], fotonovela: ['fotonovela', 'fotonovelas'],
  };
  const KIND_WORDS = { comic: 'comic', comics: 'comic', manga: 'manga', mangas: 'manga', historieta: 'historieta', historietas: 'historieta', webtoon: 'webtoon', webtoons: 'webtoon', cuento: 'cuento', cuentos: 'cuento', fotonovela: 'fotonovela', fotonovelas: 'fotonovela', ilustrado: null, ilustrados: null };
  const kindOf = (b) => (KIND_NAMES[b.kind] ? b.kind : 'libro');
  const isComicBook = (b) => kindOf(b) !== 'libro';
  const bookPages = (c, id) => chaptersOfBook(c, id).reduce((n, ch) => n + (ch.pages || 0), 0);

  function bookItem(b, c) {
    const list = chaptersOfBook(c, b.id);
    const parts = [];
    if (isComicBook(b)) parts.push(KIND_NAMES[kindOf(b)][0].replace(/^./, (x) => x.toUpperCase()));
    if (b.author) parts.push(b.author);
    parts.push(count(list.length, 'capítulo', 'capítulos'));
    parts.push(isComicBook(b) ? count(bookPages(c, b.id), 'página', 'páginas') : count(bookWords(c, b.id), 'palabra', 'palabras'));
    parts.push(D.stamp(bookLast(c, b)));
    return { kind: 'book', id: b.id, title: bookName(b), meta: parts.join(' · '), tone: '', color: b.color };
  }

  function chapterItem(ch, b, c) {
    const i = chaptersOfBook(c, b.id).findIndex((x) => x.id === ch.id);
    const size = isComicBook(b) ? (ch.pages ? count(ch.pages, 'página', 'páginas') : 'vacío') : ch.words ? count(ch.words, 'palabra', 'palabras') : 'vacío';
    const parts = ['En «' + bookName(b) + '»', size, D.stamp(ch.textAt || ch.modifiedAt)];
    return { kind: 'chapter', id: ch.id, bookId: b.id, title: chapterLabel(ch, Math.max(0, i)), meta: parts.join(' · '), tone: '', color: b.color };
  }

  // Palabras que acompañan a «libros» en la pregunta pero no son lo que se busca
  const BOOK_FILLER = new Set(['ultimo', 'ultimos', 'ultima', 'ultimas', 'reciente', 'recientes', 'cual', 'cuales', 'cuantos', 'cuantas', 'hay', 'tienes', 'escribi', 'escrito', 'edite', 'editado', 'editaste', 'muestrame', 'mostrar', 'dime', 'dame', 'ver', 'lista', 'listar', 'palabras', 'paginas', 'novela', 'novelas', 'tesis', 'manuscrito', 'autor', 'revisa', 'revisar', 'abre', 'abrir', 'comic', 'comics', 'manga', 'mangas', 'historieta', 'historietas', 'webtoon', 'webtoons', 'cuento', 'cuentos', 'ilustrado', 'ilustrados', 'fotonovela', 'fotonovelas', 'obra', 'obras', 'tienen', 'tiene', 'cuanto', 'cuanta', 'total', 'suman', 'todos', 'todas', 'llevo', 'escribo', 'escribiste', 'tengo']);

  const openBooksChip = { label: 'Abrir Libros', action: 'open-books' };

  /**
   * «mis libros», «último libro», «busca en mis libros viaje»: solo lee. Busca en los títulos de libros y
   * capítulos y en los autores; el texto de los capítulos no se mira (vive aparte, en otra base de datos).
   */
  function books(c, text) {
    const every = booksOf(c).slice().sort((a, b) => bookLast(c, b) - bookLast(c, a));
    // «mis mangas», «cómics»…: si se nombra un tipo de obra, solo se miran esas obras
    const asked = Array.from(new Set(text.split(/\s+/).map((w) => (Object.prototype.hasOwnProperty.call(KIND_WORDS, w) ? KIND_WORDS[w] : null)).filter(Boolean)));
    const all = asked.length ? every.filter((b) => asked.includes(kindOf(b))) : every;
    if (!every.length) return msg('Todavía no tienes libros. Crea uno en la sección Libros: puede ser un libro de texto por capítulos, o un cómic, manga, historieta, webtoon, cuento ilustrado o fotonovela.', { chips: [openBooksChip, CHIPS.summary] });
    if (!all.length) {
      const what = asked.map((k) => KIND_NAMES[k][1]).join(' ni ');
      return msg('No tienes ' + what + ' todavía. En Libros, al crear una obra nueva eliges qué quieres hacer: ' + asked.map((k) => '«' + KIND_NAMES[k][0].replace(/^./, (x) => x.toUpperCase()) + '»').join(' o ') + '.', { chips: [openBooksChip, CHIPS.books, CHIPS.summary] });
    }

    const recent = /\b(ultim\w*|reciente\w*)\b/.test(text);
    const words = tokens(text).filter((w) => !BOOK_FILLER.has(w));
    const shown = MAX_ITEMS + 2;
    const chips = words.length ? [CHIPS.books, openBooksChip, CHIPS.summary] : [openBooksChip, CHIPS.notes, CHIPS.summary];

    if (!words.length) {
      const chapters = (c.state.chapters || []).filter((ch) => all.some((b) => b.id === ch.bookId)).length;
      const textBooks = all.filter((b) => !isComicBook(b));
      const totalWords = textBooks.reduce((n, b) => n + bookWords(c, b.id), 0);
      const totalPages = all.filter(isComicBook).reduce((n, b) => n + bookPages(c, b.id), 0);
      const sizes = [];
      if (textBooks.length) sizes.push(count(totalWords, 'palabra', 'palabras'));
      if (totalPages || textBooks.length !== all.length) sizes.push(count(totalPages, 'página dibujada', 'páginas dibujadas'));
      const mixed = all.some(isComicBook);
      let head;
      if (recent) head = mixed ? 'Lo último que trabajaste está en **«' + bookName(all[0]) + '»**. Estas son tus obras, de la más reciente a la más antigua' : 'Lo último que escribiste está en **«' + bookName(all[0]) + '»**. Estos son tus libros, del más reciente al más antiguo';
      else if (!mixed) head = 'Tienes **' + count(all.length, 'libro', 'libros') + '** (' + count(chapters, 'capítulo', 'capítulos') + ' y ' + count(totalWords, 'palabra', 'palabras') + ')';
      else if (asked.length) head = 'Tienes **' + count(all.length, KIND_NAMES[asked[0]][0], KIND_NAMES[asked[0]][1]) + '** (' + count(chapters, 'capítulo', 'capítulos') + ' y ' + sizes.join(' y ') + ')';
      else head = 'Tienes **' + count(all.length, 'obra', 'obras') + '** en Libros (' + count(chapters, 'capítulo', 'capítulos') + ', ' + sizes.join(' y ') + ')';
      return msg(head + ':' + (all.length > shown ? ' Te muestro los primeros ' + shown + '; el resto está en Libros.' : ''), { items: all.slice(0, shown).map((b) => bookItem(b, c)), chips });
    }

    const hit = (s) => {
      const f = fold(s);
      return words.every((w) => f.includes(w));
    };
    const found = [];
    all.filter((b) => hit(bookName(b) + ' ' + (b.author || ''))).forEach((b) => found.push(bookItem(b, c)));
    all.forEach((b) => {
      chaptersOfBook(c, b.id).forEach((ch) => {
        const own = fold(ch.title);
        // el capítulo tiene que nombrar algo de lo buscado; el resto de las palabras puede estar en el título del libro
        if (words.some((w) => own.includes(w)) && hit(ch.title + ' ' + bookName(b) + ' ' + (b.author || ''))) found.push(chapterItem(ch, b, c));
      });
    });
    if (!found.length) {
      return msg('No encontré libros ni capítulos con «' + words.join(' ') + '». Busco en los títulos y en los autores; el texto escrito dentro de los capítulos no lo reviso.', { chips });
    }
    const more = found.length - shown;
    return msg('Encontré **' + count(found.length, 'resultado', 'resultados') + '** en tus libros con «' + words.join(' ') + '»:' + (more > 0 ? ' Te muestro los primeros ' + shown + '.' : ''), { items: found.slice(0, shown), chips });
  }

  /* ---------- Tareas que se repiten ---------- */

  /** Una línea por tarea que se repite: la ocurrencia de hoy o la próxima, y hasta cuándo sigue. */
  function repeating(c) {
    const seen = new Set();
    const items = [];
    c.state.tasks
      .filter((t) => t.repeat)
      .slice()
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''))
      .forEach((t) => {
        if (seen.has(t.repeat.id)) return;
        seen.add(t.repeat.id);
        const item = taskItem(t, c);
        item.meta = item.meta.replace(' · Se repite cada día', '') + ' · ' + (t.repeat.until ? 'cada día hasta el ' + D.short(t.repeat.until) : 'cada día, sin fecha de fin');
        items.push(item);
      });
    const chips = [CHIPS.today, CHIPS.summary, CHIPS.week];
    if (!items.length) return msg('No tienes tareas que se repitan. Al crear una tarea, en «Repetir» elige «Todos los días» y dile hasta cuándo: una semana, un mes, un año o sin fin.', { chips });
    const shown = MAX_ITEMS + 2;
    return msg('Tienes **' + count(items.length, 'tarea que se repite', 'tareas que se repiten') + '** cada día. Te muestro la de hoy o la próxima de cada una' + (items.length > shown ? ' (las primeras ' + shown + ')' : '') + ':', { items: items.slice(0, shown), chips });
  }

  /* ---------- Búsqueda por nombre ---------- */

  const STOPWORDS = new Set(['busca', 'buscar', 'encuentra', 'encontrar', 'donde', 'esta', 'estan', 'tengo', 'una', 'uno', 'unos', 'unas', 'los', 'las', 'del', 'que', 'con', 'por', 'para', 'mis', 'mi', 'tarea', 'tareas', 'nota', 'notas', 'libro', 'libros', 'capitulo', 'capitulos', 'sobre']);

  function tokens(text) {
    return fold(text)
      .replace(/[^a-z0-9ñ\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  }

  function search(c, text, explicit) {
    const words = tokens(text);
    if (!words.length) return null;
    const hit = (s) => {
      const f = fold(s);
      return words.every((w) => f.includes(w));
    };
    const found = [];
    c.state.tasks.filter((t) => hit(t.title + ' ' + t.notes)).sort(Z.store.compareTasks).forEach((t) => found.push(taskItem(t, c)));
    c.state.projects.filter((p) => hit(p.name + ' ' + p.description)).forEach((p) => found.push(projectItem(p, c)));
    c.state.notes.filter((n) => hit(noteText(n))).forEach((n) => found.push(noteItem(n, words)));
    booksOf(c).filter((b) => hit(bookName(b) + ' ' + (b.author || ''))).forEach((b) => found.push(bookItem(b, c)));
    booksOf(c).forEach((b) => chaptersOfBook(c, b.id).filter((ch) => hit(ch.title)).forEach((ch) => found.push(chapterItem(ch, b, c))));
    if (!found.length) return explicit ? msg('No encontré nada con «' + words.join(' ') + '». Prueba con otra palabra (en los libros busco solo en títulos y autores).', { chips: [CHIPS.summary, CHIPS.help] }) : null;
    return msg('Encontré **' + count(found.length, 'resultado', 'resultados') + '** para «' + words.join(' ') + '»:', { items: found.slice(0, MAX_ITEMS + 2), chips: [CHIPS.summary, CHIPS.urgent] });
  }


  /* ---------- Novedades desde la última vez ---------- */

  /** Foto de lo que el asistente vio: sirve para saber, al volver, si algo cambió. */
  function snapshot(c) {
    const ctx = c || context();
    const stamps = (list) => Object.fromEntries(list.map((x) => [x.id, x.modifiedAt || 0]));
    return {
      day: ctx.today,
      tasks: stamps(ctx.state.tasks),
      projects: stamps(ctx.state.projects),
      notes: ctx.state.notes.map((n) => n.id),
      books: booksOf(ctx).map((b) => b.id),
      chapters: (ctx.state.chapters || []).map((ch) => ch.id),
      other: ctx.backup.level + ':' + (ctx.backup.lastAt || 0) + ':' + ctx.reminders.daysBefore,
    };
  }

  /** Compara la foto anterior con los datos de ahora: qué se añadió y si hay algo nuevo que contar. */
  function changes(prev, c) {
    const ctx = c || context();
    const now = snapshot(ctx);
    if (!prev) return { changed: true, now, added: { tasks: 0, events: 0, projects: 0, notes: 0, books: 0, chapters: 0 }, dayChanged: false };
    const added = { tasks: 0, events: 0, projects: 0, notes: 0, books: 0, chapters: 0 };
    ctx.state.tasks.forEach((t) => {
      if (!(t.id in prev.tasks)) added[t.type === 'evento' ? 'events' : 'tasks']++;
    });
    ctx.state.projects.forEach((p) => {
      if (!(p.id in prev.projects)) added.projects++;
    });
    const knownNotes = new Set(prev.notes);
    ctx.state.notes.forEach((n) => {
      if (!knownNotes.has(n.id)) added.notes++;
    });
    const knownBooks = new Set(prev.books || []);
    booksOf(ctx).forEach((b) => {
      if (!knownBooks.has(b.id)) added.books++;
    });
    const knownChapters = new Set(prev.chapters || []);
    (ctx.state.chapters || []).forEach((ch) => {
      if (!knownChapters.has(ch.id)) added.chapters++;
    });
    const same = (a, b) => {
      const ka = Object.keys(a);
      return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
    };
    const dayChanged = prev.day !== now.day;
    const changed = dayChanged || prev.other !== now.other || !same(prev.tasks, now.tasks) || !same(prev.projects, now.projects) || Object.values(added).some(Boolean);
    return { changed, now, added, dayChanged };
  }

  /** Resumen nuevo que dice primero qué hay de nuevo desde `prev`. */
  function refresh(prev, c) {
    const ctx = c || context();
    const ch = changes(prev, ctx);
    const a = ch.added;
    const news = [];
    if (a.tasks) news.push(count(a.tasks, 'tarea nueva', 'tareas nuevas'));
    if (a.events) news.push(count(a.events, 'evento nuevo', 'eventos nuevos'));
    if (a.projects) news.push(count(a.projects, 'proyecto nuevo', 'proyectos nuevos'));
    if (a.notes) news.push(count(a.notes, 'nota nueva', 'notas nuevas'));
    if (a.books) news.push(count(a.books, 'libro nuevo', 'libros nuevos'));
    if (a.chapters) news.push(count(a.chapters, 'capítulo nuevo', 'capítulos nuevos'));
    const lead = news.length
      ? 'Desde la última vez hay **' + joinList(news) + '**. Actualicé el resumen:'
      : ch.dayChanged
        ? 'Empezó un día nuevo. Este es tu resumen de hoy:'
        : 'Actualicé el resumen con tus últimos cambios:';
    const s = summary(ctx, false);
    return Object.assign({}, s, { text: lead + '\n' + s.text });
  }

  /* ---------- Reconocer la pregunta ---------- */

  // El orden importa: la primera que coincide gana
  const INTENTS = [
    { id: 'thanks', test: /\b(gracias|chao|adios|hasta luego|nos vemos)\b/, run: () => msg('¡De nada! Si necesitas algo más, pregúntame.', { chips: [CHIPS.summary, CHIPS.urgent] }) },
    { id: 'help', test: /\b(ayuda|ayudame|que puedes|que sabes|que haces|como funcionas|comandos|opciones|para que sirves)\b/, run: help },
    { id: 'backup', test: /\b(copia|copias|respaldo|respaldos|respaldar|backup|perder|perdida|mis datos)\b/, run: backup },
    { id: 'reminders', test: /\b(aviso|avisos|notificacion|notificaciones|recordatorio|recordatorios|alarma|alarmas)\b/, run: reminders },
    { id: 'notes', test: /\b(nota|notas|apunte|apuntes)\b/, run: notes },
    { id: 'books', test: /\b(libro|libros|capitulo|capitulos|novela|novelas|tesis|manuscrito|manuscritos|comic|comics|manga|mangas|historieta|historietas|webtoon|webtoons|cuento|cuentos|fotonovela|fotonovelas)\b/, run: books },
    { id: 'repeat', test: /\b(repite\w*|repiten|repetid\w*|repetir|repetic\w*|diaria\w*|todos los dias|cada dia)\b/, run: repeating },
    { id: 'overdue', test: /\b(atrasad\w*|vencid\w*|retrasad\w*|sin cumplir|me falta\w*)\b/, run: overdue },
    { id: 'nodate', test: /\bsin (fecha|plazo|vencimiento)\b/, run: noDate },
    { id: 'tomorrow', test: /\bmanana\b/, run: (c) => day(c, 1) },
    { id: 'today', test: /\bhoy\b/, run: (c) => day(c, 0) },
    { id: 'week', test: /\b(semana|proximos dias|siete dias|7 dias)\b/, run: week },
    { id: 'projects', test: /\bproyecto\w*\b/, run: projects },
    { id: 'events', test: /\b(evento\w*|reunion\w*|cita|citas|agenda)\b/, run: events },
    { id: 'progress', test: /\b(complet\w*|hecha\w*|hechos?|avance|progreso|como voy|logro\w*|termin\w*)\b/, run: progress },
    { id: 'soon', test: /\b(vence\w*|vencimientos?|pronto|proxim\w*)\b/, run: soon },
    { id: 'urgent', test: /\b(urgent\w*|prioridad\w*|prioritari\w*|importante\w*|primero|que hago|por donde|empezar|empiezo)\b/, run: urgent },
    { id: 'summary', test: /\b(pendiente\w*|resumen|que tengo|tareas|estado|hola|buenas|buenos dias|panorama|como estoy)\b/, run: (c, t) => summary(c, /\b(hola|buenas|buenos dias)\b/.test(t)) },
  ];

  /** Devuelve un mensaje para lo que escribió la persona. `c` es opcional (se toma de la aplicación). */
  function answer(input, c) {
    const ctx = c || context();
    const folded = fold(input).replace(/[^a-z0-9ñ\s]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!folded) return help();

    if (/^(buscar|busca|encuentra|encontrar|donde esta|donde estan)\b/.test(folded)) {
      // «busca … en mis notas»: solo entre las notas
      if (/\b(nota|notas|apunte|apuntes)\b/.test(folded)) return notes(ctx, folded);
      // «busca … en mis libros»: en los títulos de libros y capítulos
      if (/\b(libro|libros|capitulo|capitulos|novela|novelas|comic|comics|manga|mangas|historieta|historietas|webtoon|webtoons|cuento|cuentos|fotonovela|fotonovelas)\b/.test(folded)) return books(ctx, folded);
      return search(ctx, input, true) || msg('¿Qué quieres buscar? Escribe «busca» y una palabra del nombre de una tarea, proyecto, nota, libro o capítulo.', { chips: DEFAULT_CHIPS });
    }
    for (const intent of INTENTS) {
      if (intent.test.test(folded)) return intent.run(ctx, folded);
    }
    const found = search(ctx, input, false);
    if (found) return found;
    return msg('No te entendí. Pregúntame por tus pendientes, lo más urgente, lo de hoy, tus proyectos, tus notas, tus libros, tus copias de seguridad o tus avisos. También puedes escribir «busca» y una palabra.', { chips: DEFAULT_CHIPS });
  }

  /** Primer mensaje al abrir: saludo y resumen. */
  const welcome = (c) => summary(c || context(), true);

  /** Cuántas cosas piden atención ya: tareas atrasadas y de hoy sin hacer. Es el número de la insignia. */
  function attentionCount(c) {
    const ctx = c || context();
    return openTasks(ctx).filter((t) => t.date && daysLeft(t.date, ctx) <= 0).length;
  }

  Z.assistantCore = { context, answer, welcome, attentionCount, snapshot, changes, refresh, defaultChips: DEFAULT_CHIPS, help, ranked };
})();
