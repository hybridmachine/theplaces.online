import {isLitMaterial} from '../public/space/interior/light.ts';
import {meshOf} from './mesh.ts';
import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {buildInterior} from '../public/space/interior/index.ts';
import {TRIM} from '../public/space/interior/trim.ts';
import {LAKESIDE_SPACE} from '../shared/lakeside-space.ts';
import {LAKESIDE_DRESSING} from '../shared/lakeside-dressing.ts';
import {viewOpenings} from '../shared/window-views.ts';
import {stubArt} from './stub-art.ts';
import {createLightField, interiorDials} from '../shared/interior-light.ts';

const openings = viewOpenings(I, LAKESIDE_SPACE, LAKESIDE_DRESSING);
const FRAME = .07, BAR = .03;
const build = () => buildInterior(THREE, {interior: I, art: stubArt(), openings});
const paneOf = (scene: THREE.Object3D, id: string) => scene.getObjectByName(`pane-${id}`);
const world = (m: THREE.Object3D) => { m.updateMatrixWorld(true); return new THREE.Box3().setFromObject(m); };

const box = (node: THREE.Object3D | undefined) => { const {geometry} = meshOf(node); geometry.computeBoundingBox(); return required(geometry.boundingBox, 'bounds'); };
test('the shell builds its named parts with finite geometry inside the blueprint', () => {
  const {scene, dispose} = build();
  for (const name of ['floors', 'ceilings', 'walls', 'stair', 'frames', 'door-frames', 'trim', ...openings.map(o => `pane-${o.id}`)]) {
    const m = meshOf(scene.getObjectByName(name)); assert.ok(m, name);
    const p = m.geometry.getAttribute('position'); assert.ok(p.count > 0 && [...p.array].every(Number.isFinite), name);
    const b = box(m);   // three: x = a, y = up, z = −d
    assert.ok(b.min.x >= -.2 && b.max.x <= 18.2 && b.min.z >= -12.2 && b.max.z <= .2 && b.min.y >= -.01 && b.max.y <= 6.7, `${name} ${JSON.stringify(b)}`);
  }
  assert.equal(scene.fog, null);
  dispose();
});
test('the stair climbs 3 m in 15 treads', () => {
  const {scene, dispose} = build(), stair = box(scene.getObjectByName('stair'));
  assert.ok(stair.min.x >= 9.6 - .05 && stair.max.x <= 11.01 && Math.abs(stair.max.y - (I.floorRise + TRIM.height)) < .02, 'treads to 3 m, with the skirting to the landing baseboard\'s height and the cut string on the open side');
  dispose();
});
test('each opening has its own pane, flat until made live', () => {
  const {scene, dispose} = build(), panes = openings.map(o => paneOf(scene, o.id));
  assert.equal(panes.length, 7); assert.ok(panes.every(Boolean));
  assert.equal(scene.getObjectByName('glass'), undefined);
  assert.equal(new Set(panes.map(p => meshOf(p).material)).size, 1, 'one shared flat material');
  assert.ok(meshOf(panes[0]).material.isMeshBasicMaterial && !meshOf(panes[0]).material.stencilWrite);
  dispose();
});
test('live panes mark the stencil with their own number and write no colour or depth', () => {
  const {scene, setLive, stencilOf, dispose} = build(), flat = meshOf(paneOf(scene, 'study')).material;
  setLive(['door', 'living']);
  assert.deepEqual(['door', 'living', 'study', 'dining'].map(stencilOf), [1, 2, 0, 0]);
  for (const [id, n] of [['door', 1], ['living', 2]] as const) {
    const m = meshOf(paneOf(scene, id)).material;
    assert.deepEqual([m.colorWrite, m.depthWrite, m.depthTest, m.stencilWrite, m.stencilFunc, m.stencilZPass, m.stencilRef],
      [false, false, true, true, THREE.AlwaysStencilFunc, THREE.ReplaceStencilOp, n], id);
  }
  assert.equal(meshOf(paneOf(scene, 'study')).material, flat);
  setLive([]);
  assert.ok(openings.every(o => meshOf(paneOf(scene, o.id)).material === flat && stencilOf(o.id) === 0));
  // Each id is numbered by its place in the list; an id the room does not know gets no number, and the others keep their places' numbers.
  setLive(['nowhere', 'living', 'study']);
  assert.deepEqual(['nowhere', 'living', 'study'].map(stencilOf), [0, 2, 3]);
  assert.equal(meshOf(paneOf(scene, 'living')).material.stencilRef, 2);
  dispose();
});
test('the casement leaf is one column of three panes: two horizontal bars and no vertical one', () => {
  const {scene, dispose} = build(), leaf = meshOf(scene.getObjectByName('casement')), living = openings[0], [lx, ly] = living.half;
  leaf.updateMatrixWorld(true);
  const p = leaf.geometry.getAttribute('position'), v = new THREE.Vector3(), x0 = living.centre[0] - lx, x1 = x0 + 2 * lx / 3;
  const bar = (y: number) => [-1, 1].some(k => Math.abs(Math.abs(y - living.centre[2] - k * ly / 3) - BAR / 2) < 1e-4);
  let inner = 0, crossing = 0;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(leaf.matrixWorld);
    if (v.x <= x0 + FRAME + 1e-4 || v.x >= x1 - FRAME - 1e-4 || Math.abs(v.y - living.centre[2]) >= ly - FRAME - 1e-4) continue;
    inner++; if (bar(v.y)) crossing++;
  }
  assert.equal(crossing, inner, 'nothing but the two horizontal bars stands inside its frame');
  for (const k of [-1, 1]) assert.ok([...Array(p.count).keys()].some(i => { v.fromBufferAttribute(p, i).applyMatrix4(leaf.matrixWorld); return Math.abs(v.y - living.centre[2] - k * ly / 3 - BAR / 2) < 1e-4; }), `bar at ${k}/3`);
  dispose();
});
test('the living window has a fixed mullion framing the centre panes beside the open casement bay', () => {
  const {scene, setCasement, dispose} = build(), frames = required(scene.getObjectByName('frames'), 'frames'), leaf = required(scene.getObjectByName('casement'), 'leaf'), living = openings[0], [lx, ly] = living.half, eps = .002;
  frames.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(), cast = (mesh: THREE.Object3D, dx: number, dy: number) => {
    const a = living.centre[0] + dx, z = living.centre[2] + dy;
    ray.set(new THREE.Vector3(a, z, -.5), new THREE.Vector3(0, 0, 1));   // from d = 0.5 toward −d (three +z)
    ray.far = 1;
    return ray.intersectObject(mesh);
  };
  // Full-height fixed mullion across [-lx/3 - FRAME, -lx/3] with exact bounds, single layer, and clear bays on both sides.
  for (const dy of [-ly + FRAME + eps, 0, ly - FRAME - eps]) {
    assert.equal(cast(frames, -lx / 3 - FRAME + eps, dy).length, 1, `mullion −a edge solid at dy=${dy}`);
    assert.equal(cast(frames, -lx / 3 - eps, dy).length, 1, `mullion +a edge solid at dy=${dy}`);
    assert.equal(cast(frames, -lx / 3 + eps, dy).length, 0, `+a centre-pane side clear at dy=${dy}`);
    assert.equal(cast(frames, -lx / 3 - FRAME - eps, dy).length, 0, `−a casement-bay side clear at dy=${dy}`);
  }
  // Butt joints with the fixed horizontal bars at -lx/3 (no gap or overlap) and clear casement bay on the −a side.
  for (const dy of [-ly / 3, ly / 3]) {
    assert.equal(cast(frames, -lx / 3 - eps, dy).length, 1, `mullion solid at bar row dy=${dy}`);
    assert.equal(cast(frames, -lx / 3 + eps, dy).length, 1, `fixed horizontal bar meets mullion at dy=${dy}`);
    assert.equal(cast(frames, -lx / 3 - FRAME - eps, dy).length, 0, `casement bay clear at bar row dy=${dy}`);
  }
  // No coplanar overlap with the outer top and bottom frame rails.
  for (const dy of [-ly + FRAME / 2, ly - FRAME / 2]) {
    assert.equal(cast(frames, -lx / 3 - FRAME / 2, dy).length, 1, `single layer on outer rail at dy=${dy}`);
  }
  // Shut: the casement leaf's inner stile aligns behind the fixed mullion. Open: the leaf swings clear while the mullion stays put.
  setCasement(0); leaf.updateMatrixWorld(true);
  for (const dx of [-lx / 3 - FRAME + eps, -lx / 3 - eps]) {
    const fh = cast(frames, dx, 0), lh = cast(leaf, dx, 0);
    assert.equal(fh.length, 1); assert.equal(lh.length, 1);
    assert.ok(lh[0].distance > fh[0].distance, `closed leaf inner stile stands outside the fixed mullion at dx=${dx}`);
  }
  setCasement(1); leaf.updateMatrixWorld(true);
  assert.equal(cast(leaf, -lx / 3 - FRAME / 2, 0).length, 0, 'open casement leaf swings away from the mullion');
  assert.equal(cast(frames, -lx / 3 - FRAME / 2, 0).length, 1, 'fixed mullion stays in place when casement opens');
  dispose();
});
test('panes are drawn after everything else in the room but the casement leaf, which stands beyond them', () => {
  const {scene, dispose} = build(); let top = -Infinity, low = Infinity;
  scene.traverse(o => { if (!(o instanceof THREE.Mesh) || o.name === 'casement') return; if (o.name.startsWith('pane-')) low = Math.min(low, o.renderOrder); else top = Math.max(top, o.renderOrder); });
  assert.ok(low > top, `${low} > ${top}`);
  // The leaf comes after the panes and gives its pixels back to stencil 0, so no view through the glass is drawn over it.
  const leaf = meshOf(scene.getObjectByName('casement')).material;
  assert.ok(required(scene.getObjectByName('casement'), 'scene object').renderOrder > low);
  assert.deepEqual([leaf.stencilWrite, leaf.stencilFunc, leaf.stencilZPass, leaf.stencilRef, leaf.colorWrite, leaf.side], [true, THREE.AlwaysStencilFunc, THREE.ReplaceStencilOp, 0, true, THREE.DoubleSide]);
  dispose();
});
test('the flat panes still take the sky\'s horizon colour', () => {
  const {scene, setSky, dispose} = build();
  setSky({zenith: [.1, .2, .3], horizon: [.4, .5, .6]});
  for (const o of openings) {
    const c = required(meshOf(paneOf(scene, o.id)).material.color, o.id).getRGB(new THREE.Color(), THREE.SRGBColorSpace);
    assert.ok(Math.abs(c.r - .4) < .01 && Math.abs(c.g - .5) < .01 && Math.abs(c.b - .6) < .01, o.id);
  }
  dispose();
});
test('a pane is the opening\'s rectangle', () => {
  const {scene, dispose} = build();
  for (const o of openings) {
    const b = world(required(paneOf(scene, o.id), 'paneOf result')), c = o.centre, [hx, hy] = o.half;
    const want = new THREE.Box3(); for (const [s, t] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const p = c.map((v, i) => v + s * hx * o.across[i] + t * hy * o.up[i]); want.expandByPoint(new THREE.Vector3(p[0], p[2], -p[1])); }
    assert.ok(b.min.distanceTo(want.min) < 1e-4 && b.max.distanceTo(want.max) < 1e-4, o.id);
  }
  dispose();
});
test('the casement swings outward about its chimney-side edge', () => {
  const {scene, setCasement, dispose} = build(), leaf = scene.getObjectByName('casement'), living = openings[0], lowA = living.centre[0] - living.half[0];
  assert.ok(leaf);
  const shut = world(leaf);
  assert.ok(Math.abs(shut.min.x - lowA) < 1e-3 && shut.max.x - lowA > .4 && shut.max.x - lowA < .5, 'the window\'s low-a third');
  assert.ok(Math.abs(shut.min.z - I.wall / 2) < .05 && Math.abs(shut.max.z - I.wall / 2) < .05, 'in the pane\'s plane');   // three z = −d
  setCasement(1);
  const open = world(leaf);
  assert.ok(open.max.z > I.wall / 2 + .3, 'the free edge is outside the wall');
  assert.ok(Math.abs(open.min.x - lowA) < 1e-3 || Math.abs(open.min.x - lowA) < .02, 'the hinge edge has not moved');
  setCasement(0); assert.ok(world(leaf).max.z < I.wall / 2 + .1);
  dispose();
});
test('the door leaf swings into the hall and, open, stands on the blueprint\'s leaf', () => {
  const {scene, setDoor, dispose} = build(), leaf = meshOf(scene.getObjectByName('door-leaf')), L = I.doorLeaf;
  assert.ok(leaf && leaf.material.side === THREE.DoubleSide);
  const shut = world(leaf);
  assert.ok(Math.abs(shut.min.x - L.a) < .01 && Math.abs(shut.max.x - (L.a + 1)) < .01 && Math.abs(shut.min.z) < .06 && Math.abs(shut.max.z) < .06 && Math.abs(shut.max.y - 2.1) < 1e-3, 'shut');
  setDoor(1);
  const open = world(leaf);
  assert.ok(open.min.x > L.a - .1 && open.max.x < L.a + .15, 'at a = 8.5');   // 1.45 rad is not quite square: the free edge is cos 1.45 = .12 off, plus the leaf's thickness
  assert.ok(-open.max.z > L.d[0] - .1 && -open.min.z < L.d[1] + .1 && -open.min.z > .85, 'd 0–1, into the hall');
  assert.ok(open.min.y > -.01 && open.max.y < 2.11);
  setDoor(0); assert.ok(world(leaf).max.x > L.a + .9);
  dispose();
});
test('frames and bars lie inside the room side of each pane and stay within its hole', () => {
  const {scene, dispose} = build(), p = meshOf(scene.getObjectByName('frames')).geometry.getAttribute('position');
  assert.ok(p.count > 0 && [...p.array].every(Number.isFinite));
  for (const o of openings.filter(o => o.id !== 'door')) {
    let near = 0;
    for (let i = 0; i < p.count; i++) {
      const v = [p.getX(i), -p.getZ(i), p.getY(i)].map((x, k) => x - o.centre[k]);   // interior frame, from the centre
      const dot = (u: readonly number[], w: readonly number[]) => u[0] * w[0] + u[1] * w[1] + u[2] * w[2], x = dot(v, o.across), y = dot(v, o.up), depth = dot(v, o.outward);
      if (Math.abs(x) > o.half[0] + .08 || Math.abs(y) > o.half[1] + .08 || Math.abs(depth) > .5) continue;
      near++;
      assert.ok(depth <= 1e-6, `${o.id} on the room side`);
      assert.ok(Math.abs(x) <= o.half[0] + .07 + 1e-6 && Math.abs(y) <= o.half[1] + .07 + 1e-6, `${o.id} within the hole`);
    }
    assert.ok(near >= 16, `${o.id} has a frame`);
  }
  dispose();
});
test('nothing solid stands in an opening, the doorway or the stair foot', () => {
  const {scene, dispose} = build(), walls = meshOf(scene.getObjectByName('walls'));
  const ray = new THREE.Raycaster(), hits = (from: readonly number[], to: readonly number[]) => { const a = new THREE.Vector3(from[0], from[2], -from[1]), b = new THREE.Vector3(to[0], to[2], -to[1]);
    ray.set(a, b.clone().sub(a).normalize()); ray.far = a.distanceTo(b); return ray.intersectObject(walls).length; };
  walls.material.side = THREE.DoubleSide;
  for (const o of I.openings) {
    const mid = (o.span[0] + o.span[1]) / 2, z = o.floor * 3 + 1.6;
    assert.equal(hits(o.line === 'a' ? [o.at - .5, mid, z] : [mid, o.at - .5, z], o.line === 'a' ? [o.at + .5, mid, z] : [mid, o.at + .5, z]), 0, o.id);
  }
  assert.equal(hits([9, .5, 1.6], [9, -.5, 1.6]), 0, 'front doorway');
  assert.ok(hits([3.5, 3.5, 1.6], [-1, 3.5, 1.6]) > 0, 'the gable wall is solid');
  dispose();
});

// ── the painted-in light ──
const LIT = ['floors', 'ceilings', 'walls', 'stair', 'frames', 'door-frames', 'trim', 'casement', 'door-leaf'];
// A vertex in the interior frame, and its surface's normal there, from three's axes (x = a, y = up, z = −d).
const vertex = (g: THREE.BufferGeometry, i: number) => { const p = g.getAttribute('position'), n = g.getAttribute('normal'); return [[p.getX(i), -p.getZ(i), p.getY(i)], [n.getX(i), -n.getZ(i), n.getY(i)]]; };
const weightsOf = (g: THREE.BufferGeometry, i: number) => { const l = g.getAttribute('light'), q = g.getAttribute('spill'); return {day: l.getX(i), lamp: l.getY(i), fire: l.getZ(i), room: l.getW(i), spill: q.getX(i), spillRoom: q.getY(i)}; };
const night = () => interiorDials({interior: I, calendar: {light: 0, elevation: -1, hour: 0}, weather: {cloud: 0}, sky: {zenith: [.1, .1, .2], horizon: [.1, .1, .2]},
  cottage: null, pose: {main: .8, second: .4}, now: 0, seconds: 0, motion: false});

test('every surface vertex carries its light weights, and they are the field\'s', () => {
  const {scene, field, lit, dispose} = build();
  assert.equal(lit, true);
  for (const name of LIT) {
    const g = meshOf(scene.getObjectByName(name)).geometry, l = g.getAttribute('light');
    assert.ok(l && l.itemSize === 4 && l.count === g.getAttribute('position').count, name);
    const q = g.getAttribute('spill'); assert.ok(q && q.itemSize === 2 && q.count === l.count, `${name} spill`);
    for (let i = 0; i < l.count; i++) {
      const w = weightsOf(g, i);
      assert.ok([w.day, w.lamp, w.fire, w.room].every(Number.isFinite), `${name} ${i}`);
      assert.ok([w.day, w.lamp, w.fire].every(v => v >= 0 && v <= 1), `${name} ${i} ${JSON.stringify(w)}`);
      assert.ok(Number.isInteger(w.room) && w.room >= -1 && w.room < I.rooms.length, `${name} ${i}`);
    }
  }
  // Every floor, wall and ceiling vertex belongs to a room: none falls between them.
  for (const name of ['floors', 'walls', 'ceilings']) {
    const g = meshOf(scene.getObjectByName(name)).geometry;
    for (let i = 0; i < g.getAttribute('light').count; i++) assert.notEqual(weightsOf(g, i).room, -1, `${name} ${vertex(g, i)[0]}`);
  }
  // Ten floor vertices well inside their rooms take exactly the field's weights there.
  const g = meshOf(scene.getObjectByName('floors')).geometry, inner = [];
  for (let i = 0; i < g.getAttribute('position').count; i++) {
    const [p] = vertex(g, i), floor = p[2] > 1 ? 1 : 0;
    if (I.rooms.some(r => r.floor === floor && p[0] > r.a[0] + .3 && p[0] < r.a[1] - .3 && p[1] > r.d[0] + .3 && p[1] < r.d[1] - .3)) inner.push(i);
  }
  assert.ok(inner.length > 100);
  for (let k = 0; k < 10; k++) {
    const i = inner[Math.floor(k * inner.length / 10)], [p, n] = vertex(g, i), want = field.weigh(p[2] > 1 ? 1 : 0, p, n), got = weightsOf(g, i);
    for (const key of ['day', 'lamp', 'fire', 'room', 'spill', 'spillRoom'] as const) assert.ok(Math.abs(got[key] - want[key]) < 1e-6, `${p} ${key}: ${got[key]} against ${want[key]}`);
  }
  // The field handed back is the blueprint's.
  const own = createLightField(I, openings);
  assert.deepEqual(field.weigh(0, [3, 3, 0], [0, 0, 1]), own.weigh(0, [3, 3, 0], [0, 0, 1]));
  dispose();
});
test('no reveal inside a doorway between rooms falls between them', () => {
  const {scene, dispose} = build(), g = meshOf(scene.getObjectByName('walls')).geometry;
  let seen = 0;
  for (let i = 0; i < g.getAttribute('position').count; i++) {
    const [p] = vertex(g, i);
    for (const o of I.openings) {
      const base = o.floor * I.floorRise, across = o.line === 'a' ? p[0] : p[1], along = o.line === 'a' ? p[1] : p[0];
      if (Math.abs(across - o.at) > I.wall / 2 + 1e-6 || along < o.span[0] - 1e-6 || along > o.span[1] + 1e-6 || p[2] < base - 1e-6 || p[2] > base + I.doorHead + 1e-6) continue;
      seen++;
      const w = weightsOf(g, i);
      assert.ok(w.room !== -1 && w.lamp > 0, `${o.id} at ${p}: ${JSON.stringify(w)}`);
    }
  }
  assert.ok(seen >= I.openings.length * 8, `${seen}`);
  dispose();
});
test('the interior holds no light source', () => {
  const {scene, dispose} = build();
  let lights = 0; scene.traverse(o => { if (o instanceof THREE.Light) lights++; });
  assert.equal(lights, 0);
  dispose();
});
test('setLight moves the shared uniforms and nothing else', () => {
  const {scene, setLight, dispose} = build(), before = new Map();
  scene.traverse(o => { if (o instanceof THREE.Mesh) before.set(o.name, {material: meshOf(o).material, rotation: o.rotation.y, colour: meshOf(o).material.color?.getHex()}); });
  const lit = meshOf(scene.getObjectByName('walls')).material, s = {uniforms: {} as {day: {value: THREE.Vector3}; fill: {value: THREE.Vector3}; fire: {value: number}; lamps: {value: number[]}}, vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader};
  assert.ok(isLitMaterial(lit));
  lit.onBeforeCompile(s);
  const dials = night();
  setLight(dials);
  assert.deepEqual([s.uniforms.day.value.x, s.uniforms.day.value.y, s.uniforms.day.value.z], dials.day);
  assert.deepEqual([s.uniforms.fill.value.x, s.uniforms.fill.value.y, s.uniforms.fill.value.z], dials.fill);
  [...s.uniforms.lamps.value].forEach((v, i) => assert.ok(Math.abs(v - dials.lamps[i]) < 1e-6, `lamp ${i}`));
  assert.equal(s.uniforms.fire.value, dials.fire);
  assert.ok(dials.lamps[I.rooms.findIndex(r => r.id === 'living')] > 0, 'the living room\'s lamp is lit in this frame');
  // every lit surface shares those uniforms
  for (const name of LIT) { const t = {uniforms: {} as {day: {value: THREE.Vector3}; fill: {value: THREE.Vector3}; fire: {value: number}; lamps: {value: number[]}}, vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader};
    const {material} = meshOf(scene.getObjectByName(name));
    assert.ok(isLitMaterial(material));
    material.onBeforeCompile(t); assert.equal(t.uniforms.lamps, s.uniforms.lamps, name); }
  // (the lamps' shades' own colour follows the frame's light and the living room's lamp: furniture's setLight sets it, and nothing else of theirs)
  scene.traverse(o => { if (o instanceof THREE.Mesh) assert.deepEqual({material: meshOf(o).material, rotation: o.rotation.y, colour: o.name === 'shades' ? undefined : meshOf(o).material.color?.getHex()},
    {...before.get(o.name), colour: o.name === 'shades' ? undefined : before.get(o.name).colour}, o.name); });
  dispose();
});
test('if the lit materials cannot be made the rooms stay evenly lit, with one warning', t => {
  // three as it is, but a basic material asked for vertex colours (the lit surfaces' kind) cannot be made
  // (the lit surfaces' materials: vertex-coloured basic materials over a painted map; the fire's own vertex-coloured flames and embers have none)
  class Failing extends THREE.MeshBasicMaterial { constructor(o: THREE.MeshBasicMaterialParameters) { if (o?.vertexColors && o?.map) throw new Error('no lit material'); super(o); } }
  const warn = t.mock.method(console, 'warn', () => {});
  const out = buildInterior({...THREE, MeshBasicMaterial: Failing}, {interior: I, art: stubArt(), openings});
  assert.equal(out.lit, false);
  assert.equal(warn.mock.callCount(), 1);
  assert.equal(warn.mock.calls[0].arguments[0], 'The cabin\'s light could not be set up; its rooms stay evenly lit.');
  let hemispheres = 0, lights = 0; out.scene.traverse(o => { if (o instanceof THREE.Light) lights++; if (o instanceof THREE.HemisphereLight) hemispheres++; });
  assert.equal(hemispheres, 1); assert.equal(lights, 1);
  for (const name of [...LIT, ...openings.map(o => `pane-${o.id}`)]) assert.ok(out.scene.getObjectByName(name), name);
  for (const name of LIT) assert.ok(meshOf(out.scene.getObjectByName(name)).material.isMeshLambertMaterial, name);
  const leaf = meshOf(out.scene.getObjectByName('casement'));
  assert.deepEqual([leaf.renderOrder, leaf.material.stencilWrite, leaf.material.stencilRef], [2, true, 0]);
  assert.equal(out.setLight(night()), undefined);
  out.dispose();
});
test("the stair's plastered side has its vertex rows level from tread to tread, and is weighed by the nearer storey", () => {
  const {scene, field, dispose} = build(), g = meshOf(scene.getObjectByName('walls')).geometry, lift = I.floorRise / 15, [d0, d1] = I.stair.d;
  let n = 0;
  for (let i = 0; i < g.getAttribute('position').count; i++) {
    const [p, nrm] = vertex(g, i);
    if (Math.abs(p[0] - I.stair.a[0]) > 1e-6 || nrm[0] > -.9 || p[1] < d0 - 1e-6 || p[1] > d1 + 1e-6 || p[2] > I.groundCeiling + 1e-6) continue;
    if (p[1] > d1 - 1e-6 && p[2] > I.floorRise - 1e-6) continue;
    n++;
    const k = p[2] / lift;
    assert.ok(Math.abs(k - Math.round(k)) < 1e-6, `a row at ${p[2].toFixed(4)}, not on a tread's height`);
    const want = field.weigh(p[2] >= I.floorRise / 2 ? 1 : 0, [p[0] - I.wall / 2 - .03, p[1], p[2]], nrm), got = weightsOf(g, i);
    assert.equal(got.room, want.room, `${p}`);
  }
  assert.ok(n > 60, `${n}`);
  dispose();
});

test('a halo toward the edge of the screen is taken at its full outline against a live pane', () => {
  // The kitchen's lamp alone, 2 m off and 40° to the right of a 16:9 camera: its outline on screen reaches further right than its
  // radius (0.18 m) taken at its centre's depth. A pane beginning between the two is under the halo; one well clear of it is not.
  const {setLamps, overlayNeed, dispose} = build(), at = required(I.fittings.find(f => f.room === 'kitchen'), 'fittings entry').at, turn = 40 * Math.PI / 180, far = 2, R = .18;
  setLamps(I.rooms.map(r => r.id === 'kitchen' ? 1 : 0));
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, .05, 100); camera.position.set(at[0], at[2], -at[1] + far); camera.rotation.y = turn;
  const k = 1 / Math.tan(30 * Math.PI / 180) / (16 / 9), u = (angle: number) => (Math.tan(angle) * k + 1) / 2;
  const outline = u(turn + Math.asin(R / far)), atCentre = u(turn) + R / (far * Math.cos(turn)) * k / 2;
  assert.ok(atCentre < outline && outline < 1, `${atCentre} ${outline}`);
  const need = (from: number) => overlayNeed(camera, [{rect: [from, 0, 1.5, 1]}]);
  assert.equal(need(u(turn)), 2, 'over the lamp itself');
  assert.equal(need((atCentre + outline) / 2), 2, 'under the outline, past the radius at the centre\'s depth');
  assert.equal(need(1.2), 1, 'in sight but over no pane');
  assert.equal(overlayNeed(camera, []), 1);
  dispose();
});
