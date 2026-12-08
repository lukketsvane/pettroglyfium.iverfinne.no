import type { ArchiveCollectionId, PetroglyphArchive, V4CollectionId } from '../audio/petroglyphLib';
import type { ArchivePlacement } from './archiveViewMorph';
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
  | 'void';

export interface CounterweightCue {
  at: number;
  label: string;
  shape: CounterweightShape;
  count: number;
  blend: number;
}

interface Pose {
  key: number;
  x: number;
  y: number;
  size: number;
  rot: 0;
  flip: boolean;
  shade: 255;
  voice: number; // 0: sub/animals, 1: bass/new_global, 2: harmony/ships, 3: voice/humans, 4: perc/symbols+twins
  collection: V4CollectionId;
}

interface Pair {
  from: Pose;
  to: Pose;
  delay: number;
}

export interface CounterweightEventFrame {
  at: number;
  steps: number[];
  cue: number;
  progress: number;
  mask: number;
}

export interface CounterweightForm extends Pose {
  index: number;
}

/**
 * 36 precision-timed cinema cues directed directly against the measured waveform
 * and acoustic structure of `Mosseveien — Counterweight` (268.00s).
 *
 * Strict aesthetic laws:
 *   - Every carving stays strictly upright (`rot = 0`) and non-pulsing.
 *   - Every carving stays bold and unmistakably legible (never microscopic dust).
 *   - Real silences (`27.5s`, `102.75s`, `190.25s`, `266.25s`) become true `#000000` cinema blackouts.
 *   - Real smash-cuts (`28.0s`, `104.0s`, `193.0s`, `242.0s`) cut instantaneously on the exact frame.
 */
export const COUNTERWEIGHT_CUES: readonly CounterweightCue[] = [
  { at: 0.0, label: 'Prologue — Stillness', shape: 'monolith', count: 1, blend: 0 },
  { at: 3.25, label: 'First Breath — Counterweight', shape: 'counterweight', count: 5, blend: 1.8 },
  { at: 9.8, label: 'Caesura I', shape: 'monolith', count: 1, blend: 1.1 },
  { at: 12.0, label: 'Antiphony I', shape: 'antiphony', count: 6, blend: 1.6 },
  { at: 19.0, label: 'Stillness Before Awakening', shape: 'monolith', count: 1, blend: 1.0 },
  { at: 21.0, label: 'Totem Awakening', shape: 'pillar', count: 5, blend: 1.8 },
  { at: 27.5, label: 'Breath Blackout', shape: 'void', count: 0, blend: 0 },
  { at: 28.0, label: 'First Weight — Diptych', shape: 'diptych', count: 2, blend: 0 },
  { at: 33.5, label: 'Counterweight Equilibrium', shape: 'counterweight', count: 7, blend: 2.1 },
  { at: 39.5, label: 'Solo Horn — Cinema Frieze', shape: 'frieze', count: 7, blend: 1.9 },
  { at: 48.0, label: 'Voice & Vessel Dialogue', shape: 'antiphony', count: 10, blend: 2.2 },
  { at: 56.5, label: 'Counterweight Engine', shape: 'rosettes', count: 19, blend: 1.8 },
  { at: 64.0, label: 'Five-Voice Sanctuary', shape: 'rosettes', count: 29, blend: 2.0 },
  { at: 73.75, label: 'First Peak — Ceremonial Tapestry', shape: 'tapestry', count: 25, blend: 1.4 },
  { at: 86.0, label: 'Interlocking Cathedral', shape: 'cathedral', count: 28, blend: 2.1 },
  { at: 96.0, label: 'Contraction Before Break', shape: 'counterweight', count: 9, blend: 1.9 },
  { at: 102.75, label: 'Blackout I — Dead Silence', shape: 'void', count: 0, blend: 0 },
  { at: 104.0, label: 'Percussion Striae I', shape: 'striae', count: 9, blend: 0 },
  { at: 112.0, label: 'Percussion Striae II', shape: 'striae', count: 17, blend: 1.3 },
  { at: 124.0, label: 'Midpoint Whisper', shape: 'frieze', count: 5, blend: 2.0 },
  { at: 128.5, label: 'Golden-Ratio Stillness', shape: 'monolith', count: 1, blend: 1.4 },
  { at: 131.75, label: 'Subterranean Diptych', shape: 'diptych', count: 2, blend: 0.45 },
  { at: 140.5, label: 'Gathering Cathedral', shape: 'cathedral', count: 22, blend: 1.9 },
  { at: 150.0, label: 'Ceremonial Tapestry II', shape: 'tapestry', count: 29, blend: 2.1 },
  { at: 159.5, label: 'First Grand Climax — Seven Clusters', shape: 'rosettes', count: 37, blend: 1.2 },
  { at: 170.25, label: 'Subterranean Cut', shape: 'monolith', count: 3, blend: 0.6 },
  { at: 181.25, label: 'Ghostly Pillar', shape: 'pillar', count: 3, blend: 1.4 },
  { at: 186.0, label: 'Last Whisper Before Void', shape: 'monolith', count: 1, blend: 1.5 },
  { at: 190.25, label: 'The Great Blackout', shape: 'void', count: 0, blend: 0 },
  { at: 193.0, label: 'Final Act Rebirth', shape: 'diptych', count: 2, blend: 0 },
  { at: 196.0, label: 'Rebuilding Counterweight', shape: 'counterweight', count: 9, blend: 1.6 },
  { at: 200.0, label: 'Final Tapestry', shape: 'tapestry', count: 25, blend: 1.8 },
  { at: 209.75, label: 'Apotheosis I — Cathedral', shape: 'cathedral', count: 32, blend: 1.1 },
  { at: 222.0, label: 'Apotheosis II — Pantheon', shape: 'rosettes', count: 41, blend: 1.7 },
  { at: 234.75, label: 'Supreme Peak — Archival Tableau', shape: 'tableau', count: 42, blend: 0.85 },
  { at: 242.0, label: 'Cliff-Edge Cut', shape: 'monolith', count: 1, blend: 0 },
  { at: 244.0, label: 'Epilogue — Counterweight Echo', shape: 'counterweight', count: 5, blend: 1.8 },
  { at: 250.0, label: 'Final Chamber', shape: 'monolith', count: 3, blend: 2.0 },
  { at: 258.0, label: 'Last Ancestral Form', shape: 'monolith', count: 1, blend: 2.0 },
  { at: 266.25, label: 'Final Blackout', shape: 'void', count: 0, blend: 0.7 },
];

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = (x: number) => {
  const p = clamp(x);
  return p * p * p * (p * (6 * p - 15) + 10);
};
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

// Decode the 1,588 measured 5-stem onset events from base64
const rawBytes = Uint8Array.from(atob(COUNTERWEIGHT_ANALYSIS.data), (c) => c.charCodeAt(0));
const eventMap = new Map<number, number>();
for (let i = 0; i < rawBytes.length; i += 4) {
  const frameIdx = rawBytes[i] * 256 + rawBytes[i + 1];
  const ms = Math.round(
    (frameIdx * COUNTERWEIGHT_ANALYSIS.eventStep + COUNTERWEIGHT_ANALYSIS.eventOffset) * 1000
  );
  eventMap.set(ms, (eventMap.get(ms) ?? 0) | rawBytes[i + 2]);
}

// Always ensure cue start/end points exist cleanly in the event timeline
for (const c of COUNTERWEIGHT_CUES) {
  const startMs = Math.round(c.at * 1000);
  eventMap.set(startMs, eventMap.get(startMs) ?? 0);
  if (c.blend > 0) {
    // Insert smooth 30ms choreography ticks during intentional chapter morphs so transitions glide like 35mm cinema!
    const endMs = Math.round(Math.min(COUNTERWEIGHT_ANALYSIS.duration, c.at + c.blend) * 1000);
    for (let ms = startMs; ms <= endMs; ms += 32) {
      if (!eventMap.has(ms)) eventMap.set(ms, 0);
    }
    eventMap.set(endMs, eventMap.get(endMs) ?? 0);
  }
}
eventMap.set(Math.round(COUNTERWEIGHT_ANALYSIS.duration * 1000), 0);

const stepCounters = [0, 0, 0, 0, 0];
export const COUNTERWEIGHT_FRAMES: CounterweightEventFrame[] = [];
for (const [ms, mask] of Array.from(eventMap).sort((a, b) => a[0] - b[0])) {
  const at = ms / 1000;
  const ci = cueIndex(at);
  const c = COUNTERWEIGHT_CUES[ci];
  const progress =
    ci === 0 || c.blend === 0 || ms >= Math.round((c.at + c.blend) * 1000)
      ? 1
      : clamp((at - c.at) / c.blend);
  // Advance ONLY the musical stem(s) that actually fired on this exact 20ms onset!
  for (let b = 0; b < 5; b++) {
    if (mask & (1 << b)) stepCounters[b]++;
  }
  COUNTERWEIGHT_FRAMES.push({
    at,
    steps: stepCounters.slice(),
    cue: ci,
    progress,
    mask,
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

/**
 * Generates strictly upright (`rot = 0`), generously spaced, museum-grade architectural layouts
 * tailored to both widescreen cinema (`16:9`) and vertical OLED (`9:19`).
 */
function buildLayout(cue: CounterweightCue, w: number, h: number): Pose[] {
  const d = Math.min(w, h);
  const cx = w * 0.5;
  const cy = h * 0.5;
  const portrait = h > w * 1.08;
  const nodes: Pose[] = [];

  const add = (
    x: number,
    y: number,
    size: number,
    voice: number,
    collection: V4CollectionId,
    flip = false
  ) => {
    // Enforce crisp minimum legibility floor so carvings NEVER turn into tiny unreadable pixel dust!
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
      voice: ((voice % 5) + 5) % 5,
      collection,
    });
  };

  if (cue.shape === 'void' || cue.count === 0) return nodes;

  if (cue.shape === 'monolith') {
    // Arresting solitary centerpiece (or calm triad for count === 3)
    const heroSz = d * (portrait ? 0.34 : 0.32);
    add(cx, cy, heroSz, 3, 'humans', false);
    if (cue.count >= 3) {
      const dx = portrait ? w * 0.31 : Math.min(w * 0.3, d * 0.44);
      const sideSz = d * (portrait ? 0.145 : 0.155);
      add(cx - dx, cy, sideSz, 2, 'ships', false);
      add(cx + dx, cy, sideSz, 2, 'ships', true);
    }
    return nodes;
  }

  if (cue.shape === 'diptych') {
    // Two monumental ancestral stelae facing each other across razor-sharp negative space
    const sz = d * (portrait ? 0.28 : 0.31);
    if (portrait) {
      const dy = h * 0.18;
      add(cx, cy - dy, sz, 3, 'humans', false);
      add(cx, cy + dy, sz, 0, 'animals', true);
    } else {
      const dx = Math.min(w * 0.22, d * 0.34);
      add(cx - dx, cy, sz, 3, 'humans', false);
      add(cx + dx, cy, sz, 3, 'humans', true);
    }
    return nodes;
  }

  if (cue.shape === 'counterweight') {
    // Signature architectural balance plate: grounded fulcrum balanced against elevated vessels & crown
    const heroSz = d * (portrait ? 0.23 : 0.24);
    const midSz = d * (portrait ? 0.155 : 0.165);
    const crownSz = d * (portrait ? 0.115 : 0.12);
    const dx = portrait ? w * 0.31 : Math.min(w * 0.29, d * 0.44);

    // Central fulcrum figure
    add(cx, cy, heroSz, 3, 'humans', false);
    // Counter-weighted paired horizon ships (subtle architectural vertical offset = literal counterweight!)
    add(cx - dx, cy + h * 0.04, midSz, 2, 'ships', false);
    add(cx + dx, cy - h * 0.04, midSz, 2, 'ships', true);
    // Heavy grounded beast below
    add(cx, h * (portrait ? 0.79 : 0.8), midSz * 1.06, 0, 'animals', false);
    // Elevated solar emblem above
    add(cx, h * (portrait ? 0.21 : 0.19), crownSz, 4, 'symbols', false);

    if (cue.count >= 7) {
      const wingX = portrait ? w * 0.32 : Math.min(w * 0.36, d * 0.56);
      add(cx - wingX, h * 0.24, crownSz * 0.95, 4, 'cross_corpus_matches', false);
      add(cx + wingX, h * 0.76, crownSz * 0.95, 1, 'new_global', true);
    }
    if (cue.count >= 9) {
      const wingX = portrait ? w * 0.32 : Math.min(w * 0.36, d * 0.56);
      add(cx + wingX, h * 0.24, crownSz * 0.95, 4, 'cross_corpus_matches', true);
      add(cx - wingX, h * 0.76, crownSz * 0.95, 1, 'new_global', false);
    }
    return nodes;
  }

  if (cue.shape === 'pillar') {
    // Vertical sacred ceremonial spine
    const n = Math.max(3, cue.count);
    const spanH = h * (portrait ? 0.76 : 0.78);
    const stepY = spanH / (n - 1);
    const sz = Math.min(stepY * 0.76, d * 0.185);
    const cols: V4CollectionId[] = ['symbols', 'ships', 'humans', 'new_global', 'animals'];
    const voices = [4, 2, 3, 1, 0];
    for (let i = 0; i < n; i++) {
      const py = cy - spanH * 0.5 + i * stepY;
      add(cx, py, sz * (i === Math.floor(n / 2) ? 1.15 : 1), voices[i % 5], cols[i % 5], false);
    }
    return nodes;
  }

  if (cue.shape === 'frieze') {
    // Classic 35mm cinema filmstrip frieze across the centerline
    const n = Math.max(3, cue.count);
    const cols: V4CollectionId[] = ['symbols', 'ships', 'humans', 'humans', 'humans', 'ships', 'symbols'];
    const voices = [4, 2, 3, 3, 3, 2, 4];
    if (portrait) {
      const spanH = h * 0.78;
      const stepY = spanH / (n - 1);
      const sz = Math.min(stepY * 0.74, w * 0.25);
      for (let i = 0; i < n; i++) {
        const py = cy - spanH * 0.5 + i * stepY;
        const center = i === Math.floor(n / 2);
        add(cx, py, sz * (center ? 1.18 : 0.96), voices[i % voices.length], cols[i % cols.length], i > n / 2);
      }
    } else {
      const spanW = w * 0.82;
      const stepX = spanW / (n - 1);
      const sz = Math.min(stepX * 0.76, h * 0.23);
      for (let i = 0; i < n; i++) {
        const px = cx - spanW * 0.5 + i * stepX;
        const center = i === Math.floor(n / 2);
        add(px, cy, sz * (center ? 1.2 : 0.96), voices[i % voices.length], cols[i % cols.length], i > n / 2);
      }
    }
    return nodes;
  }

  if (cue.shape === 'antiphony') {
    // Two opposing architectural choirs conversing across a central canyon of black void
    const perSide = Math.max(2, Math.floor(cue.count / 2));
    const sideOffset = portrait ? h * 0.24 : Math.min(w * 0.27, d * 0.42);
    const clusterR = portrait ? Math.min(w * 0.28, h * 0.14) : Math.min(w * 0.16, h * 0.26);
    const coreSz = d * (portrait ? 0.175 : 0.19);
    const satSz = d * (portrait ? 0.105 : 0.115);

    for (const side of [-1, 1]) {
      const ox = portrait ? cx : cx + side * sideOffset;
      const oy = portrait ? cy + side * sideOffset : cy;
      const isRight = side > 0;
      add(ox, oy, coreSz, isRight ? 3 : 2, isRight ? 'humans' : 'ships', isRight);
      const sats = perSide - 1;
      for (let j = 0; j < sats; j++) {
        const a = -Math.PI * 0.5 + (j / Math.max(1, sats)) * TAU;
        const sx = ox + Math.cos(a) * clusterR;
        const sy = oy + Math.sin(a) * clusterR;
        const col: V4CollectionId = isRight
          ? j % 2 === 0
            ? 'humans'
            : 'symbols'
          : j % 2 === 0
          ? 'ships'
          : 'animals';
        add(sx, sy, satSz, isRight ? (j % 2 === 0 ? 3 : 4) : j % 2 === 0 ? 2 : 0, col, isRight);
      }
    }
    return nodes;
  }

  if (cue.shape === 'striae') {
    // Stark minimalist percussion rails for the acoustic handclap/woodblock breakdown
    const mainCount = portrait ? 5 : 7;
    const spanW = w * 0.82;
    const stepX = spanW / (mainCount - 1);
    const mainSz = Math.min(stepX * 0.72, d * 0.145);

    for (let i = 0; i < mainCount; i++) {
      const px = cx - spanW * 0.5 + i * stepX;
      const isCenter = i === Math.floor(mainCount / 2);
      const col: V4CollectionId = isCenter
        ? 'entire_corpus_highlight'
        : i % 2 === 0
        ? 'cross_corpus_matches'
        : 'symbols';
      add(px, cy, mainSz * (isCenter ? 1.16 : 0.96), 4, col, i > mainCount / 2);
    }

    if (cue.count >= 13) {
      const railCount = portrait ? 3 : 5;
      const railSpan = w * 0.68;
      const railStep = railSpan / (railCount - 1);
      const railSz = Math.min(railStep * 0.58, d * 0.105);
      for (const ry of [h * 0.25, h * 0.75]) {
        const isTop = ry < cy;
        for (let i = 0; i < railCount; i++) {
          const px = cx - railSpan * 0.5 + i * railStep;
          add(
            px,
            ry,
            railSz,
            isTop ? 4 : 0,
            isTop ? 'symbols' : 'animals',
            i > railCount / 2
          );
        }
      }
    } else {
      // Minimal top & bottom counterpoint accents for stark 9-form Striae I
      add(cx, h * 0.24, mainSz * 0.88, 4, 'symbols', false);
      add(cx, h * 0.76, mainSz * 0.88, 0, 'animals', false);
    }
    return nodes;
  }

  if (cue.shape === 'tapestry') {
    // Monumental Bilateral Ceremonial Tapestry (bold, crisp, generous margins — zero tiny noise!)
    const spineCount = portrait ? 7 : 5;
    const spineSpan = h * 0.8;
    const spineStep = spineSpan / (spineCount - 1);
    const spineSz = Math.min(spineStep * 0.76, d * 0.155);
    const spineCols: V4CollectionId[] = [
      'symbols',
      'ships',
      'humans',
      'new_global',
      'animals',
      'symbols',
      'cross_corpus_matches',
    ];
    const spineVoices = [4, 2, 3, 1, 0, 4, 4];

    for (let i = 0; i < spineCount; i++) {
      const py = cy - spineSpan * 0.5 + i * spineStep;
      add(cx, py, spineSz, spineVoices[i % spineVoices.length], spineCols[i % spineCols.length], false);
    }

    // Mirrored inner & outer architectural columns
    const pairRows = portrait ? 5 : 4;
    const rowSpan = h * 0.74;
    const rowStep = rowSpan / (pairRows - 1);
    const colSz = Math.min(rowStep * 0.66, d * 0.13);
    const innerDx = portrait ? w * 0.3 : Math.min(w * 0.23, d * 0.34);
    const outerDx = portrait ? w * 0.42 : Math.min(w * 0.39, d * 0.6);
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
    return nodes;
  }

  if (cue.shape === 'rosettes') {
    // Inspired directly by the cleanest sacred clusters in IMG_7109.PNG — EVERY carving upright (rot=0)!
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
              { x: w * 0.5, y: h * 0.15, heroCol: 'humans', ringCol: 'humans', voice: 3, ringCount: 5 },
              { x: w * 0.26, y: h * 0.39, heroCol: 'animals', ringCol: 'symbols', voice: 0, ringCount: 4 },
              { x: w * 0.74, y: h * 0.39, heroCol: 'ships', ringCol: 'ships', voice: 2, ringCount: 4 },
              { x: w * 0.26, y: h * 0.72, heroCol: 'new_global', ringCol: 'symbols', voice: 1, ringCount: 4 },
              { x: w * 0.74, y: h * 0.72, heroCol: 'cross_corpus_matches', ringCol: 'humans', voice: 4, ringCount: 4 },
            ]
          : [
              { x: w * 0.5, y: h * 0.5, heroCol: 'humans', ringCol: 'humans', voice: 3, ringCount: 6 },
              { x: w * 0.2, y: h * 0.26, heroCol: 'animals', ringCol: 'symbols', voice: 0, ringCount: 4 },
              { x: w * 0.8, y: h * 0.26, heroCol: 'ships', ringCol: 'ships', voice: 2, ringCount: 4 },
              { x: w * 0.2, y: h * 0.74, heroCol: 'new_global', ringCol: 'symbols', voice: 1, ringCount: 4 },
              { x: w * 0.8, y: h * 0.74, heroCol: 'cross_corpus_matches', ringCol: 'symbols', voice: 4, ringCount: 4 },
            ]
        : portrait
        ? [
            { x: w * 0.5, y: h * 0.13, heroCol: 'humans', ringCol: 'humans', voice: 3, ringCount: 4 },
            { x: w * 0.25, y: h * 0.32, heroCol: 'animals', ringCol: 'animals', voice: 0, ringCount: 4 },
            { x: w * 0.75, y: h * 0.32, heroCol: 'ships', ringCol: 'ships', voice: 2, ringCount: 4 },
            { x: w * 0.5, y: h * 0.51, heroCol: 'entire_corpus_highlight', ringCol: 'symbols', voice: 3, ringCount: 6 },
            { x: w * 0.25, y: h * 0.70, heroCol: 'symbols', ringCol: 'symbols', voice: 4, ringCount: 4 },
            { x: w * 0.75, y: h * 0.70, heroCol: 'new_global', ringCol: 'new_global', voice: 1, ringCount: 4 },
            { x: w * 0.5, y: h * 0.88, heroCol: 'cross_corpus_matches', ringCol: 'humans', voice: 4, ringCount: 4 },
          ]
        : [
            { x: w * 0.31, y: h * 0.22, heroCol: 'humans', ringCol: 'humans', voice: 3, ringCount: 4 },
            { x: w * 0.69, y: h * 0.22, heroCol: 'ships', ringCol: 'ships', voice: 2, ringCount: 4 },
            { x: w * 0.17, y: h * 0.5, heroCol: 'animals', ringCol: 'animals', voice: 0, ringCount: 4 },
            { x: w * 0.5, y: h * 0.5, heroCol: 'entire_corpus_highlight', ringCol: 'symbols', voice: 3, ringCount: 6 },
            { x: w * 0.83, y: h * 0.5, heroCol: 'symbols', ringCol: 'symbols', voice: 4, ringCount: 4 },
            { x: w * 0.31, y: h * 0.78, heroCol: 'new_global', ringCol: 'new_global', voice: 1, ringCount: 4 },
            { x: w * 0.69, y: h * 0.78, heroCol: 'cross_corpus_matches', ringCol: 'humans', voice: 4, ringCount: 4 },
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
    return nodes;
  }

  if (cue.shape === 'cathedral') {
    // 5-stratum orchestral score carved in stone (Symbols -> Twins -> Humans -> Ships -> Animals)
    const tiers: Array<{ y: number; cols: number; col: V4CollectionId; voice: number }> = [
      { y: 0.14, cols: portrait ? 3 : 5, col: 'symbols', voice: 4 },
      { y: 0.32, cols: portrait ? 4 : 6, col: 'cross_corpus_matches', voice: 4 },
      { y: 0.5, cols: portrait ? 5 : 7, col: 'humans', voice: 3 },
      { y: 0.68, cols: portrait ? 4 : 6, col: 'ships', voice: 2 },
      { y: 0.86, cols: portrait ? 3 : 5, col: 'animals', voice: 0 },
    ];
    const spanW = w * 0.84;
    for (const tier of tiers) {
      const c = Math.min(tier.cols, Math.max(3, Math.round((cue.count / 29) * tier.cols)));
      const stepX = spanW / Math.max(1, c - 1);
      const sz = Math.min(stepX * 0.68, h * 0.13);
      for (let i = 0; i < c; i++) {
        const px = c === 1 ? cx : cx - spanW * 0.5 + i * stepX;
        add(px, tier.y * h, sz, tier.voice, tier.col, i > (c - 1) / 2);
      }
    }
    return nodes;
  }

  // 'tableau' — Supreme Climactic Museum Wall (42 crisp, generously spaced, bilaterally mirrored carvings!)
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
  const rowVoices = [4, 2, 3, 3, 1, 0];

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
  return nodes;
}

function nearestPose(n: Pose, list: Pose[]): Pose | undefined {
  let best: Pose | undefined;
  let cost = Infinity;
  for (const p of list) {
    const v = (n.x - p.x) ** 2 + (n.y - p.y) ** 2 + 0.15 * (n.size - p.size) ** 2;
    if (v < cost) {
      cost = v;
      best = p;
    }
  }
  return best;
}

let cachedW = 0;
let cachedH = 0;
let cachedLayouts: Pose[][] = [];
let cachedPairs: Pair[][] = [];

function prepareChoreography(w: number, h: number): void {
  if (w === cachedW && h === cachedH && cachedLayouts.length) return;
  cachedW = w;
  cachedH = h;
  cachedLayouts = [];
  cachedPairs = [];

  let nextId = 0;
  for (const cue of COUNTERWEIGHT_CUES) {
    const prev = cachedLayouts.at(-1) ?? [];
    const next = buildLayout(cue, w, h);
    const links: Pair[] = [];

    const candidates: Array<{ i: number; j: number; cost: number }> = [];
    for (let i = 0; i < prev.length; i++) {
      for (let j = 0; j < next.length; j++) {
        const a = prev[i];
        const b = next[j];
        candidates.push({
          i,
          j,
          cost: (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + 0.15 * (a.size - b.size) ** 2,
        });
      }
    }
    candidates.sort((a, b) => a.cost - b.cost || a.i - b.i || a.j - b.j);

    const usedA = new Set<number>();
    const usedB = new Set<number>();
    for (const { i, j } of candidates) {
      if (usedA.has(i) || usedB.has(j)) continue;
      const a = prev[i];
      const b = next[j];
      b.key = a.key;
      links.push({ from: a, to: b, delay: (a.key % 7) * 0.018 });
      usedA.add(i);
      usedB.add(j);
      if (usedA.size === Math.min(prev.length, next.length)) break;
    }

    for (let j = 0; j < next.length; j++) {
      if (usedB.has(j)) continue;
      const b = next[j];
      const a = nearestPose(b, prev);
      b.key = nextId++;
      links.push({
        from: { ...b, x: a?.x ?? w * 0.5, y: a?.y ?? h * 0.5, size: 0, rot: 0 },
        to: b,
        delay: (b.key % 7) * 0.025,
      });
    }

    for (let i = 0; i < prev.length; i++) {
      if (usedA.has(i)) continue;
      const a = prev[i];
      const b = nearestPose(a, next);
      links.push({
        from: a,
        to: { ...a, x: b?.x ?? w * 0.5, y: b?.y ?? h * 0.5, size: 0, rot: 0 },
        delay: (a.key % 7) * 0.02,
      });
    }

    cachedLayouts.push(next.sort((a, b) => a.key - b.key));
    cachedPairs.push(links);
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
  // Smooth ping-pong walk along the curated iconic nearest-neighbor chain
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
  let nodes: Pose[];
  if (frame.progress >= 1) {
    nodes = cachedLayouts[frame.cue];
  } else {
    nodes = [];
    for (const { from: a, to: b, delay } of cachedPairs[frame.cue]) {
      const p = ease((frame.progress - delay) / (1 - delay));
      // Entering forms appear cleanly at full architectural size on their staggered beat (no balloon inflation)
      if (a.size === 0) {
        if (p < 0.42) continue;
        const rp = ease((p - 0.42) / 0.58);
        nodes.push({
          ...b,
          x: a.x + (b.x - a.x) * rp,
          y: a.y + (b.y - a.y) * rp,
          size: b.size,
          rot: 0,
          flip: b.flip,
          shade: 255,
        });
        continue;
      }
      // Departing forms hold full architectural size until their staggered exit beat (no tiny shrinking specks)
      if (b.size === 0) {
        if (p >= 0.52) continue;
        const lp = ease(p / 0.52);
        nodes.push({
          ...a,
          x: a.x + (b.x - a.x) * lp * 0.35,
          y: a.y + (b.y - a.y) * lp * 0.35,
          size: a.size,
          rot: 0,
          flip: a.flip,
          shade: 255,
        });
        continue;
      }
      nodes.push({
        ...b,
        x: a.x + (b.x - a.x) * p,
        y: a.y + (b.y - a.y) * p,
        size: a.size + (b.size - a.size) * p,
        rot: 0,
        flip: p < 0.5 ? a.flip : b.flip,
        shade: 255,
      });
    }
  }

  return nodes
    .map((n) => {
      const separated = separateArchivePlacement(n, w, h, layoutStep);
      return {
        ...n,
        x: separated.x,
        y: separated.y,
        size: separated.size,
        rot: 0 as const,
        shade: 255 as const,
        index: counterweightGlyphIndex(n.collection, n.key, frame.steps[n.voice], layoutStep),
      };
    })
    .sort((a, b) => a.key - b.key);
}

export function counterweightPlacements(
  archive: PetroglyphArchive,
  t: number,
  w: number,
  h: number,
  layoutStep: number,
  activeCollection: ArchiveCollectionId = 'all'
): ArchivePlacement[] {
  return makeCounterweightFrame(t, w, h, layoutStep).map((n, idx) => {
    const resolvedIdx =
      activeCollection !== 'all' && typeof archive.resolveInCollection === 'function'
        ? archive.resolveInCollection(n.index, activeCollection)
        : n.index;
    return {
      key: n.key,
      glyph: archive.getGlyph(resolvedIdx ?? idx),
      x: n.x,
      y: n.y,
      size: n.size,
      rot: 0,
      flip: n.flip,
      shade: 255,
    };
  });
}
