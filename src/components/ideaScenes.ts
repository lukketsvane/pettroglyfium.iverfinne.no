import type {
  ArchiveCollectionId,
  BuiltGlyph,
  PetroglyphArchive,
  V4CollectionId,
} from '../audio/petroglyphLib';
import type { AdaptiveAudioDirective } from '../audio/adaptiveAudio';
import { clamp } from '../audio/dspMath';
import type { ArchivePlacement } from './archiveViewMorph';

export type IdeaSceneId =
  | 'idea_diagonal_wave'
  | 'idea_hub_triskelion'
  | 'idea_checker_quilt'
  | 'idea_ship_medallion'
  | 'idea_shaman_story'
  | 'idea_nebula_plume'
  | 'idea_funnel_vortex'
  | 'idea_three_registers'
  | 'idea_heraldic_totem';

export const IDEA_SCENES: ReadonlyArray<{ id: IdeaSceneId; label: string }> = [
  { id: 'idea_ship_medallion', label: 'Sun-Ship Calendar Medallion' },
  { id: 'idea_diagonal_wave', label: 'Diagonal Swell Matrix' },
  { id: 'idea_hub_triskelion', label: 'Conjoined Hub Triskelion' },
  { id: 'idea_checker_quilt', label: '5x5 Checkerboard Quilt' },
  { id: 'idea_shaman_story', label: 'Monumental Shaman & Sky' },
  { id: 'idea_nebula_plume', label: 'Singularity Nebula Plume' },
  { id: 'idea_funnel_vortex', label: 'Tapered Funnel Plume' },
  { id: 'idea_three_registers', label: 'Three-Register Frieze' },
  { id: 'idea_heraldic_totem', label: 'Heraldic Solar Tapestry' },
] as const;

/** Idea scenes with intentionally dense or overlapping pinpoint star-clusters (skip spaceOut/inflate) */
export const IDEA_DENSE_SCENES: ReadonlySet<string> = new Set<IdeaSceneId>([
  'idea_diagonal_wave',
  'idea_hub_triskelion',
  'idea_checker_quilt',
  'idea_ship_medallion',
  'idea_shaman_story',
  'idea_nebula_plume',
  'idea_funnel_vortex',
  'idea_three_registers',
  'idea_heraldic_totem',
]);

/** Idea scenes natively engineered to fill the exact viewport frame (skip post-hoc bounding-box recentering) */
export const IDEA_FULL_FRAME_SCENES: ReadonlySet<string> = new Set<IdeaSceneId>([
  'idea_diagonal_wave',
  'idea_hub_triskelion',
  'idea_checker_quilt',
  'idea_ship_medallion',
  'idea_shaman_story',
  'idea_nebula_plume',
  'idea_funnel_vortex',
  'idea_three_registers',
  'idea_heraldic_totem',
]);

export function isIdeaScene(id: string): id is IdeaSceneId {
  return IDEA_SCENES.some((s) => s.id === id);
}

// ============================================================================
// Deterministic PRNG & Cached Morphology Pools (Zero Synthetic Geometry)
// ============================================================================

function hash01(seed: number): number {
  let x = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

interface IdeaPools {
  ships: number[];
  wheels: number[];
  dots: number[];
  stags: number[];
  tallShamans: number[];
  adorants: number[];
  verticalSpokes: number[];
  cleanAll: number[];
}

const ideaPoolCache = new WeakMap<PetroglyphArchive, IdeaPools>();

interface QuickBox {
  bw: number;
  bh: number;
  aspect: number;
  contours: number;
  pts: number;
}

function measureQuickBox(archive: PetroglyphArchive, idx: number): QuickBox {
  if (archive.bytes && archive.offsets) {
    const start = archive.offsets[idx];
    const end = archive.offsets[idx + 1];
    if (start !== undefined && end !== undefined && end > start) {
      let minX = 255;
      let maxX = 0;
      let minY = 255;
      let maxY = 0;
      let contours = 1;
      let pts = 0;
      for (let k = start; k < end; k += 2) {
        const x = archive.bytes[k];
        const y = archive.bytes[k + 1];
        if (x === 255 && y === 255) {
          contours++;
        } else {
          pts++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
      const bw = Math.max(1, (maxX - minX) * 0.4);
      const bh = Math.max(1, (maxY - minY) * 0.4);
      return { bw, bh, aspect: bw / bh, contours, pts };
    }
  }
  const g = archive.getGlyph(idx);
  let minX = 100;
  let maxX = 0;
  let minY = 100;
  let maxY = 0;
  let pts = 0;
  for (const c of g.contours) {
    for (let k = 0; k < c.length; k += 2) {
      const x = c[k];
      const y = c[k + 1];
      pts++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const bw = pts > 0 ? Math.max(1, maxX - minX) : 40;
  const bh = pts > 0 ? Math.max(1, maxY - minY) : 40;
  return { bw, bh, aspect: bw / bh, contours: Math.max(1, g.contours.length), pts };
}

function getIdeaPools(archive: PetroglyphArchive): IdeaPools {
  const cached = ideaPoolCache.get(archive);
  if (cached) return cached;

  const total = Math.max(1, archive.count || 1);
  const ships: number[] = [];
  const wheels: number[] = [];
  const dots: number[] = [];
  const stags: number[] = [];
  const tallShamans: number[] = [];
  const adorants: number[] = [];
  const verticalSpokes: number[] = [];
  const cleanAll: number[] = [];

  const sliceOf = (id: V4CollectionId) =>
    typeof archive.getCollectionSlice === 'function' ? archive.getCollectionSlice(id) : null;

  const shipsSlice = sliceOf('ships');
  const symbolsSlice = sliceOf('symbols');
  const humansSlice = sliceOf('humans');
  const animalsSlice = sliceOf('animals');
  const highlightSlice = sliceOf('entire_corpus_highlight');

  if (shipsSlice && symbolsSlice && humansSlice && animalsSlice) {
    for (let i = shipsSlice.start; i < shipsSlice.start + shipsSlice.count; i++) {
      const b = measureQuickBox(archive, i);
      if (b.pts < 14) continue;
      cleanAll.push(i);
      if (b.aspect >= 2.55 && b.bw >= 44 && b.pts >= 36 && b.contours <= 8) {
        ships.push(i);
      }
    }
    for (let i = symbolsSlice.start; i < symbolsSlice.start + symbolsSlice.count; i++) {
      const b = measureQuickBox(archive, i);
      if (b.pts < 10) continue;
      cleanAll.push(i);
      if (b.aspect >= 0.78 && b.aspect <= 1.28 && b.bw >= 24 && b.contours >= 2 && b.contours <= 7) {
        wheels.push(i);
      }
      if (b.aspect >= 0.8 && b.aspect <= 1.25 && b.contours <= 2 && b.pts <= 48) {
        dots.push(i);
      }
      if (b.aspect <= 0.62 && b.bh >= 38 && b.contours >= 2 && b.contours <= 10) {
        verticalSpokes.push(i);
      }
    }
    for (let i = animalsSlice.start; i < animalsSlice.start + animalsSlice.count; i++) {
      const b = measureQuickBox(archive, i);
      if (b.pts < 14) continue;
      cleanAll.push(i);
      if (b.aspect >= 1.15 && b.aspect <= 2.4 && b.bw >= 28 && b.pts >= 28 && b.contours <= 5) {
        stags.push(i);
      }
    }
    for (let i = humansSlice.start; i < humansSlice.start + humansSlice.count; i++) {
      const b = measureQuickBox(archive, i);
      if (b.pts < 14) continue;
      cleanAll.push(i);
      if (b.aspect >= 0.36 && b.aspect <= 0.74 && b.bh >= 46 && b.pts >= 56 && b.contours >= 2 && b.contours <= 6) {
        tallShamans.push(i);
      }
      if (b.aspect >= 0.42 && b.aspect <= 0.90 && b.bh >= 32 && b.pts >= 28 && b.contours <= 5) {
        adorants.push(i);
      }
      if (b.aspect <= 0.58 && b.bh >= 38 && b.contours <= 7) {
        verticalSpokes.push(i);
      }
    }
    if (highlightSlice) {
      for (let i = highlightSlice.start; i < highlightSlice.start + highlightSlice.count; i++) {
        const b = measureQuickBox(archive, i);
        if (b.pts < 12) continue;
        cleanAll.push(i);
        if (b.aspect <= 0.62 && b.bh >= 40 && b.contours >= 2 && b.contours <= 10) {
          verticalSpokes.push(i);
        }
        if (b.aspect >= 0.8 && b.aspect <= 1.24 && b.contours >= 3 && b.contours <= 7) {
          wheels.push(i);
        }
      }
    }
  }

  const seqFallback = Array.from({ length: Math.min(64, total) }, (_, i) => i % total);
  const safe = (arr: number[], fb = cleanAll.length > 0 ? cleanAll : seqFallback) =>
    arr.length > 0 ? arr : fb;

  const pools: IdeaPools = {
    ships: safe(ships),
    wheels: safe(wheels),
    dots: safe(dots, safe(wheels)),
    stags: safe(stags),
    tallShamans: safe(tallShamans, safe(adorants)),
    adorants: safe(adorants),
    verticalSpokes: safe(verticalSpokes, safe(tallShamans, safe(adorants))),
    cleanAll: safe(cleanAll, seqFallback),
  };
  ideaPoolCache.set(archive, pools);
  return pools;
}

function pickFromPool(
  archive: PetroglyphArchive,
  pool: readonly number[],
  index: number,
  activeCollection: ArchiveCollectionId
): BuiltGlyph {
  if (activeCollection !== 'all' && typeof archive.getCollectionGlyph === 'function') {
    return archive.getCollectionGlyph(activeCollection, index);
  }
  if (typeof archive.getGlyph === 'function' && pool.length > 0) {
    const wrapped = ((Math.floor(index) % pool.length) + pool.length) % pool.length;
    return archive.getGlyph(pool[wrapped]);
  }
  if (typeof archive.getCollectionGlyph === 'function') {
    return archive.getCollectionGlyph('all', index);
  }
  return archive.getGlyph(0);
}

function pickCollectionWalk(
  archive: PetroglyphArchive,
  collection: ArchiveCollectionId,
  index: number,
  activeCollection: ArchiveCollectionId
): BuiltGlyph {
  const target = activeCollection !== 'all' ? activeCollection : collection;
  if (typeof archive.getCollectionGlyph === 'function') {
    return archive.getCollectionGlyph(target, Math.floor(index));
  }
  const pools = getIdeaPools(archive);
  return pickFromPool(archive, pools.cleanAll, index, activeCollection);
}

// ============================================================================
// 1. Diagonal Swell Matrix (IMG_7310)
// ============================================================================

function buildDiagonalWave(
  w: number,
  h: number,
  archive: PetroglyphArchive,
  directive: AdaptiveAudioDirective,
  playing: boolean,
  activeCollection: ArchiveCollectionId
): ArchivePlacement[] {
  const minDim = Math.min(w, h);
  const padX = w * 0.024;
  const padY = h * 0.024;
  const availW = Math.max(120, w - padX * 2);
  const availH = Math.max(120, h - padY * 2);

  // Target ~400 crisp square cells across any aspect ratio (16x26 portrait, 25x16 desktop)
  const cell = Math.sqrt((availW * availH) / 416);
  const cols = Math.max(10, Math.round(availW / cell));
  const rows = Math.max(10, Math.round(availH / cell));
  const stepX = availW / cols;
  const stepY = availH / rows;
  const unit = Math.min(stepX, stepY);

  const waveShift = playing
    ? directive.tempoClock * 0.22 + directive.melodicFlow * 0.18
    : 0.42;
  const walkStep = Math.floor(directive.kickWalk * 0.5 + directive.voiceWalk * 0.35);

  const rowCollections: readonly ArchiveCollectionId[] = [
    'humans',
    'humans',
    'new_global',
    'ships',
    'humans',
    'humans',
    'ships',
    'ships',
    'humans',
    'animals',
  ];

  const out: ArchivePlacement[] = [];
  let key = 0;
  for (let r = 0; r < rows; r++) {
    const v = rows > 1 ? r / (rows - 1) : 0.5;
    const rowColl = rowCollections[r % rowCollections.length];
    const rowBase = r * 19 + walkStep;
    for (let c = 0; c < cols; c++) {
      const u = cols > 1 ? c / (cols - 1) : 0.5;
      // Sweeping diagonal crest matching IMG_7310: troughs shrink to crisp micro-marks, crest swells bold
      const phase = (v * 1.18 - u * 0.66) * Math.PI * 2 - waveShift;
      const swell = Math.pow(0.5 + 0.5 * Math.cos(phase), 2.15);
      const scaleFrac = 0.17 + 0.79 * swell;
      const glyph = pickCollectionWalk(archive, rowColl, rowBase + c, activeCollection);
      out.push({
        key: key++,
        glyph,
        x: padX + (c + 0.5) * stepX,
        y: padY + (r + 0.5) * stepY,
        size: unit * scaleFrac,
        rot: 0,
        flip: false,
        shade: 255,
      });
    }
  }
  return out;
}

// ============================================================================
// 2. Conjoined Hub Triskelion & Bilateral Mirror Halo (IMG_7311)
// ============================================================================

function buildHubTriskelion(
  w: number,
  h: number,
  archive: PetroglyphArchive,
  directive: AdaptiveAudioDirective,
  playing: boolean,
  activeCollection: ArchiveCollectionId
): ArchivePlacement[] {
  const pools = getIdeaPools(archive);
  const minDim = Math.min(w, h);
  const cx = w * 0.5;
  const cy = h * 0.5;

  const spin = playing ? directive.tempoClock * 0.045 : 0;
  const hubIdx = Math.floor(directive.kickWalk * 0.5) + 3;
  const shipIdx = Math.floor(directive.bassWalk * 0.5) + 5;
  const wheelIdx = Math.floor(directive.airWalk * 0.5) + 2;
  const stagIdx = Math.floor(directive.voiceWalk * 0.5) + 4;
  const dancerIdx = Math.floor(directive.percWalk * 0.5) + 7;

  const out: ArchivePlacement[] = [];
  let key = 0;

  // 1. Center conjoined 3-spoke triskelion hub (3 monumental elongated carvings meeting at center)
  const spokeGlyph = pickFromPool(archive, pools.verticalSpokes, hubIdx, activeCollection);
  const spokeSize = minDim * 0.305;
  const spokeR = spokeSize * 0.43;
  for (let s = 0; s < 3; s++) {
    const theta = -Math.PI / 2 + (s * Math.PI * 2) / 3 + spin;
    out.push({
      key: key++,
      glyph: spokeGlyph,
      x: cx + Math.cos(theta) * spokeR,
      y: cy + Math.sin(theta) * spokeR,
      size: spokeSize,
      rot: theta + Math.PI / 2,
      flip: s === 2,
      shade: 255,
      freeRot: true,
    });
  }

  // 2. Bilateral mirror-paired outer halo of ships, sun-spirals, stags, and dancers (IMG_7311)
  // Angles measured from 12 o'clock (0 rad = top, pi = bottom), mirrored symmetrically left/right
  const haloSpecs: ReadonlyArray<{
    degFromTop: number;
    rFrac: number;
    sizeFrac: number;
    role: 'dancer' | 'wheel' | 'stag' | 'ship';
    tilt: number;
    offset: number;
  }> = [
    { degFromTop: 11, rFrac: 0.385, sizeFrac: 0.082, role: 'dancer', tilt: 0.08, offset: 0 },
    { degFromTop: 25, rFrac: 0.415, sizeFrac: 0.056, role: 'wheel', tilt: 0, offset: 1 },
    { degFromTop: 38, rFrac: 0.415, sizeFrac: 0.088, role: 'stag', tilt: 0.18, offset: 0 },
    { degFromTop: 34, rFrac: 0.318, sizeFrac: 0.118, role: 'ship', tilt: -0.68, offset: 0 },
    { degFromTop: 48, rFrac: 0.358, sizeFrac: 0.072, role: 'dancer', tilt: 0.45, offset: 2 },
    { degFromTop: 58, rFrac: 0.448, sizeFrac: 0.068, role: 'wheel', tilt: 0, offset: 3 },
    { degFromTop: 78, rFrac: 0.398, sizeFrac: 0.074, role: 'dancer', tilt: 1.35, offset: 4 },
    { degFromTop: 88, rFrac: 0.448, sizeFrac: 0.105, role: 'ship', tilt: 1.42, offset: 2 },
    { degFromTop: 94, rFrac: 0.356, sizeFrac: 0.108, role: 'ship', tilt: -1.42, offset: 3 },
    { degFromTop: 100, rFrac: 0.455, sizeFrac: 0.055, role: 'wheel', tilt: 0, offset: 5 },
    { degFromTop: 111, rFrac: 0.405, sizeFrac: 0.074, role: 'dancer', tilt: 1.48, offset: 6 },
    { degFromTop: 128, rFrac: 0.418, sizeFrac: 0.078, role: 'dancer', tilt: 2.25, offset: 8 },
    { degFromTop: 138, rFrac: 0.335, sizeFrac: 0.116, role: 'ship', tilt: 0.18, offset: 5 },
    { degFromTop: 146, rFrac: 0.422, sizeFrac: 0.055, role: 'wheel', tilt: 0, offset: 7 },
    { degFromTop: 154, rFrac: 0.388, sizeFrac: 0.102, role: 'ship', tilt: -0.96, offset: 7 },
    { degFromTop: 162, rFrac: 0.335, sizeFrac: 0.072, role: 'dancer', tilt: 2.85, offset: 10 },
    { degFromTop: 171, rFrac: 0.425, sizeFrac: 0.062, role: 'wheel', tilt: 0, offset: 9 },
  ];

  for (const spec of haloSpecs) {
    const rad = (spec.degFromTop * Math.PI) / 180;
    const radius = minDim * spec.rFrac;
    const size = minDim * spec.sizeFrac;
    const glyph =
      spec.role === 'ship'
        ? pickFromPool(archive, pools.ships, shipIdx + spec.offset, activeCollection)
        : spec.role === 'wheel'
        ? pickFromPool(archive, pools.wheels, wheelIdx + spec.offset, activeCollection)
        : spec.role === 'stag'
        ? pickFromPool(archive, pools.stags, stagIdx + spec.offset, activeCollection)
        : pickFromPool(archive, pools.adorants, dancerIdx + spec.offset, activeCollection);

    // Right twin & Left mirror twin
    for (const side of [1, -1] as const) {
      const x = cx + side * Math.sin(rad) * radius;
      const y = cy - Math.cos(rad) * radius;
      out.push({
        key: key++,
        glyph,
        x,
        y,
        size,
        rot: side * spec.tilt,
        flip: side < 0,
        shade: 255,
        freeRot: true,
      });
    }
  }

  return out;
}

// ============================================================================
// 3. 5x5 Checkerboard Patchwork Quilt (IMG_7314)
// ============================================================================

function buildCheckerQuilt(
  w: number,
  h: number,
  archive: PetroglyphArchive,
  directive: AdaptiveAudioDirective,
  activeCollection: ArchiveCollectionId
): ArchivePlacement[] {
  const padX = w * 0.018;
  const padY = h * 0.018;
  const availW = Math.max(150, w - padX * 2);
  const availH = Math.max(150, h - padY * 2);

  // Square macro-blocks arranged in an alternating checkerboard across the full viewport
  const landscape = w >= h;
  const macroCols = landscape ? 7 : 5;
  const blockW = availW / macroCols;
  const macroRows = Math.max(3, Math.round(availH / blockW));
  const blockH = availH / macroRows;

  const subN = 5;
  const innerPad = Math.min(blockW, blockH) * 0.045;
  const cellW = (blockW - innerPad * 2) / subN;
  const cellH = (blockH - innerPad * 2) / subN;
  const glyphSize = Math.min(cellW, cellH) * 0.8;

  const walkBase = Math.floor(
    directive.kickWalk * 0.6 + directive.percWalk * 0.4 + directive.voiceWalk * 0.35
  );
  const blockFamilies: readonly ArchiveCollectionId[] = [
    'humans',
    'new_global',
    'ships',
    'entire_corpus_highlight',
    'animals',
    'symbols',
  ];

  const out: ArchivePlacement[] = [];
  let key = 0;

  for (let by = 0; by < macroRows; by++) {
    for (let bx = 0; bx < macroCols; bx++) {
      if ((bx + by) % 2 !== 0) continue;
      const fam = blockFamilies[(bx * 3 + by * 5) % blockFamilies.length];
      const blockSeed = (by * macroCols + bx) * 29 + walkBase;
      const x0 = padX + bx * blockW + innerPad;
      const y0 = padY + by * blockH + innerPad;

      for (let sy = 0; sy < subN; sy++) {
        for (let sx = 0; sx < subN; sx++) {
          const idx = blockSeed + sy * subN + sx;
          const glyph = pickCollectionWalk(archive, fam, idx, activeCollection);
          out.push({
            key: key++,
            glyph,
            x: x0 + (sx + 0.5) * cellW,
            y: y0 + (sy + 0.5) * cellH,
            size: glyphSize,
            rot: 0,
            flip: (bx + sx) % 4 === 3,
            shade: 255,
          });
        }
      }
    }
  }

  return out;
}

// ============================================================================
// 4. Concentric Bronze Age Sun-Ship Calendar Medallion (IMG_7313)
// ============================================================================

function buildShipMedallion(
  w: number,
  h: number,
  archive: PetroglyphArchive,
  directive: AdaptiveAudioDirective,
  playing: boolean,
  activeCollection: ArchiveCollectionId
): ArchivePlacement[] {
  const pools = getIdeaPools(archive);
  const minDim = Math.min(w, h);
  const cx = w * 0.5;
  const cy = h * 0.5;

  const spinInner = playing ? directive.tempoClock * 0.035 : 0.28;
  const spinMid = playing ? -directive.tempoClock * 0.022 : 0;
  const spinOuter = playing ? directive.tempoClock * 0.015 : 0;

  const shipHero = pickFromPool(
    archive,
    pools.ships,
    Math.floor(directive.bassWalk * 0.35) + 2,
    activeCollection
  );
  const shipRing = pickFromPool(
    archive,
    pools.ships,
    Math.floor(directive.bassWalk * 0.35) + 9,
    activeCollection
  );
  const crewGlyph = pickFromPool(
    archive,
    pools.adorants,
    Math.floor(directive.kickWalk * 0.4) + 4,
    activeCollection
  );
  const stagGlyph = pickFromPool(
    archive,
    pools.stags,
    Math.floor(directive.voiceWalk * 0.4) + 3,
    activeCollection
  );
  const wheelGlyph = pickFromPool(
    archive,
    pools.wheels,
    Math.floor(directive.airWalk * 0.4) + 1,
    activeCollection
  );
  const adorantGlyph = pickFromPool(
    archive,
    pools.adorants,
    Math.floor(directive.percWalk * 0.4) + 11,
    activeCollection
  );

  const out: ArchivePlacement[] = [];
  let key = 0;

  // 1. Inner 3 monumental Bronze Age horned ships forming a sacred triangle (prows inward, IMG_7313)
  const rInner = minDim * 0.132;
  const innerShipSize = minDim * 0.235;
  for (let i = 0; i < 3; i++) {
    const theta = spinInner - Math.PI / 2 + (i * Math.PI * 2) / 3;
    out.push({
      key: key++,
      glyph: shipHero,
      x: cx + Math.cos(theta) * rInner,
      y: cy + Math.sin(theta) * rInner,
      size: innerShipSize,
      rot: theta - Math.PI / 2,
      flip: false,
      shade: 255,
      freeRot: true,
    });
  }

  // 2. Middle unbroken tangential ring: 11 ships alternating with 11 small crew dancers
  const midCount = 11;
  const rMid = minDim * 0.322;
  const midShipSize = minDim * 0.145;
  const midCrewSize = minDim * 0.056;
  for (let i = 0; i < midCount; i++) {
    const aShip = spinMid + (i * Math.PI * 2) / midCount;
    out.push({
      key: key++,
      glyph: shipRing,
      x: cx + Math.cos(aShip) * rMid,
      y: cy + Math.sin(aShip) * rMid,
      size: midShipSize,
      rot: aShip + Math.PI / 2,
      flip: false,
      shade: 255,
      freeRot: true,
    });

    const aCrew = aShip + Math.PI / midCount;
    out.push({
      key: key++,
      glyph: crewGlyph,
      x: cx + Math.cos(aCrew) * rMid,
      y: cy + Math.sin(aCrew) * rMid,
      size: midCrewSize,
      rot: aCrew + Math.PI / 2,
      flip: i % 2 === 1,
      shade: 255,
      freeRot: true,
    });
  }

  // 3. Outer unbroken calendar ring: 10 triads of (stag -> adorant -> solar wheel) = 30 tangential motifs
  const triads = 10;
  const outerSlots = triads * 3;
  const rOuter = minDim * 0.432;
  for (let i = 0; i < outerSlots; i++) {
    const a = spinOuter + (i * Math.PI * 2) / outerSlots;
    const mod = i % 3;
    const glyph = mod === 0 ? stagGlyph : mod === 1 ? adorantGlyph : wheelGlyph;
    const size =
      mod === 0 ? minDim * 0.098 : mod === 1 ? minDim * 0.068 : minDim * 0.056;
    out.push({
      key: key++,
      glyph,
      x: cx + Math.cos(a) * rOuter,
      y: cy + Math.sin(a) * rOuter,
      size,
      rot: mod === 2 ? a : a + Math.PI / 2,
      flip: false,
      shade: 255,
      freeRot: true,
    });
  }

  return out;
}

// ============================================================================
// 5. Monumental Foreground Shaman & Floating Sky Constellation (IMG_7312)
// ============================================================================

function buildShamanStory(
  w: number,
  h: number,
  archive: PetroglyphArchive,
  directive: AdaptiveAudioDirective,
  activeCollection: ArchiveCollectionId
): ArchivePlacement[] {
  const pools = getIdeaPools(archive);
  const minDim = Math.min(w, h);
  const landscape = w >= h;

  const shamanStep = Math.floor(directive.kickWalk * 0.25) + 1;
  const skyStep = Math.floor(directive.voiceWalk * 0.45 + directive.percWalk * 0.35);

  const out: ArchivePlacement[] = [];

  // 1. Colossal lower-left foreground storyteller/shaman rising from the bottom edge (IMG_7312)
  const heroSize = landscape ? h * 0.76 : h * 0.56;
  const heroX = landscape ? w * 0.20 : w * 0.28;
  const heroY = h - heroSize * 0.46;
  out.push({
    key: 0,
    glyph: pickFromPool(archive, pools.tallShamans, shamanStep, activeCollection),
    x: heroX,
    y: heroY,
    size: heroSize,
    rot: -0.04,
    flip: false,
    shade: 255,
  });

  // 2. Sparse, breathing dream-constellation floating in the upper-right obsidian sky (zero lines!)
  const skySlots: ReadonlyArray<{
    xf: number;
    yf: number;
    sf: number;
    role: 'ship' | 'wheel' | 'stag' | 'adorant';
    off: number;
  }> = [
    { xf: landscape ? 0.42 : 0.24, yf: landscape ? 0.16 : 0.19, sf: 0.092, role: 'ship', off: 1 },
    { xf: 0.72, yf: 0.18, sf: 0.142, role: 'ship', off: 4 },
    { xf: 0.87, yf: 0.31, sf: 0.155, role: 'ship', off: 8 },
    { xf: 0.58, yf: 0.33, sf: 0.068, role: 'wheel', off: 2 },
    { xf: landscape ? 0.44 : 0.39, yf: 0.37, sf: 0.072, role: 'adorant', off: 3 },
    { xf: 0.59, yf: 0.49, sf: 0.078, role: 'adorant', off: 6 },
    { xf: 0.79, yf: 0.47, sf: 0.105, role: 'stag', off: 2 },
    { xf: 0.71, yf: 0.58, sf: 0.086, role: 'adorant', off: 9 },
    { xf: 0.55, yf: 0.65, sf: 0.092, role: 'adorant', off: 12 },
    { xf: 0.88, yf: 0.61, sf: 0.074, role: 'adorant', off: 15 },
    { xf: 0.79, yf: 0.73, sf: 0.088, role: 'adorant', off: 18 },
  ];

  skySlots.forEach((slot, idx) => {
    const pool =
      slot.role === 'ship'
        ? pools.ships
        : slot.role === 'wheel'
        ? pools.wheels
        : slot.role === 'stag'
        ? pools.stags
        : pools.adorants;
    out.push({
      key: idx + 1,
      glyph: pickFromPool(archive, pool, skyStep + slot.off, activeCollection),
      x: w * slot.xf,
      y: h * slot.yf,
      size: minDim * slot.sf,
      rot: 0,
      flip: idx % 3 === 1,
      shade: 255,
    });
  });

  return out;
}

// ============================================================================
// 6. Off-Center Singularity Nebula Plume (IMG_7315)
// ============================================================================

function buildNebulaPlume(
  w: number,
  h: number,
  archive: PetroglyphArchive,
  directive: AdaptiveAudioDirective,
  playing: boolean,
  activeCollection: ArchiveCollectionId
): ArchivePlacement[] {
  const pools = getIdeaPools(archive);
  const minDim = Math.min(w, h);
  const diag = Math.hypot(w, h);

  // Upper-left singularity eye erupting diagonally toward the lower-right foreground (IMG_7315)
  const originX = w * 0.275;
  const originY = h * 0.305;
  const mainAngle = Math.atan2(h * 0.90 - originY, w * 0.86 - originX);

  const drift = playing ? (directive.tempoClock * 0.025) % 1 : 0;
  const walkStep = Math.floor(directive.kickWalk * 0.4 + directive.voiceWalk * 0.4);

  const count = 270;
  const out: ArchivePlacement[] = [];

  for (let i = 0; i < count; i++) {
    const rawU = (i + 0.5) / count;
    const u = (rawU + drift * 0.15) % 1;
    // Skew heavily toward singularity core so hundreds of tiny micro-glyphs form a bright star cluster
    const distFrac = Math.pow(u, 2.35);

    // Core is isotropic 360-deg star cluster; outer stream focuses into a broad diagonal fan
    const randAng = (hash01(i * 17 + 3) - 0.5) * 2;
    const fanSpread = (1 - distFrac) * Math.PI + distFrac * 0.88;
    const theta = mainAngle + randAng * fanSpread + Math.sin(u * 5.2) * 0.08;

    const r = distFrac * diag * 0.72 * (0.72 + 0.36 * hash01(i * 31 + 7));
    const x = originX + Math.cos(theta) * r;
    const y = originY + Math.sin(theta) * r;

    const size =
      minDim * (0.006 + Math.pow(distFrac, 1.52) * 0.175 * (0.68 + 0.55 * hash01(i * 43 + 11)));

    if (x + size < -10 || x - size > w + 10 || y + size < -10 || y - size > h + 10) {
      continue;
    }

    const rolePick = (i + walkStep) % 9;
    const pool =
      rolePick === 0 || rolePick === 4
        ? pools.ships
        : rolePick === 1 || rolePick === 6
        ? pools.stags
        : rolePick === 2
        ? pools.wheels
        : rolePick === 5
        ? pools.verticalSpokes
        : pools.adorants;

    const tilt = (hash01(i * 59 + 19) - 0.5) * 0.55;
    out.push({
      key: i,
      glyph: pickFromPool(archive, pool, i * 3 + walkStep, activeCollection),
      x,
      y,
      size,
      rot: tilt,
      flip: hash01(i * 71 + 23) > 0.5,
      shade: 255,
      freeRot: true,
    });
  }

  return out;
}

// ============================================================================
// 7. Tapered Inverted Funnel / Tornado Plume (IMG_7318)
// ============================================================================

function buildFunnelVortex(
  w: number,
  h: number,
  archive: PetroglyphArchive,
  directive: AdaptiveAudioDirective,
  activeCollection: ArchiveCollectionId
): ArchivePlacement[] {
  const pools = getIdeaPools(archive);
  const minDim = Math.min(w, h);
  const cx = w * 0.5;
  const topY = h * 0.045;
  const tipY = h * 0.74;
  const spanH = tipY - topY;

  const walkStep = Math.floor(
    directive.kickWalk * 0.45 + directive.bassWalk * 0.35 + directive.percWalk * 0.35
  );

  const bands = 24;
  const out: ArchivePlacement[] = [];
  let key = 0;

  for (let b = 0; b < bands; b++) {
    const t = b / (bands - 1); // 0 = wide top mouth, 1 = pinpoint bottom tip
    // Concave trumpet/funnel envelope matching IMG_7318
    const env = Math.pow(1 - t, 1.78);
    const halfW = w * 0.465 * env + minDim * 0.004;
    const yBase = topY + Math.pow(t, 0.92) * spanH;

    const baseSize = minDim * (0.008 + 0.108 * Math.pow(1 - t, 1.32));
    const slotsInBand = Math.max(1, Math.round(1 + 11 * Math.pow(1 - t, 0.92)));

    for (let j = 0; j < slotsInBand; j++) {
      const frac = slotsInBand === 1 ? 0 : (j / (slotsInBand - 1)) * 2 - 1;
      const jitterX = (hash01(b * 97 + j * 13 + 5) - 0.5) * (slotsInBand > 1 ? 0.12 : 0.02);
      const jitterY = (hash01(b * 83 + j * 29 + 11) - 0.5) * minDim * 0.024 * (1 - t * 0.75);
      const x = cx + clamp(frac + jitterX, -1, 1) * halfW;
      const y = yBase + jitterY;

      const sizeJitter = 0.76 + 0.44 * hash01(b * 61 + j * 17 + 3);
      const size = baseSize * sizeJitter;

      const role = (b + j * 2) % 7;
      const pool =
        role === 0
          ? pools.ships
          : role === 2
          ? pools.stags
          : role === 4
          ? pools.wheels
          : pools.adorants;

      out.push({
        key: key++,
        glyph: pickFromPool(archive, pool, walkStep + b * 11 + j * 3, activeCollection),
        x,
        y,
        size,
        rot: (hash01(b * 41 + j * 7) - 0.5) * 0.34,
        flip: (b + j) % 3 === 1,
        shade: 255,
      });
    }
  }

  return out;
}

// ============================================================================
// 8. Minimalist Three-Register Frieze (IMG_7316)
// ============================================================================

function buildThreeRegisters(
  w: number,
  h: number,
  archive: PetroglyphArchive,
  directive: AdaptiveAudioDirective,
  activeCollection: ArchiveCollectionId
): ArchivePlacement[] {
  const pools = getIdeaPools(archive);
  const minDim = Math.min(w, h);
  const padX = w * 0.095;
  const usableW = Math.max(120, w - padX * 2);

  const symStep = Math.floor(directive.airWalk * 0.5 + (directive.highMelodicWalk ?? 0) * 0.5);
  const shipStep = Math.floor(directive.bassWalk * 0.5 + directive.harmonyWalk * 0.35);
  const humanStep = Math.floor(directive.kickWalk * 0.5 + directive.voiceWalk * 0.4);

  const out: ArchivePlacement[] = [];
  let key = 0;

  // Register 1 (Top, y = 0.165): 7 celestial sun-wheels & spirals, center wheel slightly larger
  const topCount = 7;
  for (let i = 0; i < topCount; i++) {
    const isCenter = i === 3;
    const isCross = i % 2 === 1;
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pools.wheels, symStep + (isCross ? i * 3 : i * 5 + 1), activeCollection),
      x: padX + (i / (topCount - 1)) * usableW,
      y: h * 0.165,
      size: minDim * (isCenter ? 0.082 : isCross ? 0.064 : 0.055),
      rot: 0,
      flip: false,
      shade: 255,
    });
  }

  // Register 2 (Middle, y = 0.50): 4 calm Bronze Age ships sailing horizontally
  const midCount = 4;
  const shipPad = w * 0.115;
  const shipSpan = Math.max(120, w - shipPad * 2);
  for (let i = 0; i < midCount; i++) {
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pools.ships, shipStep + i * 2, activeCollection),
      x: shipPad + (i / (midCount - 1)) * shipSpan,
      y: h * 0.5,
      size: Math.min(minDim * 0.22, (shipSpan / midCount) * 0.88),
      rot: 0,
      flip: false,
      shade: 255,
    });
  }

  // Register 3 (Bottom, y = 0.835): 5 upright adorant human figures
  const botCount = 5;
  const botPad = w * 0.105;
  const botSpan = Math.max(120, w - botPad * 2);
  for (let i = 0; i < botCount; i++) {
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pools.adorants, humanStep + i * 3, activeCollection),
      x: botPad + (i / (botCount - 1)) * botSpan,
      y: h * 0.835,
      size: minDim * 0.098,
      rot: 0,
      flip: i % 2 === 1,
      shade: 255,
    });
  }

  return out;
}

// ============================================================================
// 9. Heraldic Bilateral Solar Tapestry (IMG_7317 — Pure Petroglyphs, Zero Text)
// ============================================================================

function buildHeraldicTotem(
  w: number,
  h: number,
  archive: PetroglyphArchive,
  directive: AdaptiveAudioDirective,
  activeCollection: ArchiveCollectionId
): ArchivePlacement[] {
  const pools = getIdeaPools(archive);
  const minDim = Math.min(w, h);
  const cx = w * 0.5;
  const halfW = w * 0.46;

  const wheelStep = Math.floor(directive.airWalk * 0.35) + 2;
  const shamanStep = Math.floor(directive.kickWalk * 0.35) + 4;
  const shipStep = Math.floor(directive.bassWalk * 0.35) + 1;
  const dancerStep = Math.floor(directive.voiceWalk * 0.4 + directive.percWalk * 0.35) + 5;

  const out: ArchivePlacement[] = [];
  let key = 0;

  // 1. Central vertical spine: 4 bold concentric solar wheels + 3 horned warrior/shaman sentinels
  const spineWheels: ReadonlyArray<[number, number, number]> = [
    [0.082, 0.118, 0],
    [0.252, 0.145, 2],
    [0.502, 0.228, 4],
    [0.752, 0.142, 6],
  ];
  for (const [yf, sf, off] of spineWheels) {
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pools.wheels, wheelStep + off, activeCollection),
      x: cx,
      y: h * yf,
      size: minDim * sf,
      rot: 0,
      flip: false,
      shade: 255,
    });
  }

  const spineShamans: ReadonlyArray<[number, number, number]> = [
    [0.165, 0.088, 0],
    [0.365, 0.132, 3],
    [0.635, 0.132, 6],
    [0.868, 0.105, 9],
  ];
  for (const [yf, sf, off] of spineShamans) {
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pools.tallShamans, shamanStep + off, activeCollection),
      x: cx,
      y: h * yf,
      size: minDim * sf,
      rot: 0,
      flip: false,
      shade: 255,
    });
  }

  // Helper to emit bilaterally mirrored pairs across the central axis
  const addMirrorPair = (
    glyph: BuiltGlyph,
    xOffsetFrac: number,
    yFrac: number,
    sizeFrac: number,
    tilt = 0,
    freeRot = false
  ) => {
    for (const side of [-1, 1] as const) {
      out.push({
        key: key++,
        glyph,
        x: cx + side * halfW * xOffsetFrac,
        y: h * yFrac,
        size: minDim * sizeFrac,
        rot: side * tilt,
        flip: side < 0,
        shade: 255,
        freeRot,
      });
    }
  };

  // 2. Top & bottom mirrored Bronze Age ship fleets (4 stacked tiers top, 4 stacked tiers bottom)
  const topFleet: ReadonlyArray<[number, number, number, number]> = [
    [0.42, 0.048, 0.155, 0],
    [0.58, 0.102, 0.215, 1],
    [0.54, 0.145, 0.195, 2],
    [0.50, 0.184, 0.148, 3],
  ];
  for (const [xf, yf, sf, off] of topFleet) {
    addMirrorPair(pickFromPool(archive, pools.ships, shipStep + off, activeCollection), xf, yf, sf);
  }

  const bottomFleet: ReadonlyArray<[number, number, number, number]> = [
    [0.50, 0.818, 0.148, 4],
    [0.54, 0.858, 0.195, 5],
    [0.58, 0.902, 0.215, 6],
    [0.60, 0.952, 0.245, 7],
  ];
  for (const [xf, yf, sf, off] of bottomFleet) {
    addMirrorPair(pickFromPool(archive, pools.ships, shipStep + off, activeCollection), xf, yf, sf);
  }

  // 3. Inner guardian warriors flanking the central solar wheels
  const guardians: ReadonlyArray<[number, number, number, number, number]> = [
    [0.21, 0.158, 0.088, -0.08, 1],
    [0.26, 0.248, 0.072, -0.45, 3],
    [0.24, 0.332, 0.095, 0.05, 5],
    [0.29, 0.405, 0.076, -0.52, 7],
    [0.37, 0.502, 0.118, 0.04, 9],
    [0.29, 0.588, 0.076, 0.52, 11],
    [0.26, 0.672, 0.082, -0.18, 13],
    [0.28, 0.748, 0.085, 0.06, 15],
    [0.21, 0.822, 0.076, -0.05, 17],
    [0.12, 0.945, 0.068, 0.04, 19],
  ];
  for (const [xf, yf, sf, tilt, off] of guardians) {
    addMirrorPair(
      pickFromPool(archive, pools.adorants, dancerStep + off, activeCollection),
      xf,
      yf,
      sf,
      tilt,
      true
    );
  }

  // 4. Outer dancing chorus clusters & archival cup-mark ring festoons (mid-upper & mid-lower flanks)
  const chorusOffsets: ReadonlyArray<[number, number, number]> = [
    [0.86, 0.055, 0.062],
    [0.74, 0.285, 0.078],
    [0.62, 0.395, 0.055],
    [0.74, 0.415, 0.058],
    [0.86, 0.402, 0.054],
    [0.68, 0.458, 0.054],
    [0.80, 0.468, 0.056],
    [0.68, 0.545, 0.054],
    [0.80, 0.555, 0.056],
    [0.62, 0.605, 0.055],
    [0.74, 0.598, 0.058],
    [0.86, 0.612, 0.054],
    [0.72, 0.708, 0.058],
    [0.84, 0.722, 0.056],
    [0.64, 0.748, 0.055],
  ];
  chorusOffsets.forEach(([xf, yf, sf], idx) => {
    addMirrorPair(
      pickFromPool(archive, pools.adorants, dancerStep + 23 + idx * 2, activeCollection),
      xf,
      yf,
      sf,
      (idx % 3 - 1) * 0.18
    );
  });

  // Archival cup-mark / small circular ring motifs forming symmetric ceremonial beads
  const dotGlyph = pickFromPool(archive, pools.dots, wheelStep + 9, activeCollection);
  const beadCoords: ReadonlyArray<[number, number]> = [
    [0.88, 0.17],
    [0.83, 0.20],
    [0.91, 0.22],
    [0.74, 0.24],
    [0.60, 0.28],
    [0.47, 0.32],
    [0.86, 0.33],
    [0.92, 0.36],
    [0.89, 0.51],
    [0.93, 0.56],
    [0.88, 0.66],
    [0.82, 0.77],
    [0.90, 0.80],
    [0.94, 0.84],
  ];
  for (const [xf, yf] of beadCoords) {
    addMirrorPair(dotGlyph, xf, yf, 0.02);
  }

  return out;
}

// ============================================================================
// Public Dispatcher
// ============================================================================

export function buildIdeaSceneFrame(
  sceneId: IdeaSceneId,
  w: number,
  h: number,
  archive: PetroglyphArchive,
  directive: AdaptiveAudioDirective,
  playing: boolean,
  activeCollection: ArchiveCollectionId = 'all'
): ArchivePlacement[] {
  if (w <= 0 || h <= 0) return [];
  switch (sceneId) {
    case 'idea_diagonal_wave':
      return buildDiagonalWave(w, h, archive, directive, playing, activeCollection);
    case 'idea_hub_triskelion':
      return buildHubTriskelion(w, h, archive, directive, playing, activeCollection);
    case 'idea_checker_quilt':
      return buildCheckerQuilt(w, h, archive, directive, activeCollection);
    case 'idea_ship_medallion':
      return buildShipMedallion(w, h, archive, directive, playing, activeCollection);
    case 'idea_shaman_story':
      return buildShamanStory(w, h, archive, directive, activeCollection);
    case 'idea_nebula_plume':
      return buildNebulaPlume(w, h, archive, directive, playing, activeCollection);
    case 'idea_funnel_vortex':
      return buildFunnelVortex(w, h, archive, directive, activeCollection);
    case 'idea_three_registers':
      return buildThreeRegisters(w, h, archive, directive, activeCollection);
    case 'idea_heraldic_totem':
      return buildHeraldicTotem(w, h, archive, directive, activeCollection);
  }
}
