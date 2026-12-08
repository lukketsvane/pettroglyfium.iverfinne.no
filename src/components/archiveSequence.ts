import type { PetroglyphArchive } from '../audio/petroglyphLib';
import type { ArchivePlacement } from './archiveViewMorph';
import { soundMorphologyRoot } from './archiveMorphology';
import { soundVoiceForKey, type SoundFrameCursor } from './soundEmbodiment';

export const SEPARATION_STEPS=24;
export function sequenceBand(key:number):number{return key===-100?3:soundVoiceForKey(key);}
export function separationFrame(value:number):number{return Math.round(Math.max(0,Math.min(1,value))*SEPARATION_STEPS);}

const wrap=(i:number,n:number)=>((i%n)+n)%n;
type HeldBand={frame:number;layout:number;forms:ArchivePlacement[]};
type Slot={origin:number;startFrame:number;placement:ArchivePlacement;index:number};
export class ArchiveSequence {
  private held=new Map<number,HeldBand>();
  private slots=new Map<number,Slot>();
  private scope='';
  private layout=-1;
  private revision=0;

  frame(archive:PetroglyphArchive,scope:string,cursors:SoundFrameCursor[],layout:number,scored:boolean,proposal:(at:number)=>ArchivePlacement[]):ArchivePlacement[]{
    if(this.scope!==scope){
      this.scope=scope;this.held.clear();this.slots.clear();this.layout=layout;this.revision=0;
    }else if(layout!==this.layout){
      this.layout=layout;this.revision++;
    }
    const snapshots=new Map<number,ArchivePlacement[]>();
    const result:ArchivePlacement[]=[];
    for(let band=0;band<cursors.length;band++){
      const cursor=cursors[band],previous=this.held.get(band);
      if(previous&&previous.frame===cursor.frame&&previous.layout===layout){
        result.push(...previous.forms);continue;
      }
      const at=scored?cursor.at:0;
      let target=snapshots.get(at);
      if(!target){target=proposal(at);snapshots.set(at,target);}
      const forms:ArchivePlacement[]=[];
      for(const n of target){
        if(sequenceBand(n.key)!==band)continue;
        let slot=this.slots.get(n.key);
        if(!slot){
          const origin=n.glyph.archiveIndex??soundMorphologyRoot(archive,band);
          slot={origin,startFrame:cursor.frame,placement:n,index:origin};
        }
        const index=scored
          ? wrap((n.glyph.archiveIndex??soundMorphologyRoot(archive,band))+cursor.frame+layout,archive.count)
          : wrap(slot.origin+cursor.frame-slot.startFrame+this.revision,archive.count);
        let selected={...n,glyph:archive.getGlyph(index)};
        if(!scored&&this.slots.has(n.key)&&index===slot.index)selected=slot.placement;
        slot={...slot,index,placement:selected};
        this.slots.set(n.key,slot);forms.push(selected);
      }
      this.held.set(band,{frame:cursor.frame,layout,forms});
      result.push(...forms);
    }
    return result.sort((a,b)=>a.key-b.key);
  }

  clear():void{this.held.clear();this.slots.clear();}
}

export function cameraPlacement(n:ArchivePlacement,w:number,h:number,zoom:number):ArchivePlacement{
  return {...n,x:w/2+(n.x-w/2)*zoom,y:h/2+(n.y-h/2)*zoom,size:n.size*zoom};
}
