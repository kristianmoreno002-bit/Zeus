/* ==========================================================================
   Zeus · editor de texto con formato (hoja + barra de herramientas)

   Es un div editable del navegador. Las negritas, cursivas, subrayado, color y tipo de letra se aplican
   con los comandos del propio navegador (así Ctrl+Z y el teclado del móvil funcionan como siempre);
   el tamaño usa el truco de «fontSize 7» y se cambia después por puntos exactos.

   Lo que se guarda no es el HTML de la hoja: Z.richText lo convierte a su modelo (ver rich-text.js).
   La barra no le quita el foco a la hoja (mousedown cancelado) y recuerda la última selección para
   poder usar sus menús con el teclado.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon } = Z.ui;
  const RT = Z.richText;

  const COLORS = [
    ['Rojo', '#e11d48'], ['Naranja', '#ea580c'], ['Ámbar', '#ca8a04'], ['Verde', '#16a34a'], ['Turquesa', '#0d9488'],
    ['Azul', '#2563eb'], ['Violeta', '#7c3aed'], ['Rosa', '#db2777'], ['Marrón', '#92400e'], ['Gris', '#6b7280'],
  ];
  const fontById = (id) => RT.FONTS.find((f) => f.id === id) || RT.FONTS[0];

  const keep = (e) => e.preventDefault(); // pulsar la barra no le quita el foco ni la selección a la hoja
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const exec = (name, value) => document.execCommand(name, false, value === undefined ? null : value);

  let active = null; // el editor que está en pantalla (solo hay uno a la vez)
  let openPop = null; // menú desplegado: { pop, trigger, close }

  function closePop(returnFocus) {
    if (!openPop) return;
    const p = openPop;
    openPop = null;
    p.pop.hidden = true;
    p.trigger.setAttribute('aria-expanded', 'false');
    if (returnFocus) p.trigger.focus();
  }

  document.addEventListener('selectionchange', () => active && active.sync());
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (openPop && !openPop.pop.contains(e.target) && !openPop.trigger.contains(e.target)) closePop();
    },
    true
  );

  /**
   * Crea el editor. Opciones:
   *   onInput()  cuando cambia el contenido (el que llama decide cuándo guardar)
   *   onLimit()  cuando se rechaza texto por llegar al máximo
   *   label, placeholder
   */
  function create(opts) {
    const o = opts || {};
    const max = Z.booksDb.limits.chars;
    let editable = false;
    let saved = null; // última selección dentro de la hoja
    let pendingSize = null; // tamaño elegido con el cursor sin selección: se aplica al escribir
    let pendingAt = null;
    let pendingOffsets = null; // dónde dejar el cursor al volver a pintar la hoja

    const surface = h('div', {
      class: 'paper__text paper__rich is-empty', id: 'chapter-text', contenteditable: 'false', role: 'textbox', 'aria-multiline': 'true',
      'aria-label': o.label || 'Texto del capítulo', 'aria-describedby': 'chapter-counts', spellcheck: true, lang: 'es', 'data-placeholder': o.placeholder || '',
      'data-focus-key': 'chapter-text', 'aria-busy': 'true',
    });

    const inside = (node) => !!node && surface.contains(node);
    function selectionInside() {
      const s = window.getSelection();
      return s && s.rangeCount && inside(s.anchorNode) && inside(s.focusNode) ? s : null;
    }
    function remember() {
      const s = selectionInside();
      if (s) saved = s.getRangeAt(0).cloneRange();
    }
    function applySaved() {
      const s = window.getSelection();
      let r = saved;
      if (!r || !inside(r.startContainer) || !inside(r.endContainer)) {
        r = document.createRange();
        r.selectNodeContents(surface);
        r.collapse(false);
      }
      s.removeAllRanges();
      s.addRange(r);
    }

    /* ---------- Posición del cursor en caracteres (para volver a pintar sin perderlo) ---------- */

    function offsets() {
      const s = selectionInside();
      if (!s) return null;
      const r = s.getRangeAt(0);
      const pre = document.createRange();
      pre.selectNodeContents(surface);
      pre.setEnd(r.startContainer, r.startOffset);
      const a = pre.toString().length;
      pre.setEnd(r.endContainer, r.endOffset);
      return [a, pre.toString().length];
    }
    function placeOffsets(pair) {
      const walker = document.createTreeWalker(surface, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let pos = 0;
      let startSet = false;
      let node = walker.nextNode();
      let last = null;
      while (node) {
        const len = node.nodeValue.length;
        if (!startSet && pair[0] <= pos + len) {
          range.setStart(node, pair[0] - pos);
          startSet = true;
        }
        if (startSet && pair[1] <= pos + len) {
          range.setEnd(node, pair[1] - pos);
          break;
        }
        pos += len;
        last = node;
        node = walker.nextNode();
      }
      if (!startSet) {
        if (last) range.setStart(last, last.nodeValue.length);
        else range.setStart(surface, 0);
      }
      if (!node) range.setEnd(range.startContainer, range.startOffset);
      const s = window.getSelection();
      s.removeAllRanges();
      s.addRange(range);
      remember();
    }
    surface.addEventListener('focus', () => {
      try {
        exec('defaultParagraphSeparator', 'p');
      } catch (e) {
        /* no todos los navegadores lo admiten */
      }
      if (pendingOffsets) {
        const pair = pendingOffsets;
        pendingOffsets = null;
        placeOffsets(pair);
      }
    });

    /* ---------- Estado de la hoja ---------- */

    const used = () => surface.textContent.length + surface.children.length + surface.querySelectorAll('br').length;
    function placeholder() {
      const first = surface.firstElementChild;
      const empty = !surface.firstChild || (surface.children.length === 1 && !first.textContent);
      surface.classList.toggle('is-empty', empty);
    }
    function ensureParagraph() {
      if (surface.firstChild) return;
      const p = h('p', null, h('br'));
      surface.append(p);
      const r = document.createRange();
      r.setStart(p, 0);
      r.collapse(true);
      const s = window.getSelection();
      s.removeAllRanges();
      s.addRange(r);
    }

    /** Pasa los <font size=7> que crea el navegador a un tamaño en puntos exacto. */
    function convertFonts(pt) {
      const css = RT.cssSize(pt);
      let n = 0;
      surface.querySelectorAll('font[size]').forEach((f) => {
        if (f.getAttribute('size') !== '7') return;
        f.removeAttribute('size');
        f.style.fontSize = css;
        f.querySelectorAll('[style*="font-size"]').forEach((inner) => {
          inner.style.removeProperty('font-size');
          if (!inner.getAttribute('style')) inner.removeAttribute('style');
        });
        n++;
      });
      return n;
    }

    surface.addEventListener('beforeinput', (e) => {
      if (!editable) return;
      const t = e.inputType || '';
      if (!/^insert/.test(t) || t === 'insertCompositionText' || t === 'insertFromPaste') return; // el pegado se controla en su evento
      const add = t === 'insertText' || t === 'insertReplacementText' ? (e.data || '').length : 1;
      if (used() + add > max) {
        e.preventDefault();
        if (o.onLimit) o.onLimit();
      }
    });

    surface.addEventListener('input', () => {
      if (pendingSize !== null) {
        convertFonts(pendingSize);
        pendingSize = null;
        pendingAt = null;
      }
      ensureParagraph();
      placeholder();
      if (o.onInput) o.onInput();
    });

    function insertPlain(raw) {
      let text = String(raw || '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u200B\uFEFF]/g, '').replace(/\u00A0/g, ' ');
      const room = max - used();
      if (text.length > room) {
        text = text.slice(0, Math.max(0, room));
        if (o.onLimit) o.onLimit();
      }
      if (!text) return;
      if (text.indexOf('\n') === -1) exec('insertText', text);
      else exec('insertHTML', text.split('\n').map((l) => '<p>' + (esc(l) || '<br>') + '</p>').join(''));
    }
    // Se pega siempre como texto plano: el formato de otras páginas no entra
    surface.addEventListener('paste', (e) => {
      e.preventDefault();
      if (!editable) return;
      insertPlain(e.clipboardData ? e.clipboardData.getData('text/plain') : '');
    });
    // Soltar contenido de otras páginas dentro de la hoja no está permitido (se pega con Ctrl+V)
    ['dragover', 'drop'].forEach((name) => surface.addEventListener(name, (e) => e.preventDefault()));
    surface.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && openPop) closePop();
    });

    /* ---------- Comandos ---------- */

    function command(fn) {
      if (!editable) return;
      const a = document.activeElement;
      const had = !!selectionInside();
      if (a !== surface && !toolbar.contains(a)) surface.focus({ preventScroll: true });
      if (!had) applySaved();
      const onToolbar = toolbar.contains(a) ? a : null;
      fn();
      // quien usa el teclado en la barra se queda donde estaba (el navegador puede llevar el foco a la hoja al aplicar el formato)
      if (onToolbar && document.activeElement !== onToolbar) onToolbar.focus({ preventScroll: true });
      remember();
      sync();
      const s = window.getSelection();
      if (s && s.rangeCount && !s.getRangeAt(0).collapsed && o.onInput) o.onInput();
    }

    const toggle = (name) => command(() => exec(name));
    const baseColor = () => getComputedStyle(surface).color;

    function setColor(hex) {
      command(() => {
        exec('styleWithCSS', true);
        exec('foreColor', hex || RT.rgbToHex(baseColor()));
      });
    }
    function setFont(id) {
      command(() => {
        exec('styleWithCSS', true);
        exec('fontName', fontById(id).stack);
      });
    }
    function setSize(pt) {
      command(() => {
        exec('styleWithCSS', false);
        exec('fontSize', '7');
        const n = convertFonts(pt);
        const s = window.getSelection();
        if (!n && s && s.rangeCount && s.getRangeAt(0).collapsed) {
          pendingSize = pt;
          pendingAt = { node: s.anchorNode, offset: s.anchorOffset };
        } else {
          pendingSize = null;
          pendingAt = null;
        }
      });
    }
    /**
     * «Quitar formato». Con el cursor sin selección anula el formato pendiente; con texto seleccionado se hace sobre el modelo
     * (el comando del navegador se vuelve lentísimo, o se cuelga, con muchos tramos) y se puede deshacer desde el aviso.
     */
    function clearFormat() {
      command(() => {
        const s = window.getSelection();
        if (!s || !s.rangeCount || s.getRangeAt(0).collapsed) {
          exec('removeFormat');
          pendingSize = null;
          pendingAt = null;
          return;
        }
        const pair = offsets();
        const before = string();
        const doc = RT.fromEditor(surface);
        if (!pair || before === null) return;
        RT.clearRange(doc, pair[0], pair[1]);
        RT.render(doc, surface);
        placeholder();
        placeOffsets(pair);
        if (o.onInput) o.onInput();
        if (Z.ui.toast) {
          Z.ui.toast('Formato quitado', {
            timeout: 8000,
            action: {
              label: 'Deshacer',
              onClick: () => {
                if (!surface.isConnected) return;
                load(before);
                placeOffsets(pair);
                if (o.onInput) o.onInput();
              },
            },
          });
        }
      });
    }

    /** Tamaño, color y letra donde está el cursor (o al inicio de la selección). */
    function metrics() {
      const s = selectionInside();
      let node = null;
      if (s) {
        const r = s.getRangeAt(0);
        node = r.startContainer;
        if (node.nodeType === 1 && node.childNodes[r.startOffset] && !r.collapsed) node = node.childNodes[r.startOffset];
      }
      let el = node && node.nodeType === 3 ? node.parentElement : node;
      if (!el || !inside(el)) el = surface.firstElementChild || surface;
      const st = getComputedStyle(el);
      const base = parseFloat(getComputedStyle(surface).fontSize) || 16;
      const pt = Math.round(((parseFloat(st.fontSize) || base) / base) * RT.BASE_PT * 2) / 2;
      return {
        pt: pendingSize !== null ? pendingSize : pt,
        color: st.color === baseColor() ? null : RT.rgbToHex(st.color),
        font: RT.fontFromFamily(st.fontFamily) || RT.DEFAULT_FONT,
      };
    }

    function stepSize(dir) {
      const cur = metrics().pt;
      const list = RT.SIZES;
      let next;
      if (dir > 0) next = list.find((n) => n > cur + 0.01);
      else next = list.slice().reverse().find((n) => n < cur - 0.01);
      if (next === undefined) return;
      setSize(next);
    }

    /* ---------- Barra ---------- */

    const glyph = (cls, text) => h('span', { class: 'rt-g ' + cls, 'aria-hidden': 'true' }, text);
    const button = (id, label, content, onclick, extra) =>
      h('button', Object.assign({ type: 'button', class: 'rt-btn', id, 'aria-label': label, title: label, onmousedown: keep, onclick }, extra || {}), content);

    function menu(id, label, content, build, align) {
      const trigger = h('button', {
        type: 'button', class: 'rt-btn rt-btn--menu', id, 'aria-label': label, title: label, 'aria-haspopup': 'true', 'aria-expanded': 'false', onmousedown: keep,
        onclick: (e) => toggleMenu(e.detail === 0),
        onkeydown: (e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            toggleMenu(true, true);
          }
        },
      }, content, icon('chevron-down', 'rt-caret'));
      const pop = h('div', {
        class: 'rt-pop rt-pop--' + (align || 'start'), id: id + '-menu', role: 'menu', 'aria-label': label, hidden: true,
        onkeydown: (e) => {
          const items = Array.from(pop.querySelectorAll('[role^="menuitem"]'));
          const at = items.indexOf(document.activeElement);
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            closePop(true);
          } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (items.length) items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
          } else if (e.key === 'Home' || e.key === 'End') {
            e.preventDefault();
            if (items.length) items[e.key === 'Home' ? 0 : items.length - 1].focus();
          } else if (e.key === 'Tab') {
            closePop();
          }
        },
      });
      function toggleMenu(byKeyboard, forceOpen) {
        if (openPop && openPop.pop === pop && !forceOpen) {
          closePop();
          return;
        }
        closePop();
        const choose = (fn) => (e) => {
          const fromKeys = e && e.detail === 0;
          closePop();
          fn();
          if (fromKeys) surface.focus({ preventScroll: true });
        };
        pop.replaceChildren(...build(choose));
        pop.hidden = false;
        trigger.setAttribute('aria-expanded', 'true');
        openPop = { pop, trigger };
        if (byKeyboard) {
          const first = pop.querySelector('[aria-checked="true"]') || pop.querySelector('[role^="menuitem"]');
          if (first) first.focus();
        }
      }
      return h('span', { class: 'rt-menu' }, trigger, pop);
    }

    const item = (label, checked, onclick, extra) =>
      h('button', Object.assign({ type: 'button', role: 'menuitemradio', class: 'rt-item', 'aria-checked': checked ? 'true' : 'false', onmousedown: keep, onclick }, extra || {}), label);

    const bold = button('rt-bold', 'Negrita (Ctrl+B)', glyph('rt-g--b', 'N'), () => toggle('bold'), { 'aria-pressed': 'false' });
    const italic = button('rt-italic', 'Cursiva (Ctrl+I)', glyph('rt-g--i', 'C'), () => toggle('italic'), { 'aria-pressed': 'false' });
    const underline = button('rt-underline', 'Subrayado (Ctrl+U)', glyph('rt-g--u', 'S'), () => toggle('underline'), { 'aria-pressed': 'false' });

    const fontName = h('span', { class: 'rt-label', id: 'rt-font-name' }, fontById(RT.DEFAULT_FONT).name);
    const fontMenu = menu('rt-font', 'Tipo de letra', fontName, (choose) =>
      RT.FONTS.map((f) => item(f.name, metrics().font === f.id, choose(() => setFont(f.id)), { style: { fontFamily: f.stack }, 'data-font': f.id }))
    );

    const sizeLabel = h('span', { class: 'rt-label rt-label--num', id: 'rt-size-label' }, String(RT.BASE_PT));
    const sizeMenu = menu('rt-size', 'Tamaño de letra', sizeLabel, (choose) =>
      RT.SIZES.map((n) => item(String(n), metrics().pt === n, choose(() => setSize(n)), { 'data-size': n }))
    );
    const smaller = button('rt-smaller', 'Letra más pequeña', [glyph('rt-g--a', 'A'), glyph('rt-g--step', '−')], () => stepSize(-1));
    const bigger = button('rt-bigger', 'Letra más grande', [glyph('rt-g--a', 'A'), glyph('rt-g--step', '+')], () => stepSize(1));

    const colorBar = h('span', { class: 'rt-colorbar', 'aria-hidden': 'true' });
    const colorMenu = menu(
      'rt-color', 'Color de la letra', [glyph('rt-g--a', 'A'), colorBar],
      (choose) => {
        const cur = metrics().color;
        const swatches = COLORS.map(([name, hex]) =>
          h('button', {
            type: 'button', role: 'menuitemradio', class: 'rt-swatch', 'aria-checked': cur === hex ? 'true' : 'false', 'aria-label': name, title: name,
            style: { '--sw': hex }, 'data-color': hex, onmousedown: keep, onclick: choose(() => setColor(hex)),
          })
        );
        const custom = h('input', {
          type: 'color', class: 'rt-custom-input', id: 'rt-color-custom', value: cur || '#2563eb', 'aria-label': 'Elegir otro color',
          onchange: () => {
            closePop();
            setColor(custom.value);
          },
        });
        return [
          item('Automático', cur === null, choose(() => setColor(null)), { class: 'rt-item rt-item--wide', 'data-color': 'auto' }),
          h('div', { class: 'rt-swatches' }, swatches),
          h('label', { class: 'rt-item rt-item--wide rt-custom' }, 'Otro color…', custom),
        ];
      },
      'end'
    );
    const clear = button('rt-clear', 'Quitar formato', glyph('rt-g--clear', ['T', h('span', { class: 'rt-sub' }, 'x')]), clearFormat);

    const toolbar = h(
      'div',
      { class: 'rt-toolbar', role: 'toolbar', 'aria-label': 'Formato del texto', 'aria-controls': 'chapter-text', id: 'rt-toolbar' },
      h('span', { class: 'rt-group', role: 'group', 'aria-label': 'Estilo' }, bold, italic, underline),
      h('span', { class: 'rt-group', role: 'group', 'aria-label': 'Letra' }, fontMenu),
      h('span', { class: 'rt-group', role: 'group', 'aria-label': 'Tamaño' }, smaller, sizeMenu, bigger),
      h('span', { class: 'rt-group', role: 'group', 'aria-label': 'Color' }, colorMenu, clear)
    );
    toolbar.addEventListener('mousedown', (e) => {
      // las barras de la propia barra (huecos) tampoco quitan el foco
      if (e.target === toolbar || (e.target.classList && e.target.classList.contains('rt-group'))) e.preventDefault();
    });

    function sync() {
      if (!surface.isConnected || !selectionInside()) return;
      remember();
      if (pendingSize !== null && pendingAt) {
        const s = window.getSelection();
        if (s.anchorNode !== pendingAt.node || s.anchorOffset !== pendingAt.offset) {
          pendingSize = null;
          pendingAt = null;
        }
      }
      const m = metrics();
      [['bold', bold], ['italic', italic], ['underline', underline]].forEach(([name, el]) => {
        let on = false;
        try {
          on = document.queryCommandState(name);
        } catch (e) {
          /* ignorar */
        }
        el.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      sizeLabel.textContent = String(m.pt);
      fontName.textContent = fontById(m.font).name;
      colorBar.style.setProperty('--sw', m.color || 'currentColor');
    }

    /* ---------- Contenido ---------- */

    function setEditable(on) {
      editable = on;
      surface.setAttribute('contenteditable', on ? 'true' : 'false');
      surface.setAttribute('aria-busy', on ? 'false' : 'true');
      toolbar.classList.toggle('is-disabled', !on);
      toolbar.querySelectorAll('button').forEach((b) => (b.disabled = !on));
    }
    setEditable(false);

    function load(str) {
      RT.render(RT.parse(str || ''), surface);
      placeholder();
    }

    /** Lo que se guarda (cadena de texto), o null si la hoja ya no está en pantalla. */
    function string() {
      if (!surface.isConnected) return null;
      return RT.serialize(RT.fromEditor(surface));
    }
    /** Texto de la hoja con saltos de línea, para contar palabras sin analizar el formato. */
    const plain = () => (surface.isConnected ? surface.innerText : surface.textContent).replace(/[\u200B\uFEFF]/g, '');

    const api = {
      surface, toolbar, load, string, plain, sync, setEditable, offsets,
      focus: () => surface.focus({ preventScroll: true }),
      restoreOffsets: (pair) => (pendingOffsets = pair || null),
      destroy() {
        if (active === api) active = null;
        closePop();
      },
    };
    active = api;
    return api;
  }

  Z.richEditor = { create, COLORS };
})();
