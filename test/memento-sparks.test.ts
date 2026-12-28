// What marks an object: a light on the ground round it and motes that rise from it. Their motion is worked out from the shader itself.
import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {bakeMemento, liftMemento} from '../public/space/mementos/models.ts';
import {LOOP, SPARKS, createSparks} from '../public/space/mementos/sparks.ts';
import {MEMENTOS_KEY, MementoVisit} from '../public/space/mementos/visit.ts';
import {openMementos} from '../public/space/mementos/host.ts';
import {yardShelf} from '../public/space/mementos/yard.ts';
import {buildInterior} from '../public/space/interior/index.ts';
import {buildScene} from '../public/space/scene/index.ts';
import {SpaceView} from '../public/space/space-view.ts';
import {sunshine} from '../public/space/view-settings.ts';
import {required} from '../shared/guards.ts';
import {LAKESIDE_DRESSING as D} from '../shared/lakeside-dressing.ts';
import {LAKESIDE_INTERIOR} from '../shared/lakeside-interior.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import {LAKESIDE_SPACE as S} from '../shared/lakeside-space.ts';
import {MEMENTO_IDS, type MementoId, type Spot} from '../shared/mementos.ts';
import {canRest, lightReach} from '../shared/resting.ts';
import {viewOpenings} from '../shared/window-views.ts';
import {store} from './jigsaw-page.ts';
import {edgesIn} from './spark-edge.ts';
import {stubArt} from './stub-art.ts';

const UP = [0, 0, 1], HERE: Spot = {place: 'yard', position: [20, 15], yaw: 1};
const near = (a: number, b: number, by = 1e-5) => Math.abs(a - b) < by;
const sparks = createSparks(THREE), {material} = sparks; assert.ok(material instanceof THREE.ShaderMaterial);
const {uniforms, vertexShader} = material;
const at = (seconds: number): number => { sparks.time(seconds); return uniforms.loop.value; };

// The shader's own lines for a mote, which are numbers and nothing else, run as they are.
const MOVES = required(/if \( shape\.z > 1\.5 \) \{([\s\S]*?)\n {4}at \+=/.exec(vertexShader)?.[1], 'the motion').replaceAll('float ', 'const ');
const smoothstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
interface Course {x: number; y: number; z: number; w: number}
interface Move {p: number; up: number; seen: number; east: number; south: number; wide: number}
const move: (course: Course, loop: number) => Move = Function('fract', 'sin', 'smoothstep', 'TAU', `return (course, loop) => {${MOVES}\nreturn {p, up, seen, east, south, wide}; };`)((x: number) => x - Math.floor(x), Math.sin, smoothstep, 2 * Math.PI);
function motesOf(g: THREE.BufferGeometry) {
  const position = g.getAttribute('position'), shape = g.getAttribute('shape'), course = g.getAttribute('course'), drift = g.getAttribute('drift');
  const first = Array.from({length: shape.count}, (_, i) => i).filter(i => shape.getZ(i) === 2).filter((_, k) => k % 4 === 0);
  return first.map(i => {
    const own = {x: course.getX(i), y: course.getY(i), z: course.getZ(i), w: course.getW(i)}, foot = new THREE.Vector3().fromBufferAttribute(position, i);
    return (loop: number) => { const m = move(own, loop); return {...m, at: foot.clone().add(new THREE.Vector3(drift.getX(i) * m.up + m.east, own.y * m.up, drift.getY(i) * m.up + m.south))}; };
  });
}
const motes = motesOf(bakeMemento(THREE, 'stone', HERE, 0, UP).glow), middle = new THREE.Vector3(20, 0, -15);

test('a mote’s path is continuous all round its loop, and it is nowhere to be seen where it starts again', () => {
  assert.ok(motes.length >= 6 && motes.length <= 9);
  const STEP = .02; let shown = 0;
  for (const mote of motes) for (let t = 0; t < LOOP + 6; t += STEP) {
    const [a, b] = [mote(at(t)), mote(at(t + STEP))], jumps = b.p < a.p;
    assert.ok(Math.abs(b.seen - a.seen) < .05, `it pops at ${t}`);
    if (jumps) { assert.ok(a.seen < .01 && b.seen < .01, `seen as it starts again at ${t}`); continue; }
    assert.ok(b.at.distanceTo(a.at) < .006 && Math.abs(b.wide - a.wide) < .001, `it jumps at ${t}`);
    if (a.seen > .5) shown++;
  }
  assert.ok(shown > 0);
  // The same again after the loop, and no less smoothly late in a long visit.
  assert.ok(near(at(3), at(3 + LOOP))); assert.ok(near(at(LOOP - 1e-6), 1, 1e-6)); assert.equal(at(LOOP), 0); assert.ok(near(at(3), at(3 + LOOP * 1e6), 1e-6)); assert.ok(near(at(-1), at(LOOP - 1)));
  const kept = at(7); sparks.time(NaN); assert.equal(uniforms.loop.value, kept);
});

test('each rises in four to seven seconds, from round the object to 35 to 50 cm, and stays by it', () => {
  for (const mote of motes) {
    const starts: number[] = []; let top = 0;
    for (let t = 0; t < LOOP; t += .02) {
      const m = mote(at(t)), out = Math.hypot(m.at.x - middle.x, m.at.z - middle.z);
      if (mote(at(t + .02)).p < m.p) starts.push(t);
      top = Math.max(top, m.at.y); assert.ok(m.at.y >= SPARKS.low - 1e-6 && out < SPARKS.radius, `${out} out at ${t}`);
      // The bright middle of one, which is about half of what is drawn.
      assert.ok(m.wide * .54 > .009 && m.wide * .54 < .03, `${m.wide}`);
    }
    for (const [i, t] of starts.slice(1).entries()) assert.ok(t - starts[i] > 4 && t - starts[i] < 7, `${t - starts[i]} s`);
    assert.ok(top > .35 && top < .5, `${top} m`);
  }
  const paths = new Set(motes.map(mote => mote(at(0)).p.toFixed(2))); assert.equal(paths.size, motes.length, 'none in step with another');
});

test('whenever they are stopped they are spread over their height, and enough can be seen', () => {
  for (let t = 0; t < LOOP; t += .37) {
    const held = motes.map(mote => mote(at(t))).filter(m => m.seen > .5).map(m => m.p).sort((a, b) => a - b);
    assert.ok(held.length >= 4, `${held.length} at ${t}`); assert.ok(held[held.length - 1] - held[0] > .4);
    assert.ok(held.slice(1).every((p, i) => p - held[i] < .3 && p - held[i] > .02), `bunched at ${t}: ${held}`);
  }
});

test('all twelve have the same look, wherever they lie and whatever has been done with them', () => {
  const look = (id: MementoId) => {
    const {glow} = bakeMemento(THREE, id, HERE, 0, UP), of = (name: string, from = 4) => [...glow.getAttribute(name).array].slice(from * glow.getAttribute(name).itemSize);
    return JSON.stringify([of('position'), of('shape'), of('course'), of('drift'), [...required(glow.index, 'index').array]]);   // after the four corners of its shadow
  };
  assert.equal(new Set(MEMENTO_IDS.map(look)).size, 1);
  // Elsewhere they only keep other time.
  const there = motesOf(bakeMemento(THREE, 'bell', {...HERE, position: [21, 15]}, 0, UP).glow); assert.notEqual(there[0](0).p, motes[0](0).p); assert.ok(near(there[0](0).wide / (1 - .4 * there[0](0).p), motes[0](0).wide / (1 - .4 * motes[0](0).p)));
});

const lights = (g: THREE.BufferGeometry) => { const p = g.getAttribute('position'), shape = g.getAttribute('shape'); return Array.from({length: p.count}, (_, i) => i).filter(i => shape.getZ(i) === 1).map(i => new THREE.Vector3().fromBufferAttribute(p, i)); };
test('its light is 25 cm all round where there is room, and lies along the slope', () => {
  const [centre, ...all] = lights(bakeMemento(THREE, 'stone', HERE, 0, UP).glow), rim = all.filter((_, i) => i % 2); assert.equal(rim.length, SPARKS.ways); assert.ok(rim.every(p => near(p.distanceTo(centre), .25) && near(p.y, centre.y)));
  const normal = [.18, -.12, Math.sqrt(1 - .18 ** 2 - .12 ** 2)], up = new THREE.Vector3(normal[0], normal[2], -normal[1]), [foot, ...edge] = lights(bakeMemento(THREE, 'stone', HERE, 2, normal).glow);
  assert.ok(edge.every(p => near(p.clone().sub(foot).dot(up), 0))); assert.ok(near(foot.y, 2, .004) && foot.y > 2);
});

test('its light stays on the bed and the table it lies on, and off walls, stones and the water', () => {
  const reach = (spot: Spot & {on?: string}) => lightReach(spot, SPARKS.radius, SPARKS.ways), ends = (spot: Spot, far: number[]) => far.map((r, i) => { const a = i / far.length * 2 * Math.PI; return [spot.position[0] + r * Math.sin(a), spot.position[1] + r * Math.cos(a)]; });
  const {home: seeds} = required(MEMENTOS.find(m => m.id === 'seeds'), 'seeds'), bed = required(S.beds.find(b => b.id === seeds.on), 'bed'), s = Math.sin(bed.yaw), c = Math.cos(bed.yaw), far = reach(seeds);
  for (const [x, y] of ends(seeds, far)) { const dx = x - bed.center[0], dy = y - bed.center[1]; assert.ok(Math.abs(dx * s + dy * c) <= bed.size[0] / 2 - D.garden.board && Math.abs(dx * c - dy * s) <= bed.size[1] / 2 - D.garden.board); }
  assert.deepEqual(reach(HERE), Array(SPARKS.ways).fill(.25));
  // Beside the garden wall, whose near face is 25 cm from its line.
  let least = 1; for (let x = -15; x < 40; x += .5) for (let y = -14; y < 24; y += .5) { const spot: Spot = {place: 'yard', position: [x, y], yaw: 0}; if (!canRest(spot)) continue; const all = reach(spot); least = Math.min(least, ...all); assert.ok(all.every((r, i) => r >= 0 && r <= .25 && Math.abs(r - all[(i + 1) % all.length]) < .12), `ragged at ${x}, ${y}`); }
  assert.ok(least < .2, 'some lie near something');
});

test('taken up, the light goes first and the motes go with the object; nothing is left at the end', () => {
  const baked = bakeMemento(THREE, 'stone', HERE, 0, UP), {glow} = baked, shape = glow.getAttribute('shape'), before = glow.getAttribute('position').array.slice(), left = (kind: number) => Math.max(...Array.from({length: shape.count}, (_, i) => i).filter(i => shape.getZ(i) === kind).map(i => shape.getW(i)));
  assert.deepEqual([left(0), left(1), left(2)], [1, 1, 1]);
  liftMemento(baked, .1, .2); assert.ok(left(0) < .6 && left(1) < .6 && left(2) > .9);
  const p = glow.getAttribute('position'); for (let i = 0; i < p.count; i++) assert.ok(near(p.getY(i) - before[i * 3 + 1], shape.getZ(i) === 2 ? .1 : 0));
  liftMemento(baked, .1, .5); assert.deepEqual([left(0), left(1)], [0, 0]); assert.ok(left(2) > .5);
  liftMemento(baked, .1, 1); assert.equal(left(2), 0);
});

test('they are gone before the object is no longer drawn, and all they reach is known', () => {
  assert.ok(SPARKS.fades[0] < SPARKS.fades[1] && SPARKS.fades[1] < 40);
  assert.ok(vertexShader.includes(`smoothstep( ${SPARKS.fades[0]}.0, ${SPARKS.fades[1]}.0, far )`));
  const {boundingSphere} = bakeMemento(THREE, 'stone', HERE, 0, UP).glow; assert.ok(boundingSphere);
  for (const mote of motes) for (let t = 0; t < LOOP; t += .1) { const m = mote(at(t)); assert.ok(m.at.distanceTo(boundingSphere.center) + 1.5 * 2.2 * m.wide < boundingSphere.radius); }
});

test('it is one material for all, half covering what is behind it, clipped at a window, and never in a ray’s way', () => {
  assert.deepEqual([material.transparent, material.premultipliedAlpha, material.depthWrite, material.depthTest, material.clipping, material.fog], [true, true, false, true, true, false]);
  assert.ok(material.customProgramCacheKey().includes('memento-'));
  assert.ok(material.fragmentShader.indexOf('#include <colorspace_fragment>') < material.fragmentShader.lastIndexOf('* strength'), 'light is added as each target keeps its colours');
});

test('only the sun puts the deeper edge round them: at night, under cloud and before it is told, they are light alone', () => {
  const fresh = createSparks(THREE), {material: own} = fresh; assert.ok(own instanceof THREE.ShaderMaterial); const {sun} = own.uniforms; assert.equal(sun.value, 0);
  fresh.time(3, .7); assert.equal(sun.value, .7); fresh.time(4); assert.equal(sun.value, 0); fresh.time(3, 9); assert.equal(sun.value, 1); fresh.time(3, NaN); assert.equal(sun.value, 0); fresh.dispose();
  const clear = {cloud: .1}; assert.equal(sunshine({light: 1}, clear), 1); assert.deepEqual([sunshine({light: 0}, clear), sunshine({light: .5}, clear), sunshine({light: 1}, {cloud: .95})], [0, 0, 0]);
  let last = 0; for (let light = .5; light <= 1; light += .05) { const now = sunshine({light}, clear); assert.ok(now >= last && now - last < .11); last = now; }
  // Whatever it is, it lies under the light: with no sun, or in a place that gives it none, nothing of it is left.
  assert.match(own.vertexShader, /vEdge = sun \* drift\.z \* /); assert.match(own.fragmentShader, /under \*= vEdge \* \( 1\. - cover \);/);
});

// ── in the yard ──
const {parts} = buildScene(THREE, {space: S, dressing: D, art: stubArt()}), {terrain, cover} = parts;
const stone = required(MEMENTOS.find(m => m.id === 'stone'), 'stone');
const meshes = (scene: THREE.Object3D) => { const found: THREE.Mesh[] = []; scene.traverse(o => { if (o instanceof THREE.Mesh) found.push(o); }); return found; };
const warming = (scene: THREE.Object3D) => { const group = scene.getObjectByName('warming'); return group ? meshes(group) : []; };
function standing(storage = store()) {
  const [x, y] = stone.arrive.position, state = {place: 'yard', position: [x, y], yaw: Math.atan2(stone.home.position[0] - x, stone.home.position[1] - y), pitch: 0};
  const view = Object.assign(Object.create(SpaceView.prototype), {space: S, dressing: D, state, shown: true, scene: new THREE.Scene(), yard: {parts}, storage, travel: null, route: null, inside: null, interior: null, renderer: null});
  Object.defineProperty(view, 'motion', {value: true}); view.mementos = openMementos(THREE, view);
  return {view, look: (frames = 1) => { for (let i = 0; i < frames; i++) view.tellMementos((visit: MementoVisit) => visit.look(view.state)); }};
}
const quiet = (t: TestContext) => { const warnings: unknown[] = []; t.mock.method(console, 'warn', (text: unknown) => { warnings.push(text); }); return warnings; };

test('the yard’s programs are made ready in a frame of their own, by the visitor’s own picture', () => {
  const {view, look} = standing(), {scene} = view; look(); const cold = warming(scene); assert.equal(cold.length, 2); assert.equal(meshes(scene).length, 2, 'no object in that frame');
  look(3); const used = new Set(meshes(scene).filter(m => m.name.startsWith('memento')).map(m => m.material)); assert.deepEqual(new Set(cold.map(m => m.material)), used);
  const drawn = (target: unknown, clippingPlanes: unknown[] = []) => { for (const m of warming(scene)) Reflect.apply(m.onAfterRender, m, [{getRenderTarget: () => target, clippingPlanes}]); };
  drawn({}); assert.equal(warming(scene).length, 2, 'a picture of another make'); drawn(null, [new THREE.Plane()]); assert.equal(warming(scene).length, 2, 'one through a window');
  drawn({isXRRenderTarget: true}); assert.equal(warming(scene).length, 0, 'the painterly pass’s'); look(3); assert.equal(warming(scene).length, 0, 'once');
  view.mementos.dispose(); const early = standing(); early.look(); early.view.mementos.dispose(); assert.deepEqual(meshes(early.view.scene), []);
});

test('nothing is put in the yard to make its programs ready until the visitor is out there', () => {
  // Whoever begins indoors sees the yard through the windows only, and what was put there would be drawn in each until they went out.
  const {view, look} = standing(), {scene} = view, out = view.state; view.state = {place: 'cabin', floor: 0, position: [9, 5], yaw: 0, pitch: 0}; look(4);
  assert.equal(warming(scene).length, 0); assert.equal(meshes(scene).filter(m => m.name === 'memento').length, MEMENTOS.filter(m => m.home.place === 'yard').length, 'what lies there can be seen from indoors');
  view.state = out; look(); assert.equal(warming(scene).length, 2); view.mementos.dispose();
});

test('in the yard none of the twelve has the daytime edge, by whatever light', () => {
  const spots: Spot[] = []; for (let x = 0; x < 9 && spots.length < 12; x += 1) for (let y = -2; y < 3 && spots.length < 12; y += 1) { const spot: Spot = {place: 'yard', position: [x, y], yaw: x + y}; if (canRest(spot)) spots.push(spot); }
  const storage = store(); storage.setItem(MEMENTOS_KEY, JSON.stringify({version: 1, found: MEMENTO_IDS, where: Object.fromEntries(MEMENTO_IDS.map((id, i) => [id, spots[i]]))}));
  const {view, look} = standing(storage); look(16); assert.deepEqual(edgesIn(view.scene), Array(12).fill(0)); view.mementos.dispose();
});

test('they wait for a cabin that is being built, and nothing lies in the yard, or is offered, before they are ready', () => {
  const storage = store(); storage.setItem(MEMENTOS_KEY, JSON.stringify({version: 1, found: ['brush'], where: {brush: 'bag'}}));
  const {view, look} = standing(storage), {scene} = view, objects = () => meshes(scene).filter(m => m.name === 'memento').length;
  view.interior = LAKESIDE_INTERIOR; const inside = view.inside = buildInterior(THREE, {interior: LAKESIDE_INTERIOR, art: stubArt(), openings: viewOpenings(LAKESIDE_INTERIOR, S, D)});
  assert.ok(inside.pending.length > 2); look(); assert.deepEqual([warming(scene).length, objects()], [0, 0], 'the frame that began the cabin');
  while (inside.pending.length) { inside.buildNext(); look(); assert.deepEqual([warming(scene).length, warming(inside.scene).length, objects()], [0, 0, 0], `${inside.pending.length} rooms to come`); }
  // Something set down before then is kept, and drawn when it can be.
  const visit: MementoVisit = view.mementos; assert.equal(visit.offer, null); assert.ok(visit.setDown('brush', view.state)); assert.deepEqual([objects(), visit.offer], [0, null]);
  look(); assert.deepEqual([warming(scene).length, warming(inside.scene).length, objects()], [0, 3, 0], 'the cabin’s own first'); look(); assert.deepEqual([warming(scene).length, objects(), visit.offer], [2, 0, null], 'then the yard’s, in another');
  look(); assert.equal(objects(), 1); look(3); assert.equal(objects(), 3); assert.ok(visit.offer); assert.equal(warming(scene).length, 2, 'once');
  view.mementos.dispose(); inside.dispose();
  // One with rooms still to come that builds none of them holds nothing up.
  const other = standing(); other.view.interior = LAKESIDE_INTERIOR; const idle = other.view.inside = buildInterior(THREE, {interior: LAKESIDE_INTERIOR, art: stubArt(), openings: viewOpenings(LAKESIDE_INTERIOR, S, D)});
  other.look(3); assert.ok(idle.pending.length > 2); assert.equal(warming(other.view.scene).length, 2); other.view.mementos.dispose(); idle.dispose();
});

test('a program that can’t be made takes all of them away, and nothing else', t => {
  const warnings = quiet(t), record = JSON.stringify({version: 1, found: ['stone'], where: {stone: HERE}});
  const solid = () => { const scene = new THREE.Scene(), shelf = yardShelf(THREE, {scene, terrain, cover}); shelf.warm(material); return meshes(scene).map(m => { assert.ok(m.material instanceof THREE.Material); return m.material.customProgramCacheKey(); }); };
  const keys = solid(); assert.equal(new Set(keys).size, 2);
  for (const key of keys) {
    const storage = store(); storage.setItem(MEMENTOS_KEY, record); const {view, look} = standing(storage); view.renderer = {info: {programs: [{cacheKey: `x,${key}`, diagnostics: {runnable: true}}, {cacheKey: 'another', diagnostics: {runnable: false}}]}};
    look(5); assert.ok(view.mementos, 'one of the yard’s own is the yard’s affair'); assert.ok(meshes(view.scene).length > 2);
    view.renderer.info.programs.push({cacheKey: `x,${key}`, name: 'broken', diagnostics: {runnable: false}}); look(); look();
    assert.equal(view.mementos, null); assert.deepEqual(meshes(view.scene), []); assert.equal(storage.getItem(MEMENTOS_KEY), record);
  }
  assert.equal(warnings.length, 2);
});

test('the view’s displayed time moves them, and they are freed with the visit', () => {
  const visit = new MementoVisit({three: THREE, storage: null, travel: {canGo: () => true, go: () => true, cancel() {}}}), {material: own} = visit.sparks; assert.ok(own instanceof THREE.ShaderMaterial);
  visit.time(LOOP * 3 + 11); assert.ok(near(own.uniforms.loop.value, 11 / LOOP)); const held = own.uniforms.loop.value; visit.time(LOOP * 3 + 11); assert.equal(own.uniforms.loop.value, held);
  let freed = 0; own.addEventListener('dispose', () => freed++); visit.dispose(); assert.equal(freed, 1);
});
