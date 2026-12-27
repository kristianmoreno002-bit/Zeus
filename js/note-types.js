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
    dibujo: { w: 1000, h: 700, strokes: 600, points: 20000, strokePoints: 4000, widths: [2, 5, 10], fills: 100, fillPoints: 3000, fillRings: 60 },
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
      /*
       * strokes: trazos del lápiz y formas. Una forma cerrada lleva z:1 (se cierra el contorno) y, si está
       *          rellena, f con el color ('ink' = la tinta del tema).
       * fills:   zonas pintadas con el balde, como anillos de puntos (el borde de la zona y sus huecos,
       *          con la regla par-impar). Se dibujan debajo de los trazos.
       * Todo cuenta para el mismo tope de puntos.
       */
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
          const stroke = { c: paletteColor(s.c), w: L.widths.includes(s.w) ? s.w : L.widths[1], p };
          if (s.z && p.length >= 6) {
            stroke.z = 1;
            const f = s.f === 'ink' ? 'ink' : paletteColor(s.f);
            if (f) stroke.f = f;
          }
          strokes.push(stroke);
        });
        const fills = [];
        arr(d.fills).forEach((fl) => {
          if (fills.length >= L.fills || !isObj(fl)) return;
          const rings = [];
          let pts = 0;
          arr(fl.r).forEach((r) => {
            if (rings.length >= L.fillRings || !Array.isArray(r)) return;
            const ring = [];
            for (let i = 0; i + 1 < r.length && ring.length / 2 < L.fillPoints; i += 2) {
              const x = r[i];
              const y = r[i + 1];
              if (typeof x !== 'number' || typeof y !== 'number' || !isFinite(x) || !isFinite(y)) continue;
              ring.push(int(x, 0, L.w, 0), int(y, 0, L.h, 0));
            }
            const n = ring.length / 2;
            if (n < 3 || pts + n > L.fillPoints || total + pts + n > L.points) return;
            pts += n;
            rings.push(ring);
          });
          if (!rings.length) return;
          total += pts;
          fills.push({ c: paletteColor(fl.c), r: rings });
        });
        return fills.length ? { strokes, fills } : { strokes };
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
    const L = LIMITS.dibujo;
    const fills = data.fills || [];
    const used = data.strokes.reduce((n, s) => n + s.p.length / 2, 0) + fills.reduce((n, f) => n + f.r.reduce((m, r) => m + r.length / 2, 0), 0);
    return { points: used, ratio: used / L.points, strokes: data.strokes.length, fills: fills.length, full: used >= L.points || data.strokes.length >= L.strokes };
  }

  /* ---------- Formas del dibujo (geometría pura, se prueba sin pantalla) ---------- */

  const SHAPE_LIST = [
    { id: 'line', name: 'Línea', closed: false },
    { id: 'arrow', name: 'Flecha', closed: false },
    { id: 'rect', name: 'Rectángulo', closed: true },
    { id: 'square', name: 'Cuadrado', closed: true },
    { id: 'ellipse', name: 'Óvalo', closed: true },
    { id: 'circle', name: 'Círculo', closed: true },
    { id: 'triangle', name: 'Triángulo', closed: true },
    { id: 'diamond', name: 'Rombo', closed: true },
    { id: 'pentagon', name: 'Pentágono', closed: true },
    { id: 'hexagon', name: 'Hexágono', closed: true },
    { id: 'star', name: 'Estrella', closed: true },
  ];

  /** Polígono regular (o estrella) de `n` vértices, ajustado a la caja [x0,y0]-[x1,y1]. */
  function fitPolygon(n, inner, rotate, x0, y0, x1, y1) {
    const pts = [];
    const total = inner ? n * 2 : n;
    for (let i = 0; i < total; i++) {
      const a = rotate + (i * 2 * Math.PI) / total;
      const r = inner && i % 2 ? inner : 1;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    const xs = pts.map((q) => q[0]);
    const ys = pts.map((q) => q[1]);
    const minX = Math.min.apply(null, xs);
    const minY = Math.min.apply(null, ys);
    const spanX = Math.max.apply(null, xs) - minX || 1;
    const spanY = Math.max.apply(null, ys) - minY || 1;
    const out = [];
    pts.forEach((q) => out.push(x0 + ((q[0] - minX) / spanX) * (x1 - x0), y0 + ((q[1] - minY) / spanY) * (y1 - y0)));
    return out;
  }

  /**
   * Puntos de una forma arrastrada desde (ax,ay) hasta (bx,by), ya redondeados y dentro del lienzo.
   * Devuelve { p, closed } o null si es demasiado pequeña para dibujarla. `w` es el grosor (para la punta de la flecha).
   */
  function shapePoints(kind, ax, ay, bx, by, w) {
    const L = LIMITS.dibujo;
    const clampX = (v) => Math.max(0, Math.min(L.w, Math.round(v)));
    const clampY = (v) => Math.max(0, Math.min(L.h, Math.round(v)));
    let dx = bx - ax;
    let dy = by - ay;
    const info = SHAPE_LIST.find((x) => x.id === kind);
    if (!info) return null;

    if (kind === 'line' || kind === 'arrow') {
      const len = Math.hypot(dx, dy);
      if (len < 6) return null;
      let p = [ax, ay, bx, by];
      if (kind === 'arrow') {
        const head = Math.min(len * 0.5, Math.max(18, (w || 5) * 4));
        const ang = Math.atan2(dy, dx);
        const spread = 0.5; // ≈ 28°
        p = p.concat(
          bx - head * Math.cos(ang - spread), by - head * Math.sin(ang - spread),
          bx, by,
          bx - head * Math.cos(ang + spread), by - head * Math.sin(ang + spread)
        );
      }
      return { p: p.map((v, i) => (i % 2 ? clampY(v) : clampX(v))), closed: false };
    }

    // Formas con proporción fija: el lado es el mayor de los dos, hacia donde se arrastra
    if (kind === 'square' || kind === 'circle') {
      const side = Math.max(Math.abs(dx), Math.abs(dy));
      const sx = dx < 0 ? -1 : 1;
      const sy = dy < 0 ? -1 : 1;
      const room = (v, s, max) => (s > 0 ? max - v : v);
      const fit = Math.min(side, room(ax, sx, L.w), room(ay, sy, L.h));
      dx = sx * fit;
      dy = sy * fit;
    }
    const x0 = Math.min(ax, ax + dx);
    const x1 = Math.max(ax, ax + dx);
    const y0 = Math.min(ay, ay + dy);
    const y1 = Math.max(ay, ay + dy);
    if (x1 - x0 < 6 || y1 - y0 < 6) return null;
    let p;
    if (kind === 'rect' || kind === 'square') p = [x0, y0, x1, y0, x1, y1, x0, y1];
    else if (kind === 'triangle') p = [(x0 + x1) / 2, y0, x1, y1, x0, y1];
    else if (kind === 'diamond') p = [(x0 + x1) / 2, y0, x1, (y0 + y1) / 2, (x0 + x1) / 2, y1, x0, (y0 + y1) / 2];
    else if (kind === 'pentagon') p = fitPolygon(5, 0, -Math.PI / 2, x0, y0, x1, y1);
    else if (kind === 'hexagon') p = fitPolygon(6, 0, 0, x0, y0, x1, y1);
    else if (kind === 'star') p = fitPolygon(5, 0.4, -Math.PI / 2, x0, y0, x1, y1);
    else {
      // óvalo y círculo: polígono con tantos lados como pide su tamaño
      const rx = (x1 - x0) / 2;
      const ry = (y1 - y0) / 2;
      const n = Math.max(24, Math.min(80, Math.round(((rx + ry) * Math.PI) / 10)));
      p = [];
      for (let i = 0; i < n; i++) {
        const a = (i * 2 * Math.PI) / n;
        p.push((x0 + x1) / 2 + rx * Math.cos(a), (y0 + y1) / 2 + ry * Math.sin(a));
      }
    }
    // redondear y quitar puntos repetidos seguidos
    const out = [];
    for (let i = 0; i < p.length; i += 2) {
      const x = clampX(p[i]);
      const y = clampY(p[i + 1]);
      if (out.length >= 2 && out[out.length - 2] === x && out[out.length - 1] === y) continue;
      out.push(x, y);
    }
    return out.length >= 6 ? { p: out, closed: true } : null;
  }

  const shapes = { list: SHAPE_LIST, points: shapePoints };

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

  Z.noteTypes = { list: TYPES, ids: IDS, limits: LIMITS, has, info, label: (id) => info(id).name, icon: (id) => info(id).icon, empty: (type) => (handlers[type] ? handlers[type].empty() : null), normalize, toText, drawingUsage, newId, cards, shapes };
  Z.noteEditors = Z.noteEditors || {};
})();
