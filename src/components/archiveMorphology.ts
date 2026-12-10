import type { PetroglyphArchive } from '../audio/petroglyphLib';

export function silhouetteDescriptor(contours: number[][]): Float32Array {
  const side=12, result=new Float32Array(side*side+3);
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity,perimeter=0;
  for(const p of contours)for(let i=0;i<p.length;i+=2){
    minX=Math.min(minX,p[i]);maxX=Math.max(maxX,p[i]);
    minY=Math.min(minY,p[i+1]);maxY=Math.max(maxY,p[i+1]);
    const j=(i+2)%p.length;
    perimeter+=Math.hypot(p[i]-p[j],p[i+1]-p[j+1]);
  }
  if(!Number.isFinite(minX))return result;
  const width=Math.max(.01,maxX-minX),height=Math.max(.01,maxY-minY),size=Math.max(width,height);
  const cx=(minX+maxX)/2,cy=(minY+maxY)/2;
  for(let y=0;y<side;y++){
    const line=cy+((y+.5)/side-.5)*size;
    const crossings:number[]=[];
    for(const p of contours)for(let i=0;i<p.length;i+=2){
      const j=(i+2)%p.length,a=p[i+1],b=p[j+1];
      if((a>line)===(b>line))continue;
      crossings.push(p[i]+(line-a)*(p[j]-p[i])/(b-a));
    }
    crossings.sort((a,b)=>a-b);
    for(let k=0;k+1<crossings.length;k+=2){
      const start=((crossings[k]-cx)/size+.5)*side,end=((crossings[k+1]-cx)/size+.5)*side;
      for(let x=Math.max(0,Math.floor(start));x<Math.min(side,Math.ceil(end));x++){
        result[y*side+x]+=Math.max(0,Math.min(x+1,end)-Math.max(x,start));
      }
    }
  }
  result[side*side]=Math.log(width/height);
  result[side*side+1]=Math.log1p(contours.length);
  result[side*side+2]=Math.log1p(perimeter/size);
  return result;
}

export function silhouetteDistance(a: Float32Array,b: Float32Array): number {
  let diff=0,total=0;
  for(let i=0;i<144;i++){
    diff+=Math.abs(a[i]-b[i]);
    total+=Math.max(a[i],b[i]);
  }
  return diff/Math.max(.01,total)+.16*Math.abs(a[144]-b[144])+
    .055*Math.abs(a[145]-b[145])+.045*Math.abs(a[146]-b[146]);
}

const cache=new WeakMap<PetroglyphArchive,Map<number,Float32Array>>();

function descriptor(archive:PetroglyphArchive,index:number):Float32Array {
  let map=cache.get(archive);
  if(!map){map=new Map();cache.set(archive,map);}
  const previous=map.get(index);
  if(previous)return previous;
  const contours:number[][]=[];
  if(archive.bytes&&archive.bytes.length>0&&archive.offsets&&archive.offsets.length>index+1){
    let p:number[]=[];
    for(let i=archive.offsets[index];i<archive.offsets[index+1];i+=2){
      const x=archive.bytes[i],y=archive.bytes[i+1];
      if(x===255&&y===255){if(p.length>=6)contours.push(p);p=[];}
      else p.push(x,y);
    }
    if(p.length>=6)contours.push(p);
  }else contours.push(...archive.getGlyph(index).contours);
  const d=silhouetteDescriptor(contours);
  map.set(index,d);
  return d;
}

export function relatedArchiveGlyph(archive:PetroglyphArchive,parent:number,ordinal:number):number {
  const count=archive.count;
  if(count<2)return 0;
  const wrap=(i:number)=>((i%count)+count)%count;
  const safeParent=wrap(parent);

  // Use exact precomputed cosine-similarity neighbors from pack.json when available
  if(typeof archive.getNeighbors==='function'){
    const neighbors=archive.getNeighbors(safeParent);
    if(neighbors.length>0){
      const topScore=neighbors[0].score;
      const shortlist=neighbors.filter((n,idx)=>idx<6&&n.score>=topScore-0.08);
      const pool=shortlist.length>0?shortlist:neighbors;
      return pool[Math.abs(Math.floor(ordinal))%pool.length].index;
    }
  }

  const from=descriptor(archive,safeParent);
  const options:{index:number;distance:number}[]=[];
  const used=new Set<number>([safeParent]);
  const consider=(index:number)=>{
    index=wrap(index);
    if(used.has(index))return;
    used.add(index);
    const d=descriptor(archive,index);
    let occupied=0;for(let i=0;i<144;i++)occupied+=d[i];
    if(occupied<.4)return;
    options.push({index,distance:silhouetteDistance(from,d)});
  };
  for(let j=1;j<=24;j++){consider(safeParent+j);consider(safeParent-j);}
  for(let j=1;j<=8;j++){consider(safeParent+j*13);consider(safeParent-j*13);}
  options.sort((a,b)=>a.distance-b.distance||a.index-b.index);
  if(!options.length)return safeParent;
  const shortlist=options.slice(0,Math.min(4,options.length)).filter(x=>x.distance<=options[0].distance+.12);
  return shortlist[Math.abs(ordinal)%shortlist.length].index;
}

const soundRoots=new WeakMap<PetroglyphArchive,number[]>();
export function soundMorphologyRoot(archive:PetroglyphArchive,band:number):number {
  let roots=soundRoots.get(archive);
  if(!roots){roots=[];soundRoots.set(archive,roots);}
  for(let voice=roots.length;voice<=band;voice++){
    // Fast metadata-guided voice-band root selection when pack.json metadata is present
    if(typeof archive.getShapeMeta==='function'&&typeof archive.getCollectionSlice==='function'){
      const colByBand=['symbols','ships','animals','humans','hands_feet'] as const;
      const slice=archive.getCollectionSlice(colByBand[voice%colByBand.length]);
      if(slice&&slice.count>0){
        const preferredMotifs=[
          ['sun_wheel','geometric_spiral','circle'],
          ['bronze_age_ship','stone_age_boat'],
          ['elk_moose','deer','caprid','reindeer'],
          ['anthropomorph','hunter_warrior','acrobat_dancer'],
          ['footprint','handprint','geometric_spiral'],
        ][voice%5];
        let picked=slice.indices?slice.indices[0]:slice.start;
        for(let step=0;step<Math.min(slice.count,160);step++){
          const idx=slice.indices?slice.indices[step]:slice.start+step;
          const m=archive.getShapeMeta(idx);
          const c=archive.complexity?.[idx]??0.5;
          if(m&&preferredMotifs.includes(m.motifClass)&&c>=0.42&&c<=0.88&&!roots.includes(idx)){
            picked=idx;
            break;
          }
        }
        roots.push(picked);
        continue;
      }
    }

    const target=[
      [.02,.48,1.62],
      [.70,.34,1.85],
      [.02,.24,2.18],
      [-.70,.23,2.05],
      [.05,.11,2.42],
    ][voice];
    const pool=archive.allRich?.length?archive.allRich:Uint32Array.from({length:archive.count},(_,i)=>i);
    const samples=Math.min(144,pool.length);
    let best=pool[voice%Math.max(1,pool.length)]??0,cost=Infinity;
    for(let j=0;j<samples;j++){
      const index=pool[Math.floor(j*pool.length/samples)],d=descriptor(archive,index);
      let area=0;for(let k=0;k<144;k++)area+=d[k]/144;
      if(area<.025)continue;
      const score=Math.abs(d[144]-target[0])*.42+Math.abs(area-target[1])*2+
        Math.abs(d[146]-target[2])*.24+(roots.includes(index)?3:0);
      if(score<cost){best=index;cost=score;}
    }
    roots.push(best);
  }
  return roots[band];
}
