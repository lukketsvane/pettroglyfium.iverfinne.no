export interface RawPetroglyphPayload {
  n: number;
  off: number[];
  b64: string;
}

export interface DecodedContours {
  contours: number[][];
  segments: number[][];
}

export interface BuiltGlyph {
  archiveIndex?: number;
  path: Path2D;
  contours: number[][];
  segments: number[][];
}

export type NnWalkFamily = 'humans' | 'animals' | 'boats' | 'symbols' | 'hybrids';

export const NN_WALK_FAMILIES: readonly NnWalkFamily[] = [
  'humans',
  'animals',
  'boats',
  'symbols',
  'hybrids',
];

/** Curated morphological neighborhood start fractions in the 9,998-frame NN-Walk archive */
export const NN_WALK_FAMILY_FRACS: Record<NnWalkFamily, number> = {
  humans: 0.752,
  animals: 0.312,
  boats: 0.105,
  symbols: 0.462,
  hybrids: 0.662,
};

export interface PetroglyphArchive {
  count: number;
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
  /** Returns the starting index for a morphological family neighborhood */
  getFamilyStart: (family: NnWalkFamily) => number;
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

export function createPetroglyphArchive(payload: RawPetroglyphPayload): PetroglyphArchive {
  const bytes = decodeBase64ToBytes(payload.b64);
  const offsets = payload.off;
  const count = payload.n;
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
    if (cache.size > 768) {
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

  const getFamilyStart = (family: NnWalkFamily): number => {
    if (count <= 0) return 0;
    const frac = NN_WALK_FAMILY_FRACS[family] ?? 0;
    return Math.min(count - 1, Math.max(0, Math.floor(frac * count)));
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
    stepIndex,
  };
}

let archivePromise: Promise<PetroglyphArchive> | null = null;

export function loadPetroglyphArchive(): Promise<PetroglyphArchive> {
  if (!archivePromise) {
    archivePromise = fetch('/lib.json')
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load /lib.json (${res.status})`);
        return res.json() as Promise<RawPetroglyphPayload>;
      })
      .then((payload) => createPetroglyphArchive(payload));
  }
  return archivePromise;
}
