import type {
  ArchiveCollectionId,
  BuiltGlyph,
  NnWalkFamily,
  PetroglyphArchive,
  V4CollectionId,
} from '../audio/petroglyphLib';
import { NN_WALK_FAMILIES } from '../audio/petroglyphLib';
import type { LiveTelemetry } from '../types/mastering';
import { clamp } from '../audio/dspMath';

const PURE_WHITE = '255,255,255';

export interface NnWalkMotionState {
  rhythm: LiveTelemetry['rhythm'];
  reactivity: number;
  /** Audio-gated walk cursor driven ONLY by Kick onsets & sub-kick rumble (freezes when kick stops) */
  kickWalk: number;
  /** Audio-gated walk cursor driven ONLY by Bassline energy & bass note onsets (freezes when bass stops) */
  bassWalk: number;
  /** Audio-gated walk cursor driven ONLY by Vocals & Lead Melody (freezes when melody stops) */
  melodyWalk: number;
  /** Audio-gated walk cursor driven ONLY by Snare/Clap onsets (freezes when snare stops) */
  snareWalk: number;
  /** Audio-gated walk cursor driven ONLY by Hi-Hat/Air ticks (freezes when hi-hats stop) */
  hatWalk: number;
  /** Strictly audio-gated groove clock (0 advance during silence/rhythm breaks!) */
  grooveClock: number;
  /** Audio-gated angular accumulator driven ONLY by Kick & Bass */
  kickSpin: number;
  /** Audio-gated snare accent accumulator */
  snareSnap: number;
  /** Audio-gated melodic harmonic phase accumulator */
  melodyPhase: number;
  /** Horizontal polarity flip triggered crisply ONLY on snare onsets */
  snareFlip: boolean;
  /** Musical hollow X-ray outline reveal (0..1) triggered on crisp snare cracks & drops */
  xrayReveal: number;
  /** Active morphological family anchor index (0..6 across all 7 v4 families) */
  familyIndex: number;
  /** Smooth stereo pan (-1..+1) for subtle spatial parallax */
  stereoPan: number;
  /** Smooth stereo width spread (0..1) for bilateral echo separation */
  stereoSpread: number;
  /** Smoothed bass pitch centroid (0..1) steering relief depth strata */
  bassPitch: number;
  /** Active v4 collection filter ('all' uses all 7 v4 families + base archive) */
  activeCollection?: ArchiveCollectionId;
}

export type DrawSolidGlyphFn = (
  g: BuiltGlyph,
  x: number,
  y: number,
  size: number,
  rot: number,
  alpha: number,
  rgb: string,
  strokeBoost?: number,
  flipX?: boolean,
  cutoutHalo?: boolean
) => void;

export type DrawHollowGlyphFn = (
  g: BuiltGlyph,
  x: number,
  y: number,
  size: number,
  rot: number,
  alpha: number,
  rgb: string,
  flipX?: boolean
) => void;

function pickActiveFamily(familyIndex: number): NnWalkFamily {
  const len = NN_WALK_FAMILIES.length;
  return NN_WALK_FAMILIES[((familyIndex % len) + len) % len];
}

function pickFamilyGlyph(
  archive: PetroglyphArchive,
  family: NnWalkFamily,
  walkPos: number,
  activeCollection: ArchiveCollectionId = 'all'
): BuiltGlyph {
  if (activeCollection !== 'all' && typeof archive.getCollectionGlyph === 'function') {
    return archive.getCollectionGlyph(activeCollection, walkPos);
  }
  if (typeof archive.getFamilyWalkGlyph === 'function' && archive.hasV4Collections) {
    return archive.getFamilyWalkGlyph(family, walkPos);
  }
  return archive.getWalkGlyph(archive.getFamilyStart(family) + walkPos);
}

function pickCollectionGlyph(
  archive: PetroglyphArchive,
  collection: V4CollectionId,
  walkPos: number,
  activeCollection: ArchiveCollectionId = 'all'
): BuiltGlyph {
  const target: ArchiveCollectionId = activeCollection !== 'all' ? activeCollection : collection;
  if (typeof archive.getCollectionGlyph === 'function') {
    return archive.getCollectionGlyph(target, walkPos);
  }
  const fallbackFamily: NnWalkFamily =
    collection === 'ships'
      ? 'boats'
      : collection === 'entire_corpus_highlight'
      ? 'highlight'
      : collection === 'cross_corpus_matches'
      ? 'hybrids'
      : collection;
  return archive.getWalkGlyph(archive.getFamilyStart(fallbackFamily) + walkPos);
}

function pickCrossCorpusPairSafe(
  archive: PetroglyphArchive,
  pairIndex: number,
  activeCollection: ArchiveCollectionId = 'all'
): [BuiltGlyph, BuiltGlyph] {
  if (
    activeCollection === 'all' ||
    activeCollection === 'cross_corpus_matches'
  ) {
    if (typeof archive.getCrossCorpusPair === 'function') {
      return archive.getCrossCorpusPair(pairIndex);
    }
  }
  return [
    pickCollectionGlyph(archive, 'humans', pairIndex * 2, activeCollection),
    pickCollectionGlyph(archive, 'new_global', pairIndex * 2 + 1, activeCollection),
  ];
}

const glyphSubstantialCache = new WeakMap<BuiltGlyph, boolean>();

function isSubstantialGlyph(glyph: BuiltGlyph): boolean {
  const cached = glyphSubstantialCache.get(glyph);
  if (cached !== undefined) return cached;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let totalPts = 0;
  for (const c of glyph.contours) {
    totalPts += c.length / 2;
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
    glyphSubstantialCache.set(glyph, false);
    return false;
  }
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);
  const ratio = Math.min(bw, bh) / Math.max(bw, bh);
  // Reject razor-thin needles/fragments so hero friezes, rosettes, and tapestries stay bold & legible
  const ok = totalPts >= 14 && ratio >= 0.24 && Math.max(bw, bh) >= 34;
  glyphSubstantialCache.set(glyph, ok);
  return ok;
}

function pickBoldCollectionGlyph(
  archive: PetroglyphArchive,
  collection: V4CollectionId,
  walkPos: number,
  activeCollection: ArchiveCollectionId = 'all'
): BuiltGlyph {
  const first = pickCollectionGlyph(archive, collection, walkPos, activeCollection);
  if (isSubstantialGlyph(first)) return first;
  for (let probe = 1; probe <= 14; probe++) {
    const cand = pickCollectionGlyph(archive, collection, walkPos + probe * 3, activeCollection);
    if (isSubstantialGlyph(cand)) return cand;
  }
  return first;
}

// ============================================================================
// Pure deterministic contour point-in-polygon sampler for Macro-Glyph Mosaic
// ============================================================================

interface MosaicCell {
  /** Offset from hero center normalized by hero max dimension (-0.5..+0.5) */
  u: number;
  v: number;
  /** Normalized bounding-box coordinates (0..1) for anatomical family mapping */
  nx: number;
  ny: number;
  row: number;
  col: number;
}

const mosaicCache = new WeakMap<BuiltGlyph, MosaicCell[]>();

function isPointInsideContours(contours: number[][], px: number, py: number): boolean {
  let inside = false;
  for (let c = 0; c < contours.length; c++) {
    const pts = contours[c];
    const n = pts.length;
    if (n < 6) continue;
    let x1 = pts[n - 2];
    let y1 = pts[n - 1];
    for (let i = 0; i < n; i += 2) {
      const x2 = pts[i];
      const y2 = pts[i + 1];
      if ((y1 > py) !== (y2 > py)) {
        const xIntersect = x1 + ((py - y1) * (x2 - x1)) / (y2 - y1);
        if (px < xIntersect) inside = !inside;
      }
      x1 = x2;
      y1 = y2;
    }
  }
  return inside;
}

function distSqToContours(contours: number[][], px: number, py: number): number {
  let best = Infinity;
  for (let c = 0; c < contours.length; c++) {
    const pts = contours[c];
    const n = pts.length;
    if (n < 4) continue;
    let x1 = pts[n - 2];
    let y1 = pts[n - 1];
    for (let i = 0; i < n; i += 2) {
      const x2 = pts[i];
      const y2 = pts[i + 1];
      const dx = x2 - x1;
      const dy = y2 - y1;
      const lenSq = dx * dx + dy * dy;
      let t = 0;
      if (lenSq > 1e-6) {
        t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
      }
      const cx = x1 + dx * t - px;
      const cy = y1 + dy * t - py;
      const dSq = cx * cx + cy * cy;
      if (dSq < best) best = dSq;
      x1 = x2;
      y1 = y2;
    }
  }
  return best;
}

function getMosaicCells(glyph: BuiltGlyph): MosaicCell[] {
  const cached = mosaicCache.get(glyph);
  if (cached) return cached;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const contour of glyph.contours) {
    for (let i = 0; i < contour.length; i += 2) {
      const x = contour[i];
      const y = contour[i + 1];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  if (!Number.isFinite(minX)) {
    const empty: MosaicCell[] = [];
    mosaicCache.set(glyph, empty);
    return empty;
  }

  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);
  const maxDim = Math.max(bw, bh);
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;

  const gridN = 20;
  const step = maxDim / gridN;
  const cols = Math.max(1, Math.round(bw / step));
  const rows = Math.max(1, Math.round(bh / step));
  const strokeTolSq = (step * 0.36) * (step * 0.36);

  const cells: MosaicCell[] = [];
  for (let row = 0; row < rows; row++) {
    const gy = minY + (row + 0.5) * (bh / rows);
    for (let col = 0; col < cols; col++) {
      const gx = minX + (col + 0.5) * (bw / cols);
      const hit =
        isPointInsideContours(glyph.contours, gx, gy) ||
        distSqToContours(glyph.contours, gx, gy) <= strokeTolSq;
      if (hit) {
        cells.push({
          u: (gx - cx) / maxDim,
          v: (gy - cy) / maxDim,
          nx: (gx - minX) / bw,
          ny: (gy - minY) / bh,
          row,
          col,
        });
      }
    }
  }

  mosaicCache.set(glyph, cells);
  return cells;
}

function getGlyphAspect(glyph: BuiltGlyph): { bw: number; bh: number; ratio: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const c of glyph.contours) {
    for (let i = 0; i < c.length; i += 2) {
      if (c[i] < minX) minX = c[i];
      if (c[i] > maxX) maxX = c[i];
      if (c[i + 1] < minY) minY = c[i + 1];
      if (c[i + 1] > maxY) maxY = c[i + 1];
    }
  }
  const bw = Number.isFinite(minX) ? Math.max(1, maxX - minX) : 1;
  const bh = Number.isFinite(minY) ? Math.max(1, maxY - minY) : 1;
  return { bw, bh, ratio: Math.min(bw, bh) / Math.max(bw, bh) };
}

function pickRichMacroGlyph(
  archive: PetroglyphArchive,
  basePos: number,
  activeCollection: ArchiveCollectionId
): { glyph: BuiltGlyph; cells: MosaicCell[] } {
  const collection: V4CollectionId =
    activeCollection !== 'all' ? activeCollection : 'humans';
  let bestGlyph = pickCollectionGlyph(archive, collection, basePos, activeCollection);
  let bestCells = getMosaicCells(bestGlyph);
  let bestScore = -1;

  for (let probe = 0; probe <= 42; probe++) {
    const cand = pickCollectionGlyph(archive, collection, basePos + probe * 3, activeCollection);
    const cells = getMosaicCells(cand);
    const { ratio } = getGlyphAspect(cand);
    // Prefer broad, expressive, full-bodied silhouettes (like outstretched dancers) with 75..195 cells
    if (cells.length >= 75 && cells.length <= 195 && ratio >= 0.58) {
      return { glyph: cand, cells };
    }
    const score =
      (cells.length >= 60 && cells.length <= 230 ? 100 : cells.length * 0.5) +
      ratio * 90;
    if (score > bestScore && cells.length <= 250) {
      bestScore = score;
      bestGlyph = cand;
      bestCells = cells;
    }
  }
  return { glyph: bestGlyph, cells: bestCells };
}

// ============================================================================
// Signature NN-Walk Scene 1: OBSIDIAN RELIEF MONOLITH (100% Pure White)
// ============================================================================

export function drawNnMonolithScene(
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  walk: NnWalkMotionState,
  userScale: number,
  drawSolid: DrawSolidGlyphFn,
  drawHollow: DrawHollowGlyphFn
): void {
  const {
    rhythm: r,
    reactivity,
    kickWalk,
    melodyWalk,
    snareWalk,
    hatWalk,
    snareFlip,
    xrayReveal,
    familyIndex,
    stereoPan,
    activeCollection = 'all',
  } = walk;

  const activeFamily = pickActiveFamily(familyIndex);
  const headPos = kickWalk + melodyWalk * 0.72;

  const cx = w * 0.5;
  const cy = h * 0.5;
  const isWide = w > h * 1.15;
  const heroSize = minDim * (isWide ? 0.62 : 0.68) * userScale;

  // Cleanly separated bilateral flanking companions (100% pure white, zero muddy overlap!)
  const flankOffset = isWide
    ? Math.min(w * 0.34, minDim * 0.52)
    : minDim * 0.36;
  const flankSize = minDim * 0.19 * userScale;
  const flankGlyph = pickFamilyGlyph(
    archive,
    activeFamily === 'animals' ? 'humans' : 'animals',
    melodyWalk + snareWalk * 0.45,
    activeCollection
  );
  const flankY = cy + (r.melodyCentroid - 0.5) * minDim * 0.04;

  drawSolid(
    flankGlyph,
    cx - flankOffset,
    isWide ? flankY : h * 0.16,
    flankSize,
    0,
    1.0,
    PURE_WHITE,
    1.0,
    false,
    false
  );
  drawSolid(
    flankGlyph,
    cx + flankOffset,
    isWide ? cy - (flankY - cy) : h * 0.16,
    flankSize,
    0,
    1.0,
    PURE_WHITE,
    1.0,
    true,
    false
  );

  if (!isWide) {
    const lowerGlyph = pickFamilyGlyph(archive, 'symbols', hatWalk + snareWalk * 0.3, activeCollection);
    drawSolid(lowerGlyph, cx - flankOffset, h * 0.84, flankSize * 0.88, 0, 1.0, PURE_WHITE, 1.0, false, false);
    drawSolid(lowerGlyph, cx + flankOffset, h * 0.84, flankSize * 0.88, 0, 1.0, PURE_WHITE, 1.0, true, false);
  }

  // Blazing #FFFFFF monumental foreground carving
  const heroGlyph = pickFamilyGlyph(archive, activeFamily, headPos, activeCollection);
  const gentleTilt = stereoPan * 0.04 * clamp(reactivity, 0.5, 1.6);

  if (xrayReveal > 0.36) {
    drawHollow(heroGlyph, cx, cy, heroSize, gentleTilt, 1.0, PURE_WHITE, snareFlip);
  } else {
    drawSolid(heroGlyph, cx, cy, heroSize, gentleTilt, 1.0, PURE_WHITE, 1.08, snareFlip, false);
  }
}

// ============================================================================
// Signature NN-Walk Scene 2: SACRED LIVING MANDALA (100% Pure White)
// ============================================================================

export function drawNnKaleidoscopeScene(
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  walk: NnWalkMotionState,
  userScale: number,
  drawSolid: DrawSolidGlyphFn,
  drawHollow: DrawHollowGlyphFn
): void {
  const {
    rhythm: r,
    reactivity,
    kickWalk,
    bassWalk,
    melodyWalk,
    snareWalk,
    hatWalk,
    kickSpin,
    snareSnap,
    melodyPhase,
    snareFlip,
    xrayReveal,
    familyIndex,
    stereoPan,
    activeCollection = 'all',
  } = walk;

  const cx = w * 0.5 + stereoPan * minDim * 0.02 * reactivity;
  const cy = h * 0.5;

  const foldCount = Math.floor(r.kickCount / 16) % 2 === 0 ? 8 : 6;
  const outerRot = kickSpin * 0.26 + snareSnap * 0.22;
  const innerRot = -melodyPhase * 0.22 - bassWalk * 0.045;

  const outerR = minDim * 0.385 * userScale;
  const midR = minDim * 0.235 * userScale;
  const outerSize = minDim * (foldCount === 8 ? 0.14 : 0.165) * userScale;
  const innerSize = minDim * (foldCount === 8 ? 0.115 : 0.13) * userScale;
  const centerSize = minDim * 0.23 * userScale;

  // 1. Outer sacred ring (100% pure white, crisp spacing, zero shadow clutter)
  const outerFamily: NnWalkFamily = familyIndex % 2 === 0 ? 'boats' : 'symbols';
  const outerGlyph = pickFamilyGlyph(archive, outerFamily, hatWalk + snareWalk * 0.5, activeCollection);

  for (let k = 0; k < foldCount; k++) {
    const a = (k / foldCount) * Math.PI * 2 + outerRot;
    const gx = cx + Math.cos(a) * outerR;
    const gy = cy + Math.sin(a) * outerR;
    const flip = (k % 2 === 1) !== snareFlip;

    if (r.hatHit > 0.55 && (k + r.hatCount) % 2 === 0) {
      drawHollow(outerGlyph, gx, gy, outerSize, a + Math.PI * 0.5, 1.0, PURE_WHITE, flip);
    } else {
      drawSolid(outerGlyph, gx, gy, outerSize, a + Math.PI * 0.5, 1.0, PURE_WHITE, 1.0, flip, false);
    }
  }

  // 2. Inner ring
  const innerFamily: NnWalkFamily = familyIndex % 2 === 0 ? 'animals' : 'humans';
  const innerGlyph = pickFamilyGlyph(archive, innerFamily, kickWalk + bassWalk * 0.45, activeCollection);

  for (let k = 0; k < foldCount; k++) {
    const a = (k / foldCount) * Math.PI * 2 + innerRot + Math.PI / foldCount;
    const gx = cx + Math.cos(a) * midR;
    const gy = cy + Math.sin(a) * midR;
    const flip = (k % 2 === 0) !== snareFlip;

    drawSolid(innerGlyph, gx, gy, innerSize, a + Math.PI * 0.5, 1.0, PURE_WHITE, 1.0, flip, false);
  }

  // 3. Blazing central #FFFFFF keystone carving
  const centerGlyph = pickFamilyGlyph(
    archive,
    pickActiveFamily(familyIndex),
    kickWalk + melodyWalk * 0.6,
    activeCollection
  );
  const centerRot = snareSnap * 0.28 + stereoPan * 0.08;
  if (xrayReveal > 0.38) {
    drawHollow(centerGlyph, cx, cy, centerSize, centerRot, 1.0, PURE_WHITE, snareFlip);
  } else {
    drawSolid(centerGlyph, cx, cy, centerSize, centerRot, 1.0, PURE_WHITE, 1.1, snareFlip, false);
  }
}

// ============================================================================
// Signature NN-Walk Scene 3: INFINITE SERPENT RIBBON (100% Pure White)
// ============================================================================

export function drawNnEchoTrailScene(
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  walk: NnWalkMotionState,
  userScale: number,
  drawSolid: DrawSolidGlyphFn,
  drawHollow: DrawHollowGlyphFn
): void {
  const {
    rhythm: r,
    reactivity,
    kickWalk,
    melodyWalk,
    grooveClock,
    snareFlip,
    xrayReveal,
    familyIndex,
    stereoPan,
    bassPitch,
    activeCollection = 'all',
  } = walk;

  const activeFamily = pickActiveFamily(familyIndex);
  const headPos = kickWalk + melodyWalk * 0.9;

  const steps = 15;
  const isPortrait = h >= w;

  for (let i = steps - 1; i >= 0; i--) {
    const t = i / (steps - 1);
    const persp = Math.pow(1 - t, 1.25);
    const frameGlyph = pickFamilyGlyph(archive, activeFamily, headPos - i * 2, activeCollection);

    const ribbonA = t * Math.PI * 2.2 + grooveClock * 0.55 + (bassPitch - 0.4) * 0.9;
    const ribbonB = t * Math.PI * 1.4 - grooveClock * 0.38;

    const px = isPortrait
      ? w * (0.5 + Math.sin(ribbonA) * (0.28 - t * 0.06)) +
        stereoPan * minDim * 0.03 * (1 - t) * reactivity
      : w * (0.12 + t * 0.76) + Math.cos(ribbonB) * minDim * 0.03;
    const py = isPortrait
      ? h * (0.85 - t * 0.72) + Math.cos(ribbonB) * minDim * 0.02
      : h * (0.5 + Math.sin(ribbonA) * (0.28 - t * 0.05)) +
        stereoPan * minDim * 0.025 * (1 - t) * reactivity;

    const sz =
      i === 0
        ? minDim * 0.28 * userScale
        : minDim * (0.068 + persp * 0.16) * userScale;

    const rot = Math.cos(ribbonA) * 0.14 + stereoPan * 0.03;
    const flip = snareFlip && i % 2 === 1;

    if (i === 0 && xrayReveal > 0.38) {
      drawHollow(frameGlyph, px, py, sz, rot, 1.0, PURE_WHITE, flip);
    } else if (i > 0 && r.hatHit > 0.62 && (i + r.hatCount) % 4 === 0) {
      drawHollow(frameGlyph, px, py, sz, rot, 1.0, PURE_WHITE, flip);
    } else {
      drawSolid(frameGlyph, px, py, sz, rot, 1.0, PURE_WHITE, 1.0, flip, false);
    }
  }
}

// ============================================================================
// Signature NN-Walk Scene 4: LIVING ARCHIVAL SPECIMEN WALL (100% Pure White)
// ============================================================================

export function drawNnContactSheetScene(
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  walk: NnWalkMotionState,
  userScale: number,
  drawSolid: DrawSolidGlyphFn,
  drawHollow: DrawHollowGlyphFn
): void {
  const {
    rhythm: r,
    reactivity,
    kickWalk,
    melodyWalk,
    snareFlip,
    xrayReveal,
    familyIndex,
    stereoPan,
    activeCollection = 'all',
  } = walk;

  const isPortrait = h >= w;
  const cols = isPortrait ? 3 : 6;
  const rows = isPortrait ? 5 : 3;
  const total = cols * rows;

  const activeFamily = pickActiveFamily(familyIndex);
  const headPos = kickWalk + melodyWalk * 0.75;

  const padX = w * (isPortrait ? 0.1 : 0.075);
  const padY = h * (isPortrait ? 0.09 : 0.11);
  const usableW = w - padX * 2;
  const usableH = h - padY * 2;
  const cellW = usableW / cols;
  const cellH = usableH / rows;
  const glyphSize = Math.min(cellW, cellH) * 0.78 * clamp(userScale, 0.72, 1.25);

  const activeCell = r.kickCount % total;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const idx = row * cols + col;
      const frameGlyph = pickFamilyGlyph(archive, activeFamily, headPos - idx * 2, activeCollection);

      const cx =
        padX + (col + 0.5) * cellW + stereoPan * minDim * 0.012 * (row % 2 === 0 ? 1 : -1) * reactivity;
      const cy = padY + (row + 0.5) * cellH;

      const isBeatCell = idx === activeCell;
      const flip = snareFlip && (row + col) % 2 === 1;

      const showHollow =
        (isBeatCell && xrayReveal > 0.34) ||
        (!isBeatCell && r.hatHit > 0.52 && (idx + r.hatCount) % 5 === 0);

      if (showHollow) {
        drawHollow(frameGlyph, cx, cy, glyphSize, 0, 1.0, PURE_WHITE, flip);
      } else {
        drawSolid(
          frameGlyph,
          cx,
          cy,
          glyphSize * (isBeatCell ? 1.06 : 0.96),
          0,
          1.0,
          PURE_WHITE,
          1.0,
          flip,
          false
        );
      }
    }
  }
}

// ============================================================================
// Signature NN-Walk Scene 5: ENDLESS ANCESTRAL TOTEM COLUMN (100% Pure White)
// ============================================================================

export function drawNnTotemPillarScene(
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  walk: NnWalkMotionState,
  userScale: number,
  drawSolid: DrawSolidGlyphFn,
  drawHollow: DrawHollowGlyphFn
): void {
  const {
    rhythm: r,
    reactivity,
    kickWalk,
    bassWalk,
    melodyWalk,
    snareWalk,
    hatWalk,
    grooveClock,
    snareFlip,
    xrayReveal,
    familyIndex,
    stereoPan,
    activeCollection = 'all',
  } = walk;

  const activeFamily = pickActiveFamily(familyIndex);
  const headPos = kickWalk + melodyWalk * 0.55;
  const climbOffset = ((kickWalk * 0.08 + bassWalk * 0.12) % 1 + 1) % 1;

  const isWide = w > h * 1.08;
  const columns: Array<{
    x: number;
    scale: number;
    family: NnWalkFamily;
    walkShift: number;
    dir: number;
  }> = isWide
    ? [
        { x: w * 0.22, scale: 0.78, family: 'boats', walkShift: snareWalk, dir: -1 },
        { x: w * 0.5, scale: 1.0, family: activeFamily, walkShift: headPos, dir: 1 },
        { x: w * 0.78, scale: 0.78, family: 'symbols', walkShift: hatWalk, dir: -1 },
      ]
    : [{ x: w * 0.5, scale: 1.0, family: activeFamily, walkShift: headPos, dir: 1 }];

  const tiers = 7;
  const spacing = h / (tiers - 1);

  for (let c = 0; c < columns.length; c++) {
    const col = columns[c];
    const isCenter = col.scale === 1.0;
    const glyphSize = Math.min(w * (isWide ? 0.22 : 0.42), spacing * 0.82) * col.scale * userScale;

    for (let i = 0; i < tiers; i++) {
      const flow = col.dir > 0 ? climbOffset : 1 - climbOffset;
      const y = (i - 0.5 + flow) * spacing;
      if (y < -glyphSize || y > h + glyphSize) continue;

      const frameGlyph = pickFamilyGlyph(archive, col.family, col.walkShift - i * 2, activeCollection);
      const swayX =
        Math.sin(i * 0.9 + grooveClock * 0.8) * minDim * 0.012 * r.audioActivity +
        stereoPan * minDim * 0.02 * reactivity;
      const flip = (i % 2 === 1) !== snareFlip;

      const distCenter = Math.abs(y - h * 0.5) / (h * 0.5);
      if (isCenter && distCenter < 0.25 && xrayReveal > 0.36) {
        drawHollow(frameGlyph, col.x + swayX, y, glyphSize, 0, 1.0, PURE_WHITE, flip);
      } else {
        drawSolid(frameGlyph, col.x + swayX, y, glyphSize, 0, 1.0, PURE_WHITE, 1.0, flip, false);
      }
    }
  }
}

// ============================================================================
// Signature NN-Walk Scene 6: 4-FAMILY PURE INSTRUMENT QUARTET (100% Pure White)
// ============================================================================

export function drawNnQuadFamiliesScene(
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  walk: NnWalkMotionState,
  userScale: number,
  drawSolid: DrawSolidGlyphFn,
  drawHollow: DrawHollowGlyphFn
): void {
  const {
    rhythm: r,
    reactivity,
    kickWalk,
    bassWalk,
    melodyWalk,
    snareWalk,
    hatWalk,
    snareFlip,
    stereoPan,
    activeCollection = 'all',
  } = walk;

  const isPortrait = h >= w;
  const dx = isPortrait ? w * 0.25 : Math.min(w * 0.24, minDim * 0.36);
  const dy = isPortrait ? Math.min(h * 0.22, minDim * 0.36) : h * 0.25;
  const cx = w * 0.5 + stereoPan * minDim * 0.018 * reactivity;
  const cy = h * 0.5;

  const cellSize = minDim * (isPortrait ? 0.34 : 0.35) * userScale;

  const panels: Array<{
    x: number;
    y: number;
    family: NnWalkFamily;
    walkPos: number;
    flashHollow: boolean;
    flip: boolean;
  }> = [
    {
      x: cx - dx,
      y: cy - dy,
      family: 'humans',
      walkPos: kickWalk + bassWalk * 0.35,
      flashHollow: r.dropImpact > 0.5,
      flip: false,
    },
    {
      x: cx + dx,
      y: cy - dy,
      family: 'animals',
      walkPos: melodyWalk,
      flashHollow: false,
      flip: false,
    },
    {
      x: cx - dx,
      y: cy + dy,
      family: 'boats',
      walkPos: snareWalk,
      flashHollow: r.snareHit > 0.62,
      flip: snareFlip,
    },
    {
      x: cx + dx,
      y: cy + dy,
      family: 'symbols',
      walkPos: hatWalk,
      flashHollow: r.hatHit > 0.65,
      flip: false,
    },
  ];

  for (let i = 0; i < panels.length; i++) {
    const p = panels[i];
    const gCurr = pickFamilyGlyph(archive, p.family, p.walkPos, activeCollection);

    if (p.flashHollow) {
      drawHollow(gCurr, p.x, p.y, cellSize, 0, 1.0, PURE_WHITE, p.flip);
    } else {
      drawSolid(gCurr, p.x, p.y, cellSize, 0, 1.0, PURE_WHITE, 1.0, p.flip, false);
    }
  }
}

// ============================================================================
// Inspiration Plate 1: MACRO-GLYPH MOSAIC + TOP/BOTTOM 5-COLLECTION FRIEZE
// Monumental petroglyph silhouette composed of miniature crisp #FFFFFF v4
// carvings grouped by collection, framed by 5-icon top & bottom friezes.
// ============================================================================

export function drawNnMosaicBodyScene(
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  walk: NnWalkMotionState,
  userScale: number,
  drawSolid: DrawSolidGlyphFn,
  _drawHollow: DrawHollowGlyphFn
): void {
  const {
    kickWalk,
    bassWalk,
    melodyWalk,
    snareWalk,
    hatWalk,
    snareFlip,
    activeCollection = 'all',
  } = walk;

  const isPortrait = h >= w;

  // 1. Top & Bottom horizontal 5-collection iconic friezes
  const friezeCollections: V4CollectionId[] = [
    'animals',
    'ships',
    'symbols',
    'humans',
    'new_global',
  ];
  const friezeWalks = [melodyWalk, snareWalk, hatWalk, kickWalk, bassWalk];
  const friezeSpanW = isPortrait ? w * 0.78 : Math.min(w * 0.62, minDim * 0.96);
  const friezeSize = Math.min(friezeSpanW / 6.2, h * (isPortrait ? 0.088 : 0.115)) * clamp(userScale, 0.75, 1.25);
  const topY = h * (isPortrait ? 0.075 : 0.095);
  const botY = h * (isPortrait ? 0.925 : 0.905);

  for (let i = 0; i < friezeCollections.length; i++) {
    const fx = w * 0.5 + ((i / (friezeCollections.length - 1)) - 0.5) * friezeSpanW;
    const gTop = pickBoldCollectionGlyph(archive, friezeCollections[i], friezeWalks[i] + i * 7 + 4, activeCollection);
    const gBot = pickBoldCollectionGlyph(archive, friezeCollections[i], friezeWalks[i] + i * 7 + 4, activeCollection);

    drawSolid(gTop, fx, topY, friezeSize, 0, 1.0, PURE_WHITE, 1.0, false, false);
    drawSolid(gBot, fx, botY, friezeSize, 0, 1.0, PURE_WHITE, 1.0, snareFlip && i === 3, false);
  }

  // 2. Center monumental macro silhouette built out of crisp miniature v4 carvings
  const { cells } = pickRichMacroGlyph(archive, Math.floor(kickWalk * 0.5) + 18, activeCollection);
  const macroHeight = h * (isPortrait ? 0.67 : 0.67);
  const macroWidth = w * (isPortrait ? 0.90 : 0.80);
  const macroDim = Math.min(macroWidth, macroHeight) * clamp(userScale, 0.78, 1.28);
  const cx = w * 0.5;
  const cy = h * 0.505;
  const cellSize = (macroDim / 20) * 0.92;

  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    const px = cx + cell.u * macroDim;
    const py = cy + cell.v * macroDim;

    // Anatomical collection zoning inspired by Plate 1:
    // - Head & raised left extremity -> symbols (rings & sun-wheels)
    // - Upper torso & right raised arm -> animals (quadrupeds)
    // - Lower torso left -> new_global / highlight hybrids
    // - Lower right & legs -> humans (dancers/figures)
    let zoneCollection: V4CollectionId;
    let zoneCursor: number;
    if (cell.ny < 0.25 || (cell.nx < 0.26 && cell.ny < 0.56)) {
      zoneCollection = 'symbols';
      zoneCursor = hatWalk + i;
    } else if (cell.ny < 0.52) {
      zoneCollection = 'animals';
      zoneCursor = melodyWalk + i;
    } else if (cell.nx < 0.54 && cell.ny < 0.8) {
      zoneCollection = 'new_global';
      zoneCursor = bassWalk + i;
    } else {
      zoneCollection = 'humans';
      zoneCursor = kickWalk + i;
    }

    const miniGlyph = pickBoldCollectionGlyph(archive, zoneCollection, zoneCursor, activeCollection);
    const flip = snareFlip && (cell.row + cell.col) % 2 === 1;
    drawSolid(miniGlyph, px, py, cellSize, 0, 1.0, PURE_WHITE, 1.0, flip, false);
  }
}

// ============================================================================
// Inspiration Plate 2: 7-CLUSTER SACRED ROSETTE CONSTELLATION
// 7 distinct mandala rosettes representing ALL 7 v4 collections arranged in a
// balanced 1-2-1-2-1 portrait / 2-3-2 landscape constellation, 100% #FFFFFF.
// ============================================================================

export function drawNnSacredClustersScene(
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  walk: NnWalkMotionState,
  userScale: number,
  drawSolid: DrawSolidGlyphFn,
  _drawHollow: DrawHollowGlyphFn
): void {
  const {
    kickWalk,
    bassWalk,
    melodyWalk,
    snareWalk,
    hatWalk,
    kickSpin,
    snareSnap,
    melodyPhase,
    snareFlip,
    activeCollection = 'all',
  } = walk;

  const isPortrait = h >= w;
  const clusterRadius = isPortrait
    ? Math.min(w * 0.205, h * 0.092) * clamp(userScale, 0.78, 1.18)
    : Math.min(w * 0.112, h * 0.162) * clamp(userScale, 0.78, 1.18);

  const specs: Array<{
    x: number;
    y: number;
    heroCol: V4CollectionId;
    ringCol: V4CollectionId;
    outerCol?: V4CollectionId;
    innerCount: number;
    outerCount: number;
    walkPos: number;
    spin: number;
    radialOrient: boolean;
  }> = isPortrait
    ? [
        // 1 - 2 - 1 - 2 - 1 vertical sacred constellation
        {
          x: w * 0.5,
          y: h * 0.125,
          heroCol: 'humans',
          ringCol: 'humans',
          outerCol: 'humans',
          innerCount: 8,
          outerCount: 6,
          walkPos: kickWalk,
          spin: kickSpin * 0.18,
          radialOrient: true,
        },
        {
          x: w * 0.27,
          y: h * 0.315,
          heroCol: 'animals',
          ringCol: 'animals',
          outerCol: 'symbols',
          innerCount: 8,
          outerCount: 4,
          walkPos: melodyWalk,
          spin: -melodyPhase * 0.16,
          radialOrient: true,
        },
        {
          x: w * 0.73,
          y: h * 0.315,
          heroCol: 'ships',
          ringCol: 'ships',
          outerCol: 'humans',
          innerCount: 8,
          outerCount: 6,
          walkPos: snareWalk,
          spin: snareSnap * 0.18,
          radialOrient: true,
        },
        {
          x: w * 0.5,
          y: h * 0.505,
          heroCol: 'entire_corpus_highlight',
          ringCol: 'humans',
          outerCol: 'symbols',
          innerCount: 6,
          outerCount: 4,
          walkPos: bassWalk,
          spin: kickSpin * 0.14,
          radialOrient: true,
        },
        {
          x: w * 0.27,
          y: h * 0.695,
          heroCol: 'symbols',
          ringCol: 'symbols',
          outerCol: 'humans',
          innerCount: 4,
          outerCount: 4,
          walkPos: hatWalk,
          spin: -snareSnap * 0.12,
          radialOrient: false,
        },
        {
          x: w * 0.73,
          y: h * 0.695,
          heroCol: 'new_global',
          ringCol: 'new_global',
          outerCol: 'symbols',
          innerCount: 4,
          outerCount: 4,
          walkPos: kickWalk + melodyWalk * 0.5,
          spin: melodyPhase * 0.12,
          radialOrient: false,
        },
        {
          x: w * 0.5,
          y: h * 0.885,
          heroCol: 'cross_corpus_matches',
          ringCol: 'cross_corpus_matches',
          outerCol: 'humans',
          innerCount: 4,
          outerCount: 6,
          walkPos: snareWalk + hatWalk * 0.5,
          spin: -kickSpin * 0.15,
          radialOrient: true,
        },
      ]
    : [
        // 2 - 3 - 2 balanced desktop constellation
        {
          x: w * 0.32,
          y: h * 0.22,
          heroCol: 'humans',
          ringCol: 'humans',
          outerCol: 'humans',
          innerCount: 8,
          outerCount: 6,
          walkPos: kickWalk,
          spin: kickSpin * 0.18,
          radialOrient: true,
        },
        {
          x: w * 0.68,
          y: h * 0.22,
          heroCol: 'ships',
          ringCol: 'ships',
          outerCol: 'humans',
          innerCount: 8,
          outerCount: 6,
          walkPos: snareWalk,
          spin: snareSnap * 0.18,
          radialOrient: true,
        },
        {
          x: w * 0.18,
          y: h * 0.5,
          heroCol: 'animals',
          ringCol: 'animals',
          outerCol: 'symbols',
          innerCount: 8,
          outerCount: 4,
          walkPos: melodyWalk,
          spin: -melodyPhase * 0.16,
          radialOrient: true,
        },
        {
          x: w * 0.5,
          y: h * 0.5,
          heroCol: 'entire_corpus_highlight',
          ringCol: 'humans',
          outerCol: 'symbols',
          innerCount: 8,
          outerCount: 4,
          walkPos: bassWalk,
          spin: kickSpin * 0.14,
          radialOrient: true,
        },
        {
          x: w * 0.82,
          y: h * 0.5,
          heroCol: 'symbols',
          ringCol: 'symbols',
          outerCol: 'humans',
          innerCount: 4,
          outerCount: 4,
          walkPos: hatWalk,
          spin: -snareSnap * 0.12,
          radialOrient: false,
        },
        {
          x: w * 0.32,
          y: h * 0.78,
          heroCol: 'new_global',
          ringCol: 'new_global',
          outerCol: 'symbols',
          innerCount: 4,
          outerCount: 4,
          walkPos: kickWalk + melodyWalk * 0.5,
          spin: melodyPhase * 0.12,
          radialOrient: false,
        },
        {
          x: w * 0.68,
          y: h * 0.78,
          heroCol: 'cross_corpus_matches',
          ringCol: 'cross_corpus_matches',
          outerCol: 'humans',
          innerCount: 4,
          outerCount: 6,
          walkPos: snareWalk + hatWalk * 0.5,
          spin: -kickSpin * 0.15,
          radialOrient: true,
        },
      ];

  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    const heroSize = clusterRadius * 0.72;
    const innerR = clusterRadius * 0.74;
    const outerR = clusterRadius * 1.14;
    const innerSize = clusterRadius * (sp.innerCount >= 8 ? 0.34 : 0.42);
    const outerSize = clusterRadius * 0.25;

    // Central hero carving
    const heroGlyph = pickBoldCollectionGlyph(archive, sp.heroCol, sp.walkPos + i * 11, activeCollection);
    drawSolid(heroGlyph, sp.x, sp.y, heroSize, 0, 1.0, PURE_WHITE, 1.05, snareFlip && i % 2 === 1, false);

    // Inner ring of companions
    for (let k = 0; k < sp.innerCount; k++) {
      const a = (k / sp.innerCount) * Math.PI * 2 - Math.PI * 0.5 + sp.spin;
      const rx = sp.x + Math.cos(a) * innerR;
      const ry = sp.y + Math.sin(a) * innerR;
      const g = pickBoldCollectionGlyph(archive, sp.ringCol, sp.walkPos + k * 3 + 1, activeCollection);
      const rot = sp.radialOrient ? a + Math.PI * 0.5 : 0;
      drawSolid(g, rx, ry, innerSize, rot, 1.0, PURE_WHITE, 1.0, false, false);
    }

    // Outer staggered accent ring
    if (sp.outerCol && sp.outerCount > 0) {
      const phaseOffset = Math.PI / sp.outerCount;
      for (let k = 0; k < sp.outerCount; k++) {
        const a = (k / sp.outerCount) * Math.PI * 2 - Math.PI * 0.5 + phaseOffset - sp.spin * 0.65;
        const rx = sp.x + Math.cos(a) * outerR;
        const ry = sp.y + Math.sin(a) * outerR;
        if (rx < outerSize * 0.55 || rx > w - outerSize * 0.55 || ry < outerSize * 0.55 || ry > h - outerSize * 0.55) {
          continue;
        }
        const g = pickBoldCollectionGlyph(archive, sp.outerCol, sp.walkPos + k * 5 + 17, activeCollection);
        const rot = sp.radialOrient ? a + Math.PI * 0.5 : 0;
        drawSolid(g, rx, ry, outerSize, rot, 1.0, PURE_WHITE, 1.0, false, false);
      }
    }
  }
}

// ============================================================================
// Inspiration Plate 3: TWIN COUNTER-ROTATING LOGARITHMIC VORTICES + FRIEZE
// Two opposing multi-arm v4 spirals separated by a crisp 7-figure procession.
// ============================================================================

export function drawNnTwinVortexScene(
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  walk: NnWalkMotionState,
  userScale: number,
  drawSolid: DrawSolidGlyphFn,
  _drawHollow: DrawHollowGlyphFn
): void {
  const {
    kickWalk,
    bassWalk,
    melodyWalk,
    snareWalk,
    hatWalk,
    kickSpin,
    melodyPhase,
    snareFlip,
    activeCollection = 'all',
  } = walk;

  const isWide = w > h * 1.25;
  const armCollections: V4CollectionId[] = [
    'symbols',
    'animals',
    'ships',
    'new_global',
    'humans',
    'entire_corpus_highlight',
  ];
  const armWalks = [hatWalk, melodyWalk, snareWalk, bassWalk, kickWalk, kickWalk + melodyWalk * 0.5];

  // 1. Central 7-figure divider frieze (horizontal on portrait/square, vertical on wide desktop)
  const friezeCount = 7;
  const friezeSize = (isWide ? Math.min(h * 0.11, w * 0.09) : Math.min(w * 0.125, h * 0.072)) * clamp(userScale, 0.78, 1.22);
  for (let i = 0; i < friezeCount; i++) {
    const t = i / (friezeCount - 1);
    const fx = isWide ? w * 0.5 : w * (0.095 + t * 0.81);
    const fy = isWide ? h * (0.1 + t * 0.8) : h * 0.5;
    const g = pickBoldCollectionGlyph(archive, 'humans', kickWalk + i * 7 + 5, activeCollection);
    drawSolid(g, fx, fy, friezeSize, 0, 1.0, PURE_WHITE, 1.05, snareFlip && i % 2 === 1, false);
  }

  // 2. Twin counter-rotating logarithmic spirals
  const maxR = isWide
    ? Math.min(w * 0.215, h * 0.44) * clamp(userScale, 0.8, 1.15)
    : Math.min(w * 0.44, h * 0.205) * clamp(userScale, 0.8, 1.15);

  const vortices = isWide
    ? [
        { cx: w * 0.235, cy: h * 0.5, dir: 1, baseAngle: kickSpin * 0.24 },
        { cx: w * 0.765, cy: h * 0.5, dir: -1, baseAngle: Math.PI - melodyPhase * 0.24 },
      ]
    : [
        { cx: w * 0.5, cy: h * 0.235, dir: 1, baseAngle: kickSpin * 0.24 },
        { cx: w * 0.5, cy: h * 0.765, dir: -1, baseAngle: Math.PI - melodyPhase * 0.24 },
      ];

  const arms = armCollections.length;
  const stepsPerArm = 11;

  for (let v = 0; v < vortices.length; v++) {
    const vx = vortices[v].cx;
    const vy = vortices[v].cy;
    const dir = vortices[v].dir;
    const baseAngle = vortices[v].baseAngle;

    for (let arm = 0; arm < arms; arm++) {
      const col = armCollections[arm];
      const armOffset = (arm / arms) * Math.PI * 2;
      const walkBase = armWalks[arm];

      for (let s = 0; s < stepsPerArm; s++) {
        const u = s / (stepsPerArm - 1); // 0..1 from inner core to outer rim
        // Smooth logarithmic spiral expansion
        const radius = maxR * (0.09 + 0.88 * Math.pow(u, 1.48));
        const theta = baseAngle + armOffset + dir * u * Math.PI * 1.45;
        const gx = vx + Math.cos(theta) * radius;
        const gy = vy + Math.sin(theta) * radius;

        // Size scales gently with radius so neighboring spiral arms stay crisp and separated
        const sz = maxR * (0.055 + 0.165 * Math.pow(u, 1.08));
        const g = pickBoldCollectionGlyph(archive, col, walkBase + s * 3 + v * 13, activeCollection);
        const rot = theta + (dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);

        drawSolid(g, gx, gy, sz, rot, 1.0, PURE_WHITE, 1.0, false, false);
      }
    }
  }
}

// ============================================================================
// Inspiration Plate 4: BILATERAL CEREMONIAL TAPESTRY + SPECIMEN BORDERS
// Left & right vertical specimen borders framing a central ceremonial spine
// and symmetrically mirrored pairs of bold #FFFFFF figures.
// ============================================================================

export function drawNnCeremonialTapestryScene(
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  walk: NnWalkMotionState,
  userScale: number,
  drawSolid: DrawSolidGlyphFn,
  _drawHollow: DrawHollowGlyphFn
): void {
  const {
    kickWalk,
    bassWalk,
    melodyWalk,
    snareWalk,
    hatWalk,
    snareFlip,
    activeCollection = 'all',
  } = walk;

  const isWide = w > h * 1.15;
  const cx = w * 0.5;

  // 1. Left & Right vertical specimen border columns (exact bilateral mirror)
  const borderRows = isWide ? 16 : 22;
  const borderPadY = h * 0.032;
  const borderStepY = (h - borderPadY * 2) / (borderRows - 1);
  const borderX = Math.max(w * 0.048, borderStepY * 0.75);
  const borderGlyphSize = Math.min(borderStepY * 0.72, w * 0.058) * clamp(userScale, 0.78, 1.2);

  for (let i = 0; i < borderRows; i++) {
    const by = borderPadY + i * borderStepY;
    const g = pickBoldCollectionGlyph(archive, 'entire_corpus_highlight', hatWalk + i * 3, activeCollection);
    drawSolid(g, borderX, by, borderGlyphSize, 0, 1.0, PURE_WHITE, 1.0, false, false);
    drawSolid(g, w - borderX, by, borderGlyphSize, 0, 1.0, PURE_WHITE, 1.0, true, false);
  }

  // 2. Central vertical ceremonial spine (ship -> animal -> sun-ring -> hybrid -> concentric ring -> emblem)
  const spineSlots: Array<{ y: number; size: number; col: V4CollectionId; offset: number }> = [
    { y: 0.06, size: 0.16, col: 'ships', offset: snareWalk + 2 },
    { y: 0.135, size: 0.062, col: 'symbols', offset: hatWalk + 5 },
    { y: 0.215, size: 0.155, col: 'animals', offset: melodyWalk + 4 },
    { y: 0.30, size: 0.072, col: 'humans', offset: kickWalk + 9 },
    { y: 0.39, size: 0.165, col: 'symbols', offset: hatWalk + 8 },
    { y: 0.47, size: 0.074, col: 'symbols', offset: hatWalk + 14 },
    { y: 0.555, size: 0.16, col: 'new_global', offset: bassWalk + 3 },
    { y: 0.645, size: 0.068, col: 'symbols', offset: hatWalk + 20 },
    { y: 0.73, size: 0.165, col: 'symbols', offset: hatWalk + 28 },
    { y: 0.825, size: 0.062, col: 'animals', offset: melodyWalk + 13 },
    { y: 0.905, size: 0.15, col: 'cross_corpus_matches', offset: kickWalk + snareWalk },
  ];

  const tapestryScale = Math.min(w * (isWide ? 0.60 : 0.86), h * 0.96) * clamp(userScale, 0.8, 1.18);
  for (let i = 0; i < spineSlots.length; i++) {
    const sl = spineSlots[i];
    const g = pickBoldCollectionGlyph(archive, sl.col, sl.offset + i * 5, activeCollection);
    drawSolid(g, cx, sl.y * h, tapestryScale * sl.size, 0, 1.0, PURE_WHITE, 1.05, snareFlip && i === 6, false);
  }

  // 3. Mirrored bilateral flanking pairs weaving gracefully down both sides of the spine
  const flankPairs: Array<{
    y: number;
    dx: number;
    size: number;
    col: V4CollectionId;
    offset: number;
    companionDx?: number;
    companionSize?: number;
  }> = [
    { y: 0.075, dx: 0.23, size: 0.135, col: 'humans', offset: kickWalk + 4, companionDx: 0.13, companionSize: 0.056 },
    { y: 0.155, dx: 0.30, size: 0.125, col: 'humans', offset: kickWalk + 10, companionDx: 0.18, companionSize: 0.056 },
    { y: 0.235, dx: 0.34, size: 0.13, col: 'humans', offset: kickWalk + 16 },
    { y: 0.335, dx: 0.24, size: 0.138, col: 'humans', offset: melodyWalk + 6, companionDx: 0.15, companionSize: 0.054 },
    { y: 0.445, dx: 0.27, size: 0.13, col: 'animals', offset: melodyWalk + 12, companionDx: 0.145, companionSize: 0.052 },
    { y: 0.545, dx: 0.32, size: 0.145, col: 'humans', offset: kickWalk + 22, companionDx: 0.195, companionSize: 0.054 },
    { y: 0.665, dx: 0.24, size: 0.132, col: 'humans', offset: bassWalk + 11 },
    { y: 0.775, dx: 0.29, size: 0.132, col: 'humans', offset: snareWalk + 8, companionDx: 0.15, companionSize: 0.056 },
    { y: 0.895, dx: 0.24, size: 0.142, col: 'humans', offset: kickWalk + 28, companionDx: 0.135, companionSize: 0.054 },
  ];

  const usableHalfW = (w - borderX * 2) * 0.5;
  for (let i = 0; i < flankPairs.length; i++) {
    const fp = flankPairs[i];
    const distX = Math.min(usableHalfW * 0.78, fp.dx * (isWide ? w * 0.72 : w));
    const fy = fp.y * h;
    const fSize = Math.min(tapestryScale * fp.size, usableHalfW * 0.46);
    const g = pickBoldCollectionGlyph(archive, fp.col, fp.offset, activeCollection);

    drawSolid(g, cx - distX, fy, fSize, 0, 1.0, PURE_WHITE, 1.0, false, false);
    drawSolid(g, cx + distX, fy, fSize, 0, 1.0, PURE_WHITE, 1.0, true, false);

    if (fp.companionDx && fp.companionSize) {
      const cDist = Math.min(usableHalfW * 0.52, fp.companionDx * (isWide ? w * 0.72 : w));
      const cSize = tapestryScale * fp.companionSize;
      const cg = pickBoldCollectionGlyph(archive, 'symbols', hatWalk + i * 7 + 4, activeCollection);
      drawSolid(cg, cx - cDist, fy + h * 0.025, cSize, 0, 1.0, PURE_WHITE, 1.0, false, false);
      drawSolid(cg, cx + cDist, fy + h * 0.025, cSize, 0, 1.0, PURE_WHITE, 1.0, true, false);
    }
  }
}

// ============================================================================
// v4 Showcase 5: CROSS-CORPUS MATCHED TWINS (40 verified paired silhouettes)
// ============================================================================

export function drawNnCrossCorpusScene(
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  walk: NnWalkMotionState,
  userScale: number,
  drawSolid: DrawSolidGlyphFn,
  drawHollow: DrawHollowGlyphFn
): void {
  const {
    kickWalk,
    melodyWalk,
    snareFlip,
    xrayReveal,
    activeCollection = 'all',
  } = walk;

  const isPortrait = h >= w;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const basePair = Math.floor(kickWalk * 0.5 + melodyWalk * 0.25);

  // Center monumental matched twin pair
  const [heroL, heroR] = pickCrossCorpusPairSafe(archive, basePair, activeCollection);
  const heroSize = minDim * (isPortrait ? 0.38 : 0.42) * clamp(userScale, 0.78, 1.2);
  const heroGap = Math.min(w * 0.23, heroSize * 0.62);

  if (xrayReveal > 0.42) {
    drawHollow(heroL, cx - heroGap, cy, heroSize, 0, 1.0, PURE_WHITE, snareFlip);
    drawHollow(heroR, cx + heroGap, cy, heroSize, 0, 1.0, PURE_WHITE, snareFlip);
  } else {
    drawSolid(heroL, cx - heroGap, cy, heroSize, 0, 1.0, PURE_WHITE, 1.08, snareFlip, false);
    drawSolid(heroR, cx + heroGap, cy, heroSize, 0, 1.0, PURE_WHITE, 1.08, snareFlip, false);
  }

  // Surrounding neighboring matched pairs (above & below on portrait, flanking columns on desktop)
  const satOffsets = [-2, -1, 1, 2];
  const satSize = minDim * (isPortrait ? 0.145 : 0.16) * clamp(userScale, 0.78, 1.18);

  for (let i = 0; i < satOffsets.length; i++) {
    const off = satOffsets[i];
    const [pairL, pairR] = pickCrossCorpusPairSafe(archive, basePair + off, activeCollection);
    if (isPortrait) {
      const py = off < 0 ? h * (off === -2 ? 0.11 : 0.24) : h * (off === 1 ? 0.76 : 0.89);
      const gap = w * 0.21;
      drawSolid(pairL, cx - gap, py, satSize, 0, 1.0, PURE_WHITE, 1.0, false, false);
      drawSolid(pairR, cx + gap, py, satSize, 0, 1.0, PURE_WHITE, 1.0, false, false);
    } else {
      const side = off < 0 ? -1 : 1;
      const row = Math.abs(off) === 1 ? -1 : 1;
      const px = cx + side * w * 0.36;
      const py = cy + row * h * 0.26;
      const gap = satSize * 0.62;
      drawSolid(pairL, px - gap, py, satSize, 0, 1.0, PURE_WHITE, 1.0, false, false);
      drawSolid(pairR, px + gap, py, satSize, 0, 1.0, PURE_WHITE, 1.0, false, false);
    }
  }
}

// ============================================================================
// v4 Showcase 6: UNIFIED 7-COLLECTION GLOBAL ATLAS (100% Pure White)
// ============================================================================

export function drawNnGlobalAtlasScene(
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  walk: NnWalkMotionState,
  userScale: number,
  drawSolid: DrawSolidGlyphFn,
  drawHollow: DrawHollowGlyphFn
): void {
  const {
    kickWalk,
    bassWalk,
    melodyWalk,
    snareWalk,
    hatWalk,
    kickSpin,
    snareFlip,
    xrayReveal,
    activeCollection = 'all',
  } = walk;

  const cx = w * 0.5;
  const cy = h * 0.5;

  // Monumental center hero from new_global
  const centerGlyph = pickCollectionGlyph(archive, 'new_global', kickWalk + bassWalk * 0.5, activeCollection);
  const centerSize = minDim * 0.28 * clamp(userScale, 0.78, 1.2);
  if (xrayReveal > 0.42) {
    drawHollow(centerGlyph, cx, cy, centerSize, 0, 1.0, PURE_WHITE, snareFlip);
  } else {
    drawSolid(centerGlyph, cx, cy, centerSize, 0, 1.0, PURE_WHITE, 1.08, snareFlip, false);
  }

  // 6 orbiting collection sectors around new_global representing all other v4 collections
  const sectors: Array<{ col: V4CollectionId; walkPos: number }> = [
    { col: 'humans', walkPos: kickWalk },
    { col: 'animals', walkPos: melodyWalk },
    { col: 'ships', walkPos: snareWalk },
    { col: 'symbols', walkPos: hatWalk },
    { col: 'entire_corpus_highlight', walkPos: bassWalk },
    { col: 'cross_corpus_matches', walkPos: kickWalk + snareWalk },
  ];

  const innerR = minDim * 0.295 * clamp(userScale, 0.78, 1.15);
  const outerR = minDim * 0.43 * clamp(userScale, 0.78, 1.15);
  const innerSize = minDim * 0.135 * clamp(userScale, 0.78, 1.15);
  const outerSize = minDim * 0.085 * clamp(userScale, 0.78, 1.15);

  for (let i = 0; i < sectors.length; i++) {
    const a = (i / sectors.length) * Math.PI * 2 - Math.PI * 0.5 + kickSpin * 0.15;
    const sec = sectors[i];
    const gMain = pickCollectionGlyph(archive, sec.col, sec.walkPos, activeCollection);
    drawSolid(gMain, cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR, innerSize, 0, 1.0, PURE_WHITE, 1.0, false, false);

    // 2 outer sequence satellites flanking each collection sector
    for (const delta of [-0.2, 0.2]) {
      const sa = a + delta;
      const gSat = pickCollectionGlyph(archive, sec.col, sec.walkPos + (delta > 0 ? 4 : -4), activeCollection);
      drawSolid(gSat, cx + Math.cos(sa) * outerR, cy + Math.sin(sa) * outerR, outerSize, 0, 1.0, PURE_WHITE, 1.0, false, false);
    }
  }
}
