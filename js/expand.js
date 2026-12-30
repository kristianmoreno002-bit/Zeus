/* ==========================================================================
   Zeus · modo ampliado
   Pone un editor (dibujo, libros, historietas) a toda la pantalla, por encima del menú, la barra
   superior y el asistente, para trabajar con más sitio, sobre todo en el teléfono.

   · El editor no se mueve de su sitio en el documento: solo cambia de estilo (clase `is-expanded`),
     así no se pierde lo que se está escribiendo ni dibujando.
   · El estado sobrevive a un repintado de la vista (el nodo nuevo vuelve a ampliarse) mientras se siga
     en la misma ruta; al cambiar de ruta, o con Esc, se sale.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon } = Z.ui;

  let on = false;
  let path = '';
  let current = null; // nodo ampliado ahora
  const listeners = new Set();

  const hashNow = () => location.hash || '#/';

  /**
   * Con el teclado del teléfono abierto el área visible es más baja que la ventana: el editor ampliado
   * se ajusta a ella (si no, el teclado taparía la parte de abajo). Con el teclado cerrado no hace nada.
   */
  function fit(vh, top) {
    if (!current) return;
    const keyboard = on && vh && window.innerHeight - vh > 80;
    current.classList.toggle('has-vv', !!keyboard);
    if (keyboard) {
      current.style.setProperty('--vvh', Math.round(vh) + 'px');
      current.style.setProperty('--vvt', Math.round(top || 0) + 'px');
    } else {
      current.style.removeProperty('--vvh');
      current.style.removeProperty('--vvt');
    }
  }
  const vv = window.visualViewport;
  if (vv) {
    const onVV = () => fit(vv.height, vv.offsetTop);
    vv.addEventListener('resize', onVV);
    vv.addEventListener('scroll', onVV);
  }

  function paint() {
    document.body.classList.toggle('has-expanded', on);
    if (current) current.classList.toggle('is-expanded', on);
    if (!on && current) fit(0, 0);
    else if (on && vv) fit(vv.height, vv.offsetTop);
    listeners.forEach((fn) => {
      try {
        fn(on);
      } catch (e) {
        /* un fallo de un editor no debe impedir salir */
      }
    });
  }

  function exit() {
    if (!on) return;
    on = false;
    paint();
    current = null;
  }

  function enter(node) {
    if (current && current !== node) current.classList.remove('is-expanded');
    current = node;
    on = true;
    path = hashNow();
    paint();
  }

  /**
   * Hace que `node` se pueda ampliar y devuelve su botón «Ampliar» / «Reducir».
   * `onChange(isOn)` se llama cuando el editor se amplía o se reduce, para ajustar su tamaño.
   */
  function attach(node, onChange) {
    const label = h('span', null, 'Ampliar');
    const btn = h(
      'button',
      {
        class: 'btn btn--ghost expand-btn', type: 'button', id: 'expand-btn', 'aria-pressed': 'false',
        title: 'Ampliar el editor a toda la pantalla', 'aria-label': 'Ampliar',
        onclick: () => (on && current === node ? exit() : enter(node)),
      },
      icon('expand'),
      label
    );
    let seen = false; // el nodo ya estuvo en la página
    const sync = (isOn) => {
      if (node.isConnected) seen = true;
      else if (seen) {
        listeners.delete(sync); // la vista se repintó y este editor ya no existe
        return;
      }
      const mine = isOn && current === node;
      btn.setAttribute('aria-pressed', String(mine));
      btn.title = mine ? 'Volver al tamaño normal (Esc)' : 'Ampliar el editor a toda la pantalla';
      label.textContent = mine ? 'Reducir' : 'Ampliar';
      btn.setAttribute('aria-label', label.textContent);
      btn.firstElementChild.replaceWith(icon(mine ? 'shrink' : 'expand'));
      if (onChange) onChange(mine);
    };
    listeners.add(sync);
    // Si la vista se repintó estando ampliado, el editor nuevo vuelve a ampliarse
    if (on && path === hashNow()) {
      current = node;
      node.classList.add('is-expanded');
      setTimeout(paint, 0);
    }
    return btn;
  }

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !on || e.defaultPrevented) return;
    if (document.querySelector('dialog[open]')) return; // Esc cierra primero el diálogo
    exit();
  });
  window.addEventListener('hashchange', () => {
    if (on && hashNow() !== path) exit();
  });

  Z.expand = { attach, enter, exit, isOn: () => on, onChange: (fn) => listeners.add(fn), _fit: fit };
})();
