import type {
  ArchiveCollectionId,
  BuiltGlyph,
  NnWalkFamily,
  PetroglyphArchive,
  V4CollectionId,
} from '../audio/petroglyphLib';
import { NN_WALK_FAMILIES } from '../audio/petroglyphLib';
import type { LiveTelemetry } from '../types/mastering';
import type { AdaptiveAudioDirective } from '../audio/adaptiveAudio';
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
  /** Live source-adaptive multi-stem, tempo, and voice-pitch directive */
  adaptive?: AdaptiveAudioDirective & {
    highMelodicWalk?: number;
    leftChoirWalk?: number;
    rightChoirWalk?: number;
    antiphonySide?: -1 | 0 | 1;
  };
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
      : collection === 'world'
      ? 'new_global'
      : collection === 'hands_feet'
      ? 'hands_feet'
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
    kickWalk,
    melodyWalk,
    snareWalk,
    hatWalk,
    snareFlip,
    familyIndex,
    activeCollection = 'all',
  } = walk;

  const activeFamily = pickActiveFamily(familyIndex);
  // Calm phrase-paced morphological walk so every intricate carving holds cleanly on screen
  const headPos = Math.floor(kickWalk * 0.45 + melodyWalk * 0.35);
  const heroGlyph = pickFamilyGlyph(archive, activeFamily, headPos, activeCollection);

  // Subtle poised breath strictly driven by live energy (0% jitter when silent)
  const calmBreath = clamp(
    (walk.adaptive?.stems.voice ?? 0) * 0.025 + (walk.rhythm.audioActivity ?? 0) * 0.018,
    0,
    0.04
  );

  const cx = w * 0.5;
  const cy = h * 0.5;
  const isWide = w > h * 1.15;
  const heroSize = minDim * (isWide ? 0.65 : 0.67) * (1 + calmBreath) * userScale;

  // Curated bilateral companions: prefer authentic pack.json nearest-neighbor cousins of the hero carving
  const flankOffset = isWide
    ? Math.min(w * 0.34, minDim * 0.53)
    : minDim * 0.32;
  const flankSize = minDim * (isWide ? 0.235 : 0.205) * (1 + calmBreath * 0.5) * userScale;

  let leftFlankGlyph: BuiltGlyph | null = null;
  let rightFlankGlyph: BuiltGlyph | null = null;
  if (
    activeCollection === 'all' &&
    typeof archive.getNeighbors === 'function' &&
    heroGlyph.archiveIndex !== undefined
  ) {
    const nbrs = archive.getNeighbors(heroGlyph.archiveIndex);
    const cleanNeighbors: BuiltGlyph[] = [];
    for (let i = 0; i < nbrs.length; i++) {
      const cand = archive.getGlyph(nbrs[i].index);
      const subpaths = cand.meta?.subpaths ?? cand.contours.length;
      if (subpaths <= 8 && isSubstantialGlyph(cand)) {
        cleanNeighbors.push(cand);
      }
    }
    const companionShift = Math.abs(Math.floor(melodyWalk * 0.25 + snareWalk * 0.2));
    if (cleanNeighbors.length >= 2) {
      leftFlankGlyph = cleanNeighbors[companionShift % cleanNeighbors.length];
      rightFlankGlyph = cleanNeighbors[(companionShift + 1) % cleanNeighbors.length];
    } else if (cleanNeighbors.length === 1) {
      leftFlankGlyph = cleanNeighbors[0];
      rightFlankGlyph = cleanNeighbors[0];
    }
  }
  const fallbackFlank = pickFamilyGlyph(
    archive,
    activeFamily === 'animals' ? 'humans' : 'animals',
    Math.floor(melodyWalk * 0.35 + snareWalk * 0.25),
    activeCollection
  );
  const flankLeft = leftFlankGlyph ?? fallbackFlank;
  const flankRight = rightFlankGlyph ?? leftFlankGlyph ?? fallbackFlank;

  drawSolid(
    flankLeft,
    cx - flankOffset,
    isWide ? cy : h * 0.155,
    flankSize,
    0,
    1.0,
    PURE_WHITE,
    1.0,
    false,
    false
  );
  drawSolid(
    flankRight,
    cx + flankOffset,
    isWide ? cy : h * 0.155,
    flankSize,
    0,
    1.0,
    PURE_WHITE,
    1.0,
    true,
    false
  );

  if (!isWide) {
    const lowerGlyph = pickFamilyGlyph(
      archive,
      'symbols',
      Math.floor(hatWalk * 0.3 + snareWalk * 0.2),
      activeCollection
    );
    drawSolid(lowerGlyph, cx - flankOffset, h * 0.845, flankSize * 0.9, 0, 1.0, PURE_WHITE, 1.0, false, false);
    drawSolid(lowerGlyph, cx + flankOffset, h * 0.845, flankSize * 0.9, 0, 1.0, PURE_WHITE, 1.0, true, false);
  }

  // Monumental pure solid #FFFFFF foreground carving — zero tilt jitter, zero wireframe flicker
  void drawHollow;
  void snareFlip;
  drawSolid(heroGlyph, cx, cy, heroSize, 0, 1.0, PURE_WHITE, 1.08, false, false);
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
    adaptive: ad,
  } = walk;

  const highMelWalk = ad?.highMelodicWalk ?? 0;
  const leftWalk = ad?.leftChoirWalk ?? 0;
  const rightWalk = ad?.rightChoirWalk ?? 0;
  const pitchShift = Math.round(((ad?.leadPitchNorm ?? 0.5) - 0.5) * 4);
  const antiphony = ad?.antiphonySide ?? 0;

  const activeFamily = pickActiveFamily(familyIndex);
  const headPos = kickWalk + melodyWalk * 0.55 + pitchShift;
  const climbOffset = ((kickWalk * 0.08 + bassWalk * 0.12) % 1 + 1) % 1;

  const isWide = w > h * 1.08;
  const columns: Array<{
    x: number;
    scale: number;
    family: NnWalkFamily;
    walkShift: number;
    dir: number;
    side: -1 | 0 | 1;
  }> = isWide
    ? [
        {
          x: w * 0.22,
          scale: 0.78,
          family: 'boats',
          walkShift: snareWalk + leftWalk * 0.65 + (antiphony === -1 ? 2 : 0),
          dir: -1,
          side: -1,
        },
        {
          x: w * 0.5,
          scale: 1.0,
          family: activeFamily,
          walkShift: headPos + highMelWalk * 0.25,
          dir: 1,
          side: 0,
        },
        {
          x: w * 0.78,
          scale: 0.78,
          family: 'symbols',
          walkShift: hatWalk + highMelWalk * 0.7 + rightWalk * 0.65 + (antiphony === 1 ? 2 : 0),
          dir: -1,
          side: 1,
        },
      ]
    : [
        {
          x: w * 0.5,
          scale: 1.0,
          family: activeFamily,
          walkShift: headPos + highMelWalk * 0.5 + (leftWalk + rightWalk) * 0.25,
          dir: 1,
          side: 0,
        },
      ];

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
        (stereoPan * 0.02 + antiphony * 0.014) * minDim * reactivity;
      const flip = ((i % 2 === 1) !== snareFlip) !== (antiphony !== 0 && col.side === antiphony);

      const distCenter = Math.abs(y - h * 0.5) / (h * 0.5);
      if (
        (isCenter && distCenter < 0.25 && xrayReveal > 0.36) ||
        (antiphony !== 0 && col.side === antiphony && xrayReveal > 0.36)
      ) {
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
    adaptive: ad,
  } = walk;

  const highMelWalk = ad?.highMelodicWalk ?? 0;
  const leftWalk = ad?.leftChoirWalk ?? 0;
  const rightWalk = ad?.rightChoirWalk ?? 0;
  const leadPitchNorm = ad?.leadPitchNorm ?? 0.5;
  const pitchShift = Math.round((leadPitchNorm - 0.5) * 4);
  const pitchOffsetY = (leadPitchNorm - 0.5) * -minDim * 0.032;
  const antiphony = ad?.antiphonySide ?? 0;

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
      y: cy - dy + pitchOffsetY,
      family: 'humans',
      walkPos: kickWalk + bassWalk * 0.35 + pitchShift,
      flashHollow: r.dropImpact > 0.5 || (antiphony === -1 && r.snareHit > 0.55),
      flip: antiphony === -1,
    },
    {
      x: cx + dx,
      y: cy - dy,
      family: 'animals',
      walkPos: melodyWalk + rightWalk * 0.25,
      flashHollow: antiphony === 1 && r.snareHit > 0.55,
      flip: false,
    },
    {
      x: cx - dx,
      y: cy + dy,
      family: 'boats',
      walkPos: snareWalk + leftWalk * 0.75 + (antiphony === -1 ? 2 : 0),
      flashHollow: r.snareHit > 0.62,
      flip: snareFlip !== (antiphony === -1),
    },
    {
      x: cx + dx,
      y: cy + dy,
      family: 'symbols',
      walkPos: hatWalk + highMelWalk * 0.75 + rightWalk * 0.65 + (antiphony === 1 ? 2 : 0),
      flashHollow: r.hatHit > 0.65,
      flip: antiphony === 1,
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
    adaptive: ad,
  } = walk;

  const highMelWalk = ad?.highMelodicWalk ?? 0;
  const leftWalk = ad?.leftChoirWalk ?? 0;
  const rightWalk = ad?.rightChoirWalk ?? 0;
  const pitchShift = Math.round(((ad?.leadPitchNorm ?? 0.5) - 0.5) * 6);
  const antiphony = ad?.antiphonySide ?? 0;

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
    const isLeft = sp.x < w * 0.45;
    const isRight = sp.x > w * 0.55;
    const sideBoost = isLeft
      ? leftWalk * 0.6 + (antiphony === -1 ? 2 : 0)
      : isRight
      ? rightWalk * 0.6 + (antiphony === 1 ? 2 : 0)
      : highMelWalk * 0.5;
    const pitchBoost = sp.heroCol === 'humans' ? pitchShift : 0;
    const melBoost =
      sp.heroCol === 'entire_corpus_highlight' || sp.heroCol === 'symbols'
        ? highMelWalk * 0.75
        : 0;
    const effectiveWalkPos = sp.walkPos + sideBoost + pitchBoost + melBoost;
    const heroFlip =
      (snareFlip && i % 2 === 1) !== ((antiphony === -1 && isLeft) || (antiphony === 1 && isRight));

    const heroSize = clusterRadius * 0.72;
    const innerR = clusterRadius * 0.74;
    const outerR = clusterRadius * 1.14;
    const innerSize = clusterRadius * (sp.innerCount >= 8 ? 0.34 : 0.42);
    const outerSize = clusterRadius * 0.25;

    // Central hero carving (steps with its mapped instrument stem, fixed size, upright)
    const heroGlyph = pickBoldCollectionGlyph(archive, sp.heroCol, effectiveWalkPos + i * 11, activeCollection);
    drawSolid(heroGlyph, sp.x, sp.y, heroSize, 0, 1.0, PURE_WHITE, 1.05, heroFlip, false);

    // Inner ring of companions (stationary architecture, carving forms advance with stems)
    for (let k = 0; k < sp.innerCount; k++) {
      const a = (k / sp.innerCount) * Math.PI * 2 - Math.PI * 0.5;
      const rx = sp.x + Math.cos(a) * innerR;
      const ry = sp.y + Math.sin(a) * innerR;
      const g = pickBoldCollectionGlyph(archive, sp.ringCol, effectiveWalkPos + k * 3 + 1, activeCollection);
      drawSolid(g, rx, ry, innerSize, 0, 1.0, PURE_WHITE, 1.0, false, false);
    }

    // Outer staggered accent ring
    if (sp.outerCol && sp.outerCount > 0) {
      const phaseOffset = Math.PI / sp.outerCount;
      for (let k = 0; k < sp.outerCount; k++) {
        const a = (k / sp.outerCount) * Math.PI * 2 - Math.PI * 0.5 + phaseOffset;
        const rx = sp.x + Math.cos(a) * outerR;
        const ry = sp.y + Math.sin(a) * outerR;
        if (rx < outerSize * 0.55 || rx > w - outerSize * 0.55 || ry < outerSize * 0.55 || ry > h - outerSize * 0.55) {
          continue;
        }
        const g = pickBoldCollectionGlyph(archive, sp.outerCol, effectiveWalkPos + k * 5 + 17, activeCollection);
        drawSolid(g, rx, ry, outerSize, 0, 1.0, PURE_WHITE, 1.0, false, false);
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

  // 1. Central 7-figure divider frieze (fixed upright size, steps carving forms with live voiceWalk)
  const friezeCount = 7;
  const friezeSize = (isWide ? Math.min(h * 0.11, w * 0.09) : Math.min(w * 0.125, h * 0.072)) * clamp(userScale, 0.78, 1.22);
  for (let i = 0; i < friezeCount; i++) {
    const t = i / (friezeCount - 1);
    const fx = isWide ? w * 0.5 : w * (0.095 + t * 0.81);
    const fy = isWide ? h * (0.1 + t * 0.8) : h * 0.5;
    const g = pickBoldCollectionGlyph(archive, 'humans', Math.floor(walk.adaptive?.voiceWalk ?? kickWalk) + i * 7 + 5, activeCollection);
    drawSolid(g, fx, fy, friezeSize, 0, 1.0, PURE_WHITE, 1.05, snareFlip && i % 2 === 1, false);
  }

  // 2. Twin stationary logarithmic spiral matrices (carving forms step with live stems; no audio spin or enlarging)
  const maxR = isWide
    ? Math.min(w * 0.215, h * 0.44) * clamp(userScale, 0.8, 1.15)
    : Math.min(w * 0.44, h * 0.205) * clamp(userScale, 0.8, 1.15);

  const vortices = isWide
    ? [
        { cx: w * 0.235, cy: h * 0.5, dir: 1, baseAngle: 0 },
        { cx: w * 0.765, cy: h * 0.5, dir: -1, baseAngle: Math.PI },
      ]
    : [
        { cx: w * 0.5, cy: h * 0.235, dir: 1, baseAngle: 0 },
        { cx: w * 0.5, cy: h * 0.765, dir: -1, baseAngle: Math.PI },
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
      const walkBase = Math.floor(armWalks[arm]);

      for (let s = 0; s < stepsPerArm; s++) {
        const u = s / (stepsPerArm - 1);
        const radius = maxR * (0.09 + 0.88 * Math.pow(u, 1.48));
        const theta = baseAngle + armOffset + dir * u * Math.PI * 1.45;
        const gx = vx + Math.cos(theta) * radius;
        const gy = vy + Math.sin(theta) * radius;

        const sz = maxR * (0.055 + 0.165 * Math.pow(u, 1.08));
        const g = pickBoldCollectionGlyph(archive, col, walkBase + s * 3 + v * 13, activeCollection);

        drawSolid(g, gx, gy, sz, 0, 1.0, PURE_WHITE, 1.0, false, false);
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
    adaptive: ad,
  } = walk;

  const highMelWalk = ad?.highMelodicWalk ?? 0;
  const leftWalk = ad?.leftChoirWalk ?? 0;
  const rightWalk = ad?.rightChoirWalk ?? 0;
  const pitchShift = Math.round(((ad?.leadPitchNorm ?? 0.5) - 0.5) * 6);
  const antiphony = ad?.antiphonySide ?? 0;

  const isWide = w > h * 1.15;
  const cx = w * 0.5;

  // 1. Left & Right vertical specimen border columns (driven by left/right choir & high melodic walks)
  const borderRows = isWide ? 16 : 22;
  const borderPadY = h * 0.032;
  const borderStepY = (h - borderPadY * 2) / (borderRows - 1);
  const borderX = Math.max(w * 0.048, borderStepY * 0.75);
  const borderGlyphSize = Math.min(borderStepY * 0.72, w * 0.058) * clamp(userScale, 0.78, 1.2);

  for (let i = 0; i < borderRows; i++) {
    const by = borderPadY + i * borderStepY;
    const gL = pickBoldCollectionGlyph(
      archive,
      'entire_corpus_highlight',
      hatWalk + leftWalk * 0.6 + highMelWalk * 0.5 + i * 3,
      activeCollection
    );
    const gR = pickBoldCollectionGlyph(
      archive,
      'entire_corpus_highlight',
      hatWalk + rightWalk * 0.6 + highMelWalk * 0.5 + i * 3,
      activeCollection
    );
    drawSolid(gL, borderX, by, borderGlyphSize, 0, 1.0, PURE_WHITE, 1.0, false, false);
    drawSolid(gR, w - borderX, by, borderGlyphSize, 0, 1.0, PURE_WHITE, 1.0, true, false);
  }

  // 2. Central vertical ceremonial spine (ship -> animal -> sun-ring -> hybrid -> concentric ring -> emblem)
  const spineSlots: Array<{ y: number; size: number; col: V4CollectionId; offset: number }> = [
    { y: 0.06, size: 0.16, col: 'ships', offset: snareWalk + 2 },
    { y: 0.135, size: 0.062, col: 'symbols', offset: hatWalk + highMelWalk * 0.55 + 5 },
    { y: 0.215, size: 0.155, col: 'animals', offset: melodyWalk + 4 },
    { y: 0.30, size: 0.072, col: 'humans', offset: kickWalk + pitchShift + 9 },
    { y: 0.39, size: 0.165, col: 'symbols', offset: hatWalk + highMelWalk * 0.55 + 8 },
    { y: 0.47, size: 0.074, col: 'symbols', offset: hatWalk + highMelWalk * 0.55 + 14 },
    { y: 0.555, size: 0.16, col: 'new_global', offset: bassWalk + 3 },
    { y: 0.645, size: 0.068, col: 'symbols', offset: hatWalk + highMelWalk * 0.55 + 20 },
    { y: 0.73, size: 0.165, col: 'symbols', offset: hatWalk + highMelWalk * 0.55 + 28 },
    { y: 0.825, size: 0.062, col: 'animals', offset: melodyWalk + 13 },
    { y: 0.905, size: 0.15, col: 'cross_corpus_matches', offset: kickWalk + snareWalk + antiphony * 2 },
  ];

  const tapestryScale = Math.min(w * (isWide ? 0.60 : 0.86), h * 0.96) * clamp(userScale, 0.8, 1.18);

  for (let i = 0; i < spineSlots.length; i++) {
    const sl = spineSlots[i];
    const g = pickBoldCollectionGlyph(archive, sl.col, Math.floor(sl.offset) + i * 5, activeCollection);
    drawSolid(g, cx, sl.y * h, tapestryScale * sl.size, 0, 1.0, PURE_WHITE, 1.05, snareFlip && i === 6, false);
  }

  // 3. Mirrored bilateral flanking pairs weaving gracefully down both sides of the spine (fixed upright sizes)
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
    const distX = Math.min(usableHalfW * 0.8, fp.dx * (isWide ? w * 0.72 : w));
    const fy = fp.y * h;
    const fSize = Math.min(tapestryScale * fp.size, usableHalfW * 0.48);
    const pitchAdd = fp.col === 'humans' ? pitchShift : 0;
    const gL = pickBoldCollectionGlyph(
      archive,
      fp.col,
      Math.floor(fp.offset + leftWalk * 0.6 + pitchAdd + (antiphony === -1 ? 2 : 0)),
      activeCollection
    );
    const gR = pickBoldCollectionGlyph(
      archive,
      fp.col,
      Math.floor(fp.offset + rightWalk * 0.6 + pitchAdd + (antiphony === 1 ? 2 : 0)),
      activeCollection
    );

    drawSolid(gL, cx - distX, fy, fSize, 0, 1.0, PURE_WHITE, 1.0, false, false);
    drawSolid(gR, cx + distX, fy, fSize, 0, 1.0, PURE_WHITE, 1.0, true, false);

    if (fp.companionDx && fp.companionSize) {
      const cDist = Math.min(usableHalfW * 0.52, fp.companionDx * (isWide ? w * 0.72 : w));
      const cSize = tapestryScale * fp.companionSize;
      const cgL = pickBoldCollectionGlyph(
        archive,
        'symbols',
        hatWalk + highMelWalk * 0.5 + leftWalk * 0.3 + i * 7 + 4,
        activeCollection
      );
      const cgR = pickBoldCollectionGlyph(
        archive,
        'symbols',
        hatWalk + highMelWalk * 0.5 + rightWalk * 0.3 + i * 7 + 4,
        activeCollection
      );
      drawSolid(cgL, cx - cDist, fy + h * 0.025, cSize, 0, 1.0, PURE_WHITE, 1.0, false, false);
      drawSolid(cgR, cx + cDist, fy + h * 0.025, cSize, 0, 1.0, PURE_WHITE, 1.0, true, false);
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
    adaptive: ad,
  } = walk;

  const pitchShift = Math.round(((ad?.leadPitchNorm ?? 0.5) - 0.5) * 4);
  const highMelShift = Math.floor((ad?.highMelodicWalk ?? 0) * 0.5);
  const leftShift = Math.floor((ad?.leftChoirWalk ?? 0) * 0.5);
  const rightShift = Math.floor((ad?.rightChoirWalk ?? 0) * 0.5);
  const antiphony = ad?.antiphonySide ?? 0;

  const isPortrait = h >= w;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const basePair = Math.floor(kickWalk * 0.5 + melodyWalk * 0.25) + pitchShift + highMelShift;

  // Center monumental matched twin pair (left & right can diverge with stereo choir walks)
  const [heroL] = pickCrossCorpusPairSafe(
    archive,
    basePair + leftShift + (antiphony === -1 ? 1 : 0),
    activeCollection
  );
  const [, heroR] = pickCrossCorpusPairSafe(
    archive,
    basePair + rightShift + (antiphony === 1 ? 1 : 0),
    activeCollection
  );
  const heroSize = minDim * (isPortrait ? 0.38 : 0.42) * clamp(userScale, 0.78, 1.2);
  const heroGap = Math.min(w * 0.23, heroSize * 0.62);

  if (xrayReveal > 0.42 || (antiphony === -1 && xrayReveal > 0.24)) {
    drawHollow(heroL, cx - heroGap, cy, heroSize, 0, 1.0, PURE_WHITE, snareFlip);
  } else {
    drawSolid(heroL, cx - heroGap, cy, heroSize, 0, 1.0, PURE_WHITE, 1.08, snareFlip, false);
  }
  if (xrayReveal > 0.42 || (antiphony === 1 && xrayReveal > 0.24)) {
    drawHollow(heroR, cx + heroGap, cy, heroSize, 0, 1.0, PURE_WHITE, snareFlip);
  } else {
    drawSolid(heroR, cx + heroGap, cy, heroSize, 0, 1.0, PURE_WHITE, 1.08, snareFlip, false);
  }

  // Surrounding neighboring matched pairs (above & below on portrait, flanking columns on desktop)
  const satOffsets = [-2, -1, 1, 2];
  const satSize = minDim * (isPortrait ? 0.145 : 0.16) * clamp(userScale, 0.78, 1.18);

  for (let i = 0; i < satOffsets.length; i++) {
    const off = satOffsets[i];
    const sideWalk = off < 0 ? leftShift + (antiphony === -1 ? 1 : 0) : rightShift + (antiphony === 1 ? 1 : 0);
    const [pairL, pairR] = pickCrossCorpusPairSafe(archive, basePair + off + sideWalk, activeCollection);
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

  // 7 orbiting collection sectors around new_global representing all corpus collections
  const sectors: Array<{ col: V4CollectionId; walkPos: number }> = [
    { col: 'humans', walkPos: kickWalk },
    { col: 'animals', walkPos: melodyWalk },
    { col: 'ships', walkPos: snareWalk },
    { col: 'symbols', walkPos: hatWalk },
    { col: 'hands_feet', walkPos: hatWalk + kickWalk * 0.5 },
    { col: 'entire_corpus_highlight', walkPos: bassWalk },
    { col: 'cross_corpus_matches', walkPos: kickWalk + snareWalk },
  ];

  const innerR = minDim * 0.295 * clamp(userScale, 0.78, 1.15);
  const outerR = minDim * 0.43 * clamp(userScale, 0.78, 1.15);
  const innerSize = minDim * 0.135 * clamp(userScale, 0.78, 1.15);
  const outerSize = minDim * 0.085 * clamp(userScale, 0.78, 1.15);

  for (let i = 0; i < sectors.length; i++) {
    const a = (i / sectors.length) * Math.PI * 2 - Math.PI * 0.5;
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
