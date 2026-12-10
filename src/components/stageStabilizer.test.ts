import test from 'node:test';
import assert from 'node:assert/strict';
import type { BuiltGlyph } from '../audio/petroglyphLib';
import type { ArchivePlacement } from './archiveViewMorph';
import {
  createStabilizerMemory,
  smoothFrameFit,
  SmoothSceneTransitionTracker,
  stabilizeStagePlacements,
} from './stageStabilizer';

const stubGlyph = { archiveIndex: 0, contours: [], segments: [] } as unknown as BuiltGlyph;

function mk(key: number, x: number, y: number, size = 120, rot = 0): ArchivePlacement {
  return { key, glyph: stubGlyph, x, y, size, rot, flip: false, shade: 255 };
}

test('stabilizeStagePlacements moves monotonically on slow sub-pixel drifts with ZERO deadband stutter', () => {
  const mem = createStabilizerMemory();
  const dt = 1 / 60;
  let prevX = 400;
  // Seed frame 0
  stabilizeStagePlacements(mem, [mk(0, 400, 300)], dt, 1440, 900, 'sceneA', true);

  // Move slowly at 0.35 px/frame (would previously freeze/jump under the 0.7px deadband!)
  for (let frame = 1; frame <= 30; frame++) {
    const targetX = 400 + frame * 0.35;
    const out = stabilizeStagePlacements(mem, [mk(0, targetX, 300)], dt, 1440, 900, 'sceneA', true);
    assert.ok(
      out[0].x > prevX,
      `frame ${frame}: expected strictly monotonic smooth advance (${out[0].x} > ${prevX}) without deadband stall`
    );
    assert.ok(
      out[0].x - prevX < 0.6,
      `frame ${frame}: expected zero sudden jump (delta=${out[0].x - prevX})`
    );
    prevX = out[0].x;
  }
});

test('stabilizeStagePlacements prevents cross-screen teleport when emission keys shift by +1', () => {
  const mem = createStabilizerMemory();
  const dt = 1 / 60;
  // Frame 0: 2 glyphs at left (200) and right (1240)
  stabilizeStagePlacements(
    mem,
    [mk(0, 200, 450, 140), mk(1, 1240, 450, 140)],
    dt,
    1440,
    900,
    'ensemble',
    true
  );

  // Frame 1: a new center glyph is inserted at key 0, shifting old keys 0->1 and 1->2!
  const out = stabilizeStagePlacements(
    mem,
    [mk(0, 720, 450, 200), mk(1, 204, 450, 140), mk(2, 1244, 450, 140)],
    dt,
    1440,
    900,
    'ensemble',
    true
  );

  // Center glyph starts cleanly at 720 (does NOT warp from 200!)
  assert.ok(Math.abs(out[0].x - 720) < 1, `center glyph teleported: x=${out[0].x}`);
  // Left glyph matches spatial slot near 200 (smoothly eases from 200 toward 204)
  assert.ok(out[1].x > 200 && out[1].x < 204, `left glyph failed spatial continuity: x=${out[1].x}`);
  // Right glyph matches spatial slot near 1240 (smoothly eases from 1240 toward 1244)
  assert.ok(out[2].x > 1240 && out[2].x < 1244, `right glyph failed spatial continuity: x=${out[2].x}`);
});

test('smoothFrameFit converges smoothly on tiny scale/center shifts without deadband lurch', () => {
  const dt = 1 / 60;
  let state = smoothFrameFit(undefined, { s: 1.0, cx: 720, cy: 450 }, dt, 'view_grid', 1440, 900);
  let prevS = state.s;
  // 2% scale shift (previously stuck inside 3.8% deadband)
  for (let i = 0; i < 20; i++) {
    state = smoothFrameFit(state, { s: 1.02, cx: 724, cy: 450 }, dt, 'view_grid', 1440, 900);
    assert.ok(state.s > prevS, `expected smooth monotonic scale rise (${state.s} > ${prevS})`);
    prevS = state.s;
  }
});

test('SmoothSceneTransitionTracker glides smoothly from 0 to 1 over time without choppy jumps', () => {
  const tracker = new SmoothSceneTransitionTracker();
  tracker.reset('nn_monolith');

  let prevBlend = 0;
  let maxStep = 0;
  let sawIntermediate = false;
  const dt = 1 / 60;

  for (let f = 0; f < 95; f++) {
    const st = tracker.update('idea_poetic_relics', dt, true, false, 1.2);
    if (st.toView === 'idea_poetic_relics') {
      sawIntermediate = true;
      assert.ok(st.blend >= prevBlend, 'blend must advance monotonically');
      maxStep = Math.max(maxStep, st.blend - prevBlend);
      prevBlend = st.blend;
    }
  }

  assert.ok(sawIntermediate, 'must emit smooth intermediate blend frames');
  assert.ok(maxStep < 0.04, `expected silky smooth frame step (<0.04), got ${maxStep}`);

  const settled = tracker.update('idea_poetic_relics', dt, true, false, 1.2);
  assert.equal(settled.fromView, 'idea_poetic_relics');
  assert.equal(settled.toView, null);
  assert.equal(settled.blend, 0);
});
