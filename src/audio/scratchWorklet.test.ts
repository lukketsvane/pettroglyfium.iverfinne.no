import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('scratch worklet reads original PCM forwards and backwards, stops at rest, and fades on release', () => {
  const source=readFileSync(new URL('../../public/scratch-worklet.js',import.meta.url),'utf8');
  let Processor: any;
  class MockProcessor { port = {onmessage: null as any,postMessage() {}}; }
  new Function('AudioWorkletProcessor','sampleRate','registerProcessor',source)(MockProcessor,48000,(_name:string,ctor:any)=>Processor=ctor);
  const p = new Processor();
  const signal=Int16Array.from({length:32000},(_,i)=>Math.round(Math.sin(i*.08)*24000));
  const send=(data:any)=>p.port.onmessage({data});
  const block=()=>{const output=[[new Float32Array(128),new Float32Array(128)]];p.process([],output);return output[0];};
  send({type:'load',rate:32000,channels:[signal]});
  send({type:'start',seconds:.5});
  send({type:'move',seconds:.6,interval:.016});
  let last=p.position, peak=0;
  for(let i=0;i<6;i++){const out=block();assert.ok(p.position>=last);last=p.position;peak=Math.max(peak,...out[0].map(Math.abs));}
  assert.equal(p.position,19200);
  assert.ok(peak>.1);
  send({type:'move',seconds:.4,interval:.016});
  last=p.position;
  for(let i=0;i<6;i++){block();assert.ok(p.position<=last);last=p.position;}
  assert.equal(p.position,12800);
  for(let i=0;i<3;i++) block();
  assert.ok(block()[0].every(v=>v===0));
  send({type:'move',seconds:.5,interval:.016});block();
  send({type:'stop'});for(let i=0;i<3;i++) block();
  assert.ok(block()[0].every(v=>v===0));
});

test('inertial scratch travels in either direction, decelerates and is interruptible', () => {
  const source=readFileSync(new URL('../../public/scratch-worklet.js',import.meta.url),'utf8');
  let Processor: any;
  const messages: any[] = [];
  class MockProcessor { port = {onmessage: null as any,postMessage(message:any) { messages.push(message); }}; }
  new Function('AudioWorkletProcessor','sampleRate','registerProcessor',source)(MockProcessor,48000,(_name:string,ctor:any)=>Processor=ctor);
  const p = new Processor();
  const signal=Int16Array.from({length:320000},(_,i)=>Math.round(Math.sin(i*.08)*24000));
  const send=(data:any)=>p.port.onmessage({data});
  const block=()=>{const output=[[new Float32Array(128),new Float32Array(128)]];p.process([],output);return output[0];};
  send({type:'load',rate:32000,channels:[signal]});
  for (const sign of [-1,1]) {
    send({type:'start',seconds:5});
    send({type:'coast',velocity:sign*8,friction:3.4,serial:1});
    let previous=p.position, speed=Infinity, peak=0;
    for(let i=0;i<550 && p.coasting;i++){
      const out=block();
      const step=sign*(p.position-previous);
      assert.ok(step>=0 && step<=speed+1e-6);
      speed=step;previous=p.position;peak=Math.max(peak,...out[0].map(Math.abs));
    }
    assert.ok(Math.abs(p.position/32000-5)>2);
    assert.ok(peak>.1);
    assert.ok(messages.some(m=>m.type==='coast-end'));
    assert.equal(p.coasting,false);
  }
  send({type:'start',seconds:5});
  send({type:'coast',velocity:8,friction:3.4,serial:2});block();
  send({type:'move',seconds:4.9,interval:.016,serial:3});
  for(let i=0;i<6;i++) block();
  assert.equal(p.coasting,false);
  assert.equal(p.position,156800);
});
