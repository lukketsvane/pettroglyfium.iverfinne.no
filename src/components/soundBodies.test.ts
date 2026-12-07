import test from 'node:test';
import assert from 'node:assert/strict';
import { measureSignal, SoundStructureTracker, quietStructure } from '../audio/audioStructure';
import { measuredSoundStructure, measuredSoundVoices } from './soundEmbodiment';
import { makeSoundBodies, soundBodyBudget } from './soundBodies';
import type { PetroglyphArchive, BuiltGlyph } from '../audio/petroglyphLib';

const glyph:BuiltGlyph={path:{} as Path2D,contours:[[0,0,50,0,50,100,0,100]],segments:[]};
const archive={count:3,allRich:Uint32Array.of(0,1,2),getGlyph:()=>glyph} as unknown as PetroglyphArchive;
const voices=Array.from({length:5},()=>({energy:.8,phase:1,step:1,attack:.7}));

test('single coherent speech syllables never create an ensemble',()=>{
  const tracker=new SoundStructureTracker();
  let s=quietStructure();
  let max=0;
  for(let i=0;i<1800;i++){
    const t=i/30;
    const envelope=Math.max(0,Math.sin(t*13+Math.sin(t*2.3)*1.8))*(.5+.5*Math.sin(t*.7));
    const voiced=i%17<14;
    const rms=.08*envelope;
    const proportions=voiced?[.18,.69,.48,.28,.10]:[0,.08,.25,.5,.62];
    s=tracker.update({rms,bands:proportions.map(x=>rms*x),pitch:voiced?95+45*Math.sin(t*2):0,periodicity:voiced?.91:.12},t,'voice');
    max=Math.max(max,s.complexity);
    assert.equal(makeSoundBodies(archive,[],s,voices,390,844,1,1,1,false).length,1);
  }
  assert.equal(max,0);
  for(let i=0;i<30;i++)s=tracker.update({rms:0,bands:[0,0,0,0,0],pitch:0,periodicity:0},60+i/30,'voice');
  const a=makeSoundBodies(archive,[],s,voices,390,844,1,1,1,false);
  assert.equal(s.activity,0);
  assert.deepEqual(a,makeSoundBodies(archive,[],quietStructure(),voices,390,844,0,1,1,false));
});

test('distinct recurring low pulses and independent upper attacks permit an ensemble',()=>{
  const tracker=new SoundStructureTracker();
  let s=quietStructure(),max=0;
  for(let i=0;i<660;i++){
    const t=i/30,k=i%15===0,u=i%15===7;
    const bands=[k?.11:.003,k?.045:.003,.008,u?.080:.006,u?.040:.002];
    s=tracker.update({rms:Math.hypot(...bands),bands,pitch:k?50:160,periodicity:.3},t,'music');
    max=Math.max(max,s.complexity);
  }
  assert.ok(max>.6,'complexity '+max);
  assert.ok(soundBodyBudget(s,false)>2);
  assert.ok(makeSoundBodies(archive,[],s,voices,390,844,.7,1,1,false).length>1);
  assert.ok(makeSoundBodies(archive,[],s,voices,390,844,.7,1,1,false).length<=11);
  assert.equal(tracker.standby('next').complexity,0);
});

test('pitch measurement uses actual PCM and spectral power',()=>{
  const sr=48000,wave=Float32Array.from({length:2048},(_,i)=>.1*Math.sin(i*2*Math.PI*150/sr));
  const db=new Float32Array(1024).fill(-Infinity);db[6]=-30;db[13]=-40;
  const f=measureSignal(db,wave,sr);
  assert.ok(Math.abs(f.pitch-150)<5);
  assert.ok(f.periodicity>.9);
  assert.ok(f.bands[1]>f.bands[2]);
  assert.ok(f.rms>.06);
});

test('the measured score is restrained, deterministic and retains its true blackout',()=>{
  const quiet=measuredSoundStructure(245);
  assert.ok(quiet.complexity<.15);
  const active=Array.from({length:438},(_,t)=>measuredSoundStructure(t));
  assert.ok(Math.max(...active.map(s=>s.complexity))>.55);
  assert.ok(active.every(s=>soundBodyBudget(s,true)<=36));
  const a=measuredSoundStructure(164.7);measuredSoundStructure(12);
  assert.deepEqual(a,measuredSoundStructure(164.7));
  assert.deepEqual(makeSoundBodies(archive,[],a,measuredSoundVoices(164.7),390,844,1,1,1,true),[]);
});
