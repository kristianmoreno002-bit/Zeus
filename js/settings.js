/* ==========================================================================
   Zeus · ajustes: nombre, tema, instalación, vinculación, avisos y datos
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon } = Z.ui;
  const store = Z.store;

  const DAY_CHOICES = [3, 5, 7, 10, 14, 21, 30];

  function download(filename, content) {
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
    const a = h('a', { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ---------- Instalar como aplicación ---------- */

  function installBlock() {
    const box = h('div', { class: 'settings-block', id: 'st-install' });
    let attention = false;

    async function install() {
      if (Z.pwa.canInstall()) {
        await Z.pwa.install();
        paint();
        return;
      }
      // El navegador no ofrece instalar en este momento: se resaltan las instrucciones
      attention = true;
      paint();
      const hint = box.querySelector('#st-install-hint');
      if (hint) hint.scrollIntoView({ block: 'nearest' });
    }

    function paint() {
      const parts = [h('h3', null, 'Instalar la aplicación')];
      if (Z.pwa.isStandalone()) {
        parts.push(h('p', { class: 'status is-on' }, 'Zeus está instalado en este dispositivo'));
      } else {
        const secure = /^https?:$/.test(location.protocol);
        const hint = secure
          ? Z.pwa.installHint()
          : 'Para instalar Zeus abre su dirección web (https) en Chrome o Edge. Desde un archivo local el navegador no lo permite.';
        parts.push(
          h('p', { class: 'modal__text' }, 'Descarga Zeus como aplicación para el computador o para Android: se abre en su propia ventana, tiene su icono y funciona sin internet.'),
          h(
            'div',
            { class: 'settings-row' },
            h('button', { class: 'btn btn--primary', type: 'button', id: 'st-install-btn', onclick: install }, icon('download'), 'Instalar aplicación')
          ),
          Z.pwa.canInstall() ? null : h('p', { class: 'settings-note' + (attention ? ' is-attention' : ''), id: 'st-install-hint', role: 'status' }, hint)
        );
      }
      box.replaceChildren(...parts);
    }

    paint();
    return { node: box, paint };
  }

  /* ---------- Vincular dispositivos ---------- */

  function linkBlock(options) {
    const host = h('div');
    const node = h(
      'div',
      { class: 'settings-block', id: 'st-link' },
      h('h3', null, 'Vincular dispositivos'),
      h(
        'p',
        { class: 'modal__text' },
        'Pasa tus tareas, proyectos y notas entre el teléfono y el computador. Los dos dispositivos se conectan directamente entre sí: no hay cuenta ni servidor guardando tus datos. Aquí aparece el código QR.'
      ),
      host
    );
    const panel = Z.syncPanel.mount(host, { code: options.code });
    return { node, destroy: panel.destroy };
  }

  /* ---------- Avisos de vencimiento ---------- */

  function remindersBlock() {
    const R = Z.reminders;
    const box = h('div', { class: 'settings-block', id: 'st-reminders' });
    const backgroundNote = h('p', { class: 'settings-note' });

    async function paintBackground() {
      if (!R.getSettings().enabled) {
        backgroundNote.textContent = '';
        return;
      }
      const support = await R.backgroundSupport();
      const text = {
        ready: 'Con Zeus instalado, Chrome o Edge también pueden mostrarlo con la aplicación cerrada. El navegador decide la hora exacta y puede tardar.',
        'needs-install': 'Ahora los avisos salen cuando Zeus está abierto. Si instalas Zeus como aplicación en Chrome o Edge, también pueden salir con la aplicación cerrada.',
        denied: 'El navegador no permitió las revisiones en segundo plano, así que los avisos salen cuando abres Zeus.',
        unsupported: 'Este navegador solo puede mostrar los avisos cuando Zeus está abierto o abierto en segundo plano.',
      };
      backgroundNote.textContent = text[support] || text.unsupported;
    }

    async function turnOn() {
      const res = await R.enable();
      if (!res.ok) {
        const msg = {
          denied: 'El navegador bloqueó los avisos. Permítelos desde el candado junto a la dirección.',
          default: 'No se activaron los avisos porque no diste permiso.',
          unsupported: 'Este navegador no admite avisos.',
        };
        Z.ui.toast(msg[res.reason] || msg.default, { timeout: 6000 });
      } else {
        Z.ui.toast('Avisos activados');
      }
      paint();
    }

    function paint() {
      const s = R.getSettings();
      const perm = R.permission();
      const parts = [h('h3', null, 'Avisos de vencimiento')];

      if (perm === 'unsupported') {
        parts.push(h('p', { class: 'modal__text' }, 'Este navegador no admite avisos. Aun así, Inicio te muestra lo que vence pronto.'));
        box.replaceChildren(...parts);
        return;
      }

      const on = s.enabled && perm === 'granted';
      const blocked = perm === 'denied';

      parts.push(
        h(
          'div',
          { class: 'settings-line' },
          h('span', { class: 'status' + (on ? ' is-on' : blocked ? ' is-warn' : '') }, on ? 'Avisos activados' : blocked ? 'Bloqueados en el navegador' : 'Avisos desactivados'),
          on
            ? h('button', { class: 'btn btn--subtle btn--sm', type: 'button', onclick: async () => { await R.disable(); paint(); } }, 'Desactivar')
            : blocked
              ? null
              : h('button', { class: 'btn btn--primary btn--sm', type: 'button', id: 'st-reminders-on', onclick: turnOn }, icon('clock'), 'Activar avisos')
        )
      );

      if (blocked) {
        parts.push(h('p', { class: 'settings-note' }, 'Para recibirlos, permite las notificaciones de este sitio desde el candado junto a la dirección y vuelve a abrir Ajustes.'));
      }

      const select = h(
        'select',
        {
          class: 'select',
          id: 'st-days',
          onchange: () => R.setDays(Number(select.value)).then(() => Z.router.refresh()),
        },
        DAY_CHOICES.map((n) => h('option', { value: n, selected: n === s.daysBefore }, n + ' días antes'))
      );

      parts.push(
        h('div', { class: 'settings-line' }, h('label', { for: 'st-days' }, 'Empezar a avisar'), select),
        h(
          'p',
          { class: 'settings-note' },
          'Recibes un solo aviso al día con lo que vence en ese plazo, tanto tareas como proyectos con fecha límite. Lo atrasado se sigue avisando unos días más.'
        )
      );

      if (on) {
        parts.push(
          h(
            'div',
            { class: 'settings-row' },
            h(
              'button',
              {
                class: 'btn btn--ghost btn--sm',
                type: 'button',
                onclick: async () => {
                  const ok = await R.sendTest();
                  if (!ok) Z.ui.toast('No se pudo mostrar el aviso de prueba.');
                },
              },
              'Probar aviso'
            )
          ),
          backgroundNote
        );
        paintBackground();
      }

      box.replaceChildren(...parts);
    }

    paint();
    return { node: box, paint };
  }

  /* ---------- Datos del dispositivo ---------- */

  function dataBlock() {
    const fileInput = h('input', {
      type: 'file', accept: 'application/json,.json', hidden: true,
      onchange: () => {
        const file = fileInput.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => restore(String(reader.result));
        reader.onerror = () => Z.ui.toast('No se pudo leer el archivo.');
        reader.readAsText(file);
        fileInput.value = '';
      },
    });

    function restore(raw) {
      Z.ui
        .confirm({
          title: 'Restaurar copia',
          message: 'Esto reemplaza todo lo que tienes ahora en Zeus por el contenido del archivo.',
          confirmLabel: 'Restaurar',
          danger: true,
        })
        .then((ok) => {
          if (!ok) return;
          try {
            store.importJSON(raw);
            Z.ui.toast('Copia restaurada');
          } catch (err) {
            Z.ui.toast(err.message);
          }
        });
    }

    function wipe() {
      Z.ui
        .confirm({
          title: 'Borrar todos los datos',
          message:
            'Se eliminarán tus tareas, proyectos y notas de este dispositivo. Si vinculas después otro dispositivo que aún los tenga, volverán a aparecer. Descarga una copia antes si quieres conservarlos.',
          confirmLabel: 'Borrar todo',
          danger: true,
        })
        .then((ok) => {
          if (!ok) return;
          store.clearAll();
          Z.router.go('/inicio');
          Z.ui.toast('Datos borrados');
        });
    }

    const protection = h('p', { class: 'settings-note' });
    function paintProtection() {
      Z.pwa.isProtected().then((yes) => {
        protection.replaceChildren();
        if (yes) {
          protection.textContent = 'El navegador no borrará estos datos aunque falte espacio.';
          return;
        }
        protection.append(
          'El navegador podría borrar estos datos si el dispositivo se queda sin espacio. ',
          h(
            'button',
            {
              class: 'link-btn',
              type: 'button',
              onclick: async () => {
                const ok = await Z.pwa.protectData();
                Z.ui.toast(ok ? 'Datos protegidos' : 'El navegador no lo permitió. Instalar Zeus suele ayudar.', { timeout: 5000 });
                paintProtection();
              },
            },
            'Pedir protección'
          )
        );
      });
    }
    paintProtection();

    return h(
      'div',
      { class: 'settings-block' },
      h('h3', null, 'Tus datos'),
      h('p', { class: 'modal__text' }, 'Todo se guarda solo en este dispositivo: no hay cuentas ni servidores. Descarga un respaldo cuando quieras, o pasa tus datos a otro dispositivo en «Vincular dispositivos».'),
      protection,
      h(
        'div',
        { class: 'settings-row' },
        h('button', { class: 'btn btn--subtle', type: 'button', onclick: () => download('zeus-copia-' + Z.dates.todayISO() + '.json', store.exportJSON()) }, icon('download'), 'Descargar copia'),
        h('button', { class: 'btn btn--subtle', type: 'button', onclick: () => fileInput.click() }, icon('upload'), 'Restaurar copia')
      ),
      h(
        'div',
        { class: 'settings-row' },
        h(
          'button',
          {
            class: 'btn btn--ghost btn--sm',
            type: 'button',
            onclick: () => {
              store.loadSample();
              Z.ui.toast('Datos de ejemplo cargados');
            },
          },
          'Cargar datos de ejemplo'
        ),
        h('button', { class: 'btn btn--danger btn--sm', type: 'button', onclick: wipe }, icon('trash'), 'Borrar todo')
      ),
      fileInput
    );
  }

  /* ---------- Diálogo ---------- */

  let current = null;

  function open(options) {
    const opts = options || {};
    if (current && current.open) current.close();
    let dlg = null;

    const name = h('input', {
      class: 'input', type: 'text', id: 'st-name', maxlength: 40, autocomplete: 'given-name',
      value: store.get().profile.name, placeholder: 'Cómo quieres que te salude',
      oninput: () => store.setProfile({ name: name.value.trim() }),
    });

    const themes = [
      { id: 'auto', label: 'Automático' },
      { id: 'light', label: 'Claro' },
      { id: 'dark', label: 'Oscuro' },
    ].map((t) =>
      h(
        'label',
        { class: 'segmented__opt' },
        h('input', { type: 'radio', name: 'st-theme', value: t.id, checked: Z.theme.get() === t.id, onchange: () => Z.theme.set(t.id) }),
        h('span', null, t.label)
      )
    );

    const install = installBlock();
    const link = linkBlock(opts);
    const reminders = remindersBlock();
    const onPwa = () => install.paint();
    const onReminders = () => reminders.paint();
    document.addEventListener('zeus:pwa', onPwa);
    document.addEventListener('zeus:reminders', onReminders);

    dlg = Z.ui.modal(
      h(
        'div',
        { class: 'modal__body' },
        h('div', { class: 'modal__head' }, h('h2', null, 'Ajustes'), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Cerrar', onclick: () => dlg.close() }, icon('x'))),
        h('div', { class: 'field' }, h('label', { class: 'field__label', for: 'st-name' }, 'Tu nombre'), name),
        h('div', { class: 'field' }, h('span', { class: 'field__label', id: 'st-theme-label' }, 'Tema'), h('div', { class: 'segmented', role: 'radiogroup', 'aria-labelledby': 'st-theme-label' }, themes)),
        install.node,
        link.node,
        reminders.node,
        dataBlock(),
        h(
          'div',
          { class: 'settings-block' },
          h('h3', null, 'Sobre Zeus'),
          h('p', { class: 'modal__text' }, 'Zeus es una herramienta poderosa y versátil para gestionar tus proyectos y tareas de manera eficiente.')
        )
      ),
      {
        label: 'Ajustes',
        onClose: () => {
          link.destroy();
          if (current === dlg) current = null;
          document.removeEventListener('zeus:pwa', onPwa);
          document.removeEventListener('zeus:reminders', onReminders);
        },
      }
    );

    current = dlg;

    if (opts.focus === 'link') {
      const target = dlg.querySelector('#sy-offer') || dlg.querySelector('#sy-host') || dlg.querySelector('#st-link');
      if (target) {
        target.scrollIntoView({ block: 'start' });
        if (target.focus) target.focus({ preventScroll: true });
      }
    }

    if (opts.focus === 'reminders') {
      const target = dlg.querySelector('#st-reminders-on') || dlg.querySelector('#st-days') || dlg.querySelector('#st-reminders');
      if (target) {
        target.scrollIntoView({ block: 'center' });
        if (target.focus) target.focus({ preventScroll: true });
      }
    }
  }

  Z.settings = { open };
})();
