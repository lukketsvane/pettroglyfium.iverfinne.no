import type {
  ArchiveCollectionId,
  BuiltGlyph,
  CollectionSlice,
  DecodedContours,
  NnWalkFamily,
  PackCategoryId,
  PackShapeMeta,
  PetroglyphArchive,
  RawPackPayload,
  RawPackShape,
  SimilarityNeighbor,
  V4CollectionId,
} from './petroglyphLib';
import {
  NN_WALK_FAMILY_FRACS,
  V4_COLLECTION_LABELS,
} from './petroglyphLib';

const MAX_NEIGHBORS = 10;

const WALK_CATEGORY_ORDER: readonly {
  packCat: PackCategoryId;
  collectionId: V4CollectionId;
}[] = [
  { packCat: 'ships', collectionId: 'ships' },
  { packCat: 'animals', collectionId: 'animals' },
  { packCat: 'figures', collectionId: 'humans' },
  { packCat: 'signs', collectionId: 'symbols' },
  { packCat: 'hands-feet', collectionId: 'hands_feet' },
];

const FAMILY_TO_PACK_COLLECTION: Record<NnWalkFamily, V4CollectionId> = {
  humans: 'humans',
  animals: 'animals',
  boats: 'ships',
  symbols: 'symbols',
  hands_feet: 'hands_feet',
  new_global: 'new_global',
  highlight: 'entire_corpus_highlight',
  hybrids: 'cross_corpus_matches',
};

const COLLECTION_TO_FALLBACK_FAMILY: Record<V4CollectionId, NnWalkFamily> = {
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

export interface ParsedViewBox {
  minX: number;
  minY: number;
  width: number;
  height: number;
}

export function parseViewBox(viewBox: string): ParsedViewBox {
  const parts = viewBox.trim().split(/[\s,]+/);
  const minX = Number(parts[0]) || 0;
  const minY = Number(parts[1]) || 0;
  const width = Math.max(1, Number(parts[2]) || 2000);
  const height = Math.max(1, Number(parts[3]) || 2000);
  return { minX, minY, width, height };
}

/**
 * Fast zero-regex SVG path parser for integer/float polyline paths (M/m/L/l/H/h/V/v/Z/z).
 * Normalizes coordinates into [0..100] centered at (50, 50) while preserving exact aspect ratio.
 */
export function parsePackSvgPath(d: string, viewBox: string): DecodedContours {
  const vb = parseViewBox(viewBox);
  const maxSide = Math.max(vb.width, vb.height);
  const scale = 100 / maxSide;
  const offX = (100 - vb.width * scale) * 0.5 - vb.minX * scale;
  const offY = (100 - vb.height * scale) * 0.5 - vb.minY * scale;

  const contours: number[][] = [];
  let pts: number[] = [];

  const len = d.length;
  let i = 0;
  let cmd = '';
  let curX = 0;
  let curY = 0;
  let startX = 0;
  let startY = 0;

  const flushContour = () => {
    if (pts.length >= 6) {
      contours.push(pts);
    }
    pts = [];
  };

  const skipSep = () => {
    while (i < len) {
      const c = d.charCodeAt(i);
      if (c === 32 || c === 44 || c === 9 || c === 10 || c === 13) i++;
      else break;
    }
  };

  const hasNumber = (): boolean => {
    skipSep();
    if (i >= len) return false;
    const c = d.charCodeAt(i);
    return (c >= 48 && c <= 57) || c === 45 || c === 43 || c === 46;
  };

  const readNumber = (): number => {
    skipSep();
    const start = i;
    if (i < len && (d.charCodeAt(i) === 45 || d.charCodeAt(i) === 43)) i++;
    while (i < len) {
      const c = d.charCodeAt(i);
      if ((c >= 48 && c <= 57) || c === 46) i++;
      else break;
    }
    if (i < len && (d.charCodeAt(i) === 101 || d.charCodeAt(i) === 69)) {
      i++;
      if (i < len && (d.charCodeAt(i) === 45 || d.charCodeAt(i) === 43)) i++;
      while (i < len) {
        const c = d.charCodeAt(i);
        if (c >= 48 && c <= 57) i++;
        else break;
      }
    }
    return Number(d.slice(start, i));
  };

  const pushPoint = (x: number, y: number) => {
    const nx = x * scale + offX;
    const ny = y * scale + offY;
    const nLen = pts.length;
    if (nLen >= 2 && Math.abs(pts[nLen - 2] - nx) < 1e-4 && Math.abs(pts[nLen - 1] - ny) < 1e-4) {
      return;
    }
    pts.push(nx, ny);
  };

  while (i < len) {
    skipSep();
    if (i >= len) break;
    const c = d.charCodeAt(i);
    const isLetter = (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
    if (isLetter) {
      cmd = d[i++];
      if (cmd === 'Z' || cmd === 'z') {
        flushContour();
        curX = startX;
        curY = startY;
        continue;
      }
    } else if (!cmd) {
      i++;
      continue;
    }

    if (cmd === 'M' || cmd === 'm') {
      let first = true;
      while (hasNumber()) {
        const vx = readNumber();
        if (!hasNumber()) break;
        const vy = readNumber();
        if (first) {
          flushContour();
          curX = cmd === 'm' ? curX + vx : vx;
          curY = cmd === 'm' ? curY + vy : vy;
          startX = curX;
          startY = curY;
          pushPoint(curX, curY);
          first = false;
        } else {
          curX = cmd === 'm' ? curX + vx : vx;
          curY = cmd === 'm' ? curY + vy : vy;
          pushPoint(curX, curY);
        }
      }
      cmd = cmd === 'm' ? 'l' : 'L';
    } else if (cmd === 'L' || cmd === 'l') {
      while (hasNumber()) {
        const vx = readNumber();
        if (!hasNumber()) break;
        const vy = readNumber();
        curX = cmd === 'l' ? curX + vx : vx;
        curY = cmd === 'l' ? curY + vy : vy;
        pushPoint(curX, curY);
      }
    } else if (cmd === 'H' || cmd === 'h') {
      while (hasNumber()) {
        const vx = readNumber();
        curX = cmd === 'h' ? curX + vx : vx;
        pushPoint(curX, curY);
      }
    } else if (cmd === 'V' || cmd === 'v') {
      while (hasNumber()) {
        const vy = readNumber();
        curY = cmd === 'v' ? curY + vy : vy;
        pushPoint(curX, curY);
      }
    } else {
      // Skip unsupported curve tokens defensively
      while (hasNumber()) {
        readNumber();
      }
    }
  }
  flushContour();

  // Smooth Manhattan pixel-grid staircase contours (orthoRatio > 0.78) into organic rock-carving curves
  // while leaving all crisp vector-traced carvings razor-sharp and untouched.
  let totalSegs = 0;
  let orthoSegs = 0;
  for (let ci = 0; ci < contours.length; ci++) {
    const p = contours[ci];
    const nPts = p.length / 2;
    for (let k = 0; k < nPts; k++) {
      const nk = (k + 1) % nPts;
      const dx = Math.abs(p[nk * 2] - p[k * 2]);
      const dy = Math.abs(p[nk * 2 + 1] - p[k * 2 + 1]);
      if (dx > 0.01 || dy > 0.01) {
        totalSegs++;
        if (dx < 0.04 || dy < 0.04) orthoSegs++;
      }
    }
  }
  if (totalSegs >= 12 && orthoSegs / totalSegs > 0.78) {
    for (let ci = 0; ci < contours.length; ci++) {
      let cur = contours[ci];
      const nPts = cur.length / 2;
      if (nPts < 6) continue;
      for (let pass = 0; pass < 2; pass++) {
        const next = new Array<number>(cur.length);
        for (let k = 0; k < nPts; k++) {
          const prev = (k - 1 + nPts) % nPts;
          const succ = (k + 1) % nPts;
          next[k * 2] = cur[prev * 2] * 0.25 + cur[k * 2] * 0.5 + cur[succ * 2] * 0.25;
          next[k * 2 + 1] = cur[prev * 2 + 1] * 0.25 + cur[k * 2 + 1] * 0.5 + cur[succ * 2 + 1] * 0.25;
        }
        cur = next;
      }
      contours[ci] = cur;
    }
  }

  const segments: number[][] = [];
  const maxSegments = 64;
  for (let ci = 0; ci < contours.length && segments.length < maxSegments; ci++) {
    const p = contours[ci];
    const numPts = p.length / 2;
    const stride = numPts > 80 ? Math.max(5, Math.floor(numPts / 12)) : 5;
    for (let a = 0; a < numPts && segments.length < maxSegments; a += stride) {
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

/** Fast structural scan of an SVG `d` string without full coordinate parsing (~0.002ms per shape) */
function scanPathStats(d: string): { subpaths: number; tokens: number; blocky: boolean } {
  let subpaths = 0;
  let tokens = 0;
  let inNum = false;
  let sampledSegs = 0;
  let orthoSegs = 0;
  let inL = false;
  let pairPos = 0;
  let zeroInPair = false;
  let numStart = -1;

  const finishNum = (end: number) => {
    if (!inL || sampledSegs >= 32 || numStart < 0) return;
    const slice = d.slice(numStart, end);
    const val = Number(slice);
    if (Math.abs(val) < 0.05) zeroInPair = true;
    pairPos++;
    if (pairPos === 2) {
      sampledSegs++;
      if (zeroInPair) orthoSegs++;
      pairPos = 0;
      zeroInPair = false;
    }
  };

  for (let i = 0; i < d.length; i++) {
    const c = d.charCodeAt(i);
    if (c === 77 || c === 109) {
      if (inNum) finishNum(i);
      subpaths++;
      inNum = false;
      inL = false;
      pairPos = 0;
      zeroInPair = false;
    } else if (c === 108) {
      // 'l' relative lineto
      if (inNum) finishNum(i);
      inNum = false;
      inL = true;
      pairPos = 0;
      zeroInPair = false;
    } else if (c === 90 || c === 122) {
      if (inNum) finishNum(i);
      inNum = false;
      inL = false;
    } else if ((c >= 48 && c <= 57) || c === 45 || c === 46) {
      if (!inNum) {
        tokens++;
        inNum = true;
        numStart = i;
      }
    } else {
      if (inNum) finishNum(i);
      inNum = false;
    }
  }
  if (inNum) finishNum(d.length);
  const blocky = sampledSegs >= 8 && orthoSegs / sampledSegs > 0.78;
  return { subpaths: Math.max(1, subpaths), tokens, blocky };
}

function buildCrossCountryPairs(
  orderedShapes: readonly RawPackShape[],
  neighborIndices: Int32Array,
  neighborScores: Float32Array,
  blockyFlags: Uint8Array
): Uint32Array {
  const count = orderedShapes.length;
  interface CandidatePair {
    score: number;
    rank: number;
    a: number;
    b: number;
    category: PackCategoryId;
  }

  const byCategory: Record<PackCategoryId, CandidatePair[]> = {
    figures: [],
    ships: [],
    animals: [],
    signs: [],
    'hands-feet': [],
  };

  for (let i = 0; i < count; i++) {
    const si = orderedShapes[i];
    const base = i * MAX_NEIGHBORS;
    for (let k = 0; k < MAX_NEIGHBORS; k++) {
      const j = neighborIndices[base + k];
      if (j <= i || j < 0) continue;
      const sj = orderedShapes[j];
      if (sj.country === si.country || sj.category !== si.category) continue;
      const score = neighborScores[base + k];
      if (score < 0.72) continue;
      // Strongly prefer pairs where both carvings are smooth high-res vector traces
      const smoothBonus = (blockyFlags[i] === 0 ? 0.08 : 0) + (blockyFlags[j] === 0 ? 0.08 : 0);
      byCategory[si.category].push({
        score,
        rank: score + smoothBonus,
        a: i,
        b: j,
        category: si.category,
      });
    }
  }

  const dedupByCategory: Record<PackCategoryId, CandidatePair[]> = {
    figures: [],
    ships: [],
    animals: [],
    signs: [],
    'hands-feet': [],
  };

  const used = new Set<number>();
  const cats: PackCategoryId[] = ['figures', 'ships', 'animals', 'signs', 'hands-feet'];
  for (const cat of cats) {
    const list = byCategory[cat];
    list.sort((x, y) => y.rank - x.rank || y.score - x.score || x.a - y.a);
    const picked = dedupByCategory[cat];
    const cap = cat === 'hands-feet' ? 36 : 64;
    for (let i = 0; i < list.length && picked.length < cap; i++) {
      const p = list[i];
      if (used.has(p.a) || used.has(p.b)) continue;
      used.add(p.a);
      used.add(p.b);
      picked.push(p);
    }
  }

  // Round-robin interleave across all 5 categories so consecutive twin pairs showcase global variety
  const interleaved: number[] = [];
  const cursors: Record<PackCategoryId, number> = {
    figures: 0,
    ships: 0,
    animals: 0,
    signs: 0,
    'hands-feet': 0,
  };
  let added = true;
  while (added && interleaved.length < 480) {
    added = false;
    for (const cat of cats) {
      const list = dedupByCategory[cat];
      const idx = cursors[cat];
      if (idx < list.length) {
        const pair = list[idx];
        interleaved.push(pair.a, pair.b);
        cursors[cat] = idx + 1;
        added = true;
      }
    }
  }

  return new Uint32Array(interleaved);
}

function buildGlobalNonNordicIndices(
  orderedShapes: readonly RawPackShape[],
  meta: readonly PackShapeMeta[],
  blockyFlags: Uint8Array
): Uint32Array {
  const iconicSmooth: number[] = [];
  const otherSmooth: number[] = [];
  const trailing: number[] = [];
  for (let i = 0; i < orderedShapes.length; i++) {
    const s = orderedShapes[i];
    if (s.country === 'SE' || s.country === 'NO') continue;
    const m = meta[i];
    const balanced = m.aspect >= 0.45 && m.aspect <= 2.35;
    if (blockyFlags[i] === 0 && balanced && m.vertexCount >= 40 && m.vertexCount <= 1200) {
      iconicSmooth.push(i);
    } else if (blockyFlags[i] === 0) {
      otherSmooth.push(i);
    } else {
      trailing.push(i);
    }
  }
  const out = [...iconicSmooth, ...otherSmooth, ...trailing];
  return new Uint32Array(out.length > 0 ? out : orderedShapes.map((_, i) => i));
}

function buildWorldInterleavedIndices(orderedShapes: readonly RawPackShape[]): Uint32Array {
  const byCountry = new Map<string, number[]>();
  for (let i = 0; i < orderedShapes.length; i++) {
    const c = orderedShapes[i].country || 'XX';
    let list = byCountry.get(c);
    if (!list) {
      list = [];
      byCountry.set(c, list);
    }
    list.push(i);
  }
  const countries = Array.from(byCountry.keys()).sort();
  const out: number[] = [];
  const cursors = new Int32Array(countries.length);
  const blockSize = 4;
  let remaining = true;
  while (remaining && out.length < orderedShapes.length) {
    remaining = false;
    for (let ci = 0; ci < countries.length; ci++) {
      const list = byCountry.get(countries[ci])!;
      let cur = cursors[ci];
      if (cur < list.length) {
        const end = Math.min(list.length, cur + blockSize);
        for (; cur < end; cur++) out.push(list[cur]);
        cursors[ci] = cur;
        remaining = true;
      }
    }
  }
  return new Uint32Array(out);
}

function buildHighlightIndices(
  orderedShapes: readonly RawPackShape[],
  meta: readonly PackShapeMeta[],
  complexity: Float32Array,
  blockyFlags: Uint8Array
): Uint32Array {
  const smoothOut: number[] = [];
  const fallbackOut: number[] = [];
  for (let i = 0; i < orderedShapes.length; i++) {
    const c = complexity[i];
    const m = meta[i];
    const richSubpaths = m.subpaths >= 2 && m.subpaths <= 48;
    const goodAspect = m.aspect >= 0.35 && m.aspect <= 3.2;
    if (goodAspect && ((c >= 0.42 && c <= 0.94) || (richSubpaths && c >= 0.28 && c <= 0.96))) {
      if (blockyFlags[i] === 0) smoothOut.push(i);
      else fallbackOut.push(i);
    }
  }
  const out = smoothOut.length >= 200 ? smoothOut : [...smoothOut, ...fallbackOut];
  return new Uint32Array(out.length > 0 ? out : orderedShapes.map((_, i) => i));
}

const PREFERRED_WALK_MOTIFS: Record<PackCategoryId, readonly string[]> = {
  ships: ['bronze_age_ship', 'stone_age_boat'],
  animals: ['deer', 'elk_moose', 'reindeer', 'caprid', 'horse'],
  figures: ['hunter_warrior', 'acrobat_dancer', 'anthropomorph'],
  signs: ['sun_wheel', 'geometric_spiral', 'circle'],
  'hands-feet': ['handprint', 'footprint'],
};

function findIconicClosedLoopRotation(
  walkIds: readonly string[],
  rawById: Map<string, RawPackShape>,
  packCat: PackCategoryId
): number {
  const preferred = PREFERRED_WALK_MOTIFS[packCat];
  let bestIndex = -1;
  let bestScore = -Infinity;
  for (let k = 0; k < walkIds.length; k++) {
    const shape = rawById.get(walkIds[k]);
    if (!shape) continue;
    const stats = scanPathStats(shape.d);
    if (stats.blocky) continue;
    const vb = parseViewBox(shape.viewBox);
    const aspect = vb.width / Math.max(1, vb.height);
    if (aspect < 0.48 || aspect > 2.35) continue;
    const vertices = Math.max(3, Math.floor(stats.tokens / 2));
    if (vertices < 36 || vertices > 1200) continue;

    let score = 0;
    if (preferred.includes(shape.motif_class)) score += 3.5;
    if (stats.subpaths >= 1 && stats.subpaths <= 6) score += 2.2;
    else if (stats.subpaths <= 12) score += 1.0;
    else score -= 1.2;

    if (vertices >= 70 && vertices <= 560) score += 2.0;
    else if (vertices >= 45 && vertices <= 820) score += 0.9;

    const aspectDelta = Math.abs(Math.log(aspect));
    score += Math.max(0, 1.5 - aspectDelta * 2.0);

    if (score > bestScore) {
      bestScore = score;
      bestIndex = k;
    }
  }
  return bestIndex >= 0 ? bestIndex : 0;
}

export function createPackArchive(payload: RawPackPayload): PetroglyphArchive {
  const rawById = new Map<string, RawPackShape>();
  for (let i = 0; i < payload.shapes.length; i++) {
    rawById.set(payload.shapes[i].id, payload.shapes[i]);
  }

  // Order all shapes strictly along their curated closed-loop GIF similarity walks,
  // rotating each cyclic loop so index 0 opens on a crisp, iconic, non-blocky carving.
  const orderedShapes: RawPackShape[] = [];
  const idToIndex = new Map<string, number>();
  const collections: Partial<Record<V4CollectionId, CollectionSlice>> = {};

  for (const { packCat, collectionId } of WALK_CATEGORY_ORDER) {
    const walkIds = payload.walks?.[packCat] ?? [];
    const rot = walkIds.length > 0 ? findIconicClosedLoopRotation(walkIds, rawById, packCat) : 0;
    const start = orderedShapes.length;
    for (let step = 0; step < walkIds.length; step++) {
      const id = walkIds[(rot + step) % walkIds.length];
      if (idToIndex.has(id)) continue;
      const shape = rawById.get(id);
      if (!shape) continue;
      idToIndex.set(id, orderedShapes.length);
      orderedShapes.push(shape);
    }
    const count = orderedShapes.length - start;
    if (count > 0) {
      collections[collectionId] = {
        id: collectionId,
        label: V4_COLLECTION_LABELS[collectionId],
        start,
        count,
      };
    }
  }

  // Append any shapes not referenced by walks defensively
  for (let i = 0; i < payload.shapes.length; i++) {
    const s = payload.shapes[i];
    if (!idToIndex.has(s.id)) {
      idToIndex.set(s.id, orderedShapes.length);
      orderedShapes.push(s);
    }
  }

  const count = orderedShapes.length;

  // Compact O(1) similarity neighbor tables
  const neighborIndices = new Int32Array(count * MAX_NEIGHBORS);
  neighborIndices.fill(-1);
  const neighborScores = new Float32Array(count * MAX_NEIGHBORS);

  const rawNeighbors = payload.neighbors ?? {};
  const rawScores = payload.neighbor_scores ?? {};

  for (let i = 0; i < count; i++) {
    const id = orderedShapes[i].id;
    const nbrIds = rawNeighbors[id];
    const nbrSc = rawScores[id];
    if (!nbrIds || nbrIds.length === 0) continue;
    const base = i * MAX_NEIGHBORS;
    let written = 0;
    for (let k = 0; k < nbrIds.length && written < MAX_NEIGHBORS; k++) {
      const targetIdx = idToIndex.get(nbrIds[k]);
      if (targetIdx === undefined || targetIdx === i) continue;
      neighborIndices[base + written] = targetIdx;
      neighborScores[base + written] = nbrSc?.[k] ?? 0.85;
      written++;
    }
  }

  // Fast metadata + complexity percentile ranking
  const shapeMeta = new Array<PackShapeMeta>(count);
  const rawComplexity = new Float32Array(count);
  const blockyFlags = new Uint8Array(count);

  for (let i = 0; i < count; i++) {
    const s = orderedShapes[i];
    const vb = parseViewBox(s.viewBox);
    const { subpaths, tokens, blocky } = scanPathStats(s.d);
    blockyFlags[i] = blocky ? 1 : 0;
    const vertexCount = Math.max(3, Math.floor(tokens / 2));
    const aspect = vb.width / vb.height;
    shapeMeta[i] = {
      id: s.id,
      category: s.category,
      motifClass: s.motif_class,
      country: s.country,
      label: s.label,
      aspect,
      subpaths,
      vertexCount,
    };
    rawComplexity[i] =
      Math.log1p(vertexCount) * 0.72 + Math.log1p(subpaths) * 0.58 + Math.min(0.4, Math.abs(Math.log(aspect)) * 0.14);
  }

  const sortedByComplexity = new Uint32Array(count);
  for (let i = 0; i < count; i++) sortedByComplexity[i] = i;
  sortedByComplexity.sort((a, b) => rawComplexity[a] - rawComplexity[b]);

  const complexity = new Float32Array(count);
  const denom = Math.max(1, count - 1);
  for (let r = 0; r < count; r++) {
    complexity[sortedByComplexity[r]] = r / denom;
  }

  // Build curated virtual collections backed by `indices`
  const crossPairs = buildCrossCountryPairs(orderedShapes, neighborIndices, neighborScores, blockyFlags);
  if (crossPairs.length >= 2) {
    collections.cross_corpus_matches = {
      id: 'cross_corpus_matches',
      label: V4_COLLECTION_LABELS.cross_corpus_matches,
      start: 0,
      count: crossPairs.length,
      pairs: Math.floor(crossPairs.length / 2),
      indices: crossPairs,
    };
  }

  const globalIndices = buildGlobalNonNordicIndices(orderedShapes, shapeMeta, blockyFlags);
  collections.new_global = {
    id: 'new_global',
    label: V4_COLLECTION_LABELS.new_global,
    start: 0,
    count: globalIndices.length,
    indices: globalIndices,
  };

  const worldIndices = buildWorldInterleavedIndices(orderedShapes);
  collections.world = {
    id: 'world',
    label: V4_COLLECTION_LABELS.world,
    start: 0,
    count: worldIndices.length,
    indices: worldIndices,
  };

  const highlightIndices = buildHighlightIndices(orderedShapes, shapeMeta, complexity, blockyFlags);
  collections.entire_corpus_highlight = {
    id: 'entire_corpus_highlight',
    label: V4_COLLECTION_LABELS.entire_corpus_highlight,
    start: 0,
    count: highlightIndices.length,
    indices: highlightIndices,
  };

  // Morphology pools (tallFigures, radialMotifs, allRich) built directly from exact metadata!
  const tallList: number[] = [];
  const radialList: number[] = [];
  const richList: number[] = [];
  for (let i = 0; i < count; i++) {
    const m = shapeMeta[i];
    const c = complexity[i];
    if (c >= 0.16 && c <= 0.94) richList.push(i);
    if (
      (m.category === 'figures' || m.aspect <= 0.86) &&
      m.aspect <= 0.92 &&
      c >= 0.2 &&
      c <= 0.92
    ) {
      tallList.push(i);
    }
    if (
      (m.category === 'signs' || (m.aspect >= 0.72 && m.aspect <= 1.38)) &&
      m.aspect >= 0.65 &&
      m.aspect <= 1.55 &&
      c >= 0.25 &&
      c <= 0.94
    ) {
      radialList.push(i);
    }
  }

  const tallFigures = new Uint32Array(tallList.length > 0 ? tallList : richList);
  const radialMotifs = new Uint32Array(radialList.length > 0 ? radialList : richList);
  const allRich = new Uint32Array(richList.length > 0 ? richList : [0]);

  const cache = new Map<number, BuiltGlyph>();
  const neighborCache = new Map<number, readonly SimilarityNeighbor[]>();

  const getGlyph = (index: number): BuiltGlyph => {
    const safeIdx = ((Math.floor(index) % count) + count) % count;
    const hit = cache.get(safeIdx);
    if (hit) return hit;

    const shape = orderedShapes[safeIdx];
    const { contours, segments } = parsePackSvgPath(shape.d, shape.viewBox);
    const path = new Path2D();
    const canSmoothCurve = typeof path.quadraticCurveTo === 'function';
    const canLineTo = typeof path.lineTo === 'function';

    for (let ci = 0; ci < contours.length; ci++) {
      const p = contours[ci];
      const n = p.length / 2;
      if (n < 3) continue;
      if (canSmoothCurve && (n >= 6 || !canLineTo)) {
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
      } else if (canLineTo) {
        path.moveTo(p[0], p[1]);
        for (let k = 1; k < n; k++) {
          path.lineTo(p[2 * k], p[2 * k + 1]);
        }
        path.closePath();
      }
    }

    const built: BuiltGlyph = {
      archiveIndex: safeIdx,
      path,
      contours,
      segments,
      meta: shapeMeta[safeIdx],
    };
    cache.set(safeIdx, built);
    if (cache.size > 2048) {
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
    const colId = FAMILY_TO_PACK_COLLECTION[family];
    const slice = colId ? collections[colId] : undefined;
    if (slice) return slice.indices ? slice.indices[0] ?? 0 : slice.start;
    const frac = NN_WALK_FAMILY_FRACS[family] ?? 0;
    return Math.min(count - 1, Math.max(0, Math.floor(frac * count)));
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
      return slice.indices ? slice.indices[local] : slice.start + local;
    }
    return ((floored % count) + count) % count;
  };

  const getCollectionGlyph = (id: ArchiveCollectionId, step: number): BuiltGlyph => {
    if (count <= 0) return getGlyph(0);
    if (id === 'all') {
      return getWalkGlyph(step);
    }
    const slice = collections[id];
    if (slice && slice.count > 0) {
      const local = ((Math.floor(step) % slice.count) + slice.count) % slice.count;
      const idx = slice.indices ? slice.indices[local] : slice.start + local;
      return getGlyph(idx);
    }
    const fallbackFamily = COLLECTION_TO_FALLBACK_FAMILY[id];
    return getWalkGlyph(getFamilyStart(fallbackFamily) + Math.floor(step));
  };

  const getFamilyWalkGlyph = (family: NnWalkFamily, walkPos: number): BuiltGlyph => {
    const colId = FAMILY_TO_PACK_COLLECTION[family];
    if (colId && collections[colId]) {
      return getCollectionGlyph(colId, walkPos);
    }
    return getWalkGlyph(getFamilyStart(family) + walkPos);
  };

  const getCrossCorpusPair = (pairIndex: number): [BuiltGlyph, BuiltGlyph] => {
    const slice = collections.cross_corpus_matches;
    if (slice && slice.count >= 2) {
      const pairCount = slice.pairs ?? Math.floor(slice.count / 2);
      const safePair = ((Math.floor(pairIndex) % pairCount) + pairCount) % pairCount;
      const a = slice.indices ? slice.indices[safePair * 2] : slice.start + safePair * 2;
      const b = slice.indices ? slice.indices[safePair * 2 + 1] : slice.start + safePair * 2 + 1;
      return [getGlyph(a), getGlyph(b)];
    }
    const base = getFamilyStart('hybrids') + Math.floor(pairIndex) * 2;
    return [getWalkGlyph(base), getWalkGlyph(base + 1)];
  };

  const getNeighbors = (index: number): readonly SimilarityNeighbor[] => {
    if (count <= 0) return [];
    const safeIdx = ((Math.floor(index) % count) + count) % count;
    const hit = neighborCache.get(safeIdx);
    if (hit) return hit;
    const base = safeIdx * MAX_NEIGHBORS;
    const out: SimilarityNeighbor[] = [];
    for (let k = 0; k < MAX_NEIGHBORS; k++) {
      const idx = neighborIndices[base + k];
      if (idx < 0) break;
      out.push({ index: idx, score: neighborScores[base + k] });
    }
    if (neighborCache.size > 4096) neighborCache.clear();
    neighborCache.set(safeIdx, out);
    return out;
  };

  const getShapeMeta = (index: number): PackShapeMeta | null => {
    if (count <= 0) return null;
    const safeIdx = ((Math.floor(index) % count) + count) % count;
    return shapeMeta[safeIdx] ?? null;
  };

  const stepIndex = (current: number, delta: number, targetComplexity?: number): number => {
    if (count <= 0) return 0;
    const dir = delta >= 0 ? 1 : -1;
    const steps = Math.max(1, Math.abs(Math.round(delta)));
    let j = ((Math.floor(current) % count) + count) % count;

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
    format: payload.format || 'petroglyph-similarity-pack/1',
    count,
    baseCount: 0,
    v4Count: count,
    hasV4Collections: true,
    collections,
    offsets: [],
    bytes: new Uint8Array(0),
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
    getNeighbors,
    getShapeMeta,
    stepIndex,
  };
}
