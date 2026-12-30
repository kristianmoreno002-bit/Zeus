/* ==========================================================================
   Zeus · editor de historietas, cómics y manga
   Una página es un lienzo SVG con viñetas, imágenes, una capa de dibujo y globos de texto.
   Herramientas: Seleccionar (mover, cambiar de tamaño, apuntar la cola de un globo), Lápiz,
   Borrador y Mano (para desplazarse con el dedo). Las imágenes se eligen de la galería o los
   archivos, se pegan (Ctrl+V) o se arrastran, y se guardan reducidas en IndexedDB.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon } = Z.ui;
  const C = Z.comic;
  const R = Z.comicRender;
  const UNDO_LIMIT = 40;
  const WIDTH_NAMES = ['Fino', 'Medio', 'Grueso'];

  /* ---------- Imágenes: se reducen y se guardan aparte ---------- */

  async function decode(file) {
    if (window.createImageBitmap) {
      try {
        const bmp = await createImageBitmap(file);
        return { src: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close && bmp.close() };
      } catch (e) {
        /* se prueba con <img> */
      }
    }
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => resolve({ src: img, w: img.naturalWidth, h: img.naturalHeight, close: () => URL.revokeObjectURL(url) });
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('No se pudo leer esa imagen.'));
      };
      img.src = url;
    });
  }

  function hasAlpha(src, w, h) {
    const c = document.createElement('canvas');
    c.width = 48;
    c.height = Math.max(1, Math.round((48 * h) / w));
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(src, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
    return false;
  }

  /** Devuelve { data (data URL), w, h } con la imagen reducida; lanza un Error con un mensaje claro si no se puede. */
  async function shrink(file) {
    if (!/^image\//.test(file.type || '')) throw new Error('Ese archivo no es una imagen.');
    if (file.size > 30e6) throw new Error('La imagen pesa demasiado (máximo 30 MB).');
    const img = await decode(file);
    try {
      if (!img.w || !img.h) throw new Error('No se pudo leer esa imagen.');
      const alpha = file.type !== 'image/jpeg' && hasAlpha(img.src, img.w, img.h);
      let scale = Math.min(1, C.LIMITS.imageSide / Math.max(img.w, img.h));
      let quality = 0.82;
      for (let attempt = 0; attempt < 6; attempt++) {
        const w = Math.max(1, Math.round(img.w * scale));
        const hh = Math.max(1, Math.round(img.h * scale));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = hh;
        const g = c.getContext('2d');
        if (!alpha) {
          g.fillStyle = '#ffffff';
          g.fillRect(0, 0, w, hh);
        }
        g.drawImage(img.src, 0, 0, w, hh);
        const data = c.toDataURL(alpha ? 'image/png' : 'image/jpeg', quality);
        if (data.length <= C.LIMITS.imageChars) return { data, w, h: hh };
        if (!alpha && quality > 0.5) quality -= 0.12;
        else scale *= 0.8;
      }
      throw new Error('La imagen es demasiado pesada incluso reducida. Prueba con otra.');
    } finally {
      img.close();
    }
  }

  const isTyping = (el) => !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
  const clone = (o) => JSON.parse(JSON.stringify(o));

  /**
   * create({ kindId, onChange }) → { node, surface, load(str), string(), stats(), destroy(), … }
   * onChange se llama cada vez que cambia algo que hay que guardar.
   */
  function create(opts) {
    const kind = C.kind(opts.kindId);
    const size = kind.page || { w: 800, h: 1200 };
    let doc = C.emptyDoc();
    let cur = 0;
    let sel = null;
    let tool = 'select';
    const pen = { c: null, w: C.PEN_WIDTHS[1] };
    let undo = [];
    let redo = [];
    let images = new Map();
    let svgEl = null;
    let drag = null;
    let editable = false;
    let lastTextSnap = 0;
    let destroyed = false;
    let loaded = false;
    const uid = R.newUid();

    const page = () => doc.pages[cur] || null;
    const find = (id) => (page() ? page().els.find((e) => e.id === id) || null : null);
    const selected = () => (sel ? find(sel) : null);
    const state = () => JSON.stringify({ doc: C.serialize(doc), cur });
    const limit = (msg) => Z.ui.toast(msg);

    /* ---------- Deshacer y rehacer ---------- */

    const stage = h('div', { class: 'cm__stage', id: 'cm-stage', tabindex: '0', 'aria-label': 'Página de la historieta. Con las flechas mueves lo seleccionado; Supr lo elimina.' });
    const side = h('div', { class: 'cm__side', id: 'cm-side' });
    const strip = h('div', { class: 'cm__pages', role: 'group', 'aria-label': 'Páginas' });
    const statusLine = h('p', { class: 'cm__status', id: 'cm-status', role: 'status' });

    function snapshot() {
      undo.push(state());
      if (undo.length > UNDO_LIMIT) undo.shift();
      redo = [];
      paintHistory();
    }

    function restore(str) {
      const s = JSON.parse(str);
      doc = C.parse(s.doc);
      cur = Math.min(s.cur, Math.max(0, doc.pages.length - 1));
      sel = null;
      renderAll();
      changed();
    }

    const undoBtn = h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'cm-undo', title: 'Deshacer', disabled: true, onclick: () => step(undo, redo) }, icon('undo'), h('span', { class: 'cm__lbl' }, 'Deshacer'));
    const redoBtn = h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'cm-redo', title: 'Rehacer', disabled: true, onclick: () => step(redo, undo) }, icon('redo'), h('span', { class: 'cm__lbl' }, 'Rehacer'));
    function step(from, to) {
      const last = from.pop();
      if (!last) return;
      to.push(state());
      restore(last);
      paintHistory();
    }
    function paintHistory() {
      undoBtn.disabled = !undo.length || !editable;
      redoBtn.disabled = !redo.length || !editable;
    }

    function changed() {
      if (opts.onChange) opts.onChange();
    }

    /* ---------- Pintar ---------- */

    function renderPage() {
      const p = page();
      if (!p) {
        stage.replaceChildren();
        svgEl = null;
        return;
      }
      svgEl = R.buildPage(p, { size, images, uid });
      svgEl.setAttribute('aria-label', 'Página ' + (cur + 1) + ' de ' + doc.pages.length);
      svgEl.classList.add('cm-tool-' + tool);
      svgEl.addEventListener('pointerdown', onDown);
      svgEl.addEventListener('pointermove', onMove);
      svgEl.addEventListener('pointerup', onUp);
      svgEl.addEventListener('pointercancel', onUp);
      svgEl.addEventListener('dblclick', onDouble);
      stage.replaceChildren(svgEl);
      paintSel();
    }

    function renderAll() {
      renderPage();
      paintPages();
      paintSide();
      paintHistory();
    }

    const scale = () => (svgEl ? size.w / svgEl.getBoundingClientRect().width || 1 : 1);

    function pt(e) {
      const p = svgEl.createSVGPoint();
      p.x = e.clientX;
      p.y = e.clientY;
      const q = p.matrixTransform(svgEl.getScreenCTM().inverse());
      return { x: q.x, y: q.y };
    }

    /** Marco y asas de lo seleccionado. */
    function paintSel() {
      if (!svgEl) return;
      const old = svgEl.querySelector('.cm-sel');
      if (old) old.remove();
      const el = selected();
      if (!el || tool !== 'select') return;
      const k = scale();
      const r = 9 * k;
      const g = R.svg('g', { class: 'cm-sel' });
      g.append(R.svg('rect', { x: el.x, y: el.y, width: el.w, height: el.h, fill: 'none', stroke: '#2563eb', 'stroke-width': 2 * k, 'stroke-dasharray': 8 * k + ' ' + 5 * k, 'pointer-events': 'none' }));
      [['nw', el.x, el.y], ['ne', el.x + el.w, el.y], ['sw', el.x, el.y + el.h], ['se', el.x + el.w, el.y + el.h]].forEach(([name, x, y]) =>
        g.append(R.svg('circle', { cx: x, cy: y, r, fill: '#ffffff', stroke: '#2563eb', 'stroke-width': 2.5 * k, 'data-h': name, class: 'cm-handle' }))
      );
      if (el.t === 'b' && (el.k === 'habla' || el.k === 'susurro' || el.k === 'pensar')) {
        const tip = R.tailTip(el);
        g.append(R.svg('path', { d: 'M' + tip.x + ' ' + (tip.y - r * 1.5) + 'L' + (tip.x + r * 1.5) + ' ' + tip.y + 'L' + tip.x + ' ' + (tip.y + r * 1.5) + 'L' + (tip.x - r * 1.5) + ' ' + tip.y + 'Z', fill: '#f59e0b', stroke: '#111', 'stroke-width': 2 * k, 'data-h': 'tail', class: 'cm-handle' }));
      }
      svgEl.append(g);
    }

    /** Cambia solo el dibujo de un elemento (los globos y viñetas se rehacen; las imágenes pesadas no se tocan al arrastrar). */
    function rebuild(el) {
      const old = svgEl.querySelector('[data-id="' + el.id + '"]');
      if (!old) return renderPage();
      old.replaceWith(R.buildEl(el, { size, images, uid }));
    }

    function patchGeometry(el) {
      const g = svgEl.querySelector('[data-id="' + el.id + '"]');
      if (!g) return;
      if (el.t === 'b') return rebuild(el);
      g.querySelectorAll('rect, image').forEach((n) => {
        n.setAttribute('x', el.x);
        n.setAttribute('y', el.y);
        n.setAttribute('width', el.w);
        n.setAttribute('height', el.h);
      });
    }

    /* ---------- Selección ---------- */

    function select(id) {
      if (sel === id) return;
      sel = id;
      paintSel();
      paintSide();
    }

    /* ---------- Ratón, lápiz y dedo ---------- */

    function onDown(e) {
      if (!editable || tool === 'pan') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const p = page();
      if (!p) return;
      const at = pt(e);
      if (tool === 'pen') {
        const used = p.ink.reduce((n, s) => n + s.p.length / 2, 0);
        if (p.ink.length >= C.LIMITS.strokes || used >= C.LIMITS.points) {
          setStatus('El dibujo de esta página está lleno: borra trazos o usa otra página.');
          return;
        }
        e.preventDefault();
        svgEl.setPointerCapture(e.pointerId);
        const stroke = { c: pen.c, w: pen.w, p: [Math.round(at.x), Math.round(at.y)] };
        const node = R.inkNode(stroke);
        svgEl.querySelector('.cm-ink').append(node);
        drag = { mode: 'pen', stroke, node, before: state(), base: used };
        return;
      }
      if (tool === 'eraser') {
        e.preventDefault();
        svgEl.setPointerCapture(e.pointerId);
        drag = { mode: 'erase', before: state(), changed: false };
        erase(at);
        return;
      }
      const handle = e.target.closest ? e.target.closest('[data-h]') : null;
      const el = selected();
      if (handle && el) {
        e.preventDefault();
        svgEl.setPointerCapture(e.pointerId);
        drag = { mode: handle.dataset.h === 'tail' ? 'tail' : 'resize', handle: handle.dataset.h, el, start: at, orig: clone(el), before: state(), moved: false };
        return;
      }
      const g = e.target.closest ? e.target.closest('[data-id]') : null;
      if (!g) {
        select(null);
        return;
      }
      e.preventDefault();
      select(g.dataset.id);
      stage.focus({ preventScroll: true });
      const target = find(g.dataset.id);
      svgEl.setPointerCapture(e.pointerId);
      drag = { mode: 'move', el: target, start: at, orig: clone(target), before: state(), moved: false, node: g };
    }

    function onMove(e) {
      if (!drag) return;
      const at = pt(e);
      if (drag.mode === 'pen') {
        const pts = drag.stroke.p;
        if (pts.length / 2 >= C.LIMITS.strokePoints || drag.base + pts.length / 2 >= C.LIMITS.points) return;
        const x = Math.round(at.x);
        const y = Math.round(at.y);
        if (Math.hypot(x - pts[pts.length - 2], y - pts[pts.length - 1]) < 2) return;
        pts.push(x, y);
        drag.node.setAttribute('d', R.pathOf(pts));
        return;
      }
      if (drag.mode === 'erase') {
        erase(at);
        return;
      }
      const dx = Math.round(at.x - drag.start.x);
      const dy = Math.round(at.y - drag.start.y);
      const el = drag.el;
      if (!drag.moved && Math.hypot(dx, dy) < 3 * scale()) return;
      drag.moved = true;
      if (drag.mode === 'move') {
        el.x = drag.orig.x + dx;
        el.y = drag.orig.y + dy;
        if (el.tail) el.tail = { x: drag.orig.tail.x + dx, y: drag.orig.tail.y + dy };
        if (el.t === 'b') rebuild(el);
        else drag.node.setAttribute('transform', 'translate(' + dx + ' ' + dy + ')');
      } else if (drag.mode === 'tail') {
        el.tail = { x: Math.round(drag.orig.tail ? drag.orig.tail.x + dx : at.x), y: Math.round(drag.orig.tail ? drag.orig.tail.y + dy : at.y) };
        rebuild(el);
      } else if (drag.mode === 'resize') {
        const o = drag.orig;
        let x1 = o.x;
        let y1 = o.y;
        let x2 = o.x + o.w;
        let y2 = o.y + o.h;
        if (drag.handle.includes('w')) x1 = Math.min(o.x + dx, x2 - C.LIMITS.min);
        if (drag.handle.includes('e')) x2 = Math.max(o.x + o.w + dx, x1 + C.LIMITS.min);
        if (drag.handle.includes('n')) y1 = Math.min(o.y + dy, y2 - C.LIMITS.min);
        if (drag.handle.includes('s')) y2 = Math.max(o.y + o.h + dy, y1 + C.LIMITS.min);
        el.x = x1;
        el.y = y1;
        el.w = x2 - x1;
        el.h = y2 - y1;
        patchGeometry(el);
      }
      paintSelOnly();
    }

    function paintSelOnly() {
      const g = svgEl.querySelector('.cm-sel');
      if (g) {
        // Durante el arrastre la capa de asas sigue al elemento sin rehacerse entera
        const el = selected();
        if (el && drag && drag.node && drag.mode === 'move' && el.t !== 'b') {
          g.setAttribute('transform', drag.node.getAttribute('transform'));
          return;
        }
      }
      paintSel();
    }

    function onUp(e) {
      if (!drag) return;
      const d = drag;
      drag = null;
      if (svgEl.hasPointerCapture && svgEl.hasPointerCapture(e.pointerId)) svgEl.releasePointerCapture(e.pointerId);
      if (e.type === 'pointercancel') {
        if (d.mode === 'pen') d.node.remove();
        else if (d.moved) restoreSnapshotOnly(d.before);
        return;
      }
      if (d.mode === 'pen') {
        undo.push(d.before);
        if (undo.length > UNDO_LIMIT) undo.shift();
        redo = [];
        page().ink.push(d.stroke);
        changed();
        paintHistory();
        return;
      }
      if (d.mode === 'erase') {
        if (d.changed) {
          undo.push(d.before);
          if (undo.length > UNDO_LIMIT) undo.shift();
          redo = [];
          changed();
          paintHistory();
        }
        return;
      }
      if (!d.moved) return;
      undo.push(d.before);
      if (undo.length > UNDO_LIMIT) undo.shift();
      redo = [];
      const el = d.el;
      if (el.t === 'b') RenderFit(el);
      renderPage();
      paintSide();
      changed();
      paintHistory();
    }

    function restoreSnapshotOnly(str) {
      const s = JSON.parse(str);
      doc = C.parse(s.doc);
      renderAll();
    }

    function RenderFit(el) {
      R.fitBalloon(el);
    }

    function erase(at) {
      const p = page();
      const k = 14;
      const near = (s) => {
        const pts = s.p.length === 2 ? s.p.concat(s.p) : s.p;
        for (let i = 0; i + 3 < pts.length; i += 2) {
          const ax = pts[i];
          const ay = pts[i + 1];
          const dx = pts[i + 2] - ax;
          const dy = pts[i + 3] - ay;
          const len2 = dx * dx + dy * dy;
          const t = len2 ? Math.max(0, Math.min(1, ((at.x - ax) * dx + (at.y - ay) * dy) / len2)) : 0;
          if (Math.hypot(at.x - (ax + t * dx), at.y - (ay + t * dy)) <= s.w / 2 + k) return true;
        }
        return false;
      };
      const keep = p.ink.filter((s) => !near(s));
      if (keep.length === p.ink.length) return;
      p.ink = keep;
      drag.changed = true;
      const layer = svgEl.querySelector('.cm-ink');
      layer.replaceChildren(...keep.map(R.inkNode));
    }

    function onDouble(e) {
      const g = e.target.closest ? e.target.closest('[data-id]') : null;
      if (!g || !editable) return;
      const el = find(g.dataset.id);
      if (el && el.t === 'b') {
        select(el.id);
        const ta = side.querySelector('#cm-text');
        if (ta) ta.focus();
      }
    }

    function setStatus(msg) {
      statusLine.textContent = msg;
      clearTimeout(setStatus.t);
      if (msg) setStatus.t = setTimeout(() => (statusLine.textContent = ''), 6000);
    }

    /* ---------- Acciones sobre la página ---------- */

    /** Hace un cambio con su punto de «deshacer». */
    function edit(fn, opts2) {
      const p = page();
      if (!p) return;
      snapshot();
      fn(p);
      changed();
      if (!opts2 || !opts2.keepSide) paintSide();
      renderPage();
      paintPages();
    }

    function room(n) {
      if (page().els.length + (n || 1) > C.LIMITS.els) {
        limit('Una página admite hasta ' + C.LIMITS.els + ' elementos. Pasa algo a otra página.');
        return false;
      }
      return true;
    }

    function addPanels(layoutId) {
      const cells = layoutId === 'una' ? [{ t: 'p', id: C.newId('v'), x: Math.round(size.w / 2 - 190), y: Math.round(size.h / 2 - 140), w: 380, h: 280, img: null, fit: 'cover', bg: null, bw: 4 }] : C.panelsFor(layoutId, size);
      if (!cells.length || !room(cells.length)) return;
      edit((p) => {
        // Las viñetas van antes que los globos para que no tapen el texto
        const firstBalloon = p.els.findIndex((e) => e.t === 'b');
        p.els.splice(firstBalloon < 0 ? p.els.length : firstBalloon, 0, ...cells);
        sel = cells[0].id;
      });
    }

    function addBalloon(k) {
      if (!room()) return;
      const wide = k === 'caja' || k === 'texto';
      const w = k === 'grito' ? 300 : wide ? 380 : 300;
      const hh = k === 'grito' ? 200 : wide ? 110 : 170;
      const panel = selected() && selected().t === 'p' ? selected() : null;
      const count = page().els.filter((e) => e.t === 'b').length;
      const cx = panel ? panel.x + panel.w / 2 : size.w / 2;
      const cy = panel ? panel.y + panel.h / 2 : size.h / 2;
      const off = (count % 5) * 36;
      const x = Math.round(Math.min(Math.max(0, cx - w / 2 + off), size.w - w));
      const y = Math.round(Math.min(Math.max(0, cy - hh / 2 + off), size.h - hh));
      const el = {
        t: 'b', id: C.newId('g'), x, y, w, h: hh, k,
        tail: k === 'habla' || k === 'susurro' || k === 'pensar' ? { x: Math.round(x + w * 0.3), y: Math.round(y + hh + 70) } : null,
        text: '', size: 30, f: 'comic', b: k === 'grito', fill: null,
      };
      edit((p) => {
        p.els.push(el);
        sel = el.id;
      });
      const ta = side.querySelector('#cm-text');
      if (ta) ta.focus();
    }

    function patch(el, props, keepSide) {
      edit(() => Object.assign(el, props), { keepSide });
      if (el.t === 'b' && R.fitBalloon(el)) renderPage();
    }

    function remove(el) {
      edit((p) => {
        p.els = p.els.filter((e) => e !== el);
        sel = null;
      });
    }

    function duplicate(el) {
      if (!room()) return;
      const copy = clone(el);
      copy.id = C.newId('d');
      copy.x += 30;
      copy.y += 30;
      if (copy.tail) copy.tail = { x: copy.tail.x + 30, y: copy.tail.y + 30 };
      edit((p) => {
        p.els.splice(p.els.indexOf(el) + 1, 0, copy);
        sel = copy.id;
      });
    }

    function order(el, dir) {
      edit((p) => {
        p.els.splice(p.els.indexOf(el), 1);
        if (dir > 0) p.els.push(el);
        else p.els.unshift(el);
      });
    }

    /* ---------- Imágenes ---------- */

    async function addImages(files, to) {
      const list = Array.from(files).filter((f) => /^image\//.test(f.type || ''));
      if (!list.length) {
        setStatus('Eso no parece una imagen.');
        return;
      }
      if (!editable) return;
      for (const file of list) {
        try {
          setStatus('Preparando la imagen…');
          const img = await shrink(file);
          const id = C.newId('im');
          await Z.booksDb.putImage(id, img.data);
          images.set(id, img.data);
          placeImage(id, img.w, img.h, to);
          to = null; // solo la primera imagen reemplaza; las demás van a viñetas vacías
          setStatus('');
        } catch (err) {
          setStatus(err && err.message ? err.message : 'No se pudo añadir la imagen.');
          return;
        }
      }
    }

    /** Adónde va una imagen nueva: a la viñeta o imagen que se pidió cambiar (`to`); si no, a la viñeta
        seleccionada que esté vacía; si no, a la primera viñeta vacía; y si no hay, queda suelta. */
    function placeImage(id, w, hh, to) {
      const p = page();
      const asked = to ? p.els.find((e) => e.id === to && (e.t === 'p' || e.t === 'i')) : null;
      const chosen = selected();
      const target = asked || (chosen && chosen.t === 'p' && !chosen.img && chosen) || p.els.find((e) => e.t === 'p' && !e.img);
      if (target) {
        edit(() => {
          target.img = id;
          sel = target.id;
        });
        return;
      }
      if (!room()) return;
      const k = Math.min(1, (size.w * 0.6) / w, (size.h * 0.6) / hh);
      const el = { t: 'i', id: C.newId('i'), x: 0, y: 0, w: Math.round(w * k), h: Math.round(hh * k), img: id };
      el.x = Math.round((size.w - el.w) / 2);
      el.y = Math.round((size.h - el.h) / 2);
      edit((pg) => {
        const firstBalloon = pg.els.findIndex((e) => e.t === 'b');
        pg.els.splice(firstBalloon < 0 ? pg.els.length : firstBalloon, 0, el);
        sel = el.id;
      });
    }

    let pickFor = null; // elemento al que se le cambia la imagen (botón «Cambiar imagen»)
    const fileInput = h('input', {
      type: 'file', accept: 'image/*', multiple: true, hidden: true, id: 'cm-file',
      onchange: () => {
        const files = Array.from(fileInput.files);
        const to = pickFor;
        pickFor = null;
        fileInput.value = '';
        addImages(files, to);
      },
    });

    async function pasteButton() {
      if (!navigator.clipboard || !navigator.clipboard.read) {
        setStatus('Este navegador no deja pegar con el botón: usa Ctrl+V (o Cmd+V) con la página abierta.');
        return;
      }
      try {
        const items = await navigator.clipboard.read();
        const files = [];
        for (const item of items) {
          const type = item.types.find((t) => t.startsWith('image/'));
          if (type) files.push(new File([await item.getType(type)], 'pegada', { type }));
        }
        if (!files.length) setStatus('No hay ninguna imagen copiada.');
        else addImages(files);
      } catch (e) {
        setStatus('No se pudo leer el portapapeles. Usa Ctrl+V (o Cmd+V) con la página abierta.');
      }
    }

    function onPaste(e) {
      if (destroyed || !editable || !stage.isConnected || isTyping(e.target)) return;
      const files = Array.from((e.clipboardData && e.clipboardData.files) || []).filter((f) => /^image\//.test(f.type));
      if (!files.length) return;
      e.preventDefault();
      addImages(files);
    }
    document.addEventListener('paste', onPaste);

    stage.addEventListener('dragover', (e) => {
      if (editable && e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) e.preventDefault();
    });
    stage.addEventListener('drop', (e) => {
      const files = e.dataTransfer && e.dataTransfer.files;
      if (!files || !files.length) return;
      e.preventDefault();
      if (editable && svgEl) {
        // Si se suelta sobre una viñeta, esa viñeta recibe la imagen
        const at = pt(e);
        const p = page();
        const hit = p && p.els.slice().reverse().find((el) => el.t === 'p' && at.x >= el.x && at.x <= el.x + el.w && at.y >= el.y && at.y <= el.y + el.h);
        if (hit) sel = hit.id;
        addImages(files, hit && hit.id);
        return;
      }
      addImages(files);
    });

    /* ---------- Teclado ---------- */

    stage.addEventListener('keydown', (e) => {
      if (!editable) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        step(e.shiftKey ? redo : undo, e.shiftKey ? undo : redo);
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        step(redo, undo);
        return;
      }
      const el = selected();
      if (!el) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        remove(el);
      } else if (e.key === 'Escape') {
        select(null);
      } else if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        const n = e.shiftKey ? 20 : 4;
        const dx = e.key === 'ArrowLeft' ? -n : e.key === 'ArrowRight' ? n : 0;
        const dy = e.key === 'ArrowUp' ? -n : e.key === 'ArrowDown' ? n : 0;
        const now = Date.now();
        if (now - lastTextSnap > 700) snapshot();
        lastTextSnap = now;
        el.x += dx;
        el.y += dy;
        if (el.tail) el.tail = { x: el.tail.x + dx, y: el.tail.y + dy };
        rebuild(el);
        paintSel();
        changed();
      }
    });

    /* ---------- Páginas ---------- */

    function addPage() {
      if (doc.pages.length >= C.LIMITS.pages) return limit('Un capítulo admite hasta ' + C.LIMITS.pages + ' páginas.');
      snapshot();
      doc.pages.push(C.newPage(opts.kindId));
      cur = doc.pages.length - 1;
      sel = null;
      renderAll();
      changed();
    }

    function duplicatePage() {
      if (doc.pages.length >= C.LIMITS.pages) return limit('Un capítulo admite hasta ' + C.LIMITS.pages + ' páginas.');
      snapshot();
      const copy = clone(page());
      copy.id = C.newId('pg');
      copy.els.forEach((e) => (e.id = C.newId('d')));
      doc.pages.splice(cur + 1, 0, copy);
      cur += 1;
      sel = null;
      renderAll();
      changed();
    }

    async function deletePage() {
      const p = page();
      if (!p) return;
      if (p.els.length || p.ink.length) {
        const ok = await Z.ui.confirm({ title: 'Eliminar la página ' + (cur + 1), message: 'Se quitará la página con todo lo que tiene. Puedes recuperarla enseguida con «Deshacer».', confirmLabel: 'Eliminar página', danger: true });
        if (!ok) return;
      }
      snapshot();
      doc.pages.splice(cur, 1);
      if (!doc.pages.length) doc.pages.push(C.newPage(opts.kindId));
      cur = Math.min(cur, doc.pages.length - 1);
      sel = null;
      renderAll();
      changed();
    }

    function movePage(dir) {
      const j = cur + dir;
      if (j < 0 || j >= doc.pages.length) return;
      snapshot();
      const [p] = doc.pages.splice(cur, 1);
      doc.pages.splice(j, 0, p);
      cur = j;
      renderAll();
      changed();
    }

    function gotoPage(i) {
      cur = i;
      sel = null;
      renderAll();
      stage.scrollTop = 0;
    }

    function clearPage() {
      edit((p) => {
        p.els = [];
        p.ink = [];
        sel = null;
      });
    }

    function paintPages() {
      strip.replaceChildren(
        ...doc.pages.map((p, i) =>
          h('button', { class: 'cm__page-btn', type: 'button', 'aria-current': i === cur ? 'page' : null, 'aria-label': 'Página ' + (i + 1), 'data-page': i, onclick: () => gotoPage(i) }, String(i + 1))
        ),
        h('button', { class: 'cm__page-btn cm__page-btn--add', type: 'button', id: 'cm-add-page', disabled: !editable, 'aria-label': 'Añadir una página', onclick: addPage }, icon('plus'))
      );
    }

    async function downloadPng() {
      const p = page();
      if (!p) return;
      try {
        const blob = await R.toPng(p, { size, images }, 1.5);
        const url = URL.createObjectURL(blob);
        const a = h('a', { href: url, download: 'pagina-' + (cur + 1) + '.png' });
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      } catch (e) {
        setStatus('No se pudo crear la imagen de la página.');
      }
    }

    /* ---------- Barra de herramientas ---------- */

    const TOOLS = [['select', 'Seleccionar', 'pointer'], ['pen', 'Lápiz', 'brush'], ['eraser', 'Borrador', 'eraser'], ['pan', 'Desplazar', 'move']];
    const toolBtns = TOOLS.map(([id, label, ico]) =>
      h('button', { class: 'segmented__btn', type: 'button', 'data-tool': id, 'aria-pressed': String(id === tool), onclick: () => setTool(id) }, icon(ico), h('span', { class: 'cm__lbl' }, label))
    );

    function setTool(id) {
      tool = id;
      toolBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === id)));
      if (svgEl) {
        svgEl.setAttribute('class', 'cm-page cm-tool-' + id);
      }
      paintSel();
      paintSide();
    }

    const resetSelect = (s) => (s.value = '');
    const layoutSelect = h(
      'select', { class: 'select cm__add', id: 'cm-layout', 'aria-label': 'Añadir viñetas', onchange: () => { const v = layoutSelect.value; resetSelect(layoutSelect); if (v) addPanels(v); } },
      h('option', { value: '' }, 'Añadir viñetas…'),
      h('option', { value: 'una' }, 'Una viñeta suelta'),
      C.LAYOUTS.filter((l) => l.cells.length).map((l) => h('option', { value: l.id }, l.name))
    );
    const balloonSelect = h(
      'select', { class: 'select cm__add', id: 'cm-balloon', 'aria-label': 'Añadir globo o cuadro de texto', onchange: () => { const v = balloonSelect.value; resetSelect(balloonSelect); if (v) addBalloon(v); } },
      h('option', { value: '' }, 'Añadir globo o texto…'),
      C.BALLOONS.map((b) => h('option', { value: b.id }, b.name + ' · ' + b.hint))
    );

    const zoomSelect = h(
      'select',
      {
        class: 'select cm__add', id: 'cm-zoom', 'aria-label': 'Ampliación de la página',
        onchange: () => {
          stage.style.setProperty('--cm-zoom', zoomSelect.value);
          paintSel();
        },
      },
      [['1', 'Ajustar a la pantalla'], ['1.5', 'Ampliar 150 %'], ['2', 'Ampliar 200 %'], ['3', 'Ampliar 300 %']].map(([v, l]) => h('option', { value: v }, l))
    );

    const bar = h(
      'div',
      { class: 'cm__bar' },
      h('div', { class: 'segmented cm__tools', role: 'group', 'aria-label': 'Herramienta' }, toolBtns),
      layoutSelect,
      balloonSelect,
      h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'cm-image', title: 'Imagen', onclick: () => { pickFor = null; fileInput.click(); } }, icon('image'), h('span', { class: 'cm__lbl' }, 'Imagen')),
      h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'cm-paste', title: 'Pegar imagen', onclick: pasteButton }, icon('copy'), h('span', { class: 'cm__lbl' }, 'Pegar imagen')),
      undoBtn,
      redoBtn,
      zoomSelect,
      fileInput
    );

    const pageBar = h(
      'div',
      { class: 'cm__pagebar' },
      strip,
      h(
        'div',
        { class: 'cm__pageact' },
        h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'cm-left', 'aria-label': 'Mover la página hacia atrás', onclick: () => movePage(-1) }, icon('chevron-left')),
        h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'cm-right', 'aria-label': 'Mover la página hacia adelante', onclick: () => movePage(1) }, icon('chevron-right')),
        h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'cm-dup-page', title: 'Duplicar página', onclick: duplicatePage }, icon('copy'), h('span', { class: 'cm__lbl' }, 'Duplicar página')),
        h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'cm-clear', title: 'Vaciar página', onclick: clearPage }, icon('eraser'), h('span', { class: 'cm__lbl' }, 'Vaciar página')),
        h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'cm-png', title: 'Descargar la página en PNG', onclick: downloadPng }, icon('download'), h('span', { class: 'cm__lbl' }, 'Página en PNG')),
        h('button', { class: 'btn btn--danger btn--sm', type: 'button', id: 'cm-del-page', title: 'Eliminar página', onclick: deletePage }, icon('trash'), h('span', { class: 'cm__lbl' }, 'Eliminar página'))
      )
    );

    /* ---------- Panel de la derecha: según lo seleccionado ---------- */

    const colors = Z.config.colors.slice(0, 8);

    function swatches(name, label, list, current, onPick, withNone) {
      return h(
        'div',
        { class: 'swatches swatches--sm', role: 'radiogroup', 'aria-label': label },
        (withNone ? [{ hex: '', name: withNone }] : []).concat(list).map((c) =>
          h(
            'label',
            { class: 'swatch swatch--sm' + (c.hex ? '' : ' swatch--ink'), style: c.hex ? { '--c': c.hex } : null, title: c.name },
            h('input', { type: 'radio', name, value: c.hex, checked: (current || '') === c.hex, 'aria-label': c.name, 'data-k': name + '-' + (c.hex || 'none'), onchange: () => onPick(c.hex || null) }),
            h('span', null, icon('check'))
          )
        )
      );
    }

    const fillSwatches = C.FILLS.map((hex) => ({ hex, name: hex === '#ffffff' ? 'Blanco' : hex === '#222222' ? 'Negro' : 'Color ' + hex }));

    function field(label, control, id) {
      return h('div', { class: 'field' }, h('label', { class: 'field__label', for: id }, label), control);
    }

    function describe(e, i) {
      if (e.t === 'p') return 'Viñeta ' + (page().els.filter((x) => x.t === 'p').indexOf(e) + 1);
      if (e.t === 'i') return 'Imagen suelta';
      const name = (C.BALLOONS.find((b) => b.id === e.k) || {}).name || 'Globo';
      return name + (e.text.trim() ? ': ' + e.text.trim().slice(0, 24) : '');
    }

    function paintSide() {
      const active = document.activeElement && side.contains(document.activeElement) ? document.activeElement.getAttribute('data-k') : null;
      const el = selected();
      const p = page();
      const parts = [];

      parts.push(
        field(
          'Elementos de la página',
          h(
            'select',
            { class: 'select', id: 'cm-elements', 'data-k': 'elements', onchange: (e) => { select(e.target.value || null); } },
            h('option', { value: '' }, p && p.els.length ? 'Elige uno…' : 'La página está vacía'),
            (p ? p.els : []).map((x, i) => h('option', { value: x.id, selected: x.id === sel }, describe(x, i)))
          ),
          'cm-elements'
        )
      );

      if (tool === 'pen') {
        parts.push(
          h('h3', { class: 'cm__h' }, 'Lápiz'),
          h('div', { class: 'field' }, h('span', { class: 'field__label' }, 'Color'), swatches('cm-pen', 'Color del trazo', colors, pen.c, (c) => { pen.c = c; }, 'Tinta')),
          h(
            'div',
            { class: 'field' },
            h('span', { class: 'field__label', id: 'cm-w-label' }, 'Grosor'),
            h('div', { class: 'segmented segmented--sm', role: 'radiogroup', 'aria-labelledby': 'cm-w-label' }, C.PEN_WIDTHS.map((w, i) =>
              h('label', { class: 'segmented__opt' }, h('input', { type: 'radio', name: 'cm-pen-w', value: w, checked: pen.w === w, 'aria-label': WIDTH_NAMES[i], onchange: () => { pen.w = w; } }), h('span', null, WIDTH_NAMES[i]))
            ))
          ),
          h('p', { class: 'settings-note' }, 'Dibujas encima de las viñetas y debajo de los globos. El borrador quita el trazo que toques.')
        );
      } else if (tool === 'eraser') {
        parts.push(h('h3', { class: 'cm__h' }, 'Borrador'), h('p', { class: 'settings-note' }, 'Toca o arrastra sobre un trazo del lápiz para quitarlo entero. No borra imágenes ni globos: para eso, selecciónalos y elimínalos.'));
      } else if (tool === 'pan') {
        parts.push(h('h3', { class: 'cm__h' }, 'Desplazar'), h('p', { class: 'settings-note' }, 'Con esta herramienta arrastras con el dedo para recorrer la página sin mover nada.'));
      } else if (!el) {
        parts.push(h('p', { class: 'settings-note' }, 'Toca una viñeta, imagen o globo para moverlo, cambiarle el tamaño o editarlo. Las esquinas cambian el tamaño y el rombo naranja apunta la cola del globo.'));
      } else if (el.t === 'b') {
        parts.push(h('h3', { class: 'cm__h' }, (C.BALLOONS.find((b) => b.id === el.k) || {}).name || 'Globo'));
        const ta = h('textarea', {
          class: 'textarea', id: 'cm-text', rows: '4', maxlength: C.LIMITS.text, 'data-k': 'text', placeholder: 'Escribe lo que dice el personaje o la narración',
          oninput: () => {
            const now = Date.now();
            if (now - lastTextSnap > 900) snapshot();
            lastTextSnap = now;
            el.text = ta.value.slice(0, C.LIMITS.text);
            R.fitBalloon(el);
            rebuild(el);
            paintSel();
            changed();
            const opt = side.querySelector('#cm-elements option:checked');
            if (opt) opt.textContent = describe(el);
          },
        }, el.text);
        parts.push(field('Texto', ta, 'cm-text'));
        parts.push(
          h(
            'div',
            { class: 'form-grid' },
            field('Tipo de globo', h('select', { class: 'select', id: 'cm-kind', 'data-k': 'kind', onchange: (e) => patch(el, { k: e.target.value, tail: (e.target.value === 'habla' || e.target.value === 'susurro' || e.target.value === 'pensar') && !el.tail ? { x: Math.round(el.x + el.w * 0.3), y: Math.round(el.y + el.h + 70) } : el.tail }) }, C.BALLOONS.map((b) => h('option', { value: b.id, selected: b.id === el.k }, b.name))), 'cm-kind'),
            field('Letra', h('select', { class: 'select', id: 'cm-font', 'data-k': 'font', onchange: (e) => patch(el, { f: e.target.value }) }, C.FONTS.map((f) => h('option', { value: f.id, selected: f.id === el.f }, f.name))), 'cm-font')
          ),
          h(
            'div',
            { class: 'cm__row' },
            h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'cm-smaller', 'data-k': 'smaller', 'aria-label': 'Letra más pequeña', onclick: () => patch(el, { size: Math.max(C.LIMITS.size[0], el.size - 2) }) }, 'A−'),
            h('span', { class: 'cm__size', id: 'cm-size' }, el.size + ' pt'),
            h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'cm-bigger', 'data-k': 'bigger', 'aria-label': 'Letra más grande', onclick: () => patch(el, { size: Math.min(C.LIMITS.size[1], el.size + 2) }) }, 'A+'),
            h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'cm-bold', 'data-k': 'bold', 'aria-pressed': String(el.b), onclick: () => patch(el, { b: !el.b }) }, h('strong', null, 'N'), ' Negrita')
          ),
          h('div', { class: 'field' }, h('span', { class: 'field__label' }, el.k === 'texto' ? 'Color del texto' : 'Color de fondo'), swatches('cm-fill', 'Color', fillSwatches, el.fill || (el.k === 'caja' ? '#fff3a3' : '#ffffff'), (c) => patch(el, { fill: c })))
        );
        if (el.tail || el.k === 'habla' || el.k === 'susurro' || el.k === 'pensar') {
          parts.push(h('p', { class: 'settings-note' }, 'Arrastra el rombo naranja para apuntar la cola hacia quien habla.'));
        }
      } else {
        parts.push(h('h3', { class: 'cm__h' }, el.t === 'p' ? 'Viñeta' : 'Imagen'));
        parts.push(h('div', { class: 'cm__row' }, h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'cm-pick', 'data-k': 'pick', onclick: () => { pickFor = el.id; fileInput.click(); } }, icon('image'), el.img ? 'Cambiar imagen' : 'Poner imagen'), el.img && el.t === 'p' ? h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'cm-noimg', 'data-k': 'noimg', onclick: () => patch(el, { img: null }) }, 'Quitar imagen') : null));
        if (el.t === 'p') {
          parts.push(
            field('Imagen dentro de la viñeta', h('select', { class: 'select', id: 'cm-fit', 'data-k': 'fit', onchange: (e) => patch(el, { fit: e.target.value }) }, h('option', { value: 'cover', selected: el.fit === 'cover' }, 'Llenar la viñeta (recorta)'), h('option', { value: 'contain', selected: el.fit === 'contain' }, 'Ver entera (deja bordes)')), 'cm-fit'),
            field('Borde', h('select', { class: 'select', id: 'cm-border', 'data-k': 'border', onchange: (e) => patch(el, { bw: Number(e.target.value) }) }, [[0, 'Sin borde'], [2, 'Fino'], [4, 'Normal'], [8, 'Grueso']].map(([v, l]) => h('option', { value: v, selected: v === el.bw }, l))), 'cm-border'),
            h('div', { class: 'field' }, h('span', { class: 'field__label' }, 'Fondo de la viñeta'), swatches('cm-bg', 'Fondo', fillSwatches, el.bg || '#ffffff', (c) => patch(el, { bg: c === '#ffffff' ? null : c })))
          );
        }
        parts.push(h('p', { class: 'settings-note' }, 'Para poner una imagen: elígela de tu galería con «Imagen», pégala con Ctrl+V o arrástrala encima de la viñeta.'));
      }

      if (el && tool === 'select') {
        parts.push(
          h(
            'div',
            { class: 'cm__row cm__row--end' },
            h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'cm-front', 'data-k': 'front', onclick: () => order(el, 1) }, icon('arrow-up'), 'Al frente'),
            h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'cm-back', 'data-k': 'back', onclick: () => order(el, -1) }, icon('arrow-down'), 'Atrás'),
            h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'cm-dup', 'data-k': 'dup', onclick: () => duplicate(el) }, icon('copy'), 'Duplicar'),
            h('button', { class: 'btn btn--danger btn--sm', type: 'button', id: 'cm-del', 'data-k': 'del', onclick: () => remove(el) }, icon('trash'), 'Eliminar')
          )
        );
      }
      parts.push(statusLine);
      side.replaceChildren(...parts);
      side.querySelectorAll('input,select,textarea,button').forEach((n) => (n.disabled = n.disabled || !editable));
      if (active) {
        const again = side.querySelector('[data-k="' + active + '"]');
        if (again && !again.disabled) again.focus();
      }
    }

    /* ---------- Interfaz pública ---------- */

    const hint = kind.rtl ? h('p', { class: 'cm__hint' }, 'Manga: se lee de derecha a izquierda, así que los globos se ordenan así en el guion.') : null;
    const node = h('div', { class: 'cm', id: 'comic-editor', 'data-kind': kind.id }, bar, pageBar, hint, h('div', { class: 'cm__main' }, stage, side));

    function stats() {
      return { pages: doc.pages.length, words: C.words(C.serialize(doc)) };
    }

    return {
      node,
      surface: node,
      async load(str) {
        doc = C.parse(str);
        loaded = true;
        let created = false;
        if (!doc.pages.length) {
          doc.pages.push(C.newPage(opts.kindId));
          created = true;
        }
        cur = 0;
        sel = null;
        undo = [];
        redo = [];
        images = await R.loadImages(doc.pages);
        if (destroyed) return;
        renderAll();
        if (created) changed();
      },
      string: () => (loaded ? C.serialize(doc) : null),
      stats,
      setEditable(v) {
        editable = !!v;
        node.classList.toggle('is-readonly', !editable);
        paintHistory();
        paintPages();
        paintSide();
      },
      offsets: () => null,
      restoreOffsets() {},
      focus() {},
      plain: () => C.script(doc, kind.rtl),
      destroy() {
        destroyed = true;
        document.removeEventListener('paste', onPaste);
      },
      // Para las pruebas y para el resto de la aplicación
      _state: () => ({ doc, cur, sel, tool }),
    };
  }

  Z.comicEditor = { create, shrink };
})();
