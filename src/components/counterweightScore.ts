import {
  getCollectionSliceIndex,
  type ArchiveCollectionId,
  type PetroglyphArchive,
  type V4CollectionId as LibCollectionId,
} from '../audio/petroglyphLib';

type V4CollectionId = Exclude<LibCollectionId, 'world' | 'hands_feet'>;
import type {
  ArchiveEdgeOverlay,
  ArchivePlacement,
  ArchiveSceneOverlay,
} from './archiveViewMorph';
import { silhouetteDescriptor, silhouetteDistance } from './archiveMorphology';
import {
  COUNTERWEIGHT_ANALYSIS,
  COUNTERWEIGHT_CURATED_WALKS,
} from '../audio/counterweightAnalysis';
import { NEUTRAL_SEPARATION_STEP, separateArchivePlacement } from './archiveSequence';

export type CounterweightShape =
  | 'monolith'
  | 'diptych'
  | 'counterweight'
  | 'frieze'
  | 'antiphony'
  | 'pillar'
  | 'striae'
  | 'tapestry'
  | 'rosettes'
  | 'cathedral'
  | 'tableau'
  | 'whisper_horizon'
  | 'cantilever_left'
  | 'cantilever_right'
  | 'pedestal'
  | 'soaring_crown'
  | 'sanctuary'
  | 'sanctuary_mural'
  | 'solar_river'
  | 'vortex_plume'
  | 'lineage_spire'
  | 'geodesic_constellation'
  | 'hollow_rosette'
  | 'void';

export interface CounterweightCue {
  at: number;
  label: string;
  shape: CounterweightShape;
  count: number;
  blend: number;
  lean?: -1 | 0 | 1;
  register?: -1 | 0 | 1;
}

interface Pose {
  key: number;
  x: number;
  y: number;
  size: number;
  rot: 0;
  flip: boolean;
  shade: 255;
  voice: number; // 0: sub/animals, 1: bass/new_global, 2: harmony/ships, 3: voice/humans, 4: perc/symbols, 5: highMelodic/highlight, 6: air/cross_corpus
  collection: V4CollectionId;
  hollow?: boolean;
  hollowWeight?: number;
  walkOffset?: number;
}

export interface CounterweightEventFrame {
  at: number;
  steps: number[];
  cue: number;
  progress: number;
  mask: number;
  stereoBalance?: number;
}

export interface CounterweightForm extends Pose {
  index: number;
}

/**
 * 104-cue through-composed 5-Act architectural cinema score directed directly
 * against the 50 Hz 7-stem + stereo-pan analysis of `Mosseveien — Counterweight`
 * (268.04s, 100 BPM, D Minor).
 *
 * Strict aesthetic laws:
 *   - Pure archive carvings only (`rot = 0`, `shade = 255`, bold legibility >= `min(w,h) * 0.068`).
 *   - Crisp stationary architectural plates (`x`, `y`, `size` stay constant within each cue; `progress = 1`).
 *   - True `#000000` blackouts at all 7 measured silences (`27.50s`, `102.75s`, `106.75s`, `181.25s`, `190.25s`, `261.25s`, `263.75s`).
 */
export const COUNTERWEIGHT_CUES: readonly CounterweightCue[] = [
  // ACT I — Awakening & Stereo Antiphony (0.00s .. 27.50s)
  { at: 0.0, label: 'Act I · Prologue — Stillness', shape: 'monolith', count: 1, blend: 0, lean: 0, register: 0 },
  { at: 1.8, label: 'Act I · Right-Pan Whisper Horizon', shape: 'whisper_horizon', count: 3, blend: 0.9, lean: 1, register: -1 },
  { at: 3.85, label: 'Act I · Left Piano Cantilever', shape: 'cantilever_left', count: 5, blend: 0.6, lean: -1, register: 0 },
  { at: 6.5, label: 'Act I · First Counterweight', shape: 'counterweight', count: 5, blend: 1.4, lean: 0, register: 0 },
  { at: 8.75, label: 'Act I · Right Stereo Whisper', shape: 'cantilever_right', count: 4, blend: 0.9, lean: 1, register: 1 },
  { at: 12.0, label: 'Act I · Left Antiphony Slam', shape: 'cantilever_left', count: 6, blend: 0.5, lean: -1, register: 0 },
  { at: 15.8, label: 'Act I · Dialogue Across Void', shape: 'antiphony', count: 6, blend: 1.4, lean: -1, register: 0 },
  { at: 18.75, label: 'Act I · Caesura Valley', shape: 'monolith', count: 1, blend: 0.8, lean: -1, register: 0 },
  { at: 20.8, label: 'Act I · Totem Lineage Spire', shape: 'lineage_spire', count: 16, blend: 1.4, lean: -1, register: 0 },
  { at: 23.6, label: 'Act I · Receding Left Frieze', shape: 'frieze', count: 5, blend: 1.2, lean: -1, register: -1 },
  { at: 25.5, label: 'Act I · Fading Horizon Echo', shape: 'whisper_horizon', count: 2, blend: 1.0, lean: -1, register: -1 },
  { at: 27.5, label: 'Act I · Breath Blackout', shape: 'void', count: 0, blend: 0 },

  // ACT II — Counterweight Engine & Cathedral (28.00s .. 102.75s)
  { at: 28.0, label: 'Act II · Tectonic Sub Drop I', shape: 'pedestal', count: 5, blend: 0, lean: -1, register: -1 },
  { at: 29.4, label: 'Act II · First Weight — Diptych', shape: 'diptych', count: 2, blend: 0.4, lean: -1, register: 0 },
  { at: 31.5, label: 'Act II · Right Suspended Vessel', shape: 'cantilever_right', count: 5, blend: 0.8, lean: 1, register: 1 },
  { at: 33.5, label: 'Act II · Sub-Bass Drop II — Pedestal', shape: 'pedestal', count: 7, blend: 0.5, lean: -1, register: -1 },
  { at: 36.2, label: 'Act II · Soaring Horn Crest I', shape: 'soaring_crown', count: 7, blend: 0.9, lean: 1, register: 1 },
  { at: 39.5, label: 'Act II · Solo Horn — Solar River', shape: 'solar_river', count: 18, blend: 1.4, lean: -1, register: 0 },
  { at: 43.0, label: 'Act II · Right Stereo Cantilever', shape: 'cantilever_right', count: 6, blend: 1.0, lean: 1, register: 0 },
  { at: 45.0, label: 'Act II · Counterweight Equilibrium', shape: 'counterweight', count: 7, blend: 1.5, lean: 0, register: 0 },
  { at: 48.0, label: 'Act II · Soaring Voice Crest II', shape: 'soaring_crown', count: 9, blend: 1.1, lean: 1, register: 1 },
  { at: 50.8, label: 'Act II · Sub-Bass Drop & Crest III', shape: 'pedestal', count: 7, blend: 0.4, lean: -1, register: -1 },
  { at: 52.5, label: 'Act II · Voice & Vessel Dialogue', shape: 'antiphony', count: 10, blend: 1.4, lean: -1, register: 0 },
  { at: 55.0, label: 'Act II · Right Shimmer Wing', shape: 'cantilever_right', count: 5, blend: 0.8, lean: 1, register: 1 },
  { at: 56.5, label: 'Act II · Counterweight Engine', shape: 'rosettes', count: 19, blend: 1.3, lean: 0, register: 0 },
  { at: 60.0, label: 'Act II · Soaring Horn Crest IV', shape: 'soaring_crown', count: 9, blend: 0.9, lean: 0, register: 1 },
  { at: 62.0, label: 'Act II · Left Gathering Frieze', shape: 'frieze', count: 7, blend: 1.2, lean: -1, register: 0 },
  { at: 64.0, label: 'Act II · Sub-Bass Drop IV — Pedestal', shape: 'pedestal', count: 9, blend: 0.5, lean: 1, register: -1 },
  { at: 66.2, label: 'Act II · Five-Voice Sanctuary', shape: 'sanctuary', count: 13, blend: 1.4, lean: -1, register: 0 },
  { at: 68.5, label: 'Act II · Right Antiphonal Choir', shape: 'antiphony', count: 12, blend: 1.3, lean: 1, register: 0 },
  { at: 70.5, label: 'Act II · Deep Tectonic Rosettes', shape: 'rosettes', count: 29, blend: 1.5, lean: -1, register: -1 },
  { at: 73.75, label: 'Act II · First Peak — Tapestry', shape: 'tapestry', count: 25, blend: 1.2, lean: -1, register: 0 },
  { at: 77.8, label: 'Act II · Sub-Bass & Horn Crest V', shape: 'pedestal', count: 9, blend: 0.6, lean: -1, register: -1 },
  { at: 81.8, label: 'Act II · Soaring Soprano Crest VI', shape: 'soaring_crown', count: 9, blend: 0.9, lean: -1, register: 1 },
  { at: 84.0, label: 'Act II · Dual Chorus Antiphony', shape: 'antiphony', count: 14, blend: 1.3, lean: 1, register: 0 },
  { at: 86.25, label: 'Act II · Interlocking Cathedral', shape: 'cathedral', count: 28, blend: 1.6, lean: 0, register: 0 },
  { at: 90.5, label: 'Act II · Ceremonial Tapestry II', shape: 'tapestry', count: 25, blend: 1.4, lean: -1, register: 0 },
  { at: 92.5, label: 'Act II · Grand Sanctuary Chorus', shape: 'sanctuary', count: 13, blend: 1.3, lean: 0, register: 1 },
  { at: 96.0, label: 'Act II · Contraction Before Drop', shape: 'counterweight', count: 9, blend: 1.2, lean: 1, register: 0 },
  { at: 97.0, label: 'Act II · Tectonic Drop V — Pedestal', shape: 'pedestal', count: 9, blend: 0.5, lean: -1, register: -1 },
  { at: 102.75, label: 'Act II · Blackout I — Dead Silence', shape: 'void', count: 0, blend: 0 },

  // ACT III — Percussion Striae & Golden-Ratio Stillness (104.00s .. 131.75s)
  { at: 104.0, label: 'Act III · Percussion Striae I', shape: 'striae', count: 9, blend: 0, lean: -1, register: 0 },
  { at: 105.0, label: 'Act III · Stereo Handclap Ping-Pong', shape: 'antiphony', count: 8, blend: 0.4, lean: 1, register: 0 },
  { at: 106.75, label: 'Act III · Percussion Micro-Blackout', shape: 'void', count: 0, blend: 0 },
  { at: 107.25, label: 'Act III · Micro-Blackout Rebound', shape: 'striae', count: 9, blend: 0, lean: -1, register: 0 },
  { at: 108.2, label: 'Act III · Suspended Hollow Chamber', shape: 'hollow_rosette', count: 20, blend: 0.7, lean: 1, register: 0 },
  { at: 112.0, label: 'Act III · Percussion Striae II', shape: 'striae', count: 17, blend: 1.0, lean: 0, register: 0 },
  { at: 113.5, label: 'Act III · Floor Tom Tectonic Drop', shape: 'pedestal', count: 7, blend: 0.5, lean: -1, register: -1 },
  { at: 116.0, label: 'Act III · Syncopated Pillar', shape: 'pillar', count: 7, blend: 1.0, lean: 1, register: 0 },
  { at: 119.0, label: 'Act III · Full Percussion Rails', shape: 'striae', count: 17, blend: 1.1, lean: 0, register: 0 },
  { at: 122.25, label: 'Act III · Air & Shimmer Lift', shape: 'soaring_crown', count: 5, blend: 1.0, lean: 1, register: 1 },
  { at: 123.5, label: 'Act III · Midpoint Geodesic Whisper', shape: 'geodesic_constellation', count: 17, blend: 1.3, lean: 1, register: 0 },
  { at: 126.0, label: 'Act III · Echoing Frieze Valley', shape: 'frieze', count: 5, blend: 1.2, lean: 0, register: -1 },
  { at: 128.5, label: 'Act III · Golden-Ratio Stillness', shape: 'monolith', count: 1, blend: 1.2, lean: 0, register: 0 },

  // ACT IV — Subterranean Rebirth & Soprano Climax (131.75s .. 190.25s)
  { at: 131.75, label: 'Act IV · Subterranean Pedestal', shape: 'pedestal', count: 5, blend: 0, lean: 0, register: -1 },
  { at: 133.5, label: 'Act IV · Right Harmonic Ascent', shape: 'cantilever_right', count: 6, blend: 0.8, lean: 1, register: 1 },
  { at: 135.5, label: 'Act IV · Awakening Diptych', shape: 'diptych', count: 2, blend: 0.7, lean: 1, register: 0 },
  { at: 138.5, label: 'Act IV · Left Answering Cantilever', shape: 'cantilever_left', count: 5, blend: 0.7, lean: -1, register: 0 },
  { at: 140.0, label: 'Act IV · Sub-Bass Drop VI — Pedestal', shape: 'pedestal', count: 7, blend: 0.4, lean: 0, register: -1 },
  { at: 141.2, label: 'Act IV · Ascending Lineage Spire', shape: 'lineage_spire', count: 16, blend: 0.7, lean: 1, register: 1 },
  { at: 143.0, label: 'Act IV · Right High-Melodic Solar River', shape: 'solar_river', count: 18, blend: 0.9, lean: 1, register: 1 },
  { at: 146.0, label: 'Act IV · Left Counter-Phrase', shape: 'cantilever_left', count: 5, blend: 0.9, lean: -1, register: 0 },
  { at: 148.0, label: 'Act IV · Gathering Cathedral', shape: 'cathedral', count: 22, blend: 1.4, lean: 1, register: 0 },
  { at: 150.5, label: 'Act IV · Ceremonial Sanctuary', shape: 'sanctuary', count: 13, blend: 1.2, lean: 0, register: 0 },
  { at: 152.5, label: 'Act IV · Right Whispered Arc', shape: 'cantilever_right', count: 5, blend: 0.9, lean: 1, register: 1 },
  { at: 154.5, label: 'Act IV · Left Shadow Before Drop', shape: 'cantilever_left', count: 4, blend: 0.6, lean: -1, register: -1 },
  { at: 155.8, label: 'Act IV · Sub-Bass Tectonic Pedestal', shape: 'pedestal', count: 9, blend: 0, lean: 0, register: -1 },
  { at: 159.8, label: 'Act IV · Right Soprano Vortex & Plume', shape: 'vortex_plume', count: 24, blend: 0.8, lean: 1, register: 1 },
  { at: 161.2, label: 'Act IV · Grand Climax — Rosettes', shape: 'rosettes', count: 37, blend: 1.0, lean: 1, register: 1 },
  { at: 164.0, label: 'Act IV · Soprano Peak — Crown', shape: 'soaring_crown', count: 11, blend: 0.8, lean: 1, register: 1 },
  { at: 166.5, label: 'Act IV · Ceremonial Tapestry III', shape: 'tapestry', count: 29, blend: 1.3, lean: 1, register: 0 },
  { at: 170.0, label: 'Act IV · Suspended Hollow Chamber', shape: 'hollow_rosette', count: 20, blend: 0.7, lean: -1, register: -1 },
  { at: 171.8, label: 'Act IV · Sub-Bass Cut — Pedestal', shape: 'pedestal', count: 7, blend: 0.4, lean: 0, register: -1 },
  { at: 174.5, label: 'Act IV · Right Drifting Frieze', shape: 'frieze', count: 5, blend: 1.2, lean: 1, register: 0 },
  { at: 178.8, label: 'Act IV · Sub-Bass Twilight Drop', shape: 'pedestal', count: 5, blend: 0.6, lean: 1, register: -1 },
  { at: 181.25, label: 'Act IV · Micro-Blackout', shape: 'void', count: 0, blend: 0 },
  { at: 182.0, label: 'Act IV · Binaural Ghost Constellation', shape: 'geodesic_constellation', count: 17, blend: 1.0, lean: 1, register: 0 },
  { at: 184.0, label: 'Act IV · Fading Right Horizon', shape: 'whisper_horizon', count: 4, blend: 1.1, lean: 1, register: 0 },
  { at: 186.25, label: 'Act IV · Last Whisper Before Void', shape: 'monolith', count: 1, blend: 1.3, lean: 0, register: -1 },
  { at: 190.25, label: 'Act IV · The Great Blackout', shape: 'void', count: 0, blend: 0 },

  // ACT V — Rebirth, Apotheosis, Cliff-Edge & Farewell (193.00s .. 268.04s)
  { at: 193.0, label: 'Act V · Final Act Rebirth — Pedestal', shape: 'pedestal', count: 5, blend: 0, lean: 0, register: -1 },
  { at: 194.25, label: 'Act V · Rebirth Diptych', shape: 'diptych', count: 2, blend: 0.4, lean: 0, register: 0 },
  { at: 196.0, label: 'Act V · Rebuilding Lineage Spire', shape: 'lineage_spire', count: 16, blend: 1.4, lean: -1, register: 0 },
  { at: 199.75, label: 'Act V · Final Tapestry', shape: 'tapestry', count: 25, blend: 1.5, lean: -1, register: 0 },
  { at: 201.5, label: 'Act V · Right Shimmering Solar River', shape: 'solar_river', count: 18, blend: 0.9, lean: 1, register: 1 },
  { at: 204.25, label: 'Act V · Sanctuary Gathering', shape: 'sanctuary', count: 13, blend: 1.2, lean: 0, register: 0 },
  { at: 209.85, label: 'Act V · Tectonic Sub Apotheosis', shape: 'pedestal', count: 9, blend: 0.4, lean: 1, register: -1 },
  { at: 211.2, label: 'Act V · Soaring Apotheosis Crest', shape: 'soaring_crown', count: 11, blend: 0.8, lean: 0, register: 1 },
  { at: 213.5, label: 'Act V · Apotheosis I — Cathedral', shape: 'cathedral', count: 32, blend: 1.1, lean: 0, register: 0 },
  { at: 217.0, label: 'Act V · Soprano Vortex & Plume', shape: 'vortex_plume', count: 24, blend: 0.8, lean: 1, register: 1 },
  { at: 220.5, label: 'Act V · Apotheosis II — Pantheon', shape: 'rosettes', count: 41, blend: 1.4, lean: 0, register: 0 },
  { at: 227.0, label: 'Act V · Pre-Tableau Geodesic Constellation', shape: 'geodesic_constellation', count: 17, blend: 1.2, lean: 0, register: 0 },
  { at: 231.8, label: 'Act V · Supreme Soaring Crest', shape: 'soaring_crown', count: 11, blend: 0.9, lean: 1, register: 1 },
  { at: 234.75, label: 'Act V · Supreme Cathedral Convergence', shape: 'cathedral', count: 35, blend: 0.9, lean: 0, register: 0 },
  { at: 237.0, label: 'Act V · Supreme Peak — Archival Tableau', shape: 'tableau', count: 42, blend: 0.8, lean: 1, register: 0 },
  { at: 238.5, label: 'Act V · Supreme Peak — Sanctuary Mural', shape: 'sanctuary_mural', count: 44, blend: 0.8, lean: 1, register: 0 },
  { at: 242.0, label: 'Act V · Cliff-Edge Cut', shape: 'monolith', count: 1, blend: 0, lean: 1, register: 0 },
  { at: 244.6, label: 'Act V · Epilogue — Left Soaring Echo', shape: 'soaring_crown', count: 5, blend: 1.2, lean: -1, register: 1 },
  { at: 247.5, label: 'Act V · Epilogue — Counterweight', shape: 'counterweight', count: 5, blend: 1.4, lean: -1, register: 0 },
  { at: 250.0, label: 'Act V · Right Horizon Chamber', shape: 'cantilever_right', count: 4, blend: 1.2, lean: 1, register: 0 },
  { at: 253.5, label: 'Act V · Left Final Chamber', shape: 'monolith', count: 3, blend: 1.4, lean: -1, register: 0 },
  { at: 258.0, label: 'Act V · Last Ancestral Form', shape: 'monolith', count: 1, blend: 1.6, lean: 0, register: 0 },
  { at: 261.25, label: 'Act V · Pre-Farewell Blackout', shape: 'void', count: 0, blend: 0 },
  { at: 262.45, label: 'Act V · Fragile Farewell Echo', shape: 'whisper_horizon', count: 2, blend: 1.0, lean: -1, register: -1 },
  { at: 263.75, label: 'Act V · True End Blackout', shape: 'void', count: 0, blend: 0 },
];

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const TAU = 2 * Math.PI;

function cueIndex(t: number): number {
  let lo = 0;
  let hi = COUNTERWEIGHT_CUES.length;
  while (lo < hi) {
    const m = (lo + hi) >>> 1;
    if (COUNTERWEIGHT_CUES[m].at <= t) lo = m + 1;
    else hi = m;
  }
  return Math.max(0, lo - 1);
}

export function getCounterweightCue(t: number): CounterweightCue {
  return COUNTERWEIGHT_CUES[cueIndex(t)];
}

// Decode all 7 measured stem onsets + stereo L/R onset dominance from base64 4-byte records:
//   [hiFrame, loFrame, mask5, extraByte]
//   mask5 bits 0..4 = sub, bass, harmony, voice/horn, mid-perc
//   extraByte bit 0 = highMelodic (stem 5), bit 1 = air/shimmer (stem 6),
//   extraByte bit 2 = Left stereo dominance, bit 3 = Right stereo dominance.
const rawBytes = Uint8Array.from(atob(COUNTERWEIGHT_ANALYSIS.data), (c) => c.charCodeAt(0));
const eventMap = new Map<number, { mask: number; extra: number }>();
for (let i = 0; i < rawBytes.length; i += 4) {
  const frameIdx = rawBytes[i] * 256 + rawBytes[i + 1];
  const ms = Math.round(
    (frameIdx * COUNTERWEIGHT_ANALYSIS.eventStep + COUNTERWEIGHT_ANALYSIS.eventOffset) * 1000
  );
  const prev = eventMap.get(ms);
  const mask5 = rawBytes[i + 2] & 0x1f;
  const extra = rawBytes[i + 3] & 0x0f;
  if (prev) {
    prev.mask |= mask5;
    prev.extra |= extra;
  } else {
    eventMap.set(ms, { mask: mask5, extra });
  }
}

// Ensure cue start timestamps and track end exist cleanly in the event timeline (crisp plate cuts — zero sliding/spreading!)
for (const c of COUNTERWEIGHT_CUES) {
  const startMs = Math.round(c.at * 1000);
  if (!eventMap.has(startMs)) {
    eventMap.set(startMs, { mask: 0, extra: 0 });
  }
}
const endMs = Math.round(COUNTERWEIGHT_ANALYSIS.duration * 1000);
if (!eventMap.has(endMs)) {
  eventMap.set(endMs, { mask: 0, extra: 0 });
}

const stepCounters = [0, 0, 0, 0, 0, 0, 0];
let emaPan = 0;
export const COUNTERWEIGHT_FRAMES: CounterweightEventFrame[] = [];
for (const [ms, rec] of Array.from(eventMap).sort((a, b) => a[0] - b[0])) {
  const at = ms / 1000;
  const ci = cueIndex(at);
  for (let b = 0; b < 5; b++) {
    if (rec.mask & (1 << b)) stepCounters[b]++;
  }
  if (rec.extra & 0x01) stepCounters[5]++;
  if (rec.extra & 0x02) stepCounters[6]++;

  const leftHit = (rec.extra & 0x04) !== 0;
  const rightHit = (rec.extra & 0x08) !== 0;
  if (leftHit && !rightHit) {
    emaPan = emaPan * 0.65 - 0.35;
  } else if (rightHit && !leftHit) {
    emaPan = emaPan * 0.65 + 0.35;
  } else {
    emaPan *= 0.88;
  }

  const combinedMask = rec.mask | ((rec.extra & 0x03) << 5);
  COUNTERWEIGHT_FRAMES.push({
    at,
    steps: stepCounters.slice(),
    cue: ci,
    progress: 1,
    mask: combinedMask,
    stereoBalance: Number(clamp(emaPan, -1, 1).toFixed(3)),
  });
}

export function getCounterweightEvent(t: number): CounterweightEventFrame {
  let lo = 0;
  let hi = COUNTERWEIGHT_FRAMES.length;
  while (lo < hi) {
    const m = (lo + hi) >>> 1;
    if (COUNTERWEIGHT_FRAMES[m].at <= t) lo = m + 1;
    else hi = m;
  }
  return COUNTERWEIGHT_FRAMES[Math.max(0, lo - 1)];
}

type EdgeSpec = {
  fromIdx: number;
  toIdx: number;
  rgb: string;
  alpha: number;
  width: number;
  dashed?: boolean;
  measureDistance?: boolean;
};

interface LayoutWithTopology {
  nodes: Pose[];
  edges: EdgeSpec[];
}

function hasClearance(
  nodes: readonly Pose[],
  x: number,
  y: number,
  size: number,
  w: number,
  h: number,
  factor = 0.46
): boolean {
  const pad = size * 0.54;
  if (x < pad || x > w - pad || y < pad || y > h - pad) return false;
  for (let i = 0; i < nodes.length; i++) {
    const b = nodes[i];
    if (Math.hypot(x - b.x, y - b.y) < (size + b.size) * factor) return false;
  }
  return true;
}

/**
 * Generates strictly upright (`rot = 0`), generously spaced, museum-grade architectural layouts
 * tailored to both widescreen cinema (`16:9`) and vertical OLED (`9:19`).
 */
function buildLayout(cue: CounterweightCue, w: number, h: number): LayoutWithTopology {
  const d = Math.min(w, h);
  const cx = w * 0.5;
  const cy = h * 0.5;
  const portrait = h > w * 1.08;
  const lean = cue.lean ?? 0;
  const reg = cue.register ?? 0;
  const nodes: Pose[] = [];
  const edges: EdgeSpec[] = [];

  const add = (
    x: number,
    y: number,
    size: number,
    voice: number,
    collection: V4CollectionId,
    flip = false,
    hollow = false,
    hollowWeight?: number,
    walkOffset?: number
  ) => {
    const safeSize = Math.max(d * 0.068, size);
    const pad = safeSize * 0.55;
    nodes.push({
      key: -1,
      x: clamp(x, pad, w - pad),
      y: clamp(y, pad, h - pad),
      size: safeSize,
      rot: 0,
      flip,
      shade: 255,
      voice: ((voice % 7) + 7) % 7,
      collection,
      ...(hollow ? { hollow: true, hollowWeight: hollowWeight ?? 1.2 } : {}),
      ...(walkOffset !== undefined ? { walkOffset } : {}),
    });
  };

  if (cue.shape === 'void' || cue.count === 0) return { nodes, edges };

  if (cue.shape === 'monolith') {
    const heroSz = d * (portrait ? 0.34 : 0.32);
    const offsetX = cue.count === 1 ? lean * w * (portrait ? 0.14 : 0.18) : 0;
    const offsetY = cue.count === 1 ? -reg * h * 0.09 : 0;
    const col: V4CollectionId =
      reg > 0 ? 'entire_corpus_highlight' : reg < 0 ? 'animals' : 'humans';
    const voice = reg > 0 ? 5 : reg < 0 ? 0 : 3;
    add(cx + offsetX, cy + offsetY, heroSz, voice, col, lean > 0);
    if (cue.count >= 3) {
      const dx = portrait ? w * 0.31 : Math.min(w * 0.3, d * 0.44);
      const sideSz = d * (portrait ? 0.145 : 0.155);
      add(cx - dx, cy, sideSz, 2, 'ships', false);
      add(cx + dx, cy, sideSz, 2, 'ships', true);
    }
    return { nodes, edges };
  }

  if (cue.shape === 'whisper_horizon') {
    const n = clamp(cue.count, 2, 5);
    const hy = cy - reg * h * (portrait ? 0.14 : 0.17);
    const anchorX = cx + lean * w * (portrait ? 0.10 : 0.16);
    const spanW = w * (lean !== 0 ? (portrait ? 0.56 : 0.48) : 0.68);
    const stepX = spanW / Math.max(1, n - 1);
    const baseSz = Math.min(stepX * 0.62, d * (portrait ? 0.125 : 0.115));
    const leadIdx = lean < 0 ? 0 : lean > 0 ? n - 1 : Math.floor(n / 2);
    const cols: V4CollectionId[] = ['ships', 'symbols', 'humans', 'new_global', 'cross_corpus_matches'];
    const voices = [2, 6, 3, 1, 6];
    for (let i = 0; i < n; i++) {
      const px = anchorX - spanW * 0.5 + i * stepX;
      const isLead = i === leadIdx;
      add(
        px,
        hy,
        baseSz * (isLead ? 1.2 : 0.96),
        voices[i % voices.length],
        cols[i % cols.length],
        lean > 0 || i > (n - 1) / 2
      );
    }
    return { nodes, edges };
  }

  if (cue.shape === 'cantilever_left' || cue.shape === 'cantilever_right') {
    const side = cue.shape === 'cantilever_left' ? -1 : 1;
    const anchorX = cx + side * w * (portrait ? 0.17 : 0.24);
    const oppX = cx - side * w * (portrait ? 0.27 : 0.33);
    const regY = -reg * h * 0.07;

    const heroSz = d * (portrait ? 0.22 : 0.24);
    add(
      anchorX,
      cy + regY,
      heroSz,
      reg > 0 ? 5 : 3,
      reg > 0 ? 'entire_corpus_highlight' : 'humans',
      side > 0
    );

    const oppSz = d * (portrait ? 0.12 : 0.13);
    add(oppX, cy - regY * 0.8, oppSz, 2, 'ships', side < 0);

    const wingSz = d * (portrait ? 0.13 : 0.14);
    if (cue.count >= 3) {
      add(anchorX, cy - h * (portrait ? 0.26 : 0.27), wingSz, 6, 'symbols', side > 0);
    }
    if (cue.count >= 4) {
      add(anchorX, cy + h * (portrait ? 0.26 : 0.27), wingSz, 0, 'animals', side > 0);
    }
    if (cue.count >= 5) {
      const shoulderX = anchorX - side * (portrait ? w * 0.21 : w * 0.15);
      add(shoulderX, cy + h * (portrait ? 0.14 : 0.16), d * 0.105, 4, 'cross_corpus_matches', side > 0);
    }
    if (cue.count >= 6) {
      add(oppX, cy - h * 0.24, d * 0.105, 5, 'entire_corpus_highlight', side < 0);
    }
    return { nodes, edges };
  }

  if (cue.shape === 'pedestal') {
    const heroX = cx + lean * w * (portrait ? 0.05 : 0.08);
    const heroSz = d * (portrait ? 0.25 : 0.27);
    add(heroX, h * 0.40, heroSz, 3, 'humans', lean > 0);

    const plinthCount = portrait ? 3 : cue.count >= 7 ? 5 : 3;
    const spanW = w * (portrait ? 0.68 : 0.74);
    const stepX = spanW / Math.max(1, plinthCount - 1);
    const plinthSz = Math.min(stepX * 0.66, d * (portrait ? 0.16 : 0.175));
    for (let i = 0; i < plinthCount; i++) {
      const px = cx - spanW * 0.5 + i * stepX;
      const isCenter = i === Math.floor(plinthCount / 2);
      add(
        px,
        h * 0.78,
        plinthSz * (isCenter ? 1.08 : 0.98),
        i % 2 === 0 ? 0 : 1,
        i % 2 === 0 ? 'animals' : 'new_global',
        i > (plinthCount - 1) / 2
      );
    }

    if (cue.count >= 5) {
      add(heroX, h * 0.16, d * (portrait ? 0.125 : 0.135), 6, 'symbols', false);
    }
    if (cue.count >= 7) {
      const stepDx = portrait ? w * 0.26 : Math.min(w * 0.21, d * 0.30);
      const stepSz = d * (portrait ? 0.15 : 0.165);
      add(cx - stepDx, h * 0.59, stepSz, 2, 'ships', false);
      add(cx + stepDx, h * 0.59, stepSz, 2, 'ships', true);
    }
    return { nodes, edges };
  }

  if (cue.shape === 'soaring_crown') {
    const archCount = portrait
      ? Math.min(5, Math.max(3, cue.count - 2))
      : Math.min(7, Math.max(5, cue.count - 2));
    const archCenterX = cx + lean * w * (portrait ? 0.13 : 0.18);
    const archSpan = w * (lean !== 0 ? (portrait ? 0.62 : 0.56) : 0.78);
    const stepX = archSpan / Math.max(1, archCount - 1);
    const baseSz = Math.min(stepX * 0.62, d * (portrait ? 0.14 : 0.145));

    for (let i = 0; i < archCount; i++) {
      const u = archCount === 1 ? 0 : (i / (archCount - 1)) * 2 - 1;
      const px = archCenterX + u * archSpan * 0.5;
      const tiltLift = lean !== 0 ? -lean * u * 0.045 : 0;
      const py = h * (0.185 + 0.17 * (u * u) + tiltLift);
      const isApex = i === Math.floor(archCount / 2);
      const col: V4CollectionId = isApex
        ? 'entire_corpus_highlight'
        : Math.abs(u) < 0.55
        ? 'humans'
        : 'symbols';
      const voice = isApex ? 5 : Math.abs(u) < 0.55 ? 3 : 6;
      add(px, py, baseSz * (isApex ? 1.24 : 0.96), voice, col, lean > 0 || u > 0);
    }

    const fulcrumX = cx - lean * w * (portrait ? 0.18 : 0.24);
    add(fulcrumX, h * 0.76, d * (portrait ? 0.19 : 0.20), 3, 'humans', lean > 0);

    if (cue.count >= 9) {
      const wingX = lean !== 0 ? cx + lean * w * (portrait ? 0.22 : 0.26) : cx + w * 0.25;
      const counterX = lean !== 0 ? cx - lean * w * (portrait ? 0.30 : 0.34) : cx - w * 0.25;
      add(counterX, h * 0.54, d * 0.115, 2, 'ships', false);
      add(wingX, h * 0.68, d * 0.12, 2, 'ships', true);
    }
    return { nodes, edges };
  }

  if (cue.shape === 'sanctuary') {
    add(cx, h * 0.16, d * (portrait ? 0.125 : 0.13), 6, 'symbols', false);
    add(cx, cy, d * (portrait ? 0.22 : 0.24), 3, 'humans', false);
    add(cx, h * 0.84, d * (portrait ? 0.13 : 0.14), 0, 'animals', false);

    const innerDx = portrait ? w * 0.29 : Math.min(w * 0.23, d * 0.36);
    const innerSz = d * (portrait ? 0.12 : 0.13);
    add(cx - innerDx, cy - h * 0.14, innerSz, 5, 'entire_corpus_highlight', false);
    add(cx + innerDx, cy - h * 0.14, innerSz, 5, 'entire_corpus_highlight', true);
    add(cx - innerDx, cy + h * 0.14, innerSz, 2, 'ships', false);
    add(cx + innerDx, cy + h * 0.14, innerSz, 2, 'ships', true);

    if (cue.count >= 11) {
      const outerDx = portrait ? w * 0.34 : Math.min(w * 0.38, d * 0.58);
      const outerSz = d * (portrait ? 0.105 : 0.11);
      add(cx - outerDx, cy - h * 0.33, outerSz, 4, 'cross_corpus_matches', false);
      add(cx + outerDx, cy - h * 0.33, outerSz, 4, 'cross_corpus_matches', true);
      add(cx - outerDx, cy + h * 0.33, outerSz, 1, 'new_global', false);
      add(cx + outerDx, cy + h * 0.33, outerSz, 1, 'new_global', true);
    }
    return { nodes, edges };
  }

  if (cue.shape === 'sanctuary_mural') {
    // True Circular-Halo Bronze Age Rock Wall:
    // Iconic Hero inside strict circular #000000 negative-space halo (r >= 0.21*d),
    // tightly encircled by 10-12 upright guardians (r = 0.265*d), surrounded by organic
    // multi-scale circle-packed ships, animals, humans, and symbols (zero rectangular grid!).
    const heroX = cx;
    const heroY = cy * 0.96;
    const heroSz = d * 0.22;
    add(heroX, heroY, heroSz, 5, 'entire_corpus_highlight', false);

    // Tight circular guardian ring directly around the dark halo
    const haloR = d * 0.265;
    const guardCount = portrait ? 10 : 12;
    const guardSz = d * (portrait ? 0.078 : 0.088);
    for (let k = 0; k < guardCount; k++) {
      const a = -Math.PI * 0.5 + (k / guardCount) * TAU;
      const gx = heroX + Math.cos(a) * haloR;
      const gy = heroY + Math.sin(a) * haloR;
      if (hasClearance(nodes, gx, gy, guardSz, w, h, 0.45)) {
        add(gx, gy, guardSz, k % 2 === 0 ? 3 : 6, k % 2 === 0 ? 'humans' : 'symbols', Math.cos(a) > 0);
      }
    }

    const minOuterClear = d * 0.365;
    const halton = (idx: number, base: number) => {
      let f = 1;
      let r = 0;
      let n = idx;
      while (n > 0) {
        f /= base;
        r += f * (n % base);
        n = Math.floor(n / base);
      }
      return r;
    };

    // Pass 1: Large flanking horizontal ships in organic pockets
    const shipPockets = portrait
      ? [
          [0.24, 0.14],
          [0.76, 0.15],
          [0.22, 0.85],
          [0.78, 0.84],
          [0.50, 0.91],
        ]
      : [
          [0.14, 0.20],
          [0.86, 0.21],
          [0.13, 0.78],
          [0.87, 0.77],
          [0.24, 0.87],
          [0.76, 0.87],
          [0.25, 0.12],
          [0.75, 0.12],
        ];
    for (let i = 0; i < shipPockets.length; i++) {
      const [fx, fy] = shipPockets[i];
      const sx = fx * w;
      const sy = fy * h;
      const ssz = d * (portrait ? 0.105 : 0.118);
      if (
        Math.hypot(sx - heroX, sy - heroY) >= minOuterClear &&
        hasClearance(nodes, sx, sy, ssz, w, h, 0.47)
      ) {
        add(sx, sy, ssz, 2, 'ships', fx > 0.5);
      }
    }

    // Pass 2: Medium animals & humans via deterministic Halton + golden-angle organic scatter
    const targetMid = portrait ? 24 : 36;
    for (let i = 1; i <= 140 && nodes.length < targetMid; i++) {
      const u = halton(i, 2);
      const v = halton(i, 3);
      const px = w * (0.07 + 0.86 * u);
      const py = h * (0.07 + 0.86 * v);
      if (Math.hypot(px - heroX, py - heroY) < minOuterClear) continue;
      const isAnimal = i % 2 === 0;
      const sz = d * (0.086 + (i % 3) * 0.007);
      if (hasClearance(nodes, px, py, sz, w, h, 0.48)) {
        add(px, py, sz, isAnimal ? 0 : 3, isAnimal ? 'animals' : 'humans', px > cx);
      }
    }

    // Pass 3: Smaller symbols & new_global filling remaining organic pockets
    const targetAll = portrait ? 34 : 48;
    const fineCols: V4CollectionId[] = ['symbols', 'new_global', 'cross_corpus_matches'];
    const fineVoices = [4, 1, 6];
    for (let i = 141; i <= 360 && nodes.length < targetAll; i++) {
      const u = halton(i, 2);
      const v = halton(i, 3);
      const px = w * (0.065 + 0.87 * u);
      const py = h * (0.065 + 0.87 * v);
      if (Math.hypot(px - heroX, py - heroY) < minOuterClear) continue;
      const k = i % fineCols.length;
      const sz = d * (0.070 + (i % 3) * 0.004);
      if (hasClearance(nodes, px, py, sz, w, h, 0.47)) {
        add(px, py, sz, fineVoices[k], fineCols[k], px > cx);
      }
    }
    return { nodes, edges };
  }

  if (cue.shape === 'solar_river') {
    // Diagonal S-curve of solar wheels + central longship surfing the lower bend,
    // preserving vast untouched #000000 void in upper-left and lower-right corners.
    const curvePt = (u: number) => ({
      x: w * (0.14 + 0.72 * u + 0.065 * Math.sin(u * TAU)),
      y: h * (0.86 - 0.72 * u + 0.045 * Math.sin(u * TAU)),
    });

    // Large centerpiece longship at lower-left bend
    const shipP = curvePt(0.18);
    add(shipP.x + w * 0.03, shipP.y + h * 0.02, d * (portrait ? 0.19 : 0.20), 2, 'ships', false);

    // 7 graduated solar wheels along diagonal spine
    const wheelU = [0.34, 0.46, 0.58, 0.69, 0.79, 0.88, 0.96];
    for (let i = 0; i < wheelU.length; i++) {
      const u = wheelU[i];
      const p = curvePt(u);
      const sz = d * (0.135 - i * 0.0095);
      if (hasClearance(nodes, p.x, p.y, sz, w, h, 0.46)) {
        add(p.x, p.y, sz, i < 3 ? 5 : 6, i % 2 === 0 ? 'symbols' : 'entire_corpus_highlight', false);
      }
    }

    // Flanking animals & humans along riverbanks (never entering upper-left or lower-right void!)
    const bankOffsets: Array<{ u: number; nx: number; ny: number; col: V4CollectionId; voice: number; sz: number }> = [
      { u: 0.10, nx: -0.05, ny: -0.11, col: 'animals', voice: 0, sz: 0.105 },
      { u: 0.28, nx: -0.14, ny: -0.08, col: 'humans', voice: 3, sz: 0.095 },
      { u: 0.36, nx: 0.12, ny: 0.11, col: 'animals', voice: 1, sz: 0.095 },
      { u: 0.50, nx: -0.13, ny: -0.10, col: 'animals', voice: 0, sz: 0.09 },
      { u: 0.56, nx: 0.13, ny: 0.09, col: 'humans', voice: 3, sz: 0.088 },
      { u: 0.72, nx: -0.12, ny: -0.08, col: 'humans', voice: 3, sz: 0.082 },
      { u: 0.76, nx: 0.12, ny: 0.08, col: 'animals', voice: 0, sz: 0.082 },
      { u: 0.86, nx: -0.10, ny: -0.06, col: 'symbols', voice: 6, sz: 0.076 },
      { u: 0.92, nx: 0.08, ny: 0.09, col: 'humans', voice: 5, sz: 0.075 },
    ];
    for (const b of bankOffsets) {
      const p = curvePt(b.u);
      const bx = p.x + b.nx * w * (portrait ? 1.1 : 0.85);
      const by = p.y + b.ny * h * (portrait ? 0.75 : 0.95);
      // Guard upper-left and lower-right pure void corners
      if (bx < w * 0.36 && by < h * 0.34) continue;
      if (bx > w * 0.64 && by > h * 0.66) continue;
      const sz = d * b.sz;
      if (hasClearance(nodes, bx, by, sz, w, h, 0.46)) {
        add(bx, by, sz, b.voice, b.col, b.nx > 0);
      }
    }
    return { nodes, edges };
  }

  if (cue.shape === 'vortex_plume') {
    // Upright concentric spiral sanctuary in lower-left/center erupting into a 1-o'clock comet plume,
    // leaving upper-left pure #000000 void!
    const vx = portrait ? w * 0.42 : w * 0.35;
    const vy = portrait ? h * 0.67 : h * 0.62;

    // Eye core
    add(vx, vy, d * 0.088, 6, 'symbols', false);

    // Inner ring
    const r1 = d * 0.125;
    const n1 = 5;
    for (let i = 0; i < n1; i++) {
      const a = -Math.PI * 0.35 + (i / n1) * TAU;
      const px = vx + Math.cos(a) * r1;
      const py = vy + Math.sin(a) * r1;
      const sz = d * 0.072;
      if (hasClearance(nodes, px, py, sz, w, h, 0.45)) {
        add(px, py, sz, i % 2 === 0 ? 0 : 6, i % 2 === 0 ? 'animals' : 'symbols', Math.cos(a) > 0);
      }
    }

    // Outer sanctuary ring (warriors + bottom rim longships)
    const r2 = d * 0.255;
    const n2 = portrait ? 8 : 10;
    for (let i = 0; i < n2; i++) {
      const a = -Math.PI * 0.25 + (i / n2) * TAU;
      const px = vx + Math.cos(a) * r2;
      const py = vy + Math.sin(a) * r2;
      if (px < w * 0.34 && py < h * 0.34) continue;
      const isBottomShip = Math.sin(a) > 0.55;
      const sz = d * (isBottomShip ? 0.095 : 0.08);
      if (hasClearance(nodes, px, py, sz, w, h, 0.45)) {
        add(px, py, sz, isBottomShip ? 2 : 3, isBottomShip ? 'ships' : 'humans', Math.cos(a) > 0);
      }
    }

    // Ascending 1-o'clock soprano comet plume
    const plumeSteps = portrait ? 7 : 8;
    const startX = vx + d * 0.18;
    const startY = vy - d * 0.18;
    const endX = w * 0.87;
    const endY = h * 0.10;
    for (let i = 0; i < plumeSteps; i++) {
      const u = i / Math.max(1, plumeSteps - 1);
      const px = startX + (endX - startX) * u + Math.sin(u * Math.PI) * w * 0.04;
      const py = startY + (endY - startY) * u - Math.sin(u * Math.PI) * h * 0.03;
      const sz = d * (0.11 - u * 0.036);
      const col: V4CollectionId = i % 3 === 0 ? 'entire_corpus_highlight' : i % 2 === 0 ? 'humans' : 'symbols';
      const voice = i % 3 === 0 ? 5 : i % 2 === 0 ? 3 : 6;
      if (hasClearance(nodes, px, py, sz, w, h, 0.46)) {
        add(px, py, sz, voice, col, i % 2 === 1);
      }
    }
    return { nodes, edges };
  }

  if (cue.shape === 'lineage_spire') {
    // Diagonal pyramid/diamond genealogical tree (ZERO flat horizontal bar edges!)
    // Foundation vessel -> Tier 1 Hero -> diagonal diamond wings -> Tier 2 vessel -> diagonal wings -> hub -> generous zig-zag spire.
    const shipSz = d * (portrait ? 0.20 : 0.18);
    add(cx, h * 0.89, shipSz, 2, 'ships', false); // 0: foundation ship

    add(cx, h * 0.74, d * 0.142, 3, 'humans', false); // 1: tier 1 hero
    const t1Dx = portrait ? w * 0.28 : Math.min(w * 0.18, d * 0.26);
    add(cx - t1Dx, h * 0.655, d * 0.122, 0, 'animals', false); // 2: tier 1 left animal
    add(cx + t1Dx, h * 0.655, d * 0.122, 0, 'animals', true); // 3: tier 1 right animal

    add(cx, h * 0.56, d * 0.126, 2, 'ships', false); // 4: tier 2 mid ship
    const t2Dx = portrait ? w * 0.24 : Math.min(w * 0.155, d * 0.215);
    add(cx - t2Dx, h * 0.48, d * 0.096, 3, 'humans', false); // 5: tier 2 left figure
    add(cx + t2Dx, h * 0.48, d * 0.096, 0, 'animals', true); // 6: tier 2 right beast

    add(cx, h * 0.395, d * 0.115, 5, 'entire_corpus_highlight', false); // 7: branching hub
    const t3Dx = portrait ? w * 0.21 : Math.min(w * 0.135, d * 0.19);
    add(cx - t3Dx, h * 0.33, d * 0.082, 4, 'cross_corpus_matches', false); // 8: left upper branch
    add(cx + t3Dx, h * 0.33, d * 0.082, 4, 'cross_corpus_matches', true); // 9: right upper branch

    // Generous single-file zig-zag ascending spire (indices 10..15)
    const spireCount = 6;
    for (let i = 0; i < spireCount; i++) {
      const u = i / (spireCount - 1);
      const side = i % 2 === 0 ? 1 : -1;
      const sx = cx + side * (w * (portrait ? 0.13 : 0.095) * (1 - u * 0.62));
      const sy = h * (0.245 - u * 0.17);
      const ssz = d * (0.082 - u * 0.013);
      const col: V4CollectionId = i % 3 === 0 ? 'entire_corpus_highlight' : i % 2 === 0 ? 'symbols' : 'humans';
      const voice = i % 3 === 0 ? 5 : i % 2 === 0 ? 6 : 3;
      add(sx, sy, ssz, voice, col, side > 0);
    }

    const whiteEdge = (a: number, b: number) =>
      edges.push({ fromIdx: a, toIdx: b, rgb: '255,255,255', alpha: 0.78, width: 1.05 });

    whiteEdge(0, 1);
    whiteEdge(1, 2); // diagonal up-left
    whiteEdge(1, 3); // diagonal up-right
    whiteEdge(2, 4); // diagonal up-inward (diamond!)
    whiteEdge(3, 4); // diagonal up-inward (diamond!)
    whiteEdge(4, 5); // diagonal up-left
    whiteEdge(4, 6); // diagonal up-right
    whiteEdge(5, 7); // diagonal up-inward (diamond!)
    whiteEdge(6, 7); // diagonal up-inward (diamond!)
    whiteEdge(7, 8); // diagonal up-left
    whiteEdge(7, 9); // diagonal up-right
    whiteEdge(8, 10);
    whiteEdge(9, 10);
    for (let i = 10; i < 10 + spireCount - 1; i++) {
      whiteEdge(i, i + 1);
    }
    return { nodes, edges };
  }

  if (cue.shape === 'geodesic_constellation') {
    // 5 spacious island clusters with Prim MST measured-distance edges + dashed crimson cross-cluster links
    const specs: Array<{ x: number; y: number; sz: number; col: V4CollectionId; voice: number; cluster: number }> = portrait
      ? [
          // Cluster 0: Upper-left humans
          { x: 0.20, y: 0.26, sz: 0.095, col: 'humans', voice: 3, cluster: 0 },
          { x: 0.14, y: 0.40, sz: 0.082, col: 'humans', voice: 3, cluster: 0 },
          { x: 0.28, y: 0.41, sz: 0.088, col: 'humans', voice: 3, cluster: 0 },
          // Cluster 1: Center-left animals
          { x: 0.46, y: 0.30, sz: 0.092, col: 'animals', voice: 0, cluster: 1 },
          { x: 0.38, y: 0.18, sz: 0.080, col: 'animals', voice: 0, cluster: 1 },
          // Cluster 2: Center ships
          { x: 0.56, y: 0.50, sz: 0.115, col: 'ships', voice: 2, cluster: 2 },
          { x: 0.78, y: 0.47, sz: 0.098, col: 'ships', voice: 2, cluster: 2 },
          { x: 0.64, y: 0.63, sz: 0.092, col: 'ships', voice: 2, cluster: 2 },
          // Cluster 3: Upper-right symbols
          { x: 0.76, y: 0.14, sz: 0.092, col: 'symbols', voice: 6, cluster: 3 },
          { x: 0.86, y: 0.27, sz: 0.082, col: 'entire_corpus_highlight', voice: 5, cluster: 3 },
          { x: 0.65, y: 0.24, sz: 0.082, col: 'symbols', voice: 6, cluster: 3 },
          // Cluster 4: Lower pendant
          { x: 0.32, y: 0.64, sz: 0.092, col: 'new_global', voice: 1, cluster: 4 },
          { x: 0.28, y: 0.78, sz: 0.084, col: 'cross_corpus_matches', voice: 4, cluster: 4 },
          { x: 0.44, y: 0.89, sz: 0.082, col: 'new_global', voice: 1, cluster: 4 },
        ]
      : [
          // Cluster 0: Left humans
          { x: 0.10, y: 0.42, sz: 0.092, col: 'humans', voice: 3, cluster: 0 },
          { x: 0.18, y: 0.28, sz: 0.082, col: 'humans', voice: 3, cluster: 0 },
          { x: 0.22, y: 0.48, sz: 0.100, col: 'humans', voice: 3, cluster: 0 },
          { x: 0.15, y: 0.66, sz: 0.084, col: 'humans', voice: 3, cluster: 0 },
          // Cluster 1: Center-left animals
          { x: 0.38, y: 0.24, sz: 0.092, col: 'animals', voice: 0, cluster: 1 },
          { x: 0.41, y: 0.41, sz: 0.096, col: 'animals', voice: 0, cluster: 1 },
          { x: 0.34, y: 0.56, sz: 0.086, col: 'animals', voice: 0, cluster: 1 },
          // Cluster 2: Center ships
          { x: 0.54, y: 0.48, sz: 0.110, col: 'ships', voice: 2, cluster: 2 },
          { x: 0.65, y: 0.42, sz: 0.098, col: 'ships', voice: 2, cluster: 2 },
          { x: 0.60, y: 0.64, sz: 0.092, col: 'ships', voice: 2, cluster: 2 },
          // Cluster 3: Upper-right symbols
          { x: 0.78, y: 0.16, sz: 0.092, col: 'symbols', voice: 6, cluster: 3 },
          { x: 0.89, y: 0.22, sz: 0.084, col: 'entire_corpus_highlight', voice: 5, cluster: 3 },
          { x: 0.74, y: 0.32, sz: 0.088, col: 'symbols', voice: 6, cluster: 3 },
          { x: 0.86, y: 0.42, sz: 0.082, col: 'symbols', voice: 6, cluster: 3 },
          // Cluster 4: Lower pendant
          { x: 0.36, y: 0.73, sz: 0.090, col: 'new_global', voice: 1, cluster: 4 },
          { x: 0.36, y: 0.88, sz: 0.082, col: 'cross_corpus_matches', voice: 4, cluster: 4 },
          { x: 0.52, y: 0.84, sz: 0.084, col: 'new_global', voice: 1, cluster: 4 },
        ];

    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      add(sp.x * w, sp.y * h, d * sp.sz, sp.voice, sp.col, sp.x > 0.55);
    }

    // Prim's MST over spatial coordinates
    const n = nodes.length;
    const inTree = new Array<boolean>(n).fill(false);
    inTree[0] = true;
    const mstSet = new Set<string>();
    for (let step = 0; step < n - 1; step++) {
      let bestU = -1;
      let bestV = -1;
      let bestD = Infinity;
      for (let u = 0; u < n; u++) {
        if (!inTree[u]) continue;
        for (let v = 0; v < n; v++) {
          if (inTree[v]) continue;
          const dd = Math.hypot(nodes[u].x - nodes[v].x, nodes[u].y - nodes[v].y);
          if (dd < bestD) {
            bestD = dd;
            bestU = u;
            bestV = v;
          }
        }
      }
      if (bestU >= 0 && bestV >= 0) {
        inTree[bestV] = true;
        const a = Math.min(bestU, bestV);
        const b = Math.max(bestU, bestV);
        mstSet.add(`${a}:${b}`);
        edges.push({
          fromIdx: bestU,
          toIdx: bestV,
          rgb: '224,228,234',
          alpha: 0.84,
          width: 1.55,
          measureDistance: true,
        });
      }
    }

    // Subtle dashed crimson cross-cluster triangulation links
    const candidates: Array<{ u: number; v: number; d: number }> = [];
    for (let u = 0; u < n; u++) {
      for (let v = u + 1; v < n; v++) {
        if (specs[u].cluster === specs[v].cluster) continue;
        if (mstSet.has(`${u}:${v}`)) continue;
        const dd = Math.hypot(nodes[u].x - nodes[v].x, nodes[u].y - nodes[v].y);
        if (dd >= d * 0.18 && dd <= d * 0.55) {
          candidates.push({ u, v, d: dd });
        }
      }
    }
    candidates.sort((a, b) => a.d - b.d);
    for (let i = 0; i < Math.min(5, candidates.length); i++) {
      edges.push({
        fromIdx: candidates[i].u,
        toIdx: candidates[i].v,
        rgb: '172,78,74',
        alpha: 0.48,
        width: 0.95,
        dashed: true,
      });
    }
    return { nodes, edges };
  }

  if (cue.shape === 'hollow_rosette') {
    // Upright concentric hollow-contour sacred mandala with unified echoing rings (rot=0, shade=255, hollow=true)
    const innerCount = 8;
    const r1 = d * (portrait ? 0.23 : 0.22);
    const sz1 = d * (portrait ? 0.135 : 0.145);
    for (let i = 0; i < innerCount; i++) {
      const a = -Math.PI * 0.5 + (i / innerCount) * TAU;
      add(
        cx + Math.cos(a) * r1,
        cy + Math.sin(a) * r1,
        sz1,
        6,
        'symbols',
        false,
        true,
        1.4,
        0
      );
    }

    const outerCount = portrait ? 8 : 12;
    const r2 = d * (portrait ? 0.415 : 0.41);
    const sz2 = d * (portrait ? 0.082 : 0.086);
    for (let i = 0; i < outerCount; i++) {
      const a = -Math.PI * 0.5 + ((i + 0.5) / outerCount) * TAU;
      add(
        cx + Math.cos(a) * r2,
        cy + Math.sin(a) * r2,
        sz2,
        6,
        'symbols',
        false,
        true,
        0.95,
        1
      );
    }
    return { nodes, edges };
  }

  if (cue.shape === 'diptych') {
    const sz = d * (portrait ? 0.28 : 0.31);
    if (portrait) {
      const dy = h * 0.18;
      add(cx + lean * w * 0.06, cy - dy, sz, 3, 'humans', false);
      add(cx - lean * w * 0.06, cy + dy, sz, 0, 'animals', true);
    } else {
      const dx = Math.min(w * 0.22, d * 0.34);
      add(cx - dx, cy, sz, 3, 'humans', false);
      add(cx + dx, cy, sz, 3, 'humans', true);
    }
    return { nodes, edges };
  }

  if (cue.shape === 'counterweight') {
    const heroSz = d * (portrait ? 0.23 : 0.24);
    const midSz = d * (portrait ? 0.155 : 0.165);
    const crownSz = d * (portrait ? 0.115 : 0.12);
    const dx = portrait ? w * 0.31 : Math.min(w * 0.29, d * 0.44);
    const tilt = lean !== 0 ? lean * h * 0.055 : h * 0.04;

    add(cx, cy, heroSz, 3, 'humans', lean > 0);
    add(cx - dx, cy + tilt, midSz, 2, 'ships', false);
    add(cx + dx, cy - tilt, midSz, 2, 'ships', true);
    add(cx, h * (portrait ? 0.79 : 0.8), midSz * 1.06, 0, 'animals', false);
    add(cx, h * (portrait ? 0.21 : 0.19), crownSz, 6, 'symbols', false);

    if (cue.count >= 7) {
      const wingX = portrait ? w * 0.32 : Math.min(w * 0.36, d * 0.56);
      add(cx - wingX, h * 0.24, crownSz * 0.95, 5, 'cross_corpus_matches', false);
      add(cx + wingX, h * 0.76, crownSz * 0.95, 1, 'new_global', true);
    }
    if (cue.count >= 9) {
      const wingX = portrait ? w * 0.32 : Math.min(w * 0.36, d * 0.56);
      add(cx + wingX, h * 0.24, crownSz * 0.95, 5, 'cross_corpus_matches', true);
      add(cx - wingX, h * 0.76, crownSz * 0.95, 1, 'new_global', false);
    }
    return { nodes, edges };
  }

  if (cue.shape === 'pillar') {
    const n = Math.max(3, cue.count);
    const spanH = h * (portrait ? 0.76 : 0.78);
    const stepY = spanH / (n - 1);
    const sz = Math.min(stepY * 0.72, d * 0.18);
    const anchorX = cx + lean * w * (portrait ? 0.10 : 0.16);
    const cols: V4CollectionId[] = ['symbols', 'ships', 'humans', 'new_global', 'animals', 'entire_corpus_highlight', 'cross_corpus_matches'];
    const voices = [6, 2, 3, 1, 0, 5, 4];
    for (let i = 0; i < n; i++) {
      const py = cy - spanH * 0.5 + i * stepY;
      add(anchorX, py, sz * (i === Math.floor(n / 2) ? 1.12 : 1), voices[i % voices.length], cols[i % cols.length], lean > 0);
    }
    return { nodes, edges };
  }

  if (cue.shape === 'frieze') {
    const n = Math.max(3, cue.count);
    const cols: V4CollectionId[] = ['symbols', 'ships', 'humans', 'entire_corpus_highlight', 'humans', 'ships', 'symbols'];
    const voices = [6, 2, 3, 5, 3, 2, 4];
    const lineY = cy - reg * h * 0.12;
    if (portrait) {
      const spanH = h * 0.76;
      const stepY = spanH / (n - 1);
      const sz = Math.min(stepY * 0.72, w * 0.24);
      const px = cx + lean * w * 0.08;
      for (let i = 0; i < n; i++) {
        const py = cy - spanH * 0.5 + i * stepY;
        const center = i === Math.floor(n / 2);
        add(px, py, sz * (center ? 1.16 : 0.96), voices[i % voices.length], cols[i % cols.length], i > n / 2);
      }
    } else {
      const spanW = w * 0.80;
      const stepX = spanW / (n - 1);
      const sz = Math.min(stepX * 0.72, h * 0.22);
      for (let i = 0; i < n; i++) {
        const px = cx - spanW * 0.5 + i * stepX;
        const center = i === Math.floor(n / 2);
        add(px, lineY, sz * (center ? 1.18 : 0.96), voices[i % voices.length], cols[i % cols.length], i > n / 2);
      }
    }
    return { nodes, edges };
  }

  if (cue.shape === 'antiphony') {
    const perSide = Math.max(2, Math.floor(cue.count / 2));
    const sideOffset = portrait ? h * 0.24 : Math.min(w * 0.27, d * 0.42);
    const clusterR = portrait ? Math.min(w * 0.28, h * 0.14) : Math.min(w * 0.16, h * 0.26);
    const coreSz = d * (portrait ? 0.17 : 0.185);
    const satSz = d * (portrait ? 0.105 : 0.115);

    for (const side of [-1, 1]) {
      const ox = portrait ? cx : cx + side * sideOffset;
      const oy = portrait ? cy + side * sideOffset : cy;
      const isRight = side > 0;
      const emphasis = lean === side ? 1.08 : 1.0;
      add(ox, oy, coreSz * emphasis, isRight ? 3 : 2, isRight ? 'humans' : 'ships', isRight);
      const sats = perSide - 1;
      for (let j = 0; j < sats; j++) {
        const a = -Math.PI * 0.5 + (j / Math.max(1, sats)) * TAU;
        const sx = ox + Math.cos(a) * clusterR;
        const sy = oy + Math.sin(a) * clusterR;
        const col: V4CollectionId = isRight
          ? j % 2 === 0
            ? 'entire_corpus_highlight'
            : 'symbols'
          : j % 2 === 0
          ? 'ships'
          : 'animals';
        add(sx, sy, satSz, isRight ? (j % 2 === 0 ? 5 : 6) : j % 2 === 0 ? 2 : 0, col, isRight);
      }
    }
    return { nodes, edges };
  }

  if (cue.shape === 'striae') {
    const mainCount = portrait ? 5 : 7;
    const spanW = w * 0.80;
    const stepX = spanW / (mainCount - 1);
    const mainSz = Math.min(stepX * 0.68, d * 0.14);

    for (let i = 0; i < mainCount; i++) {
      const px = cx - spanW * 0.5 + i * stepX;
      const isCenter = i === Math.floor(mainCount / 2);
      const col: V4CollectionId = isCenter
        ? 'entire_corpus_highlight'
        : i % 2 === 0
        ? 'cross_corpus_matches'
        : 'symbols';
      add(px, cy, mainSz * (isCenter ? 1.15 : 0.96), isCenter ? 5 : 4, col, i > mainCount / 2);
    }

    if (cue.count >= 13) {
      const railCount = portrait ? 3 : 5;
      const railSpan = w * 0.68;
      const railStep = railSpan / (railCount - 1);
      const railSz = Math.min(railStep * 0.56, d * 0.105);
      for (const ry of [h * 0.25, h * 0.75]) {
        const isTop = ry < cy;
        for (let i = 0; i < railCount; i++) {
          const px = cx - railSpan * 0.5 + i * railStep;
          add(
            px,
            ry,
            railSz,
            isTop ? 6 : 0,
            isTop ? 'symbols' : 'animals',
            i > railCount / 2
          );
        }
      }
    } else {
      add(cx, h * 0.24, mainSz * 0.88, 6, 'symbols', false);
      add(cx, h * 0.76, mainSz * 0.88, 0, 'animals', false);
    }
    return { nodes, edges };
  }

  if (cue.shape === 'tapestry') {
    const spineCount = portrait ? 7 : 5;
    const spineSpan = h * 0.78;
    const spineStep = spineSpan / (spineCount - 1);
    const spineSz = Math.min(spineStep * 0.72, d * 0.15);
    const spineCols: V4CollectionId[] = [
      'symbols',
      'ships',
      'humans',
      'entire_corpus_highlight',
      'animals',
      'new_global',
      'cross_corpus_matches',
    ];
    const spineVoices = [6, 2, 3, 5, 0, 1, 4];

    for (let i = 0; i < spineCount; i++) {
      const py = cy - spineSpan * 0.5 + i * spineStep;
      add(cx, py, spineSz, spineVoices[i % spineVoices.length], spineCols[i % spineCols.length], false);
    }

    const pairRows = portrait ? 5 : 4;
    const rowSpan = h * 0.72;
    const rowStep = rowSpan / (pairRows - 1);
    const colSz = Math.min(rowStep * 0.64, d * 0.125);
    const innerDx = portrait ? w * 0.30 : Math.min(w * 0.23, d * 0.34);
    const outerDx = portrait ? w * 0.42 : Math.min(w * 0.39, d * 0.60);
    const includeOuter = !portrait;

    for (let r = 0; r < pairRows; r++) {
      const py = cy - rowSpan * 0.5 + r * rowStep;
      const colA: V4CollectionId = r % 2 === 0 ? 'humans' : 'ships';
      const voiceA = r % 2 === 0 ? 3 : 2;
      add(cx - innerDx, py, colSz, voiceA, colA, false);
      add(cx + innerDx, py, colSz, voiceA, colA, true);

      if (includeOuter && nodes.length + 2 <= cue.count) {
        const colB: V4CollectionId = r % 2 === 0 ? 'animals' : 'symbols';
        const voiceB = r % 2 === 0 ? 0 : 4;
        add(cx - outerDx, py, colSz * 0.86, voiceB, colB, false);
        add(cx + outerDx, py, colSz * 0.86, voiceB, colB, true);
      }
    }
    return { nodes, edges };
  }

  if (cue.shape === 'rosettes') {
    const clusterCount = cue.count >= 35 ? 7 : cue.count >= 26 ? 5 : 3;
    const specs: Array<{
      x: number;
      y: number;
      heroCol: V4CollectionId;
      ringCol: V4CollectionId;
      voice: number;
      ringCount: number;
    }> =
      clusterCount === 3
        ? portrait
          ? [
              { x: w * 0.5, y: h * 0.2, heroCol: 'humans', ringCol: 'symbols', voice: 3, ringCount: 5 },
              { x: w * 0.5, y: h * 0.5, heroCol: 'ships', ringCol: 'ships', voice: 2, ringCount: 6 },
              { x: w * 0.5, y: h * 0.8, heroCol: 'animals', ringCol: 'new_global', voice: 0, ringCount: 5 },
            ]
          : [
              { x: w * 0.22, y: h * 0.5, heroCol: 'ships', ringCol: 'ships', voice: 2, ringCount: 5 },
              { x: w * 0.5, y: h * 0.5, heroCol: 'humans', ringCol: 'symbols', voice: 3, ringCount: 6 },
              { x: w * 0.78, y: h * 0.5, heroCol: 'animals', ringCol: 'cross_corpus_matches', voice: 0, ringCount: 5 },
            ]
        : clusterCount === 5
        ? portrait
          ? [
              { x: w * 0.5, y: h * 0.15, heroCol: 'humans', ringCol: 'humans', voice: 5, ringCount: 5 },
              { x: w * 0.26, y: h * 0.39, heroCol: 'animals', ringCol: 'symbols', voice: 0, ringCount: 4 },
              { x: w * 0.74, y: h * 0.39, heroCol: 'ships', ringCol: 'ships', voice: 2, ringCount: 4 },
              { x: w * 0.26, y: h * 0.72, heroCol: 'new_global', ringCol: 'symbols', voice: 1, ringCount: 4 },
              { x: w * 0.74, y: h * 0.72, heroCol: 'cross_corpus_matches', ringCol: 'humans', voice: 6, ringCount: 4 },
            ]
          : [
              { x: w * 0.5, y: h * 0.5, heroCol: 'humans', ringCol: 'humans', voice: 3, ringCount: 6 },
              { x: w * 0.2, y: h * 0.26, heroCol: 'animals', ringCol: 'symbols', voice: 0, ringCount: 4 },
              { x: w * 0.8, y: h * 0.26, heroCol: 'ships', ringCol: 'ships', voice: 2, ringCount: 4 },
              { x: w * 0.2, y: h * 0.74, heroCol: 'new_global', ringCol: 'symbols', voice: 1, ringCount: 4 },
              { x: w * 0.8, y: h * 0.74, heroCol: 'cross_corpus_matches', ringCol: 'symbols', voice: 6, ringCount: 4 },
            ]
        : portrait
        ? [
            { x: w * 0.5, y: h * 0.13, heroCol: 'humans', ringCol: 'humans', voice: 5, ringCount: 4 },
            { x: w * 0.25, y: h * 0.32, heroCol: 'animals', ringCol: 'animals', voice: 0, ringCount: 4 },
            { x: w * 0.75, y: h * 0.32, heroCol: 'ships', ringCol: 'ships', voice: 2, ringCount: 4 },
            { x: w * 0.5, y: h * 0.51, heroCol: 'entire_corpus_highlight', ringCol: 'symbols', voice: 3, ringCount: 6 },
            { x: w * 0.25, y: h * 0.70, heroCol: 'symbols', ringCol: 'symbols', voice: 4, ringCount: 4 },
            { x: w * 0.75, y: h * 0.70, heroCol: 'new_global', ringCol: 'new_global', voice: 1, ringCount: 4 },
            { x: w * 0.5, y: h * 0.88, heroCol: 'cross_corpus_matches', ringCol: 'humans', voice: 6, ringCount: 4 },
          ]
        : [
            { x: w * 0.31, y: h * 0.22, heroCol: 'humans', ringCol: 'humans', voice: 5, ringCount: 4 },
            { x: w * 0.69, y: h * 0.22, heroCol: 'ships', ringCol: 'ships', voice: 2, ringCount: 4 },
            { x: w * 0.17, y: h * 0.5, heroCol: 'animals', ringCol: 'animals', voice: 0, ringCount: 4 },
            { x: w * 0.5, y: h * 0.5, heroCol: 'entire_corpus_highlight', ringCol: 'symbols', voice: 3, ringCount: 6 },
            { x: w * 0.83, y: h * 0.5, heroCol: 'symbols', ringCol: 'symbols', voice: 4, ringCount: 4 },
            { x: w * 0.31, y: h * 0.78, heroCol: 'new_global', ringCol: 'new_global', voice: 1, ringCount: 4 },
            { x: w * 0.69, y: h * 0.78, heroCol: 'cross_corpus_matches', ringCol: 'humans', voice: 6, ringCount: 4 },
          ];

    const ringR =
      clusterCount === 3
        ? d * (portrait ? 0.165 : 0.19)
        : clusterCount === 5
        ? d * (portrait ? 0.135 : 0.15)
        : d * (portrait ? 0.115 : 0.125);
    const heroSz = ringR * 0.78;
    const satSz = ringR * 0.46;

    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      add(sp.x, sp.y, heroSz, sp.voice, sp.heroCol, false);
      for (let k = 0; k < sp.ringCount; k++) {
        const a = -Math.PI * 0.5 + (k / sp.ringCount) * TAU;
        add(sp.x + Math.cos(a) * ringR, sp.y + Math.sin(a) * ringR, satSz, sp.voice, sp.ringCol, false);
      }
    }
    return { nodes, edges };
  }

  if (cue.shape === 'cathedral') {
    add(cx, h * 0.11, d * (portrait ? 0.115 : 0.12), 6, 'symbols', false);
    add(cx, h * 0.28, d * (portrait ? 0.135 : 0.14), 5, 'entire_corpus_highlight', false);
    add(cx, h * 0.48, d * (portrait ? 0.21 : 0.23), 3, 'humans', false);
    add(cx, h * 0.69, d * (portrait ? 0.135 : 0.14), 2, 'ships', false);

    const ribTopDx = portrait ? w * 0.20 : Math.min(w * 0.14, d * 0.22);
    const ribMidDx = portrait ? w * 0.27 : Math.min(w * 0.21, d * 0.32);
    add(cx - ribTopDx, h * 0.23, d * 0.11, 5, 'entire_corpus_highlight', false);
    add(cx + ribTopDx, h * 0.23, d * 0.11, 5, 'entire_corpus_highlight', true);
    add(cx - ribMidDx, h * 0.46, d * (portrait ? 0.13 : 0.14), 3, 'humans', false);
    add(cx + ribMidDx, h * 0.46, d * (portrait ? 0.13 : 0.14), 3, 'humans', true);

    const buttressDx = portrait ? w * 0.34 : Math.min(w * 0.32, d * 0.48);
    add(cx - buttressDx, h * 0.65, d * (portrait ? 0.12 : 0.13), 2, 'ships', false);
    add(cx + buttressDx, h * 0.65, d * (portrait ? 0.12 : 0.13), 2, 'ships', true);

    if (!portrait && cue.count >= 24) {
      const pinnacleDx = Math.min(w * 0.41, d * 0.62);
      add(cx - pinnacleDx, h * 0.72, d * 0.105, 4, 'cross_corpus_matches', false);
      add(cx + pinnacleDx, h * 0.72, d * 0.105, 4, 'cross_corpus_matches', true);
      const innerAltarDx = Math.min(w * 0.16, d * 0.24);
      add(cx - innerAltarDx, h * 0.69, d * 0.11, 4, 'symbols', false);
      add(cx + innerAltarDx, h * 0.69, d * 0.11, 4, 'symbols', true);
    }

    const plinthN = portrait ? 5 : cue.count >= 28 ? 7 : 5;
    const spanW = w * (portrait ? 0.80 : 0.84);
    const stepX = spanW / Math.max(1, plinthN - 1);
    const plinthSz = Math.min(stepX * 0.62, d * 0.13);
    for (let i = 0; i < plinthN; i++) {
      const px = cx - spanW * 0.5 + i * stepX;
      add(
        px,
        h * 0.87,
        plinthSz * (i === Math.floor(plinthN / 2) ? 1.08 : 0.96),
        i % 2 === 0 ? 0 : 1,
        i % 2 === 0 ? 'animals' : 'new_global',
        i > (plinthN - 1) / 2
      );
    }
    return { nodes, edges };
  }

  // 'tableau' — Supreme Climactic Museum Wall (42 crisp, generously spaced, bilaterally mirrored carvings)
  const cols = portrait ? 4 : 7;
  const rows = portrait ? 9 : 6;
  const padX = w * 0.08;
  const padY = h * 0.08;
  const cellW = (w - padX * 2) / cols;
  const cellH = (h - padY * 2) / rows;
  const sz = Math.min(cellW, cellH) * 0.72;
  const rowCols: V4CollectionId[] = [
    'symbols',
    'ships',
    'humans',
    'entire_corpus_highlight',
    'new_global',
    'animals',
  ];
  const rowVoices = [6, 2, 3, 5, 1, 0];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const px = padX + (c + 0.5) * cellW;
      const py = padY + (r + 0.5) * cellH;
      add(
        px,
        py,
        sz,
        rowVoices[r % rowVoices.length],
        rowCols[r % rowCols.length],
        c >= cols / 2
      );
    }
  }
  return { nodes, edges };
}

let cachedW = 0;
let cachedH = 0;
let cachedLayouts: Pose[][] = [];
let cachedEdges: EdgeSpec[][] = [];

function prepareChoreography(w: number, h: number): void {
  if (w === cachedW && h === cachedH && cachedLayouts.length) return;
  cachedW = w;
  cachedH = h;
  cachedLayouts = [];
  cachedEdges = [];

  for (let ci = 0; ci < COUNTERWEIGHT_CUES.length; ci++) {
    const built = buildLayout(COUNTERWEIGHT_CUES[ci], w, h);
    for (let j = 0; j < built.nodes.length; j++) {
      built.nodes[j].key = ci * 64 + j;
    }
    cachedLayouts.push(built.nodes);
    cachedEdges.push(built.edges);
  }
}

export function counterweightGlyphIndex(
  collection: V4CollectionId,
  key: number,
  step: number,
  layoutStep = 0
): number {
  const walk = COUNTERWEIGHT_CURATED_WALKS[collection];
  const period = Math.max(2, 2 * (walk.length - 1));
  const pos = (((Math.floor(key * 3) + step + layoutStep) % period) + period) % period;
  return walk[pos < walk.length ? pos : period - pos];
}

export function makeCounterweightFrame(
  t: number,
  w: number,
  h: number,
  layoutStep = NEUTRAL_SEPARATION_STEP
): CounterweightForm[] {
  prepareChoreography(w, h);
  const frame = getCounterweightEvent(t);
  const nodes = cachedLayouts[frame.cue] ?? [];

  return nodes.map((n) => {
    const separated = separateArchivePlacement(n, w, h, layoutStep);
    const walkSeed = n.walkOffset !== undefined ? n.walkOffset : n.key;
    return {
      ...n,
      x: separated.x,
      y: separated.y,
      size: separated.size,
      rot: 0 as const,
      shade: 255 as const,
      index: counterweightGlyphIndex(n.collection, walkSeed, frame.steps[n.voice] ?? 0, layoutStep),
    };
  });
}

const hollowPoolCache = new WeakMap<PetroglyphArchive, number[]>();

const LEGACY_BASE = 9998;
const LEGACY_V4_START: Record<V4CollectionId, number> = {
  new_global: 0,
  entire_corpus_highlight: 420,
  animals: 870,
  ships: 1290,
  humans: 1710,
  symbols: 2130,
  cross_corpus_matches: 2550,
};

function resolveCurated(archive: PetroglyphArchive, collection: V4CollectionId, idx: number): number {
  const slice = archive.getCollectionSlice?.(collection);
  if (!slice || archive.baseCount === LEGACY_BASE) return idx;
  const local = idx - LEGACY_BASE - LEGACY_V4_START[collection];
  return getCollectionSliceIndex(slice, local);
}

function getSmoothHollowPool(archive: PetroglyphArchive): number[] {
  const cached = hollowPoolCache.get(archive);
  if (cached) return cached;
  const pool: number[] = [];
  const symbols = COUNTERWEIGHT_CURATED_WALKS.symbols.map((idx) => resolveCurated(archive, 'symbols', idx));
  for (const idx of symbols) {
    const contours = archive.getGlyph(idx).contours;
    if (contours.length >= 2 && contours.length <= 4) {
      pool.push(idx);
    }
  }
  const finalPool = pool.length > 0 ? pool : symbols;
  hollowPoolCache.set(archive, finalPool);
  return finalPool;
}

export function counterweightPlacements(
  archive: PetroglyphArchive,
  t: number,
  w: number,
  h: number,
  layoutStep: number,
  activeCollection: ArchiveCollectionId = 'all'
): ArchivePlacement[] {
  const frame = getCounterweightEvent(t);
  return makeCounterweightFrame(t, w, h, layoutStep).map((n, idx) => {
    let baseIndex = resolveCurated(archive, n.collection, n.index);
    if (n.hollow && activeCollection === 'all') {
      const pool = getSmoothHollowPool(archive);
      const step = frame.steps[n.voice] ?? 0;
      const pos = ((step + (n.walkOffset ?? 0) + layoutStep) % pool.length + pool.length) % pool.length;
      baseIndex = pool[pos];
    }
    const resolvedIdx =
      activeCollection !== 'all' && typeof archive.resolveInCollection === 'function'
        ? archive.resolveInCollection(baseIndex, activeCollection)
        : baseIndex;
    return {
      key: n.key,
      glyph: archive.getGlyph(resolvedIdx ?? idx),
      x: n.x,
      y: n.y,
      size: n.size,
      rot: 0,
      flip: n.flip,
      shade: 255,
      ...(n.hollow ? { hollow: true, hollowWeight: n.hollowWeight } : {}),
    };
  });
}

const descriptorCache = new WeakMap<PetroglyphArchive, Map<number, Float32Array>>();

function getArchiveDescriptor(archive: PetroglyphArchive, index: number): Float32Array {
  let map = descriptorCache.get(archive);
  if (!map) {
    map = new Map();
    descriptorCache.set(archive, map);
  }
  const hit = map.get(index);
  if (hit) return hit;
  const desc = silhouetteDescriptor(archive.getGlyph(index).contours);
  map.set(index, desc);
  return desc;
}

/**
 * Returns crisp genealogical / geodesic constellation edge overlays for `lineage_spire`
 * and `geodesic_constellation` cues, using real measured `silhouetteDistance` labels.
 */
export function counterweightOverlays(
  archive: PetroglyphArchive,
  t: number,
  w: number,
  h: number,
  layoutStep = NEUTRAL_SEPARATION_STEP,
  activeCollection: ArchiveCollectionId = 'all'
): ArchiveSceneOverlay {
  prepareChoreography(w, h);
  const frame = getCounterweightEvent(t);
  const cue = COUNTERWEIGHT_CUES[frame.cue];
  if (!cue || (cue.shape !== 'lineage_spire' && cue.shape !== 'geodesic_constellation')) {
    return { edges: [], badges: [] };
  }

  const specs = cachedEdges[frame.cue] ?? [];
  const forms = makeCounterweightFrame(t, w, h, layoutStep);
  const resolvedIndices = new Map<number, number>();
  const resolveAt = (idx: number) => {
    let r = resolvedIndices.get(idx);
    if (r !== undefined) return r;
    const f = forms[idx];
    r =
      activeCollection !== 'all' && typeof archive.resolveInCollection === 'function'
        ? archive.resolveInCollection(f.index, activeCollection)
        : resolveCurated(archive, f.collection, f.index);
    resolvedIndices.set(idx, r);
    return r;
  };

  const edges: ArchiveEdgeOverlay[] = [];
  for (const sp of specs) {
    const a = forms[sp.fromIdx];
    const b = forms[sp.toIdx];
    if (!a || !b) continue;
    let label: string | undefined;
    if (sp.measureDistance) {
      const dA = getArchiveDescriptor(archive, resolveAt(sp.fromIdx));
      const dB = getArchiveDescriptor(archive, resolveAt(sp.toIdx));
      label = String(Math.max(4, Math.round(silhouetteDistance(dA, dB) * 100)));
    }
    edges.push({
      fromKey: a.key,
      toKey: b.key,
      rgb: sp.rgb,
      alpha: sp.alpha,
      width: sp.width,
      ...(sp.dashed ? { dashed: true } : {}),
      ...(label !== undefined ? { label } : {}),
    });
  }

  return { edges, badges: [] };
}
