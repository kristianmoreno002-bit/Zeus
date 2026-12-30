# Zeus

Zeus es una herramienta poderosa y versátil para gestionar tus proyectos y tareas de manera eficiente.

Es un sitio estático (HTML, CSS y JavaScript sin dependencias ni paso de compilación) que funciona **sin servidor y sin cuenta**: todo lo que escribes se guarda en el propio dispositivo. Se puede instalar como aplicación en el computador y en Android, funciona sin conexión, avisa de lo que está por vencer y puede vincularse con otro dispositivo para pasar los datos de uno a otro.

## Qué incluye

- **Inicio** hecho de **widgets que cada persona elige y ordena**: Hoy, Vencen pronto, Atrasadas, Esta semana, Calendario, Tareas, Proyectos y Notas.
- **Calendario** mensual y semanal. Las tareas se arrastran de un día a otro; las fechas límite de los proyectos aparecen marcadas.
- **Tareas** con filtros, prioridad, hora y estado, y **tareas que se repiten cada día** durante una semana, un mes, un año, para siempre o hasta una fecha. **Notas** con guardado automático, **categorías** personalizables (Trabajo, Casa, Estudio… o las tuyas) y colores.
- **Notas artísticas**: además de la nota de texto, **mapa conceptual**, **método Cornell**, **tarjetas de estudio** (repaso espaciado) y **dibujo** (lápiz, formas geométricas, balde de pintura, borrador, deshacer y rehacer; con **modo «Ampliar» a pantalla completa**, zoom, **pellizco** y herramienta «Mover» para dibujar con detalle desde el teléfono), todo sin servidor.
- **Libros**: una sección tipo procesador de texto para escribir textos largos por capítulos, con guardado automático, **formato** (negrita, cursiva, subrayado, color, tamaño y tipo de letra), **modo «Ampliar» a pantalla completa y zoom del texto** (también para historietas), conteo de palabras y páginas, descarga en **Word (`.docx`)** y `.txt`, e impresión o PDF con formato.
- **Cómics, manga y más** (también en Libros): historietas, cómics, manga, webtoon, cuento ilustrado y fotonovela, con **viñetas**, **imágenes** de tu galería, pegadas o arrastradas, **dibujo a mano**, **globos y cuadros de texto**, y descarga en PNG, `.cbz`, guion `.txt` y PDF.
- **Sonido propio para los avisos** de Zeus (seis sonidos, volumen y prueba) para reconocerlos al oírlos.
- **Proyectos** con tablero por estado. La **fecha límite es opcional**.
- Búsqueda rápida (`Ctrl K`), tema claro y oscuro con **8 colores de fondo**, y copias de seguridad en un archivo.
- **Aplicación instalable**, **modo sin conexión**, **avisos de vencimiento** y **vinculación entre dispositivos**.
- **Guía de uso y avisos importantes** en Ajustes, con el estado de tu última copia de seguridad.
- **Asistente** (botón abajo a la derecha): te dice qué tienes pendiente, qué es lo más urgente, lo de hoy, lo atrasado, tus proyectos, tus notas, tus copias y tus avisos.

## Publicar en GitHub Pages

1. Crea un repositorio en GitHub y sube **el contenido de esta carpeta** de modo que `index.html` quede en la raíz del repositorio.
2. En el repositorio entra a **Settings → Pages**. En *Build and deployment* elige **Deploy from a branch**, la rama `main` y la carpeta `/ (root)`.
3. Espera uno o dos minutos. El sitio queda en `https://TU-USUARIO.github.io/NOMBRE-DEL-REPOSITORIO/`.

Todas las rutas son relativas, así que funciona igual en una dirección con subcarpeta como esa o en un dominio propio. El archivo `.nojekyll` evita que GitHub procese los archivos con Jekyll; si tu subida lo omite por ser un archivo oculto, el sitio funciona igualmente.

## Instalar como aplicación

- **Computador (Chrome o Edge)**: abre el sitio y pulsa **Ajustes → Instalar la aplicación → Instalar aplicación** (o el botón *Instalar Zeus* de la barra lateral, o el icono de instalar de la barra de direcciones).
- **Android (Chrome)**: menú ⋮ → *Instalar aplicación*. Queda como una app más, con su icono y a pantalla completa.
- **iPhone y iPad (Safari)**: Compartir → *Añadir a pantalla de inicio*.
- **Safari en Mac**: menú Archivo → *Añadir al Dock*.
- Firefox de escritorio no instala aplicaciones web, pero Zeus funciona igual en la pestaña.

### Si la opción de instalar no aparece

**Ajustes → Instalar la aplicación** muestra el estado real de ese dispositivo (dirección segura, modo sin conexión, cómo se abre Zeus) y, si algo falla, la causa. Los motivos más habituales:

- Se abrió el archivo `index.html` desde el computador, o dentro de una vista previa de otra página: el navegador no permite instalar ni usar el modo sin conexión ahí. Hay que abrir la dirección publicada (`https://…github.io/…`) directamente en una pestaña de Chrome o Edge.
- Es una ventana privada o de incógnito: Chrome y Edge no permiten instalar desde ellas.
- Zeus ya está instalado en ese navegador: ya no ofrece instalarlo otra vez (la barra de direcciones muestra «Abrir en Zeus»).
- Se cerró antes el aviso de instalación varias veces: Chrome puede dejar de ofrecerlo por un tiempo; el menú del navegador sigue sirviendo.

Si más adelante quieres publicarla en Google Play, como ya es una aplicación web instalable se puede empaquetar con [PWABuilder](https://www.pwabuilder.com/) o Bubblewrap. Ese paso no está hecho aquí.

## Sin conexión

La primera vez que se abre desde `https` (o `localhost`), el navegador guarda los archivos de la aplicación. Desde entonces abre sin internet. Hay que abrir Zeus **una vez con conexión** y esperar a que en **Ajustes → Instalar la aplicación** el *Modo sin conexión* diga «Listo»; antes de eso no hay nada guardado. Cuando hay conexión, Zeus pide primero la versión más nueva y usa la guardada solo si la red falla o tarda más de 3,5 segundos.

## Avisos de vencimiento

En **Ajustes → Avisos de vencimiento** se activan y se elige con cuántos días de antelación empiezan (10 por defecto). Con los avisos activos recibes **un solo aviso al día**, no antes de las 8:00, que reúne:

- las tareas y los proyectos con fecha límite que vencen dentro de ese plazo,
- lo que se venció en los últimos 3 días,
- los eventos de hoy y de mañana.

Límites que conviene conocer, porque no hay ningún servidor que envíe notificaciones:

- Los avisos salen **cuando Zeus está abierto** (también en segundo plano): se revisa al abrirlo, al volver a la pestaña y cada 30 minutos.
- Con la aplicación **instalada en Chrome o Edge**, Zeus además se registra para la *sincronización periódica en segundo plano*, que puede mostrar el aviso con la aplicación cerrada. Es el navegador quien decide cuándo despertarla (según cuánto uses la app) y puede tardar horas. Trátalo como un refuerzo, no como una garantía.
- Firefox y Safari no admiten esa sincronización. En iPhone y iPad las notificaciones web solo existen para aplicaciones añadidas a la pantalla de inicio; este caso no se ha podido probar.
- Si el navegador bloquea las notificaciones del sitio, Zeus lo indica en Ajustes y sigue mostrando «Vencen pronto» en Inicio.

**Sin saturar.** El aviso del día es el único que Zeus muestra por vencimientos, y no hay banners ni ventanas emergentes sobre la página. En Chrome y Edge de ordenador el aviso lleva `requireInteraction`: se queda en pantalla hasta que lo cierras, para no perderlo por un descuido (Firefox, Safari e iOS lo ignoran, y Android siempre permite deslizarlo). Los últimos 20 avisos mostrados se guardan en **Ajustes → Avisos de vencimiento → Historial de avisos** (plegado, en IndexedDB, solo en ese dispositivo). No hay botón de «posponer»: sin servidor no se puede programar un aviso a una hora exacta con la aplicación cerrada (Chrome abandonó las *Notification Triggers*), así que un «posponer» prometería algo que no se puede cumplir.

## Sonido de los avisos

`js/sounds.js` (`Z.sounds`) sintetiza los sonidos con **Web Audio** (sin archivos de audio): `zeus` (Rayo de Zeus), `campana`, `gota`, `arpa`, `pulso` y `cristal`, además de `sistema` (el del dispositivo) y `silencio`. La preferencia (`{ id, volume }`, por defecto `zeus` y 0,7) vive en `localStorage` (`zeus:sound`), **solo en este dispositivo**: no va en copias ni se pasa al vincular. En Ajustes → *Sonido de los avisos* hay lista, volumen y «Probar sonido».

**Límite que no se puede saltar:** una notificación web **no admite un sonido propio**. Cuando Zeus está abierto (también en segundo plano o instalado), `reminders.js` muestra la notificación con `silent: true` y toca el sonido desde la página. Si Zeus está cerrado, el aviso lo genera el service worker y suena con el sonido del sistema; en Android se cambia en Ajustes del teléfono → Aplicaciones → Chrome → Notificaciones. `Z.sounds.play()` devuelve `true` solo si el `AudioContext` está activo (algunos navegadores exigen un toque previo); si no, el aviso conserva el sonido del sistema para no quedarse mudo.

## Tareas que se repiten

Al crear una tarea, **«Repetir → Todos los días»** y **«Termina»**: después de 1 semana, 1 mes o 1 año (`D.repeatEnd`), nunca, o un día elegido. Diseño: cada día es una **tarea real** (así se marca, edita y se combina al vincular como cualquier otra) con id determinista `o<serie>_<aaaammdd>` y el campo `repeat: { id, from, until }` (`until` es `null` si no termina).

- **Ventana móvil:** `ensureSeries()` (al cargar, al volver a la pestaña y cada 30 minutos) mantiene creados los próximos **60 días** y los **30 anteriores** (tope de 3000 días creados). Las nuevas ocurrencias se clonan de la última existente y nacen con `modifiedAt: 0`, así que al combinar siempre gana una edición real. Si ya existe la tarea o su lápida, no se vuelve a crear (por eso borrar un día no lo resucita).
- **Qué se ve:** `store.visibleTasks()` deja, por serie, **solo la de hoy** (o, si hoy no toca, la primera futura); la de mañana no se adelanta. El Calendario usa todas.
- **Marcar y que vuelva:** una diaria hecha **se queda marcada ~1,6 s** (`store.isLingering`, `LINGER_MS`) y luego **sale de las listas** (`store.isResting`: repite, está hecha y ya no está en ese margen). La ocurrencia de mañana ya existe sin marcar y aparece al cambiar el día (no hay que hacer nada: `visibleTasks` vuelve a elegir «la de hoy»). Un aviso con «Deshacer» (`repeatDoneToast`) dice cuándo vuelve. El filtro «Hechas» muestra las de hoy; el Calendario, todas.
- **Editar y borrar:** `updateSeries(id, patch, 'one' | 'following')`, `removeOccurrences(id, 'one' | 'following' | 'all')` y `restoreOccurrences(token)` para el *Deshacer*; `setSeriesEnd(id, hasta)` cambia el final.
- Una tarea de una serie **no cuenta como atrasada** y **no pertenece a un proyecto** (`projectId` queda en `null`). El aviso de vencimiento solo considera la de hoy (`r: 1` en el resumen que lee el service worker).
- Una versión anterior de Zeus vería cada día como una tarea suelta: actualiza todos los dispositivos antes de vincular.

## Vincular el teléfono y el computador

**Ajustes → Vincular dispositivos** (allí aparece el código QR). No hay servidor ni cuenta: los dos dispositivos abren un canal directo entre sí (WebRTC) y se pasan los datos por él.

1. En un dispositivo elige *Mostrar un código*. Aparece un QR y el mismo código en texto.
2. En el otro, escanea el QR (con la cámara del teléfono o con el lector de Zeus) o pega el texto en *Escribir o escanear un código*. Ese dispositivo muestra su código de respuesta.
3. Escanea o pega la respuesta en el primero.
4. Los dos muestran un **número de seis cifras**. Si coincide, pulsa *Coincide* en ambos. Hasta entonces no se comparte nada.

Se combinan los datos: lo nuevo de cada lado se añade y, si algo se editó en los dos, gana la modificación más reciente; lo que borraste en un lado se borra en el otro. Repite el proceso cuando quieras ponerlos al día. La combinación compara las horas de cada dispositivo, así que conviene que los relojes estén bien.

Cosas que conviene saber:

- Para encontrar el camino entre los dos dispositivos, el navegador consulta por defecto a servidores **STUN públicos de Google y Cloudflare**. Solo conocen tu dirección IP pública; tus datos nunca pasan por ellos. La casilla *Usar solo mi red local* desactiva esa consulta y sirve cuando ambos están en la misma red Wi-Fi.
- Funciona mejor con **los dos en la misma red Wi-Fi**. Algunas redes (Wi-Fi de invitados, de empresa, ciertos datos móviles) bloquean la conexión directa. Sin un servidor intermedio no hay forma de evitarlo. Si pasa, usa **Descargar copia** en un dispositivo y **Restaurar copia** en el otro.
- La cámara solo funciona en `https`. Si no hay cámara o no se da permiso, se puede pegar el código a mano.
- Probado entre dos instancias de Chromium (incluido el escaneo con cámara simulada). No se ha probado con Safari ni con Firefox.

## Asistente

El botón del chat (abajo a la derecha) abre un panel donde puedes escribir o elegir una pregunta: *¿Qué tengo pendiente?*, *¿Qué es lo más urgente?*, *¿Qué tengo hoy?*, *Atrasadas*, *Vence pronto*, *Proyectos*, *Mis notas*, *Mis libros*, *¿Cómo voy?*, *Copia de seguridad*, *Avisos*, o «busca» y una palabra para encontrar algo por su nombre o contenido. La insignia del botón cuenta lo atrasado y lo de hoy y se actualiza en cuanto creas o cambias algo.

**No es una inteligencia artificial ni usa internet.** Reconoce de qué preguntas por palabras clave y responde calculando sobre los datos de este dispositivo (`js/assistant-core.js`), así que funciona sin conexión y no envía nada a ningún sitio. Entiende bastante bien las preguntas sobre tareas, proyectos, notas, **libros, cómics y manga** (filtra por tipo —«mis mangas»— y busca en los títulos de obras y capítulos y en los autores, no en el texto de los capítulos ni en los globos: eso vive aparte, en IndexedDB, y se lee de forma asíncrona), **tareas que se repiten**, copias y avisos, pero no mantiene una conversación libre. Por ahora solo consulta: para crear o cambiar cosas se usan los botones de la aplicación. El orden de «lo más urgente» sale de la fecha y la prioridad (las de prioridad alta pesan dos días más; las de prioridad baja, uno menos) y los proyectos con fecha pesan un día más que una tarea.

**Siempre al día.** Cada respuesta se calcula en el momento con los datos actuales, así que lo que crees después de abrir Zeus aparece en la siguiente pregunta. Si al volver a abrir el panel hubo cambios (tareas, proyectos, notas, libros o capítulos nuevos, algo completado o editado, o un día nuevo), añade un resumen actualizado que empieza diciendo qué hay de nuevo.

**Notas.** Puede contarte cuántas notas tienes, mostrar las fijadas, las de hoy y esta semana o las de una categoría («notas fijadas», «notas de esta semana», «notas de trabajo»), y buscar por título, contenido o categoría («notas sobre portafolio», «busca factura en mis notas»), enseñando la línea donde aparece lo buscado. Solo las lee: no las resume ni las modifica.

## Notas: categorías y colores

- Cada nota puede tener una **categoría** y, además, un **color propio** (en «Automático» usa el de su categoría). El color se ve como una barra en la lista, un borde de color arriba del editor y en el widget «Notas» de Inicio.
- Vienen de serie *Trabajo, Casa, Estudio, Personal e Ideas*, con ids fijos (`cat_trabajo`…) para que dos dispositivos reconozcan la misma categoría al vincularse. Con **Categorías** (sobre la lista) o **Editar categorías** (en la nota) se crean, renombran, recolorean y eliminan; eliminar una **no borra sus notas**. Hay un máximo de 30 categorías y no se repiten nombres.
- Los chips sobre la lista filtran por categoría (y «Sin categoría» cuando hace falta). El buscador de notas también encuentra por el nombre de la categoría.
- **Paleta de 20 colores** (`Z.config.colors` en `js/config.js`) compartida por proyectos, notas y categorías. Todos tienen contraste AA con texto blanco. Es una paleta cerrada a propósito: el valor termina en estilos CSS y así se valida contra la lista (un color de una copia manipulada se descarta). Los seis primeros no deben cambiar, hay datos guardados con ellos.
- Datos: `state.categories = [{ id, name, color, modifiedAt }]` y cada nota guarda `categoryId` y `color`. El esquema pasa a **v3**; una copia antigua sin categorías se restaura con las de fábrica, y una lista vacía se respeta (si las borraste, no vuelven). Al vincular, las categorías se combinan igual que lo demás (gana la última modificación, los borrados dejan lápida de tipo `category`). Un dispositivo con la versión anterior **no conoce las categorías**: actualiza todos antes de vincularlos.

## Notas artísticas

Una nota es de **texto** (la de siempre) o de un tipo artístico. El tipo se elige al crearla (botón *Nota artística*, o `Ctrl K`) y no se cambia después. Cada tipo es un editor en `js/editors/` que se registra en `Z.noteEditors`; `js/note-types.js` define los tipos, sus límites y la validación.

| Tipo | Qué es | Datos (`note.data`) | Límites |
|---|---|---|---|
| `mapa` | Mapa conceptual: ideas arrastrables unidas por líneas (SVG, táctil y teclado) | `{ nodes:[{id,text,x,y,color}], links:[{from,to}] }` | 60 ideas, 120 conexiones, 80 caracteres por idea, lienzo de 1200×800 |
| `cornell` | Apuntes, palabras clave y resumen | `{ cues, notes, summary }` | 6000 caracteres por zona |
| `tarjetas` | Tarjetas de estudio con cajas de Leitner | `{ cards:[{id,front,back,box,due}] }` | 200 tarjetas, 300 caracteres por cara, 5 cajas (repaso a 1, 3, 7, 14 y 30 días) |
| `dibujo` | Dibujo con lápiz, formas, balde y borrador | `{ strokes:[{c,w,p:[x,y,…],z?,f?}], fills?:[{c,r:[[x,y,…],…]}] }` | 600 trazos, 100 zonas pintadas, 20 000 puntos en total (trazos y zonas), lienzo de 1000×700 |

- **`body` siempre se deriva de `data`** (`Z.noteTypes.toText`, máximo 20 000 caracteres): así la búsqueda, los extractos de la lista, el widget, el asistente y las versiones antiguas de Zeus siguen viendo un texto. Para `texto`, la nota no tiene `data`. Un dibujo no tiene texto (`body` vacío) y se muestra como «Dibujo».
- **Dibujo.** Un trazo con `z:1` es una **forma cerrada** (al menos 3 puntos) y puede llevar `f` (color de relleno de la paleta, o `'ink'` para rellenar con el color del trazo). `fills` son las **zonas del balde**: polígonos con regla par-impar (`r` = lista de anillos), que se pintan **debajo** de los trazos. Las formas (`Z.noteTypes.shapes`: línea, flecha, rectángulo, cuadrado, elipse, círculo, triángulo, rombo, pentágono, hexágono y estrella) se calculan al soltar el dedo a partir de los dos puntos del arrastre y se guardan como trazos normales. El balde (`js/editors/fill.js`, `Z.drawFill`, lógica pura) dibuja el lienzo a 1000×700 fuera de pantalla, hace un **relleno por inundación** de 4 vecinos (tolerancia 56 para suavizar los bordes), le suma 1 px para que el color llegue bajo la línea, recorre el contorno (`trace`), lo simplifica (`simplify`, Douglas-Peucker) y guarda los anillos. **Si el dibujo tiene un hueco, la inundación se derrama**: es lo esperado y se arregla con *Deshacer*. Deshacer y rehacer son pilas de instantáneas JSON por nota (`Ctrl+Z`, `Ctrl+Y` y `Ctrl+Mayús+Z`); una acción nueva vacía la pila de rehacer. Una versión anterior ignora `z`, `f` y `fills` y dibuja solo las líneas.
- **Validación**: `Z.noteTypes.normalize(type, data)` se ejecuta al cargar, restaurar una copia y combinar con otro dispositivo; descarta lo que no encaja (ids repetidos, conexiones a ideas que no existen, fechas imposibles, colores fuera de la paleta, coordenadas fuera del lienzo) y recorta a los límites. Un tipo desconocido se convierte en `texto`.
- **Combinar dispositivos**: la nota se trata como una pieza (gana la modificada más recientemente, entera). Una versión anterior de Zeus no conoce `type` ni `data`: muestra el texto derivado y, si la edita, pierde el contenido artístico. Por eso la guía pide actualizar todos los dispositivos antes de vincular.
- **Táctil**: en el mapa, `touch-action` no sirve en elementos internos de un SVG, así que el arrastre de una idea bloquea el desplazamiento en su `touchstart`; el resto del lienzo sí se desplaza. El lienzo de dibujo es el `<svg>` raíz y usa `touch-action: none`.
- **Ampliar, zoom y Mover.** `js/expand.js` (`Z.expand.attach(nodo, alCambiar)`) devuelve el botón «Ampliar/Reducir»: no mueve el editor de sitio, solo le pone la clase `is-expanded` (`position: fixed; inset: 0; z-index: 55`) y `has-expanded` al `<body>` (oculta el asistente y bloquea el desplazamiento de `main`). Sale con Esc (salvo que haya un diálogo abierto) o al cambiar de ruta, y **sobrevive a un repintado de la vista** si la ruta es la misma. Con el teclado del teléfono abierto, `visualViewport` reduce el editor al área visible. En el dibujo el zoom es el ancho CSS del `<svg>` (40–600 %), así que `getScreenCTM()` sigue convirtiendo bien los toques; el pellizco usa los `pointer events` táctiles y cancela el trazo que se estaba haciendo; «Mover» y los dos dedos desplazan el contenedor.
- **Espacio**: los datos viven en el mismo `localStorage` (≈5 MB para todo Zeus). Un dibujo lleno ocupa unos 150 KB (más si tiene muchas zonas pintadas; el límite de 20 000 puntos cuenta también sus contornos). Si no cabe, el almacén avisa («No se pudo guardar…»).
- Las tarjetas guardan el estado del repaso (`box`, `due`) dentro de la nota; `Z.noteTypes.cards` es lógica pura (`due`, `answer`) que se prueba sin pantalla.

## Libros

Sección para escribir textos largos (una novela, un trabajo, un diario) en capítulos, con una hoja de aspecto de papel. Rutas: `/libros` (lista), `/libros/:id` (índice de capítulos) y `/libros/:id/:capítulo` (editor). En el móvil se ve una cosa a la vez (índice o editor); en el escritorio, las dos lado a lado.

**Ampliar y zoom del texto.** El capítulo tiene un botón «Ampliar» (`Z.expand`, ver *Notas artísticas*) que lo pone a pantalla completa: la barra de formato queda arriba y solo se desplaza la hoja. «−  100 %  +» cambia `--rt-zoom` de la hoja (80–200 %): es solo la escala en pantalla, no entra en el texto guardado, ni en `.docx`, ni en la impresión. El valor se recuerda en `localStorage` (`zeus:text-zoom`) de ese navegador y no se sincroniza. En las historietas se amplía el editor entero (herramientas como iconos en pantallas pequeñas).

**Dónde viven los datos (diseño híbrido).** Una sola clave de `localStorage` no aguanta un libro (≈5 MB para todo Zeus), así que se reparte:

- **Fichas** en el almacén de siempre (`zeus:data:v1`, esquema **v4**): `books = [{ id, title, author, color, kind, createdAt, modifiedAt }]` (`kind`: `libro`, `comic`, `manga`, `historieta`, `webtoon`, `cuento` o `fotonovela`; se elige al crear y no cambia; uno desconocido pasa a `libro`) y `chapters = [{ id, bookId, title, order, words, pages, textAt, createdAt, modifiedAt }]` (`pages` solo cuenta en las historietas). Son pequeñas, y se combinan al vincular y se borran con lápida (`book`, `chapter`) como todo lo demás.
- **Texto** de cada capítulo en **IndexedDB** (`zeus-books`, almacén `chapters`, registros `{ id, text }`), en `js/books-db.js` (`Z.booksDb`). Si IndexedDB no está disponible (algunos modos privados), cae a `localStorage` (`zeus:ch:<id>`) y se nota el límite de espacio.
- `textAt` es la fecha del último cambio **del texto** (distinta de `modifiedAt`, que es la de la ficha: título u orden). Al combinar con otro dispositivo, el texto remoto solo pisa al local si su `textAt` es más reciente.

**Límites** (`Z.booksDb.limits`): 50 libros, 300 capítulos por libro, 200 000 caracteres **de texto** por capítulo (sin contar el formato), 700 000 caracteres como máximo de lo guardado cuando hay formato (`markup`) y 300 palabras por página (solo para estimar páginas). No hay imágenes, listas ni títulos: solo texto con formato en línea.

**Texto con formato.** Un capítulo se guarda como una cadena y hay dos formas, que la lectura distingue:

- **Texto plano** (la de siempre). Se sigue usando mientras el capítulo no tenga formato, así una versión anterior lo lee igual.
- **Con formato**: empieza por la marca `<!--zr1-->` y sigue una lista de `<p>` con solo `<b>`, `<i>`, `<u>`, `<br>` y `<span>` (color `#rrggbb`, tamaño en `pt` y una clase `f-…` de la lista de letras). Una versión anterior a esta mostraría esas etiquetas como texto: por eso la guía pide actualizar todos los dispositivos antes de vincularlos.

`js/rich-text.js` (`Z.richText`, lógica pura) es el único que convierte. Todo pasa por un **modelo propio** `{ p: [{ r: [{ t, b, i, u, c, s, f }] }] }` (párrafos y tramos con formato): la hoja se lee con `fromEditor` (estilos calculados del navegador), una cadena guardada con `parse` (`DOMParser`, que es inerte: no ejecuta nada ni carga nada) y lo que se guarda sale de `serialize`. Así, un texto que llega de fuera (copia, otro dispositivo, `getChapterText`) **no puede traer etiquetas, estilos ni direcciones**: solo esos siete campos, validados (color hexadecimal, tamaño entre 6 y 96 pt en pasos de 0,5, letra de la lista). `clean()` aplica esto y recorta a los límites; sin ningún formato, `serialize` devuelve texto plano. Cinco letras (`Z.richText.FONTS`): Clásica (Georgia), Moderna, Titular, Máquina de escribir y Manuscrita; cada una tiene su pila CSS (las del sitio llevan las tipografías propias) y su nombre de fuente en Word. El tamaño normal es 12 pt y en pantalla se multiplica por `--rt-zoom` para que se lea cómodo (al imprimir vale 1).

**El editor** (`js/editors/rich-editor.js`, `Z.richEditor.create`) es un `div` con `contenteditable` y una barra (`role="toolbar"`) que no le quita el foco a la hoja. Negrita, cursiva, subrayado, color y letra usan `document.execCommand` (así funcionan Ctrl+Z y el teclado del móvil); el tamaño usa el truco de `fontSize 7` y se cambia después a puntos exactos. **«Quitar formato» se hace sobre el modelo**, no con `removeFormat`: ese comando del navegador se cuelga con muchos tramos. Se pega siempre texto plano, el soltar contenido de otras páginas está bloqueado y el máximo de caracteres se vigila en `beforeinput`. Contar palabras y convertir la hoja al formato de guardado se hace un momento después de dejar de escribir (no en cada tecla). Si lo guardado pasa de `markup`, el estado dice «Demasiado formato para guardar» y no se escribe nada a medias.

**Descargas.** `js/docx.js` (`Z.docx.build`) crea el **`.docx` sin librerías**: un ZIP mínimo sin comprimir (método *store*, con CRC32) con `[Content_Types].xml`, `_rels/.rels`, `word/document.xml`, `styles.xml`, un pie con el número de página y las propiedades del documento. Cada tramo lleva su negrita, cursiva, subrayado, color, tamaño (en medios puntos) y letra; la portada usa el estilo *Título*, cada capítulo empieza en página nueva con *Título 1*. Se comprobó abriéndolo con `python-docx` y con LibreOffice (conversión a PDF). El `.txt` solo trae el texto. Imprimir o PDF dibuja el libro con el mismo formato.

**Guardado.** El editor guarda 700 ms después de dejar de teclear y al cambiar de capítulo (`hashchange`), cerrar o cambiar de pestaña (`pagehide`, `visibilitychange`) y antes de una copia o de vincular (`store.onFlush`). Los guardados de un mismo capítulo van en cola, uno tras otro, y no repintan la pantalla.

**Red de seguridad al salir.** Chrome descarta las escrituras a IndexedDB que empiezan en `pagehide` cuando se navega en la misma pestaña. Por eso, si hay texto sin guardar, se anota **de forma síncrona** un borrador en `localStorage` (`zeus:draft:<id>` = `{ t, text }`). Al abrir un capítulo, al arrancar y antes de una copia, se recupera si `draft.t > textAt` y se retira cuando un guardado posterior lo cubre. Es una mitigación, no una garantía: si el navegador se cierra de golpe mientras escribes, pueden perderse los últimos segundos.

**Copias y vinculación.** Una copia (`exportFull`) y lo que se envía al vincular (`snapshotFull`) añaden `chapterTexts: { id: texto }` a los datos; restaurar (`importJSON`) escribe primero los textos en IndexedDB (en una sola transacción) y solo después aplica las fichas, así que si no caben no se cambia nada. Combinar (`mergeRemoteFull`) hace lo mismo con el texto más reciente de cada capítulo. El envío por el canal directo tiene un tope de unos 19 MB (`MAX_CHUNKS`): si el libro es mayor, Zeus lo dice y propone *Descargar copia* / *Restaurar copia*. Un dispositivo con una versión anterior **no conoce los libros** y los perdería al combinar: actualiza todos antes de vincular.

**Borrar.** Quitar un libro o un capítulo borra la ficha y deja lápida, pero **conserva el texto** en IndexedDB para que *Deshacer* funcione. `purgeTexts()` elimina después (al arrancar y tras combinar) solo los textos de capítulos con lápida que ya no existen; nunca borra «lo que no esté en el estado», para que un estado dañado no se lleve los textos.

**Salidas.** *Descargar Word (.docx)*, *Descargar texto (.txt)* (título, autor y «Capítulo N. título», sin formato) e *Imprimir o PDF*, que construye `#print-book` (portada y un capítulo por página, con el formato de cada capítulo) y llama a `window.print()`; con `@media print` solo se ve ese bloque. Las letras que no estén instaladas en el equipo (por ejemplo la manuscrita en Linux) se sustituyen por otra al abrir o imprimir.

## Cómics, manga e historias dibujadas

Las obras que no son de texto (`kind` ≠ `libro`) usan el mismo árbol de rutas de Libros, pero el capítulo es una lista de **páginas** y se edita con `js/editors/comic-editor.js` (`Z.comicEditor`) en vez de la hoja de texto. Siguen la misma ruta de guardado, copia y combinación que los capítulos escritos.

**Formato.** El capítulo se guarda como cadena en el mismo almacén de texto: la marca `<!--zc1-->` y a continuación JSON `{ pages: [{ id, els, ink }] }`. `js/comic.js` (`Z.comic`, lógica pura sin DOM) valida todo lo que llega de fuera (`parse`, `clean`): ids de 1 a 24 caracteres, duplicados descartados, colores hexadecimales, tamaños dentro de rango. Elementos (`els`): viñeta (`p`: posición, tamaño, imagen, ajuste, color y borde), imagen suelta (`i`) y globo (`b`: `habla`, `pensar`, `grito`, `susurro`, `caja` o `texto`, con texto de hasta 400 caracteres, cola, tamaño de letra, tipo de letra, negrita y color). `ink` son los trazos a mano (tres grosores). `js/rich-text.js` delega en `Z.comic` cuando la cadena lleva la marca, así que el guardado, los borradores y las copias no cambian.

**Límites:** 100 páginas por capítulo, 80 elementos y 400 trazos por página, 12 000 puntos de dibujo, unos 700 000 caracteres por capítulo guardado. Una cadena enorme o con JSON roto se trata como un capítulo vacío.

**Tipos y tamaños de página:** cómic 800×1200, manga 800×1130 (se lee de derecha a izquierda), historieta 1200×420, webtoon 800×2400, cuento ilustrado 1200×800 y fotonovela 800×800. Doce distribuciones de viñetas (`Z.comic.LAYOUTS`), cada tipo con la suya por defecto.

**Imágenes.** No van dentro del capítulo: cada una se reduce (lado máximo de 1400 px; JPEG, o PNG si tiene transparencia) y se guarda aparte en el almacén `images` de la base `zeus-books` (que por eso sube a la **versión 2**; los capítulos de la versión 1 se conservan). El capítulo solo nombra la imagen. Entran por el selector de archivos (la galería), por **pegado** (`paste`, o el botón «Pegar imagen» con `navigator.clipboard.read`) o **arrastrando** un archivo. Una copia (`exportFull`) lleva `images: { id: dataURL }` solo con las imágenes que usan las historietas; al restaurar o combinar se validan (id, `data:image/jpeg|png;base64`, tamaño máximo y que las use algún capítulo recibido). `purgeImages()` borra, al arrancar, las que ya no usa ningún capítulo y tienen más de un día (y no hace nada si algún capítulo con páginas aún no se puede leer). Sin IndexedDB no se pueden añadir imágenes.

**Dibujo en pantalla.** `js/comic-render.js` (`Z.comicRender`) convierte una página en SVG y lo comparten el editor, la impresión y las descargas (PNG con un `canvas`, `.cbz` con `Z.docx.zip`, guion con `Z.comic.script` y PDF con la impresión del navegador). El editor usa eventos de puntero (ratón, lápiz y dedo), deshacer y rehacer con instantáneas de todo el documento (hasta 40) y la herramienta *Desplazar* para mover la hoja en pantallas táctiles.

## Apariencia, Inicio y widgets

- **Color de fondo.** Ocho paletas (Tormenta —la de siempre—, Rubí, Atardecer, Bosque, Océano, Amatista, Rosa y Grafito), cada una con versión clara y oscura. El **modo** (automático, claro, oscuro) y la **paleta** son independientes; se eligen en Ajustes. `js/boot-theme.js` los aplica en el `<head>` antes de pintar (atributos `data-theme` y `data-palette` de `<html>`) y guarda `zeus:theme` y `zeus:palette`.
- `css/themes.css` está **generado** por `tools/make-themes.js` (no se carga en el sitio; solo es una herramienta): a partir de un tono por paleta calcula los dos juegos de colores y **comprueba el contraste** (texto normal ≥ 4,5:1; la herramienta falla si algún par no lo cumple). Para cambiar o añadir una paleta, edita `PALETTES` en la herramienta, ejecuta `node tools/make-themes.js` y añade el `id` y el nombre a la lista de `js/boot-theme.js`. Los colores de proyectos, notas y categorías no cambian con la paleta.
- **Inicio personalizable.** `Z.config.homeWidgets` (en `js/config.js`) es el catálogo de widgets; `js/widgets.js` los dibuja y `js/home-dialog.js` es el diálogo «Personalizar Inicio» (mostrar/ocultar, mover, normal/ancho, restablecer). La disposición se guarda en `zeus:ui:v1` (`js/prefs.js`), que ignora ids desconocidos y añade al final los widgets nuevos de versiones futuras. Las columnas dependen del ancho que queda junto al menú (consultas de contenedor), no de la pantalla.
- **Preferencias por dispositivo.** La paleta y la disposición de Inicio **no** van en las copias de seguridad ni se comparten al vincular: cada pantalla puede tener la suya.
- **Widgets en la pantalla de inicio del móvil o del PC: no es posible desde una web.** Android no tiene una API de widgets para sitios web o PWA. En Windows 11, Edge permite widgets para PWA, pero solo en el panel de Widgets de Windows, con plantillas *Adaptive Cards* (no HTML), un miembro `widgets` en el manifiesto y un service worker que responda a eventos de instalación y clic; no es lo que se pidió (pantalla de inicio) y funciona solo en Edge ([documentación de Microsoft](https://learn.microsoft.com/en-gb/microsoft-edge/progressive-web-apps-chromium/how-to/widgets)). Por eso Zeus ofrece los widgets dentro de la aplicación y, con la app instalada, accesos directos al mantener pulsado el icono (`shortcuts` del manifiesto: Nueva tarea, Calendario, Tareas y Notas). Un widget real de pantalla de inicio exigiría una app nativa.

## Tus datos

Se guardan en `localStorage` del navegador (clave `zeus:data:v1`); el texto de los libros y las imágenes de las historietas van en IndexedDB (ver *Libros* y *Cómics, manga e historias dibujadas*), y los avisos usan además una pequeña base IndexedDB para que el service worker pueda leerlos. Nada sale del dispositivo salvo cuando tú vinculas otro dispositivo o descargas una copia.

- Borrar los datos del sitio desde el navegador borra Zeus. Descarga copias de vez en cuando.
- **Copias de seguridad**: Ajustes → Tus datos → *Descargar copia*. Zeus recuerda cuándo fue la última (en una clave aparte, `zeus:backup:v1`, que no se comparte al vincular). Restaurar una copia **reemplaza** todo lo que hay.
- **Único aviso: al salir.** Inicio no muestra ningún banner. Al intentar cerrar o recargar, Zeus pide confirmación (`beforeunload`) **solo si** hay cambios sin copiar **y** la última copia tiene 7 o más días (o nunca hubo copia y los datos tienen 3 o más días). Límites del navegador: el texto es genérico y no se puede cambiar ni añadirle un botón; solo sale si la página recibió antes un clic o una pulsación; y en teléfonos casi nunca funciona. Por eso, si eliges *Quedarte*, medio segundo después Zeus muestra un aviso pequeño con *Descargar copia*. En un teléfono con Zeus instalado y los avisos activados, al dejar la aplicación puede salir una notificación **silenciosa** (`tag: zeus-backup`, como mucho una cada 3 días) que abre Ajustes en «Tus datos» (ruta `#/copia`). Los umbrales son constantes al principio de `js/backup.js` (`EXIT_DAYS`, `FIRST_NUDGE_DAYS`, `PHONE_GAP_DAYS`). El estado de la última copia sigue visible en Ajustes y en el asistente.
- **Guía de uso**: en Ajustes, con lo esencial siempre a la vista y una guía completa (qué puede borrar los datos, copias de seguridad, el aviso al salir, uso en varios dispositivos, avisos, avisos y su sonido, tareas que se repiten, categorías y colores, notas artísticas, libros, cómics y manga, apariencia e Inicio, asistente, privacidad).
- En Ajustes puedes pedir al navegador que no limpie los datos si falta espacio (*Pedir protección*); instalar la aplicación suele conseguirlo.
- Cada navegador y cada perfil tienen sus propios datos: lo guardado en Chrome no aparece en Firefox salvo que lo vincules o restaures una copia.

## Estructura

```
index.html                 estructura de la página y el sprite de iconos
favicon.ico                icono de la pestaña (el SVG y los PNG están en assets/)
manifest.webmanifest       datos de la aplicación instalable
sw.js                      service worker: modo sin conexión y avisos en segundo plano
css/
  fonts.css                tipografías propias (@font-face)
  tokens.css               colores, tipografía, espacios, radios
  themes.css               paletas de fondo (generado por tools/make-themes.js)
  base.css, layout.css     reinicio y estructura general
  components.css           botones, formularios, diálogos, vinculación
  views.css                cada vista
js/
  config.js, dates.js      constantes y utilidades de fechas
  expand.js                modo «Ampliar»: pone un editor a pantalla completa (dibujo, capítulos, historietas)
  note-types.js            tipos de nota (mapa, Cornell, tarjetas, dibujo): límites, validación y texto
  books-db.js              texto de los libros e imágenes de las historietas en IndexedDB (con respaldo en localStorage) y borradores
  comic.js                 modelo de historietas: tipos, distribuciones, validación y guion (lógica pura)
  comic-render.js          dibujo SVG de una página de historieta (editor, impresión y descargas)
  sounds.js                sonidos de los avisos (Web Audio) y su preferencia
  rich-text.js             texto con formato de los capítulos: modelo, lectura segura y guardado (lógica pura)
  docx.js                  el libro como documento de Word (ZIP y XML hechos a mano)
  ui.js                    h() para construir el DOM, diálogos y avisos
  store.js                 datos, guardado, copias y combinación entre dispositivos
  reminders-core.js        qué avisar (lo comparten la página y el service worker)
  reminders.js             permisos, ajustes y revisiones desde la página
  pwa.js                   instalación y registro del service worker
  backup.js                copia de seguridad, fecha de la última y aviso al salir
  guide.js                 guía de uso y avisos importantes
  assistant-core.js        cerebro del asistente (reglas sobre los datos, sin DOM)
  assistant.js             botón flotante y panel de chat
  components.js            piezas de interfaz reutilizables
  prefs.js                 preferencias de este dispositivo (disposición de Inicio)
  widgets.js               los widgets de Inicio
  home-dialog.js           diálogo «Personalizar Inicio»
  task-dialog.js, project-dialog.js, category-dialog.js, book-dialog.js, settings.js, palette.js
  qr.js                    dibujar y leer códigos QR
  sync.js, sync-panel.js   vinculación entre dispositivos
  router.js, main.js       rutas por hash y arranque
  editors/                 un editor por tipo de nota artística (map, cornell, cards, draw, fill) y el de texto con formato de los libros (rich-editor) y el de páginas de historieta (comic-editor)
  views/                   inicio, calendario, tareas, proyectos, notas, libros
  vendor/                  qrcode-generator y jsQR (licencias en LICENSES.md)
assets/                    iconos de la aplicación y tipografías (licencia OFL)
tools/                     herramientas para quien edita el código (no se cargan en el sitio)
```

## Si cambias el código

El service worker guarda los archivos listados en `PRECACHE` (en `sw.js`). Si **añades o quitas archivos**, actualiza esa lista; si **cambias archivos**, sube el número de `CACHE` (`zeus-v12` → `zeus-v13`) para que los dispositivos descarguen la versión nueva. Como Zeus pide primero la red, olvidarse de subir el número no deja a nadie con una versión vieja mientras haya conexión, pero sí sin los archivos nuevos al usarlo sin conexión.

Para probarlo en local necesitas un servidor, porque los service workers no funcionan desde `file://`:

```
python3 -m http.server 8000
```

y abre `http://localhost:8000`. Abrir `index.html` directamente también sirve para usar la aplicación, pero sin instalación, sin modo sin conexión y sin las tipografías propias.

## Licencias

- Zeus: el código de este proyecto es tuyo; úsalo como quieras.
- Tipografías Bricolage Grotesque y Hanken Grotesk: SIL Open Font License (`assets/fonts/LICENSE-OFL.txt`).
- qrcode-generator (MIT) y jsQR (Apache-2.0): ver `js/vendor/LICENSES.md`.
