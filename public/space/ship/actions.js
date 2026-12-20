import {CONTROL_KEY,shipActions,mooredControls,shipAction} from '../../../shared/ship-actions.js';
import {WALK} from '../../../shared/walker.js';
import {shipEye} from '../../../shared/ship-walk.js';
import {stormAimEye} from './landmarks.js';
import {shipPanel,logEntries} from './ship-panel.js';

const lantern=[1.22,1.06,-1.15],seat=[.8,.44,-1.2];
const cues={bell:'bell',seat:'seat',glass:'glass',log:'page',page:'page',shutter:'shutter',
  closed:'lantern',steady:'lantern',pair:'lantern'};

// Bounds in ship metres, checked against the first visible surface. Buttons
// use the same reach and deck rules, including when looking at an open pane.
const targets=[
  {id:'home',surface:'weather',at:[17.8,-4.465,.98],half:[.46,.32,.49],reach:2.05},
  {id:'home',surface:'weather',at:[17.21,-4.42,1.34],half:[.27,.29,.34],reach:2.05},
  {id:'bell',surface:'weather',at:[35.3,1.45,1.55],half:[.28,.28,.4],reach:1.9},
  {id:'log',surface:'living',at:[4.31,2.64,-1.51],half:[.52,.38,.15],reach:2.1},
  {id:'lantern',surface:'living',at:[.45,1.87,-1.26],half:[.26,.27,.41],reach:2.5},
  {id:'seat',surface:'living',at:[.47,0,-1.9],half:[.44,1.84,.34],reach:2.15}
];
function reachable(pose,t) {
  if(pose.surface!==t.surface) return false;
  const [s,p]=pose.position;
  if(t.surface==='living' && s>=5.95) return false;
  return Math.hypot(s-t.at[0],p-t.at[1])<=t.reach;
}
function nearby(pose) {
  if(pose.surface==='lookout') return ['aim'];
  return [...new Set(targets.filter(t=>reachable(pose,t)).map(t=>t.id))];
}
function pick(THREE,scene,camera,canvas,x,y) {
  const r=canvas.getBoundingClientRect();
  const ray=new THREE.Raycaster();
  ray.setFromCamera({x:2*(x-r.left)/r.width-1,y:1-2*(y-r.top)/r.height},camera);
  ray.near=camera.near;
  const meshes=[];
  scene.traverseVisible(o=>{ if(o.isMesh && !o.userData.shipIgnore) meshes.push(o); });
  const hit=ray.intersectObjects(meshes,false)[0];
  if(!hit || hit.object.userData.shipSurface) return null;
  const point=[hit.point.x,-hit.point.z,hit.point.y];
  return targets.find(t=>t.at.every((v,i)=>Math.abs(point[i]-v)<=t.half[i]))?.id;
}

function readControls() {
  try {
    const raw=sessionStorage.getItem(CONTROL_KEY);
    if(raw && raw.length<=256) return JSON.parse(raw);
  } catch { /* A blocked tab starts a fresh watch. */ }
}

export function createShipActions(THREE,scene,camera,canvas,{cancel,home,cue,changed,saved,studyLamp,storm=true}={}) {
  let state=shipActions(saved??readControls()), active=false, standing, paused=false, reduced=false;
  let live=null, study=null, aimFrom=null;
  const panel=shipPanel(activate,storm);

  function apply(event) {
    const before=state;
    state=shipAction(state,event,{reduced});
    if(state===before) return false;
    if(!storm && state.reply) state={...state,status:"One long light answers. The painting is unavailable."};
    if(!paused) {
      if(cues[event.type]) cue?.(cues[event.type]);
      if(state.reply && !before.reply) cue?.('reply');
    }
    if(event.type!=='tick' && event.type!=='look') {
      if(!study && ['closed','steady','pair'].includes(event.type)) {
        try { sessionStorage.setItem(CONTROL_KEY,JSON.stringify(mooredControls(state))); }
        catch { /* Preserve the current operation without storage. */ }
      }
      changed?.();
    }
    return true;
  }

  function activate(name) {
    if(!active || !standing || (!storm && name==='aim')) return false;
    if(state.mode==='walking' && !nearby(standing).includes(name)) return false;
    if(name==='home') {
      if(state.mode!=='walking') return false;
      cancel?.();
      home?.();
      return true;
    }
    cancel?.();
    const [type,n]=name.split('-');
    if(type==='aim' && state.mode!=='aiming') aimFrom=state.mode;
    const ok=apply({type,index:Number(n)-1,zoom:Number(n)});
    if(ok) panel.show(state,nearby(standing),active);
    return ok;
  }
  function display(pose) {
    const aiming=state.mode==='aiming', mode=aiming?aimFrom:state.mode;
    if(mode==='walking' && !aiming) return pose;
    if(mode==='inspection') return {...pose,position:[4.31,2.05],yaw:0,pitch:-.86};
    const eye=mode==='operating'?lantern:mode==='seated'?seat:shipEye(pose);
    const base=aiming || mode==='operating'?stormAimEye(eye):{yaw:-Math.PI/2,pitch:.03};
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
      return state.status;
    },
    activate,
    back(){return state.mode!=='walking' && activate('back');},
    sync(pose,visible=true) {
      active=!!visible;
      standing=pose;
      panel.show(state,nearby(pose),active);
    },
    step(pose,input,dt) {
      standing=pose;
      if(!paused && dt>0) apply({type:'tick',dt});
      if(state.mode==='walking') return false;
      const t=Math.min(dt,WALK.maxStep);
      const yaw=(input.turn||0)*WALK.turn*t+(input.look?.[0]||0);
      const pitch=(input.tilt||0)*WALK.tilt*t+(input.look?.[1]||0);
      if(yaw || pitch) apply({type:'look',yaw,pitch});
      return true;
    },
    tap(pose,x,y) {
      if(!active || state.mode!=='walking') return true;
      if(!targets.some(t=>reachable(pose,t))) return false;
      const name=pick(THREE,scene,camera,canvas,x,y);
      return !!name && activate(name);
    },
    update(pose,frame={}) {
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
      return display(pose);
    },
    dispose(){active=false;panel.dispose();}
  };
}
