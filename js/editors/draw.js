/* ==========================================================================
   Zeus · editor de dibujo
   Lienzo SVG. Todo se guarda como vectores, no como imagen, así que es nítido a cualquier
   tamaño y ocupa poco:
     · trazos del lápiz: lista de puntos;
     · formas (línea, flecha, rectángulo, óvalo…): también listas de puntos, cerradas y con
       relleno opcional (ver Z.noteTypes.shapes);
     · zonas pintadas con el balde: polígonos con huecos (ver Z.drawFill), debajo de los trazos.
   Hay un tope de trazos y puntos (Z.noteTypes.limits.dibujo) para no llenar el almacenamiento.
   Deshacer y Rehacer guardan copias del dibujo. Funciona con ratón, lápiz y dedo (eventos de puntero).
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon } = Z.ui;
  const NS = 'http://www.w3.org/2000/svg';
  const UNDO_LIMIT = 30;
  const MIN_STEP = 2; // un punto nuevo solo se guarda si está al menos a 2 unidades del anterior
  const INK = '#1b1f3a'; // la «tinta» en la imagen descargada (en pantalla sigue al tema)
  const WIDTH_NAMES = ['Fino', 'Medio', 'Grueso'];
  const undoHistory = new Map(); // pila de «deshacer» por nota: sobrevive a un repintado de la vista
  const redoHistory = new Map(); // y la de «rehacer»

  const pathOf = (p, closed) => {
    const pts = p.length === 2 ? p.concat(p) : p; // un toque suelto es un punto
    let d = 'M' + pts[0] + ' ' + pts[1];
    for (let i = 2; i < pts.length; i += 2) d += 'L' + pts[i] + ' ' + pts[i + 1];
    return closed ? d + 'Z' : d;
  };

  const hexToRgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  const fillsOf = (data) => data.fills || (data.fills = []);

  Z.noteEditors.dibujo = function (note, api) {
    const L = Z.noteTypes.limits.dibujo;
    let data = JSON.parse(JSON.stringify(note.data));
    const undoStack = undoHistory.get(note.id) || [];
    const redoStack = redoHistory.get(note.id) || [];
    undoHistory.set(note.id, undoStack);
    redoHistory.set(note.id, redoStack);
    const tool = { mode: 'pen', color: null, width: L.widths[1], shape: 'rect', filled: false };
    const els = new Map(); // trazo → su elemento
    const fillEls = new Map(); // zona pintada → su elemento

    const canvas = document.createElementNS(NS, 'svg');
    canvas.setAttribute('class', 'draw__canvas');
    canvas.setAttribute('viewBox', '0 0 ' + L.w + ' ' + L.h);
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Lienzo de dibujo');
    const fillLayer = document.createElementNS(NS, 'g');
    fillLayer.setAttribute('class', 'draw__fills');
    const layer = document.createElementNS(NS, 'g');
    layer.setAttribute('class', 'draw__strokes');
    const hint = document.createElementNS(NS, 'text');
    hint.setAttribute('class', 'draw__hint');
    hint.setAttribute('x', L.w / 2);
    hint.setAttribute('y', L.h / 2);
    hint.setAttribute('text-anchor', 'middle');
    hint.textContent = 'Dibuja aquí con el dedo, el lápiz o el ratón';
    canvas.append(hint, fillLayer, layer);

    const isEmpty = () => !data.strokes.length && !(data.fills && data.fills.length);
    const save = () => api.save(data);

    /** Guarda el estado anterior para «Deshacer». Una acción nueva borra lo que se podía «Rehacer». */
    function pushUndo(snap) {
      undoStack.push(snap);
      if (undoStack.length > UNDO_LIMIT) undoStack.shift();
      redoStack.length = 0;
    }

    function strokeEl(s) {
      const el = document.createElementNS(NS, 'path');
      el.setAttribute('d', pathOf(s.p, s.z));
      el.setAttribute('stroke-width', s.w);
      el.setAttribute('class', 'draw__stroke');
      if (s.c) el.setAttribute('stroke', s.c); // sin color: la tinta sigue al tema (CSS)
      else el.classList.add('is-ink');
      if (s.z && s.f) {
        if (s.f === 'ink') el.classList.add('is-fill-ink');
        else el.style.fill = s.f;
      }
      return el;
    }

    function fillEl(f) {
      const el = document.createElementNS(NS, 'path');
      el.setAttribute('d', Z.drawFill.pathData(f.r));
      el.setAttribute('fill-rule', 'evenodd');
      el.setAttribute('class', 'draw__fill' + (f.c ? '' : ' is-ink'));
      if (f.c) el.setAttribute('fill', f.c);
      return el;
    }

    function render() {
      els.clear();
      fillEls.clear();
      layer.replaceChildren();
      fillLayer.replaceChildren();
      fillsOf(data).forEach((f) => {
        const el = fillEl(f);
        fillEls.set(f, el);
        fillLayer.append(el);
      });
      data.strokes.forEach((s) => {
        const el = strokeEl(s);
        els.set(s, el);
        layer.append(el);
      });
      hint.style.display = isEmpty() ? '' : 'none';
      paintInfo();
    }

    function paintInfo() {
      const u = Z.noteTypes.drawingUsage(data);
      clearBtn.disabled = isEmpty();
      exportBtn.disabled = isEmpty();
      undoBtn.disabled = !undoStack.length;
      redoBtn.disabled = !redoStack.length;
      const pct = Math.round(u.ratio * 100);
      usage.textContent = u.full ? 'El dibujo está lleno: borra trazos o crea otro dibujo.' : pct >= 60 ? 'Espacio del dibujo usado: ' + pct + ' %.' : '';
      usage.classList.toggle('is-warn', u.full || pct >= 85);
    }

    const say = (text) => {
      msg.textContent = text || '';
    };

    function point(e) {
      const pt = canvas.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const p = pt.matrixTransform(canvas.getScreenCTM().inverse());
      return [Math.max(0, Math.min(L.w, Math.round(p.x))), Math.max(0, Math.min(L.h, Math.round(p.y)))];
    }

    /* ---------- Geometría de los trazos ---------- */

    /** Distancia de un punto a un trazo (a su línea quebrada; una forma cerrada incluye el lado que la cierra). */
    function distance(s, x, y) {
      const p = s.p.length === 2 ? s.p.concat(s.p) : s.p;
      const end = s.z ? p.length : p.length - 2;
      let best = Infinity;
      for (let i = 0; i < end; i += 2) {
        const ax = p[i];
        const ay = p[i + 1];
        const bx = p[(i + 2) % p.length];
        const by = p[(i + 3) % p.length];
        const dx = bx - ax;
        const dy = by - ay;
        const len2 = dx * dx + dy * dy;
        const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
        best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
      }
      return best;
    }

    const insideShape = (s, x, y) => !!s.z && Z.drawFill.contains([s.p], x, y);

    /* ---------- Dibujar, formas y borrar ---------- */

    let gesture = null;

    /** Quita los trazos (y formas) cercanos al punto. Devuelve cuántos quitó. */
    function erase(x, y) {
      const hit = data.strokes.filter((s) => distance(s, x, y) <= s.w / 2 + 12 || (s.f && insideShape(s, x, y)));
      if (!hit.length) return 0;
      if (!gesture.snap) gesture.snap = JSON.stringify(data);
      hit.forEach((s) => {
        const el = els.get(s);
        if (el) el.remove();
        els.delete(s);
      });
      data.strokes = data.strokes.filter((s) => !hit.includes(s));
      gesture.changed = true;
      return hit.length;
    }

    /** Quita la zona pintada que está bajo el punto (la de encima, si hay varias). Solo con un toque, no al arrastrar. */
    function eraseFill(x, y) {
      const list = fillsOf(data);
      let hit = null;
      for (let i = list.length - 1; i >= 0 && !hit; i--) if (Z.drawFill.contains(list[i].r, x, y)) hit = list[i];
      if (!hit) return false;
      if (!gesture.snap) gesture.snap = JSON.stringify(data);
      const el = fillEls.get(hit);
      if (el) el.remove();
      fillEls.delete(hit);
      data.fills = list.filter((f) => f !== hit);
      gesture.changed = true;
      return true;
    }

    /** Imagen del dibujo tal cual está (fondo blanco, tinta oscura) para que el balde encuentre las zonas. */
    function rasterize() {
      const c = document.createElement('canvas');
      c.width = L.w;
      c.height = L.h;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      paintTo(ctx, data);
      return ctx.getImageData(0, 0, L.w, L.h);
    }

    function bucket(x, y) {
      say('');
      // Una forma rellena que está encima: se le cambia el color en vez de pintar debajo
      for (let i = data.strokes.length - 1; i >= 0; i--) {
        const s = data.strokes[i];
        if (s.z && s.f && insideShape(s, x, y)) {
          const next = tool.color || 'ink';
          if (s.f === next) {
            say('Esa forma ya tiene ese color.');
            return;
          }
          pushUndo(JSON.stringify(data));
          s.f = next;
          const el = els.get(s);
          if (el) {
            el.classList.toggle('is-fill-ink', next === 'ink');
            el.style.fill = next === 'ink' ? '' : next;
          }
          save();
          paintInfo();
          return;
        }
      }
      if (data.strokes.some((s) => distance(s, x, y) <= s.w / 2 + 1)) {
        say('Toca dentro de una zona, no sobre la línea.');
        return;
      }
      if (fillsOf(data).length >= L.fills) {
        say('Ya hay muchas zonas pintadas. Borra alguna con el borrador o crea otro dibujo.');
        return;
      }
      const img = rasterize();
      const at = (y * L.w + x) * 4;
      const target = tool.color ? hexToRgb(tool.color) : hexToRgb(INK);
      if (Math.max(Math.abs(img.data[at] - target[0]), Math.abs(img.data[at + 1] - target[1]), Math.abs(img.data[at + 2] - target[2])) <= 8) {
        say('Esa zona ya tiene ese color.');
        return;
      }
      const found = Z.drawFill.flood(img, x, y);
      if (!found) return;
      const rings = Z.drawFill.rings(Z.drawFill.grow(found.mask, L.w, L.h), L.w, L.h, { points: L.fillPoints, rings: L.fillRings });
      if (!rings) {
        say('Esa zona es demasiado complicada para pintarla. Prueba con una más simple.');
        return;
      }
      const fill = { c: tool.color, r: rings };
      const candidate = { strokes: data.strokes, fills: fillsOf(data).concat([fill]) };
      if (Z.noteTypes.drawingUsage(candidate).points > L.points) {
        say('No cabe: el dibujo está casi lleno. Borra trazos o crea otro dibujo.');
        return;
      }
      pushUndo(JSON.stringify(data));
      fillsOf(data).push(fill);
      const el = fillEl(fill);
      fillEls.set(fill, el);
      fillLayer.append(el);
      hint.style.display = 'none';
      save();
      paintInfo();
    }

    /* ---------- Zoom y desplazamiento ---------- */

    const ZOOM_MIN = 0.4;
    const ZOOM_MAX = 6;
    let zoom = 1; // 1 = el lienzo ocupa todo el ancho
    const pointers = new Map(); // dedos que tocan ahora el lienzo: id → [x, y]
    let pinch = null;
    let stage; // el escenario: se crea más abajo, junto a la barra, antes de que se use

    const expanded = () => root.classList.contains('is-expanded');

    /** Zoom con el que se ve el dibujo entero: en pantalla ampliada cabe también a lo alto. */
    function fitZoom() {
      if (!expanded()) return 1;
      const sw = stage.clientWidth;
      const sh = stage.clientHeight;
      if (!sw || !sh) return 1;
      return Math.max(ZOOM_MIN, Math.min(1, ((sh - 4) * (L.w / L.h)) / sw));
    }

    /** El escenario se centra y se desplaza solo cuando el zoom no es 100 % o está ampliado. */
    function syncStage() {
      stage.classList.toggle('is-zoomed', Math.abs(zoom - 1) > 0.001 || expanded());
    }

    /** Cambia el zoom manteniendo quieto el punto de la pantalla (cx, cy); sin punto, el centro del escenario. */
    function setZoom(next, cx, cy) {
      const z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, next));
      const box = stage.getBoundingClientRect();
      const px = cx === undefined ? box.left + box.width / 2 : cx;
      const py = cy === undefined ? box.top + box.height / 2 : cy;
      const before = canvas.getBoundingClientRect();
      const u = before.width ? (px - before.left) / before.width : 0.5;
      const v = before.height ? (py - before.top) / before.height : 0.5;
      zoom = z;
      canvas.style.width = z * 100 + '%';
      syncStage();
      const after = canvas.getBoundingClientRect();
      // el punto (u, v) del dibujo tiene que seguir bajo (px, py)
      stage.scrollLeft += after.left + u * after.width - px;
      stage.scrollTop += after.top + v * after.height - py;
      paintZoom();
    }

    function paintZoom() {
      zoomLabel.textContent = Math.round(zoom * 100) + ' %';
      zoomOut.disabled = zoom <= ZOOM_MIN + 0.001;
      zoomIn.disabled = zoom >= ZOOM_MAX - 0.001;
    }

    function resetView() {
      zoom = fitZoom();
      canvas.style.width = zoom * 100 + '%';
      syncStage();
      stage.scrollLeft = 0;
      stage.scrollTop = 0;
      paintZoom();
    }

    /** Dos dedos: acercar y alejar pellizcando, y mover el dibujo. */
    function pinchGeometry() {
      const [a, b] = Array.from(pointers.values());
      return { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
    }

    function startPinch(firstId) {
      if (gesture) end({ type: 'pointercancel', pointerId: firstId }, true); // lo que se estaba trazando no cuenta
      const g = pinchGeometry();
      const box = canvas.getBoundingClientRect();
      pinch = { d0: g.d, z0: zoom, u: (g.x - box.left) / box.width, v: (g.y - box.top) / box.height };
    }

    function movePinch() {
      const g = pinchGeometry();
      const z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, pinch.z0 * (g.d / pinch.d0)));
      zoom = z;
      canvas.style.width = z * 100 + '%';
      syncStage();
      const box = canvas.getBoundingClientRect();
      stage.scrollLeft += box.left + pinch.u * box.width - g.x;
      stage.scrollTop += box.top + pinch.v * box.height - g.y;
      paintZoom();
    }

    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      if (e.pointerType === 'touch') {
        pointers.set(e.pointerId, [e.clientX, e.clientY]);
        if (pointers.size >= 2) {
          canvas.setPointerCapture(e.pointerId);
          if (pointers.size === 2) startPinch(Array.from(pointers.keys())[0]);
          return;
        }
      }
      if (tool.mode === 'pan') {
        canvas.setPointerCapture(e.pointerId);
        gesture = { mode: 'pan', x0: e.clientX, y0: e.clientY, sl: stage.scrollLeft, st: stage.scrollTop };
        return;
      }
      const [x, y] = point(e);
      if (tool.mode === 'bucket') {
        bucket(x, y);
        return;
      }
      canvas.setPointerCapture(e.pointerId);
      say('');
      if (tool.mode === 'eraser') {
        gesture = { mode: 'eraser', snap: null, changed: false, x0: x, y0: y, moved: false, hitStroke: false };
        gesture.hitStroke = erase(x, y) > 0;
        return;
      }
      const u = Z.noteTypes.drawingUsage(data);
      if (u.full) {
        paintInfo();
        gesture = null;
        return;
      }
      if (tool.mode === 'shape') {
        const preview = { c: tool.color, w: tool.width, p: [x, y, x, y] };
        const el = strokeEl(preview);
        layer.append(el);
        hint.style.display = 'none';
        gesture = { mode: 'shape', x0: x, y0: y, el, stroke: null, snap: JSON.stringify(data) };
        return;
      }
      const stroke = { c: tool.color, w: tool.width, p: [x, y] };
      const el = strokeEl(stroke);
      layer.append(el);
      hint.style.display = 'none';
      gesture = { mode: 'pen', stroke, el, snap: JSON.stringify(data), base: u.points, tooBig: false };
    });

    canvas.addEventListener('pointermove', (e) => {
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinch) {
        if (pointers.size >= 2) movePinch();
        return;
      }
      if (!gesture) return;
      if (gesture.mode === 'pan') {
        stage.scrollLeft = gesture.sl - (e.clientX - gesture.x0);
        stage.scrollTop = gesture.st - (e.clientY - gesture.y0);
        return;
      }
      const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      (events.length ? events : [e]).forEach((ev) => {
        const [x, y] = point(ev);
        if (gesture.mode === 'eraser') {
          if (Math.hypot(x - gesture.x0, y - gesture.y0) > 8) gesture.moved = true;
          erase(x, y);
          return;
        }
        if (gesture.mode === 'shape') {
          const shape = Z.noteTypes.shapes.points(tool.shape, gesture.x0, gesture.y0, x, y, tool.width);
          if (!shape) {
            gesture.stroke = null;
            gesture.el.setAttribute('d', pathOf([gesture.x0, gesture.y0, gesture.x0, gesture.y0]));
            return;
          }
          const stroke = { c: tool.color, w: tool.width, p: shape.p };
          if (shape.closed) {
            stroke.z = 1;
            if (tool.filled) stroke.f = tool.color || 'ink';
          }
          gesture.stroke = stroke;
          const next = strokeEl(stroke);
          gesture.el.replaceWith(next);
          gesture.el = next;
          return;
        }
        const p = gesture.stroke.p;
        if (p.length / 2 >= L.strokePoints) return;
        const used = gesture.base + p.length / 2;
        if (used >= L.points) {
          gesture.tooBig = true;
          return;
        }
        if (Math.hypot(x - p[p.length - 2], y - p[p.length - 1]) < MIN_STEP) return;
        p.push(x, y);
        gesture.el.setAttribute('d', pathOf(p));
      });
    });

    /** Termina el gesto en curso. `keepFinger`: el dedo sigue en la pantalla (empieza un pellizco). */
    function end(e, keepFinger) {
      if (!keepFinger) pointers.delete(e.pointerId);
      if (pinch && pointers.size < 2) pinch = null;
      if (!gesture) return;
      const g = gesture;
      gesture = null;
      if (canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      if (g.mode === 'pan') return;
      if (e.type === 'pointercancel' && (g.mode === 'pen' || g.mode === 'shape')) {
        g.el.remove();
        hint.style.display = isEmpty() ? '' : 'none';
        return;
      }
      if (g.mode === 'eraser') {
        gesture = g; // eraseFill usa el gesto en curso para guardar el estado anterior
        if (!g.moved && !g.hitStroke) eraseFill(g.x0, g.y0);
        gesture = null;
        if (g.changed) {
          pushUndo(g.snap);
          save();
          hint.style.display = isEmpty() ? '' : 'none';
          paintInfo();
        }
        return;
      }
      if (g.mode === 'shape' && !g.stroke) {
        g.el.remove(); // demasiado pequeña: no es una forma
        hint.style.display = isEmpty() ? '' : 'none';
        return;
      }
      // Trazo o forma terminados: entran si caben; si no, se descartan y se avisa
      const candidate = data.strokes.concat([g.stroke]);
      const u = Z.noteTypes.drawingUsage({ strokes: candidate, fills: data.fills });
      if (u.points > L.points || candidate.length > L.strokes) {
        g.el.remove();
        hint.style.display = isEmpty() ? '' : 'none';
        usage.textContent = 'El dibujo está lleno: borra trazos o crea otro dibujo.';
        usage.classList.add('is-warn');
        return;
      }
      pushUndo(g.snap);
      data.strokes.push(g.stroke);
      els.set(g.stroke, g.el);
      save();
      paintInfo();
    }
    canvas.addEventListener('pointerup', (e) => end(e));
    canvas.addEventListener('pointercancel', (e) => end(e));

    /* ---------- Barra de herramientas ---------- */

    const usage = h('p', { class: 'draw__usage', id: 'draw-usage', role: 'status' });
    const msg = h('p', { class: 'draw__msg', id: 'draw-msg', role: 'status' });

    const MODES = [
      { mode: 'pen', label: 'Lápiz', ico: 'brush' },
      { mode: 'shape', label: 'Formas', ico: 'shapes' },
      { mode: 'bucket', label: 'Balde', ico: 'bucket' },
      { mode: 'eraser', label: 'Borrador', ico: 'eraser' },
      { mode: 'pan', label: 'Mover', ico: 'move' },
    ];
    function setMode(mode) {
      tool.mode = mode;
      modes.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
      canvas.classList.toggle('is-erasing', mode === 'eraser');
      canvas.classList.toggle('is-bucket', mode === 'bucket');
      canvas.classList.toggle('is-pan', mode === 'pan');
      shapeBar.hidden = mode !== 'shape';
      widthBox.hidden = mode === 'bucket' || mode === 'eraser' || mode === 'pan';
      say(mode === 'pan' ? 'Arrastra para mover el dibujo. También puedes mover con dos dedos y acercar o alejar pellizcando.' : '');
    }
    const modeBtn = (m) =>
      h('button', { class: 'segmented__btn', type: 'button', 'data-mode': m.mode, 'aria-pressed': String(tool.mode === m.mode), title: m.label, onclick: () => setMode(m.mode) }, icon(m.ico), h('span', { class: 'draw__mode-label' }, m.label));
    const modes = MODES.map(modeBtn);

    const colors = [{ hex: '', name: 'Tinta' }].concat(Z.config.colors.slice(0, 8)).map((c) =>
      h(
        'label',
        { class: 'swatch swatch--sm' + (c.hex ? '' : ' swatch--ink'), style: c.hex ? { '--c': c.hex } : null, title: c.name },
        h('input', {
          type: 'radio', name: 'draw-color', value: c.hex, checked: (tool.color || '') === c.hex, 'aria-label': c.name,
          onchange: () => {
            tool.color = c.hex || null;
            // elegir un color vuelve al lápiz, salvo que se esté con una herramienta que también lo usa
            if (tool.mode === 'eraser') setMode('pen');
          },
        }),
        h('span', null, icon('check'))
      )
    );

    const widths = L.widths.map((w, i) =>
      h(
        'label',
        { class: 'segmented__opt' },
        h('input', { type: 'radio', name: 'draw-width', value: w, checked: w === tool.width, 'aria-label': WIDTH_NAMES[i], onchange: () => { tool.width = w; } }),
        h('span', { class: 'draw__nib', style: { '--nib': Math.min(14, w + 2) + 'px' }, title: WIDTH_NAMES[i] }, h('i'))
      )
    );
    const widthBox = h('div', { class: 'segmented segmented--sm', role: 'radiogroup', 'aria-label': 'Grosor del trazo' }, widths);

    /** Dibujo en miniatura de una forma, hecho con la misma geometría que la que se coloca. */
    function shapeIcon(kind) {
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('class', 'icon draw__shape-ico');
      svg.setAttribute('aria-hidden', 'true');
      // el rectángulo y el óvalo se dibujan apaisados para distinguirlos del cuadrado y el círculo
      const wide = kind === 'rect' || kind === 'ellipse';
      const shape = Z.noteTypes.shapes.points(kind, wide ? 2 : 4, wide ? 7 : 4, wide ? 22 : 20, wide ? 17 : 20, 2);
      const path = document.createElementNS(NS, 'path');
      if (shape) path.setAttribute('d', pathOf(shape.p, shape.closed));
      svg.append(path);
      return svg;
    }
    const shapeBtns = Z.noteTypes.shapes.list.map((s) =>
      h(
        'label',
        { class: 'segmented__opt draw__shape', title: s.name },
        h('input', { type: 'radio', name: 'draw-shape', value: s.id, checked: s.id === tool.shape, 'aria-label': s.name, onchange: () => { tool.shape = s.id; } }),
        h('span', null, shapeIcon(s.id))
      )
    );
    const filledBtn = h(
      'button',
      {
        class: 'btn btn--subtle btn--sm', type: 'button', id: 'draw-filled', 'aria-pressed': 'false',
        onclick: () => {
          tool.filled = !tool.filled;
          filledBtn.setAttribute('aria-pressed', String(tool.filled));
        },
      },
      'Con relleno'
    );
    const shapeBar = h(
      'div',
      { class: 'draw__bar draw__bar--shapes', id: 'draw-shapes', hidden: true },
      h('div', { class: 'segmented segmented--sm draw__shapes', role: 'radiogroup', 'aria-label': 'Forma' }, shapeBtns),
      filledBtn
    );

    const undoBtn = h(
      'button',
      {
        class: 'btn btn--ghost', type: 'button', id: 'draw-undo', disabled: true,
        onclick: () => {
          const last = undoStack.pop();
          if (!last) return;
          redoStack.push(JSON.stringify(data));
          data = JSON.parse(last);
          render();
          save();
        },
      },
      icon('undo'),
      h('span', { class: 'draw__btn-text' }, 'Deshacer')
    );
    const redoBtn = h(
      'button',
      {
        class: 'btn btn--ghost', type: 'button', id: 'draw-redo', disabled: true,
        onclick: () => {
          const next = redoStack.pop();
          if (!next) return;
          undoStack.push(JSON.stringify(data));
          data = JSON.parse(next);
          render();
          save();
        },
      },
      icon('redo'),
      h('span', { class: 'draw__btn-text' }, 'Rehacer')
    );
    const clearBtn = h(
      'button',
      {
        class: 'btn btn--ghost', type: 'button', id: 'draw-clear', disabled: true,
        onclick: async () => {
          const ok = await Z.ui.confirm({ title: 'Borrar el dibujo', message: 'Se quitará todo el dibujo. Si te arrepientes, «Deshacer» lo recupera.', confirmLabel: 'Borrar todo', danger: true });
          if (!ok) return;
          pushUndo(JSON.stringify(data));
          data = { strokes: [] };
          render();
          save();
        },
      },
      icon('trash'),
      h('span', { class: 'draw__btn-text' }, 'Borrar todo')
    );

    /** Pinta el dibujo en un lienzo 2D: fondo blanco, zonas pintadas y luego trazos. */
    function paintTo(ctx, d) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, L.w, L.h);
      (d.fills || []).forEach((f) => {
        ctx.fillStyle = f.c || INK;
        ctx.fill(new Path2D(Z.drawFill.pathData(f.r)), 'evenodd');
      });
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      d.strokes.forEach((s) => {
        const p = s.p.length === 2 ? s.p.concat(s.p) : s.p;
        ctx.beginPath();
        ctx.moveTo(p[0], p[1]);
        for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
        if (s.z) ctx.closePath();
        if (s.z && s.f) {
          ctx.fillStyle = s.f === 'ink' ? INK : s.f;
          ctx.fill();
        }
        ctx.strokeStyle = s.c || INK;
        ctx.lineWidth = s.w;
        ctx.stroke();
      });
    }

    function exportPng() {
      const scale = 2;
      const c = document.createElement('canvas');
      c.width = L.w * scale;
      c.height = L.h * scale;
      const ctx = c.getContext('2d');
      ctx.scale(scale, scale);
      paintTo(ctx, data);
      const current = Z.store.getNote(note.id);
      const name = ((current && current.title) || 'dibujo').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim() || 'dibujo';
      c.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = h('a', { href: url, download: name + '.png' });
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }, 'image/png');
    }
    const exportBtn = h('button', { class: 'btn btn--ghost', type: 'button', id: 'draw-export', disabled: true, onclick: exportPng }, icon('download'), h('span', { class: 'draw__btn-text' }, 'Descargar PNG'));

    /* ---------- Barra de vista: zoom y pantalla ampliada ---------- */

    const zoomOut = h('button', { class: 'icon-btn draw__zoom-btn', type: 'button', id: 'draw-zoom-out', title: 'Alejar', 'aria-label': 'Alejar', onclick: () => { autoFit = false; setZoom(zoom / 1.25); } }, icon('minus'));
    const zoomIn = h('button', { class: 'icon-btn draw__zoom-btn', type: 'button', id: 'draw-zoom-in', title: 'Acercar', 'aria-label': 'Acercar', onclick: () => { autoFit = false; setZoom(zoom * 1.25); } }, icon('plus'));
    const zoomLabel = h('span', { class: 'draw__zoom', id: 'draw-zoom', role: 'status', 'aria-live': 'polite', title: 'Zoom. Con el dedo: pellizca para acercar o alejar' }, '100 %');
    const fitBtn = h('button', { class: 'btn btn--ghost', type: 'button', id: 'draw-fit', title: 'Ver el dibujo entero', onclick: () => { autoFit = true; resetView(); } }, 'Ajustar');
    let autoFit = true; // mientras no se toque el zoom, el dibujo se reajusta al girar el teléfono
    const root = h('div', { class: 'draw' });
    const expandBtn = Z.expand.attach(root, (isOn) => {
      // el escenario cambió de tamaño: se vuelve a ver el dibujo entero
      autoFit = true;
      resetView();
    });
    const viewBar = h('div', { class: 'draw__bar draw__bar--view', role: 'group', 'aria-label': 'Vista' }, zoomOut, zoomLabel, zoomIn, fitBtn, expandBtn);

    stage = h('div', { class: 'draw__stage' }, canvas);
    root.append(
      h(
        'div',
        { class: 'draw__bar draw__bar--tools' },
        h('div', { class: 'segmented draw__modes', role: 'group', 'aria-label': 'Herramienta' }, modes),
        h('div', { class: 'swatches swatches--sm', role: 'radiogroup', 'aria-label': 'Color' }, colors),
        widthBox
      ),
      shapeBar,
      viewBar,
      stage,
      msg,
      h('div', { class: 'draw__bar draw__bar--foot' }, undoBtn, redoBtn, clearBtn, exportBtn, usage)
    );

    // Ctrl/⌘ + rueda: zoom hacia el puntero (como en cualquier editor); la rueda sola sigue desplazando la página
    stage.addEventListener(
      'wheel',
      (e) => {
        if (!(e.ctrlKey || e.metaKey)) return;
        e.preventDefault();
        autoFit = false;
        setZoom(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e.clientX, e.clientY);
      },
      { passive: false }
    );
    // al girar el teléfono o cambiar el tamaño de la ventana, el dibujo entero vuelve a caber
    if (typeof ResizeObserver === 'function') {
      let last = '';
      new ResizeObserver(() => {
        const key = stage.clientWidth + 'x' + stage.clientHeight;
        if (key === last) return;
        last = key;
        if (autoFit && expanded()) resetView();
      }).observe(stage);
    }

    // Ctrl+Z / Ctrl+Y (o Ctrl+Mayús+Z) cuando el foco está en la barra de herramientas
    root.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        if (!undoBtn.disabled) undoBtn.click();
      } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
        e.preventDefault();
        if (!redoBtn.disabled) redoBtn.click();
      }
    });

    render();
    return root;
  };
})();
