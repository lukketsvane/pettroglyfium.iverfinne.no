import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  COUNTERWEIGHT_CUES,
  COUNTERWEIGHT_FRAMES,
  getCounterweightCue,
  getCounterweightEvent,
  makeCounterweightFrame,
} from './counterweightScore';
import {
  COUNTERWEIGHT_ANALYSIS,
  COUNTERWEIGHT_CURATED_WALKS,
} from '../audio/counterweightAnalysis';

describe('counterweightScore', () => {
  it('defines strictly sorted cues spanning the full 268s work with exact silence blackouts', () => {
    assert.ok(COUNTERWEIGHT_CUES.length >= 35, 'expected rich multi-movement cinema cue sheet');
    assert.equal(COUNTERWEIGHT_CUES[0].at, 0);
    assert.equal(COUNTERWEIGHT_CUES[0].shape, 'monolith');

    for (let i = 1; i < COUNTERWEIGHT_CUES.length; i++) {
      assert.ok(
        COUNTERWEIGHT_CUES[i].at > COUNTERWEIGHT_CUES[i - 1].at,
        `cue ${i} timestamp must increase strictly`
      );
    }

    // Verified literal 0.000 silences in Mosseveien_Counterweight_5edfa584.mp3 become true blackouts
    for (const blackoutSec of [27.7, 103.2, 191.5, 267.0]) {
      const cue = getCounterweightCue(blackoutSec);
      assert.equal(cue.shape, 'void', `expected blackout at ${blackoutSec}s`);
      assert.equal(
        makeCounterweightFrame(blackoutSec, 1440, 900).length,
        0,
        `expected zero carvings during blackout at ${blackoutSec}s`
      );
    }
  });

  it('keeps every carving strictly upright (rot=0), pure chalk white (shade=255), legible, and bounded across desktop and mobile', () => {
    const sampleTimes = [
      0.0, 5.5, 14.0, 23.0, 28.5, 36.0, 42.0, 51.0, 60.0, 68.0,
      78.0, 90.0, 99.0, 106.0, 118.0, 129.5, 134.0, 145.0, 155.0,
      163.0, 175.0, 183.0, 194.0, 204.0, 215.0, 228.0, 238.0, 242.5, 254.0,
    ];
    const viewports: Array<[number, number]> = [
      [1440, 900],
      [390, 844],
    ];

    for (const [w, h] of viewports) {
      const minExpectedSize = Math.min(w, h) * 0.065;
      for (const t of sampleTimes) {
        const forms = makeCounterweightFrame(t, w, h);
        assert.ok(forms.length > 0, `expected carvings at t=${t}s for ${w}x${h}`);
        for (const f of forms) {
          assert.equal(f.rot, 0, `rot must be strictly 0 at t=${t}s`);
          assert.equal(f.shade, 255, `shade must be pure 255 chalk white at t=${t}s`);
          assert.ok(Number.isFinite(f.x) && Number.isFinite(f.y) && Number.isFinite(f.size));
          assert.ok(f.x >= 0 && f.x <= w, `x out of bounds (${f.x}) at t=${t}s`);
          assert.ok(f.y >= 0 && f.y <= h, `y out of bounds (${f.y}) at t=${t}s`);
          assert.ok(
            f.size >= minExpectedSize,
            `glyph size ${f.size.toFixed(1)} too tiny (< ${minExpectedSize.toFixed(1)}) at t=${t}s on ${w}x${h}`
          );
          assert.ok(
            (COUNTERWEIGHT_CURATED_WALKS[f.collection] as readonly number[]).includes(f.index),
            `glyph ${f.index} must come from curated iconic walk ${f.collection}`
          );
        }
      }
    }
  });

  it('transitions via crisp stationary architectural cuts with zero sliding, spreading, or resizing', () => {
    // Every cue cuts directly to its exact stationary positions at cue.at and never drifts/spreads afterward
    for (const cue of COUNTERWEIGHT_CUES) {
      if (cue.shape === 'void') continue;
      const atStart = makeCounterweightFrame(cue.at + 0.01, 1440, 900);
      const later = makeCounterweightFrame(cue.at + 0.5, 1440, 900);
      const ev = getCounterweightEvent(cue.at + 0.01);
      assert.equal(ev.progress, 1, `cue "${cue.label}" must snap directly without sliding blend`);
      assert.equal(atStart.length, later.length, `cue "${cue.label}" must keep stable plate count`);
      for (let i = 0; i < atStart.length; i++) {
        assert.equal(atStart[i].x, later[i].x, `x must not slide/spread in cue "${cue.label}"`);
        assert.equal(atStart[i].y, later[i].y, `y must not slide/spread in cue "${cue.label}"`);
        assert.equal(atStart[i].size, later[i].size, `size must not animate in cue "${cue.label}"`);
        assert.equal(atStart[i].rot, 0);
        assert.equal(atStart[i].shade, 255);
      }
    }
  });

  it('advances 5-stem onset counters monotonically across the measured acoustic timeline', () => {
    assert.ok(COUNTERWEIGHT_FRAMES.length > 1500);
    const start = getCounterweightEvent(0);
    const mid = getCounterweightEvent(134);
    const end = getCounterweightEvent(COUNTERWEIGHT_ANALYSIS.duration);

    for (let b = 0; b < 5; b++) {
      assert.ok(mid.steps[b] > start.steps[b], `voice ${b} must advance by midpoint`);
      assert.equal(
        end.steps[b],
        COUNTERWEIGHT_ANALYSIS.counts[b],
        `voice ${b} total onset steps must match measured MP3 analysis`
      );
    }
  });
});
