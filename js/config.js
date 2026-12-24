/* ==========================================================================
   Zeus · configuración compartida
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});

  Z.config = {
    storageKey: 'zeus:data:v1',

    // Todos cumplen contraste AA con texto blanco (se usan como fondo en eventos y tarjetas).
    // Los seis primeros son los de siempre: no cambiar su orden ni su valor, hay datos guardados con ellos.
    colors: [
      { id: 'egeo', name: 'Egeo', hex: '#2f55d4' },
      { id: 'olivo', name: 'Olivo', hex: '#5e7a2a' },
      { id: 'granada', name: 'Granada', hex: '#b03a48' },
      { id: 'amatista', name: 'Amatista', hex: '#7b4db5' },
      { id: 'mar', name: 'Mar', hex: '#1b7f86' },
      { id: 'ambar', name: 'Ámbar', hex: '#9c6200' },
      { id: 'rojo', name: 'Rojo', hex: '#c0392b' },
      { id: 'naranja', name: 'Naranja', hex: '#b45309' },
      { id: 'rosa', name: 'Rosa', hex: '#c2347a' },
      { id: 'fucsia', name: 'Fucsia', hex: '#a21caf' },
      { id: 'indigo', name: 'Índigo', hex: '#4f46e5' },
      { id: 'cielo', name: 'Cielo', hex: '#0f6fa8' },
      { id: 'verde', name: 'Verde', hex: '#2e7d32' },
      { id: 'esmeralda', name: 'Esmeralda', hex: '#0f766e' },
      { id: 'lima', name: 'Lima', hex: '#4d7c0f' },
      { id: 'cafe', name: 'Café', hex: '#8a5a3c' },
      { id: 'cobre', name: 'Cobre', hex: '#a0522d' },
      { id: 'ciruela', name: 'Ciruela', hex: '#7e2f5e' },
      { id: 'violeta', name: 'Violeta', hex: '#6d28d9' },
      { id: 'pizarra', name: 'Pizarra', hex: '#475569' },
    ],

    // Categorías con las que empiezan las notas. Los ids son fijos para que dos dispositivos
    // no creen cada uno su «Trabajo»: al vincularlos se reconocen como la misma.
    defaultCategories: [
      { id: 'cat_trabajo', name: 'Trabajo', color: '#2f55d4' },
      { id: 'cat_casa', name: 'Casa', color: '#5e7a2a' },
      { id: 'cat_estudio', name: 'Estudio', color: '#7b4db5' },
      { id: 'cat_personal', name: 'Personal', color: '#c2347a' },
      { id: 'cat_ideas', name: 'Ideas', color: '#9c6200' },
    ],
    maxCategories: 30,

    // Lo que puede mostrar Inicio, en el orden de fábrica. `show` y `wide` son los valores iniciales;
    // cada persona los cambia en «Personalizar Inicio» (se guarda en este dispositivo).
    homeWidgets: [
      { id: 'hoy', name: 'Hoy', description: 'Lo que tienes hoy y un campo para añadir tareas.', show: true, wide: true },
      { id: 'vencen', name: 'Vencen pronto', description: 'Tareas y proyectos con fecha límite cercana.', show: true, wide: false },
      { id: 'atrasadas', name: 'Atrasadas', description: 'Tareas cuya fecha ya pasó. Solo aparece si hay alguna.', show: true, wide: false },
      { id: 'semana', name: 'Esta semana', description: 'Los siete días de la semana con sus pendientes.', show: true, wide: false },
      { id: 'calendario', name: 'Calendario', description: 'El mes completo, con una marca en los días que tienen algo.', show: false, wide: false },
      { id: 'tareas', name: 'Tareas', description: 'Tus próximas tareas sin terminar, con casilla para marcarlas.', show: false, wide: false },
      { id: 'proyectos', name: 'Proyectos', description: 'Tu avance en cada proyecto.', show: true, wide: false },
      { id: 'notas', name: 'Notas', description: 'Tus notas fijadas y las más recientes, con su color.', show: true, wide: false },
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
