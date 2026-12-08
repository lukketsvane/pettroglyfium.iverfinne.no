import test from 'node:test';
import assert from 'node:assert/strict';
import { KAMMER_CUES,KAMMER_FRAMES,KAMMER_WALKS,makeKammerFrame,getKammerEvent,kammerGlyphIndex } from './kammerkonsertScore';
import { KAMMER_ANALYSIS } from '../audio/kammerkonsertAnalysis';
import { IosStageGestureController,adjustSoundSeparation } from '../utils/iosGestures';
import { NEUTRAL_SEPARATION_STEP,separationFrame,SEPARATION_STEPS } from './archiveSequence';

test('the full measured recording has its own multi-form score',()=>{
  assert.equal(KAMMER_ANALYSIS.eventCount,1988);
  assert.equal(KAMMER_CUES.length,39);
  assert.equal(KAMMER_WALKS.flat().length,320);
  assert.equal(new Set(KAMMER_WALKS.flat()).size,320);
  assert.equal(makeKammerFrame(0,390,844).length,5);
  assert.ok(makeKammerFrame(259,390,844).length>=50);
  assert.ok(makeKammerFrame(339,390,844).length>=100);
  assert.equal(makeKammerFrame(368.039184,390,844).length,0);
  assert.ok(KAMMER_FRAMES.every((f,i)=>i===0||f.at>KAMMER_FRAMES[i-1].at));
});

test('every visual change belongs to the next archive image, and intervening times hold exactly',()=>{
  for(const [w,h] of [[390,844],[844,390],[1920,1080],[320,568]]){
    let previous=makeKammerFrame(0,w,h);
    for(let i=1;i<KAMMER_FRAMES.length;i++){
      const t=KAMMER_FRAMES[i].at,n=makeKammerFrame(t,w,h);
      assert.deepEqual(makeKammerFrame((KAMMER_FRAMES[i-1].at+t)/2,w,h),previous);
      const old=new Map(previous.map(x=>[x.key,x]));
      for(const p of n){
        assert.ok([p.x,p.y,p.size,p.rot].every(Number.isFinite)&&p.size>=0);
        assert.ok(p.index>=0&&p.index<9998);
        assert.ok(p.x>=0&&p.x<=w&&p.y>=0&&p.y<=h);
        const a=old.get(p.key);
        if(a&&(Math.abs(a.x-p.x)+Math.abs(a.y-p.y)+Math.abs(a.rot-p.rot)+Math.abs(a.size-p.size)>1e-7)){
          assert.notEqual(a.index,p.index,'same image changed pose at '+t);
        }
      }
      if(t<365)assert.ok(n.length>=3,'collapsed at '+t);
      previous=n;
    }
    const a=makeKammerFrame(255.4,w,h);makeKammerFrame(25,w,h);assert.deepEqual(makeKammerFrame(255.4,w,h),a);
  }
});

test('five morphological walks advance one original at a time',()=>{
  for(let key=0;key<30;key++)for(let step=0;step<300;step++){
    const walk=KAMMER_WALKS[key%5],a=walk.indexOf(kammerGlyphIndex(key,step)),b=walk.indexOf(kammerGlyphIndex(key,step+1));
    assert.equal(Math.abs(a-b),1);
  }
});

test('separation is a discrete archive step, not continuous animation',()=>{
  const a=makeKammerFrame(259,390,844,5),b=makeKammerFrame(259,390,844,6);
  assert.ok(a.some((n,i)=>n.y!==b[i].y));
  for(let i=0;i<a.length;i++)assert.notEqual(a[i].index,b[i].index);
});


test('two-finger pan changes the actual opening, quiet and climax arrangements in both directions',()=>{
  if(typeof globalThis.window==='undefined')(globalThis as unknown as {window:typeof globalThis}).window=globalThis;
  for(const [w,h] of [[390,844],[844,390]]){
    for(const t of [0,70,220,339]){
      const original=makeKammerFrame(t,w,h,NEUTRAL_SEPARATION_STEP);
      let value=.22;
      const ctrl=new IosStageGestureController({getRect:()=>({left:0,top:0,width:w,height:h}),onAction:a=>{if(a.type==='pan2-vertical')value=adjustSoundSeparation(value,a.deltaNormY);else assert.fail(a.type);}});
      const pts=(dy:number)=>[{id:1,x:w/2-30,y:h/2+dy},{id:2,x:w/2+30,y:h/2+dy}];
      ctrl.handleTouchStart(pts(0),100);
      ctrl.handleTouchMove(pts(5));
      ctrl.handleTouchMove(pts(35));
      ctrl.handleTouchEnd(0,200);
      const compact=makeKammerFrame(t,w,h,separationFrame(value));
      assert.ok(compact.some((p,i)=>Math.abs(p.x-original[i].x)+Math.abs(p.y-original[i].y)>1));
      ctrl.handleTouchStart(pts(0),400);
      ctrl.handleTouchMove(pts(-h*.5));
      ctrl.handleTouchEnd(0,500);
      assert.equal(separationFrame(value),SEPARATION_STEPS);
      const open=makeKammerFrame(t,w,h,separationFrame(value));
      assert.ok(open.some((p,i)=>Math.abs(p.x-original[i].x)+Math.abs(p.y-original[i].y)>10));
      assert.equal(open.length,original.length);
      for(let step=0;step<SEPARATION_STEPS;step++){
        const a=makeKammerFrame(t,w,h,step),b=makeKammerFrame(t,w,h,step+1);
        assert.ok(a.some((p,i)=>Math.abs(p.x-b[i].x)+Math.abs(p.y-b[i].y)+Math.abs(p.size-b[i].size)>1e-6),'dead step '+step+' at '+t);
        for(let i=0;i<a.length;i++)assert.notEqual(a[i].index,b[i].index);
      }
      ctrl.dispose();
    }
  }
});
