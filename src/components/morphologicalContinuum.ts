import {
  getCollectionSliceIndex,
  type ArchiveCollectionId,
  type BuiltGlyph,
  type PetroglyphArchive,
  type V4CollectionId,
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
// Beat-Quantized Auto Morphological Bridge Tracker (Zero Timed Fades!)
// ============================================================================

export interface BeatBridgeSnapshot<T extends string = string> {
  fromView: T;
  toView: T | null;
  blend: number;
}

/**
 * Pure beat-stepped morphological bridge for `auto` choreography across ANY audio track.
 *
 * Unlike hated timed dissolves, this advances strictly on discrete musical beats/onsets
 * through real quantized morphological steps (`1/N .. (N-1)/N`) and freezes mid-morphology
 * if playback pauses or enters a silent break. Hard drops/impacts cut immediately (`blend = 0`).
 */
export class BeatMorphBridgeTracker<T extends string = string> {
  private currentView: T | null = null;
  private targetView: T | null = null;
  private step = 0;
  private totalSteps = 4;
  private lastPulseToken = -1;

  public reset(initialView: T | null = null): void {
    this.currentView = initialView;
    this.targetView = null;
    this.step = 0;
    this.lastPulseToken = -1;
  }

  public update(
    desiredView: T,
    pulseToken: number,
    playing: boolean,
    hardCut: boolean,
    bridgeSteps = 4
  ): BeatBridgeSnapshot<T> {
    if (this.currentView === null || !playing || hardCut) {
      this.currentView = desiredView;
      this.targetView = null;
      this.step = 0;
      this.lastPulseToken = pulseToken;
      return { fromView: desiredView, toView: null, blend: 0 };
    }

    // Desired view shifted smoothly during active music -> initiate quantized morphological bridge
    if (this.targetView === null && desiredView !== this.currentView) {
      this.targetView = desiredView;
      this.totalSteps = Math.max(2, Math.round(bridgeSteps));
      this.step = 1;
      this.lastPulseToken = pulseToken;
    } else if (this.targetView !== null && desiredView !== this.targetView) {
      if (desiredView === this.currentView) {
        this.targetView = null;
        this.step = 0;
      } else {
        // Re-anchor cleanly from whichever parent we are closer to
        this.currentView = this.step >= this.totalSteps * 0.5 ? this.targetView : this.currentView;
        this.targetView = desiredView;
        this.totalSteps = Math.max(2, Math.round(bridgeSteps));
        this.step = 1;
        this.lastPulseToken = pulseToken;
      }
    } else if (this.targetView !== null && pulseToken > this.lastPulseToken) {
      const deltaPulses = Math.min(2, pulseToken - this.lastPulseToken);
      this.lastPulseToken = pulseToken;
      this.step += deltaPulses;
      if (this.step >= this.totalSteps) {
        this.currentView = this.targetView;
        this.targetView = null;
        this.step = 0;
      }
    } else {
      this.lastPulseToken = Math.max(this.lastPulseToken, pulseToken);
    }

    if (this.targetView === null || this.step <= 0) {
      return { fromView: this.currentView, toView: null, blend: 0 };
    }

    return {
      fromView: this.currentView,
      toView: this.targetView,
      blend: clamp(this.step / this.totalSteps, 0, 1),
    };
  }
}

// ============================================================================
// Cached 147-D Silhouette Landmark Index & Deduplicated 8-Step Geodesic Chains
// ============================================================================

interface LandmarkEntry {
  index: number;
  glyph: BuiltGlyph;
  desc: Float32Array;
}

interface ArchiveLandmarkStore {
  byCollection: Map<string, LandmarkEntry[]>;
  chainMemo: Map<string, BuiltGlyph[]>;
  glyphDescCache: WeakMap<BuiltGlyph, Float32Array>;
}

const landmarkStores = new WeakMap<PetroglyphArchive, ArchiveLandmarkStore>();

function getStore(archive: PetroglyphArchive): ArchiveLandmarkStore {
  let store = landmarkStores.get(archive);
  if (!store) {
    store = {
      byCollection: new Map(),
      chainMemo: new Map(),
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
      const targetSamples = Math.min(320, slice.count);
      for (let s = 0; s < targetSamples; s++) {
        const local = Math.floor(((s + 0.5) * slice.count) / targetSamples);
        addCandidate(getCollectionSliceIndex(slice, local));
      }
    }
  }

  if (entries.length === 0) {
    const v4Families: V4CollectionId[] = [
      'ships',
      'symbols',
      'humans',
      'animals',
      'hands_feet',
      'entire_corpus_highlight',
      'new_global',
    ];
    let usedSlices = false;
    if (typeof archive.getCollectionSlice === 'function') {
      for (const fam of v4Families) {
        const slice = archive.getCollectionSlice(fam);
        if (!slice || slice.count <= 0) continue;
        usedSlices = true;
        const perFam = Math.min(60, slice.count);
        for (let s = 0; s < perFam; s++) {
          const local = Math.floor(((s + 0.5) * slice.count) / perFam);
          addCandidate(getCollectionSliceIndex(slice, local));
        }
      }
    }
    if (!usedSlices && archive.count > 0) {
      const totalSamples = Math.min(360, archive.count);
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
 * Builds and memoizes an `(MORPH_STEPS_PER_VIEW + 1)`-element geodesic chain of authentic
 * archive petroglyphs from `glyphA` (`step 0`) to `glyphB` (`step 8`), encouraging distinct,
 * monotonically advancing intermediate silhouettes across all 7 interior steps.
 */
export function morphologicalGeodesicChain(
  archive: PetroglyphArchive,
  glyphA: BuiltGlyph,
  glyphB: BuiltGlyph,
  activeCollection: ArchiveCollectionId = 'all'
): readonly BuiltGlyph[] {
  const steps = MORPH_STEPS_PER_VIEW;
  const idxA = glyphA.archiveIndex ?? -1;
  const idxB = glyphB.archiveIndex ?? -2;
  if (glyphA === glyphB || (idxA >= 0 && idxA === idxB)) {
    return Array.from({ length: steps + 1 }, () => glyphA);
  }

  const store = getStore(archive);
  const chainKey = idxA >= 0 && idxB >= 0 ? `${activeCollection}:${idxA}:${idxB}` : null;
  if (chainKey) {
    const hit = store.chainMemo.get(chainKey);
    if (hit) return hit;
  }

  const descA = getGlyphDesc(store, glyphA);
  const descB = getGlyphDesc(store, glyphB);
  const abDist = Math.max(0.01, silhouetteDistance(descA, descB));
  const baseLandmarks = getCollectionLandmarks(archive, activeCollection);

  // Augment landmarks with exact pack.json similarity neighbors of A and B (when browsing 'all')
  // so initial departure from A and final arrival at B step through verified visual cousins
  let landmarks = baseLandmarks;
  if (activeCollection === 'all' && typeof archive.getNeighbors === 'function' && idxA >= 0 && idxB >= 0) {
    const extras: LandmarkEntry[] = [];
    const present = new Set<number>();
    for (let i = 0; i < baseLandmarks.length; i++) present.add(baseLandmarks[i].index);
    const tryAddNbr = (idx: number) => {
      if (idx === idxA || idx === idxB || present.has(idx)) return;
      present.add(idx);
      const g = archive.getGlyph(idx);
      if (!g || g.contours.length === 0) return;
      const d = getGlyphDesc(store, g);
      if (!isWellFormedDescriptor(d)) return;
      extras.push({ index: idx, glyph: g, desc: d });
    };
    const nbrA = archive.getNeighbors(idxA);
    for (let k = 0; k < Math.min(6, nbrA.length); k++) tryAddNbr(nbrA[k].index);
    const nbrB = archive.getNeighbors(idxB);
    for (let k = 0; k < Math.min(6, nbrB.length); k++) tryAddNbr(nbrB[k].index);
    if (extras.length > 0) {
      landmarks = [...baseLandmarks, ...extras];
    }
  }

  const chain: BuiltGlyph[] = new Array(steps + 1);
  chain[0] = glyphA;
  chain[steps] = glyphB;

  const usedInterior = new Set<number>();
  if (idxA >= 0) usedInterior.add(idxA);
  if (idxB >= 0) usedInterior.add(idxB);

  const descChain: Float32Array[] = new Array(steps + 1);
  descChain[0] = descA;
  descChain[steps] = descB;

  // Precompute global distances (dA, dB) once per landmark for this (A, B) pair
  const nLand = landmarks.length;
  const candDA = new Float32Array(nLand);
  const candDB = new Float32Array(nLand);
  for (let i = 0; i < nLand; i++) {
    candDA[i] = silhouetteDistance(descA, landmarks[i].desc);
    candDB[i] = silhouetteDistance(landmarks[i].desc, descB);
  }

  const solveMidpoint = (lo: number, hi: number): void => {
    const mid = (lo + hi) >> 1;
    if (mid <= lo || mid >= hi) return;

    const t = mid / steps;
    const dL = descChain[lo];
    const dR = descChain[hi];
    const gL = chain[lo];
    const gR = chain[hi];

    let bestGlyph: BuiltGlyph = mid * 2 <= steps ? gL : gR;
    let bestDesc: Float32Array = mid * 2 <= steps ? dL : dR;
    let bestIndex = bestGlyph.archiveIndex ?? -1;
    let bestCost = nLand > 0 && abDist > 0.06 ? Infinity : 0;

    for (let i = 0; i < nLand; i++) {
      const cand = landmarks[i];
      if (usedInterior.has(cand.index)) continue;

      const dA = candDA[i];
      const dB = candDB[i];
      // At exact midpoint (t=0.5), enforce strict global lens interiority when available
      if (mid * 2 === steps && abDist > 0.08 && (dA >= abDist || dB >= abDist)) continue;

      const sumAB = Math.max(0.01, dA + dB);
      const progress = dA / sumAB;
      const progressErr = Math.abs(progress - t) * abDist * 2.1;
      const globalExcess = Math.max(0, sumAB - abDist) * 0.55;
      const localContinuity =
        (silhouetteDistance(dL, cand.desc) + silhouetteDistance(cand.desc, dR)) * 0.22;

      const cost = progressErr + globalExcess + localContinuity;
      if (cost < bestCost) {
        bestCost = cost;
        bestGlyph = cand.glyph;
        bestDesc = cand.desc;
        bestIndex = cand.index;
      }
    }

    chain[mid] = bestGlyph;
    descChain[mid] = bestDesc;
    if (bestIndex >= 0) usedInterior.add(bestIndex);

    solveMidpoint(lo, mid);
    solveMidpoint(mid, hi);
  };

  solveMidpoint(0, steps);

  if (chainKey) {
    if (store.chainMemo.size > 8000) store.chainMemo.clear();
    store.chainMemo.set(chainKey, chain);
  }
  return chain;
}

/**
 * Selects an authentic archive petroglyph whose 147-D silhouette descriptor sits morphologically
 * at fraction `blend` along the deduplicated geodesic chain between `glyphA` and `glyphB`.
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
  const qStep = clamp(Math.round(blend * MORPH_STEPS_PER_VIEW), 0, MORPH_STEPS_PER_VIEW);
  if (qStep <= 0) return glyphA;
  if (qStep >= MORPH_STEPS_PER_VIEW) return glyphB;
  const chain = morphologicalGeodesicChain(archive, glyphA, glyphB, activeCollection);
  return chain[qStep] ?? (blend < 0.5 ? glyphA : glyphB);
}

// ============================================================================
// Laminar Wasserstein + 2-Opt Uncrossed Transport & Granite Collision Solver
// ============================================================================

interface IndexedPlacement {
  p: ArchivePlacement;
  nx: number;
  ny: number;
  r: number;
  theta: number;
  tier: number;
  logAspect: number;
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

function indexPlacementsForTransport(
  archive: PetroglyphArchive,
  list: readonly ArchivePlacement[],
  w: number,
  h: number
): { nodes: IndexedPlacement[]; radialShare: number } {
  const store = getStore(archive);
  const cx = w * 0.5;
  const cy = h * 0.5;
  const safeW = Math.max(1, w);
  const safeH = Math.max(1, h);
  const live = list.filter((p) => p.size > 0.4 && Number.isFinite(p.x) && Number.isFinite(p.y));
  if (live.length === 0) return { nodes: [], radialShare: 0 };

  const bySize = [...live].sort((a, b) => b.size - a.size || a.key - b.key);
  const n = bySize.length;
  let freeRotCount = 0;

  const nodes: IndexedPlacement[] = bySize.map((p, rank) => {
    if (p.freeRot) freeRotCount++;
    const dx = p.x - cx;
    const dy = p.y - cy;
    const r = Math.hypot(dx, dy);
    const theta = Math.atan2(dy, dx);
    const rankFrac = rank / n;
    const tier = n <= 8 ? 0 : rankFrac < 0.15 ? 0 : rankFrac < 0.56 ? 1 : 2;
    const desc = getGlyphDesc(store, p.glyph);
    const logAspect = Number.isFinite(desc[144]) ? desc[144] : 0;
    return {
      p,
      nx: p.x / safeW,
      ny: p.y / safeH,
      r,
      theta,
      tier,
      logAspect,
    };
  });

  return {
    nodes,
    radialShare: freeRotCount / n,
  };
}

function transportPairCost(a: IndexedPlacement, b: IndexedPlacement): number {
  const dx = a.nx - b.nx;
  const dy = a.ny - b.ny;
  const distSq = dx * dx + dy * dy;
  const tierPenalty = Math.abs(a.tier - b.tier) * 0.28;
  // Archetype shape coherence: ships prefer ships (wide), shamans prefer shamans (tall), wheels prefer wheels (round)
  const aspectDiff = Math.abs(a.logAspect - b.logAspect) * 0.045;
  return distSq + tierPenalty + aspectDiff;
}

/**
 * Computes a laminar, non-crossing pairing `(mapIdxA[k], mapIdxB[k])` for `count` intermediate
 * motifs between `nodesA` and `nodesB`, then applies a deterministic 2-opt uncrossing pass
 * so trajectories glide cleanly without mid-screen pileups.
 */
function solveLaminarPairing(
  nodesA: readonly IndexedPlacement[],
  nodesB: readonly IndexedPlacement[],
  count: number
): { mapIdxA: Int32Array; mapIdxB: Int32Array } {
  const nA = nodesA.length;
  const nB = nodesB.length;
  const mapIdxA = new Int32Array(count);
  const mapIdxB = new Int32Array(count);

  // Sample `count` slots monotonically across A and B, then optimize B assignment via greedy quota + 2-opt uncrossing
  const bQuota = new Int32Array(nB);
  for (let k = 0; k < count; k++) {
    const q = count === 1 ? 0.5 : k / (count - 1);
    mapIdxA[k] = Math.min(nA - 1, Math.round(q * (nA - 1)));
    const ib = Math.min(nB - 1, Math.round(q * (nB - 1)));
    bQuota[ib]++;
  }

  // Greedy spatial + archetype matching respecting exact target multiplicities `bQuota`
  const remQuota = Int32Array.from(bQuota);
  for (let k = 0; k < count; k++) {
    const a = nodesA[mapIdxA[k]];
    let bestIb = -1;
    let bestCost = Infinity;
    for (let ib = 0; ib < nB; ib++) {
      if (remQuota[ib] <= 0) continue;
      const c = transportPairCost(a, nodesB[ib]);
      if (c < bestCost) {
        bestCost = c;
        bestIb = ib;
      }
    }
    if (bestIb < 0) bestIb = Math.min(nB - 1, Math.round((k / Math.max(1, count - 1)) * (nB - 1)));
    else remQuota[bestIb]--;
    mapIdxB[k] = bestIb;
  }

  // Deterministic 2-opt trajectory uncrossing pass (eliminates crossing vectors -> laminar stone flow!)
  const maxPasses = count <= 140 ? 3 : 2;
  const windowSpan = count <= 120 ? count : 48;
  for (let pass = 0; pass < maxPasses; pass++) {
    let swapped = false;
    for (let i = 0; i < count; i++) {
      const limit = Math.min(count, i + windowSpan);
      for (let j = i + 1; j < limit; j++) {
        const ia = mapIdxA[i];
        const ja = mapIdxA[j];
        const ib = mapIdxB[i];
        const jb = mapIdxB[j];
        if (ia === ja || ib === jb) continue;

        const before =
          transportPairCost(nodesA[ia], nodesB[ib]) + transportPairCost(nodesA[ja], nodesB[jb]);
        const after =
          transportPairCost(nodesA[ia], nodesB[jb]) + transportPairCost(nodesA[ja], nodesB[ib]);
        if (after + 1e-6 < before) {
          mapIdxB[i] = jb;
          mapIdxB[j] = ib;
          swapped = true;
        }
      }
    }
    if (!swapped) break;
  }

  return { mapIdxA, mapIdxB };
}

/**
 * Applies fast deterministic granite collision separation at intermediate blends `t in (0, 1)`.
 * Weighted by `sin(pi * t)` so `t = 0` and `t = 1` have exact zero displacement while interior
 * steps `1/8 .. 7/8` maintain crisp, non-overlapping Bronze Age rock-wall breathing room.
 */
function relaxIntermediateCarvings(
  placements: ArchivePlacement[],
  w: number,
  h: number,
  t: number
): void {
  const n = placements.length;
  if (n <= 1 || n > 420) return;
  const arch = Math.sin(Math.PI * clamp(t, 0, 1));
  if (arch <= 0.02) return;

  // Aspect-aware collision radii cached per item
  const rx = new Float32Array(n);
  const ry = new Float32Array(n);
  const weight = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = placements[i];
    // Full visual hull radius (~0.49 * size + 6px obsidian margin) prevents limb/foot overlap
    const baseR = p.size * 0.49 + 6;
    rx[i] = baseR;
    ry[i] = baseR;
    // Hero anchors stay planted; smaller satellite motifs yield smoothly around them
    weight[i] = 1 / Math.max(8, p.size * p.size);
  }

  const iterations = n <= 90 ? 10 : n <= 200 ? 5 : 2;
  const dxBuf = new Float32Array(n);
  const dyBuf = new Float32Array(n);

  for (let iter = 0; iter < iterations; iter++) {
    dxBuf.fill(0);
    dyBuf.fill(0);
    let hadOverlap = false;

    for (let i = 0; i < n; i++) {
      const pi = placements[i];
      const rxi = rx[i];
      const ryi = ry[i];
      for (let j = i + 1; j < n; j++) {
        const pj = placements[j];
        const minSepX = rxi + rx[j];
        const dx = pj.x - pi.x;
        if (Math.abs(dx) >= minSepX) continue;
        const minSepY = ryi + ry[j];
        const dy = pj.y - pi.y;
        if (Math.abs(dy) >= minSepY) continue;

        const minDist = (minSepX + minSepY) * 0.5;
        const dist = Math.hypot(dx, dy);
        if (dist >= minDist) continue;

        hadOverlap = true;
        // Deterministic golden-angle tie-breaker when centers coincide
        const fallbackAng = ((i * 7 + j * 13) % 24) * ((Math.PI * 2) / 24);
        const ux = dist > 0.05 ? dx / dist : Math.cos(fallbackAng);
        const uy = dist > 0.05 ? dy / dist : Math.sin(fallbackAng);

        const push = (minDist - dist) * 0.78 * arch;
        const wi = weight[i];
        const wj = weight[j];
        const wSum = wi + wj;
        const shareI = wi / wSum;
        const shareJ = wj / wSum;

        dxBuf[i] -= ux * push * shareI;
        dyBuf[i] -= uy * push * shareI;
        dxBuf[j] += ux * push * shareJ;
        dyBuf[j] += uy * push * shareJ;
      }
    }

    if (!hadOverlap) break;

    for (let i = 0; i < n; i++) {
      const p = placements[i];
      const pad = Math.min(24, p.size * 0.34);
      p.x = clamp(p.x + dxBuf[i], pad, Math.max(pad, w - pad));
      p.y = clamp(p.y + dyBuf[i], pad, Math.max(pad, h - pad));
    }
  }
}

/**
 * Synthesizes a full-bodied, holdable intermediate petroglyph composition morphologically at
 * coordinate `blend` in [0, 1] between `formsA` and `formsB`.
 *
 * Key invariants:
 * - NOT a cross-dissolve or shrink-to-zero transition: every motif maintains full geometric-mean size.
 * - Laminar Wasserstein + 2-opt uncrossed pairing eliminates mid-morph trajectory tangles.
 * - Intermediate cardinality `round(N_A^(1-t) * N_B^t)` buds/coalesces cleanly without ghost alpha.
 * - Deduplicated 8-step 147-D archive geodesic chains evolve carving silhouettes step-by-step.
 * - Boundary-exact granite collision relaxation keeps every intermediate step crisp and non-overlapping.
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

  const structA = indexPlacementsForTransport(archive, formsA, w, h);
  const structB = indexPlacementsForTransport(archive, formsB, w, h);
  const ordA = structA.nodes;
  const ordB = structB.nodes;
  const nA = ordA.length;
  const nB = ordB.length;
  if (nA === 0) return [...formsB];
  if (nB === 0) return [...formsA];

  const cx = w * 0.5;
  const cy = h * 0.5;
  const count = Math.max(1, Math.round(Math.pow(nA, 1 - t) * Math.pow(nB, t)));

  // Polar-vs-Cartesian geometric coupling: radial compositions curl/unfurl around (cx, cy)
  const polarWeight = clamp(
    0.18 + Math.min(structA.radialShare, structB.radialShare) * 0.34 + Math.max(structA.radialShare, structB.radialShare) * 0.14,
    0.18,
    0.62
  );

  const { mapIdxA, mapIdxB } = solveLaminarPairing(ordA, ordB, count);

  const parentCountsA = new Int32Array(nA);
  const parentCountsB = new Int32Array(nB);
  for (let k = 0; k < count; k++) {
    parentCountsA[mapIdxA[k]]++;
    parentCountsB[mapIdxB[k]]++;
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
    const activeSiblings =
      sibTotalA > 1
        ? 1 + (sibTotalA - 1) * (1 - t)
        : sibTotalB > 1
        ? 1 + (sibTotalB - 1) * t
        : 1;
    const size = rawSize / Math.pow(activeSiblings, 0.24);

    // Clean phyllotaxis fan-out when multiple siblings bud from one parent or coalesce into one target
    const archEnv = 4 * t * (1 - t);
    if (sibTotalA > 1 && sibOrdA > 0) {
      const ang = sibOrdA * goldenAngle + nodeA.theta;
      const spread =
        size * 0.96 * (1 - t) * Math.sqrt(sibOrdA / sibTotalA) * (0.45 + 0.55 * archEnv);
      x += Math.cos(ang) * spread;
      y += Math.sin(ang) * spread;
    } else if (sibTotalB > 1 && sibOrdB > 0) {
      const ang = sibOrdB * goldenAngle + nodeB.theta;
      const spread =
        size * 0.96 * t * Math.sqrt(sibOrdB / sibTotalB) * (0.45 + 0.55 * archEnv);
      x += Math.cos(ang) * spread;
      y += Math.sin(ang) * spread;
    }

    const angA = effectivePlacementAngle(a);
    const angB = effectivePlacementAngle(b);
    const rot = angA + shortestAngleDelta(angA, angB) * t;
    const freeRot = Boolean(a.freeRot || b.freeRot || Math.abs(rot) > 0.22);

    let glyph = a.glyph;
    let morphFromGlyph: BuiltGlyph | undefined;
    let morphProgress: number | undefined;
    if (a.glyph === b.glyph || t <= 0.02) {
      glyph = a.glyph;
    } else if (t >= 0.98) {
      glyph = b.glyph;
    } else {
      const chain = morphologicalGeodesicChain(archive, a.glyph, b.glyph, activeCollection);
      const fStep = clamp(t * MORPH_STEPS_PER_VIEW, 0, MORPH_STEPS_PER_VIEW);
      const lo = Math.min(MORPH_STEPS_PER_VIEW - 1, Math.floor(fStep));
      const hi = Math.min(MORPH_STEPS_PER_VIEW, lo + 1);
      const subT = clamp(fStep - lo, 0, 1);
      const gLo = chain[lo] ?? a.glyph;
      const gHi = chain[hi] ?? b.glyph;
      if (gLo !== gHi && subT > 0.02 && subT < 0.98) {
        glyph = gHi;
        morphFromGlyph = gLo;
        morphProgress = subT;
      } else {
        glyph = subT < 0.5 ? gLo : gHi;
      }
    }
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
      x: clamp(x, size * 0.28, Math.max(size * 0.28, w - size * 0.28)),
      y: clamp(y, size * 0.28, Math.max(size * 0.28, h - size * 0.28)),
      size,
      rot,
      flip,
      shade,
      freeRot,
      ...(morphFromGlyph !== undefined && morphProgress !== undefined
        ? { morphFromGlyph, morphProgress }
        : {}),
      ...(hollow ? { hollow: true, hollowWeight } : {}),
    };
  }

  // Granite electrostatic separation keeps every interior step crisp and overlap-free
  relaxIntermediateCarvings(out, w, h, t);

  return out;
}
