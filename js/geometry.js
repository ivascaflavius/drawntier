// geometry.js
// Shapes as lists of [x, y] points. Pure: no canvas, no page.

export const DEG = Math.PI / 180;
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Remove the antimeridian jump: shift longitudes so consecutive points never differ by >180°. */
export function unwrapRing(ring) {
  const out = [];
  let offset = 0;
  for (let i = 0; i < ring.length; i++) {
    const lon = ring[i][0];
    if (i > 0) {
      const d = lon + offset - out[i - 1][0];
      if (d > 180) offset -= 360;
      else if (d < -180) offset += 360;
    }
    out.push([lon + offset, ring[i][1]]);
  }
  return out;
}

/** Drop the repeated closing vertex and consecutive duplicates. */
export function cleanRing(pts) {
  const out = [];
  for (const p of pts) {
    const q = out[out.length - 1];
    if (!q || q[0] !== p[0] || q[1] !== p[1]) out.push(p);
  }
  if (out.length > 1) {
    const a = out[0], b = out[out.length - 1];
    if (a[0] === b[0] && a[1] === b[1]) out.pop();
  }
  return out;
}

export function polygonArea(pts) {
  let a = 0;
  for (let i = 0, n = pts.length; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

export function polygonCentroid(pts) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, n = pts.length; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    const f = p[0] * q[1] - q[0] * p[1];
    a += f; cx += (p[0] + q[0]) * f; cy += (p[1] + q[1]) * f;
  }
  if (Math.abs(a) < 1e-12) {
    const n = pts.length;
    return [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n];
  }
  return [cx / (3 * a), cy / (3 * a)];
}

export function bbox(pts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

/** Fit a bounding box into a size×size square with a margin, centred. */
export function fitTransform(b, size, margin) {
  const inner = size - 2 * margin;
  const scale = inner / Math.max(b.w, b.h, 1e-9);
  return {
    scale,
    ox: margin + (inner - b.w * scale) / 2 - b.minX * scale,
    oy: margin + (inner - b.h * scale) / 2 - b.minY * scale,
  };
}

/** Evenly spaced points along a closed path (the last→first segment is included). */
export function resampleClosed(pts, n) {
  const m = pts.length;
  if (m < 2) return pts.slice();
  const cum = [0];
  for (let i = 1; i <= m; i++) {
    const a = pts[i - 1], b = pts[i % m];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[m];
  if (!(total > 0)) return [];
  const out = [];
  let seg = 0;
  for (let k = 0; k < n; k++) {
    const d = (k * total) / n;
    while (seg < m - 1 && cum[seg + 1] < d) seg++;
    const a = pts[seg], b = pts[(seg + 1) % m];
    const len = cum[seg + 1] - cum[seg];
    const t = len > 0 ? (d - cum[seg]) / len : 0;
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

/** Light circular [1,2,1]/4 smoothing. */
export function smoothClosed(pts, passes) {
  let cur = pts;
  const n = pts.length;
  for (let p = 0; p < passes; p++) {
    const next = new Array(n);
    for (let i = 0; i < n; i++) {
      const a = cur[(i - 1 + n) % n], b = cur[i], c = cur[(i + 1) % n];
      next[i] = [(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4];
    }
    cur = next;
  }
  return cur;
}

export function distPointSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const x = ax + t * dx - px, y = ay + t * dy - py;
  return Math.sqrt(x * x + y * y);
}

/** Mean distance from each sample point to the nearest point on a closed outline. */
export function meanDistanceToOutline(samples, outline) {
  const m = outline.length;
  let sum = 0;
  for (const p of samples) {
    let best = Infinity;
    for (let i = 0; i < m; i++) {
      const a = outline[i], b = outline[(i + 1) % m];
      const d = distPointSegment(p[0], p[1], a[0], a[1], b[0], b[1]);
      if (d < best) best = d;
    }
    sum += best;
  }
  return sum / samples.length;
}

/** Project lon/lat points around a given centre: equirectangular, x scaled by cos(centre latitude), north up. */
export function projectAround(lonLatRing, lon0, lat0) {
  const k = Math.cos(lat0 * DEG);
  return lonLatRing.map(([lon, lat]) => [(lon - lon0) * k, -(lat - lat0)]);
}

/** Is the point inside the closed outline? */
export function contains(ring, [x, y]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[j];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}
