import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import type { AdaptiveAudioDirective } from '../audio/adaptiveAudio';
import {
  createPetroglyphArchive,
  type RawPetroglyphPayload,
  type RawV4CollectionsPayload,
  type V4CollectionId,
} from '../audio/petroglyphLib';
import {
  INSPO_SCENES,
  buildInspoSceneFrame,
  isInspoScene,
} from './inspoScenes';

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
];

describe('inspoScenes', () => {
  it('registers all 7 inspiration scenes and validates type guard', () => {
    assert.equal(INSPO_SCENES.length, 7);
    for (const s of INSPO_SCENES) {
      assert.ok(isInspoScene(s.id), `expected ${s.id} to pass isInspoScene`);
      assert.ok(s.label.length > 0);
    }
    assert.equal(isInspoScene('adaptive_ensemble'), false);
    assert.equal(isInspoScene('nn_monolith'), false);
    assert.equal(isInspoScene('unknown_scene'), false);
  });

  it('produces finite, bounded, unique-key geometry across all 7 scenes at 1440x900 and 390x844', () => {
    const dir = makeDirective();
    for (const [w, h] of VIEWPORTS) {
      for (const scene of INSPO_SCENES) {
        const frame = buildInspoSceneFrame(scene.id, w, h, archive, dir, true, 1.0, 'all');
        assert.ok(frame.placements.length >= 25, `${scene.id} (${w}x${h}) emitted too few glyphs: ${frame.placements.length}`);

        const keys = new Set<number>();
        for (const p of frame.placements) {
          assert.ok(!keys.has(p.key), `${scene.id} (${w}x${h}) duplicate placement key ${p.key}`);
          keys.add(p.key);
          assert.ok(
            [p.x, p.y, p.size, p.rot, p.shade].every(Number.isFinite),
            `${scene.id} (${w}x${h}) emitted non-finite numbers`
          );
          assert.ok(p.x >= 0 && p.x <= w, `${scene.id} (${w}x${h}) x=${p.x} out of bounds`);
          assert.ok(p.y >= 0 && p.y <= h, `${scene.id} (${w}x${h}) y=${p.y} out of bounds`);
          assert.ok(p.size > 2, `${scene.id} (${w}x${h}) tiny size=${p.size}`);
          assert.ok(p.glyph.contours.length >= 1, `${scene.id} (${w}x${h}) empty glyph`);
        }

        for (const e of frame.edges) {
          assert.ok(keys.has(e.fromKey), `${scene.id} (${w}x${h}) edge missing fromKey ${e.fromKey}`);
          assert.ok(keys.has(e.toKey), `${scene.id} (${w}x${h}) edge missing toKey ${e.toKey}`);
          assert.ok(Number.isFinite(e.alpha) && e.alpha >= 0 && e.alpha <= 1);
          assert.ok(Number.isFinite(e.width) && e.width > 0);
        }

        for (const b of frame.badges) {
          assert.ok(keys.has(b.key), `${scene.id} (${w}x${h}) badge missing key ${b.key}`);
          assert.ok(b.text.length > 0);
        }
      }
    }
  });

  it('enforces strict dark halo clearance and zero overlap in inspo_sanctuary_mural', () => {
    const dir = makeDirective();
    for (const [w, h] of VIEWPORTS) {
      const minDim = Math.min(w, h);
      const isPortrait = h > w * 1.05;
      const hx = w * 0.5;
      const hy = h * (isPortrait ? 0.29 : 0.40);
      const clearRadius = 0.22 * minDim;

      const frame = buildInspoSceneFrame('inspo_sanctuary_mural', w, h, archive, dir, true);
      assert.ok(frame.placements.length >= 65, `expected rich rock wall on ${w}x${h}, got ${frame.placements.length}`);

      const hero = frame.placements[0];
      assert.ok(Math.hypot(hero.x - hx, hero.y - hy) < 1, 'first glyph must be focal hero');
      assert.ok(
        hero.glyph.contours.length >= 2 || hero.glyph.contours[0].length >= 40,
        'hero carving must be intricate (not a plain featureless slab)'
      );

      for (let i = 1; i < frame.placements.length; i++) {
        const p = frame.placements[i];
        const dHero = Math.hypot(p.x - hx, p.y - hy);
        assert.ok(
          dHero >= clearRadius,
          `glyph ${i} intruded dark halo on ${w}x${h}: dist=${dHero.toFixed(1)} < ${clearRadius.toFixed(1)}`
        );
      }

      for (let i = 0; i < frame.placements.length; i++) {
        for (let j = i + 1; j < frame.placements.length; j++) {
          const a = frame.placements[i];
          const b = frame.placements[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          const minSep = (a.size + b.size) * 0.44;
          assert.ok(
            d >= minSep,
            `overlap on ${w}x${h} between ${i} and ${j}: d=${d.toFixed(1)} < ${minSep.toFixed(1)}`
          );
        }
      }
    }
  });

  it('emits hollow contour flags on inspo_hollow_rosette with unified nested-chamber smoothness, full containment, and zero overlap', () => {
    const dir = makeDirective();
    for (const [w, h] of VIEWPORTS) {
      const frame = buildInspoSceneFrame('inspo_hollow_rosette', w, h, archive, dir, true);
      assert.equal(frame.placements.length, 40);
      const shades = new Set<number>();
      const unifiedGlyph = frame.placements[0].glyph;
      assert.ok(
        unifiedGlyph.contours.length >= 2 && unifiedGlyph.contours.length <= 4,
        `expected 2..4 nested contours on rosette glyph, got ${unifiedGlyph.contours.length}`
      );
      // Verify disjointCount === 0 (every secondary contour nests inside main contour bbox)
      const bboxes = unifiedGlyph.contours.map((c) => {
        let minX = 100, maxX = 0, minY = 100, maxY = 0;
        for (let k = 0; k < c.length; k += 2) {
          if (c[k] < minX) minX = c[k];
          if (c[k] > maxX) maxX = c[k];
          if (c[k + 1] < minY) minY = c[k + 1];
          if (c[k + 1] > maxY) maxY = c[k + 1];
        }
        return { minX, maxX, minY, maxY, area: (maxX - minX) * (maxY - minY) };
      });
      bboxes.sort((a, b) => b.area - a.area);
      const main = bboxes[0];
      for (let k = 1; k < bboxes.length; k++) {
        const sub = bboxes[k];
        assert.ok(
          sub.minX >= main.minX - 2 &&
            sub.maxX <= main.maxX + 2 &&
            sub.minY >= main.minY - 2 &&
            sub.maxY <= main.maxY + 2,
          'hollow rosette motif must have disjointCount === 0'
        );
      }

      for (const p of frame.placements) {
        assert.equal(p.hollow, true);
        assert.ok((p.hollowWeight ?? 0) > 0);
        assert.equal(p.glyph, unifiedGlyph, 'all 3 rings must echo the unified nested-chamber motif');
        assert.ok(p.x - p.size * 0.5 >= 0 && p.x + p.size * 0.5 <= w, `rosette glyph x clipped on ${w}x${h}`);
        assert.ok(p.y - p.size * 0.5 >= 0 && p.y + p.size * 0.5 <= h, `rosette glyph y clipped on ${w}x${h}`);
        shades.add(p.shade);
      }
      assert.deepEqual([...shades].sort((a, b) => a - b), [44, 118, 255]);
    }
  });

  it('keeps inspo_solar_river longship clear of solar wheels on desktop and mobile', () => {
    const dir = makeDirective();
    for (const [w, h] of VIEWPORTS) {
      const frame = buildInspoSceneFrame('inspo_solar_river', w, h, archive, dir, true);
      assert.ok(frame.placements.length >= 40);
      for (let i = 0; i < frame.placements.length; i++) {
        for (let j = i + 1; j < frame.placements.length; j++) {
          const a = frame.placements[i];
          const b = frame.placements[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          const minSep = (a.size + b.size) * 0.44;
          assert.ok(
            d >= minSep,
            `solar_river overlap on ${w}x${h} between ${i} and ${j}: d=${d.toFixed(1)} < ${minSep.toFixed(1)}`
          );
        }
      }
    }
  });

  it('emits diagonal pyramid edges and zero switchback overlap on inspo_lineage_spire, 3-stratum badges on inspo_phylogeny_cloud, and 2-digit MST labels with >= 0.52 clearance on inspo_geodesic_map', () => {
    const dir = makeDirective();
    for (const [w, h] of VIEWPORTS) {
      // Lineage Spire
      const spire = buildInspoSceneFrame('inspo_lineage_spire', w, h, archive, dir, true);
      assert.ok(spire.edges.length >= 30, `expected >= 30 spire edges, got ${spire.edges.length}`);
      assert.ok(spire.edges.every((e) => e.rgb === '255,255,255'));
      const spireByKey = new Map(spire.placements.map((p) => [p.key, p]));
      for (const e of spire.edges) {
        const a = spireByKey.get(e.fromKey)!;
        const b = spireByKey.get(e.toKey)!;
        const isVertical = Math.abs(a.x - b.x) < 1;
        const isDiagonal = Math.abs(a.y - b.y) >= h * 0.008;
        assert.ok(
          isVertical || isDiagonal,
          `lineage_spire edge (${e.fromKey}->${e.toKey}) must be vertical or diagonal, not flat horizontal`
        );
      }
      // Switchback trail starts at placement index 10 (after 10 lower pyramid nodes)
      const switchbacks = spire.placements.slice(10);
      assert.ok(switchbacks.length >= 22 && switchbacks.length <= 26, `expected 22..26 switchbacks, got ${switchbacks.length}`);
      for (let i = 0; i < switchbacks.length; i++) {
        for (let j = i + 1; j < switchbacks.length; j++) {
          const a = switchbacks[i];
          const b = switchbacks[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          const minSep = (a.size + b.size) * 0.44;
          assert.ok(
            d >= minSep,
            `lineage_spire switchback overlap on ${w}x${h} between ${i} and ${j}: d=${d.toFixed(1)} < ${minSep.toFixed(1)}`
          );
        }
      }

      // Phylogeny Cloud
      const cloud = buildInspoSceneFrame('inspo_phylogeny_cloud', w, h, archive, dir, true);
      assert.ok(
        cloud.placements.length >= 135 && cloud.placements.length <= 160,
        `expected 135..160 phylogeny nodes, got ${cloud.placements.length}`
      );
      const rgbSet = new Set(cloud.edges.map((e) => e.rgb));
      assert.ok(rgbSet.has('226,118,178'), 'missing solar crown rose edges');
      assert.ok(rgbSet.has('116,206,156'), 'missing figurative core green edges');
      assert.ok(rgbSet.has('108,176,238'), 'missing ship delta blue edges');
      assert.ok(cloud.badges.length >= 6, 'expected hub child count badges');
      for (const b of cloud.badges) {
        const outgoing = cloud.edges.filter((e) => e.fromKey === b.key).length;
        assert.equal(Number(b.text), outgoing, `badge ${b.text} must match true child count ${outgoing}`);
      }

      // Geodesic Map
      const geo = buildInspoSceneFrame('inspo_geodesic_map', w, h, archive, dir, true);
      assert.ok(
        geo.placements.length >= 38 && geo.placements.length <= 44,
        `expected 38..44 geodesic nodes, got ${geo.placements.length}`
      );
      for (let i = 0; i < geo.placements.length; i++) {
        for (let j = i + 1; j < geo.placements.length; j++) {
          const a = geo.placements[i];
          const b = geo.placements[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          const minSep = (a.size + b.size) * 0.52;
          assert.ok(
            d >= minSep,
            `geodesic_map overlap on ${w}x${h} between ${i} and ${j}: d=${d.toFixed(1)} < ${minSep.toFixed(1)}`
          );
        }
      }
      const mstEdges = geo.edges.filter((e) => !e.dashed);
      const crimsonEdges = geo.edges.filter((e) => e.dashed);
      assert.equal(mstEdges.length, geo.placements.length - 1, 'MST must have N-1 edges');
      assert.ok(crimsonEdges.length >= 8, 'expected dashed crimson secondary triangles');
      for (const e of mstEdges) {
        assert.equal(e.rgb, '224,228,234');
        assert.ok(e.label !== undefined && /^\d{2}$/.test(e.label), `expected 2-digit distance label, got ${e.label}`);
        const val = Number(e.label);
        assert.ok(val >= 12 && val <= 94, `expected label in 12..94, got ${val}`);
      }
      for (const e of crimsonEdges) {
        assert.equal(e.rgb, '172,78,74');
        assert.equal(e.dashed, true);
      }
    }
  });

  it('guarantees zero drift when paused (!playing) and zero audio-envelope size pulsing across all 7 scenes', () => {
    const quiet = makeDirective({
      stems: { kick: 0, bass: 0, perc: 0, harmony: 0, voice: 0, air: 0, ambient: 0 },
      tempoBeatPulse: 0,
      leadVoicing: 0,
      tempoClock: 0,
      ranges: {
        subBass: 0,
        pitchedBass: 0,
        lowHarmony: 0,
        highHarmony: 0,
        soloVoice: 0,
        highMelodic: 0,
        woodPerc: 0,
        crackPerc: 0,
        airShimmer: 0,
      },
    });
    const loudSameWalks = makeDirective({
      stems: { kick: 1, bass: 1, perc: 1, harmony: 1, voice: 1, air: 1, ambient: 1 },
      tempoBeatPulse: 1,
      leadVoicing: 1,
      tempoClock: 0,
      ranges: {
        subBass: 1,
        pitchedBass: 1,
        lowHarmony: 1,
        highHarmony: 1,
        soloVoice: 1,
        highMelodic: 1,
        woodPerc: 1,
        crackPerc: 1,
        airShimmer: 1,
      },
    });
    const pausedClockMoved = makeDirective({ tempoClock: 88.4 });

    for (const scene of INSPO_SCENES) {
      const fQuiet = buildInspoSceneFrame(scene.id, 1440, 900, archive, quiet, true);
      const fLoud = buildInspoSceneFrame(scene.id, 1440, 900, archive, loudSameWalks, true);
      assert.equal(fQuiet.placements.length, fLoud.placements.length);
      for (let i = 0; i < fQuiet.placements.length; i++) {
        assert.equal(
          fQuiet.placements[i].size,
          fLoud.placements[i].size,
          `${scene.id} size must NEVER pulse with audio envelopes`
        );
      }

      const fPausedA = buildInspoSceneFrame(scene.id, 1440, 900, archive, quiet, false);
      const fPausedB = buildInspoSceneFrame(scene.id, 1440, 900, archive, pausedClockMoved, false);
      assert.equal(fPausedA.placements.length, fPausedB.placements.length);
      for (let i = 0; i < fPausedA.placements.length; i++) {
        assert.equal(fPausedA.placements[i].x, fPausedB.placements[i].x, `${scene.id} x drifted while paused`);
        assert.equal(fPausedA.placements[i].y, fPausedB.placements[i].y, `${scene.id} y drifted while paused`);
        assert.equal(fPausedA.placements[i].rot, fPausedB.placements[i].rot, `${scene.id} rot drifted while paused`);
      }
    }

    // Playing vortex advances strictly with tempoClock * 0.06
    const vPlayA = buildInspoSceneFrame('inspo_vortex_plume', 1440, 900, archive, makeDirective({ tempoClock: 0 }), true);
    const vPlayB = buildInspoSceneFrame('inspo_vortex_plume', 1440, 900, archive, makeDirective({ tempoClock: 10 }), true);
    assert.ok(Math.abs((vPlayB.placements[0].rot - vPlayA.placements[0].rot) - 0.6) < 1e-6);
  });

  it('honors activeCollection filtering across all 7 scenes', () => {
    const dir = makeDirective();
    const collections: V4CollectionId[] = ['ships', 'symbols', 'humans'];
    for (const col of collections) {
      const slice = archive.getCollectionSlice(col);
      assert.ok(slice, `missing slice for ${col}`);
      for (const scene of INSPO_SCENES) {
        const frame = buildInspoSceneFrame(scene.id, 1440, 900, archive, dir, true, 1.0, col);
        for (const p of frame.placements) {
          const idx = p.glyph.archiveIndex ?? -1;
          assert.ok(
            idx >= slice.start && idx < slice.start + slice.count,
            `${scene.id} emitted glyph ${idx} outside collection ${col} [${slice.start}, ${slice.start + slice.count})`
          );
        }
      }
    }
  });
});
