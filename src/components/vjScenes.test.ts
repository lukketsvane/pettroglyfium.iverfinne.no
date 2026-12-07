import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawVjScene, makeVjLayout, VJ_SCENES } from './vjScenes';
import type { PetroglyphArchive } from '../audio/petroglyphLib';

for (const { id } of VJ_SCENES) {
  test(id + ' renders bounded deterministic geometry at phone and desktop sizes', () => {
    for (const [w,h] of [[390,844],[844,390],[1920,1080],[320,568]]) {
      const a=makeVjLayout(id,w,h,0,1);
      assert.deepEqual(a,makeVjLayout(id,w,h,0,1));
      assert.ok(a.nodes.length>=20 && a.nodes.length<=300);
      for (const n of a.nodes) {
        assert.ok([n.x,n.y,n.size,n.rotation].every(Number.isFinite));
        assert.ok(n.size>0 && n.shade>=0 && n.shade<=255);
      }
      assert.deepEqual(Object.keys(a), ['nodes']);
    }
  });
}
test('mirror pairs retain exact reflection and motif identity',()=>{
  const {nodes}=makeVjLayout('vj_mirror',390,844,1,1);
  for(let i=0;i<nodes.length;i+=2){
    const a=nodes[i],b=nodes[i+1];
    assert.ok(Math.abs(a.x+b.x-390)<1e-7);
    assert.equal(a.y,b.y);
    assert.equal(a.offset,b.offset);
    assert.notEqual(a.flip,b.flip);
  }
});

test('orbital glyphs lie on true circles at every aspect ratio', () => {
  for (const [w,h] of [[390,844],[844,390],[1920,1080],[320,568]]) {
    for (const clock of [0,10,100]) {
      const {nodes}=makeVjLayout('vj_orbit',w,h,clock,1);
      let start=1;
      for(const [count,radius] of [[8,.30],[12,.39],[20,.46]]) {
        for(const n of nodes.slice(start,start+count)) {
          assert.ok(Math.abs(Math.hypot(n.x-w/2,n.y-h/2)-Math.min(w,h)*radius)<1e-7);
        }
        start+=count;
      }
    }
  }
});

test('every VJ composition draws only unchanged archive paths', () => {
  const path = {} as Path2D;
  const glyph = {path,contours:[[0,0,100,0,100,100,0,100]],segments:[]};
  const archive = {
    allRich: Uint32Array.of(0),tallFigures: Uint32Array.of(0),
    getFamilyStart:()=>0,getGlyph:()=>glyph
  } as unknown as PetroglyphArchive;
  let fills=0;
  const ctx = new Proxy({
    save(){},restore(){},translate(){},rotate(){},
    scale(x:number,y:number){assert.equal(Math.abs(x),Math.abs(y));},
    fill(p:Path2D,rule:string){assert.equal(p,path);assert.equal(rule,'evenodd');fills++;},
    fillStyle:''
  },{get(target,key){assert.ok(key in target,'Unexpected drawing operation: '+String(key));return Reflect.get(target,key);}}) as unknown as CanvasRenderingContext2D;
  for(const {id} of VJ_SCENES) {
    const before=fills;
    drawVjScene(ctx,id,390,844,archive,0,0,0,1);
    assert.ok(fills>before);
  }
});
