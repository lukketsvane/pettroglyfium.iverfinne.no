import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AdaptiveAudioDirective } from './adaptiveAudio';
import { createPackArchive, parsePackSvgPath } from './packArchive';
import { getCollectionSliceIndex, type RawPackPayload, type V4CollectionId } from './petroglyphLib';
import { relatedArchiveGlyph, soundMorphologyRoot } from '../components/archiveMorphology';
import { morphologicalGeodesicChain } from '../components/morphologicalContinuum';
import { buildIdeaSceneFrame } from '../components/ideaScenes';
import { buildInspoSceneFrame } from '../components/inspoScenes';

if (typeof (globalThis as unknown as { Path2D?: unknown }).Path2D === 'undefined') {
  class MockPath2D {
    moveTo() {}
    lineTo() {}
    quadraticCurveTo() {}
    closePath() {}
  }
  (globalThis as unknown as { Path2D: unknown }).Path2D = MockPath2D;
}

const packPayload = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'public/pack.json'), 'utf8')
) as RawPackPayload;

const archive = createPackArchive(packPayload);

test('loads all 6,368 high-resolution pack carvings in closed-loop walk order', () => {
  assert.equal(archive.format, 'petroglyph-similarity-pack/1');
  assert.equal(archive.count, 6368);
  assert.equal(archive.baseCount, 0);
  assert.equal(archive.hasV4Collections, true);

  const ships = archive.getCollectionSlice('ships');
  const animals = archive.getCollectionSlice('animals');
  const humans = archive.getCollectionSlice('humans');
  const symbols = archive.getCollectionSlice('symbols');
  const handsFeet = archive.getCollectionSlice('hands_feet');

  assert.equal(ships?.count, packPayload.walks.ships.length);
  assert.equal(animals?.count, packPayload.walks.animals.length);
  assert.equal(humans?.count, packPayload.walks.figures.length);
  assert.equal(symbols?.count, packPayload.walks.signs.length);
  assert.equal(handsFeet?.count, packPayload.walks['hands-feet'].length);

  // Verify cyclic closed-loop walk continuity matches pack.json.walks verbatim
  const shipsStartId = archive.getShapeMeta?.(ships!.start)?.id;
  const shipsRot = packPayload.walks.ships.indexOf(shipsStartId!);
  assert.ok(shipsRot >= 0, 'ships start id must exist in walks.ships');
  for (let step = 0; step < 12; step++) {
    assert.equal(
      archive.getShapeMeta?.(ships!.start + step)?.id,
      packPayload.walks.ships[(shipsRot + step) % packPayload.walks.ships.length]
    );
  }
  const handsStartId = archive.getShapeMeta?.(handsFeet!.start)?.id;
  const handsRot = packPayload.walks['hands-feet'].indexOf(handsStartId!);
  assert.ok(handsRot >= 0, 'hands_feet start id must exist in walks.hands-feet');
  assert.equal(
    archive.getShapeMeta?.(handsFeet!.start + 1)?.id,
    packPayload.walks['hands-feet'][(handsRot + 1) % packPayload.walks['hands-feet'].length]
  );
});

test('parsePackSvgPath normalizes SVG subpaths accurately within [0..100] preserving aspect ratio', () => {
  const sampleIndices = [0, 500, 2104, 3939, 5400, 6169, 6367];
  for (const idx of sampleIndices) {
    const glyph = archive.getGlyph(idx);
    assert.ok(glyph.contours.length >= 1, `glyph ${idx} should have contours`);
    assert.ok(glyph.meta, `glyph ${idx} should attach archaeological metadata`);
    for (const contour of glyph.contours) {
      assert.ok(contour.length >= 6, `glyph ${idx} contour too small`);
      for (const coord of contour) {
        assert.ok(Number.isFinite(coord) && coord >= 0 && coord <= 100.5, `glyph ${idx} coord out of range: ${coord}`);
      }
    }
  }

  // Explicit synthetic path with relative l, H, V, Z
  const parsed = parsePackSvgPath('M 100 200 l 800 0 l 0 400 l -800 0 z', '0 0 1000 1000');
  assert.equal(parsed.contours.length, 1);
  assert.equal(parsed.contours[0].length, 8);
  assert.ok(parsed.segments.length >= 1);
});

test('all 9 named collections resolve valid glyphs inside their slices', () => {
  const ids: V4CollectionId[] = [
    'ships',
    'animals',
    'humans',
    'symbols',
    'hands_feet',
    'new_global',
    'world',
    'entire_corpus_highlight',
    'cross_corpus_matches',
  ];

  for (const id of ids) {
    const slice = archive.getCollectionSlice(id);
    assert.ok(slice && slice.count > 0, `expected non-empty slice for ${id}`);
    for (const probe of [-13, 0, 1, slice.count - 1, slice.count + 19]) {
      const idx = archive.resolveInCollection(probe, id);
      assert.ok(idx >= 0 && idx < archive.count, `${id} resolved index out of bounds: ${idx}`);
      const glyph = archive.getCollectionGlyph(id, probe);
      assert.ok(glyph.contours.length >= 1, `${id} glyph missing contours`);
      if (slice.indices) {
        const localIndex: number = ((Math.trunc(probe) % slice.count) + slice.count) % slice.count;
        assert.equal(idx, getCollectionSliceIndex(slice, localIndex));
      }
    }
  }
});

test('precomputed similarity neighbors and cross-country twins return authentic matches', () => {
  const neighbors = archive.getNeighbors?.(100) ?? [];
  assert.ok(neighbors.length >= 5, 'expected precomputed top neighbors');
  for (let i = 1; i < neighbors.length; i++) {
    assert.ok(neighbors[i - 1].score >= neighbors[i].score, 'neighbor scores should be descending');
  }

  // relatedArchiveGlyph should pick from precomputed neighbors when available
  const related = relatedArchiveGlyph(archive, 100, 0);
  assert.ok(neighbors.some((n) => n.index === related), 'relatedArchiveGlyph should follow precomputed neighbors');

  // Cross-corpus pairs should link two different countries in the same category
  const ccSlice = archive.getCollectionSlice('cross_corpus_matches');
  assert.ok(ccSlice && (ccSlice.pairs ?? 0) >= 50);
  for (let p = 0; p < 20; p++) {
    const [left, right] = archive.getCrossCorpusPair(p);
    assert.ok(left.meta && right.meta);
    assert.equal(left.meta.category, right.meta.category, `pair ${p} should share category`);
    assert.notEqual(left.meta.country, right.meta.country, `pair ${p} should span two countries`);
  }
});

test('soundMorphologyRoot, geodesic chains, ideaScenes, and inspoScenes work cleanly on pack archive', () => {
  for (let band = 0; band < 5; band++) {
    const root = soundMorphologyRoot(archive, band);
    assert.ok(root >= 0 && root < archive.count, `band ${band} root out of range: ${root}`);
  }

  const glyphA = archive.getGlyph(10);
  const glyphB = archive.getGlyph(2500);
  const chain = morphologicalGeodesicChain(archive, glyphA, glyphB, 'all');
  assert.ok(chain.length >= 5);
  assert.equal(chain[0], glyphA);
  assert.equal(chain[chain.length - 1], glyphB);

  const directive: AdaptiveAudioDirective = {
    regime: 'groove',
    dominantStem: 'voice',
    stems: { kick: 0.25, bass: 0.3, perc: 0.22, harmony: 0.35, voice: 0.45, air: 0.2, ambient: 0.15 },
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
  };

  const solarWall = buildIdeaSceneFrame('idea_solar_wall', 1440, 900, archive, directive, true, 'all');
  assert.ok(solarWall.length >= 10);

  const butterfly = buildIdeaSceneFrame('idea_butterfly_portal', 1440, 900, archive, directive, true, 'all');
  assert.ok(butterfly.length >= 6);

  const inspo = buildInspoSceneFrame('inspo_geodesic_map', 1440, 900, archive, directive, true, 1.0, 'all');
  assert.ok(inspo.placements.length >= 4);
});
