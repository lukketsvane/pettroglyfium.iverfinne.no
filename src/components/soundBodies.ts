import { getCollectionSliceIndex, type ArchiveCollectionId, type PetroglyphArchive, type V4CollectionId } from '../audio/petroglyphLib';
import { smooth, type SoundStructure } from '../audio/audioStructure';
import { soundMorphologyRoot, relatedArchiveGlyph } from './archiveMorphology';
import { soundLaneCenter, soundVoiceForKey, type SoundVoice } from './soundEmbodiment';
import type { ArchivePlacement } from './archiveViewMorph';

const VOICE_V4_COLLECTIONS: readonly V4CollectionId[] = [
  'humans',
  'animals',
  'ships',
  'hands_feet',
  'symbols',
];

const hash=(key:number)=>((Math.imul(key+104729,2654435761)>>>0)/4294967296);
const ensembleIndices=new WeakMap<PetroglyphArchive,number[]>();
function ensembleIndex(archive:PetroglyphArchive,i:number):number {
  let indices=ensembleIndices.get(archive);
  if(!indices){indices=[];ensembleIndices.set(archive,indices);}
  if(indices[i]===undefined){
    if(archive.hasV4Collections&&typeof archive.getCollectionSlice==='function'){
      const slice=archive.getCollectionSlice(VOICE_V4_COLLECTIONS[i%VOICE_V4_COLLECTIONS.length]);
      if(slice&&slice.count>0){
        indices[i]=getCollectionSliceIndex(slice,i*17);
        return indices[i];
      }
    }
    const root=soundMorphologyRoot(archive,i%5);
    indices[i]=i>=5?relatedArchiveGlyph(archive,root,i):root;
  }
  return indices[i];
}

export function soundBodyBudget(s:SoundStructure,scored:boolean):number {
  const organized=smooth((s.complexity-.12)/.78);
  return organized*(scored?28:10)*(.60+.40*s.level);
}

export function makeSoundBodies(archive:PetroglyphArchive,proposal:ArchivePlacement[],s:SoundStructure,voices:SoundVoice[],w:number,h:number,separation:number,zoom:number,react:number,scored:boolean,activeCollection:ArchiveCollectionId='all'):ArchivePlacement[] {
  if(scored&&!proposal.length)return [];
  const d=Math.min(w,h),cx=w/2,cy=h/2,budget=soundBodyBudget(s,scored),organized=smooth((s.complexity-.12)/.78);
  const root=activeCollection!=='all'&&typeof archive.getCollectionGlyph==='function'
    ? archive.getCollectionGlyph(activeCollection,0)
    : archive.hasV4Collections&&typeof archive.getCollectionGlyph==='function'
    ? archive.getCollectionGlyph('entire_corpus_highlight',0)
    : archive.getGlyph(soundMorphologyRoot(archive,3));
  const available=scored?smooth(Math.max(...proposal.map(n=>n.size))/(d*.17*zoom)):1;
  const primarySize=d*(.46-.31*organized)*zoom*available;
  const primary:ArchivePlacement={key:-100,glyph:root,x:cx,y:cy,size:primarySize,rot:0,flip:false,shade:255};
  const result=[primary];
  if(budget<=.001)return result;
  const spread=smooth(separation)*organized;
  const maxCount=scored?28:10;
  const candidates:ArchivePlacement[]=proposal.length
    ? proposal.slice().sort((a,b)=>hash(a.key)-hash(b.key)).slice(0,maxCount)
    : Array.from({length:10},(_,i)=>{
        const band=i%5,ring=Math.floor(i/5),a=-Math.PI/2+band*2*Math.PI/5+ring*Math.PI/5,r=d*(ring?.39:.28)*zoom;
        const glyph=activeCollection!=='all'&&typeof archive.getCollectionGlyph==='function'
          ? archive.getCollectionGlyph(activeCollection,i*7)
          : archive.getGlyph(ensembleIndex(archive,i));
        return {key:i+100,glyph,x:cx+Math.cos(a)*r,y:cy+Math.sin(a)*r,size:d*(ring?.095:.15)*zoom,rot:a+Math.PI/2,flip:false,shade:255};
      });
  for(let i=0;i<candidates.length;i++){
    const n=candidates[i],band=soundVoiceForKey(n.key);
    const presence=smooth(budget-i)*smooth((s.support[band]-.05)/.32);
    if(presence<=.001)continue;
    const lane=soundLaneCenter(band,w,h),u=(n.x-cx)/Math.max(1,w/2),q=(n.y-cy)/Math.max(1,h/2);
    const vertical=h>=w,lx=lane.x+(vertical?u*w*.41:u*lane.span*.34),ly=lane.y+(vertical?q*lane.span*.34:q*h*.41);
    const x=n.x+(lx-n.x)*spread,y=n.y+(ly-n.y)*spread;
    const scale=Math.min(n.size,d*.17*zoom),size=(scale+(Math.min(scale,lane.span*.42)-scale)*spread)*presence;
    if(size<.35)continue;
    result.push({...n,x,y,size,shade:255});
  }
  const packed=result.map((n,i)=>{
    if(i===0)return n;
    const gap=Math.max(0,Math.hypot(n.x-primary.x,n.y-primary.y)-primary.size*.68);
    let size=Math.min(n.size,gap*1.24);
    for(let j=1;j<result.length;j++){
      if(i===j)continue;
      const other=result[j];
      const distance=Math.hypot(n.x-other.x,n.y-other.y);
      size=Math.min(size,n.size*Math.min(1,1.35*distance/Math.max(.01,n.size+other.size)));
    }
    return {...n,size};
  });
  return packed.filter((n,i)=>i===0||n.size>=.35);
}
