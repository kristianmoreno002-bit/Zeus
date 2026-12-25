/* ==========================================================================
   Zeus · editor de notas Cornell
   Tres zonas: palabras clave a un lado, apuntes y, abajo, un resumen.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const { h } = Z.ui;

  Z.noteEditors.cornell = function (note, api) {
    const max = Z.noteTypes.limits.cornell.field;
    const data = { cues: note.data.cues, notes: note.data.notes, summary: note.data.summary };

    function field(key, label, hint) {
      const id = 'cornell-' + key;
      const area = h(
        'textarea',
        {
          class: 'cornell__input', id, maxlength: max, rows: key === 'summary' ? 4 : 10,
          oninput: () => {
            data[key] = area.value;
            api.save(data);
          },
        },
        data[key]
      );
      return h('div', { class: 'cornell__box cornell__box--' + key }, h('label', { class: 'cornell__label', for: id }, label), h('p', { class: 'cornell__hint' }, hint), area);
    }

    return h(
      'div',
      { class: 'cornell' },
      field('cues', 'Palabras clave y preguntas', 'Escríbelas después de tomar los apuntes, al repasar.'),
      field('notes', 'Apuntes', 'Lo que oyes en clase o lees: ideas, datos, ejemplos.'),
      field('summary', 'Resumen', 'Con tus propias palabras, en pocas líneas.')
    );
  };
})();
