// The objects that lie in the cabin: lit, hidden and given up to the flat light as its furniture is.
import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {toThree} from '../public/space/geometry.ts';
import {buildInterior} from '../public/space/interior/index.ts';
import {TUCK} from '../public/space/interior/furniture-kit.ts';
import {METAL} from '../public/space/interior/light.ts';
import {cabinShelf} from '../public/space/mementos/cabin.ts';
import {openMementos} from '../public/space/mementos/host.ts';
import {SPARKS, createSparks} from '../public/space/mementos/sparks.ts';
import {leastSum} from '../public/space/mementos/night.ts';
import {MEMENTOS_KEY, type MementoVisit} from '../public/space/mementos/visit.ts';
import {bakeMemento} from '../public/space/mementos/models.ts';
import {SpaceView} from '../public/space/space-view.ts';
import {required} from '../shared/guards.ts';
import {createLightField, interiorDials, lightAt} from '../shared/interior-light.ts';
import {roomAt} from '../shared/interior.ts';
import {LAKESIDE_DRESSING} from '../shared/lakeside-dressing.ts';
import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import {LAKESIDE_SPACE} from '../shared/lakeside-space.ts';
import type {MementoId, Spot} from '../shared/mementos.ts';
import {canRest, lightReach, restHeight} from '../shared/resting.ts';
import {viewOpenings} from '../shared/window-views.ts';
import {store} from './jigsaw-page.ts';
import {litShader} from './light-shader.ts';
import {edgesIn} from './spark-edge.ts';
import {stubArt, stubInteriorArt} from './stub-art.ts';

const openings = viewOpenings(I, LAKESIDE_SPACE, LAKESIDE_DRESSING), sparks = createSparks(THREE).material;
type Build = Partial<Parameters<typeof buildInterior>[1]>;
const build = (options: Build = {}) => buildInterior(THREE, {interior: I, art: stubArt(), interiorArt: stubInteriorArt(), openings, ...options});
const memento = (id: string) => required(MEMENTOS.find(m => m.id === id), id);
const floor = (position: readonly [number, number], on: 0 | 1 = 0): Spot => ({place: 'cabin', floor: on, position, yaw: 0});
const quiet = (t: TestContext) => { const warnings: unknown[] = []; t.mock.method(console, 'warn', (text: unknown) => { warnings.push(text); }); return warnings; };
const meshes = (scene: THREE.Object3D) => { const found: THREE.Mesh[] = []; scene.traverse(o => { if (o instanceof THREE.Mesh && o.name.startsWith('memento')) found.push(o); }); return found; };
const shelves = new WeakMap<object, ReturnType<typeof cabinShelf>>();
const put = (inside: ReturnType<typeof build>, id: MementoId, spot: Spot) => {
  const shelf = shelves.get(inside) ?? cabinShelf(THREE, {inside, interior: I, sparks}); shelves.set(inside, shelf);
  const baked = bakeMemento(THREE, id, spot, restHeight(spot), [0, 0, 1]), remove = shelf.add(baked, spot, sparks);
  return {baked, remove};
};
const mean = (g: THREE.BufferGeometry, k: number) => { const a = g.getAttribute('light'); let sum = 0; for (let i = 0; i < a.count; i++) sum += a.array[i * a.itemSize + k]; return sum / a.count; };
/** A view with its cabin built, or still to be, and nothing drawn. */
function standing({inside = null, storage = store(), at = memento('candlestick')}: {inside?: ReturnType<typeof build> | null; storage?: ReturnType<typeof store>; at?: ReturnType<typeof memento>} = {}) {
  const {arrive, home} = at, state = {...arrive, position: [...arrive.position], yaw: Math.atan2(home.position[0] - arrive.position[0], home.position[1] - arrive.position[1])};
  const view = Object.assign(Object.create(SpaceView.prototype), {space: LAKESIDE_SPACE, dressing: LAKESIDE_DRESSING, interior: I, state, shown: true, camera: new THREE.PerspectiveCamera(60, 1, .05, 60),
    scene: new THREE.Scene(), yard: null, storage, travel: null, inside, insideFailed: false, art: stubArt(), interiorArt: null, arrival: {place: 'yard', position: [0, 0], yaw: 0, pitch: 0}, canvas: {}, renderer: null});
  Object.defineProperty(view, 'motion', {value: false}); view.loadWallArt = () => {};
  view.mementos = openMementos(THREE, view);
  const visit = (): MementoVisit => required(view.mementos, 'visit');
  const look = (frames = 1) => { for (let i = 0; i < frames; i++) view.tellMementos((v: MementoVisit) => v.look(view.state)); };
  const lying = () => view.inside ? meshes(view.inside.scene).filter(m => m.name === 'memento').length : 0;
  return {view, visit, look, lying, storage};
}

test('in the cabin none has the daytime edge, on furniture or on the floor, upstairs or down', () => {
  const inside = build(), storage = store(), where = {stone: floor([9.4, 4.4]), bell: floor([5.45, 9.45], 1)}; assert.ok(Object.values(where).every(canRest));
  storage.setItem(MEMENTOS_KEY, JSON.stringify({version: 1, found: Object.keys(where), where})); inside.buildRest(); const {view, look} = standing({inside, storage}); look(12);
  assert.deepEqual(edgesIn(inside.overlay), Array(5).fill(0)); view.mementos.dispose(); inside.dispose();
});

test('an object in the cabin carries light weights for its spot', () => {
  const inside = build(), pantry = required(I.rooms.find(r => r.id === 'pantry'), 'pantry');
  const near = put(inside, 'stone', floor([3.2, 3.6])), far = put(inside, 'bell', floor([(pantry.a[0] + pantry.a[1]) / 2, (pantry.d[0] + pantry.d[1]) / 2]));
  for (const {body: g} of [near.baked, far.baked]) for (const [name, n] of [['light', 4], ['spill', 2]] as const) { assert.equal(g.getAttribute(name).itemSize, n); assert.equal(g.getAttribute(name).count, g.getAttribute('position').count); }
  assert.ok(mean(near.baked.body, 2) > mean(far.baked.body, 2) + .1, 'the hearth warms the one by it');
  assert.equal(mean(near.baked.body, 3), I.rooms.findIndex(r => r.id === 'living')); assert.equal(mean(far.baked.body, 3), I.rooms.indexOf(pantry));
  inside.dispose();
});

test('brass shines as the cabin’s own does, nothing else does, and each is seen in the dark', () => {
  const inside = build(), plain = put(inside, 'stone', floor([3.2, 3.6])), key = (g: THREE.BufferGeometry) => { const m = required([inside.scene, inside.overlay].flatMap(meshes).find(m => m.geometry === g), 'mesh').material; assert.ok(m instanceof THREE.Material); return m; };
  const sheen = `-sheen-${METAL.sheen.toFixed(3)}-${METAL.gloss.toFixed(1)}-${METAL.metallic.toFixed(2)}`;
  for (const {id} of MEMENTOS) { const {baked} = put(inside, id, floor([3.2, 3.6])); assert.equal(key(baked.body).customProgramCacheKey().includes(sheen), ['candlestick', 'compass', 'bell', 'lantern'].includes(id), id); assert.equal(key(baked.glow), sparks); }
  assert.ok(required(inside.scene.getObjectByName('furniture-metal'), 'metal') instanceof THREE.Mesh);
  assert.ok(litShader(key(plain.baked.body)).vertexShader.includes('vLight *= max( 1.0'));
  inside.dispose();
  // With the yard's art in place of the cabin's own, its brass is dull too.
  const poor = build({interiorArt: null}); put(poor, 'bell', floor([3.2, 3.6])); for (const m of meshes(poor.scene)) assert.ok(m.material instanceof THREE.Material && !m.material.customProgramCacheKey().includes('sheen')); poor.dispose();
});

test('the least light is more than a night with the lamps out gives, and less than a lamp-lit wall or any daylight', () => {
  const field = createLightField(I, openings), luminance = ([r, g, b]: number[]) => .2126 * r + .7152 * g + .0722 * b;
  const night = {interior: I, calendar: {light: 0, elevation: -1, hour: 0}, sky: {zenith: [0, 0, .1], horizon: [0, 0, .1]}, now: 0, seconds: 0, motion: false};
  const dark = interiorDials({...night, study: undefined}), lit = {...dark, lamps: I.rooms.map(() => 1.1)}, day = interiorDials({...night, calendar: {light: 1, elevation: 1, hour: 12}, weather: {cloud: 1}, sky: {zenith: [.6, .7, .8], horizon: [.8, .8, .75]}});
  for (const r of I.rooms) {
    const middle = [(r.a[0] + r.a[1]) / 2, (r.d[0] + r.d[1]) / 2], z = r.floor * I.floorRise, up = (dials: typeof dark) => luminance(lightAt(field, dials, r.floor, [...middle, z], [0, 0, 1]));
    assert.ok(up(dark) < leastSum.above, `${r.id} by night`);
    assert.ok(up(day) > leastSum.above, `${r.id} by day`);
    if (!I.fittings.some(f => f.room === r.id)) continue;
    assert.ok(up(lit) > leastSum.above, `${r.id} with its lamp lit: nothing is changed there`);
    assert.ok(luminance(lightAt(field, lit, r.floor, [r.a[0] + I.wall / 2, middle[1], z + 1.5], [1, 0, 0])) > leastSum.above, `${r.id}’s wall`);
  }
});

test('its undersides are as dark as the furniture’s, and its top is as bright as it was made', () => {
  const inside = build(), spot = floor([3.2, 3.6]), {baked: {body}} = put(inside, 'stone', spot), made = bakeMemento(THREE, 'stone', spot, restHeight(spot), [0, 0, 1]).body;
  const normal = body.getAttribute('normal'), k = (i: number) => body.getAttribute('color').getX(i) / made.getAttribute('color').getX(i), ups = Array.from({length: normal.count}, (_, i) => i).sort((a, b) => normal.getY(a) - normal.getY(b));
  assert.ok(k(ups[0]) < TUCK + .1); assert.ok(k(required(ups.at(-1), 'top')) > .97); inside.dispose();
});

const finishOf = (m: THREE.Mesh) => { assert.ok(m.material instanceof THREE.Material); return m.material; };
const lies = (scene: THREE.Object3D) => new Map(meshes(scene).filter(m => m.name === 'memento').map(m => [m.geometry, finishOf(m)]));
/** The sparks, which are drawn with the lamps' halos. */
const glows = (inside: ReturnType<typeof build>) => [inside.scene, inside.overlay].flatMap(meshes).filter(m => m.name === 'memento-glow');
/** What waits to be drawn once, so that its program is there. */
const cold = (scene: THREE.Object3D) => { const found: THREE.Mesh[] = []; scene.getObjectByName('warming')?.traverse(o => { if (o instanceof THREE.Mesh) found.push(o); }); return found; };
const drawn = (scene: THREE.Object3D, target: unknown = null) => { for (const m of cold(scene)) Reflect.apply(m.onAfterRender, m, [{getRenderTarget: () => target, clippingPlanes: []}]); };

test('all of them share three materials, which stay when the last is taken, and the shelf frees its own two', () => {
  const inside = build(), spot = floor([3.2, 3.6]), freed: string[] = [], shelf = cabinShelf(THREE, {inside, interior: I, sparks});
  const lay = (id: MementoId) => { const baked = bakeMemento(THREE, id, spot, 0, [0, 0, 1]), remove = shelf.add(baked, spot, sparks); return {baked, remove, body: required(lies(inside.scene).get(baked.body), 'body')}; };
  const stone = lay('stone'), boat = lay('boat'), bell = lay('bell'), compass = lay('compass');
  assert.equal(boat.body, stone.body); assert.equal(compass.body, bell.body); assert.notEqual(bell.body, stone.body);
  for (const [name, m] of [['plain', stone.body], ['metal', bell.body], ['sparks', sparks]] as const) m.addEventListener('dispose', () => freed.push(name));
  let gone = 0; stone.baked.body.addEventListener('dispose', () => gone++); stone.baked.glow.addEventListener('dispose', () => gone++);
  assert.equal(glows(inside).length, 4);
  for (const put of [stone, boat, bell, compass]) put.remove(); assert.equal(meshes(inside.scene).length + glows(inside).length, 0); assert.deepEqual([freed, gone], [[], 2]); assert.doesNotThrow(stone.remove);
  const again = lay('stone'), brass = lay('candlestick'); assert.equal(again.body, stone.body); assert.equal(brass.body, bell.body);
  again.remove(); brass.remove(); required(shelf.dispose, 'dispose')(); assert.deepEqual(freed.sort(), ['metal', 'plain']);
  // The cabin going first frees them too, whether or not anything lies there.
  const other = build(), late = cabinShelf(THREE, {inside: other, interior: I, sparks}), remove = late.add(bakeMemento(THREE, 'stone', spot, 0, [0, 0, 1]), spot, sparks), [m] = lies(other.scene).values(); let once = 0; m.addEventListener('dispose', () => { once = 1; });
  remove(); other.dispose(); assert.equal(once, 1); assert.doesNotThrow(() => late.dispose?.()); inside.dispose();
});

test('all go flat with the cabin, those that lie there and those that come later, and keep their sparks', () => {
  const inside = build(), first = put(inside, 'stone', floor([3.2, 3.6])), lit = [...lies(inside.scene).values()], freed: unknown[] = []; for (const m of lit) m.addEventListener('dispose', () => freed.push(m));
  assert.ok(lit.every(m => !(m instanceof THREE.MeshLambertMaterial))); inside.fallBack(); assert.deepEqual(new Set(freed), new Set(lit)); assert.deepEqual(glows(inside).map(finishOf), [sparks]);
  const flat = [...lies(inside.scene).values()]; assert.ok(flat.every(m => m instanceof THREE.MeshLambertMaterial));
  first.remove(); const later = put(inside, 'boat', floor([3.2, 5.2])); assert.deepEqual([...lies(inside.scene).values()], flat, 'the same one'); assert.deepEqual(glows(inside).map(finishOf), [sparks]);
  later.remove(); const brass = put(inside, 'bell', floor([3.2, 5.2])); assert.ok([...lies(inside.scene).values()].every(m => m instanceof THREE.MeshLambertMaterial)); brass.remove(); inside.dispose();
});

test('the sparks are drawn over a live window, hidden with their room, and gone with the thing', () => {
  const inside = build(), spot = floor([5.4, 11], 1), {remove, baked} = put(inside, 'stone', spot), [glow] = glows(inside), camera = new THREE.PerspectiveCamera(60, 1, .05, 60), all = {rect: [0, 0, 1, 1]};
  const [x, y] = spot.position; camera.position.set(...toThree([x, y - 1.6, restHeight(spot) + 1.6])); camera.lookAt(...toThree([x, y, restHeight(spot) + .2])); camera.updateMatrixWorld();
  for (const name of ['halos', 'flames', 'fire-glow']) required(inside.overlay.getObjectByName(name), name).visible = false;
  assert.equal(inside.overlayNeed(camera, [all]), 2, 'before a pane they are drawn after its view'); assert.equal(inside.overlayNeed(camera, []), 1);
  const within = (o: THREE.Object3D, scene: THREE.Object3D) => { for (let up: THREE.Object3D | null = o; up; up = up.parent) if (up === scene) return true; return false; };
  inside.overlayWithRooms(true); assert.ok(within(glow, inside.scene)); inside.overlayWithRooms(false); assert.ok(within(glow, inside.overlay));
  assert.ok(glow.renderOrder > required(inside.scene.getObjectByName('casement-leaf') ?? inside.scene.children.find(o => o.renderOrder === 2), 'casement').renderOrder);
  // All that is ever drawn of them lies within what was judged.
  const {boundingSphere} = baked.glow; assert.ok(boundingSphere && boundingSphere.containsPoint(new THREE.Vector3(...toThree([x, y, restHeight(spot) + .5]))));
  inside.showFrom('bedroom-2'); assert.equal(glow.visible, false); assert.equal(inside.overlayNeed(camera, [all]), 0); inside.showFrom('sky-room'); assert.equal(glow.visible, true);
  remove(); assert.equal(glows(inside).length, 0); assert.equal(inside.overlayNeed(camera, [all]), 0); inside.dispose(); inside.fallBack();
});

test('their programs are made ready in a frame that builds nothing, before any is added', () => {
  const inside = build(); inside.buildRest(); const {view, look, lying} = standing({inside}); look(); assert.deepEqual([cold(inside.scene).length, lying()], [0, 0], 'the cabin has just been built');
  look(); const waiting = cold(inside.scene); assert.deepEqual([waiting.length, lying()], [3, 0]);
  // Of the same make as the things themselves, or three would make other programs for those; in sight, and with nothing to see.
  const {baked} = put(inside, 'stone', floor([3.2, 3.6]));
  for (const m of waiting) {
    assert.deepEqual(Object.entries(m.geometry.attributes).map(([name, a]) => [name, a.itemSize]).sort(), Object.entries(baked.body.attributes).map(([name, a]) => [name, a.itemSize]).sort());
    assert.equal(m.frustumCulled, false); assert.ok(m.visible); m.geometry.computeBoundingSphere(); assert.equal(m.geometry.boundingSphere?.radius, 0); assert.ok(!m.geometry.index && m.geometry.getAttribute('position').count === 3);
  }
  look(4); assert.equal(lying(), 4); const used = new Set([...lies(inside.scene).values(), ...glows(inside).map(finishOf)]), ready = new Set(waiting.map(finishOf)); shelves.delete(inside);
  assert.equal([...used].filter(m => ready.has(m)).length, 3, 'the three that the visit’s own use');
  // A picture that is not the visitor's, as the ship's is, needs programs of its own.
  drawn(inside.scene, {}); assert.equal(cold(inside.scene).length, 3); drawn(inside.scene); assert.equal(inside.scene.getObjectByName('warming'), undefined);
  look(3); assert.equal(cold(inside.scene).length, 0, 'once');
  // The flat ones have programs too.
  inside.fallBack(); assert.deepEqual(cold(inside.scene).map(m => m.material instanceof THREE.MeshLambertMaterial), [true, true, false]); drawn(inside.scene);
  view.mementos.dispose(); inside.dispose();
  const gone = build(); gone.buildRest(); const other = standing({inside: gone}); other.look(2); assert.equal(cold(gone.scene).length, 3); other.view.mementos.dispose(); assert.equal(cold(gone.scene).length, 0); gone.dispose();
});

test('a fault in their own shader takes them away whole, and leaves the cabin lit and the record alone', t => {
  const warnings = quiet(t), spot = floor([3.2, 3.6]), record = JSON.stringify({version: 1, found: ['stone'], where: {stone: spot}}), storage = store(); storage.setItem(MEMENTOS_KEY, record);
  const inside = build(); inside.buildRest(); const {view, look, lying} = standing({inside, storage}); look(6); assert.equal(lying(), 4);
  const program = (m: THREE.Material, runnable: boolean) => ({cacheKey: `basic,x,${m.customProgramCacheKey()}`, diagnostics: {runnable}}), mine = [...new Set(lies(inside.scene).values())], theirs = required(inside.scene.getObjectByName('floors'), 'floors'); assert.ok(theirs instanceof THREE.Mesh);
  for (const failing of mine) {
    const other = standing({inside, storage}); other.look(6); other.view.renderer = {info: {programs: [program(finishOf(theirs), true), program(failing, false)]}};
    other.view.checkLight(); other.view.checkLight(); assert.equal(other.view.mementos, null); assert.equal(inside.lit, true); assert.equal(storage.getItem(MEMENTOS_KEY), record);
  }
  assert.equal(warnings.length, mine.length, 'said once each');
  // In whatever place it is found: the oak and the ship light things by the same materials.
  let fell = 0; const place = {lit: true, scene: new THREE.Scene(), fallBack() { fell++; }}; view.renderer = {info: {programs: [program(mine[0], false)]}, properties: {get: () => ({})}}; view.oakInside = place;
  view.checkLight(place); assert.deepEqual([fell, view.mementos, lying()], [0, null, 0]);
  const aboard = standing({inside, storage}); aboard.look(6); Object.assign(aboard.view, {renderer: view.renderer, shipPreview: {}, openingShip: null}); Object.defineProperty(aboard.view, 'aboard', {value: true}); aboard.view.checkLight(place); assert.deepEqual([fell, aboard.view.mementos], [0, null]);
  // One of the cabin's own is the cabin's affair, as ever.
  const last = standing({inside, storage}); last.look(6); last.view.renderer = {info: {programs: [program(finishOf(theirs), false)]}}; last.view.checkLight(); assert.equal(inside.lit, false); assert.ok(last.view.mementos); inside.dispose();
});

test('it is hidden with its room', () => {
  const inside = build(); put(inside, 'stone', floor([5.4, 11], 1));
  const seen = () => { for (let o: THREE.Object3D | null = meshes(inside.scene)[0]; o; o = o.parent) if (!o.visible) return false; return true; };
  assert.equal(roomAt(I, 1, [5.4, 11])?.id, 'sky-room');
  inside.showFrom('sky-room'); assert.equal(seen(), true); inside.showFrom('bedroom-2'); assert.equal(seen(), false); inside.showFrom(null); assert.equal(seen(), true);
  inside.dispose();
});

test('an object before the bottle does not stop boarding', () => {
  const inside = build(); inside.buildRest(); inside.scene.updateMatrixWorld(true);
  const {view} = standing({inside}), stand = required(I.furniture.find(p => p.id === 'sky-pedestal')?.at, 'pedestal'), [a, d] = [1.93, 10.32], {camera} = view;
  const group = required(view.bottleGroup, 'the bottle'), knot = new THREE.Vector3(...toThree(group.userData.celestial.knot));
  camera.position.set(...toThree([a, d, I.floorRise + LAKESIDE_SPACE.eyeHeight])); camera.lookAt(knot); camera.updateMatrixWorld();
  const hit = () => view.bottleHit(group, knot.clone().project(camera)); assert.ok(hit());
  // On the floor, and then held up in the very line of sight.
  const middle: Spot = floor([(a + stand[0]) / 2, (d + stand[1]) / 2], 1), {baked} = put(inside, 'boat', middle); assert.ok(hit());
  const between = camera.position.clone().lerp(knot, .5); for (const g of [baked.body, baked.glow]) { g.computeBoundingSphere(); const by = between.clone().sub(required(g.boundingSphere, 'sphere').center); g.translate(by.x, by.y, by.z); }
  inside.scene.updateMatrixWorld(true); assert.ok(hit());
  const ray = new THREE.Raycaster(camera.position, between.sub(camera.position).normalize()); assert.ok(ray.intersectObjects(inside.scene.children).every(({object}) => !object.name.startsWith('memento')));
  inside.dispose();
});

test('each waits for its room, and none is added in a frame that builds one', () => {
  const {view, visit, look, lying} = standing(), indoors = view.state, turnedTo = (id: string) => { const {stand} = memento(id); view.state = {...required(stand, 'stand'), pitch: 0}; };
  look(3); assert.equal(visit().offer, null, 'there is no cabin yet');
  // Built from the yard, room by room.
  view.state = {place: 'yard', position: [0, 0], yaw: 0, pitch: 0}; view.buildInside(); view.state = indoors;
  look(); assert.equal(lying(), 0, 'not in the frame that built it'); look(2); assert.equal(lying(), 1, 'the hearth is furnished from the start'); assert.equal(visit().offer?.id, 'candlestick');
  for (const [id, waiting] of [['glasses', 1], ['compass', 2]] as const) {
    const {home} = memento(id), room = required(roomAt(I, home.floor ?? 0, home.position), id).id; turnedTo(id); look(2);
    assert.ok(view.inside.pending.includes(room)); assert.deepEqual([lying(), visit().offer], [waiting, null], `${id} has nothing to lie on`);
    while (view.inside.pending.includes(room)) { view.inside.buildNext(); look(); assert.equal(lying(), waiting); }
    look(); assert.equal(lying(), waiting + 1); assert.equal(visit().offer?.id, id);
  }
  // Nor is one set down between two rooms' builds drawn before there is time.
  view.state = indoors; look(); assert.ok(visit().take('candlestick')); view.inside.buildNext(); look(); assert.ok(visit().setDown('candlestick', indoors)); assert.equal(lying(), 2); look(); assert.equal(lying(), 3);
  view.inside.dispose();
});

test('without its furniture it lies on the floor below', t => {
  const warnings = quiet(t), broken = () => { throw new Error('a broken table'); };
  const inside = build({recipes: new Proxy({}, {get: () => broken, has: () => true}) as Build['recipes']}); inside.buildRest();
  const {visit, look, lying} = standing({inside}); assert.ok(inside.skipped.includes('low-table')); look(6); assert.equal(lying(), 3); assert.equal(visit().lying('candlestick'), memento('candlestick').below); inside.dispose();
  // Nothing at all was furnished.
  const bare = build({interior: {...I, furniture: []}}), empty = standing({inside: bare}); empty.look(6); assert.equal(empty.lying(), 3); for (const id of ['candlestick', 'glasses', 'compass'] as const) assert.equal(empty.visit().lying(id), memento(id).below, id); bare.dispose();
  // Passed over only after the thing was drawn on it.
  const late = build(); late.buildRest(); let skipped: readonly string[] = late.skipped;
  const kit = standing({inside: Object.create(late, {skipped: {get: () => skipped}})}); kit.look(6); assert.equal(kit.visit().lying('candlestick'), memento('candlestick').home);
  skipped = ['low-table']; kit.look(2); assert.equal(kit.lying(), 3); assert.equal(kit.visit().lying('candlestick'), memento('candlestick').below);
  const low = required(meshes(late.scene).filter(m => m.name === 'memento').map(m => { m.geometry.computeBoundingBox(); return required(m.geometry.boundingBox, 'box').min.y; }).sort((p, q) => p - q)[0], 'lowest'); assert.ok(low < .02);
  late.dispose(); assert.ok(warnings.length);
});

test('a cabin torn down takes them with it, and has them again when it is built again', () => {
  const inside = build(); inside.buildRest(); const {view, visit, look, lying, storage} = standing({inside}); look(6); assert.equal(lying(), 3);
  assert.ok(visit().take('candlestick')); assert.ok(visit().setDown('candlestick', {place: 'cabin', floor: 0, position: [3.6, 5.6], yaw: 0, pitch: 0})); look(2); const kept = storage.getItem(MEMENTOS_KEY); assert.ok(kept);
  view.tellMementos((v: MementoVisit) => v.shelf('cabin', null)); assert.equal(meshes(inside.scene).length, 0); assert.equal(visit().offer, null);
  inside.dispose(); view.inside = null; look(3); assert.equal(storage.getItem(MEMENTOS_KEY), kept);
  view.inside = build(); look(); assert.equal(lying(), 0); view.inside.buildRest(); look(6); assert.equal(lying(), 3); assert.equal(storage.getItem(MEMENTOS_KEY), kept);
  // One that simply goes is no different.
  view.inside = null; look(2); assert.equal(visit().offer, null); view.mementos.dispose();
});

test('a cabin that can’t be built keeps what is recorded there', t => {
  const warnings = quiet(t), spot = floor([3.2, 3.6]); assert.ok(canRest(spot));
  const record = JSON.stringify({version: 1, found: ['stone'], where: {stone: spot}}), storage = store(); storage.setItem(MEMENTOS_KEY, record);
  const {view, visit, look} = standing({storage}); view.art = null; view.buildInside(); assert.equal(view.insideFailed, true); assert.equal(warnings.length, 1);
  look(5); assert.deepEqual([visit().offer, storage.getItem(MEMENTOS_KEY), visit().belongings.where.stone], [null, record, spot]);
  const again = standing({inside: build(), storage}); again.view.state = {place: 'cabin', floor: 0, position: [3.2, 4.4], yaw: Math.PI, pitch: 0}; again.look(6); assert.equal(again.visit().offer?.id, 'stone'); again.view.inside.dispose();
});

const down = new THREE.Vector3(0, -1, 0);
/** How high the cabin is drawn there, from a little above. */
const drawnAt = (scene: THREE.Object3D, x: number, y: number, z: number) => required(new THREE.Raycaster(new THREE.Vector3(x, y, z), down).intersectObjects(scene.children).find(({object}) => object.name !== 'grounding'), 'something').point.y;
/** The points round the edge of its light, and halfway there. */
const lightOf = (g: THREE.BufferGeometry) => {
  const p = g.getAttribute('position'), shape = g.getAttribute('shape'), points = Array.from({length: p.count}, (_, i) => i).filter(i => shape.getZ(i) === 1).map(i => new THREE.Vector3().fromBufferAttribute(p, i)), [middle, ...rim] = points;
  return {middle, rim, all: rim.flatMap(at => [at, at.clone().lerp(middle, .5), at.clone().lerp(middle, .1)])};
};

test('at home its light lies on what it lies on, and stops where that does', () => {
  const inside = build(); inside.buildRest(); inside.scene.updateMatrixWorld(true);
  for (const id of ['candlestick', 'glasses', 'compass'] as const) {
    const {home} = memento(id), at = restHeight(home) + required(home.height, 'height'), {glow} = bakeMemento(THREE, id, home, at, [0, 0, 1], lightReach(home, SPARKS.radius, SPARKS.ways)), {all, middle, rim} = lightOf(glow);
    // Nothing but what stands there, a pot or a book, is higher, and nothing at all is lower.
    for (const p of all) assert.ok(drawnAt(inside.scene, p.x, at + .6, p.z) > at - .002 && drawnAt(inside.scene, p.x, at + .0035, p.z) > at - .002, `${id} at ${p.x}, ${p.z}`);
    const reach = rim.map(p => p.distanceTo(middle)); assert.ok(Math.max(...reach) > .15 && Math.min(...reach) > .04, id);
  }
  inside.dispose();
});

/** What is drawn just over a floor, cut along it: the segments where anything crosses `y`, by the square metre they are in. */
function cutAt(scene: THREE.Object3D, y: number) {
  const found = new Map<string, number[][]>(), v = [0, 1, 2].map(() => new THREE.Vector3());
  const all: THREE.Mesh[] = []; scene.traverse(o => { if (o instanceof THREE.Mesh && o.name !== 'grounding' && o.geometry.getAttribute('position')) all.push(o); }); assert.ok(all.length > 20);
  for (const m of all) {
    const p = m.geometry.getAttribute('position'), {index} = m.geometry, n = index ? index.count : p.count;
    for (let i = 0; i < n; i += 3) {
      v.forEach((c, k) => c.fromBufferAttribute(p, index ? index.getX(i + k) : i + k).applyMatrix4(m.matrixWorld));
      if (v.every(c => c.y > y) || v.every(c => c.y <= y)) continue;
      const ends = [[0, 1], [1, 2], [2, 0]].flatMap(([j, k]) => { const [a, b] = [v[j], v[k]]; if ((a.y > y) === (b.y > y)) return []; const t = (y - a.y) / (b.y - a.y); return [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t]; });
      for (let gx = Math.floor(Math.min(ends[0], ends[2])); gx <= Math.max(ends[0], ends[2]); gx++) for (let gz = Math.floor(Math.min(ends[1], ends[3])); gz <= Math.max(ends[1], ends[3]); gz++) { const key = `${gx},${gz}`; found.set(key, [...found.get(key) ?? [], ends]); }
    }
  }
  return found;
}
const side = (ax: number, az: number, bx: number, bz: number, x: number, z: number) => (bx - ax) * (z - az) - (bz - az) * (x - ax);

test('on the floor its light runs into no wall, rug or furniture', () => {
  const inside = build(); inside.buildRest(); inside.scene.updateMatrixWorld(true); let tried = 0;
  const shelf = cabinShelf(THREE, {inside, interior: I, sparks}), wrong: string[] = [], cuts = new Map<number, ReturnType<typeof cutAt>>();
  for (const on of [0, 1] as const) for (let x = .3; x < 16; x += .29) for (let y = .3; y < 13; y += .29) {
    const spot = floor([x, y], on); if (!canRest(spot)) continue;
    const {height} = required(shelf.seat, 'seat')(spot), level = +(height + .0045).toFixed(4), cut = cuts.get(level) ?? cutAt(inside.scene, level); cuts.set(level, cut); tried++;
    const {middle, rim} = lightOf(bakeMemento(THREE, 'stone', spot, height, [0, 0, 1], lightReach(spot, SPARKS.radius, SPARKS.ways)).glow);
    // Not quite to the rim, where there is no light left to see.
    if (rim.map(p => p.lerp(middle, .03)).some(p => [...new Set([`${Math.floor(p.x)},${Math.floor(p.z)}`, `${Math.floor(middle.x)},${Math.floor(middle.z)}`])].some(key => cut.get(key)?.some(([ax, az, bx, bz]) =>
      side(ax, az, bx, bz, middle.x, middle.z) * side(ax, az, bx, bz, p.x, p.z) < 0 && side(middle.x, middle.z, p.x, p.z, ax, az) * side(middle.x, middle.z, p.x, p.z, bx, bz) < 0)))) wrong.push(`${on}: ${x.toFixed(2)}, ${y.toFixed(2)}`);
  }
  assert.ok(tried > 300); assert.ok([...cuts.values()].every(cut => cut.size > 20)); assert.deepEqual(wrong, []); inside.dispose();
});

test('beside a rug’s edge it lies as high as the rug, so that neither it nor its light goes under', () => {
  const inside = build(), runner = required(I.furniture.find(p => p.id === 'runner'), 'runner'), [a] = required(runner.at, 'at');
  const shelf = cabinShelf(THREE, {inside, interior: I, sparks}), seat = (x: number) => required(shelf.seat?.(floor([x, 3.9])), 'seat').height, on = restHeight(floor([a, 3.9]));
  assert.ok(on > 0); assert.equal(seat(a), on); const edge = Array.from({length: 200}, (_, i) => a + i * .01).find(x => restHeight(floor([x, 3.9])) === 0); assert.ok(edge);
  assert.equal(seat(edge + .1), on); assert.equal(seat(edge + .3), 0); inside.dispose();
});

test('without the interior there is no cabin to put them in', () => {
  const {view, visit, look} = standing(); view.interior = null; look(4); assert.equal(visit().offer, null); assert.equal(visit().place({place: 'cabin', floor: 0, position: [3.6, 5.6], yaw: 0, pitch: 0}), 'full');
});
