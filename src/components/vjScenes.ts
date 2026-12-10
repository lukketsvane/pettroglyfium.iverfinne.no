import { NN_WALK_FAMILIES, type ArchiveCollectionId, type BuiltGlyph, type PetroglyphArchive } from '../audio/petroglyphLib';
import type { ArchiveEmitter } from './archiveViewMorph';

export const VJ_SCENES = [
  {
    "id": "vj_orbit",
    "label": "Orbit"
  },
  {
    "id": "vj_triskelion",
    "label": "Triskelion"
  },
  {
    "id": "vj_mirror",
    "label": "Mirror Tunnel"
  },
  {
    "id": "vj_tree",
    "label": "Tree of Forms"
  },
  {
    "id": "vj_spiral",
    "label": "Spiral Lineage"
  },
  {
    "id": "vj_network",
    "label": "Branching Network"
  },
  {
    "id": "vj_phase_field",
    "label": "Phase Field"
  },
  {
    "id": "vj_density_interference",
    "label": "Density Interference"
  },
  {
    "id": "vj_traveling_bands",
    "label": "Traveling Bands"
  },
  {
    "id": "vj_hex_weave",
    "label": "Hex Weave"
  },
  {
    "id": "vj_cellular_tiling",
    "label": "Cellular Tiling"
  }
] as const;
export type VjSceneId = typeof VJ_SCENES[number]['id'];

export function isVjScene(id: string): id is VjSceneId {
  return VJ_SCENES.some(scene => scene.id === id);
}

export function makeVjLayout(mode: VjSceneId, w: number, h: number, clock: number, zoom: number){
  const d=Math.min(w,h),cx=w/2,cy=h/2,tau=Math.PI*2;
  const s=d*zoom;
  const nodes:{x:number;y:number;size:number;offset:number;pool:string;rotation:number;flip:boolean;shade:number}[]=[];
  const add=(x:number,y:number,size:number,offset=0,pool='rich',rotation=0,flip=false,_shade=255)=>{
    nodes.push({x,y,size,offset,pool,rotation,flip,shade:255});
  };
  const orbit=(radius:number,a:number)=>[cx+Math.cos(a)*radius,cy+Math.sin(a)*radius];
  if(mode==='vj_orbit'){
    add(cx,cy,s*.43,0,'tall');
    for(let k=0;k<3;k++){
      const r=s*[.30,.39,.46][k],n=[8,12,20][k];
      const turn=clock*[.045,-.025,.013][k]-Math.PI/2+(k%2)*Math.PI/n;
      for(let j=0;j<n;j++){
        const a=turn+tau*j/n,[x,y]=orbit(r,a);
        add(x,y,s*[.11,.085,.054][k],11+k*37+j*3,'rich',k===0?0:a+Math.PI/2,false,255);
      }
    }
  }else if(mode==='vj_triskelion'){
    const turn=-Math.PI/2+clock*.045;
    for(let j=0;j<3;j++){
      const a=turn+j*tau/3,[x,y]=orbit(s*.17,a);
      add(x,y,s*.34,0,'tall',a+Math.PI/2);
      for(let k=0;k<4;k++){
        const b=a+(k-1.5)*.37,[px,py]=orbit(s*.37,b);
        add(px,py,s*.12,19+k*17,'rich',b+Math.PI/2,false,255);
      }
      for(let k=0;k<6;k++){
        const b=a+(k-2.5)*.29,[px,py]=orbit(s*.49,b);
        add(px,py,s*.075,90+k*7,'rich',b+Math.PI/2,false,255);
      }
    }
  }else if(mode==='vj_mirror'){
    const reach=Math.max(w,h)*.57*zoom;
    for(let depth=0;depth<8;depth++){
      const q=Math.pow(.68,depth),r=reach*q;
      for(let j=0;j<8;j++){
        const a=(j+.5)*Math.PI/16+Math.sin(clock*.12+depth*.38)*.035;
        const x=Math.cos(a)*r*(w/Math.max(w,h)),y=Math.sin(a)*r;
        const sz=s*.29*q;
        for(const vertical of [-1,1]){
          add(cx+x,cy+vertical*y,sz,depth*53+j*9,'rich',vertical*(a-Math.PI/2),false,255);
          add(cx-x,cy+vertical*y,sz,depth*53+j*9,'rich',-vertical*(a-Math.PI/2),true,255);
        }
      }
    }
  }else if(mode==='vj_tree'){
    const depths=7;
    add(cx,h*.88,s*.30,0,'rich');
    for(let depth=1;depth<depths;depth++){
      const n=2**depth;
      const y=h*(.88-depth*.127);
      for(let j=0;j<n;j++){
        const x=cx+((j+.5)/n-.5)*w*.91*zoom;
        const sz=Math.min(s*.28*Math.pow(.66,depth),w*.83/n);
        add(x,y,sz,depth*17+j*2,'rich',0,false,255);
      }
    }
  }else if(mode==='vj_spiral'){
    const n=27;
    for(let j=0;j<n;j++){
      const q=j/(n-1),y=h*(.88-.80*Math.pow(q,.81));
      const x=cx+Math.sin(q*8*Math.PI+clock*.08)*w*.29*(1-q)*zoom;
      const size=s*(.27*Math.pow(1-q,2.4)+.024);
      add(x,y,size,j*3,j===0?'tall':'rich',0,false,255);
    }
  }else if(mode==='vj_network'){
    add(cx,cy,s*.20,0,'tall');
    const turn=-Math.PI/2+Math.sin(clock*.08)*.10;
    const branches=7;
    for(let arm=0;arm<branches;arm++){
      const axis=turn+arm*tau/branches;
      for(let depth=0;depth<4;depth++){
        const n=2**depth;
        const r=s*[.17,.28,.39,.48][depth];
        for(let j=0;j<n;j++){
          const a=axis+((j+.5)/n-.5)*(tau/branches)*.86;
          const [x,y]=orbit(r,a);
          add(x,y,s*[.095,.067,.047,.028][depth],arm*79+depth*13+j*2,'rich',a+Math.PI/2,false,255);
        }
      }
    }
  }else{
    const columns=mode==='vj_phase_field'?9:mode==='vj_density_interference'?13:11;
    const cell=Math.max(d/columns*Math.max(.76,zoom),Math.sqrt(w*h/360));
    const cols=Math.floor(w/cell),rows=Math.floor(h/cell);
    const phase=clock*.34;
    for(let row=0;row<rows;row++){
      for(let col=0;col<cols;col++){
        const u=col-(cols-1)/2,v=row-(rows-1)/2;
        const band=Math.floor(row/2)%2;
        let x=cx+u*cell,y=cy+v*cell;
        let pool=band===0?'humans':'boats';
        let offset=(row%2)*cols+col+Math.floor(row/4)*7;
        let rotation=Math.sin(col*.68+row*.23+phase)*.68;
        let size=cell*.73;
        let flip=false;
        if(mode==='vj_density_interference'){
          const field=Math.cos(u*.43+v*.31+phase)+Math.sin(u*.38-v*.52-phase*.71);
          if(field<-.45)continue;
          rotation=pool==='boats'?Math.sin(col*.4+phase)*.16:Math.sin(row*.4+col*.32+phase)*.18;
          size=cell*.67;
        }else if(mode==='vj_traveling_bands'){
          const wave=Math.sin(u*.59-v*.52+phase);
          if(Math.abs(wave)<.23)continue;
          pool=(wave>0?'humans':'boats');
          rotation=Math.sin(u*.45+v*.33+phase)*.48;
          offset=Math.floor(col+row*.6);
          size=cell*.76;
        }else if(mode==='vj_hex_weave'){
          x+=(row%2===0?-.23:.23)*cell;
          if(x-size*.5<0||x+size*.5>w)continue;
          pool=(row+col)%3===0?'animals':(row%2===0?'humans':'boats');
          rotation=((row+col)%2===0?1:-1)*Math.sin(phase+u*.35)*.42;
          offset=Math.floor(row/2)*3+col;
          size=cell*.66;
        }else if(mode==='vj_cellular_tiling'){
          const bx=Math.floor(col/3),by=Math.floor(row/3);
          const localX=col%3,localY=row%3;
          pool=(bx+by)%2===0?'humans':'boats';
          offset=(bx+by*3)*4+Math.abs(localX-1)+Math.abs(localY-1);
          rotation=(localX-1)*.47+Math.sin(phase+by*.5)*.17;
          flip=localX===0;
          size=cell*(localX===1&&localY===1?.82:.62);
        }
        add(x,y,size,offset,pool,rotation,flip);
      }
    }
  }
  return {nodes};
}

const glyphBounds = new WeakMap<BuiltGlyph, [number, number, number]>();

export function getGlyphBounds(glyph: BuiltGlyph) {
  let bounds = glyphBounds.get(glyph);
  if (!bounds) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const contour of glyph.contours) {
      for (let i = 0; i < contour.length; i += 2) {
        x0 = Math.min(x0, contour[i]); x1 = Math.max(x1, contour[i]);
        y0 = Math.min(y0, contour[i + 1]); y1 = Math.max(y1, contour[i + 1]);
      }
    }
    if (!Number.isFinite(x0)) return;
    bounds = [(x0+x1)/2, (y0+y1)/2, Math.max(1,x1-x0,y1-y0)];
    glyphBounds.set(glyph, bounds);
  }
  return bounds;
}

const MAX_TILT = 0.2;

export function uprightRotation(rotation: number): number {
  let a = Math.atan2(Math.sin(rotation), Math.cos(rotation));
  if (Math.abs(a) > Math.PI / 2) a -= Math.sign(a) * Math.PI;
  return Math.max(-MAX_TILT, Math.min(MAX_TILT, a));
}

export function drawGlyph(ctx: CanvasRenderingContext2D, glyph: BuiltGlyph, x: number, y: number, size: number, rotation: number, flip: boolean, shade: number, freeRot = false) {
  const bounds=getGlyphBounds(glyph);
  if(!bounds)return;
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(freeRot ? rotation : uprightRotation(rotation));
  const k = size/bounds[2];
  ctx.scale(flip ? -k : k,k);
  ctx.translate(-bounds[0],-bounds[1]);
  ctx.fillStyle = 'rgb('+shade+','+shade+','+shade+')';
  ctx.fill(glyph.path,'evenodd');
  ctx.restore();
}

export function drawVjScene(ctx: CanvasRenderingContext2D, mode: VjSceneId, w: number, h: number, archive: PetroglyphArchive, clock: number, walk: number, familyIndex: number, zoom: number, emit?: ArchiveEmitter, activeCollection: ArchiveCollectionId = 'all') {
  const {nodes} = makeVjLayout(mode,w,h,clock,zoom);
  const poolIndex = (pool: Uint32Array, offset: number) => pool.length ? pool[((offset%pool.length)+pool.length)%pool.length] : 0;
  const familyLen = NN_WALK_FAMILIES.length;
  const activeFamily = NN_WALK_FAMILIES[((familyIndex % familyLen) + familyLen) % familyLen];
  const anchor = archive.getFamilyStart(activeFamily);
  const cursor = Math.floor(walk/4);
  const rich = archive.allRich;
  const tall = archive.tallFigures;
  const nearest = (pool: Uint32Array, target: number) => {
    let lo=0,hi=pool.length;
    while(lo<hi){const mid=(lo+hi)>>>1;if(pool[mid]<target)lo=mid+1;else hi=mid;}
    return lo;
  };
  const richStart=nearest(rich,anchor),tallStart=nearest(tall,anchor);
  const hasV4Walk = typeof archive.getFamilyWalkGlyph === 'function' && typeof archive.getCollectionGlyph === 'function';
  ctx.save();
  for(const [key,n] of nodes.entries()){
    if(n.x+n.size<0||n.x-n.size>w||n.y+n.size<0||n.y-n.size>h||n.size<2)continue;
    let glyph: BuiltGlyph;
    if (activeCollection !== 'all' && hasV4Walk) {
      glyph = archive.getCollectionGlyph(activeCollection, cursor + n.offset);
    } else if (hasV4Walk && archive.hasV4Collections && (n.pool === 'humans' || n.pool === 'boats' || n.pool === 'animals')) {
      glyph = archive.getFamilyWalkGlyph(n.pool, cursor + n.offset);
    } else if (hasV4Walk && archive.hasV4Collections && (activeFamily === 'new_global' || activeFamily === 'highlight' || activeFamily === 'hybrids')) {
      glyph = archive.getFamilyWalkGlyph(activeFamily, cursor + n.offset);
    } else {
      const pool=n.pool==='tall'?tall:rich;
      const start=n.pool==='tall'?tallStart:richStart;
      const index=n.pool==='humans'||n.pool==='boats'||n.pool==='animals'
        ? ((archive.getFamilyStart(n.pool)+cursor+n.offset)%archive.count+archive.count)%archive.count
        : poolIndex(pool,start+cursor+n.offset);
      glyph=archive.getGlyph(index);
    }
    if(emit)emit({key,glyph,x:n.x,y:n.y,size:n.size,rot:n.rotation,flip:n.flip,shade:n.shade});
    else drawGlyph(ctx,glyph,n.x,n.y,n.size,n.rotation,n.flip,n.shade);
  }
  ctx.restore();
}
