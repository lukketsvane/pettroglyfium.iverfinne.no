import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import {
  createPetroglyphArchive,
  EMPTY_BASE_ARCHIVE,
  type RawPetroglyphPayload,
  type RawV4CollectionsPayload,
} from '../audio/petroglyphLib';
import type { RhythmSyncState } from '../types/mastering';
import {
  buildAdaptiveEnsemblePlacements,
  type AdaptiveDirectiveCompat,
  type AdaptiveRangeLevelsCompat,
} from './adaptiveEnsemble';

if (typeof (globalThis as unknown as { Path2D?: unknown }).Path2D === 'undefined') {
  class MockPath2D {
    moveTo() {}
    quadraticCurveTo() {}
    closePath() {}
  }
  (globalThis as unknown as { Path2D: unknown }).Path2D = MockPath2D;
}

const basePayload: RawPetroglyphPayload = EMPTY_BASE_ARCHIVE;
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

function makeDirective(overrides: Partial<AdaptiveDirectiveCompat> = {}): AdaptiveDirectiveCompat {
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

function makeRanges(overrides: Partial<AdaptiveRangeLevelsCompat> = {}): AdaptiveRangeLevelsCompat {
  return {
    subBass: 0,
    pitchedBass: 0,
    lowHarmony: 0,
    highHarmony: 0,
    soloVoice: 0,
    highMelodic: 0,
    woodPerc: 0,
    crackPerc: 0,
    airShimmer: 0,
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
    directive: AdaptiveDirectiveCompat;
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

test('Range-aware 7-step voice staff, morphology pools, and 3-step bass ledger preserve no-pulse and rot=0 invariants', () => {
  const darkLow = makeDirective({
    regime: 'voice_lead',
    dominantStem: 'voice',
    stems: { kick: 0.4, bass: 0.5, perc: 0, harmony: 0.2, voice: 0.85, air: 0, ambient: 0.1 },
    ranges: makeRanges({ subBass: 0.5, pitchedBass: 0.6, soloVoice: 0.85, lowHarmony: 0.3 }),
    leadPitchNorm: 0.1,
    leadVoicing: 0.9,
    bassPitchNorm: 0.1,
    bassVoicing: 0.8,
    formantBrightness: 0.25,
    harmonicRichness: 0.3,
  });
  const brightHigh = makeDirective({
    ...darkLow,
    leadPitchNorm: 0.9,
    bassPitchNorm: 0.9,
    formantBrightness: 0.85,
    harmonicRichness: 0.82,
  });

  const lowP = buildAdaptiveEnsemblePlacements(1440, 900, archive, darkLow, makeRhythm(), 1, true, 'all');
  const highP = buildAdaptiveEnsemblePlacements(1440, 900, archive, brightHigh, makeRhythm(), 1, true, 'all');

  assert.ok(highP[0].y < lowP[0].y - 100, `7-step staff high (${highP[0].y}) < low (${lowP[0].y}) - 100`);
  assert.equal(highP[0].size, lowP[0].size, 'morphology change never alters size');
  assert.notEqual(
    highP[0].glyph.archiveIndex,
    lowP[0].glyph.archiveIndex,
    'bright/rich formant selects tall/intricate glyph vs dark compact glyph'
  );

  // Verify 3-step pitched bass ledger shifts new_global flank y by 2 * 0.022 * h between bassPitchNorm 0.1 and 0.9
  const newGlobalSlice = archive.getCollectionSlice('new_global');
  assert.ok(newGlobalSlice);
  const isNewGlobal = (idx?: number) =>
    idx !== undefined && idx >= newGlobalSlice.start && idx < newGlobalSlice.start + newGlobalSlice.count;
  const lowBassFlank = lowP.find((p) => isNewGlobal(p.glyph.archiveIndex));
  const highBassFlank = highP.find((p) => isNewGlobal(p.glyph.archiveIndex));
  assert.ok(lowBassFlank && highBassFlank, 'expected new_global bass flanks');
  assert.ok(highBassFlank.y < lowBassFlank.y - 30, 'pitched bass ledger lifts high bass notes');

  for (const p of [...lowP, ...highP]) {
    assert.equal(p.rot, 0);
    assert.equal(p.shade, 255);
  }
});

test('HighMelodic crystalline stratum, highHarmony gallery, and stereo antiphony behave deterministically', () => {
  const baseDir = makeDirective({
    regime: 'groove',
    dominantStem: 'harmony',
    stems: { kick: 0.5, bass: 0.4, perc: 0.6, harmony: 0.35, voice: 0.3, air: 0.3, ambient: 0.1 },
    ranges: makeRanges({
      subBass: 0.4,
      lowHarmony: 0.4,
      highHarmony: 0.1,
      highMelodic: 0.05,
      woodPerc: 0.3,
      crackPerc: 0.3,
    }),
    highMelodicPitchNorm: 0.1,
    highMelodicWalk: 2,
    leftChoirWalk: 3,
    rightChoirWalk: 3,
    antiphonySide: 0,
  });

  const richDir = makeDirective({
    ...baseDir,
    ranges: makeRanges({
      subBass: 0.4,
      lowHarmony: 0.4,
      highHarmony: 0.55,
      highMelodic: 0.55,
      woodPerc: 0.3,
      crackPerc: 0.45,
    }),
    highMelodicPitchNorm: 0.95,
    highMelodicWalk: 9,
    leftChoirWalk: 11,
    rightChoirWalk: 4,
    antiphonySide: 1,
  });

  const baseP = buildAdaptiveEnsemblePlacements(1440, 900, archive, baseDir, makeRhythm(), 1, true, 'all');
  const richP = buildAdaptiveEnsemblePlacements(1440, 900, archive, richDir, makeRhythm(), 1, true, 'all');

  // High harmony + highMelodic + antiphony adds upper gallery ships, crystalline bell triad near 0.22h, and antiphony call
  assert.ok(richP.length > baseP.length);
  const bellGlyphs = richP.filter((p) => Math.abs(p.y - 900 * 0.22) < 2);
  assert.equal(bellGlyphs.length, 3, 'highMelodic > 0.42 emits bilateral bell pair + center triad at y ~ 0.22h');

  // Antiphony side = +1 vs -1 biases active-side companion placement x > cx vs x < cx
  const leftAntiphonyDir = makeDirective({ ...richDir, antiphonySide: -1 });
  const leftP = buildAdaptiveEnsemblePlacements(1440, 900, archive, leftAntiphonyDir, makeRhythm(), 1, true, 'all');
  const rightCount = richP.filter((p) => p.x > 720).length;
  const leftCountRich = richP.filter((p) => p.x < 720).length;
  const leftCountLeft = leftP.filter((p) => p.x < 720).length;
  const rightCountLeft = leftP.filter((p) => p.x > 720).length;
  assert.ok(rightCount > leftCountRich, 'antiphonySide=+1 should emphasize right side');
  assert.ok(leftCountLeft > rightCountLeft, 'antiphonySide=-1 should emphasize left side');

  // No-pulse invariant even with ranges + max envelopes/hits
  const quietWithRanges = makeDirective({
    ...richDir,
    stems: { kick: 0.5, bass: 0.4, perc: 0.4, harmony: 0.35, voice: 0.3, air: 0.3, ambient: 0.1 },
    tempoBeatPulse: 0,
  });
  const loudWithRanges = makeDirective({
    ...richDir,
    stems: { kick: 1.0, bass: 1.0, perc: 0.5, harmony: 0.45, voice: 1.0, air: 0.4, ambient: 0.1 },
    tempoBeatPulse: 1.0,
  });
  const qR = buildAdaptiveEnsemblePlacements(1440, 900, archive, quietWithRanges, makeRhythm(), 1, true, 'all');
  const lR = buildAdaptiveEnsemblePlacements(
    1440,
    900,
    archive,
    loudWithRanges,
    makeRhythm({ kickHit: 1, snareHit: 1, hatHit: 1, voiceLeadHit: 1 }),
    1,
    true,
    'all'
  );
  assert.equal(qR.length, lR.length);
  for (let i = 0; i < qR.length; i++) {
    assert.equal(lR[i].size, qR[i].size);
    assert.equal(lR[i].rot, 0);
  }
});

test('Percussion woodPerc vs crackPerc, antiphony, and phraseChapter rotation maintain upright bounded invariants', () => {
  const percWood = makeDirective({
    regime: 'percussion',
    dominantStem: 'percussion',
    stems: { kick: 0.1, bass: 0.1, perc: 0.85, harmony: 0, voice: 0, air: 0.3, ambient: 0 },
    ranges: makeRanges({ woodPerc: 0.8, crackPerc: 0.1 }),
    antiphonySide: -1,
    leftChoirWalk: 4,
    rightChoirWalk: 11,
  });
  const percCrack = makeDirective({
    ...percWood,
    ranges: makeRanges({ woodPerc: 0.1, crackPerc: 0.85 }),
    antiphonySide: 1,
  });
  const woodP = buildAdaptiveEnsemblePlacements(1440, 900, archive, percWood, makeRhythm(), 1, true, 'all');
  const crackP = buildAdaptiveEnsemblePlacements(1440, 900, archive, percCrack, makeRhythm(), 1, true, 'all');
  assert.equal(woodP.length, crackP.length);
  assert.notEqual(woodP[0].glyph.archiveIndex, crackP[0].glyph.archiveIndex);

  for (const regime of ['voice_lead', 'harmony_bed', 'ensemble_climax'] as const) {
    const ch0 = buildAdaptiveEnsemblePlacements(
      1440,
      900,
      archive,
      makeDirective({
        regime,
        stems: { kick: 0.6, bass: 0.5, perc: 0.5, harmony: 0.6, voice: 0.7, air: 0.5, ambient: 0.2 },
        ranges: makeRanges({ lowHarmony: 0.5, highHarmony: 0.4, soloVoice: 0.7 }),
        phraseChapter: 0,
      }),
      makeRhythm(),
      1,
      true,
      'all'
    );
    const ch1 = buildAdaptiveEnsemblePlacements(
      1440,
      900,
      archive,
      makeDirective({
        regime,
        stems: { kick: 0.6, bass: 0.5, perc: 0.5, harmony: 0.6, voice: 0.7, air: 0.5, ambient: 0.2 },
        ranges: makeRanges({ lowHarmony: 0.5, highHarmony: 0.4, soloVoice: 0.7 }),
        phraseChapter: 1,
      }),
      makeRhythm(),
      1,
      true,
      'all'
    );
    const ch2 = buildAdaptiveEnsemblePlacements(
      1440,
      900,
      archive,
      makeDirective({
        regime,
        stems: { kick: 0.6, bass: 0.5, perc: 0.5, harmony: 0.6, voice: 0.7, air: 0.5, ambient: 0.2 },
        ranges: makeRanges({ lowHarmony: 0.5, highHarmony: 0.4, soloVoice: 0.7 }),
        phraseChapter: 2,
      }),
      makeRhythm(),
      1,
      true,
      'all'
    );

    const sig = (list: typeof ch0) => list.map((p) => `${Math.round(p.x)}:${Math.round(p.y)}`).join('|');
    assert.notEqual(sig(ch0), sig(ch1), `${regime} chapter 1 layout should differ from chapter 0`);
    assert.notEqual(sig(ch1), sig(ch2), `${regime} chapter 2 layout should differ from chapter 1`);
    for (const p of [...ch0, ...ch1, ...ch2]) {
      assert.equal(p.rot, 0);
      assert.equal(p.shade, 255);
      assert.ok(p.x >= 0 && p.x <= 1440 && p.y >= 0 && p.y <= 900);
    }
  }
});

test('Full multi-stratum chorus maintains zero pairwise overlap between Stratum A echoes, B vessels, D wings, and F bells on desktop and phone', () => {
  const fullChorus = makeDirective({
    regime: 'groove',
    dominantStem: 'voice',
    stems: { kick: 0.75, bass: 0.65, perc: 0.7, harmony: 0.7, voice: 0.85, air: 0.6, ambient: 0.2 },
    ranges: makeRanges({
      subBass: 0.7,
      pitchedBass: 0.65,
      lowHarmony: 0.6,
      highHarmony: 0.55,
      soloVoice: 0.85,
      highMelodic: 0.6,
      woodPerc: 0.5,
      crackPerc: 0.6,
      airShimmer: 0.5,
    }),
    leadPitchNorm: 0.5,
    antiphonySide: -1,
    highMelodicPitchNorm: 0.5,
  });

  for (const [w, h] of [
    [1440, 900],
    [390, 844],
  ]) {
    const placements = buildAdaptiveEnsemblePlacements(w, h, archive, fullChorus, makeRhythm(), 1, true, 'all');
    for (let i = 0; i < placements.length; i++) {
      for (let j = i + 1; j < placements.length; j++) {
        const a = placements[i];
        const b = placements[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const minClear = (a.size + b.size) * 0.44;
        assert.ok(
          dist >= minClear,
          `${w}x${h} overlap between [${i}](${a.x.toFixed(1)},${a.y.toFixed(1)},sz=${a.size.toFixed(1)}) and [${j}](${b.x.toFixed(1)},${b.y.toFixed(1)},sz=${b.size.toFixed(1)}): dist=${dist.toFixed(1)} < ${minClear.toFixed(1)}`
        );
      }
    }
  }
});

test('Spoken-word storyteller stage renders human-proportioned zero-overlap carvings, steps 1-to-1 on syllables, and expands >=2.5x on ensemble climax', () => {
  const baseSpoken = makeDirective({
    regime: 'voice_lead',
    dominantStem: 'voice',
    scaleTier: 'spoken_word',
    speechConfidence: 0.84,
    acousticDensity: 0.18,
    syllableWalk: 6,
    utteranceIndex: 0,
    vowelOpenness: 0.65,
    consonantCrispness: 0.2,
    leadPitchNorm: 0.42,
    pitchHistory: [0.32, 0.38, 0.45, 0.52, 0.48, 0.42],
    stems: { kick: 0.02, bass: 0.08, perc: 0.08, harmony: 0.12, voice: 0.72, air: 0.14, ambient: 0.05 },
    ranges: makeRanges({ soloVoice: 0.72 }),
  });

  for (const [w, h] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    const minDim = Math.min(w, h);
    const pSyl6 = buildAdaptiveEnsemblePlacements(w, h, archive, baseSpoken, makeRhythm(), 1, true, 'all');
    const pSyl7 = buildAdaptiveEnsemblePlacements(
      w,
      h,
      archive,
      { ...baseSpoken, syllableWalk: 7, leadPitchNorm: 0.68 },
      makeRhythm(),
      1,
      true,
      'all'
    );
    const pDialogue = buildAdaptiveEnsemblePlacements(
      w,
      h,
      archive,
      { ...baseSpoken, utteranceIndex: 2, antiphonySide: 1 },
      makeRhythm(),
      1,
      true,
      'all'
    );

    assert.ok(pSyl6.length >= 5 && pSyl6.length <= 10, `expected intimate 5..10 carvings on speech, got ${pSyl6.length}`);
    assert.ok(pDialogue.length > pSyl6.length, 'utterance memory + dialogue respondent should add witness carvings');
    assert.notEqual(pSyl6[0].y, pSyl7[0].y, 'orator altitude must inflect with prosodic pitch');
    assert.notDeepEqual(
      pSyl6.map((p) => p.glyph.archiveIndex),
      pSyl7.map((p) => p.glyph.archiveIndex),
      'utterance script must step cleanly on syllableWalk'
    );

    for (const p of pDialogue) {
      assert.equal(p.rot, 0, 'spoken-word carvings must remain strictly upright');
      assert.equal(p.shade, 255, 'spoken-word carvings must render in crisp 255 chalk');
      assert.ok(
        p.size <= minDim * 0.25,
        `spoken-word carving must remain human-proportioned (<=25% minDim), got ${p.size} on ${w}x${h}`
      );
    }

    for (let i = 0; i < pDialogue.length; i++) {
      for (let j = i + 1; j < pDialogue.length; j++) {
        const a = pDialogue[i];
        const b = pDialogue[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const minClear = (a.size + b.size) * 0.44;
        assert.ok(dist >= minClear, `spoken-word overlap on ${w}x${h} between [${i}] and [${j}]`);
      }
    }
  }

  const spokenDesktop = buildAdaptiveEnsemblePlacements(1440, 900, archive, baseSpoken, makeRhythm(), 1, true, 'all');
  const climaxDesktop = buildAdaptiveEnsemblePlacements(
    1440,
    900,
    archive,
    makeDirective({
      regime: 'ensemble_climax',
      dominantStem: 'voice',
      scaleTier: 'full_ensemble',
      speechConfidence: 0.05,
      acousticDensity: 0.9,
      stems: { kick: 0.85, bass: 0.78, perc: 0.76, harmony: 0.82, voice: 0.88, air: 0.72, ambient: 0.3 },
      ranges: makeRanges({
        subBass: 0.8,
        pitchedBass: 0.75,
        lowHarmony: 0.78,
        highHarmony: 0.74,
        soloVoice: 0.88,
        highMelodic: 0.7,
        woodPerc: 0.65,
        crackPerc: 0.7,
        airShimmer: 0.68,
      }),
    }),
    makeRhythm(),
    1,
    true,
    'all'
  );
  assert.ok(
    climaxDesktop.length >= spokenDesktop.length * 2.5,
    `expected full ensemble (${climaxDesktop.length}) >= 2.5x spoken-word (${spokenDesktop.length})`
  );
});
