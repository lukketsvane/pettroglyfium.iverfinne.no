// Precomputed 50 Hz 7-stem + stereo-balance acoustic transient analysis of Confluence (550.53s, 117.4 BPM).
// Provides instant, seek-proof beat/kick/stem synchronization across all 9 minutes of the default music video.

export const CONFLUENCE_ANALYSIS = {"duration":550.53,"eventStep":0.02,"eventOffset":0.0,"eventCount":1812,"counts":[498,543,456,551,507],"extendedCounts":[356,509],"stereoCounts":[538,186],"data":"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"} as const;

export interface ConfluenceAudioFrame {
  at: number;
  /** Cumulative onset counts: [0:kick, 1:bass, 2:harmony, 3:voice, 4:perc, 5:highMelodic, 6:air] */
  steps: readonly [number, number, number, number, number, number, number];
  /** Timestamp (sec) of most recent onset for each of the 7 stems (-10 before first hit) */
  lastStemAt: readonly [number, number, number, number, number, number, number];
  /** Cumulative primary rhythmic pulses (kick onsets, or perc/bass attacks in drumless sections) */
  pulses: number;
  /** Timestamp (sec) of most recent primary rhythmic pulse */
  lastPulseAt: number;
  /** Timestamp (sec) of most recent low-end kick transient */
  lastKickAt: number;
  /** Timestamp (sec) of most recent left/right stereo transient */
  lastLeftAt: number;
  lastRightAt: number;
  /** Bitmask of stems firing at `at` (bits 0..6) */
  mask: number;
  /** Smoothed L/R stereo transient balance (-1 left .. +1 right) */
  stereoBalance: number;
}

export interface ConfluenceLiveEnvelope {
  stems: {
    kick: number;
    bass: number;
    harmony: number;
    voice: number;
    perc: number;
    highMelodic: number;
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
  /** Crisp beat/kick slam envelope (0..1, drops to 0 in silence) */
  pulseAttack: number;
  /** Instantaneous kick drum attack envelope (0..1) */
  kickAttack: number;
  /** Instantaneous snare/percussion attack envelope (0..1) */
  percAttack: number;
  /** True beat phase 0..1 between detected pulses (freezes at 0 during silent breaks) */
  beatPhase: number;
  /** Eighth-note subdivision phase 0..1 */
  halfBeatPhase: number;
  /** 4-beat bar index (0..3) */
  barBeat: 0 | 1 | 2 | 3;
  /** Spring-eased cumulative pulse index (ticks decisively on beats, holds still in silence) */
  ratchetBeat: number;
  /** Silence-gated tempo clock driven strictly by detected musical pulses */
  tempoClock: number;
  /** Silence-gated melodic/harmonic flow driven strictly by tonal stem events */
  melodicFlow: number;
  /** Left & right stereo transient envelopes (0..1) and balance (-1..+1) */
  leftEnv: number;
  rightEnv: number;
  stereoBalance: number;
  antiphonySide: -1 | 0 | 1;
  /** Overall instantaneous musical activity (0 in silence/blackout, up to 1 in climax) */
  activity: number;
  dominantStem: 'stillness' | 'voice' | 'harmony' | 'percussion' | 'kick' | 'bass' | 'air';
  regime: 'stillness' | 'voice_lead' | 'harmony_bed' | 'percussion' | 'groove' | 'ensemble_climax';
  frame: ConfluenceAudioFrame;
}

function decodeBase64(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(b64, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const raw = decodeBase64(CONFLUENCE_ANALYSIS.data);
const counters: [number, number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0, 0];
const stemTimes: [number, number, number, number, number, number, number] = [
  -10, -10, -10, -10, -10, -10, -10,
];
let pulses = 0;
let lastPulseAt = -10;
let lastKickAt = -10;
let lastLeftAt = -10;
let lastRightAt = -10;
let emaPan = 0;

export const CONFLUENCE_AUDIO_FRAMES: readonly ConfluenceAudioFrame[] = (() => {
  const frames: ConfluenceAudioFrame[] = [
    {
      at: 0,
      steps: [0, 0, 0, 0, 0, 0, 0],
      lastStemAt: [-10, -10, -10, -10, -10, -10, -10],
      pulses: 0,
      lastPulseAt: 0,
      lastKickAt: 0,
      lastLeftAt: -10,
      lastRightAt: -10,
      mask: 0,
      stereoBalance: 0,
    },
  ];

  for (let i = 0; i < raw.length; i += 4) {
    const frameIdx = (raw[i] << 8) | raw[i + 1];
    const at = Number((frameIdx * CONFLUENCE_ANALYSIS.eventStep + CONFLUENCE_ANALYSIS.eventOffset).toFixed(3));
    const mask5 = raw[i + 2] & 0x1f;
    const extra = raw[i + 3] & 0x0f;

    for (let b = 0; b < 5; b++) {
      if (mask5 & (1 << b)) {
        counters[b]++;
        stemTimes[b] = at;
      }
    }
    if (extra & 0x01) {
      counters[5]++;
      stemTimes[5] = at;
    }
    if (extra & 0x02) {
      counters[6]++;
      stemTimes[6] = at;
    }

    const hasKick = (mask5 & 0x01) !== 0;
    const hasBass = (mask5 & 0x02) !== 0;
    const hasPerc = (mask5 & 0x10) !== 0;
    if (hasKick) {
      lastKickAt = at;
      pulses++;
      lastPulseAt = at;
    } else if ((hasPerc || hasBass) && at - lastKickAt > 0.9 && at - lastPulseAt >= 0.34) {
      // Keep visual pulse breathing naturally in atmospheric/melodic acts without four-on-the-floor kick
      pulses++;
      lastPulseAt = at;
    }

    const leftHit = (extra & 0x04) !== 0;
    const rightHit = (extra & 0x08) !== 0;
    if (leftHit) lastLeftAt = at;
    if (rightHit) lastRightAt = at;
    if (leftHit && !rightHit) emaPan = emaPan * 0.68 - 0.32;
    else if (rightHit && !leftHit) emaPan = emaPan * 0.68 + 0.32;
    else emaPan *= 0.9;

    const combinedMask = mask5 | ((extra & 0x03) << 5);
    frames.push({
      at,
      steps: [
        counters[0],
        counters[1],
        counters[2],
        counters[3],
        counters[4],
        counters[5],
        counters[6],
      ],
      lastStemAt: [
        stemTimes[0],
        stemTimes[1],
        stemTimes[2],
        stemTimes[3],
        stemTimes[4],
        stemTimes[5],
        stemTimes[6],
      ],
      pulses,
      lastPulseAt: Math.max(0, lastPulseAt),
      lastKickAt: Math.max(0, lastKickAt),
      lastLeftAt,
      lastRightAt,
      mask: combinedMask,
      stereoBalance: Number(Math.max(-1, Math.min(1, emaPan)).toFixed(3)),
    });
  }
  return frames;
})();

function findFrameIndex(t: number): number {
  const clamped = Math.max(0, t);
  let lo = 0;
  let hi = CONFLUENCE_AUDIO_FRAMES.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (CONFLUENCE_AUDIO_FRAMES[mid].at <= clamped) lo = mid + 1;
    else hi = mid;
  }
  return Math.max(0, lo - 1);
}

export function getConfluenceAudioFrame(t: number): ConfluenceAudioFrame {
  return CONFLUENCE_AUDIO_FRAMES[findFrameIndex(t)];
}

/**
 * Returns deterministic, seek-proof rhythmic pulse count elapsed since `cueAt`,
 * plus fractional beat phase and seconds since last transient pulse.
 */
export function getConfluencePulseState(t: number, cueAt: number): {
  cueKicks: number;
  totalPulses: number;
  sincePulse: number;
  smoothBeat: number;
  frame: ConfluenceAudioFrame;
} {
  const clamped = Math.max(0, t);
  const idx = findFrameIndex(clamped);
  const frame = CONFLUENCE_AUDIO_FRAMES[idx];
  const startFrame = getConfluenceAudioFrame(cueAt);
  const cueKicks = Math.max(0, frame.pulses - startFrame.pulses);
  const sincePulse = Math.max(0, clamped - frame.lastPulseAt);

  // Interpolate continuously between adjacent detected pulses so motion never ratchets/jerks
  let nextPulseAt = -1;
  for (let k = idx + 1; k < CONFLUENCE_AUDIO_FRAMES.length; k++) {
    const cand = CONFLUENCE_AUDIO_FRAMES[k];
    if (cand.at - frame.lastPulseAt > 1.35) break;
    if (cand.pulses > frame.pulses) {
      nextPulseAt = cand.at;
      break;
    }
  }
  const interBeatFrac =
    frame.pulses > 0 && nextPulseAt > frame.lastPulseAt
      ? Math.max(0, Math.min(1, sincePulse / Math.max(0.18, nextPulseAt - frame.lastPulseAt)))
      : frame.pulses > 0
      ? Math.min(1, sincePulse / 0.52)
      : 0;
  const smoothBeat = Math.max(0, frame.pulses - 1 + interBeatFrac);
  return {
    cueKicks,
    totalPulses: frame.pulses,
    sincePulse,
    smoothBeat,
    frame,
  };
}

const STEM_TAU = [0.24, 0.42, 0.62, 0.52, 0.2, 0.38, 0.16] as const;

function decayExp(t: number, onsetAt: number, tau: number): number {
  if (onsetAt < 0 || t < onsetAt) return 0;
  const dt = t - onsetAt;
  if (dt > tau * 5.5) return 0;
  return Math.exp(-dt / tau);
}

/**
 * Computes 20ms-accurate live 7-stem envelopes, smooth continuous beat phase, stereo call-and-response,
 * and silence-gated musical clocks across the entire 9-minute Confluence score (works in BOTH auto & manual views).
 */
export function getConfluenceLiveEnvelope(t: number): ConfluenceLiveEnvelope {
  const clamped = Math.max(0, t);
  const idx = findFrameIndex(clamped);
  const frame = CONFLUENCE_AUDIO_FRAMES[idx];
  const windowBack = getConfluenceAudioFrame(Math.max(0, clamped - 0.75));

  // Combine smooth attack + local 0.75s phrase sustain density (drops cleanly to 0 in silence!)
  const stemEnv = (s: 0 | 1 | 2 | 3 | 4 | 5 | 6, sustainWeight: number): number => {
    const attack = decayExp(clamped, frame.lastStemAt[s], STEM_TAU[s]);
    const recentHits = Math.max(0, frame.steps[s] - windowBack.steps[s]);
    const sustain = Math.min(0.46, recentHits * sustainWeight);
    return Math.min(1, attack * 0.84 + sustain);
  };

  const kick = stemEnv(0, 0.14);
  const bass = stemEnv(1, 0.16);
  const harmony = stemEnv(2, 0.18);
  const voice = stemEnv(3, 0.18);
  const perc = stemEnv(4, 0.14);
  const highMelodic = stemEnv(5, 0.16);
  const air = stemEnv(6, 0.13);
  const ambient = Math.min(1, harmony * 0.55 + voice * 0.32 + air * 0.22);

  const kickAttack = decayExp(clamped, frame.lastStemAt[0], 0.22);
  const percAttack = decayExp(clamped, frame.lastStemAt[4], 0.18);
  const sincePulse = frame.pulses > 0 ? Math.max(0, clamped - frame.lastPulseAt) : 10;
  const pulseAttack = frame.pulses > 0 && sincePulse < 1.1 ? Math.exp(-sincePulse / 0.24) : 0;

  // Find next pulse timestamp within 1.35s to compute true inter-beat phase (freezes at 0 during silent rests!)
  let nextPulseAt = -1;
  for (let k = idx + 1; k < CONFLUENCE_AUDIO_FRAMES.length; k++) {
    const cand = CONFLUENCE_AUDIO_FRAMES[k];
    if (cand.at - frame.lastPulseAt > 1.35) break;
    if (cand.pulses > frame.pulses) {
      nextPulseAt = cand.at;
      break;
    }
  }

  let beatPhase = 0;
  if (frame.pulses > 0 && nextPulseAt > frame.lastPulseAt) {
    beatPhase = Math.max(0, Math.min(0.999, sincePulse / Math.max(0.18, nextPulseAt - frame.lastPulseAt)));
  } else if (frame.pulses > 0 && sincePulse < 0.62) {
    beatPhase = Math.min(0.999, sincePulse / 0.511);
  }
  const halfBeatPhase = (beatPhase * 2) % 1;
  const barBeat = ((frame.pulses % 4) + 4) % 4 as 0 | 1 | 2 | 3;

  // Smooth continuous beat progression (zero 0.19s spring-ratchet jerk!) that freezes cleanly in silent rests
  const ratchetBeat = frame.pulses > 0 ? Math.max(0, frame.pulses - 1 + beatPhase) : 0;

  // Smooth tonal melodic flow driven by harmonic/vocal/high-melodic events without discontinuous step jerks
  const tonalSteps = frame.steps[2] * 0.42 + frame.steps[3] * 0.52 + frame.steps[5] * 0.36;
  const lastTonalAt = Math.max(frame.lastStemAt[2], frame.lastStemAt[3], frame.lastStemAt[5]);
  const tonalBlend = lastTonalAt >= 0 ? Math.min(1, Math.max(0, clamped - lastTonalAt) / 0.55) : 0;
  const melodicFlow = Math.max(0, tonalSteps - (1 - tonalBlend) * 0.28) * 0.32;
  const tempoClock = ratchetBeat * 0.46;

  const leftEnv = Math.min(1, decayExp(clamped, frame.lastLeftAt, 0.24));
  const rightEnv = Math.min(1, decayExp(clamped, frame.lastRightAt, 0.24));
  const antiphonySide: -1 | 0 | 1 =
    frame.stereoBalance <= -0.14 || leftEnv > rightEnv + 0.22
      ? -1
      : frame.stereoBalance >= 0.14 || rightEnv > leftEnv + 0.22
      ? 1
      : 0;

  const activity = Math.min(
    1,
    Math.max(kick, bass, harmony, voice, perc, highMelodic, air) * 0.78 +
      (kick + bass + harmony + voice + perc + highMelodic + air) * 0.08
  );

  let dominantStem: ConfluenceLiveEnvelope['dominantStem'] = 'stillness';
  if (activity >= 0.06) {
    const pairs: ReadonlyArray<[ConfluenceLiveEnvelope['dominantStem'], number]> = [
      ['kick', kick * 1.08],
      ['voice', Math.max(voice, highMelodic * 0.92) * 1.04],
      ['percussion', perc * 1.05],
      ['bass', bass],
      ['harmony', harmony * 0.96],
      ['air', air * 0.95],
    ];
    let bestScore = 0;
    for (const [name, score] of pairs) {
      if (score > bestScore) {
        bestScore = score;
        dominantStem = name;
      }
    }
  }

  const activeCount =
    (kick > 0.28 ? 1 : 0) +
    (bass > 0.28 ? 1 : 0) +
    (harmony > 0.28 ? 1 : 0) +
    (voice > 0.28 ? 1 : 0) +
    (perc > 0.28 ? 1 : 0) +
    (air > 0.28 ? 1 : 0);

  const regime: ConfluenceLiveEnvelope['regime'] =
    activity < 0.06
      ? 'stillness'
      : activeCount >= 4 && (kick > 0.35 || perc > 0.35)
      ? 'ensemble_climax'
      : kick > 0.36 && (bass > 0.26 || perc > 0.24)
      ? 'groove'
      : perc > 0.42 && kick < 0.25
      ? 'percussion'
      : voice > 0.34 || highMelodic > 0.38
      ? 'voice_lead'
      : 'harmony_bed';

  return {
    stems: {
      kick,
      bass,
      harmony,
      voice,
      perc,
      highMelodic,
      air,
      ambient,
    },
    ranges: {
      subBass: kick,
      pitchedBass: bass,
      lowHarmony: harmony,
      highHarmony: Math.min(1, harmony * 0.72 + voice * 0.35),
      soloVoice: voice,
      highMelodic,
      woodPerc: Math.min(1, perc * 0.85 + bass * 0.2),
      crackPerc: percAttack,
      airShimmer: air,
    },
    pulseAttack,
    kickAttack,
    percAttack,
    beatPhase,
    halfBeatPhase,
    barBeat,
    ratchetBeat,
    tempoClock,
    melodicFlow,
    leftEnv,
    rightEnv,
    stereoBalance: frame.stereoBalance,
    antiphonySide,
    activity,
    dominantStem,
    regime,
    frame,
  };
}

