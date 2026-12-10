import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IosStageGestureController,
  adjustSoundSeparation,
  adjustThreeFingerHorizontal,
  adjustThreeFingerVertical,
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
  assert.equal(classifyOneFingerSwipe(-120, 12), null);
  assert.equal(classifyOneFingerSwipe(110, -8), null);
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

  assert.ok(actions.some((a) => a.type === 'pan2-horizontal' && a.deltaNormX > 0));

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

test('3-finger vertical and horizontal pans retain initial unlock motion, sub-pixel steps, and staggered finger continuity', () => {
  const actions: IosGestureAction[] = [];
  const ctrl = new IosStageGestureController({
    onAction: (a) => actions.push(a),
    getRect: () => IPHONE_RECT,
  });

  const tri = (dx: number, dy = 0) => [
    { id: 1, x: 100 + dx, y: 420 + dy },
    { id: 2, x: 170 + dx, y: 420 + dy },
    { id: 3, x: 240 + dx, y: 420 + dy },
  ];

  // 3-finger horizontal pan with initial unlock + 0.3px ProMotion micro-steps + 1-finger edge lift
  ctrl.handleTouchStart(tri(0), 100);
  ctrl.handleTouchMove(tri(6)); // pre-unlock accumulation
  ctrl.handleTouchMove(tri(12)); // unlocks pan-h and emits full 12px displacement
  ctrl.handleTouchMove(tri(12.3)); // tiny sub-pixel increment (must NOT be dropped!)
  ctrl.handleTouchMove(tri(12.6)); // tiny sub-pixel increment
  ctrl.handleTouchEnd(2, 180); // finger 3 lifts off screen edge
  ctrl.handleTouchMove([
    { id: 1, x: 100 + 32.6, y: 420 },
    { id: 2, x: 170 + 32.6, y: 420 },
  ]); // remaining 2 fingers continue smoothly without centroid jump!
  ctrl.handleTouchEnd(0, 240);

  const hMoves = actions.filter(
    (a): a is Extract<IosGestureAction, { type: 'pan3-horizontal' }> => a.type === 'pan3-horizontal'
  );
  assert.equal(hMoves.length, actions.length);
  assert.equal(hMoves.length, 4);
  const netNormX = hMoves.reduce((s, a) => s + a.deltaNormX, 0);
  assert.ok(Math.abs(netNormX - 32.6 / 390) < 1e-9, `expected exact 32.6/390 net dx, got ${netNormX}`);

  // 3-finger vertical pan with staggered 2 -> 3 finger touch-down and reversal
  actions.length = 0;
  ctrl.handleTouchStart(
    [
      { id: 1, x: 120, y: 500 },
      { id: 2, x: 195, y: 500 },
    ],
    400
  );
  ctrl.handleTouchStart(
    [
      { id: 1, x: 120, y: 500 },
      { id: 2, x: 195, y: 500 },
      { id: 3, x: 270, y: 500 },
    ],
    412
  );
  ctrl.handleTouchMove([
    { id: 1, x: 120, y: 485 },
    { id: 2, x: 195, y: 485 },
    { id: 3, x: 270, y: 485 },
  ]); // -15px up -> unlocks pan-v
  ctrl.handleTouchMove([
    { id: 1, x: 120, y: 484.5 },
    { id: 2, x: 195, y: 484.5 },
    { id: 3, x: 270, y: 484.5 },
  ]); // -0.5px up -> ProMotion step
  ctrl.handleTouchMove([
    { id: 1, x: 120, y: 494.5 },
    { id: 2, x: 195, y: 494.5 },
    { id: 3, x: 270, y: 494.5 },
  ]); // +10px down -> smooth reversal
  ctrl.handleTouchEnd(0, 560);

  const vMoves = actions.filter(
    (a): a is Extract<IosGestureAction, { type: 'pan3-vertical' }> => a.type === 'pan3-vertical'
  );
  assert.equal(vMoves.length, actions.length);
  assert.equal(vMoves.length, 3);
  assert.ok(vMoves[0].deltaNormY > 0);
  assert.ok(vMoves[1].deltaNormY > 0);
  assert.ok(vMoves[2].deltaNormY < 0);
  const netNormY = vMoves.reduce((s, a) => s + a.deltaNormY, 0);
  assert.ok(Math.abs(netNormY - 5.5 / 844) < 1e-9, `expected exact 5.5/844 net dy, got ${netNormY}`);
  ctrl.dispose();
});

test('3-finger diagonal drag unlocks pan-xy simultaneously without misfiring toggle-auto-scene on release', () => {
  const actions: IosGestureAction[] = [];
  const ctrl = new IosStageGestureController({
    onAction: (a) => actions.push(a),
    getRect: () => IPHONE_RECT,
  });

  ctrl.handleTouchStart(
    [
      { id: 1, x: 100, y: 450 },
      { id: 2, x: 170, y: 450 },
      { id: 3, x: 240, y: 450 },
    ],
    100
  );
  ctrl.handleTouchMove([
    { id: 1, x: 114, y: 436 },
    { id: 2, x: 184, y: 436 },
    { id: 3, x: 254, y: 436 },
  ]); // +14px right, -14px up (~19.8px diagonal)
  ctrl.handleTouchEnd(0, 220);

  assert.ok(actions.some((a) => a.type === 'pan3-horizontal' && a.deltaNormX > 0));
  assert.ok(actions.some((a) => a.type === 'pan3-vertical' && a.deltaNormY > 0));
  assert.ok(!actions.some((a) => a.type === 'toggle-auto-scene'));
  ctrl.dispose();
});

test('adjustThreeFingerHorizontal and adjustThreeFingerVertical map and clamp visual + sonic controls cleanly', () => {
  const hRight = adjustThreeFingerHorizontal(
    { lineagePan: 0, reactivityScale: 1, stereoWidth: 105 },
    0.25
  );
  assert.ok(hRight.lineagePan > 3);
  assert.ok(hRight.reactivityScale > 1.4);
  assert.ok(hRight.stereoWidth > 125);

  const hClamped = adjustThreeFingerHorizontal(hRight, 5);
  assert.equal(hClamped.lineagePan, 16);
  assert.equal(hClamped.reactivityScale, 2.4);
  assert.equal(hClamped.stereoWidth, 165);

  const vUp = adjustThreeFingerVertical(
    { carvingScale: 1, sonicTilt: 0, masterVolume: 0.7 },
    0.2
  );
  assert.ok(vUp.carvingScale > 1.15);
  assert.ok(vUp.sonicTilt > 0.35);
  assert.ok(vUp.masterVolume > 0.9);

  const vDownClamped = adjustThreeFingerVertical(vUp, -5);
  assert.equal(vDownClamped.carvingScale, 0.68);
  assert.equal(vDownClamped.sonicTilt, -1);
  assert.equal(vDownClamped.masterVolume, 0.18);
});

test('two-finger scrubbing retains initial movement, reverses, and does not trigger another gesture', () => {
  const actions: IosGestureAction[] = [];
  const ctrl = new IosStageGestureController({
    onAction: a => actions.push(a),
    getRect: () => IPHONE_RECT,
  });
  const points = (dx: number, dy = 0) => [
    { id: 1, x: 100 + dx, y: 400 + dy },
    { id: 2, x: 180 + dx, y: 400 + dy },
  ];
  ctrl.handleTouchStart(points(0), 100);
  ctrl.handleTouchMove(points(5));
  ctrl.handleTouchMove(points(25));
  ctrl.handleTouchMove(points(70, 5));
  ctrl.handleTouchMove(points(40, 10));
  ctrl.handleTouchEnd(0, 240);
  assert.equal(actions.length, 4);
  assert.equal(actions[3].type, 'pan2-horizontal-end');
  const pans = actions.filter(a => a.type === 'pan2-horizontal');
  assert.equal(pans.length, 3);
  assert.ok(Math.abs(pans.reduce((sum, a) => sum + a.deltaNormX, 0) - 40 / 390) < 1e-9);
  assert.ok(pans[2].deltaNormX < 0);
  ctrl.dispose();
});

test('symmetric pinch/spread emits zero zoom or accidental scrubbing actions', () => {
  const actions: IosGestureAction[] = [];
  const ctrl = new IosStageGestureController({
    onAction: a => actions.push(a),
    getRect: () => IPHONE_RECT,
  });
  ctrl.handleTouchStart([{id:1,x:140,y:400},{id:2,x:220,y:400}],100);
  ctrl.handleTouchMove([{id:1,x:120,y:400},{id:2,x:240,y:400}]);
  ctrl.handleTouchEnd(0,220);
  assert.equal(actions.length, 0);
  ctrl.dispose();
});

test('scratch releases on first lifted finger without starting another gesture', () => {
  const actions: IosGestureAction[] = [];
  const ctrl = new IosStageGestureController({onAction:a=>actions.push(a),getRect:()=>IPHONE_RECT});
  ctrl.handleTouchStart([{id:1,x:100,y:400},{id:2,x:180,y:400}],100);
  ctrl.handleTouchMove([{id:1,x:130,y:400},{id:2,x:210,y:400}]);
  ctrl.handleTouchEnd(1,200);
  ctrl.handleTouchEnd(0,220);
  assert.deepEqual(actions.map(a=>a.type),['pan2-horizontal','pan2-horizontal-end']);
  ctrl.dispose();
});


test('vertical drag retains initial movement, tiny increments and direction despite finger spacing drift',()=>{
  const actions:IosGestureAction[]=[];
  const ctrl=new IosStageGestureController({onAction:a=>actions.push(a),getRect:()=>IPHONE_RECT});
  const points=(dy:number,span=80)=>[{id:1,x:180-span/2,y:420+dy},{id:2,x:180+span/2,y:420+dy}];
  ctrl.handleTouchStart(points(0),100);
  ctrl.handleTouchMove(points(-5));
  ctrl.handleTouchMove(points(-11,85));
  ctrl.handleTouchMove(points(-11.5,85));
  ctrl.handleTouchMove(points(-100,84));
  ctrl.handleTouchMove(points(-40,84));
  ctrl.handleTouchEnd(0,300);
  assert.ok(actions.length>=4);
  assert.ok(actions.every(a=>a.type==='pan2-vertical'));
  const moves=actions.filter(a=>a.type==='pan2-vertical');
  assert.ok(Math.abs(moves.reduce((s,a)=>s+a.deltaNormY,0)-40/844)<1e-9);
  assert.ok(moves.at(-1)!.deltaNormY<0);
  assert.ok(adjustSoundSeparation(.22,100/844)>.5);
  assert.equal(adjustSoundSeparation(.22,-100/844),0);
  ctrl.dispose();
});

test('gradual pinch/spread produces zero zoom and does not leak into vertical separation',()=>{
  const actions:IosGestureAction[]=[];
  const ctrl=new IosStageGestureController({onAction:a=>actions.push(a),getRect:()=>IPHONE_RECT});
  const points=(span:number)=>[{id:1,x:180-span/2,y:420},{id:2,x:180+span/2,y:420}];
  ctrl.handleTouchStart(points(80),100);
  for(const span of [82,84,86,90,100,120])ctrl.handleTouchMove(points(span));
  ctrl.handleTouchEnd(0,300);
  assert.equal(actions.length, 0);
  ctrl.dispose();
});

test('1-finger vertical drag scrubs continuously across intermediate morphological steps and holds on release', () => {
  const actions: IosGestureAction[] = [];
  const ctrl = new IosStageGestureController({
    onAction: (a) => actions.push(a),
    getRect: () => IPHONE_RECT,
  });
  ctrl.handleTouchStart([{ id: 1, x: 195, y: 500 }], 100);
  ctrl.handleTouchMove([{ id: 1, x: 196, y: 470 }]); // -30px up -> locks 1-finger scrub
  ctrl.handleTouchMove([{ id: 1, x: 196, y: 410 }]); // -60px up -> continues forward
  ctrl.handleTouchMove([{ id: 1, x: 196, y: 440 }]); // +30px down -> reverses smoothly
  ctrl.handleTouchEnd(0, 320);

  assert.equal(actions.length, 3);
  assert.ok(actions.every((a) => a.type === 'scrub-composition'));
  const scrubs = actions.filter((a) => a.type === 'scrub-composition');
  assert.ok(scrubs[0].deltaViews > 0);
  assert.ok(scrubs[1].deltaViews > 0);
  assert.ok(scrubs[2].deltaViews < 0);
  const netViews = scrubs.reduce((s, a) => s + a.deltaViews, 0);
  assert.ok(Math.abs(netViews - 60 / (844 * 0.42)) < 1e-9);
  ctrl.dispose();
});

test('3-finger tap (simultaneous and staggered touch-down/lift) toggles auto-composite programme without misfiring play or reseed', () => {
  const actions: IosGestureAction[] = [];
  const ctrl = new IosStageGestureController({
    onAction: (a) => actions.push(a),
    getRect: () => IPHONE_RECT,
  });

  // 1. Simultaneous 3-finger tap -> toggle-auto-scene (turns OFF)
  ctrl.handleTouchStart(
    [
      { id: 1, x: 110, y: 420 },
      { id: 2, x: 195, y: 416 },
      { id: 3, x: 280, y: 422 },
    ],
    100
  );
  ctrl.handleTouchEnd(0, 260);
  assert.deepEqual(actions, [{ type: 'toggle-auto-scene' }]);

  // 2. Staggered human 3-finger tap (1 -> 2 -> 3 down, slight 4px finger jitter, 3 -> 2 -> 1 -> 0 up over 450ms) -> toggle-auto-scene (turns ON)
  actions.length = 0;
  ctrl.handleTouchStart([{ id: 10, x: 112, y: 430 }], 500);
  ctrl.handleTouchStart(
    [
      { id: 10, x: 113, y: 431 },
      { id: 11, x: 196, y: 428 },
    ],
    522
  );
  ctrl.handleTouchStart(
    [
      { id: 10, x: 113, y: 431 },
      { id: 11, x: 196, y: 428 },
      { id: 12, x: 278, y: 432 },
    ],
    540
  );
  ctrl.handleTouchMove([
    { id: 10, x: 116, y: 433 },
    { id: 11, x: 199, y: 430 },
    { id: 12, x: 281, y: 434 },
  ]);
  ctrl.handleTouchEnd(2, 930);
  ctrl.handleTouchEnd(1, 955);
  ctrl.handleTouchEnd(0, 980);

  assert.deepEqual(actions, [{ type: 'toggle-auto-scene' }]);
  ctrl.dispose();
});

