import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTapeSaturationCurve,
  compressorTransferDb,
  computeStereoCorrelation,
  encodeStereoWav16,
  estimateMomentaryLufs,
  formatTimecode,
  totalEqResponseDb,
} from './dspMath';
import { PRELOADED_TRACKS } from './tracks';

test('4-band EQ response is flat at 0 dB and responds accurately to boosts/cuts', () => {
  const flat = totalEqResponseDb(
    { eqSubDb: 0, eqLowMidDb: 0, eqPresenceDb: 0, eqAirDb: 0 },
    1000
  );
  assert.equal(flat, 0);

  const subBoost = totalEqResponseDb(
    { eqSubDb: 4, eqLowMidDb: 0, eqPresenceDb: 0, eqAirDb: 0 },
    35
  );
  assert.ok(subBoost > 3.2 && subBoost <= 4.1, `Expected sub shelf boost near +4dB, got ${subBoost}`);

  const presenceCut = totalEqResponseDb(
    { eqSubDb: 0, eqLowMidDb: 0, eqPresenceDb: -3, eqAirDb: 0 },
    2800
  );
  assert.ok(
    Math.abs(presenceCut - -3) < 0.05,
    `Expected peaking cut at 2800Hz near -3dB, got ${presenceCut}`
  );
});

test('compressor transfer curve compresses accurately above threshold', () => {
  // Below threshold -> unity 1:1
  assert.equal(compressorTransferDb(-30, -16, 4, 6), -30);

  // Well above threshold: -16 + (-4 - -16)/4 = -16 + 3 = -13 dB
  const out = compressorTransferDb(-4, -16, 4, 6);
  assert.ok(Math.abs(out - -13) < 0.001, `Expected -13dB, got ${out}`);
});

test('stereo correlation returns +1 for mono, 0 for orthogonal, -1 for inverted phase', () => {
  const len = 512;
  const l = new Float32Array(len);
  const rSame = new Float32Array(len);
  const rInv = new Float32Array(len);
  const rOrtho = new Float32Array(len);

  for (let i = 0; i < len; i++) {
    const phase = (i / len) * Math.PI * 8;
    l[i] = Math.sin(phase);
    rSame[i] = Math.sin(phase);
    rInv[i] = -Math.sin(phase);
    rOrtho[i] = Math.cos(phase);
  }

  assert.ok(Math.abs(computeStereoCorrelation(l, rSame) - 1) < 1e-4);
  assert.ok(Math.abs(computeStereoCorrelation(l, rInv) - -1) < 1e-4);
  assert.ok(Math.abs(computeStereoCorrelation(l, rOrtho)) < 1e-3);
});

test('tape saturation curve stays bounded in [-1, 1] and increases harmonic slope with drive', () => {
  const clean = buildTapeSaturationCurve(0, 513);
  const hot = buildTapeSaturationCurve(80, 513);

  assert.equal(clean.length, 513);
  assert.equal(hot.length, 513);
  for (let i = 0; i < hot.length; i++) {
    assert.ok(hot[i] >= -1 && hot[i] <= 1);
  }
  // Mid-range amplitude is pushed upward by saturation compared to linear
  assert.ok(hot[384] > clean[384]);
});

test('WAV encoder writes valid RIFF/WAVE header and exact byte size', () => {
  const left = new Float32Array([0, 0.5, -0.5, 1]);
  const right = new Float32Array([0, -0.5, 0.5, -1]);
  const wav = encodeStereoWav16(left, right, 44100);
  const view = new DataView(wav);

  assert.equal(wav.byteLength, 44 + 4 * 4);
  assert.equal(String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3)), 'RIFF');
  assert.equal(String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11)), 'WAVE');
  assert.equal(view.getUint16(22, true), 2); // Stereo
  assert.equal(view.getUint32(24, true), 44100);
});

test('preloaded 9-track looping playlist starts with MASKINA Byen svarar followed by Confluence', async () => {
  const { existsSync } = await import('node:fs');
  const { resolve } = await import('node:path');

  assert.equal(PRELOADED_TRACKS.length, 9);
  assert.deepEqual(
    PRELOADED_TRACKS.map((t) => t.audioUrl),
    [
      '/assets/aistudio/MASKINA_Byen_svarar_20min_128k_caee7253.mp3',
      '/assets/aistudio/Confluence_v6_506fba8c.mp3',
      '/assets/aistudio/Mosseveien_Counterweight_5edfa584.mp3',
      '/assets/aistudio/Sprakmaskina_05_Kammerkonsert.mp3',
      '/assets/aistudio/Sprakmaskina_Fraktal_f0f07fdb.mp3',
      '/assets/aistudio/MASKINA_04_Ver_ikkje_redde_5aba9c98.mp3',
      '/assets/aistudio/Mosseveien_05_Strange_Attractor_015df1e3.mp3',
      '/assets/aistudio/Mosseveien_06_Singularity_d5ac979e.mp3',
      '/assets/aistudio/Mosseveien_Vesper_4d96e6ed.mp3',
    ]
  );

  const first = PRELOADED_TRACKS[0];
  const second = PRELOADED_TRACKS[1];
  assert.equal(first.id, 'maskina-byen-svarar');
  assert.equal(second.id, 'confluence');
  assert.equal(PRELOADED_TRACKS[2].id, 'mosseveien-counterweight');
  assert.equal(PRELOADED_TRACKS[3].id, 'sprakmaskina-kammerkonsert');
  assert.equal(PRELOADED_TRACKS[4].id, 'sprakmaskina-fraktal');
  assert.equal(first.defaultLook, 'void');
  assert.equal(first.defaultComposition, 'nn_monolith');
  assert.equal(second.defaultLook, 'void');

  // Verify the featured opening MP3 exists on disk under public/
  assert.ok(existsSync(resolve(process.cwd(), 'public', first.audioUrl.slice(1))), 'Track 1 MP3 exists');

  for (let i = 0; i < PRELOADED_TRACKS.length; i++) {
    const track = PRELOADED_TRACKS[i];
    assert.equal(track.indexLabel, String(i + 1).padStart(2, '0'));
    assert.ok(track.durationSec > 250, `Expected duration > 250s for ${track.id}`);
    assert.equal(track.signatureParams.stereoWidth, 100);
    assert.equal(track.signatureParams.tapeDrive, 0);
  }
});

test('LUFS estimation and timecode formatting work cleanly', () => {
  const lufs = estimateMomentaryLufs(-14, -14);
  assert.ok(lufs > -16 && lufs < -13);
  assert.equal(formatTimecode(0), '00:00.0');
  assert.equal(formatTimecode(65.46), '01:05.4');
});
