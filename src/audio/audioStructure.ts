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

let hpWaveScratch = new Float32Array(2048);
const rawCorrScratch = new Float32Array(256);
const hpCorrScratch = new Float32Array(256);
const combCandFreqs = Float32Array.from({ length: 48 }, (_, i) => 150 * Math.pow(950 / 150, i / 47));
let outAcPitch = 0;
let outAcPer = 0;
let outCombHz = 0;
let outCombPer = 0;

function runAutocorr(
  buf: Float32Array,
  stride: number,
  len: number,
  sr: number,
  minHz: number,
  maxHz: number,
  meanOffset: number,
  startIdx: number,
  corrScratch: Float32Array
): void {
  outAcPitch = 0;
  outAcPer = 0;
  const min = Math.max(2, Math.floor(sr / maxHz));
  const max = Math.min(Math.floor(sr / minHz), Math.floor((len - startIdx) * 0.47));
  const span = max - min + 3;
  if (max <= min || span > corrScratch.length) return;

  let best = 0;
  for (let idx = 0; idx < span; idx++) {
    const lag = min - 1 + idx;
    let xy = 0;
    let xx = 0;
    let yy = 0;
    for (let i = startIdx; i < len - lag; i++) {
      const a = buf[i * stride] - meanOffset;
      const b = buf[(i + lag) * stride] - meanOffset;
      xy += a * b;
      xx += a * a;
      yy += b * b;
    }
    const c = xy / Math.sqrt(Math.max(1e-16, xx * yy));
    corrScratch[idx] = c;
    if (c > best) best = c;
  }

  for (let j = 1; j < span - 1; j++) {
    const v = corrScratch[j];
    if (v < Math.max(0.64, best * 0.9) || v < corrScratch[j - 1] || v < corrScratch[j + 1]) continue;
    const denom = Math.min(-1e-7, corrScratch[j - 1] - 2 * v + corrScratch[j + 1]);
    const fraction = (0.5 * (corrScratch[j - 1] - corrScratch[j + 1])) / denom;
    outAcPitch = sr / (min - 1 + j + clamp(fraction, -0.5, 0.5));
    outAcPer = v;
    return;
  }
}

function sampleDbAmp(db: Float32Array, hz: number, binHz: number, maxAmp: number): number {
  const binF = hz / binHz;
  const b0 = Math.floor(binF);
  if (b0 < 1 || b0 >= db.length) return 0;
  const b1 = Math.min(db.length - 1, b0 + 1);
  const frac = binF - b0;
  const a0 = Number.isFinite(db[b0]) ? Math.pow(10, db[b0] / 20) / maxAmp : 0;
  const a1 = Number.isFinite(db[b1]) ? Math.pow(10, db[b1] / 20) / maxAmp : 0;
  return a0 + (a1 - a0) * frac;
}

function runHarmonicCombDb(db: Float32Array, binHz: number, nyquist: number): void {
  outCombHz = 0;
  outCombPer = 0;
  let maxAmp = 0;
  for (let i = 1; i < db.length; i++) {
    if (!Number.isFinite(db[i])) continue;
    const hz = i * binHz;
    if (hz < 120 || hz > 4000) continue;
    const a = Math.pow(10, db[i] / 20);
    if (a > maxAmp) maxAmp = a;
  }
  if (maxAmp <= 1e-6) return;

  let bestScore = 0;
  for (let i = 0; i < combCandFreqs.length; i++) {
    const f0 = combCandFreqs[i];
    if (f0 >= nyquist) break;
    const e1 = sampleDbAmp(db, f0, binHz, maxAmp);
    const e2 = f0 * 2 < nyquist ? sampleDbAmp(db, f0 * 2, binHz, maxAmp) : 0;
    const e3 = f0 * 3 < nyquist ? sampleDbAmp(db, f0 * 3, binHz, maxAmp) : 0;
    const e4 = f0 * 4 < nyquist ? sampleDbAmp(db, f0 * 4, binHz, maxAmp) : 0;
    const v1 = f0 * 1.5 < nyquist ? sampleDbAmp(db, f0 * 1.5, binHz, maxAmp) : 0;
    const v2 = f0 * 2.5 < nyquist ? sampleDbAmp(db, f0 * 2.5, binHz, maxAmp) : 0;
    const v3 = f0 * 3.5 < nyquist ? sampleDbAmp(db, f0 * 3.5, binHz, maxAmp) : 0;
    const pos = e1 + 0.65 * e2 + 0.45 * e3 + 0.3 * e4;
    const score = pos - 0.45 * (v1 + v2 + v3);
    if (score > bestScore) {
      bestScore = score;
      outCombHz = f0;
      const vw = v1 + 0.65 * v2 + 0.45 * v3;
      outCombPer = clamp((pos - vw * 1.1) / Math.max(0.15, pos + vw), 0, 1);
    }
  }
}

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
    runAutocorr(wave, stride, len, sr, 65, 420, mean, 0, rawCorrScratch);
    const rawPitch = outAcPitch;
    const rawPer = outAcPer;

    if (hpWaveScratch.length < wave.length) {
      hpWaveScratch = new Float32Array(wave.length);
    }
    const hpAlpha = 1 / (1 + (2 * Math.PI * 145) / sampleRate);
    let hpPrevIn = wave.length > 0 ? wave[0] - mean : 0;
    let hpPrevOut = 0;
    hpWaveScratch[0] = 0;
    for (let i = 1; i < wave.length; i++) {
      const x = wave[i] - mean;
      hpPrevOut = hpAlpha * (hpPrevOut + x - hpPrevIn);
      hpPrevIn = x;
      hpWaveScratch[i] = hpPrevOut;
    }
    const hpStart = len > 96 ? Math.min(24, Math.floor(len * 0.08)) : 0;
    runAutocorr(hpWaveScratch, stride, len, sr, 145, 950, 0, hpStart, hpCorrScratch);
    const hpPitch = outAcPitch;
    const hpPer = outAcPer;

    runHarmonicCombDb(db, binHz, sampleRate * 0.5);
    const combHz = outCombHz;
    const combPer = outCombPer;

    const subShare = total > 0 ? power[0] / total : 0;
    const upperShare = total > 0 ? (power[2] + power[3]) / total : 0;

    if (subShare > 0.25 && upperShare > 0.08) {
      if (hpPer >= 0.64 && (hpPer > rawPer || rawPitch < 125)) {
        pitch = hpPitch;
        periodicity = hpPer;
      } else if (combPer >= 0.65 && combHz > 0 && rawPer < 0.64) {
        pitch = combHz;
        periodicity = combPer;
      } else {
        pitch = rawPitch;
        periodicity = rawPer;
      }
    } else if (rawPer >= 0.64) {
      pitch = rawPitch;
      periodicity = rawPer;
    } else if (hpPer >= 0.64) {
      pitch = hpPitch;
      periodicity = hpPer;
    } else if (combPer >= 0.68 && combHz > 0) {
      pitch = combHz;
      periodicity = combPer;
    } else {
      pitch = rawPitch;
      periodicity = rawPer;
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
