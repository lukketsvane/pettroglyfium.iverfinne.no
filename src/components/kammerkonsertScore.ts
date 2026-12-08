import type { PetroglyphArchive } from '../audio/petroglyphLib';
import type { ArchivePlacement } from './archiveViewMorph';
import type { PetroglyphSceneComposition } from '../types/mastering';
import { KAMMER_ANALYSIS } from '../audio/kammerkonsertAnalysis';

type Shape='chamber'|'dialogue'|'rosette'|'orbit'|'field'|'weave'|'lineage'|'branch'|'void';
type Cue={at:number;label:string;shape:Shape;count:number;blend:number;scale:number;composition:PetroglyphSceneComposition};
type Pose={key:number;x:number;y:number;size:number;rot:number;flip:boolean;shade:number};
type Pair={from:Pose;to:Pose;delay:number};
type EventFrame={at:number;steps:number[];cue:number;progress:number;mask:number};
export const KAMMER_CUES:Cue[]=[
  {"at":0,"label":"Opening","shape":"chamber","count":5,"blend":0,"scale":0.91,"composition":"vj_orbit"},
  {"at":11,"label":"Antiphony","shape":"dialogue","count":9,"blend":3,"scale":1,"composition":"vj_mirror"},
  {"at":19,"label":"First ensemble","shape":"rosette","count":19,"blend":1.8,"scale":1,"composition":"vj_triskelion"},
  {"at":32,"label":"Answer","shape":"orbit","count":13,"blend":3.2,"scale":0.93,"composition":"vj_orbit"},
  {"at":42,"label":"Expansion","shape":"field","count":28,"blend":2.6,"scale":1,"composition":"vj_phase_field"},
  {"at":51,"label":"Recession","shape":"dialogue","count":17,"blend":2.5,"scale":0.92,"composition":"vj_mirror"},
  {"at":59,"label":"Withdrawal","shape":"lineage","count":5,"blend":2.4,"scale":0.9,"composition":"vj_spiral"},
  {"at":64,"label":"Resonance","shape":"orbit","count":25,"blend":1.6,"scale":1,"composition":"vj_orbit"},
  {"at":74,"label":"Interlocking","shape":"weave","count":42,"blend":2.6,"scale":1,"composition":"vj_hex_weave"},
  {"at":80,"label":"Rest","shape":"chamber","count":5,"blend":2,"scale":0.85,"composition":"vj_orbit"},
  {"at":84,"label":"Return","shape":"dialogue","count":19,"blend":1.8,"scale":1,"composition":"vj_mirror"},
  {"at":93,"label":"Counterpoint","shape":"branch","count":31,"blend":3,"scale":1,"composition":"vj_tree"},
  {"at":101,"label":"First tutti","shape":"field","count":48,"blend":1.8,"scale":1,"composition":"vj_phase_field"},
  {"at":109,"label":"Restatement","shape":"rosette","count":25,"blend":2.7,"scale":1,"composition":"vj_triskelion"},
  {"at":118,"label":"Suspension","shape":"lineage","count":5,"blend":2,"scale":0.83,"composition":"vj_spiral"},
  {"at":128,"label":"Quiet chamber","shape":"chamber","count":3,"blend":3,"scale":0.72,"composition":"vj_orbit"},
  {"at":142,"label":"Emergence","shape":"dialogue","count":9,"blend":3.4,"scale":0.87,"composition":"vj_mirror"},
  {"at":153,"label":"Assembly","shape":"orbit","count":19,"blend":3,"scale":1,"composition":"vj_orbit"},
  {"at":163,"label":"Breath","shape":"lineage","count":3,"blend":1.7,"scale":0.75,"composition":"vj_spiral"},
  {"at":166,"label":"Renewal","shape":"rosette","count":31,"blend":1.5,"scale":1,"composition":"vj_triskelion"},
  {"at":175,"label":"Two ensembles","shape":"dialogue","count":27,"blend":2.8,"scale":1,"composition":"vj_mirror"},
  {"at":194,"label":"Full chamber","shape":"field","count":55,"blend":2.2,"scale":1,"composition":"vj_phase_field"},
  {"at":206,"label":"Sustained resonance","shape":"chamber","count":5,"blend":2,"scale":0.86,"composition":"vj_orbit"},
  {"at":224,"label":"Inner voices","shape":"lineage","count":7,"blend":3,"scale":0.87,"composition":"vj_spiral"},
  {"at":236,"label":"Cadence","shape":"dialogue","count":5,"blend":2.5,"scale":0.82,"composition":"vj_mirror"},
  {"at":241,"label":"Return of rhythm","shape":"orbit","count":25,"blend":1.8,"scale":1,"composition":"vj_orbit"},
  {"at":247,"label":"Tutti","shape":"weave","count":56,"blend":2.3,"scale":1,"composition":"vj_hex_weave"},
  {"at":260,"label":"First climax","shape":"field","count":84,"blend":1.7,"scale":1,"composition":"vj_phase_field"},
  {"at":268,"label":"Contraction","shape":"chamber","count":7,"blend":2.2,"scale":0.88,"composition":"vj_orbit"},
  {"at":275,"label":"Recurrence","shape":"rosette","count":33,"blend":1.5,"scale":1,"composition":"vj_triskelion"},
  {"at":291,"label":"Interlocking voices","shape":"branch","count":47,"blend":3.2,"scale":1,"composition":"vj_tree"},
  {"at":300,"label":"Rise","shape":"weave","count":65,"blend":2.6,"scale":1,"composition":"vj_hex_weave"},
  {"at":316,"label":"Release","shape":"dialogue","count":29,"blend":2.5,"scale":1,"composition":"vj_mirror"},
  {"at":327,"label":"Final culmination","shape":"rosette","count":73,"blend":1.6,"scale":1,"composition":"vj_triskelion"},
  {"at":334,"label":"The full field","shape":"field","count":105,"blend":2.2,"scale":1,"composition":"vj_phase_field"},
  {"at":344,"label":"Coda","shape":"lineage","count":9,"blend":2.1,"scale":0.9,"composition":"vj_spiral"},
  {"at":353,"label":"Last chamber","shape":"chamber","count":5,"blend":2.8,"scale":0.82,"composition":"vj_orbit"},
  {"at":365,"label":"Last forms","shape":"lineage","count":3,"blend":1.5,"scale":0.68,"composition":"vj_spiral"},
  {"at":367.2,"label":"Silence","shape":"void","count":0,"blend":0.8,"scale":1,"composition":"nn_monolith"}
];
export const KAMMER_WALKS:readonly (readonly number[])[]=[
  [4112,8750,3143,3771,1432,1919,1918,1201,916,870,7101,8770,918,1227,196,197,198,6820,6308,7731,5388,5389,1381,3453,3454,3415,8465,4792,9340,4296,3767,9059,3765,1018,8738,2016,8737,1815,2015,1813,904,3973,7780,36,8496,3594,6223,3968,9552,4217,4218,9554,4216,9570,9569,9567,8571,8570,4211,9965,3749,6226,6227,9959],
  [7755,3759,3760,911,4114,3421,2111,864,4862,9365,4860,9990,1558,8785,9985,9984,5049,5767,5765,7372,7097,2163,452,1565,6558,7130,6723,253,3524,6721,526,2467,2472,1299,518,2943,347,263,346,4172,3069,3068,1099,9114,9117,9115,1376,1095,345,348,4739,577,575,1375,8468,6719,6718,2941,349,2940,350,6473,6463,285],
  [847,1727,4240,5330,5327,9864,4463,7700,7964,7960,7961,7962,7963,5001,5927,7912,7687,7446,5898,4521,8031,5885,8032,5934,4616,5974,5980,6024,7879,6202,6203,4601,8937,8936,4092,4091,2284,2637,2638,8982,8983,3036,4173,6703,5602,5575,5576,5577,4170,5573,1215,6458,4748,6457,4171,9123,5609,9135,9136,4148,4150,9137,9089,9090],
  [6179,6054,6187,6186,2678,2676,3210,7882,8938,8939,8527,8518,7503,2690,6906,707,5889,4528,5891,5936,1673,6106,8147,8148,6963,1712,4496,6917,7453,7452,7983,2537,4484,4485,4486,8213,7813,8100,1718,1736,6943,6942,6944,6916,7979,6945,6956,6951,9710,9708,6907,7488,5938,7438,4555,6044,8177,8176,6046,7826,6047,6048,6042,8020],
  [7342,799,800,801,556,555,5382,1839,2317,2904,5179,7643,3135,3357,3766,2313,2314,8734,8733,8889,1556,1557,1555,433,4312,8768,6819,7341,7339,1159,7383,7384,1394,6363,1309,8334,128,6755,2203,2206,2207,3346,3033,9101,9102,6632,2430,1916,1915,6856,6865,8351,4722,6775,3343,3808,1976,3829,3509,6634,8353,1310,1311,572]
];

const clamp=(x:number,a=0,b=1)=>Math.max(a,Math.min(b,x));
const ease=(x:number)=>{const p=clamp(x);return p*p*p*(p*(6*p-15)+10);};
const TAU=2*Math.PI;
const band=(key:number)=>key%5;

function cueIndex(t:number):number{
  let lo=0,hi=KAMMER_CUES.length;
  while(lo<hi){const m=(lo+hi)>>>1;if(KAMMER_CUES[m].at<=t)lo=m+1;else hi=m;}
  return Math.max(0,lo-1);
}
export function getKammerCue(t:number):Cue{return KAMMER_CUES[cueIndex(t)];}

const bytes=Uint8Array.from(atob(KAMMER_ANALYSIS.data),c=>c.charCodeAt(0));
const events=new Map<number,number>();
for(let i=0;i<bytes.length;i+=4){
  const ms=Math.round(((bytes[i]*256+bytes[i+1])*KAMMER_ANALYSIS.eventStep+KAMMER_ANALYSIS.eventOffset)*1000);
  events.set(ms,(events.get(ms)??0)|bytes[i+2]);
}
for(const c of KAMMER_CUES){
  events.set(Math.round(c.at*1000),31);
  events.set(Math.round(Math.min(KAMMER_ANALYSIS.duration,c.at+c.blend)*1000),31);
}
events.set(Math.round(KAMMER_ANALYSIS.duration*1000),31);
const steps=[0,0,0,0,0];
export const KAMMER_FRAMES:EventFrame[]=[];
for(const [ms,mask] of Array.from(events).sort((a,b)=>a[0]-b[0])){
  const at=ms/1000,i=cueIndex(at),c=KAMMER_CUES[i];
  const progress=i===0||c.blend===0||ms>=Math.round((c.at+c.blend)*1000)?1:clamp((at-c.at)/c.blend);
  const prev=KAMMER_FRAMES.at(-1);
  const changing=prev!==undefined&&(prev.cue!==i||Math.abs(prev.progress-progress)>1e-8);
  if(prev)for(let b=0;b<5;b++)if(changing||(mask&(1<<b)))steps[b]++;
  KAMMER_FRAMES.push({at,steps:steps.slice(),cue:i,progress,mask});
}

export function getKammerEvent(t:number):EventFrame{
  let lo=0,hi=KAMMER_FRAMES.length;
  while(lo<hi){const m=(lo+hi)>>>1;if(KAMMER_FRAMES[m].at<=t)lo=m+1;else hi=m;}
  return KAMMER_FRAMES[Math.max(0,lo-1)];
}

function layout(c:Cue,w:number,h:number):Pose[]{
  const d=Math.min(w,h),cx=w/2,cy=h/2,vertical=h>=w,along=vertical?h:w;
  const nodes:Pose[]=[];
  const add=(x:number,y:number,size:number,rot=0,flip=false)=>nodes.push({key:-1,x:cx+x*c.scale,y:cy+y*c.scale,size:size*c.scale,rot,flip,shade:255});
  const ax=(u:number,v:number)=>vertical?[v,u]:[u,v];
  const polar=(r:number,a:number,size:number,rot=0)=>add(Math.cos(a)*r,Math.sin(a)*r,size,rot);
  const n=c.count;
  if(!n)return nodes;
  if(c.shape==='chamber'||c.shape==='orbit'||c.shape==='rosette'){
    const rings=n<=7?1:n<=25?2:n<=49?3:4;
    add(0,0,d*(rings===1?.30:rings===2?.21:.15));
    let remaining=n-1;
    const radii=Array.from({length:rings},(_,i)=>d*(rings===1?.33:.16+.28*i/(rings-1)));
    for(let r=0;r<rings;r++){
      const count=r===rings-1?remaining:Math.max(3,Math.round((n-1)*radii[r]/radii.reduce((a,b)=>a+b,0)));
      remaining-=count;
      const radius=radii[r];
      const gap=rings===1?.22*d:r===0?radius*.85:(radius-radii[r-1])*.84;
      const size=Math.min(gap,TAU*radius/Math.max(1,count)*.70);
      for(let j=0;j<count;j++){
        const angle=-Math.PI/2+j*TAU/count+(r%2)*Math.PI/count;
        polar(radius,angle,size,c.shape==='rosette'?angle+Math.PI/2:0);
      }
    }
  }else if(c.shape==='lineage'){
    const span=Math.min(along*.72,d*1.75);
    const gap=span/Math.max(1,n-1);
    for(let i=0;i<n;i++){
      const q=i/Math.max(1,n-1),[x,y]=ax((q-.5)*span,Math.sin(q*TAU*1.5)*d*.095);
      add(x,y,Math.min(d*(.31-.13*q),gap*.80),0);
    }
  }else if(c.shape==='dialogue'){
    add(0,0,d*.17);
    const each=Math.floor((n-1)/2),radius=Math.min(d*.27,along*.14);
    for(const side of [-1,1]){
      const [x,y]=ax(side*along*.225,0);
      add(x,y,Math.min(d*.23,radius*.85),0,side<0);
      for(let j=0;j<each-1;j++){
        const a=-Math.PI/2+j*TAU/Math.max(1,each-1),r=each>10?radius*(j%2===0?.72:1):radius;
        const size=Math.min(d*.13,TAU*r/Math.max(1,each-1)*.66);
        add(x+r*Math.cos(a),y+r*Math.sin(a),size,0,side<0);
      }
    }
  }else if(c.shape==='branch'){
    const levels=Math.ceil(Math.log2(n+1)),span=along*.72,across=(vertical?w:h)*.86;
    let remaining=n;
    for(let row=0;row<levels;row++){
      const count=Math.min(2**row,remaining);remaining-=count;
      for(let j=0;j<count;j++){
        const [x,y]=ax(span*(.5-row/Math.max(1,levels-1)),(j+.5-count/2)*across/count);
        add(x,y,Math.min(d*.30*Math.pow(.72,row),across/count*.76,span/Math.max(1,levels-1)*.77));
      }
    }
  }else{
    const cols=Math.max(3,Math.round(Math.sqrt(n*w/h))),rows=Math.ceil(n/cols);
    const cell=Math.min(w*.90/cols,h*.85/rows);
    for(let row=0,k=0;row<rows;row++){
      const count=Math.min(cols,n-k);
      for(let col=0;col<count;col++,k++){
        const offset=c.shape==='weave'?(row%2===0?-.18:.18)*cell:0;
        add((col-(count-1)/2)*cell+offset,(row-(rows-1)/2)*cell,cell*.71,0,(row+col)%2===1&&c.shape==='weave');
      }
    }
  }
  return nodes;
}

function nearest(n:Pose,list:Pose[]):Pose|undefined{
  let best:Pose|undefined,cost=Infinity;
  for(const p of list){const v=(n.x-p.x)**2+(n.y-p.y)**2+.18*(n.size-p.size)**2;if(v<cost){cost=v;best=p;}}
  return best;
}
let lastW=0,lastH=0,layouts:Pose[][]=[],pairs:Pair[][]=[];
function prepare(w:number,h:number):void{
  if(w===lastW&&h===lastH&&layouts.length)return;
  lastW=w;lastH=h;layouts=[];pairs=[];
  let id=0;
  for(const cue of KAMMER_CUES){
    const prev=layouts.at(-1)??[],next=layout(cue,w,h),links:Pair[]=[];
    const candidates:{i:number;j:number;cost:number}[]=[];
    for(let i=0;i<prev.length;i++)for(let j=0;j<next.length;j++){
      const a=prev[i],b=next[j];
      candidates.push({i,j,cost:(a.x-b.x)**2+(a.y-b.y)**2+.18*(a.size-b.size)**2});
    }
    candidates.sort((a,b)=>a.cost-b.cost||a.i-b.i||a.j-b.j);
    const usedA=new Set<number>(),usedB=new Set<number>();
    for(const {i,j} of candidates){
      if(usedA.has(i)||usedB.has(j))continue;
      const a=prev[i],b=next[j];b.key=a.key;b.flip=a.flip;
      links.push({from:a,to:b,delay:(a.key%7)*.015});
      usedA.add(i);usedB.add(j);
      if(usedA.size===Math.min(prev.length,next.length))break;
    }
    for(let j=0;j<next.length;j++)if(!usedB.has(j)){
      const b=next[j],a=nearest(b,prev);b.key=id++;
      if(a)b.flip=a.flip;
      links.push({from:{...b,x:a?.x??w/2,y:a?.y??h/2,size:0,rot:a?.rot??b.rot},to:b,delay:(b.key%7)*.025});
    }
    for(let i=0;i<prev.length;i++)if(!usedA.has(i)){
      const a=prev[i],b=nearest(a,next);
      links.push({from:a,to:{...a,x:b?.x??w/2,y:b?.y??h/2,size:0,rot:b?.rot??a.rot},delay:(a.key%7)*.02});
    }
    layouts.push(next.sort((a,b)=>a.key-b.key));pairs.push(links);
  }
}

export function kammerGlyphIndex(key:number,step:number,layoutStep=0):number{
  const walk=KAMMER_WALKS[band(key)],period=2*(walk.length-1);
  const i=((Math.floor(key/5)*7+step+layoutStep)%period+period)%period;
  return walk[i<walk.length?i:period-i];
}

export type KammerForm=Pose&{index:number;voice:number};

export function makeKammerFrame(t:number,w:number,h:number,layoutStep=5):KammerForm[]{
  prepare(w,h);
  const frame=getKammerEvent(t);
  let nodes:Pose[];
  if(frame.progress>=1)nodes=layouts[frame.cue];
  else{
    nodes=[];
    for(const {from:a,to:b,delay} of pairs[frame.cue]){
      const p=ease((frame.progress-delay)/(1-delay)),size=a.size+(b.size-a.size)*p;
      if(size<.35)continue;
      const turn=((b.rot-a.rot+3*Math.PI)%TAU+TAU)%TAU-Math.PI;
      nodes.push({...b,x:a.x+(b.x-a.x)*p,y:a.y+(b.y-a.y)*p,size,rot:a.rot+turn*p,flip:a.flip});
    }
  }
  const spread=ease((layoutStep-5)/19),vertical=h>=w,long=vertical?h:w,lane=long*.9/5;
  return nodes.map(n=>{
    const voice=band(n.key),axis=long/2+(2-voice)*lane;
    const lx=vertical?n.x:axis+(n.x-w/2)/Math.max(1,w/2)*lane*.31;
    const ly=vertical?axis+(n.y-h/2)/Math.max(1,h/2)*lane*.31:n.y;
    return {...n,voice,index:kammerGlyphIndex(n.key,frame.steps[voice],layoutStep),
      x:n.x+(lx-n.x)*spread,y:n.y+(ly-n.y)*spread,size:n.size+(Math.min(n.size,lane*.44)-n.size)*spread};
  }).sort((a,b)=>a.key-b.key);
}

export function kammerPlacements(archive:PetroglyphArchive,t:number,w:number,h:number,layoutStep:number):ArchivePlacement[]{
  return makeKammerFrame(t,w,h,layoutStep).map(n=>({...n,glyph:archive.getGlyph(n.index)}));
}
