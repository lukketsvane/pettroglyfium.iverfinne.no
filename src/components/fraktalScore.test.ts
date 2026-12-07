import test from 'node:test';
import assert from 'node:assert/strict';
import { FRAKTAL_CUES, makeFraktalFrame, getFraktalCue, readFraktalAudio, drawFraktalScore, fraktalTransitionDuration } from './fraktalScore';
import { FRAKTAL_ANALYSIS } from '../audio/fraktalAnalysis';
import type { PetroglyphArchive } from '../audio/petroglyphLib';

test('measured score covers the full track, with a silent caesura and timed return',()=>{
  assert.equal(FRAKTAL_ANALYSIS.duration,438);
  assert.equal(FRAKTAL_ANALYSIS.eventCount,2489);
  assert.equal(FRAKTAL_CUES[0].at,0);
  for(let i=1;i<FRAKTAL_CUES.length;i++){
    assert.ok(FRAKTAL_CUES[i].at>FRAKTAL_CUES[i-1].at);
    assert.ok(FRAKTAL_CUES[i-1].at+FRAKTAL_CUES[i-1].blend<=FRAKTAL_CUES[i].at);
  }
  assert.equal(getFraktalCue(245).shape,'void');
  assert.equal(makeFraktalFrame(245,390,844).length,0);
  assert.ok(makeFraktalFrame(252.7,390,844).length>20);
  assert.equal(makeFraktalFrame(438,390,844).length,0);
});

test('score is deterministic for seeking and reverse scratching on all screen sizes',()=>{
  for(const [w,h] of [[390,844],[844,390],[1920,1080],[320,568]]){
    for(const c of FRAKTAL_CUES){
      for(const t of [c.at,Math.min(438,c.at+c.blend*.5),Math.min(438,c.at+c.blend+.05)]){
        const a=makeFraktalFrame(t,w,h);
        makeFraktalFrame(Math.max(0,t-17),w,h);
        assert.deepEqual(a,makeFraktalFrame(t,w,h));
        assert.ok(a.length<=600);
        assert.equal(new Set(a.map(n=>n.id)).size,a.length);
        for(const n of a)assert.ok([n.x,n.y,n.size,n.rot,n.shade].every(Number.isFinite)&&n.size>=0);
      }
    }
  }
  assert.ok(readFraktalAudio(438).counts.reduce((a,b)=>a+b,0)>=2489);
});

test('renderer only fills original archive shapes with uniform scale',()=>{
  const path={} as Path2D;
  const glyph={path,contours:[[0,0,100,0,100,100,0,100]],segments:[]};
  const archive={count:9998,allRich:Uint32Array.of(1,2),tallFigures:Uint32Array.of(3,4),getFamilyStart:()=>100,
    getGlyph:(i:number)=>{assert.ok(i>=0&&i<9998);return glyph;}} as unknown as PetroglyphArchive;
  let fills=0;
  const ctx=new Proxy({save(){},restore(){},translate(){},rotate(){},scale(x:number,y:number){assert.equal(Math.abs(x),Math.abs(y));},
    fill(p:Path2D,r:string){assert.equal(p,path);assert.equal(r,'evenodd');fills++;},fillStyle:''},
    {get(o,k){assert.ok(k in o,'Non-archive drawing operation '+String(k));return Reflect.get(o,k);}}) as unknown as CanvasRenderingContext2D;
  for(let i=0;i<FRAKTAL_CUES.length;i++)drawFraktalScore(ctx,390,844,archive,FRAKTAL_CUES[i].at+fraktalTransitionDuration(i)+.05,1,1);
  assert.ok(fills>1000);
});

test('all cue boundaries preserve visible shapes without a flip, shade or position discontinuity',()=>{
  const eps=.00001;
  const check=(t:number,w:number,h:number)=>{
    const a=makeFraktalFrame(t-eps,w,h),b=makeFraktalFrame(t+eps,w,h);
    const map=new Map(b.map(n=>[n.id,n]));
    for(const x of a){
      const y=map.get(x.id);
      if(!y){assert.ok(x.size<.02);continue;}
      assert.ok(Math.hypot(x.x-y.x,x.y-y.y)<.02);
      assert.ok(Math.abs(x.size-y.size)<.02);
      assert.equal(x.flip,y.flip);assert.equal(x.shade,y.shade);
      assert.ok(Math.abs(Math.sin(x.rot-y.rot))<.001);
    }
    const ids=new Set(a.map(n=>n.id));
    for(const y of b)if(!ids.has(y.id))assert.ok(y.size<.02);
  };
  for(const [w,h] of [[390,844],[844,390],[1920,1080],[320,568]])for(let i=1;i<FRAKTAL_CUES.length;i++){
    const c=FRAKTAL_CUES[i],duration=fraktalTransitionDuration(i);
    assert.ok(c.at+duration<=(FRAKTAL_CUES[i+1]?.at??438));
    check(c.at,w,h);check(c.at+duration,w,h);
  }
});
