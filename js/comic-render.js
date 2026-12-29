/* ==========================================================================
   Zeus · dibujo de las páginas de historieta
   Convierte una página (ver comic.js) en un SVG. Lo usan el editor, la impresión y la
   descarga como imagen, así que todo se ve igual en los tres sitios.
   ========================================================================== */
(function () {
  'use strict';

  const Z = (window.Zeus = window.Zeus || {});
  const NS = 'http://www.w3.org/2000/svg';
  const INK = '#111111';
  const PAD = 14;

  function svg(tag, attrs, children) {
    const el = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach((k) => {
      const v = attrs[k];
      if (v !== null && v !== undefined && v !== false) el.setAttribute(k, v === true ? '' : String(v));
    });
    (children || []).forEach((c) => c && el.append(c));
    return el;
  }

  const fontCss = (id) => (Z.comic.FONTS.find((f) => f.id === id) || Z.comic.FONTS[0]).css;

  /* ---------- Texto de los globos ---------- */

  let measureCtx = null;
  function measure(el) {
    if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
    measureCtx.font = (el.b ? 'bold ' : '') + el.size + 'px ' + fontCss(el.f);
    return (s) => measureCtx.measureText(s).width;
  }

  /** Ancho del texto dentro de cada forma: en un óvalo cabe menos que en un recuadro. */
  const innerWidth = (el) => (el.k === 'caja' || el.k === 'texto' ? el.w - 2 * PAD : el.w * 0.76);
  const innerHeight = (el) => (el.k === 'caja' || el.k === 'texto' ? el.h - 2 * PAD : el.h * 0.7);

  /** Parte el texto en líneas que caben en el globo. */
  function lines(el) {
    const width = Math.max(20, innerWidth(el));
    const w = measure(el);
    const out = [];
    String(el.text || '').split('\n').forEach((para) => {
      const words = para.split(/\s+/).filter(Boolean);
      if (!words.length) return out.push('');
      let line = '';
      words.forEach((word) => {
        const test = line ? line + ' ' + word : word;
        if (line && w(test) > width) {
          out.push(line);
          line = word;
        } else {
          line = test;
        }
      });
      out.push(line);
    });
    return out;
  }

  const lineHeight = (el) => Math.round(el.size * 1.2);

  /** Si el texto no cabe, el globo crece hacia abajo (nunca se encoge solo). Devuelve true si cambió. */
  function fitBalloon(el) {
    const need = lines(el).length * lineHeight(el);
    const have = innerHeight(el);
    if (need <= have) return false;
    const factor = el.k === 'caja' || el.k === 'texto' ? 1 : 0.7;
    el.h = Math.min(6000, Math.ceil(need / factor + (factor === 1 ? 2 * PAD : 0)) + 2);
    return true;
  }

  const luminance = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  };

  /* ---------- Formas de globo ---------- */

  const fillOf = (el) => el.fill || (el.k === 'caja' ? '#fff3a3' : '#ffffff');

  function tailTip(el) {
    return el.tail || { x: el.x + el.w * 0.3, y: el.y + el.h + Math.max(40, el.h * 0.35) };
  }

  function speech(el, dash) {
    const cx = el.x + el.w / 2;
    const cy = el.y + el.h / 2;
    const rx = el.w / 2;
    const ry = el.h / 2;
    const fill = fillOf(el);
    const common = { fill, stroke: INK, 'stroke-width': 3, 'stroke-dasharray': dash ? '10 7' : null };
    const nodes = [svg('ellipse', Object.assign({ cx, cy, rx, ry }, common))];
    const tip = tailTip(el);
    const inside = Math.pow((tip.x - cx) / rx, 2) + Math.pow((tip.y - cy) / ry, 2) < 1;
    if (!inside) {
      const a = Math.atan2((tip.y - cy) / ry, (tip.x - cx) / rx);
      const at = (t) => [cx + rx * Math.cos(t), cy + ry * Math.sin(t)];
      const [x1, y1] = at(a - 0.24);
      const [x2, y2] = at(a + 0.24);
      nodes.push(
        svg('path', { d: 'M' + x1 + ' ' + y1 + 'L' + tip.x + ' ' + tip.y + 'L' + x2 + ' ' + y2 + 'L' + cx + ' ' + cy + 'Z', fill, stroke: 'none' }),
        svg('path', { d: 'M' + x1 + ' ' + y1 + 'L' + tip.x + ' ' + tip.y + 'L' + x2 + ' ' + y2, fill: 'none', stroke: INK, 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-dasharray': dash ? '10 7' : null })
      );
    }
    return nodes;
  }

  function thought(el) {
    const cx = el.x + el.w / 2;
    const cy = el.y + el.h / 2;
    const rx = el.w / 2 - 6;
    const ry = el.h / 2 - 6;
    const n = 12;
    const pt = (i) => [cx + rx * Math.cos((i / n) * 2 * Math.PI), cy + ry * Math.sin((i / n) * 2 * Math.PI)];
    const chord = (2 * Math.PI * Math.max(rx, ry) * 0.9) / n;
    let d = 'M' + pt(0).join(' ');
    for (let i = 1; i <= n; i++) d += 'A' + chord * 0.62 + ' ' + chord * 0.62 + ' 0 0 1 ' + pt(i % n).join(' ');
    const fill = fillOf(el);
    const nodes = [svg('path', { d: d + 'Z', fill, stroke: INK, 'stroke-width': 3, 'stroke-linejoin': 'round' })];
    const tip = tailTip(el);
    const dx = tip.x - cx;
    const dy = tip.y - cy;
    const len = Math.hypot(dx, dy) || 1;
    const start = Math.min(1, (Math.min(rx, ry) + 14) / len * 1.0);
    [[0.0, 15], [0.45, 10], [0.9, 6]].forEach(([t, r]) => {
      const edge = Math.hypot(dx * start, dy * start);
      const dist = Math.min(len, edge + 8 + (len - edge) * t);
      nodes.push(svg('circle', { cx: cx + (dx / len) * dist, cy: cy + (dy / len) * dist, r, fill, stroke: INK, 'stroke-width': 3 }));
    });
    return nodes;
  }

  function shout(el) {
    const cx = el.x + el.w / 2;
    const cy = el.y + el.h / 2;
    const spikes = 16;
    const pts = [];
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 ? 0.74 : 1;
      const a = (i / (spikes * 2)) * 2 * Math.PI;
      pts.push((cx + (el.w / 2) * r * Math.cos(a)).toFixed(1) + ',' + (cy + (el.h / 2) * r * Math.sin(a)).toFixed(1));
    }
    return [svg('polygon', { points: pts.join(' '), fill: fillOf(el), stroke: INK, 'stroke-width': 3, 'stroke-linejoin': 'miter' })];
  }

  function box(el) {
    return [svg('rect', { x: el.x, y: el.y, width: el.w, height: el.h, rx: 4, fill: fillOf(el), stroke: INK, 'stroke-width': 3 })];
  }

  function balloon(el) {
    const shape = { habla: () => speech(el, false), susurro: () => speech(el, true), pensar: () => thought(el), grito: () => shout(el), caja: () => box(el), texto: () => [] }[el.k];
    const nodes = shape ? shape() : [];
    const textColor = el.k === 'texto' ? el.fill || INK : luminance(fillOf(el)) < 0.45 ? '#ffffff' : INK;
    const ls = lines(el);
    const lh = lineHeight(el);
    const cx = el.x + el.w / 2;
    const top = el.y + el.h / 2 - (ls.length * lh) / 2;
    nodes.push(
      svg(
        'text',
        { 'text-anchor': 'middle', 'font-size': el.size, 'font-family': fontCss(el.f), 'font-weight': el.b ? 700 : 400, fill: textColor },
        ls.map((line, i) => {
          const t = svg('tspan', { x: cx, y: top + i * lh + el.size * 0.95 });
          t.textContent = line || ' ';
          return t;
        })
      )
    );
    return nodes;
  }

  /* ---------- Viñetas e imágenes ---------- */

  function picture(el, ctx, clipId, slice) {
    const data = el.img && ctx.images.get(el.img);
    if (!data) {
      if (!el.img) return null;
      const g = svg('g', null, [svg('rect', { x: el.x, y: el.y, width: el.w, height: el.h, fill: '#e5e7eb' })]);
      const t = svg('text', { x: el.x + el.w / 2, y: el.y + el.h / 2, 'text-anchor': 'middle', 'font-size': 22, fill: '#6b7280', 'font-family': fontCss('sans') });
      t.textContent = 'Imagen no disponible';
      g.append(t);
      return g;
    }
    return svg('image', { x: el.x, y: el.y, width: el.w, height: el.h, href: data, preserveAspectRatio: slice ? 'xMidYMid slice' : 'xMidYMid meet', 'clip-path': clipId ? 'url(#' + clipId + ')' : null });
  }

  /** Un elemento como grupo SVG con su id, para encontrarlo al seleccionar. */
  function buildEl(el, ctx) {
    const g = svg('g', { 'data-id': el.id, 'data-t': el.t });
    if (el.t === 'p') {
      const clipId = 'cp-' + ctx.uid + '-' + el.id;
      g.append(svg('clipPath', { id: clipId }, [svg('rect', { x: el.x, y: el.y, width: el.w, height: el.h })]));
      g.append(svg('rect', { x: el.x, y: el.y, width: el.w, height: el.h, fill: el.bg || '#ffffff' }));
      const pic = picture(el, ctx, clipId, el.fit !== 'contain');
      if (pic) g.append(pic);
      if (el.bw > 0) g.append(svg('rect', { x: el.x, y: el.y, width: el.w, height: el.h, fill: 'none', stroke: INK, 'stroke-width': el.bw, 'stroke-linejoin': 'miter' }));
    } else if (el.t === 'i') {
      const pic = picture(el, ctx, null, false);
      if (pic) g.append(pic);
    } else if (el.t === 'b') {
      // Un globo sin color de fondo propio queda detrás de su texto; la zona de toque es la caja entera
      g.append(svg('rect', { x: el.x, y: el.y, width: el.w, height: el.h, fill: 'transparent' }));
      balloon(el).forEach((n) => g.append(n));
    }
    return g;
  }

  const pathOf = (p) => {
    const pts = p.length === 2 ? p.concat(p) : p;
    let d = 'M' + pts[0] + ' ' + pts[1];
    for (let i = 2; i < pts.length; i += 2) d += 'L' + pts[i] + ' ' + pts[i + 1];
    return d;
  };

  function inkNode(s) {
    return svg('path', { d: pathOf(s.p), fill: 'none', stroke: s.c || INK, 'stroke-width': s.w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'cm-ink-stroke' });
  }

  const newUid = () => Math.random().toString(36).slice(2, 7);

  /**
   * La página completa: fondo, viñetas e imágenes, dibujo y, encima, los globos.
   * ctx: { size: {w, h}, images: Map id → data URL, uid }
   */
  function buildPage(page, ctx) {
    const c = Object.assign({ uid: newUid() }, ctx);
    const root = svg('svg', { xmlns: NS, viewBox: '0 0 ' + c.size.w + ' ' + c.size.h, class: 'cm-page', role: 'img' });
    root.append(svg('rect', { x: 0, y: 0, width: c.size.w, height: c.size.h, fill: '#ffffff', 'data-bg': '1' }));
    const under = svg('g', { class: 'cm-under' });
    const ink = svg('g', { class: 'cm-ink' });
    const over = svg('g', { class: 'cm-over' });
    page.els.forEach((el) => (el.t === 'b' ? over : under).append(buildEl(el, c)));
    page.ink.forEach((s) => ink.append(inkNode(s)));
    root.append(under, ink, over);
    return root;
  }

  /** La página como imagen PNG (Blob). */
  function toPng(page, ctx, scale) {
    return new Promise((resolve, reject) => {
      const node = buildPage(page, ctx);
      const w = Math.round(ctx.size.w * (scale || 1.5));
      const h = Math.round(ctx.size.h * (scale || 1.5));
      node.setAttribute('width', w);
      node.setAttribute('height', h);
      const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(node)], { type: 'image/svg+xml;charset=utf-8' }));
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const g = canvas.getContext('2d');
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, w, h);
        g.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No se pudo crear la imagen.'))), 'image/png');
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('No se pudo dibujar la página.'));
      };
      img.src = url;
    });
  }

  /** Carga las imágenes que usa un conjunto de páginas: Map id → data URL. */
  async function loadImages(pages) {
    const ids = new Set();
    pages.forEach((p) => p.els.forEach((e) => e.img && ids.add(e.img)));
    const map = new Map();
    for (const id of ids) {
      const data = await Z.booksDb.getImage(id);
      if (data) map.set(id, data);
    }
    return map;
  }

  Z.comicRender = { svg, buildPage, buildEl, inkNode, pathOf, lines, lineHeight, fitBalloon, tailTip, toPng, loadImages, fontCss, newUid, INK };
})();
