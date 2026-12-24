// draw.js
// Drawing on canvases, in the colours of the current theme.

import { bbox, fitTransform } from './geometry.js';

const MAX_RATIO = 2; // sharper than this costs time and can't be seen
export const pixelRatio = () => Math.min(window.devicePixelRatio || 1, MAX_RATIO);

/** Canvas colours come from the CSS variables so both themes stay in one place. */
export function readPalette() {
  const cs = getComputedStyle(document.documentElement);
  const v = (n, fallback) => cs.getPropertyValue(n).trim() || fallback;
  return {
    accent: v('--accent', '#ffb547'),
    accentFill: v('--accent-fill', 'rgba(255,181,71,0.18)'),
    accentDim: v('--accent-dim', 'rgba(255,181,71,0.45)'),
    real: v('--real', '#4fd1c5'),
    realFill: v('--real-fill', 'rgba(79,209,197,0.14)'),
    miss: v('--miss', 'rgba(255,107,107,0.45)'),
    extra: v('--extra', 'rgba(150,130,255,0.45)'),
    ink: v('--ink', '#e8edf6'),
    soft: v('--muted', '#8f9cb3'),
    grid: v('--grid', 'rgba(141,154,176,0.08)'),
    paper: v('--canvas-bg', '#0f1828'),
    land: v('--land', 'rgba(141,154,176,0.16)'),
    landEdge: v('--land-edge', 'rgba(141,154,176,0.45)'),
    players: [v('--p1', '#ffb547'), v('--p2', '#5aa9ff'), v('--p3', '#ff6fb5'), v('--p4', '#9bdc4b')],
  };
}

export function withAlpha(color, alpha) {
  // Accepts #rrggbb; anything else is returned unchanged.
  const m = /^#([0-9a-f]{6})$/i.exec(color);
  if (!m) return color;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export function drawGraticule(c, size, pal) {
  c.fillStyle = pal.paper;
  c.fillRect(0, 0, size, size);
  c.strokeStyle = pal.grid;
  c.lineWidth = 1;
  c.beginPath();
  for (let i = 1; i < 8; i++) {
    const v = Math.round((size * i) / 8) + 0.5;
    c.moveTo(v, 0); c.lineTo(v, size);
    c.moveTo(0, v); c.lineTo(size, v);
  }
  c.stroke();
}

export function tracePath(c, pts, t, close = true) {
  c.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const x = pts[i][0] * t.scale + t.ox, y = pts[i][1] * t.scale + t.oy;
    if (i) c.lineTo(x, y); else c.moveTo(x, y);
  }
  if (close) c.closePath();
}

/** Sets a canvas's backing store for its CSS size and returns a context scaled to CSS pixels. */
export function setupCanvas(canvas, size) {
  const r = pixelRatio();
  canvas.width = Math.round(size * r);
  canvas.height = Math.round(size * r);
  canvas.style.width = size + 'px';
  canvas.style.height = size + 'px';
  const c = canvas.getContext('2d');
  c.setTransform(r, 0, 0, r, 0, 0);
  return c;
}

/** Small preview: real outline plus one or more drawings (each [points, colour]). */
export function drawThumb(canvas, size, realNorm, drawings, pal, opts) {
  const c = setupCanvas(canvas, size);
  drawGraticule(c, size, pal);
  const all = drawings.reduce((acc, d) => acc.concat(d[0]), realNorm.slice());
  const t = fitTransform(bbox(all), size, Math.max(4, size * 0.08));
  const lw = Math.max(1.2, size * 0.014);
  c.lineJoin = 'round';
  tracePath(c, realNorm, t);
  c.fillStyle = pal.realFill; c.fill();
  c.lineWidth = lw; c.strokeStyle = pal.real; c.stroke();
  for (const [pts, colour] of drawings) {
    tracePath(c, pts, t);
    if (!(opts && opts.noFill)) { c.fillStyle = withAlpha(colour, 0.16); c.fill(); }
    c.lineWidth = lw; c.strokeStyle = colour; c.stroke();
  }
}

/** The real outline alone, filling a square canvas. Returns the transform it used. */
export function drawOutline(canvas, size, norm, pal, margin = 0.12) {
  if (size <= 0) return null;
  const c = setupCanvas(canvas, size);
  drawGraticule(c, size, pal);
  const t = fitTransform(bbox(norm), size, size * margin);
  c.lineJoin = 'round';
  tracePath(c, norm, t);
  c.fillStyle = pal.realFill;
  c.fill();
  c.lineWidth = Math.max(2.5, size * 0.01);
  c.strokeStyle = pal.real;
  c.stroke();
  return t;
}
