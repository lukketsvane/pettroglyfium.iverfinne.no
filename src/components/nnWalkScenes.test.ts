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

test('walk.adaptive signals drive nn_ceremonial_tapestry, nn_sacred_clusters, nn_cross_corpus, nn_quad_families, and nn_totem_pillar with pure white bounded geometry', () => {
  const targeted: Array<[string, (typeof SCENES)[number][1]]> = [
    ['nn_ceremonial_tapestry', drawNnCeremonialTapestryScene],
    ['nn_sacred_clusters', drawNnSacredClustersScene],
    ['nn_cross_corpus', drawNnCrossCorpusScene],
    ['nn_quad_families', drawNnQuadFamiliesScene],
    ['nn_totem_pillar', drawNnTotemPillarScene],
  ];

  const makeAdaptiveWalk = (
    highMelodicWalk: number,
    leftChoirWalk: number,
    rightChoirWalk: number,
    leadPitchNorm: number,
    antiphonySide: -1 | 0 | 1
  ): NnWalkMotionState => ({
    ...baseWalk,
    adaptive: {
      regime: 'groove',
      dominantStem: 'voice',
      stems: { kick: 0.5, bass: 0.4, perc: 0.5, harmony: 0.4, voice: 0.6, air: 0.3, ambient: 0.1 },
      bpm: 120,
      tempoConfidence: 0.9,
      beatPhase: 0.25,
      halfBeatPhase: 0.5,
      tempoBeatPulse: 0.4,
      leadPitchNorm,
      leadVoicing: 0.8,
      stereoPan: antiphonySide * 0.6,
      stereoSpread: 0.5,
      voiceWalk: 4,
      harmonyWalk: 3,
      percWalk: 5,
      kickWalk: 2,
      bassWalk: 2,
      airWalk: 6,
      tempoClock: 4,
      melodicFlow: 2,
      pitchHistory: [0.4, 0.5, 0.6],
      autoComposition: 'adaptive_ensemble',
      highMelodicWalk,
      leftChoirWalk,
      rightChoirWalk,
      antiphonySide,
    },
  });

  const walkA = makeAdaptiveWalk(0, 0, 0, 0.1, -1);
  const walkB = makeAdaptiveWalk(14, 11, 17, 0.95, 1);

  for (const [name, renderScene] of targeted) {
    const collect = (wState: NnWalkMotionState) => {
      const draws: Array<{ idx: number; x: number; y: number; size: number; rot: number; alpha: number; rgb: string }> = [];
      renderScene(
        1440,
        900,
        900,
        archive,
        wState,
        1.0,
        (g, x, y, size, rot, alpha, rgb) => draws.push({ idx: g.archiveIndex ?? -1, x, y, size, rot, alpha, rgb }),
        (g, x, y, size, rot, alpha, rgb) => draws.push({ idx: g.archiveIndex ?? -1, x, y, size, rot, alpha, rgb })
      );
      return draws;
    };

    const a = collect(walkA);
    const b = collect(walkB);
    assert.ok(a.length >= 4 && b.length >= 4);
    for (const d of [...a, ...b]) {
      assert.ok([d.x, d.y, d.size, d.rot].every(Number.isFinite));
      assert.ok(d.size > 2);
      assert.equal(d.alpha, 1.0, `${name} must enforce alpha=1.0`);
      assert.equal(d.rgb, '255,255,255', `${name} must enforce pure white`);
    }
    const sigA = a.map((d) => d.idx).join(',');
    const sigB = b.map((d) => d.idx).join(',');
    assert.notEqual(sigA, sigB, `${name} should respond to walk.adaptive signals`);
  }
});
