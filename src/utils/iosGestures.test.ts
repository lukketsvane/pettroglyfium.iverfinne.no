import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IosStageGestureController,
  classifyDoubleTapZone,
  classifyOneFingerSwipe,
  isBottomCornerPoint,
  type IosGestureAction,
} from './iosGestures';

const IPHONE_RECT = { left: 0, top: 0, width: 390, height: 844 };

// Minimal window timer shim for Node test runner
if (typeof globalThis.window === 'undefined') {
  (globalThis as unknown as { window: typeof globalThis }).window = globalThis;
}

test('iOS bottom-left and bottom-right corner taps trigger playlist upload zone', () => {
  assert.equal(isBottomCornerPoint(36, 780, IPHONE_RECT), true);
  assert.equal(isBottomCornerPoint(354, 790, IPHONE_RECT), true);
  assert.equal(isBottomCornerPoint(195, 790, IPHONE_RECT), false);
  assert.equal(isBottomCornerPoint(195, 420, IPHONE_RECT), false);
});

test('iOS 1-finger swipes map cleanly to track and composition navigation', () => {
  assert.deepEqual(classifyOneFingerSwipe(-120, 12), { type: 'next-track' });
  assert.deepEqual(classifyOneFingerSwipe(110, -8), { type: 'prev-track' });
  assert.deepEqual(classifyOneFingerSwipe(10, -130), { type: 'next-composition' });
  assert.deepEqual(classifyOneFingerSwipe(-8, 125), { type: 'prev-composition' });
  assert.equal(classifyOneFingerSwipe(14, 12), null);
});

test('iOS double-tap zones map left/right to seek +-15s and center to scene lock', () => {
  assert.deepEqual(classifyDoubleTapZone(45, IPHONE_RECT), {
    type: 'seek-delta',
    deltaSec: -15,
  });
  assert.deepEqual(classifyDoubleTapZone(340, IPHONE_RECT), {
    type: 'seek-delta',
    deltaSec: 15,
  });
  assert.deepEqual(classifyDoubleTapZone(195, IPHONE_RECT), {
    type: 'toggle-auto-scene',
  });
});

test('2-finger vertical and horizontal pans emit distinct continuous pan actions', () => {
  const actions: IosGestureAction[] = [];
  const ctrl = new IosStageGestureController({
    onAction: (a) => actions.push(a),
    getRect: () => IPHONE_RECT,
  });

  // 2-finger horizontal pan right -> pan2-horizontal (scrub forward)
  ctrl.handleTouchStart(
    [
      { id: 1, x: 140, y: 400 },
      { id: 2, x: 220, y: 400 },
    ],
    100
  );
  ctrl.handleTouchMove([
    { id: 1, x: 185, y: 402 },
    { id: 2, x: 265, y: 402 },
  ]);
  ctrl.handleTouchEnd(0, 220);

  assert.ok(actions.some((a) => a.type === 'pan2-horizontal' && a.deltaSec > 0));

  // 2-finger vertical pan up -> pan2-vertical (positive deltaNormY)
  actions.length = 0;
  ctrl.handleTouchStart(
    [
      { id: 1, x: 140, y: 460 },
      { id: 2, x: 220, y: 460 },
    ],
    400
  );
  ctrl.handleTouchMove([
    { id: 1, x: 141, y: 360 },
    { id: 2, x: 221, y: 360 },
  ]);
  ctrl.handleTouchEnd(0, 520);

  assert.ok(actions.some((a) => a.type === 'pan2-vertical' && a.deltaNormY > 0));
  ctrl.dispose();
});

test('3-finger vertical and horizontal pans emit reactivity and volume pan actions (no drawer)', () => {
  const actions: IosGestureAction[] = [];
  const ctrl = new IosStageGestureController({
    onAction: (a) => actions.push(a),
    getRect: () => IPHONE_RECT,
  });

  // 3-finger horizontal pan right -> pan3-horizontal (reactivity)
  ctrl.handleTouchStart(
    [
      { id: 1, x: 100, y: 420 },
      { id: 2, x: 170, y: 420 },
      { id: 3, x: 240, y: 420 },
    ],
    100
  );
  ctrl.handleTouchMove([
    { id: 1, x: 165, y: 422 },
    { id: 2, x: 235, y: 422 },
    { id: 3, x: 305, y: 422 },
  ]);
  ctrl.handleTouchEnd(0, 240);

  assert.ok(actions.some((a) => a.type === 'pan3-horizontal' && a.deltaNormX > 0));

  // 3-finger vertical pan up -> pan3-vertical (master volume)
  actions.length = 0;
  ctrl.handleTouchStart(
    [
      { id: 1, x: 120, y: 500 },
      { id: 2, x: 195, y: 500 },
      { id: 3, x: 270, y: 500 },
    ],
    400
  );
  ctrl.handleTouchMove([
    { id: 1, x: 120, y: 380 },
    { id: 2, x: 195, y: 380 },
    { id: 3, x: 270, y: 380 },
  ]);
  ctrl.handleTouchEnd(0, 540);

  assert.ok(actions.some((a) => a.type === 'pan3-vertical' && a.deltaNormY > 0));
  ctrl.dispose();
});
