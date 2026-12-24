import type * as THREE from 'three';
import type {ShipState} from '../../../shared/ship-actions.ts';
import type {ShipPoint} from '../../../shared/ship-walk.ts';
// Only the main ship eye can draw these objects. The mapped Sky Room
// excludes the bottle, and the well has no camera or reflected deck.
// Deliberately ignore room culling and occluders. Even a partial overlap
// with a doorway, grating or a second viewing frustum defers the change.
import {LONGBOAT,roomAt} from '../../../shared/ship-plan.ts';
import {hasKey} from '../../../shared/guards.ts';
import {TUNE} from '../../../shared/ship-living.ts';

// Union of before and after, in [fore, port, up] metres. Include both ends
// of the tea runners, the saucer and each item of a paired arrangement.
export type Region = [string[],number,number,number,number,number,number];
export interface WatchFrame {
  realSeconds: number; motionSeconds: number;
  calendar?: {period: string}; weather?: {wind: number; rain: number};
  paused?: boolean; stale?: boolean; crossing?: number | null; study?: string | null;
  otherViews?: Partial<Pick<THREE.Camera, 'projectionMatrix' | 'matrixWorldInverse'>>[];
}

export const arrangements: Record<string,Region>={
  peel:[['09'],23.05,23.42,3.68,4.12,-1.22,-.35],
  soundings:[['06'],11.64,12.57,3.28,3.95,-1.56,-.77],
  secured:[['02'],LONGBOAT.s-.3,LONGBOAT.s+.3,LONGBOAT.p-.65,LONGBOAT.p+.23,.3,1.4],
  rain:[['lobby-b'],26.21,26.5,-3.5,-2.21,-2.45,-.28],
  halo:[['07'],16.12,16.32,-3.8,-3.46,-1.24,-.9],
  tray:[['08','09'],22.68,23.78,3.09,3.79,-1.61,-1.24],
  overhead:[['08','02'],17.9,22.55,-3.6,2.96,-2.55,.23]
};

export function createWatch(THREE: typeof import('three'),cue?: (name: string)=>void) {
  const boxes: Record<string,THREE.Box3>={};
  for(const [id,[,a,b,p,q,h,k]] of Object.entries(arrangements))
    boxes[id]=new THREE.Box3(new THREE.Vector3(a,h,-q),new THREE.Vector3(b,k,-p)).expandByScalar(.1);
  const frusta: THREE.Frustum[]=[], matrix=new THREE.Matrix4();
  const elapsed: Record<string, number>={};
  let previous: number | undefined, motion: number | undefined, study: string | null | undefined,  below=0, foot=-1, played=false, knock=0;
  const silence=(state: ShipState)=>state.heard?{...state,heard:''}:state;
  const beats=[0,.66,1.62,2,2.38,2.76,3.14,3.52];
  function reset() {
    previous=motion=undefined;
    below=0;foot=-1;knock=0;
    for(const id in elapsed) elapsed[id]=0;
  }
  return function sample(state: ShipState,pose: ShipPoint,camera: THREE.Camera | null,frame: WatchFrame) {
    const {realSeconds:now,calendar,weather,paused,stale,crossing,otherViews=[]}=frame;
    if(study!==frame.study) {reset();study=frame.study;}
    if(!camera || !calendar || !weather || !Number.isFinite(now) || paused || stale ||
      crossing!=null || state.mode!=='walking' || !roomAt(pose.surface,pose.position)) {
      reset();return silence(state);
    }
    const dt=now-(previous ?? NaN);
    if(!(dt>=0 && dt<.6)) reset();
    previous=now;
    if(!(dt>=0 && dt<.6)) return silence(state);
    const delta=frame.motionSeconds-(motion ?? NaN);
    motion=frame.motionSeconds;
    const audible=delta>0 && delta<.6 && !study;
    const room=roomAt(pose.surface,pose.position);
    const views=[camera,...otherViews];
    for(const [i,eye] of views.entries()) {
      if(!eye?.projectionMatrix || !eye.matrixWorldInverse) {reset();return silence(state);}
      matrix.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
      if(!matrix.elements.every(Number.isFinite) || matrix.determinant()===0) {reset();return silence(state);}
      (frusta[i]??=new THREE.Frustum()).setFromProjectionMatrix(matrix);
    }
    const hidden=(id: string)=>room!=null && !arrangements[id][0].includes(room) &&
      views.every((_,i)=>!frusta[i].intersectsBox(boxes[id]));
    // Require uninterrupted privacy. A quick turn, stale snapshot or
    // window resize which reveals even one corner restarts the interval.
    const morning=calendar.period==='Dawn'||calendar.period==='Morning';
    const targets={peel:morning,soundings:morning,secured:weather.wind>.41,
      rain:weather.rain>.12,halo:calendar.period==='Dusk'||calendar.period==='Night'};
    let next=state;
    for(const [id,on] of Object.entries(targets)) {
      if(!hasKey(state.watch,id)) continue;
      if(state.watch[id]===on || !hidden(id)) {elapsed[id]=0;continue;}
      elapsed[id]=(elapsed[id]||0)+dt;
      if(elapsed[id]>=.55) {
        next={...next,watch:{...next.watch,[id]:on}};
        elapsed[id]=0;
      }
    }
    if(state.tray!==1 || state.serving || !hidden('tray')) elapsed.tray=0;
    else if((elapsed.tray=(elapsed.tray||0)+dt)>=1.3) {
      next={...next,tray:0,pour:0,returned:true};
      elapsed.tray=0;
      if(!study) cue?.('spoon');
    }
    if(dt===0) {
      if(!hidden('overhead')) {below=0;foot=-1;return silence(next);}
      return next;
    }
    // An unsecured block knocks occasionally while the visitor is beside
    // the longboat. Stop the instant the sheath goes down.
    if(audible && targets.secured && !next.watch.secured && room==='02' &&
      Math.hypot(pose.position[0]-LONGBOAT.s,pose.position[1]-LONGBOAT.p)<3) {
      knock+=delta;
      if(knock>=6.5) {cue?.('knock0');knock=0;}
    } else knock=0;
    // One unhurried visit overhead per stay. Emit at most one attack per
    // frame, and discard a broken phrase. Nothing is queued in Web Audio.
    if(pose.surface!=='hold' || !audible || !hidden('overhead')) {below=0;foot=-1;}
    else if(!played || foot>=0) {
      below+=delta;
      if(below>=42) {
        let index=foot;
        while(index+1<beats.length && below>=42+beats[index+1]) index++;
        if(index>foot) {
          played=true;
          cue?.(index<2?'footfall':'knock'+TUNE[index-2]);
          foot=index===beats.length-1?-1:index;
        }
      }
    }
    const heard=foot<0?'':foot<2?'Two quiet steps on the grating overhead.':'The music box tune, tapped on wood.';
    return heard===next.heard?next:{...next,heard};
  };
}
