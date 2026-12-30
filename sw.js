/* ==========================================================================
   Zeus · service worker
   1. Sin conexión: guarda los archivos de la app. Pide primero a la red (así siempre
      ves la versión más nueva) y si no hay red o tarda, usa lo guardado.
   2. Recordatorios: con la sincronización periódica de Chrome/Edge (app instalada)
      revisa los vencimientos aunque Zeus esté cerrado. El navegador decide cuándo.
   ========================================================================== */
// Si estos dos archivos faltaran en el servidor, el modo sin conexión debe seguir funcionando
// (solo se perderían los avisos en segundo plano).
let remindersAvailable = true;
try {
  importScripts('js/dates.js', 'js/reminders-core.js');
} catch (err) {
  remindersAvailable = false;
}

// Si cambias la lista de archivos de abajo, sube este número para que los dispositivos la actualicen.
const CACHE = 'zeus-v12';

const PRECACHE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'favicon.ico',
  'assets/favicon-16.png',
  'assets/favicon-32.png',
  'css/fonts.css',
  'css/tokens.css',
  'css/themes.css',
  'css/base.css',
  'css/layout.css',
  'css/components.css',
  'css/views.css',
  'assets/fonts/bricolage-grotesque-latin.woff2',
  'assets/fonts/hanken-grotesk-latin.woff2',
  'assets/favicon.svg',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/icon-maskable-512.png',
  'assets/apple-touch-icon.png',
  'assets/badge-96.png',
  'js/boot-theme.js',
  'js/config.js',
  'js/dates.js',
  'js/ui.js',
  'js/expand.js',
  'js/note-types.js',
  'js/books-db.js',
  'js/rich-text.js',
  'js/docx.js',
  'js/store.js',
  'js/prefs.js',
  'js/backup.js',
  'js/sounds.js',
  'js/reminders-core.js',
  'js/reminders.js',
  'js/pwa.js',
  'js/components.js',
  'js/widgets.js',
  'js/editors/cornell.js',
  'js/editors/cards.js',
  'js/editors/map.js',
  'js/editors/fill.js',
  'js/editors/draw.js',
  'js/editors/rich-editor.js',
  'js/editors/comic-editor.js',
  'js/comic.js',
  'js/comic-render.js',
  'js/task-dialog.js',
  'js/project-dialog.js',
  'js/category-dialog.js',
  'js/book-dialog.js',
  'js/home-dialog.js',
  'js/guide.js',
  'js/settings.js',
  'js/palette.js',
  'js/qr.js',
  'js/sync.js',
  'js/sync-panel.js',
  'js/assistant-core.js',
  'js/assistant.js',
  'js/views/dashboard.js',
  'js/views/calendar.js',
  'js/views/tasks.js',
  'js/views/projects.js',
  'js/views/notes.js',
  'js/views/books.js',
  'js/router.js',
  'js/main.js',
  'js/vendor/qrcode.js',
  'js/vendor/jsQR.js',
];

const NETWORK_TIMEOUT = 3500;

/* ---------- Sin conexión ---------- */

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // Un archivo que falle no debe impedir instalar el resto
      await Promise.all(PRECACHE.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => null)));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('zeus-') && key !== CACHE) await caches.delete(key);
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(networkFirst(request));
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  const saved =
    (await cache.match(request, { ignoreSearch: true })) ||
    (request.mode === 'navigate' ? await cache.match('index.html') : undefined);

  const network = fetch(request).then((response) => {
    if (response && response.ok) cache.put(request, response.clone());
    else if (saved) return saved;
    return response;
  });

  if (!saved) return network;
  // Con algo guardado, la red solo tiene NETWORK_TIMEOUT ms para responder
  const timeout = new Promise((resolve) => setTimeout(() => resolve(saved), NETWORK_TIMEOUT));
  return Promise.race([network, timeout]).catch(() => saved);
}

/* ---------- Recordatorios ---------- */

function showDigest(message) {
  return self.registration.showNotification(message.title, {
    body: message.body,
    tag: 'zeus-digest',
    // Se queda en pantalla hasta que lo cierres, para no perderlo por un descuido (Chrome y Edge en ordenador)
    requireInteraction: true,
    icon: 'assets/icon-192.png',
    badge: 'assets/badge-96.png',
    lang: 'es',
    data: { url: './#/inicio' },
  });
}

const runReminders = (force) =>
  remindersAvailable && self.Zeus && self.Zeus.remindersCore
    ? self.Zeus.remindersCore.run({ permission: self.Notification ? self.Notification.permission : 'denied', show: showDigest, force: !!force })
    : Promise.resolve({ status: 'unavailable' });

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'zeus-reminders') event.waitUntil(runReminders(false));
});

// La página puede pedir una revisión inmediata (y las pruebas la usan)
self.addEventListener('message', (event) => {
  if (!event.data || event.data.type !== 'check-reminders') return;
  event.waitUntil(
    runReminders(event.data.force).then((result) => {
      if (event.source) event.source.postMessage({ type: 'reminders-result', result });
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || './#/inicio', self.registration.scope).href;
  event.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of open) {
        if (client.url.startsWith(self.registration.scope)) {
          await client.focus();
          if ('navigate' in client) await client.navigate(target).catch(() => null);
          return;
        }
      }
      await self.clients.openWindow(target);
    })()
  );
});
