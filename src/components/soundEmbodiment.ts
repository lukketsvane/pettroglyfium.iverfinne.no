import type { RhythmSyncState } from '../types/mastering';
import { FRAKTAL_VOICES } from '../audio/fraktalVoices';
import type { ArchivePlacement } from './archiveViewMorph';
import { smooth, type SoundStructure } from '../audio/audioStructure';

export const DEFAULT_SOUND_SEPARATION=.22;
export const VOICE_COUNT=5;
export type SoundVoice={energy:number;phase:number;step:number;attack:number};
const limit=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const ease=(x:number)=>{const p=limit(x,0,1);return p*p*(3-2*p);};
const travelTimes=[.18,.23,.12,.24,.085];
const releaseTimes=[.22,.26,.14,.24,.095];
const bytes=Uint8Array.from(atob(FRAKTAL_VOICES.data),c=>c.charCodeAt(0));
const envelopes:number[][]=Array.from({length:VOICE_COUNT},()=>[]);
const phases:number[][]=Array.from({length:VOICE_COUNT},()=>[0]);
const onsets:number[][]=Array.from({length:VOICE_COUNT},()=>[]);
for(let i=0;i<FRAKTAL_VOICES.energyFrames;i++){
  const a=bytes[i*3],b=bytes[i*3+1],c=bytes[i*3+2];
  const values=[a&15,b>>4,b&15,c>>4,c&15];
  for(let band=0;band<VOICE_COUNT;band++)envelopes[band].push(values[band]/15);
}
for(let band=0;band<VOICE_COUNT;band++){
  const e=envelopes[band],p=phases[band];
  for(let i=0;i<e.length;i++)p.push(p[i]+FRAKTAL_VOICES.energyStep*(e[i]+(e[i+1]??e[i]))*.5);
}
for(let i=FRAKTAL_VOICES.energyFrames*3;i<bytes.length;i+=3){
  const at=(bytes[i]*256+bytes[i+1])*FRAKTAL_VOICES.eventStep,mask=bytes[i+2];
  for(let band=0;band<VOICE_COUNT;band++)if(mask&(1<<band))onsets[band].push(at);
}
const upperBound=(values:number[],t:number)=>{
  let lo=0,hi=values.length;
  while(lo<hi){const m=(lo+hi)>>>1;if(values[m]<=t)lo=m+1;else hi=m;}
  return lo;
};
export function soundVoiceForKey(key:number):number {
  return ((key%VOICE_COUNT)+VOICE_COUNT)%VOICE_COUNT;
}
export function measuredSoundVoices(time:number):SoundVoice[]{
  const t=limit(time,0,FRAKTAL_VOICES.duration),p=t/FRAKTAL_VOICES.energyStep;
  return envelopes.map((e,band)=>{
    const i=Math.min(e.length-1,Math.floor(p)),f=limit(p-i,0,1),a=e[i],b=e[Math.min(e.length-1,i+1)];
    const event=onsets[band],count=upperBound(event,t),travel=travelTimes[band],release=releaseTimes[band];
    let step=count,attack=0;
    for(let j=count-1;j>=0;j--){
      const age=t-event[j];
      if(age>Math.max(travel,release))break;
      step-=1-ease(age/travel);
      const impulse=ease(age/.024)*(1-ease((age-.024)/(release-.024)));
      attack=Math.max(attack,impulse);
    }
    return {energy:a+(b-a)*f,phase:phases[band][i]+FRAKTAL_VOICES.energyStep*(a*f+.5*(b-a)*f*f),step,attack};
  });
}

export class LiveSoundVoices {
  private voices:SoundVoice[]=Array.from({length:VOICE_COUNT},()=>({energy:0,phase:0,step:0,attack:0}));
  private target:number[]=[0,0,0,0,0];
  private counts:number[]=[0,0,0,0,0];
  private track='';
  read(r:RhythmSyncState,dt:number,playing:boolean,track:string):SoundVoice[]{
    const counters=[r.kickCount,r.bassCount,r.snareCount,r.melodyCount,r.hatCount];
    if(track!==this.track){
      this.track=track;this.counts=counters.slice();this.target=[0,0,0,0,0];
      this.voices=Array.from({length:VOICE_COUNT},()=>({energy:0,phase:0,step:0,attack:0}));
    }
    if(!playing)return this.voices;
    const e=[r.kickEnv,r.bassEnv,r.snareEnv,r.vocalEnv,r.hatEnv],hits=[r.kickHit,r.bassHit,r.snareHit,r.melodyHit,r.hatHit];
    for(let i=0;i<VOICE_COUNT;i++){
      const v=this.voices[i],energy=limit(e[i]||0,0,1),hit=limit(hits[i]||0,0,1);
      this.target[i]+=Math.max(0,Math.min(4,counters[i]-this.counts[i]));
      this.counts[i]=counters[i];
      const a=1-Math.exp(-dt/(energy>v.energy?.045:.16));
      v.energy+=(energy-v.energy)*a;
      v.attack+=(hit-v.attack)*(1-Math.exp(-dt/(hit>v.attack?.025:releaseTimes[i]*.38)));
      if(v.energy>.012)v.phase+=dt*(v.energy-.012);
      v.step+=(this.target[i]-v.step)*(1-Math.exp(-dt/travelTimes[i]*3));
    }
    return this.voices;
  }
}

export function soundLaneCenter(band:number,w:number,h:number):{x:number;y:number;span:number} {
  const vertical=h>=w,long=vertical?h:w,span=long*.9/VOICE_COUNT;
  const axis=long/2+(2-band)*span;
  return {x:vertical?w/2:axis,y:vertical?axis:h/2,span};
}

export function embodySound<T extends {key:number;x:number;y:number;size:number;rot:number}>(n:T,band:number,voice:SoundVoice,w:number,h:number,separation:number,reactivity:number):T {
  const s=ease(separation),d=Math.min(w,h),vertical=h>=w,cx=w/2,cy=h/2;
  const lane=soundLaneCenter(band,w,h);
  const u=(n.x-cx)/Math.max(1,w/2),v=(n.y-cy)/Math.max(1,h/2);
  const lx=lane.x+(vertical?u*w*.43:u*lane.span*.34);
  const ly=lane.y+(vertical?v*lane.span*.34:v*h*.43);
  const x=n.x+(lx-n.x)*s,y=n.y+(ly-n.y)*s;
  const size=n.size+(Math.min(n.size,lane.span*.48)-n.size)*s;
  const amount=limit(reactivity,.4,2.4)*.78;
  const distance=Math.hypot(x-(cx+(lane.x-cx)*s),y-(cy+(lane.y-cy)*s));
  const rx=distance>1?(x-(cx+(lane.x-cx)*s))/distance:0;
  const ry=distance>1?(y-(cy+(lane.y-cy)*s))/distance:-1;
  const unit=Math.min(d*.085,lane.span*.22+(1-s)*d*.045);
  const side=n.key%2===0?1:-1;
  const group=(Math.abs(n.key)%7)*.42;
  const {phase,step,attack,energy}=voice;
  let dx=0,dy=0,rot=0;
  if(band===0){
    const displacement=unit*(.76*attack+.24*energy);
    dx=rx*displacement;dy=ry*displacement;
    rot=side*.06*attack;
  }else if(band===1){
    const angle=phase*.62+step*.16;
    dx=unit*.67*Math.sin(angle);dy=unit*.36*(Math.cos(angle)-1);
    rot=.24*Math.sin(angle)+side*.12*attack;
  }else if(band===2){
    const alternating=Math.sin(Math.PI*step/2);
    dx=unit*.75*side*alternating;dy=unit*.20*attack;
    rot=side*(.36*alternating+.13*attack);
  }else if(band===3){
    const angle=phase*1.9+step*.12;
    dx=unit*.57*(Math.sin(angle+group)-Math.sin(group));
    dy=unit*.61*(Math.cos(angle+group)-Math.cos(group));
    rot=.38*(Math.sin(angle+group)-Math.sin(group));
  }else{
    const alternate=Math.sin(Math.PI*step/2),q=step*.31;
    dx=unit*.24*side*alternate;dy=unit*.32*(Math.cos(q+group)-Math.cos(group));
    rot=side*.65*alternate+.10*attack;
  }
  return {...n,x:x+dx*amount,y:y+dy*amount,size,rot:n.rot+rot*amount};
}

export function embodyPlacements(nodes:ArchivePlacement[],voices:SoundVoice[],w:number,h:number,separation:number,reactivity:number):ArchivePlacement[]{
  return nodes.map(n=>{
    const band=soundVoiceForKey(n.key);
    return embodySound(n,band,voices[band],w,h,separation,reactivity);
  });
}

const measuredStructures:SoundStructure[]=[];
const globalEnergy=Array.from({length:FRAKTAL_VOICES.energyFrames},(_,i)=>(bytes[i*3]>>4)/15);
for(let i=0;i<globalEnergy.length;i++){
  const t=i*FRAKTAL_VOICES.energyStep;
  const events=onsets.map(b=>b.slice(upperBound(b,t-3),upperBound(b,t+2)));
  const groups=[
    [...new Set([...events[0],...events[1]])],
    [...new Set([...events[2],...events[3]])],
    events[4]
  ];
  const pairSupport:number[]=[];
  for(let j=0;j<groups.length;j++)for(let k=j+1;k<groups.length;k++){
    const a=groups[j].filter(x=>!groups[k].some(y=>Math.abs(x-y)<.07)).length;
    const b=groups[k].filter(x=>!groups[j].some(y=>Math.abs(x-y)<.07)).length;
    pairSupport.push(smooth(Math.min(a,b)/5));
  }
  const contrast=.65*Math.max(...pairSupport)+.35*pairSupport.reduce((a,b)=>a+b,0)/pairSupport.length;
  const rate=smooth((new Set(groups.flat()).size-5)/25);
  const level=globalEnergy[i];
  const local=globalEnergy.slice(Math.max(0,i-10),Math.min(globalEnergy.length,i+11));
  const localLevel=local.reduce((s,v)=>s+v,0)/Math.max(1,local.length);
  const complexity=smooth((localLevel-.10)/.58)*(.78*contrast+.22*rate);
  const support=envelopes.map((e,b)=>smooth((e[i]-.025)/.48)*(.45+.55*smooth(events[b].length/7)));
  measuredStructures.push({activity:smooth((level-.015)/.12),level,pitch:0,articulation:0,complexity,support});
}

export function measuredSoundStructure(time:number):SoundStructure {
  const p=limit(time/FRAKTAL_VOICES.energyStep,0,measuredStructures.length-1);
  const i=Math.floor(p),a=measuredStructures[i],b=measuredStructures[Math.min(i+1,measuredStructures.length-1)],f=p-i;
  const mix=(a:number,b:number)=>a+(b-a)*f;
  const voices=measuredSoundVoices(time);
  return {activity:mix(a.activity,b.activity),level:mix(a.level,b.level),
    pitch:limit((voices[3].energy-voices[1].energy)*.7,-1,1),
    articulation:Math.max(...voices.map(v=>v.attack))*mix(a.activity,b.activity),
    complexity:mix(a.complexity,b.complexity),support:a.support.map((v,j)=>mix(v,b.support[j]))};
}
