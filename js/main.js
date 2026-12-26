/* ==========================================================================
   Zeus · arranque: navegación, barra superior y atajos
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon, $ } = Z.ui;
  const store = Z.store;

  const NAV = [
    { id: 'inicio', label: 'Inicio', icon: 'home' },
    { id: 'calendario', label: 'Calendario', icon: 'calendar' },
    { id: 'tareas', label: 'Tareas', icon: 'tasks' },
    { id: 'proyectos', label: 'Proyectos', icon: 'folder' },
    { id: 'notas', label: 'Notas', icon: 'note' },
    { id: 'libros', label: 'Libros', icon: 'book' },
  ];

  function renderNav() {
    const links = (cls) => NAV.map((n) => h('a', { class: cls, href: '#/' + n.id, 'data-nav': n.id }, icon(n.icon), h('span', null, n.label)));
    $('#nav').replaceChildren(...links('nav__link'));
    $('#bottom-nav').replaceChildren(...links('bottom-nav__link'));
  }

  function renderSidebarProjects() {
    const projects = store.get().projects;
    $('#sidebar-projects').replaceChildren(
      ...projects.map((p) =>
        h('a', { class: 'side-link', href: '#/proyectos/' + p.id, 'data-project': p.id }, h('i', { class: 'dot', style: { '--c': p.color }, 'aria-hidden': 'true' }), h('span', null, p.name))
      ),
      h('button', { class: 'side-link side-link--add', type: 'button', onclick: () => Z.projectDialog.open() }, icon('plus'), h('span', null, 'Nuevo proyecto'))
    );
    Z.router.markActive();
  }

  function renderThemeButton() {
    const dark = Z.theme.effective() === 'dark';
    const btn = $('#theme-btn');
    btn.replaceChildren(icon(dark ? 'sun' : 'moon'));
    btn.setAttribute('aria-label', dark ? 'Cambiar al tema claro' : 'Cambiar al tema oscuro');
  }

  /** El color de la barra del sistema (móvil y app instalada) sigue a la paleta elegida. */
  function paintThemeColor() {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    const storm = getComputedStyle(document.documentElement).getPropertyValue('--storm').trim();
    if (storm) meta.setAttribute('content', storm);
  }

  const isTyping = (el) => !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);

  function wire() {
    $('#new-task-btn').addEventListener('click', () => Z.taskDialog.open(Z.router.newTaskDefaults()));
    $('#search-btn').addEventListener('click', () => Z.palette.open());
    $('#settings-btn').addEventListener('click', () => Z.settings.open());
    $('#theme-btn').addEventListener('click', () => Z.theme.toggle());
    document.addEventListener('zeus:theme', renderThemeButton);
    document.addEventListener('zeus:theme', paintThemeColor);
    paintThemeColor();

    $('#search-kbd').textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K';

    document.addEventListener('keydown', (e) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        Z.palette.open();
        return;
      }
      if (e.key === 'n' && !mod && !e.altKey && !e.shiftKey && !isTyping(e.target) && !document.querySelector('dialog[open]')) {
        e.preventDefault();
        Z.taskDialog.open(Z.router.newTaskDefaults());
      }
    });
  }

  function wireInstall() {
    const btn = $('#install-btn');
    const paint = () => (btn.hidden = !Z.pwa.canInstall());
    btn.addEventListener('click', () => Z.pwa.install());
    document.addEventListener('zeus:pwa', paint);
    paint();
  }

  /**
   * Abrir Zeus desde el código QR de otro dispositivo trae la invitación en la dirección
   * (#vincular=…). Se quita de la barra y se abre el asistente con ese código.
   */
  function takeLinkCode() {
    const m = /^#vincular=([^&]+)/.exec(location.hash);
    if (!m) return null;
    let code = m[1];
    try {
      code = decodeURIComponent(code);
    } catch (e) {
      /* se usa tal cual */
    }
    history.replaceState(null, '', location.pathname + location.search + '#/inicio');
    return code;
  }

  function openLink(code) {
    if (code) Z.settings.open({ focus: 'link', code });
  }

  renderNav();
  renderThemeButton();
  wire();
  wireInstall();
  Z.assistant.mount();

  const pendingCode = takeLinkCode();
  window.addEventListener('hashchange', () => openLink(takeLinkCode()));

  Z.router.start();
  renderSidebarProjects();

  store.subscribe(() => {
    renderSidebarProjects();
    Z.router.refresh();
  });

  // Sin conexión y avisos: funcionan por su cuenta y no bloquean el arranque
  Z.pwa.watchConnection();
  Z.pwa.register();
  Z.reminders.start();
  document.addEventListener('zeus:reminders', () => Z.router.refresh());
  document.addEventListener('zeus:backup', () => Z.router.refresh());
  document.addEventListener('zeus:prefs', () => Z.router.refresh());

  if (pendingCode) setTimeout(() => openLink(pendingCode), 200);
})();
