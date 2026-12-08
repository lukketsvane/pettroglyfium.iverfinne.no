import type {
  ArchiveCollectionId,
  BuiltGlyph,
  PetroglyphArchive,
  V4CollectionId,
} from '../audio/petroglyphLib';
import type { AdaptiveAudioDirective } from '../audio/adaptiveAudio';
import type { RhythmSyncState } from '../types/mastering';
import type { ArchivePlacement } from './archiveViewMorph';

const PURE_WHITE = '255,255,255';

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
  const clamped = Math.max(0, Math.min(1, pitchNorm));
  return Math.round((0.5 - clamped) * 4); // -2 (high) .. +2 (low)
}

/**
 * Universal Source-Adaptive Instrument Chorus ("Living Instrument Chorus").
 *
 * Strict architectural discipline:
 *   - ZERO audio-driven enlarging, pulsing, or scaling (every role has a fixed architectural size).
 *   - ZERO rotation, tilting, swaying, or spinning (`rot = 0` on every carving).
 *   - 100% pure crisp `#FFFFFF` visibility on `#000000`.
 *
 * Directly embodies every active musical voice, instrument, rhythm, and tempo through:
 *   1. Exact stem presence (each instrument layer appears ONLY when that instrument is actually sounding).
 *   2. Discrete onset & tempo-locked carving transitions (nearest-neighbor archive steps advance strictly on real note/chord/drum attacks).
 *   3. Quantized musical register lanes (lead voice/horn moves cleanly across 5 pitch-register steps + leaves a crisp horizontal melodic contour frieze).
 *   4. Dedicated architectural zones for every instrument family:
 *        - Upper Crown: High Air / Hi-Hats / Cymbals (`symbols`)
 *        - Upper Wings: Percussion / Handclaps / Woodblocks / Snares (`cross_corpus_matches`)
 *        - Center Staff: Lead Voice / Sax / Horn / Melody (`humans`) + Melodic Pitch Contour Frieze
 *        - Horizon Flanks: Piano Chords / Harmony Bed / Pads (`ships`)
 *        - Lower Foundation: Sub-Kick & Deep Bass (`animals` + `new_global`)
 */
export function drawAdaptiveEnsembleScene(
  w: number,
  h: number,
  minDim: number,
  archive: PetroglyphArchive,
  directive: AdaptiveAudioDirective,
  rhythm: RhythmSyncState,
  userScale: number,
  playing: boolean,
  activeCollection: ArchiveCollectionId,
  drawSolid: EmitAdaptivePlacementFn
): void {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const isPortrait = h > w * 1.05;
  const stems = directive.stems;
  const regime = directive.regime;

  // Fixed, harmonious architectural glyph sizes (NEVER scaled or pulsed by audio envelopes!)
  const heroSz = minDim * (isPortrait ? 0.21 : 0.22) * userScale;
  const echoSz = minDim * (isPortrait ? 0.088 : 0.095) * userScale;
  const vesselSz = minDim * (isPortrait ? 0.145 : 0.155) * userScale;
  const vesselOuterSz = minDim * (isPortrait ? 0.105 : 0.112) * userScale;
  const baseSz = minDim * (isPortrait ? 0.15 : 0.16) * userScale;
  const bassFlankSz = minDim * (isPortrait ? 0.105 : 0.112) * userScale;
  const wingSz = minDim * (isPortrait ? 0.112 : 0.12) * userScale;
  const crownSz = minDim * (isPortrait ? 0.085 : 0.092) * userScale;
  const percCellSz = minDim * (isPortrait ? 0.115 : 0.125) * userScale;

  // Discrete onset-driven step indices (carvings morph cleanly on musical events, never jittering)
  const voiceStep = Math.floor(directive.voiceWalk);
  const harmonyStep = Math.floor(directive.harmonyWalk);
  const percStep = Math.floor(directive.percWalk);
  const kickStep = Math.floor(directive.kickWalk);
  const bassStep = Math.floor(directive.bassWalk);
  const airStep = Math.floor(directive.airWalk);

  // -------------------------------------------------------------------------
  // 0. STANDBY / PAUSED / DEEP STILLNESS -> Calm, Poised 5-Part Archival Totem
  // -------------------------------------------------------------------------
  const totalEnergy =
    stems.voice + stems.harmony + stems.perc + stems.kick + stems.bass + stems.air + stems.ambient;
  if (!playing || (regime === 'stillness' && totalEnergy < 0.08)) {
    // Central upright human figure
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

    // Paired horizon ships (exact bilateral symmetry)
    const hDx = isPortrait ? w * 0.31 : Math.min(w * 0.29, minDim * 0.42);
    const vessel = pickBoldGlyph(archive, 'ships', harmonyStep + 4, activeCollection);
    drawSolid(vessel, cx - hDx, cy, vesselSz, 0, 1.0, PURE_WHITE, 0.95, false, false);
    drawSolid(vessel, cx + hDx, cy, vesselSz, 0, 1.0, PURE_WHITE, 0.95, true, false);

    // Grounded lower animal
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

    // Upper 3-symbol horizontal crown
    const crownY = isPortrait ? h * 0.18 : h * 0.16;
    const crownSpread = isPortrait ? w * 0.24 : minDim * 0.3;
    for (let i = -1; i <= 1; i++) {
      const sym = pickBoldGlyph(archive, 'symbols', airStep + i * 7 + 2, activeCollection);
      drawSolid(sym, cx + i * crownSpread, crownY, crownSz, 0, 1.0, PURE_WHITE, 0.92, false, false);
    }

    // Lower bilateral percussion twin pair
    const [twinL, twinR] = pickTwinPair(archive, percStep + 1, activeCollection);
    const wingX = isPortrait ? w * 0.33 : Math.min(w * 0.35, minDim * 0.52);
    const wingY = h * 0.73;
    drawSolid(twinL, cx - wingX, wingY, wingSz, 0, 1.0, PURE_WHITE, 0.92, false, false);
    drawSolid(twinR, cx + wingX, wingY, wingSz, 0, 1.0, PURE_WHITE, 0.92, true, false);
    return;
  }

  // -------------------------------------------------------------------------
  // 1. PURE PERCUSSION / HANDCLAP / WOODBLOCK REGIME
  //    Crisp upright symmetrical striker frieze (ZERO rotation, ZERO pulsing!)
  //    Steps through active percussion columns strictly with live tempo & hits.
  // -------------------------------------------------------------------------
  if (regime === 'percussion') {
    const cols = isPortrait ? 5 : 7;
    const padX = isPortrait ? w * 0.12 : w * 0.14;
    const spanW = w - padX * 2;
    const activeCol = Math.abs(percStep) % cols;
    const mirrorCol = cols - 1 - activeCol;

    // Central upright striker frieze (steps carving form on every clap/woodblock/snare)
    for (let i = 0; i < cols; i++) {
      const u = i / (cols - 1);
      const px = padX + u * spanW;
      const isStruck = i === activeCol || i === mirrorCol;
      const colId: V4CollectionId = isStruck ? 'cross_corpus_matches' : 'animals';
      const g = pickBoldGlyph(archive, colId, percStep + i * 5, activeCollection);
      drawSolid(g, px, cy, percCellSz, 0, 1.0, PURE_WHITE, 0.96, i > cols / 2, false);
    }

    // Upper & lower tempo subdivision rows (strictly upright, fixed size)
    const accentRows = [h * 0.25, h * 0.75];
    const accentCount = isPortrait ? 3 : 5;
    const accentSpan = isPortrait ? w * 0.62 : Math.min(w * 0.64, minDim * 0.88);
    const beatSlot = Math.floor(directive.tempoClock * 2) % accentCount;

    for (let rIdx = 0; rIdx < accentRows.length; rIdx++) {
      const ry = accentRows[rIdx];
      const colId: V4CollectionId = rIdx === 0 ? 'symbols' : 'new_global';
      for (let i = 0; i < accentCount; i++) {
        const u = i / (accentCount - 1) - 0.5;
        const ax = cx + u * accentSpan;
        const stepShift = i === beatSlot ? percStep + 3 : airStep + i * 7;
        const g = pickBoldGlyph(archive, colId, stepShift, activeCollection);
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
  const voiceActive = stems.voice > 0.14 || regime === 'voice_lead';
  const harmonyActive = stems.harmony > 0.14 || stems.ambient > 0.22 || regime === 'harmony_bed';
  const kickActive = stems.kick > 0.14 || stems.bass > 0.18;
  const percActive = stems.perc > 0.15 || rhythm.snareHit > 0.25;
  const airActive = stems.air > 0.14 || regime === 'groove' || regime === 'ensemble_climax';

  const soloVoiceFocus = regime === 'voice_lead' && !kickActive && !percActive;
  const soloHarmonyFocus = regime === 'harmony_bed' && !voiceActive && !kickActive;

  // --- STRATUM A: LEAD VOICE / SAX / HORN / MELODY (Quantized Pitch Register + Contour Frieze) ---
  if (voiceActive || soloHarmonyFocus) {
    const pitchStep = quantizePitchRegister(directive.leadPitchNorm); // -2..+2
    const registerStepPx = h * (isPortrait ? 0.045 : 0.052);
    const heroY = cy + pitchStep * registerStepPx;

    const heroCollection: V4CollectionId =
      soloHarmonyFocus && !voiceActive ? 'entire_corpus_highlight' : 'humans';
    const heroGlyph = pickBoldGlyph(
      archive,
      heroCollection,
      voiceStep + (soloHarmonyFocus ? harmonyStep : 0),
      activeCollection
    );

    drawSolid(heroGlyph, cx, heroY, heroSz, 0, 1.0, PURE_WHITE, 1.02, false, false);

    // Melodic Pitch-Contour Frieze: crisp horizontal sequence of upright echoes tracing the phrase
    if (voiceActive) {
      const history = directive.pitchHistory;
      const trailPairs = soloVoiceFocus ? 3 : 2;
      const stepX = isPortrait ? w * 0.115 : Math.min(w * 0.095, minDim * 0.145);
      for (let i = 1; i <= trailPairs; i++) {
        const histIdx = Math.max(0, history.length - 1 - i * 2);
        const histStep = quantizePitchRegister(history[histIdx] ?? directive.leadPitchNorm);
        const ty = cy + histStep * registerStepPx;
        const dx = i * stepX + heroSz * 0.42;
        if (cx - dx < echoSz * 0.6 || cx + dx > w - echoSz * 0.6) continue;
        const echoG = pickBoldGlyph(archive, 'humans', Math.max(0, voiceStep - i), activeCollection);

        drawSolid(echoG, cx - dx, ty, echoSz, 0, 1.0, PURE_WHITE, 0.9, false, false);
        drawSolid(echoG, cx + dx, ty, echoSz, 0, 1.0, PURE_WHITE, 0.9, true, false);
      }
    }
  }

  // --- STRATUM B: HARMONIC BED / PIANO CHORDS / PADS (Upright Paired Horizon Vessels) ---
  if (harmonyActive) {
    const vesselTiers = soloHarmonyFocus || stems.harmony > 0.5 ? 2 : 1;
    const baseDx = isPortrait ? w * 0.31 : Math.min(w * 0.3, minDim * 0.44);

    for (let tier = 0; tier < vesselTiers; tier++) {
      const dx = Math.min(w * 0.43, baseDx * (tier === 0 ? 1.0 : 1.32));
      const vy = tier === 0 ? cy : cy - h * 0.17;
      const sz = tier === 0 ? vesselSz : vesselOuterSz;
      const vesselG = pickBoldGlyph(archive, 'ships', harmonyStep + tier * 9, activeCollection);

      drawSolid(vesselG, cx - dx, vy, sz, 0, 1.0, PURE_WHITE, 0.95, false, false);
      drawSolid(vesselG, cx + dx, vy, sz, 0, 1.0, PURE_WHITE, 0.95, true, false);
    }
  }

  // --- STRATUM C: SUB-KICK & BASS FOUNDATION (Upright Grounded Beasts) ---
  if (kickActive) {
    const baseY = isPortrait ? h * 0.8 : h * 0.81;
    const beastG = pickBoldGlyph(archive, 'animals', kickStep + Math.floor(bassStep * 0.5), activeCollection);

    drawSolid(beastG, cx, baseY, baseSz, 0, 1.0, PURE_WHITE, 0.98, kickStep % 4 === 2, false);

    if (stems.bass > 0.24 || regime === 'groove' || regime === 'ensemble_climax') {
      const bDx = isPortrait ? w * 0.28 : Math.min(w * 0.25, minDim * 0.36);
      const bassG = pickBoldGlyph(archive, 'new_global', bassStep + 4, activeCollection);
      drawSolid(bassG, cx - bDx, baseY, bassFlankSz, 0, 1.0, PURE_WHITE, 0.92, false, false);
      drawSolid(bassG, cx + bDx, baseY, bassFlankSz, 0, 1.0, PURE_WHITE, 0.92, true, false);
    }
  }

  // --- STRATUM D: PERCUSSION / SNARE / CLAP WINGS (Mirrored Upright Cross-Corpus Twins) ---
  if (percActive) {
    const [twinL, twinR] = pickTwinPair(archive, percStep, activeCollection);
    const wingDx = Math.min(w * 0.42, isPortrait ? w * 0.35 : minDim * 0.54);
    const wingRows = regime === 'ensemble_climax' || stems.perc > 0.55 ? 2 : 1;
    const flipPol = percStep % 2 === 1;

    for (let row = 0; row < wingRows; row++) {
      const wy = row === 0 ? h * 0.32 : h * 0.68;
      const gL =
        row === 0
          ? twinL
          : pickBoldGlyph(archive, 'cross_corpus_matches', percStep * 2 + 3, activeCollection);
      const gR = row === 0 ? twinR : gL;

      drawSolid(gL, cx - wingDx, wy, wingSz, 0, 1.0, PURE_WHITE, 0.95, flipPol, false);
      drawSolid(gR, cx + wingDx, wy, wingSz, 0, 1.0, PURE_WHITE, 0.95, !flipPol, false);
    }
  }

  // --- STRATUM E: HIGH AIR / HI-HATS / CYMBALS CROWN (Upright Horizontal Tempo Frieze) ---
  if (airActive) {
    const crownCount = stems.air > 0.45 || regime === 'ensemble_climax' ? 5 : 3;
    const halfW = isPortrait ? w * 0.34 : Math.min(w * 0.33, minDim * 0.46);
    const crownY = isPortrait ? h * 0.14 : h * 0.135;

    for (let i = 0; i < crownCount; i++) {
      const u = (i / (crownCount - 1)) * 2 - 1;
      const ax = cx + u * halfW;
      const symG = pickBoldGlyph(archive, 'symbols', airStep + i * 7, activeCollection);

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
  directive: AdaptiveAudioDirective,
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
