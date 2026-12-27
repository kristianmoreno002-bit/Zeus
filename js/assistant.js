/* ==========================================================================
   Zeus · asistente (interfaz)
   Botón flotante con insignia (atrasadas + hoy) y un panel de chat.
   Las respuestas las calcula assistant-core.js con los datos locales.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon, rich } = Z.ui;
  const core = Z.assistantCore;

  const NOTE =
    'Soy el asistente de Zeus: respondo con reglas sobre los datos de este dispositivo, sin internet ni inteligencia artificial. Escribe «ayuda» para ver qué entiendo.';

  let history = []; // [{ role: 'user' | 'bot', ...mensaje }]
  let seen = null; // foto de los datos la última vez que el asistente los mostró; sirve para detectar novedades
  let dlg = null;
  let fab = null;
  let badge = null;

  /* ---------- Botón flotante ---------- */

  function updateBadge() {
    if (!fab) return;
    const n = core.attentionCount();
    badge.hidden = n === 0;
    badge.textContent = n > 9 ? '9+' : String(n);
    fab.setAttribute(
      'aria-label',
      n ? 'Abrir el asistente de Zeus. ' + n + ' ' + Z.ui.plural(n, 'tarea atrasada o para hoy', 'tareas atrasadas o para hoy') : 'Abrir el asistente de Zeus'
    );
  }

  function mount() {
    if (fab) return;
    badge = h('span', { class: 'assistant-fab__badge', 'aria-hidden': 'true', hidden: true });
    fab = h('button', { class: 'assistant-fab', id: 'assistant-btn', type: 'button', 'aria-haspopup': 'dialog', onclick: () => open() }, icon('chat'), badge);
    document.body.appendChild(fab);
    updateBadge();
    Z.store.subscribe(updateBadge);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && updateBadge());
    setInterval(updateBadge, 5 * 60 * 1000); // por si cambia el día con la página abierta
  }

  /* ---------- Mensajes ---------- */

  function runAction(name) {
    if (dlg) dlg.close(); // los avisos de la app quedan tapados mientras el panel está abierto
    if (name === 'download-backup') Z.backup.download();
    else if (name === 'open-guide') Z.guide.open();
    else if (name === 'open-reminders') Z.settings.open({ focus: 'reminders' });
    else if (name === 'open-notes') Z.router.go('/notas');
    else if (name === 'open-books') Z.router.go('/libros');
  }

  function openItem(item) {
    if (dlg) dlg.close();
    if (item.kind === 'task') Z.taskDialog.open({ id: item.id });
    else if (item.kind === 'project') Z.router.go('/proyectos/' + item.id);
    else if (item.kind === 'note') Z.router.go('/notas/' + item.id);
    else if (item.kind === 'book') Z.router.go('/libros/' + item.id);
    else if (item.kind === 'chapter') Z.router.go('/libros/' + item.bookId + '/' + item.id);
  }

  function chipsNode(chips, onAsk) {
    return h(
      'div',
      { class: 'ask-chips', role: 'group', 'aria-label': 'Preguntas sugeridas' },
      chips.map((c) => h('button', { class: 'ask-chip', type: 'button', onclick: () => (c.action ? runAction(c.action) : onAsk(c.ask)) }, c.label))
    );
  }

  function messageNode(m, onAsk) {
    if (m.role === 'user') {
      return h('div', { class: 'msg msg--user' }, h('div', { class: 'msg__bubble' }, h('p', null, m.text)));
    }
    const lines = String(m.text).split('\n').map((line) => h('p', null, rich(line)));
    const items = (m.items || []).length
      ? h(
          'ul',
          { class: 'msg-items' },
          m.items.map((it) =>
            h(
              'li',
              null,
              h(
                'button',
                { class: 'msg-item', type: 'button', 'data-kind': it.kind, 'data-tone': it.tone || null, onclick: () => openItem(it) },
                it.color ? h('i', { class: 'dot', style: { '--c': it.color }, 'aria-hidden': 'true' }) : null,
                h('span', null, h('span', { class: 'msg-item__title' }, it.title), h('span', { class: 'msg-item__meta' }, it.meta))
              )
            )
          )
        )
      : null;
    return h('div', { class: 'msg msg--bot' }, h('div', { class: 'msg__bubble' }, lines), items, (m.chips || []).length ? chipsNode(m.chips, onAsk) : null);
  }

  /* ---------- Panel ---------- */

  function open(question) {
    if (dlg && dlg.open) return;

    const seed = () => {
      history = [Object.assign({ role: 'bot' }, core.welcome()), { role: 'bot', text: NOTE, items: [], chips: core.defaultChips }];
      seen = core.snapshot();
    };
    let fresh = false; // conversación recién creada: se lee desde el principio, no desde el final
    if (!history.length) {
      seed();
      fresh = true;
    } else {
      // Si desde la última vez creaste, editaste o completaste algo (o cambió el día), el resumen que quedó arriba ya no vale
      const ch = core.changes(seen);
      if (ch.changed) {
        history.push(Object.assign({ role: 'bot' }, core.refresh(seen)));
        seen = ch.now;
      }
    }

    const log = h('div', { class: 'assistant__log', id: 'assistant-log', role: 'log', 'aria-live': 'polite', 'aria-label': 'Conversación', tabindex: '0' });
    const input = h('input', {
      class: 'input', type: 'text', id: 'assistant-input', maxlength: 200, autocomplete: 'off',
      'aria-label': 'Escribe tu pregunta', placeholder: 'Pregunta por tus pendientes…',
      autofocus: window.matchMedia('(pointer: fine)').matches,
    });

    // Solo la última respuesta conserva sus sugerencias, para que el chat no se llene de botones
    const dropOldChips = () => log.querySelectorAll('.ask-chips').forEach((n) => n.remove());

    function push(m) {
      history.push(m);
      dropOldChips();
      log.appendChild(messageNode(m, ask));
      log.scrollTop = log.scrollHeight;
    }

    function ask(text) {
      const clean = String(text || '').trim().slice(0, 200);
      if (!clean) return;
      push({ role: 'user', text: clean });
      push(Object.assign({ role: 'bot' }, core.answer(clean)));
      seen = core.snapshot(); // lo que acaba de contestar ya está al día
    }

    // Contenido inicial: se pinta de una vez, antes de abrir, para que los lectores de pantalla no lean todo el historial
    function renderAll() {
      log.replaceChildren();
      history.forEach((m, i) => {
        const node = messageNode(m, ask);
        if (i < history.length - 1) node.querySelectorAll('.ask-chips').forEach((n) => n.remove());
        log.appendChild(node);
      });
      log.scrollTop = log.scrollHeight;
    }
    renderAll();

    const form = h(
      'form',
      {
        class: 'assistant__form',
        onsubmit: (e) => {
          e.preventDefault();
          const value = input.value;
          input.value = '';
          ask(value);
        },
      },
      input,
      h('button', { class: 'btn btn--primary assistant__send', type: 'submit', 'aria-label': 'Enviar' }, icon('send'))
    );

    let self = null;
    self = dlg = Z.ui.modal(
      h(
        'div',
        { class: 'assistant' },
        h(
          'div',
          { class: 'assistant__head' },
          h('div', null, h('h2', { id: 'assistant-title' }, 'Asistente de Zeus'), h('p', { class: 'assistant__sub' }, 'Responde con tus datos · sin internet ni IA')),
          h(
            'div',
            { class: 'assistant__tools' },
            h(
              'button',
              {
                class: 'icon-btn icon-btn--sm', type: 'button', id: 'assistant-reset', 'aria-label': 'Empezar una conversación nueva', title: 'Conversación nueva',
                onclick: () => {
                  seed();
                  renderAll();
                  log.scrollTop = 0;
                },
              },
              icon('edit')
            ),
            h('button', { class: 'icon-btn icon-btn--sm', type: 'button', 'aria-label': 'Cerrar el asistente', onclick: () => self.close() }, icon('x'))
          )
        ),
        log,
        form
      ),
      {
        label: 'Asistente de Zeus',
        className: 'modal--assistant',
        onClose: () => {
          if (dlg === self) dlg = null;
          updateBadge();
        },
      }
    );

    log.scrollTop = fresh ? 0 : log.scrollHeight;
    if (question) ask(question);
  }

  Z.assistant = { mount, open, updateBadge };
})();
