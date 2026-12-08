import test from 'node:test';
import assert from 'node:assert/strict';
import { FRAKTAL_VOICES } from '../audio/fraktalVoices';
import { measuredSoundVoices, measuredSoundFrames, embodySound, soundLaneCenter, soundVoiceForKey } from './soundEmbodiment';

test('measured voices are independent, repeatable and continuous at the detected events',()=>{
  assert.equal(FRAKTAL_VOICES.duration,438);
  assert.equal(FRAKTAL_VOICES.eventCount,3635);
  assert.deepEqual(measuredSoundVoices(438).map(v=>Math.round(v.step)),[1054,1241,1199,973,825]);
  const a=measuredSoundVoices(127.5);
  measuredSoundVoices(21);
  assert.deepEqual(measuredSoundVoices(127.5),a);
  assert.equal(new Set(a.map(v=>v.phase)).size,5);
  for(let t=1;t<437;t+=.04){
    const a=measuredSoundVoices(t-.00001),b=measuredSoundVoices(t+.00001);
    for(let i=0;i<5;i++){
      assert.ok(b[i].step>=a[i].step-1e-8);
      assert.ok(Math.abs(a[i].step-b[i].step)<.005);
      assert.ok(Math.abs(a[i].attack-b[i].attack)<.005);
    }
  }
});

test('vertical separation unfolds voices into ordered lanes, without distorting their geometry',()=>{
  for(const [w,h] of [[390,844],[844,390],[1920,1080]]){
    const n={key:1,x:w/2,y:h/2,size:34,rot:0,shade:255,flip:false};
    const v={energy:0,phase:0,step:0,attack:0};
    for(let b=0;b<5;b++){
      assert.deepEqual(embodySound(n,b,v,w,h,0,1),n);
      const m=embodySound(n,b,v,w,h,1,1),lane=soundLaneCenter(b,w,h);
      assert.equal(m.x,lane.x);assert.equal(m.y,lane.y);
      assert.equal(m.shade,n.shade);assert.equal(m.flip,n.flip);assert.ok(m.size>0);
      assert.equal(soundVoiceForKey(b-10),b);
    }
  }
});

test('audio envelopes never translate or rotate the same form',()=>{
  const n={key:4,x:195,y:422,size:34,rot:.2};
  const v={energy:.7,phase:.65,step:1,attack:.8};
  for(let b=0;b<5;b++)assert.deepEqual(embodySound(n,b,v,390,844,0,1),n);
  assert.deepEqual(measuredSoundFrames(438).map(v=>v.frame),[1054,1241,1199,973,825]);
  for(let t=0;t<438;t+=.041){
    const a=measuredSoundFrames(t);
    const b=measuredSoundFrames(t+.001);
    for(let i=0;i<5;i++){
      assert.ok(a[i].at<=t);
      if(a[i].frame===b[i].frame)assert.equal(a[i].at,b[i].at);
    }
  }
});
