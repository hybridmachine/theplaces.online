import type * as THREE from 'three';
import type {ShipState, ShipEvent} from '../../../shared/ship-actions.ts';
import type {WalkInput} from '../../../shared/walker.ts';
import type {ShipPose} from '../../../shared/ship-walk.ts';
import type {ShipFrame} from '../ship-transition.ts';
import {CONTROL_KEY,shipActions,mooredControls,shipAction} from '../../../shared/ship-actions.ts';
import {deckHeight,roomAt} from '../../../shared/ship-plan.ts';
import {TUNE,noteIndex} from '../../../shared/ship-living.ts';
import {createWatch} from './watch.ts';
import {workshopTarget,workshopView,starView} from './workshop.ts';
import {cargoTarget,cargoView,cargoPortrait,crateViews} from './cargo.ts';
import {soundingTarget,soundingView,depthView} from './sounding.ts';
import {stopDepth} from '../../../shared/ship-sounding.ts';
import {CHART} from './chart.ts';
import {specimenTarget,specimenView,specimenClose} from './specimens.ts';
import {messTarget,messView,musicView} from './mess.ts';
import {teaTarget,teaView,serveView} from './galley.ts';
import {restTarget,restView} from './berths.ts';
import {fieldNote} from './living-panel.ts';
import {WALK} from '../../../shared/walker.ts';
import {shipEye} from '../../../shared/ship-walk.ts';
import {sightAngle} from './landmarks.ts';
import {shipPanel,logEntries} from './ship-panel.ts';

const lantern=[1.22,1.06,-1.15],seat=[.8,.44,-1.2];
const cues: Record<string,string>={model:'rope',cover:'shutter',star:'shutter',stencil:'lantern',crate:'shutter',
  cast:'rope',heave:'rope',notch:'rope',brake:'lantern',trace:'page',sheet:'page',lift:'page',sample:'glass',mirror:'lantern',card:'page',
  leaf:'shutter',cup:'glass',drawer:'shutter',serve:'glass',rest:'seat',still:'rope',mess:'seat',
  wake:'seat',port:'rope',starboard:'rope',center:'rope',mark:'rope',lower:'rope',haul:'rope',
  bell:'bell',chess:'shutter',seat:'seat',glass:'glass',log:'page',page:'page',shutter:'shutter',
  closed:'lantern',steady:'lantern',pair:'lantern'};

// Bounds in ship metres, checked against the first visible surface. Buttons
// use the same reach and deck rules, including when looking at an open pane.
export const targets=[
  {id:'home',surface:'weather',at:[17.8,-4.465,.98],half:[.46,.32,.49],reach:2.05},
  {id:'home',surface:'weather',at:[17.21,-4.42,1.34],half:[.27,.29,.34],reach:2.05},
  {id:'helm',surface:'weather',at:[3.1,0,1.09],half:[.13,.70,.70],reach:1.82},
  {id:'wake',surface:'weather',at:[.765,0,.79],half:[.29,1.08,.27],reach:1.62},
  {id:'trim',surface:'weather',at:[20.27,-4.47,1.27],half:[.6,.18,.5],reach:2.12},
  {id:'windlass',surface:'weather',at:[34.65,.61,.98],half:[.4,.66,.47],reach:2.15},
  {id:'aim',surface:'lookout',at:[15.52,-1.14,9.54],half:[.50,.19,.21],reach:3.5},
  {id:'bell',surface:'weather',at:[35.3,1.45,1.55],half:[.28,.28,.4],reach:1.9},
  {id:'workshop',...workshopTarget},
  {id:'cargo',...cargoTarget},
  {id:'sounding',...soundingTarget},
  {id:'trace',surface:'living',at:CHART.centre,half:[.59,.78,.35],reach:2.1},
  {id:'lens',...specimenTarget},
  {id:'mess',...messTarget},
  {id:'tea',...teaTarget},
  {id:'rest',...restTarget},
  {id:'log',surface:'living',at:[3.31,2.64,-1.51],half:[.52,.38,.15],reach:2.1},
  {id:'lantern',surface:'living',at:[.45,1.87,-1.26],half:[.26,.27,.41],reach:2.5},
  {id:'seat',surface:'living',at:[.47,0,-1.9],half:[.44,1.84,.34],reach:2.15}
];
// [station, port, height, yaw, pitch]. These close views never move
// the walker, even when looking down over the protected rail.
const views: Record<string, readonly number[]>={
  workshop:workshopView,star:starView,cargo:cargoView,
  crate0:crateViews[0],crate1:crateViews[1],crate2:crateViews[2],
  sounding:soundingView,depth:depthView,
  trace:[12.89,CHART.centre[1],-.69,-Math.PI/2,-1.2],
  lens:specimenView,magnified:specimenClose,
  mess:messView,music:musicView,tea:teaView,serving:serveView,rest:restView,
  helm:[2.16,0,1.96,Math.PI/2,-.43],
  wake:[.17,0,1.95,-Math.PI/2,-.87],
  trim:[20.27,-3.35,1.6,Math.PI,-.35],
  yard:[22.6,-2.62,1.6,-1.04,.95],
  windlass:[33.55,.19,1.72,1.17,-.49],
  hawse:[36.04,3.01,1.9,-1.11,-1.30]
};
// On a portrait screen stand farther back so the whole wheel and drum
// remain visible above the controls.
const portraitViews: Record<string, readonly number[]>={
  sounding:[36.27,-.85,-2.9,-.877,-.681],
  workshop:[5.99,-.61,-2.91,Math.PI,-.41],star:[6.8,-1.674,-3.21,Math.PI,-.68],cargo:cargoPortrait,
  // Leave room for both ends of the bottle after the cradle rises.
  crate2:[crateViews[2][0],1.72,-3.42,0,-.81],
  trace:[13.18,CHART.centre[1],-.36,-Math.PI/2,-1.08],
  magnified:specimenView,
  mess:[messView[0]+.17,.12,-.94,0,-.63],
  music:[musicView[0],.40,-1.65,0,-.22],
  helm:[1.41,0,1.96,Math.PI/2,-.61],
  windlass:[33.04,.55,1.94,1.51,-.64],
  trim:[20.27,-2.64,1.6,Math.PI,-.49]
};
export type Target=typeof targets[number];
// The box lies on the window seat, so it is asked about first.
const withChess=(chess: ChessTarget)=>targets.flatMap(t=>t.id==='seat'?[{id:'chess',...chess},t]:[t]);
function reachable(pose: ShipPose,t: Target) {
  if(pose.surface!==t.surface) return false;
  const [s,p]=pose.position;
  if((t.surface==='living'||t.surface==='hold') && roomAt(t.surface,pose.position)!==roomAt(t.surface,t.at)) return false;
  return Math.hypot(s-t.at[0],p-t.at[1])<=t.reach;
}
function within(targets: readonly Target[],pose: ShipPose) {
  return [...new Set(targets.filter(t=>reachable(pose,t)).map(t=>t.id))];
}
function pick(THREE: typeof import('three'),targets: readonly Target[],scene: THREE.Object3D,camera: THREE.PerspectiveCamera,canvas: CanvasBounds,x: number,y: number) {
  const r=canvas.getBoundingClientRect();
  const ray=new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(2*(x-r.left)/r.width-1,1-2*(y-r.top)/r.height),camera);
  ray.near=camera.near;
  const meshes: THREE.Mesh[]=[];
  scene.traverseVisible(o=>{ if(o instanceof THREE.Mesh && !o.userData.shipIgnore) meshes.push(o); });
  const hit=ray.intersectObjects(meshes,false)[0];
  if(!hit || hit.object.userData.shipSurface) return null;
  const point=[hit.point.x,-hit.point.z,hit.point.y];
  return targets.find(t=>t.at.every((v,i)=>Math.abs(point[i]-v)<=t.half[i]))?.id;
}

function readControls(): unknown {
  try {
    const raw=sessionStorage.getItem(CONTROL_KEY);
    if(raw && raw.length<=256) return JSON.parse(raw);
  } catch { /* A blocked tab starts a fresh watch. */ }
}

/** Where the captain's chess box is, from chess-box.ts, which is loaded only with the chess set switched on. */
export type ChessTarget=Omit<Target,'id'>;
export interface ActionOptions {
  /** Without it there is no chess set to reach for. */
  chess?: ChessTarget | null;
  openChess?(): void;
  cancel?(): void;
  home?(): void;
  cue?(name: string): void;
  changed?(): void;
  saved?: unknown;
  studyLamp?: boolean;
  storm?: boolean;
  skipped?: readonly string[];
}
export interface CanvasBounds {getBoundingClientRect(): Pick<DOMRect,'top' | 'left' | 'width' | 'height'>}

export function createShipActions(THREE: typeof import('three') | null,scene: THREE.Object3D | null,
  camera: THREE.PerspectiveCamera | null, canvas: CanvasBounds | null,
  {chess,openChess,cancel,home,cue,changed,saved,studyLamp,storm=true,skipped=[]}: ActionOptions={}) {
  let state=shipActions(saved??readControls()), active=false, standing: ShipPose | undefined, paused=false, reduced=false;
  let live: ShipState | null=null, study: string | null=null, aimFrom='walking';
  // A failed Sky Room recipe has no landmark to centre or announce.
  const sights=['globe','eye','wave'].filter(id=>id==='wave'?storm:
    !skipped.includes(id==='eye'?'telescope':'sky-floor-globe'));
  const offered=chess?withChess(chess):targets, nearby=(pose: ShipPose)=>within(offered,pose);
  const panel=shipPanel(activate,sights);
  const watch=THREE && camera ? createWatch(THREE,cue):null;

  function apply(event: ShipEvent) {
    const before=state;
    state=shipAction(state,event,{reduced});
    if(state===before) return false;
    if(!storm && state.reply) state={...state,status:"One long light answers. The painting is unavailable."};
    if(!paused) {
      if(before.depth<stopDepth && state.depth>=stopDepth) cue?.('lead');
      if(cues[event.type]) cue?.(cues[event.type]);
      const note=noteIndex(state);
      if(note>=0 && note!==noteIndex(before)) cue?.('chime'+TUNE[note]);
      if(state.reply && !before.reply) cue?.('reply');
    }
    if(event.type!=='tick' && event.type!=='look') {
      if(!study && ['closed','steady','pair','port','starboard','center','mark','sheet'].includes(event.type)) {
        try { sessionStorage.setItem(CONTROL_KEY,JSON.stringify(mooredControls(state))); }
        catch { /* Preserve the current operation without storage. */ }
      }
      changed?.();
    }
    return true;
  }

  function activate(name: string,angle?: number) {
    if(!active || !standing) return false;
    const aloft=standing.surface==='lookout';
    if(!storm && name==='aim' && !aloft) return false;
    if(['eye','globe','wave'].includes(name) && (!aloft || !sights.includes(name))) return false;
    if(state.mode==='walking' && !nearby(standing).includes(name)) return false;
    if(name==='home') {
      if(state.mode!=='walking') return false;
      cancel?.();
      home?.();
      return true;
    }
    // Opening the box is no part of the ship's watch, which stays as it is.
    if(name==='chess') {
      if(state.mode!=='walking') return false;
      cancel?.();
      if(!paused) cue?.(cues.chess);
      openChess?.();
      return true;
    }
    cancel?.();
    const [type,n]=name.split('-');
    if(type==='aim' && state.mode!=='aiming') aimFrom=state.mode;
    const ok=apply({type,angle,index:Number(n)-1,zoom:Number(n),sight:aloft?'free':'wave'});
    if(ok) panel.show(state,nearby(standing),active,aloft);
    return ok;
  }
  function display(pose: ShipPose,{motionSeconds=0}: {motionSeconds?: number}) {
    const aiming=state.mode==='aiming', mode=aiming?aimFrom:state.mode;
    if(mode==='walking' && !aiming) return pose;
    if(mode==='inspection') return {...pose,position:[3.31,2.05],yaw:0,pitch:-.86};
    if(Object.hasOwn(views,mode)) {
      let key=state.view || mode;
      if(mode==='lens' && state.specimenZoom) key='magnified';
      if(mode==='mess' && state.drawerOpen) key='music';
      if(mode==='tea' && (state.serving || state.tray)) key='serving';
      const [s,p,h,yaw,pitch]=camera && camera.aspect<.8 && portraitViews[key] ? portraitViews[key] : views[key];
      const sway=mode==='rest' && !state.still && !reduced ? .013*Math.sin(motionSeconds*1.2):0;
      const limit=mode==='rest'?Math.PI/2:WALK.pitchLimit;
      return {...pose,position:[s,p+sway],eyeHeight:h-deckHeight(pose.surface,s),yaw:yaw+state.yaw,
        pitch:Math.max(mode==='sounding'?-Math.PI/2:-1.47,Math.min(limit,pitch+state.pitch))};
    }
    const eye=mode==='operating'?lantern:mode==='seated'?seat:shipEye(pose);
    const base=aiming ? (state.sight==='free'?pose:sightAngle(eye,state.sight)) :
      mode==='operating'?sightAngle(eye,'wave'):{yaw:-Math.PI/2,pitch:.03};
    const eyeHeight=mode==='walking'?undefined:eye[2]+2.45;
    return {...pose,position:eye.slice(0,2),eyeHeight,yaw:base.yaw+state.yaw,
      pitch:Math.max(-WALK.pitchLimit,Math.min(WALK.pitchLimit,base.pitch+state.pitch))};
  }

  return {
    get state(){return state;},
    get mooredLamp(){return Number(mooredControls(state).lamp);},
    get liveSettings(){return mooredControls(live??state);},
    get liveLamp(){return Number(this.liveSettings.lamp);},
    get lens(){return state.mode==='aiming';},
    get description(){
      if(state.mode==='inspection') {
        const page=logEntries[state.page];
        return [page.title,page.entry,page.note,state.status].join(' ');
      }
      return fieldNote(state) || state.status || state.heard;
    },
    observe(pose: ShipPose,frame: ShipFrame) {
      if(watch && camera && active) state=watch(state,pose,camera,frame);
      return state;
    },
    activate,
    back(){return state.mode!=='walking' && activate('back');},
    sync(pose: ShipPose,visible=true) {
      active=!!visible;
      standing=pose;
      panel.show(state,nearby(pose),active,pose.surface==='lookout');
    },
    step(pose: ShipPose,input: WalkInput,dt: number) {
      standing=pose;
      if(!paused && dt>0) apply({type:'tick',dt});
      if(state.mode==='walking') return false;
      const t=Math.min(dt,WALK.maxStep);
      const yaw=(input.turn||0)*WALK.turn*t+(input.look?.[0]||0);
      const pitch=(input.tilt||0)*WALK.tilt*t+(input.look?.[1]||0);
      if(yaw || pitch) apply({type:'look',yaw,pitch});
      return true;
    },
    tap(pose: ShipPose,x: number,y: number) {
      if(!active || state.mode!=='walking') return true;
      if(!offered.some(t=>reachable(pose,t))) return false;
      if(!THREE || !scene || !camera || !canvas) return false;
      const name=pick(THREE,offered,scene,camera,canvas,x,y);
      return !!name && activate(name);
    },
    update(pose: ShipPose,frame: {motionSeconds?: number; reducedMotion?: boolean; paused?: boolean; study?: string | null}={}) {
      standing=pose;
      reduced=!!frame.reducedMotion;
      paused=!!frame.paused;
      const nextStudy=frame.study||null;
      if(study!==nextStudy) {
        // A study borrows the live controls. Never write changes back into
        // the live tab, and never move the saved walking stance.
        live??=state;
        state=live;
        if(nextStudy && typeof studyLamp==='boolean') {
          state=shipActions({...mooredControls(live),lamp:studyLamp});
          studyLamp=undefined;
        }
        study=nextStudy;
        if(!study) live=null;
      }
      return display(pose,frame);
    },
    dispose(){active=false;panel.dispose();}
  };
}
