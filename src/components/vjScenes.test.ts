import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawVjScene, makeVjLayout, VJ_SCENES } from './vjScenes';
import type { PetroglyphArchive } from '../audio/petroglyphLib';

for (const { id } of VJ_SCENES) {
  test(id + ' renders bounded deterministic geometry at phone and desktop sizes', () => {
    for (const [w,h] of [[390,844],[844,390],[1920,1080],[320,568]]) {
      const a=makeVjLayout(id,w,h,0,1);
      assert.deepEqual(a,makeVjLayout(id,w,h,0,1));
      assert.ok(a.nodes.length>=20 && a.nodes.length<=420);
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
    count: 1,allRich: Uint32Array.of(0),tallFigures: Uint32Array.of(0),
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

test('pattern fields use only bounded, separated grid cells and archived motif neighborhoods', () => {
  const ids = ['vj_phase_field','vj_density_interference','vj_traveling_bands','vj_hex_weave','vj_cellular_tiling'] as const;
  for (const [w,h] of [[390,844],[844,390],[1920,1080],[320,568]]) {
    for (const clock of [0,12,80]) {
      for(const id of ids) {
        const {nodes}=makeVjLayout(id,w,h,clock,1);
        assert.ok(nodes.length>20 && nodes.length<=420);
        assert.ok(nodes.every(n=>n.x-n.size/2>=-1e-6 && n.x+n.size/2<=w+1e-6 && n.y-n.size/2>=-1e-6 && n.y+n.size/2<=h+1e-6));
        assert.ok(nodes.every(n=>n.shade===255 && ['humans','boats','animals'].includes(n.pool)));
        assert.equal(new Set(nodes.map(n=>n.x+','+n.y)).size,nodes.length);
      }
      const field=makeVjLayout('vj_density_interference',w,h,clock,1);
      assert.ok(field.nodes.length<Math.floor(w/Math.max(Math.min(w,h)/13,Math.sqrt(w*h/360)))*Math.floor(h/Math.max(Math.min(w,h)/13,Math.sqrt(w*h/360))));
    }
  }
});
