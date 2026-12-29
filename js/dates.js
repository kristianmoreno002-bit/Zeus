/* ==========================================================================
   Zeus · utilidades de fechas
   Las fechas se guardan como texto "AAAA-MM-DD" en hora local, nunca como
   marcas UTC, para que un día no se desplace según la zona horaria.
   La semana empieza en lunes.
   ========================================================================== */
(function () {
  'use strict';

  // globalThis: este archivo también lo carga el service worker, que no tiene `window`
  const Z = (globalThis.Zeus = globalThis.Zeus || {});

  const DAYS_LONG = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const DAYS_SHORT = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  const MONTHS_LONG = [
    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
  ];
  const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const WEEKDAYS_MON_FIRST = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];

  const pad = (n) => String(n).padStart(2, '0');

  function toISO(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function parse(iso) {
    const p = iso.split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }

  function today() {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  }

  const todayISO = () => toISO(today());
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const addMonths = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1);
  /** Suma meses conservando el día; si ese día no existe (31 de febrero) usa el último del mes. */
  function addMonthsKeepDay(d, n) {
    const t = new Date(d.getFullYear(), d.getMonth() + n, 1);
    const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
    return new Date(t.getFullYear(), t.getMonth(), Math.min(d.getDate(), last));
  }

  /** Último día de una repetición diaria que empieza en `startISO`: 'semana', 'mes' o 'anio' (inclusive). */
  function repeatEnd(startISO, preset) {
    const start = parse(startISO);
    if (preset === 'semana') return toISO(addDays(start, 6));
    if (preset === 'mes') return toISO(addDays(addMonthsKeepDay(start, 1), -1));
    if (preset === 'anio') return toISO(addDays(addMonthsKeepDay(start, 12), -1));
    return null;
  }

  const startOfMonth = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
  const startOfWeek = (d) => addDays(d, -((d.getDay() + 6) % 7));
  const diffDays = (a, b) => Math.round((parse(a) - parse(b)) / 86400000);

  /** Todos los días que se muestran en la cuadrícula de un mes (semanas completas). */
  function monthGrid(d) {
    const first = startOfMonth(d);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    const start = startOfWeek(first);
    const end = addDays(startOfWeek(last), 6);
    const days = [];
    for (let x = start; x <= end; x = addDays(x, 1)) days.push(x);
    return days;
  }

  const yearSuffix = (d) => (d.getFullYear() !== today().getFullYear() ? ' de ' + d.getFullYear() : '');

  /** "viernes 18 de diciembre" */
  function long(iso) {
    const d = parse(iso);
    return DAYS_LONG[d.getDay()] + ' ' + d.getDate() + ' de ' + MONTHS_LONG[d.getMonth()] + yearSuffix(d);
  }

  /** "18 dic" */
  function short(iso) {
    const d = parse(iso);
    const y = d.getFullYear() !== today().getFullYear() ? ' ' + d.getFullYear() : '';
    return d.getDate() + ' ' + MONTHS_SHORT[d.getMonth()] + y;
  }

  /** "Hoy", "Mañana", "Ayer" o "lun 21 dic" */
  function relative(iso) {
    const diff = diffDays(iso, todayISO());
    if (diff === 0) return 'Hoy';
    if (diff === 1) return 'Mañana';
    if (diff === -1) return 'Ayer';
    return DAYS_SHORT[parse(iso).getDay()] + ' ' + short(iso);
  }

  /** Texto bajo el título del día seleccionado. */
  function distance(iso) {
    const diff = diffDays(iso, todayISO());
    if (diff === 0) return 'Hoy';
    if (diff === 1) return 'Mañana';
    if (diff === -1) return 'Ayer';
    if (diff > 1) return 'Dentro de ' + diff + ' días';
    return 'Hace ' + -diff + ' días';
  }

  /** "Vence hoy", "Vence en 9 días", "Venció hace 3 días" (para fechas límite). */
  function dueText(iso) {
    const diff = diffDays(iso, todayISO());
    if (diff === 0) return 'Vence hoy';
    if (diff === 1) return 'Vence mañana';
    if (diff > 1 && diff <= 14) return 'Vence en ' + diff + ' días';
    if (diff > 14) return 'Vence el ' + DAYS_SHORT[parse(iso).getDay()] + ' ' + short(iso);
    if (diff === -1) return 'Venció ayer';
    return 'Venció hace ' + -diff + ' días';
  }

  const monthTitle = (d) => MONTHS_LONG[d.getMonth()] + ' de ' + d.getFullYear();

  function weekTitle(start, end) {
    const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
    if (sameMonth) {
      return start.getDate() + ' – ' + end.getDate() + ' de ' + MONTHS_LONG[end.getMonth()] + ' de ' + end.getFullYear();
    }
    if (start.getFullYear() === end.getFullYear()) {
      return (
        start.getDate() + ' ' + MONTHS_SHORT[start.getMonth()] + ' – ' +
        end.getDate() + ' ' + MONTHS_SHORT[end.getMonth()] + ' de ' + end.getFullYear()
      );
    }
    return (
      start.getDate() + ' ' + MONTHS_SHORT[start.getMonth()] + ' ' + start.getFullYear() + ' – ' +
      end.getDate() + ' ' + MONTHS_SHORT[end.getMonth()] + ' ' + end.getFullYear()
    );
  }

  /** "15:30" → "3:30 p. m." (o "3:30p" en formato compacto) */
  function formatTime(t, compact) {
    if (!t) return '';
    const parts = t.split(':').map(Number);
    const h24 = parts[0];
    const m = pad(parts[1]);
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const pm = h24 >= 12;
    if (compact) return h12 + (m === '00' ? '' : ':' + m) + (pm ? 'p' : 'a');
    return h12 + ':' + m + (pm ? ' p. m.' : ' a. m.');
  }

  function greeting(date) {
    const hour = (date || new Date()).getHours();
    if (hour < 12) return 'Buenos días';
    if (hour < 19) return 'Buenas tardes';
    return 'Buenas noches';
  }

  /** Para "Actualizada …" en notas. */
  function stamp(ts) {
    const d = new Date(ts);
    const iso = toISO(d);
    const time = formatTime(pad(d.getHours()) + ':' + pad(d.getMinutes()));
    if (iso === todayISO()) return 'hoy, ' + time;
    return short(iso) + ', ' + time;
  }

  Z.dates = {
    DAYS_LONG, DAYS_SHORT, MONTHS_LONG, MONTHS_SHORT, WEEKDAYS_MON_FIRST,
    toISO, parse, today, todayISO, addDays, addMonths, addMonthsKeepDay, repeatEnd, startOfMonth, startOfWeek,
    diffDays, monthGrid, long, short, relative, distance, dueText, monthTitle, weekTitle,
    formatTime, greeting, stamp,
  };
})();
