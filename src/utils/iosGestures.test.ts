import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IosStageGestureController,
  adjustSoundSeparation,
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
