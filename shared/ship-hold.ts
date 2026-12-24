import type {ShipState, ShipEvent} from './ship-actions.ts';
// The carpenter's model, three crate lids and two soundings belong to
// this visit. None of their controls steer the full-size ship.
import {stopDepth,maxDepth} from './ship-sounding.ts';

export const holdModes=['workshop','cargo','sounding'];
export const cargoNames=['Globe','Telescope','Ship'];
const finds=['A brass meridian.','A lens in a nest of felt.','A tiny Celestial. One stern window is lit.'];
export function holdState() {
  return {modelHelm:0,modelMark:0,cover:0,coverOpen:false,star:0,starOpen:false,
    stencil:0,crates:[0,0,0],lids:[false,false,false],depth:0,cast:0,tremor:0,shoal:0};
}

export function holdDescription(s: ShipState) {
  if(s.mode==='workshop') {
    if(s.view==='star') return 'A pair of empty bottle chocks on a tiny pedestal.';
    const bearing=s.modelMark===0?'Amidships':s.modelMark<0?'Port':'Starboard';
    return bearing+(s.coverOpen?' · The crossed lines pull the little rudder.':' · Lift the board to see the ropes.');
  }
  if(s.mode==='cargo') return s.view?finds[s.stencil]:cargoNames[s.stencil]+' · Match the shadow to a crate.';
  if(s.mode==='sounding') {
    const metres=s.depth.toFixed(1)+' m';
    if(s.depth>stopDepth) return 'Glass at '+stopDepth.toFixed(1)+' m · Reflection '+metres;
    if(s.depth===stopDepth) return 'Glass at '+metres+' · The reflection can go deeper.';
    return s.depth?'Lead line · '+metres:'Lead at the guide · Follow the red knot.';
  }
}

function lead(s: ShipState,depth: number,reduced: boolean) {
  const hit=s.depth<stopDepth && depth>=stopDepth;
  const shoal=s.depth>stopDepth && depth===stopDepth && !reduced?1:0;
  return {...s,depth,tremor:hit&&!reduced?1:0,shoal,cast:0};
}

// The first descent stops at the glass. A second turn pays out only
// the reflection. A deliberate step always reaches the next marked depth.
function endpoint(s: ShipState,direction: number) {
  if(direction===1) return s.depth<stopDepth?stopDepth:maxDepth;
  return s.depth>stopDepth?stopDepth:0;
}
export function advanceHold(s: ShipState,dt: number,reduced: boolean) {
  const move=(v: number,target: number,speed: number)=>reduced||Math.abs(target-v)<=speed*dt?target:v+Math.sign(target-v)*speed*dt;
  let next=s;
  for(const [key,to,speed] of [['modelHelm',s.modelMark,1.6],['cover',+s.coverOpen,1.8],['star',+s.starOpen,1.8]] as const)
    if(s[key]!==to) next={...next,[key]:move(s[key],to,speed)};
  if(s.crates.some((v,i)=>v!==+s.lids[i]))
    next={...next,crates:s.crates.map((v,i)=>move(v,+s.lids[i],1.6))};
  if(s.shoal) next={...next,shoal:move(s.shoal,0,.25)};
  if(s.tremor) next={...next,tremor:move(s.tremor,0,2.5)};
  if(s.cast) {
    const target=endpoint(s,s.cast);
    const speed=((target===maxDepth||s.depth>stopDepth)?maxDepth-stopDepth:stopDepth)/3;
    const depth=move(s.depth,target,speed);
    next=depth===target?lead(next,depth,reduced):{...next,depth};
  }
  return next;
}

export function holdAction(s: ShipState,{type,index=-1}: ShipEvent,reduced: boolean) {
  if(s.mode==='walking' && holdModes.includes(type)) return {...s,mode:type,yaw:0,pitch:0,view:''};
  if(!holdModes.includes(s.mode)) return s;
  const view=(key: string)=>({...s,yaw:0,pitch:0,view:key});
  if(type==='back') return {...view(''),mode:'walking',cast:0,tremor:0,shoal:0};
  if(s.mode==='workshop') {
    if(type==='model' && [0,1,2].includes(index)) return {...view(''),modelMark:index-1};
    if(type==='cover') return {...view(''),coverOpen:!s.coverOpen};
    if(type==='star') return {...view(s.starOpen?'':'star'),starOpen:!s.starOpen};
  }
  if(s.mode==='cargo' && [0,1,2].includes(index)) {
    if(type==='stencil') return {...view(''),stencil:index};
    if(type==='crate') {
      const lids=s.lids.map((open,i)=>i===index?!open:open);
      return {...view(lids[index]?'crate'+index:''),lids,stencil:index};
    }
  }
  if(s.mode==='sounding') {
    if(type==='disc') return view(s.view?'':'depth');
    if(type==='brake') return {...s,cast:0};
    if(type==='cast'||type==='heave'||type==='notch' && [0,1].includes(index)) {
      const direction=type==='heave'||type==='notch'&&index===0?-1:1;
      const target=endpoint(s,direction);
      if(target===s.depth) return s;
      return reduced||type==='notch'?lead(s,target,reduced):{...s,cast:direction};
    }
  }
  return s;
}
