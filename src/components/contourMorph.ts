import type { BuiltGlyph } from '../audio/petroglyphLib';
import { clamp } from '../audio/dspMath';
import { uprightRotation } from './vjScenes';

/** Fixed uniform arc-length vertex count per resampled contour ring */
export const MORPH_RING_SAMPLES = 56;
/** Maximum largest contours morphed per glyph (keeps hero detail rich & 60fps silky) */
export const MORPH_MAX_RINGS = 3;

export interface ResampledRing {
  /** Interleaved [x0, y0, x1, y1, ...] in normalized glyph coordinates centered around (0, 0) in [-0.5..0.5] */
  pts: Float32Array;
  /** Signed polygon area magnitude (used to pair dominant shells with dominant shells) */
  area: number;
  cx: number;
  cy: number;
}

export interface GlyphMorphModel {
  rings: ResampledRing[];
  centerX: number;
  centerY: number;
  span: number;
}

const modelCache = new WeakMap<BuiltGlyph, GlyphMorphModel>();
const phaseShiftCache = new Map<string, number>();

function signedPolygonArea(contour: readonly number[]): number {
  const n = contour.length >> 1;
  if (n < 3) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    sum += contour[i * 2] * contour[j * 2 + 1] - contour[j * 2] * contour[i * 2 + 1];
  }
  return sum * 0.5;
}

/**
 * Resamples a closed 2D polyline to `sampleCount` uniform-arc-length vertices,
 * normalized to consistent clockwise winding and centered around `(centerX, centerY) / span`.
 */
export function resampleClosedContour(
  contour: readonly number[],
  sampleCount: number,
  centerX: number,
  centerY: number,
  span: number
): ResampledRing | null {
  const n = contour.length >> 1;
  if (n < 3 || span <= 1e-4) return null;

  const signedArea = signedPolygonArea(contour);
  const reverse = signedArea < 0;

  // Build ordered normalized vertex arrays
  const vx = new Float32Array(n);
  const vy = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const src = reverse ? n - 1 - i : i;
    vx[i] = (contour[src * 2] - centerX) / span;
    vy[i] = (contour[src * 2 + 1] - centerY) / span;
  }

  // Cumulative arc lengths around closed loop
  const cum = new Float32Array(n + 1);
  let totalLen = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    totalLen += Math.hypot(vx[j] - vx[i], vy[j] - vy[i]);
    cum[i + 1] = totalLen;
  }
  if (totalLen <= 1e-6) return null;

  const out = new Float32Array(sampleCount * 2);
  let seg = 0;
  let sumX = 0;
  let sumY = 0;
  for (let k = 0; k < sampleCount; k++) {
    const targetD = (k / sampleCount) * totalLen;
    while (seg < n - 1 && cum[seg + 1] < targetD) {
      seg++;
    }
    const d0 = cum[seg];
    const d1 = cum[seg + 1];
    const frac = d1 > d0 + 1e-9 ? (targetD - d0) / (d1 - d0) : 0;
    const nextIdx = (seg + 1) % n;
    const px = vx[seg] + (vx[nextIdx] - vx[seg]) * frac;
    const py = vy[seg] + (vy[nextIdx] - vy[seg]) * frac;
    out[k * 2] = px;
    out[k * 2 + 1] = py;
    sumX += px;
    sumY += py;
  }

  return {
    pts: out,
    area: Math.abs(signedArea) / (span * span),
    cx: sumX / sampleCount,
    cy: sumY / sampleCount,
  };
}

/**
 * Extracts and caches the top `MORPH_MAX_RINGS` normalized uniform-arc-length contour rings
 * for a `BuiltGlyph` so continuous silhouette morphing runs in microseconds.
 */
export function getGlyphMorphModel(glyph: BuiltGlyph): GlyphMorphModel {
  const cached = modelCache.get(glyph);
  if (cached) return cached;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let ci = 0; ci < glyph.contours.length; ci++) {
    const c = glyph.contours[ci];
    for (let i = 0; i < c.length; i += 2) {
      const x = c[i];
      const y = c[i + 1];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  if (!Number.isFinite(minX)) {
    const empty: GlyphMorphModel = { rings: [], centerX: 50, centerY: 50, span: 100 };
    modelCache.set(glyph, empty);
    return empty;
  }

  const centerX = (minX + maxX) * 0.5;
  const centerY = (minY + maxY) * 0.5;
  const span = Math.max(1, maxX - minX, maxY - minY);

  const candidates: ResampledRing[] = [];
  for (let ci = 0; ci < glyph.contours.length; ci++) {
    const ring = resampleClosedContour(glyph.contours[ci], MORPH_RING_SAMPLES, centerX, centerY, span);
    if (ring && ring.area > 0.0004) {
      candidates.push(ring);
    }
  }
  candidates.sort((a, b) => b.area - a.area);
  const rings = candidates.slice(0, MORPH_MAX_RINGS);

  const model: GlyphMorphModel = { rings, centerX, centerY, span };
  modelCache.set(glyph, model);
  return model;
}

/**
 * Finds the cyclic vertex shift `shift in [0..N-1]` of ring B that minimizes total squared
 * travel distance from ring A, preventing contour twisting or center implosion during morphs.
 */
export function findOptimalCyclicShift(
  ptsA: Float32Array,
  ptsB: Float32Array,
  cacheKey?: string
): number {
  if (cacheKey) {
    const hit = phaseShiftCache.get(cacheKey);
    if (hit !== undefined) return hit;
  }

  const n = Math.min(ptsA.length, ptsB.length) >> 1;
  if (n <= 1) return 0;

  let bestShift = 0;
  let bestCost = Infinity;
  // Stride by 2 vertices during coarse search, then refine +-1 for O(N^2 / 4) speed
  for (let shift = 0; shift < n; shift += 2) {
    let cost = 0;
    for (let i = 0; i < n; i += 2) {
      const j = (i + shift) % n;
      const dx = ptsA[i * 2] - ptsB[j * 2];
      const dy = ptsA[i * 2 + 1] - ptsB[j * 2 + 1];
      cost += dx * dx + dy * dy;
      if (cost >= bestCost) break;
    }
    if (cost < bestCost) {
      bestCost = cost;
      bestShift = shift;
    }
  }

  // Exact +-1 neighborhood refinement across all vertices
  let refinedShift = bestShift;
  let refinedCost = Infinity;
  for (let d = -1; d <= 1; d++) {
    const shift = (bestShift + d + n) % n;
    let cost = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + shift) % n;
      const dx = ptsA[i * 2] - ptsB[j * 2];
      const dy = ptsA[i * 2 + 1] - ptsB[j * 2 + 1];
      cost += dx * dx + dy * dy;
    }
    if (cost < refinedCost) {
      refinedCost = cost;
      refinedShift = shift;
    }
  }

  if (cacheKey) {
    if (phaseShiftCache.size > 6000) phaseShiftCache.clear();
    phaseShiftCache.set(cacheKey, refinedShift);
  }
  return refinedShift;
}

function quinticEase(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/**
 * Computes smoothly interpolated normalized contour rings at progress `t in [0, 1]`
 * between `glyphA` and `glyphB`.
 */
export function buildMorphedContours(
  glyphA: BuiltGlyph,
  glyphB: BuiltGlyph,
  rawT: number
): Float32Array[] {
  const t = quinticEase(rawT);
  const modelA = getGlyphMorphModel(glyphA);
  const modelB = getGlyphMorphModel(glyphB);
  const nA = modelA.rings.length;
  const nB = modelB.rings.length;
  if (nA === 0 && nB === 0) return [];
  if (nA === 0) return modelB.rings.map((r) => r.pts);
  if (nB === 0) return modelA.rings.map((r) => r.pts);

  const ringCount = Math.max(nA, nB);
  const idxA = glyphA.archiveIndex ?? -1;
  const idxB = glyphB.archiveIndex ?? -1;
  const out: Float32Array[] = [];

  for (let r = 0; r < ringCount; r++) {
    const ringA = modelA.rings[Math.min(r, nA - 1)];
    const ringB = modelB.rings[Math.min(r, nB - 1)];
    const ptsA = ringA.pts;
    const ptsB = ringB.pts;
    const key = idxA >= 0 && idxB >= 0 ? `${idxA}:${idxB}:${r}` : undefined;
    const shift = findOptimalCyclicShift(ptsA, ptsB, key);
    const n = MORPH_RING_SAMPLES;
    const blended = new Float32Array(n * 2);

    // If a ring only exists on one side (secondary cutout/limb), smoothly unfold from/to its mate centroid
    const collapseFromA = r >= nA;
    const collapseToB = r >= nB;

    for (let i = 0; i < n; i++) {
      const j = (i + shift) % n;
      const ax = collapseFromA ? ringA.cx : ptsA[i * 2];
      const ay = collapseFromA ? ringA.cy : ptsA[i * 2 + 1];
      const bx = collapseToB ? ringB.cx : ptsB[j * 2];
      const by = collapseToB ? ringB.cy : ptsB[j * 2 + 1];
      blended[i * 2] = ax + (bx - ax) * t;
      blended[i * 2 + 1] = ay + (by - ay) * t;
    }
    out.push(blended);
  }
  return out;
}

/**
 * Renders a continuously liquid-morphed petroglyph silhouette between `glyphA` and `glyphB`
 * using smooth quadratic midpoint B-spline curves in pure lithographic monochrome.
 */
export function drawMorphedGlyph(
  ctx: CanvasRenderingContext2D,
  glyphA: BuiltGlyph,
  glyphB: BuiltGlyph,
  t: number,
  x: number,
  y: number,
  size: number,
  rotation: number,
  flip: boolean,
  shade: number,
  freeRot = false
): void {
  const rings = buildMorphedContours(glyphA, glyphB, t);
  if (rings.length === 0) return;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(freeRot ? rotation : uprightRotation(rotation));
  ctx.scale(flip ? -size : size, size);
  ctx.fillStyle = `rgb(${shade},${shade},${shade})`;

  ctx.beginPath();
  for (let r = 0; r < rings.length; r++) {
    const p = rings[r];
    const n = p.length >> 1;
    if (n < 3) continue;
    const startX = (p[(n - 1) * 2] + p[0]) * 0.5;
    const startY = (p[(n - 1) * 2 + 1] + p[1]) * 0.5;
    ctx.moveTo(startX, startY);
    for (let k = 0; k < n; k++) {
      const next = (k + 1) % n;
      const cx = p[k * 2];
      const cy = p[k * 2 + 1];
      const mx = (cx + p[next * 2]) * 0.5;
      const my = (cy + p[next * 2 + 1]) * 0.5;
      ctx.quadraticCurveTo(cx, cy, mx, my);
    }
    ctx.closePath();
  }
  ctx.fill('evenodd');
  ctx.restore();
}
