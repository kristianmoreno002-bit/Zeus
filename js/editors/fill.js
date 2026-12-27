/* ==========================================================================
   Zeus · relleno con balde (lógica pura, sin pantalla)
   El dibujo se guarda como vectores, así que el balde trabaja en tres pasos:
     1. flood(): sobre una imagen del dibujo, marca la zona que rodea el punto tocado
        (los trazos son los muros; la tolerancia deja pasar solo el borde suavizado).
     2. grow(): ensancha la zona un píxel para que el color quede por debajo de las líneas
        y no se vea un hueco blanco al lado de ellas.
     3. rings(): recorre el borde de la zona y lo convierte en anillos de puntos (el contorno
        y los huecos), simplificados para que ocupen poco.
   Las zonas guardadas son polígonos (regla par-impar), no una imagen.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});

  /**
   * Zona conectada (en 4 direcciones) de color parecido al del punto (sx, sy).
   * img = { data: Uint8ClampedArray RGBA, width, height }. Devuelve { mask, count } o null si el punto no está dentro.
   */
  function flood(img, sx, sy, tolerance) {
    const { data, width: w, height: h } = img;
    if (sx < 0 || sy < 0 || sx >= w || sy >= h) return null;
    const tol = typeof tolerance === 'number' ? tolerance : 56;
    const at = (sy * w + sx) * 4;
    const r0 = data[at];
    const g0 = data[at + 1];
    const b0 = data[at + 2];
    const mask = new Uint8Array(w * h);
    const same = (i) => {
      const k = i * 4;
      return Math.abs(data[k] - r0) <= tol && Math.abs(data[k + 1] - g0) <= tol && Math.abs(data[k + 2] - b0) <= tol;
    };
    let count = 0;
    const stack = [sx, sy];
    while (stack.length) {
      const y = stack.pop();
      let x = stack.pop();
      let i = y * w + x;
      if (mask[i] || !same(i)) continue;
      // ir al extremo izquierdo de la fila y recorrerla hacia la derecha
      while (x > 0 && !mask[i - 1] && same(i - 1)) {
        x--;
        i--;
      }
      let up = false;
      let down = false;
      while (x < w && !mask[i] && same(i)) {
        mask[i] = 1;
        count++;
        if (y > 0) {
          const j = i - w;
          const ok = !mask[j] && same(j);
          if (ok && !up) stack.push(x, y - 1);
          up = ok;
        }
        if (y < h - 1) {
          const j = i + w;
          const ok = !mask[j] && same(j);
          if (ok && !down) stack.push(x, y + 1);
          down = ok;
        }
        x++;
        i++;
      }
    }
    return count ? { mask, count } : null;
  }

  /** La misma zona, un píxel más ancha (4 vecinos). */
  function grow(mask, w, h) {
    const out = mask.slice();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!mask[i]) continue;
        if (x > 0) out[i - 1] = 1;
        if (x < w - 1) out[i + 1] = 1;
        if (y > 0) out[i - w] = 1;
        if (y < h - 1) out[i + w] = 1;
      }
    }
    return out;
  }

  /* Direcciones en el sentido de las agujas del reloj (y crece hacia abajo): 0 este, 1 sur, 2 oeste, 3 norte */
  const DX = [1, 0, -1, 0];
  const DY = [0, 1, 0, -1];

  /**
   * Bordes de la zona como anillos de vértices [x, y, x, y, …] sobre la rejilla de píxeles.
   * Cada tramo de borde se orienta con la zona a su derecha; en un vértice donde se tocan en diagonal
   * dos zonas, se gira hacia la zona para no mezclarlas.
   */
  function trace(mask, w, h) {
    const W = w + 1;
    const first = new Int32Array(W * (h + 1)).fill(-1);
    const second = new Map();
    const from = [];
    const dir = [];
    const add = (x, y, d) => {
      const v = y * W + x;
      const e = from.length;
      from.push(v);
      dir.push(d);
      if (first[v] === -1) first[v] = e;
      else second.set(v, e);
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!mask[y * w + x]) continue;
        if (y === 0 || !mask[(y - 1) * w + x]) add(x, y, 0); // arriba: hacia el este
        if (x === w - 1 || !mask[y * w + x + 1]) add(x + 1, y, 1); // derecha: hacia el sur
        if (y === h - 1 || !mask[(y + 1) * w + x]) add(x + 1, y + 1, 2); // abajo: hacia el oeste
        if (x === 0 || !mask[y * w + x - 1]) add(x, y + 1, 3); // izquierda: hacia el norte
      }
    }
    const used = new Uint8Array(from.length);
    const rings = [];
    for (let e0 = 0; e0 < from.length; e0++) {
      if (used[e0]) continue;
      const ring = [];
      let e = e0;
      while (e !== -1 && !used[e]) {
        used[e] = 1;
        const v = from[e];
        const x = v % W;
        const y = (v - x) / W;
        ring.push(x, y);
        const nx = x + DX[dir[e]];
        const ny = y + DY[dir[e]];
        const nv = ny * W + nx;
        // siguiente tramo: primero a la derecha, luego recto, luego a la izquierda
        let next = -1;
        const cands = [first[nv], second.get(nv)];
        for (const turn of [1, 0, 3]) {
          const want = (dir[e] + turn) % 4;
          const hit = cands.find((c) => c !== undefined && c !== -1 && !used[c] && dir[c] === want);
          if (hit !== undefined) {
            next = hit;
            break;
          }
        }
        e = next;
      }
      if (ring.length >= 6) rings.push(ring);
    }
    return rings;
  }

  /** Quita los vértices que están en línea recta entre sus vecinos. */
  function dropCollinear(ring) {
    const n = ring.length / 2;
    if (n < 4) return ring;
    const out = [];
    for (let i = 0; i < n; i++) {
      const px = ring[((i + n - 1) % n) * 2];
      const py = ring[((i + n - 1) % n) * 2 + 1];
      const x = ring[i * 2];
      const y = ring[i * 2 + 1];
      const nx = ring[((i + 1) % n) * 2];
      const ny = ring[((i + 1) % n) * 2 + 1];
      if ((x - px) * (ny - y) !== (y - py) * (nx - x)) out.push(x, y);
    }
    return out;
  }

  /** Ramer–Douglas–Peucker sobre una línea abierta de índices [a..b], sin recursión. */
  function simplifyOpen(pts, a, b, eps, keep) {
    const stack = [a, b];
    while (stack.length) {
      const hi = stack.pop();
      const lo = stack.pop();
      if (hi <= lo + 1) continue;
      const ax = pts[lo * 2];
      const ay = pts[lo * 2 + 1];
      const bx = pts[hi * 2];
      const by = pts[hi * 2 + 1];
      const dx = bx - ax;
      const dy = by - ay;
      const len = Math.hypot(dx, dy) || 1;
      let best = -1;
      let far = 0;
      for (let i = lo + 1; i < hi; i++) {
        const d = Math.abs((pts[i * 2] - ax) * dy - (pts[i * 2 + 1] - ay) * dx) / len;
        if (d > far) {
          far = d;
          best = i;
        }
      }
      if (best !== -1 && far > eps) {
        keep[best] = 1;
        stack.push(lo, best, best, hi);
      }
    }
  }

  /** Simplifica un anillo cerrado. Conserva al menos 3 vértices. */
  function simplify(ring, eps) {
    const base = dropCollinear(ring);
    const n = base.length / 2;
    if (n <= 4) return base;
    // se parte por el vértice más lejano del primero, para que ninguno de los dos extremos sea un punto arbitrario
    let far = 0;
    let farD = -1;
    for (let i = 1; i < n; i++) {
      const d = Math.hypot(base[i * 2] - base[0], base[i * 2 + 1] - base[1]);
      if (d > farD) {
        farD = d;
        far = i;
      }
    }
    const keep = new Uint8Array(n);
    keep[0] = 1;
    keep[far] = 1;
    simplifyOpen(base, 0, far, eps, keep);
    // segunda mitad: del lejano al primero (cerrando el anillo)
    const second = [];
    for (let i = far; i < n; i++) second.push(base[i * 2], base[i * 2 + 1]);
    second.push(base[0], base[1]);
    const keep2 = new Uint8Array(second.length / 2);
    keep2[0] = 1;
    keep2[keep2.length - 1] = 1;
    simplifyOpen(second, 0, keep2.length - 1, eps, keep2);
    const out = [];
    for (let i = 0; i < n; i++) if (i <= far ? keep[i] : keep2[i - far]) out.push(base[i * 2], base[i * 2 + 1]);
    return out.length >= 6 ? out : base.slice(0, 6);
  }

  /** Superficie del anillo (valor absoluto). */
  function area(ring) {
    let s = 0;
    const n = ring.length / 2;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      s += ring[i * 2] * ring[j * 2 + 1] - ring[j * 2] * ring[i * 2 + 1];
    }
    return Math.abs(s) / 2;
  }

  /**
   * Anillos listos para guardar: simplificados, sin motas diminutas y con un tope de puntos y de anillos.
   * Devuelve null si la zona es demasiado complicada para caber en el tope.
   */
  function rings(mask, w, h, limits) {
    const maxPoints = (limits && limits.points) || 3000;
    const maxRings = (limits && limits.rings) || 60;
    const raw = trace(mask, w, h);
    let eps = 0.9;
    for (let attempt = 0; attempt < 8; attempt++, eps *= 1.6) {
      let list = raw.map((r) => simplify(r, eps)).filter((r) => r.length >= 6 && area(r) >= 3);
      list.sort((a, b) => area(b) - area(a));
      list = list.slice(0, maxRings);
      const points = list.reduce((n, r) => n + r.length / 2, 0);
      if (list.length && points <= maxPoints) return list;
    }
    return null;
  }

  /** ¿Está el punto dentro de la zona? Regla par-impar sobre todos los anillos. */
  function contains(ringList, x, y) {
    let inside = false;
    ringList.forEach((r) => {
      const n = r.length / 2;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const xi = r[i * 2];
        const yi = r[i * 2 + 1];
        const xj = r[j * 2];
        const yj = r[j * 2 + 1];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
    });
    return inside;
  }

  /** Texto de trazado SVG (y Path2D) de una zona. */
  function pathData(ringList) {
    return ringList
      .map((r) => {
        let d = 'M' + r[0] + ' ' + r[1];
        for (let i = 2; i < r.length; i += 2) d += 'L' + r[i] + ' ' + r[i + 1];
        return d + 'Z';
      })
      .join('');
  }

  Z.drawFill = { flood, grow, trace, simplify, rings, contains, pathData, area };
})();
