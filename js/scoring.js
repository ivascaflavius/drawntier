// scoring.js
// Turns a drawing into a score. The same for mouse, finger and pen.

import {
  bbox, clamp01, cleanRing, fitTransform, meanDistanceToOutline, polygonArea, resampleClosed, smoothClosed,
} from './geometry.js';

/* ---------- Scoring weights & thresholds (tune these) ---------- */
export const SCORE_WEIGHT_IOU = 0.55;      // weight of the overlap (IoU) component
export const SCORE_WEIGHT_BOUNDARY = 0.45; // weight of the outline-distance component
export const IOU_ZERO = 0.50;              // IoU at or below this earns 0 for the overlap part
export const IOU_FULL = 0.95;              // IoU at or above this earns full overlap marks
// Outline distance is measured as a fraction of the real shape's bounding-box diagonal,
// so long thin countries (Chile, Norway) aren't punished for small sideways offsets.
export const BOUNDARY_FULL = 0.005;        // mean symmetric outline distance for full marks
export const BOUNDARY_ZERO = 0.065;        // ... and for zero marks
// Thin shapes make IoU collapse even for decent drawings, so the IoU weight is scaled down
// for countries less compact than this (Polsby–Popper 4πA/P²; a circle is 1, France ≈ 0.5, Chile ≈ 0.09).
export const COMPACTNESS_REF = 0.45;
export const RASTER_SIZE = 128;            // IoU raster resolution (128×128)
export const STATS_RASTER_SIZE = 256;      // raster used to measure area & centroid
export const RESAMPLE_POINTS = 256;        // every outline is resampled to this many evenly spaced points
export const SMOOTH_PASSES = 2;            // light [1,2,1] smoothing passes on every drawing

/* ---------- Guess the Shape scoring ---------- */
export const GUESS_FULL_SECONDS = 5;       // a correct answer within this time scores 100
export const GUESS_POINTS_PER_SECOND = 2;  // then loses this many points per extra second...
export const GUESS_MIN_CORRECT = 50;       // ...down to this floor. Wrong answers score 0.
export const GUESS_CHOICES = 4;

/* ---------- Invalid-drawing detection ---------- */
export const MIN_INPUT_POINTS = 8;         // fewer raw points than this → invalid
export const MIN_EXTENT = 0.06;            // drawing's larger side as a fraction of the canvas
export const MIN_FILL_RATIO = 0.05;        // enclosed area / bounding-box area (catches straight lines)
export const ONE_STROKE_MIN_LENGTH = 0.12; // One Stroke: shorter strokes are treated as accidental taps

export const MEMORISE_SECONDS = 3;            // "Memorise first": the outline is shown this long

/* ---------- Rasterisation (offscreen canvas) ---------- */
const rasterContexts = {};
function rasterMaskCanvas(poly, size, t) {
  let ctx = rasterContexts[size];
  if (!ctx) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    ctx = rasterContexts[size] = c.getContext('2d', { willReadFrequently: true });
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, size, size);
  ctx.beginPath();
  for (let i = 0; i < poly.length; i++) {
    const x = poly[i][0] * t.scale + t.ox, y = poly[i][1] * t.scale + t.oy;
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = '#000';
  ctx.fill('nonzero');
  const data = ctx.getImageData(0, 0, size, size).data;
  const mask = new Uint8Array(size * size);
  for (let i = 0, j = 3; i < mask.length; i++, j += 4) mask[i] = data[j] >= 128 ? 1 : 0;
  return mask;
}
let rasterMask = rasterMaskCanvas;
/** The tests have no canvas, so they bring their own way of filling a shape. */
export const setRasterMask = (fn) => { rasterMask = fn; };

/** Area and centroid measured on a raster, so self-overlapping scribbles are handled the same way as the IoU. */
export function shapeStats(poly) {
  const b = bbox(poly);
  if (!(Math.max(b.w, b.h) > 0)) return null;
  const S = STATS_RASTER_SIZE;
  const t = fitTransform(b, S, 2);
  const mask = rasterMask(poly, S, t);
  let n = 0, sx = 0, sy = 0;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      if (mask[y * S + x]) { n++; sx += x + 0.5; sy += y + 0.5; }
    }
  }
  if (!n) return { area: 0, cx: 0, cy: 0, bbox: b };
  return { area: n / (t.scale * t.scale), cx: (sx / n - t.ox) / t.scale, cy: (sy / n - t.oy) / t.scale, bbox: b };
}

/** Translate to centroid and scale to unit area. */
export function normalizeShape(poly, st) {
  const k = 1 / Math.sqrt(st.area);
  return poly.map((p) => [(p[0] - st.cx) * k, (p[1] - st.cy) * k]);
}

export function intersectionOverUnion(A, B) {
  const t = fitTransform(bbox(A.concat(B)), RASTER_SIZE, 2);
  const ma = rasterMask(A, RASTER_SIZE, t), mb = rasterMask(B, RASTER_SIZE, t);
  let inter = 0, union = 0;
  for (let i = 0; i < ma.length; i++) {
    if (ma[i] && mb[i]) inter++;
    if (ma[i] || mb[i]) union++;
  }
  return union ? inter / union : 0;
}

export function prepareCountry(country) {
  if (!country.norm) {
    const st = shapeStats(country.shape);
    country.norm = normalizeShape(country.shape, st);
    country.frame = { cx: st.cx, cy: st.cy, k: 1 / Math.sqrt(st.area) };
    country.normSamples = resampleClosed(country.norm, RESAMPLE_POINTS);
    const b = bbox(country.norm);
    country.diag = Math.hypot(b.w, b.h);
    let perimeter = 0;
    const R = country.norm;
    for (let i = 0; i < R.length; i++) {
      const p = R[i], q = R[(i + 1) % R.length];
      perimeter += Math.hypot(q[0] - p[0], q[1] - p[1]);
    }
    country.compactness = (4 * Math.PI * Math.abs(polygonArea(R))) / (perimeter * perimeter);
  }
  return country;
}

/** Strokes are arrays of [x, y] in canvas-relative units (0..1). They are joined in order and closed. */
export function processDrawing(strokes) {
  const raw = cleanRing([].concat(...strokes));
  if (!raw.length) return { error: 'empty' };
  if (raw.length < MIN_INPUT_POINTS) return { error: 'tooFew' };
  const b = bbox(raw);
  if (Math.max(b.w, b.h) < MIN_EXTENT) return { error: 'tooSmall' };
  const pts = smoothClosed(resampleClosed(raw, RESAMPLE_POINTS), SMOOTH_PASSES);
  if (pts.length < 3) return { error: 'tooFew' };
  return { pts };
}

export function scoreDrawing(strokes, country) {
  prepareCountry(country);
  const pr = processDrawing(strokes);
  if (pr.error) return { score: 0, error: pr.error, P: null };
  const st = shapeStats(pr.pts);
  if (!st || st.area <= 0 || st.area / Math.max(st.bbox.w * st.bbox.h, 1e-12) < MIN_FILL_RATIO) {
    return { score: 0, error: 'flat', P: null };
  }
  const P = normalizeShape(pr.pts, st);
  const R = country.norm;
  const iou = intersectionOverUnion(P, R);
  // Symmetric: drawing → real catches wild excursions, real → drawing catches missing parts.
  const dist = (meanDistanceToOutline(P, R) + meanDistanceToOutline(country.normSamples, P)) / 2 / country.diag;
  const iouPart = clamp01((iou - IOU_ZERO) / (IOU_FULL - IOU_ZERO));
  const boundaryPart = clamp01((BOUNDARY_ZERO - dist) / (BOUNDARY_ZERO - BOUNDARY_FULL));
  const wIou = SCORE_WEIGHT_IOU * clamp01(country.compactness / COMPACTNESS_REF);
  const score = Math.round(100 * (wIou * iouPart + SCORE_WEIGHT_BOUNDARY * boundaryPart) /
    (wIou + SCORE_WEIGHT_BOUNDARY));
  return { score, iou, dist, iouPart, boundaryPart, P, error: null };
}

export function scoreGuess(correct, seconds) {
  if (!correct) return 0;
  const extra = Math.max(0, seconds - GUESS_FULL_SECONDS);
  return Math.max(GUESS_MIN_CORRECT, Math.round(100 - extra * GUESS_POINTS_PER_SECOND));
}

/** Compact copy of a drawing for the atlas: 64 points, 3 decimals. */
export function thumbOf(P) {
  return resampleClosed(P, 64).map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]);
}
