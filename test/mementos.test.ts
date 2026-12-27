import test from 'node:test';
import assert from 'node:assert/strict';
import {MEMENTO_IDS, leads, pickUp, putBack, readBelongings, setDown, untouched, writeBelongings, type Belongings, type MementoId, type Spot} from '../shared/mementos.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import {KeptRecord} from '../public/kept-record.ts';
import {KINDS} from '../shared/furniture.ts';
import {LAKESIDE_INTERIOR} from '../shared/lakeside-interior.ts';
import {required} from '../shared/guards.ts';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {buildInterior} from '../public/space/interior/index.ts';
import {LAKESIDE_SPACE} from '../shared/lakeside-space.ts';
import {LAKESIDE_DRESSING} from '../shared/lakeside-dressing.ts';
import {viewOpenings} from '../shared/window-views.ts';
import {stubArt} from './space-scene.test.ts';
import {meshOf} from './mesh.ts';
import type {MeshRange} from '../public/space/interior/model.ts';

const IDS = ['brush', 'stone', 'seeds', 'candlestick', 'glasses', 'compass', 'bell', 'feather', 'boat', 'lantern', 'acorn', 'rope'] as const;
const porch: Spot = {place: 'treehouse', surface: '11', position: [3.5, -18], yaw: 1};
const study: Spot = {place: 'cabin', floor: 0, position: [14, 2], yaw: -1};
const json = (value: unknown): unknown => JSON.parse(JSON.stringify(value));
const roundTrip = (b: Belongings) => readBelongings(json(writeBelongings(b)));
const frozen = (value: unknown): boolean => !value || typeof value !== 'object' || (Object.isFrozen(value) && Object.values(value).every(frozen));

test('there are twelve, each with every word filled in and a tag of at most 20 letters', () => {
  assert.deepEqual(MEMENTOS.map(m => m.id), [...IDS]);
  assert.deepEqual([...MEMENTO_IDS], [...IDS]);
  for (const m of MEMENTOS) {
    for (const word of [m.name, m.tag, m.goTo, m.at]) {
      assert.ok(word.trim().length > 0, m.id);
      assert.doesNotMatch(word, /memento|keepsake/i);
    }
    assert.ok(m.tag.length <= 20, m.tag);
  }
  assert.ok(frozen(MEMENTOS));
});

test('every home is a spot the record accepts, and every arrival is in its place, within reach of it', () => {
  for (const {id, home, arrive, below, stand} of MEMENTOS) {
    for (const spot of [home, below, stand, arrive]) {
      if (!spot) continue;
      const set = setDown(pickUp(untouched, id), id, spot);
      assert.equal(leads(set, id), true, id);
      assert.deepEqual([spot.place, spot.floor, spot.surface], [home.place, home.floor, home.surface], id);
    }
    assert.ok(Number.isFinite(arrive.pitch) && Math.abs(arrive.pitch) <= .5, id);
    const from = stand ?? arrive;
    assert.ok(Math.hypot(home.position[0] - from.position[0], home.position[1] - from.position[1]) <= 1.6, id);
  }
});

test('what lies on furniture lies on its top, and has a place on the floor if the piece is missing', () => {
  const onFurniture = MEMENTOS.filter(m => m.home.floor !== undefined && m.home.on !== undefined);
  assert.deepEqual(onFurniture.map(m => m.id), ['candlestick', 'glasses', 'compass']);
  for (const {id, home, below} of onFurniture) {
    const piece = required(LAKESIDE_INTERIOR.furniture.find(e => e.id === home.on), id);
    assert.equal(home.height, KINDS[piece.kind].height, id);
    assert.ok(below && !('on' in below) && !('height' in below), id);
  }
  const bell = required(MEMENTOS.find(m => m.id === 'bell'), 'bell');
  assert.ok(bell.home.on === 'table' && bell.below);
});

test('nothing on the cottage furniture overlaps what is already set there', () => {
  const inside = buildInterior(THREE, {interior: LAKESIDE_INTERIOR, art: stubArt(), openings: viewOpenings(LAKESIDE_INTERIOR, LAKESIDE_SPACE, LAKESIDE_DRESSING)});
  inside.buildRest();
  // Half the width of each object, from the sizes in the design.
  const radius = {candlestick: .06, glasses: .075, compass: .055} as const;
  for (const id of ['candlestick', 'glasses', 'compass'] as const) {
    const {home} = required(MEMENTOS.find(m => m.id === id), id);
    const top = (home.floor ?? 0) * LAKESIDE_INTERIOR.floorRise + required(home.height, id);
    const onIt = LAKESIDE_INTERIOR.furniture.filter(e => e.on === home.on);
    assert.ok(onIt.length > 0, id);
    for (const piece of onIt) {
      let vertices = 0, nearest = Infinity;
      for (const group of inside.scene.children) {
        for (const range of (group.userData.pieces?.get(piece.id) ?? []) as MeshRange[]) {
          const p = meshOf(group.getObjectByName(range.mesh)).geometry.getAttribute('position');
          for (let i = range.first; i < range.first + range.count; i++, vertices++) {
            if (p.getY(i) < top + .25) nearest = Math.min(nearest, Math.hypot(p.getX(i) - home.position[0], -p.getZ(i) - home.position[1]));
          }
        }
      }
      assert.ok(vertices > 0, `${piece.id} is drawn`);
      assert.ok(nearest > radius[id], `${id} and ${piece.id}: ${nearest.toFixed(3)} m`);
    }
  }
  inside.dispose();
});

test('an object is in one place through any run of actions', () => {
  let seed = 20261227;
  const random = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const pick = <T>(list: readonly T[]) => required(list[random(list.length)], 'pick');
  let b = untouched;
  for (let i = 0; i < 2000; i++) {
    const id = pick(IDS), before = b, action = random(3);
    b = action === 0 ? pickUp(b, id) : action === 1 ? setDown(b, id, pick([porch, study])) : putBack(b, id);
    assert.deepEqual(Object.keys(b.where).sort(), [...IDS].sort());
    for (const other of IDS) if (other !== id) assert.deepEqual(b.where[other], before.where[other]);
    for (const found of before.found) assert.ok(b.found.includes(found));
    assert.equal(new Set(b.found).size, b.found.length);
    for (const each of IDS) if (b.where[each] !== 'home') assert.ok(b.found.includes(each), each);
    assert.ok(frozen(b));
    assert.deepEqual(roundTrip(b), b);
  }
  assert.equal(b.found.length, 12);
});

test('an object at home or in the bag leads nowhere', () => {
  assert.equal(leads(untouched, 'stone'), false);
  const held = pickUp(untouched, 'stone');
  assert.equal(held.where.stone, 'bag');
  assert.deepEqual(held.found, ['stone']);
  assert.equal(leads(held, 'stone'), false);
  assert.equal(leads(setDown(held, 'stone', study), 'stone'), true);
  assert.equal(untouched.where.stone, 'home');
  assert.deepEqual(untouched.found, []);
});

test('setting down something not in the bag changes nothing', () => {
  assert.equal(setDown(untouched, 'bell', study), untouched);
  const down = setDown(pickUp(untouched, 'bell'), 'bell', study);
  assert.equal(setDown(down, 'bell', porch), down);
  assert.equal(putBack(down, 'bell'), down);
  assert.equal(putBack(untouched, 'bell'), untouched);
  const held = pickUp(untouched, 'bell');
  assert.equal(pickUp(held, 'bell'), held);
  assert.equal(setDown(held, 'bell', {...study, position: [NaN, 0]}), held, 'a spot that could not be saved keeps it in the bag');
});

test('a spot set down is a copy of its own', () => {
  const position: [number, number] = [14, 2], spot = {...study, position};
  const b = setDown(pickUp(untouched, 'bell'), 'bell', spot);
  position[0] = 99; spot.yaw = 2;
  assert.deepEqual(b.where.bell, study);
  assert.equal(Object.isFrozen(position), false);
});

test('put back, it is at home and still found', () => {
  const b = putBack(pickUp(setDown(pickUp(untouched, 'acorn'), 'acorn', porch), 'acorn'), 'acorn');
  assert.equal(b.where.acorn, 'home');
  assert.deepEqual(b.found, ['acorn']);
  assert.deepEqual(writeBelongings(b), {found: ['acorn'], where: {}});
  assert.deepEqual(roundTrip(b), b);
});

test('belongings round-trip under 2 KB with all twelve set down', () => {
  const long: Spot = {place: 'treehouse', surface: 'listening', position: [-13.400000000000002, -0.6000000000000001], yaw: -3.141592653589793};
  const b = IDS.reduce((now, id) => setDown(pickUp(now, id), id, long), untouched);
  assert.ok(JSON.stringify({...writeBelongings(b), version: 1}).length < 2048);
  assert.deepEqual(roundTrip(b), b);
  assert.deepEqual(roundTrip(untouched), untouched);
});

test('records reject unknown ids, bad places and non-finite numbers', () => {
  const record = (spot: unknown) => ({found: ['bell'], where: {bell: spot}});
  const bad: unknown[] = [null, 7, 'bell', [], {}, {found: [], where: []}, {found: {}, where: {}}, {found: [], where: null},
    {found: ['spoon'], where: {}}, {found: ['constructor'], where: {}}, {found: ['__proto__'], where: {}}, {found: [7], where: {}},
    {found: [], where: {spoon: 'bag'}}, {found: [], where: {constructor: 'bag'}}, JSON.parse('{"found":[],"where":{"__proto__":"bag"}}'),
    {found: Array.from({length: 1000}, () => 'bell'), where: {}},
    record('shelf'), record(null), record([]), record({}),
    record({...study, place: 'moon'}), record({...study, place: 'constructor'}), record({...study, floor: 2}), record({...study, floor: undefined}),
    record({...study, position: [1]}), record({...study, position: [1, 2, 3]}), record({...study, position: [1, Infinity]}),
    record({...study, position: ['1', 2]}), record({...study, position: {0: 1, 1: 2, length: 2}}), record({...study, yaw: NaN}), record({...study, yaw: '0'}),
    record({...porch, surface: ''}), record({...porch, surface: undefined}), record({...porch, surface: 11}), record({...porch, surface: 'x'.repeat(41)}),
    record({place: 'ship', position: [1, 0], yaw: 0})];
  for (const value of bad) assert.equal(readBelongings(value), null, JSON.stringify(value));
});

test('a record is read for what it can mean', () => {
  const unlisted = required(readBelongings({found: ['acorn', 'acorn'], where: {bell: 'bag', rope: 'home'}}), 'read');
  assert.deepEqual(unlisted.found, ['acorn', 'bell']);
  assert.deepEqual([unlisted.where.bell, unlisted.where.rope, unlisted.where.acorn], ['bag', 'home', 'home']);
  // A surface that no longer exists is for whoever draws it to judge; extra fields are dropped.
  const gone = required(readBelongings({found: ['bell'], where: {bell: {...porch, surface: 'long-gone', floor: 7, extra: 1}}}), 'gone');
  assert.deepEqual(gone.where.bell, {...porch, surface: 'long-gone'});
  const yard: Spot = {place: 'yard', position: [1, 2], yaw: 0};
  assert.deepEqual(required(readBelongings({found: [], where: {bell: {...yard, floor: 1, surface: 'x'}}}), 'yard').where.bell, yard);
  assert.ok(frozen(gone));
});

test('a second tab takes up the newer state and does nothing of its own', () => {
  const values = new Map<string, string>();
  const storage = {getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => { values.set(k, v); }, removeItem: (k: string) => { values.delete(k); }};
  const tab = () => new KeptRecord<Belongings>({storage, key: 'a-view:test', version: 1, read: readBelongings, write: writeBelongings});
  const a = tab(), b = tab();
  a.load(); b.load();
  const carried = pickUp(untouched, 'bell' satisfies MementoId);
  assert.equal(a.save(carried), 'saved');
  assert.equal(b.save(pickUp(untouched, 'rope')), 'newer');
  assert.deepEqual(b.load(), {state: 'kept', value: carried});
});
