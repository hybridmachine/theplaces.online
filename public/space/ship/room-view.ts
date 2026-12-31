import type {CabinPane} from '../../../shared/window-views.ts';
import type {Box} from '../../../shared/sight.ts';
import type {MeshRange} from '../interior/model.ts';
import {required} from '../../../shared/guards.ts';
import type * as THREE from 'three';
import type {ChessBox} from './chess-box.ts';
import type {DeckBatch, ShipArt} from './model.ts';
import type {ShipState} from '../../../shared/ship-actions.ts';
import type {WalkInput} from '../../../shared/walker.ts';
import type {ShipPose} from '../../../shared/ship-walk.ts';
import type {ShipHost, ShipFrame} from '../ship-transition.ts';
// The cabin stays at its own scale, including the view through the skylight.
// Only the foreground uses ship metres. Neither camera replaces the saved walker.
import {SWAY} from '../../../shared/lakeside-life.ts';
import {shipEyeToCabin, shipYawToCabin} from '../../../shared/lakeside-ship.ts';
import {canClimb,climbShip,restoreShipPose,shipEye} from '../../../shared/ship-walk.ts';
import {OPENINGS,roomAt} from '../../../shared/ship-plan.ts';
import {buildDecks,hullHalfWidth} from './decks.ts';
import {locationName,navigation} from './navigation.ts';
import {toThree} from '../geometry.ts';
import {carry,carryDirection} from '../../../shared/window-views.ts';
import {boxInView} from '../../../shared/sight.ts';
import {shipDrawRanges} from './draw-ranges.ts';
import {buildShipStudy} from './study.ts';

/**
 * Piece ranges name vertices, even on indexed meshes. Keep the original vertex
 * attributes, normals, atlas UVs and bounding volumes. Own just the new index.
 */
export function withoutBottle(THREE: typeof import('three'), group: THREE.Object3D) {
  const pieces: MeshRange[] | undefined = group?.userData.pieces?.get('sky-ship-bottle');
  if (!pieces?.length) throw new Error('The miniature has no furniture ranges.');
  const swaps: {mesh: THREE.Mesh; geometry: THREE.BufferGeometry; alternate: THREE.BufferGeometry}[] = [];
  for (const name of new Set(pieces.map(r => r.mesh))) {
    const mesh = group.getObjectByName(name);
    if (!(mesh instanceof THREE.Mesh)) throw new Error('Missing bottle mesh '+name);
    const geometry: THREE.BufferGeometry = mesh.geometry;
    const count = geometry.getAttribute('position').count;
    const omit = new Uint8Array(count);
    for (const r of pieces) if (r.mesh === name) {
      if (!Number.isInteger(r.first) || !Number.isInteger(r.count) || r.first < 0 || r.count < 0 || r.first + r.count > count)
        throw new RangeError('Invalid miniature range');
      omit.fill(1, r.first, r.first + r.count);
    }
    const original = geometry.index, n = original?.count ?? count, keep = [];
    for (let i = 0; i < n; i += 3) {
      const a = original ? original.getX(i) : i, b = original ? original.getX(i+1) : i+1, c = original ? original.getX(i+2) : i+2;
      if (!omit[a] && !omit[b] && !omit[c]) keep.push(a,b,c);
    }
    const alternate = new THREE.BufferGeometry().setIndex(keep);
    for (const [key,attr] of Object.entries(geometry.attributes)) alternate.setAttribute(key,attr);
    alternate.boundingSphere = geometry.boundingSphere;
    swaps.push({mesh, geometry, alternate});
  }
  return {
    draw<T>(render: () => T) {
      try {
        for (const {mesh, alternate} of swaps) mesh.geometry = alternate;
        return render();
      } finally {
        for (const {mesh, geometry} of swaps) mesh.geometry = geometry;
      }
    },
    dispose() {
      for (const {alternate} of swaps) {
        // Three releases every attached attribute on disposal. The cabin owns these.
        for (const key of Object.keys(alternate.attributes)) alternate.deleteAttribute(key);
        alternate.dispose();
      }
    }
  };
}

function optics(THREE: typeof import('three')) {
  const target = new THREE.WebGLRenderTarget(1,1,{depthBuffer:true, stencilBuffer:true});
  const material = new THREE.ShaderMaterial({
    name:'ShipGlass', depthWrite:false, depthTest:false,
    uniforms:{room:{value:target.texture}},
    vertexShader:`varying vec2 vUv;
      void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader:`uniform sampler2D room;
      varying vec2 vUv;
      void main(){
        vec2 d=vUv-0.5;
        float edge=smoothstep(0.25,0.7,length(d));
        vec2 sampleAt=clamp(vUv-d*vec2(0.032,0.055)*edge*edge,0.0,1.0);
        gl_FragColor=texture2D(room,sampleAt);
        #include <colorspace_fragment>
      }`
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2,2), material);
  quad.frustumCulled = false;
  return {target, quad, dispose(){ target.dispose(); quad.geometry.dispose(); material.dispose(); }};
}

function aim(camera: THREE.PerspectiveCamera, source: THREE.PerspectiveCamera, eye: readonly number[], yaw: number, pitch: number, zoom: number) {
  camera.position.set(...toThree(eye));
  camera.rotation.set(pitch,-yaw,0,'YXZ');
  camera.fov = source.fov; camera.aspect = source.aspect; camera.zoom = source.zoom * zoom;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

// From inside the bottle every sight line to other cottage rooms must
// pass through the single door into the nook. Extend its four edges from
// the mapped eye. The Sky Room itself is never clipped by these planes.
export function doorwayPlanes(interior: ShipHost['interior'],[a,d,h]: readonly number[]) {
  const doors=interior.openings.filter(o=>o.rooms.includes('sky-room'));
  if(doors.length!==1 || doors[0].line!=='a') return null;
  const {at,span:[left,right]}=doors[0], distance=at-a;
  if(distance<=interior.wall) return null;
  const bottom=interior.floorRise, top=bottom+interior.doorHead;
  return [
    [d-left,distance,0,a*left-at*d],
    [right-d,-distance,0,at*d-a*right],
    [h-bottom,0,distance,a*bottom-at*h],
    [top-h,0,-distance,at*h-a*top]
  ];
}

// These fittings live outside the furniture batches. The overlay moves
// between scenes, so remember the object rather than its current parent.
function roomFittings(THREE: typeof import('three'),inside: ShipHost['inside']) {
  const fittings: {mesh: THREE.Object3D; box: Box}[]=[];
  function add(mesh: THREE.Object3D,{min,max}: THREE.Box3) {
    fittings.push({mesh,box:{a:[min.x,max.x],d:[-max.z,-min.z],z:[min.y,max.y]}});
  }
  inside.scene.traverse(mesh=>{
    if(mesh.name==='fireplace') add(mesh,new THREE.Box3().setFromObject(mesh));
    if(!(mesh instanceof THREE.Mesh) || mesh.name!=='ironwork' || !mesh.parent?.name.startsWith('lamp-') || mesh.parent.name==='lamp-sky-room') return;
    mesh.geometry.computeBoundingBox();
    add(mesh,mesh.geometry.boundingBox);
  });
  const fire=inside.scene.getObjectByName('fire-light')??inside.overlay.getObjectByName('fire-light');
  if(fire?.userData.fireSphere) add(fire,fire.userData.fireSphere.getBoundingBox(new THREE.Box3()));
  return <T>(portal: number[][] | null,draw: () => T)=>{
    if(!portal) return draw();
    const hidden: THREE.Object3D[]=[];
    try {
      for(const {mesh,box} of fittings) if(mesh.visible && !boxInView(box,portal)) {
        hidden.push(mesh);
        mesh.visible=false;
      }
      return draw();
    } finally { for(const mesh of hidden) mesh.visible=true; }
  };
}

// The carried camera looks up through a tilted roof pane. Bound the steepest
// slope from any point on the pane to each static landscape mesh. Use each
// triangle's nearest bounding-box edge and highest vertex, so even a large
// triangle extending between distant vertices stays on the safe side.
export type Roof = Pick<CabinPane,'id' | 'kind' | 'centre' | 'anchor' | 'half' | 'up'> & Partial<Pick<CabinPane,'turn' | 'across'>>;
export type Parts = Partial<Record<'oak' | 'woods' | 'treehouse' | 'hills' | 'terrain' | 'lights' | 'wheelbarrow' | 'lake' |
  'wall' | 'cover' | 'cabin' | 'garden', THREE.Object3D>>;
export interface RoofView {openings?: readonly Roof[]; yard?: {parts: Parts} | null; scene?: THREE.Object3D}
export type Skylight = <T>(eye: readonly number[], draw: () => T) => T;

function* skyline(mesh: THREE.Mesh,roof: Roof,radius: number) {
  const {index,attributes:{position:p}}=mesh.geometry;
  const [x,d,z]=roof.anchor, low=z-Math.abs(roof.up[2])*roof.half[1];
  const xyz=p.array,idx=index?.array;
  let slope=0;
  for(let i=0;i<(idx?.length??p.count);i+=3) {
    if(i && i%24576===0) yield;
    const a=(idx?idx[i]:i)*3,b=(idx?idx[i+1]:i+1)*3,c=(idx?idx[i+2]:i+2)*3;
    const rise=Math.max(xyz[a+1],xyz[b+1],xyz[c+1])-low;
    if(rise<=0) continue;
    const u=xyz[a]-x,v=xyz[b]-x,w=xyz[c]-x;
    const l=xyz[a+2]+d,m=xyz[b+2]+d,n=xyz[c+2]+d;
    const dx=Math.max(0,Math.min(u,v,w),-Math.max(u,v,w));
    const dy=Math.max(0,Math.min(l,m,n),-Math.max(l,m,n));
    const run=Math.sqrt(dx*dx+dy*dy)-radius;
    if(run<=0) return Infinity;
    slope=Math.max(slope,rise/run);
  }
  return slope;
}

export function belowSkylight(THREE: typeof import('three'),view: RoofView) {
  const steps=buildSkylight(THREE,view);
  let result;
  do result=steps.next(); while(!result.done);
  return result.value;
}

// The oak and far woods can straddle several sides of the cone as a
// whole. Reject a mesh only when every triangle lies outside at least
// one side. Leave the full wind reach on all sides of moving foliage.
function outsideRoof(mesh: THREE.Mesh,planes: THREE.Plane[],reach: number) {
  const {index,attributes:{position}}=mesh.geometry;
  const xyz=position.array,indices=index?.array;
  const end=indices?.length??position.count;
  for(let i=0;i<end;i+=3) {
    const a=3*(indices?indices[i]:i),b=3*(indices?indices[i+1]:i+1),c=3*(indices?indices[i+2]:i+2);
    let outside=false;
    for(const {normal:{x,y,z},constant} of planes) {
      const limit=-constant-reach;
      if(x*xyz[a]+y*xyz[a+1]+z*xyz[a+2]<limit &&
         x*xyz[b]+y*xyz[b+1]+z*xyz[b+2]<limit &&
         x*xyz[c]+y*xyz[c+1]+z*xyz[c+2]<limit) { outside=true; break; }
    }
    if(!outside) return false;
  }
  return true;
}

function throughRoof(THREE: typeof import('three'),roof: Roof,parts: Parts,smoke: THREE.Object3D | undefined) {
  const trees=[parts.oak,parts.woods,parts.treehouse].filter(Boolean);
  if((!smoke && !trees.length) || !roof.across || roof.turn==null) return ()=>{};
  const reach=Math.max(SWAY.oak.reach,SWAY.woods.reach);
  const identity=new THREE.Matrix4();
  const centre=new THREE.Vector3(...toThree(roof.anchor));
  const projection={...roof,turn:roof.turn};
  const axis=(v: readonly number[],i: number)=>new THREE.Vector3(...toThree(carryDirection(projection,v))).multiplyScalar(roof.half[i]);
  const across=axis(roof.across,0),up=axis(roof.up,1);
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
    centre.clone().addScaledVector(across,u).addScaledVector(up,v));
  const planes=corners.map(()=>new THREE.Plane()),sphere=new THREE.Sphere(),eye=new THREE.Vector3();
  return (cabin: readonly number[],hidden: THREE.Object3D[])=>{
    eye.set(...toThree(carry(projection,cabin)));
    for(let i=0;i<4;i++) {
      const plane=planes[i].setFromCoplanarPoints(eye,corners[i],corners[(i+1)%4]);
      if(plane.distanceToPoint(centre)<0) plane.negate();
    }
    for(const group of trees) {
      if(!group?.visible) continue;
      group.updateWorldMatrix(true,true);
      for(const mesh of group.children) {
        if(!mesh.visible || !(mesh instanceof THREE.Mesh) || mesh instanceof THREE.InstancedMesh || !mesh.matrixWorld.equals(identity)) continue;
        if(outsideRoof(mesh,planes,reach)) { hidden.push(mesh); mesh.visible=false; }
      }
    }
    // Smoke cards turn to face the carried eye. Bound each whole card.
    if(!smoke) return;
    smoke.updateWorldMatrix(true,true);
    for(const puff of smoke.children) if(puff.visible && puff instanceof THREE.Mesh) {
      if(!puff.geometry.boundingSphere) puff.geometry.computeBoundingSphere();
      sphere.copy(puff.geometry.boundingSphere).applyMatrix4(puff.matrixWorld);
      if(planes.some(p=>p.distanceToPoint(sphere.center)<-sphere.radius)) {
        hidden.push(puff);
        puff.visible=false;
      }
    }
  };
}

function* buildSkylight(THREE: typeof import('three'),view: RoofView): Generator<void,Skylight> {
  const roof=view.openings?.find(o=>o.id==='sky-room' && o.kind==='roof');
  const parts=view.yard?.parts;
  if(!roof || !parts) return (_,draw)=>draw();
  const radius=Math.hypot(...roof.half), [x,y,z]=roof.centre;
  const low=z-Math.abs(roof.up[2])*roof.half[1];
  const identity=new THREE.Matrix4();
  const terrain: {mesh: THREE.Mesh; slope: number}[]=[];
  for(const mesh of [parts.terrain,parts.hills?.getObjectByName('ridges')]) {
    if(mesh instanceof THREE.Mesh) terrain.push({mesh,slope:yield* skyline(mesh,roof,radius)});
  }
  const through=throughRoof(THREE,roof,parts,view.scene?.getObjectByName('hearth-smoke'));
  // A ray ascending through the lowest point of the glass cannot
  // return to a static object entirely below that point.
  const sill=roof.anchor[2]-Math.abs(roof.up[2])*roof.half[1];
  const bounds=new THREE.Box3();
  const below=[parts.lights,parts.wheelbarrow,parts.lake,parts.wall].filter((mesh): mesh is THREE.Object3D=>!!mesh &&
    bounds.setFromObject(mesh).max.y<sill);
  // The card shader lifts tips by a fraction of their reach. Allow the
  // entire reach above the highest instance, even in a full gust.
  const reach=Math.max(SWAY.grass.reach,SWAY.reeds.reach,SWAY.flowers.reach);
  if(parts.cover && bounds.setFromObject(parts.cover).max.y+reach<sill) below.push(parts.cover);
  const shrubs=parts.cabin?.getObjectByName('shrubs');
  if(shrubs && bounds.setFromObject(shrubs).max.y+SWAY.shrub.reach<sill) below.push(shrubs);
  return ([a,d,h],draw)=>{
    const slope=(low-h)/(Math.hypot(a-x,d-y)+radius);
    const hidden: THREE.Object3D[]=[];
    for(const item of terrain) {
      const {mesh}=item;
      if(!mesh.visible || slope<=item.slope || !mesh.matrixWorld.equals(identity)) continue;
      mesh.visible=false;
      hidden.push(mesh);
    }
    try {
      if(h<low) {
        for(const mesh of below) if(mesh.visible) { hidden.push(mesh); mesh.visible=false; }
        // Crops replace their geometry when the displayed day changes.
        const garden=parts.garden;
        if(garden?.visible && bounds.setFromObject(garden).max.y+SWAY.crop.reach<sill) {
          hidden.push(garden);
          garden.visible=false;
        }
      }
      through([a,d,h],hidden);
      return draw();
    } finally { for(const mesh of hidden) mesh.visible=true; }
  };
}

export interface PreviewOptions {
  art: ShipArt;
  landmarks: ReturnType<typeof import('./landmarks.ts').createLandmarks>;
  /** The module for the captain's chess box, when the chess set is switched on. */
  chess?: typeof import('./chess-box.ts') | null;
  buffers?: DeckBatch[];
  studyBuffers?: ArrayBuffer;
}
export interface PreviewFrame extends ShipFrame {
  display?: ShipPose & {eyeHeight?: number};
  zoom?: number;
  actions: ShipState;
  observe?(pose: ShipPose, frame: ShipFrame): ShipState;
}

// The rest of the cabin does without the box if it can't be made.
function* chessOnSeat(THREE: typeof import('three'),chess: typeof import('./chess-box.ts'),storage: ShipHost['storage'],art: ShipArt) {
  try {
    const box=yield* chess.buildChessBox(THREE,{art});
    box.set({open:0,waiting:chess.waitingGame(storage)});
    return box;
  } catch(error) {
    console.warn('The chess box is not on the window seat.',error);
    return null;
  }
}

export function* buildShipPreview(THREE: typeof import('three'), view: ShipHost, saved: unknown, {art,landmarks,chess,buffers,studyBuffers}: PreviewOptions) {
  const {renderer, inside} = view;
  const group = inside.scene.children.find(o => o.userData.pieces?.has('sky-ship-bottle'));
  const mask = withoutBottle(THREE, required(group, 'ship model'));
  let decks,study,skylight,brackets,ranges,chessBox: ChessBox | null=null;
  const scene=new THREE.Scene();
  let complete=false;
  try {
    yield;
    skylight=yield* buildSkylight(THREE,view);
    yield;
    brackets=roomFittings(THREE,inside);
    yield;
    // Restore the cabin indices before every yield, even on cancellation.
    const details=landmarks.prepare();
    while(!mask.draw(()=>details.next()).done) yield;
    decks=yield* buildDecks(THREE,{art,buffers});
    yield;
    study=yield* buildShipStudy(THREE,hullHalfWidth,{art,buffers:studyBuffers});
    scene.add(study.scene,decks.scene);
    yield;
    ranges=shipDrawRanges(THREE,scene);
    // After the ranges, since the box keeps one of its own.
    if(chess) {
      yield;
      chessBox=yield* chessOnSeat(THREE,chess,view.storage,art);
      if(chessBox) scene.add(chessBox.group);
    }
    complete=true;
  } finally {
    if(!complete) { decks?.dispose(); study?.dispose(); chessBox?.dispose(); mask.dispose(); }
  }
  const camera = new THREE.PerspectiveCamera(75,1,.04,120);
  const mapped = new THREE.PerspectiveCamera(75,1,.012,view.camera.far);
  const size = new THREE.Vector2(), viewport = new THREE.Vector4(), scissor = new THREE.Vector4();
  const nav = navigation(THREE,scene,camera,view.canvas);
  const live = [...view.live];
  const start = restoreShipPose(saved);
  if (!saved && view.camera.aspect < 1) start.yaw = 3.83;
  let glass: ReturnType<typeof optics> | null = null, direct = false, ladderOrigin: ShipPose | null = null;
  // Entering the bottle can reveal rooms that have never been visible
  // from the cottage camera. Find their maps without changing a live frame.
  const maps=new Set<THREE.Texture>(Object.values(art).filter((map): map is THREE.Texture=>map instanceof THREE.Texture));
  // Restoring directly indoors can leave the yard textures uninitialised.
  if(view.sky?.texture) maps.add(view.sky.texture);
  const cabin=shipEyeToCabin(shipEye(start));
  aim(mapped,view.camera,cabin,shipYawToCabin(start.yaw),start.pitch,1);
  const planes=view.viewPlanes(mapped),portal=doorwayPlanes(view.interior,cabin);
  try {
    inside.showFrom('sky-room',planes && portal ? planes.concat(portal) : planes);
    inside.scene.traverseVisible(o=>{ if(o instanceof THREE.Mesh && o.material?.map) maps.add(o.material.map); });
  } finally { view.updateSight(); }
  const preview = {
    maps,camera, mapped, study, decks, chessBox, scene, nav, pose:start,
    controls: undefined as {state: {mode: string}} | undefined,
    get target() { return glass?.target ?? null; },
    get name() { return locationName(this.pose); },
    get climbLabel() { return canClimb(this.pose) ? this.pose.surface==='lookout' ? 'Descend' : 'Climb to lookout' : ''; },
    climb() {
      if(!canClimb(this.pose) || (this.controls && this.controls.state.mode!=='walking')) return;
      nav.cancel();
      const up=this.pose.surface==='weather';
      const next=up || !ladderOrigin ? climbShip(this.pose) : ladderOrigin;
      // Remember the actual approach for this excursion only. Reloading
      // aloft falls back to the original surveyed foot of the ladder.
      ladderOrigin=up?this.pose:null;
      this.pose=next;
    },
    step(input: WalkInput, dt: number) { this.pose = nav.step(this.pose,input,dt); },
    draw(frame: PreviewFrame) {
      const shown: ShipPose & {eyeHeight?: number} = frame.display ?? this.pose;
      const {yaw,pitch} = shown, zoom = frame.zoom ?? 1;
      const eye = shipEye(shown,shown.eyeHeight ?? view.space.eyeHeight), cabin = shipEyeToCabin(eye);
      aim(camera,view.camera,eye,yaw,pitch,zoom);
      aim(mapped,view.camera,cabin,shipYawToCabin(yaw),pitch,zoom);
      // Test privacy with this render's actual eye, after projection and
      // before submitting any deck geometry. The cabin pass omits the ship.
      if(frame.observe) frame.actions=frame.observe(shown,frame);
      landmarks.update(frame.actions,frame.motionSeconds,frame.motion);
      const target = renderer.getRenderTarget(), clipping = renderer.clippingPlanes;
      const {autoClear} = renderer, scissorTest = renderer.getScissorTest();
      renderer.getViewport(viewport); renderer.getScissor(scissor);
      const {stencil,depth} = renderer.state.buffers;
      const withRooms = !inside.overlay.children.length;
      const allVisible=view.check && !!view.shipAllVisible;
      const room = (output: THREE.WebGLRenderTarget | null) => mask.draw(() => landmarks.draw(() => {
        const portal=allVisible?null:doorwayPlanes(view.interior,cabin);
        const ids=brackets(portal,()=>view.drawIndoors({camera:mapped,mappedEye:cabin,target:output,portal,
          skylight:allVisible?undefined:skylight}));
        if (view.shipFailure === 'room') throw new Error('Injected mapped room failure');
        return ids;
      }));
      try {
        const start=frame.timing ? performance.now() : 0;
        decks.update({...frame,pose:shown,camera,allVisible});
        // Only the enclosed hold can omit the backdrop. Keep it around
        // the well's glass, open stairs and the living deck's window reveals.
        const enclosed=shown.surface==='hold' && !OPENINGS.some(o=>
          o.kind==='well' && o.from===roomAt(shown.surface,shown.position));
        study.scene.visible=!enclosed || decks.visible.includes('sky');
        if(study.scene.visible) study.update(frame);
        ranges(camera,allVisible);
        chessBox?.update(frame,allVisible || decks.visible.includes('05'));
        if(frame.timing) frame.timing.update=performance.now()-start;
        renderer.autoClear = true;
        if (frame.tier !== 'full') { glass?.dispose(); glass = null; }
        if (study.scene.visible && frame.tier === 'full' && !direct) {
          try {
            if (view.shipFailure === 'optics') throw new Error('Injected optics failure');
            renderer.getDrawingBufferSize(size);
            const k = Math.min(1, Math.sqrt(2e6/(size.x*size.y)));
            const width = Math.max(1,Math.floor(size.x*k)), height = Math.max(1,Math.floor(size.y*k));
            if (!glass || glass.target.width !== width || glass.target.height !== height) {
              glass ??= optics(THREE);
              glass.target.setSize(width,height);
              renderer.setRenderTarget(glass.target);
              const gl = renderer.getContext();
              if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Incomplete room target');
            }
          } catch (error) { dropGlass(error); }
        }
        let ids = study.scene.visible ? room(glass?.target ?? target) : [];
        if (study.scene.visible && glass) {
          try {
            renderer.setRenderTarget(target);
            renderer.render(glass.quad,camera);
            if (renderer.info.programs?.some(p => p.name === 'ShipGlass' && 'diagnostics' in p &&
              p.diagnostics && typeof p.diagnostics === 'object' && 'runnable' in p.diagnostics && !p.diagnostics.runnable))
              throw new Error('Glass shader unavailable');
          } catch (error) { dropGlass(error); ids = room(target); }
        }
        stencil.setTest(false); depth.setMask(true);
        renderer.autoClear = !study.scene.visible;
        if(study.scene.visible) renderer.clearDepth();
        renderer.render(scene,camera);
        view.checkLight(decks);
        view.checkLight(study);
        if(chessBox) view.checkLight(chessBox);
        return ids;
      } finally {
        stencil.setLocked(false); stencil.setTest(false);
        renderer.clippingPlanes = clipping; renderer.autoClear = autoClear;
        renderer.setRenderTarget(target);
        renderer.setViewport(viewport); renderer.setScissor(scissor); renderer.setScissorTest(scissorTest);
        inside.setLive(live); inside.overlayWithRooms(withRooms);
        view.updateSight();
        view.sky?.centreOn(view.camera.position); view.life.aim(view.camera);
      }
    },
    dispose() { mask.dispose(); glass?.dispose(); study.dispose(); decks.dispose(); chessBox?.dispose(); scene.clear(); }
  };
  function dropGlass(error: unknown) {
    direct = true;
    glass?.dispose(); glass = null;
    console.warn('Using the direct Sky Room view.',error);
  }
  return preview;
}
