import type {WalkInput} from '../../../shared/walker.ts';
import type {ShipPose} from '../../../shared/ship-walk.ts';
import type {ShipHost, OpeningShip, ShipMetrics, ShipFrame} from '../ship-transition.ts';
// Loaded only after a clear approach or a saved visit. Nothing here owns
// the cottage scene, its world clock or the visitor's persistent place.
import {cabinEyeToShip} from '../../../shared/lakeside-ship.ts';
import {validShipPose,restoreShipPose,shipEye} from '../../../shared/ship-walk.ts';
import {toThree} from '../geometry.ts';
import {buildShipPreview} from './room-view.ts';
import {loadDecks} from './deck-archive.ts';
import {loadStudy} from './study-archive.ts';
import {loadShipArt} from './art.ts';
import {createShipActions} from './actions.ts';
import {createLandmarks} from './landmarks.ts';

const ease=(t: number)=>t*t*(3-2*t);
const turn=(a: number,b: number,t: number)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;

// Approach the actual knot. The first glass hit bounds the camera travel.
// Both cameras point at the same knot at the cut, even on narrow screens.
function passage(THREE: typeof import('three'),view: ShipHost,request: OpeningShip) {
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
    cabin(t: number) {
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
    deck(t: number,landing: ShipPose) {
      const k=ease(t);
      return {display:{...deck,yaw:turn(yaw,landing.yaw,k),pitch:turn(pitch,landing.pitch,k)},zoom:1+.55*(1-k)};
    }
  };
}

// Yield to input and rendering between short bursts. A suspended builder
// owns only the unfinished visit, never a change to the live cabin.
const pause=()=>globalThis.scheduler?.yield?.()??new Promise(resolve=>setTimeout(resolve,0));

type BasePreview = ReturnType<typeof buildShipPreview> extends Generator<unknown,infer T> ? T : never;
type DeckData = Partial<NonNullable<Awaited<ReturnType<typeof loadDecks>>>> & {
  study?: Awaited<ReturnType<typeof loadStudy>>;
};

/** `rest` lets everything else have a turn between two stretches of the work. */
export async function assemble<T>(steps: Iterator<void, T>,live: () => boolean,metrics: ShipMetrics,rest: () => Promise<unknown>=pause) {
  metrics.build=metrics.maxSlice=metrics.slices=0;
  while(live()) {
    const start=performance.now();
    let result,elapsed;
    do {
      result=steps.next();
      elapsed=performance.now()-start;
    } while(!result.done && elapsed<4);
    metrics.slices++;
    metrics.build+=elapsed;
    metrics.maxSlice=Math.max(metrics.maxSlice,elapsed);
    if(result.done) return result.value;
    await rest();
  }
  steps.return?.();
  return null;
}

function prepareDecks(request: OpeningShip) {
  return new Promise<DeckData | undefined>(resolve=>{
    let worker: Worker | undefined;
    function finish(data?: DeckData) {
      worker?.terminate();
      request.cancelDecks=null;
      resolve(data);
    }
    try {
      worker=new Worker(new URL('./deck-worker.js',import.meta.url),{type:'module'});
      request.cancelDecks=()=>finish();
      worker.onerror=e=>{e.preventDefault(); finish();};
      worker.onmessageerror=()=>finish();
      worker.onmessage=({data})=>finish(data);
    } catch { finish(); }
  });
}

// Three uses different programs for linear targets and the display.
// Restore the live target synchronously before waiting for compilation.
async function prepareRenderer(THREE: typeof import('three'),view: ShipHost,preview: BasePreview,live: () => boolean,metrics: ShipMetrics) {
  const renderer=view.renderer;
  const compiling=performance.now();
  const target=new THREE.WebGLRenderTarget(64,64,{stencilBuffer:true});
  const previous=renderer.getRenderTarget();
  let compiled;
  try {
    renderer.setRenderTarget(target);
    renderer.compile(view.inside.scene,preview.mapped);
    compiled=renderer.compileAsync(preview.scene,preview.camera).then(()=>{
      metrics.offscreenCompile=performance.now()-compiling;
    });
  } finally {
    renderer.setRenderTarget(previous);
    target.dispose();
  }
  try {
    for(const map of preview.maps) {
      if(!live()) break;
      if(renderer.properties.has(map)) continue;
      // Some large cabin and yard sheets are first seen from the bottle. Use
      // their cached WebP for parallel decoding. Restore the original
      // image before yielding so the cabin still owns recovery.
      const image=map.image;
      let bitmap;
      // Keep the premultiplied cloud atlas on its normal upload path.
      if(!map.premultiplyAlpha && image?.decode && image.width>=1024 && typeof globalThis.createImageBitmap==='function') {
        try {
          const response=await fetch(image.src,{cache:'force-cache',mode:'same-origin'});
          if(response.ok) bitmap=await createImageBitmap(await response.blob(),{imageOrientation:map.flipY?'flipY':'none',premultiplyAlpha:'none'});
        } catch { /* The original image remains usable. */ }
      }
      const upload=performance.now();
      try {
        if(!live()) break;
        if(bitmap) map.image=bitmap;
        renderer.initTexture(map);
      } finally {
        map.image=image;
        bitmap?.close();
      }
      if(performance.now()-upload>8) await new Promise(requestAnimationFrame);
      else await pause();
    }
  } finally { await compiled; }
  if(!live()) return;
  const display=performance.now();
  await renderer.compileAsync(preview.scene,preview.camera);
  metrics.displayCompile=performance.now()-display;
  if(!live()) return;
  metrics.pipeline=performance.now()-compiling;
}

/**
 * The chess box, or null where there is none. The view is asked, and nothing is imported to find out: a page left open since before the
 * chess set existed loads this file with its own older copies of the rest, and one name they lack would keep it from boarding.
 */
export const askForBox=(view: {readonly hasChess?: boolean},load=()=>import('./chess-box.ts'))=>view.hasChess ? load().catch((error: unknown)=>{
  console.warn('The chess box could not be loaded.',error);
  return null;
}) : null;

// For how long, in ms, the chess box may still be on its way once all else is here. Without it the ship is as it was before it.
export const PATIENCE=5000;
export async function unlessLate<T>(coming: Promise<T> | null) {
  let bell: ReturnType<typeof setTimeout> | undefined;
  const late=new Promise<null>(resolve=>{ bell=setTimeout(()=>{ console.warn('The chess box never came.'); resolve(null); },PATIENCE); });
  try { return await Promise.race([coming,late]); } finally { clearTimeout(bell); }
}

export async function loadShip(THREE: typeof import('three'),view: ShipHost,request: OpeningShip) {
  const live=()=>view.openingShip===request && !view.failed && !view.disposed;
  if(!live() || (request.saved && !validShipPose(request.saved))) return null;
  const metrics=request.metrics;
  const start=performance.now();
  // Reuse only immutable CPU data. The view clears it on downgrade or disposal.
  const template=view.tier==='full' && view.shipDeckTemplate;
  const decks=template || prepareDecks(request);
  const box=askForBox(view);
  const art=await loadShipArt(THREE,view.tier,metrics);
  metrics.art=performance.now()-start;
  // Upstairs reloads may still be decoding the real storm painting.
  let [data]: [DeckData | undefined, unknown]=await Promise.all([decks,view.explorerAtlasLoading]);
  if(!data && live()) {
    // Browsers that disallow module workers can still read the same
    // archives. Missing archives fall back to the original recipes.
    const [deck,study]=await Promise.all([loadDecks(),loadStudy()]);
    data={...deck,study};
  }
  const {buffers,study}=data??{};
  // Both archives inflate concurrently. Count their union once, including
  // native decompression, and keep each individual time in the report.
  const overlap=data?.begin!=null && data.end!=null && study?.begin!=null ?
    Math.max(0,Math.min(data.end,study.end)-Math.max(data.begin,study.begin)):0;
  metrics.worker=template?0:(data?.ms??0)+(study?.ms??0)-overlap;
  if(!template) metrics.archives=[data,study].map(item=>({
    ...item?.timing,bytes:item?.bytes??0,fetch:item?.fetchMs??0,inflate:item?.inflateMs??0,decode:item?.ms??0
  }));
  const chess=await unlessLate(box);
  metrics.prepared=performance.now()-start;
  if(!live()) { art.dispose(); return null; }
  let partial: BasePreview | undefined;
  let panel: ReturnType<typeof createShipActions> | undefined;
  let guides: ReturnType<typeof createLandmarks> | undefined;
  const release=()=>{
    panel?.dispose(); partial?.dispose(); guides?.dispose(); art.dispose();
  };
  function* build() {
    const path=passage(THREE,view,request);
    const landmarks=guides=createLandmarks(THREE,request.group);
    const preview=partial=yield* buildShipPreview(THREE,view,request.saved,{art,landmarks,chess,buffers,studyBuffers:study?.buffers});
    yield;
    const controls=panel=createShipActions(THREE,preview.scene,preview.camera,view.canvas,{
      chess:preview.chessBox && chess?.chessTarget,openChess:()=>void view.openChess(),
      storm:landmarks.storm, skipped:view.skippedPieces, saved:view.shipControls,
      studyLamp:view.shipStudy ? request.group.userData.celestial.lamp>0 : undefined,
      cancel:()=>view.clearMotion(),home:()=>{view.shipCue?.('home');view.leaveShip();},cue:name=>view.shipCue?.(name),
      changed:()=>view.shipChanged?.()
    });
    return {path,landmarks,preview,controls};
  }
  try {
    await pause();
    const result=await assemble(build(),live,metrics);
    if(!result || !live()) { release(); return null; }
    const {path,landmarks,preview,controls}=result;
    const {step,draw,dispose}=preview;
    await pause();
    if(!live()) { release(); return null; }
    await prepareRenderer(THREE,view,preview,live,metrics);
    if(!live()) { release(); return null; }
    if(view.tier==='full' && buffers) {
      view.shipDeckTemplate={buffers,study};
      if(view.check) {
        const storage=new Set<ArrayBufferLike>(buffers.flatMap(b=>Object.values(b)).filter(ArrayBuffer.isView).map(a=>a.buffer));
        metrics.templateBytes=[...storage].reduce((n,v)=>n+v.byteLength,study?.buffers.byteLength??0);
      }
    }
    let travel=0;
    const landing={...preview.pose};
    // Keep the actual standing point separate from inspection, optics and
    // transition poses. The latter are never written to place memory.
    return Object.assign(preview,{
      controls,path,
      atLanding() {
        return controls.state.mode==='walking' && preview.pose.surface===landing.surface &&
          Math.hypot(...preview.pose.position.map((n,i)=>n-landing.position[i]))<.1 &&
          Math.cos(preview.pose.yaw-landing.yaw)>.99 && Math.abs(preview.pose.pitch-landing.pitch)<.1;
      },
      describe(){ return [preview.name,controls.description].filter(Boolean).join('. '); },
      capture(){
        const {mode,signal,helm,trim,anchor,sight,zoom}=controls.state;
        return {name:preview.name,mode,lens:controls.lens,signal,helm,trim,anchor,
          ...(controls.lens?{sight,zoom}:{})};
      },
      pick(x: number,y: number){ return controls.tap(preview.pose,x,y) || preview.nav.tap(preview.pose,x,y); },
      step(input: WalkInput,dt: number){
        const [x,y]=preview.pose.position;
        // Do not finish a pour or play a string of notes on tab resume.
        if(dt>.6) dt=0;
        if(controls.step(preview.pose,input,dt)) return;
        step.call(this,input,dt);
        travel+=Math.hypot(x-preview.pose.position[0],y-preview.pose.position[1]);
        if(travel>.84) { travel=0; view.shipCue?.('step'); }
      },
      draw(frame: ShipFrame){
        if(frame.tier!=='full') void art.reduce();
        const display=controls.update(preview.pose,frame);
        const lens=frame.eye ?? (frame.crossing==null ? {display,zoom:controls.state.zoom} : path.deck(frame.crossing,landing));
        return draw.call(this,{...frame,...lens,actions:controls.state,observe:controls.observe});
      },
      warm(frame: ShipFrame) {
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
