/* ==========================================================================
   Zeus · editor de tarjetas de estudio
   Dos modos: editar el mazo y estudiar. Al estudiar, cada tarjeta que sabes sube de
   caja y tarda más en volver; la que fallas vuelve a la primera (cajas de Leitner,
   ver Z.noteTypes.cards). El avance se guarda en la propia nota.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon, plural } = Z.ui;
  const D = Z.dates;

  const MAX_RETRIES = 2; // cuántas veces más se pregunta una tarjeta fallada en la misma sesión
  // La sesión de estudio se recuerda aunque la vista se repinte (p. ej. por un aviso del navegador)
  const sessions = new Map();

  Z.noteEditors.tarjetas = function (note, api) {
    const L = Z.noteTypes.limits.tarjetas;
    const data = { cards: note.data.cards.map((c) => Object.assign({}, c)) };
    const root = h('div', { class: 'cards' });
    const today = () => D.todayISO();
    const save = () => api.save({ cards: data.cards });
    const dueCards = () => Z.noteTypes.cards.due(data.cards, today()).filter((c) => c.front.trim());

    /* ---------- Editar el mazo ---------- */

    function info(card) {
      if (!card.due) return 'Nueva';
      if (card.due <= today()) return 'Caja ' + card.box + ' · toca repasar';
      return 'Caja ' + card.box + ' · próximo repaso: ' + D.short(card.due);
    }

    function summaryText() {
      const n = data.cards.length;
      if (!n) return 'Aún no hay tarjetas.';
      const due = dueCards().length;
      return n + ' ' + plural(n, 'tarjeta', 'tarjetas') + ' · ' + (due ? due + ' para repasar hoy' : 'nada que repasar hoy');
    }

    function editView() {
      const summary = h('p', { class: 'cards__summary', id: 'cards-summary', role: 'status' }, summaryText());
      const refresh = () => {
        summary.textContent = summaryText();
        studyBtn.disabled = !dueCards().length;
        studyAllBtn.disabled = !data.cards.some((c) => c.front.trim());
        studyBtn.querySelector('.cards__count').textContent = dueCards().length ? ' (' + dueCards().length + ')' : '';
      };

      const studyBtn = h('button', { class: 'btn btn--primary', type: 'button', id: 'cards-study', onclick: () => start(false) }, icon('book'), 'Estudiar hoy', h('span', { class: 'cards__count' }));
      const studyAllBtn = h('button', { class: 'btn btn--subtle', type: 'button', id: 'cards-study-all', onclick: () => start(true) }, 'Repasar todas');
      const addBtn = h('button', { class: 'btn btn--subtle', type: 'button', id: 'cards-add', onclick: add }, icon('plus'), 'Añadir tarjeta');
      const list = h('ol', { class: 'cards__list', 'aria-label': 'Tarjetas del mazo' });
      const full = h('p', { class: 'field__error', role: 'alert' });

      function row(card, index) {
        const front = h('textarea', { class: 'cards__input', maxlength: L.text, rows: 2, 'aria-label': 'Pregunta de la tarjeta ' + (index + 1), placeholder: 'Pregunta o concepto', oninput: () => { card.front = front.value; save(); refresh(); } }, card.front);
        const back = h('textarea', { class: 'cards__input', maxlength: L.text, rows: 2, 'aria-label': 'Respuesta de la tarjeta ' + (index + 1), placeholder: 'Respuesta', oninput: () => { card.back = back.value; save(); refresh(); } }, card.back);
        const status = h('span', { class: 'cards__status' }, info(card));
        return h(
          'li',
          { class: 'card-row', 'data-card': card.id },
          h('div', { class: 'card-row__faces' }, h('label', { class: 'card-row__face' }, h('span', null, 'Pregunta'), front), h('label', { class: 'card-row__face' }, h('span', null, 'Respuesta'), back)),
          h(
            'div',
            { class: 'card-row__foot' },
            status,
            h(
              'button',
              {
                class: 'icon-btn icon-btn--sm', type: 'button', title: 'Quitar tarjeta', 'aria-label': 'Quitar la tarjeta ' + (index + 1),
                onclick: () => {
                  const at = data.cards.indexOf(card);
                  if (at < 0) return;
                  data.cards.splice(at, 1);
                  save();
                  paint();
                  Z.ui.toast('Tarjeta quitada', { action: { label: 'Deshacer', onClick: () => { data.cards.splice(Math.min(at, data.cards.length), 0, card); save(); paint(); } } });
                },
              },
              icon('trash')
            )
          )
        );
      }

      function fill() {
        list.replaceChildren(...data.cards.map(row));
      }

      function add() {
        if (data.cards.length >= L.cards) {
          full.textContent = 'Llegaste al máximo de ' + L.cards + ' tarjetas en una nota. Crea otra nota de tarjetas para el resto.';
          return;
        }
        full.textContent = '';
        data.cards.push({ id: Z.noteTypes.newId(), front: '', back: '', box: 1, due: null });
        save();
        paint();
        const last = root.querySelector('.card-row:last-child textarea');
        if (last) {
          last.focus();
          last.scrollIntoView({ block: 'nearest' });
        }
      }

      fill();
      refresh();
      return h(
        'div',
        { class: 'cards__edit' },
        h('div', { class: 'cards__bar' }, summary, h('div', { class: 'cards__actions' }, studyBtn, studyAllBtn, addBtn)),
        full,
        data.cards.length ? list : h('p', { class: 'cards__empty' }, 'Escribe la pregunta en una cara y la respuesta en la otra. Cuando tengas algunas, pulsa «Estudiar hoy»: las que sabes tardan más en volver y las que fallas vuelven pronto.')
      );
    }

    /* ---------- Estudiar ---------- */

    function start(all) {
      const pool = all ? data.cards.filter((c) => c.front.trim()) : dueCards();
      if (!pool.length) return;
      const queue = pool.map((c) => c.id);
      sessions.set(note.id, { queue, pos: 0, revealed: false, known: 0, missed: 0, retries: {}, all });
      paint();
      focusStudy();
    }

    function focusStudy() {
      const el = root.querySelector('#study-reveal, #study-know, #study-back');
      if (el) el.focus();
    }

    function answer(s, knew) {
      const id = s.queue[s.pos];
      const i = data.cards.findIndex((c) => c.id === id);
      if (i >= 0) {
        data.cards[i] = Z.noteTypes.cards.answer(data.cards[i], knew, today());
        save();
      }
      if (knew) s.known++;
      else {
        s.missed++;
        s.retries[id] = (s.retries[id] || 0) + 1;
        if (s.retries[id] <= MAX_RETRIES) s.queue.push(id);
      }
      s.pos++;
      s.revealed = false;
      paint();
      focusStudy();
    }

    function exit() {
      sessions.delete(note.id);
      paint();
      const btn = root.querySelector('#cards-study:not(:disabled), #cards-add');
      if (btn) btn.focus();
    }

    function studyView(s) {
      // Tarjetas borradas desde otro sitio mientras estudiabas: se saltan
      while (s.pos < s.queue.length && !data.cards.some((c) => c.id === s.queue[s.pos])) s.pos++;

      if (s.pos >= s.queue.length) {
        const total = s.known + s.missed;
        const left = dueCards().length;
        return h(
          'div',
          { class: 'study study--done', id: 'study' },
          h('h3', { class: 'study__title' }, 'Repaso terminado'),
          h('p', { class: 'study__result', role: 'status' }, total ? 'Sabías ' + s.known + ' de ' + total + ' respuestas.' : 'No había nada que repasar.'),
          h('p', { class: 'modal__text' }, left ? 'Quedan ' + left + ' ' + plural(left, 'tarjeta', 'tarjetas') + ' para repasar hoy (las que fallaste).' : 'Por hoy has terminado. Las tarjetas volverán a tocar cuando les llegue su fecha.'),
          h(
            'div',
            { class: 'cards__actions' },
            h('button', { class: 'btn btn--primary', type: 'button', id: 'study-back', onclick: exit }, 'Volver a las tarjetas'),
            left ? h('button', { class: 'btn btn--subtle', type: 'button', id: 'study-more', onclick: () => start(false) }, 'Seguir repasando') : null
          )
        );
      }

      const card = data.cards.find((c) => c.id === s.queue[s.pos]);
      const reveal = () => {
        s.revealed = true;
        paint();
        focusStudy();
      };
      return h(
        'div',
        {
          class: 'study', id: 'study', tabindex: '-1',
          onkeydown: (e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              exit();
            } else if (!s.revealed && (e.key === ' ' || e.key === 'Enter') && e.target === e.currentTarget) {
              e.preventDefault();
              reveal();
            } else if (s.revealed && e.target.tagName !== 'BUTTON') {
              if (e.key === '1' || e.key === 'ArrowLeft') answer(s, false);
              if (e.key === '2' || e.key === 'ArrowRight') answer(s, true);
            }
          },
        },
        h('p', { class: 'study__progress', id: 'study-progress' }, 'Tarjeta ' + (s.pos + 1) + ' de ' + s.queue.length),
        h(
          'div',
          { class: 'study__card', 'aria-live': 'polite' },
          h('p', { class: 'study__side' }, 'Pregunta'),
          h('p', { class: 'study__text', id: 'study-front' }, card.front),
          s.revealed ? h('div', { class: 'study__answer' }, h('p', { class: 'study__side' }, 'Respuesta'), h('p', { class: 'study__text', id: 'study-back-text' }, card.back || '—')) : null
        ),
        s.revealed
          ? h(
              'div',
              { class: 'study__buttons' },
              h('button', { class: 'btn btn--subtle', type: 'button', id: 'study-miss', onclick: () => answer(s, false) }, 'No la sabía'),
              h('button', { class: 'btn btn--primary', type: 'button', id: 'study-know', onclick: () => answer(s, true) }, 'La sabía')
            )
          : h('div', { class: 'study__buttons' }, h('button', { class: 'btn btn--primary', type: 'button', id: 'study-reveal', onclick: reveal }, 'Mostrar respuesta')),
        h('button', { class: 'btn btn--ghost btn--sm study__exit', type: 'button', id: 'study-exit', onclick: exit }, 'Salir del repaso')
      );
    }

    function paint() {
      const s = sessions.get(note.id);
      root.replaceChildren(s ? studyView(s) : editView());
    }

    paint();
    return root;
  };
})();
