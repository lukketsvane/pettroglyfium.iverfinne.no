import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AdaptiveAudioDirector } from './adaptiveAudio';
import { RhythmInstrumentTracker } from './rhythmSync';
import {
  COMPOSITION_MODES,
  PRELOADED_TRACKS,
  SUITE_SCENES,
  SUITE_TRACK,
} from './tracks';
import type { MusicalRegime, PetroglyphSceneComposition, RhythmSyncState } from '../types/mastering';

const SR = 44100;
const FFT_SIZE = 2048;
const BIN_COUNT = FFT_SIZE / 2;

function hzToBin(hz: number): number {
  return Math.max(0, Math.min(BIN_COUNT - 1, Math.round((hz * FFT_SIZE) / SR)));
}

function makeSilentBuffers() {
  return {
    freq: new Uint8Array(BIN_COUNT),
    left: new Float32Array(512),
    right: new Float32Array(512),
  };
}

function addHarmonicSignal(
  freq: Uint8Array,
  left: Float32Array,
  right: Float32Array,
  f0Hz: number,
  amp: number,
  tSec: number,
  harmonics = 3
) {
  for (let h = 1; h <= harmonics; h++) {
    const hz = f0Hz * h;
    const bin = hzToBin(hz);
    const mag = Math.min(255, Math.round((amp / Math.pow(h, 0.72)) * 235));
    freq[bin] = Math.max(freq[bin], mag);
    if (bin > 0) freq[bin - 1] = Math.max(freq[bin - 1], Math.round(mag * 0.45));
    if (bin < BIN_COUNT - 1) freq[bin + 1] = Math.max(freq[bin + 1], Math.round(mag * 0.45));
  }
  for (let i = 0; i < left.length; i++) {
    const ts = tSec + i / SR;
    let s = 0;
    for (let h = 1; h <= harmonics; h++) {
      s += (amp / h) * Math.sin(2 * Math.PI * f0Hz * h * ts);
    }
    left[i] += s * 0.45;
    right[i] += s * 0.45;
  }
}

function addBroadbandClap(
  freq: Uint8Array,
  left: Float32Array,
  right: Float32Array,
  amp: number,
  seed: number
) {
  const b0 = hzToBin(500);
  const b1 = hzToBin(5500);
  let x = (seed * 1664525 + 1013904223) >>> 0;
  for (let b = b0; b <= b1; b++) {
    x = (x * 1664525 + 1013904223) >>> 0;
    const jitter = 0.78 + ((x & 0xff) / 255) * 0.22;
    freq[b] = Math.max(freq[b], Math.min(255, Math.round(amp * 215 * jitter)));
  }
  for (let i = 0; i < left.length; i++) {
    x = (x * 1664525 + 1013904223) >>> 0;
    const n = ((x / 0xffffffff) * 2 - 1) * amp * 0.65;
    left[i] += n;
    right[i] += n * 0.92;
  }
}

function addSubKick(
  freq: Uint8Array,
  left: Float32Array,
  right: Float32Array,
  amp: number,
  tSec: number
) {
  const b0 = hzToBin(38);
  const b1 = hzToBin(88);
  for (let b = b0; b <= b1; b++) {
    freq[b] = Math.max(freq[b], Math.min(255, Math.round(amp * 240)));
  }
  for (let i = 0; i < left.length; i++) {
    const ts = tSec + i / SR;
    const s = amp * 0.7 * Math.sin(2 * Math.PI * 58 * ts);
    left[i] += s;
    right[i] += s;
  }
}

test('Confluence is the default on-load track with its scored music video', () => {
  assert.equal(PRELOADED_TRACKS[0].id, 'confluence');
  assert.equal(SUITE_TRACK.id, 'confluence');
  assert.equal(SUITE_TRACK.audioUrl, '/assets/aistudio/Confluence_v6_506fba8c.mp3');
  assert.equal(SUITE_TRACK.fallbackAudioUrl, '/assets/aistudio/Confluence_v6.mp3');
  assert.equal(SUITE_TRACK.defaultComposition, 'nn_monolith');
  assert.equal(SUITE_TRACK.defaultLook, 'void');
  assert.ok(SUITE_TRACK.durationSec > 545 && SUITE_TRACK.durationSec < 555);
  assert.equal(PRELOADED_TRACKS[1].id, 'mosseveien-counterweight');
});

test('RhythmInstrumentTracker locks tempo across 80 BPM kick, 100 BPM pure handclaps, 128 BPM kick, and 156 BPM percussion', () => {
  const cases: Array<{ name: string; bpm: number; mode: 'kick' | 'clap' }> = [
    { name: '80 BPM kick', bpm: 80, mode: 'kick' },
    { name: '100 BPM pure broadband handclaps (zero sub-kick)', bpm: 100, mode: 'clap' },
    { name: '128 BPM 4/4 kick', bpm: 128, mode: 'kick' },
    { name: '156 BPM fast percussion', bpm: 156, mode: 'clap' },
  ];

  for (const c of cases) {
    const tracker = new RhythmInstrumentTracker(FFT_SIZE);
    tracker.reset(112);
    const period = 60 / c.bpm;
    const dt = 1 / 60;
    let lastState: RhythmSyncState | null = null;

    for (let step = 0; step < 360; step++) {
      const t = step * dt;
      const phaseInBeat = (t % period) / period;
      const hitAmp = phaseInBeat < 0.14 ? Math.exp(-phaseInBeat * 18) : 0;
      const { freq, left, right } = makeSilentBuffers();

      if (hitAmp > 0.04) {
        if (c.mode === 'kick') {
          addSubKick(freq, left, right, hitAmp, t);
        } else {
          addBroadbandClap(freq, left, right, hitAmp, step + 17);
        }
      }
      lastState = tracker.analyzeLive(freq, left, right, SR, t);
    }

    assert.ok(lastState, `${c.name} produced state`);
    assert.ok(
      Math.abs(lastState.estimatedBpm - c.bpm) <= 8,
      `${c.name}: expected BPM near ${c.bpm}, got ${lastState.estimatedBpm.toFixed(1)}`
    );
    assert.ok(
      (lastState.tempoConfidence ?? 0) > 0.3,
      `${c.name}: expected tempoConfidence > 0.3, got ${lastState.tempoConfidence}`
    );
  }
});

test('RhythmInstrumentTracker distinguishes solo voice/horn pitch sweep, broadband percussion, and polyphonic piano harmony', () => {
  const dt = 1 / 60;

  // 1. Expressive solo voice/horn low (220 Hz) -> high (660 Hz)
  const voiceTracker = new RhythmInstrumentTracker(FFT_SIZE);
  voiceTracker.reset();
  let lowVoiceState: RhythmSyncState | null = null;
  let highVoiceState: RhythmSyncState | null = null;

  for (let step = 0; step < 90; step++) {
    const t = step * dt;
    const { freq, left, right } = makeSilentBuffers();
    addHarmonicSignal(freq, left, right, 220, 0.9, t, 3);
    lowVoiceState = { ...voiceTracker.analyzeLive(freq, left, right, SR, t) };
  }
  for (let step = 90; step < 180; step++) {
    const t = step * dt;
    const { freq, left, right } = makeSilentBuffers();
    addHarmonicSignal(freq, left, right, 660, 0.92, t, 3);
    highVoiceState = { ...voiceTracker.analyzeLive(freq, left, right, SR, t) };
  }

  assert.ok(lowVoiceState && highVoiceState);
  assert.ok((lowVoiceState.voiceLeadEnv ?? 0) > 0.35, 'solo 220Hz tone activates voiceLeadEnv');
  assert.ok((highVoiceState.voiceLeadEnv ?? 0) > 0.35, 'solo 660Hz tone activates voiceLeadEnv');
  assert.ok(
    (highVoiceState.leadPitchNorm ?? 0) > (lowVoiceState.leadPitchNorm ?? 0) + 0.25,
    `660Hz pitchNorm (${highVoiceState.leadPitchNorm}) should be clearly above 220Hz (${lowVoiceState.leadPitchNorm})`
  );
  assert.equal(highVoiceState.dominantRole, 'voice_lead');

  // 2. Pure broadband percussion (handclaps / woodblocks)
  const percTracker = new RhythmInstrumentTracker(FFT_SIZE);
  percTracker.reset();
  let percState: RhythmSyncState | null = null;
  for (let step = 0; step < 122; step++) {
    const t = step * dt;
    const { freq, left, right } = makeSilentBuffers();
    const hit = step % 15 < 3 ? 0.95 : 0.08;
    addBroadbandClap(freq, left, right, hit, step + 91);
    percState = { ...percTracker.analyzeLive(freq, left, right, SR, t) };
  }
  assert.ok(percState);
  assert.ok((percState.percTransientEnv ?? 0) > 0.3, 'broadband claps activate percTransientEnv');
  assert.ok(
    (percState.percTransientEnv ?? 0) > (percState.voiceLeadEnv ?? 0) + 0.15,
    'broadband claps should favor percussion over voiceLeadEnv'
  );
  assert.equal(percState.dominantRole, 'percussion');

  // 3. Warm polyphonic low-mid piano chord (C3 + E3 + G3 + B3, sustained)
  const harmTracker = new RhythmInstrumentTracker(FFT_SIZE);
  harmTracker.reset();
  let harmState: RhythmSyncState | null = null;
  for (let step = 0; step < 90; step++) {
    const t = step * dt;
    const { freq, left, right } = makeSilentBuffers();
    addHarmonicSignal(freq, left, right, 130.8, 0.55, t, 2);
    addHarmonicSignal(freq, left, right, 164.8, 0.52, t, 2);
    addHarmonicSignal(freq, left, right, 196.0, 0.52, t, 2);
    addHarmonicSignal(freq, left, right, 246.9, 0.45, t, 2);
    harmState = harmTracker.analyzeLive(freq, left, right, SR, t);
  }
  assert.ok(harmState);
  assert.ok((harmState.harmonyPadEnv ?? 0) > 0.3, 'piano chord activates harmonyPadEnv');
  assert.equal(harmState.dominantRole, 'harmony_bed');
});

test('AdaptiveAudioDirector freezes when paused and transitions regimes smoothly with hysteresis', () => {
  const tracker = new RhythmInstrumentTracker(FFT_SIZE);
  const director = new AdaptiveAudioDirector();
  const dt = 1 / 60;

  // Standby / paused should remain completely still
  const standby = tracker.readStandby(0);
  const d0 = director.step(standby, dt, false, 1.15, 'test-track');
  const d1 = director.step(standby, dt, false, 1.15, 'test-track');
  assert.equal(d0.regime, 'stillness');
  assert.equal(d0.tempoClock, d1.tempoClock);
  assert.equal(d0.voiceWalk, d1.voiceWalk);

  // Feed 3 seconds of solo singing voice -> should transition to voice_lead cleanly
  let dir = d1;
  for (let step = 0; step < 180; step++) {
    const t = step * dt;
    const { freq, left, right } = makeSilentBuffers();
    addHarmonicSignal(freq, left, right, 440, 0.9, t, 3);
    const rs = tracker.analyzeLive(freq, left, right, SR, t);
    dir = director.step(rs, dt, true, 1.15, 'test-track');
  }
  assert.equal(dir.regime, 'voice_lead');
  assert.equal(dir.dominantStem, 'voice');
  assert.ok(dir.voiceWalk > 0.5, 'voiceWalk advances when voice sings');
  assert.ok(Number.isFinite(dir.bpm) && Number.isFinite(dir.leadPitchNorm));

  // Brief 2-frame glitch should NOT flicker regime
  for (let step = 180; step < 182; step++) {
    const t = step * dt;
    const { freq, left, right } = makeSilentBuffers();
    addBroadbandClap(freq, left, right, 0.95, step);
    const rs = tracker.analyzeLive(freq, left, right, SR, t);
    dir = director.step(rs, dt, true, 1.15, 'test-track');
  }
  assert.equal(dir.regime, 'voice_lead', 'hysteresis prevents brief glitches from flickering regime');
});

test('AdaptiveAudioDirector exposes 9 ranges, antiphonySide hysteresis, audio-gated walks, and phraseChapter', () => {
  const tracker = new RhythmInstrumentTracker(FFT_SIZE);
  const director = new AdaptiveAudioDirector();
  const dt = 1 / 60;

  // Feed 0.2s (12 frames < 0.35s) of right-panned 1200 Hz instrument over mono 55 Hz sub-bass
  let dir = director.step(tracker.readStandby(0), dt, false, 1.15, 'antiphony-test');
  for (let step = 0; step < 12; step++) {
    const t = step * dt;
    const { freq, left, right } = makeSilentBuffers();
    addSubKick(freq, left, right, 0.8, t);
    const bin = hzToBin(1200);
    freq[bin] = 190;
    for (let i = 0; i < left.length; i++) {
      const ts = t + i / SR;
      right[i] += 0.35 * Math.sin(2 * Math.PI * 1200 * ts);
    }
    const rs = tracker.analyzeLive(freq, left, right, SR, t);
    dir = director.step(rs, dt, true, 1.15, 'antiphony-test');
  }
  assert.equal(dir.antiphonySide, 0, 'antiphonySide must not flip before 0.35s hysteresis');

  // Continue for another 0.6s -> antiphonySide should confirm +1 and rightChoirWalk > leftChoirWalk
  for (let step = 12; step < 50; step++) {
    const t = step * dt;
    const { freq, left, right } = makeSilentBuffers();
    addSubKick(freq, left, right, 0.8, t);
    const bin = hzToBin(1200);
    freq[bin] = 190;
    for (let i = 0; i < left.length; i++) {
      const ts = t + i / SR;
      right[i] += 0.35 * Math.sin(2 * Math.PI * 1200 * ts);
    }
    const rs = tracker.analyzeLive(freq, left, right, SR, t);
    dir = director.step(rs, dt, true, 1.15, 'antiphony-test');
  }
  assert.equal(dir.antiphonySide, 1, 'antiphonySide locks to +1 after >0.35s right transientPan');
  assert.ok(
    (dir.rightChoirWalk ?? 0) > (dir.leftChoirWalk ?? 0),
    `Expected rightChoirWalk (${dir.rightChoirWalk}) > leftChoirWalk (${dir.leftChoirWalk})`
  );
  assert.ok(dir.ranges && dir.ranges.subBass > 0.25);

  // Feed 2600 Hz crystalline bell for 1.8s -> highMelodicWalk advances and phraseChapter increments on regime transition
  for (let step = 50; step < 160; step++) {
    const t = step * dt;
    const { freq, left, right } = makeSilentBuffers();
    addHarmonicSignal(freq, left, right, 2600, 0.85, t, 2);
    const rs = tracker.analyzeLive(freq, left, right, SR, t);
    dir = director.step(rs, dt, true, 1.15, 'antiphony-test');
  }
  const hmWalkActive = dir.highMelodicWalk ?? 0;
  assert.ok(hmWalkActive > 0.2, `Expected highMelodicWalk > 0.2 on bell, got ${hmWalkActive}`);
  assert.ok((dir.phraseChapter ?? 0) >= 1, 'Expected phraseChapter to advance on confirmed regime transition');

  // Pause -> all walks must freeze completely
  const pausedA = director.step(tracker.readStandby(2.0), dt, false, 1.15, 'antiphony-test');
  const pausedB = director.step(tracker.readStandby(2.016), dt, false, 1.15, 'antiphony-test');
  assert.equal(pausedA.highMelodicWalk, pausedB.highMelodicWalk);
  assert.equal(pausedA.leftChoirWalk, pausedB.leftChoirWalk);
  assert.equal(pausedA.rightChoirWalk, pausedB.rightChoirWalk);
});

test('AdaptiveAudioDirector exits stillness cleanly even when dominantRole alternates rapidly', () => {
  const tracker = new RhythmInstrumentTracker(FFT_SIZE);
  const director = new AdaptiveAudioDirector();
  const dt = 1 / 60;
  const base = tracker.readStandby(0);

  let dir = director.step(base, dt, true, 1.15, 'flip-test');
  assert.equal(dir.regime, 'stillness');

  // Alternate voice_lead and percussion every 8 frames (~0.13s, faster than 0.65s) for 1.0s
  for (let step = 0; step < 60; step++) {
    const role = Math.floor(step / 8) % 2 === 0 ? 'voice_lead' : 'percussion';
    dir = director.step(
      {
        ...base,
        audioActivity: 0.72,
        rhythmActivity: 0.68,
        voiceLeadEnv: role === 'voice_lead' ? 0.7 : 0.25,
        percTransientEnv: role === 'percussion' ? 0.75 : 0.2,
        dominantRole: role,
      },
      dt,
      true,
      1.15,
      'flip-test'
    );
  }
  assert.notEqual(dir.regime, 'stillness', 'Director must exit stillness under sustained alternating active roles');
  assert.ok((dir.phraseChapter ?? 0) >= 1, 'phraseChapter increments upon exiting stillness');
});

test('All 7 inspo scenes are registered in COMPOSITION_MODES, SUITE_SCENES, and reachable via AdaptiveAudioDirector', () => {
  const expectedInspo: Array<{ id: PetroglyphSceneComposition; label: string }> = [
    { id: 'inspo_sanctuary_mural', label: 'Solar Sanctuary Mural' },
    { id: 'inspo_solar_river', label: 'Celestial S-Curve Solar River' },
    { id: 'inspo_vortex_plume', label: 'Archimedean Vortex & Plume' },
    { id: 'inspo_lineage_spire', label: 'Perspektival Lineage Spire' },
    { id: 'inspo_phylogeny_cloud', label: 'Morphological Phylogeny Cloud' },
    { id: 'inspo_hollow_rosette', label: 'Hollow Contour Ghost Rosette' },
    { id: 'inspo_geodesic_map', label: 'Geodesic Archive Constellation' },
  ];

  for (const entry of expectedInspo) {
    const mode = COMPOSITION_MODES.find((m) => m.id === entry.id);
    assert.ok(mode, `Expected ${entry.id} in COMPOSITION_MODES`);
    assert.equal(mode.label, entry.label);

    const suiteCue = SUITE_SCENES.find((s) => s.composition === entry.id);
    assert.ok(suiteCue, `Expected ${entry.id} in SUITE_SCENES`);
    assert.equal(suiteCue.look, 'void');
    assert.ok(
      SUITE_TRACK.scenes.some((s) => s.composition === entry.id),
      `Expected ${entry.id} in SUITE_TRACK.scenes`
    );
  }

  const tracker = new RhythmInstrumentTracker(FFT_SIZE);
  const base = tracker.readStandby(0);
  const director = new AdaptiveAudioDirector();
  const dt = 0.05;
  const reached = new Set<PetroglyphSceneComposition>();

  const driveRegime = (role: MusicalRegime, durationSec: number, withDrop = false) => {
    const steps = Math.ceil(durationSec / dt);
    for (let i = 0; i < steps; i++) {
      const d = director.step(
        {
          ...base,
          audioActivity: 0.85,
          rhythmActivity: 0.72,
          dropImpact: withDrop && i === steps - 1 ? 0.65 : 0,
          dominantRole: role,
        },
        dt,
        true,
        1.15,
        'inspo-reach-test'
      );
      reached.add(d.autoComposition);
    }
  };

  // Cycle through regimes and 24s phrase rotations to reach every inspo_* scene
  for (const role of ['voice_lead', 'harmony_bed', 'groove', 'ensemble_climax'] as const) {
    driveRegime(role, 2.0, false);
    for (let rot = 0; rot < 4; rot++) {
      driveRegime(role, 24.5, true);
    }
  }

  for (const { id } of expectedInspo) {
    assert.ok(
      reached.has(id),
      `Expected AdaptiveAudioDirector regime rotations to reach ${id}, got [${[...reached].join(', ')}]`
    );
  }
});
