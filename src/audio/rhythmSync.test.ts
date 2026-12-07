import test from 'node:test';
import assert from 'node:assert/strict';
import { RhythmInstrumentTracker } from './rhythmSync';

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

