/* ==========================================================================
   Zeus · guía de uso y avisos importantes
   Z.guide.block()  → bloque corto para Ajustes (lo esencial + estado de la última copia)
   Z.guide.open()   → guía completa en una ventana
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon, rich } = Z.ui;

  /** Lo imprescindible, siempre a la vista en Ajustes. */
  const KEY_POINTS = [
    '**Tus datos se guardan solo en este navegador.** No hay cuenta ni copia en ningún servidor.',
    '**Pueden borrarse**: al limpiar los datos del navegador, en una ventana privada o si el dispositivo se queda sin espacio.',
    '**Descarga una copia de seguridad cada semana** (como mínimo cada dos) y guárdala fuera del navegador.',
    '**Los avisos ayudan, pero no son infalibles.** Para algo que no puedes olvidar, pon también una alarma en tu teléfono.',
  ];

  const SECTIONS = [
    {
      id: 'datos',
      title: 'Tus datos viven solo en este navegador',
      text: 'Zeus no tiene cuentas ni servidor. Lo que escribes se guarda en el navegador de este dispositivo y en ningún otro sitio. Nadie más tiene una copia: ni tú en la nube ni quien publicó la página.',
      items: [
        'Otro navegador, otro perfil u otro dispositivo empieza vacío.',
        'No hay contraseña: quien use este navegador puede ver tus datos. Evita usar Zeus en equipos compartidos o públicos.',
      ],
    },
    {
      id: 'riesgos',
      title: 'Qué puede borrar tus datos',
      text: 'Puedes perderlo todo de golpe si:',
      items: [
        'limpias los datos de navegación o los «datos de sitios» (cookies y almacenamiento);',
        'usas una ventana privada o de incógnito: al cerrarla se borra todo;',
        'desinstalas o reinstalas el navegador, formateas el equipo o restableces el teléfono;',
        'el navegador está configurado para limpiar los datos al cerrar, o un programa de limpieza lo hace;',
        'al dispositivo se le acaba el espacio (en Ajustes → Tus datos puedes pedirle al navegador que no los borre);',
        'usas Safari en iPhone o Mac: puede borrar los datos de los sitios que no abres en una semana. Añadir Zeus a la pantalla de inicio lo evita.',
      ],
    },
    {
      id: 'copias',
      title: 'Copias de seguridad: lo más importante',
      items: [
        'Ve a Ajustes → Tus datos → «Descargar copia». Se guarda un archivo `zeus-copia-AAAA-MM-DD.json`.',
        'Hazla **cada semana** si usas Zeus a diario, y como mínimo cada dos semanas. Zeus te lo recuerda en Inicio cuando pasa demasiado tiempo.',
        'Hazla siempre antes de limpiar el navegador, borrar todo, restaurar otra copia, formatear o cambiar de equipo.',
        'Guárdala **fuera del navegador**: en una carpeta de tu computador, un USB, tu correo o tu nube. Lo ideal es tenerla en dos sitios.',
        '«Restaurar copia» reemplaza todo lo que hay ahora en Zeus por el contenido del archivo.',
      ],
    },
    {
      id: 'dispositivos',
      title: 'Usar Zeus en más de un dispositivo',
      items: [
        'Los dispositivos no se sincronizan solos. Usa Ajustes → Vincular dispositivos cada vez que quieras ponerlos al día.',
        'Al vincular se combinan los datos: gana lo modificado más recientemente, y lo que borras en uno también se borra en el otro.',
        'Vincular no es una copia de seguridad: si algo se borra por error y vinculas, se borra en los dos. Descarga una copia antes.',
        'Funciona mejor con los dos en la misma red Wi-Fi. Si tu red lo bloquea, usa «Descargar copia» y «Restaurar copia».',
      ],
    },
    {
      id: 'avisos',
      title: 'Los avisos ayudan, pero no son infalibles',
      items: [
        'Zeus no tiene un servidor que te escriba: los avisos los genera el navegador de este dispositivo.',
        'Salen cuando Zeus está abierto y, si lo instalaste en Chrome o Edge, a veces también con la aplicación cerrada (el navegador decide cuándo).',
        'Recibes como máximo un aviso al día, no antes de las 8:00.',
        'Para algo que no puedes olvidar (un pago, una cita médica, una entrega) pon además una alarma en tu teléfono.',
      ],
    },
    {
      id: 'instalacion',
      title: 'Instalación y modo sin conexión',
      items: [
        'Abre Zeus una vez con internet y espera a que Ajustes diga «Modo sin conexión: Listo». Desde entonces funciona sin conexión.',
        'Instalarlo como aplicación (Ajustes → Instalar la aplicación) le da su propia ventana y suele ayudar a que el navegador no borre los datos.',
        'Cuando hay conexión, Zeus se actualiza solo al abrirlo.',
      ],
    },
    {
      id: 'privacidad',
      title: 'Privacidad',
      items: [
        'Tus tareas, proyectos y notas no salen de este dispositivo, salvo cuando descargas una copia o vinculas otro dispositivo.',
        'Al vincular, el navegador consulta servidores públicos de Google y Cloudflare solo para encontrar la ruta entre los dos aparatos: ven tu dirección IP, no tus datos. Puedes evitarlo con «Usar solo mi red local».',
        'Quien aloja la página (GitHub) puede ver que alguien la visita, como en cualquier sitio web, pero no ve lo que guardas.',
      ],
    },
    {
      id: 'consejos',
      title: 'Consejos rápidos',
      items: [
        'Pulsa **N** para crear una tarea y **Ctrl K** (⌘ K en Mac) para buscar o ir a cualquier sitio.',
        'En el Calendario arrastra una tarea a otro día para cambiar su fecha.',
        'La fecha límite de un proyecto es opcional: si la pones, aparece marcada en el calendario y en «Vencen pronto».',
        'El botón del asistente (abajo a la derecha) responde qué tienes pendiente y qué es más urgente. No es una inteligencia artificial en línea: responde con reglas sobre los datos de este dispositivo.',
      ],
    },
  ];

  /** `código` entre acentos graves se muestra como texto técnico; **negrita** como énfasis. */
  function inline(text) {
    return String(text)
      .split('`')
      .map((part, i) => (i % 2 ? h('code', null, part) : rich(part)));
  }

  function list(items, className) {
    return h('ul', { class: className || 'bullet-list' }, items.map((t) => h('li', null, inline(t))));
  }

  /* ---------- Bloque de Ajustes ---------- */

  function block() {
    const node = h('div', { class: 'settings-block', id: 'st-guide' });

    function paint() {
      const st = Z.backup.status();
      const tone = st.needsBackup ? ' is-warn' : st.level === 'ok' ? ' is-on' : '';
      node.replaceChildren(
        h('h3', null, 'Guía de uso y avisos importantes'),
        h('p', { class: 'modal__text' }, 'Léelo antes de empezar: Zeus no tiene servidor, así que cuidar tus datos depende de ti.'),
        list(KEY_POINTS),
        h('p', { class: 'status' + tone, id: 'st-backup-status', role: 'status' }, Z.backup.describe(st)),
        h(
          'div',
          { class: 'settings-row' },
          h('button', { class: 'btn btn--subtle', type: 'button', id: 'st-backup-now', onclick: () => Z.backup.download() }, icon('download'), 'Descargar copia ahora'),
          h('button', { class: 'btn btn--ghost', type: 'button', id: 'st-guide-open', onclick: () => open() }, icon('book'), 'Leer la guía completa')
        )
      );
    }

    paint();
    return { node, paint };
  }

  /* ---------- Guía completa ---------- */

  function open(options) {
    const opts = options || {};
    if (document.querySelector('.modal--guide')) return;
    let dlg = null;

    const sections = SECTIONS.map((s) =>
      h(
        'section',
        { class: 'guide-section', id: 'guide-' + s.id, 'aria-labelledby': 'guide-h-' + s.id },
        h('h3', { id: 'guide-h-' + s.id }, s.title),
        s.text ? h('p', { class: 'modal__text' }, inline(s.text)) : null,
        s.items ? list(s.items) : null
      )
    );

    dlg = Z.ui.modal(
      h(
        'div',
        { class: 'modal__body' },
        h('div', { class: 'modal__head' }, h('h2', null, 'Guía de uso'), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Cerrar', onclick: () => dlg.close() }, icon('x'))),
        h('p', { class: 'modal__text' }, 'Lo que conviene saber para no perder tus datos y sacarle partido a Zeus.'),
        sections,
        h(
          'div',
          { class: 'modal__foot' },
          h('button', { class: 'btn btn--subtle', type: 'button', onclick: () => Z.backup.download() }, icon('download'), 'Descargar copia ahora'),
          h('button', { class: 'btn btn--primary', type: 'button', onclick: () => dlg.close() }, 'Entendido')
        )
      ),
      { label: 'Guía de uso', className: 'modal--guide' }
    );

    if (opts.section) {
      const target = dlg.querySelector('#guide-' + opts.section);
      if (target) target.scrollIntoView({ block: 'start' });
    }
    return dlg;
  }

  Z.guide = { block, open, sections: SECTIONS, keyPoints: KEY_POINTS };
})();
