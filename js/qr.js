/* ==========================================================================
   Zeus · códigos QR: dibujar uno y leerlo con la cámara
   Las librerías (js/vendor) solo se cargan cuando se necesitan.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const loaded = {};

  function loadScript(src, globalName) {
    if (window[globalName]) return Promise.resolve(window[globalName]);
    if (!loaded[src]) {
      loaded[src] = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.async = true;
        script.onload = () => (window[globalName] ? resolve(window[globalName]) : reject(new Error('No se pudo preparar el lector de códigos QR.')));
        script.onerror = () => {
          delete loaded[src];
          reject(new Error('No se pudo cargar el generador de códigos QR.'));
        };
        document.head.appendChild(script);
      });
    }
    return loaded[src];
  }

  /**
   * Dibuja `text` como QR negro sobre blanco. El lienzo se hace grande
   * y el CSS lo reduce, así los módulos quedan nítidos en pantallas densas.
   */
  async function draw(canvas, text) {
    const qrcode = await loadScript('js/vendor/qrcode.js', 'qrcode');
    const qr = qrcode(0, 'L');
    qr.addData(text);
    qr.make();
    const count = qr.getModuleCount();
    const quiet = 4;
    const px = Math.max(3, Math.ceil(720 / (count + quiet * 2)));
    const size = (count + quiet * 2) * px;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#000';
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) ctx.fillRect((c + quiet) * px, (r + quiet) * px, px, px);
      }
    }
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Código QR para vincular dispositivos');
    return { modules: count };
  }

  const canScan = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

  function cameraMessage(err) {
    const name = err && err.name;
    if (name === 'NotAllowedError' || name === 'SecurityError') return 'No hay permiso para usar la cámara. Actívalo en el navegador o pega el código a mano.';
    if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Este dispositivo no tiene cámara disponible. Pega el código a mano.';
    if (name === 'NotReadableError') return 'La cámara está ocupada por otra aplicación.';
    return (err && err.message) || 'No se pudo abrir la cámara.';
  }

  /**
   * Abre la cámara en `video` y llama a onText con el texto de cada QR leído.
   * Devuelve una función que detiene la cámara.
   */
  async function scan(video, onText) {
    if (!canScan()) throw new Error('Este navegador no permite usar la cámara aquí. Pega el código a mano.');

    let detector = null;
    if ('BarcodeDetector' in window) {
      try {
        detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      } catch (e) {
        detector = null;
      }
    }
    if (!detector) await loadScript('js/vendor/jsQR.js', 'jsQR');

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    } catch (err) {
      throw new Error(cameraMessage(err));
    }

    video.srcObject = stream;
    video.muted = true;
    video.setAttribute('playsinline', '');
    try {
      await video.play();
    } catch (e) {
      /* algunos navegadores empiezan solos */
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let stopped = false;
    let timer = null;

    function stop() {
      stopped = true;
      clearTimeout(timer);
      stream.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
    }

    async function tick() {
      if (stopped) return;
      if (video.readyState >= 2 && video.videoWidth) {
        try {
          let text = null;
          if (detector) {
            const found = await detector.detect(video);
            if (found.length) text = found[0].rawValue;
          } else {
            const scale = Math.min(1, 720 / video.videoWidth);
            canvas.width = Math.round(video.videoWidth * scale);
            canvas.height = Math.round(video.videoHeight * scale);
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const result = window.jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' });
            if (result) text = result.data;
          }
          if (text && !stopped) onText(text);
        } catch (e) {
          /* un fotograma que falla no detiene la lectura */
        }
      }
      if (!stopped) timer = setTimeout(tick, 160);
    }
    tick();

    return stop;
  }

  Z.qr = { draw, scan, canScan };
})();
