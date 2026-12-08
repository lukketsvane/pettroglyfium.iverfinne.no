import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import {
  createPetroglyphArchive,
  type RawPetroglyphPayload,
  type RawV4CollectionsPayload,
} from '../audio/petroglyphLib';
import type { AdaptiveAudioDirective } from '../audio/adaptiveAudio';
import type { RhythmSyncState } from '../types/mastering';
import { buildAdaptiveEnsemblePlacements } from './adaptiveEnsemble';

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

function makeRhythm(overrides: Partial<RhythmSyncState> = {}): RhythmSyncState {
  return {
    kickEnv: 0,
    kickHit: 0,
    kickOnset: false,
    kickCount: 0,
    bassEnv: 0,
    bassHit: 0,
    bassOnset: false,
    bassCount: 0,
    bassPitch: 0.45,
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
    zcr: 0.1,
    stereoPan: 0,
    stereoSpread: 0.3,
    beatPhase: 0.25,
    beatPulse: 0,
    beatCount: 8,
    barPhase: 0.25,
    estimatedBpm: 100,
    dropImpact: 0,
    phraseEnergy: 0.4,
    rhythmActivity: 0.5,
    audioActivity: 0.6,
    percussiveRatio: 0.3,
    tempoConfidence: 0.7,
    halfBeatPhase: 0.5,
    voiceLeadEnv: 0,
    voiceLeadHit: 0,
    voiceLeadOnset: false,
    voiceLeadCount: 0,
    leadPitchHz: 440,
    leadPitchNorm: 0.5,
    leadVoicing: 0,
    harmonyPadEnv: 0,
    harmonyPadHit: 0,
    harmonyPadOnset: false,
    harmonyPadCount: 0,
    percTransientEnv: 0,
    percTransientHit: 0,
    percTransientOnset: false,
    percTransientCount: 0,
    spectralFlatness: 0.2,
    ambientBedEnv: 0.1,
    dominantRole: 'stillness',
    ...overrides,
  };
}

function makeDirective(overrides: Partial<AdaptiveAudioDirective> = {}): AdaptiveAudioDirective {
  return {
    regime: 'stillness',
    dominantStem: 'stillness',
    stems: {
      kick: 0,
      bass: 0,
      perc: 0,
      harmony: 0,
      voice: 0,
      air: 0,
      ambient: 0,
    },
    bpm: 100,
    tempoConfidence: 0,
    beatPhase: 0.25,
    halfBeatPhase: 0.5,
    tempoBeatPulse: 0,
    leadPitchNorm: 0.5,
    leadVoicing: 0,
    stereoPan: 0,
    stereoSpread: 0.3,
    voiceWalk: 4,
    harmonyWalk: 3,
    percWalk: 5,
    kickWalk: 2,
    bassWalk: 2,
    airWalk: 6,
    tempoClock: 4.2,
    melodicFlow: 2.1,
    pitchHistory: [0.35, 0.38, 0.42, 0.48, 0.54, 0.6, 0.62, 0.58, 0.52, 0.48, 0.5, 0.55],
    autoComposition: 'adaptive_ensemble',
    ...overrides,
  };
}

test('buildAdaptiveEnsemblePlacements renders pure white upright (rot=0) bounded glyphs across all musical regimes', () => {
  const viewports: Array<[number, number]> = [
    [1440, 900],
    [390, 844],
  ];

  const scenarios: Array<{
    name: string;
    playing: boolean;
    directive: AdaptiveAudioDirective;
    rhythm: RhythmSyncState;
    minGlyphs: number;
  }> = [
    {
      name: 'standby paused totem',
      playing: false,
      directive: makeDirective(),
      rhythm: makeRhythm({ audioActivity: 0 }),
      minGlyphs: 7,
    },
    {
      name: 'solo voice lead with contour frieze',
      playing: true,
      directive: makeDirective({
        regime: 'voice_lead',
        dominantStem: 'voice',
        stems: { kick: 0.04, bass: 0.06, perc: 0.05, harmony: 0.28, voice: 0.88, air: 0.08, ambient: 0.15 },
        leadPitchNorm: 0.78,
        leadVoicing: 0.85,
      }),
      rhythm: makeRhythm({ voiceLeadEnv: 0.88, voiceLeadHit: 0.6, leadPitchNorm: 0.78 }),
      minGlyphs: 7,
    },
    {
      name: 'pure percussion upright striker frieze',
      playing: true,
      directive: makeDirective({
        regime: 'percussion',
        dominantStem: 'percussion',
        stems: { kick: 0.1, bass: 0.08, perc: 0.92, harmony: 0.04, voice: 0.04, air: 0.45, ambient: 0.05 },
        tempoConfidence: 0.86,
        tempoBeatPulse: 0.75,
      }),
      rhythm: makeRhythm({ percTransientEnv: 0.92, percTransientHit: 0.85, snareHit: 0.7 }),
      minGlyphs: 11,
    },
    {
      name: 'ensemble climax full multi-instrument chorus',
      playing: true,
      directive: makeDirective({
        regime: 'ensemble_climax',
        dominantStem: 'kick',
        stems: { kick: 0.9, bass: 0.75, perc: 0.82, harmony: 0.76, voice: 0.84, air: 0.78, ambient: 0.4 },
        tempoConfidence: 0.92,
        tempoBeatPulse: 0.9,
      }),
      rhythm: makeRhythm({ kickHit: 0.9, snareHit: 0.8, hatHit: 0.75, voiceLeadHit: 0.7 }),
      minGlyphs: 16,
    },
  ];

  for (const [w, h] of viewports) {
    for (const sc of scenarios) {
      const placements = buildAdaptiveEnsemblePlacements(w, h, archive, sc.directive, sc.rhythm, 1.0, sc.playing, 'all');
      assert.ok(
        placements.length >= sc.minGlyphs,
        `${sc.name} @ ${w}x${h}: expected >= ${sc.minGlyphs} placements, got ${placements.length}`
      );
      for (const p of placements) {
        assert.equal(p.shade, 255, `${sc.name}: every glyph must be 100% pure white (shade 255)`);
        assert.equal(p.rot, 0, `${sc.name}: every glyph must remain strictly upright (rot === 0)`);
        assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.size) && p.size > 8);
        assert.ok(p.x >= 0 && p.x <= w, `${sc.name}: x=${p.x} out of viewport ${w}`);
        assert.ok(p.y >= 0 && p.y <= h, `${sc.name}: y=${p.y} out of viewport ${h}`);
      }
    }
  }
});

test('Audio hits and envelopes NEVER enlarge or rotate carvings in adaptiveEnsemble', () => {
  const quietDir = makeDirective({
    regime: 'groove',
    dominantStem: 'kick',
    stems: { kick: 0.25, bass: 0.25, perc: 0.25, harmony: 0.25, voice: 0.25, air: 0.25, ambient: 0.1 },
    tempoBeatPulse: 0,
    leadPitchNorm: 0.5,
  });
  const loudDir = makeDirective({
    ...quietDir,
    stems: { kick: 1.0, bass: 1.0, perc: 0.5, harmony: 0.45, voice: 1.0, air: 0.4, ambient: 0.1 },
    tempoBeatPulse: 1.0,
    tempoClock: 18.7,
    stereoPan: 0.9,
  });

  const quietPlacements = buildAdaptiveEnsemblePlacements(
    1440,
    900,
    archive,
    quietDir,
    makeRhythm({ kickHit: 0, snareHit: 0, hatHit: 0, voiceLeadHit: 0 }),
    1,
    true,
    'all'
  );
  const loudPlacements = buildAdaptiveEnsemblePlacements(
    1440,
    900,
    archive,
    loudDir,
    makeRhythm({ kickHit: 1, snareHit: 1, hatHit: 1, voiceLeadHit: 1, harmonyPadHit: 1, percTransientHit: 1 }),
    1,
    true,
    'all'
  );

  assert.equal(quietPlacements.length, loudPlacements.length);
  for (let i = 0; i < quietPlacements.length; i++) {
    assert.equal(loudPlacements[i].size, quietPlacements[i].size, 'glyph size must never enlarge on audio hits');
    assert.equal(loudPlacements[i].rot, 0, 'glyph rotation must stay strictly 0 on audio hits');
  }
});

test('Voice pitch register lifts the lead hero glyph cleanly to a higher musical staff step for high notes', () => {
  const lowDirective = makeDirective({
    regime: 'voice_lead',
    dominantStem: 'voice',
    stems: { kick: 0, bass: 0, perc: 0, harmony: 0.2, voice: 0.9, air: 0, ambient: 0.1 },
    leadPitchNorm: 0.1,
    leadVoicing: 0.9,
  });
  const highDirective = makeDirective({
    ...lowDirective,
    leadPitchNorm: 0.9,
  });

  const lowPlacements = buildAdaptiveEnsemblePlacements(1440, 900, archive, lowDirective, makeRhythm(), 1, true, 'all');
  const highPlacements = buildAdaptiveEnsemblePlacements(1440, 900, archive, highDirective, makeRhythm(), 1, true, 'all');

  assert.ok(
    highPlacements[0].y < lowPlacements[0].y - 100,
    `High pitch hero y (${highPlacements[0].y}) should be well above low pitch hero y (${lowPlacements[0].y})`
  );
  assert.equal(highPlacements[0].size, lowPlacements[0].size, 'pitch change never enlarges glyph');
  assert.equal(highPlacements[0].rot, 0);
});
