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
import type { ArchivePlacement } from './archiveViewMorph';
import {
  applyPolyphonicChalkResonance,
  getGlyphTimbreAffinity,
  sculptPlacementsWithThreeFingerControls,
} from './acousticResonance';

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

function makeDirective(
  overrides: Partial<AdaptiveAudioDirective> = {}
): AdaptiveAudioDirective {
  return {
    regime: 'groove',
    dominantStem: 'voice',
    stems: {
      kick: 0,
      bass: 0,
      perc: 0,
      harmony: 0,
      voice: 0,
      air: 0,
      ambient: 0,
    },
    bpm: 118,
    tempoConfidence: 0.9,
    beatPhase: 0.1,
    halfBeatPhase: 0.2,
    tempoBeatPulse: 0,
    leadPitchNorm: 0.5,
    leadVoicing: 0.8,
    stereoPan: 0,
    stereoSpread: 0.3,
    voiceWalk: 4,
    harmonyWalk: 4,
    percWalk: 4,
    kickWalk: 4,
    bassWalk: 4,
    airWalk: 4,
    tempoClock: 5,
    melodicFlow: 3,
    pitchHistory: [0.5, 0.5, 0.5, 0.5],
    autoComposition: 'idea_solar_wall',
    ...overrides,
  };
}

test('getGlyphTimbreAffinity produces normalized round, wide, and upright weights summing to 1', () => {
  const shipSlice = archive.getCollectionSlice('ships')!;
  const humanSlice = archive.getCollectionSlice('humans')!;
  const shipGlyph = archive.getGlyph(shipSlice.start + 5);
  const humanGlyph = archive.getGlyph(humanSlice.start + 9);

  const shipAff = getGlyphTimbreAffinity(shipGlyph);
  const humanAff = getGlyphTimbreAffinity(humanGlyph);

  assert.ok(Math.abs(shipAff.roundWeight + shipAff.wideWeight + shipAff.uprightWeight - 1) < 1e-6);
  assert.ok(Math.abs(humanAff.roundWeight + humanAff.wideWeight + humanAff.uprightWeight - 1) < 1e-6);
  // Cached O(1) reference identity
  assert.equal(getGlyphTimbreAffinity(shipGlyph), shipAff);
});

test('applyPolyphonicChalkResonance holds exact gallery stillness when paused or silent, and tracks pitch + stereo when playing', () => {
  const glyph = archive.getGlyph(archive.getCollectionSlice('humans')!.start + 4);
  const baseForms: ArchivePlacement[] = [
    { key: 0, glyph, x: 200, y: 160, size: 70, rot: 0, flip: false, shade: 240 }, // sky-west
    { key: 1, glyph, x: 1240, y: 160, size: 70, rot: 0, flip: false, shade: 240 }, // sky-east
    { key: 2, glyph, x: 720, y: 760, size: 70, rot: 0, flip: false, shade: 240 }, // deep-earth
  ];

  // 1. Paused -> strict identity pass-through
  const loudVoiceEast = makeDirective({
    stems: { kick: 0.05, bass: 0.05, perc: 0.1, harmony: 0.15, voice: 0.92, air: 0.45, ambient: 0.1 },
    leadPitchNorm: 0.92,
    stereoPan: 0.85,
    antiphonySide: 1,
  });
  assert.equal(
    applyPolyphonicChalkResonance(baseForms, 1440, 900, loudVoiceEast, false),
    baseForms
  );

  // 2. Playing but silent musical break -> strict identity pass-through
  const silentBreak = makeDirective();
  assert.equal(
    applyPolyphonicChalkResonance(baseForms, 1440, 900, silentBreak, true),
    baseForms
  );

  // 3. Soaring high pitch panned east -> sky-east carving illuminates brighter than sky-west and deep-earth
  const articulatedHighEast = applyPolyphonicChalkResonance(
    baseForms,
    1440,
    900,
    loudVoiceEast,
    true
  );
  assert.ok(
    (articulatedHighEast[1].shade ?? 0) > (articulatedHighEast[0].shade ?? 0),
    `expected eastern carving (${articulatedHighEast[1].shade}) brighter than western (${articulatedHighEast[0].shade}) on right stereo pan`
  );
  assert.ok(
    (articulatedHighEast[1].shade ?? 0) > (articulatedHighEast[2].shade ?? 0),
    `expected sky carving (${articulatedHighEast[1].shade}) brighter than deep-earth (${articulatedHighEast[2].shade}) on high vocal pitch`
  );

  // 4. Radial tempo-locked beat wavefront shifts chalk illumination outward as beatPhase advances
  const waveForms: ArchivePlacement[] = [
    { key: 0, glyph, x: 720, y: 450, size: 70, rot: 0, flip: false, shade: 235 }, // nr = 0 (core)
    { key: 1, glyph, x: 1120, y: 450, size: 70, rot: 0, flip: false, shade: 235 }, // nr ~ 0.56 (outer ring)
  ];
  const groovePhase0 = makeDirective({
    stems: { kick: 0.72, bass: 0.35, perc: 0.65, harmony: 0.25, voice: 0.15, air: 0.1, ambient: 0.1 },
    tempoConfidence: 0.96,
    beatPhase: 0.0,
    tempoBeatPulse: 0.55,
  });
  const groovePhaseMid = makeDirective({
    ...groovePhase0,
    beatPhase: 0.42,
  });
  const w0 = applyPolyphonicChalkResonance(waveForms, 1440, 900, groovePhase0, true);
  const wMid = applyPolyphonicChalkResonance(waveForms, 1440, 900, groovePhaseMid, true);
  assert.ok(
    (wMid[1].shade ?? 0) > (w0[1].shade ?? 0),
    `expected outer ring carving to brighten when radial beat wavefront reaches nr~0.56 (${w0[1].shade} -> ${wMid[1].shade})`
  );
});

test('sculptPlacementsWithThreeFingerControls morphs 147-D archive relatives horizontally and scales carving calibre vertically', () => {
  const startGlyph = archive.getGlyph(archive.getCollectionSlice('ships')!.start + 8);
  const forms: ArchivePlacement[] = [
    { key: 0, glyph: startGlyph, x: 720, y: 450, size: 120, rot: 0, flip: false, shade: 255 },
  ];

  // Identity when controls are centered
  assert.equal(
    sculptPlacementsWithThreeFingerControls(forms, archive, 0, 1, 1440, 900, 'ships'),
    forms
  );

  // 3-finger horizontal pan -> steps to authentic related archive ship carving; size unchanged
  const hMorphed = sculptPlacementsWithThreeFingerControls(forms, archive, 4, 1, 1440, 900, 'ships');
  assert.notEqual(hMorphed[0].glyph.archiveIndex, startGlyph.archiveIndex);
  assert.equal(hMorphed[0].size, 120);
  const shipSlice = archive.getCollectionSlice('ships')!;
  const morphedIdx = hMorphed[0].glyph.archiveIndex!;
  assert.ok(
    morphedIdx >= shipSlice.start && morphedIdx < shipSlice.start + shipSlice.count,
    'collection-locked lineage pan must stay inside active collection'
  );

  // 3-finger vertical pan -> sculpts local carving calibre within [0.68, 1.38] without shifting anchor
  const vBold = sculptPlacementsWithThreeFingerControls(forms, archive, 0, 1.28, 1440, 900, 'all');
  assert.ok(Math.abs(vBold[0].size - 120 * 1.28) < 1e-6);
  assert.equal(vBold[0].x, 720);
  assert.equal(vBold[0].y, 450);
});
