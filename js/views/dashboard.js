/* ==========================================================================
   Zeus · vista Inicio
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon, plural } = Z.ui;
  const store = Z.store;
  const D = Z.dates;
  const C = Z.components;

  function summary(items, overdue) {
    const tasks = items.filter((t) => t.type === 'tarea' && t.status !== 'done').length;
    const events = items.filter((t) => t.type === 'evento').length;
    const parts = [];
    if (tasks) parts.push(tasks + ' ' + plural(tasks, 'tarea', 'tareas'));
    if (events) parts.push(events + ' ' + plural(events, 'evento', 'eventos'));

    let text = parts.length ? 'Hoy tienes ' + parts.join(' y ') + '.' : 'No tienes nada pendiente para hoy.';
    if (overdue) {
      text += overdue === 1 ? ' Hay 1 tarea atrasada.' : ' Hay ' + overdue + ' tareas atrasadas.';
    }
    if (!parts.length && !overdue) text += ' Añade una tarea o revisa el calendario.';
    return text;
  }

  function welcome() {
    const name = h('input', { class: 'input', type: 'text', id: 'wl-name', maxlength: 40, autocomplete: 'given-name', placeholder: 'Tu nombre' });
    return h(
      'section',
      { class: 'welcome', 'aria-labelledby': 'wl-title' },
      h(
        'div',
        null,
        h('h2', { id: 'wl-title' }, 'Bienvenido a Zeus'),
        h('p', null, 'Zeus es una herramienta poderosa y versátil para gestionar tus proyectos y tareas de manera eficiente.'),
        h('p', null, 'Todo lo que escribas se queda en este navegador: no hay cuentas ni servidores. Por eso conviene hacer copias de seguridad.'),
        h(
          'button',
          {
            class: 'btn btn--ghost welcome__sample',
            type: 'button',
            onclick: () => {
              store.loadSample();
              Z.ui.toast('Datos de ejemplo cargados. Puedes borrarlos desde Ajustes.');
            },
          },
          'Cargar datos de ejemplo'
        ),
        h('button', { class: 'btn btn--ghost welcome__sample', type: 'button', id: 'wl-guide', onclick: () => Z.guide.open() }, 'Leer la guía de uso')
      ),
      h(
        'form',
        {
          class: 'welcome__form',
          onsubmit: (e) => {
            e.preventDefault();
            store.setProfile({ name: name.value.trim(), welcomed: true });
          },
        },
        h('label', { for: 'wl-name' }, '¿Cómo te llamas?'),
        h('div', { class: 'welcome__row' }, name, h('button', { class: 'btn btn--primary', type: 'submit' }, 'Empezar'))
      )
    );
  }

  /** Inicio: los widgets que cada persona eligió, en el orden que eligió. */
  function render() {
    const s = store.get();
    const todayISO = D.todayISO();
    const items = store.itemsOnDate(todayISO).filter((t) => !store.isResting(t));
    const overdue = store.overdue();
    const name = s.profile.name;

    const widgets = Z.prefs
      .home()
      .filter((w) => w.show)
      .map((w) => {
        const node = Z.widgets.render(w.id);
        if (node && w.wide) node.classList.add('widget--wide');
        return node;
      })
      .filter(Boolean);

    // Sin widgets visibles: o se ocultaron todos, o los que quedan no tienen nada que enseñar (p. ej. solo «Atrasadas»)
    const nothingChosen = Z.prefs.home().every((w) => !w.show);
    const empty = widgets.length
      ? null
      : C.emptyState(
          nothingChosen ? 'Tu Inicio está vacío' : 'Por ahora no hay nada que mostrar',
          nothingChosen ? 'Elige qué quieres ver aquí: tareas, calendario, notas, proyectos…' : 'Los widgets que elegiste aparecerán cuando tengan algo que enseñar.',
          h('button', { class: 'btn btn--primary', type: 'button', id: 'home-empty-customize', onclick: () => Z.homeDialog.open() }, icon('sliders'), 'Personalizar Inicio')
        );

    return h(
      'div',
      { class: 'page' },
      h(
        'header',
        { class: 'page-head' },
        h('div', null, h('h1', null, D.greeting() + (name ? ', ' + name : '') + '.'), h('p', { class: 'page-head__lead' }, summary(items, overdue.length))),
        h(
          'div',
          { class: 'page-head__actions' },
          h('button', { class: 'btn btn--ghost', type: 'button', id: 'home-customize', onclick: () => Z.homeDialog.open() }, icon('sliders'), 'Personalizar')
        )
      ),
      s.profile.welcomed ? null : welcome(),
      h('div', { class: 'dash' }, empty || h('div', { class: 'widgets' }, widgets))
    );
  }

  Z.views = Z.views || {};
  Z.views.dashboard = {
    nav: 'inicio',
    title: 'Inicio',
    render,
    newTaskDefaults: () => ({ date: D.todayISO() }),
  };
})();
