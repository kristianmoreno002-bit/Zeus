/* ==========================================================================
   Zeus · modelo de historietas, cómics y manga
   Un libro de tipo cómic tiene capítulos; cada capítulo es una lista de páginas, y cada
   página una lista de elementos (viñetas, imágenes, globos de texto) más una capa de dibujo.
   El capítulo se guarda como TEXTO en el mismo almacén que los capítulos escritos (ver
   books-db.js): una marca <!--zc1--> y a continuación JSON. Las imágenes no van dentro: cada una
   se guarda aparte (books-db.js, almacén «images») y el capítulo solo la nombra.

   Este archivo no toca el DOM. Todo lo que llega de fuera (copias, dispositivos vinculados)
   pasa por clean(), así que un archivo manipulado no puede traer nada fuera de estos límites.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const MARK = '<!--zc1-->';

  /** Tipos de obra. `page` es el tamaño de cada página en unidades del lienzo; `rtl`: se lee de derecha a izquierda. */
  const KINDS = [
    { id: 'libro', name: 'Libro', desc: 'Texto por capítulos: una novela, una tesis, un diario.', comic: false },
    { id: 'comic', name: 'Cómic', desc: 'Páginas con viñetas, de izquierda a derecha.', comic: true, page: { w: 800, h: 1200 }, layout: 'tres', rtl: false },
    { id: 'manga', name: 'Manga', desc: 'Páginas que se leen de derecha a izquierda.', comic: true, page: { w: 800, h: 1130 }, layout: 'manga', rtl: true },
    { id: 'historieta', name: 'Historieta', desc: 'Tiras cortas y horizontales, como las de un periódico.', comic: true, page: { w: 1200, h: 420 }, layout: 'fila3', rtl: false },
    { id: 'webtoon', name: 'Webtoon', desc: 'Una tira vertical larga para leer deslizando.', comic: true, page: { w: 800, h: 2400 }, layout: 'columna4', rtl: false },
    { id: 'cuento', name: 'Cuento ilustrado', desc: 'Una escena grande por página, con su texto.', comic: true, page: { w: 1200, h: 800 }, layout: 'uno', rtl: false },
    { id: 'fotonovela', name: 'Fotonovela', desc: 'Fotos con globos de diálogo.', comic: true, page: { w: 800, h: 800 }, layout: 'cuatro', rtl: false },
  ];
  const kind = (id) => KINDS.find((k) => k.id === id) || KINDS[0];
  const isComic = (id) => !!kind(id).comic;
  const kindIds = KINDS.map((k) => k.id);

  /** Distribuciones de viñetas, en fracciones del área de la página: [x, y, ancho, alto]. */
  const LAYOUTS = [
    { id: 'uno', name: '1 viñeta grande', cells: [[0, 0, 1, 1]] },
    { id: 'dosV', name: '2 en columna', cells: [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]] },
    { id: 'dosH', name: '2 en fila', cells: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]] },
    { id: 'tres', name: '1 arriba y 2 abajo', cells: [[0, 0, 1, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]] },
    { id: 'tresV', name: '3 en columna', cells: [[0, 0, 1, 1 / 3], [0, 1 / 3, 1, 1 / 3], [0, 2 / 3, 1, 1 / 3]] },
    { id: 'cuatro', name: '4 en cuadrícula', cells: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]] },
    { id: 'seis', name: '6 en cuadrícula', cells: [[0, 0, 0.5, 1 / 3], [0.5, 0, 0.5, 1 / 3], [0, 1 / 3, 0.5, 1 / 3], [0.5, 1 / 3, 0.5, 1 / 3], [0, 2 / 3, 0.5, 1 / 3], [0.5, 2 / 3, 0.5, 1 / 3]] },
    { id: 'manga', name: 'Manga dinámica', cells: [[0, 0, 1, 0.3], [0, 0.3, 0.4, 0.35], [0.4, 0.3, 0.6, 0.35], [0, 0.65, 0.62, 0.35], [0.62, 0.65, 0.38, 0.35]] },
    { id: 'fila3', name: '3 en fila', cells: [[0, 0, 1 / 3, 1], [1 / 3, 0, 1 / 3, 1], [2 / 3, 0, 1 / 3, 1]] },
    { id: 'fila4', name: '4 en fila', cells: [[0, 0, 0.25, 1], [0.25, 0, 0.25, 1], [0.5, 0, 0.25, 1], [0.75, 0, 0.25, 1]] },
    { id: 'columna4', name: '4 en columna', cells: [[0, 0, 1, 0.25], [0, 0.25, 1, 0.25], [0, 0.5, 1, 0.25], [0, 0.75, 1, 0.25]] },
    { id: 'libre', name: 'Sin viñetas (página libre)', cells: [] },
  ];

  const BALLOONS = [
    { id: 'habla', name: 'Diálogo', hint: 'Globo redondo con cola' },
    { id: 'pensar', name: 'Pensamiento', hint: 'Nube con burbujas' },
    { id: 'grito', name: 'Grito', hint: 'Globo con picos' },
    { id: 'susurro', name: 'Susurro', hint: 'Globo de línea discontinua' },
    { id: 'caja', name: 'Narración', hint: 'Cuadro de texto rectangular' },
    { id: 'texto', name: 'Texto suelto', hint: 'Solo letras, sin recuadro' },
  ];
  const FONTS = [
    { id: 'comic', name: 'Cómic', css: '"Comic Sans MS", "Comic Neue", "Chalkboard SE", "Marker Felt", cursive, sans-serif' },
    { id: 'sans', name: 'Moderna', css: 'Arial, Helvetica, sans-serif' },
    { id: 'serif', name: 'Clásica', css: 'Georgia, "Times New Roman", serif' },
    { id: 'mono', name: 'Máquina de escribir', css: '"Courier New", Courier, monospace' },
  ];
  const FILLS = ['#ffffff', '#fff3a3', '#ffd9d9', '#d9ecff', '#d9f7d9', '#e8d9ff', '#222222'];
  const PEN_WIDTHS = [3, 7, 14];

  const LIMITS = {
    pages: 100, // por capítulo
    els: 80, // por página
    strokes: 400, // por página
    points: 12000, // por página
    strokePoints: 2000,
    text: 400, // por globo
    min: 30, // tamaño mínimo de un elemento
    size: [12, 90], // tamaño de letra
    markup: 700000, // largo máximo del capítulo guardado
    imageChars: 1400000, // largo máximo de una imagen guardada (data URL)
    imageSide: 1400, // lado máximo de una imagen al guardarla
  };

  /* ---------- Validación ---------- */

  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const arr = (v) => (Array.isArray(v) ? v : []);
  const validId = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(v);
  const hex = (v) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : null);
  const num = (v, min, max, fallback) => (typeof v === 'number' && isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback);
  const newId = (prefix) => (prefix || 'e') + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
  const COORD = [-2000, 6000];

  function cleanEl(e, seen) {
    if (!isObj(e) || !validId(e.id) || seen.has(e.id)) return null;
    const x = num(e.x, COORD[0], COORD[1], 0);
    const y = num(e.y, COORD[0], COORD[1], 0);
    const w = num(e.w, LIMITS.min, 6000, 200);
    const h = num(e.h, LIMITS.min, 6000, 150);
    const img = validId(e.img) ? e.img : null;
    if (e.t === 'p') {
      return { t: 'p', id: e.id, x, y, w, h, img, fit: e.fit === 'contain' ? 'contain' : 'cover', bg: hex(e.bg), bw: num(e.bw, 0, 12, 4) };
    }
    if (e.t === 'i') {
      if (!img) return null;
      return { t: 'i', id: e.id, x, y, w, h, img };
    }
    if (e.t === 'b') {
      const k = BALLOONS.some((b) => b.id === e.k) ? e.k : 'habla';
      const tail = isObj(e.tail) && typeof e.tail.x === 'number' && typeof e.tail.y === 'number' ? { x: num(e.tail.x, COORD[0], COORD[1], 0), y: num(e.tail.y, COORD[0], COORD[1], 0) } : null;
      return {
        t: 'b', id: e.id, x, y, w, h, k, tail,
        text: typeof e.text === 'string' ? e.text.slice(0, LIMITS.text) : '',
        size: num(e.size, LIMITS.size[0], LIMITS.size[1], 30),
        f: FONTS.some((f) => f.id === e.f) ? e.f : 'comic',
        b: e.b === true,
        fill: hex(e.fill),
      };
    }
    return null;
  }

  function cleanPage(p, seenPages) {
    if (!isObj(p) || !validId(p.id) || seenPages.has(p.id)) return null;
    seenPages.add(p.id);
    const seen = new Set();
    const els = [];
    arr(p.els).forEach((e) => {
      if (els.length >= LIMITS.els) return;
      const c = cleanEl(e, seen);
      if (c) {
        seen.add(c.id);
        els.push(c);
      }
    });
    let total = 0;
    const ink = [];
    arr(p.ink).forEach((s) => {
      if (ink.length >= LIMITS.strokes || !isObj(s) || !Array.isArray(s.p)) return;
      const pts = [];
      for (let i = 0; i + 1 < s.p.length && pts.length / 2 < LIMITS.strokePoints; i += 2) {
        const x = s.p[i];
        const y = s.p[i + 1];
        if (typeof x !== 'number' || typeof y !== 'number' || !isFinite(x) || !isFinite(y)) continue;
        pts.push(num(x, COORD[0], COORD[1], 0), num(y, COORD[0], COORD[1], 0));
      }
      if (!pts.length || total + pts.length / 2 > LIMITS.points) return;
      total += pts.length / 2;
      ink.push({ c: hex(s.c), w: PEN_WIDTHS.includes(s.w) ? s.w : PEN_WIDTHS[1], p: pts });
    });
    return { id: p.id, els, ink };
  }

  const isDoc = (str) => typeof str === 'string' && str.startsWith(MARK);
  const emptyDoc = () => ({ pages: [] });

  /** Documento válido a partir de una cadena guardada (o uno vacío si no sirve). */
  function parse(str) {
    if (!isDoc(str) || str.length > LIMITS.markup * 2) return emptyDoc();
    let raw;
    try {
      raw = JSON.parse(str.slice(MARK.length));
    } catch (e) {
      return emptyDoc();
    }
    const seen = new Set();
    const pages = [];
    arr(isObj(raw) ? raw.pages : []).forEach((p) => {
      if (pages.length >= LIMITS.pages) return;
      const c = cleanPage(p, seen);
      if (c) pages.push(c);
    });
    return { pages };
  }

  const serialize = (doc) => MARK + JSON.stringify({ pages: doc.pages });
  const clean = (str) => (isDoc(str) ? serialize(parse(str)) : '');
  /** ¿Cabe? Una página con demasiados trazos o textos puede pasarse de largo. */
  const fits = (str) => typeof str === 'string' && (!isDoc(str) || str.length <= LIMITS.markup);

  /* ---------- Lo que se saca de un capítulo ---------- */

  const words = (str) => {
    let n = 0;
    parse(str).pages.forEach((p) => p.els.forEach((e) => e.t === 'b' && (n += (e.text.match(/\S+/g) || []).length)));
    return n;
  };
  const pageCount = (str) => parse(str).pages.length;

  /** Orden de lectura de los elementos de una página: de arriba abajo y, en cada fila, según el sentido de lectura. */
  function readingOrder(page, rtl) {
    return page.els
      .filter((e) => e.t === 'b')
      .slice()
      .sort((a, b) => {
        const dy = a.y + a.h / 2 - (b.y + b.h / 2);
        if (Math.abs(dy) > Math.min(a.h, b.h) * 0.6) return dy;
        return rtl ? b.x - a.x : a.x - b.x;
      });
  }

  /** Guion en texto: página por página, los globos en orden de lectura. */
  function script(doc, rtl) {
    const label = { habla: '', pensar: '(piensa) ', grito: '(grita) ', susurro: '(susurra) ', caja: '[Narración] ', texto: '[Texto] ' };
    return doc.pages
      .map((p, i) => {
        const lines = readingOrder(p, rtl).map((b) => '  ' + (label[b.k] || '') + b.text.replace(/\s*\n\s*/g, ' ').trim());
        return 'Página ' + (i + 1) + '\n' + (lines.filter((l) => l.trim()).join('\n') || '  (sin texto)');
      })
      .join('\n\n');
  }

  const imageIds = (doc) => {
    const ids = new Set();
    doc.pages.forEach((p) => p.els.forEach((e) => e.img && ids.add(e.img)));
    return ids;
  };

  /* ---------- Páginas nuevas ---------- */

  /** Viñetas de una distribución dentro de una página de w×h. */
  function panelsFor(layoutId, size) {
    const layout = LAYOUTS.find((l) => l.id === layoutId) || LAYOUTS[0];
    const margin = Math.round(Math.min(size.w, size.h) * 0.05);
    const gutter = Math.round(Math.min(size.w, size.h) * 0.03);
    const ax = margin - gutter / 2;
    const ay = margin - gutter / 2;
    const aw = size.w - 2 * margin + gutter;
    const ah = size.h - 2 * margin + gutter;
    return layout.cells.map(([x, y, w, h]) => ({
      t: 'p', id: newId('v'),
      x: Math.round(ax + x * aw + gutter / 2), y: Math.round(ay + y * ah + gutter / 2),
      w: Math.max(LIMITS.min, Math.round(w * aw - gutter)), h: Math.max(LIMITS.min, Math.round(h * ah - gutter)),
      img: null, fit: 'cover', bg: null, bw: 4,
    }));
  }

  const newPage = (kindId, layoutId) => ({ id: newId('pg'), els: panelsFor(layoutId || kind(kindId).layout, kind(kindId).page || { w: 800, h: 1200 }), ink: [] });

  Z.comic = {
    MARK, KINDS, LAYOUTS, BALLOONS, FONTS, FILLS, PEN_WIDTHS, LIMITS, kindIds,
    kind, isComic, isDoc, emptyDoc, parse, serialize, clean, fits, words, pageCount, script, readingOrder, imageIds, panelsFor, newPage, newId, validId,
  };
})();
