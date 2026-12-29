/* ==========================================================================
   Zeus · texto de los capítulos (IndexedDB)
   Las fichas de libros y capítulos viven en el almacén de siempre (store.js);
   el TEXTO de cada capítulo, que puede ser muy largo, se guarda aquí, en
   IndexedDB, un registro por capítulo. Así escribir no reescribe todo Zeus.

   Si el navegador no deja usar IndexedDB (algunos modos privados), se usa
   localStorage con una clave por capítulo. Al leer se miran las dos
   ubicaciones, para no perder un texto si cambia la que está disponible.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});

  const DB_NAME = 'zeus-books';
  const STORE = 'chapters';
  const IMAGES = 'images'; // imágenes de las historietas: { id, data (data URL), at }
  const LS_PREFIX = 'zeus:ch:';

  const LIMITS = {
    books: 50,
    chapters: 300, // por libro
    chars: 200000, // por capítulo: unas 35 000 palabras (de texto, sin contar el formato)
    markup: 700000, // por capítulo: tamaño máximo de lo guardado cuando tiene formato
    wordsPerPage: 300, // para estimar páginas de libro
  };

  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      let req;
      try {
        req = window.indexedDB.open(DB_NAME, 2);
      } catch (e) {
        resolve(null);
        return;
      }
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' });
        if (!req.result.objectStoreNames.contains(IMAGES)) req.result.createObjectStore(IMAGES, { keyPath: 'id' });
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        db.onclose = () => {
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    });
    return dbPromise;
  }

  /* ---------- localStorage (plan B y datos de otra ubicación) ---------- */

  const lsGet = (id) => {
    try {
      const v = localStorage.getItem(LS_PREFIX + id);
      return typeof v === 'string' ? v : null;
    } catch (e) {
      return null;
    }
  };
  const lsSet = (id, text) => localStorage.setItem(LS_PREFIX + id, text); // puede lanzar si no hay espacio
  const lsDel = (id) => {
    try {
      localStorage.removeItem(LS_PREFIX + id);
    } catch (e) {
      /* nada */
    }
  };
  const lsIds = () => {
    const ids = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(LS_PREFIX)) ids.push(k.slice(LS_PREFIX.length));
      }
    } catch (e) {
      /* nada */
    }
    return ids;
  };

  /* ---------- Transacciones ---------- */

  /** Ejecuta `work(objectStore)` y resuelve cuando la transacción termina de verdad (datos ya escritos). */
  function transaction(db, mode, work, storeName) {
    return new Promise((resolve, reject) => {
      let tx;
      let out;
      try {
        tx = db.transaction(storeName || STORE, mode);
        out = work(tx.objectStore(storeName || STORE));
      } catch (e) {
        reject(e);
        return;
      }
      tx.oncomplete = () => resolve(out && out.result !== undefined ? out.result : out);
      tx.onerror = () => reject(tx.error || new Error('No se pudo usar IndexedDB.'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB canceló la operación.'));
    });
  }

  /* ---------- API ---------- */

  /** Texto de un capítulo, o null si no hay nada guardado. */
  async function get(id) {
    const db = await open();
    if (db) {
      try {
        const rec = await transaction(db, 'readonly', (s) => s.get(id));
        if (rec && typeof rec.text === 'string') return rec.text;
      } catch (e) {
        /* se prueba localStorage */
      }
    }
    return lsGet(id);
  }

  /** Guarda el texto de un capítulo. Resuelve cuando ya está escrito; falla si no cabe. */
  async function put(id, text) {
    const db = await open();
    if (db) {
      await transaction(db, 'readwrite', (s) => s.put({ id, text }));
      lsDel(id);
      return;
    }
    lsSet(id, text);
  }

  /** Guarda varios textos de una vez (en IndexedDB, todo o nada). */
  async function putMany(entries) {
    if (!entries.length) return;
    const db = await open();
    if (db) {
      await transaction(db, 'readwrite', (s) => {
        entries.forEach((e) => s.put({ id: e.id, text: e.text }));
      });
      entries.forEach((e) => lsDel(e.id));
      return;
    }
    entries.forEach((e) => lsSet(e.id, e.text));
  }

  /** Quita los textos de esos capítulos. */
  async function remove(ids) {
    if (!ids.length) return;
    const db = await open();
    if (db) {
      try {
        await transaction(db, 'readwrite', (s) => {
          ids.forEach((id) => s.delete(id));
        });
      } catch (e) {
        /* no es grave: quedará un texto huérfano */
      }
    }
    ids.forEach(lsDel);
  }

  /** Todos los textos guardados, como Map id → texto. */
  async function all() {
    const out = new Map();
    lsIds().forEach((id) => {
      const v = lsGet(id);
      if (v !== null) out.set(id, v);
    });
    const db = await open();
    if (db) {
      try {
        const recs = await transaction(db, 'readonly', (s) => s.getAll());
        (recs || []).forEach((r) => {
          if (r && typeof r.id === 'string' && typeof r.text === 'string') out.set(r.id, r.text);
        });
      } catch (e) {
        /* se devuelve lo que haya */
      }
    }
    return out;
  }

  /* ---------- Imágenes de las historietas ----------
     Solo en IndexedDB: una imagen no cabe en localStorage. Sin IndexedDB las historietas siguen
     funcionando con dibujo y texto, pero no se pueden poner imágenes. */

  const imageCache = new Map(); // id → data URL, para no volver a leer lo que ya se pintó

  async function putImage(id, data) {
    const db = await open();
    if (!db) throw new Error('Este navegador no permite guardar imágenes aquí.');
    await transaction(db, 'readwrite', (s) => s.put({ id, data, at: Date.now() }), IMAGES);
    imageCache.set(id, data);
  }

  async function putImages(entries) {
    if (!entries.length) return;
    const db = await open();
    if (!db) throw new Error('Este navegador no permite guardar imágenes aquí.');
    await transaction(db, 'readwrite', (s) => entries.forEach((e) => s.put({ id: e.id, data: e.data, at: e.at || Date.now() })), IMAGES);
    entries.forEach((e) => imageCache.set(e.id, e.data));
  }

  /** Data URL de una imagen, o null si no está. */
  async function getImage(id) {
    if (imageCache.has(id)) return imageCache.get(id);
    const db = await open();
    if (!db) return null;
    try {
      const rec = await transaction(db, 'readonly', (s) => s.get(id), IMAGES);
      if (rec && typeof rec.data === 'string') {
        imageCache.set(id, rec.data);
        return rec.data;
      }
    } catch (e) {
      /* sin imagen */
    }
    return null;
  }

  /** Imágenes guardadas: Map id → { data, at }. */
  async function allImages() {
    const out = new Map();
    const db = await open();
    if (!db) return out;
    try {
      const recs = await transaction(db, 'readonly', (s) => s.getAll(), IMAGES);
      (recs || []).forEach((r) => r && typeof r.id === 'string' && typeof r.data === 'string' && out.set(r.id, { data: r.data, at: typeof r.at === 'number' ? r.at : 0 }));
    } catch (e) {
      /* se devuelve lo que haya */
    }
    return out;
  }

  async function removeImages(ids) {
    if (!ids.length) return;
    const db = await open();
    if (!db) return;
    try {
      await transaction(db, 'readwrite', (s) => ids.forEach((id) => s.delete(id)), IMAGES);
    } catch (e) {
      /* no es grave: quedará una imagen sin usar */
    }
    ids.forEach((id) => imageCache.delete(id));
  }

  /** Borra todos los textos (solo al «Borrar todo»). */
  async function clear() {
    const db = await open();
    if (db) {
      try {
        await transaction(db, 'readwrite', (s) => s.clear());
        await transaction(db, 'readwrite', (s) => s.clear(), IMAGES);
      } catch (e) {
        /* nada */
      }
    }
    imageCache.clear();
    lsIds().forEach(lsDel);
  }

  /** 'idb' si se usa IndexedDB, 'ls' si se usa localStorage. */
  async function mode() {
    return (await open()) ? 'idb' : 'ls';
  }

  /* ---------- Borradores: red de seguridad al salir ----------
     Al cerrar la página o cambiar de pestaña, el navegador no garantiza que una escritura en IndexedDB
     empezada en ese instante termine. localStorage sí es síncrono: ahí se anota el texto pendiente y se
     recupera al volver, solo si es más reciente que el del capítulo. */

  const DRAFT_PREFIX = 'zeus:draft:';

  function saveDraft(id, text) {
    try {
      localStorage.setItem(DRAFT_PREFIX + id, JSON.stringify({ t: Date.now(), text }));
      return true;
    } catch (e) {
      return false; // sin espacio: se intentará guardar de la forma normal
    }
  }

  function readDraft(id) {
    try {
      const v = JSON.parse(localStorage.getItem(DRAFT_PREFIX + id));
      return v && typeof v.text === 'string' && typeof v.t === 'number' ? v : null;
    } catch (e) {
      return null;
    }
  }

  function clearDraft(id) {
    try {
      localStorage.removeItem(DRAFT_PREFIX + id);
    } catch (e) {
      /* nada */
    }
  }

  function draftIds() {
    const ids = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(DRAFT_PREFIX)) ids.push(k.slice(DRAFT_PREFIX.length));
      }
    } catch (e) {
      /* nada */
    }
    return ids;
  }

  const countWords = (text) => (typeof text === 'string' ? (text.match(/\S+/g) || []).length : 0);
  const pagesOf = (words) => (words > 0 ? Math.max(1, Math.round(words / LIMITS.wordsPerPage)) : 0);

  Z.booksDb = { putImage, putImages, getImage, allImages, removeImages, get, put, putMany, remove, all, clear, mode, limits: LIMITS, countWords, pagesOf, saveDraft, readDraft, clearDraft, draftIds };
})();
