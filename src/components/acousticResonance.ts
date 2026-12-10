import type { AdaptiveAudioDirective } from '../audio/adaptiveAudio';
import { clamp } from '../audio/dspMath';
import type {
  ArchiveCollectionId,
  BuiltGlyph,
  PetroglyphArchive,
} from '../audio/petroglyphLib';
import { relatedArchiveGlyph, silhouetteDescriptor } from './archiveMorphology';
import type { ArchivePlacement } from './archiveViewMorph';

/**
 * Compact cached morphological acoustic profile for any archive glyph:
 * - `roundWeight`: affinity for percussive/kick strikes (solar wheels, cup-marks, rosettes)
 * - `wideWeight`: affinity for bass/harmonic swells (longships, horizon processions, sledges)
 * - `uprightWeight`: affinity for vocal/high-melodic phrases (adorants, shamans, stags, spears)
 */
export interface GlyphTimbreAffinity {
  roundWeight: number;
  wideWeight: number;
  uprightWeight: number;
}

const affinityCache = new WeakMap<BuiltGlyph, GlyphTimbreAffinity>();

export function getGlyphTimbreAffinity(glyph: BuiltGlyph): GlyphTimbreAffinity {
  const cached = affinityCache.get(glyph);
  if (cached) return cached;

  const desc = silhouetteDescriptor(glyph.contours);
  const logAspect = Number.isFinite(desc[144]) ? desc[144] : 0; // >0 horizontal, <0 vertical
  const logContours = Number.isFinite(desc[145]) ? desc[145] : 0.69;

  // Measure radial symmetry across the 12x12 occupancy grid around center
  let radialMass = 0;
  let totalMass = 0;
  for (let gy = 0; gy < 12; gy++) {
    const dy = gy - 5.5;
    for (let gx = 0; gx < 12; gx++) {
      const v = desc[gy * 12 + gx];
      if (v <= 0) continue;
      totalMass += v;
      const dx = gx - 5.5;
      const r = Math.hypot(dx, dy);
      if (r >= 2.1 && r <= 5.4) radialMass += v;
    }
  }
  const ringShare = totalMass > 0.05 ? radialMass / totalMass : 0.4;
  const aspectSquareness = Math.exp(-Math.abs(logAspect) * 2.1);

  const rawRound = clamp(aspectSquareness * (0.45 + 0.55 * ringShare) * (0.8 + 0.25 * logContours), 0.08, 1.2);
  const rawWide = clamp(0.18 + Math.max(0, logAspect) * 1.15, 0.08, 1.35);
  const rawUpright = clamp(0.22 + Math.max(0, -logAspect) * 1.15 + (1 - ringShare) * 0.28, 0.08, 1.35);
  const sum = rawRound + rawWide + rawUpright;

  const affinity: GlyphTimbreAffinity = {
    roundWeight: rawRound / sum,
    wideWeight: rawWide / sum,
    uprightWeight: rawUpright / sum,
  };
  affinityCache.set(glyph, affinity);
  return affinity;
}

/**
 * Applies polyphonic pitch-register, binaural L/R stereo antiphony, and 147-D silhouette-to-instrument
 * chalk luminance resonance across ANY petroglyph view while preserving 100% zero-drift stillness
 * when paused or during silent musical breaks.
 */
export function applyPolyphonicChalkResonance(
  forms: readonly ArchivePlacement[],
  w: number,
  h: number,
  directive: AdaptiveAudioDirective,
  playing: boolean,
  strength = 1
): ArchivePlacement[] {
  if (!playing || forms.length === 0 || strength <= 0.01) {
    return forms as ArchivePlacement[];
  }

  const stems = directive.stems;
  const ranges = directive.ranges;
  const kick = clamp(Math.max(stems.kick, ranges?.subBass ?? 0), 0, 1);
  const bass = clamp(Math.max(stems.bass, ranges?.pitchedBass ?? 0), 0, 1);
  const harmony = clamp(
    Math.max(stems.harmony, ((ranges?.lowHarmony ?? 0) + (ranges?.highHarmony ?? 0)) * 0.55),
    0,
    1
  );
  const voice = clamp(Math.max(stems.voice, ranges?.soloVoice ?? 0), 0, 1);
  const highMel = clamp(ranges?.highMelodic ?? stems.voice * 0.7, 0, 1);
  const perc = clamp(
    Math.max(stems.perc, Math.max(ranges?.crackPerc ?? 0, ranges?.woodPerc ?? 0)),
    0,
    1
  );
  const air = clamp(Math.max(stems.air, ranges?.airShimmer ?? 0), 0, 1);

  const totalEnergy =
    kick * 0.28 + bass * 0.18 + harmony * 0.14 + voice * 0.22 + highMel * 0.12 + perc * 0.2 + air * 0.1;

  // Immediate archival stillness during silent musical breaks — zero fake shimmer
  if (totalEnergy < 0.032) {
    return forms as ArchivePlacement[];
  }

  // Smooth engagement ramp across [0.032 .. 0.16] so entrances never snap harshly
  const engage = clamp(((totalEnergy - 0.032) / 0.128) * clamp(strength, 0, 1.5), 0, 1);
  const safeW = Math.max(1, w);
  const safeH = Math.max(1, h);

  // Lead pitch horizon: low register (0) -> lower granite (ny=0.78), soaring high (1) -> upper sky (ny=0.18)
  const pitchNorm = clamp(directive.leadPitchNorm ?? 0.5, 0, 1);
  const voiceHorizonY = 0.8 - pitchNorm * 0.62;
  const stereoBias = clamp(
    (directive.transientPan ?? directive.stereoPan) * 0.75 + (directive.antiphonySide ?? 0) * 0.35,
    -1,
    1
  );
  const beatFlash = clamp(directive.tempoBeatPulse, 0, 1);
  const tempoLock = clamp(directive.tempoConfidence ?? 0, 0, 1);
  const beatPhase = clamp(directive.beatPhase ?? 0, 0, 1);
  const beatWaveAmp = tempoLock * clamp(kick * 0.52 + perc * 0.36 + beatFlash * 0.44, 0, 1);

  const out = new Array<ArchivePlacement>(forms.length);
  for (let i = 0; i < forms.length; i++) {
    const f = forms[i];
    const baseShade = f.shade ?? 255;
    if (baseShade <= 44 || f.size <= 0.35) {
      out[i] = f;
      continue;
    }

    const nx = clamp(f.x / safeW, 0, 1) * 2 - 1; // -1 west .. +1 east
    const ny = clamp(f.y / safeH, 0, 1); // 0 sky .. 1 deep earth
    const nr = Math.min(1.4, Math.hypot(nx, ny * 2 - 1)); // 0 core .. 1.4 corner

    // 1. Vertical frequency-register coupling + radial tempo-locked beat wavefront on the rock face
    const lowZone = clamp(1 - Math.abs(ny - 0.84) / 0.44, 0, 1);
    const midZone = clamp(1 - Math.abs(ny - 0.52) / 0.42, 0, 1);
    const voiceZone = Math.exp(-Math.pow((ny - voiceHorizonY) / 0.24, 2));
    const skyZone = clamp(1 - ny / 0.46, 0, 1);
    const coreZone = clamp(1 - nr / 0.65, 0, 1);
    const beatWave = beatWaveAmp * (0.5 + 0.5 * Math.cos(Math.PI * 2 * (nr * 0.68 - beatPhase)));

    const spatialDrive =
      lowZone * (kick * 0.56 + bass * 0.52) +
      midZone * (harmony * 0.52 + perc * 0.34) +
      voiceZone * (voice * 0.86 + highMel * 0.34) +
      skyZone * (highMel * 0.56 + air * 0.62) +
      coreZone * (kick * 0.44 + beatFlash * 0.32) +
      beatWave * 0.38;

    // 2. Morphological 147-D silhouette-to-instrument affinity
    const aff = getGlyphTimbreAffinity(f.glyph);
    const timbreDrive =
      aff.roundWeight * (kick * 0.92 + perc * 0.72 + beatFlash * 0.35) +
      aff.wideWeight * (bass * 0.88 + harmony * 0.74) +
      aff.uprightWeight * (voice * 0.92 + highMel * 0.68 + perc * 0.28);

    // 3. Binaural Left / Right stereo call-and-response across western vs eastern stone faces
    const stereoGain = clamp(1 + nx * stereoBias * 0.52, 0.48, 1.52);

    const combinedDrive = clamp((spatialDrive * 0.5 + timbreDrive * 0.52) * stereoGain, 0, 1.35);

    const articulatedFactor = clamp(0.48 + combinedDrive * 0.5, 0.46, 1.06);
    const factor = 1 * (1 - engage) + articulatedFactor * engage;
    const nextShade = Math.round(clamp(baseShade * factor, 44, 255));

    out[i] = nextShade === baseShade ? f : { ...f, shade: nextShade };
  }

  return out;
}

const lineageMemo = new WeakMap<PetroglyphArchive, Map<string, BuiltGlyph>>();

function stepArchiveLineageGlyph(
  archive: PetroglyphArchive,
  glyph: BuiltGlyph,
  lineageSteps: number,
  activeCollection: ArchiveCollectionId
): BuiltGlyph {
  if (lineageSteps === 0) return glyph;
  const startIdx = glyph.archiveIndex;
  if (startIdx === undefined || startIdx < 0 || archive.count < 2) return glyph;

  let store = lineageMemo.get(archive);
  if (!store) {
    store = new Map();
    lineageMemo.set(archive, store);
  }
  const key = `${activeCollection}:${startIdx}:${lineageSteps}`;
  const hit = store.get(key);
  if (hit) return hit;

  let cur = startIdx;
  const count = Math.min(8, Math.abs(lineageSteps));
  const dir = lineageSteps >= 0 ? 1 : 2;
  for (let s = 1; s <= count; s++) {
    cur = relatedArchiveGlyph(archive, cur, s * dir + (lineageSteps < 0 ? 1 : 0));
  }
  if (activeCollection !== 'all' && typeof archive.resolveInCollection === 'function') {
    cur = archive.resolveInCollection(cur, activeCollection);
  }
  const resolved = archive.getGlyph(cur);
  if (store.size > 10000) store.clear();
  store.set(key, resolved);
  return resolved;
}

/**
 * Applies tactile 3-finger horizontal (`lineagePan`) and 3-finger vertical (`carvingScale`)
 * sculptural transformations directly to rendered placements while preserving full-screen framing:
 * - `lineagePan` (3-finger horizontal): walks every carving smoothly through its 147-D archaeological
 *   relatives in place (works identically whether audio is playing or paused!).
 * - `carvingScale` (3-finger vertical): sculpts each carving's local calibre & chisel weight (`0.68..1.38`)
 *   around its own anchor without zooming the camera off-screen.
 */
export function sculptPlacementsWithThreeFingerControls(
  forms: readonly ArchivePlacement[],
  archive: PetroglyphArchive | null,
  lineagePan: number,
  carvingScale: number,
  w: number,
  h: number,
  activeCollection: ArchiveCollectionId = 'all'
): ArchivePlacement[] {
  const lineageStep = Math.round(lineagePan);
  const scale = clamp(carvingScale, 0.68, 1.38);
  if (forms.length === 0 || (lineageStep === 0 && Math.abs(scale - 1) < 0.004)) {
    return forms as ArchivePlacement[];
  }

  const maxAllowedSize = Math.min(w, h) * 0.92;
  const out = new Array<ArchivePlacement>(forms.length);
  for (let i = 0; i < forms.length; i++) {
    const f = forms[i];
    if (f.size <= 0.35) {
      out[i] = f;
      continue;
    }
    const glyph =
      archive && lineageStep !== 0
        ? stepArchiveLineageGlyph(archive, f.glyph, lineageStep, activeCollection)
        : f.glyph;
    const nextSize = clamp(f.size * scale, 1.2, Math.max(f.size, maxAllowedSize));
    const margin = Math.min(20, nextSize * 0.22);
    const x = scale > 1.02 ? clamp(f.x, margin, Math.max(margin, w - margin)) : f.x;
    const y = scale > 1.02 ? clamp(f.y, margin, Math.max(margin, h - margin)) : f.y;
    const hollowWeight =
      f.hollow && f.hollowWeight !== undefined ? clamp(f.hollowWeight * scale, 0.6, 2.2) : f.hollowWeight;

    out[i] = {
      ...f,
      glyph,
      x,
      y,
      size: nextSize,
      ...(hollowWeight !== undefined ? { hollowWeight } : {}),
    };
  }
  return out;
}
