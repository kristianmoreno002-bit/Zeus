#!/usr/bin/env node
/* ==========================================================================
   Zeus · generador de las paletas de fondo (css/themes.css)

   Uso:  node tools/make-themes.js

   Cada paleta se define con un tono (hue) y se derivan de él todos los colores de
   superficie, texto y acento, tanto para el modo claro como para el oscuro. El
   script comprueba el contraste (WCAG) de cada par importante y ajusta el acento
   y los grises hasta que cumplen; si algo no se puede cumplir, falla en vez de
   generar un archivo con colores ilegibles.

   Para añadir una paleta: agrégala a PALETTES, ejecuta el script y añade su id a
   `Z.theme.palettes` en js/boot-theme.js.
   Este archivo no lo usa el sitio: solo sirve para regenerar css/themes.css.
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');

// s: factor de saturación (1 = color pleno, valores bajos = casi gris)
const PALETTES = [
  { id: 'rubi', name: 'Rubí', h: 352, s: 1 },
  { id: 'atardecer', name: 'Atardecer', h: 22, s: 1 },
  { id: 'bosque', name: 'Bosque', h: 146, s: 0.85 },
  { id: 'oceano', name: 'Océano', h: 191, s: 0.95 },
  { id: 'amatista', name: 'Amatista', h: 268, s: 0.95 },
  { id: 'rosa', name: 'Rosa', h: 330, s: 0.95 },
  { id: 'grafito', name: 'Grafito', h: 225, s: 0.14 },
];

/* ---------- Color ---------- */
function hsl(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const hex = (v) => Math.round(v * 255).toString(16).padStart(2, '0');
  return '#' + hex(f(0)) + hex(f(8)) + hex(f(4));
}
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** Mueve la luminosidad en pasos hasta que `ok(color)` se cumple. */
function search(make, from, to, step, ok) {
  for (let l = from; step > 0 ? l <= to : l >= to; l += step) {
    const c = make(l);
    if (ok(c)) return c;
  }
  throw new Error('No se encontró un color que cumpla el contraste');
}

/* ---------- Derivación ---------- */
function light(p) {
  const S = (v) => Math.min(100, v * p.s);
  const bg = hsl(p.h, S(32), 95);
  const surface = hsl(p.h, S(30), 99);
  const surface2 = hsl(p.h, S(30), 90);
  const surface3 = hsl(p.h, S(30), 97);
  const ink = hsl(p.h, S(45), 13);
  const ink2 = search((l) => hsl(p.h, S(20), l), 36, 10, -1, (c) => contrast(c, surface2) >= 6);
  const ink3 = search((l) => hsl(p.h, S(16), l), 44, 10, -1, (c) => contrast(c, surface2) >= 4.6);
  const accent = search((l) => hsl(p.h, S(68), l), 50, 15, -1, (c) => contrast(c, surface2) >= 4.8 && contrast('#ffffff', c) >= 4.8);
  const accentSoft = hsl(p.h, S(70), 92);
  const stormInk2 = search((l) => hsl(p.h, S(28), l), 62, 95, 1, (c) => contrast(c, hsl(p.h, S(50), 15)) >= 5.5 && contrast(c, hsl(p.h, S(42), 22)) >= 4.6);
  return {
    '--bg': bg, '--surface': surface, '--surface-2': surface2, '--surface-3': surface3,
    '--line': hsl(p.h, S(24), 84), '--line-strong': hsl(p.h, S(18), 68),
    '--ink': ink, '--ink-2': ink2, '--ink-3': ink3,
    '--storm': hsl(p.h, S(50), 15), '--storm-2': hsl(p.h, S(42), 22), '--storm-ink': hsl(p.h, S(60), 95), '--storm-ink-2': stormInk2,
    '--accent': accent, '--accent-ink': '#ffffff', '--accent-soft': accentSoft, '--focus': accent,
    '--primary': ink, '--primary-ink': '#ffffff', '--primary-hover': hsl(p.h, S(36), 28),
    '--neutral': ink3,
    '--shadow-pop': '0 18px 50px ' + rgba(hsl(p.h, S(50), 12), 0.3),
    '--shadow-lift': '0 8px 24px ' + rgba(hsl(p.h, S(50), 12), 0.18),
  };
}

function dark(p) {
  const S = (v) => Math.min(100, v * p.s);
  const bg = hsl(p.h, S(45), 8);
  const surface = hsl(p.h, S(40), 12);
  const surface2 = hsl(p.h, S(36), 17);
  const surface3 = hsl(p.h, S(42), 10);
  const ink = hsl(p.h, S(55), 95);
  const ink2 = search((l) => hsl(p.h, S(28), l), 70, 92, 1, (c) => contrast(c, surface2) >= 7);
  const ink3 = search((l) => hsl(p.h, S(20), l), 56, 90, 1, (c) => contrast(c, surface2) >= 4.8);
  const accent = search((l) => hsl(p.h, S(92), l), 62, 90, 1, (c) => contrast(c, surface2) >= 6 && contrast(bg, c) >= 6);
  const accentSoft = hsl(p.h, S(48), 22);
  return {
    '--bg': bg, '--surface': surface, '--surface-2': surface2, '--surface-3': surface3,
    '--line': hsl(p.h, S(30), 23), '--line-strong': hsl(p.h, S(26), 34),
    '--ink': ink, '--ink-2': ink2, '--ink-3': ink3,
    '--storm': hsl(p.h, S(55), 5), '--storm-2': hsl(p.h, S(45), 12), '--storm-ink': hsl(p.h, S(60), 95), '--storm-ink-2': search((l) => hsl(p.h, S(28), l), 62, 95, 1, (c) => contrast(c, hsl(p.h, S(55), 5)) >= 5.5 && contrast(c, hsl(p.h, S(45), 12)) >= 4.6),
    '--accent': accent, '--accent-ink': bg, '--accent-soft': accentSoft, '--focus': accent,
    '--primary': ink, '--primary-ink': bg, '--primary-hover': '#ffffff',
    '--neutral': hsl(p.h, S(22), 60),
    '--shadow-pop': '0 18px 50px rgba(0, 0, 0, 0.6)',
    '--shadow-lift': '0 8px 24px rgba(0, 0, 0, 0.45)',
  };
}

function rgba(hex, a) {
  return 'rgba(' + [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ') + ', ' + a + ')';
}

/* ---------- Comprobación de contraste ---------- */
const PAIRS = [
  ['--ink', '--bg', 7], ['--ink', '--surface', 7], ['--ink', '--surface-2', 7],
  ['--ink-2', '--surface', 4.5], ['--ink-2', '--surface-2', 4.5],
  ['--ink-3', '--bg', 4.5], ['--ink-3', '--surface', 4.5], ['--ink-3', '--surface-2', 4.5],
  ['--accent', '--bg', 4.5], ['--accent', '--surface', 4.5], ['--accent', '--surface-2', 4.5], ['--accent', '--accent-soft', 4.5],
  ['--accent-ink', '--accent', 4.5], ['--primary-ink', '--primary', 7],
  ['--storm-ink', '--storm', 7], ['--storm-ink', '--storm-2', 7], ['--storm-ink-2', '--storm', 4.5], ['--storm-ink-2', '--storm-2', 4.5],
];

function verify(name, mode, t) {
  const failures = [];
  PAIRS.forEach(([a, b, min]) => {
    const r = contrast(t[a], t[b]);
    if (r < min) failures.push(a + ' sobre ' + b + ': ' + r.toFixed(2) + ' (mínimo ' + min + ')');
  });
  if (failures.length) throw new Error(name + ' (' + mode + '):\n  ' + failures.join('\n  '));
  return Math.min.apply(null, PAIRS.map(([a, b]) => contrast(t[a], t[b])));
}

/* ---------- Salida ---------- */
const block = (selector, tokens) => selector + ' {\n' + Object.keys(tokens).map((k) => '  ' + k + ': ' + tokens[k] + ';').join('\n') + '\n}\n';

let css = `/* ==========================================================================
   Zeus · paletas de fondo (GENERADO por tools/make-themes.js: no editar a mano)
   Cada paleta tiene su versión clara y su versión oscura. Se activan con
   <html data-palette="id"> y se combinan con data-theme="light|dark".
   Sin data-palette se usa la paleta «Tormenta» de tokens.css.
   ========================================================================== */

`;
const report = [];
PALETTES.forEach((p) => {
  const l = light(p), d = dark(p);
  report.push(p.name.padEnd(10) + ' claro ' + verify(p.name, 'claro', l).toFixed(2) + ' · oscuro ' + verify(p.name, 'oscuro', d).toFixed(2) + ' (peor par)');
  css += '/* ' + p.name + ' */\n';
  css += block(':root[data-palette="' + p.id + '"][data-theme="light"]', l) + '\n';
  css += block(':root[data-palette="' + p.id + '"][data-theme="dark"]', d) + '\n';
  // Muestra de la paleta en Ajustes
  ['light', 'dark'].forEach((mode) => {
    const t = mode === 'light' ? l : d;
    css += ':root[data-theme="' + mode + '"] .pal-card[data-pal="' + p.id + '"] { --pv-storm: ' + t['--storm'] + '; --pv-bg: ' + t['--bg'] + '; --pv-surface: ' + t['--surface'] + '; --pv-accent: ' + t['--accent'] + '; }\n';
  });
  css += '\n';
});
// La paleta por defecto (tokens.css) también necesita su muestra
css += '/* Tormenta (por defecto) */\n';
css += ':root[data-theme="light"] .pal-card[data-pal="tormenta"] { --pv-storm: #111735; --pv-bg: #edf1f7; --pv-surface: #ffffff; --pv-accent: #2b52d6; }\n';
css += ':root[data-theme="dark"] .pal-card[data-pal="tormenta"] { --pv-storm: #080c1e; --pv-bg: #0d1226; --pv-surface: #151b38; --pv-accent: #8fa8ff; }\n';

fs.writeFileSync(path.join(__dirname, '..', 'css', 'themes.css'), css);
console.log(report.join('\n'));
console.log('css/themes.css generado con ' + PALETTES.length + ' paletas.');
