/* ==========================================================================
   Zeus · diálogo «Personalizar Inicio»
   Cada widget se puede mostrar u ocultar, hacer más ancho y mover de sitio.
   Los cambios se aplican al momento (se ven detrás del diálogo) y se guardan solos
   en este dispositivo; no hay botón de guardar.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon } = Z.ui;

  function open() {
    if (document.querySelector('.modal--home')) return;

    const catalog = new Map(Z.config.homeWidgets.map((w) => [w.id, w]));
    const list = h('ol', { class: 'home-list', 'aria-label': 'Widgets de Inicio' });
    const status = h('p', { class: 'home-status', role: 'status', 'aria-live': 'polite' });
    const resetBtn = h('button', { class: 'btn btn--ghost', type: 'button', id: 'home-reset', onclick: reset }, 'Restablecer');

    const say = (message) => {
      status.textContent = message || '';
    };

    function update(id, patch) {
      Z.prefs.setHome(Z.prefs.home().map((w) => (w.id === id ? Object.assign({}, w, patch) : w)));
    }

    function move(id, delta) {
      const all = Z.prefs.home();
      const from = all.findIndex((w) => w.id === id);
      const to = from + delta;
      if (from < 0 || to < 0 || to >= all.length) return;
      const [item] = all.splice(from, 1);
      all.splice(to, 0, item);
      Z.prefs.setHome(all);
      paint();
      // La fila se vuelve a pintar: el foco se devuelve al botón que se acaba de usar
      const again = list.querySelector('[data-widget="' + id + '"] [data-move="' + (delta < 0 ? 'up' : 'down') + '"]');
      const fallback = list.querySelector('[data-widget="' + id + '"] [data-move]:not(:disabled)');
      (again && !again.disabled ? again : fallback || list).focus();
      say(catalog.get(id).name + ': posición ' + (to + 1) + ' de ' + all.length + '.');
    }

    function reset() {
      Z.prefs.resetHome();
      paint();
      say('Inicio restablecido.');
    }

    function row(w, index, total) {
      const meta = catalog.get(w.id);
      const switchId = 'home-show-' + w.id;
      const up = h('button', { class: 'icon-btn icon-btn--sm home-move home-move--up', type: 'button', 'data-move': 'up', disabled: index === 0, 'aria-label': 'Subir ' + meta.name, title: 'Subir', onclick: () => move(w.id, -1) }, icon('chevron-left'));
      const down = h('button', { class: 'icon-btn icon-btn--sm home-move home-move--down', type: 'button', 'data-move': 'down', disabled: index === total - 1, 'aria-label': 'Bajar ' + meta.name, title: 'Bajar', onclick: () => move(w.id, 1) }, icon('chevron-left'));

      const width = ['normal', 'wide'].map((v) =>
        h(
          'label',
          { class: 'segmented__opt' },
          h('input', { type: 'radio', name: 'home-width-' + w.id, value: v, checked: (v === 'wide') === w.wide, disabled: !w.show, onchange: () => update(w.id, { wide: v === 'wide' }) }),
          h('span', null, v === 'wide' ? 'Ancho' : 'Normal')
        )
      );

      return h(
        'li',
        { class: 'home-row' + (w.show ? '' : ' is-off'), 'data-widget': w.id },
        h(
          'div',
          { class: 'home-row__main' },
          h('input', { class: 'home-switch', type: 'checkbox', id: switchId, checked: w.show, onchange: (e) => {
            update(w.id, { show: e.target.checked });
            paint();
            const again = list.querySelector('#' + switchId);
            if (again) again.focus();
          } }),
          h('label', { class: 'home-row__text', for: switchId }, h('span', { class: 'home-row__name' }, meta.name), h('span', { class: 'home-row__desc' }, meta.description))
        ),
        h(
          'div',
          { class: 'home-row__tools' },
          h('div', { class: 'segmented segmented--sm', role: 'radiogroup', 'aria-label': 'Tamaño de ' + meta.name }, width),
          h('div', { class: 'home-moves' }, up, down)
        )
      );
    }

    function paint() {
      const all = Z.prefs.home();
      list.replaceChildren(...all.map((w, i) => row(w, i, all.length)));
      resetBtn.disabled = !Z.prefs.isCustomized();
    }

    paint();

    const dlg = Z.ui.modal(
      h(
        'div',
        { class: 'modal__body' },
        h('div', { class: 'modal__head' }, h('h2', null, 'Personalizar Inicio'), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Cerrar', onclick: () => dlg.close() }, icon('x'))),
        h('p', { class: 'modal__text' }, 'Elige qué ves al abrir Zeus y en qué orden. Los cambios se guardan solos, solo en este dispositivo: tu teléfono y tu computador pueden verse distintos.'),
        list,
        status,
        h('div', { class: 'modal__foot' }, resetBtn, h('button', { class: 'btn btn--primary', type: 'button', id: 'home-done', onclick: () => dlg.close() }, 'Listo'))
      ),
      { label: 'Personalizar Inicio', className: 'modal--home' }
    );
    return dlg;
  }

  Z.homeDialog = { open };
})();
