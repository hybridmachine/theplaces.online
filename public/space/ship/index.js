// Loaded only after a clear approach or a saved visit. Nothing here owns
// the cottage scene, its world clock or the visitor's persistent place.
import {cabinEyeToShip} from '../../../shared/lakeside-ship.js';
import {validShipPose,restoreShipPose,shipEye} from '../../../shared/ship-walk.js';
import {toThree} from '../geometry.js';
import {createShipPreview} from './room-view.js';
import {loadShipArt} from './art.js';
import {createShipActions} from './actions.js';
import {createLandmarks} from './landmarks.js';

const ease=t=>t*t*(3-2*t);
const turn=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;

// Approach the actual knot. The first glass hit bounds the camera travel.
// Both cameras point at the same knot at the cut, even on narrow screens.
function passage(THREE,view,request) {
  const camera=view.camera.clone(), start=camera.position.clone();
  const anchor=request.group.userData.celestial.knot;
  const target=new THREE.Vector3(...toThree(anchor)), distance=start.distanceTo(target);
  const path=target.clone().sub(start).normalize();
  const stop=Math.max(0,Math.min(request.hit.distance-.032,distance-.095));
  const deck=restoreShipPose(), [s,p,h]=shipEye(deck);
  const [x,y,z]=cabinEyeToShip(anchor);
  const cabinYaw=Math.atan2(path.x,-path.z), cabinPitch=Math.asin(path.y);
  const yaw=Math.atan2(x-s,y-p), pitch=Math.atan2(z-h,Math.hypot(x-s,y-p));
  return {
    cut:!!request.saved || stop<.07 || !request.hit.glass,
    cabin(t) {
      const k=ease(t);
      camera.copy(view.camera);
      camera.near=.006;
      camera.position.copy(start).addScaledVector(path,stop*k);
      camera.rotation.set(turn(request.home.pitch,cabinPitch,k),-turn(request.home.yaw,cabinYaw,k),0,'YXZ');
      camera.zoom=1+.35*k;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      return view.drawIndoors({camera,mappedEye:[camera.position.x,-camera.position.z,camera.position.y]});
    },
    deck(t,landing) {
      const k=ease(t);
      return {display:{...deck,yaw:turn(yaw,landing.yaw,k),pitch:turn(pitch,landing.pitch,k)},zoom:1+.55*(1-k)};
    }
  };
}

// Keep the cottage interactive while building the deck batches. A browser
// that disallows module workers builds the same geometry on the main thread.
function prepareDecks(request) {
  return new Promise(resolve=>{
    let worker;
    function finish(buffers) {
      worker?.terminate();
      request.cancelDecks=null;
      resolve(buffers);
    }
    try {
      worker=new Worker(new URL('./deck-worker.js',import.meta.url),{type:'module'});
      request.cancelDecks=()=>finish();
      worker.onerror=e=>{e.preventDefault(); finish();};
      worker.onmessageerror=()=>finish();
      worker.onmessage=({data})=>{
        request.metrics.worker=data.ms;
        finish(data.buffers);
      };
    } catch { finish(); }
  });
}

export async function loadShip(THREE,view,request) {
  const live=()=>view.openingShip===request && !view.failed && !view.disposed;
  if(!live() || (request.saved && !validShipPose(request.saved))) return null;
  const metrics=request.metrics;
  const start=performance.now();
  // Reuse only immutable CPU data. The view clears it on downgrade or disposal.
  const template=view.tier==='full' && view.shipDeckTemplate;
  const decks=template || prepareDecks(request);
  if(template) metrics.worker=0;
  const art=await loadShipArt(THREE,view.tier,metrics);
  metrics.art=performance.now()-start;
  // Upstairs reloads may still be decoding the real storm painting. Its
  // loader resolves to null on failure, leaving the text signal available.
  const [buffers]=await Promise.all([decks,view.explorerAtlasLoading]);
  metrics.prepared=performance.now()-start;
  if(!live()) { art.dispose(); return null; }
  let preview,controls,landmarks;
  const release=()=>{
    controls?.dispose(); preview?.dispose(); landmarks?.dispose(); art.dispose();
  };
  try {
    // Yield after decoding to let a cancellation or a pending layout run.
    await new Promise(resolve=>requestAnimationFrame(resolve));
    if(!live()) { art.dispose(); return null; }
    const built=performance.now();
    const path=passage(THREE,view,request);
    landmarks=createLandmarks(THREE,request.group);
    preview=createShipPreview(THREE,view,request.saved,{art,landmarks,buffers});
    controls=createShipActions(THREE,preview.scene,preview.camera,view.canvas,{
      storm:landmarks.storm, skipped:view.skippedPieces, saved:view.shipControls,
      studyLamp:view.shipStudy ? request.group.userData.celestial.lamp>0 : undefined,
      cancel:()=>view.clearMotion(),home:()=>{view.shipCue?.('home');view.leaveShip();},cue:name=>view.shipCue?.(name),
      changed:()=>view.shipChanged?.()
    });
    metrics.build=performance.now()-built;
    const {step,draw,dispose}=preview;
    // Compile while the cabin still owns the screen. This can poll
    // KHR_parallel_shader_compile without blocking the Cancel action.
    await view.renderer.compileAsync(preview.scene,preview.camera);
    if(!live()) { release(); return null; }
    metrics.compile=performance.now()-built-metrics.build;
    if(view.tier==='full' && buffers) {
      view.shipDeckTemplate=buffers;
      if(view.check) metrics.templateBytes=buffers.flatMap(b=>Object.values(b)).reduce((n,v)=>n+(v?.byteLength??0),0);
    }
    let travel=0;
    const landing={...preview.pose};
    // Keep the actual standing point separate from inspection, optics and
    // transition poses. The latter are never written to place memory.
    return Object.assign(preview,{
      controls,path,
      atLanding() {
        return controls.state.mode==='walking' && this.pose.surface===landing.surface &&
          Math.hypot(...this.pose.position.map((n,i)=>n-landing.position[i]))<.1 &&
          Math.cos(this.pose.yaw-landing.yaw)>.99 && Math.abs(this.pose.pitch-landing.pitch)<.1;
      },
      describe(){ return [this.name,controls.description].filter(Boolean).join('. '); },
      capture(){
        const {mode,signal,helm,trim,anchor,sight,zoom}=controls.state;
        return {name:this.name,mode,lens:controls.lens,signal,helm,trim,anchor,
          ...(controls.lens?{sight,zoom}:{})};
      },
      pick(x,y){ return controls.tap(this.pose,x,y) || this.nav.tap(this.pose,x,y); },
      step(input,dt){
        const [x,y]=this.pose.position;
        // Do not finish a pour or play a string of notes on tab resume.
        if(dt>.6) dt=0;
        if(controls.step(this.pose,input,dt)) return;
        step.call(this,input,dt);
        travel+=Math.hypot(x-this.pose.position[0],y-this.pose.position[1]);
        if(travel>.84) { travel=0; view.shipCue?.('step'); }
      },
      draw(frame){
        if(frame.tier!=='full') void art.reduce();
        const display=controls.update(this.pose,frame);
        const lens=frame.crossing==null ? {display,zoom:controls.state.zoom} : path.deck(frame.crossing,landing);
        return draw.call(this,{...frame,...lens,actions:controls.state,observe:controls.observe});
      },
      warm(frame) {
        const renderer=view.renderer, previous=renderer.getRenderTarget();
        const target=new THREE.WebGLRenderTarget(64,64,{stencilBuffer:true});
        try {
          renderer.setRenderTarget(target);
          this.draw({...frame,paused:true,timing:metrics});
        } finally { renderer.setRenderTarget(previous); target.dispose(); }
      },
      dispose(){ controls.dispose(); dispose(); landmarks.dispose(); art.dispose(); }
    });
  } catch(error) { release(); throw error; }
}
