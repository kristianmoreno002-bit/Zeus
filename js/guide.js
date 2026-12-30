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
    '**Descarga una copia de seguridad cada semana** (como mínimo cada dos) y guárdala fuera del navegador. Zeus solo te lo recuerda al intentar salir.',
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
        'Hazla **cada semana** si usas Zeus a diario, y como mínimo cada dos semanas.',
        'Hazla siempre antes de limpiar el navegador, borrar todo, restaurar otra copia, formatear o cambiar de equipo.',
        'Guárdala **fuera del navegador**: en una carpeta de tu computador, un USB, tu correo o tu nube. Lo ideal es tenerla en dos sitios.',
        '«Restaurar copia» reemplaza todo lo que hay ahora en Zeus por el contenido del archivo, libros, cómics y manga incluidos (con sus imágenes). Una copia antigua, de antes de las categorías de notas o de los libros, se restaura sin problema.',
      ],
    },
    {
      id: 'salida',
      title: 'El aviso al salir',
      text: 'Zeus no pone avisos ni ventanas sobre la página mientras la usas. El único recordatorio de copia de seguridad sale **al intentar salir**, y solo cuando hace falta:',
      items: [
        'Hay cambios sin copiar y la última copia tiene **7 días o más**. Si nunca has descargado una, cuando tus datos tengan 3 días o más. Si ya la hiciste esta semana, no te molesta.',
        'En el **ordenador**, el aviso lo muestra el navegador con un texto fijo (algo como «¿Salir del sitio?»), que Zeus no puede cambiar ni ampliar. Si eliges **Quedarte**, Zeus te ofrece enseguida descargar la copia con un aviso pequeño abajo.',
        'El navegador solo muestra ese aviso si antes hiciste clic o escribiste en la página. Es una protección suya y no se puede saltar.',
        'En el **teléfono** el navegador casi nunca permite preguntar al salir. Si instalaste Zeus y activaste los avisos, al dejar la aplicación puede salir una notificación silenciosa (como mucho una cada 3 días). Al tocarla se abre Ajustes en «Tus datos».',
        'Si cierras de golpe, se apaga el equipo o se acaba la batería, no hay aviso posible. Por eso conviene descargar la copia **cuando lo decidas tú**, sin esperar a que Zeus te lo recuerde.',
        'El estado de tu última copia está siempre en Ajustes → Tus datos y puedes preguntárselo al asistente.',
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
        'Recibes como máximo un aviso al día con el resumen de lo que vence, no antes de las 8:00. Aparte del aviso de copia al salir, Zeus no muestra otras ventanas ni banners.',
        'En Chrome y Edge del ordenador el aviso **se queda en pantalla hasta que lo cierras**, para no perderlo por un descuido. Firefox, Safari y el iPhone lo cierran solos, y en Android el sistema siempre permite quitarlo deslizándolo.',
        'Si cierras un aviso sin querer, los últimos 20 están en Ajustes → Avisos de vencimiento → «Historial de avisos» (se guardan solo en este dispositivo).',
        'Zeus no puede programar un aviso a una hora exacta con la aplicación cerrada, así que no hay botón de «posponer».',
        'Para algo que no puedes olvidar (un pago, una cita médica, una entrega) pon además una alarma en tu teléfono.',
        '**Sonido de los avisos.** En Ajustes → «Sonido de los avisos» eliges el sonido de Zeus (Rayo de Zeus, Campana, Gota, Arpa, Pulso o Cristal), su volumen y lo pruebas con «Probar sonido». También hay «Sonido del sistema» y «Sin sonido». Así reconoces un aviso de Zeus sin mirar la pantalla.',
        '**Límite del sonido propio:** una página web no puede poner un sonido personalizado a una notificación del sistema. Zeus lo toca él mismo **cuando está abierto** (también en segundo plano o instalado). Si Zeus está cerrado, el aviso suena con el sonido normal de tu dispositivo. En Android puedes cambiar ese sonido en Ajustes del teléfono → Aplicaciones → Chrome (o Zeus) → Notificaciones.',
        'Algunos navegadores no dejan sonar nada hasta que hayas tocado la página al menos una vez. Si no oyes el sonido de prueba, sube el volumen del dispositivo y toca «Probar sonido».',
      ],
    },
    {
      id: 'repetidas',
      title: 'Tareas que se repiten cada día',
      text: 'Para algo que haces a diario (tomar un medicamento, estudiar, hacer ejercicio) no tienes que crear una tarea cada día.',
      items: [
        'Al crear una tarea, en **«Repetir»** elige **«Todos los días»** y en **«Termina»** una de estas: «Después de 1 semana», «1 mes» o «1 año», «Nunca (sin fin)» o «El día que elija». Por defecto termina al mes. La tarea necesita una fecha de inicio.',
        'Cada día es una tarea real. En listas, Inicio, el buscador y el asistente verás **solo la de hoy** (si hoy no toca, la próxima), con la etiqueta **«Diaria»**. Al **marcarla como hecha** se queda marcada un momento, **sale de la lista** y **vuelve a aparecer, sin marcar, al día siguiente**; un aviso te dice cuándo vuelve y deja «Deshacer». En el filtro **«Hechas»** ves las de hoy, y el **Calendario** guarda todos los días.',
        'Zeus prepara los próximos **60 días** y va añadiendo más cada vez que lo abres. Por eso, una tarea «para siempre» no llena el calendario de años: solo ves lo cercano.',
        'Al **editar** una tarea que se repite, Zeus pregunta si el cambio es solo para **ese día** o para **ese día y los siguientes**. Lo mismo al **eliminar**: ese día, ese y los siguientes, o toda la serie. Tienes unos segundos para «Deshacer».',
        'Puedes cambiar hasta cuándo se repite («Nunca» o una fecha) editando cualquier día de la serie.',
        'Una tarea que se repite **no cuenta como atrasada** (un día sin hacer no se acumula) y **no se puede asignar a un proyecto**.',
        'El aviso de vencimiento de una tarea que se repite solo habla del día de hoy, no de los próximos.',
        '**Actualiza Zeus en todos tus dispositivos antes de vincularlos.** Una versión anterior mostraría cada día como una tarea suelta.',
      ],
    },
    {
      id: 'notas',
      title: 'Notas: categorías y colores',
      text: 'Para distinguir tus notas de un vistazo puedes darles una categoría y un color.',
      items: [
        'Cada nota puede tener una **categoría**. Vienen de serie Trabajo, Casa, Estudio, Personal e Ideas; elígela dentro de la nota.',
        'Con **«Categorías»** (sobre la lista de notas) o **«Editar categorías»** (dentro de una nota) creas las tuyas, cambias su nombre y su color, o las quitas. Quitar una categoría **no borra sus notas**: quedan sin categoría.',
        'Además, cada nota puede tener un **color propio**. En «Automático» usa el de su categoría. El color se ve como una barra en la lista, en la nota y en el widget «Notas» de Inicio.',
        'Pulsa una categoría sobre la lista para ver solo esas notas. El buscador también encuentra por el nombre de la categoría.',
        'Hay **20 colores** para categorías, notas y proyectos. Son una paleta fija, no un selector libre, para que se lean bien en el tema claro y en el oscuro.',
        'Las categorías se guardan en las copias de seguridad y se combinan al vincular dispositivos. **Actualiza Zeus en todos tus dispositivos antes de vincularlos**: uno con la versión anterior no conoce las categorías y las perdería de esas notas.',
      ],
    },
    {
      id: 'artisticas',
      title: 'Notas artísticas: mapas, Cornell, tarjetas y dibujo',
      text: 'Además de la nota de texto, hay cuatro formas de apuntar pensadas para entender y recordar mejor.',
      items: [
        'Pulsa **«Nota artística»** (en Notas, o con Ctrl K) y elige el tipo. El tipo se decide **al crear** la nota y no se cambia después; si te equivocas, crea otra.',
        '**Mapa conceptual:** «Añadir idea» crea una caja. Arrástrala, escribe su texto y dale color. Para unir dos ideas, elige una, pulsa «Conectar» y toca la otra (o usa «Conectar con…»); tocarlas de nuevo quita la unión. Cada idea nueva nace unida a la que tenías elegida. Hay un máximo de 60 ideas y 120 conexiones. En el ordenador, «Ampliar» agranda el lienzo; con teclado, las flechas mueven la idea elegida.',
        '**Método Cornell:** tres zonas. Anota en «Apuntes» mientras estudias, escribe después las preguntas en «Palabras clave y preguntas» y termina con el «Resumen» con tus propias palabras. Cada zona admite hasta 6000 caracteres.',
        '**Tarjetas de estudio:** una pregunta y su respuesta, hasta 200 por nota. «Estudiar hoy» te muestra las que toca repasar. Si respondes «La sabía», la tarjeta vuelve a los 3 días, luego a los 7, 14 y 30. Si respondes «No la sabía», vuelve al principio y se te pregunta otra vez hoy.',
        '**Dibujo:** cuatro herramientas para dibujar. **Lápiz** (colores y tres grosores), **Formas** (línea, flecha, rectángulo, cuadrado, elipse, círculo, triángulo, rombo, pentágono, hexágono y estrella: arrastra para dibujarlas y activa «Con relleno» si las quieres pintadas), **Balde** (toca dentro de una zona cerrada para pintarla, o toca una forma con relleno para cambiarle el color) y **Borrador** (arrastra sobre un trazo para quitarlo; toca una zona pintada para quitar solo el color). Con **«Deshacer»** y **«Rehacer»** (o Ctrl+Z y Ctrl+Y) vas hacia atrás y hacia delante: si borras de más, «Rehacer» lo devuelve. «Descargar PNG» guarda una imagen.',
        '**Ampliar el dibujo (para el teléfono):** «Ampliar» pone el dibujo a **pantalla completa** y «Reducir» (o Esc) lo devuelve a su sitio. «−», «+» y «Ajustar» cambian el zoom (de 40 % a 600 %). **Con dos dedos** pellizcas para acercar o alejar y también mueves el dibujo; en el ordenador, Ctrl + rueda. La herramienta **Mover** desplaza el dibujo con un dedo o el ratón sin pintar nada. El zoom solo cambia cómo lo ves: no cambia el dibujo ni la imagen que descargas.',
        'El balde pinta la zona cerrada que tocas. **Si el dibujo tiene un hueco, el color se derrama** hacia fuera: usa «Deshacer» y cierra el hueco, o dibuja una forma con relleno. Tocar justo sobre una línea no pinta nada. Un dibujo se guarda como líneas y zonas, no como foto, así que pesa poco, pero tiene un tope: Zeus te avisa al acercarte y no deja pasar de ahí.',
        'Estas notas se guardan **solo en este dispositivo**, entran en las copias de seguridad y se combinan al vincular dispositivos. Si dos dispositivos cambian la misma nota, gana la modificada más recientemente, **entera** (no se mezclan sus partes).',
        'El buscador, el asistente y el widget «Notas» leen el texto de estas notas (ideas, apuntes, tarjetas). Un dibujo no tiene texto: aparece como «Dibujo».',
        'El navegador da unos 5 MB para todo Zeus. Si algún día no cabe, Zeus te avisa de que no pudo guardar: descarga una copia y borra lo que ya no uses.',
        '**Actualiza Zeus en todos tus dispositivos antes de vincularlos.** Una versión anterior solo ve el texto de estas notas y, si la edita, perdería el mapa, las tarjetas o el dibujo (y no entiende las formas ni los colores del balde).',
      ],
    },
    {
      id: 'libros',
      title: 'Libros: escribir en muchas páginas',
      text: 'La sección «Libros» sirve para escribir textos largos, por capítulos, como en un procesador de texto: una novela, un trabajo de la universidad, un diario.',
      items: [
        'Pulsa **«Nuevo libro»** (en Libros, o con Ctrl K), elige **qué quieres crear** (un libro de texto, o un cómic, manga, historieta, webtoon, cuento ilustrado o fotonovela: mira la sección siguiente), ponle título y, si quieres, autor y color. Dentro, «Añadir capítulo» crea uno nuevo y puedes **subirlo o bajarlo** con las flechas del índice.',
        'Escribes sobre una hoja y **se guarda solo**, unos instantes después de dejar de teclear. Debajo del título verás «Guardando…» y «Guardado». Al cambiar de capítulo o cerrar la pestaña también se guarda.',
        '**Ampliar para escribir mejor desde el teléfono:** en el capítulo, «Ampliar» deja la hoja a **pantalla completa** (con la barra de formato arriba y el teclado sin taparla) y «Reducir», o Esc, vuelve atrás. Junto a él, **«−  100 %  +»** agranda o reduce la letra **solo en tu pantalla** (de 80 % a 200 %): no cambia el tamaño de letra del libro, ni lo que se descarga o imprime, y se recuerda en este dispositivo.',
        'Zeus cuenta **palabras y páginas** de cada capítulo y del libro entero. Una página son 300 palabras: es una estimación, no la paginación exacta de Word.',
        'Encima de la hoja hay una **barra de formato**: **N** (negrita), **C** (cursiva) y **S** (subrayado); el **tipo de letra** (Clásica, Moderna, Titular, Máquina de escribir y Manuscrita); el **tamaño** (de 8 a 72 puntos, con los botones A− y A+ o el menú; 12 es el normal); el **color** de la letra (diez colores, «Automático» u «Otro color…») y **«Quitar formato»**. Selecciona el texto y pulsa; sin seleccionar, vale para lo que escribas a continuación. También funcionan Ctrl+B, Ctrl+I y Ctrl+U.',
        'Al **pegar** texto entra siempre como texto plano, sin el formato de la página de origen. No hay títulos, listas, tablas ni imágenes. «Quitar formato» sobre lo seleccionado lo deja normal y el aviso que sale permite «Deshacer».',
        'Un capítulo sin formato se guarda como texto plano, igual que antes. Si el formato hace el capítulo demasiado pesado (por ejemplo, un color distinto en cada palabra), Zeus lo avisa y no pierde lo escrito: usa «Quitar formato» o pasa parte a otro capítulo.',
        '**Descargar Word (.docx)** crea un documento de Word con el libro entero: portada, cada capítulo en una página nueva con su título, número de página y todo el formato (negritas, colores, tamaños y letras). Para las letras se usan las equivalentes de Word: Georgia, Arial, Trebuchet MS, Courier New y Comic Sans MS. **Descargar texto (.txt)** guarda solo el texto, sin formato. **Imprimir o PDF** abre la impresión con portada y cada capítulo en una página nueva, con su formato; en el diálogo elige «Guardar como PDF».',
        'Hay un máximo de **50 libros**, **300 capítulos por libro** y **200 000 caracteres por capítulo** (unas 33 000 palabras, más de 100 páginas). Un capítulo es una unidad de trabajo, no tienes que meter el libro en uno solo.',
        'El texto se guarda en un almacén del navegador distinto al del resto de Zeus (IndexedDB), con mucho más espacio que los 5 MB de las notas. **Sigue siendo solo de este navegador**: se puede perder igual que lo demás, así que cuenta con las copias de seguridad.',
        'Los libros **entran en las copias de seguridad** (el archivo `.json` pesa más cuanto más escribas) y **se combinan al vincular dispositivos**. Si dos dispositivos cambian el mismo capítulo, gana el cambio más reciente, entero. Un libro muy grande puede no caber en la vinculación: si Zeus te lo dice, usa «Descargar copia» y «Restaurar copia».',
        'Al **borrar un libro o un capítulo** con texto, Zeus te pide confirmar y ofrece «Deshacer» durante unos segundos. Pasado ese momento, el texto no se recupera salvo desde una copia.',
        '**Actualiza Zeus en todos tus dispositivos antes de vincularlos.** Una versión anterior no conoce los libros, y una anterior al formato mostraría las etiquetas del formato dentro del texto de los capítulos formateados.',
      ],
    },
    {
      id: 'historietas',
      title: 'Cómics, manga y otras historias dibujadas',
      text: 'En Libros también puedes crear historias con dibujos. Al crear la obra eliges el tipo, y **no se cambia después** (si te equivocas, crea otra).',
      items: [
        '**Tipos:** Cómic (páginas verticales de izquierda a derecha), Manga (se lee de derecha a izquierda), Historieta (tira corta y horizontal), Webtoon (una tira vertical larga), Cuento ilustrado (una escena grande por página) y Fotonovela (fotos con globos). Cada uno trae su tamaño de página y su distribución de viñetas.',
        'Cada capítulo tiene **páginas**. Con «+» añades una, y puedes duplicarla, vaciarla, moverla con las flechas o eliminarla. «Añadir viñetas…» suma la distribución que elijas (1 grande, 2 en columna, 4 en cuadrícula, manga dinámica, 3 en fila…) y el menú de zoom (arriba a la derecha de la barra, «Ajustar a la pantalla» o «Ampliar») agranda la página.',
        '**Imágenes de tu galería:** pulsa «Imagen» y elige una foto o dibujo de tu dispositivo (se puede elegir varias). Va a la viñeta que tengas elegida si está vacía, o a la primera viñeta vacía; si ya no hay, queda suelta sobre la página. Con la viñeta elegida, «Cambiar imagen», «Quitar imagen» y «Ver entera» o «Llenar» ajustan cómo se ve.',
        '**Imágenes copiadas:** copia una imagen (de una web, de otra app o una captura) y pulsa **Ctrl+V** (⌘ V en Mac) con el editor abierto, o el botón «Pegar imagen» si tu navegador lo permite. También puedes **arrastrar un archivo** de imagen sobre la página; si lo sueltas sobre una viñeta, va a ella.',
        '**Dibujar:** la herramienta **Lápiz** (con colores y tres grosores) dibuja sobre la página, y el **Borrador** quita el trazo que toques. **Seleccionar** mueve, cambia de tamaño y edita lo que elijas. En el teléfono o la tableta usa **Desplazar** para mover la hoja con el dedo sin dibujar sin querer.',
        '**Globos y cuadros de texto:** en «Añadir globo o texto…» elige Diálogo, Pensamiento, Grito, Susurro, Narración (un cuadro rectangular) o Texto suelto. Escribe el texto a un lado; el globo crece para que quepa. Arrastra el **rombo naranja** para apuntar la cola hacia quien habla. Hay letra más grande o pequeña, negrita, cuatro tipos de letra y colores de fondo. Doble clic sobre un globo lleva a su texto.',
        '**Ampliar la historieta:** el botón «Ampliar» del capítulo la pone a pantalla completa. En el teléfono las herramientas pasan a iconos para dejar sitio a la página, y el título se oculta hasta que reduces. Úsalo junto al menú de zoom de la página.',
        'Con el teclado: las flechas mueven lo elegido (Mayús las hace más grandes), **Supr** lo elimina, Esc lo suelta y Ctrl+Z / Ctrl+Y deshacen y rehacen (hasta 40 pasos por sesión de edición).',
        '**Descargas:** «Página en PNG» guarda la página actual como imagen. En la lista del libro, **«Descargar páginas (.cbz)»** crea un archivo con una imagen por página (lo abren los lectores de cómics), **«Descargar guion (.txt)»** guarda todos los textos página por página en orden de lectura y **«Imprimir o PDF»** imprime las páginas. «Word (.docx)» es solo para libros de texto.',
        'El **guion** ordena los globos de arriba hacia abajo y, en cada fila, de izquierda a derecha (de derecha a izquierda en manga). Es una ayuda: lo que cuenta es lo que dibujaste.',
        '**Las imágenes se reducen** al guardarlas (lado máximo de 1400 píxeles) para que quepan, y se guardan solo en este navegador (IndexedDB), igual que el texto de los libros. Si tu navegador no permite ese almacén, no podrás añadir imágenes. Límites: 100 páginas por capítulo y 80 elementos por página.',
        'Las historietas **entran en las copias de seguridad** con sus imágenes (solo las que se usan), así que el archivo `.json` pesa más. También se combinan al vincular, pero con muchas imágenes puede no caber en el código QR: usa «Descargar copia» y «Restaurar copia».',
        'Las letras de los globos usan tipos que ya trae tu dispositivo (por eso se ven un poco distintos en otro equipo). Al descargar la página en PNG se usan los de tu dispositivo.',
        '**Actualiza Zeus en todos tus dispositivos antes de vincularlos.** Una versión anterior no entiende las historietas y las mostraría como texto raro.',
      ],
    },
    {
      id: 'apariencia',
      title: 'Apariencia, Inicio y widgets',
      text: 'Zeus se adapta a ti: eliges los colores y qué ves al abrirlo.',
      items: [
        '**Color de fondo.** En Ajustes hay 8 colores (Tormenta, Rubí, Atardecer, Bosque, Océano, Amatista, Rosa y Grafito). Cada uno tiene versión clara y oscura, y se combina con el **tema** (Automático, Claro u Oscuro) que elijas aparte: puedes tener, por ejemplo, Rubí en oscuro.',
        '**Inicio a tu medida.** Con **«Personalizar»** (arriba en Inicio, o en Ajustes) eliges qué widgets ver, los mueves de sitio y decides si cada uno es normal o ancho. Hay ocho: Hoy, Vencen pronto, Atrasadas, Esta semana, Calendario, Tareas, Proyectos y Notas. «Atrasadas» solo aparece cuando hay tareas atrasadas.',
        'Los widgets son **resúmenes**: sirven para marcar una tarea, saltar a un día del calendario o abrir una nota. Para editar a fondo, entra en su sección.',
        'El color de fondo y la disposición de Inicio se guardan **solo en este dispositivo**. No van en las copias de seguridad ni se pasan al vincular: tu teléfono y tu computador pueden verse distintos. Si borras los datos del navegador se pierden, pero se vuelven a elegir en un momento.',
        '**Widgets en la pantalla de inicio del teléfono o del computador:** una página web no puede crearlos. Android no los ofrece para sitios web y en Windows solo existen con un formato especial de Microsoft Edge que Zeus no usa. Lo que sí hay son los widgets de dentro de Zeus y, con la app instalada, **accesos directos** al mantener pulsado su icono: Nueva tarea, Calendario, Tareas y Notas (en el computador, con clic derecho sobre el icono).',
      ],
    },
    {
      id: 'asistente',
      title: 'El asistente (botón de chat)',
      text: 'El botón de chat, abajo a la derecha, responde preguntas sobre lo que tienes guardado. No es una inteligencia artificial: reconoce palabras clave y calcula con los datos de este dispositivo.',
      items: [
        'Entiende preguntas sobre tus pendientes, lo más urgente, lo de hoy y mañana, lo atrasado, lo que vence pronto, tus proyectos, tus notas, tus libros, tus copias de seguridad y tus avisos. Escribe «ayuda» para ver ejemplos.',
        'Responde siempre con tus datos de ese momento. Si creas o cambias algo, la siguiente respuesta ya lo incluye, y al volver a abrir el panel te cuenta qué hay de nuevo.',
        'Puede revisar tus notas: contarlas, mostrar las fijadas, las de esta semana o las de una categoría («notas de trabajo») y buscar por título o contenido («busca factura en mis notas»).',
        'También conoce tus **libros y obras dibujadas**: «mis libros» (cuántos tienes, capítulos, palabras y páginas), «mis mangas», «mis cómics», «mi último libro» y «busca en mis libros viaje». Busca en los **títulos de obras y capítulos y en los autores**; no mira dentro del texto ni los globos. Al tocar un resultado se abre la obra o el capítulo.',
        'Y tus **tareas que se repiten**: «tareas diarias» o «qué se repite» muestra una línea por tarea, con hasta cuándo sigue.',
        'Solo consulta: no crea, edita ni borra nada. Para eso usa los botones de siempre.',
        'La insignia del botón cuenta las tareas atrasadas y las de hoy.',
        'La conversación no se guarda: si recargas la página, empieza de cero. Tus datos sí siguen ahí.',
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
        'El asistente trabaja dentro de tu dispositivo, también sin conexión: no envía a ningún sitio lo que preguntas ni el contenido de tus notas.',
        'Quien aloja la página (GitHub) puede ver que alguien la visita, como en cualquier sitio web, pero no ve lo que guardas.',
      ],
    },
    {
      id: 'consejos',
      title: 'Consejos rápidos',
      items: [
        'Pulsa **N** para crear una tarea y **Ctrl K** (⌘ K en Mac) para buscar o ir a cualquier sitio.',
        'En el Calendario arrastra una tarea a otro día para cambiar su fecha.',
        'Para algo que haces a diario, crea la tarea una vez y elige «Repetir → Todos los días». Si quieres reconocer los avisos de Zeus, elige su sonido en Ajustes.',
        'La fecha límite de un proyecto es opcional: si la pones, aparece marcada en el calendario y en «Vencen pronto».',
        'Dale a cada proyecto un color distinto (hay 20) y los reconocerás al instante en el calendario, las tareas y la barra lateral.',
        'Si dudas de algo, pregúntale al asistente (el botón de chat) o escribe «ayuda» para ver qué entiende.',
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
