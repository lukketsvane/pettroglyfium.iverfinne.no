import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import type { AdaptiveAudioDirective } from '../audio/adaptiveAudio';
import {
  createPetroglyphArchive,
  EMPTY_BASE_ARCHIVE,
  type RawPetroglyphPayload,
  type RawV4CollectionsPayload,
  type V4CollectionId,
} from '../audio/petroglyphLib';
import {
  IDEA_DENSE_SCENES,
  IDEA_FULL_FRAME_SCENES,
  IDEA_SCENES,
  buildIdeaSceneFrame,
  isIdeaScene,
} from './ideaScenes';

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

function makeDirective(
  overrides: Partial<AdaptiveAudioDirective> = {}
): AdaptiveAudioDirective {
  return {
    regime: 'groove',
    dominantStem: 'voice',
    stems: {
      kick: 0.25,
      bass: 0.3,
      perc: 0.22,
      harmony: 0.35,
      voice: 0.45,
      air: 0.2,
      ambient: 0.15,
    },
    bpm: 118,
    tempoConfidence: 0.85,
    beatPhase: 0.25,
    halfBeatPhase: 0.5,
    tempoBeatPulse: 0.2,
    leadPitchNorm: 0.55,
    leadVoicing: 0.7,
    stereoPan: 0,
    stereoSpread: 0.35,
    voiceWalk: 14,
    harmonyWalk: 9,
    percWalk: 11,
    kickWalk: 6,
    bassWalk: 8,
    airWalk: 19,
    tempoClock: 12.5,
    melodicFlow: 7.4,
    pitchHistory: [0.4, 0.44, 0.48, 0.52, 0.55, 0.58, 0.54, 0.5, 0.48, 0.52, 0.55, 0.57],
    autoComposition: 'adaptive_ensemble',
    highMelodicWalk: 15,
    leftChoirWalk: 10,
    rightChoirWalk: 13,
    antiphonySide: 0,
    ranges: {
      subBass: 0.2,
      pitchedBass: 0.3,
      lowHarmony: 0.35,
      highHarmony: 0.4,
      soloVoice: 0.55,
      highMelodic: 0.45,
      woodPerc: 0.25,
      crackPerc: 0.2,
      airShimmer: 0.3,
    },
    ...overrides,
  };
}

const VIEWPORTS: ReadonlyArray<[number, number]> = [
  [1440, 900],
  [390, 844],
  [600, 600],
];

describe('ideaScenes', () => {
  it('registers all 26 reference, ceremonial, spoken-word, and solo compositions and full-frame/dense sets', () => {
    assert.equal(IDEA_SCENES.length, 26);
    assert.equal(IDEA_SCENES[0].id, 'idea_solar_wall');
    assert.ok(IDEA_SCENES.some((s) => s.id === 'idea_twin_gyres'));
    assert.ok(IDEA_SCENES.some((s) => s.id === 'idea_butterfly_portal'));
    assert.ok(IDEA_SCENES.some((s) => s.id === 'idea_shadow_zig_zag'));
    assert.ok(IDEA_SCENES.some((s) => s.id === 'idea_chevron_pyramid'));
    assert.ok(IDEA_SCENES.some((s) => s.id === 'idea_fjord_armada'));
    assert.ok(IDEA_SCENES.some((s) => s.id === 'idea_stag_constellation'));
    assert.ok(IDEA_SCENES.some((s) => s.id === 'idea_labyrinth_sanctuary'));
    assert.ok(IDEA_SCENES.some((s) => s.id === 'idea_spoken_dialogue'));
    assert.ok(IDEA_SCENES.some((s) => s.id === 'idea_chamber_solo'));
    for (const s of IDEA_SCENES) {
      assert.ok(isIdeaScene(s.id), `expected ${s.id} to pass isIdeaScene`);
      assert.ok(IDEA_DENSE_SCENES.has(s.id), `expected ${s.id} in IDEA_DENSE_SCENES`);
      assert.ok(IDEA_FULL_FRAME_SCENES.has(s.id), `expected ${s.id} in IDEA_FULL_FRAME_SCENES`);
      assert.ok(s.label.length > 0);
    }
    assert.equal(isIdeaScene('inspo_sanctuary_mural'), false);
    assert.equal(isIdeaScene('view_globe'), false);
  });

  it('produces finite, screen-filling, unique-key pure glyph placements across desktop, mobile, and square viewports', () => {
    const dir = makeDirective();
    for (const [w, h] of VIEWPORTS) {
      for (const scene of IDEA_SCENES) {
        const placements = buildIdeaSceneFrame(scene.id, w, h, archive, dir, true, 'all');
        assert.ok(
          placements.length >= 12,
          `${scene.id} (${w}x${h}) emitted too few glyphs: ${placements.length}`
        );

        const keys = new Set<number>();
        let minLeft = Infinity;
        let maxRight = -Infinity;
        let minTop = Infinity;
        let maxBot = -Infinity;

        for (const p of placements) {
          assert.ok(!keys.has(p.key), `${scene.id} (${w}x${h}) duplicate placement key ${p.key}`);
          keys.add(p.key);
          assert.ok(
            [p.x, p.y, p.size, p.rot, p.shade].every(Number.isFinite),
            `${scene.id} (${w}x${h}) emitted non-finite numbers`
          );
          assert.ok(p.size >= 1.5, `${scene.id} (${w}x${h}) invalid size=${p.size}`);
          assert.ok(p.glyph.contours.length >= 1, `${scene.id} (${w}x${h}) empty glyph`);
          minLeft = Math.min(minLeft, p.x - p.size * 0.5);
          maxRight = Math.max(maxRight, p.x + p.size * 0.5);
          minTop = Math.min(minTop, p.y - p.size * 0.5);
          maxBot = Math.max(maxBot, p.y + p.size * 0.5);
        }

        const spanX = maxRight - minLeft;
        const spanY = maxBot - minTop;
        const minDim = Math.min(w, h);
        assert.ok(
          spanX >= minDim * 0.72 && spanY >= minDim * 0.72,
          `${scene.id} (${w}x${h}) failed to fill screen: span=${spanX.toFixed(1)}x${spanY.toFixed(1)}`
        );
      }
    }
  });

  it('matches structural geometry of IMG_7310..IMG_7318 reference compositions', () => {
    const dir = makeDirective({ tempoClock: 0, melodicFlow: 0 });

    // 1. Diagonal wave & Checkerboard quilt span >88% of full portrait & desktop screen
    for (const [w, h] of [
      [390, 844],
      [1440, 900],
    ] as const) {
      const wave = buildIdeaSceneFrame('idea_diagonal_wave', w, h, archive, dir, false, 'all');
      assert.ok(wave.length >= 160, `expected dense matrix on ${w}x${h}, got ${wave.length}`);

      const quilt = buildIdeaSceneFrame('idea_checker_quilt', w, h, archive, dir, false, 'all');
      assert.equal(quilt.length % 25, 0, 'checkerboard quilt must be composed of exact 5x5 glyph patches');
      assert.ok(quilt.length >= 150, `expected >= 6 active 5x5 patches on ${w}x${h}, got ${quilt.length}`);
    }

    // 2. IMG_7320 Sun-Burst Rock-Carving Wall anchors an upper-center solar hub + corona + full rock-wall tapestry
    const solarWall = buildIdeaSceneFrame('idea_solar_wall', 390, 844, archive, dir, false, 'all');
    assert.ok(solarWall.length >= 120, `expected rich rock-wall tapestry, got ${solarWall.length}`);
    assert.ok(Math.abs(solarWall[0].x - 195) < 4 && solarWall[0].y < 844 * 0.48);

    // 3. Concentric Sun-Ship Medallion selects genuine horizontal crewed longships in inner triad (never wide leaping stags like idx 2009)
    const medallion = buildIdeaSceneFrame('idea_ship_medallion', 390, 844, archive, dir, false, 'all');
    assert.equal(medallion.length, 3 + 22 + 30);
    assert.ok(medallion.every((p) => p.freeRot === true));
    for (const innerShip of medallion.slice(0, 3)) {
      assert.notEqual(innerShip.glyph.archiveIndex, 2009, 'stag carving 2009 must never enter inner ship triad');
    }

    const triskelion = buildIdeaSceneFrame('idea_hub_triskelion', 390, 844, archive, dir, false, 'all');
    assert.ok(triskelion.length >= 30);
    assert.ok(triskelion.slice(0, 3).every((p) => p.freeRot === true));

    // 3. Shaman Story features a monumental lower-left foreground carving + sky cluster
    const shaman = buildIdeaSceneFrame('idea_shaman_story', 390, 844, archive, dir, false, 'all');
    const hero = shaman[0];
    assert.ok(hero.x < 390 * 0.35 && hero.y > 844 * 0.65);
    assert.ok(hero.size >= 390 * 0.5);

    // 4. Minimalist Three-Register Frieze places 7 + 4 + 5 = 16 upright glyphs across 3 calm horizontal rows
    const frieze = buildIdeaSceneFrame('idea_three_registers', 390, 844, archive, dir, false, 'all');
    assert.equal(frieze.length, 16);
    const distinctRows = new Set(frieze.map((p) => Math.round(p.y)));
    assert.equal(distinctRows.size, 3);

    // 5. Heraldic Totem maintains bilateral mirror balance around center X
    const totem = buildIdeaSceneFrame('idea_heraldic_totem', 390, 844, archive, dir, false, 'all');
    const avgX = totem.reduce((sum, p) => sum + p.x, 0) / totem.length;
    assert.ok(Math.abs(avgX - 195) < 1.5, `expected bilateral center x~195, got ${avgX}`);

    // 6. Ceremonial Fjord Armada, Stag Constellation, and Solar Labyrinth render rich structured ensembles
    const armada = buildIdeaSceneFrame('idea_fjord_armada', 1440, 900, archive, dir, false, 'all');
    assert.ok(armada.length >= 28, `expected armada fleet + sky + shore adorants, got ${armada.length}`);

    const stags = buildIdeaSceneFrame('idea_stag_constellation', 1440, 900, archive, dir, false, 'all');
    assert.ok(stags.length >= 26, `expected stag migration + twin star rosettes, got ${stags.length}`);

    const labyrinth = buildIdeaSceneFrame('idea_labyrinth_sanctuary', 1440, 900, archive, dir, false, 'all');
    assert.ok(labyrinth.length >= 70, `expected concentric labyrinth rings + portals, got ${labyrinth.length}`);
    assert.ok(Math.abs(labyrinth[0].x - 720) < 4 && Math.abs(labyrinth[0].y - 450) < 4);

    // 7. New IMG_7332..IMG_7362 & 9FD58030 gallery archetypes satisfy structural signatures
    const shadowZig = buildIdeaSceneFrame('idea_shadow_zig_zag', 390, 844, archive, dir, false, 'all');
    assert.equal(shadowZig.length, 16);
    for (let d = 0; d < 7; d++) {
      const hollowTwin = shadowZig[d * 2];
      const solidLead = shadowZig[d * 2 + 1];
      assert.equal(hollowTwin.hollow, true, 'shadow twin must render as crisp hollow outline');
      assert.ok(!solidLead.hollow, 'foreground striding dancer must render as solid chalk');
      assert.equal(hollowTwin.glyph.archiveIndex, solidLead.glyph.archiveIndex);
    }

    const oculus = buildIdeaSceneFrame('idea_oculus_ring_dance', 1440, 900, archive, dir, false, 'all');
    for (const p of oculus) {
      const dist = Math.hypot(p.x - 720, p.y - 450);
      assert.ok(dist >= 900 * 0.21, `oculus center must stay open, got carving at r=${dist}`);
    }

    const chevron = buildIdeaSceneFrame('idea_chevron_pyramid', 1440, 900, archive, dir, false, 'all');
    const chevronAvgX = chevron.reduce((sum, p) => sum + p.x, 0) / chevron.length;
    assert.ok(Math.abs(chevronAvgX - 720) < 1e-4, `chevron pyramid must be bilaterally symmetric, got avgX=${chevronAvgX}`);

    const chasm = buildIdeaSceneFrame('idea_void_chasm', 1440, 900, archive, dir, false, 'all');
    const chasmAvgX = chasm.reduce((sum, p) => sum + p.x, 0) / chasm.length;
    const chasmAvgY = chasm.reduce((sum, p) => sum + p.y, 0) / chasm.length;
    assert.ok(Math.abs(chasmAvgX - 720) < 1e-4 && Math.abs(chasmAvgY - 450) < 1e-4);

    const hourglass = buildIdeaSceneFrame('idea_hourglass_monolith', 390, 844, archive, dir, false, 'all');
    assert.ok(Math.abs(hourglass[0].x - 195) < 1 && Math.abs(hourglass[0].y - 422) < 1);
    assert.ok(hourglass[0].size > hourglass[1].size * 6, 'center giant must tower over hourglass specimen cells');

    // 8. Prosodic Storyteller steps 1-to-1 on syllableWalk & activates eastern dialogue listener; Chamber Solo expands with acousticDensity
    const spokenA = buildIdeaSceneFrame(
      'idea_spoken_dialogue',
      1440,
      900,
      archive,
      makeDirective({ syllableWalk: 4, speechConfidence: 0.85, antiphonySide: 0, utteranceIndex: 1 }),
      true,
      'all'
    );
    const spokenA2 = buildIdeaSceneFrame(
      'idea_spoken_dialogue',
      1440,
      900,
      archive,
      makeDirective({ syllableWalk: 4, speechConfidence: 0.85, antiphonySide: 0, utteranceIndex: 1, tempoClock: 99 }),
      true,
      'all'
    );
    const spokenB = buildIdeaSceneFrame(
      'idea_spoken_dialogue',
      1440,
      900,
      archive,
      makeDirective({ syllableWalk: 5, speechConfidence: 0.85, antiphonySide: 1, utteranceIndex: 1 }),
      true,
      'all'
    );
    assert.equal(spokenA[1].hollow, true, 'eastern listener stays hollow outline during mono monologue');
    assert.equal(spokenB[1].hollow, false, 'eastern listener turns solid chalk when right-channel speaker answers');
    assert.deepEqual(
      spokenA.map((p) => p.glyph.archiveIndex),
      spokenA2.map((p) => p.glyph.archiveIndex),
      'spoken dialogue glyphs must hold steady between syllables without time-drift'
    );
    assert.notDeepEqual(
      spokenA.map((p) => p.glyph.archiveIndex),
      spokenB.map((p) => p.glyph.archiveIndex),
      'spoken dialogue verse must advance cleanly when syllableWalk increments'
    );

    const soloIntimate = buildIdeaSceneFrame(
      'idea_chamber_solo',
      1440,
      900,
      archive,
      makeDirective({ acousticDensity: 0.14 }),
      true,
      'all'
    );
    const soloChamber = buildIdeaSceneFrame(
      'idea_chamber_solo',
      1440,
      900,
      archive,
      makeDirective({ acousticDensity: 0.5 }),
      true,
      'all'
    );
    const soloEnsemble = buildIdeaSceneFrame(
      'idea_chamber_solo',
      1440,
      900,
      archive,
      makeDirective({ acousticDensity: 0.82 }),
      true,
      'all'
    );
    assert.equal(soloIntimate.length, 13);
    assert.equal(soloChamber.length, 17);
    assert.equal(soloEnsemble.length, 25);
  });

  it('guarantees zero drift when paused (!playing), zero envelope size pulsing, and strict activeCollection filtering', () => {
    const quiet = makeDirective({
      stems: { kick: 0, bass: 0, perc: 0, harmony: 0, voice: 0, air: 0, ambient: 0 },
      tempoBeatPulse: 0,
      tempoClock: 0,
      melodicFlow: 0,
    });
    const loudSameWalks = makeDirective({
      stems: { kick: 1, bass: 1, perc: 1, harmony: 1, voice: 1, air: 1, ambient: 1 },
      tempoBeatPulse: 1,
      tempoClock: 0,
      melodicFlow: 0,
    });
    const pausedLater = makeDirective({ tempoClock: 94.2, melodicFlow: 51.7 });

    for (const scene of IDEA_SCENES) {
      const fQuiet = buildIdeaSceneFrame(scene.id, 1440, 900, archive, quiet, true, 'all');
      const fLoud = buildIdeaSceneFrame(scene.id, 1440, 900, archive, loudSameWalks, true, 'all');
      assert.equal(fQuiet.length, fLoud.length);
      let shadeDiffs = 0;
      for (let i = 0; i < fQuiet.length; i++) {
        assert.equal(
          fQuiet[i].size,
          fLoud[i].size,
          `${scene.id} size must never pulse with audio amplitude`
        );
        if ((fLoud[i].shade ?? 255) > (fQuiet[i].shade ?? 255)) {
          shadeDiffs++;
        }
      }
      assert.ok(
        shadeDiffs > 0,
        `${scene.id} must articulate chalk luminance (shade) when musical stems fire`
      );

      const fPausedA = buildIdeaSceneFrame(scene.id, 1440, 900, archive, quiet, false, 'all');
      const fPausedB = buildIdeaSceneFrame(scene.id, 1440, 900, archive, pausedLater, false, 'all');
      assert.equal(fPausedA.length, fPausedB.length);
      for (let i = 0; i < fPausedA.length; i++) {
        assert.equal(fPausedA[i].x, fPausedB[i].x, `${scene.id} x drifted while paused`);
        assert.equal(fPausedA[i].y, fPausedB[i].y, `${scene.id} y drifted while paused`);
        assert.equal(fPausedA[i].rot, fPausedB[i].rot, `${scene.id} rot drifted while paused`);
        assert.equal(fPausedA[i].shade, 255, `${scene.id} paused gallery still must hold pure 255 chalk`);
      }
    }

    const collections: V4CollectionId[] = ['ships', 'symbols', 'humans', 'animals'];
    for (const col of collections) {
      const slice = archive.getCollectionSlice(col);
      assert.ok(slice, `missing slice for ${col}`);
      for (const scene of IDEA_SCENES) {
        const placements = buildIdeaSceneFrame(scene.id, 390, 844, archive, quiet, true, col);
        for (const p of placements) {
          const idx = p.glyph.archiveIndex ?? -1;
          assert.ok(
            idx >= slice.start && idx < slice.start + slice.count,
            `${scene.id} emitted glyph ${idx} outside collection ${col}`
          );
        }
      }
    }
  });
});
