/* ==========================================================================
   Zeus · configuración compartida
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});

  Z.config = {
    storageKey: 'zeus:data:v1',

    // Todos cumplen contraste AA con texto blanco (se usan como fondo en eventos y tarjetas)
    colors: [
      { id: 'egeo', name: 'Egeo', hex: '#2f55d4' },
      { id: 'olivo', name: 'Olivo', hex: '#5e7a2a' },
      { id: 'granada', name: 'Granada', hex: '#b03a48' },
      { id: 'amatista', name: 'Amatista', hex: '#7b4db5' },
      { id: 'mar', name: 'Mar', hex: '#1b7f86' },
      { id: 'ambar', name: 'Ámbar', hex: '#9c6200' },
    ],

    statuses: [
      { id: 'todo', label: 'Por hacer' },
      { id: 'doing', label: 'En curso' },
      { id: 'done', label: 'Hecha' },
    ],

    priorities: [
      { id: 'alta', label: 'Alta' },
      { id: 'media', label: 'Media' },
      { id: 'baja', label: 'Baja' },
    ],
  };
})();
