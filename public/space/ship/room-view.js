// The cabin stays at its own scale, including the view through the skylight.
// Only the foreground uses ship metres. Neither camera replaces the saved walker.
import {shipEyeToCabin, shipYawToCabin} from '../../../shared/lakeside-ship.js';
import {canClimb,climbShip,restoreShipPose,shipEye} from '../../../shared/ship-walk.js';
import {OPENINGS,roomAt} from '../../../shared/ship-plan.js';
import {createDecks,hullHalfWidth} from './decks.js';
import {locationName,navigation} from './navigation.js';
import {toThree} from '../geometry.js';
import {boxInView} from '../../../shared/sight.js';
import {shipDrawRanges} from './draw-ranges.js';
import {createShipStudy} from './study.js';

// Piece ranges name vertices, even on indexed meshes. Keep the original vertex
// attributes, normals, atlas UVs and bounding volumes. Own just the new index.
export function withoutBottle(THREE, group) {
  const pieces = group?.userData.pieces?.get('sky-ship-bottle');
  if (!pieces?.length) throw new Error('The miniature has no furniture ranges.');
  const swaps = [];
  for (const name of new Set(pieces.map(r => r.mesh))) {
    const mesh = group.getObjectByName(name), geometry = mesh.geometry;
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
    draw(render) {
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

function optics(THREE) {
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

function aim(camera, source, eye, yaw, pitch, zoom) {
  camera.position.set(...toThree(eye));
  camera.rotation.set(pitch,-yaw,0,'YXZ');
  camera.fov = source.fov; camera.aspect = source.aspect; camera.zoom = source.zoom * zoom;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

// From inside the bottle every sight line to other cottage rooms must
// pass through the single door into the nook. Extend its four edges from
// the mapped eye. The Sky Room itself is never clipped by these planes.
export function doorwayPlanes(interior,[a,d,h]) {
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

// Lamp brackets are independent of the furniture sets. Their vertices
// already use the interior frame. Never hide a fitting in the Sky Room.
function lampBrackets(scene) {
  const brackets=[];
  scene.traverse(mesh=>{
    if(mesh.name!=='ironwork' || !mesh.parent.name.startsWith('lamp-') || mesh.parent.name==='lamp-sky-room') return;
    mesh.geometry.computeBoundingBox();
    const {min,max}=mesh.geometry.boundingBox;
    brackets.push({mesh,box:{a:[min.x,max.x],d:[-max.z,-min.z],z:[min.y,max.y]}});
  });
  return (portal,draw)=>{
    if(!portal) return draw();
    const hidden=[];
    try {
      for(const {mesh,box} of brackets) if(mesh.visible && !boxInView(box,portal)) {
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
function skyline(mesh,roof,radius) {
  const {index,attributes:{position:p}}=mesh.geometry;
  const [x,d,z]=roof.anchor, low=z-Math.abs(roof.up[2])*roof.half[1];
  let slope=0;
  for(let i=0;i<(index?.count??p.count);i+=3) {
    const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2;
    const rise=Math.max(p.getY(a),p.getY(b),p.getY(c))-low;
    if(rise<=0) continue;
    const u=p.getX(a)-x,v=p.getX(b)-x,w=p.getX(c)-x;
    const l=p.getZ(a)+d,m=p.getZ(b)+d,n=p.getZ(c)+d;
    const dx=Math.max(0,Math.min(u,v,w),-Math.max(u,v,w));
    const dy=Math.max(0,Math.min(l,m,n),-Math.max(l,m,n));
    const run=Math.sqrt(dx*dx+dy*dy)-radius;
    if(run<=0) return Infinity;
    slope=Math.max(slope,rise/run);
  }
  return slope;
}

export function belowSkylight(THREE,view) {
  const roof=view.openings?.find(o=>o.id==='sky-room' && o.kind==='roof');
  const parts=view.yard?.parts;
  if(!roof || !parts) return (_,draw)=>draw();
  const radius=Math.hypot(...roof.half), [x,y,z]=roof.centre;
  const low=z-Math.abs(roof.up[2])*roof.half[1];
  const identity=new THREE.Matrix4();
  const terrain=[parts.terrain,parts.hills?.getObjectByName('ridges')].filter(Boolean)
    .map(mesh=>({mesh,slope:skyline(mesh,roof,radius)}));
  return ([a,d,h],draw)=>{
    const slope=(low-h)/(Math.hypot(a-x,d-y)+radius);
    const hidden=[];
    for(const item of terrain) {
      const {mesh}=item;
      if(!mesh.visible || slope<=item.slope || !mesh.matrixWorld.equals(identity)) continue;
      mesh.visible=false;
      hidden.push(mesh);
    }
    try { return draw(); } finally { for(const mesh of hidden) mesh.visible=true; }
  };
}

export function createShipPreview(THREE, view, saved = null, {art,landmarks,buffers}={}) {
  const {renderer, inside} = view;
  const group = inside.scene.children.find(o => o.userData.pieces?.has('sky-ship-bottle'));
  const mask = withoutBottle(THREE, group);
  const skylight = belowSkylight(THREE,view), brackets=lampBrackets(inside.scene);
  const camera = new THREE.PerspectiveCamera(75,1,.04,120);
  const mapped = new THREE.PerspectiveCamera(75,1,.012,view.camera.far);
  const size = new THREE.Vector2(), viewport = new THREE.Vector4(), scissor = new THREE.Vector4();
  const scene = new THREE.Scene();
  const decks = createDecks(THREE,{art,buffers});
  let study;
  try { study = createShipStudy(THREE,hullHalfWidth,{art}); }
  catch (error) { decks.dispose(); mask.dispose(); throw error; }
  scene.add(study.scene,decks.scene);
  const ranges=shipDrawRanges(THREE,scene);
  const nav = navigation(THREE,scene,camera,view.canvas);
  const live = [...view.live];
  const start = restoreShipPose(saved);
  if (!saved && view.camera.aspect < 1) start.yaw = 3.83;
  let glass = null, direct = false, ladderOrigin = null;
  const preview = {
    camera, mapped, study, decks, scene, nav, pose:start,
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
    step(input, dt) { this.pose = nav.step(this.pose,input,dt); },
    draw(frame) {
      const shown = frame.display ?? this.pose;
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
      const room = output => mask.draw(() => landmarks.draw(() => {
        const portal=allVisible?null:doorwayPlanes(view.interior,cabin);
        const draw=()=>brackets(portal,()=>view.drawIndoors({camera:mapped,mappedEye:cabin,target:output,portal}));
        const ids = allVisible?draw():skylight(cabin,draw);
        if (view.shipFailure === 'room') throw new Error('Injected mapped room failure');
        return ids;
      }));
      try {
        const start=frame.timing && performance.now();
        decks.update({...frame,pose:shown,camera,allVisible});
        // Only the enclosed hold can omit the backdrop. Keep it around
        // the well's glass, open stairs and the living deck's window reveals.
        const enclosed=shown.surface==='hold' && !OPENINGS.some(o=>
          o.kind==='well' && o.from===roomAt(shown.surface,shown.position));
        study.scene.visible=!enclosed || decks.visible.includes('sky');
        if(study.scene.visible) study.update(frame);
        ranges(camera,allVisible);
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
            if (renderer.info.programs.some(p => p.name === 'ShipGlass' && p.diagnostics?.runnable === false))
              throw new Error('Glass shader unavailable');
          } catch (error) { dropGlass(error); ids = room(target); }
        }
        stencil.setTest(false); depth.setMask(true);
        renderer.autoClear = !study.scene.visible;
        if(study.scene.visible) renderer.clearDepth();
        renderer.render(scene,camera);
        view.checkLight(decks);
        view.checkLight(study);
        return ids;
      } finally {
        stencil.setLocked(false); stencil.setTest(false);
        renderer.clippingPlanes = clipping; renderer.autoClear = autoClear;
        renderer.setRenderTarget(target);
        renderer.setViewport(viewport); renderer.setScissor(scissor); renderer.setScissorTest(scissorTest);
        inside.setLive(live); inside.overlayWithRooms(withRooms);
        view.updateSight();
        view.sky.centreOn(view.camera.position); view.life.aim(view.camera);
      }
    },
    dispose() { mask.dispose(); glass?.dispose(); study.dispose(); decks.dispose(); scene.clear(); }
  };
  function dropGlass(error) {
    direct = true;
    glass?.dispose(); glass = null;
    console.warn('Using the direct Sky Room view.',error);
  }
  return preview;
}
