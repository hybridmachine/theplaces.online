// The cabin stays at its own scale, including the view through the skylight.
// Only the foreground uses ship metres. Neither camera replaces the saved walker.
import {shipEyeToCabin, shipYawToCabin} from '../../../shared/lakeside-ship.js';
import {canClimb,climbShip,restoreShipPose,shipEye} from '../../../shared/ship-walk.js';
import {createDecks,hullHalfWidth} from './decks.js';
import {locationName,navigation} from './navigation.js';
import {toThree} from '../geometry.js';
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

export function createShipPreview(THREE, view, saved = null, {art,landmarks,buffers}={}) {
  const {renderer, inside} = view;
  const group = inside.scene.children.find(o => o.userData.pieces?.has('sky-ship-bottle'));
  const mask = withoutBottle(THREE, group);
  const camera = new THREE.PerspectiveCamera(75,1,.04,120);
  const mapped = new THREE.PerspectiveCamera(75,1,.012,view.camera.far);
  const size = new THREE.Vector2(), viewport = new THREE.Vector4(), scissor = new THREE.Vector4();
  const scene = new THREE.Scene();
  const decks = createDecks(THREE,{art,buffers});
  let study;
  try { study = createShipStudy(THREE,hullHalfWidth,{art}); }
  catch (error) { decks.dispose(); mask.dispose(); throw error; }
  scene.add(study.scene,decks.scene);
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
      const room = output => mask.draw(() => landmarks.draw(() => {
        const ids = view.drawIndoors({camera:mapped,mappedEye:cabin,target:output});
        if (view.shipFailure === 'room') throw new Error('Injected mapped room failure');
        return ids;
      }));
      try {
        renderer.autoClear = true;
        if (frame.tier !== 'full') { glass?.dispose(); glass = null; }
        if (frame.tier === 'full' && !direct) {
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
        let ids = room(glass?.target ?? target);
        if (glass) {
          try {
            renderer.setRenderTarget(target);
            renderer.render(glass.quad,camera);
            if (renderer.info.programs.some(p => p.name === 'ShipGlass' && p.diagnostics?.runnable === false))
              throw new Error('Glass shader unavailable');
          } catch (error) { dropGlass(error); ids = room(target); }
        }
        stencil.setTest(false); depth.setMask(true);
        renderer.autoClear = false;
        renderer.clearDepth();
        const start=frame.timing && performance.now();
        study.update(frame);
        decks.update({...frame,pose:shown,camera,allVisible:view.check && !!view.shipAllVisible});
        if(frame.timing) frame.timing.update=performance.now()-start;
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
