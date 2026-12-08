import test from 'node:test';
import assert from 'node:assert/strict';
import { KAMMER_CUES,KAMMER_FRAMES,KAMMER_WALKS,makeKammerFrame,getKammerEvent,kammerGlyphIndex } from './kammerkonsertScore';
import { KAMMER_ANALYSIS } from '../audio/kammerkonsertAnalysis';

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
