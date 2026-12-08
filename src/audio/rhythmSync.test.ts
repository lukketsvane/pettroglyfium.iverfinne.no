import test from 'node:test';
import assert from 'node:assert/strict';
import { RhythmInstrumentTracker } from './rhythmSync';
import { measureSignal } from './audioStructure';

const FFT_SIZE = 2048;
const SAMPLE_RATE = 44100;

function makeSpectrum(fillBins: Array<{ hz: number; value: number }>): Uint8Array {
  const arr = new Uint8Array(FFT_SIZE / 2);
  for (const { hz, value } of fillBins) {
    const bin = Math.round((hz * FFT_SIZE) / SAMPLE_RATE);
    for (let b = Math.max(0, bin - 2); b <= Math.min(arr.length - 1, bin + 2); b++) {
      arr[b] = Math.max(arr[b], Math.round(value * 255));
    }
  }
  return arr;
}

function makeWave(ampL: number, ampR: number, freqHz = 120): { l: Float32Array; r: Float32Array } {
  const l = new Float32Array(512);
  const r = new Float32Array(512);
  for (let i = 0; i < 512; i++) {
    const s = Math.sin((2 * Math.PI * freqHz * i) / SAMPLE_RATE);
    l[i] = s * ampL;
    r[i] = s * ampR;
  }
  return { l, r };
}

test('RhythmInstrumentTracker cleanly separates kick, snare, and hi-hat transients', () => {
  const tracker = new RhythmInstrumentTracker(FFT_SIZE);
  const silence = new Uint8Array(FFT_SIZE / 2);
  const quietWave = makeWave(0.01, 0.01);

  // Warm up rolling floor with quiet frames
  for (let i = 0; i < 12; i++) {
    tracker.analyzeLive(silence, quietWave.l, quietWave.r, SAMPLE_RATE, i * 0.016);
  }

  // Inject crisp 55 Hz sub-kick impulse
  const kickSpec = makeSpectrum([{ hz: 55, value: 0.92 }]);
  const kickWave = makeWave(0.65, 0.65, 55);
  const afterKick = tracker.analyzeLive(kickSpec, kickWave.l, kickWave.r, SAMPLE_RATE, 0.25);
  assert.ok(afterKick.kickHit > 0.45, `Expected strong kickHit, got ${afterKick.kickHit}`);
  assert.equal(afterKick.hatHit, 0, 'Pure sub-kick must not false-trigger hi-hat');

  // Settle back to silence
  for (let i = 0; i < 18; i++) {
    tracker.analyzeLive(silence, quietWave.l, quietWave.r, SAMPLE_RATE, 0.27 + i * 0.016);
  }

  // Inject crisp 10 kHz hi-hat burst
  const hatSpec = makeSpectrum([
    { hz: 8500, value: 0.85 },
    { hz: 11200, value: 0.82 },
  ]);
  const hatWave = makeWave(0.22, 0.22, 9500);
  const afterHat = tracker.analyzeLive(hatSpec, hatWave.l, hatWave.r, SAMPLE_RATE, 0.62);
  assert.ok(afterHat.hatHit > 0.45, `Expected strong hatHit, got ${afterHat.hatHit}`);
  assert.ok(afterHat.kickHit < 0.1, 'Pure hi-hat must not trigger kickHit');

  // Settle and inject crisp snare (body + 3 kHz crack)
  for (let i = 0; i < 18; i++) {
    tracker.analyzeLive(silence, quietWave.l, quietWave.r, SAMPLE_RATE, 0.65 + i * 0.016);
  }
  const snareSpec = makeSpectrum([
    { hz: 240, value: 0.78 },
    { hz: 2800, value: 0.92 },
    { hz: 3600, value: 0.86 },
  ]);
  const snareWave = makeWave(0.5, 0.5, 2200);
  const afterSnare = tracker.analyzeLive(snareSpec, snareWave.l, snareWave.r, SAMPLE_RATE, 0.98);
  assert.ok(afterSnare.snareHit > 0.45, `Expected strong snareHit, got ${afterSnare.snareHit}`);
});

test('RhythmInstrumentTracker tracks stereo pan direction and locks periodic beat BPM', () => {
  const tracker = new RhythmInstrumentTracker(FFT_SIZE);
  const silence = new Uint8Array(FFT_SIZE / 2);
  const kickSpec = makeSpectrum([{ hz: 60, value: 0.95 }]);

  // Feed 120 BPM kicks (every 0.500s) panned right
  const rightWave = makeWave(0.08, 0.72, 60);
  const quietWave = makeWave(0.005, 0.005);

  let t = 0;
  let lastState = tracker.readStandby(0);
  for (let step = 0; step < 240; step++) {
    t = step * (1 / 60);
    const onBeat = step > 10 && step % 30 === 0; // exact 0.5s -> 120 BPM
    lastState = tracker.analyzeLive(
      onBeat ? kickSpec : silence,
      onBeat ? rightWave.l : quietWave.l,
      onBeat ? rightWave.r : quietWave.r,
      SAMPLE_RATE,
      t
    );
  }

  assert.ok(lastState.beatCount >= 6, `Expected >= 6 beats detected, got ${lastState.beatCount}`);
  assert.ok(
    lastState.estimatedBpm >= 112 && lastState.estimatedBpm <= 128,
    `Expected BPM locked near 120, got ${lastState.estimatedBpm}`
  );

  // Sustained right-panned signal yields positive stereoPan
  let panState = lastState;
  for (let i = 0; i < 20; i++) {
    panState = tracker.analyzeLive(kickSpec, rightWave.l, rightWave.r, SAMPLE_RATE, t + (i + 1) * 0.016);
  }
  assert.ok(panState.stereoPan > 0.35, `Expected positive right stereoPan, got ${panState.stereoPan}`);
});

test('RhythmInstrumentTracker emits exact onset flags and freezes cleanly when rhythm stops', () => {
  const tracker = new RhythmInstrumentTracker(FFT_SIZE);
  const silence = new Uint8Array(FFT_SIZE / 2);
  const zeroWave = makeWave(0, 0);
  const kickSpec = makeSpectrum([{ hz: 58, value: 0.94 }]);
  const kickWave = makeWave(0.68, 0.68, 58);

  // Standby mode must report zero activity & envelopes so visuals freeze dead still
  const standby = tracker.readStandby(4.2);
  assert.equal(standby.rhythmActivity, 0);
  assert.equal(standby.audioActivity, 0);
  assert.equal(standby.kickHit, 0);
  assert.equal(standby.kickOnset, false);

  // Warm up silence
  for (let i = 0; i < 10; i++) {
    tracker.analyzeLive(silence, zeroWave.l, zeroWave.r, SAMPLE_RATE, i * 0.016);
  }

  // Trigger a beat -> onset must fire on exact frame and lift rhythmActivity/audioActivity
  const onKick = tracker.analyzeLive(kickSpec, kickWave.l, kickWave.r, SAMPLE_RATE, 0.25);
  assert.equal(onKick.kickOnset, true, 'Expected kickOnset true on transient frame');
  assert.ok(onKick.kickCount >= 1, 'Expected kickCount to increment');
  assert.ok(onKick.rhythmActivity > 0.6, `Expected high rhythmActivity on kick, got ${onKick.rhythmActivity}`);
  assert.ok(onKick.audioActivity > 0.6, `Expected high audioActivity on kick, got ${onKick.audioActivity}`);

  // Next silent frame must clear the single-frame onset pulse immediately
  const nextFrame = tracker.analyzeLive(silence, zeroWave.l, zeroWave.r, SAMPLE_RATE, 0.266);
  assert.equal(nextFrame.kickOnset, false, 'kickOnset must be true for one frame only');

  // Feed 1.6s of pure silence -> rhythmActivity and audioActivity must decay all the way to 0
  let afterStop = nextFrame;
  for (let i = 1; i <= 100; i++) {
    afterStop = tracker.analyzeLive(silence, zeroWave.l, zeroWave.r, SAMPLE_RATE, 0.266 + i * 0.016);
  }
  assert.equal(afterStop.rhythmActivity, 0, `Expected rhythmActivity === 0 after silence, got ${afterStop.rhythmActivity}`);
  assert.equal(afterStop.audioActivity, 0, `Expected audioActivity === 0 after silence, got ${afterStop.audioActivity}`);
  assert.equal(afterStop.kickHit, 0);
  assert.equal(afterStop.snareHit, 0);
  assert.equal(afterStop.hatHit, 0);
  assert.ok(afterStop.bassEnv < 0.01, `Expected bassEnv near 0 after silence, got ${afterStop.bassEnv}`);
  assert.ok(afterStop.vocalEnv < 0.01, `Expected vocalEnv near 0 after silence, got ${afterStop.vocalEnv}`);
});

test('RhythmInstrumentTracker & measureSignal track 440 Hz voice pitch accurately under simultaneous 55 Hz sub-kick', () => {
  const tracker = new RhythmInstrumentTracker(FFT_SIZE);
  const dt = 1 / 60;
  let state = tracker.readStandby(0);

  for (let step = 0; step < 45; step++) {
    const t = step * dt;
    const freq = makeSpectrum([
      { hz: 55, value: 0.94 },
      { hz: 440, value: 0.72 },
      { hz: 880, value: 0.48 },
      { hz: 1320, value: 0.34 },
    ]);
    const l = new Float32Array(512);
    const r = new Float32Array(512);
    for (let i = 0; i < 512; i++) {
      const ts = t + i / SAMPLE_RATE;
      const kick = 0.75 * Math.sin(2 * Math.PI * 55 * ts);
      const voice =
        0.38 * Math.sin(2 * Math.PI * 440 * ts) +
        0.2 * Math.sin(2 * Math.PI * 880 * ts) +
        0.12 * Math.sin(2 * Math.PI * 1320 * ts);
      l[i] = kick + voice;
      r[i] = kick + voice;
    }
    state = tracker.analyzeLive(freq, l, r, SAMPLE_RATE, t);
  }

  assert.ok((state.subBassEnv ?? 0) > 0.35, `Expected subBassEnv > 0.35, got ${state.subBassEnv}`);
  assert.ok(
    (state.leadPitchHz ?? 0) >= 405 && (state.leadPitchHz ?? 0) <= 475,
    `Expected leadPitchHz near 440 Hz despite 55 Hz kick, got ${state.leadPitchHz}`
  );
  assert.ok((state.leadVoicing ?? 0) > 0.45, `Expected strong leadVoicing, got ${state.leadVoicing}`);
  assert.ok((state.voiceLeadEnv ?? 0) > 0.25, `Expected voiceLeadEnv > 0.25, got ${state.voiceLeadEnv}`);
  assert.ok((state.leadPitchNorm ?? 0) > 0.5, `Expected leadPitchNorm > 0.5, got ${state.leadPitchNorm}`);

  // Also verify measureSignal in audioStructure.ts recovers 440 Hz over 55 Hz kick
  const db = new Float32Array(FFT_SIZE / 2).fill(-Infinity);
  const kickBin = Math.round((55 * FFT_SIZE) / SAMPLE_RATE);
  const v1 = Math.round((440 * FFT_SIZE) / SAMPLE_RATE);
  const v2 = Math.round((880 * FFT_SIZE) / SAMPLE_RATE);
  db[kickBin] = -6;
  db[v1] = -12;
  db[v2] = -18;
  const wave = new Float32Array(2048);
  for (let i = 0; i < wave.length; i++) {
    const ts = i / SAMPLE_RATE;
    wave[i] = 0.72 * Math.sin(2 * Math.PI * 55 * ts) + 0.36 * Math.sin(2 * Math.PI * 440 * ts);
  }
  const sig = measureSignal(db, wave, SAMPLE_RATE);
  assert.ok(
    sig.pitch >= 405 && sig.pitch <= 475,
    `Expected measureSignal pitch near 440 Hz over 55 Hz kick, got ${sig.pitch}`
  );
  assert.ok(sig.periodicity >= 0.64, `Expected measureSignal periodicity >= 0.64, got ${sig.periodicity}`);
});

test('2D HPSS separates 2600 Hz crystalline bell from broadband handclaps', () => {
  const dt = 1 / 60;

  // 1. 2600 Hz crystalline bell (narrowband, sustained)
  const bellTracker = new RhythmInstrumentTracker(FFT_SIZE);
  let bellState = bellTracker.readStandby(0);
  for (let step = 0; step < 24; step++) {
    const t = step * dt;
    const freq = makeSpectrum([
      { hz: 2600, value: 0.88 },
      { hz: 5200, value: 0.42 },
    ]);
    const wave = makeWave(0.35, 0.35, 2600);
    bellState = bellTracker.analyzeLive(freq, wave.l, wave.r, SAMPLE_RATE, t);
  }

  assert.ok(
    (bellState.highMelodicEnv ?? 0) > 0.35,
    `Expected strong highMelodicEnv for 2600 Hz bell, got ${bellState.highMelodicEnv}`
  );
  assert.ok((bellState.highMelodicCount ?? 0) >= 1, 'Expected highMelodicCount >= 1 for bell');
  assert.ok(
    (bellState.highMelodicPitchNorm ?? 0) > 0.25,
    `Expected highMelodicPitchNorm > 0.25, got ${bellState.highMelodicPitchNorm}`
  );
  assert.ok(
    (bellState.crackPercEnv ?? 0) < (bellState.highMelodicEnv ?? 0) * 0.45,
    `Bell crackPercEnv (${bellState.crackPercEnv}) should stay well below highMelodicEnv (${bellState.highMelodicEnv})`
  );

  // 2. Broadband handclaps (transient across 500..5500 Hz)
  const clapTracker = new RhythmInstrumentTracker(FFT_SIZE);
  let clapState = clapTracker.readStandby(0);
  let maxCrack = 0;
  let maxHighMelodic = 0;
  let seed = 42;
  for (let step = 0; step < 60; step++) {
    const t = step * dt;
    const isHit = step % 15 === 3;
    const freq = new Uint8Array(FFT_SIZE / 2);
    const l = new Float32Array(512);
    const r = new Float32Array(512);
    if (isHit) {
      const b0 = Math.round((500 * FFT_SIZE) / SAMPLE_RATE);
      const b1 = Math.round((5500 * FFT_SIZE) / SAMPLE_RATE);
      for (let b = b0; b <= b1; b++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        freq[b] = Math.round((0.78 + ((seed & 0xff) / 255) * 0.2) * 225);
      }
      for (let i = 0; i < 512; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const n = ((seed / 0xffffffff) * 2 - 1) * 0.55;
        l[i] = n;
        r[i] = n * 0.94;
      }
    }
    clapState = clapTracker.analyzeLive(freq, l, r, SAMPLE_RATE, t);
    maxCrack = Math.max(maxCrack, clapState.crackPercEnv ?? 0);
    maxHighMelodic = Math.max(maxHighMelodic, clapState.highMelodicEnv ?? 0);
  }

  assert.ok(maxCrack > 0.35, `Expected strong crackPercEnv on handclap, got ${maxCrack}`);
  assert.ok(
    maxCrack > maxHighMelodic + 0.15,
    `Expected handclap crackPercEnv (${maxCrack}) > highMelodicEnv (${maxHighMelodic}) + 0.15`
  );
});

test('Pre-emphasized transientPan detects right-panned instrument over heavy mono sub-bass', () => {
  const tracker = new RhythmInstrumentTracker(FFT_SIZE);
  const dt = 1 / 60;
  let state = tracker.readStandby(0);

  for (let step = 0; step < 30; step++) {
    const t = step * dt;
    const freq = makeSpectrum([
      { hz: 55, value: 0.92 },
      { hz: 1200, value: 0.65 },
    ]);
    const l = new Float32Array(512);
    const r = new Float32Array(512);
    for (let i = 0; i < 512; i++) {
      const ts = t + i / SAMPLE_RATE;
      const subMono = 0.78 * Math.sin(2 * Math.PI * 55 * ts);
      const rightInstr = 0.35 * Math.sin(2 * Math.PI * 1200 * ts);
      l[i] = subMono;
      r[i] = subMono + rightInstr;
    }
    state = tracker.analyzeLive(freq, l, r, SAMPLE_RATE, t);
  }

  assert.ok(
    (state.transientPan ?? 0) > 0.35,
    `Expected positive right transientPan despite mono sub-bass, got ${state.transientPan}`
  );
  assert.ok(
    (state.rightActivity ?? 0) > (state.leftActivity ?? 0) * 1.4,
    `Expected rightActivity (${state.rightActivity}) > leftActivity (${state.leftActivity}) * 1.4`
  );

  // Standby resets all extended envelopes to 0
  const standby = tracker.readStandby(1.0);
  assert.equal(standby.subBassEnv, 0);
  assert.equal(standby.pitchedBassEnv, 0);
  assert.equal(standby.bassVoicing, 0);
  assert.equal(standby.highMelodicEnv, 0);
  assert.equal(standby.highMelodicOnset, false);
  assert.equal(standby.woodPercEnv, 0);
  assert.equal(standby.crackPercEnv, 0);
  assert.equal(standby.transientPan, 0);
  assert.equal(standby.leftActivity, 0);
  assert.equal(standby.rightActivity, 0);
});

test('Harmonic comb & HPSS distinguish pitched 110 Hz bass from broadband low noise thud', () => {
  const dt = 1 / 60;

  // 1. Pitched 110 Hz harmonic bass (realistic Hann-lobed spectrum)
  const bassTracker = new RhythmInstrumentTracker(FFT_SIZE);
  let bassState = bassTracker.readStandby(0);
  for (let step = 0; step < 30; step++) {
    const t = step * dt;
    const freq = new Uint8Array(FFT_SIZE / 2);
    for (const [hz, val] of [
      [110, 0.88],
      [220, 0.62],
      [330, 0.42],
    ] as const) {
      const bin = Math.round((hz * FFT_SIZE) / SAMPLE_RATE);
      const peak = Math.round(val * 255);
      freq[bin] = Math.max(freq[bin], peak);
      if (bin > 0) freq[bin - 1] = Math.max(freq[bin - 1], Math.round(peak * 0.42));
      if (bin < freq.length - 1) freq[bin + 1] = Math.max(freq[bin + 1], Math.round(peak * 0.42));
    }
    const l = new Float32Array(512);
    const r = new Float32Array(512);
    for (let i = 0; i < 512; i++) {
      const ts = t + i / SAMPLE_RATE;
      const s =
        0.55 * Math.sin(2 * Math.PI * 110 * ts) +
        0.3 * Math.sin(2 * Math.PI * 220 * ts) +
        0.18 * Math.sin(2 * Math.PI * 330 * ts);
      l[i] = s;
      r[i] = s;
    }
    bassState = bassTracker.analyzeLive(freq, l, r, SAMPLE_RATE, t);
  }

  assert.ok(
    (bassState.pitchedBassEnv ?? 0) > 0.35,
    `Expected strong pitchedBassEnv for 110 Hz bass, got ${bassState.pitchedBassEnv}`
  );
  assert.ok(
    (bassState.bassVoicing ?? 0) > 0.45,
    `Expected high bassVoicing for 110 Hz harmonic bass, got ${bassState.bassVoicing}`
  );
  assert.ok(
    bassState.bassPitch > 0.42 && bassState.bassPitch < 0.78,
    `Expected log-mapped bassPitch near 110 Hz (~0.59), got ${bassState.bassPitch}`
  );

  // 2. Low-frequency noise thud (transient broadband 40..240 Hz burst)
  const thudTracker = new RhythmInstrumentTracker(FFT_SIZE);
  let maxThudVoicing = 0;
  let maxThudSub = 0;
  let maxThudPitched = 0;
  let seed = 101;
  for (let step = 0; step < 45; step++) {
    const t = step * dt;
    const isHit = step % 15 === 4;
    const freq = new Uint8Array(FFT_SIZE / 2);
    const l = new Float32Array(512);
    const r = new Float32Array(512);
    if (isHit) {
      const b0 = Math.round((35 * FFT_SIZE) / SAMPLE_RATE);
      const b1 = Math.round((240 * FFT_SIZE) / SAMPLE_RATE);
      for (let b = b0; b <= b1; b++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        freq[b] = Math.round((0.75 + ((seed & 0xff) / 255) * 0.2) * 230);
      }
      for (let i = 0; i < 512; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const n = ((seed / 0xffffffff) * 2 - 1) * 0.65;
        l[i] = n;
        r[i] = n;
      }
    }
    const thudState = thudTracker.analyzeLive(freq, l, r, SAMPLE_RATE, t);
    maxThudVoicing = Math.max(maxThudVoicing, thudState.bassVoicing ?? 0);
    maxThudSub = Math.max(maxThudSub, thudState.subBassEnv ?? 0);
    maxThudPitched = Math.max(maxThudPitched, thudState.pitchedBassEnv ?? 0);
  }

  assert.ok(maxThudSub > 0.25, `Expected noise thud to register subBassEnv, got ${maxThudSub}`);
  assert.ok(
    maxThudVoicing < 0.28,
    `Expected low bassVoicing for noise thud, got ${maxThudVoicing}`
  );
  assert.ok(
    maxThudPitched < (bassState.pitchedBassEnv ?? 0) * 0.5,
    `Noise thud pitchedBassEnv (${maxThudPitched}) should stay well below pitched bass (${bassState.pitchedBassEnv})`
  );
});

