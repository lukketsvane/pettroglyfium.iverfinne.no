import type {
  ArchiveCollectionId,
  BuiltGlyph,
  PetroglyphArchive,
  V4CollectionId,
} from '../audio/petroglyphLib';
import type { AdaptiveAudioDirective } from '../audio/adaptiveAudio';
import { clamp } from '../audio/dspMath';
import type { ArchivePlacement } from './archiveViewMorph';
import {
  buildGalleryIdeaSceneFrame,
  GALLERY_IDEA_SCENES,
  type GalleryIdeaPools,
  type GalleryIdeaSceneId,
} from './ideaGalleryScenes';

export type BaseIdeaSceneId =
  | 'idea_solar_wall'
  | 'idea_ship_medallion'
  | 'idea_fjord_armada'
  | 'idea_diagonal_wave'
  | 'idea_hub_triskelion'
  | 'idea_stag_constellation'
  | 'idea_checker_quilt'
  | 'idea_shaman_story'
  | 'idea_labyrinth_sanctuary'
  | 'idea_nebula_plume'
  | 'idea_funnel_vortex'
  | 'idea_three_registers'
  | 'idea_heraldic_totem';

export type IdeaSceneId = BaseIdeaSceneId | GalleryIdeaSceneId;

export const IDEA_SCENES: ReadonlyArray<{ id: IdeaSceneId; label: string }> = [
  { id: 'idea_solar_wall', label: 'Solar Cosmogram Rock Wall' },
  { id: 'idea_spoken_dialogue', label: 'Prosodic Storyteller & Utterance Tablet' },
  { id: 'idea_chamber_solo', label: 'Intimate Soloist & Harmonic Reflection' },
  { id: 'idea_twin_gyres', label: 'Twin Solar S-Curve Gyres' },
  { id: 'idea_butterfly_portal', label: 'Butterfly Wing & Footprint Sanctuary' },
  { id: 'idea_shadow_zig_zag', label: 'Shadow-Double Dancer Descent' },
  { id: 'idea_oculus_ring_dance', label: 'Open Oculus Ring-Dance' },
  { id: 'idea_chevron_pyramid', label: 'Cascading Chevron Pyramid' },
  { id: 'idea_void_chasm', label: 'Diagonal Void Chasm & Mirrored Altar' },
  { id: 'idea_hourglass_monolith', label: 'Hourglass Matrix & Solitary Giant' },
  { id: 'idea_poetic_relics', label: 'Sparse Poetic Relics Void' },
  { id: 'idea_quad_tree_tapestry', label: 'Four-Vortex Tree-of-Life Tapestry' },
  { id: 'idea_brick_ship_frieze', label: 'Woven Longship & Warrior Brick Frieze' },
  { id: 'idea_twin_migration', label: 'Twin Diagonal Migration Ribbons' },
  { id: 'idea_ship_medallion', label: 'Sun-Ship Calendar Medallion' },
  { id: 'idea_fjord_armada', label: 'Ceremonial Fjord Armada' },
  { id: 'idea_diagonal_wave', label: 'Diagonal Swell Matrix' },
  { id: 'idea_hub_triskelion', label: 'Conjoined Hub Triskelion' },
  { id: 'idea_stag_constellation', label: 'Antler Herd & Celestial Hunt' },
  { id: 'idea_checker_quilt', label: '5x5 Checkerboard Quilt' },
  { id: 'idea_shaman_story', label: 'Monumental Shaman & Sky' },
  { id: 'idea_labyrinth_sanctuary', label: 'Seven-Circuit Solar Labyrinth' },
  { id: 'idea_nebula_plume', label: 'Singularity Nebula Plume' },
  { id: 'idea_funnel_vortex', label: 'Tapered Funnel Plume' },
  { id: 'idea_three_registers', label: 'Three-Register Frieze' },
  { id: 'idea_heraldic_totem', label: 'Heraldic Solar Tapestry' },
] as const;

const GALLERY_SCENE_ID_SET: ReadonlySet<string> = new Set<string>(
  GALLERY_IDEA_SCENES.map((s) => s.id)
);

/** Idea scenes with intentionally structured spacing or pinpoint star-clusters (skip spaceOut/inflate) */
export const IDEA_DENSE_SCENES: ReadonlySet<string> = new Set<string>(
  IDEA_SCENES.map((s) => s.id)
);

/** Idea scenes natively engineered to fill the exact viewport frame (skip post-hoc bounding-box recentering) */
export const IDEA_FULL_FRAME_SCENES: ReadonlySet<string> = new Set<string>(
  IDEA_SCENES.map((s) => s.id)
);

export function isIdeaScene(id: string): id is IdeaSceneId {
  return IDEA_DENSE_SCENES.has(id);
}

// ============================================================================
// Deterministic PRNG & High-Precision Silhouette Pools (Zero Synthetic Lines)
// ============================================================================

function hash01(seed: number): number {
  let x = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

type IdeaPools = GalleryIdeaPools;

const ideaPoolCache = new WeakMap<PetroglyphArchive, IdeaPools>();

interface QuickBox {
  bw: number;
  bh: number;
  aspect: number;
  contours: number;
  pts: number;
  /** Number of 8 horizontal slices occupied in the lower hull zone (ny >= 0.68) */
  botCols: number;
  /** Share of contour points in the lower hull zone (ny >= 0.68) */
  botFrac: number;
  /** Share of contour points in the upper zone (ny <= 0.34) */
  topFrac: number;
  /** Radial circularity of outer contour around bounding box center (rMin / rMax in 0..1) */
  roundness: number;
}

function measureQuickBox(archive: PetroglyphArchive, idx: number): QuickBox {
  if (archive.bytes && archive.bytes.length > 0 && archive.offsets && archive.offsets.length > idx + 1) {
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
      const spanX = Math.max(1, maxX - minX);
      const spanY = Math.max(1, maxY - minY);
      let botPts = 0;
      let topPts = 0;
      let botColsMask = 0;
      for (let k = start; k < end; k += 2) {
        const x = archive.bytes[k];
        const y = archive.bytes[k + 1];
        if (x === 255 && y === 255) continue;
        const nx = (x - minX) / spanX;
        const ny = (y - minY) / spanY;
        if (ny >= 0.68) {
          botPts++;
          botColsMask |= 1 << Math.min(7, Math.floor(nx * 8));
        } else if (ny <= 0.34) {
          topPts++;
        }
      }
      let botCols = 0;
      for (let b = 0; b < 8; b++) if (botColsMask & (1 << b)) botCols++;
      const cxRaw = (minX + maxX) * 0.5;
      const cyRaw = (minY + maxY) * 0.5;
      let rMin = Infinity;
      let rMax = 0;
      for (let k = start; k < end; k += 2) {
        const x = archive.bytes[k];
        const y = archive.bytes[k + 1];
        if (x === 255 && y === 255) break;
        const r = Math.hypot(x - cxRaw, y - cyRaw);
        if (r < rMin) rMin = r;
        if (r > rMax) rMax = r;
      }
      const roundness = rMax > 0 && Number.isFinite(rMin) ? rMin / rMax : 0;
      const bw = Math.max(1, spanX * 0.4);
      const bh = Math.max(1, spanY * 0.4);
      const denom = Math.max(1, pts);
      return {
        bw,
        bh,
        aspect: bw / bh,
        contours,
        pts,
        botCols,
        botFrac: botPts / denom,
        topFrac: topPts / denom,
        roundness,
      };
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
  let botPts = 0;
  let topPts = 0;
  let botColsMask = 0;
  let rMin = Infinity;
  let rMax = 0;
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  if (pts > 0) {
    const c0 = g.contours[0] ?? [];
    for (let k = 0; k < c0.length; k += 2) {
      const r = Math.hypot(c0[k] - cx, c0[k + 1] - cy);
      if (r < rMin) rMin = r;
      if (r > rMax) rMax = r;
    }
    for (const c of g.contours) {
      for (let k = 0; k < c.length; k += 2) {
        const nx = (c[k] - minX) / bw;
        const ny = (c[k + 1] - minY) / bh;
        if (ny >= 0.68) {
          botPts++;
          botColsMask |= 1 << Math.min(7, Math.floor(nx * 8));
        } else if (ny <= 0.34) {
          topPts++;
        }
      }
    }
  }
  let botCols = 0;
  for (let b = 0; b < 8; b++) if (botColsMask & (1 << b)) botCols++;
  const roundness = rMax > 0 && Number.isFinite(rMin) ? rMin / rMax : 0;
  const denom = Math.max(1, pts);
  return {
    bw,
    bh,
    aspect: bw / bh,
    contours: Math.max(1, g.contours.length),
    pts,
    botCols,
    botFrac: botPts / denom,
    topFrac: topPts / denom,
    roundness,
  };
}

function getIdeaPools(archive: PetroglyphArchive): IdeaPools {
  const cached = ideaPoolCache.get(archive);
  if (cached) return cached;

  const total = Math.max(1, archive.count || 1);
  const ships: number[] = [];
  const wheels: number[] = [];
  const dots: number[] = [];
  const rays: number[] = [];
  const stags: number[] = [];
  const tallShamans: number[] = [];
  const adorants: number[] = [];
  const verticalSpokes: number[] = [];
  const footprints: number[] = [];
  const trees: number[] = [];
  const cleanAll: number[] = [];

  // Fast-path: use curated pack.json archaeological motif_class & category metadata directly (< 2ms)
  if (typeof archive.getShapeMeta === 'function') {
    for (let i = 0; i < total; i++) {
      const m = archive.getShapeMeta(i);
      if (!m) continue;
      const c = archive.complexity?.[i] ?? 0.5;
      cleanAll.push(i);

      if (
        m.category === 'ships' ||
        m.motifClass === 'bronze_age_ship' ||
        m.motifClass === 'stone_age_boat'
      ) {
        if (m.aspect >= 1.55) ships.push(i);
      }

      if (m.category === 'signs') {
        if (
          m.motifClass === 'sun_wheel' ||
          m.motifClass === 'geometric_spiral' ||
          (m.motifClass === 'circle' && m.subpaths >= 2) ||
          m.motifClass === 'ring'
        ) {
          wheels.push(i);
        }
        if (
          (m.motifClass === 'circle' || m.motifClass === 'ring' || m.motifClass === 'sun_wheel') &&
          m.aspect >= 0.78 &&
          m.aspect <= 1.28 &&
          m.subpaths <= 4
        ) {
          dots.push(i);
        }
        if (m.aspect <= 0.72) {
          verticalSpokes.push(i);
          if (m.subpaths >= 2) trees.push(i);
        }
      }

      if (
        m.category === 'hands-feet' ||
        m.motifClass === 'footprint' ||
        m.motifClass === 'handprint' ||
        m.motifClass === 'animal_track'
      ) {
        footprints.push(i);
      }

      if (m.category === 'animals') {
        if (
          m.motifClass === 'elk_moose' ||
          m.motifClass === 'deer' ||
          m.motifClass === 'reindeer' ||
          m.motifClass === 'caprid' ||
          m.motifClass === 'horse' ||
          (m.aspect >= 1.12 && m.aspect <= 2.45)
        ) {
          stags.push(i);
        }
      }

      if (m.category === 'figures') {
        if (m.aspect <= 0.78 && c >= 0.32) {
          tallShamans.push(i);
        }
        if (m.aspect >= 0.4 && m.aspect <= 0.95) {
          adorants.push(i);
        }
        if (m.aspect <= 0.42 && m.subpaths <= 2) {
          rays.push(i);
        }
        if (m.aspect <= 0.62) {
          verticalSpokes.push(i);
          if (m.subpaths >= 2) trees.push(i);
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
      rays: safe(rays, safe(verticalSpokes, safe(adorants))),
      stags: safe(stags),
      tallShamans: safe(tallShamans, safe(adorants)),
      adorants: safe(adorants),
      verticalSpokes: safe(verticalSpokes, safe(tallShamans, safe(adorants))),
      footprints: safe(footprints, safe(verticalSpokes, safe(adorants))),
      trees: safe(trees, safe(verticalSpokes, safe(tallShamans))),
      cleanAll: safe(cleanAll, seqFallback),
    };
    ideaPoolCache.set(archive, pools);
    return pools;
  }

  const sliceOf = (id: V4CollectionId) =>
    typeof archive.getCollectionSlice === 'function' ? archive.getCollectionSlice(id) : null;

  const shipsSlice = sliceOf('ships');
  const symbolsSlice = sliceOf('symbols');
  const humansSlice = sliceOf('humans');
  const animalsSlice = sliceOf('animals');
  const highlightSlice = sliceOf('entire_corpus_highlight');
  const globalSlice = sliceOf('new_global');

  if (shipsSlice && symbolsSlice && humansSlice && animalsSlice) {
    // Scan round cup-marks/rings (<= 2 contours, high circularity) & clean 1-contour vertical ray bars across corpus
    const scanSlices = [globalSlice, highlightSlice, symbolsSlice].filter(
      (s): s is NonNullable<typeof s> => Boolean(s)
    );
    for (const sl of scanSlices) {
      for (let i = sl.start; i < sl.start + sl.count; i++) {
        const b = measureQuickBox(archive, i);
        if (b.pts < 10) continue;
        if (
          b.contours <= 2 &&
          b.aspect >= 0.82 &&
          b.aspect <= 1.22 &&
          b.roundness >= 0.72
        ) {
          dots.push(i);
        }
        if (
          b.contours === 1 &&
          b.aspect <= 0.32 &&
          b.bh >= 40 &&
          b.pts >= 16 &&
          b.pts <= 72
        ) {
          rays.push(i);
        }
      }
    }

    for (let i = shipsSlice.start; i < shipsSlice.start + shipsSlice.count; i++) {
      const b = measureQuickBox(archive, i);
      if (b.pts < 14) continue;
      cleanAll.push(i);
      // True horizontal crew-ribbed Bronze Age longships have a continuous lower hull keel (botCols >= 6,
      // botFrac > topFrac * 1.15), eliminating wide leaping quadrupeds whose mass sits in the top third.
      if (
        b.aspect >= 2.55 &&
        b.bw >= 44 &&
        b.pts >= 65 &&
        b.contours <= 6 &&
        b.botCols >= 6 &&
        b.botFrac >= 0.24 &&
        b.botFrac > b.topFrac * 1.15
      ) {
        ships.push(i);
      }
    }
    for (let i = symbolsSlice.start; i < symbolsSlice.start + symbolsSlice.count; i++) {
      const b = measureQuickBox(archive, i);
      if (b.pts < 10) continue;
      cleanAll.push(i);
      if (
        b.aspect >= 0.84 &&
        b.aspect <= 1.18 &&
        b.roundness >= 0.72 &&
        b.bw >= 26 &&
        b.contours >= 3 &&
        b.contours <= 10 &&
        b.pts >= 38
      ) {
        wheels.push(i);
      }
      if (b.aspect <= 0.62 && b.bh >= 38 && b.contours >= 2 && b.contours <= 10) {
        verticalSpokes.push(i);
      }
      if (
        b.aspect >= 0.36 &&
        b.aspect <= 0.68 &&
        b.bh >= 30 &&
        b.contours >= 1 &&
        b.contours <= 4 &&
        b.pts >= 22 &&
        b.pts <= 68 &&
        b.roundness >= 0.38
      ) {
        footprints.push(i);
      }
      if (
        b.aspect >= 0.34 &&
        b.aspect <= 0.76 &&
        b.bh >= 42 &&
        b.contours >= 3 &&
        b.contours <= 10 &&
        b.pts >= 52
      ) {
        trees.push(i);
      }
    }
    for (let i = animalsSlice.start; i < animalsSlice.start + animalsSlice.count; i++) {
      const b = measureQuickBox(archive, i);
      if (b.pts < 14) continue;
      cleanAll.push(i);
      if (b.aspect >= 1.18 && b.aspect <= 2.35 && b.bw >= 28 && b.pts >= 32 && b.contours <= 4) {
        stags.push(i);
      }
    }
    for (let i = humansSlice.start; i < humansSlice.start + humansSlice.count; i++) {
      const b = measureQuickBox(archive, i);
      if (b.pts < 14) continue;
      cleanAll.push(i);
      if (
        b.aspect >= 0.36 &&
        b.aspect <= 0.74 &&
        b.bh >= 46 &&
        b.pts >= 56 &&
        b.contours >= 2 &&
        b.contours <= 6
      ) {
        tallShamans.push(i);
      }
      if (b.aspect >= 0.42 && b.aspect <= 0.85 && b.bh >= 36 && b.pts >= 34 && b.contours <= 3) {
        adorants.push(i);
      }
      if (b.aspect <= 0.34 && b.bh >= 38 && b.contours === 1 && b.pts <= 72) {
        rays.push(i);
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
        if (
          b.aspect >= 0.34 &&
          b.aspect <= 0.76 &&
          b.bh >= 42 &&
          b.contours >= 3 &&
          b.contours <= 10 &&
          b.pts >= 54
        ) {
          trees.push(i);
        }
        if (
          b.aspect >= 0.84 &&
          b.aspect <= 1.18 &&
          b.roundness >= 0.72 &&
          b.bw >= 26 &&
          b.contours >= 3 &&
          b.contours <= 10 &&
          b.pts >= 40
        ) {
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
    rays: safe(rays, safe(verticalSpokes, safe(adorants))),
    stags: safe(stags),
    tallShamans: safe(tallShamans, safe(adorants)),
    adorants: safe(adorants),
    verticalSpokes: safe(verticalSpokes, safe(tallShamans, safe(adorants))),
    footprints: safe(footprints, safe(verticalSpokes, safe(adorants))),
    trees: safe(trees, safe(verticalSpokes, safe(tallShamans))),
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
    return archive.getCollectionGlyph(activeCollection, Math.floor(index));
  }
  if (typeof archive.getGlyph === 'function' && pool.length > 0) {
    const wrapped = ((Math.floor(index) % pool.length) + pool.length) % pool.length;
    return archive.getGlyph(pool[wrapped]);
  }
  if (typeof archive.getCollectionGlyph === 'function') {
    return archive.getCollectionGlyph('all', Math.floor(index));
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
// Per-Stem Audio-Visual Correspondence Helpers (Zero Size Pulsing, Zero Drift When Paused)
// ============================================================================

/**
 * Maps a carving's assigned musical stem energy (0..1) + rhythmic spotlight (0..1)
 * to crisp archival chalk luminance (0..255).
 * - When paused (!playing): returns 255 so static gallery screenshots render as pure chalk prints.
 * - When playing: resting strata sit at poised obsidian contrast while active stems blaze to 255!
 */
function stemShade(
  playing: boolean,
  stemEnergy: number,
  spotlight = 0,
  floor = 104
): number {
  if (!playing) return 255;
  const drive = clamp(Math.max(stemEnergy, spotlight * 0.95) + stemEnergy * spotlight * 0.35, 0, 1);
  const curved = Math.pow(drive, 0.72);
  return Math.round(clamp(floor + (255 - floor) * curved, 72, 255));
}

function stereoBoost(directive: AdaptiveAudioDirective, side: -1 | 0 | 1): number {
  if (side === 0) return 0;
  const pan = clamp(directive.transientPan ?? directive.stereoPan, -1, 1);
  const antiphony = directive.antiphonySide ?? 0;
  const matchPan = Math.max(0, side * pan);
  const matchAntiphony = antiphony === side ? 0.32 : 0;
  return clamp(matchPan * 0.85 + matchAntiphony, 0, 1);
}

function circularSpotlight(slotNorm: number, headNorm: number, width: number): number {
  let d = Math.abs((((slotNorm - headNorm) % 1) + 1.5) % 1 - 0.5);
  if (d > width) return 0;
  const t = 1 - d / Math.max(1e-4, width);
  return t * t * (3 - 2 * t);
}

function barBeatIndex(directive: AdaptiveAudioDirective): 0 | 1 | 2 | 3 {
  const beatCount = Math.floor(Math.max(0, directive.tempoClock * 2 + 1e-4));
  return ((beatCount % 4) + 4) % 4 as 0 | 1 | 2 | 3;
}

// ============================================================================
// 0. Solar Cosmogram Rock-Carving Wall (IMG_7320 — NEW)
// ============================================================================

interface WallTapestrySlot {
  x: number;
  y: number;
  size: number;
  role: 'ship' | 'stag' | 'shaman' | 'adorant' | 'wheel' | 'spoke' | 'dot';
  tilt: number;
  flip: boolean;
  seedIdx: number;
  zone: 0 | 1 | 2; // 0 = top high-register, 1 = mid vocal/harmony, 2 = lower bass/kick
  side: -1 | 0 | 1;
}

const solarWallLayoutCache = new Map<
  string,
  {
    cx: number;
    cy: number;
    sunR: number;
    haloSlots: WallTapestrySlot[];
    wallSlots: WallTapestrySlot[];
  }
>();

function getSolarWallLayout(w: number, h: number) {
  const key = `${Math.round(w)}x${Math.round(h)}`;
  const cached = solarWallLayoutCache.get(key);
  if (cached) return cached;

  const minDim = Math.min(w, h);
  const landscape = w >= h;
  const cx = w * 0.5;
  const cy = h * (landscape ? 0.335 : 0.285);
  const sunR = minDim * (landscape ? 0.185 : 0.178);

  const placed: Array<{ x: number; y: number; rx: number; ry: number }> = [
    // Reserve the radiant concentric solar mandala sanctuary
    { x: cx, y: cy, rx: sunR * 1.13, ry: sunR * 1.13 },
  ];

  const fits = (x: number, y: number, rx: number, ry: number, pad = 3): boolean => {
    if (x - rx < w * 0.012 || x + rx > w * 0.988 || y - ry < h * 0.012 || y + ry > h * 0.988) {
      return false;
    }
    for (let i = 0; i < placed.length; i++) {
      const p = placed[i];
      const dx = Math.abs(x - p.x);
      const dy = Math.abs(y - p.y);
      if (dx < rx + p.rx + pad && dy < ry + p.ry + pad) {
        // Elliptical check for round sanctuary core, box check for carvings
        if (i === 0) {
          const nd = Math.hypot(dx / (rx + p.rx + pad), dy / (ry + p.ry + pad));
          if (nd < 0.98) return false;
        } else {
          return false;
        }
      }
    }
    return true;
  };

  const haloSlots: WallTapestrySlot[] = [];
  const wallSlots: WallTapestrySlot[] = [];

  // 1. Grand ceremonial flagship directly below the sun worshippers (signature focal ship of IMG_7320)
  const grandShipY = cy + sunR * (landscape ? 1.84 : 1.92);
  const grandShipSize = minDim * (landscape ? 0.225 : 0.27);
  if (grandShipY + grandShipSize * 0.24 < h * 0.94) {
    const rx = grandShipSize * 0.52;
    const ry = grandShipSize * 0.23;
    placed.push({ x: cx, y: grandShipY, rx, ry });
    haloSlots.push({
      x: cx,
      y: grandShipY,
      size: grandShipSize,
      role: 'ship',
      tilt: 0,
      flip: false,
      seedIdx: 0,
      zone: 2,
      side: 0,
    });
  }

  // 2. Flanking left/right crewed longships embracing the solar disc (IMG_7320)
  const flankShips: ReadonlyArray<[number, number, number, number]> = [
    [-1.68, -0.06, 0.165, 2],
    [1.68, -0.06, 0.165, 3],
    [-1.56, 0.6, 0.175, 5],
    [1.56, 0.6, 0.175, 6],
    [-1.64, 1.28, 0.195, 8],
    [1.64, 1.28, 0.195, 9],
  ];
  for (const [ox, oy, sf, seed] of flankShips) {
    const sx = cx + ox * sunR;
    const sy = cy + oy * sunR;
    const sz = minDim * sf;
    const rx = sz * 0.52;
    const ry = sz * 0.23;
    if (fits(sx, sy, rx, ry, 5)) {
      placed.push({ x: sx, y: sy, rx, ry });
      haloSlots.push({
        x: sx,
        y: sy,
        size: sz,
        role: 'ship',
        tilt: ox < 0 ? 0.08 : -0.08,
        flip: ox > 0,
        seedIdx: seed,
        zone: 1,
        side: ox < 0 ? -1 : 1,
      });
    }
  }

  // 3. Radial crown & lower arc of raised-arm sun worshippers / archers around the solar corona (IMG_7320)
  const worshipAnglesDeg = [
    -134, -117, -100, -83, -66, -49, // Upper crown worshippers
    54, 71, 88, 105, 122,            // Lower sun-adorant chorus
  ];
  worshipAnglesDeg.forEach((deg, idx) => {
    const rad = (deg * Math.PI) / 180;
    const r = sunR * 1.35;
    const wx = cx + Math.cos(rad) * r;
    const wy = cy + Math.sin(rad) * r;
    const sz = minDim * 0.08;
    const rx = sz * 0.38;
    const ry = sz * 0.52;
    if (fits(wx, wy, rx, ry, 3.5)) {
      placed.push({ x: wx, y: wy, rx, ry });
      haloSlots.push({
        x: wx,
        y: wy,
        size: sz,
        role: idx % 4 === 1 ? 'shaman' : 'adorant',
        tilt: clamp(Math.cos(rad) * 0.22, -0.24, 0.24),
        flip: wx < cx,
        seedIdx: idx * 3 + 1,
        zone: wy < cy ? 0 : 1,
        side: wx < cx - sunR * 0.22 ? -1 : wx > cx + sunR * 0.22 ? 1 : 0,
      });
    }
  });

  // 4. Deterministic non-overlapping rock-wall tapestry packing out to all 4 edges (IMG_7320)
  const gridCols = landscape ? 18 : 13;
  const gridRows = landscape ? 13 : 19;
  const cellW = (w * 0.96) / gridCols;
  const cellH = (h * 0.96) / gridRows;

  const cellOrder: Array<{ gx: number; gy: number; prio: number }> = [];
  for (let gy = 0; gy < gridRows; gy++) {
    for (let gx = 0; gx < gridCols; gx++) {
      cellOrder.push({
        gx,
        gy,
        prio: hash01(gy * 131 + gx * 73 + 19),
      });
    }
  }
  cellOrder.sort((a, b) => a.prio - b.prio);

  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < cellOrder.length; k++) {
      const { gx, gy } = cellOrder[k];
      const seed = gy * 197 + gx * 89 + pass * 911;
      const jx = (hash01(seed + 3) - 0.5) * cellW * 0.52;
      const jy = (hash01(seed + 7) - 0.5) * cellH * 0.52;
      const x = w * 0.02 + (gx + 0.5) * cellW + jx;
      const y = h * 0.02 + (gy + 0.5) * cellH + jy;
      const yNorm = y / h;
      const zone: 0 | 1 | 2 = yNorm < 0.34 ? 0 : yNorm < 0.68 ? 1 : 2;
      const side: -1 | 0 | 1 = x < w * 0.42 ? -1 : x > w * 0.58 ? 1 : 0;

      const pick = hash01(seed + 13);
      let role: WallTapestrySlot['role'];
      let sizeFrac: number;
      let aspectX = 0.5;
      let aspectY = 0.5;

      if (pass === 0) {
        if (pick < 0.22) {
          role = 'ship';
          sizeFrac = 0.118 + 0.046 * hash01(seed + 17);
          aspectX = 0.52;
          aspectY = 0.23;
        } else if (pick < 0.48) {
          role = 'stag';
          sizeFrac = 0.072 + 0.026 * hash01(seed + 19);
          aspectX = 0.5;
          aspectY = 0.38;
        } else if (pick < 0.64) {
          role = 'shaman';
          sizeFrac = 0.078 + 0.026 * hash01(seed + 23);
          aspectX = 0.38;
          aspectY = 0.52;
        } else if (pick < 0.78) {
          role = 'wheel';
          sizeFrac = 0.052 + 0.022 * hash01(seed + 29);
          aspectX = 0.52;
          aspectY = 0.52;
        } else {
          role = 'adorant';
          sizeFrac = 0.062 + 0.02 * hash01(seed + 31);
          aspectX = 0.38;
          aspectY = 0.5;
        }
      } else {
        // Pass B: Finer interstitial adorants, fir-tree spokes, stags, and cup-mark constellations
        if (pick < 0.44) {
          role = 'adorant';
          sizeFrac = 0.044 + 0.015 * hash01(seed + 37);
          aspectX = 0.38;
          aspectY = 0.5;
        } else if (pick < 0.68) {
          role = 'spoke';
          sizeFrac = 0.048 + 0.018 * hash01(seed + 41);
          aspectX = 0.32;
          aspectY = 0.52;
        } else if (pick < 0.84) {
          role = 'stag';
          sizeFrac = 0.05 + 0.016 * hash01(seed + 43);
          aspectX = 0.5;
          aspectY = 0.36;
        } else {
          role = 'dot';
          sizeFrac = 0.018 + 0.008 * hash01(seed + 47);
          aspectX = 0.52;
          aspectY = 0.52;
        }
      }

      const size = minDim * sizeFrac;
      const rx = size * aspectX;
      const ry = size * aspectY;
      if (!fits(x, y, rx, ry, pass === 0 ? 5.5 : 4.0)) continue;

      placed.push({ x, y, rx, ry });
      wallSlots.push({
        x,
        y,
        size,
        role,
        tilt: role === 'ship' || role === 'wheel' ? 0 : (hash01(seed + 53) - 0.5) * 0.18,
        flip: hash01(seed + 59) > 0.5,
        seedIdx: (gx * 7 + gy * 13 + pass * 17) % 97,
        zone,
        side,
      });
    }
  }

  const built = { cx, cy, sunR, haloSlots, wallSlots };
  if (solarWallLayoutCache.size > 12) solarWallLayoutCache.clear();
  solarWallLayoutCache.set(key, built);
  return built;
}

function buildSolarWall(
  w: number,
  h: number,
  archive: PetroglyphArchive,
  directive: AdaptiveAudioDirective,
  playing: boolean,
  activeCollection: ArchiveCollectionId
): ArchivePlacement[] {
  const pools = getIdeaPools(archive);
  const layout = getSolarWallLayout(w, h);
  const { cx, cy, sunR, haloSlots, wallSlots } = layout;

  const { kick, bass, perc, harmony, voice, air } = directive.stems;
  const highMelodic = directive.ranges?.highMelodic ?? air;
  const beatPulse = directive.tempoBeatPulse;
  const beatPhase = playing ? directive.beatPhase : 0;
  const barBeat = barBeatIndex(directive);

  // Quantized beat-locked ratchet angles (hold dead still when paused or in silent breaks!)
  const rayRatchet = playing ? directive.tempoClock * ((Math.PI * 2) / 36) : 0;
  const innerRatchet = playing ? -directive.tempoClock * ((Math.PI * 2) / 20) : 0;

  const kickIdx = Math.floor(directive.kickWalk * 0.4);
  const bassIdx = Math.floor(directive.bassWalk * 0.4);
  const voiceIdx = Math.floor(directive.voiceWalk * 0.45);
  const percIdx = Math.floor(directive.percWalk * 0.45);
  const harmIdx = Math.floor(directive.harmonyWalk * 0.4);
  const airIdx = Math.floor(directive.airWalk * 0.45 + (directive.highMelodicWalk ?? 0) * 0.35);

  const out: ArchivePlacement[] = [];
  let key = 0;

  // 1. Central Solar Core Wheel — Kick + Sub-Bass Anchor (IMG_7320 concentric target bullseye)
  out.push({
    key: key++,
    glyph: pickFromPool(archive, pools.wheels, kickIdx + 2, activeCollection),
    x: cx,
    y: cy,
    size: sunR * 0.64,
    rot: playing ? (barBeat * Math.PI) / 4 : 0,
    flip: false,
    shade: stemShade(playing, Math.max(kick, beatPulse), beatPulse, 144),
    freeRot: true,
  });

  // 2. Inner 20-motif Spoke & Cup-Mark Ring (10 radial spokes alternating with 10 cup-marks) — Bass & Harmony
  const innerCount = 20;
  const rInner = sunR * 0.5;
  const innerRayGlyph = pickFromPool(archive, pools.rays, bassIdx, activeCollection);
  const dotGlyph = pickFromPool(archive, pools.dots, airIdx, activeCollection);
  for (let i = 0; i < innerCount; i++) {
    const theta = innerRatchet + (i * Math.PI * 2) / innerCount;
    const isRay = i % 2 === 0;
    const spot = circularSpotlight(i / innerCount, beatPhase, 0.22);
    out.push({
      key: key++,
      glyph: isRay ? innerRayGlyph : dotGlyph,
      x: cx + Math.cos(theta) * rInner,
      y: cy + Math.sin(theta) * rInner,
      size: isRay ? sunR * 0.24 : sunR * 0.1,
      rot: theta + Math.PI / 2,
      flip: false,
      shade: stemShade(playing, isRay ? bass : harmony, spot, 130),
      freeRot: true,
    });
  }

  // 3. Radiant 36-Spoke Sun-Ray Comb Ring — Snare / Percussion Ratchet + Circular Beat Wave (IMG_7320)
  const rayCount = 36;
  const rRays = sunR * 0.75;
  const outerRayGlyph = pickFromPool(archive, pools.rays, percIdx + 1, activeCollection);
  for (let i = 0; i < rayCount; i++) {
    const theta = rayRatchet + (i * Math.PI * 2) / rayCount;
    const wave4 = circularSpotlight(((i * 4) % rayCount) / rayCount, beatPhase, 0.28);
    out.push({
      key: key++,
      glyph: outerRayGlyph,
      x: cx + Math.cos(theta) * rRays,
      y: cy + Math.sin(theta) * rRays,
      size: sunR * 0.235,
      rot: theta + Math.PI / 2,
      flip: i % 2 === 1,
      shade: stemShade(playing, Math.max(perc, kick * 0.72), wave4, 132),
      freeRot: true,
    });
  }

  // 4. Double Concentric Cup-Mark Dot Corona (34 inner dots + 42 outer dots) — Hi-Hat / Air & High-Melodic Shimmer
  const dotRings: ReadonlyArray<[number, number, number]> = [
    [34, sunR * 0.93, sunR * 0.074],
    [42, sunR * 1.06, sunR * 0.07],
  ];
  dotRings.forEach(([cnt, rad, sz], ringIdx) => {
    const phaseHead = ringIdx === 0 ? beatPhase : (1 - beatPhase) % 1;
    const ringStem = ringIdx === 0 ? highMelodic : air;
    for (let i = 0; i < cnt; i++) {
      const theta = (i * Math.PI * 2) / cnt + (ringIdx === 1 ? Math.PI / cnt : 0);
      const spot = circularSpotlight(((i * 2) % cnt) / cnt, phaseHead, 0.24);
      out.push({
        key: key++,
        glyph: dotGlyph,
        x: cx + Math.cos(theta) * rad,
        y: cy + Math.sin(theta) * rad,
        size: sz,
        rot: 0,
        flip: false,
        shade: stemShade(playing, Math.max(ringStem, perc * 0.55), spot, 126),
      });
    }
  });

  // 5. Immediate Worshipper Chorus & Ceremonial Flanking Longships
  const emitSlot = (slot: WallTapestrySlot, isHalo: boolean) => {
    const pool =
      slot.role === 'ship'
        ? pools.ships
        : slot.role === 'stag'
        ? pools.stags
        : slot.role === 'shaman'
        ? pools.tallShamans
        : slot.role === 'wheel'
        ? pools.wheels
        : slot.role === 'spoke'
        ? pools.verticalSpokes
        : slot.role === 'dot'
        ? pools.dots
        : pools.adorants;

    const walk =
      slot.role === 'ship'
        ? bassIdx
        : slot.role === 'stag'
        ? harmIdx
        : slot.role === 'shaman' || slot.role === 'adorant'
        ? voiceIdx
        : slot.role === 'wheel' || slot.role === 'dot'
        ? airIdx
        : percIdx;

    const roleStem =
      slot.role === 'ship'
        ? Math.max(bass, kick * 0.85)
        : slot.role === 'stag'
        ? harmony
        : slot.role === 'shaman'
        ? Math.max(voice, kick * 0.7)
        : slot.role === 'adorant'
        ? Math.max(voice, perc * 0.65)
        : slot.role === 'wheel'
        ? Math.max(highMelodic, air)
        : slot.role === 'dot'
        ? air
        : perc;

    const zoneStem =
      slot.zone === 2
        ? Math.max(kick, bass)
        : slot.zone === 1
        ? Math.max(voice, harmony)
        : Math.max(highMelodic, air, perc * 0.75);

    const sideEnergy = stereoBoost(directive, slot.side);
    // Outward radial shockwave from the solar disc Center on every beat!
    const distNorm = clamp(Math.hypot(slot.x - cx, slot.y - cy) / Math.hypot(w, h), 0, 1);
    const radialWave = playing
      ? circularSpotlight(distNorm, beatPhase, 0.22) * Math.max(kick, beatPulse, perc * 0.8)
      : 0;

    const combinedStem = clamp(
      roleStem * 0.62 + zoneStem * 0.38 + sideEnergy * 0.32,
      0,
      1
    );
    const danceFlip =
      playing &&
      (slot.role === 'adorant' || slot.role === 'shaman') &&
      (barBeat + slot.seedIdx) % 2 === 1
        ? !slot.flip
        : slot.flip;

    out.push({
      key: key++,
      glyph: pickFromPool(archive, pool, walk + slot.seedIdx, activeCollection),
      x: slot.x,
      y: slot.y,
      size: slot.size,
      rot: slot.tilt,
      flip: danceFlip,
      shade: stemShade(playing, combinedStem, radialWave, isHalo ? 132 : 98),
      freeRot: slot.tilt !== 0,
    });
  };

  for (const s of haloSlots) emitSlot(s, true);
  for (const s of wallSlots) emitSlot(s, false);

  return out;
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

  // Beat-locked diagonal wave crest propagation (holds completely still when paused or in silence!)
  const waveShift = playing
    ? directive.tempoClock * 0.85 + directive.melodicFlow * 0.25
    : 0.42;
  const walkStep = Math.floor(directive.kickWalk * 0.5 + directive.voiceWalk * 0.35);

  const { kick, bass, perc, harmony, voice, air } = directive.stems;
  const highMelodic = directive.ranges?.highMelodic ?? air;
  const pan = clamp(directive.transientPan ?? directive.stereoPan, -1, 1);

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
    const pitchAlt = 1 - v; // bottom = 0 (sub-bass/kick), top = 1 (air/highMelodic)
    const rowStem =
      pitchAlt < 0.22
        ? Math.max(kick, bass * 0.9)
        : pitchAlt < 0.46
        ? Math.max(bass, harmony * 0.85)
        : pitchAlt < 0.74
        ? Math.max(voice, harmony * 0.8, perc * 0.7)
        : Math.max(highMelodic, air, perc * 0.75);

    const rowColl = rowCollections[r % rowCollections.length];
    const rowBase = r * 19 + walkStep;
    for (let c = 0; c < cols; c++) {
      const u = cols > 1 ? c / (cols - 1) : 0.5;
      // Sweeping diagonal crest matching IMG_7310: geometry depends ONLY on tempoClock/melodicFlow (never amplitude!)
      const phase = (v * 1.18 - u * 0.66) * Math.PI * 2 - waveShift;
      const swell = Math.pow(0.5 + 0.5 * Math.cos(phase), 2.15);
      const scaleFrac = 0.17 + 0.79 * swell;

      const panGain = clamp(1 + (u * 2 - 1) * pan * 0.45, 0.65, 1.35);
      const crestSpotlight = swell * Math.max(directive.tempoBeatPulse, rowStem);
      const glyph = pickCollectionWalk(archive, rowColl, rowBase + c, activeCollection);
      out.push({
        key: key++,
        glyph,
        x: padX + (c + 0.5) * stepX,
        y: padY + (r + 0.5) * stepY,
        size: unit * scaleFrac,
        rot: 0,
        flip: playing && rowColl === 'humans' && swell > 0.72 && (c + Math.floor(directive.percWalk)) % 2 === 1,
        shade: stemShade(playing, clamp(rowStem * panGain, 0, 1), crestSpotlight, 96),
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

  // Beat-spring triskelion hub ratchet (snaps 30 deg per musical beat, locks still in silence!)
  const spin = playing ? directive.tempoClock * (Math.PI / 6) : 0;
  const hubIdx = Math.floor(directive.kickWalk * 0.5) + 3;
  const shipIdx = Math.floor(directive.bassWalk * 0.5) + 5;
  const wheelIdx = Math.floor(directive.airWalk * 0.5) + 2;
  const stagIdx = Math.floor(directive.voiceWalk * 0.5) + 4;
  const dancerIdx = Math.floor(directive.percWalk * 0.5) + 7;

  const { kick, bass, perc, harmony, voice, air } = directive.stems;
  const barBeat = barBeatIndex(directive);

  const out: ArchivePlacement[] = [];
  let key = 0;

  // 1. Center conjoined 3-spoke triskelion hub — Kick / Bass / Snare triad
  const spokeGlyph = pickFromPool(archive, pools.verticalSpokes, hubIdx, activeCollection);
  const spokeSize = minDim * 0.305;
  const spokeR = spokeSize * 0.43;
  const hubStems = [Math.max(kick, directive.tempoBeatPulse), bass, perc] as const;
  for (let s = 0; s < 3; s++) {
    const theta = -Math.PI / 2 + (s * Math.PI * 2) / 3 + spin;
    const isBeatSpoke = playing && barBeat % 3 === s;
    out.push({
      key: key++,
      glyph: spokeGlyph,
      x: cx + Math.cos(theta) * spokeR,
      y: cy + Math.sin(theta) * spokeR,
      size: spokeSize,
      rot: theta + Math.PI / 2,
      flip: s === 2,
      shade: stemShade(playing, hubStems[s], isBeatSpoke ? directive.tempoBeatPulse : 0, 128),
      freeRot: true,
    });
  }

  // 2. Bilateral mirror-paired outer halo of ships, sun-spirals, stags, and dancers (IMG_7311)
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

    const roleStem =
      spec.role === 'ship'
        ? Math.max(bass, kick * 0.75)
        : spec.role === 'wheel'
        ? Math.max(air, directive.ranges?.highMelodic ?? 0)
        : spec.role === 'stag'
        ? Math.max(voice, harmony * 0.75)
        : Math.max(perc, voice * 0.65);

    const arcSpot = playing
      ? circularSpotlight(spec.degFromTop / 180, directive.beatPhase, 0.24)
      : 0;

    // Right twin (+1) & Left mirror twin (-1) respond directly to Right vs Left stereo transients!
    for (const side of [1, -1] as const) {
      const x = cx + side * Math.sin(rad) * radius;
      const y = cy - Math.cos(rad) * radius;
      const sideGain = stereoBoost(directive, side);
      out.push({
        key: key++,
        glyph,
        x,
        y,
        size,
        rot: side * spec.tilt,
        flip: side < 0,
        shade: stemShade(playing, clamp(roleStem + sideGain * 0.42, 0, 1), arcSpot, 108),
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
  playing: boolean,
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

  const { kick, bass, perc, harmony, voice, air } = directive.stems;
  const highMelodic = directive.ranges?.highMelodic ?? air;
  const barBeat = barBeatIndex(directive);

  const patchSpecs: ReadonlyArray<{
    fam: ArchiveCollectionId;
    stem: number;
    walk: number;
  }> = [
    { fam: 'humans', stem: Math.max(voice, kick * 0.6), walk: Math.floor(directive.voiceWalk * 0.7) },
    { fam: 'ships', stem: Math.max(bass, kick * 0.85), walk: Math.floor(directive.bassWalk * 0.7) },
    { fam: 'symbols', stem: Math.max(air, highMelodic), walk: Math.floor(directive.airWalk * 0.7) },
    { fam: 'animals', stem: Math.max(harmony, voice * 0.65), walk: Math.floor(directive.harmonyWalk * 0.7) },
    { fam: 'new_global', stem: Math.max(perc, kick * 0.55), walk: Math.floor(directive.percWalk * 0.7) },
    { fam: 'entire_corpus_highlight', stem: Math.max(kick, directive.tempoBeatPulse), walk: Math.floor(directive.kickWalk * 0.7) },
  ];

  const out: ArchivePlacement[] = [];
  let key = 0;
  let patchOrdinal = 0;

  for (let by = 0; by < macroRows; by++) {
    for (let bx = 0; bx < macroCols; bx++) {
      if ((bx + by) % 2 !== 0) continue;
      const spec = patchSpecs[patchOrdinal % patchSpecs.length];
      const isSpotlightPatch = playing && patchOrdinal % 4 === barBeat;
      const side: -1 | 0 | 1 =
        bx < (macroCols - 1) * 0.36 ? -1 : bx > (macroCols - 1) * 0.64 ? 1 : 0;
      const sideEnergy = stereoBoost(directive, side);
      const blockSeed = (by * macroCols + bx) * 29 + spec.walk;
      const x0 = padX + bx * blockW + innerPad;
      const y0 = padY + by * blockH + innerPad;

      for (let sy = 0; sy < subN; sy++) {
        for (let sx = 0; sx < subN; sx++) {
          const idx = blockSeed + sy * subN + sx;
          const glyph = pickCollectionWalk(archive, spec.fam, idx, activeCollection);
          // Concentric Manhattan ring inside each 5x5 patch (0 = center jewel, 2 = outer border)
          const ringDist = Math.max(Math.abs(sx - 2), Math.abs(sy - 2)) / 2;
          const ringWave = playing
            ? circularSpotlight(ringDist * 0.65, directive.beatPhase, 0.34) * spec.stem
            : 0;
          const spot = isSpotlightPatch ? Math.max(directive.tempoBeatPulse, ringWave) : ringWave;
          out.push({
            key: key++,
            glyph,
            x: x0 + (sx + 0.5) * cellW,
            y: y0 + (sy + 0.5) * cellH,
            size: glyphSize,
            rot: 0,
            flip: (bx + sx + (playing && isSpotlightPatch ? 1 : 0)) % 4 === 3,
            shade: stemShade(playing, clamp(spec.stem + sideEnergy * 0.3, 0, 1), spot, 98),
          });
        }
      }
      patchOrdinal++;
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

  // Mechanical Bronze Age calendar ratchets locked to musical beat steps (zero drift when paused or silent!)
  const spinInner = playing ? 0.28 + directive.tempoClock * ((Math.PI * 2) / 12) : 0.28;
  const spinMid = playing ? -directive.tempoClock * ((Math.PI * 2) / 22) : 0;
  const spinOuter = playing ? directive.tempoClock * ((Math.PI * 2) / 30) : 0;

  const { kick, bass, perc, harmony, voice, air } = directive.stems;
  const highMelodic = directive.ranges?.highMelodic ?? air;
  const beatPhase = playing ? directive.beatPhase : 0;
  const barBeat = barBeatIndex(directive);

  const shipHero = pickFromPool(
    archive,
    pools.ships,
    Math.floor(directive.bassWalk * 0.35) + 1,
    activeCollection
  );
  const shipRing = pickFromPool(
    archive,
    pools.ships,
    Math.floor(directive.bassWalk * 0.35) + 7,
    activeCollection
  );
  const crewGlyph = pickFromPool(
    archive,
    pools.adorants,
    Math.floor(directive.kickWalk * 0.4) + 3,
    activeCollection
  );
  const stagGlyph = pickFromPool(
    archive,
    pools.stags,
    Math.floor(directive.voiceWalk * 0.4) + 2,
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
    Math.floor(directive.percWalk * 0.4) + 9,
    activeCollection
  );

  const out: ArchivePlacement[] = [];
  let key = 0;

  // 1. Inner 3 monumental Bronze Age horned ships forming a sacred triangle — Kick & Sub-Bass!
  const rInner = minDim * 0.132;
  const innerShipSize = minDim * 0.235;
  for (let i = 0; i < 3; i++) {
    const theta = spinInner - Math.PI / 2 + (i * Math.PI * 2) / 3;
    const isBeatShip = playing && barBeat % 3 === i;
    out.push({
      key: key++,
      glyph: shipHero,
      x: cx + Math.cos(theta) * rInner,
      y: cy + Math.sin(theta) * rInner,
      size: innerShipSize,
      rot: theta - Math.PI / 2,
      flip: false,
      shade: stemShade(
        playing,
        Math.max(kick, directive.tempoBeatPulse, bass * 0.7),
        isBeatShip ? 1 : directive.tempoBeatPulse * 0.75,
        134
      ),
      freeRot: true,
    });
  }

  // 2. Middle unbroken tangential ring: 11 crewed ships (Bass/Harmony) alternating with 11 upright crew dancers (Snare/Perc)
  const midCount = 11;
  const rMid = minDim * 0.322;
  const midShipSize = minDim * 0.145;
  const midCrewSize = minDim * 0.056;
  for (let i = 0; i < midCount; i++) {
    const slotNorm = i / midCount;
    const waveSpot = circularSpotlight(slotNorm, beatPhase, 0.24);
    const aShip = spinMid + slotNorm * Math.PI * 2;
    const shipSide: -1 | 0 | 1 = Math.cos(aShip) < -0.25 ? -1 : Math.cos(aShip) > 0.25 ? 1 : 0;
    out.push({
      key: key++,
      glyph: shipRing,
      x: cx + Math.cos(aShip) * rMid,
      y: cy + Math.sin(aShip) * rMid,
      size: midShipSize,
      rot: aShip + Math.PI / 2,
      flip: false,
      shade: stemShade(
        playing,
        clamp(Math.max(bass, harmony * 0.85) + stereoBoost(directive, shipSide) * 0.35, 0, 1),
        waveSpot,
        116
      ),
      freeRot: true,
    });

    const aCrew = aShip + Math.PI / midCount;
    const crewSpot = circularSpotlight((i + 0.5) / midCount, (1 - beatPhase) % 1, 0.24);
    out.push({
      key: key++,
      glyph: crewGlyph,
      x: cx + Math.cos(aCrew) * rMid,
      y: cy + Math.sin(aCrew) * rMid,
      size: midCrewSize,
      rot: aCrew + Math.PI / 2,
      flip: (i + (playing ? barBeat : 0)) % 2 === 1,
      shade: stemShade(playing, Math.max(perc, kick * 0.65), crewSpot, 112),
      freeRot: true,
    });
  }

  // 3. Outer unbroken calendar ring: 10 triads of (stag = Harmony/Melody, adorant = Lead Voice, solar wheel = Air/Hi-Hat)
  const triads = 10;
  const outerSlots = triads * 3;
  const rOuter = minDim * 0.432;
  for (let i = 0; i < outerSlots; i++) {
    const a = spinOuter + (i * Math.PI * 2) / outerSlots;
    const mod = i % 3;
    const glyph = mod === 0 ? stagGlyph : mod === 1 ? adorantGlyph : wheelGlyph;
    const size =
      mod === 0 ? minDim * 0.098 : mod === 1 ? minDim * 0.068 : minDim * 0.056;
    const triadStem =
      mod === 0
        ? Math.max(harmony, voice * 0.72)
        : mod === 1
        ? Math.max(voice, perc * 0.6)
        : Math.max(air, highMelodic);
    const outerSide: -1 | 0 | 1 = Math.cos(a) < -0.25 ? -1 : Math.cos(a) > 0.25 ? 1 : 0;
    const outerSpot = circularSpotlight(((i * 2) % outerSlots) / outerSlots, beatPhase, 0.22);
    out.push({
      key: key++,
      glyph,
      x: cx + Math.cos(a) * rOuter,
      y: cy + Math.sin(a) * rOuter,
      size,
      rot: mod === 2 ? a : a + Math.PI / 2,
      flip: mod === 1 && playing && barBeat % 2 === 1,
      shade: stemShade(
        playing,
        clamp(triadStem + stereoBoost(directive, outerSide) * 0.35, 0, 1),
        outerSpot,
        108
      ),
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
  playing: boolean,
  activeCollection: ArchiveCollectionId
): ArchivePlacement[] {
  const pools = getIdeaPools(archive);
  const minDim = Math.min(w, h);
  const landscape = w >= h;

  const { kick, bass, perc, harmony, voice, air } = directive.stems;
  const r = directive.ranges;
  const barBeat = barBeatIndex(directive);

  const shamanStep = Math.floor(directive.kickWalk * 0.35 + directive.voiceWalk * 0.35) + 1;
  const skyStep = Math.floor(directive.voiceWalk * 0.45 + directive.percWalk * 0.35);

  const out: ArchivePlacement[] = [];

  // 1. Colossal lower-left foreground storyteller/shaman — Lead Voice & Kick Drum Anchor!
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
    flip: playing && barBeat === 2 && perc > 0.42,
    shade: stemShade(playing, Math.max(voice, kick, directive.tempoBeatPulse), directive.tempoBeatPulse, 146),
  });

  // 2. 11 Floating Sky Carvings — each mapped 1-to-1 to a specific frequency band & musical stem!
  const skySlots: ReadonlyArray<{
    xf: number;
    yf: number;
    sf: number;
    role: 'ship' | 'wheel' | 'stag' | 'adorant';
    off: number;
    bandEnergy: number;
    walk: number;
  }> = [
    { xf: landscape ? 0.42 : 0.24, yf: landscape ? 0.16 : 0.19, sf: 0.092, role: 'ship', off: 1, bandEnergy: r?.pitchedBass ?? bass, walk: Math.floor(directive.bassWalk * 0.6) },
    { xf: 0.72, yf: 0.18, sf: 0.142, role: 'ship', off: 4, bandEnergy: Math.max(bass, kick * 0.8), walk: Math.floor(directive.bassWalk * 0.5) },
    { xf: 0.87, yf: 0.31, sf: 0.155, role: 'ship', off: 8, bandEnergy: r?.lowHarmony ?? harmony, walk: Math.floor(directive.harmonyWalk * 0.6) },
    { xf: 0.58, yf: 0.33, sf: 0.068, role: 'wheel', off: 2, bandEnergy: Math.max(air, r?.airShimmer ?? 0), walk: Math.floor(directive.airWalk * 0.7) },
    { xf: landscape ? 0.44 : 0.39, yf: 0.37, sf: 0.072, role: 'adorant', off: 3, bandEnergy: r?.highMelodic ?? air, walk: Math.floor((directive.highMelodicWalk ?? 0) * 0.7) },
    { xf: 0.59, yf: 0.49, sf: 0.078, role: 'adorant', off: 6, bandEnergy: r?.soloVoice ?? voice, walk: Math.floor(directive.voiceWalk * 0.7) },
    { xf: 0.79, yf: 0.47, sf: 0.105, role: 'stag', off: 2, bandEnergy: r?.highHarmony ?? harmony, walk: Math.floor(directive.harmonyWalk * 0.7) },
    { xf: 0.71, yf: 0.58, sf: 0.086, role: 'adorant', off: 9, bandEnergy: r?.crackPerc ?? perc, walk: Math.floor(directive.percWalk * 0.7) },
    { xf: 0.55, yf: 0.65, sf: 0.092, role: 'adorant', off: 12, bandEnergy: r?.woodPerc ?? perc, walk: Math.floor(directive.percWalk * 0.6) },
    { xf: 0.88, yf: 0.61, sf: 0.074, role: 'adorant', off: 15, bandEnergy: Math.max(voice, harmony * 0.75), walk: skyStep },
    { xf: 0.79, yf: 0.73, sf: 0.088, role: 'adorant', off: 18, bandEnergy: Math.max(kick, bass * 0.8), walk: Math.floor(directive.kickWalk * 0.6) },
  ];

  const pitchSpotNorm = clamp(directive.leadPitchNorm, 0, 1);
  skySlots.forEach((slot, idx) => {
    const pool =
      slot.role === 'ship'
        ? pools.ships
        : slot.role === 'wheel'
        ? pools.wheels
        : slot.role === 'stag'
        ? pools.stags
        : pools.adorants;
    const altNorm = 1 - slot.yf;
    const pitchMatch = playing ? Math.max(0, 1 - Math.abs(altNorm - pitchSpotNorm) * 2.6) * voice : 0;
    const side: -1 | 0 | 1 = slot.xf < 0.55 ? -1 : slot.xf > 0.72 ? 1 : 0;
    out.push({
      key: idx + 1,
      glyph: pickFromPool(archive, pool, slot.walk + slot.off, activeCollection),
      x: w * slot.xf,
      y: h * slot.yf,
      size: minDim * slot.sf,
      rot: 0,
      flip: (idx + (playing && slot.role === 'adorant' ? barBeat : 0)) % 3 === 1,
      shade: stemShade(
        playing,
        clamp(slot.bandEnergy + stereoBoost(directive, side) * 0.3, 0, 1),
        pitchMatch,
        96
      ),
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

  // Beat-gated eruption stream: advances strictly on real musical pulses!
  const drift = playing ? (directive.tempoClock * 0.085) % 1 : 0;
  const walkStep = Math.floor(directive.kickWalk * 0.4 + directive.voiceWalk * 0.4);
  const { kick, bass, perc, harmony, voice, air } = directive.stems;
  const highMelodic = directive.ranges?.highMelodic ?? air;

  const count = 270;
  const out: ArchivePlacement[] = [];

  for (let i = 0; i < count; i++) {
    const rawU = (i + 0.5) / count;
    const u = (rawU + drift * 0.18) % 1;
    // Skew heavily toward singularity core so hundreds of tiny micro-glyphs form a bright star cluster
    const distFrac = Math.pow(u, 2.35);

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

    // Singularity core sparkles on High-Melodic/Air; mid stream carries Voice/Harmony; outer giants slam on Kick/Bass!
    const distStem =
      distFrac < 0.14
        ? Math.max(air, highMelodic, perc * 0.8)
        : distFrac < 0.48
        ? Math.max(voice, harmony, perc * 0.7)
        : Math.max(kick, bass, directive.tempoBeatPulse);

    // Outward shockwave ring erupting from singularity eye at exact tempo beatPhase!
    const shockwave = playing
      ? circularSpotlight(Math.pow(distFrac, 0.55), directive.beatPhase, 0.24) *
        Math.max(kick, directive.tempoBeatPulse, perc * 0.85)
      : 0;

    const tilt = (hash01(i * 59 + 19) - 0.5) * 0.55;
    out.push({
      key: i,
      glyph: pickFromPool(archive, pool, i * 3 + walkStep, activeCollection),
      x,
      y,
      size,
      rot: tilt,
      flip: hash01(i * 71 + 23) > 0.5,
      shade: stemShade(playing, distStem, shockwave, distFrac < 0.08 ? 148 : 98),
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
  playing: boolean,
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
  const { kick, bass, perc, harmony, voice, air } = directive.stems;
  const highMelodic = directive.ranges?.highMelodic ?? air;
  const pan = clamp(directive.transientPan ?? directive.stereoPan, -1, 1);

  const bands = 24;
  const out: ArchivePlacement[] = [];
  let key = 0;

  for (let b = 0; b < bands; b++) {
    const t = b / (bands - 1); // 0 = wide top mouth (Sub-Bass/Kick), 1 = pinpoint bottom tip (Air/Hi-Hat)
    const env = Math.pow(1 - t, 1.78);
    const halfW = w * 0.465 * env + minDim * 0.004;
    const yBase = topY + Math.pow(t, 0.92) * spanH;

    const baseSize = minDim * (0.008 + 0.108 * Math.pow(1 - t, 1.32));
    const slotsInBand = Math.max(1, Math.round(1 + 11 * Math.pow(1 - t, 0.92)));

    // Frequency spectrum stratification across the 24 vertical bands + rising beat shockwave!
    const bandStem =
      t < 0.25
        ? Math.max(kick, bass)
        : t < 0.55
        ? Math.max(harmony, voice)
        : t < 0.8
        ? Math.max(perc, highMelodic)
        : Math.max(air, highMelodic, perc * 0.8);

    const vortexWave = playing
      ? circularSpotlight(1 - t, directive.beatPhase, 0.24) *
        Math.max(kick, directive.tempoBeatPulse, perc * 0.8)
      : 0;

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

      const panBoost = clamp(1 + frac * pan * 0.42, 0.65, 1.35);
      out.push({
        key: key++,
        glyph: pickFromPool(archive, pool, walkStep + b * 11 + j * 3, activeCollection),
        x,
        y,
        size,
        rot: (hash01(b * 41 + j * 7) - 0.5) * 0.34,
        flip: (b + j) % 3 === 1,
        shade: stemShade(playing, clamp(bandStem * panBoost, 0, 1), vortexWave, 102),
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
  playing: boolean,
  activeCollection: ArchiveCollectionId
): ArchivePlacement[] {
  const pools = getIdeaPools(archive);
  const minDim = Math.min(w, h);
  const padX = w * 0.095;
  const usableW = Math.max(120, w - padX * 2);

  const { kick, bass, perc, harmony, voice, air } = directive.stems;
  const highMelodic = directive.ranges?.highMelodic ?? air;
  const barBeat = barBeatIndex(directive);

  const symStep = Math.floor(directive.airWalk * 0.5 + (directive.highMelodicWalk ?? 0) * 0.5);
  const shipStep = Math.floor(directive.bassWalk * 0.5 + directive.harmonyWalk * 0.35);
  const humanStep = Math.floor(directive.kickWalk * 0.5 + directive.voiceWalk * 0.4);

  const out: ArchivePlacement[] = [];
  let key = 0;

  // Register 1 (Top, y = 0.165): 7 celestial sun-wheels = 7-Step High-Melodic / Hi-Hat Sequencer & Pitch Indicator!
  const topCount = 7;
  const activeWheelIdx = Math.round(clamp(directive.leadPitchNorm, 0, 1) * (topCount - 1));
  const seqWheelIdx = Math.floor(Math.max(0, directive.airWalk + directive.percWalk)) % topCount;
  for (let i = 0; i < topCount; i++) {
    const isCenter = i === 3;
    const isCross = i % 2 === 1;
    const isPitchHead = playing && i === activeWheelIdx && (voice > 0.2 || highMelodic > 0.2);
    const isSeqHead = playing && i === seqWheelIdx && (air > 0.18 || perc > 0.22);
    const spot = isPitchHead || isSeqHead ? 1 : isCenter ? directive.tempoBeatPulse * 0.65 : 0;
    out.push({
      key: key++,
      glyph: pickFromPool(
        archive,
        pools.wheels,
        symStep + (isCross ? i * 3 : i * 5 + 1),
        activeCollection
      ),
      x: padX + (i / (topCount - 1)) * usableW,
      y: h * 0.165,
      size: minDim * (isCenter ? 0.082 : isCross ? 0.064 : 0.055),
      rot: 0,
      flip: false,
      shade: stemShade(playing, Math.max(air, highMelodic, perc * 0.65), spot, 108),
    });
  }

  // Register 2 (Middle, y = 0.50): 4 Bronze Age crewed longships = 1-2-3-4 Bar Beat Counter + Bass & Harmony!
  const midCount = 4;
  const shipPad = w * 0.115;
  const shipSpan = Math.max(120, w - shipPad * 2);
  for (let i = 0; i < midCount; i++) {
    const side: -1 | 0 | 1 = i <= 1 ? -1 : 1;
    const isCurrentBarBeat = playing && barBeat === i;
    const spot = isCurrentBarBeat ? Math.max(0.75, directive.tempoBeatPulse, kick) : 0;
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pools.ships, shipStep + i * 2, activeCollection),
      x: shipPad + (i / (midCount - 1)) * shipSpan,
      y: h * 0.5,
      size: Math.min(minDim * 0.22, (shipSpan / midCount) * 0.88),
      rot: 0,
      flip: false,
      shade: stemShade(
        playing,
        clamp(Math.max(bass, harmony) + stereoBoost(directive, side) * 0.35, 0, 1),
        spot,
        118
      ),
    });
  }

  // Register 3 (Bottom, y = 0.835): 5 upright adorant dancers = Kick & Lead Vocal Chorus (center soloist + L/R pairs)!
  const botCount = 5;
  const botPad = w * 0.105;
  const botSpan = Math.max(120, w - botPad * 2);
  for (let i = 0; i < botCount; i++) {
    const isSoloist = i === 2;
    const side: -1 | 0 | 1 = i < 2 ? -1 : i > 2 ? 1 : 0;
    const dancerStem = isSoloist
      ? Math.max(voice, kick * 0.85)
      : clamp(Math.max(kick, perc * 0.8, voice * 0.65) + stereoBoost(directive, side) * 0.4, 0, 1);
    const spot =
      playing && ((isSoloist && voice > 0.32) || (!isSoloist && kick > 0.38 && (i + barBeat) % 2 === 0))
        ? 1
        : 0;
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pools.adorants, humanStep + i * 3, activeCollection),
      x: botPad + (i / (botCount - 1)) * botSpan,
      y: h * 0.835,
      size: minDim * 0.098,
      rot: 0,
      flip: (i + (playing ? barBeat : 0)) % 2 === 1,
      shade: stemShade(playing, dancerStem, spot, 114),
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
  playing: boolean,
  activeCollection: ArchiveCollectionId
): ArchivePlacement[] {
  const pools = getIdeaPools(archive);
  const minDim = Math.min(w, h);
  const cx = w * 0.5;
  const halfW = w * 0.46;

  const { kick, bass, perc, harmony, voice, air } = directive.stems;
  const highMelodic = directive.ranges?.highMelodic ?? air;
  const barBeat = barBeatIndex(directive);

  const wheelStep = Math.floor(directive.airWalk * 0.35) + 2;
  const shamanStep = Math.floor(directive.kickWalk * 0.35) + 4;
  const shipStep = Math.floor(directive.bassWalk * 0.35) + 1;
  const dancerStep = Math.floor(directive.voiceWalk * 0.4 + directive.percWalk * 0.35) + 5;

  const out: ArchivePlacement[] = [];
  let key = 0;

  // 1. Central vertical spine: 4 concentric solar wheels = 4-Beat Bar Sequencer (1-2-3-4) + Kick/Air Climax
  const spineWheels: ReadonlyArray<[number, number, number]> = [
    [0.082, 0.118, 0],
    [0.252, 0.145, 2],
    [0.502, 0.228, 4],
    [0.752, 0.142, 6],
  ];
  spineWheels.forEach(([yf, sf, off], idx) => {
    const isBeatWheel = playing && barBeat === idx;
    const spot = isBeatWheel ? Math.max(0.85, directive.tempoBeatPulse, kick) : idx === 2 ? kick : 0;
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pools.wheels, wheelStep + off, activeCollection),
      x: cx,
      y: h * yf,
      size: minDim * sf,
      rot: 0,
      flip: false,
      shade: stemShade(playing, Math.max(kick, highMelodic, air * 0.85), spot, 128),
    });
  });

  // 4 horned warrior/shaman sentinels along central spine = Lead Voice & Snare Axis
  const spineShamans: ReadonlyArray<[number, number, number]> = [
    [0.165, 0.088, 0],
    [0.365, 0.132, 3],
    [0.635, 0.132, 6],
    [0.868, 0.105, 9],
  ];
  spineShamans.forEach(([yf, sf, off], idx) => {
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pools.tallShamans, shamanStep + off, activeCollection),
      x: cx,
      y: h * yf,
      size: minDim * sf,
      rot: 0,
      flip: playing && (idx + barBeat) % 2 === 1 && perc > 0.35,
      shade: stemShade(playing, Math.max(voice, perc * 0.85), voice > 0.4 ? 0.8 : 0, 122),
    });
  });

  // Helper to emit bilaterally mirrored pairs across the central axis with L/R stereo correspondence!
  const addMirrorPair = (
    glyph: BuiltGlyph,
    xOffsetFrac: number,
    yFrac: number,
    sizeFrac: number,
    baseStem: number,
    spotlight = 0,
    floor = 108,
    tilt = 0,
    freeRot = false
  ) => {
    for (const side of [-1, 1] as const) {
      const sideEnergy = stereoBoost(directive, side);
      out.push({
        key: key++,
        glyph,
        x: cx + side * halfW * xOffsetFrac,
        y: h * yFrac,
        size: minDim * sizeFrac,
        rot: side * tilt,
        flip: side < 0,
        shade: stemShade(playing, clamp(baseStem + sideEnergy * 0.42, 0, 1), spotlight, floor),
        freeRot,
      });
    }
  };

  // 2. Top & bottom mirrored Bronze Age ship fleets (4 stacked VU tiers top = Harmony, 4 stacked VU tiers bottom = Bass/Kick!)
  const topFleet: ReadonlyArray<[number, number, number, number]> = [
    [0.42, 0.048, 0.155, 0],
    [0.58, 0.102, 0.215, 1],
    [0.54, 0.145, 0.195, 2],
    [0.50, 0.184, 0.148, 3],
  ];
  topFleet.forEach(([xf, yf, sf, off], tier) => {
    // Innermost tier lights first, expanding outward to all 4 tiers as harmony/high-melodic swells!
    const threshold = (3 - tier) * 0.22;
    const tierHit = playing && Math.max(harmony, highMelodic) > threshold ? 0.85 : 0;
    addMirrorPair(
      pickFromPool(archive, pools.ships, shipStep + off, activeCollection),
      xf,
      yf,
      sf,
      Math.max(harmony, bass * 0.65),
      tierHit,
      110
    );
  });

  const bottomFleet: ReadonlyArray<[number, number, number, number]> = [
    [0.50, 0.818, 0.148, 4],
    [0.54, 0.858, 0.195, 5],
    [0.58, 0.902, 0.215, 6],
    [0.60, 0.952, 0.245, 7],
  ];
  bottomFleet.forEach(([xf, yf, sf, off], tier) => {
    const threshold = tier * 0.22;
    const tierHit = playing && Math.max(bass, kick) > threshold ? 0.9 : 0;
    addMirrorPair(
      pickFromPool(archive, pools.ships, shipStep + off, activeCollection),
      xf,
      yf,
      sf,
      Math.max(bass, kick),
      tierHit,
      114
    );
  });

  // 3. Inner guardian warriors flanking the central solar wheels — Lead Voice & Kick Call-and-Response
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
  guardians.forEach(([xf, yf, sf, tilt, off], idx) => {
    const spot = playing
      ? circularSpotlight(idx / guardians.length, directive.beatPhase, 0.25) * Math.max(voice, kick)
      : 0;
    addMirrorPair(
      pickFromPool(archive, pools.adorants, dancerStep + off, activeCollection),
      xf,
      yf,
      sf,
      Math.max(voice, kick * 0.75),
      spot,
      112,
      tilt,
      true
    );
  });

  // 4. Outer dancing chorus clusters = Percussion & Snare Claps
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
    const spot = playing && (idx + barBeat) % 3 === 0 ? perc : 0;
    addMirrorPair(
      pickFromPool(archive, pools.adorants, dancerStep + 23 + idx * 2, activeCollection),
      xf,
      yf,
      sf,
      Math.max(perc, voice * 0.55),
      spot,
      102,
      (idx % 3 - 1) * 0.18
    );
  });

  // 5. Archival cup-mark circular beads = Razor-sharp Hi-Hat & Air Shimmer Ticks!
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
  beadCoords.forEach(([xf, yf], idx) => {
    const spot = playing
      ? circularSpotlight(idx / beadCoords.length, directive.halfBeatPhase, 0.26) * Math.max(air, highMelodic)
      : 0;
    addMirrorPair(dotGlyph, xf, yf, 0.02, Math.max(air, highMelodic), spot, 96);
  });

  return out;
}

// ============================================================================
// 11. Ceremonial Fjord Armada — Undulating Bronze Age Longship Flotilla & Sun Sky
// ============================================================================

function buildFjordArmada(
  w: number,
  h: number,
  archive: PetroglyphArchive,
  directive: AdaptiveAudioDirective,
  playing: boolean,
  activeCollection: ArchiveCollectionId
): ArchivePlacement[] {
  const pools = getIdeaPools(archive);
  const out: ArchivePlacement[] = [];
  const minDim = Math.min(w, h);
  const isWide = w > h * 1.15;

  const kick = directive.stems.kick;
  const bass = directive.stems.bass;
  const harmony = directive.stems.harmony;
  const voice = directive.stems.voice;
  const perc = directive.stems.perc;
  const air = directive.stems.air;
  const highMel = directive.ranges?.highMelodic ?? voice * 0.7;

  const shipStep = playing ? Math.floor(directive.bassWalk * 0.55) : 0;
  const wheelStep = playing ? Math.floor(directive.kickWalk * 0.5) : 0;
  const voiceStep = playing ? Math.floor(directive.voiceWalk * 0.5) : 0;
  const waveClock = playing ? directive.melodicFlow * 0.55 : 0;
  const barBeat = playing ? Math.floor(directive.tempoClock) % 5 : -1;

  let key = 0;

  // 1. Upper Celestial Solar Arc (5 or 7 circular sun-wheels + cup-mark star halo) -> Kick & Air
  const sunCount = isWide ? 7 : 5;
  for (let i = 0; i < sunCount; i++) {
    const u = i / (sunCount - 1);
    const x = w * (0.09 + u * 0.82);
    const arch = Math.sin(u * Math.PI);
    const y = h * (0.14 - arch * 0.055);
    const isCenter = i === Math.floor(sunCount / 2);
    const size = minDim * (isCenter ? 0.135 : 0.092 + arch * 0.022);
    const spot = playing
      ? circularSpotlight(u, directive.beatPhase, 0.24) * Math.max(kick, highMel)
      : 0;
    const glyph = pickFromPool(archive, pools.wheels, wheelStep + i * 3, activeCollection);
    out.push({
      key: key++,
      glyph,
      x,
      y,
      size,
      rot: playing ? (i % 2 === 0 ? 1 : -1) * directive.tempoClock * 0.08 : 0,
      flip: false,
      shade: stemShade(playing, Math.max(kick, highMel * 0.8), isCenter ? kick : spot, 114),
      freeRot: true,
    });
  }

  // 2. Five Undulating Fjord Currents of Genuine Crewed Longships -> Bass & Harmony Swell
  const rows = 5;
  const colsPerRow = isWide ? [4, 5, 4, 5, 4] : [2, 3, 2, 3, 2];
  for (let r = 0; r < rows; r++) {
    const cols = colsPerRow[r];
    const rowNorm = r / (rows - 1);
    const baseY = h * (0.28 + rowNorm * 0.5);
    const rowDir = r % 2 === 0 ? 1 : -1;
    const rowSpot = playing && barBeat === r ? Math.max(bass, harmony) : 0;

    for (let c = 0; c < cols; c++) {
      const u = cols === 1 ? 0.5 : (c + 0.5) / cols;
      const swell = Math.sin(u * Math.PI * 2 + r * 1.15 + waveClock * rowDir) * h * 0.016;
      const x = w * (0.07 + u * 0.86);
      const y = baseY + swell;
      const depthScale = 0.86 + rowNorm * 0.34;
      const shipSize = (isWide ? w * 0.145 : w * 0.255) * depthScale * (cols >= 5 ? 0.84 : 1);
      const side: -1 | 0 | 1 = x < w * 0.44 ? -1 : x > w * 0.56 ? 1 : 0;
      const stBoost = playing ? stereoBoost(directive, side) * 0.4 : 0;
      const pitchTilt =
        Math.cos(u * Math.PI * 2 + r * 1.15 + waveClock * rowDir) * 0.085 * rowDir;
      const glyph = pickFromPool(
        archive,
        pools.ships,
        shipStep + r * 7 + c * 3,
        activeCollection
      );

      out.push({
        key: key++,
        glyph,
        x,
        y,
        size: clamp(shipSize, 26, minDim * 0.32),
        rot: pitchTilt,
        flip: rowDir < 0,
        shade: stemShade(
          playing,
          clamp(Math.max(bass, harmony * 0.9) + stBoost, 0, 1),
          rowSpot,
          108
        ),
        freeRot: true,
      });
    }
  }

  // 3. Lower Granite Shore Adorants & Horned Leaders Greeting the Fleet -> Solo Voice & Percussion
  const shoreCount = isWide ? 11 : 7;
  for (let i = 0; i < shoreCount; i++) {
    const u = i / (shoreCount - 1);
    const x = w * (0.07 + u * 0.86);
    const y = h * (0.905 + Math.sin(u * Math.PI * 3) * 0.018);
    const isLeader = i % 3 === 1;
    const pool = isLeader ? pools.tallShamans : pools.adorants;
    const size = minDim * (isLeader ? 0.112 : 0.084);
    const spot = playing
      ? circularSpotlight(u, directive.halfBeatPhase, 0.22) * Math.max(voice, perc)
      : 0;
    const glyph = pickFromPool(archive, pool, voiceStep + i * 2, activeCollection);
    out.push({
      key: key++,
      glyph,
      x,
      y,
      size,
      rot: ((i % 3) - 1) * 0.06,
      flip: x > w * 0.5,
      shade: stemShade(playing, Math.max(voice, perc * 0.7), spot, 108),
      freeRot: false,
    });
  }

  // 4. Sea-Spray Cup-Mark Stars Between Currents -> Hi-Hat & Air Shimmer
  const dotGlyph = pickFromPool(archive, pools.dots, wheelStep + 5, activeCollection);
  const sprayCount = isWide ? 18 : 12;
  for (let i = 0; i < sprayCount; i++) {
    const u = (i + 0.5) / sprayCount;
    const x = w * (0.05 + u * 0.9);
    const y = h * (0.205 + ((i * 3) % 4) * 0.165);
    const spot = playing
      ? circularSpotlight(u, directive.halfBeatPhase, 0.2) * Math.max(air, highMel)
      : 0;
    out.push({
      key: key++,
      glyph: dotGlyph,
      x,
      y,
      size: clamp(minDim * 0.022, 6, 18),
      rot: 0,
      flip: false,
      shade: stemShade(playing, Math.max(air, highMel * 0.75), spot, 94),
      freeRot: true,
    });
  }

  return out;
}

// ============================================================================
// 12. Antler Herd & Celestial Hunt — S-Ridge Stag Migration & Star Rosettes
// ============================================================================

function buildStagConstellation(
  w: number,
  h: number,
  archive: PetroglyphArchive,
  directive: AdaptiveAudioDirective,
  playing: boolean,
  activeCollection: ArchiveCollectionId
): ArchivePlacement[] {
  const pools = getIdeaPools(archive);
  const out: ArchivePlacement[] = [];
  const minDim = Math.min(w, h);
  const isWide = w > h * 1.1;

  const kick = directive.stems.kick;
  const bass = directive.stems.bass;
  const harmony = directive.stems.harmony;
  const voice = directive.stems.voice;
  const perc = directive.stems.perc;
  const air = directive.stems.air;
  const highMel = directive.ranges?.highMelodic ?? voice * 0.75;

  const stagStep = playing ? Math.floor(directive.percWalk * 0.6 + directive.bassWalk * 0.3) : 0;
  const hunterStep = playing ? Math.floor(directive.voiceWalk * 0.55) : 0;
  const starStep = playing ? Math.floor(directive.kickWalk * 0.5) : 0;
  let key = 0;

  // 1. Twin Celestial Star-Rosettes (Upper-Left & Lower-Right Opposite the Herd Diagonal) -> Kick & Air
  const rosettes: ReadonlyArray<[number, number, number]> = isWide
    ? [
        [0.18, 0.24, 1],
        [0.82, 0.76, -1],
      ]
    : [
        [0.24, 0.19, 1],
        [0.76, 0.81, -1],
      ];

  rosettes.forEach(([fx, fy, spinSign], rIdx) => {
    const cx = w * fx;
    const cy = h * fy;
    const coreR = minDim * 0.115;
    const coreGlyph = pickFromPool(archive, pools.wheels, starStep + rIdx * 4, activeCollection);
    out.push({
      key: key++,
      glyph: coreGlyph,
      x: cx,
      y: cy,
      size: coreR,
      rot: playing ? spinSign * directive.tempoClock * 0.11 : 0,
      flip: false,
      shade: stemShade(playing, Math.max(kick, highMel), kick, 120),
      freeRot: true,
    });

    const dotGlyph = pickFromPool(archive, pools.dots, starStep + rIdx + 2, activeCollection);
    const ringCount = 12;
    const orbitR = coreR * 0.92;
    for (let k = 0; k < ringCount; k++) {
      const ang = (k / ringCount) * Math.PI * 2 + (playing ? spinSign * directive.tempoClock * 0.06 : 0);
      const spot = playing
        ? circularSpotlight(k / ringCount, directive.halfBeatPhase, 0.24) * Math.max(air, highMel)
        : 0;
      out.push({
        key: key++,
        glyph: dotGlyph,
        x: cx + Math.cos(ang) * orbitR,
        y: cy + Math.sin(ang) * orbitR,
        size: clamp(minDim * 0.025, 6, 18),
        rot: ang,
        flip: false,
        shade: stemShade(playing, Math.max(air, highMel), spot, 98),
        freeRot: true,
      });
    }
  });

  // 2. Sweeping 3-Lane S-Curve Antler Herd Across the Granite Ridge -> Percussion & Bass Gallop
  const lanes = [-1, 0, 1] as const;
  const perLane = isWide ? 8 : 6;
  for (let lIdx = 0; lIdx < lanes.length; lIdx++) {
    const lane = lanes[lIdx];
    for (let i = 0; i < perLane; i++) {
      const u = (i + 0.5) / perLane;
      // Diagonal SW -> NE S-ridge path avoiding the NW and SE rosettes
      const ridgeX = 0.08 + u * 0.84;
      const ridgeY = 0.88 - u * 0.76 + Math.sin(u * Math.PI * 2) * 0.065;
      const perpX = 0.065 * lane;
      const perpY = 0.075 * lane;
      const x = clamp(w * (ridgeX + perpX), minDim * 0.07, w - minDim * 0.07);
      const y = clamp(h * (ridgeY + perpY), minDim * 0.07, h - minDim * 0.07);

      const centerWeight = 1 - Math.abs(u - 0.5) * 0.55;
      const laneScale = lane === 0 ? 1.18 : 0.86;
      const size = minDim * 0.118 * centerWeight * laneScale;
      const slopeAngle = clamp(-0.22 + Math.cos(u * Math.PI * 2) * 0.12, -0.24, 0.18);
      const spot = playing
        ? circularSpotlight(u, directive.beatPhase, 0.22) * Math.max(perc, bass)
        : 0;
      const glyph = pickFromPool(
        archive,
        pools.stags,
        stagStep + lIdx * 9 + i * 2,
        activeCollection
      );

      out.push({
        key: key++,
        glyph,
        x,
        y,
        size: clamp(size, 22, minDim * 0.19),
        rot: slopeAngle,
        flip: false,
        shade: stemShade(playing, Math.max(perc, bass * 0.85), spot, 108),
        freeRot: true,
      });
    }
  }

  // 3. Flanking Ridge Hunters, Shamans & Horizon Ships -> Voice & Harmony
  const ridgeFlanks: ReadonlyArray<[number, number, boolean, number]> = [
    [0.09, 0.54, false, 0],
    [0.22, 0.44, false, 2],
    [0.48, 0.12, false, 4],
    [0.66, 0.10, false, 6],
    [0.88, 0.42, true, 8],
    [0.78, 0.55, true, 10],
    [0.52, 0.89, true, 12],
    [0.34, 0.91, false, 14],
  ];
  ridgeFlanks.forEach(([fx, fy, flip, off], idx) => {
    const isShaman = idx % 3 === 0;
    const glyph = pickFromPool(
      archive,
      isShaman ? pools.tallShamans : pools.adorants,
      hunterStep + off,
      activeCollection
    );
    const spot = playing
      ? circularSpotlight(idx / ridgeFlanks.length, directive.beatPhase, 0.25) * voice
      : 0;
    out.push({
      key: key++,
      glyph,
      x: w * fx,
      y: h * fy,
      size: minDim * (isShaman ? 0.118 : 0.088),
      rot: 0,
      flip,
      shade: stemShade(playing, Math.max(voice, harmony * 0.7), spot, 110),
      freeRot: false,
    });
  });

  // Top-right and bottom-left horizon ships anchoring the corners
  const cornerShips: ReadonlyArray<[number, number, boolean]> = [
    [0.84, 0.11, true],
    [0.16, 0.91, false],
  ];
  cornerShips.forEach(([fx, fy, flip], idx) => {
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pools.ships, starStep + idx * 5, activeCollection),
      x: w * fx,
      y: h * fy,
      size: minDim * 0.19,
      rot: 0,
      flip,
      shade: stemShade(playing, Math.max(harmony, bass), harmony * 0.7, 112),
      freeRot: false,
    });
  });

  return out;
}

// ============================================================================
// 13. Seven-Circuit Solar Labyrinth — Concentric Cup-Mark Sanctuary & Guardians
// ============================================================================

function buildLabyrinthSanctuary(
  w: number,
  h: number,
  archive: PetroglyphArchive,
  directive: AdaptiveAudioDirective,
  playing: boolean,
  activeCollection: ArchiveCollectionId
): ArchivePlacement[] {
  const pools = getIdeaPools(archive);
  const out: ArchivePlacement[] = [];
  const cx = w * 0.5;
  const cy = h * 0.5;
  const minDim = Math.min(w, h);
  const isWide = w > h * 1.18;

  const kick = directive.stems.kick;
  const bass = directive.stems.bass;
  const harmony = directive.stems.harmony;
  const voice = directive.stems.voice;
  const perc = directive.stems.perc;
  const air = directive.stems.air;
  const highMel = directive.ranges?.highMelodic ?? voice * 0.7;

  const wheelStep = playing ? Math.floor(directive.kickWalk * 0.45) : 0;
  const voiceStep = playing ? Math.floor(directive.voiceWalk * 0.5) : 0;
  const shipStep = playing ? Math.floor(directive.bassWalk * 0.5) : 0;
  let key = 0;

  // 1. Sacred Concentric Sun-Wheel Core -> Kick & Downbeat
  const coreSize = minDim * 0.165;
  out.push({
    key: key++,
    glyph: pickFromPool(archive, pools.wheels, wheelStep, activeCollection),
    x: cx,
    y: cy,
    size: coreSize,
    rot: playing ? directive.tempoClock * 0.08 : 0,
    flip: false,
    shade: stemShade(playing, kick, directive.tempoBeatPulse, 132),
    freeRot: true,
  });

  // 2. Five Broken-Gate Labyrinth Circuits (Alternating Cup-Marks & Radial Ray Staves)
  // Each circuit leaves a ceremonial portal opening aligned with alternating cardinal directions!
  const circuits: ReadonlyArray<{ rFrac: number; count: number; useRays: boolean; gateAngle: number }> = [
    { rFrac: 0.14, count: 14, useRays: true, gateAngle: Math.PI * 0.5 },
    { rFrac: 0.205, count: 22, useRays: false, gateAngle: -Math.PI * 0.5 },
    { rFrac: 0.27, count: 26, useRays: true, gateAngle: 0 },
    { rFrac: 0.335, count: 34, useRays: false, gateAngle: Math.PI },
    { rFrac: 0.4, count: 40, useRays: false, gateAngle: Math.PI * 0.5 },
  ];

  const dotGlyph = pickFromPool(archive, pools.dots, wheelStep + 3, activeCollection);
  const rayGlyph = pickFromPool(archive, pools.rays, wheelStep + 1, activeCollection);

  circuits.forEach((cSpec, cIdx) => {
    const r = minDim * cSpec.rFrac;
    const dirSign = cIdx % 2 === 0 ? 1 : -1;
    const rotOffset = playing ? dirSign * directive.melodicFlow * 0.035 : 0;
    const stemE = cSpec.useRays
      ? Math.max(perc, harmony * 0.85)
      : Math.max(air, highMel * 0.85, harmony * 0.55);

    for (let i = 0; i < cSpec.count; i++) {
      const baseAng = (i / cSpec.count) * Math.PI * 2;
      // Leave a clean ceremonial labyrinth entrance gap (~26 degrees) at gateAngle
      const dGate = Math.abs(
        ((((baseAng - cSpec.gateAngle + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) -
          Math.PI
      );
      if (dGate < 0.23) continue;

      const ang = baseAng + rotOffset;
      const slotNorm = i / cSpec.count;
      const head = cIdx % 2 === 0 ? directive.beatPhase : directive.halfBeatPhase;
      const spot = playing ? circularSpotlight(slotNorm, head, 0.18) * stemE : 0;
      const size = cSpec.useRays
        ? clamp(minDim * 0.048, 12, 34)
        : clamp(minDim * 0.026, 7, 20);

      out.push({
        key: key++,
        glyph: cSpec.useRays ? rayGlyph : dotGlyph,
        x: cx + Math.cos(ang) * r,
        y: cy + Math.sin(ang) * r,
        size,
        rot: ang + Math.PI * 0.5,
        flip: false,
        shade: stemShade(playing, stemE, spot, 98),
        freeRot: true,
      });
    }
  });

  // 3. Four Cardinal Portal Guardians (Horned Shamans Standing at the Sanctuary Gates) -> Solo Voice
  const gateDist = minDim * 0.455;
  const portals: ReadonlyArray<[number, number, boolean]> = [
    [cx, clamp(cy - gateDist, minDim * 0.07, h - minDim * 0.07), false],
    [cx, clamp(cy + gateDist, minDim * 0.07, h - minDim * 0.07), true],
    [clamp(cx - gateDist * (isWide ? 1.18 : 0.96), minDim * 0.07, w - minDim * 0.07), cy, false],
    [clamp(cx + gateDist * (isWide ? 1.18 : 0.96), minDim * 0.07, w - minDim * 0.07), cy, true],
  ];
  portals.forEach(([px, py, flip], idx) => {
    const spot = playing
      ? circularSpotlight(idx / 4, directive.beatPhase, 0.28) * Math.max(voice, kick * 0.6)
      : 0;
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pools.tallShamans, voiceStep + idx * 3, activeCollection),
      x: px,
      y: py,
      size: minDim * 0.118,
      rot: 0,
      flip,
      shade: stemShade(playing, Math.max(voice, kick * 0.5), spot, 118),
      freeRot: false,
    });
  });

  // 4. Outer Corner Ceremonial Longships & Solar Wheels Framing the Full Viewport -> Bass & Harmony
  const cornerCoords: ReadonlyArray<[number, number, boolean, number]> = isWide
    ? [
        [0.14, 0.14, false, 0],
        [0.86, 0.14, true, 2],
        [0.14, 0.86, false, 4],
        [0.86, 0.86, true, 6],
        [0.12, 0.5, false, 8],
        [0.88, 0.5, true, 10],
      ]
    : [
        [0.21, 0.09, false, 0],
        [0.79, 0.09, true, 2],
        [0.21, 0.91, false, 4],
        [0.79, 0.91, true, 6],
      ];

  cornerCoords.forEach(([fx, fy, flip, off], idx) => {
    const side: -1 | 0 | 1 = fx < 0.5 ? -1 : 1;
    const stBoost = playing ? stereoBoost(directive, side) * 0.4 : 0;
    out.push({
      key: key++,
      glyph: pickFromPool(archive, pools.ships, shipStep + off, activeCollection),
      x: w * fx,
      y: h * fy,
      size: isWide ? minDim * 0.21 : w * 0.32,
      rot: 0,
      flip,
      shade: stemShade(playing, clamp(Math.max(bass, harmony) + stBoost, 0, 1), bass * 0.8, 110),
      freeRot: false,
    });

    // Companion Stag or Sun-Wheel tucked above/below corner ship on portrait or wide corners
    if (idx < 4) {
      const wy = fy < 0.5 ? fy + (isWide ? 0.15 : 0.085) : fy - (isWide ? 0.15 : 0.085);
      const wx = fx < 0.5 ? fx - (isWide ? 0.03 : 0.05) : fx + (isWide ? 0.03 : 0.05);
      out.push({
        key: key++,
        glyph: pickFromPool(
          archive,
          idx % 2 === 0 ? pools.wheels : pools.stags,
          wheelStep + idx * 5 + 2,
          activeCollection
        ),
        x: clamp(w * wx, minDim * 0.06, w - minDim * 0.06),
        y: clamp(h * wy, minDim * 0.06, h - minDim * 0.06),
        size: minDim * 0.085,
        rot: 0,
        flip,
        shade: stemShade(playing, Math.max(perc, harmony * 0.8), perc * 0.7, 104),
        freeRot: idx % 2 === 0,
      });
    }
  });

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
  if (GALLERY_SCENE_ID_SET.has(sceneId)) {
    return buildGalleryIdeaSceneFrame(sceneId as GalleryIdeaSceneId, {
      w,
      h,
      archive,
      pools: getIdeaPools(archive),
      directive,
      playing,
      activeCollection,
      pickFromPool,
      hash01,
      stemShade,
      stereoBoost,
      circularSpotlight,
    });
  }
  switch (sceneId as BaseIdeaSceneId) {
    case 'idea_solar_wall':
      return buildSolarWall(w, h, archive, directive, playing, activeCollection);
    case 'idea_fjord_armada':
      return buildFjordArmada(w, h, archive, directive, playing, activeCollection);
    case 'idea_diagonal_wave':
      return buildDiagonalWave(w, h, archive, directive, playing, activeCollection);
    case 'idea_hub_triskelion':
      return buildHubTriskelion(w, h, archive, directive, playing, activeCollection);
    case 'idea_stag_constellation':
      return buildStagConstellation(w, h, archive, directive, playing, activeCollection);
    case 'idea_checker_quilt':
      return buildCheckerQuilt(w, h, archive, directive, playing, activeCollection);
    case 'idea_ship_medallion':
      return buildShipMedallion(w, h, archive, directive, playing, activeCollection);
    case 'idea_shaman_story':
      return buildShamanStory(w, h, archive, directive, playing, activeCollection);
    case 'idea_labyrinth_sanctuary':
      return buildLabyrinthSanctuary(w, h, archive, directive, playing, activeCollection);
    case 'idea_nebula_plume':
      return buildNebulaPlume(w, h, archive, directive, playing, activeCollection);
    case 'idea_funnel_vortex':
      return buildFunnelVortex(w, h, archive, directive, playing, activeCollection);
    case 'idea_three_registers':
      return buildThreeRegisters(w, h, archive, directive, playing, activeCollection);
    case 'idea_heraldic_totem':
      return buildHeraldicTotem(w, h, archive, directive, playing, activeCollection);
  }
}
