/* ==========================================================================
   Zeus · editor de mapas conceptuales
   Ideas (cajas) unidas por conexiones, sobre un lienzo SVG. Todo se puede hacer con
   el dedo, el ratón o el teclado:
   - arrastrar una idea la mueve; las flechas la mueven con el teclado;
   - el panel de debajo edita el texto, el color y las conexiones de la idea elegida,
     así que no hace falta arrastrar nada para conectar.
   Mientras se arrastra solo se mueve esa idea y sus líneas (no se repinta todo).
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon, plural } = Z.ui;
  const NS = 'http://www.w3.org/2000/svg';

  const LINE_CHARS = 16; // ancho de una línea de texto dentro de una idea
  const MAX_LINES = 4;
  const LINE_H = 32; // alto de una línea de texto, en unidades del lienzo
  const UNDO_LIMIT = 30;
  const selections = new Map(); // idea elegida por nota: sobrevive a un repintado de la vista
  const history = new Map(); // pila de «deshacer» por nota, igual

  const svg = (name, attrs, ...children) => {
    const el = document.createElementNS(NS, name);
    Object.keys(attrs || {}).forEach((k) => {
      if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false) el.setAttribute(k, attrs[k]);
    });
    children.forEach((c) => c && el.append(c));
    return el;
  };

  /** Parte el texto de una idea en líneas cortas (máximo MAX_LINES). */
  function wrap(text) {
    const words = text.trim().split(/\s+/).filter(Boolean);
    const lines = [];
    let line = '';
    const flush = () => {
      if (line) lines.push(line);
      line = '';
    };
    words.forEach((word) => {
      while (word.length > LINE_CHARS) {
        flush();
        lines.push(word.slice(0, LINE_CHARS));
        word = word.slice(LINE_CHARS);
      }
      if (!line) line = word;
      else if ((line + ' ' + word).length <= LINE_CHARS) line += ' ' + word;
      else {
        flush();
        line = word;
      }
    });
    flush();
    if (lines.length > MAX_LINES) {
      lines.length = MAX_LINES;
      lines[MAX_LINES - 1] = lines[MAX_LINES - 1].slice(0, LINE_CHARS - 1) + '…';
    }
    return lines;
  }

  /** Tamaño de la caja de una idea según su texto (se calcula, no se mide, para que sea estable). */
  function box(node) {
    const lines = wrap(node.text);
    const longest = Math.max(8, ...lines.map((l) => l.length));
    return { lines, w: Math.max(150, Math.min(330, longest * 14.6 + 44)), h: Math.max(1, lines.length) * LINE_H + 30 };
  }

  Z.noteEditors.mapa = function (note, api) {
    const L = Z.noteTypes.limits.mapa;
    let data = JSON.parse(JSON.stringify(note.data));
    let selected = selections.has(note.id) && data.nodes.some((n) => n.id === selections.get(note.id)) ? selections.get(note.id) : null;
    let connecting = false;
    const undoStack = history.get(note.id) || [];
    history.set(note.id, undoStack);
    const nodeEls = new Map();
    const linkEls = new Map();

    const byId = (id) => data.nodes.find((n) => n.id === id);
    const linkKey = (l) => l.from + '|' + l.to;
    const linksOf = (id) => data.links.filter((l) => l.from === id || l.to === id);
    const other = (l, id) => (l.from === id ? l.to : l.from);
    const label = (n) => n.text.trim() || 'Idea nueva';

    const save = () => api.save(data);
    function snapshot() {
      undoStack.push(JSON.stringify(data));
      if (undoStack.length > UNDO_LIMIT) undoStack.shift();
      undoBtn.disabled = false;
    }
    function select(id) {
      selected = id;
      if (id) selections.set(note.id, id);
      else selections.delete(note.id);
      nodeEls.forEach((el, nid) => el.classList.toggle('is-selected', nid === id));
      paintPanel();
    }

    /* ---------- Lienzo ---------- */

    const canvas = svg('svg', { class: 'mm__canvas', viewBox: '0 0 ' + L.w + ' ' + L.h, role: 'group', 'aria-label': 'Mapa conceptual, ideas y conexiones' });
    const linkLayer = svg('g', { class: 'mm__links' });
    const nodeLayer = svg('g', { class: 'mm__nodes' });
    const hint = svg('text', { class: 'mm__empty', x: L.w / 2, y: L.h / 2, 'text-anchor': 'middle' }, document.createTextNode('Pulsa «Añadir idea» para empezar'));
    canvas.append(hint, linkLayer, nodeLayer);

    /** Punto donde la línea entre dos centros sale de la caja de `a` (para que las líneas lleguen al borde). */
    function edge(a, b) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (!dx && !dy) return { x: a.x, y: a.y };
      const { w, h: hh } = box(a);
      const t = Math.min(dx ? w / 2 / Math.abs(dx) : Infinity, dy ? hh / 2 / Math.abs(dy) : Infinity);
      return t >= 1 ? { x: a.x, y: a.y } : { x: a.x + dx * t, y: a.y + dy * t };
    }

    function placeLink(l) {
      const el = linkEls.get(linkKey(l));
      const a = byId(l.from);
      const b = byId(l.to);
      if (!el || !a || !b) return;
      const p = edge(a, b);
      const q = edge(b, a);
      el.setAttribute('x1', p.x);
      el.setAttribute('y1', p.y);
      el.setAttribute('x2', q.x);
      el.setAttribute('y2', q.y);
    }

    function describe(n) {
      const ties = linksOf(n.id).map((l) => label(byId(other(l, n.id))));
      return 'Idea: ' + label(n) + (ties.length ? '. Conectada con ' + ties.join(', ') : '. Sin conexiones');
    }

    function nodeEl(n) {
      const b = box(n);
      const g = svg('g', {
        class: 'mm-node' + (n.color ? ' has-color' : '') + (n.id === selected ? ' is-selected' : '') + (n.text.trim() ? '' : ' is-blank'),
        transform: 'translate(' + n.x + ' ' + n.y + ')', tabindex: '0', role: 'button', 'aria-label': describe(n), 'data-node': n.id,
      });
      if (n.color) g.style.setProperty('--c', n.color);
      g.append(svg('rect', { x: -b.w / 2, y: -b.h / 2, width: b.w, height: b.h, rx: 18 }));
      const text = svg('text', { 'text-anchor': 'middle', y: -((b.lines.length - 1) * LINE_H) / 2 + 9 });
      (b.lines.length ? b.lines : ['Idea nueva']).forEach((line, i) => text.append(svg('tspan', { x: 0, dy: i ? LINE_H : 0 }, document.createTextNode(line))));
      g.append(text);
      wireNode(g, n.id);
      return g;
    }

    function render() {
      nodeEls.clear();
      linkEls.clear();
      linkLayer.replaceChildren();
      nodeLayer.replaceChildren();
      data.links.forEach((l) => {
        const el = svg('line', { class: 'mm-link' });
        linkEls.set(linkKey(l), el);
        linkLayer.append(el);
        placeLink(l);
      });
      data.nodes.forEach((n) => {
        const el = nodeEl(n);
        nodeEls.set(n.id, el);
        nodeLayer.append(el);
      });
      hint.style.display = data.nodes.length ? 'none' : '';
      count.textContent = data.nodes.length + ' ' + plural(data.nodes.length, 'idea', 'ideas') + ' · ' + data.links.length + ' ' + plural(data.links.length, 'conexión', 'conexiones');
    }

    /** Repinta solo una idea (al cambiar su texto o color), con sus líneas. */
    function refreshNode(n) {
      const old = nodeEls.get(n.id);
      const el = nodeEl(n);
      if (old) old.replaceWith(el);
      nodeEls.set(n.id, el);
      linksOf(n.id).forEach(placeLink);
    }

    function point(e) {
      const pt = canvas.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      return pt.matrixTransform(canvas.getScreenCTM().inverse());
    }
    const clamp = (v, max) => Math.max(0, Math.min(max, Math.round(v)));

    function moveNode(n, x, y) {
      n.x = clamp(x, L.w);
      n.y = clamp(y, L.h);
      const el = nodeEls.get(n.id);
      if (el) el.setAttribute('transform', 'translate(' + n.x + ' ' + n.y + ')');
      linksOf(n.id).forEach(placeLink);
    }

    /* ---------- Arrastrar, elegir, conectar ---------- */

    function wireNode(g, id) {
      let drag = null;
      g.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        const n = byId(id);
        if (!n) return;
        e.preventDefault();
        g.setPointerCapture(e.pointerId);
        const before = selected;
        drag = { start: point(e), x: n.x, y: n.y, cx: e.clientX, cy: e.clientY, moved: false, before: JSON.stringify(data), prev: before };
        if (!connecting || !before) select(id);
        g.focus({ preventScroll: true });
      });
      // `touch-action` no vale en los elementos internos de un SVG: sin esto, el dedo desplaza la página
      // (y el navegador cancela el arrastre) en vez de mover la idea.
      g.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
      g.addEventListener('pointermove', (e) => {
        if (!drag) return;
        if (!drag.moved && Math.hypot(e.clientX - drag.cx, e.clientY - drag.cy) < 5) return;
        if (connecting) return; // al conectar se toca, no se arrastra
        drag.moved = true;
        const p = point(e);
        moveNode(byId(id), drag.x + p.x - drag.start.x, drag.y + p.y - drag.start.y);
      });
      const finish = (e) => {
        if (!drag) return;
        const d = drag;
        drag = null;
        if (g.hasPointerCapture && g.hasPointerCapture(e.pointerId)) g.releasePointerCapture(e.pointerId);
        if (e.type === 'pointercancel') return;
        if (d.moved) {
          undoStack.push(d.before);
          if (undoStack.length > UNDO_LIMIT) undoStack.shift();
          undoBtn.disabled = false;
          save();
        } else if (connecting && d.prev && d.prev !== id) {
          connecting = false;
          toggleLink(d.prev, id);
        }
      };
      g.addEventListener('pointerup', finish);
      g.addEventListener('pointercancel', finish);
      g.addEventListener('focus', () => {
        if (selected !== id && !connecting) select(id);
      });
      g.addEventListener('keydown', (e) => {
        const n = byId(id);
        if (!n) return;
        const step = e.shiftKey ? 40 : 10;
        const arrows = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        if (arrows[e.key]) {
          e.preventDefault();
          if (!g.dataset.moving) {
            g.dataset.moving = '1';
            snapshot();
          }
          moveNode(n, n.x + arrows[e.key][0], n.y + arrows[e.key][1]);
          save();
        } else if (e.key === 'Enter' || e.key === 'F2') {
          e.preventDefault();
          textInput.focus();
          textInput.select();
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          removeNode(id);
        } else if (e.key === ' ') {
          e.preventDefault();
          if (connecting && selected && selected !== id) {
            connecting = false;
            toggleLink(selected, id);
          } else select(id);
        } else if (e.key === 'Escape' && connecting) {
          setConnecting(false);
        }
      });
      g.addEventListener('keyup', () => delete g.dataset.moving);
    }

    canvas.addEventListener('pointerdown', (e) => {
      if (e.target === canvas || e.target === hint) {
        if (connecting) setConnecting(false);
        select(null);
      }
    });

    function toggleLink(a, b) {
      if (a === b || !byId(a) || !byId(b)) return;
      const existing = data.links.findIndex((l) => (l.from === a && l.to === b) || (l.from === b && l.to === a));
      snapshot();
      if (existing >= 0) data.links.splice(existing, 1);
      else {
        if (data.links.length >= L.links) {
          undoStack.pop();
          say('Llegaste al máximo de ' + L.links + ' conexiones.');
          return;
        }
        data.links.push({ from: a, to: b });
      }
      say('');
      setConnecting(false);
      render();
      save();
      paintPanel();
    }

    function setConnecting(on) {
      connecting = !!on && !!selected;
      connectBtn.setAttribute('aria-pressed', String(connecting));
      canvas.classList.toggle('is-connecting', connecting);
      say(connecting ? 'Toca la idea con la que quieres conectar «' + label(byId(selected)) + '». Si ya están conectadas, se quita la conexión.' : '');
    }

    /* ---------- Acciones ---------- */

    function freeSpot(cx, cy) {
      // Sitio libre: lejos de las demás ideas (cajas de unos 250 × 100) y dentro del lienzo
      const far = (x, y) => data.nodes.every((n) => Math.abs(n.x - x) > 270 || Math.abs(n.y - y) > 110);
      const inside = (x, y) => x >= 160 && x <= L.w - 160 && y >= 70 && y <= L.h - 70;
      for (let r = 0; r <= 700; r += r ? 190 : 230) {
        const steps = r ? Math.round((2 * Math.PI * r) / 300) : 1;
        for (let i = 0; i < steps; i++) {
          const a = -Math.PI / 2 + (i * 2 * Math.PI) / steps;
          const x = Math.round(cx + r * Math.cos(a));
          const y = Math.round(cy + r * Math.sin(a));
          if (inside(x, y) && far(x, y)) return { x, y };
        }
      }
      return { x: clamp(cx, L.w), y: clamp(cy, L.h) };
    }

    function addNode() {
      if (data.nodes.length >= L.nodes) {
        say('Llegaste al máximo de ' + L.nodes + ' ideas. Borra alguna o crea otro mapa.');
        return;
      }
      say('');
      snapshot();
      const parent = selected ? byId(selected) : null;
      // Una idea nueva nace junto a la elegida (y conectada con ella); sin ninguna, hacia el centro
      const spot = parent ? freeSpot(parent.x, parent.y) : freeSpot(L.w / 2, L.h / 2);
      const n = { id: Z.noteTypes.newId(), text: '', x: spot.x, y: spot.y, color: null };
      data.nodes.push(n);
      if (parent && data.links.length < L.links) data.links.push({ from: parent.id, to: n.id });
      selected = n.id;
      selections.set(note.id, n.id);
      setConnecting(false);
      render();
      save();
      paintPanel();
      textInput.focus();
    }

    function removeNode(id) {
      const n = byId(id);
      if (!n) return;
      snapshot();
      data.nodes = data.nodes.filter((x) => x.id !== id);
      data.links = data.links.filter((l) => l.from !== id && l.to !== id);
      selected = null;
      selections.delete(note.id);
      setConnecting(false);
      render();
      save();
      paintPanel();
      canvas.parentElement && addBtn.focus();
    }

    function undo() {
      const last = undoStack.pop();
      if (!last) return;
      data = JSON.parse(last);
      if (selected && !byId(selected)) selected = null;
      setConnecting(false);
      render();
      save();
      paintPanel();
      undoBtn.disabled = !undoStack.length;
    }

    /* ---------- Barra y panel de la idea elegida ---------- */

    const status = h('p', { class: 'mm__status', id: 'mm-status', role: 'status' });
    const say = (m) => {
      status.textContent = m || '';
    };
    const count = h('span', { class: 'mm__count', id: 'mm-count' });
    const addBtn = h('button', { class: 'btn btn--subtle', type: 'button', id: 'mm-add', onclick: addNode }, icon('plus'), 'Añadir idea');
    const connectBtn = h('button', { class: 'btn btn--subtle', type: 'button', id: 'mm-connect', 'aria-pressed': 'false', onclick: () => setConnecting(!connecting) }, icon('link'), 'Conectar');
    const undoBtn = h('button', { class: 'btn btn--ghost', type: 'button', id: 'mm-undo', disabled: true, onclick: undo }, icon('undo'), 'Deshacer');

    const textInput = h('input', {
      class: 'input', type: 'text', id: 'mm-text', maxlength: L.text, autocomplete: 'off', placeholder: 'Escribe la idea', 'aria-label': 'Texto de la idea elegida',
      oninput: () => {
        const n = byId(selected);
        if (!n) return;
        n.text = textInput.value;
        refreshNode(n);
        nodeEls.get(n.id).classList.add('is-selected');
        save();
        nodeEls.forEach((el, id) => el.setAttribute('aria-label', describe(byId(id))));
      },
    });
    const colorHost = h('div', { class: 'swatches swatches--sm', role: 'radiogroup', 'aria-label': 'Color de la idea' });
    const linksHost = h('div', { class: 'mm__ties' });
    const linkSelect = h('select', {
      class: 'select', id: 'mm-link', 'aria-label': 'Conectar la idea con otra',
      onchange: () => {
        const to = linkSelect.value;
        linkSelect.value = '';
        if (to && selected) toggleLink(selected, to);
      },
    });
    const delBtn = h('button', { class: 'btn btn--danger btn--sm', type: 'button', id: 'mm-delete', onclick: () => removeNode(selected) }, icon('trash'), 'Borrar idea');
    const panelEmpty = h('p', { class: 'mm__tip', id: 'mm-tip' }, 'Toca una idea para editarla y arrástrala para moverla. «Añadir idea» crea una nueva junto a la elegida y la conecta con ella.');
    const panelBody = h(
      'div',
      { class: 'mm__fields' },
      h('label', { class: 'note-field', for: 'mm-text' }, h('span', null, 'Texto de la idea'), textInput),
      h('div', { class: 'note-field' }, h('span', null, 'Color'), colorHost),
      h('div', { class: 'note-field' }, h('span', null, 'Conexiones'), linksHost, h('label', { class: 'sr-only', for: 'mm-link' }, 'Conectar con otra idea'), linkSelect),
      delBtn
    );
    const panel = h('div', { class: 'mm__panel', id: 'mm-panel' }, panelEmpty, panelBody);

    function paintPanel() {
      const n = selected ? byId(selected) : null;
      panelEmpty.hidden = !!n;
      panelBody.hidden = !n;
      connectBtn.disabled = !n;
      if (!n) return;
      if (document.activeElement !== textInput) textInput.value = n.text;

      colorHost.replaceChildren(
        ...[{ hex: '', name: 'Sin color' }].concat(Z.config.colors).map((c) =>
          h(
            'label',
            { class: 'swatch swatch--sm' + (c.hex ? '' : ' swatch--auto'), style: c.hex ? { '--c': c.hex } : null, title: c.name },
            h('input', {
              type: 'radio', name: 'mm-color', value: c.hex, checked: (n.color || '') === c.hex, 'aria-label': c.name,
              onchange: () => {
                snapshot();
                n.color = c.hex || null;
                refreshNode(n);
                nodeEls.get(n.id).classList.add('is-selected');
                save();
              },
            }),
            h('span', null, icon('check'))
          )
        )
      );

      const ties = linksOf(n.id);
      linksHost.replaceChildren(
        ties.length
          ? h(
              'ul',
              { class: 'mm__tielist' },
              ties.map((l) => {
                const o = byId(other(l, n.id));
                return h(
                  'li',
                  { class: 'mm__tie' },
                  h('span', null, label(o)),
                  h('button', { class: 'icon-btn icon-btn--sm', type: 'button', title: 'Quitar la conexión', 'aria-label': 'Quitar la conexión con ' + label(o), onclick: () => toggleLink(n.id, o.id) }, icon('x'))
                );
              })
            )
          : h('p', { class: 'mm__none' }, 'Sin conexiones todavía.')
      );

      const linked = new Set(ties.map((l) => other(l, n.id)));
      linkSelect.replaceChildren(
        h('option', { value: '' }, 'Conectar con…'),
        ...data.nodes.filter((x) => x.id !== n.id && !linked.has(x.id)).map((x) => h('option', { value: x.id }, label(x)))
      );
    }

    render();
    paintPanel();
    undoBtn.disabled = !undoStack.length;
    const wrapper = h(
      'div',
      { class: 'mm' },
      h('div', { class: 'mm__bar' }, addBtn, connectBtn, undoBtn, count),
      status,
      h('div', { class: 'mm__stage' }, canvas),
      panel
    );
    return wrapper;
  };
})();
