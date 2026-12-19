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

  const isTyping = (el) => !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);

  function wire() {
    $('#new-task-btn').addEventListener('click', () => Z.taskDialog.open(Z.router.newTaskDefaults()));
    $('#search-btn').addEventListener('click', () => Z.palette.open());
    $('#settings-btn').addEventListener('click', () => Z.settings.open());
    $('#theme-btn').addEventListener('click', () => Z.theme.toggle());
    document.addEventListener('zeus:theme', renderThemeButton);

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

  renderNav();
  renderThemeButton();
  wire();
  Z.router.start();
  renderSidebarProjects();

  store.subscribe(() => {
    renderSidebarProjects();
    Z.router.refresh();
  });
})();
