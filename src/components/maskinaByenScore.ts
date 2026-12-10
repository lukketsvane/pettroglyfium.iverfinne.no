import type { ArchiveCollectionId } from '../audio/petroglyphLib';
import type { MusicalRegime, PetroglyphSceneComposition } from '../types/mastering';
import type { AcousticScaleTier, DominantStemName } from '../audio/adaptiveAudio';
import { clamp } from '../audio/dspMath';
import { MASKINA_BYEN_ANALYSIS } from '../audio/maskinaByenAnalysis';

export const MASKINA_BYEN_TRACK_ID = 'maskina-byen-svarar';
export const MASKINA_BYEN_DURATION = 1200.039184;

export type MaskinaByenActId = 'Act I' | 'Act II' | 'Act III' | 'Act IV' | 'Act V';

export interface MaskinaByenCue {
  at: number;
  act: MaskinaByenActId;
  label: string;
  composition: PetroglyphSceneComposition;
  collection: ArchiveCollectionId;
  /** Energy multiplier shaping kinetic responsiveness (0.55 .. 1.45) */
  energy: number;
  /** Gentle architectural camera zoom poise (0.94 .. 1.12) */
  zoom: number;
  /** True for dramatic cliff-edge musical drops (instant editorial cut vs liquid contour morph) */
  hardCut?: boolean;
  /** Custom morph glide duration in seconds when entering this cue */
  morphSec?: number;
}

/**
 * Through-composed 5-Act, 54-Cue Cinema Score tailored directly to the measured
 * 20:00 (1200.04s) acoustic architecture of `MASKINA — Spørsmål: byen svarar`:
 *
 * - Act I   (00:00 – 03:10): Nocturnal Urban Prelude, Spoken Fragments & Sax Awakening
 * - Act II  (03:10 – 07:30): First Great City Groove & Brass-Funk Eruption (Peak 05:50–06:30)
 * - Act III (07:30 – 11:20): Midnight Breath, Saxophone Chamber Dialogue & Hushed Stillness
 * - Act IV  (11:20 – 15:40): The City Answers (+14.4 dB Cliff-Edge Eruption -> Supreme Apotheosis 13:40–14:20)
 * - Act V   (15:40 – 20:00): Nocturnal Saxophone Coda, Breath Valleys & Serene Obsidian Return
 */
export const MASKINA_BYEN_CUES: readonly MaskinaByenCue[] = [
  // =========================================================================
  // ACT I — Nocturnal Urban Prelude & Spoken Fragments (00:00 .. 03:10)
  // =========================================================================
  { at: 0, act: 'Act I', label: 'Act I · Nocturnal Threshold', composition: 'nn_monolith', collection: 'all', energy: 0.76, zoom: 1.0, morphSec: 2.2 },
  { at: 18, act: 'Act I', label: 'Act I · First Spoken Fragment', composition: 'idea_spoken_dialogue', collection: 'humans', energy: 0.72, zoom: 1.02, morphSec: 2.4 },
  { at: 38, act: 'Act I', label: 'Act I · Hands & Ancestral Traces', composition: 'idea_poetic_relics', collection: 'hands_feet', energy: 0.66, zoom: 0.98, morphSec: 2.6 },
  { at: 50, act: 'Act I', label: 'Act I · Midnight Breath Valley', composition: 'nn_monolith', collection: 'symbols', energy: 0.58, zoom: 0.96, morphSec: 2.8 },
  { at: 66, act: 'Act I', label: 'Act I · Sparse Rhodes Horizon', composition: 'idea_three_registers', collection: 'ships', energy: 0.74, zoom: 1.0, morphSec: 2.4 },
  { at: 92, act: 'Act I', label: 'Act I · Cross-Country Twins', composition: 'nn_cross_corpus', collection: 'cross_corpus_matches', energy: 0.80, zoom: 1.02, morphSec: 2.2 },
  { at: 120, act: 'Act I', label: 'Act I · Chamber Saxophone Whisper', composition: 'idea_chamber_solo', collection: 'entire_corpus_highlight', energy: 0.82, zoom: 1.03, morphSec: 2.3 },
  { at: 146, act: 'Act I', label: 'Act I · Awakening Frieze', composition: 'inspo_geodesic_map', collection: 'world', energy: 0.88, zoom: 1.02, morphSec: 2.0 },
  { at: 170, act: 'Act I', label: 'Act I · Rising Horn Tension', composition: 'inspo_lineage_spire', collection: 'animals', energy: 0.96, zoom: 1.04, morphSec: 1.8 },

  // =========================================================================
  // ACT II — First City Groove & Brass-Funk Eruption (03:10 .. 07:30)
  // =========================================================================
  { at: 190, act: 'Act II', label: 'Act II · First City Groove Drop', composition: 'adaptive_ensemble', collection: 'all', energy: 1.18, zoom: 1.04, hardCut: true },
  { at: 215, act: 'Act II', label: 'Act II · Celestial Solar River', composition: 'inspo_solar_river', collection: 'ships', energy: 1.16, zoom: 1.03, morphSec: 1.9 },
  { at: 240, act: 'Act II', label: 'Act II · Fjord Armada Pulse', composition: 'idea_fjord_armada', collection: 'ships', energy: 1.22, zoom: 1.04, morphSec: 1.7 },
  { at: 266, act: 'Act II', label: 'Act II · Migrating Brass Herd', composition: 'view_herd', collection: 'animals', energy: 1.24, zoom: 1.05, morphSec: 1.8 },
  { at: 292, act: 'Act II', label: 'Act II · Twin Vortex Groove', composition: 'nn_twin_vortex', collection: 'entire_corpus_highlight', energy: 1.26, zoom: 1.05, morphSec: 1.7 },
  { at: 318, act: 'Act II', label: 'Act II · Archimedean Horn Plume', composition: 'inspo_vortex_plume', collection: 'symbols', energy: 1.32, zoom: 1.06, morphSec: 1.5 },
  { at: 348, act: 'Act II', label: 'Act II · Brass-Funk Apex Mural', composition: 'inspo_sanctuary_mural', collection: 'all', energy: 1.40, zoom: 1.08, hardCut: true },
  { at: 372, act: 'Act II', label: 'Act II · Heraldic Totem Fire', composition: 'idea_heraldic_totem', collection: 'humans', energy: 1.38, zoom: 1.07, morphSec: 1.5 },
  { at: 392, act: 'Act II', label: 'Act II · Rolling Brass Aftermath', composition: 'view_sea', collection: 'ships', energy: 1.12, zoom: 1.03, morphSec: 2.1 },
  { at: 418, act: 'Act II', label: 'Act II · Groove Dissolve', composition: 'idea_oculus_ring_dance', collection: 'symbols', energy: 1.00, zoom: 1.01, morphSec: 2.3 },
  { at: 440, act: 'Act II', label: 'Act II · Settling Embers', composition: 'idea_three_registers', collection: 'animals', energy: 0.84, zoom: 0.99, morphSec: 2.5 },

  // =========================================================================
  // ACT III — Midnight Chamber & Saxophone Dialogue (07:30 .. 11:20)
  // =========================================================================
  { at: 455, act: 'Act III', label: 'Act III · Nocturnal Chamber Entry', composition: 'idea_chamber_solo', collection: 'humans', energy: 0.78, zoom: 1.0, morphSec: 2.4 },
  { at: 478, act: 'Act III', label: 'Act III · Eight-Minute Breath Silence', composition: 'nn_monolith', collection: 'hands_feet', energy: 0.56, zoom: 0.95, morphSec: 2.6 },
  { at: 492, act: 'Act III', label: 'Act III · Hollow Chamber Rosette', composition: 'inspo_hollow_rosette', collection: 'symbols', energy: 0.80, zoom: 1.01, morphSec: 2.4 },
  { at: 518, act: 'Act III', label: 'Act III · Expressive Saxophone Soliloquy', composition: 'idea_spoken_dialogue', collection: 'humans', energy: 0.84, zoom: 1.02, morphSec: 2.2 },
  { at: 544, act: 'Act III', label: 'Act III · Nordic & Global Twins', composition: 'nn_cross_corpus', collection: 'cross_corpus_matches', energy: 0.86, zoom: 1.02, morphSec: 2.2 },
  { at: 568, act: 'Act III', label: 'Act III · Crystalline Constellation', composition: 'inspo_geodesic_map', collection: 'world', energy: 0.92, zoom: 1.03, morphSec: 2.0 },
  { at: 594, act: 'Act III', label: 'Act III · Poetic Relics & Rhodes', composition: 'idea_poetic_relics', collection: 'entire_corpus_highlight', energy: 0.82, zoom: 1.01, morphSec: 2.4 },
  { at: 620, act: 'Act III', label: 'Act III · Ship Medallion Reflection', composition: 'idea_ship_medallion', collection: 'ships', energy: 0.78, zoom: 1.0, morphSec: 2.4 },
  { at: 648, act: 'Act III', label: 'Act III · Hushed Ancestral Imprints', composition: 'nn_totem_pillar', collection: 'hands_feet', energy: 0.68, zoom: 0.98, morphSec: 2.6 },
  { at: 668, act: 'Act III', label: 'Act III · Stillness Before The Answer', composition: 'nn_monolith', collection: 'all', energy: 0.58, zoom: 0.96, morphSec: 2.0 },

  // =========================================================================
  // ACT IV — The City Answers & Supreme Apotheosis (11:20 .. 15:40)
  // =========================================================================
  { at: 680, act: 'Act IV', label: 'Act IV · The City Answers (+14 dB Drop)', composition: 'adaptive_ensemble', collection: 'all', energy: 1.32, zoom: 1.06, hardCut: true },
  { at: 702, act: 'Act IV', label: 'Act IV · Ascending Lineage Spire', composition: 'inspo_lineage_spire', collection: 'entire_corpus_highlight', energy: 1.28, zoom: 1.05, morphSec: 1.6 },
  { at: 726, act: 'Act IV', label: 'Act IV · Celestial Orbital Chorus', composition: 'vj_orbit', collection: 'world', energy: 1.30, zoom: 1.06, morphSec: 1.7 },
  { at: 750, act: 'Act IV', label: 'Act IV · Second Brass Surge', composition: 'inspo_vortex_plume', collection: 'animals', energy: 1.38, zoom: 1.07, hardCut: true },
  { at: 774, act: 'Act IV', label: 'Act IV · Seven Sacred Clusters', composition: 'nn_sacred_clusters', collection: 'symbols', energy: 1.34, zoom: 1.06, morphSec: 1.7 },
  { at: 798, act: 'Act IV', label: 'Act IV · Double Helix Procession', composition: 'view_helix', collection: 'humans', energy: 1.36, zoom: 1.06, morphSec: 1.6 },
  { at: 820, act: 'Act IV', label: 'Act IV · Supreme Apotheosis Mural', composition: 'inspo_sanctuary_mural', collection: 'all', energy: 1.45, zoom: 1.10, hardCut: true },
  { at: 842, act: 'Act IV', label: 'Act IV · Pantheon Phylogeny Cloud', composition: 'inspo_phylogeny_cloud', collection: 'world', energy: 1.44, zoom: 1.09, morphSec: 1.5 },
  { at: 862, act: 'Act IV', label: 'Act IV · Solar Wall Resonance', composition: 'idea_solar_wall', collection: 'entire_corpus_highlight', energy: 1.34, zoom: 1.06, morphSec: 1.8 },
  { at: 886, act: 'Act IV', label: 'Act IV · Ceremonial Tapestry', composition: 'nn_ceremonial_tapestry', collection: 'ships', energy: 1.30, zoom: 1.05, morphSec: 1.8 },
  { at: 910, act: 'Act IV', label: 'Act IV · Returning Solar River', composition: 'inspo_solar_river', collection: 'animals', energy: 1.20, zoom: 1.03, morphSec: 2.0 },
  { at: 932, act: 'Act IV', label: 'Act IV · Frieze Decrescendo', composition: 'view_frieze', collection: 'humans', energy: 1.02, zoom: 1.01, morphSec: 2.2 },

  // =========================================================================
  // ACT V — Nocturnal Saxophone Coda & City Fade (15:40 .. 20:00)
  // =========================================================================
  { at: 952, act: 'Act V', label: 'Act V · Nocturnal Coda Threshold', composition: 'idea_three_registers', collection: 'ships', energy: 0.86, zoom: 1.0, morphSec: 2.4 },
  { at: 978, act: 'Act V', label: 'Act V · Quiet Distant Twins', composition: 'nn_cross_corpus', collection: 'cross_corpus_matches', energy: 0.78, zoom: 0.99, morphSec: 2.5 },
  { at: 1006, act: 'Act V', label: 'Act V · Hollow Coda Rosette', composition: 'inspo_hollow_rosette', collection: 'symbols', energy: 0.72, zoom: 0.98, morphSec: 2.6 },
  { at: 1030, act: 'Act V', label: 'Act V · Deep Coda Breath', composition: 'nn_monolith', collection: 'hands_feet', energy: 0.56, zoom: 0.95, morphSec: 2.8 },
  { at: 1046, act: 'Act V', label: 'Act V · Warm Saxophone Echoes', composition: 'idea_chamber_solo', collection: 'humans', energy: 0.74, zoom: 1.0, morphSec: 2.5 },
  { at: 1076, act: 'Act V', label: 'Act V · Archival Relics in Twilight', composition: 'idea_poetic_relics', collection: 'entire_corpus_highlight', energy: 0.68, zoom: 0.99, morphSec: 2.6 },
  { at: 1106, act: 'Act V', label: 'Act V · Fading Fjord Horizon', composition: 'view_sea', collection: 'ships', energy: 0.64, zoom: 0.98, morphSec: 2.6 },
  { at: 1134, act: 'Act V', label: 'Act V · Last Spoken Whisper', composition: 'idea_spoken_dialogue', collection: 'humans', energy: 0.62, zoom: 0.97, morphSec: 2.6 },
  { at: 1160, act: 'Act V', label: 'Act V · Solitary Night Sentinel', composition: 'nn_monolith', collection: 'animals', energy: 0.58, zoom: 0.97, morphSec: 2.6 },
  { at: 1178, act: 'Act V', label: 'Act V · Final Luminous Sax Phrase', composition: 'idea_chamber_solo', collection: 'entire_corpus_highlight', energy: 0.72, zoom: 1.01, morphSec: 2.2 },
  { at: 1192, act: 'Act V', label: 'Act V · Obsidian Stillness', composition: 'nn_monolith', collection: 'all', energy: 0.48, zoom: 0.95, morphSec: 2.8 },
];

// Decode compact 4 Hz measured binary table once at module load
interface DecodedByenTable {
  sub: Float32Array;
  low: Float32Array;
  harmony: Float32Array;
  voice: Float32Array;
  perc: Float32Array;
  air: Float32Array;
  pan: Float32Array;
  kickWalk: Float32Array;
  harmonyWalk: Float32Array;
  voiceWalk: Float32Array;
  percWalk: Float32Array;
}

let cachedTable: DecodedByenTable | null = null;

function decodeBase64Bytes(b64: string): Uint8Array {
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return Uint8Array.from(Buffer.from(b64, 'base64'));
}

function getDecodedTable(): DecodedByenTable {
  if (cachedTable) return cachedTable;
  const raw = decodeBase64Bytes(MASKINA_BYEN_ANALYSIS.data);
  const n = Math.min(MASKINA_BYEN_ANALYSIS.frameCount, Math.floor(raw.length / 4));
  const sub = new Float32Array(n);
  const low = new Float32Array(n);
  const harmony = new Float32Array(n);
  const voice = new Float32Array(n);
  const perc = new Float32Array(n);
  const air = new Float32Array(n);
  const pan = new Float32Array(n);
  const kickWalk = new Float32Array(n);
  const harmonyWalk = new Float32Array(n);
  const voiceWalk = new Float32Array(n);
  const percWalk = new Float32Array(n);

  let kW = 0;
  let hW = 0;
  let vW = 0;
  let pW = 0;
  for (let i = 0; i < n; i++) {
    const b0 = raw[i * 4 + 0];
    const b1 = raw[i * 4 + 1];
    const b2 = raw[i * 4 + 2];
    const b3 = raw[i * 4 + 3];
    const s = (b0 >> 4) / 15;
    const l = (b0 & 0x0f) / 15;
    const h = (b1 >> 4) / 15;
    const v = (b1 & 0x0f) / 15;
    const p = (b2 >> 4) / 15;
    const a = (b2 & 0x0f) / 15;
    const pn = ((b3 >> 4) / 15) * 2 - 1;
    const mask = b3 & 0x0f;

    sub[i] = s;
    low[i] = l;
    harmony[i] = h;
    voice[i] = v;
    perc[i] = p;
    air[i] = a;
    pan[i] = pn;

    kW += (mask & 1 ? 0.55 : 0) + s * 0.12;
    hW += (mask & 2 ? 0.45 : 0) + h * 0.10;
    vW += (mask & 4 ? 0.55 : 0) + v * 0.14;
    pW += (mask & 8 ? 0.55 : 0) + p * 0.12;
    kickWalk[i] = kW;
    harmonyWalk[i] = hW;
    voiceWalk[i] = vW;
    percWalk[i] = pW;
  }

  cachedTable = { sub, low, harmony, voice, perc, air, pan, kickWalk, harmonyWalk, voiceWalk, percWalk };
  return cachedTable;
}

export function getMaskinaByenCueIndex(t: number): number {
  const safeT = Math.max(0, Number.isFinite(t) ? t : 0);
  let lo = 0;
  let hi = MASKINA_BYEN_CUES.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (MASKINA_BYEN_CUES[mid].at <= safeT) lo = mid + 1;
    else hi = mid;
  }
  return Math.max(0, lo - 1);
}

export function getMaskinaByenCue(t: number): MaskinaByenCue {
  return MASKINA_BYEN_CUES[getMaskinaByenCueIndex(t)];
}

export interface MaskinaByenLiveEnvelope {
  cue: MaskinaByenCue;
  cueIndex: number;
  activity: number;
  regime: MusicalRegime;
  scaleTier: AcousticScaleTier;
  dominantStem: DominantStemName;
  stems: {
    kick: number;
    bass: number;
    harmony: number;
    voice: number;
    perc: number;
    air: number;
    ambient: number;
  };
  ranges: {
    subBass: number;
    pitchedBass: number;
    lowHarmony: number;
    highHarmony: number;
    soloVoice: number;
    highMelodic: number;
    woodPerc: number;
    crackPerc: number;
    airShimmer: number;
  };
  stereoBalance: number;
  antiphonySide: -1 | 0 | 1;
  beatPhase: number;
  halfBeatPhase: number;
  pulseAttack: number;
  kickWalk: number;
  bassWalk: number;
  harmonyWalk: number;
  voiceWalk: number;
  percWalk: number;
  airWalk: number;
  tempoClock: number;
  melodicFlow: number;
}

/**
 * Samples the smoothly interpolated 4 Hz measured 6-band + stereo envelope of
 * `MASKINA — Spørsmål: byen svarar` at any playback timestamp `t` (seconds).
 */
export function getMaskinaByenLiveEnvelope(t: number): MaskinaByenLiveEnvelope {
  const safeT = clamp(Number.isFinite(t) ? t : 0, 0, MASKINA_BYEN_DURATION);
  const cueIndex = getMaskinaByenCueIndex(safeT);
  const cue = MASKINA_BYEN_CUES[cueIndex];
  const tbl = getDecodedTable();
  const n = tbl.sub.length;

  const fIdx = clamp(safeT / MASKINA_BYEN_ANALYSIS.stepSec, 0, Math.max(0, n - 1));
  const i0 = Math.floor(fIdx);
  const i1 = Math.min(n - 1, i0 + 1);
  const frac = fIdx - i0;
  const lerp = (arr: Float32Array) => arr[i0] + (arr[i1] - arr[i0]) * frac;

  const kick = lerp(tbl.sub);
  const bass = lerp(tbl.low);
  const harmony = lerp(tbl.harmony);
  const voice = lerp(tbl.voice);
  const perc = lerp(tbl.perc);
  const air = lerp(tbl.air);
  const stereoBalance = clamp(lerp(tbl.pan), -1, 1);

  const activity = clamp(
    kick * 0.24 + bass * 0.22 + harmony * 0.20 + voice * 0.22 + perc * 0.14 + air * 0.08,
    0,
    1
  );
  const ambient = clamp(1 - activity * 1.15, 0, 1);

  const antiphonySide: -1 | 0 | 1 =
    stereoBalance < -0.18 ? -1 : stereoBalance > 0.18 ? 1 : 0;

  let regime: MusicalRegime = 'stillness';
  let scaleTier: AcousticScaleTier = 'stillness';
  if (activity < 0.16) {
    regime = 'stillness';
    scaleTier = 'stillness';
  } else if (kick > 0.56 && perc > 0.44 && activity > 0.55) {
    regime = 'ensemble_climax';
    scaleTier = 'full_ensemble';
  } else if (kick > 0.40 || bass > 0.46) {
    regime = 'groove';
    scaleTier = 'chamber_groove';
  } else if (perc > voice * 1.15 && perc > 0.34) {
    regime = 'percussion';
    scaleTier = 'chamber_groove';
  } else if (voice >= harmony * 0.94 && voice > 0.22) {
    regime = 'voice_lead';
    scaleTier = activity < 0.34 ? 'spoken_word' : 'solo_intimate';
  } else {
    regime = 'harmony_bed';
    scaleTier = 'solo_intimate';
  }

  let dominantStem: DominantStemName = 'stillness';
  if (activity >= 0.16) {
    const pairs: Array<[DominantStemName, number]> = [
      ['voice', voice * 1.08],
      ['kick', kick * 1.02],
      ['bass', bass * 0.96],
      ['harmony', harmony * 1.0],
      ['percussion', perc * 1.05],
      ['air', air * 0.85],
    ];
    pairs.sort((a, b) => b[1] - a[1]);
    dominantStem = pairs[0][0];
  }

  // 106 BPM musical groove clock during groove/climax acts; gentle rubato breathing during chamber acts
  const bpm = 106;
  const beats = (safeT * bpm) / 60;
  const beatPhase = beats % 1;
  const halfBeatPhase = (beats * 2) % 1;
  const grooveLock = clamp((kick + perc - 0.35) * 1.35, 0, 1);
  const pulseAttack = clamp(Math.exp(-beatPhase * 5.2) * (0.28 + kick * 0.72) * grooveLock, 0, 1);

  const kW = lerp(tbl.kickWalk);
  const hW = lerp(tbl.harmonyWalk);
  const vW = lerp(tbl.voiceWalk);
  const pW = lerp(tbl.percWalk);

  return {
    cue,
    cueIndex,
    activity,
    regime,
    scaleTier,
    dominantStem,
    stems: { kick, bass, harmony, voice, perc, air, ambient },
    ranges: {
      subBass: kick,
      pitchedBass: bass,
      lowHarmony: harmony,
      highHarmony: clamp(harmony * 0.8 + voice * 0.25, 0, 1),
      soloVoice: voice,
      highMelodic: clamp(voice * 0.55 + air * 0.65, 0, 1),
      woodPerc: perc,
      crackPerc: clamp(perc * 0.85 + air * 0.35, 0, 1),
      airShimmer: air,
    },
    stereoBalance,
    antiphonySide,
    beatPhase,
    halfBeatPhase,
    pulseAttack,
    kickWalk: kW * 0.32,
    bassWalk: (kW * 0.4 + hW * 0.6) * 0.28,
    harmonyWalk: hW * 0.30,
    voiceWalk: vW * 0.34,
    percWalk: pW * 0.32,
    airWalk: (pW * 0.5 + vW * 0.5) * 0.26,
    tempoClock: (kW * 0.6 + pW * 0.4) * 0.42,
    melodicFlow: (vW * 0.65 + hW * 0.35) * 0.38,
  };
}
