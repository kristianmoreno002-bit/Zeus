/* ==========================================================================
   Zeus · vinculación entre dispositivos, sin servidor y sin cuenta
   Dos navegadores abren un canal directo (WebRTC). Como no hay servidor que
   los presente, la "invitación" y la "respuesta" viajan como un código que
   se escanea (QR) o se copia a mano.

   Un código  =  "Z1." + base64url( deflate( JSON {k:'o'|'a', s:descripción SDP} ) )
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});

  // Solo sirven para que cada navegador averigüe su dirección pública; por ahí no pasan datos.
  const ICE_SERVERS = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];

  const MAX_CODE = 12000; // caracteres
  const CHUNK = 16 * 1024;
  const MAX_CHUNKS = 1200; // unos 19 MB en total
  const CONNECT_TIMEOUT = 60000;
  const supported = typeof window.RTCPeerConnection === 'function';

  /* ---------- Códigos ---------- */

  function toB64u(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function fromB64u(text) {
    let s = text.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function pipe(bytes, stream, limit) {
    const writer = stream.writable.getWriter();
    writer.write(bytes).catch(() => {});
    writer.close().catch(() => {});
    const reader = stream.readable.getReader();
    const parts = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (limit && total > limit) {
        reader.cancel().catch(() => {});
        throw new Error('too-big');
      }
      parts.push(value);
    }
    const out = new Uint8Array(total);
    let at = 0;
    parts.forEach((p) => {
      out.set(p, at);
      at += p.length;
    });
    return out;
  }

  async function encodeCode(kind, sdp) {
    const raw = new TextEncoder().encode(JSON.stringify({ k: kind, s: sdp }));
    if (typeof CompressionStream === 'function') {
      try {
        return 'Z1.' + toB64u(await pipe(raw, new CompressionStream('deflate-raw')));
      } catch (e) {
        /* se envía sin comprimir */
      }
    }
    return 'Z0.' + toB64u(raw);
  }

  const BAD_CODE = 'El código no es válido o está incompleto. Cópialo de nuevo entero.';

  /** Saca el código de un texto pegado o leído de un QR (acepta la dirección completa con #vincular=). */
  function extractCode(text) {
    if (typeof text !== 'string') return null;
    const cleaned = text.replace(/\s+/g, '');
    const m = /Z[01]\.[A-Za-z0-9_-]+/.exec(cleaned);
    return m && m[0].length <= MAX_CODE ? m[0] : null;
  }

  async function decodeCode(text) {
    const code = extractCode(text);
    if (!code) throw new Error(BAD_CODE);
    try {
      let bytes = fromB64u(code.slice(3));
      if (code.startsWith('Z1.')) {
        if (typeof DecompressionStream !== 'function') throw new Error('Este navegador no puede leer ese código. Usa Chrome, Edge, Firefox o Safari actualizados.');
        bytes = await pipe(bytes, new DecompressionStream('deflate-raw'), 64 * 1024);
      }
      const data = JSON.parse(new TextDecoder().decode(bytes));
      if (!data || (data.k !== 'o' && data.k !== 'a') || typeof data.s !== 'string' || data.s.length > 20000 || !/^v=0/.test(data.s)) {
        throw new Error(BAD_CODE);
      }
      return { kind: data.k, sdp: data.s };
    } catch (err) {
      if (err && /no puede leer/.test(err.message)) throw err;
      throw new Error(BAD_CODE);
    }
  }

  /* ---------- Número de comprobación ---------- */

  function fingerprintOf(sdp) {
    const m = /a=fingerprint:sha-256\s+([0-9A-Fa-f:]+)/.exec(sdp || '');
    return m ? m[1].toUpperCase() : '';
  }

  /** Seis cifras que salen de las huellas de ambos extremos: si alguien se interpone, no coinciden. */
  async function verificationNumber(localSdp, remoteSdp) {
    const a = fingerprintOf(localSdp);
    const b = fingerprintOf(remoteSdp);
    if (!a || !b) throw new Error('No se pudo comprobar la conexión.');
    if (!(window.crypto && crypto.subtle)) throw new Error('Para comprobar la conexión hace falta abrir Zeus desde una dirección https.');
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode([a, b].sort().join('|')));
    const n = new DataView(digest).getUint32(0) % 1000000;
    const text = String(n).padStart(6, '0');
    return text.slice(0, 3) + ' ' + text.slice(3);
  }

  /* ---------- Sesión de vinculación ---------- */

  /**
   * Espera a que el navegador termine de reunir direcciones. Chrome a veces no avisa del final
   * cuando no hay servidores STUN, así que también se da por terminado si dejan de llegar
   * candidatas (`quiet` ms) o se alcanza el máximo (`cap` ms).
   */
  function waitForCandidates(pc, quiet, cap) {
    return new Promise((resolve) => {
      if (pc.iceGatheringState === 'complete') return resolve();
      let quietTimer = null;
      const capTimer = setTimeout(done, cap);
      function done() {
        pc.removeEventListener('icegatheringstatechange', onState);
        pc.removeEventListener('icecandidate', onCandidate);
        clearTimeout(quietTimer);
        clearTimeout(capTimer);
        resolve();
      }
      function onState() {
        if (pc.iceGatheringState === 'complete') done();
      }
      function onCandidate(e) {
        if (!e.candidate) return done();
        clearTimeout(quietTimer);
        quietTimer = setTimeout(done, quiet);
      }
      pc.addEventListener('icegatheringstatechange', onState);
      pc.addEventListener('icecandidate', onCandidate);
    });
  }

  /**
   * role: 'host' (muestra la invitación) o 'guest' (la recibe y responde).
   * onEvent recibe: {type:'verify', code} · {type:'syncing'} · {type:'done', summary} · {type:'error', message, reason}
   */
  function createSession(options) {
    const opts = options || {};
    const role = opts.role === 'guest' ? 'guest' : 'host';
    const emit = typeof opts.onEvent === 'function' ? opts.onEvent : () => {};
    const store = Z.store;

    if (!supported) throw new Error('Este navegador no admite conexiones directas entre dispositivos.');

    const pc = new RTCPeerConnection({ iceServers: opts.localOnly ? [] : ICE_SERVERS });
    let channel = null;
    let closed = false;
    let finished = false;
    let localOk = false;
    let remoteOk = false;
    let sentSnapshot = false;
    let merged = false;
    let remoteDone = false;
    let summary = null;
    let rx = null;
    let timer = null;
    let lostTimer = null;
    // Descripciones que se usaron de verdad: pc.localDescription y pc.remoteDescription pueden
    // verse vacías unos instantes aunque el canal ya esté abierto
    let localSdp = null;
    let remoteSdp = null;
    let opened = false;
    let verifyShown = false;

    const arm = (ms) => {
      if (opened) return;
      clearTimeout(timer);
      timer = setTimeout(
        () => fail('No se logró conectar a tiempo. Comprueba que los dos dispositivos estén en la misma red Wi-Fi o que ambos tengan internet, y prueba de nuevo.', 'timeout'),
        ms
      );
    };

    function close() {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      clearTimeout(lostTimer);
      try {
        if (channel) channel.close();
      } catch (e) {
        /* ya estaba cerrado */
      }
      try {
        pc.close();
      } catch (e) {
        /* ya estaba cerrado */
      }
    }

    function fail(message, reason) {
      if (closed || finished) return;
      emit({ type: 'error', message, reason: reason || 'failed' });
      close();
    }

    function send(obj) {
      if (channel && channel.readyState === 'open') channel.send(JSON.stringify(obj));
    }

    pc.addEventListener('connectionstatechange', () => {
      if (pc.connectionState === 'failed') {
        fail('La conexión directa no funcionó. Algunas redes la bloquean (Wi-Fi de invitados, datos móviles, redes de empresa). Prueba con los dos dispositivos en la misma red o usa una copia de respaldo.', 'ice');
      } else if (pc.connectionState === 'disconnected') {
        clearTimeout(lostTimer);
        lostTimer = setTimeout(() => !finished && fail('Se perdió la conexión con el otro dispositivo.', 'lost'), 8000);
      } else if (pc.connectionState === 'connected') {
        clearTimeout(lostTimer);
      }
    });

    function setupChannel(dc) {
      channel = dc;
      dc.onopen = onOpen;
      dc.onclose = () => !finished && !closed && fail('El otro dispositivo cerró la conexión antes de terminar.', 'closed');
      dc.onmessage = (e) => onMessage(e.data);
    }

    function onOpen() {
      opened = true;
      clearTimeout(timer);
      maybeVerify();
    }

    async function maybeVerify() {
      if (!opened || verifyShown || !localSdp || !remoteSdp) return;
      verifyShown = true;
      try {
        emit({ type: 'verify', code: await verificationNumber(localSdp, remoteSdp) });
      } catch (err) {
        fail(err.message, 'verify');
      }
    }

    function maybeSend() {
      if (!localOk || !remoteOk || sentSnapshot) return;
      sentSnapshot = true;
      arm(CONNECT_TIMEOUT);
      emit({ type: 'syncing' });
      sendSnapshot().catch(() => fail('No se pudieron enviar los datos.', 'send'));
    }

    async function sendSnapshot() {
      const text = await store.snapshotFull();
      const total = Math.ceil(text.length / CHUNK) || 1;
      if (total > MAX_CHUNKS) {
        return fail('Tus datos son demasiado grandes para vincularlos (los libros ocupan mucho). Usa «Descargar copia» y «Restaurar copia».', 'size');
      }
      const id = Math.random().toString(36).slice(2, 10);
      channel.bufferedAmountLowThreshold = 512 * 1024;
      for (let i = 0; i < total; i++) {
        if (closed) return;
        if (channel.bufferedAmount > 2 * 1024 * 1024) {
          await new Promise((resolve) => {
            const onLow = () => {
              channel.removeEventListener('bufferedamountlow', onLow);
              resolve();
            };
            channel.addEventListener('bufferedamountlow', onLow);
          });
        }
        send({ t: 'snap', id, n: total, i, d: text.slice(i * CHUNK, (i + 1) * CHUNK) });
      }
    }

    function onSnapshotChunk(m) {
      if (!localOk || !remoteOk) return; // no se acepta nada antes de que ambos confirmen el número
      const valid =
        typeof m.id === 'string' && m.id.length <= 24 && Number.isInteger(m.n) && m.n >= 1 && m.n <= MAX_CHUNKS &&
        Number.isInteger(m.i) && m.i >= 0 && m.i < m.n && typeof m.d === 'string' && m.d.length <= CHUNK * 2;
      if (!valid) return fail('El otro dispositivo envió datos que Zeus no entiende.', 'protocol');
      if (!rx || rx.id !== m.id || rx.n !== m.n) rx = { id: m.id, n: m.n, parts: new Array(m.n), count: 0 };
      if (rx.parts[m.i] === undefined) {
        rx.parts[m.i] = m.d;
        rx.count++;
      }
      if (rx.count < rx.n) return;

      const parts = rx.parts;
      rx = null;
      applyRemote(parts.join(''));
    }

    async function applyRemote(json) {
      try {
        summary = await store.mergeRemoteFull(JSON.parse(json));
      } catch (err) {
        return fail('Los datos recibidos no son válidos, así que no se cambió nada.', 'data');
      }
      if (closed) return;
      merged = true;
      send({ t: 'done' });
      maybeFinish();
    }

    function maybeFinish() {
      if (!merged || !remoteDone || finished) return;
      finished = true;
      clearTimeout(timer);
      emit({ type: 'done', summary });
      setTimeout(close, 1500);
    }

    function onMessage(raw) {
      if (typeof raw !== 'string' || raw.length > CHUNK * 3) return;
      let m;
      try {
        m = JSON.parse(raw);
      } catch (e) {
        return;
      }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'ok') {
        remoteOk = true;
        maybeSend();
      } else if (m.t === 'no') {
        fail('El otro dispositivo indicó que los números no coinciden. No se compartió nada.', 'rejected');
      } else if (m.t === 'snap') {
        onSnapshotChunk(m);
      } else if (m.t === 'done') {
        remoteDone = true;
        maybeFinish();
      }
    }

    /* Acciones que usa la interfaz */

    async function start() {
      if (role !== 'host') throw new Error('Solo quien muestra el código puede empezar.');
      setupChannel(pc.createDataChannel('zeus', { ordered: true }));
      await pc.setLocalDescription(await pc.createOffer());
      await waitForCandidates(pc, opts.localOnly ? 700 : 2500, 6000);
      localSdp = pc.localDescription.sdp;
      return encodeCode('o', localSdp);
    }

    /** host: aplica la respuesta del otro dispositivo · guest: aplica la invitación y devuelve el código de respuesta */
    async function accept(text) {
      const { kind, sdp } = await decodeCode(text);
      if (role === 'host') {
        if (kind !== 'a') throw new Error('Ese es el código inicial. Aquí hace falta el código de respuesta que muestra el otro dispositivo.');
        remoteSdp = sdp;
        const applying = pc.setRemoteDescription({ type: 'answer', sdp });
        maybeVerify();
        await applying;
        arm(CONNECT_TIMEOUT);
        return null;
      }
      if (kind !== 'o') throw new Error('Ese es un código de respuesta. Aquí hace falta el código inicial que muestra el otro dispositivo.');
      pc.addEventListener('datachannel', (e) => setupChannel(e.channel));
      remoteSdp = sdp;
      await pc.setRemoteDescription({ type: 'offer', sdp });
      await pc.setLocalDescription(await pc.createAnswer());
      await waitForCandidates(pc, opts.localOnly ? 700 : 2500, 6000);
      localSdp = pc.localDescription.sdp;
      arm(CONNECT_TIMEOUT * 2);
      return encodeCode('a', localSdp);
    }

    function confirm() {
      localOk = true;
      send({ t: 'ok' });
      maybeSend();
    }

    function reject() {
      send({ t: 'no' });
      setTimeout(close, 300);
    }

    return { role, start, accept, confirm, reject, close };
  }

  Z.sync = { supported, createSession, encodeCode, decodeCode, extractCode, verificationNumber, fingerprintOf };
})();
