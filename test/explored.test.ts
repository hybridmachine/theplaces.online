import test from 'node:test';
import assert from 'node:assert/strict';
import {AREAS, PAGES, areaAt, explore, joinExplored, nothingExplored, pageAt, readExplored, writeExplored,
  type Standing} from '../shared/explored.ts';
import {floorArea, onStair} from '../shared/interior.ts';
import {LAKESIDE_INTERIOR} from '../shared/lakeside-interior.ts';
import {heartNames} from '../shared/oak-heartwood.ts';
import {canopyRooms, crownRooms, oakFlights, oakRooms, stairPoint, upperRooms, validOakPose} from '../shared/oak-rooms.ts';
import {DECKS, FLIGHTS} from '../shared/ship-plan.ts';
import {validShipPose} from '../shared/ship-walk.ts';

const cabin = (floor: number, a: number, d: number) => ({place: 'cabin', floor, position: [a, d]});
const oak = (surface: string, x: number, y: number) => ({place: 'treehouse', surface, position: [x, y]});
const ship = (surface: string, s: number, p: number) => ({place: 'ship', surface, position: [s, p]});

test('the map pages follow the design', () => {
  assert.deepEqual(PAGES.map(p => [p.group, p.name]), [
    ['Yard', 'Yard'], ['Cottage', 'Downstairs'], ['Cottage', 'Upstairs'],
    ['Old Oak', 'Lower rooms'], ['Old Oak', 'Galleries'], ['Old Oak', 'Canopy'], ['Old Oak', 'Crown'], ['Old Oak', 'Heartwood'],
    ['The Celestial', 'Upper deck'], ['The Celestial', 'Living deck'], ['The Celestial', 'Hold'],
  ]);
});

test('a room is itself, not its neighbour', () => {
  assert.equal(areaAt(cabin(0, 2.6, 3.5))?.id, 'cabin:living');
  assert.equal(areaAt(cabin(1, 5.85, 11.52))?.id, 'cabin:sky-room');
});

test('a doorway belongs to a room it joins', () => {
  assert.ok(['cabin:hall', 'cabin:living'].includes(areaAt(cabin(0, 7, 3))?.id ?? ''));
  assert.ok(['cabin:landing', 'cabin:nook'].includes(areaAt(cabin(1, 9, 7))?.id ?? ''));
});

test('a corridor is not the room it leads to', () => {
  const area = areaAt(oak('10', 7.2, -8));
  assert.equal(area?.name, null);
  assert.equal(area?.id, 'oak:10@6.5,-11.5');
  assert.equal(areaAt(oak('10', 4, -14))?.id, 'oak:10');
  // the seam between them has not yet entered the room
  assert.equal(areaAt(oak('10', 7.25, -11.5))?.id, 'oak:10@6.5,-11.5');
});

test('a bridge with no other room is a room', () => {
  assert.equal(areaAt(oak('24', -1, 9))?.name, 'High Bridge');
});

test('a stair is on both its pages', () => {
  const a = oakFlights[0];
  const foot = {place: 'treehouse', surface: 'A', position: stairPoint(a, .1)};
  const head = {place: 'treehouse', surface: 'A', position: stairPoint(a, .9)};
  assert.deepEqual(areaAt(foot)?.pages, ['oak-lower', 'oak-galleries']);
  assert.equal(pageAt(foot), 'oak-lower');
  assert.equal(pageAt(head), 'oak-galleries');

  const low = cabin(0, 10.3, 2), high = cabin(0, 10.3, 5);
  assert.equal(areaAt(low)?.id, 'cabin:stair');
  assert.equal(areaAt(low)?.name, null);
  assert.deepEqual(areaAt(low)?.pages, ['cottage-down', 'cottage-up']);
  assert.equal(pageAt(low), 'cottage-down');
  assert.equal(pageAt(high), 'cottage-up');

  const f = FLIGHTS[0], lane = (f.p0 + f.p1) / 2;
  const top = ship(f.id, f.s0 + (f.s1 - f.s0) * .1, lane), bottom = ship(f.id, f.s0 + (f.s1 - f.s0) * .9, lane);
  assert.deepEqual(areaAt(top)?.pages, ['ship-living', 'ship-upper']);
  assert.equal(pageAt(top), 'ship-upper');
  assert.equal(pageAt(bottom), 'ship-living');
});

test('the yard and its oak stair are one area', () => {
  for (const at of [{position: [0, 0]}, {place: 'yard', surface: 'stair', position: [0, 0]}, {place: 'yard', surface: 'landing', position: [0, 0]}]) {
    assert.equal(areaAt(at)?.id, 'yard');
    assert.equal(pageAt(at), 'yard');
  }
});

// Every half metre of the plan: inside each rectangle of the oak, each deck and flight, and both floors of the cabin.
function* grid([x0, x1, y0, y1]: readonly number[]) {
  for (let i = Math.ceil(x0 * 2); i <= x1 * 2; i++) for (let j = Math.ceil(y0 * 2); j <= y1 * 2; j++) yield [i / 2, j / 2];
}
function* standable(): Generator<Standing> {
  yield {place: 'yard', position: [0, 0]};
  const I = LAKESIDE_INTERIOR;
  for (const floor of [0, 1]) for (const p of grid([0, I.size[0], 0, I.size[1]])) {
    if (floorArea(I, floor, p) || onStair(I, p)) yield cabin(floor, p[0], p[1]);
  }
  const valid = (surface: string, position: number[]) => validOakPose({place: 'treehouse', surface, position, yaw: 0, pitch: 0});
  for (const room of [...oakRooms, ...upperRooms, ...canopyRooms, ...crownRooms]) {
    for (const p of grid(room.bounds)) if (valid(room.id, p)) yield oak(room.id, p[0], p[1]);
  }
  for (const f of oakFlights) for (let i = 0; i <= 20; i++) {
    const position = stairPoint(f, i / 20);
    if (valid(f.id, position)) yield {place: 'treehouse', surface: f.id, position};
  }
  for (const surface of Object.keys(heartNames)) {
    for (const p of grid([-5, 5, -5, 5])) if (valid(surface, p)) yield oak(surface, p[0], p[1]);
  }
  for (const surface of [...Object.keys(DECKS), ...FLIGHTS.map(f => f.id)]) {
    for (const p of grid([-1, 45, -6, 6])) {
      if (validShipPose({surface, position: p, yaw: 0, pitch: 0})) yield ship(surface, p[0], p[1]);
    }
  }
}

test('every place someone can stand has one area', () => {
  const seen = new Set<string>();
  for (const at of standable()) {
    const area = areaAt(at), where = JSON.stringify(at);
    assert.ok(area, where);
    assert.equal(AREAS.get(area.id), area, where);
    assert.ok(area.pages.includes(pageAt(at)), where);
    seen.add(area.id);
  }
  // and no area is one nobody can ever fill in
  assert.deepEqual([...AREAS.keys()].filter(id => !seen.has(id)), []);
});

test('no page names two areas alike', () => {
  for (const page of PAGES) {
    const names = [...AREAS.values()].filter(a => a.pages.includes(page.id)).flatMap(a => a.name ?? []);
    assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), [], page.id);
  }
});

test('the study is the Cottage library', () => {
  assert.equal(AREAS.get('cabin:study')?.name, 'Cottage library');
});

test('exploring adds only what is new', () => {
  const once = explore(nothingExplored, cabin(0, 2.6, 3.5));
  assert.deepEqual([...once.areas], ['cabin:living']);
  assert.equal(nothingExplored.areas.size, 0);
  assert.equal(explore(once, cabin(0, 2, 2)), once);
  for (const at of [{place: 'moon', position: [0, 0]}, cabin(0, -4, -4), oak('nowhere', 0, 0), oak('10', 100, 100),
    ship('sky', 1, 0), ship('living', NaN, 0), {place: 'treehouse', position: [0, 0]}]) {
    assert.equal(areaAt(at), null, JSON.stringify(at));
    assert.equal(explore(once, at), once, JSON.stringify(at));
  }
});

test('an older tab cannot bring back a cleared map', () => {
  const cleared = {reset: 1, areas: new Set<string>()}, old = {reset: 0, areas: new Set(['yard'])};
  for (const joined of [joinExplored(cleared, old), joinExplored(old, cleared)]) {
    assert.equal(joined.reset, 1);
    assert.equal(joined.areas.size, 0);
  }
  const both = joinExplored(old, {reset: 0, areas: new Set(['cabin:living'])});
  assert.deepEqual([...both.areas].sort(), ['cabin:living', 'yard']);
});

test('records reject what they cannot trust', () => {
  const areas = ['yard'];
  for (const value of [null, 'yard', [], {reset: -1, areas}, {reset: .5, areas}, {reset: '0', areas}, {areas},
    {reset: 0, areas: 'yard'}, {reset: 0, areas: [3]}, {reset: 0, areas: Array.from({length: 301}, () => 'yard')}]) {
    assert.equal(readExplored(value), null, JSON.stringify(value));
  }
  assert.deepEqual([...readExplored({reset: 2, areas: ['yard', 'cabin:cellar']})?.areas ?? []], ['yard']);
  const full = {reset: 3, areas: new Set(AREAS.keys())};
  const written = JSON.stringify(writeExplored(full));
  assert.deepEqual(readExplored(JSON.parse(written)), full);
  assert.ok(written.length < 2000, String(written.length));
});
