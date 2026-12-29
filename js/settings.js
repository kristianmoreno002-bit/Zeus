/* ==========================================================================
   Zeus · ajustes: nombre, tema, guía, instalación, vinculación, avisos y datos
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon } = Z.ui;
  const store = Z.store;

  const DAY_CHOICES = [3, 5, 7, 10, 14, 21, 30];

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

    function statusList() {
      return h(
        'ul',
        { class: 'diag-list', 'aria-label': 'Estado de Zeus en este dispositivo' },
        ...Z.pwa.diagnostics().map((row) =>
          h(
            'li',
            { 'data-diag': row.id },
            h('span', { class: 'diag-list__label' }, row.label),
            h('span', { class: 'status' + (row.ok === true ? ' is-on' : row.ok === false ? ' is-warn' : '') }, row.text)
          )
        )
      );
    }

    function paint() {
      // Si la persona abrió la ayuda, un repintado (p. ej. al terminar de preparar el modo sin conexión) no la cierra
      const previous = box.querySelector('#st-install-help');
      const helpOpen = attention || (previous ? previous.open : false);
      const parts = [h('h3', null, 'Instalar la aplicación')];
      if (Z.pwa.isStandalone()) {
        parts.push(h('p', { class: 'status is-on' }, 'Zeus está instalado en este dispositivo'), statusList());
      } else {
        parts.push(
          h('p', { class: 'modal__text' }, 'Descarga Zeus como aplicación para el computador o para Android: se abre en su propia ventana, tiene su icono y funciona sin internet.'),
          h(
            'div',
            { class: 'settings-row' },
            h('button', { class: 'btn btn--primary', type: 'button', id: 'st-install-btn', onclick: install }, icon('download'), 'Instalar aplicación')
          )
        );
        if (!Z.pwa.canInstall()) {
          parts.push(h('p', { class: 'settings-note' + (attention ? ' is-attention' : ''), id: 'st-install-hint', role: 'status' }, Z.pwa.installHint()));
        }
        parts.push(
          h(
            'details',
            { class: 'help-details', id: 'st-install-help', open: helpOpen },
            h('summary', null, '¿No te aparece la opción de instalar?'),
            h('ul', { class: 'help-details__list' }, ...Z.pwa.installTroubleshooting().map((line) => h('li', null, line)))
          ),
          statusList()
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
    const historyHost = h('div', { class: 'history-host' });

    /** Últimos avisos mostrados, plegado por defecto para no ocupar espacio ni llamar la atención. */
    async function paintHistory() {
      let list = [];
      try {
        list = await Z.remindersCore.history();
      } catch (e) {
        /* sin historial */
      }
      const previous = historyHost.querySelector('details');
      const wasOpen = previous ? previous.open : false;
      historyHost.replaceChildren(
        h(
          'details',
          { class: 'help-details', id: 'st-history', open: wasOpen },
          h('summary', null, 'Historial de avisos' + (list.length ? ' (' + list.length + ')' : '')),
          list.length
            ? h(
                'div',
                { class: 'history' },
                h(
                  'ul',
                  { class: 'history__list' },
                  list.map((item) =>
                    h('li', null, h('span', { class: 'history__when' }, Z.dates.stamp(item.at)), h('span', { class: 'history__title' }, item.title), h('span', { class: 'history__body' }, item.body))
                  )
                ),
                h(
                  'button',
                  {
                    class: 'btn btn--ghost btn--sm',
                    type: 'button',
                    id: 'st-history-clear',
                    onclick: async () => {
                      await Z.remindersCore.clearHistory();
                      paintHistory();
                    },
                  },
                  'Borrar historial'
                )
              )
            : h('p', { class: 'settings-note' }, 'Aquí verás los últimos avisos que Zeus te haya mostrado, por si cierras uno sin querer.')
        )
      );
    }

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
          backgroundNote,
          historyHost
        );
        paintBackground();
        paintHistory();
      }

      box.replaceChildren(...parts);
    }

    paint();
    return { node: box, paint };
  }

  /* ---------- Sonido de los avisos ---------- */

  function soundBlock() {
    const S = Z.sounds;
    const pref = S.get();
    const sel = h(
      'select',
      {
        class: 'select', id: 'st-sound', 'aria-describedby': 'st-sound-hint',
        onchange: () => {
          S.set({ id: sel.value });
          hint.textContent = (S.byId(sel.value) || {}).hint || '';
          test();
        },
      },
      S.list.map((s) => h('option', { value: s.id, selected: s.id === pref.id }, s.name))
    );
    const hint = h('p', { class: 'settings-note', id: 'st-sound-hint' }, (S.byId(pref.id) || {}).hint || '');
    const volume = h('input', {
      type: 'range', id: 'st-volume', min: '10', max: '100', step: '5', value: String(Math.round(pref.volume * 100)), 'aria-label': 'Volumen del aviso',
      onchange: () => {
        S.set({ volume: Number(volume.value) / 100 });
        test();
      },
    });
    const status = h('p', { class: 'settings-note', id: 'st-sound-status', role: 'status' });

    async function test() {
      const sound = S.byId(sel.value);
      status.textContent = '';
      if (sound.system) {
        status.textContent = 'Con esta opción el sonido lo pone tu dispositivo. Usa «Probar aviso» más arriba para oírlo.';
        return;
      }
      if (sound.silent) {
        status.textContent = 'Los avisos aparecerán sin sonar.';
        return;
      }
      const ok = await S.play();
      if (!ok) status.textContent = S.supported ? 'No se pudo reproducir el sonido. Toca la pantalla y prueba otra vez.' : 'Este navegador no puede reproducir el sonido.';
    }

    return {
      node: h(
        'div',
        { class: 'settings-block', id: 'st-sound-block' },
        h('h3', null, 'Sonido de los avisos'),
        h('div', { class: 'settings-line' }, h('label', { for: 'st-sound' }, 'Sonido'), sel),
        hint,
        h('div', { class: 'settings-line' }, h('label', { for: 'st-volume' }, 'Volumen'), volume),
        h('div', { class: 'settings-row' }, h('button', { class: 'btn btn--ghost btn--sm', type: 'button', id: 'st-sound-test', onclick: test }, icon('volume'), 'Probar sonido')),
        status,
        h(
          'p',
          { class: 'settings-note' },
          'El sonido de Zeus suena cuando Zeus está abierto, también en una pestaña o ventana en segundo plano. Con Zeus cerrado, el aviso lo muestra el sistema con su propio sonido: el navegador no permite cambiarlo desde la página. En Android puedes elegirlo en Ajustes del teléfono, en Aplicaciones, Chrome (o Zeus), Notificaciones.'
        )
      ),
    };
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
        .then(async (ok) => {
          if (!ok) return;
          try {
            await store.importJSON(raw);
            Z.backup.mark(); // lo que hay ahora es exactamente lo que dice el archivo
            Z.ui.toast('Copia restaurada');
          } catch (err) {
            Z.ui.toast(err && err.message && /copia válida/.test(err.message) ? err.message : 'No se pudo restaurar la copia: el navegador no pudo guardar todo. No se cambió nada.');
          }
        });
    }

    function wipe() {
      Z.ui
        .confirm({
          title: 'Borrar todos los datos',
          message:
            'Se eliminarán tus tareas, proyectos, notas y libros de este dispositivo. Si vinculas después otro dispositivo que aún los tenga, volverán a aparecer. Descarga una copia antes si quieres conservarlos.',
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

    const backupLine = h('p', { class: 'status', id: 'st-data-backup', role: 'status' });
    function paintBackup() {
      const st = Z.backup.status();
      backupLine.className = 'status' + (st.needsBackup ? ' is-warn' : st.level === 'ok' ? ' is-on' : '');
      backupLine.textContent = Z.backup.describe(st);
    }
    paintBackup();
    document.addEventListener('zeus:backup', paintBackup);

    const node = h(
      'div',
      { class: 'settings-block', id: 'st-data' },
      h('h3', null, 'Tus datos'),
      h('p', { class: 'modal__text' }, 'Todo se guarda solo en este navegador: no hay cuentas ni servidores, así que una copia de seguridad es tu única red de protección. Descárgala cada semana y guárdala fuera del navegador.'),
      protection,
      backupLine,
      h(
        'div',
        { class: 'settings-row' },
        h('button', { class: 'btn btn--subtle', type: 'button', id: 'st-download', onclick: () => Z.backup.download() }, icon('download'), 'Descargar copia'),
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
    return { node, paint: paintBackup, destroy: () => document.removeEventListener('zeus:backup', paintBackup) };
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

    const palettes = Z.theme.palettes.map((p) =>
      h(
        'label',
        { class: 'pal-card', 'data-pal': p.id },
        h('input', { type: 'radio', name: 'st-palette', value: p.id, checked: Z.theme.getPalette() === p.id, 'aria-label': p.name, onchange: () => Z.theme.setPalette(p.id) }),
        h('span', { class: 'pal-card__prev', 'aria-hidden': 'true' }, h('i', { class: 'pal-card__dot' })),
        h('span', { class: 'pal-card__name', 'aria-hidden': 'true' }, p.name, icon('check'))
      )
    );
    // Si el tema se cambia desde fuera (el botón de la barra) los controles de aquí se ponen al día
    const onTheme = () => {
      dlg.querySelectorAll('input[name="st-theme"]').forEach((r) => (r.checked = r.value === Z.theme.get()));
      dlg.querySelectorAll('input[name="st-palette"]').forEach((r) => (r.checked = r.value === Z.theme.getPalette()));
    };
    document.addEventListener('zeus:theme', onTheme);

    const guide = Z.guide.block();
    const install = installBlock();
    const link = linkBlock(opts);
    const data = dataBlock();
    // El estado de la copia depende de la fecha de la última y de si hay datos: se actualiza con ambos
    const onBackup = () => {
      guide.paint();
      data.paint();
    };
    document.addEventListener('zeus:backup', onBackup);
    const stopStore = store.subscribe(onBackup);
    const reminders = remindersBlock();
    const sound = soundBlock();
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
        h(
          'div',
          { class: 'field', id: 'st-look' },
          h('span', { class: 'field__label', id: 'st-palette-label' }, 'Color de fondo'),
          h('div', { class: 'pal-grid', role: 'radiogroup', 'aria-labelledby': 'st-palette-label' }, palettes),
          h('p', { class: 'field__hint' }, 'Cada color tiene versión clara y oscura: se combina con el tema que elegiste arriba. Se guarda solo en este dispositivo.')
        ),
        h(
          'div',
          { class: 'field' },
          h('span', { class: 'field__label' }, 'Inicio'),
          h('div', { class: 'settings-row' }, h('button', { class: 'btn btn--subtle', type: 'button', id: 'st-home', onclick: () => Z.homeDialog.open() }, icon('sliders'), 'Personalizar Inicio')),
          h('p', { class: 'field__hint' }, 'Elige qué widgets ves al abrir Zeus (tareas, notas, proyectos, calendario…) y en qué orden.')
        ),
        guide.node,
        install.node,
        link.node,
        reminders.node,
        sound.node,
        data.node,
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
          data.destroy();
          stopStore();
          document.removeEventListener('zeus:backup', onBackup);
          if (current === dlg) current = null;
          document.removeEventListener('zeus:theme', onTheme);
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

    if (opts.focus === 'look') {
      const target = dlg.querySelector('input[name="st-palette"]:checked') || dlg.querySelector('#st-look');
      if (target) {
        target.scrollIntoView({ block: 'center' });
        if (target.focus) target.focus({ preventScroll: true });
      }
    }

    if (opts.focus === 'guide') {
      const target = dlg.querySelector('#st-guide');
      if (target) target.scrollIntoView({ block: 'start' });
    }

    if (opts.focus === 'data') {
      const target = dlg.querySelector('#st-download') || dlg.querySelector('#st-data');
      if (target) {
        target.scrollIntoView({ block: 'center' });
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
