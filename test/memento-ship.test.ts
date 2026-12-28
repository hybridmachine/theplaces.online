// The objects that lie aboard the Celestial: lit, hidden and given up to flat colour as her decks are, and there again on every boarding.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {toThree} from '../public/space/geometry.ts';
import {METAL} from '../public/space/interior/light.ts';
import {aboardShelf, lightOn} from '../public/space/mementos/aboard.ts';
import {openMementos} from '../public/space/mementos/host.ts';
import {bakeMemento} from '../public/space/mementos/models.ts';
import {leastSum} from '../public/space/mementos/night.ts';
import {createSparks} from '../public/space/mementos/sparks.ts';
import {MEMENTOS_KEY, type MementoVisit} from '../public/space/mementos/visit.ts';
import {createDecks, deckBuffers, hullHalfWidth} from '../public/space/ship/decks.ts';
import {litBy} from '../public/space/ship/deck-batches.ts';
import {shipDrawRanges} from '../public/space/ship/draw-ranges.ts';
import {buildShipStudy} from '../public/space/ship/study.ts';
import {SpaceView} from '../public/space/space-view.ts';
import {required} from '../shared/guards.ts';
import {LAKESIDE_DRESSING} from '../shared/lakeside-dressing.ts';
import {LAKESIDE_INTERIOR} from '../shared/lakeside-interior.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import {LAKESIDE_SPACE} from '../shared/lakeside-space.ts';
import type {MementoId, Spot} from '../shared/mementos.ts';
import {canRest, restHeight} from '../shared/resting.ts';
import {CARPET, DECKS} from '../shared/ship-plan.ts';
import {shipEye, type ShipPose} from '../shared/ship-walk.ts';
import {store} from './jigsaw-page.ts';
import {litShader} from './light-shader.ts';

type Decks = ReturnType<typeof createDecks>;
const sparks = createSparks(THREE).material;
const on = (surface: string, s: number, p: number): Spot => ({place: 'ship', surface, position: [s, p], yaw: 0});
const memento = (id: string) => required(MEMENTOS.find(m => m.id === id), id);
const named = (scene: THREE.Object3D, name: string) => { const found: THREE.Mesh[] = []; scene.traverse(o => { if (o instanceof THREE.Mesh && o.name === name) found.push(o); }); return found; };
const bodies = (decks: Decks) => named(decks.scene, 'memento'), glows = (decks: Decks) => named(decks.scene, 'memento-glow');
const shown = (o: THREE.Object3D) => { for (let up: THREE.Object3D | null = o; up; up = up.parent) if (!up.visible) return false; return true; };
const finishOf = (m: THREE.Mesh) => { assert.ok(m.material instanceof THREE.Material); return m.material; };
const put = (decks: Decks, id: MementoId, spot: Spot, shelf = aboardShelf(THREE, {decks, sparks})) => {
  const {height, normal} = required(shelf.seat, 'seat')(spot), baked = bakeMemento(THREE, id, spot, height, normal);
  return {baked, shelf, remove: shelf.add(baked, spot, sparks)};
};
/** The decks as they are drawn from a pose. */
const look = (decks: Decks, pose: ShipPose, allVisible = false) => {
  const camera = new THREE.PerspectiveCamera(68, 1.5, .04, 120);
  camera.rotation.set(pose.pitch, -pose.yaw, 0, 'YXZ'); camera.position.set(...toThree(shipEye(pose))); camera.updateMatrixWorld();
  decks.update({pose, camera, allVisible});
};
/** What the boards themselves show at a point: the topmost of what is walked on there, between its corners. */
function boards(decks: Decks, surface: string, s: number, p: number) {
  decks.scene.updateMatrixWorld();
  const ray = new THREE.Raycaster(new THREE.Vector3(s, DECKS[surface].h + 1, -p), new THREE.Vector3(0, -1, 0));
  const hit = required(ray.intersectObjects(decks.scene.children.filter(o => o.userData.shipSurface === surface), false)[0], 'boards'), {object, face} = hit;
  assert.ok(object instanceof THREE.Mesh && face); const {position, light} = object.geometry.attributes;
  const corner = (i: number) => new THREE.Vector3().fromBufferAttribute(position, i), weight = (i: number) => new THREE.Vector3().fromBufferAttribute(light, i);
  const at = required(THREE.Triangle.getInterpolation(hit.point, corner(face.a), corner(face.b), corner(face.c), weight(face.a), weight(face.b), weight(face.c), new THREE.Vector3()), 'on it');
  return [at.x, at.y];
}

/** A view with its cabin and yard left out, stood aboard or still to go there. */
function visiting(where: Record<string, unknown> = {}) {
  const storage = store(); storage.setItem(MEMENTOS_KEY, JSON.stringify({version: 1, found: Object.keys(where), where}));
  const view = Object.assign(Object.create(SpaceView.prototype), {space: LAKESIDE_SPACE, dressing: LAKESIDE_DRESSING, interior: LAKESIDE_INTERIOR, state: {place: 'cabin', floor: 1, position: [1.93, 10.32], yaw: 5, pitch: 0},
    arrival: {place: 'yard', position: [0, 0], yaw: 0, pitch: 0}, shown: true, camera: new THREE.PerspectiveCamera(60, 1, .05, 60), scene: new THREE.Scene(), yard: null, storage, travel: null, inside: null, oakInside: null, canvas: {}, renderer: null,
    shipPreview: null, openingShip: null, keys: {clear() {}}, memory: {flush() {}, note() {}}, flushPlace() {}, clearMotion() {}, disposed: false, failed: false});
  Object.defineProperty(view, 'motion', {value: false}); view.mementos = openMementos(THREE, view);
  const visit = (): MementoVisit => required(view.mementos, 'visit');
  const frames = (n = 1) => { for (let i = 0; i < n; i++) view.tellMementos((v: MementoVisit) => v.look(view.atLarge ? view.state : null)); };
  const stand = (surface: string, s: number, p: number, to: Spot) => { view.state = {place: 'ship', surface, position: [s, p], yaw: Math.atan2(to.position[0] - s, to.position[1] - p), pitch: -.6, home: null}; };
  return {view, visit, frames, stand};
}
const aboard = (decks: Decks) => ({decks, camera: new THREE.PerspectiveCamera(), controls: {state: {mode: 'walking'}, liveSettings: null, mooredLamp: 0}, dispose() { decks.dispose(); }});

test('an object aboard takes the light of the deck beneath it', t => {
  const decks = createDecks(THREE); t.after(() => decks.dispose());
  const lamps = ([['living', 4.4, 1.9], ['living', 3, 0], ['hold', 14.5, 0], ['weather', 26, .3], ['lookout', 16.4, .4]] as const).map(([surface, s, p]) => {
    assert.ok(canRest(on(surface, s, p)), surface);
    const {body} = put(decks, 'stone', on(surface, s, p)).baked, [day, lamp] = boards(decks, surface, s, p), light = body.getAttribute('light'), normal = body.getAttribute('normal');
    assert.equal(body.getAttribute('spill').count, light.count);
    for (let i = 0; i < light.count; i++) {
      const k = litBy([normal.getX(i), -normal.getZ(i), normal.getY(i)]) / litBy([0, 0, 1]), what = `${surface} ${i}`;
      assert.ok(Math.abs(light.getX(i) - day * k) < 1e-5 && Math.abs(light.getY(i) - lamp * k) < 1e-5, what); assert.deepEqual([light.getZ(i), light.getW(i)], [0, 0], what);
    }
    return lamp;
  });
  assert.ok(new Set(lamps.map(n => n.toFixed(3))).size > 3, 'and no two places are lit alike');
});

test('there is a deck beneath every place where something may lie', t => {
  const decks = createDecks(THREE); t.after(() => decks.dispose());
  let places = 0;
  for (const {id: surface, s0, s1} of Object.values(DECKS)) for (let s = s0; s < s1; s += .43) for (let p = -5.5; p < 5.5; p += .43) if (canRest(on(surface, s, p))) { places++; assert.doesNotThrow(() => lightOn(THREE, decks.scene, surface, [s, p]), `${surface} ${s} ${p}`); }
  assert.ok(places > 600, `${places}`);
});

// The light is read from the corners of the boards. A large mesh of hers keeps only the corners in sight, where a point might have none.
test('the boards keep all their corners, whatever is in sight', t => {
  const decks = createDecks(THREE); t.after(() => decks.dispose());
  const floors = decks.scene.children.filter(o => o instanceof THREE.Mesh).filter(o => o.userData.shipSurface), corners = floors.map(o => o.geometry.index?.array);
  assert.ok(floors.length > 5); shipDrawRanges(THREE, decks.scene);
  for (const [i, o] of floors.entries()) assert.equal(o.geometry.index?.array, corners[i], `${o.name}, ${corners[i]?.length} corners, is now one of those thinned out by draw-ranges.ts: lightOn in aboard.ts has to read it some other way`);
});

test('it is drawn only when its room is in sight', t => {
  const decks = createDecks(THREE); t.after(() => decks.dispose());
  const spots = {cabin: on('living', 4.4, 1.9), waist: on('weather', 26, .3), hold: on('hold', 14.5, 0), aloft: memento('rope').home}, shelf = aboardShelf(THREE, {decks, sparks});
  const lies = Object.entries(spots).map(([name, spot]) => { const {baked} = put(decks, 'stone', spot, shelf); return {name, body: required(bodies(decks).find(m => m.geometry === baked.body), name), glow: required(glows(decks).find(m => m.geometry === baked.glow), name)}; });
  const seen = (surface: string, position: number[], yaw: number, pitch = 0, all = false) => {
    look(decks, {surface, position, yaw, pitch}, all);
    return lies.filter(({name, body, glow}) => { assert.equal(shown(body), shown(glow), name); return shown(body); }).map(({name}) => name);
  };
  // Forward in the hold there is only the hold. In the lobby above, the great cabin is behind its open door, or behind the visitor.
  assert.deepEqual(seen('hold', [14, 0], Math.PI / 2), ['hold']); assert.ok(seen('living', [9, 0], -Math.PI / 2).includes('cabin')); assert.ok(!seen('living', [9, 0], Math.PI / 2).includes('cabin'));
  const room: Record<string, string> = {cabin: '05', waist: '02', hold: '12', aloft: '04'}, met = new Set<string>();
  for (const surface of ['living', 'weather', 'hold']) for (let s = 3; s < 32; s += 2.7) for (const yaw of [0, 1.57, 3.14, 4.71]) {
    const here = seen(surface, [s, 0], yaw); assert.deepEqual(here, lies.filter(({name}) => decks.visible.includes(room[name])).map(({name}) => name), `${surface} ${s} ${yaw}`); met.add(here.join());
  }
  assert.ok(met.size > 4, [...met].join(' | '));
  // The reference picture, with every rule of what is in sight left out.
  assert.equal(seen('living', [3, 0], 0, 0, true).length, 4);
});

test('objects return on every boarding', t => {
  const buffers = deckBuffers(), before = structuredClone(buffers), lying = {stone: on('living', 4.4, 1.9), bell: on('hold', 14.5, 0)}, {view, visit, frames, stand} = visiting({...lying, rope: 'bag'});
  t.mock.method(console, 'warn', (text: unknown) => { assert.fail(String(text)); });
  frames(3); assert.equal(visit().offer, null);
  for (const boarding of [1, 2]) {
    // While she is put together no object of any place is drawn, and nothing is made ready.
    view.openingShip = {stage: 'preparing', metrics: {}, home: view.state}; frames(); view.openingShip.metrics.build = 0;
    const decks = createDecks(THREE, {buffers}), preview = aboard(decks), added: string[] = [], {scene} = decks, add = scene.add;
    scene.add = (...objects: THREE.Object3D[]) => { added.push(...objects.map(o => o.name)); return add.apply(scene, objects); };
    frames(2); assert.equal(decks.guest, null);
    view.openingShip.preview = preview; frames(2); assert.deepEqual(added.filter(name => name === 'warming' || name === 'memento-group'), [], 'not in a frame that builds');
    view.openingShip.stage = 'shrinking'; frames(); assert.equal(added.filter(name => name === 'warming').length, 1); assert.ok(!added.includes('memento-group'));
    frames(4); assert.equal(added.filter(name => name === 'memento-group').length, 2, `boarding ${boarding}`); assert.equal(added.filter(name => name === 'warming').length, 1, 'once');
    view.openingShip = null; view.shipPreview = preview; stand('living', 4.4, 1, lying.stone); frames(3);
    assert.equal(visit().offer?.id, 'stone'); assert.match(visit().describe(), /A lake stone lies here/); assert.equal(added.filter(name => name === 'memento-group').length, 2);
    // Taken down before the decks are.
    const gone: string[] = [], {dispose} = decks; decks.dispose = () => { gone.push(`${bodies(decks).length} left`); dispose.call(decks); };
    const freed = new Set<THREE.Material>(); for (const m of bodies(decks).map(finishOf)) m.addEventListener('dispose', () => freed.add(m));
    view.finishShip(); assert.deepEqual(gone, ['0 left']); assert.equal(freed.size, 2); assert.equal(decks.guest, null); assert.equal(view.shipPreview, null);
    frames(2); assert.equal(visit().offer, null); assert.deepEqual(visit().belongings.where.stone, lying.stone);
  }
  assert.deepEqual(buffers, before, 'the shared deck template is not changed');
});

test('a crossing cut short takes them down before the decks, and leaves the record alone', t => {
  const lying = {stone: on('living', 4.4, 1.9), rope: 'bag'}, {view, visit, frames} = visiting(lying), text = view.storage.getItem(MEMENTOS_KEY), {state: home} = view;
  t.mock.method(console, 'warn', (text: unknown) => { assert.fail(String(text)); });
  for (const laid of [0, 1]) {
    const decks = createDecks(THREE), left: number[] = [], {dispose} = decks; decks.dispose = () => { left.push(bodies(decks).length); dispose.call(decks); };
    view.openingShip = {stage: 'shrinking', metrics: {build: 0}, home, preview: aboard(decks)}; frames(1 + laid * 3);
    assert.equal(bodies(decks).length, laid, 'with nothing laid out yet, and with the stone there');
    view.finishShip(); assert.deepEqual(left, [0]); assert.equal(decks.guest, null); assert.equal(view.openingShip, null); assert.equal(view.state.place, 'cabin');
    frames(3); assert.equal(visit().offer, null); assert.equal(view.storage.getItem(MEMENTOS_KEY), text);
  }
});

test('it goes flat with the decks, and one that can’t be lit goes alone', t => {
  const decks = createDecks(THREE), {baked, shelf} = put(decks, 'stone', on('living', 4.4, 1.9)); put(decks, 'bell', on('living', 3, 0), shelf);
  const lit = bodies(decks).map(finishOf); assert.equal(new Set(lit).size, 2);
  for (const m of lit) { assert.match(m.customProgramCacheKey(), /-least-.*-ship-receivers$/); assert.ok(litShader(m).vertexShader.includes(leastSum.above.toFixed(4))); assert.ok(litShader(m).fragmentShader.includes('mirrorLamp')); }
  assert.deepEqual(lit.map(m => m.customProgramCacheKey().includes('-sheen-')), [false, true]); assert.ok(!lit[1].customProgramCacheKey().includes(`-sheen-${METAL.sheen.toFixed(3)}-`), 'her own brass');
  // A program of theirs that can't be made takes only them. See checkLight in space-view.ts.
  const {view, visit, frames} = visiting({stone: on('living', 4.4, 1.9), rope: 'bag'}); view.shipPreview = aboard(decks); frames(4); assert.equal(bodies(decks).length, 3);
  const warned: unknown[] = []; t.mock.method(console, 'warn', (text: unknown) => { warned.push(text); });
  view.renderer = {info: {programs: [{cacheKey: lit[0].customProgramCacheKey(), diagnostics: {runnable: false}}]}, properties: {get: () => ({})}};
  assert.ok(visit()); view.checkLight(decks); assert.equal(view.mementos, null); assert.equal(decks.lit, true); assert.equal(bodies(decks).length, 2); assert.equal(warned.length, 1);
  decks.guest = null; const {baked: other} = put(decks, 'stone', on('hold', 14.5, 0));
  const freed: string[] = []; for (const m of new Set(bodies(decks).filter(m => m.geometry === other.body).map(finishOf))) m.addEventListener('dispose', () => freed.push('lit'));
  decks.fallBack(); const flat = finishOf(required(bodies(decks).find(m => m.geometry === other.body), 'body')); assert.ok(flat instanceof THREE.MeshBasicMaterial && flat.vertexColors); assert.ok(freed.length > 0); assert.equal(baked.body.getAttribute('light').count > 0, true);
  // What is set down after that is flat from the first.
  const late = put(decks, 'bell', on('living', 3, 0)).baked; assert.ok(!finishOf(required(bodies(decks).find(m => m.geometry === late.body), 'late')).customProgramCacheKey().includes('interior-light'));
  decks.dispose();
});

test('it lies on the great cabin’s carpet, as high as that is drawn', t => {
  const decks = createDecks(THREE); t.after(() => decks.dispose());
  const top = (s: number, p: number) => { decks.scene.updateMatrixWorld(); const ray = new THREE.Raycaster(new THREE.Vector3(s, -2.3, -p), new THREE.Vector3(0, -1, 0)); return required(ray.intersectObjects(decks.scene.children.filter(o => o.userData.shipSurface === 'living'), false)[0], 'floor').point.y; };
  for (const [s, p] of [[3, 0], [1.6, 1.3], [5, -1.4]]) assert.ok(Math.abs(restHeight(on('living', s, p)) - top(s, p)) < 1e-5, `${s} ${p}`);
  assert.equal(restHeight(on('living', 9, 0)), DECKS.living.h); assert.equal(restHeight(on('living', 3, CARPET.p1 + .1)), DECKS.living.h);
  // With its edge or its fringe within the light round a thing, that would else be cut off along it.
  assert.equal(restHeight(on('living', 3, CARPET.p1 + .1), .2), CARPET.h); assert.equal(restHeight(on('living', CARPET.s1 + .2, 0), .2), CARPET.h);
  assert.equal(restHeight(on('hold', 3, 0)), DECKS.hold.h, 'the hold beneath has none');
});

test('nothing aboard, whatever is opened, worked or changed by the watch, stands where something may lie', t => {
  const CELL = .05, NEAR = .05, TALL = .25, steps = buildShipStudy(THREE, hullHalfWidth); let made = steps.next(); while (!made.done) made = steps.next();
  const study = made.value, decks = createDecks(THREE); t.after(() => { decks.dispose(); study.dispose(); });
  const reach = Math.ceil(NEAR / CELL), rest = new Map<string, boolean>(), wrong = new Set<string>();
  const rests = (surface: string, i: number, j: number) => { const key = `${surface}/${i}/${j}`, known = rest.get(key) ?? canRest(on(surface, i * CELL, j * CELL)); rest.set(key, known); return known; };
  const corners = [0, 1, 2].map(() => new THREE.Vector3()), p = new THREE.Vector3();
  const scan = (mesh: THREE.Mesh) => {
    const {index, attributes: {position}} = mesh.geometry; if (mesh.userData.shipSurface) return;
    mesh.updateMatrixWorld();
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      corners.forEach((c, k) => c.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld)); const [a, b, c] = corners, low = Math.min(a.y, b.y, c.y), high = Math.max(a.y, b.y, c.y);
      for (const {id: surface, h} of Object.values(DECKS)) {
        const top = surface === 'weather' ? h + .36 : h; if (high < h || low > top + TALL) continue;
        const n = Math.min(200, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / .05));
        for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
          p.set(0, 0, 0).addScaledVector(a, 1 - (u + v) / n).addScaledVector(b, u / n).addScaledVector(c, v / n); const s = p.x, q = -p.z, x = Math.round(s / CELL), y = Math.round(q / CELL); if (p.y < h || p.y > top + TALL) continue;
          for (let k = x - reach; k <= x + reach; k++) for (let l = y - reach; l <= y + reach; l++) if (Math.hypot(k * CELL - s, l * CELL - q) < NEAR && rests(surface, k, l)) { const up = p.y - restHeight(on(surface, k * CELL, l * CELL)); if (up > .001 && up < TALL) wrong.add(`${mesh.name} at ${surface} ${(k * CELL).toFixed(2)}, ${(l * CELL).toFixed(2)}`); }
        }
      }
    }
  };
  const meshes = (scene: THREE.Object3D) => { const found: THREE.Mesh[] = []; scene.traverse(o => { if (o instanceof THREE.Mesh) found.push(o); }); return found; };
  meshes(decks.scene).forEach(scan); meshes(study.scene).forEach(scan);
  // What moves, on its way and at its end. Whatever is put away is there all the same.
  const moving = meshes(decks.scene).filter(m => m.userData.shipPart && m.userData.shipPart !== 'detail');
  for (const k of [.5, 1]) {
    decks.update({motionSeconds: 9, calendar: {light: 1}, actions: {anchor: k, crates: [k, k, k], leaf: k, drawer: k, star: k, cover: k, tray: k, depth: 3, modelHelm: 1, stencil: 2, shutters: Array.from({length: 5}, () => 1 - k), chartAngle: 180 * k, watch: {peel: true, soundings: true, secured: true, rain: true, halo: true}}});
    moving.forEach(scan);
  }
  assert.deepEqual([...wrong], []);
});
