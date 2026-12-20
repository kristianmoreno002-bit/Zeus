/* ==========================================================================
   Zeus · panel para vincular otro dispositivo (vive dentro de Ajustes)
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon } = Z.ui;

  function copyText(text, field) {
    const done = () => Z.ui.toast('Código copiado');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, () => fallback());
    } else {
      fallback();
    }
    function fallback() {
      field.focus();
      field.select();
      try {
        if (document.execCommand('copy')) done();
        else Z.ui.toast('Selecciona el texto y cópialo a mano');
      } catch (e) {
        Z.ui.toast('Selecciona el texto y cópialo a mano');
      }
    }
  }

  /** Dirección que, al abrirla, lleva la invitación dentro (sirve con la cámara del teléfono). */
  function inviteLink(code) {
    if (/^https?:$/.test(location.protocol)) return location.origin + location.pathname + '#vincular=' + code;
    return code;
  }

  /**
   * Monta el asistente dentro de `host`. Con options.code empieza por el paso de
   * "recibir un código" (cuando se abre Zeus desde el QR del otro dispositivo).
   * Devuelve { destroy } para cerrar la conexión y la cámara.
   */
  function mount(host, options) {
    const opts = options || {};
    let session = null;
    let stopScan = null;
    let localOnly = false;
    let firstPaint = true;

    const body = h('div', { class: 'sync-steps' });
    host.replaceChildren(body);

    function stopScanner() {
      if (stopScan) {
        stopScan();
        stopScan = null;
      }
    }

    function cleanup() {
      stopScanner();
      if (session) session.close();
      session = null;
    }

    /* ----- Piezas comunes ----- */

    function show(...nodes) {
      stopScanner();
      body.replaceChildren(...nodes);
      if (!firstPaint) body.scrollIntoView({ block: 'nearest' });
      firstPaint = false;
    }

    const status = (text, kind) => h('p', { class: 'sync-state' + (kind ? ' is-' + kind : ''), role: kind === 'error' ? 'alert' : 'status' }, text);

    const cancelRow = (label) => h('div', { class: 'settings-row' }, h('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: stepChoose }, label || 'Cancelar'));

    function localOnlyOption() {
      return h(
        'div',
        { class: 'field' },
        h(
          'label',
          { class: 'check-line' },
          h('input', { type: 'checkbox', checked: localOnly, onchange: (e) => (localOnly = e.target.checked) }),
          h('span', null, 'Usar solo mi red local')
        ),
        h(
          'p',
          { class: 'field__hint' },
          'Para encontrar el camino entre los dos dispositivos, el navegador pregunta su dirección pública a un servidor STUN de Google y Cloudflare. Solo ven esa dirección, nunca tus datos. Si ambos están en la misma red Wi-Fi puedes activar esta opción y no se consulta a nadie.'
        )
      );
    }

    function copyRow(code, label) {
      const field = h('textarea', { class: 'input sync-code', readonly: true, rows: 3, 'aria-label': label, onclick: (e) => e.target.select() });
      field.value = code;
      return h(
        'div',
        { class: 'field' },
        field,
        h('div', { class: 'settings-row' }, h('button', { class: 'btn btn--subtle btn--sm', type: 'button', onclick: () => copyText(code, field) }, 'Copiar código'))
      );
    }

    function qrBox(text) {
      const canvas = h('canvas');
      const box = h('div', { class: 'qr-box' }, canvas);
      Z.qr.draw(canvas, text).catch((err) => box.replaceChildren(h('p', { class: 'field__error', role: 'alert' }, err.message + ' Copia el código de texto.')));
      return box;
    }

    /** Lector de cámara dentro de `holder`; llama a onCode con el primer código de Zeus que vea. */
    function scanner(holder, onCode, label) {
      const video = h('video', { 'aria-label': 'Vista de la cámara' });
      const box = h('div', { class: 'scan-box' }, video);
      const cancel = h('button', { class: 'btn btn--ghost btn--sm', type: 'button' }, 'Cancelar escaneo');
      const msg = h('p', { class: 'field__hint' }, 'Apunta la cámara al código QR del otro dispositivo.');
      holder.replaceChildren(h('div', { class: 'field' }, box, msg, h('div', { class: 'settings-row' }, cancel)));

      cancel.addEventListener('click', () => {
        stopScanner();
        holder.replaceChildren(label());
      });

      Z.qr
        .scan(video, (text) => {
          const code = Z.sync.extractCode(text);
          if (!code) {
            msg.textContent = 'Ese QR no es de Zeus. Sigue buscando…';
            return;
          }
          stopScanner();
          holder.replaceChildren(label());
          onCode(code);
        })
        .then((stop) => {
          stopScan = stop;
        })
        .catch((err) => {
          holder.replaceChildren(label(), h('p', { class: 'field__error', role: 'alert' }, err.message));
        });
    }

    /* ----- Pasos ----- */

    function stepChoose() {
      cleanup();
      if (!Z.sync.supported) {
        show(status('Este navegador no admite conexiones directas entre dispositivos. Usa «Descargar copia» y «Restaurar copia» más abajo.', 'error'));
        return;
      }
      show(
        h(
          'div',
          { class: 'sync-choice' },
          h('button', { type: 'button', id: 'sy-host', onclick: stepHostStart }, h('strong', null, 'Mostrar un código QR aquí'), h('span', null, 'Empieza en este dispositivo y escanea el código desde el otro.')),
          h('button', { type: 'button', id: 'sy-guest', onclick: () => stepGuestEnter('') }, h('strong', null, 'Escribir o escanear un código'), h('span', null, 'El otro dispositivo ya está mostrando un código.'))
        ),
        localOnlyOption(),
        h(
          'p',
          { class: 'settings-note' },
          'Funciona mejor con los dos dispositivos en la misma red Wi-Fi. Algunas redes bloquean la conexión directa; si pasa, usa una copia de respaldo.'
        )
      );
    }

    async function stepHostStart() {
      show(status('Preparando el código…'), cancelRow());
      try {
        session = Z.sync.createSession({ role: 'host', localOnly, onEvent });
        const code = await session.start();
        stepHostOffer(code);
      } catch (err) {
        stepError(err.message);
      }
    }

    function stepHostOffer(code) {
      const answerField = h('textarea', {
        class: 'input sync-code',
        rows: 3,
        id: 'sy-answer',
        placeholder: 'Pega aquí el código de respuesta',
        'aria-label': 'Código de respuesta del otro dispositivo',
      });
      const scanHolder = h('div');
      const scanButton = () =>
        Z.qr.canScan()
          ? h('button', { class: 'btn btn--subtle btn--sm', type: 'button', onclick: () => scanner(scanHolder, (c) => connect(c), scanButton) }, icon('search'), 'Escanear respuesta')
          : h('span');
      scanHolder.replaceChildren(scanButton());
      const result = h('div');

      async function connect(text) {
        const value = text || answerField.value;
        result.replaceChildren(status('Conectando…'));
        try {
          await session.accept(value);
          result.replaceChildren(status('Esperando al otro dispositivo…'));
        } catch (err) {
          result.replaceChildren(h('p', { class: 'field__error', role: 'alert' }, err.message));
        }
      }

      show(
        h('h4', null, '1. Lleva este código al otro dispositivo'),
        h(
          'p',
          { class: 'modal__text' },
          'En el otro dispositivo abre Zeus, entra a Ajustes, busca «Vincular dispositivos» y elige «Escribir o escanear un código». Escanea este QR o copia el texto. Si usas la cámara del teléfono, abrirá Zeus directamente.'
        ),
        qrBox(inviteLink(code)),
        copyRow(code, 'Código para el otro dispositivo'),
        h('h4', null, '2. Introduce la respuesta'),
        h('p', { class: 'modal__text' }, 'Cuando el otro dispositivo muestre su código de respuesta, escanéalo o pégalo aquí.'),
        scanHolder,
        h('div', { class: 'field' }, answerField),
        h(
          'div',
          { class: 'settings-row' },
          h('button', { class: 'btn btn--primary', type: 'button', onclick: () => connect() }, 'Conectar'),
          h('button', { class: 'btn btn--ghost', type: 'button', onclick: stepChoose }, 'Cancelar')
        ),
        result
      );
    }

    function stepGuestEnter(prefill) {
      cleanup();
      const field = h('textarea', {
        class: 'input sync-code',
        rows: 4,
        id: 'sy-offer',
        placeholder: 'Pega aquí el código del otro dispositivo',
        'aria-label': 'Código del otro dispositivo',
      });
      field.value = prefill || '';
      const scanHolder = h('div');
      const scanButton = () =>
        Z.qr.canScan()
          ? h(
              'button',
              {
                class: 'btn btn--subtle btn--sm',
                type: 'button',
                onclick: () =>
                  scanner(
                    scanHolder,
                    (c) => {
                      field.value = c;
                      go();
                    },
                    scanButton
                  ),
              },
              icon('search'),
              'Escanear con la cámara'
            )
          : h('span');
      scanHolder.replaceChildren(scanButton());
      const result = h('div');

      async function go() {
        result.replaceChildren(status('Preparando la respuesta…'));
        try {
          session = Z.sync.createSession({ role: 'guest', localOnly, onEvent });
          const answer = await session.accept(field.value);
          stepGuestAnswer(answer);
        } catch (err) {
          if (session) session.close();
          session = null;
          result.replaceChildren(h('p', { class: 'field__error', role: 'alert' }, err.message));
        }
      }

      show(
        h('h4', null, 'Escribir o escanear un código'),
        prefill
          ? h('p', { class: 'modal__text' }, 'Este enlace trae una invitación para vincular este dispositivo con otro. Continúa solo si el código lo mostraste tú en uno de tus dispositivos.')
          : h('p', { class: 'modal__text' }, 'En el otro dispositivo elige «Mostrar un código QR aquí» y escanéalo o pégalo aquí.'),
        scanHolder,
        h('div', { class: 'field' }, field),
        localOnlyOption(),
        h(
          'div',
          { class: 'settings-row' },
          h('button', { class: 'btn btn--primary', type: 'button', onclick: go }, 'Continuar'),
          h('button', { class: 'btn btn--ghost', type: 'button', onclick: stepChoose }, 'Atrás')
        ),
        result
      );
    }

    function stepGuestAnswer(code) {
      show(
        h('h4', null, 'Muestra esta respuesta'),
        h('p', { class: 'modal__text' }, 'En el primer dispositivo, escanea este QR en «Escanear respuesta» o pega el texto en el paso 2. Esta pantalla avanza sola cuando se conecten.'),
        qrBox(code),
        copyRow(code, 'Código de respuesta'),
        status('Esperando al otro dispositivo…'),
        cancelRow()
      );
    }

    function stepVerify(number) {
      let confirmed = false;
      const result = h('div');
      const yes = h('button', { class: 'btn btn--primary', type: 'button' }, 'Coincide');
      const no = h('button', { class: 'btn btn--danger', type: 'button' }, 'No coincide');
      yes.addEventListener('click', () => {
        confirmed = true;
        yes.disabled = true;
        no.disabled = true;
        result.replaceChildren(status('Esperando que el otro dispositivo confirme…'));
        session.confirm();
      });
      no.addEventListener('click', () => {
        if (confirmed) return;
        session.reject();
        stepError('Cancelaste la vinculación porque los números no coincidían. No se compartió nada.');
      });
      show(
        h('h4', null, 'Comprueba el número'),
        h('p', { class: 'modal__text' }, 'Debe ser el mismo número en los dos dispositivos. Si es distinto, alguien podría estar interponiéndose: pulsa «No coincide».'),
        h('p', { class: 'verify-code', 'aria-label': 'Número de comprobación ' + number.replace(' ', ', ') }, number),
        h('div', { class: 'settings-row' }, yes, no),
        result
      );
      yes.focus({ preventScroll: true });
    }

    function stepDone(summary) {
      const s = summary || { added: 0, updated: 0, removed: 0 };
      const parts = [];
      if (s.added) parts.push(s.added + ' ' + Z.ui.plural(s.added, 'elemento nuevo', 'elementos nuevos'));
      if (s.updated) parts.push(s.updated + ' ' + Z.ui.plural(s.updated, 'actualizado', 'actualizados'));
      if (s.removed) parts.push(s.removed + ' ' + Z.ui.plural(s.removed, 'eliminado', 'eliminados'));
      show(
        h('h4', null, 'Dispositivos vinculados'),
        status(parts.length ? 'En este dispositivo: ' + parts.join(', ') + '.' : 'Los dos dispositivos ya tenían los mismos datos.', 'done'),
        h(
          'p',
          { class: 'settings-note' },
          'Cada lado conserva lo suyo y se combinan los cambios; si editaste lo mismo en ambos, gana lo modificado más recientemente. Repite este proceso cuando quieras ponerlos al día.'
        ),
        h('div', { class: 'settings-row' }, h('button', { class: 'btn btn--primary', type: 'button', onclick: stepChoose }, 'Listo'))
      );
    }

    function stepError(message) {
      cleanup();
      show(
        h('h4', null, 'No se pudo vincular'),
        status(message, 'error'),
        h('p', { class: 'settings-note' }, 'Alternativa que siempre funciona: en un dispositivo usa «Descargar copia», pásate el archivo al otro y usa allí «Restaurar copia».'),
        h('div', { class: 'settings-row' }, h('button', { class: 'btn btn--primary', type: 'button', onclick: stepChoose }, 'Intentar de nuevo'))
      );
    }

    function onEvent(e) {
      if (e.type === 'verify') stepVerify(e.code);
      else if (e.type === 'syncing') {
        const area = body.querySelector('.sync-state');
        if (area) area.textContent = 'Enviando y recibiendo datos…';
      } else if (e.type === 'done') stepDone(e.summary);
      else if (e.type === 'error') stepError(e.message);
    }

    if (opts.code) stepGuestEnter(opts.code);
    else stepChoose();

    return { destroy: cleanup };
  }

  Z.syncPanel = { mount };
})();
