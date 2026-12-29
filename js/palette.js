/* ==========================================================================
   Zeus · buscador y acciones rápidas (Ctrl/⌘ + K)
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h, icon, fold } = Z.ui;
  const store = Z.store;

  function actions() {
    const go = (path) => () => Z.router.go(path);
    return [
      { label: 'Nueva tarea', icon: 'plus', kind: 'Acción', run: () => Z.taskDialog.open(Z.router.newTaskDefaults()) },
      { label: 'Nuevo evento', icon: 'clock', kind: 'Acción', run: () => Z.taskDialog.open(Object.assign(Z.router.newTaskDefaults(), { type: 'evento' })) },
      { label: 'Nuevo proyecto', icon: 'folder', kind: 'Acción', run: () => Z.projectDialog.open() },
      {
        label: 'Nueva nota', icon: 'note', kind: 'Acción',
        run: () => {
          const note = store.addNote({});
          Z.router.go('/notas/' + note.id);
        },
      },
      { label: 'Nota artística (mapa, Cornell, tarjetas, dibujo)', icon: 'brush', kind: 'Acción', run: () => Z.views.notes.chooseType() },
      { label: 'Ir a Inicio', icon: 'home', kind: 'Ir a', run: go('/inicio') },
      { label: 'Ir a Calendario', icon: 'calendar', kind: 'Ir a', run: go('/calendario') },
      { label: 'Ir a Tareas', icon: 'tasks', kind: 'Ir a', run: go('/tareas') },
      { label: 'Ir a Proyectos', icon: 'folder', kind: 'Ir a', run: go('/proyectos') },
      { label: 'Ir a Notas', icon: 'note', kind: 'Ir a', run: go('/notas') },
      { label: 'Ir a Libros', icon: 'book', kind: 'Ir a', run: go('/libros') },
      { label: 'Nuevo libro', icon: 'book', kind: 'Acción', run: () => Z.bookDialog.open() },
      { label: 'Cambiar tema', icon: Z.theme.effective() === 'dark' ? 'sun' : 'moon', kind: 'Acción', run: () => Z.theme.toggle() },
      { label: 'Personalizar Inicio', icon: 'sliders', kind: 'Acción', run: () => Z.homeDialog.open() },
      { label: 'Cambiar el color de fondo', icon: 'sun', kind: 'Acción', run: () => Z.settings.open({ focus: 'look' }) },
      { label: 'Abrir el asistente', icon: 'chat', kind: 'Acción', run: () => Z.assistant.open() },
      { label: 'Guía de uso y avisos', icon: 'book', kind: 'Acción', run: () => Z.guide.open() },
      { label: 'Abrir ajustes', icon: 'sliders', kind: 'Acción', run: () => Z.settings.open() },
    ];
  }

  function search(query) {
    const words = fold(query).split(/\s+/).filter(Boolean);
    const matches = (s) => {
      const f = fold(s);
      return words.every((w) => f.includes(w));
    };
    const s = store.get();
    const results = [];

    actions().filter((a) => matches(a.label)).slice(0, query ? 4 : 20).forEach((a) => results.push(a));
    if (!words.length) return results;

    store
      .visibleTasks()
      .filter((t) => matches(t.title + ' ' + t.notes))
      .sort(store.compareTasks)
      .slice(0, 6)
      .forEach((t) =>
        results.push({
          label: t.title,
          icon: t.type === 'evento' ? 'clock' : t.status === 'done' ? 'check' : 'tasks',
          kind: t.type === 'evento' ? 'Evento' : 'Tarea',
          run: () => Z.taskDialog.open({ id: t.id }),
        })
      );
    s.projects.filter((p) => matches(p.name + ' ' + p.description)).slice(0, 3).forEach((p) =>
      results.push({ label: p.name, icon: 'folder', kind: 'Proyecto', run: () => Z.router.go('/proyectos/' + p.id) })
    );
    s.notes.filter((n) => matches(n.title + ' ' + n.body)).slice(0, 3).forEach((n) =>
      results.push({ label: n.title || 'Nota sin título', icon: 'note', kind: 'Nota', run: () => Z.router.go('/notas/' + n.id) })
    );
    s.books.filter((b) => matches(b.title + ' ' + b.author)).slice(0, 3).forEach((b) =>
      results.push({ label: b.title || 'Libro sin título', icon: 'book', kind: 'Libro', run: () => Z.router.go('/libros/' + b.id) })
    );
    return results;
  }

  function open() {
    if (document.querySelector('.modal--palette')) return;

    let items = [];
    let active = 0;

    const input = h('input', {
      class: 'palette__input', type: 'text', role: 'combobox', autocomplete: 'off', autofocus: true,
      'aria-label': 'Buscar', 'aria-expanded': 'true', 'aria-controls': 'palette-list', 'aria-autocomplete': 'list',
      placeholder: 'Busca tareas, proyectos y notas, o elige una acción',
    });
    const list = h('ul', { class: 'palette__list', id: 'palette-list', role: 'listbox', 'aria-label': 'Resultados' });
    const dlg = Z.ui.modal(h('div', null, input, list), { label: 'Buscar', className: 'modal--palette' });

    function setActive(i, scroll) {
      active = i;
      Array.from(list.children).forEach((li, idx) => {
        li.classList.toggle('is-active', idx === i);
        li.setAttribute('aria-selected', String(idx === i));
        if (idx === i && scroll) li.scrollIntoView({ block: 'nearest' });
      });
      const node = list.children[i];
      if (node) input.setAttribute('aria-activedescendant', node.id);
      else input.removeAttribute('aria-activedescendant');
    }

    function run(item) {
      dlg.addEventListener('close', () => setTimeout(item.run, 0), { once: true });
      dlg.close();
    }

    function build() {
      items = search(input.value);
      if (!items.length) {
        list.replaceChildren(h('li', { class: 'palette__empty' }, 'No hay resultados para «' + input.value.trim() + '». Prueba con otra palabra.'));
        input.removeAttribute('aria-activedescendant');
        return;
      }
      list.replaceChildren(
        ...items.map((it, i) =>
          h(
            'li',
            { class: 'palette__item', id: 'pal-' + i, role: 'option', 'aria-selected': 'false', onclick: () => run(it), onmousemove: () => active !== i && setActive(i, false) },
            icon(it.icon),
            h('span', { class: 'palette__label' }, it.label),
            h('span', { class: 'palette__kind' }, it.kind)
          )
        )
      );
      setActive(0, false);
    }

    input.addEventListener('input', build);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (items.length) setActive((active + 1) % items.length, true);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (items.length) setActive((active - 1 + items.length) % items.length, true);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (items[active]) run(items[active]);
      }
    });

    build();
  }

  Z.palette = { open };
})();
