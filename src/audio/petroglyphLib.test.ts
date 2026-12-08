import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ARCHIVE_COLLECTIONS,
  computeComplexityRankings,
  createPetroglyphArchive,
  decodeBase64ToBytes,
  extractGlyphContours,
  NN_WALK_FAMILIES,
  NN_WALK_FAMILY_FRACS,
  type RawPetroglyphPayload,
  type RawV4CollectionsPayload,
  type V4CollectionId,
} from './petroglyphLib';

if (typeof (globalThis as unknown as { Path2D?: unknown }).Path2D === 'undefined') {
  class MockPath2D {
    moveTo() {}
    quadraticCurveTo() {}
    closePath() {}
  }
  (globalThis as unknown as { Path2D: unknown }).Path2D = MockPath2D;
}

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

test('loads all 7 v4 collections (2,630 carvings) merged cleanly with base archive (12,628 total)', () => {
  const basePayload = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'public/lib.json'), 'utf8')
  ) as RawPetroglyphPayload;
  const v4Payload = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'public/v4-collections.json'), 'utf8')
  ) as RawV4CollectionsPayload;

  assert.equal(v4Payload.n, 2630);
  assert.equal(v4Payload.off.length, 2631);

  const expectedCounts: Record<V4CollectionId, number> = {
    new_global: 420,
    entire_corpus_highlight: 450,
    animals: 420,
    ships: 420,
    humans: 420,
    symbols: 420,
    cross_corpus_matches: 80,
  };

  for (const [id, count] of Object.entries(expectedCounts) as Array<[V4CollectionId, number]>) {
    const meta = v4Payload.collections[id];
    assert.ok(meta, `Missing v4 collection ${id}`);
    assert.equal(meta.count, count, `Collection ${id} count mismatch`);
  }
  assert.equal(v4Payload.collections.cross_corpus_matches.pairs, 40);

  // Verify every single v4 carving decodes into valid [0..102] contours
  const v4Bytes = decodeBase64ToBytes(v4Payload.b64);
  for (let i = 0; i < v4Payload.n; i++) {
    const decoded = extractGlyphContours(v4Bytes, v4Payload.off, i);
    assert.ok(decoded.contours.length >= 1, `v4 glyph ${i} has no contours`);
    for (const c of decoded.contours) {
      assert.ok(c.length >= 6, `v4 glyph ${i} has degenerate contour`);
      for (const coord of c) {
        assert.ok(coord >= 0 && coord <= 102, `v4 glyph ${i} coord out of bounds: ${coord}`);
      }
    }
  }

  // Verify createPetroglyphArchive combines base + v4 and keeps collection lookups strictly in slice bounds
  const archive = createPetroglyphArchive(basePayload, v4Payload);
  assert.equal(archive.baseCount, 9998);
  assert.equal(archive.count, 12628);
  assert.equal(archive.hasV4Collections, true);
  assert.equal(ARCHIVE_COLLECTIONS.length, 8);

  for (const id of Object.keys(expectedCounts) as V4CollectionId[]) {
    const slice = archive.getCollectionSlice(id);
    assert.ok(slice, `Expected slice for ${id}`);
    assert.equal(slice.count, expectedCounts[id]);
    assert.ok(slice.start >= 9998 && slice.start + slice.count <= 12628);

    for (const probe of [-17, 0, 1, slice.count - 1, slice.count + 23]) {
      const resolved = archive.resolveInCollection(probe, id);
      assert.ok(
        resolved >= slice.start && resolved < slice.start + slice.count,
        `resolveInCollection(${probe}, ${id})=${resolved} outside [${slice.start}, ${slice.start + slice.count})`
      );
      const glyph = archive.getCollectionGlyph(id, probe);
      assert.ok(glyph.contours.length >= 1);
      assert.ok(
        (glyph.archiveIndex ?? -1) >= slice.start &&
          (glyph.archiveIndex ?? -1) < slice.start + slice.count
      );
    }
  }

  for (const family of NN_WALK_FAMILIES) {
    const g = archive.getFamilyWalkGlyph(family, 5);
    assert.ok(g.contours.length >= 1);
    assert.ok((g.archiveIndex ?? -1) >= 9998, `${family} should resolve inside v4 slice`);
  }

  // Verify all 40 cross-corpus matched pairs stay inside cross_corpus_matches slice
  const ccSlice = archive.getCollectionSlice('cross_corpus_matches');
  assert.ok(ccSlice);
  for (let p = 0; p < 40; p++) {
    const [left, right] = archive.getCrossCorpusPair(p);
    assert.equal(left.archiveIndex, ccSlice.start + p * 2);
    assert.equal(right.archiveIndex, ccSlice.start + p * 2 + 1);
    assert.ok(left.contours.length >= 1 && right.contours.length >= 1);
  }
});


