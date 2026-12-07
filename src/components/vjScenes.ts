import type { BuiltGlyph, PetroglyphArchive } from '../audio/petroglyphLib';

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
  }
] as const;
export type VjSceneId = typeof VJ_SCENES[number]['id'];

export function isVjScene(id: string): id is VjSceneId {
  return VJ_SCENES.some(scene => scene.id === id);
}

export function makeVjLayout(mode: VjSceneId, w: number, h: number, clock: number, zoom: number){
  const d=Math.min(w,h),cx=w/2,cy=h/2,tau=Math.PI*2;
  const s=d*zoom;
  const nodes=[];
  const add=(x,y,size,offset=0,pool='rich',rotation=0,flip=false,shade=255)=>{
    nodes.push({x,y,size,offset,pool,rotation,flip,shade});
  };
  const orbit=(radius,a)=>[cx+Math.cos(a)*radius,cy+Math.sin(a)*radius];
  if(mode==='vj_orbit'){
    add(cx,cy,s*.43,0,'tall');
    for(let k=0;k<3;k++){
      const r=s*[.30,.39,.46][k],n=[8,12,20][k];
      const turn=clock*[.045,-.025,.013][k]-Math.PI/2+(k%2)*Math.PI/n;
      for(let j=0;j<n;j++){
        const a=turn+tau*j/n,[x,y]=orbit(r,a);
        add(x,y,s*[.11,.085,.054][k],11+k*37+j*3,'rich',k===0?0:a+Math.PI/2,false,[235,190,145][k]);
      }
    }
  }else if(mode==='vj_triskelion'){
    const turn=-Math.PI/2+clock*.045;
    for(let j=0;j<3;j++){
      const a=turn+j*tau/3,[x,y]=orbit(s*.17,a);
      add(x,y,s*.34,0,'tall',a+Math.PI/2);
      for(let k=0;k<4;k++){
        const b=a+(k-1.5)*.37,[px,py]=orbit(s*.37,b);
        add(px,py,s*.12,19+k*17,'rich',b+Math.PI/2,false,245);
      }
      for(let k=0;k<6;k++){
        const b=a+(k-2.5)*.29,[px,py]=orbit(s*.49,b);
        add(px,py,s*.075,90+k*7,'rich',b+Math.PI/2,false,175);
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
          add(cx+x,cy+vertical*y,sz,depth*53+j*9,'rich',vertical*(a-Math.PI/2),false,Math.max(120,255-depth*17));
          add(cx-x,cy+vertical*y,sz,depth*53+j*9,'rich',-vertical*(a-Math.PI/2),true,Math.max(120,255-depth*17));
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
        add(x,y,sz,depth*17+j*2,'rich',0,false,Math.max(135,255-depth*17));
      }
    }
  }else if(mode==='vj_spiral'){
    const n=27;
    for(let j=0;j<n;j++){
      const q=j/(n-1),y=h*(.88-.80*Math.pow(q,.81));
      const x=cx+Math.sin(q*8*Math.PI+clock*.08)*w*.29*(1-q)*zoom;
      const size=s*(.27*Math.pow(1-q,2.4)+.024);
      add(x,y,size,j*3,j===0?'tall':'rich',0,false,Math.max(145,255-j*4));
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
          add(x,y,s*[.095,.067,.047,.028][depth],arm*79+depth*13+j*2,'rich',a+Math.PI/2,false,[255,220,180,150][depth]);
        }
      }
    }
  }
  return {nodes};
}

const glyphBounds = new WeakMap<BuiltGlyph, [number, number, number]>();

function drawGlyph(ctx: CanvasRenderingContext2D, glyph: BuiltGlyph, x: number, y: number, size: number, rotation: number, flip: boolean, shade: number) {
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
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(rotation);
  const k = size/bounds[2];
  ctx.scale(flip ? -k : k,k);
  ctx.translate(-bounds[0],-bounds[1]);
  ctx.fillStyle = 'rgb('+shade+','+shade+','+shade+')';
  ctx.fill(glyph.path,'evenodd');
  ctx.restore();
}

export function drawVjScene(ctx: CanvasRenderingContext2D, mode: VjSceneId, w: number, h: number, archive: PetroglyphArchive, clock: number, walk: number, familyIndex: number, zoom: number) {
  const {nodes} = makeVjLayout(mode,w,h,clock,zoom);
  const poolIndex = (pool: Uint32Array, offset: number) => pool.length ? pool[((offset%pool.length)+pool.length)%pool.length] : 0;
  const family = ['humans','animals','boats','symbols','hybrids'] as const;
  const anchor = archive.getFamilyStart(family[((familyIndex%5)+5)%5]);
  const cursor = Math.floor(walk/4);
  const rich = archive.allRich;
  const tall = archive.tallFigures;
  const nearest = (pool: Uint32Array, target: number) => {
    let lo=0,hi=pool.length;
    while(lo<hi){const mid=(lo+hi)>>>1;if(pool[mid]<target)lo=mid+1;else hi=mid;}
    return lo;
  };
  const richStart=nearest(rich,anchor),tallStart=nearest(tall,anchor);
  ctx.save();
  for(const n of nodes){
    if(n.x+n.size<0||n.x-n.size>w||n.y+n.size<0||n.y-n.size>h||n.size<2)continue;
    const pool=n.pool==='tall'?tall:rich;
    const start=n.pool==='tall'?tallStart:richStart;
    const glyph=archive.getGlyph(poolIndex(pool,start+cursor+n.offset));
    drawGlyph(ctx,glyph,n.x,n.y,n.size,n.rotation,n.flip,n.shade);
  }
  ctx.restore();
}
