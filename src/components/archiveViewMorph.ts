import type { BuiltGlyph } from '../audio/petroglyphLib';
import { silhouetteDescriptor, silhouetteDistance } from './archiveMorphology';

export type ArchivePlacement = {
  key: number;
  glyph: BuiltGlyph;
  x: number;
  y: number;
  size: number;
  rot: number;
  flip: boolean;
  shade: number;
  hollow?: boolean;
  hollowWeight?: number;
  freeRot?: boolean;
  morphFromGlyph?: BuiltGlyph;
  morphProgress?: number;
};

export type ArchiveEdgeOverlay = {
  fromKey: number;
  toKey: number;
  rgb: string;
  alpha: number;
  width: number;
  dashed?: boolean;
  label?: string;
};

export type ArchiveNodeBadge = {
  key: number;
  text: string;
  dxFrac?: number;
  dyFrac?: number;
};

export type ArchiveSceneOverlay = {
  edges: ArchiveEdgeOverlay[];
  badges?: ArchiveNodeBadge[];
};

export type ArchiveEmitter = (placement: ArchivePlacement) => void;

type Pair = { from: ArchivePlacement; to: ArchivePlacement; targetKey: number | null; delay: number; same: boolean };

const descriptors=new WeakMap<BuiltGlyph,Float32Array>();
function describe(glyph:BuiltGlyph):Float32Array {
  let d=descriptors.get(glyph);
  if(!d){d=silhouetteDescriptor(glyph.contours);descriptors.set(glyph,d);}
  return d;
}

const ease=(x:number)=>{const p=Math.max(0,Math.min(1,x));return p*p*p*(p*(p*6-15)+10);};
const angle=(a:number,b:number,p:number)=>a+(((b-a+Math.PI*3)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI)*p;
const sameForm=(a:ArchivePlacement,b:ArchivePlacement)=>a.glyph===b.glyph&&a.flip===b.flip&&a.shade===b.shade;

export function pairArchiveViews(from:ArchivePlacement[],to:ArchivePlacement[],width:number,height:number):Pair[] {
  const d=Math.max(1,Math.min(width,height)),edges:{i:number;j:number;cost:number}[]=[];
  const sourceDescriptors=from.map(n=>describe(n.glyph)),targetDescriptors=to.map(n=>describe(n.glyph));
  for(let i=0;i<from.length;i++)for(let j=0;j<to.length;j++){
    const a=from[i],b=to[j],dx=(a.x-b.x)/d,dy=(a.y-b.y)/d;
    const shape=a.glyph===b.glyph?0:silhouetteDistance(sourceDescriptors[i],targetDescriptors[j]);
    edges.push({i,j,cost:dx*dx+dy*dy+.14*((a.size-b.size)/d)**2+.30*shape+(sameForm(a,b)?0:.10)});
  }
  edges.sort((a,b)=>a.cost-b.cost||a.i-b.i||a.j-b.j);
  const usedFrom=new Set<number>(),usedTo=new Set<number>(),pairs:Pair[]=[];
  for(const e of edges){
    if(usedFrom.has(e.i)||usedTo.has(e.j))continue;
    const a=from[e.i],b=to[e.j];
    pairs.push({from:a,to:b,targetKey:b.key,delay:((e.i*17+e.j*11)%23)/22,same:sameForm(a,b)});
    usedFrom.add(e.i);usedTo.add(e.j);
    if(usedFrom.size===Math.min(from.length,to.length))break;
  }
  const nearest=(n:ArchivePlacement,list:ArchivePlacement[])=>{
    let best:ArchivePlacement|undefined,cost=Infinity;
    for(const p of list){const v=(n.x-p.x)**2+(n.y-p.y)**2;if(v<cost){cost=v;best=p;}}
    return best;
  };
  for(let i=0;i<from.length;i++)if(!usedFrom.has(i)){
    const a=from[i],b=nearest(a,to);
    pairs.push({from:a,to:{...a,x:b?.x??width/2,y:b?.y??height/2,size:0},targetKey:null,delay:(i%17)/16,same:true});
  }
  for(let j=0;j<to.length;j++)if(!usedTo.has(j)){
    const b=to[j],a=nearest(b,from);
    pairs.push({from:{...b,x:a?.x??width/2,y:a?.y??height/2,size:0},to:b,targetKey:b.key,delay:(j%17)/16,same:true});
  }
  return pairs;
}

export function interpolateArchivePair(pair:Pair,target:ArchivePlacement,p:number):ArchivePlacement|null {
  const a=pair.from,b=target;
  const t=ease((p-.10*pair.delay)/(1-.10*pair.delay));
  const x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t;
  const rot=angle(a.rot,b.rot,t);
  if(pair.same&&sameForm(a,b)){
    const size=a.size+(b.size-a.size)*t;
    return size>0?{...b,x,y,size,rot}:null;
  }
  const middle=.33+.34*pair.delay;
  const before=p<middle;
  const size=before?a.size*(1-ease(p/middle)):b.size*ease((p-middle)/(1-middle));
  return size>0?{...(before?a:b),x,y,size,rot}:null;
}

export class ArchiveViewMorph {
  private key:string|null=null;
  private previous:ArchivePlacement[]=[];
  private pairs:Pair[]=[];
  private start=0;
  private width=0;
  private height=0;
  private duration=1.85;

  frame(key:string,target:ArchivePlacement[],time:number,w:number,h:number,durationSec=this.duration):ArchivePlacement[] {
    const dur=Math.max(0.15,durationSec);
    if(this.key===null||this.width!==w||this.height!==h){
      this.key=key;this.width=w;this.height=h;this.previous=target;this.pairs=[];
      return target;
    }
    if(key!==this.key){
      this.key=key;this.start=time;
      this.pairs=pairArchiveViews(this.previous,target,w,h);
    }
    if(!this.pairs.length||time-this.start>=dur){
      this.pairs=[];this.previous=target;
      return target;
    }
    const p=Math.max(0,(time-this.start)/dur);
    const live=new Map(target.map(n=>[n.key,n])),matched=new Set<number>(),out:ArchivePlacement[]=[];
    for(const pair of this.pairs){
      const b=pair.targetKey===null?pair.to:live.get(pair.targetKey)??{...pair.to,size:0};
      if(pair.targetKey!==null)matched.add(pair.targetKey);
      const n=interpolateArchivePair(pair,b,p);
      if(n)out.push(n);
    }
    for(const n of target)if(!matched.has(n.key)){
      const size=n.size*ease((p-.62)/.38);
      if(size>0)out.push({...n,size});
    }
    this.previous=out;
    return out;
  }
}
