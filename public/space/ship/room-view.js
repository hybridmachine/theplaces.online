// The cabin stays at its own scale, including the view through the skylight.
// Only the foreground uses ship metres. Neither camera replaces the saved walker.
import {shipEyeToCabin, shipYawToCabin} from '../../../shared/lakeside-ship.js';
import {stepOn} from '../../../shared/walker.js';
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

// A short inspection strip between the rails, pending the walkable hull.
const strip = {
  softMargin: .18,
  edgeDistance([s,p]) {
    return Math.min(s-7, 35-s, 3.5-.15*Math.max(0,s-27)-Math.abs(p), Math.hypot(s-18.6,p)-1.15);
  },
  walkable(p) { return this.edgeDistance(p) >= 0; }
};
const views = [
  [18,-3.1,3.60,-.20,'Starboard rail'],
  [11,-1.5,1.49,.11,'Mainmast'],
  [34,0,Math.PI/2,.04,'Bottle neck'],
  [18,3.1,-1.02,.17,'Port rail']
];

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

function aim(camera, source, eye, yaw, pitch) {
  camera.position.set(...toThree(eye));
  camera.rotation.set(pitch,-yaw,0,'YXZ');
  camera.fov = source.fov; camera.aspect = source.aspect; camera.zoom = source.zoom;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

export function createShipPreview(THREE, view) {
  const {renderer, inside} = view;
  const group = inside.scene.children.find(o => o.userData.pieces?.has('sky-ship-bottle'));
  const mask = withoutBottle(THREE, group);
  const camera = new THREE.PerspectiveCamera(75,1,.04,120);
  const mapped = new THREE.PerspectiveCamera(75,1,.012,view.camera.far);
  const size = new THREE.Vector2(), viewport = new THREE.Vector4(), scissor = new THREE.Vector4();
  const study = createShipStudy(THREE);
  const live = [...view.live];
  let index = -1, glass = null, direct = false;
  const preview = {
    camera, mapped, study,
    get target() { return glass?.target ?? null; },
    next() {
      index = (index+1)%views.length;
      const [s,p,yaw,pitch,name] = views[index];
      // Centre the tripod in the narrower phone crop. Only the eye turns.
      const portrait = index === 0 && view.camera.aspect < 1;
      this.pose = {position:[s,p],yaw:portrait ? 3.83 : yaw,pitch};
      this.name = name;
    },
    step(input, dt) { this.pose = stepOn(strip, this.pose, input, dt); },
    draw(frame) {
      const {position,yaw,pitch} = this.pose;
      const eye = [...position,view.space.eyeHeight], cabin = shipEyeToCabin(eye);
      aim(camera,view.camera,eye,yaw,pitch);
      aim(mapped,view.camera,cabin,shipYawToCabin(yaw),pitch);
      const target = renderer.getRenderTarget(), clipping = renderer.clippingPlanes;
      const {autoClear} = renderer, scissorTest = renderer.getScissorTest();
      renderer.getViewport(viewport); renderer.getScissor(scissor);
      const {stencil,depth} = renderer.state.buffers;
      const withRooms = !inside.overlay.children.length;
      const room = output => mask.draw(() => {
        const ids = view.drawIndoors({camera:mapped,mappedEye:cabin,target:output});
        if (view.shipFailure === 'room') throw new Error('Injected mapped room failure');
        return ids;
      });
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
        study.update(frame);
        renderer.render(study.scene,camera);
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
    dispose() { mask.dispose(); glass?.dispose(); study.dispose(); }
  };
  function dropGlass(error) {
    direct = true;
    glass?.dispose(); glass = null;
    console.warn('Using the direct Sky Room view.',error);
  }
  preview.next();
  return preview;
}
