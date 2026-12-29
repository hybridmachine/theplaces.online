// What a visitor has found and carries, and where each thing is drawn, on shelves that only count.
import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import type {Baked} from '../public/space/mementos/models.ts';
import type {Turning} from '../public/space/mementos/look-down.ts';
import {MEMENTOS_KEY, MementoVisit, type Shelf} from '../public/space/mementos/visit.ts';
import type {Destination} from '../public/space/travel.ts';
import type {BrowserStorage} from '../public/visit-memory.ts';
import {required} from '../shared/guards.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import {MEMENTO_IDS, readBelongings, untouched, writeBelongings, type MementoId, type Spot} from '../shared/mementos.ts';
import {oakRoute} from '../shared/oak-rooms.ts';
import {restHeight, type Facing} from '../shared/resting.ts';
import {store} from './jigsaw-page.ts';

const memento = (id: MementoId) => required(MEMENTOS.find(m => m.id === id), id);
const toward = (from: Spot, to: Spot): Facing => ({...from, position: [...from.position], pitch: 0, yaw: Math.atan2(to.position[0] - from.position[0], to.position[1] - from.position[1])});
/** Standing where one arrives, turned to the thing. */
const before = (id: MementoId) => toward(memento(id).arrive, memento(id).home);
const OPEN: Facing = {place: 'yard', position: [20, 15], yaw: 1, pitch: 0}, ELSEWHERE: Facing = {place: 'yard', position: [10, 15], yaw: 1, pitch: 0};
const warningsOf = (t: TestContext) => { const warnings: unknown[] = []; t.mock.method(console, 'warn', (text: unknown) => { warnings.push(text); }); return warnings; };

interface Put {spot: Spot; baked: Baked}
/** A shelf that draws nothing and keeps a list of what is on it. */
function counter(fails: (spot: Spot, baked: Baked) => boolean = () => false) {
  const on: Put[] = [], shelf = {on, added: 0, removed: 0, gone: 0, add(baked: Baked, spot: Spot) {
    if (fails(spot, baked)) throw new Error('a broken model');
    const put = {spot, baked}; on.push(put); shelf.added++;
    return () => { on.splice(on.indexOf(put), 1); shelf.removed++; };
  }, dispose() { shelf.gone++; }} satisfies Shelf & Record<string, unknown>;
  return shelf;
}
const PLACES = ['yard', 'cabin', 'treehouse', 'ship'] as const;
function setUp({storage = store(), motion = false, closed = () => false, begins = () => true, shelves = {yard: counter(), cabin: counter(), treehouse: counter(), ship: counter()}}: {storage?: BrowserStorage | null;
  motion?: boolean; begins?: () => boolean; closed?: (to: Destination) => boolean; shelves?: Partial<Record<Spot['place'], ReturnType<typeof counter>>>} = {}) {
  let clock = 0;
  const went: Destination[] = [], cancelled: number[] = [];
  const gaze = {turning: null as Turning | null, eye: [0, 0, 0], turn(turning: Turning | null) { gaze.turning = turning; }, sight: () => ({eye: gaze.eye, fov: 60}), still: () => true, ask: (at: Facing) => gaze.turning && gaze.turning(at)};
  const visit = new MementoVisit({three: THREE, storage, gaze, motion: () => motion, clock: () => clock,
    travel: {canGo: to => !closed(to), go: to => { went.push(to); return begins(); }, cancel: () => { cancelled.push(clock); }}});
  for (const place of PLACES) { const shelf = shelves[place]; if (shelf) visit.shelf(place, shelf); }
  const look = (at: Facing | null, frames = 1) => { for (let i = 0; i < frames; i++) { clock += 33; visit.look(at); } };
  // Everything is drawn, one thing in a frame.
  look(null, 12);
  const where = (id: MementoId) => { const {spot} = required(PLACES.flatMap(p => shelves[p]?.on ?? []).find(put => put.spot === visit.belongings.where[id] || put.spot === memento(id).home || put.spot === memento(id).below), id); return spot; };
  const carry = (id: MementoId) => { look(before(id)); assert.ok(visit.take(id), `take ${id}`); };
  return {visit, gaze, look, carry, where, went, cancelled, storage, shelves, on: () => PLACES.map(p => shelves[p]?.on.length ?? 0)};
}
type Kit = ReturnType<typeof setUp>;
const saved = ({storage}: Kit) => { const text = storage?.getItem(MEMENTOS_KEY); return text ? readBelongings(JSON.parse(text)) : null; };
const HOMES = PLACES.map(place => MEMENTOS.filter(m => m.home.place === place).length);

test('an object is drawn only in the place it lies in', () => {
  const kit = setUp();
  assert.deepEqual(kit.on(), HOMES); assert.deepEqual(HOMES, [3, 3, 5, 1]);
  for (const place of PLACES) assert.ok(kit.shelves[place]?.on.every(put => put.spot.place === place));
  kit.carry('candlestick'); assert.deepEqual(kit.on(), [3, 2, 5, 1]);
  assert.ok(kit.visit.setDown('candlestick', OPEN)); assert.deepEqual(kit.on(), [4, 2, 5, 1], 'at once');
  kit.look(OPEN, 20); assert.deepEqual(kit.on(), [4, 2, 5, 1], 'and only once');
  // A place that is torn down takes its things with it, and has them again when it is back.
  const {yard} = kit.shelves; assert.ok(yard);
  kit.visit.shelf('yard', null); assert.deepEqual([yard.on.length, yard.gone], [0, 1]);
  kit.look(OPEN, 5); assert.equal(kit.visit.offer, null, 'nothing lies in a place that isn’t there');
  const again = counter(); kit.visit.shelf('yard', again); assert.equal(again.on.length, 0, 'not in the frame that made it');
  kit.look(null); assert.equal(again.on.length, 1); kit.look(null, 5); assert.equal(again.on.length, 4);
  kit.visit.dispose(); assert.deepEqual([again.on.length, again.gone], [0, 1]);
});

test('taking one removes it, marks it found and saves at once', () => {
  const kit = setUp(), {visit} = kit;
  assert.deepEqual([visit.everFound, visit.offer, saved(kit)], [false, null, null]);
  assert.equal(visit.take('stone'), false, 'it isn’t in reach');
  kit.look(before('stone')); assert.deepEqual(visit.offer, {id: 'stone', name: 'lake stone', goTo: null});
  assert.equal(visit.take('bell'), false, 'nor is that');
  assert.equal(visit.take('stone'), true);
  assert.deepEqual([visit.everFound, visit.offer, visit.belongings.where.stone, kit.on()[0]], [true, null, 'bag', 2]);
  assert.deepEqual(saved(kit), visit.belongings);
  assert.equal(visit.take('stone'), false, 'a second press');
  kit.look(before('stone'), 5); assert.equal(visit.offer, null); assert.equal(kit.on()[0], 2);
});

test('a thing rises for a third of a second as it is taken, for the eye alone', () => {
  const kit = setUp({motion: true}), {visit} = kit, yard = required(kit.shelves.yard, 'yard');
  kit.look(before('stone'));
  const {baked} = required(yard.on.find(put => put.spot === memento('stone').home), 'stone');
  const low = () => { baked.body.computeBoundingBox(); return required(baked.body.boundingBox, 'box').min.y; }, from = low();
  assert.ok(visit.take('stone'));
  assert.deepEqual([visit.offer, visit.belongings.where.stone, visit.take('stone')], [null, 'bag', false]);
  assert.deepEqual(saved(kit), visit.belongings, 'saved before it has moved');
  let last = from;
  for (let i = 0; i < 8; i++) { kit.look(before('stone')); assert.ok(low() > last, 'up'); last = low(); assert.equal(yard.on.length, 3); }
  assert.ok(last - from > .25 && last - from < .4);
  kit.look(before('stone'), 2); assert.equal(yard.on.length, 2);
  // Set down again while it still rises, it lies there and the other goes.
  kit.look(before('brush')); visit.take('brush'); assert.ok(visit.setDown('brush', OPEN)); assert.equal(yard.on.length, 3); kit.look(OPEN, 12); assert.equal(yard.on.length, 2);
});

test('at home it offers no journey; away from home it does; at home again it does not', () => {
  const kit = setUp(), {visit} = kit;
  kit.look(before('stone')); assert.equal(visit.offer?.goTo, null);
  visit.go('stone'); assert.deepEqual(kit.went, []);
  visit.take('stone'); assert.ok(visit.setDown('stone', OPEN));
  assert.equal(visit.offer, null, 'they haven’t turned to it yet');
  kit.look(OPEN); assert.deepEqual(visit.offer, {id: 'stone', name: 'lake stone', goTo: 'the water\'s edge'});
  visit.go('bell'); assert.deepEqual(kit.went, []);
  visit.go('stone'); assert.deepEqual(kit.went, [memento('stone').arrive]);
  assert.equal(typeof visit.belongings.where.stone, 'object', 'it stays where it was');
  kit.look(null); assert.equal(visit.offer, null); visit.go('stone'); assert.equal(kit.went.length, 1);
  // Taken up again while its place is made ready, it leads nowhere.
  kit.look(OPEN); const before_ = kit.cancelled.length; visit.take('stone'); assert.equal(kit.cancelled.length, before_ + 1);
  assert.ok(visit.setDown('stone', before('stone')));
  kit.look(before('stone')); assert.deepEqual(visit.offer, {id: 'stone', name: 'lake stone', goTo: null});
});

test('a place that is switched off or failed is not offered, but its object can be taken', () => {
  let closed = true;
  const kit = setUp({closed: to => closed && to.place === 'ship'}), {visit} = kit;
  kit.carry('rope'); visit.setDown('rope', OPEN); kit.look(OPEN);
  assert.deepEqual(visit.offer, {id: 'rope', name: 'knotted rope', goTo: null}); visit.go('rope'); assert.deepEqual(kit.went, []);
  closed = false; kit.look(OPEN); assert.equal(visit.offer.goTo, 'the Celestial');
  closed = true; kit.look(OPEN); assert.ok(visit.take('rope'));
});

test('set down near home, it goes back to its exact spot', () => {
  const kit = setUp(), {visit} = kit, near = before('stone');
  const far: Facing = {...near, position: [near.position[0], near.position[1] + 1.5]};
  assert.equal(visit.canPutBack('stone', near), false, 'it is there');
  kit.carry('stone');
  assert.equal(visit.canPutBack('stone', near), true); assert.equal(visit.canPutBack('stone', far), false); assert.equal(visit.canPutBack('bell', near), false);
  assert.equal(visit.setDown('bell', near), false, 'it isn’t in the bag');
  assert.ok(visit.setDown('stone', near));
  assert.equal(visit.belongings.where.stone, 'home'); assert.ok(kit.shelves.yard?.on.some(put => put.spot === memento('stone').home));
  assert.deepEqual(visit.belongings.found, ['stone'], 'still found');
});

test('something set down keeps clear of the others, and of the homes of those that are away', () => {
  const kit = setUp(), {visit} = kit, gap = (a: Spot, b: Spot) => Math.hypot(a.position[0] - b.position[0], a.position[1] - b.position[1]);
  kit.carry('brush'); kit.carry('stone');
  // Facing the paintbrush's empty place from as far off as one sets a thing down.
  const [x, y] = memento('brush').home.position, at: Facing = {place: 'yard', position: [x, y - .7], yaw: 0, pitch: 0};
  const spot = visit.place(at); assert.ok(typeof spot === 'object'); assert.ok(gap(spot, memento('brush').home) >= .25);
  assert.ok(visit.setDown('stone', at)); assert.deepEqual(visit.belongings.where.stone, spot);
  const next = visit.place(at); assert.ok(typeof next === 'object'); assert.ok(gap(next, spot) >= .25 && gap(next, memento('brush').home) >= .25);
  assert.equal(visit.place({place: 'yard', surface: 'stair', position: [2, 2], yaw: 0, pitch: 0}), 'stair');
  assert.equal(visit.place({place: 'cabin', floor: 0, position: [-50, 0], yaw: 0, pitch: 0}), 'full');
  assert.equal(visit.setDown('brush', {place: 'yard', surface: 'stair', position: [2, 2], yaw: 0, pitch: 0}), false); assert.equal(visit.belongings.where.brush, 'bag');
});

test('without its table a thing is put back from wherever it can be picked up, and from nowhere else', () => {
  const kit = setUp(), {visit} = kit, {home, below} = memento('bell'), floor = required(below, 'below');
  visit.shelf('treehouse', required(kit.shelves.treehouse, 'treehouse'), [required(home.on, 'table')]); kit.look(null, 12);
  const beside = toward({...floor, position: [1.8, -2]}, floor), beyond = toward({...floor, position: [5.9, -1.86]}, floor);
  kit.look(beside); assert.ok(visit.take('bell'));
  assert.equal(visit.canPutBack('bell', beside), true); assert.equal(visit.canPutBack('bell', beyond), false, 'only the missing table is near');
  assert.ok(visit.setDown('bell', beside)); assert.equal(visit.belongings.where.bell, 'home');
});

test('furniture that is missing puts the object on the floor below', () => {
  const kit = setUp(), {visit} = kit, cabin = required(kit.shelves.cabin, 'cabin'), {home, below} = memento('candlestick');
  const height = () => { const {baked} = required(cabin.on.find(put => [home, below].includes(put.spot)), 'candlestick'); baked.body.computeBoundingBox(); return baked.body.boundingBox?.min.y ?? NaN; };
  const high = height(); assert.ok(kit.where('candlestick') === home);
  visit.shelf('cabin', cabin, ['low-table']); kit.look(null, 2);
  assert.equal(kit.where('candlestick'), below); assert.ok(high - height() > .3); assert.equal(cabin.on.length, 3); assert.equal(cabin.gone, 0);
  // It is still at home there: found from the floor, and leading nowhere.
  kit.look(toward(memento('candlestick').arrive, required(below, 'below'))); assert.deepEqual(visit.offer, {id: 'candlestick', name: 'brass candlestick', goTo: null}); assert.ok(visit.take('candlestick'));
});

test('damaged belongings start again at home; a later version means no objects and no writes', () => {
  const damaged = store(); damaged.setItem(MEMENTOS_KEY, '{"version":1,"found":7}');
  const kit = setUp({storage: damaged});
  assert.deepEqual(kit.visit.belongings, untouched); assert.deepEqual([kit.visit.absent, kit.on()], [false, HOMES]);
  assert.equal(damaged.getItem(`${MEMENTOS_KEY}:unreadable`), '{"version":1,"found":7}'); kit.carry('stone'); assert.deepEqual(saved(kit), kit.visit.belongings);

  const later = store(), text = JSON.stringify({version: 2, found: ['stone'], where: {stone: 'pocket'}}); later.setItem(MEMENTOS_KEY, text);
  const writes: string[] = [], none = setUp({storage: {getItem: k => later.getItem(k), setItem: k => { writes.push(k); }, removeItem: k => { writes.push(k); }}}), {visit} = none;
  assert.deepEqual([visit.absent, visit.everFound, none.on()], [true, false, [0, 0, 0, 0]]);
  none.look(before('stone'), 3);
  assert.deepEqual([visit.offer, visit.take('stone'), visit.setDown('stone', OPEN), visit.place(OPEN), visit.canPutBack('stone', before('stone')), visit.describe()], [null, false, false, 'full', false, '']);
  visit.restart(); visit.storageChanged(MEMENTOS_KEY); visit.dispose();
  assert.deepEqual(writes, []); assert.equal(later.getItem(MEMENTOS_KEY), text);
});

test('an object whose spot is gone is in the bag', () => {
  const storage = store(), where = {bell: {place: 'yard', position: [21, 7], yaw: 0}, stone: {place: 'yard', position: [20, 15], yaw: 0}};
  const text = JSON.stringify({version: 1, found: ['bell', 'stone'], where}); storage.setItem(MEMENTOS_KEY, text);
  const {visit} = setUp({storage});
  assert.equal(visit.belongings.where.bell, 'bag', 'the cottage stands there'); assert.deepEqual(visit.belongings.where.stone, where.stone);
  assert.equal(storage.getItem(MEMENTOS_KEY), text, 'nothing is written until something is done');
});

test('a change in another tab moves the drawing', () => {
  const storage = store(), here = setUp({storage}), there = setUp({storage});
  there.carry('stone'); assert.ok(there.visit.setDown('stone', OPEN));
  here.visit.storageChanged('something else'); here.visit.storageChanged(null); assert.equal(here.where('stone'), memento('stone').home);
  here.visit.storageChanged(MEMENTOS_KEY); assert.equal(here.on()[0], 2, 'gone from there');
  here.look(OPEN); assert.equal(here.on()[0], 3); assert.deepEqual(here.where('stone'), there.visit.belongings.where.stone); assert.equal(here.visit.offer?.goTo, 'the water\'s edge');
  // What hasn't moved is not drawn again.
  const {added} = required(here.shelves.yard, 'yard'); there.look(OPEN); there.visit.take('stone'); here.visit.storageChanged(MEMENTOS_KEY); here.look(null, 5); assert.equal(here.shelves.yard?.added, added);
  assert.deepEqual(here.visit.belongings, there.visit.belongings);
});

test('what another tab has just taken is not taken here too', () => {
  const storage = store(), here = setUp({storage}), there = setUp({storage});
  here.look(before('stone')); there.look(before('stone')); assert.ok(there.visit.take('stone'));
  assert.equal(here.visit.take('stone'), false); assert.deepEqual(here.visit.belongings, there.visit.belongings); assert.equal(here.visit.offer, null); assert.equal(here.on()[0], 2);
  // It was in this tab's bag: the other has set it down since, and this one doesn't put it somewhere else as well.
  assert.ok(there.visit.setDown('stone', OPEN)); assert.equal(here.visit.setDown('stone', ELSEWHERE), false);
  assert.deepEqual(here.visit.belongings.where.stone, there.visit.belongings.where.stone);
  // And one of its own changes goes through after that.
  here.look(before('brush')); assert.ok(here.visit.take('brush')); there.visit.storageChanged(MEMENTOS_KEY); assert.equal(there.visit.belongings.where.brush, 'bag');
});

test('starting again puts everything home, even past another tab’s change', () => {
  const storage = store(), here = setUp({storage}), there = setUp({storage});
  here.carry('stone'); there.visit.storageChanged(MEMENTOS_KEY); there.carry('bell');
  here.visit.restart(); assert.deepEqual([here.visit.belongings, here.visit.everFound, saved(here)], [untouched, false, untouched]);
  here.look(null, 12); assert.deepEqual(here.on(), HOMES);
  there.visit.storageChanged(MEMENTOS_KEY); assert.deepEqual(there.visit.belongings, untouched);
});

test('starting again says whether it will last', () => {
  const kit = setUp(); kit.carry('stone'); assert.equal(kit.visit.restart(), true);
  // Storage that comes to refuse, with the stone in the bag on its record.
  const full = store(), refusing = {getItem: (k: string) => full.getItem(k), setItem(k: string, v: string) { if (refused) throw new Error('full'); full.setItem(k, v); }, removeItem: (k: string) => full.removeItem(k)}; let refused = false;
  const late = setUp({storage: refusing}); late.carry('stone'); refused = true; assert.equal(late.visit.restart(), false); assert.deepEqual(late.visit.belongings, untouched, 'it is so for the visit'); assert.match(full.getItem(MEMENTOS_KEY) ?? '', /"stone":"bag"/);
  assert.equal(setUp({storage: null}).visit.restart(), false);
});

test('without storage, or with storage that throws, everything works for the visit', () => {
  const refuse = () => { throw new Error('blocked'); }, full = store();
  for (const storage of [null, {getItem: refuse, setItem: refuse, removeItem: refuse}, {getItem: (k: string) => full.getItem(k), setItem: refuse, removeItem: refuse}]) {
    const kit = setUp({storage}), {visit} = kit;
    kit.carry('stone'); assert.ok(visit.setDown('stone', OPEN)); kit.look(OPEN); assert.equal(visit.offer?.goTo, 'the water\'s edge');
    assert.ok(visit.take('stone')); assert.ok(visit.setDown('stone', before('stone'))); visit.restart(); assert.deepEqual(visit.belongings, untouched);
  }
  // Storage cleared under it, by hand or by the browser: what this visit knows is kept again at its next change.
  const kit = setUp(); kit.carry('stone'); kit.storage?.removeItem(MEMENTOS_KEY); kit.visit.storageChanged(MEMENTOS_KEY); assert.equal(kit.visit.belongings.where.stone, 'bag');
  kit.carry('brush'); assert.deepEqual(saved(kit), kit.visit.belongings); assert.equal(saved(kit)?.where.stone, 'bag');
});

test('one model that throws leaves the others, and that one can still be taken', t => {
  const warnings = warningsOf(t), {home} = memento('stone');
  const kit = setUp({shelves: {yard: counter(spot => spot === home || spot === memento('brush').home)}}), {visit} = kit;
  assert.equal(kit.on()[0], 1); assert.equal(warnings.length, 1);
  kit.look(before('stone'), 3); assert.equal(kit.shelves.yard?.added, 1, 'not tried every frame'); assert.equal(warnings.length, 1);
  assert.equal(visit.offer?.id, 'stone'); assert.equal(visit.describe(), '', 'it isn’t seen'); assert.ok(visit.take('stone'));
  assert.ok(visit.setDown('stone', OPEN)); assert.equal(kit.on()[0], 2);
});

test('one that a shelf won’t take leaves none of its geometry behind', t => {
  warningsOf(t);
  const {home} = memento('stone'), freed: string[] = [];
  const kit = setUp({shelves: {yard: counter((spot, {body, glow}) => {
    if (spot !== home) return false;
    body.addEventListener('dispose', () => { freed.push('body'); }); glow.addEventListener('dispose', () => { freed.push('glow'); });
    return true;
  })}});
  assert.deepEqual(freed, ['body', 'glow']);
  kit.visit.dispose(); assert.deepEqual(freed, ['body', 'glow'], 'and once');
});

test('the words name what is drawn and near, with its sparks as they are', () => {
  const kit = setUp({motion: true}), {visit} = kit;
  kit.look(before('stone')); assert.equal(visit.describe(), 'A lake stone lies here, with sparks drifting round it.');
  kit.look(OPEN); assert.equal(visit.describe(), ''); kit.look(null); assert.equal(visit.describe(), '');
  kit.look(before('glasses')); assert.equal(visit.describe(), 'A pair of reading glasses lies here, with sparks drifting round it.');
  const still = setUp(); still.look(before('stone')); assert.equal(still.visit.describe(), 'A lake stone lies here, with sparks round it.');
});

test('a tap on a thing on furniture leads to where it is reached from', () => {
  const {visit, look} = setUp(), {home, arrive} = memento('seeds'), top = restHeight(home) + required(home.height, 'height'), eye = new THREE.Vector3(arrive.position[0], restHeight(arrive) + 1.6, -arrive.position[1]);
  const at = (spot: Spot, height: number) => new THREE.Ray(eye, new THREE.Vector3(spot.position[0], height, -spot.position[1]).sub(eye).normalize());
  look(before('seeds'));
  const ray = at(home, top), far = () => Infinity, to = visit.tapped(ray, far);
  assert.deepEqual(to?.point, arrive.position); assert.ok(Math.abs((to?.face ?? NaN) - before('seeds').yaw) < 1e-9);
  assert.equal(visit.tapped(ray, () => .5), null, 'something stands in front of it');
  assert.equal(visit.tapped(at(memento('stone').home, .1), far), null, 'what lies on the ground is walked to by the ground');
  look({place: 'cabin', floor: 0, position: [3, 3], yaw: 0, pitch: 0}); assert.equal(visit.tapped(ray, far), null, 'in the yard, not here');
});

test('a tap on a thing on another storey never leads along this one', () => {
  const {visit, look} = setUp(), far = () => Infinity;
  const down = (id: MementoId) => { const {home} = memento(id), [x, y] = home.position; return new THREE.Ray(new THREE.Vector3(x, restHeight(home) + required(home.height, 'height') + 3, -y), new THREE.Vector3(0, -1, 0)); };
  // The crossing is right above the bell's table.
  const from = (surface: string, position: number[]) => ({surface, position, yaw: 0, pitch: 0}), crossing = from('crossing', [4.12, -2.7]), {arrive} = memento('bell');
  look({place: 'treehouse', ...crossing});
  const bell = required(visit.tapped(down('bell'), far), 'bell');
  assert.equal(bell.height, restHeight(arrive));
  assert.equal(oakRoute(crossing, {...bell, point: [...bell.point]}), null);
  assert.ok(oakRoute(from('02', [4.12, -3.5]), {...bell, point: [...bell.point]}), 'from the hall itself it does');
  // The compass is upstairs, over floor that is just as good to stand on.
  const cabin = (floor: number): Facing => ({place: 'cabin', floor, position: [6.11, 10.2], yaw: 0, pitch: 0});
  look(cabin(0)); assert.equal(visit.tapped(down('compass'), far), null);
  look(cabin(1)); assert.equal(visit.tapped(down('compass'), far)?.height, restHeight(memento('compass').arrive));
});

test('twelve things taken about for a while are each in one place, and on one shelf', () => {
  const kit = setUp(), {visit} = kit;
  let seed = 7; const pick = <T>(list: readonly T[]) => { seed = seed * 48271 % 2147483647; return list[seed % list.length]; };
  const poses = [OPEN, ELSEWHERE, ...MEMENTO_IDS.map(before)];
  for (let i = 0; i < 400; i++) {
    const at = pick(poses); kit.look(at, 2);
    if (visit.offer && pick([0, 1])) visit.take(visit.offer.id); else visit.setDown(pick(MEMENTO_IDS), at);
    const bag = MEMENTO_IDS.filter(id => visit.belongings.where[id] === 'bag').length;
    kit.look(null, 2); assert.equal(kit.on().reduce((a, b) => a + b), 12 - bag);
    assert.deepEqual(saved(kit) ?? untouched, visit.belongings);
  }
  assert.ok(JSON.stringify(writeBelongings(visit.belongings)).length < 2048);
});

const CABIN: Facing = {place: 'cabin', floor: 0, position: [9, 3], yaw: 0, pitch: 0};
test('nothing is set down in a place that has no shelf', () => {
  const kit = setUp({shelves: {yard: counter()}}), {visit} = kit;
  kit.carry('stone'); kit.look(CABIN);
  assert.equal(visit.place(CABIN), 'full'); assert.equal(visit.setDown('stone', CABIN), false);
  assert.equal(visit.belongings.where.stone, 'bag'); assert.equal(saved(kit)?.where.stone, 'bag');
  visit.shelf('cabin', counter()); assert.equal(typeof visit.place(CABIN), 'object'); assert.ok(visit.setDown('stone', CABIN));
  kit.look(CABIN); assert.equal(visit.offer?.id, 'stone', 'and there it can be taken again'); visit.take('stone');
  // Its own place is no exception.
  const near = before('stone'); kit.look(near); assert.ok(visit.canPutBack('stone', near));
  visit.shelf('yard', null); assert.equal(visit.canPutBack('stone', near), false); assert.equal(visit.setDown('stone', near), false); assert.equal(visit.belongings.where.stone, 'bag');
});

test('nothing is set down while nothing may be offered', () => {
  const kit = setUp(), {visit} = kit, near = before('stone');
  kit.carry('stone'); kit.look(null);
  assert.deepEqual([visit.place(OPEN), visit.canPutBack('stone', near), visit.setDown('stone', OPEN), visit.setDown('stone', near)], ['full', false, false, false]);
  assert.equal(visit.belongings.where.stone, 'bag'); kit.look(OPEN); assert.ok(visit.setDown('stone', OPEN));
});

test('a later version’s record found on saving ends the visit’s objects, and refused storage does not', () => {
  const later = JSON.stringify({version: 2, found: ['stone'], where: {}});
  const acts: ((kit: Kit) => unknown)[] = [({visit}) => visit.take('brush'), ({visit}) => visit.setDown('stone', before('brush')), ({visit}) => visit.restart()];
  for (const act of acts) {
    const kit = setUp(), {visit} = kit; kit.carry('stone'); kit.look(before('brush'));
    kit.storage?.setItem(MEMENTOS_KEY, later);
    assert.ok(!act(kit), 'nothing is done'); assert.equal(visit.absent, true); assert.equal(visit.offer, null); assert.deepEqual(kit.on(), [0, 0, 0, 0]);
    kit.look(before('brush'), 3); assert.deepEqual([visit.offer, visit.take('brush'), kit.on()], [null, false, [0, 0, 0, 0]]); assert.equal(kit.storage?.getItem(MEMENTOS_KEY), later);
  }
});

test('taking something ends only the journey it began', () => {
  const kit = setUp(), {visit} = kit, [x, y] = OPEN.position;
  kit.carry('stone'); visit.setDown('stone', OPEN); kit.look(OPEN); visit.go('stone'); assert.equal(kit.went.length, 1);
  kit.look(before('brush')); assert.ok(visit.take('brush')); assert.equal(kit.cancelled.length, 0);
  kit.look(OPEN); assert.ok(visit.take('stone')); assert.equal(kit.cancelled.length, 1);
  // A press that begins nothing, since another journey is under way, does not take it over.
  let idle = true; const busy = setUp({begins: () => idle}), second: Facing = {place: 'yard', position: [x - 8, y], yaw: 1, pitch: 0};
  busy.carry('stone'); busy.visit.setDown('stone', OPEN); busy.carry('brush'); busy.look(second); assert.ok(busy.visit.setDown('brush', second));
  busy.look(OPEN); busy.visit.go('stone'); idle = false;
  busy.look(second); busy.visit.go('brush'); assert.ok(busy.visit.take('brush')); assert.equal(busy.cancelled.length, 0);
  busy.look(OPEN); assert.ok(busy.visit.take('stone')); assert.equal(busy.cancelled.length, 1);
});

test('one that cannot be taken away does not keep the rest', () => {
  const stuck = () => {
    const shelf = counter(), {add} = shelf;
    return Object.assign(shelf, {add(baked: Baked, spot: Spot) { const remove = add(baked, spot); return () => { remove(); if (spot === memento('brush').home) throw new Error('stuck'); }; }});
  };
  const kit = setUp({shelves: {yard: stuck(), cabin: counter()}}), {yard, cabin} = kit.shelves;
  assert.throws(() => kit.visit.dispose(), /stuck/); assert.deepEqual([yard?.on.length, yard?.gone, cabin?.on.length, cabin?.gone], [0, 1, 0, 1]); assert.equal(kit.visit.offer, null);
  const again = setUp({shelves: {yard: stuck()}});
  assert.throws(() => again.visit.shelf('yard', null), /stuck/); assert.deepEqual([again.shelves.yard?.on.length, again.shelves.yard?.gone], [0, 1]);
  again.look(before('stone')); assert.equal(again.visit.offer, null, 'the place is gone all the same');
  // Something of each sort lost at once: what lay there, and what was still rising.
  const rising = setUp({motion: true, shelves: {yard: stuck()}}); rising.look(before('brush')); rising.visit.take('brush');
  assert.throws(() => rising.visit.shelf('yard', null), /stuck/); assert.deepEqual([rising.shelves.yard?.on.length, rising.shelves.yard?.gone], [0, 1]);
});

test('what lies on a thing that isn’t there yet is neither drawn nor offered, and then it is', () => {
  let ready = false;
  const cabin = Object.assign(counter(), {ready: (spot: Spot & {on?: string}) => !spot.on || ready}), kit = setUp({shelves: {yard: counter(), cabin}}), {visit} = kit;
  kit.look(before('candlestick'), 5); assert.deepEqual([cabin.on.length, visit.offer, visit.take('candlestick'), visit.describe()], [0, null, false, '']);
  kit.carry('stone'); assert.ok(visit.setDown('stone', before('glasses'))); kit.look(before('glasses')); assert.equal(cabin.on.length, 1, 'the floor is there');
  ready = true; kit.look(before('candlestick'), 3); assert.equal(cabin.on.length, 4); assert.equal(visit.offer?.id, 'candlestick');
  // It turns out that the table is not there after all.
  visit.shelf('cabin', cabin, ['low-table']); kit.look(before('candlestick'));
  assert.ok(cabin.on.some(put => put.spot === memento('candlestick').below)); assert.equal(cabin.on.length, 4); assert.equal(cabin.gone, 0);
  kit.look(toward(memento('candlestick').arrive, required(memento('candlestick').below, 'below'))); assert.equal(visit.offer?.id, 'candlestick');
});

test('nothing is made in a frame that has made something else', () => {
  const yard = counter(); let busy = true, tended = 0;
  const visit: MementoVisit = new MementoVisit({three: THREE, motion: () => false, travel: {canGo: () => true, go: () => true, cancel() {}}, tend: () => { tended++; return busy; }});
  visit.shelf('yard', yard); visit.look(null); visit.look(null); assert.deepEqual([yard.on.length, tended], [0, 2]);
  const at = before('stone'); visit.look(at); assert.deepEqual([visit.offer, visit.take('stone')], [null, false], 'nor is it offered before it is seen');
  busy = false; for (let n = 0; n < 3 && !visit.offer; n++) { assert.ok(!yard.on.some(put => put.spot === memento('stone').home)); visit.look(at); }
  assert.ok(yard.on.some(put => put.spot === memento('stone').home)); assert.equal(visit.offer?.id, 'stone', 'and then at once'); assert.ok(visit.take('stone'));
  // Set down while something is being built, it comes with the next frame that has time.
  busy = true; visit.look(OPEN); const on = yard.on.length; assert.ok(visit.setDown('stone', OPEN)); visit.look(OPEN); assert.deepEqual([yard.on.length, visit.offer], [on, null]);
  busy = false; for (let n = 0; n < 3; n++) visit.look(OPEN); assert.equal(yard.on.length, 3); assert.equal(visit.offer?.id, 'stone');
});

// ——— Looking down at it ———

const PAGE = {width: 1200, height: 800, covered: []};
/** The eye of someone standing in the yard, in the axes things are drawn in. */
const eyeOf = ({position: [x, y]}: Facing) => [x, restHeight({place: 'yard', position: [x, y], yaw: 0}) + 1.6, -y];

test('what is set down on a press is looked at, and nothing else is', () => {
  const kit = setUp(), {visit, gaze} = kit; kit.carry('stone'); assert.equal(gaze.turning, null, 'a pick up');
  kit.look(OPEN); gaze.eye = eyeOf(OPEN); assert.ok(visit.setDown('stone', OPEN)); kit.look(OPEN, 3); assert.equal(gaze.turning, null, 'only when the page asks');
  visit.show('stone', PAGE); const by = gaze.ask(OPEN); assert.ok(by && by[1] < -.3 && Math.abs(by[0]) < 1e-9, 'down, and not to the side'); assert.equal(gaze.ask(OPEN), null, 'once');
  // Another tab takes it and sets it down again, and a later visit finds it there.
  gaze.turning = null; const other = setUp({storage: kit.storage}); other.look(OPEN); assert.ok(other.visit.take('stone') && other.visit.setDown('stone', ELSEWHERE));
  visit.storageChanged(MEMENTOS_KEY); kit.look(ELSEWHERE, 3); assert.ok(visit.offer); assert.equal(gaze.turning, null);
  const later = setUp({storage: kit.storage}); later.look(ELSEWHERE, 5); assert.ok(later.visit.offer); assert.equal(later.gaze.turning, null);
});

test('one that is still to be drawn is waited for, and one that can’t be, or has gone again, is left', t => {
  const {visit, gaze, look, carry} = setUp(); carry('stone'); look(OPEN); gaze.eye = eyeOf(OPEN);
  let ready = false; visit.shelf('yard', Object.assign(counter(), {ready: () => ready})); assert.ok(visit.setDown('stone', OPEN));
  visit.show('stone', PAGE); assert.deepEqual(gaze.ask(OPEN), [0, 0]); ready = true; look(OPEN, 6); const by = gaze.ask(OPEN); assert.ok(by && by[1] < -.3);
  look(OPEN); assert.ok(visit.take('stone')); visit.show('stone', PAGE); assert.equal(gaze.ask(OPEN), null, 'it is in the bag');
  const warnings = warningsOf(t), broken = setUp({shelves: {yard: counter(spot => spot.position[0] > 19)}}); broken.carry('stone'); broken.look(OPEN); assert.ok(broken.visit.setDown('stone', OPEN));
  broken.visit.show('stone', PAGE); assert.ok(broken.gaze.turning); assert.equal(broken.gaze.ask(OPEN), null); assert.equal(warnings.length, 1, 'that it can’t be drawn'); assert.equal(typeof broken.visit.belongings.where.stone, 'object');
});

test('one still to be drawn is no longer waited for once a later version has the record', () => {
  const kit = setUp(), {visit, gaze, look} = kit; kit.carry('stone'); look(OPEN); gaze.eye = eyeOf(OPEN); visit.shelf('yard', Object.assign(counter(), {ready: () => false}));
  assert.ok(visit.setDown('stone', OPEN)); visit.show('stone', PAGE); assert.deepEqual(gaze.ask(OPEN), [0, 0]);
  kit.storage?.setItem(MEMENTOS_KEY, JSON.stringify({version: 2})); visit.storageChanged(MEMENTOS_KEY); assert.equal(visit.absent, true); assert.equal(visit.everFound, false, 'the page has nothing of theirs to speak of now'); assert.equal(gaze.ask(OPEN), null);
});

test('put back, it is looked at only from where its home is roughly ahead', () => {
  const kit = setUp(), {visit, gaze} = kit, near = before('stone'), aside = {...near, yaw: near.yaw + 1.3}; kit.carry('stone'); gaze.eye = eyeOf(near);
  assert.ok(visit.setDown('stone', near)); visit.show('stone', PAGE); const by = gaze.ask(near); assert.ok(by && by[1] < 0);
  gaze.turning = null; kit.carry('stone'); kit.look(aside); assert.ok(visit.setDown('stone', aside)); assert.equal(visit.belongings.where.stone, 'home');
  visit.show('stone', PAGE); assert.ok(gaze.turning); assert.equal(gaze.ask(aside), null, 'it never turns them round');
});

test('Pick up and Go end it', () => {
  for (const act of ['take', 'go'] as const) {
    const {visit, gaze, look, carry} = setUp(); carry('stone'); look(OPEN); visit.setDown('stone', OPEN); look(OPEN); visit.show('stone', PAGE); assert.ok(gaze.turning);
    visit[act]('stone'); assert.equal(gaze.turning, null, act);
  }
});

test('what would be offered is told before it is in reach', () => {
  const {visit, look, carry} = setUp(); carry('stone'); assert.deepEqual(visit.offerOf('stone'), {id: 'stone', name: 'lake stone', goTo: null}); look(OPEN); assert.ok(visit.setDown('stone', OPEN));
  look({...OPEN, yaw: OPEN.yaw + Math.PI}); assert.equal(visit.offer, null); assert.deepEqual(visit.offerOf('stone'), {id: 'stone', name: 'lake stone', goTo: 'the water\'s edge'});
});

test('the ways between places are wanted when something comes to be offered, and when it is picked up, but not in every frame', () => {
  let wanted = 0;
  const visit = new MementoVisit({three: THREE, storage: store(), travel: {canGo: () => false, go: () => false, cancel() {}, wanted() { wanted++; }}}); visit.shelf('yard', counter());
  const look = (at: Facing | null, frames = 20) => { for (let i = 0; i < frames; i++) visit.look(at); return wanted; };
  assert.equal(look(OPEN), 0, 'nothing is in reach'); assert.equal(look(before('stone')), 1); assert.equal(look(before('stone')), 1, 'however long they stand there');
  assert.equal(look(null), 1); assert.equal(look(before('stone')), 2, 'once more on coming back');
  assert.ok(visit.take('stone')); assert.equal(wanted, 3); assert.equal(look(OPEN), 3); assert.ok(visit.setDown('stone', OPEN)); assert.equal(look(OPEN), 4);
  assert.equal(visit.take('bell'), false); assert.equal(wanted, 4, 'nor for what was not picked up');
});
