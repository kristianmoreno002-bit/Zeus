/* ==========================================================================
   Zeus · aplicación instalable y modo sin conexión
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  let installEvent = null;

  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const notify = () => document.dispatchEvent(new CustomEvent('zeus:pwa'));

  // Chrome y Edge avisan cuando la app se puede instalar; se guarda el aviso para usarlo desde un botón
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installEvent = event;
    notify();
  });

  window.addEventListener('appinstalled', () => {
    installEvent = null;
    Z.ui.toast('Zeus quedó instalado en este dispositivo');
    notify();
  });

  async function install() {
    if (!installEvent) return 'unavailable';
    const prompt = installEvent;
    installEvent = null;
    try {
      prompt.prompt();
      const choice = await prompt.userChoice;
      notify();
      return choice.outcome;
    } catch (err) {
      notify();
      return 'unavailable';
    }
  }

  /* ---------- Modo sin conexión (service worker) ---------- */

  // state: idle | unsupported | blocked | registering | ready | error
  let offline = { state: 'idle', error: '' };

  function setOffline(state, error) {
    offline = { state, error: error || '' };
    notify();
  }

  /** Cierto cuando la copia de la app ya está guardada en este dispositivo. */
  async function hasOfflineCopy() {
    try {
      return !!(await caches.match(new URL('index.html', location.href).href)) && !!(await caches.match(new URL('js/main.js', location.href).href));
    } catch (err) {
      return false;
    }
  }

  /** Registra el service worker (necesita https o localhost; desde un archivo local no aplica). */
  function register() {
    if (!('serviceWorker' in navigator)) {
      setOffline('unsupported');
      return Promise.resolve(null);
    }
    if (!/^https?:$/.test(location.protocol) || !window.isSecureContext) {
      setOffline('blocked');
      return Promise.resolve(null);
    }
    setOffline('registering');
    return navigator.serviceWorker
      .register('sw.js', { scope: './', updateViaCache: 'none' })
      .then(async (registration) => {
        await navigator.serviceWorker.ready;
        setOffline((await hasOfflineCopy()) ? 'ready' : 'registering');
        return registration;
      })
      .catch((err) => {
        console.warn('No se pudo activar el modo sin conexión:', err);
        setOffline('error', (err && err.message) || String(err));
        return null;
      });
  }

  const offlineState = () => offline;

  /** Pide al navegador que no borre los datos de Zeus si falta espacio. */
  async function protectData() {
    if (!navigator.storage || !navigator.storage.persist) return false;
    return (await navigator.storage.persisted()) || navigator.storage.persist();
  }

  const isProtected = () => (navigator.storage && navigator.storage.persisted ? navigator.storage.persisted() : Promise.resolve(false));

  /** Dónde se está abriendo Zeus: de esto depende si el navegador deja instalar. */
  function context() {
    const ua = navigator.userAgent;
    let framed = false;
    try {
      framed = window.top !== window.self;
    } catch (err) {
      framed = true;
    }
    const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    return {
      framed,
      file: location.protocol === 'file:',
      secure: /^https?:$/.test(location.protocol) && window.isSecureContext,
      ios,
      android: /Android/.test(ua),
      firefox: /Firefox|FxiOS/.test(ua),
      edge: /Edg\//.test(ua),
      safariMac: !ios && /Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox/.test(ua),
    };
  }

  /** Qué hacer cuando el navegador no ofrece el botón de instalar. Devuelve el motivo más probable. */
  function installHint() {
    const c = context();
    if (c.framed) {
      return 'Estás viendo Zeus dentro de otra página (una vista previa). Ahí el navegador no deja instalar ni guardar la app para usarla sin conexión. Abre la dirección de Zeus directamente en una pestaña de Chrome o Edge.';
    }
    if (c.file) {
      return 'Zeus está abierto como un archivo del computador. Para instalarlo y usarlo sin conexión súbelo a GitHub Pages y abre esa dirección (https) en Chrome o Edge.';
    }
    if (!c.secure) {
      return 'Esta dirección no usa https, por eso el navegador no deja instalar ni usar el modo sin conexión. Abre la versión https.';
    }
    if (c.ios) return 'En iPhone o iPad: abre Zeus en Safari, toca Compartir y elige «Añadir a pantalla de inicio».';
    if (c.firefox && !c.android) return 'Firefox de escritorio no instala aplicaciones web. Abre Zeus en Chrome o Edge para instalarlo.';
    if (c.safariMac) return 'En Safari para Mac: menú Archivo → «Añadir al Dock». También puedes abrir Zeus en Chrome o Edge.';
    if (c.android) return 'En Chrome: abre el menú ⋮ y elige «Instalar aplicación» (o «Añadir a pantalla de inicio»).';
    if (c.edge) return 'En Edge: abre el menú ··· → Aplicaciones → «Instalar este sitio como aplicación».';
    return 'En Chrome: busca el icono de instalar al final de la barra de direcciones, o abre el menú ⋮ → «Transmitir, guardar y compartir» → «Instalar Zeus».';
  }

  /** Causas habituales cuando la opción de instalar no aparece. */
  function installTroubleshooting() {
    return [
      'Usa una ventana normal: en una ventana privada o de incógnito el navegador no permite instalar.',
      'Si ya instalaste Zeus, el navegador no vuelve a ofrecerlo: ábrelo desde el menú Inicio, el escritorio o la pantalla de inicio del teléfono. En Chrome la barra de direcciones muestra «Abrir en Zeus».',
      'Recarga la página y espera unos segundos: la opción aparece cuando el navegador termina de preparar Zeus.',
      'Si cerraste antes el aviso de instalación, Chrome puede dejar de ofrecerlo por un tiempo: usa su menú.',
    ];
  }

  /** Estado visible en Ajustes: lo que funciona ahora mismo y, si no, por qué. */
  function diagnostics() {
    const c = context();
    const rows = [];
    rows.push({
      id: 'secure',
      label: 'Dirección segura (https)',
      ok: c.secure,
      text: c.secure ? 'Sí' : c.file ? 'No: está abierto como archivo' : 'No',
    });
    const o = offline;
    let text;
    let ok = false;
    if (o.state === 'ready') {
      ok = true;
      text = 'Listo: Zeus se abre sin internet';
    } else if (o.state === 'registering') text = 'Preparándose… vuelve a mirar en unos segundos';
    else if (o.state === 'unsupported') text = 'Este navegador no lo permite';
    else if (o.state === 'blocked') text = 'No disponible: necesita abrirse desde una dirección https';
    else if (o.state === 'error') text = 'No se pudo activar' + (o.error ? ' (' + o.error + ')' : '');
    else text = 'Sin iniciar';
    rows.push({ id: 'offline', label: 'Modo sin conexión', ok, text });
    rows.push({
      id: 'mode',
      label: 'Se abre como',
      ok: null, // informativo: una pestaña normal no es un problema
      text: isStandalone() ? 'Aplicación instalada' : c.framed ? 'Vista incrustada en otra página' : 'Pestaña del navegador',
    });
    return rows;
  }

  function watchConnection() {
    window.addEventListener('offline', () => Z.ui.toast('Sin conexión. Zeus sigue funcionando con los datos de este dispositivo.', { timeout: 5000 }));
    window.addEventListener('online', () => Z.ui.toast('De nuevo en línea'));
  }

  Z.pwa = {
    canInstall: () => !!installEvent, install, isStandalone, register, offlineState, protectData, isProtected,
    installHint, installTroubleshooting, diagnostics, watchConnection,
  };
})();
