export type PackCategoryId = 'ships' | 'figures' | 'animals' | 'signs' | 'hands-feet';

export interface RawPackShape {
  id: string;
  viewBox: string;
  d: string;
  category: PackCategoryId;
  motif_class: string;
  country: string;
  label: string;
}

export interface RawPackPayload {
  format: string;
  description?: string;
  categories?: Record<PackCategoryId, string>;
  fillRule?: string;
  shapes: RawPackShape[];
  walks: Record<PackCategoryId, string[]>;
  neighbors?: Record<string, string[]>;
  neighbor_scores?: Record<string, number[]>;
}

export interface PackShapeMeta {
  id: string;
  category: PackCategoryId;
  motifClass: string;
  country: string;
  label: string;
  aspect: number;
  subpaths: number;
  vertexCount: number;
}

export interface SimilarityNeighbor {
  index: number;
  score: number;
}

export interface RawPetroglyphPayload {
  n: number;
  off: number[];
  b64: string;
}

export type V4CollectionId =
  | 'new_global'
  | 'entire_corpus_highlight'
  | 'animals'
  | 'ships'
  | 'humans'
  | 'symbols'
  | 'hands_feet'
  | 'cross_corpus_matches'
  | 'world';

export type ArchiveCollectionId = 'all' | V4CollectionId;

export interface RawV4CollectionSlice {
  start: number;
  count: number;
  pairs?: number;
}

export interface RawV4CollectionsPayload extends RawPetroglyphPayload {
  version: string;
  collections: Partial<Record<V4CollectionId, RawV4CollectionSlice>>;
}

export interface CollectionSlice {
  id: V4CollectionId;
  label: string;
  start: number;
  count: number;
  pairs?: number;
  /** Optional explicit ordered index table for curated cross-cutting collections */
  indices?: Uint32Array;
}

export function getCollectionSliceIndex(slice: CollectionSlice, local: number): number {
  const safeLocal = ((Math.floor(local) % slice.count) + slice.count) % slice.count;
  return slice.indices ? slice.indices[safeLocal] : slice.start + safeLocal;
}

export const V4_COLLECTION_IDS: readonly V4CollectionId[] = [
  'new_global',
  'entire_corpus_highlight',
  'animals',
  'ships',
  'humans',
  'symbols',
  'hands_feet',
  'cross_corpus_matches',
  'world',
];

export const V4_COLLECTION_LABELS: Record<V4CollectionId, string> = {
  new_global: 'Global Non-Nordic',
  entire_corpus_highlight: 'Corpus Highlights',
  animals: 'Four-Legged Animals',
  ships: 'Ships & Boats',
  humans: 'Human Figures',
  symbols: 'Wheels, Spirals & Signs',
  hands_feet: 'Hands & Feet',
  cross_corpus_matches: 'Cross-Country Twins',
  world: 'World Atlas',
};

export const ARCHIVE_COLLECTIONS: readonly { id: ArchiveCollectionId; label: string }[] = [
  { id: 'all', label: 'All Collections' },
  { id: 'new_global', label: 'Global Non-Nordic' },
  { id: 'entire_corpus_highlight', label: 'Corpus Highlights' },
  { id: 'animals', label: 'Four-Legged Animals' },
  { id: 'ships', label: 'Ships & Boats' },
  { id: 'humans', label: 'Human Figures' },
  { id: 'symbols', label: 'Wheels, Spirals & Signs' },
  { id: 'hands_feet', label: 'Hands & Feet' },
  { id: 'cross_corpus_matches', label: 'Cross-Country Twins' },
  { id: 'world', label: 'World Atlas' },
];

export interface DecodedContours {
  contours: number[][];
  segments: number[][];
}

export interface BuiltGlyph {
  archiveIndex?: number;
  path: Path2D;
  contours: number[][];
  segments: number[][];
  meta?: PackShapeMeta;
}

export type NnWalkFamily =
  | 'humans'
  | 'animals'
  | 'boats'
  | 'symbols'
  | 'hands_feet'
  | 'hybrids'
  | 'new_global'
  | 'highlight';

export const NN_WALK_FAMILIES: readonly NnWalkFamily[] = [
  'humans',
  'animals',
  'boats',
  'symbols',
  'hands_feet',
  'new_global',
  'highlight',
  'hybrids',
];

/** Curated morphological neighborhood start fractions in the base 9,998-frame archive (fallback when v4 is absent) */
export const NN_WALK_FAMILY_FRACS: Record<NnWalkFamily, number> = {
  humans: 0.752,
  animals: 0.312,
  boats: 0.105,
  symbols: 0.462,
  hands_feet: 0.94,
  hybrids: 0.662,
  new_global: 0.54,
  highlight: 0.22,
};

const FAMILY_TO_V4_COLLECTION: Record<NnWalkFamily, V4CollectionId> = {
  humans: 'humans',
  animals: 'animals',
  boats: 'ships',
  symbols: 'symbols',
  hands_feet: 'hands_feet',
  new_global: 'new_global',
  highlight: 'entire_corpus_highlight',
  hybrids: 'cross_corpus_matches',
};

const V4_COLLECTION_TO_FALLBACK_FAMILY: Record<V4CollectionId, NnWalkFamily> = {
  new_global: 'new_global',
  entire_corpus_highlight: 'highlight',
  animals: 'animals',
  ships: 'boats',
  humans: 'humans',
  symbols: 'symbols',
  hands_feet: 'hands_feet',
  cross_corpus_matches: 'hybrids',
  world: 'new_global',
};

export interface PetroglyphArchive {
  format?: string;
  count: number;
  baseCount: number;
  v4Count: number;
  hasV4Collections: boolean;
  collections: Partial<Record<V4CollectionId, CollectionSlice>>;
  offsets: number[];
  bytes: Uint8Array;
  /** Normalized morphological complexity percentile (0..1) for each carving */
  complexity: Float32Array;
  /** Carving indices sorted ascending from simplest to most intricate */
  sortedByComplexity: Uint32Array;
  /** Curated standing vertical figures / anthropomorphs (height/width >= 1.14, rich silhouettes) */
  tallFigures: Uint32Array;
  /** Curated balanced/branching radial motifs (0.72 <= h/w <= 1.55, intricate) */
  radialMotifs: Uint32Array;
  /** Curated diverse figurative carvings (figures, vessels, animals, wheels) */
  allRich: Uint32Array;
  getGlyph: (index: number) => BuiltGlyph;
  /** Strictly sequential nearest-neighbor walk lookup (wraps cleanly with zero skipping) */
  getWalkGlyph: (walkPos: number) => BuiltGlyph;
  /** Returns the starting index for a morphological family neighborhood (uses pack/v4 slice when available) */
  getFamilyStart: (family: NnWalkFamily) => number;
  /** Strictly sequential walk inside a family's verified NN-Walk sequence */
  getFamilyWalkGlyph: (family: NnWalkFamily, walkPos: number) => BuiltGlyph;
  /** Returns metadata slice for a specific collection */
  getCollectionSlice: (id: V4CollectionId) => CollectionSlice | null;
  /** Strictly sequential walk inside a specific collection (or full archive for 'all') */
  getCollectionGlyph: (id: ArchiveCollectionId, step: number) => BuiltGlyph;
  /** Maps any integer index into the active collection's index range */
  resolveInCollection: (index: number, collection: ArchiveCollectionId) => number;
  /** Returns the matched [left, right] twin carvings for a Cross-Corpus Match pair */
  getCrossCorpusPair: (pairIndex: number) => [BuiltGlyph, BuiltGlyph];
  /** Precomputed cosine-similarity top-10 neighbors from pack.json when available */
  getNeighbors?: (index: number) => readonly SimilarityNeighbor[];
  /** Curated archaeological metadata (motif_class, country, category, label) when available */
  getShapeMeta?: (index: number) => PackShapeMeta | null;
  stepIndex: (current: number, delta: number, targetComplexity?: number) => number;
}

const TAU = Math.PI * 2;

export function decodeBase64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(b64, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const raw = atob(b64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

/**
 * Extracts normalized [0..100] contours and flickering stroke segments for carving i
 * from the packed binary petroglyph buffer (255,255 marks contour boundaries).
 */
export function extractGlyphContours(
  bytes: Uint8Array,
  offsets: number[],
  index: number
): DecodedContours {
  const n = offsets.length - 1;
  const safeIdx = ((index % n) + n) % n;
  const start = offsets[safeIdx];
  const end = offsets[safeIdx + 1];

  const contours: number[][] = [];
  let pts: number[] = [];

  for (let k = start; k < end; k += 2) {
    const x = bytes[k];
    const y = bytes[k + 1];
    if (x === 255 && y === 255) {
      if (pts.length >= 6) contours.push(pts);
      pts = [];
    } else {
      pts.push(x * 0.4, y * 0.4);
    }
  }
  if (pts.length >= 6) contours.push(pts);

  const segments: number[][] = [];
  for (const p of contours) {
    const numPts = p.length / 2;
    for (let a = 0; a < numPts; a += 5) {
      const seg: number[] = [];
      for (let k = a; k <= a + 6 && k <= numPts; k++) {
        const m = k % numPts;
        seg.push(p[2 * m], p[2 * m + 1]);
      }
      if (seg.length >= 4) segments.push(seg);
    }
  }

  return { contours, segments };
}

/**
 * Computes morphological complexity percentiles (0..1) across all carvings
 * using contour turning number and isoperimetric compactness (matching glyf formChar).
 */
export function computeComplexityRankings(
  bytes: Uint8Array,
  offsets: number[],
  count: number
): Float32Array {
  const rawScores = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    let area = 0;
    let perimeter = 0;
    let turns = 0;
    let contourCount = 0;
    let p: number[] = [];

    const flush = () => {
      const n = p.length / 2;
      if (n >= 3) {
        contourCount++;
        let a = 0;
        for (let k = 0; k < n; k++) {
          const j = (k + 1) % n;
          a += p[2 * k] * p[2 * j + 1] - p[2 * j] * p[2 * k + 1];
          perimeter += Math.hypot(p[2 * j] - p[2 * k], p[2 * j + 1] - p[2 * k + 1]);
        }
        area += Math.abs(a * 0.5);

        const st = n >= 12 ? 2 : 1;
        const m = Math.ceil(n / st);
        let prevAng = 0;
        let tSum = 0;
        for (let k = 0; k <= m; k++) {
          const u = (k % m) * st;
          const v = ((k + 1) % m) * st;
          const ang = Math.atan2(p[2 * v + 1] - p[2 * u + 1], p[2 * v] - p[2 * u]);
          if (k > 0) {
            let diff = ang - prevAng;
            diff -= TAU * Math.round(diff / TAU);
            tSum += Math.abs(diff);
          }
          prevAng = ang;
        }
        turns += tSum / TAU;
      }
      p = [];
    };

    const start = offsets[i];
    const end = offsets[i + 1];
    for (let k = start; k < end; k += 2) {
      if (bytes[k] === 255 && bytes[k + 1] === 255) flush();
      else p.push(bytes[k], bytes[k + 1]);
    }
    flush();

    rawScores[i] =
      Math.log(Math.max(1e-3, turns / Math.max(1, contourCount))) -
      Math.log((4 * Math.PI * area) / Math.max(1e-9, perimeter * perimeter) + 1e-3);
  }

  const order = new Uint32Array(count);
  for (let i = 0; i < count; i++) order[i] = i;
  order.sort((a, b) => rawScores[a] - rawScores[b]);

  const percentiles = new Float32Array(count);
  const denom = Math.max(1, count - 1);
  for (let r = 0; r < count; r++) {
    percentiles[order[r]] = r / denom;
  }
  return percentiles;
}

/**
 * Computes normalized height/width aspect ratio and fill fullness for each carving
 * so compositions can select authentic standing anthropomorphs vs. compact emblems.
 */
function computeMorphologyPools(
  bytes: Uint8Array,
  offsets: number[],
  count: number,
  complexity: Float32Array
): { tallFigures: Uint32Array; radialMotifs: Uint32Array; allRich: Uint32Array } {
  const tallList: number[] = [];
  const radialList: number[] = [];
  const richList: number[] = [];

  for (let i = 0; i < count; i++) {
    let minX = 255;
    let maxX = 0;
    let minY = 255;
    let maxY = 0;
    let pts = 0;

    const start = offsets[i];
    const end = offsets[i + 1];
    for (let k = start; k < end; k += 2) {
      const x = bytes[k];
      const y = bytes[k + 1];
      if (x === 255 && y === 255) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      pts++;
    }

    if (pts < 12) continue;
    const bw = Math.max(1, maxX - minX);
    const bh = Math.max(1, maxY - minY);
    const aspect = bh / bw; // > 1 = taller than wide (standing figures!)
    const c = complexity[i];

    if (c >= 0.24 && c <= 0.90) {
      richList.push(i);
    }
    if (aspect >= 1.18 && bh >= 110 && c >= 0.34 && c <= 0.86) {
      tallList.push(i);
    }
    if (aspect >= 0.72 && aspect <= 1.55 && bw >= 90 && bh >= 90 && c >= 0.50 && c <= 0.88) {
      radialList.push(i);
    }
  }

  return {
    tallFigures: new Uint32Array(tallList.length > 0 ? tallList : richList),
    radialMotifs: new Uint32Array(radialList.length > 0 ? radialList : richList),
    allRich: new Uint32Array(richList.length > 0 ? richList : [0]),
  };
}

export function createPetroglyphArchive(
  payload: RawPetroglyphPayload,
  v4Payload?: RawV4CollectionsPayload | null
): PetroglyphArchive {
  const baseBytes = decodeBase64ToBytes(payload.b64);
  const baseCount = payload.n;

  let bytes: Uint8Array;
  let offsets: number[];
  let count: number;
  let v4Count = 0;
  let hasV4Collections = false;
  const collections: Partial<Record<V4CollectionId, CollectionSlice>> = {};

  if (v4Payload && v4Payload.n > 0 && v4Payload.off.length === v4Payload.n + 1) {
    const v4Bytes = decodeBase64ToBytes(v4Payload.b64);
    const baseByteLen = payload.off[baseCount];
    bytes = new Uint8Array(baseByteLen + v4Bytes.length);
    bytes.set(baseBytes.subarray(0, baseByteLen), 0);
    bytes.set(v4Bytes, baseByteLen);

    offsets = new Array<number>(baseCount + v4Payload.n + 1);
    for (let i = 0; i <= baseCount; i++) {
      offsets[i] = payload.off[i];
    }
    for (let i = 1; i <= v4Payload.n; i++) {
      offsets[baseCount + i] = baseByteLen + v4Payload.off[i];
    }

    v4Count = v4Payload.n;
    count = baseCount + v4Count;
    hasV4Collections = true;

    for (const id of V4_COLLECTION_IDS) {
      const rawSlice = v4Payload.collections?.[id];
      if (rawSlice && rawSlice.count > 0) {
        collections[id] = {
          id,
          label: V4_COLLECTION_LABELS[id],
          start: baseCount + rawSlice.start,
          count: rawSlice.count,
          pairs: rawSlice.pairs,
        };
      }
    }
  } else {
    bytes = baseBytes;
    offsets = payload.off;
    count = baseCount;
  }

  const complexity = computeComplexityRankings(bytes, offsets, count);
  const sortedByComplexity = new Uint32Array(count);
  for (let i = 0; i < count; i++) sortedByComplexity[i] = i;
  sortedByComplexity.sort((a, b) => complexity[a] - complexity[b]);
  const { tallFigures, radialMotifs, allRich } = computeMorphologyPools(
    bytes,
    offsets,
    count,
    complexity
  );
  const cache = new Map<number, BuiltGlyph>();

  const getGlyph = (index: number): BuiltGlyph => {
    const safeIdx = ((index % count) + count) % count;
    const hit = cache.get(safeIdx);
    if (hit) return hit;

    const { contours, segments } = extractGlyphContours(bytes, offsets, safeIdx);
    const path = new Path2D();
    for (const p of contours) {
      const n = p.length / 2;
      path.moveTo((p[2 * n - 2] + p[0]) * 0.5, (p[2 * n - 1] + p[1]) * 0.5);
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n;
        path.quadraticCurveTo(
          p[2 * k],
          p[2 * k + 1],
          (p[2 * k] + p[2 * j]) * 0.5,
          (p[2 * k + 1] + p[2 * j + 1]) * 0.5
        );
      }
      path.closePath();
    }

    const built: BuiltGlyph = { archiveIndex: safeIdx, path, contours, segments };
    cache.set(safeIdx, built);
    if (cache.size > 1024) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    return built;
  };

  const getWalkGlyph = (walkPos: number): BuiltGlyph => {
    if (count <= 0) return getGlyph(0);
    const floored = Math.floor(walkPos);
    const safeIdx = ((floored % count) + count) % count;
    return getGlyph(safeIdx);
  };

  const getCollectionSlice = (id: V4CollectionId): CollectionSlice | null => {
    return collections[id] ?? null;
  };

  const getFamilyStart = (family: NnWalkFamily): number => {
    if (count <= 0) return 0;
    const v4Id = FAMILY_TO_V4_COLLECTION[family];
    const slice = v4Id ? collections[v4Id] : undefined;
    if (slice) return slice.start;
    const frac = NN_WALK_FAMILY_FRACS[family] ?? 0;
    return Math.min(count - 1, Math.max(0, Math.floor(frac * count)));
  };

  const getCollectionGlyph = (id: ArchiveCollectionId, step: number): BuiltGlyph => {
    if (count <= 0) return getGlyph(0);
    const floored = Math.floor(step);
    if (id === 'all') {
      return getGlyph(((floored % count) + count) % count);
    }
    const slice = collections[id];
    if (slice && slice.count > 0) {
      const local = ((floored % slice.count) + slice.count) % slice.count;
      return getGlyph(slice.start + local);
    }
    const fallbackFamily = V4_COLLECTION_TO_FALLBACK_FAMILY[id];
    return getWalkGlyph(getFamilyStart(fallbackFamily) + floored);
  };

  const getFamilyWalkGlyph = (family: NnWalkFamily, walkPos: number): BuiltGlyph => {
    const v4Id = FAMILY_TO_V4_COLLECTION[family];
    if (v4Id && collections[v4Id]) {
      return getCollectionGlyph(v4Id, walkPos);
    }
    return getWalkGlyph(getFamilyStart(family) + walkPos);
  };

  const resolveInCollection = (index: number, collection: ArchiveCollectionId): number => {
    if (count <= 0) return 0;
    const floored = Math.floor(index);
    if (collection === 'all') {
      return ((floored % count) + count) % count;
    }
    const slice = collections[collection];
    if (slice && slice.count > 0) {
      const local = ((floored % slice.count) + slice.count) % slice.count;
      return slice.start + local;
    }
    return ((floored % count) + count) % count;
  };

  const getCrossCorpusPair = (pairIndex: number): [BuiltGlyph, BuiltGlyph] => {
    const slice = collections.cross_corpus_matches;
    if (slice && slice.count >= 2) {
      const pairCount = slice.pairs ?? Math.floor(slice.count / 2);
      const safePair = ((Math.floor(pairIndex) % pairCount) + pairCount) % pairCount;
      const base = slice.start + safePair * 2;
      return [getGlyph(base), getGlyph(base + 1)];
    }
    const base = getFamilyStart('hybrids') + Math.floor(pairIndex) * 2;
    return [getWalkGlyph(base), getWalkGlyph(base + 1)];
  };

  const stepIndex = (current: number, delta: number, targetComplexity?: number): number => {
    if (count <= 0) return 0;
    const dir = delta >= 0 ? 1 : -1;
    const steps = Math.max(1, Math.abs(Math.round(delta)));
    let j = ((current % count) + count) % count;

    if (targetComplexity !== undefined && targetComplexity >= 0) {
      for (let matched = 0, scanned = 0; matched < steps && scanned < count; scanned++) {
        j = (j + dir + count) % count;
        if (Math.abs(complexity[j] - targetComplexity) < 0.24) {
          matched++;
        }
      }
      return j;
    }

    return (j + dir * steps + count) % count;
  };

  return {
    count,
    baseCount,
    v4Count,
    hasV4Collections,
    collections,
    offsets,
    bytes,
    complexity,
    sortedByComplexity,
    tallFigures,
    radialMotifs,
    allRich,
    getGlyph,
    getWalkGlyph,
    getFamilyStart,
    getFamilyWalkGlyph,
    getCollectionSlice,
    getCollectionGlyph,
    resolveInCollection,
    getCrossCorpusPair,
    stepIndex,
  };
}

let archivePromise: Promise<PetroglyphArchive> | null = null;

export const EMPTY_BASE_ARCHIVE: RawPetroglyphPayload = { n: 0, off: [0], b64: '' };

export function loadPetroglyphArchive(): Promise<PetroglyphArchive> {
  if (!archivePromise) {
    archivePromise = fetch('/pack.json?v=1', { cache: 'default' })
      .then(async (res) => {
        if (!res.ok) throw new Error(`pack.json unavailable (${res.status})`);
        const pack = (await res.json()) as RawPackPayload;
        if (!pack || !Array.isArray(pack.shapes) || pack.shapes.length === 0) {
          throw new Error('pack.json payload is empty');
        }
        const { createPackArchive } = await import('./packArchive');
        return createPackArchive(pack);
      })
      .catch(() =>
        fetch('/v4-collections.json?v=5', { cache: 'no-cache' })
          .then((res) => {
            if (!res.ok) throw new Error(`Failed to load /v4-collections.json (${res.status})`);
            return res.json() as Promise<RawV4CollectionsPayload>;
          })
          .then((v4Payload) => createPetroglyphArchive(EMPTY_BASE_ARCHIVE, v4Payload))
      );
  }
  return archivePromise;
}

export { createPackArchive, parsePackSvgPath } from './packArchive';
