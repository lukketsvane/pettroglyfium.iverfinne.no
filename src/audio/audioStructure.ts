export type SignalFrame = { rms:number; bands:number[]; pitch:number; periodicity:number };
export type SoundStructure = {
  activity:number;
  level:number;
  pitch:number;
  articulation:number;
  complexity:number;
  support:number[];
};

const clamp=(x:number,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const smooth=(x:number)=>{const p=clamp(x);return p*p*(3-2*p);};
export const quietStructure=():SoundStructure=>({activity:0,level:0,pitch:0,articulation:0,complexity:0,support:[0,0,0,0,0]});

export function measureSignal(db:Float32Array,wave:Float32Array,sampleRate:number):SignalFrame {
  let mean=0;
  for(const x of wave)mean+=x/wave.length;
  let sum=0;
  for(const x of wave)sum+=(x-mean)**2;
  const rms=Math.sqrt(sum/Math.max(1,wave.length));
  const power=[0,0,0,0,0],binHz=sampleRate/(db.length*2);
  for(let i=1;i<db.length;i++){
    const hz=i*binHz;
    if(hz<25||hz>12000||!Number.isFinite(db[i]))continue;
    const band=hz<95?0:hz<250?1:hz<700?2:hz<2600?3:4;
    power[band]+=10**(db[i]/10);
  }
  const total=power.reduce((a,b)=>a+b,0);
  const bands=power.map(p=>total>0?rms*Math.sqrt(p/total):0);
  let pitch=0,periodicity=0;
  if(rms>.0015){
    const stride=Math.max(1,Math.floor(sampleRate/12000)),sr=sampleRate/stride;
    const len=Math.floor(wave.length/stride);
    const min=Math.max(2,Math.floor(sr/420)),max=Math.min(Math.floor(sr/65),Math.floor(len*.47));
    const correlations:number[]=[];
    for(let lag=min-1;lag<=max+1;lag++){
      let xy=0,xx=0,yy=0;
      for(let i=0;i<len-lag;i++){
        const a=wave[i*stride]-mean,b=wave[(i+lag)*stride]-mean;
        xy+=a*b;xx+=a*a;yy+=b*b;
      }
      correlations.push(xy/Math.sqrt(Math.max(1e-16,xx*yy)));
    }
    const best=Math.max(0,...correlations);
    for(let j=1;j<correlations.length-1;j++){
      const v=correlations[j];
      if(v<Math.max(.64,best*.90)||v<correlations[j-1]||v<correlations[j+1])continue;
      const fraction=.5*(correlations[j-1]-correlations[j+1])/Math.min(-1e-7,correlations[j-1]-2*v+correlations[j+1]);
      pitch=sr/(min-1+j+clamp(fraction,-.5,.5));periodicity=v;break;
    }
  }
  return {rms,bands,pitch,periodicity};
}

export function rhythmicRegularity(events:number[]):number {
  if(events.length<5)return 0;
  const gaps=events.slice(1).map((t,i)=>t-events[i]).filter(x=>x>=.16&&x<=1.6);
  if(gaps.length<4)return 0;
  const sorted=gaps.slice().sort((a,b)=>a-b),period=sorted[Math.floor(sorted.length/2)];
  const errors=gaps.map(g=>Math.abs(g/period-Math.max(1,Math.round(g/period))));
  return smooth((1-errors.reduce((a,b)=>a+b,0)/errors.length-.76)/.18);
}

export class SoundStructureTracker {
  private key:unknown=null;
  private last=-Infinity;
  private peak=.015;
  private baseline=[0,0,0,0,0];
  private previous=[0,0,0,0,0];
  private lastRms=0;
  private low:number[]=[];
  private upper:number[]=[];
  private state=quietStructure();
  private lastSignal=-Infinity;

  private reset(key:unknown){
    this.key=key;this.last=-Infinity;this.peak=.015;
    this.baseline=[0,0,0,0,0];this.previous=[0,0,0,0,0];this.lastRms=0;
    this.low=[];this.upper=[];this.state=quietStructure();this.lastSignal=-Infinity;
  }

  read(db:Float32Array,wave:Float32Array,sr:number,t:number,key:unknown):SoundStructure {
    if(key!==this.key)this.reset(key);
    if(t-this.last<.026)return this.state;
    return this.update(measureSignal(db,wave,sr),t,key);
  }

  update(f:SignalFrame,t:number,key:unknown):SoundStructure {
    if(key!==this.key)this.reset(key);
    const dt=clamp(t-this.last,.016,.12);
    this.last=t;
    this.peak=Math.max(f.rms,this.peak*Math.exp(-dt/12),.006);
    const signal=f.rms>Math.max(.0015,this.peak*.021);
    if(signal)this.lastSignal=t;
    const level=signal?clamp(Math.sqrt(f.rms/this.peak)):0;
    const flux=f.bands.map((v,i)=>Math.max(0,v-this.previous[i]));
    const lowFlux=flux[0]+flux[1],upperFlux=flux[2]+flux[3]+flux[4];
    const lowPower=f.bands[0]**2+f.bands[1]**2,totalPower=f.bands.reduce((s,v)=>s+v*v,0);
    const lowShare=lowPower/Math.max(1e-12,totalPower);
    const threshold=Math.max(.0015,this.peak*.045);
    const lowLevel=f.bands[0]+f.bands[1],lowBase=this.baseline[0]+this.baseline[1];
    const upperLevel=f.bands[2]+f.bands[3]+f.bands[4],upperBase=this.baseline[2]+this.baseline[3]+this.baseline[4];
    if(signal){
      if(lowFlux>threshold&&lowFlux>upperFlux*1.8&&lowShare>.58&&lowLevel>lowBase*1.28&&
        (f.periodicity<.72||lowShare>.90&&f.pitch<105)&&t-(this.low.at(-1)??-Infinity)>.155)this.low.push(t);
      if(upperFlux>threshold&&upperFlux>lowFlux*1.8&&upperLevel>upperBase*1.20&&
        t-(this.upper.at(-1)??-Infinity)>.115)this.upper.push(t);
    }
    this.low=this.low.filter(x=>t-x<=7);
    this.upper=this.upper.filter(x=>t-x<=7);
    const independentUpper=this.upper.filter(x=>!this.low.some(y=>Math.abs(x-y)<.10)).length;
    const independentLow=this.low.filter(x=>!this.upper.some(y=>Math.abs(x-y)<.10));
    const regularity=rhythmicRegularity(independentLow);
    const independent=smooth((independentUpper-2)/5)*regularity;
    const target=signal?independent:0;
    const s=this.state,blend=(a:number,b:number,tau:number)=>a+(b-a)*(1-Math.exp(-dt/tau));
    const attack=signal?clamp((f.rms-this.lastRms)/Math.max(.003,this.peak)*3.5):0;
    const pitch=f.periodicity>.64&&f.pitch>0?clamp(Math.log2(f.pitch/150),-1,1):s.pitch;
    let complexity=blend(s.complexity,target,target>s.complexity?1.05:.64);
    let activity=blend(s.activity,signal?1:0,signal?.035:.085);
    let actualLevel=blend(s.level,level,level>s.level?.055:.12);
    let articulation=blend(s.articulation,attack,attack>s.articulation?.025:.10);
    const support=f.bands.map((v,i)=>blend(s.support[i],signal?clamp(v/Math.max(.001,this.peak)*2):0,.16));
    if(t-this.lastSignal>.36){activity=0;actualLevel=0;articulation=0;}
    if(complexity<.001)complexity=0;
    this.previous=f.bands.slice();
    this.baseline=this.baseline.map((v,i)=>blend(v,f.bands[i],.21));
    this.lastRms=f.rms;
    this.state={activity,level:actualLevel,pitch:blend(s.pitch,pitch,.11),articulation,complexity,support};
    return this.state;
  }

  standby(key:unknown):SoundStructure {
    if(key!==this.key)this.reset(key);
    return this.state;
  }
}
