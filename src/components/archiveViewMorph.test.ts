import test from 'node:test';
import assert from 'node:assert/strict';
import { ArchiveViewMorph, pairArchiveViews, interpolateArchivePair, type ArchivePlacement } from './archiveViewMorph';
import type { BuiltGlyph } from '../audio/petroglyphLib';

const g=(w:number,h:number):BuiltGlyph=>({path:{} as Path2D,contours:[[0,0,w,0,w,h,0,h]],segments:[]});
const glyph=g(10,10),other=g(5,10);
const placement=(key:number,x:number,y:number,glyph:BuiltGlyph):ArchivePlacement=>({key,x,y,glyph,size:40,rot:0,flip:false,shade:255});

test('a retained motif moves without fading, changing identity or shrinking',()=>{
  const a=placement(0,10,10,glyph),b=placement(1,90,70,glyph);
  const pair=pairArchiveViews([a],[b],100,100)[0];
  const middle=interpolateArchivePair(pair,b,.5)!;
  assert.equal(middle.glyph,glyph);assert.equal(middle.size,40);
  assert.equal(middle.shade,255);assert.ok(middle.x>10&&middle.x<90);
});

test('a changed carving is replaced only after its predecessor shrinks to zero',()=>{
  const a=placement(0,10,10,glyph),b=placement(1,90,70,other);
  const pair=pairArchiveViews([a],[b],100,100)[0];
  assert.equal(interpolateArchivePair(pair,b,.33),null);
  assert.equal(interpolateArchivePair(pair,b,.2)?.glyph,glyph);
  assert.equal(interpolateArchivePair(pair,b,.6)?.glyph,other);
});

test('rapid view changes start from the last displayed geometry',()=>{
  const stage=new ArchiveViewMorph(),a=[placement(0,10,10,glyph)],b=[placement(1,80,70,glyph)],c=[placement(2,20,90,glyph)];
  stage.frame('a',a,0,100,100);
  stage.frame('b',b,1,100,100);
  const displayed=stage.frame('b',b,1.6,100,100);
  const interrupted=stage.frame('c',c,1.6,100,100);
  assert.equal(interrupted[0].x,displayed[0].x);
  assert.equal(interrupted[0].y,displayed[0].y);
  assert.equal(interrupted[0].size,displayed[0].size);
  assert.deepEqual(stage.frame('c',c,4,100,100),c);
});
