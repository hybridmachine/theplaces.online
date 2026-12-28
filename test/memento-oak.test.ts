// The objects that lie in the Old Oak: lit, hidden and given up to the flat light as its rooms are, and drawn once those are there.
import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {toThree} from '../public/space/geometry.ts';
import {METAL} from '../public/space/interior/light.ts';
import {openMementos} from '../public/space/mementos/host.ts';
import {bakeMemento} from '../public/space/mementos/models.ts';
import {leastSum} from '../public/space/mementos/night.ts';
import {oakShelf} from '../public/space/mementos/oak.ts';
import {createSparks} from '../public/space/mementos/sparks.ts';
import {MEMENTOS_KEY, type MementoVisit} from '../public/space/mementos/visit.ts';
import {buildOakRooms, pickOak} from '../public/space/oak-rooms.ts';
import {SpaceView} from '../public/space/space-view.ts';
import {required} from '../shared/guards.ts';
import {LAKESIDE_DRESSING} from '../shared/lakeside-dressing.ts';
import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import {LAKESIDE_SPACE as S} from '../shared/lakeside-space.ts';
import {MEMENTO_IDS, type MementoId, type Spot} from '../shared/mementos.ts';
import {niches, spiralPoint} from '../shared/oak-heartwood.ts';
import {canopyRooms, crownRooms, oakEye, oakRooms, upperRooms, validOakPose} from '../shared/oak-rooms.ts';
import {canRest, inReach, restHeight, restTilt} from '../shared/resting.ts';
import {store} from './jigsaw-page.ts';
import {litShader} from './light-shader.ts';
import {edgesIn} from './spark-edge.ts';
import {stubArt} from './stub-art.ts';

type Tree = ReturnType<typeof buildOakRooms>;
const sparks = createSparks(THREE).material, HOMES = ['bell', 'feather', 'boat', 'acorn', 'lantern'] as const;
const SUNLIT = ['02', '21', '23', '24', '28'];
const build = (options: Parameters<typeof buildOakRooms>[1] = {}) => buildOakRooms(THREE, {art: stubArt(), ...options});
const memento = (id: string) => required(MEMENTOS.find(m => m.id === id), id);
const on = (surface: string, x: number, y: number): Spot => ({place: 'treehouse', surface, position: [x, y], yaw: 0});
const enter = (tree: Tree, {surface = '', position}: Pick<Spot, 'surface' | 'position'>) => tree.update({surface, position: [...position]});
const quiet = (t: TestContext) => { const warnings: unknown[] = []; t.mock.method(console, 'warn', (text: unknown) => { warnings.push(text); }); return warnings; };
const named = (scene: THREE.Object3D, name: string) => { const found: THREE.Mesh[] = []; scene.traverse(o => { if (o instanceof THREE.Mesh && o.name === name) found.push(o); }); return found; };
const bodies = (tree: Tree) => named(tree.scene, 'memento'), glows = (tree: Tree) => named(tree.scene, 'memento-glow');
const finishOf = (m: THREE.Mesh) => { assert.ok(m.material instanceof THREE.Material); return m.material; };
const shown = (o: THREE.Object3D) => { for (let up: THREE.Object3D | null = o; up; up = up.parent) if (!up.visible) return false; return true; };
const put = (tree: Tree, id: MementoId, spot: Spot & {on?: string; height?: number}, shelf = oakShelf(THREE, {tree, sparks})) => {
  const seat = spot.on ? {height: restHeight(spot) + (spot.height ?? 0), normal: [0, 0, 1]} : required(shelf.seat, 'seat')(spot), baked = bakeMemento(THREE, id, spot, seat.height, seat.normal), remove = shelf.add(baked, spot, sparks);
  return {baked, remove, shelf};
};
const weights = (g: THREE.BufferGeometry) => [...g.getAttribute('light').array];
const lampOf = (g: THREE.BufferGeometry) => { const a = g.getAttribute('light'); let sum = 0; for (let i = 0; i < a.count; i++) sum += a.getY(i); return sum / a.count; };
const cold = (scene: THREE.Object3D) => { const found: THREE.Mesh[] = []; scene.getObjectByName('warming')?.traverse(o => { if (o instanceof THREE.Mesh) found.push(o); }); return found; };

/** A view with its tree built, or still to be, and nothing drawn. The visitor stands where the thing is reached from, turned to it. */
function standing({tree = null, storage = store(), at = 'bell', inside = null}: {tree?: Tree | null; storage?: ReturnType<typeof store>; at?: string; inside?: unknown} = {}) {
  const facing = (id: string) => { const {arrive, home} = memento(id), [x, y] = arrive.position; return {...arrive, position: [x, y], yaw: Math.atan2(home.position[0] - x, home.position[1] - y)}; };
  const view = Object.assign(Object.create(SpaceView.prototype), {space: S, dressing: LAKESIDE_DRESSING, interior: I, state: facing(at), shown: true, camera: new THREE.PerspectiveCamera(60, 1, .05, 60),
    scene: new THREE.Scene(), yard: null, storage, travel: null, inside, oakInside: tree, canvas: {}, renderer: null});
  Object.defineProperty(view, 'motion', {value: false});
  view.mementos = openMementos(THREE, view);
  const visit = (): MementoVisit => required(view.mementos, 'visit');
  /** As a frame goes: the rooms in sight are built, and then the things are told. */
  const look = (frames = 1) => { for (let i = 0; i < frames; i++) { if (view.oakInside && view.state.place === 'treehouse') enter(view.oakInside, view.state); view.tellMementos((v: MementoVisit) => v.look(view.state)); } };
  return {view, visit, look, facing, storage};
}

test('an attached object takes its room’s lamps, not the last room built', () => {
  const tree = build(), spot = on('02', -3, -4.4), before = put(tree, 'stone', spot).baked.body;
  enter(tree, on('28', -11, 1)); const after = put(tree, 'stone', spot).baked.body;
  assert.deepEqual(weights(after), weights(before));
  // Out on the Crown there is no lamp, and in the shaft only its own.
  const crown = put(tree, 'stone', on('28', -9, -1)).baked.body, root = put(tree, 'stone', memento('lantern').home).baked.body;
  assert.ok(lampOf(crown) < .3); assert.ok(lampOf(root) > .05);
  assert.ok(lampOf(put(tree, 'stone', memento('bell').home).baked.body) > lampOf(before) + .2, 'under the table lamp');
  // And the rooms go on being built in their own light.
  const alone = build(); enter(alone, on('28', -11, 1)); enter(alone, on('08', 18, -5)); enter(tree, on('08', 18, -5));
  const wood = ({scene}: Tree) => weights(required(scene.children.find((o): o is THREE.Mesh => o instanceof THREE.Mesh && o.userData.room === '08' && o.name === 'joinery'), 'joinery').geometry);
  assert.deepEqual(wood(tree), wood(alone));
  for (const t of [tree, alone]) t.dispose();
});

test('it shows only with its room, on every surface that room is seen from', () => {
  const tree = build(), spots = {root: memento('lantern').home, niche: on('green', -3.1, 1.75), hall: on('02', -3, -4.4), crown: memento('acorn').home};
  assert.ok(Object.values(spots).every(canRest));
  const lies = Object.fromEntries(Object.entries(spots).map(([name, spot]) => { const {baked} = put(tree, 'stone', spot); return [name, [...bodies(tree), ...glows(tree)].filter(m => m.geometry === baked.body || m.geometry === baked.glow)]; }));
  const seen = (surface: string, x: number, y: number) => { enter(tree, on(surface, x, y)); return Object.keys(lies).filter(name => { const [body, glow] = lies[name].map(shown); assert.equal(body, glow, name); return body; }).sort(); };
  assert.deepEqual(seen('31', 0, -3.2), ['hall', 'niche', 'root']); assert.deepEqual(seen('30:2', 0, 1.7), ['hall', 'niche', 'root']);
  assert.deepEqual(seen('30:0', 0, 1.7), ['hall', 'niche']); assert.deepEqual(seen('29', 0, -2), ['hall', 'niche']);
  assert.deepEqual(seen('02', 3, -4), ['hall', 'niche']); assert.deepEqual(seen('28', -9, -1), ['crown']); assert.deepEqual(seen('08', 18, -5), []);
  // The Entrance Hall and the Great Fork are drawn together.
  const step = put(tree, 'boat', on('01', 2.4, -10)).baked.body; enter(tree, on('02', 3, -4)); assert.ok(shown(required(bodies(tree).find(m => m.geometry === step), 'on the step')));
  tree.dispose();
});

test('what lies in an alcove shows from the turns beside it, and is there after a reload on the stair', () => {
  const beside = {green: ['30:0', 8], listening: ['30:0', 16], knothole: ['30:1', 24], keeper: ['30:2', 48]} as const;
  for (const {id, step} of niches) {
    const tree = build(), [x, y] = spiralPoint(step, 3.2), spot = on(id, x, y); assert.ok(canRest(spot), id);
    const storage = store(); storage.setItem(MEMENTOS_KEY, JSON.stringify({version: 1, found: ['stone', ...HOMES], where: {stone: spot, ...Object.fromEntries(HOMES.map(home => [home, 'bag']))}}));
    const {view, visit, look} = standing({tree, storage}), [turn, at] = beside[id], from = spiralPoint(at + .4);
    view.state = {place: 'treehouse', surface: turn, position: from, yaw: Math.atan2(x - from[0], y - from[1]), pitch: 0}; look(4);
    assert.equal(visit().offer?.id, 'stone', id); assert.match(visit().describe(), /lake stone/); assert.equal(bodies(tree).filter(shown).length, 1, `${id} from ${turn}`);
    view.state = {...view.state, surface: id, position: spiralPoint(step, 2.6)}; look(2); assert.equal(bodies(tree).filter(shown).length, 1); view.state = {...view.state, surface: turn, position: from}; look(2);
    assert.equal(bodies(tree).filter(shown).length, 1, `${id}, back on ${turn}`); assert.equal(glows(tree).filter(shown).length, 1); view.mementos.dispose(); tree.dispose();
  }
});

test('nothing within reach on the way down the Heartwood lies in a room that is hidden or still to come', () => {
  const tree = build({bare: true}), spots: Spot[] = [], poses: Spot[] = []; let near = 0;
  for (const surface of ['02', '29', 'green', 'listening', 'knothole', 'keeper', '31']) for (let x = -4.6; x < 4.7; x += .2) for (let y = -5.4; y < 4.7; y += .2) { const spot = on(surface, x, y); if (canRest(spot)) spots.push(spot); }
  for (const surface of ['02', '29', '30:0', '30:1', '30:2', 'green', 'listening', 'knothole', 'keeper', '31']) for (let x = -4.6; x < 4.7; x += .3) for (let y = -5.4; y < 4.7; y += .3) if (validOakPose({place: 'treehouse', surface, position: [x, y], yaw: 0, pitch: 0})) poses.push(on(surface, x, y));
  assert.deepEqual([...new Set(spots.map(s => s.surface))].length, 7);
  const lost = new Set<string>();
  for (const pose of poses) {
    const reached = new Set(spots.filter(spot => Math.hypot(spot.position[0] - pose.position[0], spot.position[1] - pose.position[1]) < 1.7
      && inReach({place: 'treehouse', surface: pose.surface, position: [...pose.position], pitch: 0, yaw: Math.atan2(spot.position[0] - pose.position[0], spot.position[1] - pose.position[1])}, [{id: 'stone', spot}])).map(spot => spot.surface ?? ''));
    enter(tree, pose); for (const surface of reached) { near++; if (!tree.visible(surface) || !tree.built.has(surface)) lost.add(`${surface} from ${pose.surface}`); }
  }
  assert.ok(near > 300, `${near}`); assert.deepEqual([...lost], []); tree.dispose();
});

test('the daytime edge is only where the oak draws patches of sun as yellow as the light, and is the place’s alone', () => {
  const tree = build(), at: Record<string, Spot> = {}, edge = (ids: readonly MementoId[], spot: Spot & {on?: string}) => ids.map(id => {
    const storage = store(); storage.setItem(MEMENTOS_KEY, JSON.stringify({version: 1, found: HOMES, where: {...Object.fromEntries(HOMES.map(other => [other, 'bag'])), [id]: spot.on ? 'home' : spot}}));
    const {view, look} = standing({tree, storage}), [x, y] = spot.position; view.state = {place: 'treehouse', surface: spot.surface, position: [x, y], yaw: 0, pitch: 0}; look(5);
    const [one, ...more] = edgesIn(tree.scene); assert.deepEqual(more, [], id); view.mementos.dispose(); return one;
  });
  for (const {id, bounds: [w, e, s, n]} of [...oakRooms, ...upperRooms, ...canopyRooms, ...crownRooms]) for (let x = w + .3; x < e && !at[id]; x += .3) for (let y = s + .3; y < n && !at[id]; y += .3) if (canRest(on(id, x, y))) at[id] = on(id, x, y);
  assert.ok(Object.keys(at).length > 20);
  const edged = Object.entries(at).filter(([, spot]) => { const [stone, bell, glasses] = edge(['stone', 'bell', 'glasses'], spot); assert.ok(stone === bell && bell === glasses && (stone === 0 || stone === 1)); return stone; }).map(([id]) => id).sort();
  assert.deepEqual(edged, SUNLIT);
  // The floors there are drawn by the shaders that lay the patches. The entrance and the hall are one, with no room of its own.
  const dappled = new Set(tree.scene.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh && o.name === 'oak-floor' && /great-fork|high-deck/.test(finishOf(o).customProgramCacheKey())).map(o => o.userData.room ?? '02'));
  for (const id of SUNLIT) assert.ok(dappled.has(id), id);
  assert.deepEqual([...new Set(edge(MEMENTO_IDS, at['28']))], [1]); assert.deepEqual([...new Set(edge(MEMENTO_IDS, at['08']))], [0]);
  assert.equal(edge(['bell'], {...memento('bell').home})[0], 1, 'on the table in the hall'); assert.equal(edge(['stone'], memento('lantern').home)[0], 0, 'at the foot of the shaft');
  tree.dispose();
});

test('the beam over the lantern in 16 is weighed before its lamp is lit, and what hangs from it after', () => {
  for (const bare of [false, true]) {
    const tree = build({bare}); enter(tree, on('16', -17, -5)); const wood = required(tree.scene.children.find((o): o is THREE.Mesh => o instanceof THREE.Mesh && o.userData.room === '16' && o.name === 'joinery'), 'joinery');
    const at = wood.geometry.getAttribute('position'), light = wood.geometry.getAttribute('light'), beam: number[] = []; let lamplit = 0;
    for (let i = 0; i < at.count; i++) { const x = at.getX(i), z = at.getY(i), y = -at.getZ(i); if (Math.abs(y + 5.5) < .0501 && z > 6.88 && Math.abs(Math.abs(x + 17) - 1) < .001) beam.push(light.getY(i)); if (light.getY(i) > .5) lamplit++; }
    assert.ok(beam.length >= 16, `${beam.length}`); assert.ok(beam.every(w => Math.abs(w - .27) < 1e-6), `${bare} ${beam}`); assert.ok(lamplit > 50); tree.dispose();
  }
});

test('it goes flat, and is freed, with the tree', () => {
  const tree = build(), freed: string[] = [], {baked, shelf} = put(tree, 'stone', on('02', -3, -4.4)); put(tree, 'bell', memento('bell').home, shelf);
  enter(tree, on('02', 3, -4));
  const lit = bodies(tree).map(finishOf); assert.equal(new Set(lit).size, 2); assert.ok(lit.every(m => m.customProgramCacheKey().includes('-least-')));
  const sheen = `-sheen-${METAL.sheen.toFixed(3)}-`; assert.deepEqual(lit.map(m => m.customProgramCacheKey().includes(sheen)), [false, true]);
  assert.ok(litShader(lit[0]).vertexShader.includes(leastSum.above.toFixed(4)));
  for (const m of lit) m.addEventListener('dispose', () => freed.push('lit')); sparks.addEventListener('dispose', () => freed.push('sparks'));
  tree.fallBack(); assert.equal(tree.lit, false); assert.deepEqual([freed.includes('lit'), freed.includes('sparks')], [true, false]);
  const flat = bodies(tree).map(finishOf); assert.ok(flat.every(m => m instanceof THREE.MeshBasicMaterial && m.vertexColors && !m.customProgramCacheKey().includes('interior-light')));
  assert.deepEqual(glows(tree).map(finishOf), [sparks, sparks]);
  const later = put(tree, 'boat', on('02', -4, -4.4), shelf); assert.ok(flat.includes(finishOf(required(bodies(tree).find(m => m.geometry === later.baked.body), 'later'))));
  let gone = 0; for (const g of [baked.body, baked.glow]) g.addEventListener('dispose', () => gone++);
  for (const m of new Set(flat)) m.addEventListener('dispose', () => freed.push('flat'));
  tree.dispose(); assert.equal(freed.filter(what => what === 'flat').length, 2); assert.ok(!freed.includes('sparks'));
  assert.doesNotThrow(() => { later.remove(); shelf.dispose?.(); }); assert.equal(gone, 0, 'what the visit made is the visit’s to free'); assert.throws(() => put(tree, 'stone', on('02', -3, -4.4)));
});

test('all that is drawn of the floor is where the rules have it, but for the rose on the Crown, which they lie on top of', () => {
  const tree = build(), ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), seat = required(oakShelf(THREE, {tree, sparks}).seat, 'seat'); let tried = 0, raised = 0;
  for (const {id, bounds: [w, e, s, n]} of [...oakRooms, ...upperRooms, ...canopyRooms, ...crownRooms, ...['29', '31', 'green', 'listening', 'knothole', 'keeper'].map(id => ({id, bounds: [-4.7, 4.7, -4.7, 4.7]}))]) {
    enter(tree, on(id, (w + e) / 2, (s + n) / 2)); if (n === 4.7) enter(tree, on('30:2', 0, 1.7));
    const floors = tree.scene.children.filter(o => o.visible && /-floor$/.test(o.name));
    for (let x = w + .05; x < e; x += .41) for (let y = s + .05; y < n; y += .41) {
      const spot = on(id, x, y); if (!canRest(spot)) continue;
      const {height, normal} = seat(spot); tried++; if (height > restHeight(spot)) raised++; assert.deepEqual(normal, restTilt(spot));
      // All round it, as far as its light goes.
      for (const [dx, dy] of [[0, 0], [.24, 0], [-.24, 0], [0, .24], [0, -.24]]) {
        const at = height - (normal[0] * dx + normal[1] * dy) / normal[2]; ray.set(new THREE.Vector3(...toThree([x + dx, y + dy, at + .3])), down);
        const hit = ray.intersectObjects(floors)[0]; if (!hit || at - hit.point.y > .1) continue;   // past an edge
        assert.ok(hit.point.y <= at + .002, `${id} ${x} ${y}: ${hit.point.y - at}`); if (!dx && !dy) assert.ok(at - hit.point.y < .021, `${id} ${x} ${y} hangs in the air`);
      }
    }
  }
  assert.ok(tried > 3000 && raised > 5 && raised < 80, `${tried} ${raised}`); tree.dispose();
});

test('each waits for its room, and none is added in a frame that builds one or makes their programs', () => {
  const tree = build(), {view, visit, look, facing} = standing({tree});
  look(); assert.deepEqual([bodies(tree).length, cold(tree.scene).length], [0, 0], 'the hall has just been built'); look(); assert.deepEqual([bodies(tree).length, cold(tree.scene).length], [0, 3]); assert.equal(visit().offer, null, 'nor offered');
  look(); assert.equal(bodies(tree).length, 1); assert.equal(visit().offer?.id, 'bell'); look(4); assert.equal(bodies(tree).length, 1, 'the rest have no room yet');
  let count = 1; for (const id of ['feather', 'boat', 'acorn', 'lantern']) {
    view.state = facing(id); look(); assert.deepEqual([bodies(tree).length, visit().offer], [count, null], `${id}: its room is built in this frame`); look(); assert.deepEqual([bodies(tree).length, visit().offer?.id], [++count, id]);
    assert.match(visit().describe(), new RegExp(memento(id).name));
  }
  // Made once for each tree.
  for (const m of cold(tree.scene)) Reflect.apply(m.onAfterRender, m, [{getRenderTarget: () => null, clippingPlanes: []}]); look(4); assert.equal(cold(tree.scene).length, 0);
  view.mementos.dispose(); assert.equal(bodies(tree).length + glows(tree).length, 0); tree.dispose();
});

test('only one place makes its programs in a frame, and never in one that builds in any other', () => {
  const tree = build(), warmed: string[] = [], pending = ['study', 'pantry'];
  const cabin = {scene: new THREE.Scene(), pending, skipped: [], furnished: true, attach: () => () => {}, finishes: () => ({metal: {}, material: () => new THREE.MeshBasicMaterial(), warm() { warmed.push('cabin'); }, dispose() {}})};
  const {view, look} = standing({tree, inside: cabin}); look(); assert.deepEqual([warmed, cold(tree.scene).length], [[], 0]);
  pending.pop(); look(); assert.deepEqual([warmed, cold(tree.scene).length], [[], 0], 'a room of the cottage was built');
  look(); assert.deepEqual([warmed, cold(tree.scene).length], [['cabin'], 0]); look(); assert.deepEqual([warmed, cold(tree.scene).length], [['cabin'], 3]);
  // From the yard the tree waits, and holds nothing else up.
  const other = build(), far = standing({tree: other, inside: {...cabin, pending: []}}); far.view.state = {place: 'yard', position: [0, 0], yaw: 0, pitch: 0}; warmed.length = 0;
  far.look(5); assert.deepEqual([warmed, cold(other.scene).length, bodies(other).length], [['cabin'], 0, 0]); far.view.state = far.facing('bell'); far.look(3); assert.equal(cold(other.scene).length, 3);
  for (const v of [view, far.view]) v.mementos.dispose(); tree.dispose(); other.dispose();
});

test('the frame builds the rooms in sight before the things are told of it', () => {
  const {view} = standing({tree: build()}), order: string[] = [], tree = view.oakInside; view.step = () => { order.push('step'); }; view.disposed = view.failed = false; view.celestialStudy = null; view.frozenCelestial = view.frozenMotion = 0;
  view.oakInside = {update() { order.push('rooms'); }}; view.mementos = {look() { order.push('things'); }, time() {}, dispose() {}};
  Object.assign(view, {renderer: {getContext: () => ({isContextLost: () => false})}, life: {}, yard: {}, skyConfig: {}, sky: {update() { throw new Error('far enough'); }}, seatFrame: () => null});
  Object.defineProperty(view, 'atLarge', {value: true}); try { view.render({world: {epoch: 0}}, 1000); } catch {}
  assert.deepEqual(order, ['step', 'rooms', 'things']); tree.dispose();
});

test('a tap or a look goes through them to the floor', () => {
  const tree = build(), {home} = memento('acorn'); enter(tree, home); const {baked} = put(tree, 'acorn', home); tree.scene.updateMatrixWorld(true);
  const middle = baked.box.getCenter(new THREE.Vector3()), eye = new THREE.Vector3(...toThree(oakEye({surface: '28', position: [...memento('acorn').arrive.position]})));
  const ray = new THREE.Raycaster(eye, middle.clone().sub(eye).normalize()), hit = ray.intersectObject(tree.scene, true).filter(h => h.object.visible)[0];
  assert.ok(ray.ray.intersectsBox(baked.box)); const {point} = required(pickOak(hit), 'the deck'); assert.ok(point && Math.hypot(point[0] - home.position[0], point[1] - home.position[1]) < .3); tree.dispose();
});

test('a fault in their own shader takes them away whole, and leaves the oak lit and the record alone', t => {
  const warnings = quiet(t), storage = store(), tree = build(), {view, visit, look} = standing({tree, storage}); look(3); assert.ok(visit().take('bell')); assert.ok(visit().setDown('bell', view.state)); look(2);
  const record = storage.getItem(MEMENTOS_KEY), program = (m: THREE.Material) => ({cacheKey: `basic,x,${m.customProgramCacheKey()}`, diagnostics: {runnable: false}}), own = program(finishOf(required(bodies(tree)[0], 'bell')));
  view.renderer = {info: {programs: [own]}}; view.checkLight(tree); view.checkLight(tree);
  assert.deepEqual([view.mementos, tree.lit, bodies(tree).length, warnings.length], [null, true, 0, 1]); assert.equal(storage.getItem(MEMENTOS_KEY), record); assert.ok(record);
  // One of the oak's own flattens the oak, and them with it.
  const again = standing({tree, storage}); again.look(4); again.view.renderer = {info: {programs: [program(finishOf(required(tree.scene.children.find((o): o is THREE.Mesh => o instanceof THREE.Mesh && o.name === 'oak-floor'), 'floor')))]}};
  again.view.checkLight(tree); assert.equal(tree.lit, false); assert.ok(again.view.mementos); assert.ok(bodies(tree).length && bodies(tree).every(m => !finishOf(m).customProgramCacheKey().includes('interior-light'))); tree.dispose();
});

test('a tree torn down takes them with it, and has them again when there is another', () => {
  const tree = build(), {view, visit, look} = standing({tree}); look(3); assert.equal(bodies(tree).length, 1);
  view.oakInside = null; tree.dispose(); view.state = {place: 'yard', position: [0, 0], yaw: 0, pitch: 0}; assert.doesNotThrow(() => look()); assert.ok(view.mementos); assert.equal(bodies(tree).length + glows(tree).length, 0); assert.equal(visit().offer, null);
  const next = view.oakInside = build(); view.state = memento('bell').arrive; look(3); assert.equal(bodies(next).length, 1); view.mementos.dispose(); next.dispose();
});

test('without its table the bell lies on the floor below', () => {
  const tree = build({bare: true}), {visit, look} = standing({tree}); look(3); assert.equal(visit().lying('bell'), memento('bell').below); assert.equal(bodies(tree).length, 1); tree.dispose();
});

test('what is set down there is looked down at from the eye that sees it, on the hall floor, the Crown and the bridge', () => {
  for (const [surface, x, y] of [['02', -3, -4.6], ['28', -9, -2], ['24', -5, 9]] as const) {
    const tree = build(), {view, visit, look} = standing({tree}); look(3); assert.ok(visit().take('bell')); view.state = {place: 'treehouse', surface, position: [x, y], yaw: 0, pitch: 0}; look(3);
    if (surface === '24') view.state.yaw = Math.PI / 2;
    assert.ok(visit().setDown('bell', view.state), surface); look(2); const {yaw} = view.state; view.camera.position.set(...toThree(oakEye(view.state, S.eyeHeight)));
    visit().show('bell', {width: 1200, height: 800, covered: []}); const [turned, tipped] = required(view.turning({yaw, pitch: 0}), 'turning');
    const {position} = required(visit().lying('bell'), 'where it lies'), far = Math.hypot(position[0] - x, position[1] - y); assert.equal(turned, 0, surface); assert.ok(tipped < -.4 && tipped > -Math.atan2(1.7, far) - .02, `${surface} ${tipped}`); tree.dispose();
  }
});

test('nothing stands between them and a visitor who arrives, and each lies clear of what is about it', () => {
  const tree = build();
  for (const id of HOMES) {
    const {home, arrive, stand} = memento(id), from = stand ?? arrive; enter(tree, home); const {baked, remove} = put(tree, id, home); tree.scene.updateMatrixWorld(true);
    const eye = new THREE.Vector3(...toThree(oakEye({surface: from.surface ?? '', position: [...from.position]}))), solid = tree.scene.children.filter(o => o.visible && o instanceof THREE.Mesh);
    const at = baked.body.getAttribute('position'), p = new THREE.Vector3(), ray = new THREE.Raycaster(); let hidden = 0, tried = 0;
    for (let i = 0; i < at.count; i += 7) { p.fromBufferAttribute(at, i); tried++; const far = p.distanceTo(eye); ray.set(eye, p.clone().sub(eye).normalize()); ray.far = far - .01; if (ray.intersectObjects(solid).length) hidden++; }
    assert.ok(hidden < tried * .03, `${id}: ${hidden} of ${tried}`); remove();
  }
  tree.dispose();
});

test('a tree nothing is put in is as it was', () => {
  const tree = build(); enter(tree, on('02', 3, -4)); assert.ok(tree.scene.children.every(o => o instanceof THREE.Mesh)); assert.ok(tree.scene.children.every(o => o instanceof THREE.Mesh && !finishOf(o).customProgramCacheKey().includes('-least-'))); tree.dispose();
});
