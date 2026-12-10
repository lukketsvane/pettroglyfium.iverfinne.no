import {
  getCollectionSliceIndex,
  type ArchiveCollectionId,
  type BuiltGlyph,
  type PetroglyphArchive,
  type V4CollectionId,
} from '../audio/petroglyphLib';
import type { AdaptiveAudioDirective } from '../audio/adaptiveAudio';
import type { RhythmSyncState } from '../types/mastering';
import type { ArchivePlacement } from './archiveViewMorph';

const PURE_WHITE = '255,255,255';

export interface AdaptiveRangeLevelsCompat {
  subBass: number;
  pitchedBass: number;
  lowHarmony: number;
  highHarmony: number;
  soloVoice: number;
  highMelodic: number;
  woodPerc: number;
  crackPerc: number;
  airShimmer: number;
}

export type AdaptiveDirectiveCompat = AdaptiveAudioDirective & {
  ranges?: AdaptiveRangeLevelsCompat;
  bassPitchNorm?: number;
  bassVoicing?: number;
  highMelodicPitchNorm?: number;
  formantBrightness?: number;
  harmonicRichness?: number;
  registerLow?: number;
  registerHigh?: number;
  registerSpan?: number;
  transientPan?: number;
  antiphonySide?: -1 | 0 | 1;
  highMelodicWalk?: number;
  leftChoirWalk?: number;
  rightChoirWalk?: number;
  phraseChapter?: number;
  scaleTier?: 'stillness' | 'spoken_word' | 'solo_intimate' | 'chamber_groove' | 'full_ensemble';
  acousticDensity?: number;
  speechConfidence?: number;
  syllableWalk?: number;
  syllablePulse?: number;
  vowelOpenness?: number;
  consonantCrispness?: number;
  phrasePauseSec?: number;
  utteranceIndex?: number;
};

export type EmitAdaptivePlacementFn = (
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

const substantialCache = new WeakMap<BuiltGlyph, boolean>();

interface CollectionMorphPools {
  substantial: number[];
  compact: number[];
  tall: number[];
}

const archiveMorphPoolCache = new WeakMap<PetroglyphArchive, Map<V4CollectionId, CollectionMorphPools>>();

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function isSubstantialGlyph(g: BuiltGlyph): boolean {
  const cached = substantialCache.get(g);
  if (cached !== undefined) return cached;
  if (!g.contours || g.contours.length === 0) {
    substantialCache.set(g, false);
    return false;
  }
  let minX = 100;
  let maxX = 0;
  let minY = 100;
  let maxY = 0;
  let totalPts = 0;
  for (const c of g.contours) {
    totalPts += c.length >> 1;
    for (let i = 0; i < c.length; i += 2) {
      const px = c[i];
      const py = c[i + 1];
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
  }
  const bw = maxX - minX;
  const bh = maxY - minY;
  const ratio = Math.min(bw, bh) / Math.max(1, Math.max(bw, bh));
  const ok = bw >= 30 && bh >= 30 && ratio >= 0.28 && bw * bh >= 1350 && totalPts >= 18;
  substantialCache.set(g, ok);
  return ok;
}

function getCollectionMorphPools(
  archive: PetroglyphArchive,
  collection: V4CollectionId
): CollectionMorphPools | null {
  if (typeof archive.getCollectionSlice !== 'function') {
    return null;
  }
  const hasPackMeta = typeof archive.getShapeMeta === 'function';
  const hasRawBytes = Boolean(
    archive.bytes && archive.bytes.length > 0 && archive.offsets && archive.offsets.length > 1
  );
  if (!hasPackMeta && !hasRawBytes) {
    return null;
  }
  let perArchive = archiveMorphPoolCache.get(archive);
  if (!perArchive) {
    perArchive = new Map();
    archiveMorphPoolCache.set(archive, perArchive);
  }
  const hit = perArchive.get(collection);
  if (hit) return hit;

  const slice = archive.getCollectionSlice(collection);
  if (!slice || slice.count <= 0) {
    return null;
  }

  if (hasPackMeta) {
    const substantial: number[] = [];
    const compact: number[] = [];
    const tall: number[] = [];
    const complexity = archive.complexity;
    for (let local = 0; local < slice.count; local++) {
      const idx = getCollectionSliceIndex(slice, local);
      const m = archive.getShapeMeta!(idx);
      if (!m) continue;
      substantial.push(idx);
      const hOverW = 1 / Math.max(0.1, m.aspect);
      const comp = complexity ? complexity[idx] ?? 0.5 : 0.5;
      if (hOverW >= 1.04 || comp >= 0.54) {
        tall.push(idx);
      }
      if (hOverW < 1.04 && comp < 0.62) {
        compact.push(idx);
      }
    }
    const pools: CollectionMorphPools = {
      substantial: substantial.length > 0 ? substantial : [getCollectionSliceIndex(slice, 0)],
      compact: compact.length > 0 ? compact : substantial,
      tall: tall.length > 0 ? tall : substantial,
    };
    perArchive.set(collection, pools);
    return pools;
  }

  const substantial: number[] = [];
  const compact: number[] = [];
  const tall: number[] = [];
  const bytes = archive.bytes;
  const offsets = archive.offsets;
  const complexity = archive.complexity;
  const scale = 100 / 254;

  for (let local = 0; local < slice.count; local++) {
    const idx = slice.start + local;
    const start = offsets[idx];
    const end = offsets[idx + 1];
    if (start === undefined || end === undefined || end <= start) continue;

    let minX = 255;
    let maxX = 0;
    let minY = 255;
    let maxY = 0;
    let pts = 0;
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
    if (pts < 18) continue;

    const bw = (maxX - minX) * scale;
    const bh = (maxY - minY) * scale;
    const ratio = Math.min(bw, bh) / Math.max(1, Math.max(bw, bh));
    if (bw < 30 || bh < 30 || ratio < 0.28 || bw * bh < 1350) continue;

    substantial.push(idx);
    const aspect = bh / Math.max(1, bw);
    const comp = complexity ? complexity[idx] ?? 0.5 : 0.5;
    if (aspect >= 1.06 || comp >= 0.55) {
      tall.push(idx);
    }
    if (aspect < 1.06 && comp < 0.62) {
      compact.push(idx);
    }
  }

  if (compact.length < 8 || tall.length < 8) {
    const scored = substantial.map((idx) => {
      const start = offsets[idx];
      const end = offsets[idx + 1];
      let minX = 255, maxX = 0, minY = 255, maxY = 0;
      for (let k = start; k < end; k += 2) {
        const x = bytes[k], y = bytes[k + 1];
        if (x === 255 && y === 255) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      const aspect = (maxY - minY) / Math.max(1, maxX - minX);
      const comp = complexity ? complexity[idx] ?? 0.5 : 0.5;
      return { idx, score: aspect * 0.55 + comp * 0.9 };
    });
    const sorted = [...scored].sort((a, b) => a.score - b.score);
    const mid = Math.max(1, Math.floor(sorted.length * 0.5));
    const compactSet = new Set(sorted.slice(0, mid).map((s) => s.idx));
    const tallSet = new Set(sorted.slice(mid).map((s) => s.idx));
    if (compact.length < 8) {
      compact.length = 0;
      for (const idx of substantial) if (compactSet.has(idx)) compact.push(idx);
    }
    if (tall.length < 8) {
      tall.length = 0;
      for (const idx of substantial) if (tallSet.has(idx)) tall.push(idx);
    }
  }

  const pools: CollectionMorphPools = {
    substantial,
    compact: compact.length > 0 ? compact : substantial,
    tall: tall.length > 0 ? tall : substantial,
  };
  perArchive.set(collection, pools);
  return pools;
}

function pickBoldGlyph(
  archive: PetroglyphArchive,
  collection: V4CollectionId,
  stepIndex: number,
  activeCollection: ArchiveCollectionId = 'all'
): BuiltGlyph {
  const target: ArchiveCollectionId = activeCollection !== 'all' ? activeCollection : collection;
  const baseIdx = Math.floor(stepIndex);
  if (typeof archive.getCollectionGlyph === 'function') {
    for (let tries = 0; tries < 18; tries++) {
      const g = archive.getCollectionGlyph(target, baseIdx + tries * 3);
      if (isSubstantialGlyph(g)) return g;
    }
    return archive.getCollectionGlyph(target, baseIdx);
  }
  return archive.getWalkGlyph(baseIdx);
}

function pickMorphGlyph(
  archive: PetroglyphArchive,
  collection: V4CollectionId,
  stepIndex: number,
  activeCollection: ArchiveCollectionId,
  preference: 'tall' | 'compact' | 'neutral'
): BuiltGlyph {
  if (preference !== 'neutral') {
    const target: V4CollectionId = activeCollection !== 'all' ? activeCollection : collection;
    const pools = getCollectionMorphPools(archive, target);
    if (pools) {
      const pool = preference === 'tall' ? pools.tall : pools.compact;
      if (pool.length > 0) {
        const idx = Math.floor(stepIndex);
        const safe = ((idx % pool.length) + pool.length) % pool.length;
        return archive.getGlyph(pool[safe]);
      }
    }
  }
  return pickBoldGlyph(archive, collection, stepIndex, activeCollection);
}

function pickTwinPair(
  archive: PetroglyphArchive,
  pairStep: number,
  activeCollection: ArchiveCollectionId = 'all'
): [BuiltGlyph, BuiltGlyph] {
  if (activeCollection !== 'all' && typeof archive.getCollectionGlyph === 'function') {
    const a = pickBoldGlyph(archive, 'cross_corpus_matches', pairStep * 2, activeCollection);
    const b = pickBoldGlyph(archive, 'cross_corpus_matches', pairStep * 2 + 1, activeCollection);
    return [a, b];
  }
  if (typeof archive.getCrossCorpusPair === 'function' && archive.hasV4Collections) {
    return archive.getCrossCorpusPair(Math.floor(pairStep));
  }
  const a = pickBoldGlyph(archive, 'cross_corpus_matches', pairStep * 2, activeCollection);
  return [a, a];
}

/**
 * Quantizes a continuous 0..1 pitch value into 5 crisp musical register steps (-2..+2)
 * so melodic altitude shifts cleanly like notes on a musical staff without jittering.
 */
function quantizePitchRegister(pitchNorm: number): number {
  const clamped = clamp01(pitchNorm);
  return Math.round((0.5 - clamped) * 4); // -2 (high) .. +2 (low)
}

/**
 * Quantizes a continuous 0..1 pitch value into 7 crisp musical staff steps (-3..+3)
 * for range-separated voice/horn leads.
 */
function quantizePitchStaff7(pitchNorm: number): number {
  const clamped = clamp01(pitchNorm);
  return Math.round((0.5 - clamped) * 6); // -3 (high) .. +3 (low)
}

/**
 * Universal Source-Adaptive Instrument Chorus ("Living Instrument Chorus").
 *
 * Strict architectural discipline:
 *   - ZERO audio-driven enlarging, pulsing, or scaling (every role has a fixed architectural size).
 *   - ZERO rotation, tilting, swaying, or spinning (`rot = 0` on every carving).
 *   - 100% pure crisp `#FFFFFF` visibility on `#000000`.
 */
export function drawAdaptiveEnsembleScene(
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  directiveInput: AdaptiveDirectiveCompat,
  rhythm: RhythmSyncState,
  userScale: number,
  playing: boolean,
  activeCollection: ArchiveCollectionId,
  drawSolid: EmitAdaptivePlacementFn
): void {
  const directive = directiveInput;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const isPortrait = h > w * 1.05;
  const stems = directive.stems;
  const regime = directive.regime;
  const ranges = directive.ranges;
  const hasRanges = ranges !== undefined;

  // Fixed, harmonious architectural glyph sizes (NEVER scaled or pulsed by audio envelopes!)
  const heroSz = minDim * (isPortrait ? 0.21 : 0.235) * userScale;
  const echoSz = minDim * (isPortrait ? 0.084 : 0.098) * userScale;
  const vesselSz = minDim * (isPortrait ? 0.15 : 0.16) * userScale;
  const vesselOuterSz = minDim * (isPortrait ? 0.106 : 0.112) * userScale;
  const baseSz = minDim * (isPortrait ? 0.155 : 0.165) * userScale;
  const bassFlankSz = minDim * (isPortrait ? 0.106 : 0.112) * userScale;
  const wingSz = minDim * (isPortrait ? 0.112 : 0.12) * userScale;
  const crownSz = minDim * (isPortrait ? 0.078 : 0.084) * userScale;
  const bellSz = minDim * (isPortrait ? 0.076 : 0.082) * userScale;
  const percCellSz = minDim * (isPortrait ? 0.12 : 0.132) * userScale;

  // Discrete onset-driven step indices (carvings morph cleanly on musical events, never jittering)
  const voiceStep = Math.floor(directive.voiceWalk);
  const harmonyStep = Math.floor(directive.harmonyWalk);
  const percStep = Math.floor(directive.percWalk);
  const leftPercStep = Math.floor(directive.leftChoirWalk ?? directive.percWalk);
  const rightPercStep = Math.floor(directive.rightChoirWalk ?? directive.percWalk);
  const kickStep = Math.floor(directive.kickWalk);
  const bassStep = Math.floor(directive.bassWalk);
  const airStep = Math.floor(directive.airWalk);
  const highMelodicStep = Math.floor(directive.highMelodicWalk ?? directive.voiceWalk);

  const brightness = directive.formantBrightness ?? 0.5;
  const richness = directive.harmonicRichness ?? 0.5;
  const voiceMorphPref: 'tall' | 'compact' | 'neutral' = !hasRanges
    ? 'neutral'
    : brightness > 0.54 || richness > 0.58
    ? 'tall'
    : brightness < 0.44 && richness < 0.5
    ? 'compact'
    : 'neutral';
  const bassMorphPref: 'tall' | 'compact' | 'neutral' =
    hasRanges && ((ranges?.subBass ?? 0) > 0.35 || brightness < 0.45) ? 'compact' : 'neutral';
  const antiphonySide: -1 | 0 | 1 = directive.antiphonySide ?? 0;
  const chapter =
    (directive.phraseChapter ?? 0) > 0 ? Math.abs(Math.floor(directive.phraseChapter!)) % 3 : 0;

  // -------------------------------------------------------------------------
  // 0. STANDBY / PAUSED / DEEP STILLNESS -> Calm, Poised 5-Part Archival Totem
  // -------------------------------------------------------------------------
  const totalEnergy =
    stems.voice + stems.harmony + stems.perc + stems.kick + stems.bass + stems.air + stems.ambient;
  const rangeEnergy = ranges
    ? ranges.highMelodic + ranges.soloVoice + ranges.woodPerc + ranges.crackPerc
    : 0;
  if (!playing || (regime === 'stillness' && totalEnergy < 0.08 && rangeEnergy < 0.12)) {
    drawSolid(
      pickBoldGlyph(archive, 'humans', voiceStep + 3, activeCollection),
      cx,
      cy,
      heroSz,
      0,
      1.0,
      PURE_WHITE,
      1.0,
      false,
      false
    );

    const hDx = isPortrait ? w * 0.31 : Math.min(w * 0.29, minDim * 0.42);
    const vessel = pickBoldGlyph(archive, 'ships', harmonyStep + 4, activeCollection);
    drawSolid(vessel, cx - hDx, cy, vesselSz, 0, 1.0, PURE_WHITE, 0.95, false, false);
    drawSolid(vessel, cx + hDx, cy, vesselSz, 0, 1.0, PURE_WHITE, 0.95, true, false);

    drawSolid(
      pickBoldGlyph(archive, 'animals', kickStep + 2, activeCollection),
      cx,
      isPortrait ? h * 0.78 : h * 0.8,
      baseSz,
      0,
      1.0,
      PURE_WHITE,
      0.95,
      false,
      false
    );

    const crownY = isPortrait ? h * 0.18 : h * 0.16;
    const crownSpread = isPortrait ? w * 0.24 : minDim * 0.3;
    for (let i = -1; i <= 1; i++) {
      const sym = pickBoldGlyph(archive, 'symbols', airStep + i * 7 + 2, activeCollection);
      drawSolid(sym, cx + i * crownSpread, crownY, crownSz, 0, 1.0, PURE_WHITE, 0.92, false, false);
    }

    const [twinL, twinR] = pickTwinPair(archive, percStep + 1, activeCollection);
    const wingX = isPortrait ? w * 0.33 : Math.min(w * 0.35, minDim * 0.52);
    const wingY = h * 0.73;
    drawSolid(twinL, cx - wingX, wingY, wingSz, 0, 1.0, PURE_WHITE, 0.92, false, false);
    drawSolid(twinR, cx + wingX, wingY, wingSz, 0, 1.0, PURE_WHITE, 0.92, true, false);
    return;
  }

  // -------------------------------------------------------------------------
  // 0b. CONVERSATIONAL SPOKEN-WORD STORYTELLER & PROSODIC UTTERANCE STAGE
  //     Activated on natural human speech (podcast, monologue, poetry, dialogue):
  //     Poised human orator on western podium + 1-to-1 syllable-stepped carved
  //     utterance script tracing prosodic pitch inflection + sentence memory witness.
  //     Strictly upright (rot=0), fixed architectural sizes, zero overlap, pure #FFFFFF.
  // -------------------------------------------------------------------------
  const speechConf = directive.speechConfidence ?? 0;
  if (
    (speechConf >= 0.45 || directive.scaleTier === 'spoken_word') &&
    stems.kick < 0.24 &&
    regime !== 'percussion' &&
    regime !== 'ensemble_climax'
  ) {
    const syllStep = Math.floor(directive.syllableWalk ?? directive.voiceWalk);
    const vowelOpen = directive.vowelOpenness ?? brightness;
    const consonantCrisp = directive.consonantCrispness ?? 0;
    const utteranceIdx = Math.max(0, Math.floor(directive.utteranceIndex ?? 0));
    const oratorPref: 'tall' | 'compact' | 'neutral' =
      vowelOpen > 0.54 ? 'tall' : vowelOpen < 0.4 ? 'compact' : 'neutral';

    // 9-step prosodic pitch inflection altitude for the human orator
    const oratorPitchStep = Math.round((0.5 - clamp01(directive.leadPitchNorm)) * 8); // -4 (high) .. +4 (low)
    const prosodyStepPx = h * (isPortrait ? 0.026 : 0.03);
    const oratorX = isPortrait ? w * 0.23 : w * 0.21;
    const oratorY = Math.max(
      heroSz * 0.75,
      Math.min(h - heroSz * 0.75, cy + oratorPitchStep * prosodyStepPx)
    );

    const oratorGlyph = pickMorphGlyph(
      archive,
      'humans',
      syllStep + utteranceIdx * 3,
      activeCollection,
      oratorPref
    );
    drawSolid(oratorGlyph, oratorX, oratorY, heroSz, 0, 1.0, PURE_WHITE, 1.02, false, false);

    // Horizontal Living Utterance Script: 4 (portrait) or 5 (desktop) carved word slots stepping 1-to-1 on syllables
    const slotCount = isPortrait ? 4 : 5;
    const scriptStartX = isPortrait ? w * 0.46 : w * 0.38;
    const scriptEndX = isPortrait ? w * 0.88 : w * 0.85;
    const scriptSpan = scriptEndX - scriptStartX;
    const history = directive.pitchHistory;

    for (let s = 0; s < slotCount; s++) {
      const age = slotCount - 1 - s; // 0 = newest spoken syllable on right, oldest on left
      const wordToken = Math.max(0, syllStep - age);
      const u = slotCount > 1 ? s / (slotCount - 1) : 0.5;
      const sx = scriptStartX + u * scriptSpan;
      const histIdx = Math.max(0, history.length - 1 - age * 2);
      const histPitch = history[histIdx] ?? directive.leadPitchNorm;
      const wordPitchStep = quantizePitchStaff7(histPitch);
      const sy = Math.max(
        echoSz * 0.9,
        Math.min(h - echoSz * 0.9, cy + wordPitchStep * prosodyStepPx * 1.15)
      );

      const isConsonantPunct =
        (age === 0 && consonantCrisp > 0.44) || (wordToken + utteranceIdx) % 4 === 3;
      const wordCol: V4CollectionId = isConsonantPunct
        ? 'symbols'
        : age % 2 === 0
        ? 'humans'
        : 'entire_corpus_highlight';
      const wordPref: 'tall' | 'compact' | 'neutral' = isConsonantPunct
        ? 'compact'
        : histPitch > 0.54
        ? 'tall'
        : histPitch < 0.4
        ? 'compact'
        : 'neutral';
      const wordGlyph = pickMorphGlyph(
        archive,
        wordCol,
        wordToken * 3 + utteranceIdx * 5 + s,
        activeCollection,
        wordPref
      );
      drawSolid(
        wordGlyph,
        sx,
        sy,
        echoSz,
        0,
        1.0,
        PURE_WHITE,
        age === 0 ? 1.0 : 0.94,
        wordToken % 2 === 1 && !isConsonantPunct,
        false
      );
    }

    // Upper Utterance Memory Witness: when speaker completes a sentence & breathes, preserve a calm 2-glyph witness above
    if (utteranceIdx > 0) {
      const memY = isPortrait ? h * 0.18 : h * 0.19;
      const memXs = [scriptStartX + scriptSpan * 0.25, scriptStartX + scriptSpan * 0.75];
      for (let m = 0; m < memXs.length; m++) {
        const memG = pickMorphGlyph(
          archive,
          m === 0 ? 'cross_corpus_matches' : 'symbols',
          utteranceIdx * 7 + m * 11,
          activeCollection,
          'compact'
        );
        drawSolid(memG, memXs[m], memY, crownSz, 0, 1.0, PURE_WHITE, 0.9, m === 1, false);
      }
    }

    // Stereo Dialogue Respondent: if a second voice answers on the right channel, stand a respondent listener below-east
    if (antiphonySide === 1) {
      const respX = isPortrait ? w * 0.82 : w * 0.86;
      const respY = isPortrait ? h * 0.79 : h * 0.78;
      const respStep = Math.floor(directive.rightChoirWalk ?? syllStep);
      const respG = pickMorphGlyph(archive, 'humans', respStep + 9, activeCollection, 'tall');
      drawSolid(respG, respX, respY, vesselOuterSz, 0, 1.0, PURE_WHITE, 0.96, true, false);
    }
    return;
  }

  // -------------------------------------------------------------------------
  // 1. PURE PERCUSSION / HANDCLAP / WOODBLOCK REGIME
  //    Crisp upright symmetrical or stereo-antiphonal striker frieze (ZERO rotation, ZERO pulsing!)
  // -------------------------------------------------------------------------
  if (regime === 'percussion') {
    const cols = isPortrait ? 5 : 7;
    const midCol = (cols - 1) * 0.5;
    const padX = isPortrait ? w * 0.12 : w * 0.14;
    const spanW = w - padX * 2;
    const activeCol = Math.abs(percStep) % cols;
    const mirrorCol = cols - 1 - activeCol;
    const woodPerc = ranges?.woodPerc ?? 0;
    const crackPerc = ranges?.crackPerc ?? 0;
    const woodDominant = hasRanges && woodPerc > crackPerc + 0.06 && woodPerc > 0.15;
    const crackActive = !hasRanges || crackPerc > 0.16 || stems.perc > 0.3;

    for (let i = 0; i < cols; i++) {
      const u = i / (cols - 1);
      const px = padX + u * spanW;
      const isLeftSide = i < midCol;
      const isRightSide = i > midCol;
      const sideStep = isLeftSide ? leftPercStep : isRightSide ? rightPercStep : percStep;

      let colId: V4CollectionId;
      let morphPref: 'tall' | 'compact' | 'neutral' = 'neutral';
      if (hasRanges && antiphonySide !== 0) {
        const activeSide =
          (antiphonySide === -1 && isLeftSide) || (antiphonySide === 1 && isRightSide);
        if (activeSide) {
          colId = woodDominant && !crackActive ? 'new_global' : 'cross_corpus_matches';
          morphPref = woodDominant ? 'compact' : 'tall';
        } else {
          colId = 'animals';
          morphPref = 'compact';
        }
      } else {
        const isStruck = i === activeCol || i === mirrorCol;
        if (woodDominant && !crackActive) {
          colId = isStruck ? 'new_global' : 'animals';
          morphPref = 'compact';
        } else {
          colId = isStruck && crackActive ? 'cross_corpus_matches' : 'animals';
        }
      }

      const g = pickMorphGlyph(archive, colId, sideStep + i * 5, activeCollection, morphPref);
      drawSolid(g, px, cy, percCellSz, 0, 1.0, PURE_WHITE, 0.96, i > cols / 2, false);
    }

    const accentRows = [h * 0.25, h * 0.75];
    const accentCount = isPortrait ? 3 : 5;
    const accentMid = (accentCount - 1) * 0.5;
    const accentSpan = isPortrait ? w * 0.62 : Math.min(w * 0.64, minDim * 0.88);
    const beatSlot = Math.floor(directive.tempoClock * 2) % accentCount;

    for (let rIdx = 0; rIdx < accentRows.length; rIdx++) {
      const ry = accentRows[rIdx];
      const baseColId: V4CollectionId =
        rIdx === 0
          ? 'symbols'
          : hasRanges && woodPerc > 0.22
          ? 'animals'
          : 'new_global';
      for (let i = 0; i < accentCount; i++) {
        const u = i / (accentCount - 1) - 0.5;
        const ax = cx + u * accentSpan;
        const sideStep = i < accentMid ? leftPercStep : i > accentMid ? rightPercStep : percStep;
        const stepShift = i === beatSlot ? sideStep + 3 : airStep + i * 7;
        const cellCol: V4CollectionId =
          rIdx === 0 && hasRanges && (ranges?.highMelodic ?? 0) > 0.2 && i === beatSlot
            ? 'entire_corpus_highlight'
            : baseColId;
        const g = pickMorphGlyph(
          archive,
          cellCol,
          stepShift,
          activeCollection,
          rIdx === 1 && woodDominant ? 'compact' : 'neutral'
        );
        drawSolid(g, ax, ry, crownSz, 0, 1.0, PURE_WHITE, 0.92, rIdx === 1 && i % 2 === 1, false);
      }
    }
    return;
  }

  // -------------------------------------------------------------------------
  // 2. MULTI-INSTRUMENT ADAPTIVE CHORUS (Solo Voice, Solo Piano, Groove, Climax)
  //    Each instrument appears strictly when active, in its own upright stratum,
  //    at a fixed architectural size and zero rotation!
  // -------------------------------------------------------------------------
  const voiceActive = stems.voice > 0.14 || (ranges?.soloVoice ?? 0) > 0.16 || regime === 'voice_lead';
  const lowHarmonyActive =
    stems.harmony > 0.14 ||
    stems.ambient > 0.22 ||
    (ranges?.lowHarmony ?? 0) > 0.16 ||
    regime === 'harmony_bed';
  const highHarmonyActive =
    (ranges?.highHarmony ?? 0) > 0.26 ||
    stems.harmony > 0.5 ||
    (regime === 'harmony_bed' && !voiceActive && !(stems.kick > 0.14 || stems.bass > 0.18));
  const harmonyActive = lowHarmonyActive || highHarmonyActive;
  const kickActive =
    stems.kick > 0.14 ||
    stems.bass > 0.18 ||
    (hasRanges && ((ranges?.subBass ?? 0) > 0.16 || (ranges?.pitchedBass ?? 0) > 0.16));
  const percActive =
    stems.perc > 0.15 ||
    rhythm.snareHit > 0.25 ||
    (hasRanges && ((ranges?.woodPerc ?? 0) > 0.18 || (ranges?.crackPerc ?? 0) > 0.18));
  const airActive =
    stems.air > 0.14 ||
    (ranges?.airShimmer ?? 0) > 0.16 ||
    regime === 'groove' ||
    regime === 'ensemble_climax';
  const highMelodicActive = hasRanges && (ranges?.highMelodic ?? 0) > 0.2;

  const soloVoiceFocus = regime === 'voice_lead' && !kickActive && !percActive;
  const soloHarmonyFocus = regime === 'harmony_bed' && !voiceActive && !kickActive;

  // --- STRATUM A..E: NON-OVERLAPPING ARCHITECTURAL CHORUS ---
  // Track occupied harmonic/percussion zones so Stratum A vocal echoes never collide with Stratum B vessels or wings.
  const occupiedZones: Array<{ x: number; y: number; size: number }> = [];
  const hasClearance = (x: number, y: number, sz: number): boolean => {
    for (let i = 0; i < occupiedZones.length; i++) {
      const z = occupiedZones[i];
      if (Math.hypot(x - z.x, y - z.y) < (sz + z.size) * 0.52) return false;
    }
    return true;
  };

  // Emit Stratum A Hero first so placements[0] is always the lead voice glyph, then reserve Stratum B/D/F/C geometry.
  const pendingEchoDraws: Array<{
    glyph: BuiltGlyph;
    x: number;
    y: number;
    size: number;
    boost: number;
    flip: boolean;
  }> = [];

  if (voiceActive || soloHarmonyFocus) {
    const pitchStep = hasRanges
      ? quantizePitchStaff7(directive.leadPitchNorm)
      : quantizePitchRegister(directive.leadPitchNorm);
    const registerStepPx = hasRanges
      ? h * (isPortrait ? 0.035 : 0.04)
      : h * (isPortrait ? 0.045 : 0.052);
    const heroY = cy + pitchStep * registerStepPx;

    const heroCollection: V4CollectionId =
      soloHarmonyFocus && !voiceActive ? 'entire_corpus_highlight' : 'humans';
    const heroGlyph = pickMorphGlyph(
      archive,
      heroCollection,
      voiceStep + (soloHarmonyFocus ? harmonyStep : 0),
      activeCollection,
      heroCollection === 'humans' ? voiceMorphPref : 'neutral'
    );

    drawSolid(heroGlyph, cx, heroY, heroSz, 0, 1.0, PURE_WHITE, 1.02, false, false);
    occupiedZones.push({ x: cx, y: heroY, size: heroSz });

    if (voiceActive) {
      const history = directive.pitchHistory;
      const trailPairs = soloVoiceFocus ? 3 : 2;
      const stepX = Math.max(
        echoSz * 1.08,
        isPortrait ? w * 0.088 : Math.min(w * 0.065, minDim * 0.095)
      );

      if (regime === 'voice_lead' && chapter === 1) {
        for (let i = 1; i <= trailPairs; i++) {
          const histIdx = Math.max(0, history.length - 1 - i * 2);
          const histStep = hasRanges
            ? quantizePitchStaff7(history[histIdx] ?? directive.leadPitchNorm)
            : quantizePitchRegister(history[histIdx] ?? directive.leadPitchNorm);
          const dx = i * stepX + heroSz * 0.42;
          if (cx - dx < echoSz * 0.6 || cx + dx > w - echoSz * 0.6) continue;
          const diagShift = (i % 2 === 1 ? -1 : 1) * h * 0.055;
          const ty = Math.max(echoSz, Math.min(h - echoSz, cy + histStep * registerStepPx + diagShift));
          const echoG = pickMorphGlyph(
            archive,
            i === trailPairs ? 'entire_corpus_highlight' : 'humans',
            Math.max(0, voiceStep - i),
            activeCollection,
            voiceMorphPref
          );
          pendingEchoDraws.push({ glyph: echoG, x: cx - dx, y: ty, size: echoSz, boost: 0.9, flip: false });
          pendingEchoDraws.push({ glyph: echoG, x: cx + dx, y: ty, size: echoSz, boost: 0.9, flip: true });
        }
      } else if (regime === 'voice_lead' && chapter === 2) {
        const colDx = isPortrait ? w * 0.24 : Math.min(w * 0.2, minDim * 0.3);
        const colRows = [h * 0.34, h * 0.68];
        for (let rIdx = 0; rIdx < colRows.length; rIdx++) {
          const echoG = pickMorphGlyph(
            archive,
            'humans',
            Math.max(0, voiceStep - rIdx - 1),
            activeCollection,
            voiceMorphPref
          );
          pendingEchoDraws.push({ glyph: echoG, x: cx - colDx, y: colRows[rIdx], size: echoSz, boost: 0.9, flip: false });
          pendingEchoDraws.push({ glyph: echoG, x: cx + colDx, y: colRows[rIdx], size: echoSz, boost: 0.9, flip: true });
        }
        const histStep = hasRanges
          ? quantizePitchStaff7(history[Math.max(0, history.length - 3)] ?? directive.leadPitchNorm)
          : quantizePitchRegister(history[Math.max(0, history.length - 3)] ?? directive.leadPitchNorm);
        const innerDx = stepX + heroSz * 0.42;
        if (cx - innerDx >= echoSz * 0.6) {
          const innerG = pickMorphGlyph(archive, 'humans', Math.max(0, voiceStep - 3), activeCollection, voiceMorphPref);
          const iy = cy + histStep * registerStepPx;
          pendingEchoDraws.push({ glyph: innerG, x: cx - innerDx, y: iy, size: echoSz, boost: 0.9, flip: false });
          pendingEchoDraws.push({ glyph: innerG, x: cx + innerDx, y: iy, size: echoSz, boost: 0.9, flip: true });
        }
      } else {
        for (let i = 1; i <= trailPairs; i++) {
          const histIdx = Math.max(0, history.length - 1 - i * 2);
          const histStep = hasRanges
            ? quantizePitchStaff7(history[histIdx] ?? directive.leadPitchNorm)
            : quantizePitchRegister(history[histIdx] ?? directive.leadPitchNorm);
          const ty = cy + histStep * registerStepPx;
          const dx = i * stepX + heroSz * 0.42;
          if (cx - dx < echoSz * 0.6 || cx + dx > w - echoSz * 0.6) continue;
          const echoG = pickMorphGlyph(
            archive,
            'humans',
            Math.max(0, voiceStep - i),
            activeCollection,
            voiceMorphPref
          );

          pendingEchoDraws.push({ glyph: echoG, x: cx - dx, y: ty, size: echoSz, boost: 0.9, flip: false });
          pendingEchoDraws.push({ glyph: echoG, x: cx + dx, y: ty, size: echoSz, boost: 0.9, flip: true });
        }
      }
    }

    if (regime === 'ensemble_climax' && chapter === 2) {
      const sentinelDx = isPortrait ? w * 0.2 : Math.min(w * 0.16, minDim * 0.24);
      const sentinelG = pickMorphGlyph(archive, 'entire_corpus_highlight', voiceStep + 7, activeCollection, 'tall');
      drawSolid(sentinelG, cx - sentinelDx, h * 0.34, echoSz, 0, 1.0, PURE_WHITE, 0.92, false, false);
      drawSolid(sentinelG, cx + sentinelDx, h * 0.34, echoSz, 0, 1.0, PURE_WHITE, 0.92, true, false);
      occupiedZones.push({ x: cx - sentinelDx, y: h * 0.34, size: echoSz });
      occupiedZones.push({ x: cx + sentinelDx, y: h * 0.34, size: echoSz });
    }
  }

  // --- STRATUM F: CRYSTALLINE UPPER-REGISTER BELL / HARMONIC STRATUM ---
  if (highMelodicActive) {
    const slot = Math.min(2, Math.max(0, Math.round(clamp01(directive.highMelodicPitchNorm ?? 0.5) * 2)));
    const spreadFracs = isPortrait ? [0.17, 0.25, 0.33] : [0.15, 0.23, 0.31];
    const bellDx = Math.min(w * 0.38, w * spreadFracs[slot]);
    const bellY = h * 0.22;
    const bellPref: 'tall' | 'compact' | 'neutral' = richness > 0.52 ? 'tall' : 'neutral';
    const bellG = pickMorphGlyph(
      archive,
      'entire_corpus_highlight',
      highMelodicStep + slot * 3,
      activeCollection,
      bellPref
    );
    drawSolid(bellG, cx - bellDx, bellY, bellSz, 0, 1.0, PURE_WHITE, 0.94, false, false);
    drawSolid(bellG, cx + bellDx, bellY, bellSz, 0, 1.0, PURE_WHITE, 0.94, true, false);
    occupiedZones.push({ x: cx - bellDx, y: bellY, size: bellSz });
    occupiedZones.push({ x: cx + bellDx, y: bellY, size: bellSz });

    if ((ranges?.highMelodic ?? 0) > 0.42) {
      const centerBellG = pickMorphGlyph(archive, 'symbols', highMelodicStep + 5, activeCollection, bellPref);
      drawSolid(centerBellG, cx, bellY, bellSz, 0, 1.0, PURE_WHITE, 0.94, false, false);
      occupiedZones.push({ x: cx, y: bellY, size: bellSz });
    }
  }

  // --- STRATUM B: HARMONIC BED / PIANO CHORDS / PADS (Upright Paired Horizon Vessels) ---
  if (harmonyActive) {
    const baseDx = isPortrait ? w * 0.35 : Math.min(w * 0.30, minDim * 0.45);

    if (regime === 'harmony_bed' && chapter === 1) {
      const decks: Array<{ y: number; dxMult: number; sz: number; stepOff: number; pref: 'compact' | 'tall' }> = [
        { y: h * 0.62, dxMult: 0.96, sz: vesselSz, stepOff: 0, pref: 'compact' },
        { y: h * 0.38, dxMult: 1.28, sz: vesselOuterSz, stepOff: 9, pref: 'tall' },
      ];
      for (const dk of decks) {
        const dx = Math.min(w * 0.43, baseDx * dk.dxMult);
        const vesselG = pickMorphGlyph(archive, 'ships', harmonyStep + dk.stepOff, activeCollection, dk.pref);
        drawSolid(vesselG, cx - dx, dk.y, dk.sz, 0, 1.0, PURE_WHITE, 0.95, false, false);
        drawSolid(vesselG, cx + dx, dk.y, dk.sz, 0, 1.0, PURE_WHITE, 0.95, true, false);
        occupiedZones.push({ x: cx - dx, y: dk.y, size: dk.sz });
        occupiedZones.push({ x: cx + dx, y: dk.y, size: dk.sz });
      }
    } else if (regime === 'harmony_bed' && chapter === 2) {
      const tiers = [
        { y: cy, dxMult: 0.92, sz: vesselSz, off: 0, pref: 'compact' as const },
        { y: cy - h * 0.16, dxMult: 1.28, sz: vesselOuterSz, off: 9, pref: 'tall' as const },
        { y: cy + h * 0.16, dxMult: 1.28, sz: vesselOuterSz, off: 17, pref: 'compact' as const },
      ];
      for (const tr of tiers) {
        const dx = Math.min(w * 0.43, baseDx * tr.dxMult);
        const vesselG = pickMorphGlyph(archive, 'ships', harmonyStep + tr.off, activeCollection, tr.pref);
        drawSolid(vesselG, cx - dx, tr.y, tr.sz, 0, 1.0, PURE_WHITE, 0.95, false, false);
        drawSolid(vesselG, cx + dx, tr.y, tr.sz, 0, 1.0, PURE_WHITE, 0.95, true, false);
        occupiedZones.push({ x: cx - dx, y: tr.y, size: tr.sz });
        occupiedZones.push({ x: cx + dx, y: tr.y, size: tr.sz });
      }
    } else {
      const climaxCh1 = regime === 'ensemble_climax' && chapter === 1;
      const climaxCh2 = regime === 'ensemble_climax' && chapter === 2;
      const lowPref: 'tall' | 'compact' | 'neutral' =
        hasRanges && (ranges?.lowHarmony ?? 0) > (ranges?.highHarmony ?? 0) ? 'compact' : 'neutral';

      if (lowHarmonyActive) {
        const dx0 = Math.min(w * 0.41, baseDx);
        const vy0 = climaxCh1 ? cy + h * 0.04 : climaxCh2 ? cy + h * 0.06 : voiceActive ? cy + h * 0.05 : cy;
        const vessel0 = pickMorphGlyph(archive, 'ships', harmonyStep, activeCollection, lowPref);
        drawSolid(vessel0, cx - dx0, vy0, vesselSz, 0, 1.0, PURE_WHITE, 0.95, false, false);
        drawSolid(vessel0, cx + dx0, vy0, vesselSz, 0, 1.0, PURE_WHITE, 0.95, true, false);
        occupiedZones.push({ x: cx - dx0, y: vy0, size: vesselSz });
        occupiedZones.push({ x: cx + dx0, y: vy0, size: vesselSz });
      }

      if (highHarmonyActive) {
        // Place upper-gallery ships cleanly inward of the outer percussion wings
        const dx1 = Math.min(w * 0.28, baseDx * (climaxCh1 ? 0.64 : 0.7));
        const vy1 = climaxCh1 ? cy - h * 0.19 : cy - h * 0.16;
        const vessel1 = pickMorphGlyph(
          archive,
          'ships',
          harmonyStep + 9,
          activeCollection,
          hasRanges ? 'tall' : 'neutral'
        );
        drawSolid(vessel1, cx - dx1, vy1, vesselOuterSz, 0, 1.0, PURE_WHITE, 0.95, false, false);
        drawSolid(vessel1, cx + dx1, vy1, vesselOuterSz, 0, 1.0, PURE_WHITE, 0.95, true, false);
        occupiedZones.push({ x: cx - dx1, y: vy1, size: vesselOuterSz });
        occupiedZones.push({ x: cx + dx1, y: vy1, size: vesselOuterSz });
      }
    }
  }

  // --- STRATUM C: SUB-KICK & BASS FOUNDATION (Upright Grounded Beasts + 3-Step Bass Ledger) ---
  if (kickActive) {
    const baseY = isPortrait ? h * 0.8 : h * 0.81;
    const subActive = !hasRanges || (ranges?.subBass ?? 0) > 0.12 || stems.kick > 0.14;
    if (subActive) {
      const beastG = pickMorphGlyph(
        archive,
        'animals',
        kickStep + Math.floor(bassStep * 0.5),
        activeCollection,
        bassMorphPref
      );
      drawSolid(beastG, cx, baseY, baseSz, 0, 1.0, PURE_WHITE, 0.98, kickStep % 4 === 2, false);
      occupiedZones.push({ x: cx, y: baseY, size: baseSz });
    }

    const bassFlankActive =
      stems.bass > 0.24 ||
      (ranges?.pitchedBass ?? 0) > 0.2 ||
      regime === 'groove' ||
      regime === 'ensemble_climax';
    if (bassFlankActive) {
      const wideFlank = regime === 'ensemble_climax' && chapter === 1;
      const bDx = isPortrait
        ? w * (wideFlank ? 0.31 : 0.28)
        : Math.min(w * (wideFlank ? 0.29 : 0.25), minDim * (wideFlank ? 0.41 : 0.36));
      const bassStep3 =
        hasRanges && (directive.bassVoicing ?? 0) > 0.35
          ? Math.round(clamp01(directive.bassPitchNorm ?? rhythm.bassPitch ?? 0.45) * 2) - 1
          : 0;
      const bassY = baseY - bassStep3 * h * 0.022;
      const bassG = pickMorphGlyph(archive, 'new_global', bassStep + 4, activeCollection, bassMorphPref);
      drawSolid(bassG, cx - bDx, bassY, bassFlankSz, 0, 1.0, PURE_WHITE, 0.92, false, false);
      drawSolid(bassG, cx + bDx, bassY, bassFlankSz, 0, 1.0, PURE_WHITE, 0.92, true, false);
      occupiedZones.push({ x: cx - bDx, y: bassY, size: bassFlankSz });
      occupiedZones.push({ x: cx + bDx, y: bassY, size: bassFlankSz });
    }
  }

  // --- STRATUM D: PERCUSSION / SNARE / CLAP WINGS (Stereo Antiphony & Wood vs Crack) ---
  if (percActive) {
    const wingDx = Math.min(w * 0.44, isPortrait ? w * 0.39 : minDim * 0.60);
    const wingRows = regime === 'ensemble_climax' || stems.perc > 0.55 ? 2 : 1;
    const flipPol = percStep % 2 === 1;
    const hasStereoWalks =
      hasRanges || directive.leftChoirWalk !== undefined || directive.rightChoirWalk !== undefined;

    if (!hasStereoWalks) {
      const [twinL, twinR] = pickTwinPair(archive, percStep, activeCollection);
      for (let row = 0; row < wingRows; row++) {
        const wy = row === 0 ? h * 0.32 : h * 0.68;
        const gL =
          row === 0
            ? twinL
            : pickBoldGlyph(archive, 'cross_corpus_matches', percStep * 2 + 3, activeCollection);
        const gR = row === 0 ? twinR : gL;

        drawSolid(gL, cx - wingDx, wy, wingSz, 0, 1.0, PURE_WHITE, 0.95, flipPol, false);
        drawSolid(gR, cx + wingDx, wy, wingSz, 0, 1.0, PURE_WHITE, 0.95, !flipPol, false);
        occupiedZones.push({ x: cx - wingDx, y: wy, size: wingSz });
        occupiedZones.push({ x: cx + wingDx, y: wy, size: wingSz });
      }
    } else {
      const woodOnly =
        hasRanges && (ranges?.woodPerc ?? 0) > (ranges?.crackPerc ?? 0) * 1.18 && (ranges?.crackPerc ?? 0) < 0.22;
      const climaxCh1 = regime === 'ensemble_climax' && chapter === 1;
      for (let row = 0; row < wingRows; row++) {
        const wy = row === 0 ? (climaxCh1 ? h * 0.28 : h * 0.32) : climaxCh1 ? h * 0.64 : h * 0.68;
        const rowCol: V4CollectionId =
          row === 0
            ? woodOnly
              ? 'new_global'
              : 'cross_corpus_matches'
            : (ranges?.woodPerc ?? 0) > 0.2
            ? 'animals'
            : 'cross_corpus_matches';
        const gL = pickMorphGlyph(
          archive,
          rowCol,
          leftPercStep * 2 + row * 3,
          activeCollection,
          woodOnly ? 'compact' : 'neutral'
        );
        const gR = pickMorphGlyph(
          archive,
          rowCol,
          rightPercStep * 2 + 1 + row * 3,
          activeCollection,
          woodOnly ? 'compact' : 'neutral'
        );

        drawSolid(gL, cx - wingDx, wy, wingSz, 0, 1.0, PURE_WHITE, 0.95, flipPol, false);
        drawSolid(gR, cx + wingDx, wy, wingSz, 0, 1.0, PURE_WHITE, 0.95, !flipPol, false);
        occupiedZones.push({ x: cx - wingDx, y: wy, size: wingSz });
        occupiedZones.push({ x: cx + wingDx, y: wy, size: wingSz });
      }

      if (antiphonySide !== 0) {
        const activeSideStep = antiphonySide < 0 ? leftPercStep : rightPercStep;
        const callG = pickMorphGlyph(
          archive,
          woodOnly ? 'new_global' : 'cross_corpus_matches',
          activeSideStep * 2 + 7,
          activeCollection,
          'tall'
        );
        const callX = cx + antiphonySide * wingDx;
        const callY = isPortrait ? h * 0.44 : h * 0.5;
        drawSolid(
          callG,
          callX,
          callY,
          wingSz,
          0,
          1.0,
          PURE_WHITE,
          0.96,
          antiphonySide > 0,
          false
        );
        occupiedZones.push({ x: callX, y: callY, size: wingSz });
      }
    }
  }

  // Emit Stratum A vocal contour echoes only where they have clean clearance from vessels, wings, & prior echoes
  for (let i = 0; i < pendingEchoDraws.length; i++) {
    const e = pendingEchoDraws[i];
    if (!hasClearance(e.x, e.y, e.size)) continue;
    drawSolid(e.glyph, e.x, e.y, e.size, 0, 1.0, PURE_WHITE, e.boost, e.flip, false);
    occupiedZones.push({ x: e.x, y: e.y, size: e.size });
  }

  // --- STRATUM E: HIGH AIR / HI-HATS / CYMBALS CROWN (Upright Horizontal Tempo Frieze) ---
  if (airActive) {
    const crownCount = stems.air > 0.45 || regime === 'ensemble_climax' ? 5 : 3;
    const halfW = isPortrait ? w * 0.34 : Math.min(w * 0.33, minDim * 0.46);
    const crownY = isPortrait ? h * 0.14 : h * 0.135;
    const climaxCh2 = regime === 'ensemble_climax' && chapter === 2;

    for (let i = 0; i < crownCount; i++) {
      const u = (i / (crownCount - 1)) * 2 - 1;
      const ax = cx + u * halfW;
      const crownCol: V4CollectionId =
        climaxCh2 && i % 2 === 1 ? 'entire_corpus_highlight' : 'symbols';
      const symG = pickMorphGlyph(archive, crownCol, airStep + i * 7, activeCollection, 'neutral');

      drawSolid(symG, ax, crownY, crownSz, 0, 1.0, PURE_WHITE, 0.92, false, false);
    }
  }
}

/**
 * Helper to collect placements from `drawAdaptiveEnsembleScene` as `ArchivePlacement[]`
 * for unit testing and deterministic verification.
 */
export function buildAdaptiveEnsemblePlacements(
  w: number,
  h: number,
  archive: PetroglyphArchive,
  directive: AdaptiveDirectiveCompat,
  rhythm: RhythmSyncState,
  userScale = 1.0,
  playing = true,
  activeCollection: ArchiveCollectionId = 'all'
): ArchivePlacement[] {
  const out: ArchivePlacement[] = [];
  let key = 0;
  drawAdaptiveEnsembleScene(
    w,
    h,
    Math.min(w, h),
    archive,
    directive,
    rhythm,
    userScale,
    playing,
    activeCollection,
    (glyph, x, y, size, rot, _alpha, _rgb, _boost, flip = false) => {
      out.push({ key: key++, glyph, x, y, size, rot, flip, shade: 255 });
    }
  );
  return out;
}
