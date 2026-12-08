import type {
  ArchiveCollectionId,
  BuiltGlyph,
  PetroglyphArchive,
  V4CollectionId,
} from '../audio/petroglyphLib';
import type { AdaptiveAudioDirective } from '../audio/adaptiveAudio';
import { clamp } from '../audio/dspMath';
import {
  relatedArchiveGlyph,
  silhouetteDescriptor,
  silhouetteDistance,
} from './archiveMorphology';
import type {
  ArchiveEdgeOverlay,
  ArchiveNodeBadge,
  ArchivePlacement,
} from './archiveViewMorph';

export type InspoSceneId =
  | 'inspo_sanctuary_mural'
  | 'inspo_solar_river'
  | 'inspo_vortex_plume'
  | 'inspo_lineage_spire'
  | 'inspo_phylogeny_cloud'
  | 'inspo_hollow_rosette'
  | 'inspo_geodesic_map';

export const INSPO_SCENES: ReadonlyArray<{ id: InspoSceneId; label: string }> = [
  { id: 'inspo_sanctuary_mural', label: 'Solar Sanctuary Mural' },
  { id: 'inspo_solar_river', label: 'Celestial S-Curve Solar River' },
  { id: 'inspo_vortex_plume', label: 'Archimedean Vortex & Plume' },
  { id: 'inspo_lineage_spire', label: 'Perspektival Lineage Spire' },
  { id: 'inspo_phylogeny_cloud', label: 'Morphological Phylogeny Cloud' },
  { id: 'inspo_hollow_rosette', label: 'Hollow Contour Ghost Rosette' },
  { id: 'inspo_geodesic_map', label: 'Geodesic Archive Constellation' },
] as const;

export function isInspoScene(id: string): id is InspoSceneId {
  return INSPO_SCENES.some((s) => s.id === id);
}

// ============================================================================
// Deterministic PRNG & WeakMap Morphology Pools
// ============================================================================

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface GlyphMetrics {
  bw: number;
  bh: number;
  pts: number;
  contours: number;
  minContPts: number;
  aspect: number; // bw / bh
  fillRatio: number;
  isoRatio: number;
  clean: boolean;
}

function measureContourStats(contourList: number[][]): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  pts: number;
  contours: number;
  minContPts: number;
  area: number;
  perim: number;
} {
  let minX = 100;
  let maxX = 0;
  let minY = 100;
  let maxY = 0;
  let pts = 0;
  let contours = 0;
  let minContPts = 999;
  let area = 0;
  let perim = 0;

  for (const c of contourList) {
    const n = c.length >> 1;
    if (n < 3) continue;
    contours++;
    if (n < minContPts) minContPts = n;
    pts += n;
    let ca = 0;
    for (let p = 0; p < n; p++) {
      const q = (p + 1) % n;
      const x0 = c[2 * p];
      const y0 = c[2 * p + 1];
      const x1 = c[2 * q];
      const y1 = c[2 * q + 1];
      if (x0 < minX) minX = x0;
      if (x0 > maxX) maxX = x0;
      if (y0 < minY) minY = y0;
      if (y0 > maxY) maxY = y0;
      ca += x0 * y1 - x1 * y0;
      perim += Math.hypot(x1 - x0, y1 - y0);
    }
    area += Math.abs(ca) * 0.5;
  }

  return { minX, maxX, minY, maxY, pts, contours, minContPts, area, perim };
}

function finalizeGlyphMetrics(stats: ReturnType<typeof measureContourStats>): GlyphMetrics {
  const bw = Math.max(0, stats.maxX - stats.minX);
  const bh = Math.max(0, stats.maxY - stats.minY);
  const aspect = bw / Math.max(1, bh);
  const ratio = Math.min(bw, bh) / Math.max(1, Math.max(bw, bh));
  const fillRatio = stats.area / Math.max(1, bw * bh);
  const isoRatio = (stats.perim * stats.perim) / Math.max(1, 4 * Math.PI * stats.area);
  // Reject plain featureless solid blobs / slabs / discs (single contour + high solid fill or low isoperimetric complexity)
  const isPlainBlob = stats.contours === 1 && (fillRatio > 0.42 || isoRatio < 2.2);
  const clean =
    stats.pts >= 18 &&
    bw >= 20 &&
    bh >= 20 &&
    ratio >= 0.22 &&
    stats.contours >= 1 &&
    stats.contours <= 10 &&
    !isPlainBlob;
  return {
    bw,
    bh,
    pts: stats.pts,
    contours: stats.contours,
    minContPts: stats.contours > 0 ? stats.minContPts : 0,
    aspect,
    fillRatio,
    isoRatio,
    clean,
  };
}

function measureGlyphIndex(archive: PetroglyphArchive, index: number): GlyphMetrics {
  if (archive.bytes && archive.offsets) {
    const start = archive.offsets[index];
    const end = archive.offsets[index + 1];
    if (start !== undefined && end !== undefined && end > start) {
      const contours: number[][] = [];
      let cur: number[] = [];
      for (let k = start; k < end; k += 2) {
        const x = archive.bytes[k];
        const y = archive.bytes[k + 1];
        if (x === 255 && y === 255) {
          if (cur.length >= 6) contours.push(cur);
          cur = [];
        } else {
          cur.push(x * 0.4, y * 0.4);
        }
      }
      if (cur.length >= 6) contours.push(cur);
      if (contours.length > 0) {
        return finalizeGlyphMetrics(measureContourStats(contours));
      }
    }
  }

  const g = archive.getGlyph(index);
  return finalizeGlyphMetrics(measureContourStats(g.contours));
}

interface SubPools {
  wideShips: number[];
  solarWheels: number[];
  hollowMotifs: number[];
  cleanHumans: number[];
  cleanAnimals: number[];
  cleanHighlights: number[];
  cleanSymbols: number[];
  cleanNewGlobal: number[];
  cleanHybrids: number[];
  cleanAll: number[];
}

interface ArchivePoolCache {
  global: SubPools;
  byCollection: Map<V4CollectionId, SubPools>;
}

const poolCache = new WeakMap<PetroglyphArchive, ArchivePoolCache>();
const glyphDescCache = new WeakMap<BuiltGlyph, Float32Array>();

function getDescriptorCached(glyph: BuiltGlyph): Float32Array {
  let d = glyphDescCache.get(glyph);
  if (!d) {
    d = silhouetteDescriptor(glyph.contours);
    glyphDescCache.set(glyph, d);
  }
  return d;
}

function scanRangeForPools(
  archive: PetroglyphArchive,
  start: number,
  count: number
): {
  wide: number[];
  wheels: number[];
  hollow: number[];
  heroes: number[];
  clean: number[];
} {
  const wide: number[] = [];
  const wheels: number[] = [];
  const hollow: number[] = [];
  const heroes: number[] = [];
  const clean: number[] = [];
  const limit = Math.min(archive.count, start + count);
  for (let i = Math.max(0, start); i < limit; i++) {
    const m = measureGlyphIndex(archive, i);
    if (!m.clean) continue;
    clean.push(i);
    if (m.aspect >= 1.45 && m.bw >= 34 && m.pts >= 18) {
      wide.push(i);
    }
    if (
      m.aspect >= 0.78 &&
      m.aspect <= 1.28 &&
      m.contours >= 2 &&
      m.bw >= 28 &&
      m.bh >= 28 &&
      m.pts >= 20
    ) {
      wheels.push(i);
    }
    if (
      m.contours >= 2 &&
      m.contours <= 5 &&
      m.minContPts >= 6 &&
      m.aspect >= 0.48 &&
      m.aspect <= 2.08 &&
      m.bw >= 30 &&
      m.bh >= 30 &&
      m.pts >= 20
    ) {
      hollow.push(i);
    }
    if (
      m.pts >= 24 &&
      m.bw >= 28 &&
      m.bh >= 26 &&
      (m.contours >= 2 || (m.fillRatio <= 0.35 && m.isoRatio >= 2.8))
    ) {
      heroes.push(i);
    }
  }
  return { wide, wheels, hollow, heroes, clean };
}

function buildGlobalPools(archive: PetroglyphArchive): SubPools {
  const sliceOf = (id: V4CollectionId) =>
    typeof archive.getCollectionSlice === 'function' ? archive.getCollectionSlice(id) : null;

  const shipsSlice = sliceOf('ships');
  const symbolsSlice = sliceOf('symbols');
  const humansSlice = sliceOf('humans');
  const animalsSlice = sliceOf('animals');
  const highlightSlice = sliceOf('entire_corpus_highlight');
  const newGlobalSlice = sliceOf('new_global');
  const hybridsSlice = sliceOf('cross_corpus_matches');

  if (shipsSlice && symbolsSlice && humansSlice && animalsSlice) {
    const shipsScan = scanRangeForPools(archive, shipsSlice.start, shipsSlice.count);
    const symbolsScan = scanRangeForPools(archive, symbolsSlice.start, symbolsSlice.count);
    const humansScan = scanRangeForPools(archive, humansSlice.start, humansSlice.count);
    const animalsScan = scanRangeForPools(archive, animalsSlice.start, animalsSlice.count);
    const hlScan = highlightSlice
      ? scanRangeForPools(archive, highlightSlice.start, highlightSlice.count)
      : { wide: [], wheels: [], hollow: [], heroes: [], clean: [] };
    const ngScan = newGlobalSlice
      ? scanRangeForPools(archive, newGlobalSlice.start, newGlobalSlice.count)
      : { wide: [], wheels: [], hollow: [], heroes: [], clean: [] };
    const hyScan = hybridsSlice
      ? scanRangeForPools(archive, hybridsSlice.start, hybridsSlice.count)
      : { wide: [], wheels: [], hollow: [], heroes: [], clean: [] };

    // Also include curated radialMotifs from base archive that match solarWheels criteria
    const wheelSet = new Set<number>(symbolsScan.wheels);
    for (const idx of hlScan.wheels) wheelSet.add(idx);
    if (archive.radialMotifs) {
      const step = Math.max(1, Math.floor(archive.radialMotifs.length / 120));
      for (let k = 0; k < archive.radialMotifs.length; k += step) {
        const idx = archive.radialMotifs[k];
        const m = measureGlyphIndex(archive, idx);
        if (m.clean && m.aspect >= 0.78 && m.aspect <= 1.28 && m.contours >= 2) {
          wheelSet.add(idx);
        }
      }
    }

    const hollowList: number[] = [];
    const hollowSeen = new Set<number>();
    for (const idx of [...symbolsScan.hollow, ...ngScan.hollow, ...hlScan.hollow]) {
      if (!hollowSeen.has(idx)) {
        hollowSeen.add(idx);
        hollowList.push(idx);
      }
    }

    const cleanAll = [
      ...hlScan.clean,
      ...symbolsScan.clean,
      ...humansScan.clean,
      ...animalsScan.clean,
      ...shipsScan.clean,
      ...ngScan.clean,
    ];
    const fallback = cleanAll.length > 0 ? cleanAll : [0];

    return {
      wideShips: shipsScan.wide.length > 0 ? shipsScan.wide : shipsScan.clean.length > 0 ? shipsScan.clean : fallback,
      solarWheels: wheelSet.size > 0 ? Array.from(wheelSet) : symbolsScan.clean.length > 0 ? symbolsScan.clean : fallback,
      hollowMotifs: hollowList.length > 0 ? hollowList : fallback,
      cleanHumans: humansScan.clean.length > 0 ? humansScan.clean : fallback,
      cleanAnimals: animalsScan.clean.length > 0 ? animalsScan.clean : fallback,
      cleanHighlights: hlScan.heroes.length > 0 ? hlScan.heroes : hlScan.clean.length > 0 ? hlScan.clean : fallback,
      cleanSymbols: symbolsScan.clean.length > 0 ? symbolsScan.clean : fallback,
      cleanNewGlobal: ngScan.clean.length > 0 ? ngScan.clean : fallback,
      cleanHybrids: hyScan.clean.length > 0 ? hyScan.clean : hlScan.clean.length > 0 ? hlScan.clean : fallback,
      cleanAll: fallback,
    };
  }

  // Fallback for synthetic/non-v4 archives: scan up to 1200 glyphs across archive
  const step = Math.max(1, Math.floor(archive.count / 1200));
  const wide: number[] = [];
  const wheels: number[] = [];
  const hollow: number[] = [];
  const humans: number[] = [];
  const animals: number[] = [];
  const heroes: number[] = [];
  const clean: number[] = [];

  for (let i = 0; i < archive.count; i += step) {
    const m = measureGlyphIndex(archive, i);
    if (!m.clean) {
      if (clean.length < 32) clean.push(i);
      continue;
    }
    clean.push(i);
    if (m.aspect >= 1.45) wide.push(i);
    if (m.aspect >= 0.78 && m.aspect <= 1.28 && m.contours >= 2) wheels.push(i);
    if (m.contours >= 2 && m.contours <= 5 && m.minContPts >= 6 && m.aspect >= 0.48 && m.aspect <= 2.08) hollow.push(i);
    if (m.pts >= 24 && (m.contours >= 2 || (m.fillRatio <= 0.35 && m.isoRatio >= 2.8))) heroes.push(i);
    if (m.aspect < 0.92) humans.push(i);
    else if (m.aspect >= 0.92 && m.aspect < 1.45) animals.push(i);
  }
  const fallback = clean.length > 0 ? clean : [0];
  return {
    wideShips: wide.length > 0 ? wide : fallback,
    solarWheels: wheels.length > 0 ? wheels : fallback,
    hollowMotifs: hollow.length > 0 ? hollow : fallback,
    cleanHumans: humans.length > 0 ? humans : fallback,
    cleanAnimals: animals.length > 0 ? animals : fallback,
    cleanHighlights: heroes.length > 0 ? heroes : fallback,
    cleanSymbols: wheels.length > 0 ? wheels : fallback,
    cleanNewGlobal: fallback,
    cleanHybrids: fallback,
    cleanAll: fallback,
  };
}

function getPools(
  archive: PetroglyphArchive,
  activeCollection: ArchiveCollectionId = 'all'
): SubPools {
  let cache = poolCache.get(archive);
  if (!cache) {
    cache = {
      global: buildGlobalPools(archive),
      byCollection: new Map(),
    };
    poolCache.set(archive, cache);
  }
  if (activeCollection === 'all') {
    return cache.global;
  }
  const hit = cache.byCollection.get(activeCollection);
  if (hit) return hit;

  const slice =
    typeof archive.getCollectionSlice === 'function'
      ? archive.getCollectionSlice(activeCollection)
      : null;

  if (!slice || slice.count <= 0) {
    return cache.global;
  }

  const scan = scanRangeForPools(archive, slice.start, slice.count);
  const fallback =
    scan.clean.length > 0
      ? scan.clean
      : Array.from({ length: Math.min(slice.count, 64) }, (_, k) =>
          archive.resolveInCollection(k, activeCollection)
        );

  const sub: SubPools = {
    wideShips: scan.wide.length >= 3 ? scan.wide : fallback,
    solarWheels: scan.wheels.length >= 3 ? scan.wheels : fallback,
    hollowMotifs: scan.hollow.length >= 3 ? scan.hollow : fallback,
    cleanHumans: fallback,
    cleanAnimals: fallback,
    cleanHighlights: scan.heroes.length >= 3 ? scan.heroes : fallback,
    cleanSymbols: scan.wheels.length >= 3 ? scan.wheels : fallback,
    cleanNewGlobal: fallback,
    cleanHybrids: fallback,
    cleanAll: fallback,
  };
  cache.byCollection.set(activeCollection, sub);
  return sub;
}

type PoolKey = keyof SubPools;

function pickPoolGlyph(
  archive: PetroglyphArchive,
  pools: SubPools,
  poolKey: PoolKey,
  step: number,
  activeCollection: ArchiveCollectionId
): BuiltGlyph {
  const arr = pools[poolKey];
  const n = arr.length;
  if (n > 0) {
    const floored = Math.floor(step);
    const rawIdx = arr[((floored % n) + n) % n];
    const resolved =
      activeCollection !== 'all' && typeof archive.resolveInCollection === 'function'
        ? archive.resolveInCollection(rawIdx, activeCollection)
        : rawIdx;
    return archive.getGlyph(resolved);
  }
  if (activeCollection !== 'all' && typeof archive.getCollectionGlyph === 'function') {
    return archive.getCollectionGlyph(activeCollection, step);
  }
  return archive.getWalkGlyph(step);
}

// ============================================================================
// Geometry & Caching Helpers
// ============================================================================

function layoutCacheKey(
  mode: InspoSceneId,
  w: number,
  h: number,
  scale: number
): string {
  return `${mode}|${Math.round(w)}|${Math.round(h)}|${Math.round(scale * 100)}`;
}

const layoutCache = new Map<string, unknown>();

function getCachedLayout<T>(key: string, builder: () => T): T {
  const hit = layoutCache.get(key) as T | undefined;
  if (hit !== undefined) return hit;
  const built = builder();
  if (layoutCache.size > 48) {
    const oldest = layoutCache.keys().next().value;
    if (oldest !== undefined) layoutCache.delete(oldest);
  }
  layoutCache.set(key, built);
  return built;
}

function clampNodeToViewport(
  x: number,
  y: number,
  size: number,
  w: number,
  h: number,
  padFrac = 0.52
): { x: number; y: number } {
  const r = size * padFrac;
  const minX = Math.min(w * 0.45, Math.max(4, r));
  const maxX = Math.max(minX, w - minX);
  const minY = Math.min(h * 0.45, Math.max(4, r));
  const maxY = Math.max(minY, h - minY);
  return {
    x: clamp(x, minX, maxX),
    y: clamp(y, minY, maxY),
  };
}

function fitsZeroOverlap(
  x: number,
  y: number,
  size: number,
  placed: ReadonlyArray<{ x: number; y: number; size: number }>,
  gapFactor = 0.46
): boolean {
  for (let i = 0; i < placed.length; i++) {
    const p = placed[i];
    const minD = (size + p.size) * gapFactor;
    const dx = x - p.x;
    const dy = y - p.y;
    if (dx * dx + dy * dy < minD * minD) return false;
  }
  return true;
}

// ============================================================================
// Scene 1: inspo_sanctuary_mural ('Solar Sanctuary Mural')
// ============================================================================

interface SanctuarySlot {
  key: number;
  x: number;
  y: number;
  size: number;
  rot: number;
  flip: boolean;
  role: 'hero' | 'guardian' | 'ship' | 'figure' | 'symbol';
  side: -1 | 1; // -1 left of center, +1 right of center
  offset: number;
}

function buildSanctuaryLayout(w: number, h: number, scale: number): SanctuarySlot[] {
  const minDim = Math.min(w, h);
  const isPortrait = h > w * 1.05;
  const cx = w * 0.50;
  const cy = h * (isPortrait ? 0.29 : 0.40);
  const clearRadius = 0.22 * minDim * scale;
  const heroSize = 0.25 * minDim * scale;
  const rng = mulberry32(1796709692);

  const slots: SanctuarySlot[] = [];
  let keyCounter = 0;

  // 1. Focal Hero inside strict circular black halo
  slots.push({
    key: keyCounter++,
    x: cx,
    y: cy,
    size: heroSize,
    rot: 0,
    flip: false,
    role: 'hero',
    side: -1,
    offset: 0,
  });

  // 2. Ring of 14-16 halo guardians at r = 0.265 * minDim * scale
  const guardianCount = isPortrait ? 14 : 16;
  const guardianRadius = Math.max(clearRadius + 0.048 * minDim * scale, 0.265 * minDim * scale);
  const guardianSize = 0.088 * minDim * scale;

  for (let i = 0; i < guardianCount; i++) {
    const a = (i / guardianCount) * Math.PI * 2 - Math.PI * 0.5;
    const gx = cx + Math.cos(a) * guardianRadius;
    const gy = cy + Math.sin(a) * guardianRadius;
    const clamped = clampNodeToViewport(gx, gy, guardianSize, w, h, 0.48);
    // Keep strictly outside clearRadius even if viewport edge squeezed it
    const distToHero = Math.hypot(clamped.x - cx, clamped.y - cy);
    if (distToHero < clearRadius + guardianSize * 0.35) continue;
    if (!fitsZeroOverlap(clamped.x, clamped.y, guardianSize, slots, 0.42)) continue;
    slots.push({
      key: keyCounter++,
      x: clamped.x,
      y: clamped.y,
      size: guardianSize,
      rot: Math.sin(a) * 0.16,
      flip: Math.cos(a) > 0,
      role: 'guardian',
      side: clamped.x < cx ? -1 : 1,
      offset: i * 3,
    });
  }

  const outsideHalo = (x: number, y: number, sz: number) =>
    Math.hypot(x - cx, y - cy) >= clearRadius + sz * 0.42;

  const packTargets = (
    targetCount: number,
    sizeRange: [number, number],
    role: 'ship' | 'figure' | 'symbol',
    gapFactor: number,
    rotAmp: number,
    attemptsPerSlot = 110
  ) => {
    let added = 0;
    let tries = 0;
    const maxTries = targetCount * attemptsPerSlot;
    while (added < targetCount && tries < maxTries) {
      tries++;
      const sz = (sizeRange[0] + rng() * (sizeRange[1] - sizeRange[0])) * minDim * scale;
      const pad = Math.max(sz * 0.52, minDim * 0.022);
      const x = pad + rng() * Math.max(1, w - 2 * pad);
      const y = pad + rng() * Math.max(1, h - 2 * pad);
      if (!outsideHalo(x, y, sz)) continue;
      if (!fitsZeroOverlap(x, y, sz, slots, gapFactor)) continue;
      slots.push({
        key: keyCounter++,
        x,
        y,
        size: sz,
        rot: (rng() - 0.5) * 2 * rotAmp,
        flip: rng() > 0.5,
        role,
        side: x < cx ? -1 : 1,
        offset: added * 5 + Math.floor(rng() * 17),
      });
      added++;
    }
  };

  // 3. 6-8 large wideShips embedded across the surrounding Tanum rock wall
  packTargets(isPortrait ? 6 : 8, [0.118, 0.148], 'ship', 0.50, 0.14, 180);

  // 4. 26-34 cleanHumans / cleanAnimals
  packTargets(isPortrait ? 27 : 32, [0.068, 0.090], 'figure', 0.47, 0.16, 170);

  // 5. 50-70 solarWheels / symbols filling the remaining wall interstices
  packTargets(isPortrait ? 52 : 64, [0.042, 0.062], 'symbol', 0.46, 0.35, 180);

  return slots;
}

function renderSanctuaryMural(
  w: number,
  h: number,
  archive: PetroglyphArchive,
  pools: SubPools,
  directive: AdaptiveAudioDirective,
  scale: number,
  activeCollection: ArchiveCollectionId
): ArchivePlacement[] {
  const slots = getCachedLayout(
    layoutCacheKey('inspo_sanctuary_mural', w, h, scale),
    () => buildSanctuaryLayout(w, h, scale)
  );

  const antiphony = directive.antiphonySide ?? 0;
  const leftWalk = directive.leftChoirWalk ?? directive.bassWalk;
  const rightWalk = directive.rightChoirWalk ?? directive.percWalk;
  const highWalk = directive.highMelodicWalk ?? directive.melodicFlow;

  return slots.map((s) => {
    let glyph: BuiltGlyph;
    if (s.role === 'hero') {
      const heroPool = pools.cleanHighlights.length >= 4 ? 'cleanHighlights' : 'wideShips';
      glyph = pickPoolGlyph(
        archive,
        pools,
        heroPool,
        directive.kickWalk + directive.voiceWalk,
        activeCollection
      );
    } else if (s.role === 'guardian') {
      const sideBias = antiphony === s.side ? 2 : 0;
      const gPool: PoolKey = s.offset % 2 === 0 ? 'cleanHumans' : 'cleanAnimals';
      glyph = pickPoolGlyph(
        archive,
        pools,
        gPool,
        directive.voiceWalk + s.offset + sideBias,
        activeCollection
      );
    } else if (s.role === 'ship') {
      glyph = pickPoolGlyph(
        archive,
        pools,
        'wideShips',
        directive.harmonyWalk + s.offset,
        activeCollection
      );
    } else if (s.role === 'figure') {
      const walk = s.side < 0 ? leftWalk : rightWalk;
      const fPool: PoolKey = s.offset % 2 === 0 ? 'cleanHumans' : 'cleanAnimals';
      glyph = pickPoolGlyph(archive, pools, fPool, walk + s.offset, activeCollection);
    } else {
      const sPool: PoolKey = s.offset % 3 === 0 ? 'solarWheels' : 'cleanSymbols';
      glyph = pickPoolGlyph(
        archive,
        pools,
        sPool,
        highWalk + directive.airWalk * 0.5 + s.offset,
        activeCollection
      );
    }

    return {
      key: s.key,
      glyph,
      x: s.x,
      y: s.y,
      size: s.size,
      rot: s.rot,
      flip: s.flip,
      shade: 255,
    };
  });
}

// ============================================================================
// Scene 2: inspo_solar_river ('Celestial S-Curve Solar River')
// ============================================================================

interface SolarRiverSlot {
  key: number;
  x: number;
  y: number;
  size: number;
  rot: number;
  flip: boolean;
  t: number; // 0..1 altitude along river
  role: 'wheel' | 'ship' | 'animal' | 'archer' | 'stardust';
  offset: number;
}

function cubicBezier(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  p3: [number, number],
  t: number
): [number, number] {
  const u = 1 - t;
  const u2 = u * u;
  const t2 = t * t;
  const x =
    u2 * u * p0[0] +
    3 * u2 * t * p1[0] +
    3 * u * t2 * p2[0] +
    t2 * t * p3[0];
  const y =
    u2 * u * p0[1] +
    3 * u2 * t * p1[1] +
    3 * u * t2 * p2[1] +
    t2 * t * p3[1];
  return [x, y];
}

function buildSolarRiverLayout(w: number, h: number, scale: number): SolarRiverSlot[] {
  const minDim = Math.min(w, h);
  const rng = mulberry32(2552025);

  const p0: [number, number] = [0.09 * w, 0.93 * h];
  const p1: [number, number] = [0.22 * w, 0.54 * h];
  const p2: [number, number] = [0.84 * w, 0.38 * h];
  const p3: [number, number] = [0.88 * w, 0.06 * h];

  const slots: SolarRiverSlot[] = [];
  let keyCounter = 0;

  // Vast untouched #000000 void guard in upper-left & lower-right corners
  const inUntouchedVoid = (x: number, y: number, sz: number) => {
    const nx = x / w;
    const ny = y / h;
    const pad = (sz * 0.5) / minDim;
    if (nx < 0.38 - pad && ny < 0.36 - pad) return true;
    if (nx > 0.64 + pad && ny > 0.64 + pad) return true;
    return false;
  };

  // 1. 1 large wideShips longship surfing the lower-left bend (placed first with strict 0.50 clearance)
  {
    const tShip = 0.20;
    const [sx, sy] = cubicBezier(p0, p1, p2, p3, tShip);
    const shipSize = 0.23 * minDim * scale;
    const pos = clampNodeToViewport(sx - 0.02 * w, sy + 0.03 * h, shipSize, w, h, 0.50);
    slots.push({
      key: keyCounter++,
      x: pos.x,
      y: pos.y,
      size: shipSize,
      rot: -0.52,
      flip: false,
      t: tShip,
      role: 'ship',
      offset: 7,
    });
  }

  // 2. 8-9 graduated solarWheels along the S-curve spine (0.175 -> 0.065 * minDim), strictly clearing the longship
  const wheelCount = 9;
  for (let i = 0; i < wheelCount; i++) {
    const frac = i / (wheelCount - 1);
    const t = 0.10 + frac * 0.84;
    const [bx, by] = cubicBezier(p0, p1, p2, p3, t);
    const size = (0.175 - 0.11 * frac) * minDim * scale;
    const pos = clampNodeToViewport(bx, by, size, w, h, 0.52);
    if (!fitsZeroOverlap(pos.x, pos.y, size, slots, 0.50)) continue;
    slots.push({
      key: keyCounter++,
      x: pos.x,
      y: pos.y,
      size,
      rot: 0,
      flip: false,
      t,
      role: 'wheel',
      offset: i * 3,
    });
  }

  // 3. 16 leaping cleanAnimals & archer cleanHumans along the riverbanks
  let bankAdded = 0;
  let bankTries = 0;
  while (bankAdded < 16 && bankTries < 1600) {
    bankTries++;
    const t = 0.04 + rng() * 0.92;
    const [cx, cy] = cubicBezier(p0, p1, p2, p3, t);
    const [cx2, cy2] = cubicBezier(p0, p1, p2, p3, Math.min(1, t + 0.02));
    const tx = cx2 - cx;
    const ty = cy2 - cy;
    const len = Math.max(1e-4, Math.hypot(tx, ty));
    const nx = -ty / len;
    const ny = tx / len;
    const side = rng() > 0.5 ? 1 : -1;
    const dist = (0.09 + rng() * 0.14) * minDim * scale;
    const size = (0.068 + rng() * 0.036) * minDim * scale;
    const pos = clampNodeToViewport(cx + nx * side * dist, cy + ny * side * dist, size, w, h, 0.52);
    if (inUntouchedVoid(pos.x, pos.y, size)) continue;
    if (!fitsZeroOverlap(pos.x, pos.y, size, slots, 0.44)) continue;
    const isAnimal = bankAdded % 2 === 0;
    slots.push({
      key: keyCounter++,
      x: pos.x,
      y: pos.y,
      size,
      rot: isAnimal ? -0.32 + (rng() - 0.5) * 0.25 : (rng() - 0.5) * 0.24,
      flip: side > 0,
      t,
      role: isAnimal ? 'animal' : 'archer',
      offset: bankAdded * 5 + 11,
    });
    bankAdded++;
  }

  // 4. 24 outer stardust symbols hugging the river band
  let dustAdded = 0;
  let dustTries = 0;
  while (dustAdded < 24 && dustTries < 2000) {
    dustTries++;
    const t = rng();
    const [cx, cy] = cubicBezier(p0, p1, p2, p3, t);
    const angle = rng() * Math.PI * 2;
    const dist = (0.07 + rng() * 0.19) * minDim * scale;
    const size = (0.030 + rng() * 0.024) * minDim * scale;
    const pos = clampNodeToViewport(
      cx + Math.cos(angle) * dist,
      cy + Math.sin(angle) * dist,
      size,
      w,
      h,
      0.54
    );
    if (inUntouchedVoid(pos.x, pos.y, size)) continue;
    if (!fitsZeroOverlap(pos.x, pos.y, size, slots, 0.44)) continue;
    slots.push({
      key: keyCounter++,
      x: pos.x,
      y: pos.y,
      size,
      rot: (rng() - 0.5) * 0.5,
      flip: rng() > 0.5,
      t,
      role: 'stardust',
      offset: dustAdded * 7 + 3,
    });
    dustAdded++;
  }

  return slots;
}

function renderSolarRiver(
  w: number,
  h: number,
  archive: PetroglyphArchive,
  pools: SubPools,
  directive: AdaptiveAudioDirective,
  scale: number,
  activeCollection: ArchiveCollectionId
): ArchivePlacement[] {
  const slots = getCachedLayout(
    layoutCacheKey('inspo_solar_river', w, h, scale),
    () => buildSolarRiverLayout(w, h, scale)
  );

  const highWalk = directive.highMelodicWalk ?? directive.melodicFlow;
  const pitchNorm = clamp(directive.leadPitchNorm, 0, 1);

  return slots.map((s) => {
    const nearPitch = Math.abs(s.t - pitchNorm) < 0.16;
    const pitchAdvance = nearPitch ? Math.round(pitchNorm * 4) : 0;

    let glyph: BuiltGlyph;
    if (s.role === 'wheel') {
      glyph = pickPoolGlyph(
        archive,
        pools,
        'solarWheels',
        directive.harmonyWalk + highWalk + s.offset + pitchAdvance,
        activeCollection
      );
    } else if (s.role === 'ship') {
      glyph = pickPoolGlyph(
        archive,
        pools,
        'wideShips',
        directive.harmonyWalk + directive.bassWalk * 0.5 + s.offset,
        activeCollection
      );
    } else if (s.role === 'animal') {
      glyph = pickPoolGlyph(
        archive,
        pools,
        'cleanAnimals',
        directive.bassWalk + directive.kickWalk + s.offset,
        activeCollection
      );
    } else if (s.role === 'archer') {
      glyph = pickPoolGlyph(
        archive,
        pools,
        'cleanHumans',
        directive.voiceWalk + s.offset + pitchAdvance,
        activeCollection
      );
    } else {
      glyph = pickPoolGlyph(
        archive,
        pools,
        'cleanSymbols',
        directive.airWalk + s.offset,
        activeCollection
      );
    }

    return {
      key: s.key,
      glyph,
      x: s.x,
      y: s.y,
      size: s.size,
      rot: s.rot,
      flip: s.flip,
      shade: nearPitch || s.role !== 'stardust' ? 255 : 225,
    };
  });
}

// ============================================================================
// Scene 3: inspo_vortex_plume ('Archimedean Vortex & Plume')
// ============================================================================

interface VortexNode {
  key: number;
  kind: 'spiral' | 'plume';
  // Spiral coordinates relative to (cx, cy)
  r: number;
  baseAngle: number;
  rotOffset: number;
  // Plume coordinates
  x: number;
  y: number;
  size: number;
  rot: number;
  flip: boolean;
  pool: PoolKey;
  offset: number;
}

interface VortexLayout {
  cx: number;
  cy: number;
  nodes: VortexNode[];
}

function buildVortexPlumeLayout(w: number, h: number, scale: number): VortexLayout {
  const minDim = Math.min(w, h);
  const isPortrait = h > w * 1.05;
  const cx = w * (isPortrait ? 0.46 : 0.40);
  const cy = h * (isPortrait ? 0.66 : 0.60);

  // Strict viewport clearance so rotating outer rim ships never exit [0..w] x [0..h]
  const outerShipSize = 0.132 * minDim * scale;
  const safeMaxR = Math.min(
    cx - outerShipSize * 0.56,
    w - cx - outerShipSize * 0.56,
    cy - outerShipSize * 0.56,
    h - cy - outerShipSize * 0.56,
    (isPortrait ? 0.44 : 0.40) * minDim * scale
  );
  const maxR = Math.max(40, safeMaxR);

  const nodes: VortexNode[] = [];
  let keyCounter = 0;

  // 1. 5 spiral turns (~72 carvings)
  const spiralCount = 72;
  const turns = 5;
  const totalTheta = turns * Math.PI * 2;
  const placedCheck: Array<{ x: number; y: number; size: number }> = [];

  for (let i = 0; i < spiralCount; i++) {
    const q = i / (spiralCount - 1);
    const theta = 0.45 * Math.PI + q * totalTheta;
    const r = (0.045 + 0.955 * Math.pow(q, 0.92)) * maxR;

    let size: number;
    let pool: PoolKey;
    let rotOffset = 0;

    if (q < 0.22) {
      // Inner eye symbols
      size = (0.022 + q * 0.045) * minDim * scale;
      pool = 'cleanSymbols';
      rotOffset = Math.PI * 0.5;
    } else if (q < 0.42) {
      // Inner solar & stag ring
      size = (0.040 + (q - 0.22) * 0.065) * minDim * scale;
      pool = i % 2 === 0 ? 'solarWheels' : 'cleanAnimals';
      rotOffset = Math.PI * 0.5;
    } else if (q < 0.85) {
      // Two radial warrior rings
      size = (0.060 + (q - 0.42) * 0.042) * minDim * scale;
      pool = 'cleanHumans';
      rotOffset = Math.PI * 0.5;
    } else {
      // Outer rim: 5-6 tangential longships + outer figures
      const outerIdx = i - Math.floor(spiralCount * 0.85);
      const isShip = outerIdx % 2 === 0;
      size = (isShip ? 0.128 : 0.068) * minDim * scale;
      pool = isShip ? 'wideShips' : 'cleanHumans';
      rotOffset = Math.PI * 0.5;
    }

    const bx = cx + Math.cos(theta) * r;
    const by = cy + Math.sin(theta) * r;
    if (!fitsZeroOverlap(bx, by, size, placedCheck, 0.34)) {
      continue;
    }
    placedCheck.push({ x: bx, y: by, size });

    nodes.push({
      key: keyCounter++,
      kind: 'spiral',
      r,
      baseAngle: theta,
      rotOffset,
      x: bx,
      y: by,
      size,
      rot: theta + rotOffset,
      flip: false,
      pool,
      offset: i * 3,
    });
  }

  // 2. 1-o'clock ascending migration plume to (0.86w, 0.07h) (26 carvings, 0.12 -> 0.028 * minDim)
  const rng = mulberry32(1796709733);
  const plumeStart: [number, number] = [
    cx + Math.cos(-0.68) * (maxR + 0.09 * minDim * scale),
    cy + Math.sin(-0.68) * (maxR + 0.09 * minDim * scale),
  ];
  const plumeEnd: [number, number] = [0.86 * w, 0.07 * h];
  const plumeCtrl1: [number, number] = [
    plumeStart[0] + 0.08 * w,
    plumeStart[1] - 0.14 * h,
  ];
  const plumeCtrl2: [number, number] = [
    0.72 * w,
    0.19 * h,
  ];

  const plumeCount = 26;
  for (let i = 0; i < plumeCount; i++) {
    const t = i / (plumeCount - 1);
    const [px, py] = cubicBezier(plumeStart, plumeCtrl1, plumeCtrl2, plumeEnd, t);
    const size = (0.118 * Math.pow(1 - t, 1.15) + 0.028) * minDim * scale;
    const spread = (0.045 + 0.055 * Math.sin(t * Math.PI)) * minDim * scale;
    let chosen: { x: number; y: number } | null = null;
    for (let attempt = 0; attempt < 24; attempt++) {
      const jitterA = rng() * Math.PI * 2;
      const jitterR = attempt === 0 ? 0 : rng() * spread;
      const cand = clampNodeToViewport(
        px + Math.cos(jitterA) * jitterR,
        py + Math.sin(jitterA) * jitterR,
        size,
        w,
        h,
        0.52
      );
      // Keep upper-left void clean & clear rotating spiral rim
      if (cand.x < w * 0.36 && cand.y < h * 0.36) continue;
      if (Math.hypot(cand.x - cx, cand.y - cy) < maxR + size * 0.55) continue;
      if (fitsZeroOverlap(cand.x, cand.y, size, placedCheck, 0.42)) {
        chosen = cand;
        break;
      }
    }
    if (!chosen) continue;
    placedCheck.push({ x: chosen.x, y: chosen.y, size });
    const pool: PoolKey =
      i % 5 === 0
        ? 'wideShips'
        : i % 3 === 0
        ? 'cleanAnimals'
        : i % 4 === 0
        ? 'solarWheels'
        : 'cleanHumans';

    nodes.push({
      key: keyCounter++,
      kind: 'plume',
      r: 0,
      baseAngle: 0,
      rotOffset: 0,
      x: chosen.x,
      y: chosen.y,
      size,
      rot: -0.45 + (rng() - 0.5) * 0.4,
      flip: i % 2 === 1,
      pool,
      offset: 200 + i * 5,
    });
  }

  return { cx, cy, nodes };
}

function renderVortexPlume(
  w: number,
  h: number,
  archive: PetroglyphArchive,
  pools: SubPools,
  directive: AdaptiveAudioDirective,
  playing: boolean,
  scale: number,
  activeCollection: ArchiveCollectionId
): ArchivePlacement[] {
  const layout = getCachedLayout(
    layoutCacheKey('inspo_vortex_plume', w, h, scale),
    () => buildVortexPlumeLayout(w, h, scale)
  );

  // Audio-gated rotation ONLY when playing; strictly 0 when paused
  const spin = playing ? directive.tempoClock * 0.06 : 0;
  const highWalk = directive.highMelodicWalk ?? directive.melodicFlow;
  const rightWalk = directive.rightChoirWalk ?? directive.percWalk;
  const plumeWalk = directive.voiceWalk + highWalk + rightWalk;

  return layout.nodes.map((n) => {
    if (n.kind === 'spiral') {
      const a = n.baseAngle + spin;
      const x = clamp(layout.cx + Math.cos(a) * n.r, n.size * 0.45, w - n.size * 0.45);
      const y = clamp(layout.cy + Math.sin(a) * n.r, n.size * 0.45, h - n.size * 0.45);
      const walk =
        n.pool === 'wideShips'
          ? directive.harmonyWalk
          : n.pool === 'solarWheels'
          ? highWalk
          : n.pool === 'cleanAnimals'
          ? directive.bassWalk
          : n.pool === 'cleanSymbols'
          ? directive.airWalk
          : directive.voiceWalk;
      const glyph = pickPoolGlyph(archive, pools, n.pool, walk + n.offset, activeCollection);
      return {
        key: n.key,
        glyph,
        x,
        y,
        size: n.size,
        rot: a + n.rotOffset,
        flip: n.flip,
        shade: 255,
      };
    }

    const glyph = pickPoolGlyph(archive, pools, n.pool, plumeWalk + n.offset, activeCollection);
    return {
      key: n.key,
      glyph,
      x: n.x,
      y: n.y,
      size: n.size,
      rot: n.rot,
      flip: n.flip,
      shade: 255,
    };
  });
}

// ============================================================================
// Scene 4: inspo_lineage_spire ('Perspektival Lineage Spire')
// ============================================================================

interface SpireSlot {
  key: number;
  x: number;
  y: number;
  size: number;
  rot: number;
  flip: boolean;
  tier: 'base_ship' | 'tier2_center' | 'tier2_left' | 'tier2_right' | 'tier3_center' | 'tier3_flank' | 'tier4_hub' | 'tier4_flank' | 'switchback';
  switchbackIdx: number;
  offset: number;
}

interface SpireLayout {
  slots: SpireSlot[];
  edges: ArchiveEdgeOverlay[];
}

function buildLineageSpireLayout(w: number, h: number, scale: number): SpireLayout {
  const minDim = Math.min(w, h);
  const isPortrait = h > w * 1.05;
  const cx = w * 0.50;

  const slots: SpireSlot[] = [];
  const edges: ArchiveEdgeOverlay[] = [];
  let keyCounter = 0;

  // y=0.89h: 1 colossal horizontal wideShips
  const baseKey = keyCounter++;
  const baseSize = (isPortrait ? 0.66 : 0.48) * minDim * scale;
  const basePos = clampNodeToViewport(cx, 0.89 * h, baseSize, w, h, 0.40);
  slots.push({
    key: baseKey,
    x: basePos.x,
    y: basePos.y,
    size: baseSize,
    rot: 0,
    flip: false,
    tier: 'base_ship',
    switchbackIdx: -1,
    offset: 0,
  });

  // y=0.74h: central cleanHumans (0.19) flanked L/R by facing cleanAnimals (0.175)
  const t2SizeC = 0.19 * minDim * scale;
  const t2SizeF = 0.175 * minDim * scale;
  const dx2 = Math.min(w * 0.30, minDim * 0.275 * scale);
  const t2CKey = keyCounter++;
  const t2LKey = keyCounter++;
  const t2RKey = keyCounter++;
  slots.push(
    {
      key: t2CKey,
      x: cx,
      y: 0.74 * h,
      size: t2SizeC,
      rot: 0,
      flip: false,
      tier: 'tier2_center',
      switchbackIdx: -1,
      offset: 3,
    },
    {
      key: t2LKey,
      x: clamp(cx - dx2, t2SizeF * 0.5, w - t2SizeF * 0.5),
      y: 0.74 * h,
      size: t2SizeF,
      rot: 0,
      flip: false,
      tier: 'tier2_left',
      switchbackIdx: -1,
      offset: 7,
    },
    {
      key: t2RKey,
      x: clamp(cx + dx2, t2SizeF * 0.5, w - t2SizeF * 0.5),
      y: 0.74 * h,
      size: t2SizeF,
      rot: 0,
      flip: true,
      tier: 'tier2_right',
      switchbackIdx: -1,
      offset: 11,
    }
  );

  // y=0.60h: central wideShips + flanking dancers/beasts
  const t3SizeC = 0.20 * minDim * scale;
  const t3SizeF = 0.115 * minDim * scale;
  const dx3 = Math.min(w * 0.28, minDim * 0.245 * scale);
  const t3CKey = keyCounter++;
  const t3LKey = keyCounter++;
  const t3RKey = keyCounter++;
  slots.push(
    {
      key: t3CKey,
      x: cx,
      y: 0.60 * h,
      size: t3SizeC,
      rot: 0,
      flip: false,
      tier: 'tier3_center',
      switchbackIdx: -1,
      offset: 13,
    },
    {
      key: t3LKey,
      x: clamp(cx - dx3, t3SizeF * 0.5, w - t3SizeF * 0.5),
      y: 0.60 * h,
      size: t3SizeF,
      rot: 0,
      flip: false,
      tier: 'tier3_flank',
      switchbackIdx: -1,
      offset: 17,
    },
    {
      key: t3RKey,
      x: clamp(cx + dx3, t3SizeF * 0.5, w - t3SizeF * 0.5),
      y: 0.60 * h,
      size: t3SizeF,
      rot: 0,
      flip: true,
      tier: 'tier3_flank',
      switchbackIdx: -1,
      offset: 19,
    }
  );

  // y=0.47h: branching hybrid/highlight hub (0.185) + flankers
  const t4SizeC = 0.185 * minDim * scale;
  const t4SizeF = 0.10 * minDim * scale;
  const dx4 = Math.min(w * 0.24, minDim * 0.215 * scale);
  const t4CKey = keyCounter++;
  const t4LKey = keyCounter++;
  const t4RKey = keyCounter++;
  slots.push(
    {
      key: t4CKey,
      x: cx,
      y: 0.47 * h,
      size: t4SizeC,
      rot: 0,
      flip: false,
      tier: 'tier4_hub',
      switchbackIdx: -1,
      offset: 23,
    },
    {
      key: t4LKey,
      x: clamp(cx - dx4, t4SizeF * 0.5, w - t4SizeF * 0.5),
      y: 0.47 * h,
      size: t4SizeF,
      rot: 0,
      flip: false,
      tier: 'tier4_flank',
      switchbackIdx: -1,
      offset: 29,
    },
    {
      key: t4RKey,
      x: clamp(cx + dx4, t4SizeF * 0.5, w - t4SizeF * 0.5),
      y: 0.47 * h,
      size: t4SizeF,
      rot: 0,
      flip: true,
      tier: 'tier4_flank',
      switchbackIdx: -1,
      offset: 31,
    }
  );

  // Wire lower genealogy tree edges
  const addEdge = (fromKey: number, toKey: number) => {
    edges.push({
      fromKey,
      toKey,
      rgb: '255,255,255',
      alpha: 0.78,
      width: 1.05,
    });
  };
  addEdge(baseKey, t2CKey);
  addEdge(t2CKey, t2LKey);
  addEdge(t2CKey, t2RKey);
  addEdge(t2CKey, t3CKey);
  addEdge(t2LKey, t3LKey);
  addEdge(t2RKey, t3RKey);
  addEdge(t3CKey, t3LKey);
  addEdge(t3CKey, t3RKey);
  addEdge(t3CKey, t4CKey);
  addEdge(t3LKey, t4LKey);
  addEdge(t3RKey, t4RKey);
  addEdge(t4CKey, t4LKey);
  addEdge(t4CKey, t4RKey);

  // y=0.37h -> 0.035h: 30 switchback carvings ascending 7 zig-zags toward (0.55w, 0.035h)
  const switchCount = 30;
  let prevSwKey = t4CKey;
  for (let i = 0; i < switchCount; i++) {
    const t = i / (switchCount - 1);
    const y = h * (0.37 - 0.335 * Math.pow(t, 0.90));
    const axisX = w * (0.50 + 0.05 * t);
    const phase = (t * 3.5) % 1;
    const triangle = 2 * Math.abs(2 * phase - 1) - 1;
    const amp = Math.min(w * 0.24, minDim * 0.19 * scale) * (1 - 0.84 * t);
    const size = (0.092 * Math.pow(1 - t, 1.32) + 0.018) * minDim * scale;
    const pos = clampNodeToViewport(axisX + triangle * amp, y, size, w, h, 0.52);

    const k = keyCounter++;
    slots.push({
      key: k,
      x: pos.x,
      y: pos.y,
      size,
      rot: 0,
      flip: triangle < 0,
      tier: 'switchback',
      switchbackIdx: i,
      offset: 40 + i,
    });
    addEdge(prevSwKey, k);
    prevSwKey = k;
  }

  return { slots, edges };
}

const spireChainCache = new WeakMap<PetroglyphArchive, Map<string, number[]>>();

function getRelatedChain(
  archive: PetroglyphArchive,
  pools: SubPools,
  startStep: number,
  length: number,
  activeCollection: ArchiveCollectionId
): number[] {
  let byKey = spireChainCache.get(archive);
  if (!byKey) {
    byKey = new Map();
    spireChainCache.set(archive, byKey);
  }
  const seedPool = pools.cleanHighlights.length > 0 ? pools.cleanHighlights : pools.cleanAll;
  const seedRaw = seedPool[((Math.floor(startStep) % seedPool.length) + seedPool.length) % seedPool.length] ?? 0;
  const seed =
    activeCollection !== 'all' && typeof archive.resolveInCollection === 'function'
      ? archive.resolveInCollection(seedRaw, activeCollection)
      : seedRaw;

  const cacheKey = `${activeCollection}|${seed}|${length}`;
  const hit = byKey.get(cacheKey);
  if (hit) return hit;

  const chain: number[] = [seed];
  let curr = seed;
  for (let i = 1; i < length; i++) {
    let next = relatedArchiveGlyph(archive, curr, i);
    if (activeCollection !== 'all' && typeof archive.resolveInCollection === 'function') {
      next = archive.resolveInCollection(next, activeCollection);
    }
    chain.push(next);
    curr = next;
  }
  if (byKey.size > 64) {
    const oldest = byKey.keys().next().value;
    if (oldest !== undefined) byKey.delete(oldest);
  }
  byKey.set(cacheKey, chain);
  return chain;
}

function renderLineageSpire(
  w: number,
  h: number,
  archive: PetroglyphArchive,
  pools: SubPools,
  directive: AdaptiveAudioDirective,
  scale: number,
  activeCollection: ArchiveCollectionId
): { placements: ArchivePlacement[]; edges: ArchiveEdgeOverlay[] } {
  const layout = getCachedLayout(
    layoutCacheKey('inspo_lineage_spire', w, h, scale),
    () => buildLineageSpireLayout(w, h, scale)
  );

  const leftWalk = directive.leftChoirWalk ?? directive.bassWalk;
  const rightWalk = directive.rightChoirWalk ?? directive.percWalk;
  const highWalk = directive.highMelodicWalk ?? directive.melodicFlow;
  const switchbackCount = layout.slots.filter((s) => s.tier === 'switchback').length;
  const chain = getRelatedChain(
    archive,
    pools,
    highWalk + directive.airWalk + directive.voiceWalk,
    Math.max(1, switchbackCount),
    activeCollection
  );

  const placements: ArchivePlacement[] = layout.slots.map((s) => {
    let glyph: BuiltGlyph;
    switch (s.tier) {
      case 'base_ship':
        glyph = pickPoolGlyph(archive, pools, 'wideShips', directive.kickWalk, activeCollection);
        break;
      case 'tier2_center':
        glyph = pickPoolGlyph(archive, pools, 'cleanHumans', directive.voiceWalk + s.offset, activeCollection);
        break;
      case 'tier2_left':
        glyph = pickPoolGlyph(archive, pools, 'cleanAnimals', leftWalk + s.offset, activeCollection);
        break;
      case 'tier2_right':
        glyph = pickPoolGlyph(archive, pools, 'cleanAnimals', rightWalk + s.offset, activeCollection);
        break;
      case 'tier3_center':
        glyph = pickPoolGlyph(archive, pools, 'wideShips', directive.harmonyWalk + s.offset, activeCollection);
        break;
      case 'tier3_flank':
        glyph = pickPoolGlyph(
          archive,
          pools,
          s.offset % 2 === 0 ? 'cleanAnimals' : 'cleanHumans',
          directive.harmonyWalk + s.offset,
          activeCollection
        );
        break;
      case 'tier4_hub':
        glyph = pickPoolGlyph(
          archive,
          pools,
          pools.cleanHybrids.length >= 2 ? 'cleanHybrids' : 'cleanHighlights',
          directive.percWalk + s.offset,
          activeCollection
        );
        break;
      case 'tier4_flank':
        glyph = pickPoolGlyph(archive, pools, 'cleanHumans', directive.percWalk + s.offset, activeCollection);
        break;
      case 'switchback': {
        const idx = chain[s.switchbackIdx] ?? 0;
        glyph = archive.getGlyph(idx);
        break;
      }
    }
    return {
      key: s.key,
      glyph,
      x: s.x,
      y: s.y,
      size: s.size,
      rot: s.rot,
      flip: s.flip,
      shade: 255,
    };
  });

  return { placements, edges: layout.edges };
}

// ============================================================================
// Scene 5: inspo_phylogeny_cloud ('Morphological Phylogeny Cloud')
// ============================================================================

type PhylogenyStratum = 'crown' | 'core' | 'delta';

interface PhylogenySlot {
  key: number;
  x: number;
  y: number;
  size: number;
  flip: boolean;
  stratum: PhylogenyStratum;
  isHub: boolean;
  pool: PoolKey;
  offset: number;
}

interface PhylogenyEdge {
  fromKey: number;
  toKey: number;
  stratum: PhylogenyStratum;
}

interface PhylogenyLayout {
  slots: PhylogenySlot[];
  edges: PhylogenyEdge[];
  badges: ArchiveNodeBadge[];
}

function buildPhylogenyLayout(w: number, h: number, scale: number): PhylogenyLayout {
  const minDim = Math.min(w, h);
  const rng = mulberry32(212081);

  const slots: PhylogenySlot[] = [];
  const edges: PhylogenyEdge[] = [];
  const badges: ArchiveNodeBadge[] = [];
  let keyCounter = 0;

  const hubsSpec: Array<{
    stratum: PhylogenyStratum;
    nx: number;
    ny: number;
    children: number;
    hubSize: number;
    leafSize: number;
    spreadX: number;
    spreadY: number;
    pool: PoolKey;
    leafPool: PoolKey;
  }> = [
    // Top Solar Crown (y: 0.05..0.30h, x ~ 0.64w) — 3 hubs, 26 nodes
    { stratum: 'crown', nx: 0.66, ny: 0.15, children: 8, hubSize: 0.058, leafSize: 0.036, spreadX: 0.14, spreadY: 0.10, pool: 'solarWheels', leafPool: 'solarWheels' },
    { stratum: 'crown', nx: 0.74, ny: 0.22, children: 9, hubSize: 0.056, leafSize: 0.034, spreadX: 0.14, spreadY: 0.09, pool: 'solarWheels', leafPool: 'cleanSymbols' },
    { stratum: 'crown', nx: 0.56, ny: 0.22, children: 6, hubSize: 0.052, leafSize: 0.033, spreadX: 0.12, spreadY: 0.08, pool: 'cleanSymbols', leafPool: 'solarWheels' },

    // Mid Figurative Core (y: 0.26..0.56h, x ~ 0.48w) — 4 hubs, 45 nodes
    { stratum: 'core', nx: 0.48, ny: 0.36, children: 12, hubSize: 0.064, leafSize: 0.034, spreadX: 0.18, spreadY: 0.09, pool: 'cleanHighlights', leafPool: 'cleanHumans' },
    { stratum: 'core', nx: 0.56, ny: 0.41, children: 11, hubSize: 0.062, leafSize: 0.033, spreadX: 0.17, spreadY: 0.09, pool: 'cleanHumans', leafPool: 'cleanAnimals' },
    { stratum: 'core', nx: 0.39, ny: 0.44, children: 9, hubSize: 0.058, leafSize: 0.032, spreadX: 0.16, spreadY: 0.09, pool: 'cleanAnimals', leafPool: 'cleanHumans' },
    { stratum: 'core', nx: 0.51, ny: 0.50, children: 9, hubSize: 0.056, leafSize: 0.031, spreadX: 0.16, spreadY: 0.08, pool: 'cleanHighlights', leafPool: 'cleanAnimals' },

    // Lower Ship River-Delta (y: 0.54..0.94h) — 7 hubs, 74 nodes
    { stratum: 'delta', nx: 0.56, ny: 0.60, children: 9, hubSize: 0.062, leafSize: 0.035, spreadX: 0.16, spreadY: 0.08, pool: 'wideShips', leafPool: 'wideShips' },
    { stratum: 'delta', nx: 0.66, ny: 0.68, children: 8, hubSize: 0.060, leafSize: 0.034, spreadX: 0.17, spreadY: 0.08, pool: 'wideShips', leafPool: 'wideShips' },
    { stratum: 'delta', nx: 0.36, ny: 0.72, children: 11, hubSize: 0.064, leafSize: 0.036, spreadX: 0.19, spreadY: 0.09, pool: 'wideShips', leafPool: 'wideShips' },
    { stratum: 'delta', nx: 0.56, ny: 0.78, children: 9, hubSize: 0.060, leafSize: 0.035, spreadX: 0.18, spreadY: 0.08, pool: 'wideShips', leafPool: 'wideShips' },
    { stratum: 'delta', nx: 0.80, ny: 0.77, children: 11, hubSize: 0.058, leafSize: 0.032, spreadX: 0.13, spreadY: 0.09, pool: 'wideShips', leafPool: 'cleanAnimals' },
    { stratum: 'delta', nx: 0.62, ny: 0.87, children: 8, hubSize: 0.056, leafSize: 0.033, spreadX: 0.16, spreadY: 0.07, pool: 'wideShips', leafPool: 'wideShips' },
    { stratum: 'delta', nx: 0.30, ny: 0.87, children: 11, hubSize: 0.056, leafSize: 0.032, spreadX: 0.17, spreadY: 0.07, pool: 'wideShips', leafPool: 'wideShips' },
  ];
  // Total hubs = 14, total children = 8+9+6 + 12+11+9+9 + 9+8+11+9+11+8+11 = 131 -> 145 nodes!

  const hubGroups: Array<{ hubKey: number; stratum: PhylogenyStratum; leaves: number[] }> = [];

  for (let hIdx = 0; hIdx < hubsSpec.length; hIdx++) {
    const hs = hubsSpec[hIdx];
    const hubSz = hs.hubSize * minDim * scale;
    const hubPos = clampNodeToViewport(hs.nx * w, hs.ny * h, hubSz, w, h, 0.55);
    const hubKey = keyCounter++;
    slots.push({
      key: hubKey,
      x: hubPos.x,
      y: hubPos.y,
      size: hubSz,
      flip: false,
      stratum: hs.stratum,
      isHub: true,
      pool: hs.pool,
      offset: hIdx * 7,
    });

    const leafKeys: number[] = [];
    for (let c = 0; c < hs.children; c++) {
      const baseA = (c / hs.children) * Math.PI * 2 + rng() * 0.45;
      const distFrac = 0.55 + rng() * 0.50;
      const leafSz = (hs.leafSize * (0.88 + rng() * 0.24)) * minDim * scale;
      const initPos = clampNodeToViewport(
        hubPos.x + Math.cos(baseA) * hs.spreadX * w * distFrac,
        hubPos.y + Math.sin(baseA) * hs.spreadY * h * distFrac,
        leafSz,
        w,
        h,
        0.52
      );
      let cx = initPos.x;
      let cy = initPos.y;
      // Nudge until non-overlapping with existing slots
      for (let attempt = 0; attempt < 36; attempt++) {
        const tryA = baseA + attempt * 0.34;
        const tryR = distFrac * (1 + attempt * 0.06);
        const cand = clampNodeToViewport(
          attempt === 0 ? cx : hubPos.x + Math.cos(tryA) * hs.spreadX * w * tryR,
          attempt === 0 ? cy : hubPos.y + Math.sin(tryA) * hs.spreadY * h * tryR,
          leafSz,
          w,
          h,
          0.52
        );
        if (fitsZeroOverlap(cand.x, cand.y, leafSz, slots, 0.38)) {
          cx = cand.x;
          cy = cand.y;
          break;
        }
      }

      const leafKey = keyCounter++;
      slots.push({
        key: leafKey,
        x: cx,
        y: cy,
        size: leafSz,
        flip: rng() > 0.5,
        stratum: hs.stratum,
        isHub: false,
        pool: hs.leafPool,
        offset: hIdx * 19 + c * 3,
      });
      edges.push({ fromKey: hubKey, toKey: leafKey, stratum: hs.stratum });
      leafKeys.push(leafKey);
    }

    hubGroups.push({ hubKey, stratum: hs.stratum, leaves: leafKeys });
    if (leafKeys.length >= 8) {
      badges.push({
        key: hubKey,
        text: String(leafKeys.length),
        dxFrac: 0.58,
        dyFrac: 0.12,
      });
    }
  }

  // Spine links connecting consecutive hubs via closest leaf of previous hub
  // so every hub's outgoing edge count equals its true badge child count!
  for (let i = 0; i + 1 < hubGroups.length; i++) {
    const prev = hubGroups[i];
    const nextHub = slots[hubGroups[i + 1].hubKey];
    let bestLeafKey = prev.hubKey;
    let bestDist = Infinity;
    for (const lk of prev.leaves) {
      const leaf = slots[lk];
      const d = Math.hypot(leaf.x - nextHub.x, leaf.y - nextHub.y);
      if (d < bestDist) {
        bestDist = d;
        bestLeafKey = lk;
      }
    }
    edges.push({
      fromKey: bestLeafKey,
      toKey: nextHub.key,
      stratum: hubGroups[i + 1].stratum,
    });
  }

  return { slots, edges, badges };
}

function renderPhylogenyCloud(
  w: number,
  h: number,
  archive: PetroglyphArchive,
  pools: SubPools,
  directive: AdaptiveAudioDirective,
  playing: boolean,
  scale: number,
  activeCollection: ArchiveCollectionId
): {
  placements: ArchivePlacement[];
  edges: ArchiveEdgeOverlay[];
  badges: ArchiveNodeBadge[];
} {
  const layout = getCachedLayout(
    layoutCacheKey('inspo_phylogeny_cloud', w, h, scale),
    () => buildPhylogenyLayout(w, h, scale)
  );

  const highWalk = directive.highMelodicWalk ?? directive.melodicFlow;
  const r = directive.ranges;
  const crownEnergy = playing
    ? clamp((r ? r.highMelodic * 0.6 + r.airShimmer * 0.4 : directive.stems.air * 0.6 + directive.stems.harmony * 0.4), 0, 1)
    : 0.5;
  const coreEnergy = playing
    ? clamp((r ? r.soloVoice * 0.65 + r.woodPerc * 0.35 : directive.stems.voice * 0.65 + directive.stems.perc * 0.35), 0, 1)
    : 0.5;
  const deltaEnergy = playing
    ? clamp((r ? r.subBass * 0.4 + r.pitchedBass * 0.35 + r.lowHarmony * 0.25 : directive.stems.bass * 0.5 + directive.stems.kick * 0.3 + directive.stems.harmony * 0.2), 0, 1)
    : 0.5;

  const stratumRgb: Record<PhylogenyStratum, string> = {
    crown: '226,118,178',
    core: '116,206,156',
    delta: '108,176,238',
  };
  const stratumAlpha: Record<PhylogenyStratum, number> = {
    crown: 0.34 + 0.40 * crownEnergy,
    core: 0.34 + 0.40 * coreEnergy,
    delta: 0.34 + 0.40 * deltaEnergy,
  };

  const placements: ArchivePlacement[] = layout.slots.map((s) => {
    const walk =
      s.stratum === 'crown'
        ? highWalk + directive.airWalk * 0.5
        : s.stratum === 'core'
        ? directive.voiceWalk + directive.percWalk * 0.4
        : directive.bassWalk + directive.harmonyWalk * 0.6;
    const glyph = pickPoolGlyph(archive, pools, s.pool, walk + s.offset, activeCollection);
    return {
      key: s.key,
      glyph,
      x: s.x,
      y: s.y,
      size: s.size,
      rot: 0,
      flip: s.flip,
      shade: 255,
    };
  });

  const edges: ArchiveEdgeOverlay[] = layout.edges.map((e) => ({
    fromKey: e.fromKey,
    toKey: e.toKey,
    rgb: stratumRgb[e.stratum],
    alpha: stratumAlpha[e.stratum],
    width: 1.05,
  }));

  return { placements, edges, badges: layout.badges };
}

// ============================================================================
// Scene 6: inspo_hollow_rosette ('Hollow Contour Ghost Rosette')
// ============================================================================

function renderHollowRosette(
  w: number,
  h: number,
  archive: PetroglyphArchive,
  pools: SubPools,
  directive: AdaptiveAudioDirective,
  scale: number,
  activeCollection: ArchiveCollectionId
): ArchivePlacement[] {
  const minDim = Math.min(w, h);
  const cx = w * 0.50;
  const cy = h * 0.50;

  const baseWalk = Math.floor(directive.voiceWalk + directive.harmonyWalk);
  const innerGlyph = pickPoolGlyph(archive, pools, 'hollowMotifs', baseWalk, activeCollection);
  const midGlyph = pickPoolGlyph(archive, pools, 'hollowMotifs', baseWalk - 1, activeCollection);
  const outerGlyph = pickPoolGlyph(archive, pools, 'hollowMotifs', baseWalk - 2, activeCollection);

  const placements: ArchivePlacement[] = [];
  let keyCounter = 0;

  const addRing = (
    count: number,
    targetR: number,
    size: number,
    shade: number,
    hollowWeight: number,
    glyph: BuiltGlyph
  ) => {
    const maxRx = Math.max(20, w * 0.50 - size * 0.62);
    const maxRy = Math.max(20, h * 0.50 - size * 0.62);
    const rx = Math.min(targetR, maxRx);
    const ry = Math.min(targetR, maxRy);

    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 - Math.PI * 0.5;
      const x = cx + Math.cos(a) * rx;
      const y = cy + Math.sin(a) * ry;
      placements.push({
        key: keyCounter++,
        glyph,
        x,
        y,
        size,
        rot: a + Math.PI * 0.5,
        flip: false,
        shade,
        hollow: true,
        hollowWeight,
      });
    }
  };

  addRing(8, 0.195 * minDim * scale, 0.165 * minDim * scale, 255, 1.4, innerGlyph);
  addRing(16, 0.340 * minDim * scale, 0.062 * minDim * scale, 118, 0.95, midGlyph);
  addRing(16, 0.440 * minDim * scale, 0.066 * minDim * scale, 44, 0.8, outerGlyph);

  return placements;
}

// ============================================================================
// Scene 7: inspo_geodesic_map ('Geodesic Archive Constellation')
// ============================================================================

interface GeodesicNode {
  key: number;
  x: number;
  y: number;
  size: number;
  flip: boolean;
  cluster: number; // 0..4
  pool: PoolKey;
  offset: number;
}

interface GeodesicLayout {
  nodes: GeodesicNode[];
  mstEdges: Array<[number, number]>; // [fromIdx, toIdx]
  crimsonEdges: Array<[number, number]>;
}

function buildGeodesicLayout(w: number, h: number, scale: number): GeodesicLayout {
  const minDim = Math.min(w, h);
  const isPortrait = h > w * 1.05;
  const rng = mulberry32(1796709949);

  // 5 island clusters
  const clusters: Array<{
    cx: number;
    cy: number;
    rx: number;
    ry: number;
    count: number;
    pool: PoolKey;
  }> = isPortrait
    ? [
        { cx: 0.22, cy: 0.42, rx: 0.14, ry: 0.14, count: 8, pool: 'cleanHumans' },
        { cx: 0.44, cy: 0.28, rx: 0.14, ry: 0.10, count: 8, pool: 'cleanAnimals' },
        { cx: 0.56, cy: 0.50, rx: 0.16, ry: 0.10, count: 9, pool: 'wideShips' },
        { cx: 0.78, cy: 0.14, rx: 0.14, ry: 0.09, count: 8, pool: 'solarWheels' },
        { cx: 0.38, cy: 0.78, rx: 0.10, ry: 0.13, count: 7, pool: 'cleanNewGlobal' },
      ]
    : [
        { cx: 0.16, cy: 0.46, rx: 0.11, ry: 0.16, count: 8, pool: 'cleanHumans' },
        { cx: 0.39, cy: 0.39, rx: 0.09, ry: 0.13, count: 8, pool: 'cleanAnimals' },
        { cx: 0.57, cy: 0.46, rx: 0.11, ry: 0.14, count: 9, pool: 'wideShips' },
        { cx: 0.81, cy: 0.20, rx: 0.12, ry: 0.14, count: 8, pool: 'solarWheels' },
        { cx: 0.35, cy: 0.76, rx: 0.06, ry: 0.16, count: 7, pool: 'cleanNewGlobal' },
      ];

  const nodes: GeodesicNode[] = [];
  let keyCounter = 0;

  for (let cIdx = 0; cIdx < clusters.length; cIdx++) {
    const cl = clusters[cIdx];
    for (let i = 0; i < cl.count; i++) {
      const sz = (0.056 + rng() * 0.036) * minDim * scale;
      let px = cl.cx * w;
      let py = cl.cy * h;
      let placed = false;
      for (let attempt = 0; attempt < 40; attempt++) {
        const a = (i / cl.count) * Math.PI * 2 + rng() * 0.8 + attempt * 0.25;
        const rad = 0.25 + rng() * 0.85;
        const cand = clampNodeToViewport(
          cl.cx * w + Math.cos(a) * cl.rx * w * rad,
          cl.cy * h + Math.sin(a) * cl.ry * h * rad,
          sz,
          w,
          h,
          0.56
        );
        if (fitsZeroOverlap(cand.x, cand.y, sz, nodes, 0.56)) {
          px = cand.x;
          py = cand.y;
          placed = true;
          break;
        }
      }
      if (!placed) {
        const cand = clampNodeToViewport(
          cl.cx * w + (rng() - 0.5) * cl.rx * w,
          cl.cy * h + (rng() - 0.5) * cl.ry * h,
          sz,
          w,
          h,
          0.56
        );
        px = cand.x;
        py = cand.y;
      }

      nodes.push({
        key: keyCounter++,
        x: px,
        y: py,
        size: sz,
        flip: rng() > 0.5,
        cluster: cIdx,
        pool: cl.pool === 'cleanNewGlobal' && i % 2 === 1 ? 'hollowMotifs' : cl.pool,
        offset: cIdx * 17 + i * 5,
      });
    }
  }

  // Prim's MST across all nodes
  const n = nodes.length;
  const inTree = new Uint8Array(n);
  const mstEdges: Array<[number, number]> = [];
  const mstSet = new Set<string>();
  const edgeKey = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);

  inTree[0] = 1;
  for (let step = 1; step < n; step++) {
    let bestA = -1;
    let bestB = -1;
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      if (!inTree[i]) continue;
      for (let j = 0; j < n; j++) {
        if (inTree[j]) continue;
        const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y);
        if (d < bestD) {
          bestD = d;
          bestA = i;
          bestB = j;
        }
      }
    }
    if (bestA >= 0 && bestB >= 0) {
      inTree[bestB] = 1;
      mstEdges.push([bestA, bestB]);
      mstSet.add(edgeKey(bestA, bestB));
    }
  }

  // Secondary dashed crimson triangles (closest non-MST local/cross-cluster chords)
  const crimsonEdges: Array<[number, number]> = [];
  const crimsonSet = new Set<string>();
  for (let i = 0; i < n; i++) {
    const candidates: Array<{ j: number; d: number }> = [];
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const k = edgeKey(i, j);
      if (mstSet.has(k) || crimsonSet.has(k)) continue;
      const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y);
      if (d < minDim * 0.45) candidates.push({ j, d });
    }
    candidates.sort((a, b) => a.d - b.d);
    if (candidates.length > 0 && crimsonEdges.length < 22) {
      const target = candidates[0].j;
      const k = edgeKey(i, target);
      crimsonSet.add(k);
      crimsonEdges.push([i, target]);
    }
  }

  return { nodes, mstEdges, crimsonEdges };
}

function renderGeodesicMap(
  w: number,
  h: number,
  archive: PetroglyphArchive,
  pools: SubPools,
  directive: AdaptiveAudioDirective,
  playing: boolean,
  scale: number,
  activeCollection: ArchiveCollectionId
): { placements: ArchivePlacement[]; edges: ArchiveEdgeOverlay[] } {
  const layout = getCachedLayout(
    layoutCacheKey('inspo_geodesic_map', w, h, scale),
    () => buildGeodesicLayout(w, h, scale)
  );

  const highWalk = directive.highMelodicWalk ?? directive.melodicFlow;
  const clusterWalks = [
    directive.voiceWalk,
    directive.bassWalk,
    directive.harmonyWalk,
    highWalk,
    directive.airWalk,
  ];

  const placements: ArchivePlacement[] = layout.nodes.map((n) => {
    const walk = clusterWalks[n.cluster] ?? directive.voiceWalk;
    const glyph = pickPoolGlyph(archive, pools, n.pool, walk + n.offset, activeCollection);
    return {
      key: n.key,
      glyph,
      x: n.x,
      y: n.y,
      size: n.size,
      rot: 0,
      flip: n.flip,
      shade: 255,
    };
  });

  const descriptors = placements.map((p) => getDescriptorCached(p.glyph));
  const mstAlpha = playing
    ? 0.74 + 0.14 * clamp(directive.stems.harmony * 0.6 + directive.stems.air * 0.4, 0, 1)
    : 0.84;
  const crimsonAlpha = playing
    ? 0.40 + 0.16 * clamp(directive.stems.voice * 0.5 + directive.stems.perc * 0.5, 0, 1)
    : 0.48;

  const edges: ArchiveEdgeOverlay[] = [];
  for (const [i, j] of layout.mstEdges) {
    const dist = silhouetteDistance(descriptors[i], descriptors[j]);
    const label = String(Math.max(4, Math.round(dist * 100)));
    edges.push({
      fromKey: placements[i].key,
      toKey: placements[j].key,
      rgb: '224,228,234',
      alpha: mstAlpha,
      width: 1.55,
      label,
    });
  }
  for (const [i, j] of layout.crimsonEdges) {
    edges.push({
      fromKey: placements[i].key,
      toKey: placements[j].key,
      rgb: '172,78,74',
      alpha: crimsonAlpha,
      width: 0.95,
      dashed: true,
    });
  }

  return { placements, edges };
}

// ============================================================================
// Public Entry Point
// ============================================================================

export function buildInspoSceneFrame(
  mode: InspoSceneId,
  w: number,
  h: number,
  archive: PetroglyphArchive,
  directive: AdaptiveAudioDirective,
  playing: boolean,
  userScale = 1.0,
  activeCollection: ArchiveCollectionId = 'all'
): {
  placements: ArchivePlacement[];
  edges: ArchiveEdgeOverlay[];
  badges: ArchiveNodeBadge[];
} {
  const safeW = Math.max(1, Number.isFinite(w) ? w : 1440);
  const safeH = Math.max(1, Number.isFinite(h) ? h : 900);
  const safeScale = clamp(Number.isFinite(userScale) ? userScale : 1.0, 0.45, 2.2);
  const pools = getPools(archive, activeCollection);

  switch (mode) {
    case 'inspo_sanctuary_mural':
      return {
        placements: renderSanctuaryMural(
          safeW,
          safeH,
          archive,
          pools,
          directive,
          safeScale,
          activeCollection
        ),
        edges: [],
        badges: [],
      };
    case 'inspo_solar_river':
      return {
        placements: renderSolarRiver(
          safeW,
          safeH,
          archive,
          pools,
          directive,
          safeScale,
          activeCollection
        ),
        edges: [],
        badges: [],
      };
    case 'inspo_vortex_plume':
      return {
        placements: renderVortexPlume(
          safeW,
          safeH,
          archive,
          pools,
          directive,
          playing,
          safeScale,
          activeCollection
        ),
        edges: [],
        badges: [],
      };
    case 'inspo_lineage_spire': {
      const { placements, edges } = renderLineageSpire(
        safeW,
        safeH,
        archive,
        pools,
        directive,
        safeScale,
        activeCollection
      );
      return { placements, edges, badges: [] };
    }
    case 'inspo_phylogeny_cloud':
      return renderPhylogenyCloud(
        safeW,
        safeH,
        archive,
        pools,
        directive,
        playing,
        safeScale,
        activeCollection
      );
    case 'inspo_hollow_rosette':
      return {
        placements: renderHollowRosette(
          safeW,
          safeH,
          archive,
          pools,
          directive,
          safeScale,
          activeCollection
        ),
        edges: [],
        badges: [],
      };
    case 'inspo_geodesic_map': {
      const { placements, edges } = renderGeodesicMap(
        safeW,
        safeH,
        archive,
        pools,
        directive,
        playing,
        safeScale,
        activeCollection
      );
      return { placements, edges, badges: [] };
    }
  }
}
