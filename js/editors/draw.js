/* ==========================================================================
   Zeus · editor de dibujo
   Lienzo SVG: cada trazo se guarda como una lista de puntos (vectores), no como
   imagen, así que es nítido a cualquier tamaño y ocupa poco. Hay un tope de trazos
   y puntos (ver Z.noteTypes.limits.dibujo) para no llenar el almacenamiento.
   Funciona con ratón, lápiz y dedo (eventos de puntero).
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
  const history = new Map(); // pila de «deshacer» por nota: sobrevive a un repintado de la vista

  const pathOf = (p) => {
    const pts = p.length === 2 ? p.concat(p) : p; // un toque suelto es un punto
    let d = 'M' + pts[0] + ' ' + pts[1];
    for (let i = 2; i < pts.length; i += 2) d += 'L' + pts[i] + ' ' + pts[i + 1];
    return d;
  };

  Z.noteEditors.dibujo = function (note, api) {
    const L = Z.noteTypes.limits.dibujo;
    let data = JSON.parse(JSON.stringify(note.data));
    const undoStack = history.get(note.id) || [];
    history.set(note.id, undoStack);
    const tool = { mode: 'pen', color: null, width: L.widths[1] };
    const els = new Map(); // trazo → su elemento

    const canvas = document.createElementNS(NS, 'svg');
    canvas.setAttribute('class', 'draw__canvas');
    canvas.setAttribute('viewBox', '0 0 ' + L.w + ' ' + L.h);
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Lienzo de dibujo');
    const layer = document.createElementNS(NS, 'g');
    layer.setAttribute('class', 'draw__strokes');
    const hint = document.createElementNS(NS, 'text');
    hint.setAttribute('class', 'draw__hint');
    hint.setAttribute('x', L.w / 2);
    hint.setAttribute('y', L.h / 2);
    hint.setAttribute('text-anchor', 'middle');
    hint.textContent = 'Dibuja aquí con el dedo, el lápiz o el ratón';
    canvas.append(hint, layer);

    const save = () => api.save(data);
    function snapshot() {
      undoStack.push(JSON.stringify(data));
      if (undoStack.length > UNDO_LIMIT) undoStack.shift();
      undoBtn.disabled = false;
    }

    function strokeEl(s) {
      const el = document.createElementNS(NS, 'path');
      el.setAttribute('d', pathOf(s.p));
      el.setAttribute('stroke-width', s.w);
      el.setAttribute('class', 'draw__stroke');
      if (s.c) el.setAttribute('stroke', s.c); // sin color: la tinta sigue al tema (CSS)
      else el.classList.add('is-ink');
      return el;
    }

    function render() {
      els.clear();
      layer.replaceChildren();
      data.strokes.forEach((s) => {
        const el = strokeEl(s);
        els.set(s, el);
        layer.append(el);
      });
      hint.style.display = data.strokes.length ? 'none' : '';
      paintInfo();
    }

    function paintInfo() {
      const u = Z.noteTypes.drawingUsage(data);
      clearBtn.disabled = !data.strokes.length;
      exportBtn.disabled = !data.strokes.length;
      undoBtn.disabled = !undoStack.length;
      const pct = Math.round(u.ratio * 100);
      usage.textContent = u.full ? 'El dibujo está lleno: borra trazos o crea otro dibujo.' : pct >= 60 ? 'Espacio del dibujo usado: ' + pct + ' %.' : '';
      usage.classList.toggle('is-warn', u.full || pct >= 85);
    }

    function point(e) {
      const pt = canvas.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const p = pt.matrixTransform(canvas.getScreenCTM().inverse());
      return [Math.max(0, Math.min(L.w, Math.round(p.x))), Math.max(0, Math.min(L.h, Math.round(p.y)))];
    }

    /* ---------- Dibujar y borrar ---------- */

    /** Distancia de un punto a un trazo (a su línea quebrada). */
    function distance(s, x, y) {
      const p = s.p.length === 2 ? s.p.concat(s.p) : s.p;
      let best = Infinity;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i];
        const ay = p[i + 1];
        const dx = p[i + 2] - ax;
        const dy = p[i + 3] - ay;
        const len2 = dx * dx + dy * dy;
        const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
        best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
      }
      return best;
    }

    let gesture = null;

    function erase(x, y) {
      const hit = data.strokes.filter((s) => distance(s, x, y) <= s.w / 2 + 12);
      if (!hit.length) return;
      if (!gesture.snap) {
        gesture.snap = JSON.stringify(data);
      }
      hit.forEach((s) => {
        const el = els.get(s);
        if (el) el.remove();
        els.delete(s);
      });
      data.strokes = data.strokes.filter((s) => !hit.includes(s));
      gesture.changed = true;
    }

    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      const [x, y] = point(e);
      if (tool.mode === 'eraser') {
        gesture = { mode: 'eraser', snap: null, changed: false };
        erase(x, y);
        return;
      }
      const u = Z.noteTypes.drawingUsage(data);
      if (u.full) {
        paintInfo();
        gesture = null;
        return;
      }
      const stroke = { c: tool.color, w: tool.width, p: [x, y] };
      const el = strokeEl(stroke);
      layer.append(el);
      hint.style.display = 'none';
      gesture = { mode: 'pen', stroke, el, snap: JSON.stringify(data), base: u.points, tooBig: false };
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!gesture) return;
      const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      (events.length ? events : [e]).forEach((ev) => {
        const [x, y] = point(ev);
        if (gesture.mode === 'eraser') {
          erase(x, y);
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

    function end(e) {
      if (!gesture) return;
      const g = gesture;
      gesture = null;
      if (canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      if (e.type === 'pointercancel' && g.mode === 'pen') {
        g.el.remove();
        hint.style.display = data.strokes.length ? 'none' : '';
        return;
      }
      if (g.mode === 'eraser') {
        if (g.changed) {
          undoStack.push(g.snap);
          if (undoStack.length > UNDO_LIMIT) undoStack.shift();
          save();
          hint.style.display = data.strokes.length ? 'none' : '';
          paintInfo();
        }
        return;
      }
      // Trazo terminado: entra si cabe; si no, se descarta y se avisa
      const candidate = data.strokes.concat([g.stroke]);
      const u = Z.noteTypes.drawingUsage({ strokes: candidate });
      if (u.points > L.points || candidate.length > L.strokes) {
        g.el.remove();
        hint.style.display = data.strokes.length ? 'none' : '';
        usage.textContent = 'El dibujo está lleno: borra trazos o crea otro dibujo.';
        usage.classList.add('is-warn');
        return;
      }
      undoStack.push(g.snap);
      if (undoStack.length > UNDO_LIMIT) undoStack.shift();
      data.strokes.push(g.stroke);
      els.set(g.stroke, g.el);
      save();
      paintInfo();
    }
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);

    /* ---------- Barra de herramientas ---------- */

    const usage = h('p', { class: 'draw__usage', id: 'draw-usage', role: 'status' });

    const modeBtn = (mode, label, ico) =>
      h(
        'button',
        {
          class: 'segmented__btn', type: 'button', 'data-mode': mode, 'aria-pressed': String(tool.mode === mode),
          onclick: () => {
            tool.mode = mode;
            modes.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
            canvas.classList.toggle('is-erasing', mode === 'eraser');
          },
        },
        icon(ico),
        ' ' + label
      );
    const modes = [modeBtn('pen', 'Lápiz', 'brush'), modeBtn('eraser', 'Borrador', 'eraser')];

    const colors = [{ hex: '', name: 'Tinta' }].concat(Z.config.colors.slice(0, 8)).map((c) =>
      h(
        'label',
        { class: 'swatch swatch--sm' + (c.hex ? '' : ' swatch--ink'), style: c.hex ? { '--c': c.hex } : null, title: c.name },
        h('input', {
          type: 'radio', name: 'draw-color', value: c.hex, checked: (tool.color || '') === c.hex, 'aria-label': c.name,
          onchange: () => {
            tool.color = c.hex || null;
            tool.mode = 'pen';
            modes.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === 'pen')));
            canvas.classList.remove('is-erasing');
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

    const undoBtn = h(
      'button',
      {
        class: 'btn btn--ghost', type: 'button', id: 'draw-undo', disabled: true,
        onclick: () => {
          const last = undoStack.pop();
          if (!last) return;
          data = JSON.parse(last);
          render();
          save();
        },
      },
      icon('undo'),
      'Deshacer'
    );
    const clearBtn = h(
      'button',
      {
        class: 'btn btn--ghost', type: 'button', id: 'draw-clear', disabled: true,
        onclick: async () => {
          const ok = await Z.ui.confirm({ title: 'Borrar el dibujo', message: 'Se quitarán todos los trazos. Si te arrepientes, «Deshacer» los recupera.', confirmLabel: 'Borrar todo', danger: true });
          if (!ok) return;
          snapshot();
          data = { strokes: [] };
          render();
          save();
        },
      },
      icon('trash'),
      'Borrar todo'
    );

    function exportPng() {
      const scale = 2;
      const c = document.createElement('canvas');
      c.width = L.w * scale;
      c.height = L.h * scale;
      const ctx = c.getContext('2d');
      ctx.scale(scale, scale);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, L.w, L.h);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      data.strokes.forEach((s) => {
        const p = s.p.length === 2 ? s.p.concat(s.p) : s.p;
        ctx.strokeStyle = s.c || INK;
        ctx.lineWidth = s.w;
        ctx.beginPath();
        ctx.moveTo(p[0], p[1]);
        for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
        ctx.stroke();
      });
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
    const exportBtn = h('button', { class: 'btn btn--ghost', type: 'button', id: 'draw-export', disabled: true, onclick: exportPng }, icon('download'), 'Descargar PNG');

    render();
    return h(
      'div',
      { class: 'draw' },
      h(
        'div',
        { class: 'draw__bar' },
        h('div', { class: 'segmented', role: 'group', 'aria-label': 'Herramienta' }, modes),
        h('div', { class: 'swatches swatches--sm', role: 'radiogroup', 'aria-label': 'Color del trazo' }, colors),
        h('div', { class: 'segmented segmented--sm', role: 'radiogroup', 'aria-label': 'Grosor del trazo' }, widths)
      ),
      h('div', { class: 'draw__stage' }, canvas),
      h('div', { class: 'draw__bar draw__bar--foot' }, undoBtn, clearBtn, exportBtn, usage)
    );
  };
})();
