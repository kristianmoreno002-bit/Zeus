/* ==========================================================================
   Zeus · utilidades de interfaz
   h() construye nodos del DOM sin innerHTML, así el texto del usuario
   nunca se interpreta como HTML.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const SVG_NS = 'http://www.w3.org/2000/svg';

  // Propiedades que deben asignarse como propiedad del elemento, no como atributo
  const PROPS = new Set(['value', 'checked', 'selected', 'disabled', 'hidden', 'draggable']);

  function append(el, child) {
    if (child === null || child === undefined || child === false || child === true) return;
    if (Array.isArray(child)) child.forEach((c) => append(el, c));
    else if (child instanceof Node) el.appendChild(child);
    else el.appendChild(document.createTextNode(String(child)));
  }

  /**
   * h('button', { class: 'btn', onclick: fn }, 'Texto', icon('plus'))
   * Declara `type` antes que `value` en inputs para que el valor se aplique bien.
   */
  function h(tag, props, ...children) {
    const el = document.createElement(tag);
    if (props) {
      for (const key of Object.keys(props)) {
        const v = props[key];
        if (v === undefined || v === null || v === false) continue;
        if (key === 'class') el.className = v;
        else if (key === 'dataset') Object.assign(el.dataset, v);
        else if (key === 'style' && typeof v === 'object') {
          for (const p of Object.keys(v)) {
            if (p.startsWith('--')) el.style.setProperty(p, v[p]);
            else el.style[p] = v[p];
          }
        } else if (key.length > 2 && key.startsWith('on') && typeof v === 'function') {
          el.addEventListener(key.slice(2).toLowerCase(), v);
        } else if (PROPS.has(key)) el[key] = v;
        else el.setAttribute(key, v === true ? '' : String(v));
      }
    }
    children.forEach((c) => append(el, c));
    return el;
  }

  function icon(name, extraClass) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'icon' + (extraClass ? ' ' + extraClass : ''));
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const use = document.createElementNS(SVG_NS, 'use');
    use.setAttribute('href', '#i-' + name);
    svg.appendChild(use);
    return svg;
  }

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const plural = (n, one, many) => (n === 1 ? one : many);
  const capitalize = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

  /** Texto con **negritas** convertido en nodos (nunca se interpreta HTML). */
  function rich(text) {
    return String(text)
      .split('**')
      .map((part, i) => (i % 2 ? h('strong', null, part) : part))
      .filter((part) => part !== '');
  }

  /** Minúsculas y sin tildes, para buscar sin importar la ortografía. */
  const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  /* ---------- Diálogos ---------- */

  function modal(content, options) {
    const opts = options || {};
    const dlg = h('dialog', { class: 'modal' + (opts.className ? ' ' + opts.className : ''), 'aria-label': opts.label }, content);
    document.body.appendChild(dlg);

    // Cerrar al pulsar el fondo, pero no si la selección de texto terminó fuera
    let downOnBackdrop = false;
    dlg.addEventListener('mousedown', (e) => {
      downOnBackdrop = e.target === dlg;
    });
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg && downOnBackdrop) dlg.close();
    });
    dlg.addEventListener('close', () => {
      dlg.remove();
      if (opts.onClose) opts.onClose();
    });

    dlg.showModal();
    return dlg;
  }

  function confirmDialog(options) {
    return new Promise((resolve) => {
      let accepted = false;
      const dlg = modal(
        h(
          'div',
          { class: 'modal__body' },
          h('h2', { class: 'section-title' }, options.title),
          options.message ? h('p', { class: 'modal__text' }, options.message) : null,
          h(
            'div',
            { class: 'modal__foot' },
            h('button', { class: 'btn btn--ghost', type: 'button', autofocus: true, onclick: () => dlg.close() }, 'Cancelar'),
            h(
              'button',
              {
                class: 'btn ' + (options.danger ? 'btn--danger-solid' : 'btn--primary'),
                type: 'button',
                onclick: () => {
                  accepted = true;
                  dlg.close();
                },
              },
              options.confirmLabel || 'Confirmar'
            )
          )
        ),
        { label: options.title, onClose: () => resolve(accepted) }
      );
    });
  }

  /* ---------- Avisos ---------- */

  function toast(message, options) {
    const opts = options || {};
    const host = document.getElementById('toasts');
    if (!host) return;
    let timer;
    const node = h('div', { class: 'toast' }, h('span', null, message));
    const close = () => {
      clearTimeout(timer);
      node.classList.add('is-leaving');
      setTimeout(() => node.remove(), 200);
    };
    if (opts.action) {
      node.appendChild(
        h(
          'button',
          {
            class: 'toast__action',
            type: 'button',
            onclick: () => {
              opts.action.onClick();
              close();
            },
          },
          opts.action.label
        )
      );
    }
    host.appendChild(node);
    while (host.children.length > 3) host.firstElementChild.remove();
    timer = setTimeout(close, opts.timeout || (opts.action ? 7000 : 3500));
  }

  Z.ui = { h, icon, $, $$, plural, capitalize, fold, rich, modal, confirm: confirmDialog, toast };
})();
