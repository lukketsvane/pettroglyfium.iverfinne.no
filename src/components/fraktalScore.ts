import { FRAKTAL_ANALYSIS } from '../audio/fraktalAnalysis';
import { drawGlyph } from './vjScenes';
import { relatedArchiveGlyph } from './archiveMorphology';
import type { ArchiveEmitter } from './archiveViewMorph';
import type { PetroglyphArchive } from '../audio/petroglyphLib';

export const FRAKTAL_CUES = [
  {"at":0,"label":"The first form","shape":"seed","density":1,"scale":0.92,"blend":0,"motion":0.08,"composition":"nn_monolith"},
  {"at":7.8,"label":"First multiplication","shape":"lineage","density":7,"scale":1,"blend":2.8,"motion":0.16,"composition":"vj_spiral"},
  {"at":19,"label":"Three voices","shape":"rosette","density":3,"scale":0.95,"blend":0.38,"motion":0.5,"composition":"vj_triskelion"},
  {"at":26.8,"label":"Withdrawal","shape":"lineage","density":11,"scale":0.82,"blend":1.25,"motion":0.14,"composition":"vj_spiral"},
  {"at":40,"label":"Echoes","shape":"orbit","density":1,"scale":0.88,"blend":4.4,"motion":0.23,"composition":"vj_orbit"},
  {"at":54,"label":"Assembly","shape":"field","density":104,"scale":1,"blend":0.62,"motion":0.74,"composition":"vj_phase_field"},
  {"at":68,"label":"Counterpoint","shape":"bands","density":144,"scale":1,"blend":2,"motion":0.82,"composition":"vj_traveling_bands"},
  {"at":78,"label":"First expansion","shape":"weave","density":224,"scale":1,"blend":0.3,"motion":1.1,"composition":"vj_hex_weave"},
  {"at":88,"label":"Afterimage","shape":"interference","density":128,"scale":0.92,"blend":1.6,"motion":0.45,"composition":"vj_density_interference"},
  {"at":105.8,"label":"Suspension","shape":"seed","density":1,"scale":0.62,"blend":2.2,"motion":0.08,"composition":"nn_monolith"},
  {"at":120,"label":"A second voice","shape":"lineage","density":9,"scale":0.74,"blend":4,"motion":0.16,"composition":"vj_spiral"},
  {"at":128,"label":"Propagation","shape":"tree","density":63,"scale":0.92,"blend":3.6,"motion":0.33,"composition":"vj_tree"},
  {"at":145.8,"label":"Reflection","shape":"mirror","density":4,"scale":0.94,"blend":0.48,"motion":0.7,"composition":"vj_mirror"},
  {"at":163.6,"label":"First culmination","shape":"field","density":288,"scale":1,"blend":0.34,"motion":1.12,"composition":"vj_phase_field"},
  {"at":174.2,"label":"Collapse","shape":"interference","density":115,"scale":0.91,"blend":1.25,"motion":0.33,"composition":"vj_density_interference"},
  {"at":183.8,"label":"Call","shape":"orbit","density":2,"scale":0.85,"blend":0.6,"motion":0.35,"composition":"vj_orbit"},
  {"at":191,"label":"Answer","shape":"rosette","density":6,"scale":0.93,"blend":0.42,"motion":0.45,"composition":"vj_triskelion"},
  {"at":198.4,"label":"Recursion","shape":"mirror","density":5,"scale":1,"blend":0.68,"motion":0.78,"composition":"vj_mirror"},
  {"at":217,"label":"Polyphony","shape":"bands","density":164,"scale":1,"blend":0.82,"motion":0.71,"composition":"vj_traveling_bands"},
  {"at":228.4,"label":"Fold","shape":"spiral","density":96,"scale":0.94,"blend":1.15,"motion":0.58,"composition":"fractal_spiral"},
  {"at":239.8,"label":"Contraction","shape":"seed","density":1,"scale":0.66,"blend":3.2,"motion":0.12,"composition":"nn_monolith"},
  {"at":243,"label":"Caesura","shape":"void","density":0,"scale":1,"blend":0.85,"motion":0,"composition":"nn_monolith"},
  {"at":250.2,"label":"Return","shape":"rosette","density":6,"scale":1,"blend":0.28,"motion":0.87,"composition":"vj_triskelion"},
  {"at":258.6,"label":"Division","shape":"orbit","density":3,"scale":1,"blend":0.85,"motion":0.69,"composition":"vj_orbit"},
  {"at":266.8,"label":"Interlocking","shape":"weave","density":154,"scale":1,"blend":0.66,"motion":0.8,"composition":"vj_hex_weave"},
  {"at":274.6,"label":"Collective","shape":"field","density":208,"scale":1,"blend":0.55,"motion":0.9,"composition":"vj_phase_field"},
  {"at":288,"label":"Fractal expansion","shape":"spiral","density":144,"scale":1,"blend":2.6,"motion":0.81,"composition":"fractal_spiral"},
  {"at":294.2,"label":"Counter-rotation","shape":"mirror","density":6,"scale":1,"blend":0.65,"motion":0.94,"composition":"vj_mirror"},
  {"at":302.6,"label":"Second culmination","shape":"weave","density":288,"scale":1,"blend":0.32,"motion":1.22,"composition":"vj_hex_weave"},
  {"at":314.4,"label":"Separation","shape":"interference","density":188,"scale":0.98,"blend":1.8,"motion":0.52,"composition":"vj_density_interference"},
  {"at":325.2,"label":"Quiet procession","shape":"lineage","density":19,"scale":0.9,"blend":1.8,"motion":0.26,"composition":"vj_spiral"},
  {"at":332.8,"label":"Recollection","shape":"tree","density":127,"scale":0.97,"blend":0.7,"motion":0.65,"composition":"vj_tree"},
  {"at":349.4,"label":"The returning figure","shape":"orbit","density":2,"scale":0.92,"blend":1.5,"motion":0.59,"composition":"vj_orbit"},
  {"at":358.2,"label":"Reassembly","shape":"rosette","density":8,"scale":1,"blend":0.35,"motion":1.04,"composition":"vj_triskelion"},
  {"at":373.2,"label":"Final collective","shape":"field","density":260,"scale":1,"blend":0.52,"motion":1.05,"composition":"vj_phase_field"},
  {"at":389.8,"label":"The field turns","shape":"bands","density":192,"scale":1,"blend":3,"motion":0.75,"composition":"vj_traveling_bands"},
  {"at":405.2,"label":"Release","shape":"mirror","density":4,"scale":0.91,"blend":1.4,"motion":0.44,"composition":"vj_mirror"},
  {"at":412.6,"label":"Last return","shape":"orbit","density":3,"scale":0.96,"blend":0.46,"motion":0.65,"composition":"vj_orbit"},
  {"at":422.4,"label":"Return to one","shape":"seed","density":1,"scale":0.78,"blend":4.2,"motion":0.1,"composition":"nn_monolith"},
  {"at":433.2,"label":"Silence","shape":"void","density":0,"scale":1,"blend":2.8,"motion":0,"composition":"nn_monolith"}
];

type Cue = typeof FRAKTAL_CUES[number];
type Form = {id:number;x:number;y:number;size:number;rot:number;shade:number;flip:boolean};
type ScorePair = {from:Form;to:Form;kind:'retain'|'birth'|'merge'};

const limit=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const TAU=2*Math.PI;
const data=Uint8Array.from(atob(FRAKTAL_ANALYSIS.data),c=>c.charCodeAt(0));
const energy:number[][]=[];
const phase=[0];
for(let i=0;i<FRAKTAL_ANALYSIS.energyFrames;i++){
  const a=data[i*2],b=data[i*2+1],row=[a>>4,a&15,b>>4,b&15].map(x=>x/15);
  energy.push(row);
  phase.push(phase[i]+FRAKTAL_ANALYSIS.energyStep*(row[1]*.62+row[2]*.28+row[3]*.1));
}
const events:number[]=[],counts=[[0,0,0]],lastTimes=[[-100,-100,-100]];
for(let i=FRAKTAL_ANALYSIS.energyFrames*2;i<data.length;i+=3){
  const at=(data[i]*256+data[i+1])*FRAKTAL_ANALYSIS.eventStep,mask=data[i+2];
  events.push(at);
  counts.push(counts[counts.length-1].map((v,j)=>v+((mask>>j)&1)));
  lastTimes.push(lastTimes[lastTimes.length-1].map((v,j)=>((mask>>j)&1)?at:v));
}
function upperBound(values:number[],t:number){
  let lo=0,hi=values.length;
  while(lo<hi){const m=(lo+hi)>>>1;if(values[m]<=t)lo=m+1;else hi=m;}
  return lo;
}
export function getFraktalCue(t:number):Cue{
  let lo=0,hi=FRAKTAL_CUES.length;
  while(lo<hi){const m=(lo+hi)>>>1;if(FRAKTAL_CUES[m].at<=t)lo=m+1;else hi=m;}
  return FRAKTAL_CUES[Math.max(0,lo-1)];
}
export function readFraktalAudio(t:number){
  t=limit(t,0,FRAKTAL_ANALYSIS.duration);
  const p=t/FRAKTAL_ANALYSIS.energyStep,i=Math.min(energy.length-1,Math.floor(p)),j=Math.min(energy.length-1,i+1),f=limit(p-i,0,1);
  const e=energy[i].map((v,k)=>v+(energy[j][k]-v)*f),n=upperBound(events,t);
  return {energy:e[0],low:e[1],mid:e[2],high:e[3],phase:phase[i]+(phase[i+1]-phase[i])*f,hits:lastTimes[n].map(v=>Math.exp(-Math.max(0,t-v)*11)),counts:counts[n]};
}
function makeLayout(c:Cue,w:number,h:number):Form[]{
  const d=Math.min(w,h),nodes:Form[]=[];
  const add=(x:number,y:number,size:number,rot=0,shade=255,flip=false)=>nodes.push({id:-1,x:w/2+x,y:h/2+y,size:size*c.scale,rot,shade,flip});
  const polar=(r:number,a:number,size:number,rot:number,shade=255,flip=false)=>add(Math.cos(a)*r,Math.sin(a)*r,size,rot,shade,flip);
  if(c.shape==='void')return nodes;
  if(c.shape==='seed')add(0,0,d*.57);
  else if(c.shape==='lineage'){
    const n=c.density,span=Math.min(h*.77,d*1.75);
    for(let i=0;i<n;i++){
      const q=i/Math.max(1,n-1);
      add(Math.sin(q*TAU*1.6)*d*.18*Math.sin(Math.PI*q),(q-.5)*span,Math.min(d*(.28*(1-q)**1.55+.048),span/Math.max(1,n-1)*1.32),.24*Math.sin(q*TAU));
    }
  }else if(c.shape==='orbit'){
    add(0,0,d*.34);
    for(let r=0;r<c.density;r++){
      const radius=d*(c.density===1?.34:.24+r*.20/Math.max(1,c.density-1)),n=[8,14,22,30][r];
      for(let j=0;j<n;j++){const a=-Math.PI/2+j*TAU/n+(r%2)*Math.PI/n;polar(radius,a,d*Math.min(.12,.58*TAU*(radius/d)/n),a+Math.PI/2,r===0?255:220);}
    }
  }else if(c.shape==='rosette'){
    add(0,0,d*.22);
    for(let i=0;i<c.density;i++){
      const a=-Math.PI/2+i*TAU/c.density;
      polar(d*.19,a,d*Math.min(.21,.90/c.density),a+Math.PI/2);
      polar(d*.32,a,d*Math.min(.17,.78/c.density),a+Math.PI/2,245);
      for(const s of [-1,1])polar(d*.44,a+s*TAU/c.density*.18,d*Math.min(.095,.50/c.density),a+s*.24,220,s<0);
    }
  }else if(c.shape==='spiral'){
    const arms=4,m=Math.ceil(c.density/arms);
    for(let arm=0;arm<arms;arm++)for(let j=0;j<m;j++){
      const q=(j+.65)/m,r=d*(.055+.395*q),a=arm*TAU/arms+q*TAU*1.38-Math.PI/2;
      polar(r,a,d*(.018+.041*q),a+Math.PI/2,255,arm%2===1);
    }
  }else if(c.shape==='mirror'){
    for(let k=0;k<c.density;k++){
      const q=Math.pow(.66,k),count=6+k;
      for(let j=0;j<count;j++){
        const a=(j+.5)*Math.PI/(2*count),x=Math.cos(a)*d*.43*q,y=Math.sin(a)*Math.min(h*.44,d*.71)*q,size=d*.11*q;
        for(const sy of [-1,1]){add(x,sy*y,size,sy*(a-Math.PI/2));add(-x,sy*y,size,-sy*(a-Math.PI/2),255,true);}
      }
    }
  }else if(c.shape==='tree'){
    const levels=Math.floor(Math.log2(c.density+1));
    for(let row=0;row<levels;row++){
      const n=2**row,y=(.37-.74*row/Math.max(1,levels-1))*h,span=w*.89;
      for(let i=0;i<n;i++)add((i+.5-n/2)*span/n,y,Math.min(d*.32*Math.pow(.68,row),span/n*.76,h*.74/Math.max(1,levels-1)*.8));
    }
  }else{
    const cols=Math.max(3,Math.floor(Math.sqrt(c.density*w/h))),rows=Math.max(3,Math.floor(c.density/cols)),cell=Math.min(w/cols,h/rows);
    for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
      const u=col-(cols-1)/2,v=row-(rows-1)/2;
      let x=u*cell,y=v*cell,rot=0;
      if(c.shape==='interference'&&Math.cos(u*.72+v*.46)+Math.sin(u*.49-v*.61)<-.30)continue;
      if(c.shape==='bands'&&Math.abs(Math.sin(u*.62-v*.48))<.25)continue;
      if(c.shape==='weave'){x+=(row%2===0?-.21:.21)*cell;rot=(row%2===0?1:-1)*.22;}
      if(Math.abs(x)+cell*.45>w/2||Math.abs(y)+cell*.45>h/2)continue;
      add(x,y,cell*.69,rot,255,(row+col)%2===1&&c.shape==='weave');
    }
  }
  return nodes;
}
function nearest(n:Form,candidates:Form[]){
  let best:Form|undefined,dist=Infinity;
  for(const p of candidates){
    const dx=n.x-p.x,dy=n.y-p.y,v=dx*dx+dy*dy+.08*(n.size-p.size)**2;
    if(v<dist){dist=v;best=p;}
  }
  return best;
}
let cachedW=0,cachedH=0,cached:Form[][]=[],transitions:ScorePair[][]=[],parents=new Map<number,number>();
const motifCache=new WeakMap<object,{parents:Map<number,number>;motifs:Map<number,number>}>();
function buildLayouts(w:number,h:number){
  if(cachedW===w&&cachedH===h&&cached.length)return;
  cachedW=w;cachedH=h;cached=[];transitions=[];parents=new Map();
  let nextId=1;
  for(const c of FRAKTAL_CUES){
    const prev=cached[cached.length-1]??[],layout=makeLayout(c,w,h),pairs:ScorePair[]=[];
    layout.sort((a,b)=>Math.hypot(a.x-w/2,a.y-h/2)-Math.hypot(b.x-w/2,b.y-h/2));
    const candidates:{i:number;j:number;cost:number}[]=[];
    for(let i=0;i<prev.length;i++)for(let j=0;j<layout.length;j++){
      const a=prev[i],b=layout[j],dx=a.x-b.x,dy=a.y-b.y;
      candidates.push({i,j,cost:dx*dx+dy*dy+.28*(a.size-b.size)**2});
    }
    candidates.sort((a,b)=>a.cost-b.cost||a.i-b.i||a.j-b.j);
    const matchedOld=new Set<number>(),matchedNew=new Set<number>();
    for(const {i,j} of candidates){
      if(matchedOld.has(i)||matchedNew.has(j))continue;
      const a=prev[i],b=layout[j];
      matchedOld.add(i);matchedNew.add(j);
      b.id=a.id;b.flip=a.flip;b.shade=a.shade;
      pairs.push({from:a,to:b,kind:'retain'});
      if(matchedOld.size===Math.min(prev.length,layout.length))break;
    }
    for(let j=0;j<layout.length;j++){
      if(matchedNew.has(j))continue;
      const n=layout[j],origin=nearest(n,prev);
      n.id=prev.length===0&&j===0?0:nextId++;
      n.flip=origin?.flip??false;
      n.shade=origin?.shade??255;
      if(n.id!==0)parents.set(n.id,origin?.id??0);
      pairs.push({from:{...n,x:origin?.x??w/2,y:origin?.y??h/2,size:0,rot:origin?.rot??n.rot},to:n,kind:'birth'});
    }
    for(let i=0;i<prev.length;i++){
      if(matchedOld.has(i))continue;
      const old=prev[i],target=nearest(old,layout);
      pairs.push({from:old,to:{...old,x:target?.x??w/2,y:target?.y??h/2,size:0,rot:target?.rot??old.rot},kind:'merge'});
    }
    cached.push(layout);transitions.push(pairs);
  }
}

const smoother=(p:number)=>{p=limit(p,0,1);return p*p*p*(p*(p*6-15)+10);};

export function fraktalTransitionDuration(index:number):number {
  if(index===0)return 0;
  const cue=FRAKTAL_CUES[index],prev=FRAKTAL_CUES[index-1],next=FRAKTAL_CUES[index+1];
  if(cue.shape==='void')return cue.at===243?1.35:Math.min(4.2,438-cue.at);
  if(prev.shape==='void')return 2.4;
  const interval=next?next.at-cue.at:438-cue.at;
  return Math.min(interval*.72,Math.max(cue.blend,Math.min(5.6,3.2+Math.abs(Math.log2((cue.density+1)/(prev.density+1)))*.55)));
}

function animate(n:Form,c:Cue,a:ReturnType<typeof readFraktalAudio>,startPhase:number,w:number,h:number,react:number):Form{
  const d=Math.min(w,h),cx=w/2,cy=h/2,local=Math.max(0,a.phase-startPhase),amount=c.motion*react*.72;
  const radial=['orbit','rosette','spiral','mirror'].includes(c.shape),grid=['field','bands','interference','weave'].includes(c.shape);
  const turn=radial?local*.14*amount*(c.shape==='mirror'?-1:1):0,x=n.x-cx,y=n.y-cy;
  let px=cx+x*Math.cos(turn)-y*Math.sin(turn),py=cy+x*Math.sin(turn)+y*Math.cos(turn),rot=n.rot+turn;
  if(grid){
    const spatial=x/d*7+y/d*3;
    px+=n.size*.11*amount*Math.sin(local*1.8+spatial);
    py+=n.size*.10*amount*Math.sin(local*1.2-spatial);
    rot+=amount*.24*Math.sin(local*2+spatial);
  }else if(c.shape==='lineage'||c.shape==='tree'){
    px+=n.size*.14*amount*Math.sin(local*1.9+y/d*9);rot+=.13*amount*Math.sin(local*2+y/d*8);
  }else if(c.shape==='seed')rot+=.11*amount*Math.sin(local*2.6);
  return {...n,x:px,y:py,rot};
}
export function makeFraktalFrame(t:number,w:number,h:number,zoom=1,react=1):Form[]{
  t=limit(t,0,FRAKTAL_ANALYSIS.duration);buildLayouts(w,h);
  const c=getFraktalCue(t),i=FRAKTAL_CUES.indexOf(c),old=FRAKTAL_CUES[Math.max(0,i-1)];
  const a=readFraktalAudio(t),start=readFraktalAudio(c.at).phase,oldStart=readFraktalAudio(old.at).phase;
  const duration=fraktalTransitionDuration(i);
  const p=duration===0?1:limit((t-c.at)/duration,0,1);
  const applyZoom=(n:Form):Form=>({...n,x:w/2+(n.x-w/2)*zoom,y:h/2+(n.y-h/2)*zoom,size:n.size*zoom});
  if(p>=1)return cached[i].slice().sort((a,b)=>a.id-b.id).map(n=>applyZoom(animate(n,c,a,start,w,h,react)));
  const out:Form[]=[];
  for(const pair of transitions[i]){
    const from=animate(pair.from,old,a,oldStart,w,h,react),to=animate(pair.to,c,a,start,w,h,react);
    const order=((pair.to.id*17)%19)/18;
    const delay=pair.kind==='birth'?.24*order:pair.kind==='merge'?.20*order:.08*order;
    const mix=smoother((p-delay)/(1-delay));
    const size=from.size+(to.size-from.size)*mix;
    if(size<=0)continue;
    const delta=((to.rot-from.rot+Math.PI*3)%TAU+TAU)%TAU-Math.PI;
    out.push(applyZoom({id:to.id,x:from.x+(to.x-from.x)*mix,y:from.y+(to.y-from.y)*mix,size,
      rot:from.rot+delta*mix,shade:from.shade,flip:from.flip}));
  }
  out.sort((a,b)=>a.id-b.id);
  return out;
}

export function fraktalGlyphIndex(archive:PetroglyphArchive,id:number):number {
  let cachedMotifs=motifCache.get(archive);
  if(!cachedMotifs||cachedMotifs.parents!==parents){
    cachedMotifs={parents,motifs:new Map()};
    motifCache.set(archive,cachedMotifs);
  }
  const motifs=cachedMotifs.motifs;
  const existing=motifs.get(id);
  if(existing!==undefined)return existing;
  let index:number;
  if(id===0){
    const tall=archive.tallFigures;
    index=tall.length?tall[Math.floor(tall.length*.752)]:Math.floor(archive.count*.752);
  }else{
    const parent=parents.get(id)??0;
    index=relatedArchiveGlyph(archive,fraktalGlyphIndex(archive,parent),id);
  }
  motifs.set(id,index);
  return index;
}

export function drawFraktalScore(ctx:CanvasRenderingContext2D,w:number,h:number,archive:PetroglyphArchive,time:number,zoom:number,react:number,emit?:ArchiveEmitter){
  const nodes=makeFraktalFrame(time,w,h,zoom,react);
  for(const n of nodes){
    if(n.size<.35||n.x+n.size<0||n.x-n.size>w||n.y+n.size<0||n.y-n.size>h)continue;
    const glyph=archive.getGlyph(fraktalGlyphIndex(archive,n.id));
    if(emit)emit({key:n.id,glyph,x:n.x,y:n.y,size:n.size,rot:n.rot,flip:n.flip,shade:n.shade});
    else drawGlyph(ctx,glyph,n.x,n.y,n.size,n.rot,n.flip,n.shade);
  }
}
