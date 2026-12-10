import test from 'node:test';
import assert from 'node:assert/strict';
import type { BuiltGlyph } from '../audio/petroglyphLib';
import type { ArchivePlacement } from './archiveViewMorph';
import {
  containPlacementsInViewport,
  polishStagePlacements,
  relaxStageOverlaps,
} from './stageLayoutPolish';

const stubGlyph = { archiveIndex: 0, contours: [], segments: [] } as unknown as BuiltGlyph;

function mk(key: number, x: number, y: number, size: number, shade = 255): ArchivePlacement {
  return { key, glyph: stubGlyph, x, y, size, rot: 0, flip: false, shade };
}

test('containPlacementsInViewport culls microscopic dust specks and enforces pure white shade', () => {
  const input = [
    mk(1, 200, 400, 4, 255),
    mk(2, 200, 400, 8, 120),
    mk(3, 195, 420, 80, 140),
  ];
  const out = containPlacementsInViewport(input, 390, 844);
  assert.equal(out.length, 1);
  assert.equal(out[0].key, 3);
  assert.equal(out[0].shade, 255);
});

test('containPlacementsInViewport fits edge-clipped portrait placements cleanly inside safe margins', () => {
  const clipped = [
    mk(1, 5, 420, 110),
    mk(2, 195, 420, 110),
    mk(3, 385, 420, 110),
  ];
  const out = containPlacementsInViewport(clipped, 390, 844);
  assert.equal(out.length, 3);
  for (const p of out) {
    const half = p.size * 0.48;
    assert.ok(p.x - half >= 10, `left edge clipped: ${p.x - half}`);
    assert.ok(p.x + half <= 380, `right edge clipped: ${p.x + half}`);
  }
});

test('relaxStageOverlaps separates colliding carvings while keeping viewport containment', () => {
  const colliding = [
    mk(1, 190, 420, 90),
    mk(2, 200, 420, 90),
  ];
  const out = relaxStageOverlaps(colliding, 390, 844);
  const dist = Math.hypot(out[1].x - out[0].x, out[1].y - out[0].y);
  assert.ok(dist > 60, `expected carvings to separate, got dist=${dist}`);
});

test('polishStagePlacements preserves intentional edge bleed on view_warp while clamping open views', () => {
  const warpNodes = [mk(1, -10, 420, 90), mk(2, 400, 420, 90)];
  const warpOut = polishStagePlacements(warpNodes, 390, 844, 'view_warp');
  assert.equal(warpOut[0].x, -10);

  const openOut = polishStagePlacements(warpNodes, 390, 844, 'view_herd');
  assert.ok(openOut[0].x - openOut[0].size * 0.48 >= 10);
  assert.ok(openOut[1].x + openOut[1].size * 0.48 <= 380);
});
