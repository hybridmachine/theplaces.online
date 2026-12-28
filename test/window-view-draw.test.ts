import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {createOakWindows, createWindowViews} from '../public/space/window-views.ts';
import {buildOakRooms} from '../public/space/oak-rooms.ts';
import {rootDoor, hollowDoor} from '../public/space/oak-details.ts';
import {niches, spiralPoint} from '../shared/oak-heartwood.ts';
import {oakEye, validOakPose} from '../shared/oak-rooms.ts';
import {toThree} from '../public/space/geometry.ts';
import {verticalFov} from '../public/space/space-view.ts';
import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {LAKESIDE_SPACE as S} from '../shared/lakeside-space.ts';
import {LAKESIDE_DRESSING as D, ridgePoint} from '../shared/lakeside-dressing.ts';
import {canopyEye, viewOpenings, carry, carryDirection, cutPlane} from '../shared/window-views.ts';

const openings = viewOpenings(I, S, D), byId = (id: string) => required(openings.find(o => o.id === id), id);
const v3 = (p: readonly number[]) => new THREE.Vector3(...toThree(p));
// The visitor's camera as SpaceView stands it: eye [a, d, z], yaw clockwise from +d seen from above, pitch up.
const visitor = (eye: readonly number[], yaw: number, pitch: number = 0) => {
  const c = new THREE.PerspectiveCamera(verticalFov(16 / 9), 16 / 9, .1, 4000); c.rotation.order = 'YXZ';
  c.position.copy(v3(eye)); c.rotation.y = -yaw; c.rotation.x = pitch; c.updateProjectionMatrix(); c.updateMatrixWorld();
  return c;
};
// A renderer that records what is asked of it, with three's stencil buffer state as a recorder too.
interface RenderState {
  stencil: {locked:boolean; test:boolean; func:number[] | null; op:number[] | null};
  clipping: THREE.Plane[];
  autoClear: boolean;
  cabin: boolean;
}
type RenderCall = ['render', THREE.Scene, THREE.Camera, RenderState];
type Call = RenderCall | ['setTest' | 'setLocked', boolean] | ['setMask', number] | ['setOp' | 'setFunc', number, number, number];
interface RenderMethods {
  getContext?: () => {getContextAttributes(): {stencil:boolean}; depthRange?(near:number, far:number): void};
  setRenderTarget?: () => void;
  clearDepth?: () => void;
}
const recorder = ({fail = false} = {}) => {
  const log: Call[] = [], stencil: RenderState['stencil'] = {locked: false, test: false, func: null, op: null};
  const methods: RenderMethods = {};
  const renderer = {...methods, info: undefined, log, stencil, autoClear: true, clippingPlanes: new Array<THREE.Plane>(),
    state: {buffers: {stencil: {
      setTest(on: boolean) { log.push(['setTest', on]); if (!stencil.locked) stencil.test = on; },
      setMask(m: number) { log.push(['setMask', m]); },
      setFunc(f: number, ref: number, mask: number) { log.push(['setFunc', f, ref, mask]); stencil.func = [f, ref, mask]; },
      setOp(a: number, b: number, c: number) { log.push(['setOp', a, b, c]); stencil.op = [a, b, c]; },
      setLocked(lock: boolean) { log.push(['setLocked', lock]); stencil.locked = lock; }}}},
    render(scene: THREE.Scene, camera: THREE.Camera) {
      log.push(['render', scene, camera, {stencil: structuredClone(stencil), clipping: [...renderer.clippingPlanes], autoClear: renderer.autoClear, cabin: yard.shown}]);
      if (fail) throw new Error('lost');
    }};
  const extensions: {setTreehouseShown?(shown:boolean):boolean} = {};
  const yard = {...extensions, shown: true, calls: new Array<boolean>(), setCabinShown(shown: boolean) { this.shown = shown; this.calls.push(shown); }};
  const sky = {at: new Array<THREE.Vector3>(), centreOn(p: THREE.Vector3) { this.at.push(p.clone()); }}, life = {aimed: new Array<THREE.Camera>(), aim(c: THREE.Camera) { this.aimed.push(c); }};
  return {renderer, yard, sky, life, yardScene: new THREE.Scene()};
};
const make = (rig: ReturnType<typeof recorder>) => createWindowViews(THREE, {openings, yardScene: rig.yardScene, yard: rig.yard, life: rig.life, sky: rig.sky});
const numbered = (ids: string[]) => (id: string) => ids.indexOf(id) + 1;
const close = (a: number, b: number, e: number = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} ≉ ${b}`);

test('a view\'s camera stands at the carried eye, turned by the opening\'s turn, with the visitor\'s pitch and projection', () => {
  const rig = recorder(), views = make(rig), eye = [4.6, 3, 1.6], main = visitor(eye, Math.PI + .3, .12);
  const [view] = views.prepare(main, ['living'], numbered(['living'])), o = byId('living'), c = view.camera;
  assert.equal(view.id, 'living'); assert.equal(view.ref, 1);
  assert.ok(c.isPerspectiveCamera); assert.notEqual(c, main);
  assert.ok(c.position.distanceTo(v3(carry(o, eye))) < 1e-9);
  assert.equal(c.rotation.order, 'YXZ'); close(c.rotation.y, main.rotation.y + o.turn); close(c.rotation.x, main.rotation.x); close(c.rotation.z, 0);
  for (const k of ['fov', 'aspect', 'near', 'far'] as const) assert.equal(c[k], main[k], k);
  c.projectionMatrix.elements.forEach((v, i) => close(v, main.projectionMatrix.elements[i]));
  // Its gaze is the visitor's gaze carried into the yard, and the horizon stays level.
  const gaze = new THREE.Vector3(0, 0, -1).applyQuaternion(main.quaternion), along = new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion);
  assert.ok(along.distanceTo(v3(carryDirection(o, [gaze.x, -gaze.z, gaze.y]))) < 1e-9);
  close(new THREE.Vector3(1, 0, 0).applyQuaternion(c.quaternion).y, 0);
  assert.equal(view.eye, c.matrixWorld);
  assert.ok(view.eye.equals(new THREE.Matrix4().compose(c.position, c.quaternion, new THREE.Vector3(1, 1, 1))));
});

test('a view\'s plane keeps what is beyond the pane and cuts what is nearer', () => {
  const rig = recorder(), views = make(rig), ids = ['living', 'dining', 'sky-room', 'door'];
  const list = views.prepare(visitor([9, 6, 1.6], 0), ids, numbered(ids));
  assert.deepEqual(list.map(v => v.id), ids);
  for (const view of list) {
    const o = byId(view.id), a = v3(o.anchor), n = v3(cutPlane(o).normal);
    assert.ok(view.plane.isPlane);
    assert.ok(view.plane.distanceToPoint(a.clone().add(n)) > 0, view.id);
    assert.ok(view.plane.distanceToPoint(a.clone().sub(n)) < 0, view.id);
    close(view.plane.distanceToPoint(a), 0, 1e-9);
  }
});

test('each view is drawn only where its own stencil number is', () => {
  const rig = recorder(), views = make(rig), ids = ['study', 'living'], main = visitor([9, 3, 1.6], Math.PI);
  const list = views.prepare(main, ids, numbered(ids));
  views.draw(rig.renderer);
  const renders = rig.renderer.log.filter(e => e[0] === 'render');
  assert.equal(renders.length, 2);
  renders.forEach(([, scene, camera, at], k) => {
    assert.equal(scene, rig.yardScene); assert.equal(camera, list[k].camera);
    assert.deepEqual(at.stencil, {locked: true, test: true, func: [THREE.EqualStencilFunc, k + 1, 0xff], op: [THREE.KeepStencilOp, THREE.KeepStencilOp, THREE.KeepStencilOp]});
    assert.deepEqual(at.clipping, [list[k].plane]); assert.equal(at.autoClear, false);
  });
  // Each render's stencil function was set (unlocked, then locked) just before it.
  const log = rig.renderer.log, at = log.indexOf(renders[1]), before = log.slice(log.indexOf(renders[0]) + 1, at);
  assert.deepEqual(before.filter(e => e[0] === 'setFunc'), [['setFunc', THREE.EqualStencilFunc, 2, 0xff]]);
  assert.deepEqual(before.at(-1), ['setLocked', true]);
});

test('the cabin is hidden only while views are drawn, and everything is put back even if a draw throws', () => {
  for (const fail of [false, true]) {
    const rig = recorder({fail}), views = make(rig), main = visitor([4.2, 3, 1.6], Math.PI);
    views.prepare(main, ['living'], () => 1);
    if (fail) assert.throws(() => views.draw(rig.renderer), /lost/); else views.draw(rig.renderer);
    const render = required(rig.renderer.log.find(e => e[0] === 'render'), 'render call');
    assert.equal(render[3].cabin, false, 'hidden while drawn');
    assert.equal(rig.yard.shown, true); assert.deepEqual(rig.yard.calls, [false, true]);
    assert.equal(rig.renderer.stencil.locked, false); assert.equal(rig.renderer.stencil.test, false);
    assert.deepEqual(rig.renderer.clippingPlanes, []); assert.equal(rig.renderer.autoClear, true);
    assert.ok(required(rig.sky.at.at(-1), 'last sky position').equals(main.position)); assert.equal(rig.life.aimed.at(-1), main);
  }
  // A renderer that never clears on its own keeps that.
  const rig = recorder(), views = make(rig); rig.renderer.autoClear = false;
  views.prepare(visitor([4.2, 3, 1.6], Math.PI), ['living'], () => 1); views.draw(rig.renderer);
  assert.equal(rig.renderer.autoClear, false);
});

test('the sky and the life follow each view\'s camera and end on the visitor\'s', () => {
  const rig = recorder(), views = make(rig), ids = ['living', 'study', 'door'], main = visitor([9, 2.5, 1.6], Math.PI);
  const list = views.prepare(main, ids, numbered(ids));
  views.draw(rig.renderer);
  assert.equal(rig.sky.at.length, 4); assert.deepEqual(rig.life.aimed, [...list.map(v => v.camera), main]);
  list.forEach((v, k) => assert.ok(rig.sky.at[k].equals(v.camera.position)));
  assert.ok(rig.sky.at[3].equals(main.position));
  // Nothing prepared, nothing drawn and nothing touched.
  const quiet = recorder(), none = make(quiet); none.prepare(main, [], () => 0); none.draw(quiet.renderer);
  assert.deepEqual(quiet.renderer.log, []); assert.deepEqual(quiet.yard.calls, []);
});

test('a view\'s screen rectangle holds only the part of its pane in front of the eye', () => {
  const rig = recorder(), views = make(rig), o = byId('living');
  // Facing the living room window from 3 m: a rectangle well inside the screen, exactly round its corners as three projects them.
  const main = visitor([4.2, 3, 1.6], Math.PI), [ahead] = views.prepare(main, ['living'], () => 1), [u0, v0, u1, v1] = ahead.rect;
  assert.ok(0 < u0 && u0 < u1 && u1 < 1 && 0 < v0 && v0 < v1 && v1 < 1, String(ahead.rect));
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => v3(o.centre.map((c, i) => c + s * o.half[0] * o.across[i] + t * o.half[1] * o.up[i])).project(main));
  close(u0, Math.min(...corners.map(c => (c.x + 1) / 2))); close(u1, Math.max(...corners.map(c => (c.x + 1) / 2)));
  close(v0, Math.min(...corners.map(c => (c.y + 1) / 2))); close(v1, Math.max(...corners.map(c => (c.y + 1) / 2)));
  assert.deepEqual(views.prepared, [ahead]);
  // Close by the glass looking along the wall, the chimney-end corners are behind the eye: the rectangle is the visible part only,
  // on the wall's side of the screen, not the whole screen.
  const [beside] = views.prepare(visitor([4, .5, 1.55], Math.PI / 2), ['living'], () => 1), [b0, c0, b1, c1] = beside.rect;
  assert.ok((b1 - b0) * (c1 - c0) < .5, String(beside.rect));
  assert.ok(b0 > .5 && b1 <= 1, 'toward high a, on the wall\'s side');
  // Wholly off screen (behind the visitor): an empty rectangle that holds no pixel.
  const [behind] = views.prepare(visitor([4.2, 3, 1.6], 0), ['living'], () => 1);
  assert.deepEqual(behind.rect, [0, 0, 0, 0]);
});

test('the Great Fork draws the same yard without hiding the cottage or losing prior host visibility', t => {
  const warnings = t.mock.method(console, 'warn', () => {});
  for (const fail of [false, true]) for (const initiallyVisible of [false, true]) {
    const rig = recorder(), {yard, renderer, yardScene} = rig, inside = {scene: new THREE.Scene()};
    let visible = initiallyVisible;
    yard.setTreehouseShown = (value: boolean) => { const previous = visible; visible = value; return previous; };
    renderer.getContext = () => ({getContextAttributes: () => ({stencil: true})});
    renderer.setRenderTarget = () => {};
    renderer.clearDepth = () => {};
    const windows = createOakWindows(THREE, {...rig, inside, space: S});
    const draw = renderer.render, main = visitor([4.5, 4.5, 5.68], 0);
    const pane = inside.scene.getObjectByName('pane-oak-lake');
    const passes: {scene:THREE.Scene;visible:boolean;marker:boolean}[] = [];
    renderer.render = (scene, camera) => {
      passes.push({scene, visible, marker: (pane as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.stencilWrite});
      draw(scene, camera);
      if (fail && scene === yardScene) throw new Error('yard draw failed');
    };
    const ids = windows.render(renderer, main, {surface: '02'}, 2);
    assert.deepEqual(ids, fail ? [] : ['oak-lake']);
    assert.equal(visible, initiallyVisible);
    assert.deepEqual(yard.calls, []);
    assert.deepEqual(passes[0], {scene: inside.scene, visible: initiallyVisible, marker: true});
    assert.deepEqual(passes[1], {scene: yardScene, visible: false, marker: true});
    if (fail) {
      assert.deepEqual(passes[2], {scene: inside.scene, visible: initiallyVisible, marker: false});
      assert.deepEqual(windows.render(renderer, main, {surface: '02'}, 2), []);
      assert.equal(passes.length, 4);
    }
    assert.deepEqual(windows.render(renderer, main, {surface: '02'}, 0), []);
    assert.equal((pane as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.stencilWrite, false);
    assert.equal((pane as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.transparent, false);
    windows.dispose();
    assert.equal(inside.scene.children.length, 0);
  }
  assert.equal(warnings.mock.callCount(), 2);
});

test('a missing stencil leaves the oak glass opaque without affecting the next cabin view', t => {
  const warnings = t.mock.method(console, 'warn', () => {});
  const rig = recorder(), {renderer} = rig, inside = {scene: new THREE.Scene()};
  renderer.getContext = () => ({getContextAttributes: () => ({stencil: false})});
  renderer.setRenderTarget = () => {};
  const windows = createOakWindows(THREE, {...rig, inside, space: S});
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(windows.render(renderer, visitor([4.5, 4.5, 5.68], 0), {surface: '02'}, 2), []);
    assert.equal((inside.scene.getObjectByName('pane-oak-lake') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.stencilWrite, false);
  }
  assert.equal(warnings.mock.callCount(), 1);
  assert.deepEqual(rig.yard.calls, []);
  windows.dispose();
  const cabin = make(rig);
  cabin.prepare(visitor([4.2, 3, 1.6], Math.PI), ['living'], () => 1);
  cabin.draw(renderer);
  assert.deepEqual(rig.yard.calls, [false, true]);
});

test('deferred oak panes follow their rooms, then reuse the yard scene at the A10 eye', () => {
  const rig = recorder(), {yard, renderer, yardScene} = rig;
  let active = '01';
  const inside = {scene: new THREE.Scene(), visible: (id: string) => active === id};
  renderer.getContext = () => ({getContextAttributes: () => ({stencil: true})});
  renderer.setRenderTarget = () => {};
  renderer.clearDepth = () => {};
  yard.setTreehouseShown = () => true;
  const windows = createOakWindows(THREE, {...rig, inside, space: S, dressing: D});
  const main = visitor([18, -6, 5.68], Math.PI, -Math.atan(.3));
  const pane = required(inside.scene.getObjectByName('pane-oak-nest'), 'pane');
  assert.deepEqual(windows.render(renderer, main, {surface: '08'}, 2), []);
  assert.equal(pane.visible, false);
  active = '08';
  assert.deepEqual(windows.render(renderer, main, {surface: '08'}, 2), ['oak-nest']);
  assert.equal(pane.visible, true);
  const [, , camera, at] = required(renderer.log.find((e): e is RenderCall => e[0] === 'render' && e[1] === yardScene), 'yard render');
  assert.equal(required(at.stencil.func, 'at.stencil.func')[1], (pane as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.stencilRef);
  assert.ok(camera.position.distanceTo(v3([4.738, 3.091, 8.080])) < .0005);
  assert.ok(v3([4.738, 1.591, 7.630]).project(camera).setZ(0).length() < .001);
  assert.equal(at.cabin, true);
  windows.dispose();
});

test('the open deck draws over the shared yard, restoring the camera and host even on failure', t => {
  const warnings = t.mock.method(console, 'warn', () => {});
  for (const mode of ['live', 'disabled', 'failed']) {
    const rig = recorder(), {yard, renderer, yardScene, sky, life} = rig;
    const inside = {scene: new THREE.Scene(), outdoors: true};
    const main = visitor([-7.43, -2, 15.4], 1.38, -.71);
    let host = true, depthCleared = false;
    yard.setTreehouseShown = (shown: boolean) => { const old = host; host = shown; return old; };
    renderer.setRenderTarget = () => {};
    renderer.clearDepth = () => { depthCleared = true; };
    const draw = renderer.render, passes: {scene:THREE.Scene;camera:THREE.Camera;host:boolean;depthCleared:boolean;clearing:boolean;sky:THREE.Scene['background']}[] = [];
    renderer.render = (scene, camera) => {
      draw(scene, camera);
      passes.push({scene, camera, host, depthCleared, clearing:renderer.autoClear, sky:scene.background});
      if (scene === yardScene && mode === 'failed') throw new Error('optional yard failed');
    };
    const windows = createOakWindows(THREE, {...rig, inside, space:S});
    const ids = windows.render(renderer, main, {surface:'28'}, mode === 'disabled' ? 0 : 2);
    assert.deepEqual(ids, mode === 'live' ? ['oak-canopy'] : []);
    assert.equal(passes.length, mode === 'disabled' ? 1 : 2);
    if (mode !== 'disabled') {
      const outside = passes[0];
      assert.equal(outside.scene, yardScene);
      assert.equal(outside.host, false);
      assert.ok(outside.camera.position.distanceTo(v3([8.07, 4.5, 17.8])) < .001);
      assert.ok(outside.camera.quaternion.equals(main.quaternion));
      assert.equal(life.aimed.at(-1), main);
      assert.ok(required(sky.at.at(-1), 'sky').equals(main.position));
    }
    const final = required(passes.at(-1), 'final');
    assert.equal(final.scene, inside.scene);
    assert.equal(final.camera, main);
    assert.equal(final.host, true);
    assert.equal(final.clearing, mode !== 'live');
    if (mode === 'live') assert.ok(final.depthCleared);
    else assert.ok(final.sky instanceof THREE.Color);
    assert.equal(inside.scene.background, null);
    assert.equal(renderer.autoClear, true);
    assert.deepEqual(yard.calls, []);
    windows.dispose();
  }
  assert.equal(warnings.mock.callCount(), 1);
});

test('the canopy and live glass share the tier cap, favouring the pane in the visitor’s room', () => {
  const rig = recorder(), {yard, renderer} = rig;
  const inside = {scene: new THREE.Scene(), outdoors: true};
  yard.setTreehouseShown = () => true;
  renderer.getContext = () => ({getContextAttributes: () => ({stencil: true})});
  renderer.setRenderTarget = () => {};
  renderer.clearDepth = () => {};
  const windows = createOakWindows(THREE, {...rig, inside, space:S});
  const main = visitor([4.5,4.5,5.68], 0);
  const draw = (limit: number) => windows.render(renderer, main, {surface:'02'}, limit);
  assert.deepEqual(draw(2), ['oak-canopy', 'oak-lake']);
  assert.deepEqual(draw(1), ['oak-lake']);
  assert.deepEqual(draw(0), []);
  assert.equal(renderer.log.filter(([event, scene]) => event === 'render' && scene === rig.yardScene).length, 3);
  windows.dispose();
});

test('the built Crown leaves the cottage ridge and the open lake visible past the deck', () => {
  const inside = buildOakRooms(THREE);
  for (const [position, target] of [[[-7.43,-2], ridgePoint(S,D,0)], [[-11.6,-5.5], [3.9,-46,0]]] as const) {
    const state = {place:'treehouse', surface:'28', position:[...position], yaw:0, pitch:0};
    assert.ok(validOakPose(state));
    inside.update(state);
    assert.ok(inside.outdoors);
    inside.scene.updateMatrixWorld();
    const eye = oakEye(state), dir = v3(target).sub(v3(canopyEye(S, eye))).normalize();
    const hit = new THREE.Raycaster(v3(eye), dir).intersectObjects(inside.scene.children).find(h => h.object.visible);
    assert.ok(!hit, 'yard sight blocked by ' + hit?.object.name + ' at ' + hit?.point.toArray());
  }
  inside.dispose();
});

test('the root door closes its whole aperture with the Ancient Hollow carving and nothing behind', () => {
  const boxes: number[][] = [], rods: number[][][] = [];
  const kit = {THREE,box(x:number,y:number,z:number,w:number,d:number,h:number) { boxes.push([x,y,z,w,d,h]); },rod(points: number[][]) { rods.push(points); },
    lit(g: THREE.BufferGeometry) {
      g.computeBoundingBox();
      const {min,max}=required(g.boundingBox,'door bounds');
      assert.ok(max.z<=4.700001 && min.z>4.57,'door relief at '+[min.z,max.z]);
      g.dispose();
    }};
  rootDoor(kit);
  assert.ok(boxes.some(([x,y,z,w,d,h]) => x === 0 && Math.abs(z + 7.06) < .001 && w === 1.2 && h === 2.2));
  for (const [,y,,,d] of boxes) {
    assert.ok(y - d/2 >= -4.700001 && y + d/2 < -4.57);
  }
  for (const points of rods) for (const [,y,,r] of points) {
    assert.ok(y - r >= -4.700001 && y + r < -4.57, 'joinery at ' + [y,r]);
  }
  const carving: number[][][] = [];
  hollowDoor({...kit, rod(points: number[][]) { carving.push(points); }}, {id:'20', base:7.32, top:10.56, bounds:[7,14,6.5,11.5]});
  // Compare within a micron. The two room origins round half-millimetre
  // offsets in opposite directions if we quantize to whole millimetres.
  const relative = (line: readonly (readonly number[])[]) => line.map(([x,,z,r]) => [x-line[0][0], z-line[0][2], r].map(c => Math.round(1e6*c)));
  const cuts = new Set(rods.map(line => JSON.stringify(relative(line))));
  assert.ok(carving.length > 5);
  for (const line of carving) {
    assert.ok(cuts.has(JSON.stringify(relative(line))), 'missing branch or leaf');
  }
});

test('both live apertures sit in their actual niche walls and revert to flat glass', t => {
  const rig = recorder(), {yard, renderer} = rig;
  const inside = buildOakRooms(THREE);
  yard.setTreehouseShown = () => true;
  renderer.getContext = () => ({getContextAttributes: () => ({stencil: true})});
  renderer.setRenderTarget = () => {};
  renderer.clearDepth = () => {};
  const windows = createOakWindows(THREE, {...rig, inside, space:S});
  t.after(() => { windows.dispose(); inside.dispose(); });
  for (const {id, step} of niches.filter(n => n.id === 'green' || n.id === 'knothole')) {
    const pose = {place:'treehouse', surface:id, position:spiralPoint(step,3), yaw:Math.atan2(...spiralPoint(step) as [number, number]), pitch:0};
    assert.ok(validOakPose(pose));
    inside.update(pose);
    const camera = visitor(oakEye(pose), pose.yaw);
    assert.deepEqual(windows.render(renderer,camera,pose,2), ['oak-'+id]);
    inside.scene.updateMatrixWorld();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(0,0),camera);
    const hit = ray.intersectObjects(inside.scene.children).find(h => h.object.visible);
    assert.equal(hit?.object.name,'pane-oak-'+id);
    close(hit.distance,.9,.001);
    ray.ray.origin.y -= .8;
    const wall = ray.intersectObjects(inside.scene.children).find(h => h.object.visible);
    assert.ok(wall && wall.object !== hit.object && Math.abs(wall.distance - hit.distance) < .03, 'solid wall below ' + id);
    assert.deepEqual(windows.render(renderer,camera,pose,0), []);
    assert.equal((hit.object as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.stencilWrite, false);
  }
});

test('walking straight in frames the lake past the table, with Heartwood left and A right', t => {
  const rig=recorder(), {yard,renderer}=rig, inside=buildOakRooms(THREE,{art:{cards:new THREE.Texture(), surfaces:{}}});
  yard.setTreehouseShown=()=>true;
  renderer.getContext=()=>({getContextAttributes:()=>({stencil:true})});
  renderer.setRenderTarget=()=>{};
  renderer.clearDepth=()=>{};
  const windows=createOakWindows(THREE,{...rig,inside,space:S,dressing:D});
  t.after(()=>{windows.dispose();inside.dispose();});
  for (const y of [-8.5,-5.93,-5.16]) {
    const pose={place:'treehouse',surface:y < -5.5 ? '01' : '02',position:[4,y],yaw:0,pitch:.04};
    assert.ok(validOakPose(pose));
    inside.update(pose);
    const camera=visitor(oakEye(pose),pose.yaw,pose.pitch);
    assert.deepEqual(windows.render(renderer,camera,pose,2),['oak-canopy','oak-lake']);
    camera.updateMatrixWorld();
    inside.scene.updateMatrixWorld();
    const sight=(point: readonly number[],name: string)=>{
      const ndc=v3(point).project(camera);
      assert.ok(Math.abs(ndc.x)<1 && Math.abs(ndc.y)<1 && Math.abs(ndc.z)<1,point+' outside the frame');
      const ray=new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(ndc.x, ndc.y),camera);
      const hit=ray.intersectObjects(inside.scene.children).find(h=>h.object.visible);
      assert.equal(hit?.object.name,name,point+' at '+y);
      return ndc.x;
    };
    const trunk=sight([1.8,-1.6,5.55],'bark');
    const left=sight([3.17,5.5,4.54],'pane-oak-lake');
    const right=sight([5.12,5.5,4.54],'pane-oak-lake');
    const stair=sight([6.6,-1.9,4.44],'oak-floor');
    sight([4.3,-1.7,4.87],'linen');
    if(y>-6) sight([4.05,-1.56,7.9],'bark');
    assert.ok(trunk<left && left<0 && right>0 && right<stair);
  }
});

test('the light round a thing in the oak is drawn once, over what is seen through live glass, and is hidden by what stands before it', () => {
  const rig = recorder(), {yard, renderer} = rig, overlay = new THREE.Group(), glow = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()), inside = {scene: new THREE.Scene(), overlay};
  overlay.add(glow); inside.scene.add(overlay); const done: unknown[] = [];
  yard.setTreehouseShown = () => true; renderer.setRenderTarget = () => {}; renderer.clearDepth = () => { done.push('clear'); };
  renderer.getContext = () => ({getContextAttributes: () => ({stencil: true}), depthRange: (from: number, to: number) => { done.push([from, to]); }});
  const windows = createOakWindows(THREE, {...rig, inside, space: S}), main = visitor([4.5, 4.5, 5.68], 0), draw = renderer.render;
  const holds = (scene: THREE.Object3D) => { let found = false; scene.traverse(o => { found ||= o === glow; }); return found; };
  renderer.render = (scene, camera) => {
    const panes: THREE.Mesh[] = []; scene.traverse(o => { if (o instanceof THREE.Mesh && o !== glow && o.visible) panes.push(o); });
    done.push(scene === inside.scene ? `rooms${holds(scene) ? ' with it' : ''}` : scene === rig.yardScene ? 'yard' : holds(scene) ? `it ${renderer.autoClear} ${renderer.stencil.test}` : panes.map(m => m.material)); draw(scene, camera);
  };
  assert.deepEqual(windows.render(renderer, main, {surface: '02'}, 2), ['oak-lake']);
  const [rooms, far, [first], near, yardDrawn, whole, [second], back, last] = [done[0], done[1], done[2] as THREE.Material[], done[3], done[4], done[5], done[6] as THREE.Material[], done[7], done[8]];
  // The glass is taken as far off as can be while the yard is drawn through it, and put back where it is for what floats before it. The rooms' depth stays.
  assert.deepEqual([rooms, far, near, yardDrawn, whole, back, last], ['rooms', [1, 1], [0, 1], 'yard', [0, 1], [0, 1], 'it false false']); assert.equal(done.length, 9); assert.equal(first, second);
  assert.ok(!first.colorWrite && first.depthWrite && first.depthFunc === THREE.AlwaysDepth && first.stencilWrite && first.stencilFunc === THREE.EqualStencilFunc && first.stencilZPass === THREE.KeepStencilOp);
  assert.equal(first.stencilRef, (inside.scene.getObjectByName('pane-oak-lake') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.stencilRef); assert.equal(renderer.autoClear, true);
  // With no glass live, or none of it to be seen, all is as it was.
  done.length = 0; windows.render(renderer, main, {surface: '02'}, 0); assert.deepEqual(done, ['rooms with it']);
  done.length = 0; glow.visible = false; windows.render(renderer, main, {surface: '02'}, 2); assert.deepEqual(done, ['rooms with it', 'clear', 'yard']);
  done.length = 0; glow.visible = true; windows.render(renderer, main, {surface: '02'}, 2); assert.equal(done.length, 9); windows.dispose(); assert.equal(overlay.parent, null);
});

test('if the yard can’t be drawn through the glass the light round a thing is drawn with the rooms', t => {
  const warnings = t.mock.method(console, 'warn', () => {}), rig = recorder(), {yard, renderer} = rig, overlay = new THREE.Group(), inside = {scene: new THREE.Scene(), overlay}, ranges: number[][] = [];
  overlay.add(new THREE.Mesh()); inside.scene.add(overlay); yard.setTreehouseShown = () => true; renderer.setRenderTarget = () => {}; renderer.clearDepth = () => {};
  renderer.getContext = () => ({getContextAttributes: () => ({stencil: true}), depthRange: (...range: number[]) => { ranges.push(range); }});
  const windows = createOakWindows(THREE, {...rig, inside, space: S}), draw = renderer.render; let last = false;
  renderer.render = (scene, camera) => { draw(scene, camera); if (scene === rig.yardScene) throw new Error('yard draw failed'); last = scene === inside.scene && overlay.parent === inside.scene; };
  assert.deepEqual(windows.render(renderer, visitor([4.5, 4.5, 5.68], 0), {surface: '02'}, 2), []); assert.equal(last, true); assert.deepEqual(ranges.at(-1), [0, 1]); assert.equal(renderer.autoClear, true); assert.equal(warnings.mock.callCount(), 1); windows.dispose();
});
