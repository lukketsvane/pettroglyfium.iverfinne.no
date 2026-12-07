import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeVjLayout, VJ_SCENES } from './vjScenes';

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
      for (const [u,v] of a.edges) assert.ok(u>=0 && v<a.nodes.length && u<v);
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
