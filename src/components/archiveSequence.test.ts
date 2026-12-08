import test from 'node:test';
import assert from 'node:assert/strict';
import { ArchiveSequence, sequenceBand, separationFrame, separateArchivePlacement, NEUTRAL_SEPARATION_STEP, SEPARATION_STEPS } from './archiveSequence';
import type { BuiltGlyph, PetroglyphArchive } from '../audio/petroglyphLib';
import type { ArchivePlacement } from './archiveViewMorph';

const glyphs:BuiltGlyph[]=Array.from({length:12},(_,i)=>({archiveIndex:i,path:{} as Path2D,contours:[[0,0,10+i,0,10,10,0,10]],segments:[]}));
const archive={count:glyphs.length,getGlyph:(i:number)=>glyphs[i]} as unknown as PetroglyphArchive;
const cursor=(frames:number[],at=0)=>frames.map(frame=>({frame,at}));
const node=(key:number,x:number,rot:number):ArchivePlacement=>({key,glyph:glyphs[0],x,y:100,size:30,rot,flip:false,shade:255});

test('between archive frames neither translation nor rotation nor size can change',()=>{
  const stage=new ArchiveSequence();
  let pose=0;
  const target=()=>[node(-100,pose,pose),node(1,pose,pose)];
  const first=stage.frame(archive,'live',cursor([0,0,0,0,0]),0,false,target);
  pose=99;
  assert.deepEqual(stage.frame(archive,'live',cursor([0,0,0,0,0]),0,false,target),first);
  const next=stage.frame(archive,'live',cursor([0,1,0,0,0]),0,false,target);
  assert.deepEqual(next[0],first[0]);
  assert.equal(next[1].x,99);assert.equal(next[1].rot,99);
  assert.equal(next[1].glyph,glyphs[1]);
  assert.equal(sequenceBand(-100),3);
});

test('scored frames use exact onset snapshots and reverse to the same original image and pose',()=>{
  const stage=new ArchiveSequence(),target=(at:number)=>[node(-100,at,at*.01)];
  const a=cursor([0,0,0,2,0],2);
  const b=cursor([0,0,0,3,0],3);
  const first=stage.frame(archive,'score',a,0,true,target);
  const next=stage.frame(archive,'score',b,0,true,target);
  assert.equal(next[0].glyph,glyphs[3]);
  assert.equal(next[0].x,3);
  assert.deepEqual(stage.frame(archive,'score',a,0,true,target),first);
  assert.deepEqual(stage.frame(archive,'score',a,0,true,target),first);
});

test('an explicit new separation frame advances the original sequence once, then holds',()=>{
  const stage=new ArchiveSequence(),c=cursor([0,0,0,0,0]);
  const a=stage.frame(archive,'live',c,separationFrame(0),false,()=>[node(1,0,0)]);
  const b=stage.frame(archive,'live',c,separationFrame(.25),false,()=>[node(1,40,.2)]);
  assert.notEqual(a[0].glyph,b[0].glyph);assert.equal(b[0].x,40);
  assert.deepEqual(stage.frame(archive,'live',c,separationFrame(.25),false,()=>[node(1,90,1)]),b);
});


test('manual and adaptive proposals use the same responsive separation layout, including a single body',()=>{
  const stage=new ArchiveSequence(),c=cursor([0,0,0,0,0]);
  const proposal=[node(-100,195,0),node(1,80,0),node(4,300,0)];
  const frame=(step:number)=>stage.frame(archive,'manual',c,step,false,()=>proposal.map(n=>separateArchivePlacement(n,390,844,step)));
  const a=frame(NEUTRAL_SEPARATION_STEP),b=frame(NEUTRAL_SEPARATION_STEP-1),d=frame(SEPARATION_STEPS);
  for(let i=0;i<a.length;i++){
    assert.notEqual(a[i].glyph,b[i].glyph);
    assert.notEqual(b[i].glyph,d[i].glyph);
    assert.notEqual(a[i].y,b[i].y);
    assert.notEqual(a[i].y,d[i].y);
  }
  const single={...node(-100,195,0),y:422};
  assert.notEqual(separateArchivePlacement(single,390,844,0).size,single.size);
  assert.notEqual(separateArchivePlacement(single,390,844,SEPARATION_STEPS).y,single.y);
});

test('activeCollection clamps ArchiveSequence glyph indices inside the selected slice',()=>{
  const slicedArchive={
    count:glyphs.length,
    getGlyph:(i:number)=>glyphs[i],
    resolveInCollection:(raw:number)=>8+(((raw%4)+4)%4),
  } as unknown as PetroglyphArchive;
  const stage=new ArchiveSequence();
  for(const frameStep of [0,1,2,3,4,5]){
    const out=stage.frame(
      slicedArchive,
      'collection-scope',
      cursor([frameStep,frameStep,frameStep,frameStep,frameStep]),
      NEUTRAL_SEPARATION_STEP,
      false,
      ()=>[node(1,100,0),node(-100,200,0)],
      'ships'
    );
    assert.equal(out.length,2);
    for(const item of out){
      assert.ok((item.glyph.archiveIndex??-1)>=8 && (item.glyph.archiveIndex??-1)<12);
    }
  }
});

