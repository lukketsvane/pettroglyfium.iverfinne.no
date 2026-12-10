import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BuiltGlyph } from '../audio/petroglyphLib';
import {
  MORPH_RING_SAMPLES,
  buildMorphedContours,
  findOptimalCyclicShift,
  getGlyphMorphModel,
  resampleClosedContour,
} from './contourMorph';

function makeGlyph(contours: number[][], archiveIndex: number): BuiltGlyph {
  return {
    archiveIndex,
    path: {} as Path2D,
    contours,
    segments: [],
  };
}

function makeRegularPolygon(sides: number, cx: number, cy: number, radius: number, phase = 0): number[] {
  const pts: number[] = [];
  for (let i = 0; i < sides; i++) {
    const a = phase + (i / sides) * Math.PI * 2;
    pts.push(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
  }
  return pts;
}

test('resampleClosedContour produces exact MORPH_RING_SAMPLES uniform-arc-length coordinates', () => {
  const square = [20, 20, 80, 20, 80, 80, 20, 80];
  const ring = resampleClosedContour(square, MORPH_RING_SAMPLES, 50, 50, 60);
  assert.ok(ring !== null);
  assert.equal(ring.pts.length, MORPH_RING_SAMPLES * 2);
  for (let i = 0; i < ring.pts.length; i++) {
    assert.ok(Number.isFinite(ring.pts[i]));
    assert.ok(Math.abs(ring.pts[i]) <= 0.501);
  }
  assert.ok(ring.area > 0.9 && ring.area < 1.05);
});

test('findOptimalCyclicShift aligns rotated closed contours with near-zero vertex twist', () => {
  const polyA = makeRegularPolygon(16, 50, 50, 35, 0);
  const ringA = resampleClosedContour(polyA, MORPH_RING_SAMPLES, 50, 50, 70)!;

  // Cyclically shift ringA by 19 vertices to construct ringB
  const knownShift = 19;
  const ptsB = new Float32Array(ringA.pts.length);
  for (let i = 0; i < MORPH_RING_SAMPLES; i++) {
    const src = (i + knownShift) % MORPH_RING_SAMPLES;
    ptsB[i * 2] = ringA.pts[src * 2];
    ptsB[i * 2 + 1] = ringA.pts[src * 2 + 1];
  }

  const foundShift = findOptimalCyclicShift(ringA.pts, ptsB);
  const expectedReverse = (MORPH_RING_SAMPLES - knownShift) % MORPH_RING_SAMPLES;
  assert.equal(foundShift, expectedReverse);
});

test('buildMorphedContours smoothly interpolates shapes and handles mismatched contour counts', () => {
  const glyphA = makeGlyph([makeRegularPolygon(4, 50, 50, 34, 0)], 101);
  const glyphB = makeGlyph(
    [
      makeRegularPolygon(12, 50, 50, 36, 0.2),
      makeRegularPolygon(6, 62, 42, 11, 0.4),
    ],
    202
  );

  const modelA = getGlyphMorphModel(glyphA);
  const modelB = getGlyphMorphModel(glyphB);
  assert.equal(modelA.rings.length, 1);
  assert.equal(modelB.rings.length, 2);

  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const rings = buildMorphedContours(glyphA, glyphB, t);
    assert.equal(rings.length, 2);
    for (const r of rings) {
      assert.equal(r.length, MORPH_RING_SAMPLES * 2);
      for (let i = 0; i < r.length; i++) {
        assert.ok(Number.isFinite(r[i]), `Non-finite coord at t=${t}`);
      }
    }
  }

  // At t=0 primary contour matches glyphA; at t=1 secondary contour unfolds to non-zero span
  const startRings = buildMorphedContours(glyphA, glyphB, 0);
  const endRings = buildMorphedContours(glyphA, glyphB, 1);
  assert.ok(Math.abs(startRings[0][0] - modelA.rings[0].pts[0]) < 1e-5);

  let endSpan = 0;
  for (let i = 0; i < MORPH_RING_SAMPLES; i++) {
    const dx = endRings[1][i * 2] - endRings[1][0];
    const dy = endRings[1][i * 2 + 1] - endRings[1][1];
    endSpan = Math.max(endSpan, Math.hypot(dx, dy));
  }
  assert.ok(endSpan > 0.15, `Expected unfolded secondary ring span > 0.15, got ${endSpan}`);
});
