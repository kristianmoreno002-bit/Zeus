/* ==========================================================================
   Zeus · sonido de los avisos
   Los sonidos se sintetizan en el propio dispositivo con Web Audio (no hay archivos de
   audio que descargar), y la elección se guarda solo en este dispositivo.

   Límite del navegador: una notificación web no puede llevar un sonido propio. Por eso el
   sonido de Zeus suena desde la página cuando Zeus está abierto (también en segundo plano
   o instalado). Con Zeus cerrado, el aviso lo muestra el sistema con su sonido habitual.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const KEY = 'zeus:sound';
  const DEFAULT = { id: 'zeus', volume: 0.7 };

  /** Una nota: frecuencia, cuándo empieza, cuánto dura, forma de onda, volumen. `to` hace un barrido de frecuencia. */
  const note = (f, at, dur, type, gain, to) => ({ f, at, dur, type: type || 'sine', gain: gain == null ? 0.5 : gain, to });

  const LIST = [
    {
      id: 'zeus', name: 'Rayo de Zeus', hint: 'Trueno lejano, chispazo y dos notas brillantes',
      noise: { at: 0, dur: 0.7, gain: 0.5, from: 500, to: 90 }, // retumbo
      notes: [note(2200, 0.05, 0.16, 'sawtooth', 0.2, 260), note(784, 0.28, 0.5, 'triangle', 0.45), note(1175, 0.46, 0.9, 'triangle', 0.45), note(1568, 0.46, 0.9, 'sine', 0.2)],
    },
    {
      id: 'campana', name: 'Campana', hint: 'Una campana clara',
      notes: [note(660, 0, 1.6, 'sine', 0.5), note(1824, 0, 1.0, 'sine', 0.22), note(3564, 0, 0.6, 'sine', 0.1)],
    },
    {
      id: 'gota', name: 'Gota', hint: 'Una gota corta y suave',
      notes: [note(1500, 0, 0.16, 'sine', 0.6, 520), note(3000, 0, 0.08, 'sine', 0.12, 1000)],
    },
    {
      id: 'arpa', name: 'Arpa', hint: 'Cuatro notas que suben',
      notes: [note(523.25, 0, 0.55, 'triangle', 0.5), note(659.25, 0.13, 0.55, 'triangle', 0.5), note(783.99, 0.26, 0.55, 'triangle', 0.5), note(1046.5, 0.39, 0.9, 'triangle', 0.5)],
    },
    {
      id: 'pulso', name: 'Pulso', hint: 'Dos toques cortos y secos',
      notes: [note(740, 0, 0.12, 'square', 0.16), note(740, 0.2, 0.12, 'square', 0.16)],
    },
    {
      id: 'cristal', name: 'Cristal', hint: 'Dos tonos agudos que se apagan despacio',
      notes: [note(1318.5, 0, 1.2, 'sine', 0.4), note(1760, 0.16, 1.4, 'sine', 0.35), note(2637, 0.16, 0.6, 'sine', 0.08)],
    },
    { id: 'sistema', name: 'Sonido del sistema', hint: 'El que use tu dispositivo para todas las notificaciones', system: true, notes: [] },
    { id: 'silencio', name: 'Sin sonido', hint: 'El aviso aparece sin sonar', silent: true, notes: [] },
  ];

  const byId = (id) => LIST.find((s) => s.id === id) || null;

  /* ---------- Preferencia ---------- */

  function get() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      const id = raw && byId(raw.id) ? raw.id : DEFAULT.id;
      const v = raw && typeof raw.volume === 'number' && isFinite(raw.volume) ? Math.min(1, Math.max(0.1, raw.volume)) : DEFAULT.volume;
      return { id, volume: Math.round(v * 100) / 100 };
    } catch (e) {
      return Object.assign({}, DEFAULT);
    }
  }

  function set(patch) {
    const next = Object.assign(get(), patch);
    if (!byId(next.id)) next.id = DEFAULT.id;
    next.volume = Math.min(1, Math.max(0.1, Number(next.volume) || DEFAULT.volume));
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch (e) {
      /* sin almacenamiento: dura solo esta sesión */
    }
    return get();
  }

  /* ---------- Reproducción ---------- */

  let audio = null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;

  function context() {
    if (!AudioCtx) return null;
    if (!audio) {
      try {
        audio = new AudioCtx();
      } catch (e) {
        return null;
      }
    }
    return audio;
  }

  let noiseBuffer = null;
  function noise(ctx) {
    if (!noiseBuffer) {
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    return noiseBuffer;
  }

  /** Programa un sonido. Devuelve cuánto dura (segundos). */
  function schedule(ctx, sound, volume) {
    const t0 = ctx.currentTime + 0.03;
    const master = ctx.createGain();
    master.gain.value = Math.min(1, Math.max(0, volume)) * 0.8;
    master.connect(ctx.destination);
    let end = 0;
    if (sound.noise) {
      const n = sound.noise;
      const src = ctx.createBufferSource();
      src.buffer = noise(ctx);
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(n.from, t0 + n.at);
      filter.frequency.exponentialRampToValueAtTime(n.to, t0 + n.at + n.dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0 + n.at);
      g.gain.exponentialRampToValueAtTime(n.gain, t0 + n.at + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.at + n.dur);
      src.connect(filter).connect(g).connect(master);
      src.start(t0 + n.at);
      src.stop(t0 + n.at + n.dur + 0.05);
      end = Math.max(end, n.at + n.dur);
    }
    sound.notes.forEach((n) => {
      const osc = ctx.createOscillator();
      osc.type = n.type;
      osc.frequency.setValueAtTime(n.f, t0 + n.at);
      if (n.to) osc.frequency.exponentialRampToValueAtTime(n.to, t0 + n.at + n.dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0 + n.at);
      g.gain.exponentialRampToValueAtTime(n.gain, t0 + n.at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.at + n.dur);
      osc.connect(g).connect(master);
      osc.start(t0 + n.at);
      osc.stop(t0 + n.at + n.dur + 0.05);
      end = Math.max(end, n.at + n.dur);
    });
    return end;
  }

  const withTimeout = (promise, ms) => Promise.race([promise, new Promise((resolve) => setTimeout(resolve, ms))]);

  /**
   * Reproduce un sonido (por defecto el elegido). Devuelve true si de verdad pudo sonar: los navegadores
   * no dejan sonar a una página que la persona todavía no ha tocado, y entonces no hay que silenciar el aviso.
   */
  async function play(id, volume) {
    const pref = get();
    const sound = byId(id || pref.id);
    if (!sound || !sound.notes.length) return false;
    const ctx = context();
    if (!ctx) return false;
    if (ctx.state !== 'running') await withTimeout(ctx.resume().catch(() => null), 400);
    if (ctx.state !== 'running') return false;
    schedule(ctx, sound, volume == null ? pref.volume : volume);
    play.count = (play.count || 0) + 1;
    return true;
  }

  /**
   * Qué hacer con el sonido de un aviso: { silent, play } . 'sistema' deja el sonido del dispositivo,
   * 'silencio' lo quita y el resto suena desde la página (y entonces el aviso va sin sonido propio).
   */
  async function forNotification() {
    const sound = byId(get().id);
    if (!sound || sound.system) return { silent: false, played: false };
    if (sound.silent) return { silent: true, played: false };
    const played = await Z.sounds.play();
    return { silent: played, played };
  }

  Z.sounds = { list: LIST, get, set, play, forNotification, byId, supported: !!AudioCtx };
})();
