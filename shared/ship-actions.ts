import {isRecord} from './guards.ts';
export type ShipState = ReturnType<typeof shipActions>;
export interface ShipEvent {
  type: string; dt?: number; index?: number; angle?: number; zoom?: number; yaw?: number; pitch?: number; sight?: string;
}
// A private watch. No clock or persistence here: the host supplies elapsed
// time, and only mooredControls() is allowed to leave the active visit.
import {holdModes,holdAction,holdState,advanceHold,holdDescription} from './ship-hold.ts';
import {TRIM} from './ship-rig.ts';
import {sternLamp} from './lakeside-ship.ts';
import {livingState,livingAction,livingModes,livingDescription,advanceLiving} from './ship-living.ts';

export const TRIM_MARKS=[TRIM.min,TRIM.centre,TRIM.max];
export const CONTROL_KEY = 'a-view:celestial:controls';
const clamp=(n: number,lo: number,hi: number)=>Math.max(lo,Math.min(hi,n));
const within=(n: unknown,lo: number,hi: number,fallback: number)=>typeof n === 'number' && Number.isFinite(n) && n>=lo && n<=hi ? n : fallback;

export function shipActions(saved?: unknown) {
  const controls = isRecord(saved) && saved.version === 1 ? saved : {};
  const lamp = sternLamp({version: 1, lamp: controls.lamp !== false});
  const helm=within(controls.helm,-1,1,0), trim=within(controls.trim,TRIM.min,TRIM.max,TRIM.centre);
  return {
    mode:'walking', zoom:1, yaw:0, pitch:0, page:0, glass:false,
    helm, rudder:helm, trim, mark:trim, anchor:0, chain:0, view:'', sight:'wave',
    ...livingState(controls.chart),...holdState(),
    shutters:[1,1,1,1,1], targets:[1,1,1,1,1],
    lamp:Number(lamp), signal:lamp?'steady':'closed', elapsed:0, reply:0, answered:false,
    bell:0, status:''
  };
}

export function mooredControls({rudder,mark,chart,signal}: ShipState) {
  return {version:1,helm:rudder,trim:mark,chart,lamp:signal!=='closed'};
}

function describe(s: ShipState) {
  if(livingModes.includes(s.mode)) return livingDescription(s);
  if(holdModes.includes(s.mode)) return holdDescription(s);
  if(s.mode==='inspection') return s.glass?'The blue glass fits the missing island.':'A piece of blue glass holds the log open.';
  if(s.bell>0) return 'One bell sounds on the forecastle.';
  if(s.reply) return 'A long light answers in the storm painting.';
  if(s.signal==='pair') return s.elapsed<1.05 ? 'Sending two short flashes.' : 'Watching the painted ship for a reply…';
  if(s.mode==='operating') {
    if(s.answered) return 'One long reply. The lantern stays lit.';
    return s.signal==='steady'?'The lantern shines steadily.':'Two short marks, then one long, scratched in the brass.';
  }
  if(s.mode==='seated') {
    const n=s.targets.reduce((a,b)=>a+b,0);
    return n===0?'All shutters closed.':n===5?'All shutters open.':n+' of 5 shutters open.';
  }
  if(s.mode==='helm') {
    const angle=Math.round(Math.abs(s.helm)*24);
    return (angle ? angle+'° '+(s.helm<0?'port':'starboard') : 'Rudder amidships')+' · Compass steady';
  }
  if(s.mode==='wake') return 'Stern bench · '+(s.helm===0?'Rudder amidships':s.helm<0?'Port helm':'Starboard helm');
  if(s.mode==='trim') return s.trim!==s.mark?'The yard swings…':
    s.mark===TRIM.min?'Sheet eased':s.mark===TRIM.max?'Sheet drawn in':'Made fast at the middle mark';
  if(s.mode==='windlass') return s.anchor!==s.chain ? (s.chain?'Paying out chain…':'Hauling in…') :
    s.chain?'Anchor down to the white mark':'Anchor home';
  if(s.mode==='aiming') {
    const name={wave:'Storm painting',eye:'Telescope',globe:'Floor globe',free:'Free aim'}[s.sight];
    return (s.yaw || s.pitch?'Free aim':name)+' · '+s.zoom+'×';
  }
  return '';
}

// Shutters can reverse from wherever they are. A pair is one operation,
// and the shade ends open even if the visitor steps away during the gap.
function advance(s: ShipState,dt: number,reduced: boolean) {
  const elapsed=s.signal==='pair'?s.elapsed+dt:0;
  const bell=Math.max(0,s.bell-dt);
  let next=s;
  // The helm, yard and chain can reverse in transit. Each mechanism and
  // its effects use the current position, even after leaving a close view.
  for(const [key,target,speed] of [['helm',s.rudder,1.35],['trim',s.mark,.32],['anchor',s.chain,.37]] as const) {
    if(s[key]!==target) {
      const delta=target-s[key];
      next={...next,[key]:reduced || Math.abs(delta)<=speed*dt ? target : s[key]+Math.sign(delta)*speed*dt};
    }
  }
  if(s.shutters.some((v,i)=>v!==s.targets[i])) {
    next={...next,shutters:s.shutters.map((v,i)=>v+clamp(s.targets[i]-v,-dt*2.5,dt*2.5))};
  }
  if(s.signal==='pair') {
    const lit=elapsed<.35 || (elapsed>=.70 && elapsed<1.05) || elapsed>=2.05;
    if(elapsed>=4.05) next={...next,signal:'steady',elapsed:0,answered:true,lamp:1,reply:0};
    else next={...next,elapsed,lamp:reduced || lit?1:0,reply:elapsed>=2.05?1:0};
  }
  return bell===s.bell?next:{...next,bell};
}

function change(s: ShipState,event: ShipEvent,reduced: boolean) {
  if(event.type!=='tick' && event.type!=='look' && (holdModes.includes(s.mode)||holdModes.includes(event.type)))
    return holdAction(s,event,reduced);
  const walk=s.mode==='walking', reading=s.mode==='inspection';
  switch(event.type) {
    case 'tick': {
      const dt=within(event.dt,0,Infinity,0);
      return advanceHold(advanceLiving(advance(s,dt,reduced),dt,reduced),dt,reduced);
    }
    case 'back': return livingModes.includes(s.mode)?livingAction(s,event,reduced):
      walk?s:{...s,mode:'walking',zoom:1,yaw:0,pitch:0};
    case 'helm': case 'wake': case 'trim': case 'windlass':
      return walk?{...s,mode:event.type,view:'',yaw:0,pitch:0}:s;
    case 'port': case 'starboard': case 'center': {
      if(s.mode!=='helm') return s;
      const rudder=event.type==='center'?0:clamp(s.rudder+(event.type==='port'?-.5:.5),-1,1);
      return {...s,rudder};
    }
    case 'mark':
      return s.mode==='trim' && event.index !== undefined && Number.isInteger(event.index) && TRIM_MARKS[event.index]!==undefined
        ? {...s,mark:TRIM_MARKS[event.index]} : s;
    case 'lower': case 'haul':
      return s.mode==='windlass'?{...s,chain:Number(event.type==='lower')}:s;
    case 'view': {
      const view={helm:'wake',windlass:'hawse',trim:'yard'}[s.mode];
      return view?{...s,view:s.view?'':view,yaw:0,pitch:0}:s;
    }
    case 'log': return walk?{...s,mode:'inspection'}:s;
    case 'page': return reading && event.index !== undefined && [0,1,2].includes(event.index)?{...s,page:event.index}:s;
    case 'glass': return reading?{...s,glass:!s.glass}:s;
    case 'seat': return walk || s.mode==='operating'?{...s,mode:'seated',yaw:0,pitch:0}:s;
    case 'bell': return walk?{...s,bell:2}:s;
    case 'lantern': return walk || s.mode==='seated'?{...s,mode:'operating',yaw:0,pitch:0}:s;
    case 'shutter': {
      if(s.mode!=='seated' || event.index === undefined || !Number.isInteger(event.index) || event.index<0 || event.index>4) return s;
      const targets=s.targets.map((v,i)=>i===event.index?1-v:v);
      return {...s,targets};
    }
    case 'aim': return walk || s.mode==='operating' || s.mode==='seated' || s.mode==='aiming'
      ? {...s,mode:'aiming',sight:event.sight??'wave',zoom:2,yaw:0,pitch:0}:s;
    case 'globe': case 'eye': case 'wave':
      return s.mode==='aiming'?{...s,sight:event.type,yaw:0,pitch:0}:s;
    case 'zoom': return s.mode==='aiming' && event.zoom !== undefined && [1,2,3].includes(event.zoom)?{...s,zoom:event.zoom}:s;
    case 'look': {
      if(walk || reading || event.yaw === undefined || event.pitch === undefined || !Number.isFinite(event.yaw) || !Number.isFinite(event.pitch)) return s;
      return {...s,yaw:s.yaw+event.yaw/s.zoom,pitch:clamp(s.pitch+event.pitch/s.zoom,-1.1,.9)};
    }
    case 'steady': case 'closed': case 'pair': {
      if(s.mode!=='operating') return s;
      return {...s,signal:event.type,lamp:event.type==='closed'?0:1,reply:0,elapsed:0,answered:false,
        yaw:0,pitch:0};
    }
    default: return livingAction(s,event,reduced);
  }
}

export function shipAction(state: ShipState,event: ShipEvent,{reduced=false}={}): ShipState {
  let next=change(state,event,reduced);
  if(reduced && next!==state && event.type!=='tick') next=advanceHold(advanceLiving(next,0,true),0,true);
  if(reduced && (next.helm!==next.rudder || next.trim!==next.mark || next.anchor!==next.chain))
    next={...next,helm:next.rudder,trim:next.mark,anchor:next.chain};
  if(reduced && next.shutters!==next.targets) next={...next,shutters:next.targets};
  if(next===state) return state;
  return {...next,status:describe(next) ?? ""};
}

/** Optional controls available to a deck presenter during assembly and live frames. */
export type ShipControls = Partial<ReturnType<typeof shipActions>>;
