import type {
  ArchiveCollectionId,
  BuiltGlyph,
  PetroglyphArchive,
  V4CollectionId,
} from '../audio/petroglyphLib';
import { clamp } from '../audio/dspMath';
import { silhouetteDescriptor, silhouetteDistance } from './archiveMorphology';
import type { ArchivePlacement } from './archiveViewMorph';

/** Number of discrete gradual morphological steps between any two adjacent landmark views */
export const MORPH_STEPS_PER_VIEW = 8;

export interface ContinuumCursorState<T extends string = string> {
  fromView: T;
  toView: T;
  /** Morphological coordinate in [0, 1): 0 = pure fromView, 0.5 = exact midpoint morphology */
  blend: number;
  /** Nearest primary view for status/accessibility reporting */
  primaryView: T;
  /** Normalized cyclic cursor across [0, views.length) */
  cursor: number;
}

/**
 * Resolves a continuous or stepped cyclic cursor across an ordered list of views into
 * `(fromView, toView, blend)` with zero timed animation state.
 */
export function resolveContinuumCursor<T extends string>(
  views: readonly T[],
  rawCursor: number
): ContinuumCursorState<T> {
  const n = views.length;
  if (n === 0) {
    throw new Error('resolveContinuumCursor requires at least one view');
  }
  const wrapped = ((rawCursor % n) + n) % n;
  const idxA = Math.floor(wrapped) % n;
  const rawBlend = wrapped - Math.floor(wrapped);
  // Snap tiny floating-point residues cleanly to exact landmark views
  const blend = rawBlend < 1e-4 ? 0 : rawBlend > 1 - 1e-4 ? 0 : rawBlend;
  const effectiveIdxA = rawBlend > 1 - 1e-4 ? (idxA + 1) % n : idxA;
  const effectiveIdxB = (effectiveIdxA + 1) % n;
  const fromView = views[effectiveIdxA];
  const toView = blend === 0 ? fromView : views[effectiveIdxB];
  const primaryView = blend < 0.5 ? fromView : toView;
  return {
    fromView,
    toView,
    blend,
    primaryView,
    cursor: effectiveIdxA + blend,
  };
}

/**
 * Steps a continuum cursor by `deltaSteps` quantized increments (`1` = `1 / MORPH_STEPS_PER_VIEW`).
 */
export function stepContinuumCursor(
  currentCursor: number,
  deltaSteps: number,
  totalViews: number,
  stepsPerView = MORPH_STEPS_PER_VIEW
): number {
  if (totalViews <= 0) return 0;
  const totalQuantized = totalViews * stepsPerView;
  const currentQuantized = Math.round(currentCursor * stepsPerView);
  const nextQuantized =
    (((currentQuantized + deltaSteps) % totalQuantized) + totalQuantized) % totalQuantized;
  return nextQuantized / stepsPerView;
}

// ============================================================================
// Cached 147-D Silhouette Landmark Index for Real-Time Geodesic Glyph Bridging
// ============================================================================

interface LandmarkEntry {
  index: number;
  glyph: BuiltGlyph;
  desc: Float32Array;
}

interface ArchiveLandmarkStore {
  byCollection: Map<string, LandmarkEntry[]>;
  bridgeMemo: Map<string, BuiltGlyph>;
  glyphDescCache: WeakMap<BuiltGlyph, Float32Array>;
}

const landmarkStores = new WeakMap<PetroglyphArchive, ArchiveLandmarkStore>();

function getStore(archive: PetroglyphArchive): ArchiveLandmarkStore {
  let store = landmarkStores.get(archive);
  if (!store) {
    store = {
      byCollection: new Map(),
      bridgeMemo: new Map(),
      glyphDescCache: new WeakMap(),
    };
    landmarkStores.set(archive, store);
  }
  return store;
}

function getGlyphDesc(store: ArchiveLandmarkStore, glyph: BuiltGlyph): Float32Array {
  let d = store.glyphDescCache.get(glyph);
  if (!d) {
    d = silhouetteDescriptor(glyph.contours);
    store.glyphDescCache.set(glyph, d);
  }
  return d;
}

function isWellFormedDescriptor(d: Float32Array): boolean {
  let mass = 0;
  for (let i = 0; i < 144; i++) mass += d[i];
  return mass >= 1.2 && Number.isFinite(d[144]);
}

function getCollectionLandmarks(
  archive: PetroglyphArchive,
  collection: ArchiveCollectionId
): LandmarkEntry[] {
  const store = getStore(archive);
  const cached = store.byCollection.get(collection);
  if (cached) return cached;

  const entries: LandmarkEntry[] = [];
  const seen = new Set<number>();

  const addCandidate = (idx: number) => {
    if (idx < 0 || idx >= archive.count || seen.has(idx)) return;
    seen.add(idx);
    const glyph = archive.getGlyph(idx);
    if (!glyph || glyph.contours.length === 0) return;
    const desc = getGlyphDesc(store, glyph);
    if (!isWellFormedDescriptor(desc)) return;
    entries.push({ index: idx, glyph, desc });
  };

  if (collection !== 'all' && typeof archive.getCollectionSlice === 'function') {
    const slice = archive.getCollectionSlice(collection as V4CollectionId);
    if (slice && slice.count > 0) {
      const targetSamples = Math.min(260, slice.count);
      for (let s = 0; s < targetSamples; s++) {
        const idx = slice.start + Math.floor(((s + 0.5) * slice.count) / targetSamples);
        addCandidate(idx);
      }
    }
  }

  if (entries.length === 0) {
    const v4Families: V4CollectionId[] = [
      'ships',
      'symbols',
      'humans',
      'animals',
      'entire_corpus_highlight',
      'new_global',
    ];
    let usedSlices = false;
    if (typeof archive.getCollectionSlice === 'function') {
      for (const fam of v4Families) {
        const slice = archive.getCollectionSlice(fam);
        if (!slice || slice.count <= 0) continue;
        usedSlices = true;
        const perFam = Math.min(56, slice.count);
        for (let s = 0; s < perFam; s++) {
          const idx = slice.start + Math.floor(((s + 0.5) * slice.count) / perFam);
          addCandidate(idx);
        }
      }
    }
    if (!usedSlices && archive.count > 0) {
      const totalSamples = Math.min(280, archive.count);
      for (let s = 0; s < totalSamples; s++) {
        const idx = Math.floor(((s + 0.5) * archive.count) / totalSamples);
        addCandidate(idx);
      }
    }
  }

  store.byCollection.set(collection, entries);
  return entries;
}

/**
 * Selects an authentic archive petroglyph whose 147-D silhouette descriptor sits morphologically
 * at fraction `blend` between `glyphA` and `glyphB` (memoized O(1) at 60fps, zero synthetic outlines).
 */
export function morphologicalBridgeGlyph(
  archive: PetroglyphArchive,
  glyphA: BuiltGlyph,
  glyphB: BuiltGlyph,
  blend: number,
  activeCollection: ArchiveCollectionId = 'all'
): BuiltGlyph {
  if (glyphA === glyphB || blend <= 0.04) return glyphA;
  if (blend >= 0.96) return glyphB;
  const idxA = glyphA.archiveIndex ?? -1;
  const idxB = glyphB.archiveIndex ?? -2;
  if (idxA >= 0 && idxA === idxB) return glyphA;

  const qStep = clamp(Math.round(blend * MORPH_STEPS_PER_VIEW), 0, MORPH_STEPS_PER_VIEW);
  if (qStep <= 0) return glyphA;
  if (qStep >= MORPH_STEPS_PER_VIEW) return glyphB;

  const store = getStore(archive);
  const memoKey =
    idxA >= 0 && idxB >= 0 ? `${activeCollection}:${idxA}:${idxB}:${qStep}` : null;
  if (memoKey) {
    const hit = store.bridgeMemo.get(memoKey);
    if (hit) return hit;
  }

  const t = qStep / MORPH_STEPS_PER_VIEW;
  const descA = getGlyphDesc(store, glyphA);
  const descB = getGlyphDesc(store, glyphB);
  const target = new Float32Array(descA.length);
  for (let i = 0; i < descA.length; i++) {
    target[i] = descA[i] * (1 - t) + descB[i] * t;
  }

  const landmarks = getCollectionLandmarks(archive, activeCollection);
  let bestGlyph: BuiltGlyph = t < 0.5 ? glyphA : glyphB;
  let bestCost =
    silhouetteDistance(t < 0.5 ? descA : descB, target) + 0.035; // Slight bias toward genuinely intermediate forms

  for (let i = 0; i < landmarks.length; i++) {
    const cand = landmarks[i];
    const d = silhouetteDistance(cand.desc, target);
    // Encourage monotonic progression away from endpoints at interior steps (0.25..0.75)
    const endpointPenalty =
      qStep >= 2 && qStep <= MORPH_STEPS_PER_VIEW - 2 && (cand.index === idxA || cand.index === idxB)
        ? 0.045
        : 0;
    const cost = d + endpointPenalty;
    if (cost < bestCost) {
      bestCost = cost;
      bestGlyph = cand.glyph;
    }
  }

  if (memoKey) {
    if (store.bridgeMemo.size > 12000) store.bridgeMemo.clear();
    store.bridgeMemo.set(memoKey, bestGlyph);
  }
  return bestGlyph;
}

// ============================================================================
// Structural Topology Ordering & Full-Bodied Intermediate View Synthesis
// ============================================================================

interface IndexedPlacement {
  p: ArchivePlacement;
  r: number;
  theta: number;
  rBand: number;
  tier: number;
}

function shortestAngleDelta(fromRad: number, toRad: number): number {
  const twoPi = Math.PI * 2;
  return ((((toRad - fromRad + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI;
}

function effectivePlacementAngle(p: ArchivePlacement): number {
  if (p.freeRot) return p.rot;
  const twoPi = Math.PI * 2;
  const wrapped = ((((p.rot + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI;
  return clamp(wrapped, -0.22, 0.22);
}

function orderPlacementsStructurally(
  list: readonly ArchivePlacement[],
  w: number,
  h: number
): { ordered: IndexedPlacement[]; radialShare: number } {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const normR = Math.max(1, Math.hypot(w, h) * 0.5);
  const live = list.filter((p) => p.size > 0.4 && Number.isFinite(p.x) && Number.isFinite(p.y));
  if (live.length === 0) return { ordered: [], radialShare: 0 };

  // Rank by size descending first so hero anchors (shamans, central wheels, inner ship triads)
  // pair with hero anchors, primary ring/row motifs pair with primary motifs, and micro-marks pair with micro-marks.
  const bySize = [...live].sort((a, b) => b.size - a.size || a.key - b.key);
  const n = bySize.length;
  let freeRotCount = 0;

  const indexed: IndexedPlacement[] = bySize.map((p, rank) => {
    if (p.freeRot) freeRotCount++;
    const dx = p.x - cx;
    const dy = p.y - cy;
    const r = Math.hypot(dx, dy);
    const theta = Math.atan2(dy, dx);
    const rankFrac = rank / n;
    const tier = n <= 8 ? 0 : rankFrac < 0.14 ? 0 : rankFrac < 0.55 ? 1 : 2;
    const rBand = Math.min(4, Math.floor((r / normR) * 4.5));
    return { p, r, theta, rBand, tier };
  });

  indexed.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    if (a.rBand !== b.rBand) return a.rBand - b.rBand;
    return a.theta - b.theta || a.p.key - b.p.key;
  });

  return {
    ordered: indexed,
    radialShare: freeRotCount / n,
  };
}

/**
 * Synthesizes a full-bodied, holdable intermediate petroglyph composition morphologically at
 * coordinate `blend` in [0, 1] between `formsA` and `formsB`.
 *
 * Key invariants:
 * - NOT a cross-dissolve or shrink-to-zero transition: every motif maintains full geometric-mean size.
 * - Intermediate cardinality `round(N_A^(1-t) * N_B^t)` buds/coalesces cleanly without ghost alpha.
 * - Hybrid Polar + Cartesian spatial transport unfurls rings into rows/grids and curls rows into medallions.
 * - Individual silhouettes step through real intermediate 147-D archive carvings via `morphologicalBridgeGlyph`.
 * - Live per-stem audio `shade` and `flip` reactivity from both parent structures remain 100% active.
 */
export function synthesizeMorphologicalView(
  archive: PetroglyphArchive,
  formsA: readonly ArchivePlacement[],
  formsB: readonly ArchivePlacement[],
  blend: number,
  w: number,
  h: number,
  activeCollection: ArchiveCollectionId = 'all'
): ArchivePlacement[] {
  const t = clamp(blend, 0, 1);
  if (t <= 0.001) return [...formsA];
  if (t >= 0.999) return [...formsB];
  if (formsA.length === 0) return [...formsB];
  if (formsB.length === 0) return [...formsA];

  const structA = orderPlacementsStructurally(formsA, w, h);
  const structB = orderPlacementsStructurally(formsB, w, h);
  const ordA = structA.ordered;
  const ordB = structB.ordered;
  const nA = ordA.length;
  const nB = ordB.length;
  if (nA === 0) return [...formsB];
  if (nB === 0) return [...formsA];

  const cx = w * 0.5;
  const cy = h * 0.5;
  const count = Math.max(1, Math.round(Math.pow(nA, 1 - t) * Math.pow(nB, t)));

  // Polar-vs-Cartesian geometric coupling: radial compositions curl/unfurl around (cx, cy)
  const polarWeight = clamp(
    0.24 + Math.max(structA.radialShare, structB.radialShare) * 0.46,
    0.24,
    0.7
  );

  // Track how many times each parent index is shared so budding/coalescing siblings fan out cleanly
  const parentCountsA = new Int32Array(nA);
  const parentCountsB = new Int32Array(nB);
  const mapIdxA = new Int32Array(count);
  const mapIdxB = new Int32Array(count);
  for (let k = 0; k < count; k++) {
    const q = count === 1 ? 0.5 : k / (count - 1);
    const ia = Math.min(nA - 1, Math.round(q * (nA - 1)));
    const ib = Math.min(nB - 1, Math.round(q * (nB - 1)));
    mapIdxA[k] = ia;
    mapIdxB[k] = ib;
    parentCountsA[ia]++;
    parentCountsB[ib]++;
  }

  const seenOrderA = new Int32Array(nA);
  const seenOrderB = new Int32Array(nB);
  const goldenAngle = 2.399963229728653;

  const out: ArchivePlacement[] = new Array(count);
  for (let k = 0; k < count; k++) {
    const ia = mapIdxA[k];
    const ib = mapIdxB[k];
    const nodeA = ordA[ia];
    const nodeB = ordB[ib];
    const a = nodeA.p;
    const b = nodeB.p;

    const sibOrdA = seenOrderA[ia]++;
    const sibTotalA = parentCountsA[ia];
    const sibOrdB = seenOrderB[ib]++;
    const sibTotalB = parentCountsB[ib];

    // Polar transport around stage center
    const rInterp = nodeA.r * (1 - t) + nodeB.r * t;
    const thInterp = nodeA.theta + shortestAngleDelta(nodeA.theta, nodeB.theta) * t;
    const xPol = cx + Math.cos(thInterp) * rInterp;
    const yPol = cy + Math.sin(thInterp) * rInterp;

    // Linear Cartesian transport
    const xLin = a.x * (1 - t) + b.x * t;
    const yLin = a.y * (1 - t) + b.y * t;

    let x = xLin * (1 - polarWeight) + xPol * polarWeight;
    let y = yLin * (1 - polarWeight) + yPol * polarWeight;

    // Area-balanced geometric-mean carving size (never collapses toward 0!)
    const rawSize =
      Math.pow(Math.max(1.5, a.size), 1 - t) * Math.pow(Math.max(1.5, b.size), t);
    // Gently scale budding siblings by multiplicity so splitting 1 large motif into M motifs preserves visual density
    const activeSiblings = sibTotalA > 1 ? 1 + (sibTotalA - 1) * (1 - t) : sibTotalB > 1 ? 1 + (sibTotalB - 1) * t : 1;
    const size = rawSize / Math.pow(activeSiblings, 0.22);

    // Clean phyllotaxis separation when multiple siblings bud from one parent or coalesce into one target
    const archEnv = 4 * t * (1 - t);
    if (sibTotalA > 1 && sibOrdA > 0) {
      const ang = sibOrdA * goldenAngle + nodeA.theta;
      const spread = size * 0.84 * (1 - t) * Math.sqrt(sibOrdA / sibTotalA) * (0.45 + 0.55 * archEnv);
      x += Math.cos(ang) * spread;
      y += Math.sin(ang) * spread;
    } else if (sibTotalB > 1 && sibOrdB > 0) {
      const ang = sibOrdB * goldenAngle + nodeB.theta;
      const spread = size * 0.84 * t * Math.sqrt(sibOrdB / sibTotalB) * (0.45 + 0.55 * archEnv);
      x += Math.cos(ang) * spread;
      y += Math.sin(ang) * spread;
    }

    const angA = effectivePlacementAngle(a);
    const angB = effectivePlacementAngle(b);
    const rot = angA + shortestAngleDelta(angA, angB) * t;
    const freeRot = Boolean(a.freeRot || b.freeRot || Math.abs(rot) > 0.22);

    const glyph = morphologicalBridgeGlyph(archive, a.glyph, b.glyph, t, activeCollection);
    const shade = Math.round(clamp((a.shade ?? 255) * (1 - t) + (b.shade ?? 255) * t, 48, 255));
    const flip = t < 0.5 ? a.flip : b.flip;
    const hollow = t < 0.5 ? a.hollow : b.hollow;
    const hollowWeight =
      a.hollow || b.hollow
        ? (a.hollowWeight ?? 1) * (1 - t) + (b.hollowWeight ?? 1) * t
        : undefined;

    out[k] = {
      key: k,
      glyph,
      x: clamp(x, size * 0.25, w - size * 0.25),
      y: clamp(y, size * 0.25, h - size * 0.25),
      size,
      rot,
      flip,
      shade,
      freeRot,
      ...(hollow ? { hollow: true, hollowWeight } : {}),
    };
  }

  return out;
}
