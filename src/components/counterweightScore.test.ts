import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  COUNTERWEIGHT_CUES,
  COUNTERWEIGHT_FRAMES,
  counterweightOverlays,
  counterweightPlacements,
  getCounterweightCue,
  getCounterweightEvent,
  makeCounterweightFrame,
} from './counterweightScore';
import {
  COUNTERWEIGHT_ANALYSIS,
  COUNTERWEIGHT_CURATED_WALKS,
} from '../audio/counterweightAnalysis';
import {
  createPetroglyphArchive,
  type RawPetroglyphPayload,
  type RawV4CollectionsPayload,
} from '../audio/petroglyphLib';

if (typeof (globalThis as unknown as { Path2D?: unknown }).Path2D === 'undefined') {
  class MockPath2D {
    moveTo() {}
    quadraticCurveTo() {}
    closePath() {}
  }
  (globalThis as unknown as { Path2D: unknown }).Path2D = MockPath2D;
}

describe('counterweightScore', () => {
  it('defines strictly sorted cues spanning the full 268s work with exact silence blackouts', () => {
    assert.ok(
      COUNTERWEIGHT_CUES.length >= 90 && COUNTERWEIGHT_CUES.length <= 105,
      `expected 90..105 cues, got ${COUNTERWEIGHT_CUES.length}`
    );
    assert.equal(COUNTERWEIGHT_CUES[0].at, 0);
    assert.equal(COUNTERWEIGHT_CUES[0].shape, 'monolith');
    assert.equal(COUNTERWEIGHT_CUES[1].shape, 'whisper_horizon');
    assert.ok(COUNTERWEIGHT_CUES[1].at < 3.85);

    for (let i = 1; i < COUNTERWEIGHT_CUES.length; i++) {
      assert.ok(
        COUNTERWEIGHT_CUES[i].at > COUNTERWEIGHT_CUES[i - 1].at,
        `cue ${i} timestamp must increase strictly`
      );
    }

    // Verified literal silences in Mosseveien_Counterweight_5edfa584.mp3 become true blackouts
    for (const blackoutSec of [27.7, 103.2, 107.0, 181.6, 191.5, 261.8, 267.0]) {
      const cue = getCounterweightCue(blackoutSec);
      assert.equal(cue.shape, 'void', `expected blackout at ${blackoutSec}s`);
      assert.equal(
        makeCounterweightFrame(blackoutSec, 1440, 900).length,
        0,
        `expected zero carvings during blackout at ${blackoutSec}s`
      );
      assert.equal(
        makeCounterweightFrame(blackoutSec, 390, 844).length,
        0,
        `expected zero carvings on mobile during blackout at ${blackoutSec}s`
      );
    }

    // Fragile 262.45s farewell echo before true end blackout at 263.75s
    const echoCue = getCounterweightCue(262.9);
    assert.notEqual(echoCue.shape, 'void', 'expected non-void farewell echo at 262.9s');
    assert.ok(makeCounterweightFrame(262.9, 1440, 900).length > 0, 'expected farewell echo carvings at 262.9s');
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
    for (const cue of COUNTERWEIGHT_CUES) {
      if (cue.shape === 'void') continue;
      const atStart = makeCounterweightFrame(cue.at + 0.01, 1440, 900);
      const later = makeCounterweightFrame(cue.at + 0.4, 1440, 900);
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

  it('advances 7-stem onset counters monotonically across the measured acoustic timeline', () => {
    assert.ok(COUNTERWEIGHT_FRAMES.length > 1500);
    const start = getCounterweightEvent(0);
    const mid = getCounterweightEvent(134);
    const end = getCounterweightEvent(COUNTERWEIGHT_ANALYSIS.duration);

    assert.equal(end.steps.length, 7, 'expected 7 decoded acoustic stem counters');
    for (let b = 0; b < 5; b++) {
      assert.ok(mid.steps[b] > start.steps[b], `voice ${b} must advance by midpoint`);
      assert.equal(
        end.steps[b],
        COUNTERWEIGHT_ANALYSIS.counts[b],
        `voice ${b} total onset steps must match measured MP3 analysis`
      );
    }
    for (let b = 5; b < 7; b++) {
      assert.ok(mid.steps[b] > start.steps[b], `extended voice ${b} must advance by midpoint`);
      assert.equal(
        end.steps[b],
        COUNTERWEIGHT_ANALYSIS.extendedCounts[b - 5],
        `extended voice ${b} total onset steps must match measured MP3 analysis`
      );
    }
    for (const f of COUNTERWEIGHT_FRAMES) {
      if (f.stereoBalance !== undefined) {
        assert.ok(f.stereoBalance >= -1 && f.stereoBalance <= 1, 'stereoBalance must lie in [-1, 1]');
      }
    }
  });

  it('guarantees zero pairwise glyph overlap and full viewport containment on every cue at 1440x900 and 390x844', () => {
    const viewports: Array<[number, number]> = [
      [1440, 900],
      [390, 844],
    ];

    for (const [w, h] of viewports) {
      const minSize = Math.min(w, h) * 0.068;
      for (const cue of COUNTERWEIGHT_CUES) {
        const forms = makeCounterweightFrame(cue.at + 0.01, w, h);
        if (cue.shape === 'void') {
          assert.equal(forms.length, 0, `void cue "${cue.label}" must emit 0 forms`);
          continue;
        }
        assert.ok(forms.length > 0, `cue "${cue.label}" must emit >= 1 form on ${w}x${h}`);
        for (let i = 0; i < forms.length; i++) {
          const a = forms[i];
          assert.ok(a.size >= minSize - 1e-6, `${cue.label} form ${i} below min size ${minSize}`);
          assert.ok(a.x - a.size * 0.5 >= 0, `${cue.label} form ${i} overflows left edge on ${w}x${h}`);
          assert.ok(a.x + a.size * 0.5 <= w, `${cue.label} form ${i} overflows right edge on ${w}x${h}`);
          assert.ok(a.y - a.size * 0.5 >= 0, `${cue.label} form ${i} overflows top edge on ${w}x${h}`);
          assert.ok(a.y + a.size * 0.5 <= h, `${cue.label} form ${i} overflows bottom edge on ${w}x${h}`);
          for (let j = i + 1; j < forms.length; j++) {
            const b = forms[j];
            const dist = Math.hypot(a.x - b.x, a.y - b.y);
            const minSep = (a.size + b.size) * 0.42;
            assert.ok(
              dist >= minSep,
              `overlap in "${cue.label}" (${cue.shape}) on ${w}x${h}: forms ${i}&${j} dist=${dist.toFixed(1)} < minSep=${minSep.toFixed(1)}`
            );
          }
        }
      }
    }
  });

  it('includes all 6 inspiration-counterpart shapes with sanctuary halo clearance and hollow rosettes', () => {
    const shapes = new Set(COUNTERWEIGHT_CUES.map((c) => c.shape));
    for (const req of [
      'sanctuary_mural',
      'solar_river',
      'vortex_plume',
      'lineage_spire',
      'geodesic_constellation',
      'hollow_rosette',
    ] as const) {
      assert.ok(shapes.has(req), `expected ${req} cue in COUNTERWEIGHT_CUES`);
    }

    // Sanctuary mural strict dark halo clearance around hero
    for (const [w, h] of [
      [1440, 900],
      [390, 844],
    ] as const) {
      const forms = makeCounterweightFrame(238.8, w, h);
      assert.ok(forms.length >= (w > h ? 38 : 26), `expected rich sanctuary_mural wall on ${w}x${h}`);
      const hero = forms[0];
      const minClear = Math.min(w, h) * 0.21;
      for (let i = 1; i < forms.length; i++) {
        const dHero = Math.hypot(forms[i].x - hero.x, forms[i].y - hero.y);
        assert.ok(
          dHero >= minClear,
          `sanctuary_mural halo violation on ${w}x${h}: form ${i} at dist ${dHero.toFixed(1)} < ${minClear.toFixed(1)}`
        );
      }

      // Hollow rosette keeps hollow: true, rot: 0, shade: 255, unified echoing rings
      const hollowForms = makeCounterweightFrame(108.5, w, h);
      assert.ok(hollowForms.length >= 16);
      for (const f of hollowForms) {
        assert.equal(f.hollow, true);
        assert.equal(f.rot, 0);
        assert.equal(f.shade, 255);
      }
      // Inner 8 petals share unified motif; outer ring shares unified motif
      const innerIdx = hollowForms[0].index;
      for (let i = 1; i < 8; i++) {
        assert.equal(hollowForms[i].index, innerIdx, 'hollow_rosette inner ring must echo unified carving');
      }
    }
  });

  it('emits valid counterweightOverlays with live silhouetteDistance labels for lineage_spire and geodesic_constellation', () => {
    const lib = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'public/lib.json'), 'utf8')
    ) as RawPetroglyphPayload;
    const v4 = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'public/v4-collections.json'), 'utf8')
    ) as RawV4CollectionsPayload;
    const archive = createPetroglyphArchive(lib, v4);

    for (const [w, h] of [
      [1440, 900],
      [390, 844],
    ] as const) {
      // lineage_spire (20.8s)
      const spirePlacements = counterweightPlacements(archive, 21.0, w, h, 12, 'all');
      const spireByKey = new Map(spirePlacements.map((p) => [p.key, p]));
      const spireOverlay = counterweightOverlays(archive, 21.0, w, h, 12, 'all');
      assert.ok(spireOverlay.edges.length >= 10, 'expected genealogical edges on lineage_spire');
      for (const e of spireOverlay.edges) {
        const pa = spireByKey.get(e.fromKey);
        const pb = spireByKey.get(e.toKey);
        assert.ok(pa, `missing spire fromKey ${e.fromKey}`);
        assert.ok(pb, `missing spire toKey ${e.toKey}`);
        assert.ok(
          Math.abs(pa.y - pb.y) >= 12,
          `lineage_spire edge (${e.fromKey}->${e.toKey}) must be diagonal/vertical, not a flat horizontal bar`
        );
      }

      // hollow_rosette placements use smooth multi-contour carvings (2..4 contours)
      const hollowPlacements = counterweightPlacements(archive, 108.5, w, h, 12, 'all');
      for (const hp of hollowPlacements) {
        assert.equal(hp.hollow, true);
        assert.ok(
          hp.glyph.contours.length >= 2 && hp.glyph.contours.length <= 4,
          `expected smooth 2..4 contour glyph in hollow_rosette, got ${hp.glyph.contours.length}`
        );
      }

      // geodesic_constellation (182.0s & 227.0s)
      for (const t of [182.2, 227.5]) {
        const placements = counterweightPlacements(archive, t, w, h, 12, 'all');
        const keys = new Set(placements.map((p) => p.key));
        const overlay = counterweightOverlays(archive, t, w, h, 12, 'all');
        const labeled = overlay.edges.filter((e) => e.label !== undefined);
        const dashed = overlay.edges.filter((e) => e.dashed === true);
        assert.ok(labeled.length >= placements.length - 1, 'expected MST labeled edges');
        assert.ok(dashed.length >= 3, 'expected dashed crimson cross-cluster links');
        for (const e of overlay.edges) {
          assert.ok(keys.has(e.fromKey), `missing constellation fromKey ${e.fromKey}`);
          assert.ok(keys.has(e.toKey), `missing constellation toKey ${e.toKey}`);
          if (e.label !== undefined) {
            const val = Number(e.label);
            assert.ok(Number.isFinite(val) && val >= 4, `invalid distance label "${e.label}"`);
          }
        }
      }

      // Non-overlay cues emit empty edges
      assert.equal(counterweightOverlays(archive, 0.0, w, h, 12, 'all').edges.length, 0);
      assert.equal(counterweightOverlays(archive, 27.7, w, h, 12, 'all').edges.length, 0);
    }
  });

  it('provides curated iconic NN-walk lengths across all 7 v4 collections', () => {
    const mainCols = [
      'humans',
      'ships',
      'animals',
      'symbols',
      'new_global',
      'entire_corpus_highlight',
    ] as const;
    for (const col of mainCols) {
      const len = COUNTERWEIGHT_CURATED_WALKS[col].length;
      assert.ok(len >= 72 && len <= 96, `expected 72..96 curated glyphs for ${col}, got ${len}`);
    }
    assert.ok(
      COUNTERWEIGHT_CURATED_WALKS.cross_corpus_matches.length >= 44,
      `expected >= 44 curated glyphs for cross_corpus_matches`
    );
  });
});
