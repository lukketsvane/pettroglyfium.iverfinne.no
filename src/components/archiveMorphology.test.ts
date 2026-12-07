import test from 'node:test';
import assert from 'node:assert/strict';
import { silhouetteDescriptor, silhouetteDistance, relatedArchiveGlyph } from './archiveMorphology';
import type { PetroglyphArchive } from '../audio/petroglyphLib';

test('silhouette distance ignores translation and uniform scale but distinguishes shape',()=>{
  const a=[[0,0,10,0,10,10,0,10]];
  const b=[[50,20,70,20,70,40,50,40]];
  const c=[[0,0,10,0,10,2,0,2]];
  const d=silhouetteDescriptor(a);
  assert.ok(silhouetteDistance(d,silhouetteDescriptor(b))<1e-6);
  assert.ok(silhouetteDistance(d,silhouetteDescriptor(c))>.3);
});

test('descendants are selected from actual archive neighbors, not synthetic outlines',()=>{
  const contours=[[[0,0,10,0,10,10,0,10]],[[0,0,9,0,9,10,0,10]],[[0,0,10,0,10,2,0,2]]];
  const archive={count:3,getGlyph:(i:number)=>({contours:contours[i]})} as unknown as PetroglyphArchive;
  assert.equal(relatedArchiveGlyph(archive,0,0),1);
});
