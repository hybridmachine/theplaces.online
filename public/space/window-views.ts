import type * as THREE from 'three';
import {required} from '../../shared/guards.ts';
import type {Pane} from '../../shared/window-views.ts';
import type {Yard} from '../../shared/space.ts';
import type {Dressing} from '../../shared/lakeside-dressing.ts';
import type {SkyColours} from './scene/types.ts';

export interface WindowRenderer {
  autoClear: boolean;
  clippingPlanes: THREE.Plane[];
  state: {buffers: {stencil: Pick<THREE.WebGLRenderer['state']['buffers']['stencil'],'setLocked'|'setTest'|'setOp'|'setFunc'>}};
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void;
}
export interface OakRenderer extends WindowRenderer {
  setRenderTarget?(target: null): void;
  getContext?(): {getContextAttributes(): {stencil?: boolean} | null; depthRange?(near: number, far: number): void};
  clearDepth?(): void;
}

interface ViewHost {
  yardScene: THREE.Scene;
  life: {aim(camera: THREE.PerspectiveCamera): void};
  sky: {centreOn(position: THREE.Vector3): void};
}
export type Show = (shown: boolean) => boolean | void;
export interface ViewOptions extends ViewHost {
  openings: readonly Pane[];
  yard: {setTreehouseShown?: Show; setCabinShown?: Show};
  host?: 'cabin' | 'treehouse';
}
export interface OakViews extends ViewHost {
  space: Yard;
  dressing?: Dressing;
  yard: {sky?: Partial<SkyColours>; setTreehouseShown?: Show};
  /** `overlay` is what gives light of its own and writes no depth. It lies in the scene while there is any. */
  inside: {scene: THREE.Scene; outdoors?: boolean; visible?(room: string): boolean; overlay?: THREE.Object3D};
}
export interface PreparedView {
  id: string;
  ref: number;
  camera: THREE.PerspectiveCamera;
  plane: THREE.Plane;
  rect: number[];
  eye: THREE.Matrix4;
}


// The yard drawn into the frame through live panes. Indoors the rooms are drawn first and each live pane marks the
// stencil with its own number (interior/index.js); then, for each, the yard is drawn into the same target from the visitor's
// eye carried out through that opening (shared/window-views.js: a turn about the vertical and a shift), only where the stencil
// holds that number, cut at the pane's plane so nothing nearer than the glass shows, with only the host building hidden.
// What faces or follows the camera (the sky dome, the far birds, the smoke) is turned to each view's eye and back.
//
// The stencil is held as three's MaskPass holds it: set, then locked across the render so no material can change the test.
// In this three, setLocked guards only setTest and setMask; the yard's materials never write the stencil, so they never set its
// function or operations, and the locked EQUAL test with KEEP operations stands for the whole draw.
// three.js is handed in, so this runs in Node.
import {sheet, toThree} from './geometry.ts';
import {isHeart} from '../../shared/oak-heartwood.ts';
import {canopyEye, carry, cutPlane, liveOakOpenings, oakViewOpenings, screenRect} from '../../shared/window-views.ts';

const fromThree = (v: THREE.Vector3) => [v.x, -v.z, v.y];   // three (x, y, z) back to the interior's [a, d, z]

// createWindowViews(THREE, {openings, yardScene, yard, life, sky}) → {prepare(camera, ids, stencilOf) → View[], draw(renderer),
// prepared, dispose()}. A View is {id, ref, camera, plane, rect: [u0, v0, u1, v1] on screen 0–1, eye: camera.matrixWorld}. draw
// passes on a throw; whoever wraps it (SpaceView) reports a failed draw to the pass by returning false.
// Throws if the yard, life or sky cannot be re-aimed (the views cannot be set up).
export function createWindowViews(THREE: typeof import('three'), {openings, yardScene, yard, life, sky, host = 'cabin'}: ViewOptions) {
  const setShown = host === 'treehouse' ? 'setTreehouseShown' : 'setCabinShown';
  for (const [name, part, method] of [['yard', yard?.[setShown], setShown], ['life', life?.aim, 'aim'], ['sky', sky?.centreOn, 'centreOn']] as const)
    if (typeof part !== 'function') throw new Error(`The windows' views need the ${name}'s ${method}`);
  const byId = new Map<string, Pane>(openings.map(o => [o.id, o])), cameras: THREE.PerspectiveCamera[] = [], planes: THREE.Plane[] = [];
  const normal = new THREE.Vector3(), point = new THREE.Vector3();
  let prepared: PreparedView[] = [], main: THREE.PerspectiveCamera | null = null;
  // The pane's bounding rectangle on the visitor's screen, 0–1 from the bottom left, of only the part in front of the eye (the
  // pane cut 0.05 m ahead, as liveOpenings sees it); empty ([0, 0, 0, 0]) when none of it is on screen. The camera is SpaceView's:
  // rotation (pitch, −yaw, 0) in YXZ order.
  const rectOf = (o: Pane, camera: THREE.PerspectiveCamera) => {
    const r = screenRect(o, {eye: fromThree(camera.position), yaw: -camera.rotation.y, pitch: camera.rotation.x, fov: camera.fov * Math.PI / 180, aspect: camera.aspect});
    return r ? r.map(x => (x + 1) / 2) : [0, 0, 0, 0];
  };
  return {
    get prepared() { return prepared; },
    // For each id (stencil numbers from stencilOf), a camera with the visitor's projection at the carried eye, turned by the
    // opening's turn with the same pitch, and the pane's plane in the yard. Ids the cabin does not know are passed over.
    prepare(camera: THREE.PerspectiveCamera, ids: readonly string[], stencilOf: (id:string)=>number) {
      camera.updateMatrixWorld(); main = camera;
      const eye = fromThree(camera.position);
      prepared = ids.filter(id => byId.has(id)).map((id, k) => {
        const o = required(byId.get(id), 'window ' + id), c = cameras[k] ??= new THREE.PerspectiveCamera(), plane = planes[k] ??= new THREE.Plane();
        c.fov = camera.fov; c.aspect = camera.aspect; c.near = camera.near; c.far = camera.far; c.zoom = camera.zoom; c.updateProjectionMatrix();
        c.position.set(...toThree(carry(o, eye)));
        c.rotation.set(camera.rotation.x, camera.rotation.y + o.turn, camera.rotation.z, 'YXZ');
        c.updateMatrixWorld();
        const cut = cutPlane(o);
        plane.setFromNormalAndCoplanarPoint(normal.set(...toThree(cut.normal)).normalize(), point.set(...toThree(cut.point)));
        return {id, ref: stencilOf(id), camera: c, plane, rect: rectOf(o, camera), eye: c.matrixWorld};
      });
      return prepared;
    },
    // Draws each prepared view into whatever target is bound, over what is there. Everything it changes is put back, even if a
    // draw throws (the throw is passed on).
    draw(renderer: WindowRenderer) {
      if (!prepared.length) return;
      const stencil = renderer.state.buffers.stencil, autoClear = renderer.autoClear, clipping = renderer.clippingPlanes;
      const display = required(yard[setShown],setShown);
      const wasShown = display.call(yard, false) ?? true;
      try {
        renderer.autoClear = false;
        for (const view of prepared) {
          sky.centreOn(view.camera.position); life.aim(view.camera);
          renderer.clippingPlanes = [view.plane];
          stencil.setLocked(false); stencil.setTest(true);
          stencil.setOp(THREE.KeepStencilOp, THREE.KeepStencilOp, THREE.KeepStencilOp); stencil.setFunc(THREE.EqualStencilFunc, view.ref, 0xff);
          stencil.setLocked(true);
          renderer.render(yardScene, view.camera);
        }
      } finally {
        stencil.setLocked(false); stencil.setTest(false);
        renderer.clippingPlanes = clipping; renderer.autoClear = autoClear;
        display.call(yard, wasShown);
        if (main) { sky.centreOn(main.position); life.aim(main); }
      }
    },
    dispose() { prepared = []; main = null; cameras.length = 0; planes.length = 0; },
  };
}

// The oak has its own scene, panes and failure boundary. A yard backdrop can show beyond
// open rails. Draw the rooms over it, marking visible glass. Discard depth before drawing
// through the glass so a room beyond a virtual opening cannot occlude its yard view.
export function createOakWindows(THREE: typeof import('three'), {space, dressing = undefined, inside, yardScene, yard, life, sky}: OakViews) {
  const openings = oakViewOpenings(space, dressing);
  const glass = new THREE.MeshBasicMaterial({side: THREE.DoubleSide});
  const panes = openings.map((o, k) => {
    const geometry = sheet(THREE, (s, t) => o.centre.map((c, i) =>
      c + (2 * s - 1) * o.half[0] * o.across[i] + (2 * t - 1) * o.half[1] * o.up[i]));
    const mesh = new THREE.Mesh(geometry, glass);
    mesh.name = 'pane-' + o.id; mesh.renderOrder = 1;
    inside.scene.add(mesh);
    const marker = new THREE.MeshBasicMaterial({side: THREE.DoubleSide, colorWrite: false, stencilWrite: true,
      stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp, stencilRef: k + 1});
    return {id: o.id, room: o.room, mesh, marker};
  });
  const stencilOf = (id: string) => required(panes.find(p => p.id === id), id).marker.stencilRef;
  // Above the gallery, the same world surrounds every open side. Paint it once
  // behind the decks, then start a fresh depth buffer for the expanded rooms.
  let outside: THREE.PerspectiveCamera | undefined, canopyFailed = false;
  function drawCanopy(renderer: OakRenderer, camera: THREE.PerspectiveCamera) {
    outside ??= new THREE.PerspectiveCamera();
    outside.copy(camera, false);
    outside.position.set(...toThree(canopyEye(space, fromThree(camera.position))));
    outside.updateMatrixWorld();
    const shown = required(yard.setTreehouseShown, 'treehouse visibility').call(yard, false);
    try {
      sky.centreOn(outside.position);
      life.aim(outside);
      renderer.render(yardScene, outside);
      renderer.clearDepth?.();
    } finally {
      yard.setTreehouseShown?.(shown ?? true);
      sky.centreOn(camera.position);
      life.aim(camera);
    }
  }
  function drawRooms(renderer: OakRenderer, camera: THREE.PerspectiveCamera, canopy: boolean, outdoors: boolean) {
    const {scene} = inside, {background} = scene, {autoClear} = renderer;
    try {
      if (canopy) renderer.autoClear = false;
      else if (outdoors) scene.background = glass.color;
      renderer.render(scene, camera);
    } finally {
      renderer.autoClear = autoClear;
      scene.background = background;
    }
  }
  // What floats before live glass would be painted over by the view through it, so then it is drawn after that view, once. The rooms' depth
  // has to last until then: only the glass itself is taken as far off as can be for the view, and is put back where it is afterwards.
  let floating: THREE.Scene | null = null, depths: THREE.Scene | null = null;
  const seen = (o: THREE.Object3D) => o.visible;
  function setDepth(renderer: OakRenderer, camera: THREE.PerspectiveCamera, ids: readonly string[], near: number) {
    if (!depths) {
      depths = new THREE.Scene();
      for (const {id, mesh, marker} of panes) {
        const pane = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({side: THREE.DoubleSide, colorWrite: false, depthFunc: THREE.AlwaysDepth,
          stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: marker.stencilRef}));
        pane.name = id; depths.add(pane);
      }
    }
    for (const pane of depths.children) pane.visible = ids.includes(pane.name);
    const gl = renderer.getContext?.();
    gl?.depthRange?.(near, 1);
    try { renderer.render(depths, camera); } finally { gl?.depthRange?.(0, 1); }
  }
  function drawViews(renderer: OakRenderer, camera: THREE.PerspectiveCamera, ids: readonly string[]) {
    if (!floating || inside.overlay?.parent !== floating) { renderer.clearDepth?.(); views?.draw(renderer); return; }
    const {autoClear} = renderer;
    renderer.autoClear = false;
    try {
      setDepth(renderer, camera, ids, 1);
      views?.draw(renderer);
      setDepth(renderer, camera, ids, 0);
      renderer.state.buffers.stencil.setTest(false);
      renderer.render(floating, camera);
    } finally { renderer.autoClear = autoClear; }
  }
  function float(over: boolean) {
    const {overlay} = inside;
    if (!overlay?.parent) return;
    const into = over && overlay.children.some(seen) ? floating ??= new THREE.Scene() : inside.scene;
    if (overlay.parent !== into) into.add(overlay);
  }
  let views: ReturnType<typeof createWindowViews> | null = null, failed = false;
  const drop = (error: unknown) => {
    failed = true; views?.dispose(); views = null;
    console.warn('The oak windows will stay opaque.', error);
  };
  const mark = (ids: readonly string[]) => { for (const p of panes) p.mesh.material = ids.includes(p.id) ? p.marker : glass; };
  return {
    render(renderer: OakRenderer | null, camera: THREE.PerspectiveCamera, state: {surface?: string}, limit: number) {
      if (!renderer) throw new Error('No oak renderer');
      renderer.setRenderTarget?.(null);
      const [r,g,b] = yard.sky?.horizon ?? [.6, .65, .65];
      glass.color.setRGB(r,g,b, THREE.SRGBColorSpace);
      if (!state.surface) return [];
      for (const pane of panes) pane.mesh.visible = inside.visible?.(pane.room) ?? true;
      let ids = failed || inside.visible?.(state.surface) === false ? [] : liveOakOpenings(openings, {surface:state.surface}, {eye: fromThree(camera.position), yaw: -camera.rotation.y,
        pitch: camera.rotation.x, fov: camera.fov * Math.PI / 180, aspect: camera.aspect}, limit);
      if (ids.length) {
        try {
          if (!views) {
            if (!renderer.getContext?.().getContextAttributes()?.stencil) throw new Error('The drawing buffer has no stencil.');
            views = createWindowViews(THREE, {openings, yardScene, yard, life, sky, host: 'treehouse'});
          }
          views.prepare(camera, ids, stencilOf);
        } catch (error) { drop(error); ids = []; }
      }
      // A visitor facing a nearby window keeps it live before a distant glimpse of sky.
      // Looking back through the arch may keep the gallery built. The enclosed
      // shaft itself never needs a second outdoor draw behind its small apertures.
      const outdoors = !!inside.outdoors && !isHeart(state.surface);
      let canopy = false;
      if (outdoors && ids.length < limit && !canopyFailed) {
        try { drawCanopy(renderer, camera); canopy = true; }
        catch (error) {
          canopyFailed = true;
          console.warn('The canopy will keep a plain horizon.', error);
        }
      }
      mark(ids); float(ids.length > 0);
      drawRooms(renderer, camera, canopy, outdoors);
      if (ids.length) {
        try { drawViews(renderer, camera, ids); }
        catch (error) {
          drop(error); ids = []; mark(ids); float(false);
          canopy = false;
          drawRooms(renderer, camera, canopy, outdoors);
        }
      }
      return canopy ? ['oak-canopy', ...ids] : ids;
    },
    dispose() {
      views?.dispose(); inside.overlay?.removeFromParent();
      for (const pane of depths?.children ?? []) if (pane instanceof THREE.Mesh) pane.material.dispose();
      for (const {mesh, marker} of panes) {
        mesh.removeFromParent(); mesh.geometry.dispose(); marker.dispose();
      }
      glass.dispose();
    },
  };
}
