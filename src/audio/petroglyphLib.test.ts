import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeComplexityRankings,
  decodeBase64ToBytes,
  extractGlyphContours,
  NN_WALK_FAMILIES,
  NN_WALK_FAMILY_FRACS,
  type RawPetroglyphPayload,
} from './petroglyphLib';

test('loads and decodes real 9,998-carving petroglyph archive from public/lib.json', () => {
  const rawJson = fs.readFileSync(path.resolve(process.cwd(), 'public/lib.json'), 'utf8');
  const payload = JSON.parse(rawJson) as RawPetroglyphPayload;

  assert.equal(payload.n, 9998);
  assert.equal(payload.off.length, 9999);

  const bytes = decodeBase64ToBytes(payload.b64);
  assert.ok(bytes.length >= payload.off[payload.n]);

  // Verify sample carvings across archive decode into valid [0..100] coordinates
  for (const idx of [0, 420, 2400, 6100, 9500]) {
    const decoded = extractGlyphContours(bytes, payload.off, idx);
    assert.ok(decoded.contours.length >= 1, `Carving ${idx} should have at least 1 contour`);
    assert.ok(decoded.segments.length >= 1, `Carving ${idx} should produce flickering segments`);
    for (const contour of decoded.contours) {
      for (const coord of contour) {
        assert.ok(coord >= 0 && coord <= 102, `Coord out of normalized bounds: ${coord}`);
      }
    }
  }

  // Verify morphological complexity percentiles span [0, 1]
  const subsetCount = 500;
  const ranks = computeComplexityRankings(bytes, payload.off, subsetCount);
  assert.equal(ranks.length, subsetCount);
  let minR = 1;
  let maxR = 0;
  for (let i = 0; i < ranks.length; i++) {
    minR = Math.min(minR, ranks[i]);
    maxR = Math.max(maxR, ranks[i]);
  }
  assert.equal(minR, 0);
  assert.equal(maxR, 1);
});

test('NN-Walk family neighborhoods and negative/overflow sequential indices decode cleanly', () => {
  const rawJson = fs.readFileSync(path.resolve(process.cwd(), 'public/lib.json'), 'utf8');
  const payload = JSON.parse(rawJson) as RawPetroglyphPayload;
  const bytes = decodeBase64ToBytes(payload.b64);

  for (const family of NN_WALK_FAMILIES) {
    const start = Math.floor(NN_WALK_FAMILY_FRACS[family] * payload.n);
    assert.ok(start >= 0 && start < payload.n);
    for (let step = 0; step < 5; step++) {
      const decoded = extractGlyphContours(bytes, payload.off, start + step);
      assert.ok(decoded.contours.length >= 1, `${family} step ${step} should decode valid contours`);
    }
  }

  // Negative & overflow wrapping
  const wrappedNeg = extractGlyphContours(bytes, payload.off, -1);
  const lastFrame = extractGlyphContours(bytes, payload.off, payload.n - 1);
  assert.deepEqual(wrappedNeg.contours, lastFrame.contours);

  const wrappedOver = extractGlyphContours(bytes, payload.off, payload.n + 7);
  const seventhFrame = extractGlyphContours(bytes, payload.off, 7);
  assert.deepEqual(wrappedOver.contours, seventhFrame.contours);
});

