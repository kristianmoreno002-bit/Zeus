/* ==========================================================================
   Zeus · texto con formato de los capítulos (lógica pura, sin pantalla)

   Un capítulo se guarda como una cadena. Hay dos formas, y la lectura distingue una de otra:
     · texto plano (la de siempre, y la que se sigue usando mientras el capítulo no tenga formato);
     · texto con formato: empieza por la marca «<!--zr1-->» y sigue una lista de <p>, con solo
       estas etiquetas: <b> <i> <u> <br> y <span> (color, tamaño en pt y una clase f-… de fuente).

   Lo que se guarda nunca es el HTML del navegador: el editor lo convierte a un modelo propio
   { p: [ { r: [ { t, b, i, u, c, s, f } ] } ] } (párrafos y tramos con formato), y de ese modelo sale
   el texto guardado, el que se dibuja, el .docx, la impresión y el conteo. Leer una cadena también pasa
   por el modelo (con DOMParser, que no ejecuta nada), así que un archivo manipulado no puede traer
   etiquetas, estilos ni direcciones: solo estos siete campos, todos validados.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});

  const PREFIX = '<!--zr1-->';
  const BASE_PT = 12; // el tamaño normal del texto
  const MIN_PT = 6;
  const MAX_PT = 96;
  const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 60, 72];

  /** Las fuentes que se pueden elegir. `stack` es lo que se ve; `docx` es el nombre que se usa en Word. */
  const FONTS = [
    { id: 'serif', name: 'Clásica', stack: "Georgia, 'Times New Roman', serif", first: ['georgia', 'times new roman', 'times'], docx: 'Georgia' },
    { id: 'sans', name: 'Moderna', stack: "'Hanken Grotesk', Arial, sans-serif", first: ['hanken grotesk'], docx: 'Arial' },
    { id: 'display', name: 'Titular', stack: "'Bricolage Grotesque', 'Arial Black', sans-serif", first: ['bricolage grotesque'], docx: 'Trebuchet MS' },
    { id: 'mono', name: 'Máquina de escribir', stack: "'Courier New', Courier, monospace", first: ['courier new', 'courier'], docx: 'Courier New' },
    { id: 'hand', name: 'Manuscrita', stack: "'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive", first: ['segoe print', 'bradley hand', 'comic sans ms'], docx: 'Comic Sans MS' },
  ];
  const DEFAULT_FONT = 'serif';
  const FONT_IDS = FONTS.map((f) => f.id);

  const limits = () => Z.booksDb.limits;
  const isRich = (s) => typeof s === 'string' && s.startsWith(PREFIX);

  /* ---------- Modelo ---------- */

  const emptyFmt = () => ({ b: false, i: false, u: false, c: null, s: null, f: null });
  const sameFmt = (a, b) => a.b === b.b && a.i === b.i && a.u === b.u && a.c === b.c && a.s === b.s && a.f === b.f;
  const fmtOf = (r) => ({ b: !!r.b, i: !!r.i, u: !!r.u, c: r.c || null, s: r.s || null, f: r.f || null });
  const hasFmt = (r) => r.b || r.i || r.u || r.c || r.s || r.f;

  /** Quita lo que no es texto de verdad: controles, el espacio de ancho cero y los espacios duros. */
  const cleanText = (t) => t.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u200B\uFEFF]/g, '').replace(/\u00A0/g, ' ');

  const validHex = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null);
  const validSize = (v) => {
    const n = typeof v === 'number' ? v : parseFloat(v);
    if (!isFinite(n)) return null;
    const pt = Math.round(Math.max(MIN_PT, Math.min(MAX_PT, n)) * 2) / 2;
    return pt === BASE_PT ? null : pt;
  };
  const validFont = (v) => (FONT_IDS.includes(v) && v !== DEFAULT_FONT ? v : null);

  function rgbToHex(css) {
    const m = /rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)(?:[ ,/]+([\d.]+%?))?\s*\)/.exec(css || '');
    if (!m) return validHex(css);
    const hex = (n) => ('0' + Math.max(0, Math.min(255, +n)).toString(16)).slice(-2);
    return '#' + hex(m[1]) + hex(m[2]) + hex(m[3]);
  }

  function fontFromFamily(family) {
    const first = String(family || '').split(',')[0].replace(/["']/g, '').trim().toLowerCase();
    const found = FONTS.find((f) => f.first.includes(first));
    return found ? found.id : null;
  }

  /** Arma un modelo: añade texto con su formato, uniendo tramos contiguos iguales. */
  function Builder() {
    this.doc = { p: [] };
    this.cur = null;
    this.block = null;
  }
  Builder.prototype.para = function () {
    this.cur = { r: [] };
    this.doc.p.push(this.cur);
    if (this.block) this.block.made = true;
    return this.cur;
  };
  Builder.prototype.add = function (text, fmt) {
    if (!text) return;
    const para = this.cur || this.para();
    const last = para.r[para.r.length - 1];
    if (last && sameFmt(fmtOf(last), fmt)) last.t += text;
    else para.r.push({ t: text, b: fmt.b, i: fmt.i, u: fmt.u, c: fmt.c, s: fmt.s, f: fmt.f });
  };
  Builder.prototype.enter = function () {
    const prev = this.block;
    this.cur = null;
    this.block = { made: false, parent: prev };
    return prev;
  };
  Builder.prototype.leave = function (prev, isLeaf) {
    if (isLeaf && !this.block.made) this.para(); // un bloque vacío es una línea en blanco
    if (prev) prev.made = prev.made || this.block.made;
    this.block = prev;
    this.cur = null;
  };

  /* ---------- Texto plano ⇄ modelo ---------- */

  function fromPlain(str) {
    const b = new Builder();
    String(str).replace(/\r\n?/g, '\n').split('\n').forEach((line) => {
      b.para();
      b.add(cleanText(line), emptyFmt());
    });
    return b.doc.p.length ? b.doc : { p: [{ r: [] }] };
  }

  const toPlain = (doc) => doc.p.map((p) => p.r.map((r) => r.t).join('')).join('\n');
  const plainLength = (doc) => doc.p.reduce((n, p) => n + p.r.reduce((m, r) => m + r.t.length, 0), 0) + Math.max(0, doc.p.length - 1);
  const isFormatted = (doc) => doc.p.some((p) => p.r.some((r) => hasFmt(r) || r.t.indexOf('\n') !== -1));

  /* ---------- Cadena guardada → modelo (inerte: no se ejecuta ni se carga nada) ---------- */

  const BLOCK = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote', 'pre', 'ul', 'ol', 'tr', 'table', 'section', 'article']);
  const BLOCK_SELECTOR = Array.from(BLOCK).join(',');
  const SKIP = new Set(['script', 'style', 'template', 'noscript', 'textarea', 'head', 'title', 'iframe', 'object', 'embed', 'svg', 'math', 'select']);

  function hasContentAfter(node) {
    for (let n = node; n; n = n.parentNode) {
      if (n.nodeType === 1 && BLOCK.has(n.tagName.toLowerCase())) return false;
      for (let s = n.nextSibling; s; s = s.nextSibling) {
        if (s.nodeType === 3 && s.nodeValue.replace(/[\u200B\uFEFF\s]/g, '')) return true;
        if (s.nodeType === 1 && (s.tagName === 'BR' || s.textContent.replace(/[\u200B\uFEFF\s]/g, '') || s.querySelector('br'))) return true;
      }
    }
    return false;
  }

  function sizeFromCss(value, current) {
    const m = /^\s*([\d.]+)\s*(pt|px|em|rem|%)\s*$/i.exec(value || '');
    if (!m) return current;
    const n = parseFloat(m[1]);
    const unit = m[2].toLowerCase();
    const pt = unit === 'pt' ? n : unit === 'px' ? n * 0.75 : unit === 'em' ? current * n : unit === 'rem' ? BASE_PT * n : (current * n) / 100;
    return Math.max(MIN_PT, Math.min(MAX_PT, pt));
  }

  /** Formato de un elemento leído de una cadena, partiendo del de su padre. */
  function inertFmt(el, tag, parent) {
    const f = Object.assign({}, parent);
    if (tag === 'b' || tag === 'strong') f.b = true;
    if (tag === 'i' || tag === 'em') f.i = true;
    if (tag === 'u') f.u = true;
    const st = el.style;
    if (st) {
      const w = (st.fontWeight || '').toLowerCase();
      if (w === 'bold' || w === 'bolder' || (/^\d+$/.test(w) && +w >= 600)) f.b = true;
      else if (w === 'normal' || (/^\d+$/.test(w) && +w < 600)) f.b = false;
      const style = (st.fontStyle || '').toLowerCase();
      if (style === 'italic' || style === 'oblique') f.i = true;
      else if (style === 'normal') f.i = false;
      if (/underline/.test(st.textDecorationLine || st.textDecoration || '')) f.u = true;
      const color = rgbToHex(st.color);
      if (color) f.c = color;
      if (st.fontSize) f.s = sizeFromCss(st.fontSize, f.s || BASE_PT);
      const fam = fontFromFamily(st.fontFamily);
      if (fam) f.f = fam;
    }
    // la fuente también puede venir como clase f-… (así se guarda)
    const cls = (el.getAttribute && el.getAttribute('class')) || '';
    cls.split(/\s+/).forEach((name) => {
      if (name.startsWith('f-') && FONT_IDS.includes(name.slice(2))) f.f = name.slice(2);
    });
    return f;
  }

  const normFmt = (f) => ({ b: !!f.b, i: !!f.i, u: !!f.u, c: validHex(f.c), s: validSize(f.s), f: validFont(f.f) });

  function walkInert(node, fmt, b) {
    for (let n = node.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3) {
        b.add(cleanText(n.nodeValue.replace(/[\r\n\t]+/g, ' ')), normFmt(fmt));
        continue;
      }
      if (n.nodeType !== 1) continue;
      const tag = n.tagName.toLowerCase();
      if (SKIP.has(tag)) continue;
      if (tag === 'br') {
        if (hasContentAfter(n)) b.add('\n', normFmt(fmt));
        continue;
      }
      const next = inertFmt(n, tag, fmt);
      if (BLOCK.has(tag)) {
        const prev = b.enter();
        walkInert(n, next, b);
        b.leave(prev, !n.querySelector(BLOCK_SELECTOR));
      } else {
        walkInert(n, next, b);
      }
    }
  }

  /** Cadena guardada (con o sin formato) → modelo. Siempre devuelve un modelo válido con al menos un párrafo. */
  function parse(str) {
    if (typeof str !== 'string' || !str) return { p: [{ r: [] }] };
    if (!isRich(str)) return fromPlain(str);
    const dom = new DOMParser().parseFromString('<!doctype html><html><body>' + str.slice(PREFIX.length) + '</body></html>', 'text/html');
    const b = new Builder();
    const start = emptyFmt();
    start.s = BASE_PT; // el tamaño de partida para los em y %; no se guarda si es el normal
    walkInert(dom.body, start, b);
    return b.doc.p.length ? b.doc : { p: [{ r: [] }] };
  }

  /* ---------- Editor en pantalla → modelo (con los estilos calculados del navegador) ---------- */

  function fromEditor(root) {
    const rootStyle = getComputedStyle(root);
    const baseColor = rootStyle.color;
    const basePx = parseFloat(rootStyle.fontSize) || 16;
    const cache = new Map();

    function fmtFor(el) {
      if (!el || el === root || !root.contains(el)) return { b: false, i: false, u: false, c: null, s: null, f: null, _u: false };
      if (cache.has(el)) return cache.get(el);
      const st = getComputedStyle(el);
      const up = fmtFor(el.parentElement);
      const underline = up._u || /underline/.test(st.textDecorationLine || st.textDecoration || '') || el.tagName === 'U';
      const weight = st.fontWeight === 'bold' ? 700 : parseInt(st.fontWeight, 10);
      const pt = Math.round(((parseFloat(st.fontSize) || basePx) / basePx) * BASE_PT * 2) / 2;
      const color = st.color === baseColor ? null : rgbToHex(st.color);
      const f = {
        b: weight >= 600,
        i: st.fontStyle === 'italic' || st.fontStyle === 'oblique',
        u: underline,
        c: color,
        s: pt === BASE_PT ? null : pt,
        f: fontFromFamily(st.fontFamily),
        _u: underline,
      };
      cache.set(el, f);
      return f;
    }

    const b = new Builder();
    (function walk(node) {
      for (let n = node.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3) {
          const t = cleanText(n.nodeValue);
          if (t) b.add(t, normFmt(fmtFor(n.parentElement)));
          continue;
        }
        if (n.nodeType !== 1) continue;
        const tag = n.tagName.toLowerCase();
        if (SKIP.has(tag) || tag === 'img') continue;
        if (tag === 'br') {
          if (hasContentAfter(n)) b.add('\n', normFmt(fmtFor(n.parentElement)));
          continue;
        }
        if (BLOCK.has(tag)) {
          const prev = b.enter();
          walk(n);
          b.leave(prev, !n.querySelector(BLOCK_SELECTOR));
        } else {
          walk(n);
        }
      }
    })(root);
    return b.doc.p.length ? b.doc : { p: [{ r: [] }] };
  }

  /* ---------- Modelo → cadena guardada ---------- */

  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function runHtml(r) {
    let html = r.t.split('\n').map(esc).join('<br>');
    if (r.u) html = '<u>' + html + '</u>';
    if (r.i) html = '<i>' + html + '</i>';
    if (r.b) html = '<b>' + html + '</b>';
    const style = [];
    if (r.c) style.push('color:' + r.c);
    if (r.s) style.push('font-size:' + r.s + 'pt');
    if (r.f || style.length) html = '<span' + (r.f ? ' class="f-' + r.f + '"' : '') + (style.length ? ' style="' + style.join(';') + '"' : '') + '>' + html + '</span>';
    return html;
  }

  /** Modelo → cadena. Sin ningún formato se guarda como texto plano (más pequeño y legible por versiones anteriores). */
  function serialize(doc) {
    if (!isFormatted(doc)) {
      const plain = toPlain(doc);
      if (!plain.startsWith(PREFIX)) return plain;
    }
    return (
      PREFIX +
      doc.p
        .map((p) => {
          const last = p.r[p.r.length - 1];
          const placeholder = !last || last.t.endsWith('\n');
          return '<p>' + p.r.map(runHtml).join('') + (placeholder ? '<br>' : '') + '</p>';
        })
        .join('')
    );
  }

  /**
   * Quita el formato de los caracteres entre `from` y `to` (se cuentan solo los caracteres de texto: los saltos de
   * párrafo y de línea no ocupan lugar, igual que en una selección del navegador). Cambia `doc` y lo devuelve.
   */
  function clearRange(doc, from, to) {
    let pos = 0;
    doc.p.forEach((p) => {
      const out = [];
      const push = (t, r, clear) => {
        if (!t) return;
        const f = clear ? emptyFmt() : fmtOf(r);
        const last = out[out.length - 1];
        if (last && sameFmt(fmtOf(last), f)) last.t += t;
        else out.push({ t, b: f.b, i: f.i, u: f.u, c: f.c, s: f.s, f: f.f });
      };
      p.r.forEach((r) => {
        let seg = '';
        let segIn = null;
        for (let i = 0; i < r.t.length; i++) {
          const ch = r.t[i];
          const inside = pos >= from && pos < to;
          if (segIn !== null && inside !== segIn) {
            push(seg, r, segIn);
            seg = '';
          }
          segIn = inside;
          seg += ch;
          if (ch !== '\n') pos++;
        }
        push(seg, r, segIn);
      });
      p.r = out;
    });
    return doc;
  }

  /* ---------- Límites y datos que vienen de fuera ---------- */

  /** Recorta el modelo a `max` caracteres de texto (contando un salto por párrafo). */
  function truncate(doc, max) {
    if (plainLength(doc) <= max) return doc;
    let left = max;
    const out = { p: [] };
    for (let i = 0; i < doc.p.length && left >= 0; i++) {
      if (i > 0) left -= 1;
      if (left < 0) break;
      const para = { r: [] };
      for (const r of doc.p[i].r) {
        if (left <= 0) break;
        const t = r.t.slice(0, left);
        left -= t.length;
        para.r.push(Object.assign({}, r, { t }));
      }
      out.p.push(para);
    }
    return out.p.length ? out : { p: [{ r: [] }] };
  }

  /**
   * Cadena que llega de fuera (copia de seguridad, otro dispositivo): se pasa por el modelo, así solo quedan
   * campos válidos, y se recorta a los límites. Un texto plano solo se recorta.
   */
  // Un capítulo de historieta se guarda en el mismo almacén: aquí solo se reconoce y se pasa a Z.comic
  const comic = (str) => !!Z.comic && Z.comic.isDoc(str);

  function clean(str) {
    if (typeof str !== 'string') return '';
    if (comic(str)) return Z.comic.clean(str);
    const L = limits();
    if (!isRich(str)) return str.slice(0, L.chars);
    if (str.length > L.markup * 2) str = str.slice(0, L.markup * 2); // no se analiza algo enorme
    const doc = truncate(parse(str), L.chars);
    const out = serialize(doc);
    return out.length > L.markup ? toPlain(doc) : out;
  }

  /** ¿Se puede guardar? El texto plano que se pasa de largo se recorta; con formato, lo guardado tiene un tope de tamaño. */
  const fits = (str) => (comic(str) ? Z.comic.fits(str) : typeof str === 'string' && (!isRich(str) || str.length <= limits().markup));

  /** Texto plano de una cadena guardada. */
  const plainOf = (str) => (comic(str) ? Z.comic.script(Z.comic.parse(str), false) : isRich(str) ? toPlain(parse(str)) : typeof str === 'string' ? str : '');

  const countWords = (text) => (text.match(/\S+/g) || []).length;
  /** Palabras de una cadena guardada. */
  const words = (str) => (comic(str) ? Z.comic.words(str) : countWords(plainOf(str)));

  /* ---------- Modelo → elementos de la página ---------- */

  /** CSS del tamaño en pantalla: pt multiplicado por --rt-zoom (la hoja del editor lo define; al imprimir vale 1). */
  const cssSize = (pt) => 'calc(var(--rt-zoom, 1) * ' + pt + 'pt)';

  /** Elementos de un tramo. */
  function runNode(r) {
    const frag = document.createDocumentFragment();
    r.t.split('\n').forEach((line, i) => {
      if (i) frag.append(document.createElement('br'));
      if (line) frag.append(document.createTextNode(line));
    });
    let node = frag;
    const wrap = (tag) => {
      const el = document.createElement(tag);
      el.append(node);
      node = el;
    };
    if (r.u) wrap('u');
    if (r.i) wrap('i');
    if (r.b) wrap('b');
    if (r.c || r.s || r.f) {
      const span = document.createElement('span');
      if (r.f && FONT_IDS.includes(r.f)) span.className = 'f-' + r.f;
      if (validHex(r.c)) span.style.color = r.c;
      if (r.s) span.style.fontSize = cssSize(r.s);
      span.append(node);
      node = span;
    }
    return node;
  }

  function paragraphNode(p) {
    const el = document.createElement('p');
    p.r.forEach((r) => el.append(runNode(r)));
    const last = p.r[p.r.length - 1];
    if (!last || last.t.endsWith('\n')) el.append(document.createElement('br'));
    return el;
  }

  /** Dibuja el modelo dentro de un contenedor (reemplaza lo que tuviera). */
  function render(doc, container) {
    const frag = document.createDocumentFragment();
    doc.p.forEach((p) => frag.append(paragraphNode(p)));
    container.replaceChildren(frag);
  }

  Z.richText = {
    PREFIX, BASE_PT, MIN_PT, MAX_PT, SIZES, FONTS, DEFAULT_FONT,
    isRich, parse, serialize, fromEditor, fromPlain, toPlain, plainLength, isFormatted, truncate, clearRange, clean, fits, plainOf, words, countWords, render,
    validHex, validSize, fontFromFamily, rgbToHex, cssSize,
  };
})();
