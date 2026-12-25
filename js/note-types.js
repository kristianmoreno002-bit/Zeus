/* ==========================================================================
   Zeus · tipos de nota
   Una nota es de texto (lo de siempre) o de un tipo «artístico»: mapa conceptual,
   método Cornell, tarjetas de estudio o dibujo. Cada tipo guarda su contenido en
   `note.data`, y este archivo es quien decide qué forma puede tener (el almacenamiento,
   las copias de seguridad y los dispositivos vinculados pasan siempre por aquí, así
   que un archivo manipulado no puede traer nada fuera de estos límites).

   Además de `data`, las notas artísticas guardan en `body` una versión en texto
   (toText): sirve para buscar, para la lista de notas, para el asistente y para que
   un dispositivo con una versión anterior de Zeus vea al menos algo.
   Se carga antes que store.js. Los editores (js/editors/*.js) se registran en Z.noteEditors.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const COLORS = Z.config.colors.map((c) => c.hex);

  /** Tamaños máximos. Todo vive en localStorage (unos 5 MB en total para todo Zeus), así que hay tope. */
  const LIMITS = {
    mapa: { w: 1200, h: 800, nodes: 60, links: 120, text: 80 },
    cornell: { field: 6000 },
    tarjetas: { cards: 200, text: 300, boxes: 5 },
    dibujo: { w: 1000, h: 700, strokes: 600, points: 20000, strokePoints: 4000, widths: [2, 5, 10] },
  };

  const TYPES = [
    { id: 'texto', name: 'Texto', icon: 'note', description: 'Apuntes libres: ideas, listas o lo que quieras recordar.' },
    { id: 'mapa', name: 'Mapa conceptual', icon: 'map', description: 'Ideas conectadas entre sí, para ver cómo se relacionan.' },
    { id: 'cornell', name: 'Método Cornell', icon: 'cornell', description: 'Apuntes con palabras clave a un lado y un resumen al final.' },
    { id: 'tarjetas', name: 'Tarjetas de estudio', icon: 'cards', description: 'Pregunta y respuesta para repasar con repetición espaciada.' },
    { id: 'dibujo', name: 'Dibujo', icon: 'brush', description: 'Un lienzo libre para esquemas y bocetos, con el dedo o el ratón.' },
  ];
  const IDS = TYPES.map((t) => t.id);

  /* ---------- Utilidades de validación ---------- */

  const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const arr = (v) => (Array.isArray(v) ? v : []);
  const validId = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(v);
  const int = (v, min, max, fallback) => (typeof v === 'number' && isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback);
  const paletteColor = (v) => (typeof v === 'string' && COLORS.includes(v.toLowerCase()) ? v.toLowerCase() : null);
  // Fecha de calendario real (rechaza 2026-02-30, que Date.parse acepta en algunos motores).
  const isISO = (s) => {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const y = +s.slice(0, 4), m = +s.slice(5, 7), d = +s.slice(8, 10);
    const t = new Date(Date.UTC(y, m - 1, d));
    return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
  };
  const newId = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);

  /* ---------- Cada tipo: contenido vacío, validación y versión en texto ---------- */

  const handlers = {
    mapa: {
      empty: () => ({ nodes: [], links: [] }),
      normalize(d) {
        const L = LIMITS.mapa;
        const seen = new Set();
        const nodes = [];
        arr(d.nodes).forEach((n) => {
          if (nodes.length >= L.nodes || !isObj(n) || !validId(n.id) || seen.has(n.id)) return;
          seen.add(n.id);
          nodes.push({ id: n.id, text: str(n.text, L.text), x: int(n.x, 0, L.w, L.w / 2), y: int(n.y, 0, L.h, L.h / 2), color: paletteColor(n.color) });
        });
        const pairs = new Set();
        const links = [];
        arr(d.links).forEach((l) => {
          if (links.length >= L.links || !isObj(l) || !seen.has(l.from) || !seen.has(l.to) || l.from === l.to) return;
          const key = [l.from, l.to].sort().join('|');
          if (pairs.has(key)) return;
          pairs.add(key);
          links.push({ from: l.from, to: l.to });
        });
        return { nodes, links };
      },
      toText(d) {
        const name = new Map(d.nodes.map((n) => [n.id, n.text.trim() || 'Idea']));
        const ideas = d.nodes.map((n) => name.get(n.id)).join(', ');
        const ties = d.links.map((l) => name.get(l.from) + ' — ' + name.get(l.to)).join('\n');
        return [ideas, ties].filter(Boolean).join('\n');
      },
    },

    cornell: {
      empty: () => ({ cues: '', notes: '', summary: '' }),
      normalize: (d) => ({ cues: str(d.cues, LIMITS.cornell.field), notes: str(d.notes, LIMITS.cornell.field), summary: str(d.summary, LIMITS.cornell.field) }),
      toText: (d) => [d.notes, d.summary && 'Resumen: ' + d.summary, d.cues && 'Palabras clave: ' + d.cues].filter(Boolean).join('\n'),
    },

    tarjetas: {
      empty: () => ({ cards: [] }),
      normalize(d) {
        const L = LIMITS.tarjetas;
        const seen = new Set();
        const cards = [];
        arr(d.cards).forEach((c) => {
          if (cards.length >= L.cards || !isObj(c) || !validId(c.id) || seen.has(c.id)) return;
          seen.add(c.id);
          cards.push({ id: c.id, front: str(c.front, L.text), back: str(c.back, L.text), box: int(c.box, 1, L.boxes, 1), due: isISO(c.due) ? c.due : null });
        });
        return { cards };
      },
      toText: (d) => d.cards.map((c) => (c.front.trim() || '…') + ' — ' + (c.back.trim() || '…')).join('\n'),
    },

    dibujo: {
      empty: () => ({ strokes: [] }),
      normalize(d) {
        const L = LIMITS.dibujo;
        let total = 0;
        const strokes = [];
        arr(d.strokes).forEach((s) => {
          if (strokes.length >= L.strokes || !isObj(s) || !Array.isArray(s.p)) return;
          const p = [];
          for (let i = 0; i + 1 < s.p.length && p.length / 2 < L.strokePoints; i += 2) {
            const x = s.p[i];
            const y = s.p[i + 1];
            if (typeof x !== 'number' || typeof y !== 'number' || !isFinite(x) || !isFinite(y)) continue;
            p.push(int(x, 0, L.w, 0), int(y, 0, L.h, 0));
          }
          if (!p.length || total + p.length / 2 > L.points) return;
          total += p.length / 2;
          strokes.push({ c: paletteColor(s.c), w: L.widths.includes(s.w) ? s.w : L.widths[1], p });
        });
        return { strokes };
      },
      toText: () => '',
    },
  };

  const has = (id) => IDS.includes(id);
  const info = (id) => TYPES.find((t) => t.id === id) || TYPES[0];

  /** Contenido válido para el tipo (si `data` no sirve, el contenido vacío del tipo). `texto` no lleva datos. */
  function normalize(type, data) {
    const h = handlers[type];
    if (!h) return null;
    return h.normalize(isObj(data) ? data : {});
  }

  /** Versión en texto del contenido, ya validado. */
  function toText(type, data) {
    const h = handlers[type];
    return h && data ? h.toText(data) : '';
  }

  /** Cuánto del límite de puntos usa un dibujo (0 a 1): sirve para avisar antes de llegar al tope. */
  function drawingUsage(data) {
    const used = data.strokes.reduce((n, s) => n + s.p.length / 2, 0);
    return { points: used, ratio: used / LIMITS.dibujo.points, strokes: data.strokes.length, full: used >= LIMITS.dibujo.points || data.strokes.length >= LIMITS.dibujo.strokes };
  }

  /* ---------- Tarjetas: repetición espaciada sencilla (cajas de Leitner) ---------- */

  /** Días hasta el siguiente repaso según la caja en la que está la tarjeta. */
  const INTERVALS = { 1: 1, 2: 3, 3: 7, 4: 14, 5: 30 };

  const cards = {
    INTERVALS,
    /** Las que hay que repasar hoy: nuevas, o con fecha de hoy o anterior. Primero las de caja más baja. */
    due(list, todayISO) {
      return list
        .map((c, i) => ({ c, i }))
        .filter((x) => !x.c.due || x.c.due <= todayISO)
        .sort((a, b) => a.c.box - b.c.box || a.i - b.i)
        .map((x) => x.c);
    },
    /** La tarjeta después de contestarla: si se sabía sube de caja; si no, vuelve a la primera. */
    answer(card, knew, todayISO) {
      const box = knew ? Math.min(LIMITS.tarjetas.boxes, card.box + 1) : 1;
      const next = Z.dates.toISO(Z.dates.addDays(Z.dates.parse(todayISO), knew ? INTERVALS[box] : 0));
      return Object.assign({}, card, { box, due: next });
    },
  };

  Z.noteTypes = { list: TYPES, ids: IDS, limits: LIMITS, has, info, label: (id) => info(id).name, icon: (id) => info(id).icon, empty: (type) => (handlers[type] ? handlers[type].empty() : null), normalize, toText, drawingUsage, newId, cards };
  Z.noteEditors = Z.noteEditors || {};
})();
