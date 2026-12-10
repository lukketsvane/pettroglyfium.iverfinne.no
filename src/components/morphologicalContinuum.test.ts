import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { AdaptiveAudioDirective } from '../audio/adaptiveAudio';
import {
  createPetroglyphArchive,
  EMPTY_BASE_ARCHIVE,
  type RawV4CollectionsPayload,
} from '../audio/petroglyphLib';
import { silhouetteDescriptor, silhouetteDistance } from './archiveMorphology';
import { buildIdeaSceneFrame } from './ideaScenes';
import {
  MORPH_STEPS_PER_VIEW,
  morphologicalBridgeGlyph,
  resolveContinuumCursor,
  stepContinuumCursor,
  synthesizeMorphologicalView,
} from './morphologicalContinuum';

if (typeof (globalThis as unknown as { Path2D?: unknown }).Path2D === 'undefined') {
  class MockPath2D {
    moveTo() {}
    quadraticCurveTo() {}
    closePath() {}
  }
  (globalThis as unknown as { Path2D: unknown }).Path2D = MockPath2D;
}

const v4Payload = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'public/v4-collections.json'), 'utf8')
) as RawV4CollectionsPayload;
const archive = createPetroglyphArchive(EMPTY_BASE_ARCHIVE, v4Payload);

const SAMPLE_DIRECTIVE: AdaptiveAudioDirective = {
  regime: 'groove',
  dominantStem: 'kick',
  stems: { kick: 0.7, bass: 0.5, perc: 0.4, harmony: 0.45, voice: 0.6, air: 0.3, ambient: 0.2 },
  bpm: 117.4,
  tempoConfidence: 0.94,
  beatPhase: 0.2,
  halfBeatPhase: 0.4,
  tempoBeatPulse: 0.65,
  leadPitchNorm: 0.52,
  leadVoicing: 0.75,
  stereoPan: 0,
  stereoSpread: 0.35,
  voiceWalk: 8,
  harmonyWalk: 5,
  percWalk: 11,
  kickWalk: 14,
  bassWalk: 9,
  airWalk: 12,
  tempoClock: 6.2,
  melodicFlow: 4.1,
  pitchHistory: [0.5, 0.5, 0.5, 0.5],
  autoComposition: 'idea_solar_wall',
};

test('resolveContinuumCursor and stepContinuumCursor traverse all gradual steps and wrap cyclically', () => {
  const views = ['idea_solar_wall', 'idea_ship_medallion', 'idea_three_registers'] as const;

  const s0 = resolveContinuumCursor(views, 0);
  assert.equal(s0.fromView, 'idea_solar_wall');
  assert.equal(s0.toView, 'idea_solar_wall');
  assert.equal(s0.blend, 0);

  let cursor = 0;
  for (let step = 1; step < MORPH_STEPS_PER_VIEW; step++) {
    cursor = stepContinuumCursor(cursor, 1, views.length, MORPH_STEPS_PER_VIEW);
    const st = resolveContinuumCursor(views, cursor);
    assert.equal(st.fromView, 'idea_solar_wall');
    assert.equal(st.toView, 'idea_ship_medallion');
    assert.equal(st.blend, step / MORPH_STEPS_PER_VIEW);
  }

  cursor = stepContinuumCursor(cursor, 1, views.length, MORPH_STEPS_PER_VIEW);
  const sNext = resolveContinuumCursor(views, cursor);
  assert.equal(sNext.fromView, 'idea_ship_medallion');
  assert.equal(sNext.blend, 0);

  // Backward wrap from 0 reaches 7/8 between last view and first view
  const wrappedBack = stepContinuumCursor(0, -1, views.length, MORPH_STEPS_PER_VIEW);
  const sWrap = resolveContinuumCursor(views, wrappedBack);
  assert.equal(sWrap.fromView, 'idea_three_registers');
  assert.equal(sWrap.toView, 'idea_solar_wall');
  assert.equal(sWrap.blend, (MORPH_STEPS_PER_VIEW - 1) / MORPH_STEPS_PER_VIEW);
});

test('morphologicalBridgeGlyph selects authentic intermediate archive carvings in 147-D silhouette space', () => {
  const shipSlice = archive.getCollectionSlice('ships')!;
  const humanSlice = archive.getCollectionSlice('humans')!;
  const gShip = archive.getGlyph(shipSlice.start + 12);
  const gHuman = archive.getGlyph(humanSlice.start + 18);

  assert.equal(morphologicalBridgeGlyph(archive, gShip, gHuman, 0, 'all'), gShip);
  assert.equal(morphologicalBridgeGlyph(archive, gShip, gHuman, 1, 'all'), gHuman);

  const gMid = morphologicalBridgeGlyph(archive, gShip, gHuman, 0.5, 'all');
  assert.ok(gMid.contours.length >= 1);
  // Memoized O(1) lookup returns exact same BuiltGlyph reference
  assert.equal(morphologicalBridgeGlyph(archive, gShip, gHuman, 0.5, 'all'), gMid);

  const dShip = silhouetteDescriptor(gShip.contours);
  const dHuman = silhouetteDescriptor(gHuman.contours);
  const dMid = silhouetteDescriptor(gMid.contours);
  const endToEnd = silhouetteDistance(dShip, dHuman);
  assert.ok(
    silhouetteDistance(dShip, dMid) < endToEnd && silhouetteDistance(dMid, dHuman) < endToEnd,
    'midpoint bridge carving must lie closer to both endpoints than their full separation'
  );
});

test('synthesizeMorphologicalView produces full-bodied intermediate compositions with zero shrink-to-zero collapse', () => {
  const w = 1440;
  const h = 900;
  const sparse = buildIdeaSceneFrame('idea_three_registers', w, h, archive, SAMPLE_DIRECTIVE, true, 'all');
  const medallion = buildIdeaSceneFrame('idea_ship_medallion', w, h, archive, SAMPLE_DIRECTIVE, true, 'all');
  assert.equal(sparse.length, 16);
  assert.equal(medallion.length, 55);

  const at0 = synthesizeMorphologicalView(archive, sparse, medallion, 0, w, h, 'all');
  const at1 = synthesizeMorphologicalView(archive, sparse, medallion, 1, w, h, 'all');
  assert.equal(at0.length, sparse.length);
  assert.equal(at1.length, medallion.length);

  const minEndpointSize = Math.min(
    ...sparse.map((p) => p.size),
    ...medallion.map((p) => p.size)
  );

  let prevCount = sparse.length;
  for (let step = 1; step < MORPH_STEPS_PER_VIEW; step++) {
    const blend = step / MORPH_STEPS_PER_VIEW;
    const mid = synthesizeMorphologicalView(archive, sparse, medallion, blend, w, h, 'all');
    assert.ok(
      mid.length >= prevCount && mid.length <= medallion.length,
      `expected monotonic intermediate count at blend=${blend}, got ${mid.length} after ${prevCount}`
    );
    prevCount = mid.length;

    for (const p of mid) {
      assert.ok(
        p.size >= minEndpointSize * 0.65,
        `motif collapsed toward zero at blend=${blend}: size=${p.size.toFixed(2)}`
      );
      assert.ok(p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h, `out of stage bounds at blend=${blend}`);
      assert.ok((p.shade ?? 0) >= 48 && (p.shade ?? 0) <= 255);
      assert.ok(p.glyph.contours.length >= 1);
    }
  }
});
