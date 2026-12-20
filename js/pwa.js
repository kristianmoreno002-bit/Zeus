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
    prompt.prompt();
    const choice = await prompt.userChoice;
    notify();
    return choice.outcome;
  }

  /** Registra el service worker (necesita https o localhost; desde un archivo local no aplica). */
  function register() {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return Promise.resolve(null);
    return navigator.serviceWorker
      .register('sw.js', { scope: './', updateViaCache: 'none' })
      .catch((err) => {
        console.warn('No se pudo activar el modo sin conexión:', err);
        return null;
      });
  }

  /** Pide al navegador que no borre los datos de Zeus si falta espacio. */
  async function protectData() {
    if (!navigator.storage || !navigator.storage.persist) return false;
    return (await navigator.storage.persisted()) || navigator.storage.persist();
  }

  const isProtected = () => (navigator.storage && navigator.storage.persisted ? navigator.storage.persisted() : Promise.resolve(false));

  /** Instrucciones para cuando el navegador no ofrece el botón de instalar. */
  function installHint() {
    const ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/.test(ua)) return 'En iPhone o iPad: toca Compartir y elige «Añadir a pantalla de inicio».';
    if (/Firefox/.test(ua) && !/Android/.test(ua)) return 'Firefox de escritorio no instala aplicaciones web. Abre Zeus en Chrome o Edge para instalarlo.';
    if (/Android/.test(ua)) return 'En Chrome: abre el menú ⋮ y elige «Instalar aplicación» o «Añadir a pantalla de inicio».';
    return 'En Chrome o Edge: busca el icono de instalar en la barra de direcciones, o abre el menú y elige «Instalar Zeus».';
  }

  function watchConnection() {
    window.addEventListener('offline', () => Z.ui.toast('Sin conexión. Zeus sigue funcionando con los datos de este dispositivo.', { timeout: 5000 }));
    window.addEventListener('online', () => Z.ui.toast('De nuevo en línea'));
  }

  Z.pwa = { canInstall: () => !!installEvent, install, isStandalone, register, protectData, isProtected, installHint, watchConnection };
})();
