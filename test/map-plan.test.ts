import test from 'node:test';
import assert from 'node:assert/strict';
import {AREAS, PAGES, areaAt, nothingExplored, type Explored, type PageId, type Standing} from '../shared/explored.ts';
import {LAKESIDE_INTERIOR} from '../shared/lakeside-interior.ts';
import {canopyRooms, crownRooms, oakFlights, oakRooms, stairPoint, upperRooms} from '../shared/oak-rooms.ts';
import {spiralPoint} from '../shared/oak-heartwood.ts';
import {OPENINGS} from '../shared/ship-plan.ts';
import {mapPlan, onPage, pagesReached, type MapPlan, type Point} from '../shared/map-plan.ts';
import {cabin, oak, ship, standable, stands} from './standing-poses.ts';

const only = (...areas: string[]): Explored => ({reset: 0, areas: new Set(areas)});
const all = only(...AREAS.keys());
const point = ([x, y]: readonly number[]): Point => [x, y];

// Metres from a point to a line segment.
function toSegment([x, y]: Point, [ax, ay]: Point, [bx, by]: Point) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}
const toLine = (p: Point, line: readonly Point[]) => Math.min(...line.slice(1).map((b, i) => toSegment(p, line[i], b)));
const walled = (plan: MapPlan, p: Point) => plan.walls.some(line => toLine(p, line) < .05);
function within(p: Point, outline: readonly Point[]) {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [a, b] = [outline[i], outline[j]];
    if (toSegment(p, a, b) <= .05) return true;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + (p[1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1])) inside = !inside;
  }
  return inside;
}
const inBounds = ([x, y]: Point, [w, s, e, n]: MapPlan['bounds']) => x >= w && x <= e && y >= s && y <= n;

test('the yard is drawn from the start', () => {
  const plan = mapPlan('yard', nothingExplored);
  assert.deepEqual(plan.areas, []);
  assert.deepEqual([...new Set(plan.ground.map(g => g.kind))].sort(), ['bed', 'canopy', 'cottage', 'lake', 'oak', 'path', 'wall']);
  assert.deepEqual(plan.ground.flatMap(g => g.name ?? []), ['Stillwater', 'The Old Oak', 'The cottage']);
  for (const {name, label, line} of plan.ground) if (name) assert.ok(label && within(label, line), name);
  for (const g of plan.ground) for (const p of g.line) assert.ok(inBounds(p, plan.bounds), `${g.kind} ${p}`);
  for (const page of PAGES) if (page.id !== 'yard') assert.deepEqual(mapPlan(page.id, all).ground, []);
});

test('nothing unexplored is drawn or named', () => {
  for (const page of PAGES) {
    const blank = mapPlan(page.id, nothingExplored);
    assert.deepEqual([blank.areas, blank.walls, blank.treads, blank.trunk], [[], [], [], null], page.id);
    for (const id of AREAS.keys()) {
      for (const area of mapPlan(page.id, only(id)).areas) assert.equal(area.id, id);
    }
  }
});

// The points of a line, and enough between them to notice anywhere it strays.
const spots = (line: readonly Point[]) => line.slice(1).flatMap((b, i) => [0, .25, .5, .75, 1].map((t): Point => [line[i][0] + (b[0] - line[i][0]) * t, line[i][1] + (b[1] - line[i][1]) * t]));

test('every wall drawn for one area is that area’s own', () => {
  for (const area of AREAS.values()) for (const page of area.pages) {
    const plan = mapPlan(page, only(area.id)), [{outline}] = plan.areas, edge = [...outline, outline[0]];
    const shaft = plan.trunk && [...plan.trunk, plan.trunk[0]];
    for (const line of plan.walls) for (const p of spots(line)) {
      assert.ok(toLine(p, edge) < .05 || shaft && toLine(p, shaft) < .05, `${area.id} ${p}`);
    }
    for (const line of plan.treads) for (const p of spots(line)) assert.ok(within(p, outline), `${area.id} tread ${p}`);
  }
});

// Where one can stand at two poses half a metre apart and halfway between, there is nothing to draw between them. The Heartwood is left out:
// its floors lie over one another. So are the flights on a page when the floor under them is walked.
test('no wall is drawn where one can walk', () => {
  const crosses = ([p, q]: readonly Point[], [a, b]: readonly Point[]) => {
    const side = (o: Point, u: Point, v: Point) => (u[0] - o[0]) * (v[1] - o[1]) - (u[1] - o[1]) * (v[0] - o[0]);
    return side(p, q, a) * side(p, q, b) < 0 && side(a, b, p) * side(a, b, q) < 0;
  };
  const isFlight = (id: string) => /^(oak:[A-H]|cabin:stair|ship:[AB]-.*)$/.test(id);
  const floors = new Map<string, {page: PageId; flight: string | null; points: Map<string, {at: Standing; p: Point}>}>();
  for (const at of standable()) {
    const area = areaAt(at);
    assert.ok(area);
    if (area.id === 'yard' || area.pages.includes('oak-heartwood')) continue;
    const flight = isFlight(area.id) ? area.id : null, page = area.pages[0], p = onPage(page, at);
    assert.ok(p);
    const key = flight ?? `${at.place} ${at.floor ?? at.surface}`, floor = floors.get(key) ?? {page, flight, points: new Map<string, {at: Standing; p: Point}>()};
    floor.points.set(`${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`, {at, p}); floors.set(key, floor);
  }
  let steps = 0;
  for (const [key, {page, flight, points}] of floors) {
    const {walls} = mapPlan(page, only(...[...AREAS.keys()].filter(id => flight ? id === flight : !isFlight(id))));
    const pieces = walls.flatMap(line => line.slice(1).map((b, i) => [line[i], b]));
    for (const {at, p} of points.values()) for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const next = points.get(`${Math.round(p[0] * 2) + dx},${Math.round(p[1] * 2) + dy}`), q = next?.p;
      if (!q || !stands({...at, position: at.position.map((v, i) => (v + next.at.position[i]) / 2)})) continue;
      steps++;
      assert.ok(!pieces.some(wall => crosses([p, q], wall)), `${key} from ${p} to ${q}`);
    }
  }
  assert.ok(steps > 3000, String(steps));
});

test('a plan cannot be changed by whoever draws it', () => {
  const frozen = (value: unknown): boolean => typeof value !== 'object' || value === null || Object.isFrozen(value) && Object.values(value).every(frozen);
  for (const {id} of PAGES) assert.ok(frozen(mapPlan(id, all)), id);
});

test('every area is drawn once it is explored', () => {
  for (const area of AREAS.values()) for (const page of area.pages) {
    const plan = mapPlan(page, all);
    const drawn = plan.areas.filter(a => a.id === area.id);
    assert.equal(drawn.length, 1, `${area.id} on ${page}`);
    const [{outline, name, label}] = drawn;
    assert.ok(outline.length >= 3, area.id);
    for (const p of outline) assert.ok(inBounds(p, plan.bounds), `${area.id} ${p}`);
    if (area.name === null) assert.deepEqual([name, label], [null, null], area.id);
    else if (area.id === 'yard') assert.equal(label, null, 'what stands in the yard is named instead');
    else {
      assert.equal(name, area.name[0].toUpperCase() + area.name.slice(1));
      assert.ok(label && within(label, outline), `${area.id} ${label}`);
    }
  }
});

test('names start with a capital and stairs come last', () => {
  const plan = mapPlan('cottage-down', all);
  assert.equal(plan.areas.find(a => a.id === 'cabin:living')?.name, 'Living room');
  assert.deepEqual(plan.areas.filter(a => a.stair), plan.areas.slice(-1));
});

test('no name is written across a flight', () => {
  for (const page of PAGES) {
    const {areas} = mapPlan(page.id, all);
    const flights = areas.filter(a => /^(oak:[A-H]|cabin:stair|ship:[AB]-)/.test(a.id));
    for (const {id, label} of areas) if (label) for (const f of flights) assert.ok(!within(label, f.outline), `${id} on ${f.id}`);
  }
});

test('a doorway is a gap in the wall', () => {
  const plan = mapPlan('cottage-down', only('cabin:living'));
  assert.ok(!walled(plan, [7, 3.5]), 'the way to the hall');
  assert.ok(!walled(plan, [4.75, 7]), 'the way to the kitchen');
  assert.ok(walled(plan, [7, 1]), 'the wall beside it');
  assert.ok(walled(plan, [4.2, 0]), 'a window is no doorway');
});

// With everything explored both rooms draw the wall they share, so a gap left in only one would still show as wall.
test('a doorway is open from both sides', () => {
  const doors: [PageId, Point, string][] = [];
  const {openings, door} = LAKESIDE_INTERIOR;
  for (const o of openings) {
    const mid = (o.span[0] + o.span[1]) / 2;
    doors.push([o.floor ? 'cottage-up' : 'cottage-down', o.line === 'a' ? [o.at, mid] : [mid, o.at], o.id]);
  }
  doors.push(['cottage-down', [door.a, 0], 'front door']);
  const levels = [[oakRooms, 'oak-lower'], [upperRooms, 'oak-galleries'], [canopyRooms, 'oak-canopy'], [crownRooms, 'oak-crown']] as const;
  for (const [rooms, page] of levels) for (const {id, bounds: [w, e, s, n], ...cuts} of rooms) {
    for (const side of ['west', 'east', 'south', 'north'] as const) for (const [at, , kind] of cuts[side] ?? []) {
      if (kind && kind !== 'door') continue;
      const p: Point = side === 'west' ? [w, at] : side === 'east' ? [e, at] : side === 'south' ? [at, s] : [at, n];
      doors.push([page, p, `${id} ${side}`]);
    }
  }
  const decks: Record<string, PageId> = {weather: 'ship-upper', living: 'ship-living', hold: 'ship-hold'};
  for (const o of OPENINGS) if (o.kind === 'door' || o.kind === 'passage' && o.surface === 'weather' && o.s0 === o.s1) {
    doors.push([decks[o.surface], [(o.s0 + o.s1) / 2, (o.p0 + o.p1) / 2], o.id]);
  }
  assert.ok(doors.length > 100);
  for (const [page, p, what] of doors) assert.ok(!walled(mapPlan(page, all), p), `${what} at ${p}`);
});

test('windows, shut doors and guarded edges stay walls', () => {
  const lower = mapPlan('oak-lower', all);
  for (const p of [[4.5, 5.5], [20, 1], [18, -6.5], [4.5, -18.5]] as const) assert.ok(walled(lower, p), String(p));
  assert.ok(walled(mapPlan('oak-galleries', all), [0, 11]), 'the shut door');
  // the serving hatch and a porthole
  assert.ok(walled(mapPlan('ship-living', all), [23, 3.1]));
  assert.ok(walled(mapPlan('ship-living', all), [0, 0]));
});

test('the Heartwood is one spiral with its alcoves around it', () => {
  const plan = mapPlan('oak-heartwood', all), turns = plan.areas.filter(a => a.id.startsWith('oak:30:'));
  assert.equal(turns.length, 3);
  assert.deepEqual(turns[1].outline, turns[0].outline);
  for (const id of ['oak:30:0', 'oak:30:2']) assert.equal(mapPlan('oak-heartwood', only(id)).areas[0].stair, true);
  // treads cross the ring all the way round, once however many turns are explored
  const crossed = (p: MapPlan, step: number) => p.treads.filter(line => toLine(point(spiralPoint(step, 1.7)), line) < .05).length;
  for (let step = .5; step < 24; step++) assert.equal(crossed(mapPlan('oak-heartwood', only('oak:30:0', 'oak:30:1', 'oak:30:2')), step), 1, String(step));
  // each alcove is open to the stair, and so is the way up to the hall
  for (const p of [[-2.08, 1.2], [2.08, 1.2], [0, -2.4], [0, -2.6]] as const) assert.ok(!walled(plan, p), String(p));
  // the names of the rooms that lie over one another at the south are kept apart
  const south = plan.areas.filter(a => ['oak:29', 'oak:knothole', 'oak:keeper', 'oak:31'].includes(a.id))
    .map(a => a.label?.[1] ?? 0).sort((a, b) => a - b);
  for (let i = 1; i < south.length; i++) assert.ok(south[i] - south[i - 1] >= .6, String(south));
});

test('on the Heartwood page a floor hides what lies under it', () => {
  // From the top down. Each turn comes just before the rooms that it leads to or that lead to it.
  const down = ['oak:29', 'oak:30:0', 'oak:green', 'oak:listening', 'oak:30:1', 'oak:knothole', 'oak:30:2', 'oak:keeper', 'oak:31'];
  const plan = mapPlan('oak-heartwood', all), outline = (id: string) => plan.areas.find(a => a.id === id)?.outline ?? [];
  assert.deepEqual(plan.areas.map(a => a.id), down.toReversed());
  // A wall inside a floor's outline would have to belong to a lower one.
  for (const id of down) {
    const edge = [...outline(id), outline(id)[0]], own = mapPlan('oak-heartwood', only(id));
    const upper = mapPlan('oak-heartwood', only(...down.slice(0, down.indexOf(id) + 1)));
    for (const line of plan.walls) for (const p of spots(line)) {
      if (!within(p, outline(id)) || toLine(p, edge) < .07) continue;
      assert.ok(walled(own, p) || walled(upper, p), `${id} is crossed at ${p}`);
    }
  }
  // No stretch of wall is inked twice.
  const middles = plan.walls.flatMap(line => line.slice(1).map((b, i): Point => [(line[i][0] + b[0]) / 2, (line[i][1] + b[1]) / 2]));
  for (const p of middles) assert.equal(plan.walls.filter(line => toLine(p, line) < .001).length, 1, String(p));
});

test('the Great Fork stands round a solid trunk, once it has been stood in', () => {
  const {trunk} = mapPlan('oak-lower', only('oak:02'));
  assert.ok(trunk && within([0, 0], trunk));
  assert.equal(mapPlan('oak-lower', only('oak:01')).trunk, null);
  assert.equal(mapPlan('oak-galleries', all).trunk, null);
});

test('the lookout sits in a corner clear of the upper deck', () => {
  const {areas} = mapPlan('ship-upper', all);
  const lookout = areas.find(a => a.id === 'ship:lookout'), deck = areas.filter(a => a.id !== 'ship:lookout');
  assert.ok(lookout);
  const south = Math.min(...lookout.outline.map(p => p[1])), north = Math.max(...deck.flatMap(a => a.outline.map(p => p[1])));
  assert.ok(south >= north + .5, `${south} ${north}`);
});

test('bounds do not depend on what is explored', () => {
  for (const page of PAGES) {
    const {bounds} = mapPlan(page.id, nothingExplored);
    assert.ok(bounds.every(Number.isFinite) && bounds[0] < bounds[2] && bounds[1] < bounds[3], page.id);
    assert.deepEqual(mapPlan(page.id, all).bounds, bounds, page.id);
    for (const id of AREAS.keys()) assert.deepEqual(mapPlan(page.id, only(id)).bounds, bounds, page.id);
  }
});

test('a tab appears only for a floor reached', () => {
  assert.deepEqual(pagesReached(only('yard'), {position: [0, 0]}), ['yard']);
  assert.deepEqual(pagesReached(nothingExplored, {position: [0, 0]}), ['yard']);
  assert.deepEqual(pagesReached(only('yard'), cabin(1, 9, 3)), ['yard', 'cottage-up']);
  assert.deepEqual(pagesReached(only('ship:11', 'cabin:living'), {position: [0, 0]}), ['yard', 'cottage-down', 'ship-hold']);
  assert.deepEqual(pagesReached(only('cabin:stair'), {position: [0, 0]}), ['yard', 'cottage-down', 'cottage-up']);
});

test('markers land inside the area they stand in', () => {
  const plans = new Map(PAGES.map(p => [p.id, mapPlan(p.id, all)]));
  const seen = new Set<string>();
  for (const at of standable()) {
    const area = areaAt(at);
    assert.ok(area);
    seen.add(area.id);
    for (const page of PAGES) {
      const marker = onPage(page.id, at), where = `${page.id} ${JSON.stringify(at)}`;
      if (!area.pages.includes(page.id)) { assert.equal(marker, null, where); continue; }
      const drawn = plans.get(page.id)?.areas.find(a => a.id === area.id);
      assert.ok(marker && drawn && within(marker, drawn.outline), where);
    }
  }
  assert.equal(seen.size, AREAS.size);
});

test('a marker is where the visitor is', () => {
  assert.deepEqual(onPage('yard', {position: [3, 4]}), [3, 4]);
  assert.deepEqual(onPage('cottage-down', cabin(0, 2.6, 3.5)), [2.6, 3.5]);
  assert.deepEqual(onPage('ship-living', ship('living', 14, 3)), [14, 3]);
  const [x, y] = stairPoint(oakFlights[0], .5);
  for (const page of ['oak-lower', 'oak-galleries'] as const) assert.deepEqual(onPage(page, oak('A', x, y)), [x, y]);
  assert.equal(onPage('yard', cabin(0, 2.6, 3.5)), null);
  assert.equal(onPage('yard', {position: []}), null);
});
