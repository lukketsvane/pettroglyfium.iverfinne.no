import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import {
  createPetroglyphArchive,
  type BuiltGlyph,
  type RawPetroglyphPayload,
  type RawV4CollectionsPayload,
} from '../audio/petroglyphLib';
import type { LiveTelemetry } from '../types/mastering';
import {
  drawNnCeremonialTapestryScene,
  drawNnContactSheetScene,
  drawNnCrossCorpusScene,
  drawNnEchoTrailScene,
  drawNnGlobalAtlasScene,
  drawNnKaleidoscopeScene,
  drawNnMonolithScene,
  drawNnMosaicBodyScene,
  drawNnQuadFamiliesScene,
  drawNnSacredClustersScene,
  drawNnTotemPillarScene,
  drawNnTwinVortexScene,
  type NnWalkMotionState,
} from './nnWalkScenes';

if (typeof (globalThis as unknown as { Path2D?: unknown }).Path2D === 'undefined') {
  class MockPath2D {
    moveTo() {}
    quadraticCurveTo() {}
    closePath() {}
  }
  (globalThis as unknown as { Path2D: unknown }).Path2D = MockPath2D;
}

const basePayload = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'public/lib.json'), 'utf8')
) as RawPetroglyphPayload;
const v4Payload = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'public/v4-collections.json'), 'utf8')
) as RawV4CollectionsPayload;
const archive = createPetroglyphArchive(basePayload, v4Payload);

const quietRhythm: LiveTelemetry['rhythm'] = {
  kickEnv: 0,
  kickHit: 0,
  kickOnset: false,
  kickCount: 0,
  bassEnv: 0,
  bassHit: 0,
  bassOnset: false,
  bassCount: 0,
  bassPitch: 0.4,
  snareEnv: 0,
  snareHit: 0,
  snareOnset: false,
  snareCount: 0,
  vocalEnv: 0,
  melodyCentroid: 0.5,
  melodyHit: 0,
  melodyOnset: false,
  melodyCount: 0,
  hatEnv: 0,
  hatHit: 0,
  hatOnset: false,
  hatCount: 0,
  zcr: 0,
  stereoPan: 0,
  stereoSpread: 0.2,
  beatPhase: 0,
  beatPulse: 0,
  beatCount: 0,
  barPhase: 0,
  estimatedBpm: 120,
  dropImpact: 0,
  phraseEnergy: 0,
  rhythmActivity: 0,
  audioActivity: 0,
  percussiveRatio: 0,
};

const baseWalk: NnWalkMotionState = {
  rhythm: quietRhythm,
  reactivity: 1.15,
  kickWalk: 0,
  bassWalk: 0,
  melodyWalk: 0,
  snareWalk: 0,
  hatWalk: 0,
  grooveClock: 0,
  kickSpin: 0,
  snareSnap: 0,
  melodyPhase: 0,
  snareFlip: false,
  xrayReveal: 0,
  familyIndex: 0,
  stereoPan: 0,
  stereoSpread: 0.2,
  bassPitch: 0.4,
  activeCollection: 'all',
};

const SCENES = [
  ['nn_monolith', drawNnMonolithScene],
  ['nn_kaleidoscope', drawNnKaleidoscopeScene],
  ['nn_echo_trail', drawNnEchoTrailScene],
  ['nn_contact_sheet', drawNnContactSheetScene],
  ['nn_totem_pillar', drawNnTotemPillarScene],
  ['nn_quad_families', drawNnQuadFamiliesScene],
  ['nn_mosaic_body', drawNnMosaicBodyScene],
  ['nn_sacred_clusters', drawNnSacredClustersScene],
  ['nn_twin_vortex', drawNnTwinVortexScene],
  ['nn_ceremonial_tapestry', drawNnCeremonialTapestryScene],
  ['nn_cross_corpus', drawNnCrossCorpusScene],
  ['nn_global_atlas', drawNnGlobalAtlasScene],
] as const;

for (const [name, renderScene] of SCENES) {
  test(`${name} renders 100%-visible pure white v4 geometry at desktop and phone sizes`, () => {
    for (const [w, h] of [
      [1440, 900],
      [390, 844],
    ]) {
      const draws: Array<{ g: BuiltGlyph; x: number; y: number; size: number; rot: number; alpha: number; rgb: string }> = [];
      const drawSolid = (
        g: BuiltGlyph,
        x: number,
        y: number,
        size: number,
        rot: number,
        alpha: number,
        rgb: string
      ) => {
        draws.push({ g, x, y, size, rot, alpha, rgb });
      };
      const drawHollow = (
        g: BuiltGlyph,
        x: number,
        y: number,
        size: number,
        rot: number,
        alpha: number,
        rgb: string
      ) => {
        draws.push({ g, x, y, size, rot, alpha, rgb });
      };

      renderScene(w, h, Math.min(w, h), archive, baseWalk, 1.0, drawSolid, drawHollow);

      assert.ok(draws.length >= 3, `${name} (${w}x${h}) emitted too few glyphs: ${draws.length}`);
      for (const d of draws) {
        assert.ok(d.g.contours.length >= 1, `${name} emitted empty glyph`);
        assert.ok([d.x, d.y, d.size, d.rot].every(Number.isFinite), `${name} emitted NaN/Inf`);
        assert.ok(d.size > 2, `${name} emitted tiny glyph size=${d.size}`);
        assert.equal(d.alpha, 1.0, `${name} must enforce 100% visibility alpha=1.0`);
        assert.equal(d.rgb, '255,255,255', `${name} must emit pure #FFFFFF rgb`);
      }
    }
  });
}

test('nn_mosaic_body populates both 5-icon friezes and a dense miniature macro silhouette', () => {
  const draws: Array<{ x: number; y: number; size: number; index: number }> = [];
  drawNnMosaicBodyScene(
    390,
    844,
    390,
    archive,
    baseWalk,
    1.0,
    (g, x, y, size) => draws.push({ x, y, size, index: g.archiveIndex ?? -1 }),
    () => {}
  );
  // 10 frieze icons (5 top + 5 bottom) + at least 60 miniature body mosaic glyphs
  assert.ok(draws.length >= 70, `Expected dense macro mosaic, got ${draws.length}`);
  assert.ok(draws.every((d) => d.index >= 9998), 'All mosaic glyphs should draw from v4 collections');
});

test('nn_sacred_clusters represents all 7 v4 collections in distinct rosettes', () => {
  const seenIndices: number[] = [];
  drawNnSacredClustersScene(
    390,
    844,
    390,
    archive,
    baseWalk,
    1.0,
    (g) => seenIndices.push(g.archiveIndex ?? -1),
    () => {}
  );
  assert.ok(seenIndices.length >= 60);
  for (const col of [
    'new_global',
    'entire_corpus_highlight',
    'animals',
    'ships',
    'humans',
    'symbols',
    'cross_corpus_matches',
  ] as const) {
    const slice = archive.getCollectionSlice(col);
    assert.ok(slice, `Expected collection slice for ${col}`);
    assert.ok(
      seenIndices.some((idx) => idx >= slice.start && idx < slice.start + slice.count),
      `Expected nn_sacred_clusters to draw glyphs from ${col}`
    );
  }
});
