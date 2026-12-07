import test from 'node:test';
import assert from 'node:assert/strict';
import { scratchMovement, scratchReleaseVelocity } from './scratchMotion';

test('slow motion has precise gain and fast flicks accelerate symmetrically', () => {
  const slow=scratchMovement(.003,.016);
  const fast=scratchMovement(.06,.016);
  assert.ok(Math.abs(slow.deltaSec-.0054)<1e-9);
  assert.ok(fast.deltaSec>.4 && fast.velocity<=72);
  assert.deepEqual(scratchMovement(-.06,.016),{deltaSec:-fast.deltaSec,velocity:-fast.velocity});
  assert.equal(scratchReleaseVelocity(60,.2),0);
  assert.ok(scratchReleaseVelocity(60,.02)>50);
});
