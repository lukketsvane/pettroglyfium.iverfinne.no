import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ARCHIVE_COLLECTIONS,
  computeComplexityRankings,
  createPetroglyphArchive,
  EMPTY_BASE_ARCHIVE,
  decodeBase64ToBytes,
  extractGlyphContours,
  NN_WALK_FAMILIES,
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

const v4Payload = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'public/v4-collections.json'), 'utf8')
) as RawV4CollectionsPayload;
const v4Bytes = decodeBase64ToBytes(v4Payload.b64);

test('decodes every glyph of the curated best-only collection from public/v4-collections.json', () => {
  assert.equal(v4Payload.off.length, v4Payload.n + 1);
  assert.equal(v4Bytes.length, v4Payload.off[v4Payload.n]);
  const total = Object.values(v4Payload.collections).reduce((sum, c) => sum + c.count, 0);
  assert.equal(total, v4Payload.n);

  for (let i = 0; i < v4Payload.n; i++) {
    const decoded = extractGlyphContours(v4Bytes, v4Payload.off, i);
    assert.ok(decoded.contours.length >= 1, `glyph ${i} has no contours`);
    for (const c of decoded.contours) {
      assert.ok(c.length >= 6, `glyph ${i} has degenerate contour`);
      for (const coord of c) {
        assert.ok(coord >= 0 && coord <= 102, `glyph ${i} coord out of bounds: ${coord}`);
      }
    }
  }

  const ranks = computeComplexityRankings(v4Bytes, v4Payload.off, v4Payload.n);
  assert.equal(Math.min(...ranks), 0);
  assert.equal(Math.max(...ranks), 1);
});

test('NN-Walk families and negative/overflow sequential indices decode cleanly', () => {
  const archive = createPetroglyphArchive(EMPTY_BASE_ARCHIVE, v4Payload);
  for (const family of NN_WALK_FAMILIES) {
    for (let step = 0; step < 5; step++) {
      assert.ok(archive.getFamilyWalkGlyph(family, step).contours.length >= 1, `${family} step ${step}`);
    }
  }

  const wrappedNeg = extractGlyphContours(v4Bytes, v4Payload.off, -1);
  const lastFrame = extractGlyphContours(v4Bytes, v4Payload.off, v4Payload.n - 1);
  assert.deepEqual(wrappedNeg.contours, lastFrame.contours);

  const wrappedOver = extractGlyphContours(v4Bytes, v4Payload.off, v4Payload.n + 7);
  const seventhFrame = extractGlyphContours(v4Bytes, v4Payload.off, 7);
  assert.deepEqual(wrappedOver.contours, seventhFrame.contours);
});

test('archive holds only the curated collections and keeps lookups inside each slice', () => {
  const archive = createPetroglyphArchive(EMPTY_BASE_ARCHIVE, v4Payload);
  assert.equal(archive.baseCount, 0);
  assert.equal(archive.count, v4Payload.n);
  assert.equal(archive.hasV4Collections, true);
  assert.equal(ARCHIVE_COLLECTIONS.length, 10);

  for (const id of Object.keys(v4Payload.collections) as V4CollectionId[]) {
    const slice = archive.getCollectionSlice(id);
    assert.ok(slice, `Expected slice for ${id}`);
    assert.ok(slice.count >= 80, `${id} should hold a real collection`);
    assert.ok(slice.start >= 0 && slice.start + slice.count <= archive.count);

    for (const probe of [-17, 0, 1, slice.count - 1, slice.count + 23]) {
      const resolved = archive.resolveInCollection(probe, id);
      assert.ok(resolved >= slice.start && resolved < slice.start + slice.count);
      const glyph = archive.getCollectionGlyph(id, probe);
      assert.ok(glyph.contours.length >= 1);
      assert.ok((glyph.archiveIndex ?? -1) >= slice.start && (glyph.archiveIndex ?? -1) < slice.start + slice.count);
    }
  }

  const ccSlice = archive.getCollectionSlice('cross_corpus_matches');
  assert.ok(ccSlice);
  assert.equal(ccSlice.pairs, 74);
  for (let p = 0; p < 74; p++) {
    const [left, right] = archive.getCrossCorpusPair(p);
    assert.equal(left.archiveIndex, ccSlice.start + p * 2);
    assert.equal(right.archiveIndex, ccSlice.start + p * 2 + 1);
  }
});


