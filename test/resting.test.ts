import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {setForkTable} from '../public/space/great-fork.ts';
import {buildInterior} from '../public/space/interior/index.ts';
import type {MeshRange} from '../public/space/interior/model.ts';
import {rootLamp} from '../public/space/oak-details.ts';
import {buildGarden} from '../public/space/scene/garden.ts';
import {KINDS, corners} from '../shared/furniture.ts';
import {required} from '../shared/guards.ts';
import {floorArea} from '../shared/interior.ts';
import {LAKESIDE_DRESSING, doorPosition, gardenPlan, pathLightPlan} from '../shared/lakeside-dressing.ts';
import {LAKESIDE_INTERIOR} from '../shared/lakeside-interior.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import {LAKESIDE_SPACE} from '../shared/lakeside-space.ts';
import {MEMENTO_IDS, pickUp, setDown, untouched, type MementoId, type Spot} from '../shared/mementos.ts';
import {HEART, niches, spiralPoint} from '../shared/oak-heartwood.ts';
import {FORK, TABLE_HEIGHT, canopyRooms, crownRooms, oakFittings, oakFlights, oakRooms, stairPoint, upperRooms, validOakPose} from '../shared/oak-rooms.ts';
import {REST, canRest, inReach, lightReach, nearHome, restHeight, restTilt, restingPlace, settle, type Facing} from '../shared/resting.ts';
import {FLIGHTS, OPENINGS, STEPS} from '../shared/ship-plan.ts';
import {validShipPose} from '../shared/ship-walk.ts';
import {inCollider, shoreDistance} from '../shared/space.ts';
import {OAK_POSTS, oakLanding, oakPoint, oakValid} from '../shared/treehouse.ts';
import {viewOpenings} from '../shared/window-views.ts';
import {AREAS, areaAt} from '../shared/explored.ts';
import {meshOf} from './mesh.ts';
import {cabin, oak, ship, standable} from './standing-poses.ts';
import {stubArt} from './stub-art.ts';

const I = LAKESIDE_INTERIOR, S = LAKESIDE_SPACE;
const memento = (id: MementoId) => required(MEMENTOS.find(m => m.id === id), id);
const facing = (at: Omit<Facing, 'yaw' | 'pitch'>, yaw = 0): Facing => ({...at, yaw, pitch: 0});
const yard = (x: number, y: number) => ({place: 'yard', position: [x, y]});
const gap = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const heading = (from: readonly number[], to: readonly number[]) => Math.atan2(to[0] - from[0], to[1] - from[1]);
const near = (a: number, b: number, slack = 1e-9) => assert.ok(Math.abs(a - b) <= slack, `${a} is not ${b}`);
const spotAt = (at: Omit<Facing, 'yaw' | 'pitch'>, yaw = 0): Spot => {
  const {place, floor, surface, position: [x, y]} = at, position = [x, y] as const;
  if (place === 'cabin') return {place, floor, position, yaw};
  if (place === 'treehouse' || place === 'ship') return {place, surface, position, yaw};
  return {place: 'yard', position, yaw};
};
const placed = (result: ReturnType<typeof restingPlace>): Spot => {
  assert.ok(typeof result === 'object', String(result));
  return result;
};
// Whether the visitor's own walker can stand there.
function stands({place, floor = 0, surface, position}: Spot) {
  const pose = {surface: surface ?? '', position: [...position], yaw: 0, pitch: 0};
  if (place === 'yard') return oakValid(S, {position});
  if (place === 'cabin') return !!floorArea(I, floor, position);
  return place === 'ship' ? validShipPose(pose) : validOakPose({...pose, place});
}
const levels = [oakRooms, upperRooms, canopyRooms, crownRooms];

// The triangles a merged mesh holds in the plan, [x, y, up], within its given ranges.
function* triangles(mesh: THREE.Mesh, ranges: readonly {first: number; count: number}[]) {
  const p = mesh.geometry.getAttribute('position'), index = mesh.geometry.index;
  const at = (i: number) => [p.getX(i), -p.getZ(i), p.getY(i)];
  for (const {first, count} of ranges) for (let i = 0, n = index ? index.count : p.count; i < n; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => index ? index.getX(i + k) : i + k);
    if (a >= first && a < first + count) yield [at(a), at(b), at(c)];
  }
}
// Metres in the plan from a point to a triangle seen from above, and the triangle's height there when it lies over the point.
function under([x, y]: readonly number[], t: readonly (readonly number[])[]) {
  let away = Infinity;
  for (let i = 0; i < 3; i++) {
    const [ax, ay] = t[i], [bx, by] = t[(i + 1) % 3], dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
    const k = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
    away = Math.min(away, Math.hypot(x - ax - k * dx, y - ay - k * dy));
  }
  const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = t, area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
  if (Math.abs(area) < 1e-12) return {away, height: null};
  const v = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area, w = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area;
  return v < -1e-9 || w < -1e-9 || v + w > 1 + 1e-9 ? {away, height: null} : {away: 0, height: az + v * (bz - az) + w * (cz - az)};
}
const isRange = (value: unknown): value is MeshRange => typeof value === 'object' && value !== null
  && 'mesh' in value && typeof value.mesh === 'string' && 'first' in value && typeof value.first === 'number' && 'count' in value && typeof value.count === 'number';
const rangesOf = (group: THREE.Object3D, id: string): MeshRange[] => {
  const pieces: unknown = group.userData.pieces, found: unknown = pieces instanceof Map ? pieces.get(id) : undefined;
  return Array.isArray(found) ? found.filter(isRange) : [];
};
const rim = ([x, y]: readonly number[], r: number) => Array.from({length: 12}, (_, i) => [x + r * Math.sin(i * Math.PI / 6), y + r * Math.cos(i * Math.PI / 6)]);

test('every home, fallback and arrival is sound', () => {
  const footprints: Record<string, readonly (readonly number[])[]> = {};
  for (const e of I.furniture) { const outline = corners(e); if (outline) footprints[e.id] = outline; }
  const box = ([x, y]: readonly number[], long: number, wide: number, yaw: number) => [[1, 1], [1, -1], [-1, -1], [-1, 1]]
    .map(([u, v]) => [x + u * long / 2 * Math.sin(yaw) + v * wide / 2 * Math.cos(yaw), y + u * long / 2 * Math.cos(yaw) - v * wide / 2 * Math.sin(yaw)]);
  for (const b of S.beds) footprints[b.id] = box(b.center, b.size[0], b.size[1], b.yaw);
  const [tableX, tableY, wide, deep] = oakFittings.table;
  footprints.table = box([tableX, tableY], deep, wide, 0);
  // How far inside an outline a point is.
  const inside = (outline: readonly (readonly number[])[], p: readonly number[]) => {
    const sides = outline.map(([ax, ay], i) => {
      const [bx, by] = outline[(i + 1) % outline.length];
      return ((bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax)) / Math.hypot(bx - ax, by - ay);
    });
    return Math.max(Math.min(...sides), Math.min(...sides.map(d => -d)));
  };
  for (const {id, home, below, stand, arrive} of MEMENTOS) {
    assert.ok(stands(arrive), `${id} arrives where it can stand`);
    assert.ok(!stand || stands(stand), `${id} stands`);
    const away = gap(arrive.position, home.position);
    assert.ok(away >= (id === 'rope' ? .5 : .9) && away <= REST.reach, `${id}: ${away.toFixed(3)} m`);
    const from = {pitch: 0, ...(stand ?? arrive), position: [...(stand ?? arrive).position]};
    assert.equal(inReach(from, [{id, spot: home}]), id, `${id} is in reach`);
    for (const at of [from, {...arrive, position: [...arrive.position]}]) if (inReach(at, [{id, spot: home}])) assert.ok(nearHome(at, home), `${id} can be put back from where it was picked up, ${gap(at.position, home.position).toFixed(2)} m off`);
    if (home.on === undefined) { assert.ok(canRest(home), `${id} at home`); assert.equal(below, undefined, id); continue; }
    assert.equal(canRest(home), false, `${id} lies on something solid`);
    assert.ok(inside(required(footprints[home.on], home.on), home.position) >= .06, `${id} is on the ${home.on}`);
    // A garden bed is drawn with the yard, so the seeds need nowhere else.
    if (home.on === 'corn') continue;
    assert.ok(below && canRest(below), `${id} below`);
    assert.equal(inReach(from, [{id, spot: below}]), id, `${id} below is in reach`);
    const piece = I.furniture.find(e => e.id === home.on);
    assert.equal(home.height, piece ? KINDS[piece.kind].height : TABLE_HEIGHT, id);
  }
});

// Half the width of each object, from the sizes in the design.
const HALF = {candlestick: .06, glasses: .075, compass: .055, bell: .06, seeds: .07} as const;
test('what lies on the cottage furniture stays on its top and touches nothing set there', () => {
  const inside = buildInterior(THREE, {interior: I, art: stubArt(), openings: viewOpenings(I, S, LAKESIDE_DRESSING)});
  inside.buildRest();
  const drawn = (id: string) => inside.scene.children.flatMap(group => rangesOf(group, id)
    .flatMap(range => [...triangles(meshOf(group.getObjectByName(range.mesh)), [range])]));
  for (const id of ['candlestick', 'glasses', 'compass'] as const) {
    const {home} = memento(id), top = (home.floor ?? 0) * I.floorRise + required(home.height, id);
    const bearing = drawn(required(home.on, id));
    for (const p of [home.position, ...rim(home.position, HALF[id])]) {
      const height = Math.max(...bearing.map(t => under(p, t).height ?? -Infinity));
      near(height, top, .012);
    }
    const others = I.furniture.filter(e => e.on === home.on);
    assert.ok(others.length > 0, id);
    for (const other of others) {
      const parts = drawn(other.id);
      assert.ok(parts.length > 0, `${other.id} is drawn`);
      const nearest = Math.min(...parts.filter(t => t.some(p => p[2] < top + .25)).map(t => under(home.position, t).away));
      assert.ok(nearest > HALF[id], `${id} and ${other.id}: ${nearest.toFixed(3)} m`);
    }
  }
  // A rug lifts what is on it by its own thickness.
  for (const rug of I.furniture.filter(e => KINDS[e.kind].standing === 'walk-over')) {
    const at = {place: 'cabin' as const, floor: required(I.rooms.find(r => r.id === rug.room), rug.room).floor, position: [required(rug.at, rug.id)[0], required(rug.at, rug.id)[1]] as const, yaw: 0};
    const height = Math.max(...drawn(rug.id).map(t => under(at.position, t).height ?? -Infinity));
    near(restHeight(at), height, .003);
  }
  inside.dispose();
});

test('the bell stands on the hall table, clear of the cloth, the cups and the pot', () => {
  const {home} = memento('bell'), top = FORK + required(home.height, 'height'), r = HALF.bell;
  const tops: number[] = [];
  const box = (x: number, y: number, z: number, w: number, d: number, h: number) => {
    const across = Math.max(0, Math.abs(home.position[0] - x) - w / 2), along = Math.max(0, Math.abs(home.position[1] - y) - d / 2);
    if (z + h / 2 > top + .001 && Math.hypot(across, along) < r) assert.fail(`a box at ${x}, ${y}, ${z}`);
    if (Math.abs(home.position[0] - x) + r <= w / 2 && Math.abs(home.position[1] - y) + r <= d / 2) tops.push(z + h / 2);
  };
  const rod = (points: readonly (readonly number[])[]) => {
    for (const [x, y, z, thick] of points) if (z > top) assert.ok(gap([x, y], home.position) > r + thick, `a rod at ${x}, ${y}, ${z}`);
  };
  setForkTable({box, rod});
  near(Math.max(...tops), top);
});

test('the seed packet lies on the soil inside the boards, as drawn, and clear of what grows there in any year', () => {
  const {home} = memento('seeds');
  const garden = buildGarden(THREE, {space: S, dressing: LAKESIDE_DRESSING, art: stubArt()});
  const all = (name: string) => [...triangles(meshOf(garden.object.getObjectByName(name)), [{first: 0, count: Infinity}])], soil = all('soil');
  // None of it comes up through the light, which lies 2 mm higher than the packet does.
  const top = restHeight(home) + required(home.height, 'height'), over = (p: readonly number[]) => Math.max(...soil.map(t => under(p, t).height ?? -Infinity)) - top, far = lightReach(home, .25, 32);
  for (const p of [home.position, ...rim(home.position, .07)]) assert.ok(over(p) > -.007, `${over(p)}`);
  for (const [i, r] of far.entries()) for (const k of [0, .25, .5, .75, .98]) { const a = i / 16 * Math.PI, z = over([home.position[0] + k * r * Math.sin(a), home.position[1] + k * r * Math.cos(a)]); assert.ok(z > -.01 && z < .002, `${z}`); }
  assert.ok(Math.min(...all('beds').map(t => under(home.position, t).away)) > .12);
  // From where the visitor arrives, the end board hides no more of the soil than leaves some of the light to be seen before the packet.
  const {arrive} = memento('seeds'), lip = LAKESIDE_DRESSING.garden.lip, bed = required(S.beds.find(b => b.id === 'corn'), 'corn'), from = gap(arrive.position, bed.center) - bed.size[0] / 2 + LAKESIDE_DRESSING.garden.board;
  const hidden = LAKESIDE_DRESSING.garden.board + lip * from / (restHeight(arrive) + S.eyeHeight - top - lip), end = bed.size[0] / 2 - Math.abs((home.position[0] - bed.center[0]) * Math.sin(bed.yaw) + (home.position[1] - bed.center[1]) * Math.cos(bed.yaw));
  assert.ok(end - HALF.seeds - hidden > .04, `${end}, ${hidden}`);
  for (const year of [0, 1, 2, 3]) for (const {foot} of gardenPlan(S, LAKESIDE_DRESSING, year).plants) assert.ok(gap(foot, home.position) > .2, `year ${year}`);
});

test('the lantern faces the door carved in the landing wall', () => {
  const {arrive} = memento('lantern');
  near(rootLamp[1] - .067, -HEART.far);
  near(Math.abs(arrive.yaw), heading([0, 0], [0, -1]));
});

test('stairs refuse', () => {
  const [d0, d1] = I.stair.d, on: Facing[] = [];
  for (const t of [.05, .5, .95]) for (const floor of [0, 1]) on.push(facing(cabin(floor, 10.35, d0 + t * (d1 - d0))));
  for (const f of oakFlights) for (const t of [.05, .5, .95]) { const [x, y] = stairPoint(f, t); on.push(facing(oak(f.id, x, y))); }
  for (const [i, surface] of ['30:0', '30:1', '30:2'].entries()) for (const step of [3, 12, 21]) { const [x, y] = spiralPoint(24 * i + step); on.push(facing(oak(surface, x, y))); }
  for (const step of [1, 10, 19]) on.push(facing({place: 'yard', surface: 'stair', position: oakPoint(step)}));
  for (const f of FLIGHTS) on.push(facing(ship(f.id, (f.s0 + f.s1) / 2, (f.p0 + f.p1) / 2)));
  // Two steps in the Entrance Hall, and those at each end of the main deck.
  on.push(facing(oak('01', 4, -9.4)), facing(oak('01', 4, -8.6)), facing(ship('weather', 5.6, 0)), facing(ship('weather', 32.2, 2)));
  for (const at of on) for (const yaw of [0, 1.6, 3.1, 4.7]) {
    assert.equal(restingPlace({...at, yaw}, []), 'stair', JSON.stringify(at));
    if (at.surface !== 'stair') assert.equal(canRest(spotAt(at)), false, JSON.stringify(at));
  }
  // Facing a stair from its foot or head, nothing is put on it.
  for (const at of [facing(cabin(0, 10.35, 1.2)), facing(oak('29', 0, -1.7), -1.57), facing(ship('weather', 7.1, 1.6), 1.57)]) {
    const spot = restingPlace(at, []);
    assert.ok(spot === 'full' || Math.abs(heading(at.position, placed(spot).position) - at.yaw) > .5, JSON.stringify(spot));
  }
});

test('the landing at the oak’s door has no room, being all doorway and stair', () => {
  for (const yaw of [0, 1.6, 3.1, 4.7]) for (const d of [.2, .62, 1.1]) {
    assert.equal(restingPlace(facing({place: 'yard', surface: 'landing', position: oakLanding(d)}, yaw), []), 'full');
  }
  assert.equal(canRest({place: 'yard', surface: 'landing', position: [oakLanding(.8)[0], oakLanding(.8)[1]], yaw: 0}), false);
});

test('doorways and door swings refuse', () => {
  for (const o of I.openings) for (const off of [0, .3, -.3]) {
    const mid = (o.span[0] + o.span[1]) / 2;
    const at = o.line === 'a' ? cabin(o.floor, o.at + off, mid) : cabin(o.floor, mid, o.at + off);
    assert.equal(canRest(spotAt(at)), false, `${o.id} ${off}`);
  }
  // The leaf turns about the hall's west corner of the doorway: a metre round it.
  const {a, width} = I.door, hinge = I.doorLeaf.a;
  for (let i = 0; i <= 18; i++) for (const r of [.3, .6, .95]) {
    const t = i * Math.PI / 36;
    assert.equal(canRest(spotAt(cabin(0, hinge + r * width * Math.cos(t), r * width * Math.sin(t)))), false);
  }
  assert.equal(canRest(spotAt(cabin(0, a, .2))), false);
  assert.equal(canRest(spotAt(cabin(0, a, 1.3))), true);

  // A doorway downstairs is nothing to the floor above it.
  assert.equal(canRest(spotAt(cabin(0, 14.3, 5.5))), false);
  assert.equal(canRest(spotAt(cabin(1, 14.3, 5.5))), true);

  let doors = 0;
  for (const rooms of levels) for (const {id, bounds: [w, e, s, n], north, south, east, west} of rooms) {
    const middles = [...(north ?? []).map(([u, , kind]) => ({p: [u, n], kind})), ...(south ?? []).map(([u, , kind]) => ({p: [u, s], kind})),
      ...(east ?? []).map(([v, , kind]) => ({p: [e, v], kind})), ...(west ?? []).map(([v, , kind]) => ({p: [w, v], kind}))];
    for (const {p: [x, y], kind} of middles) {
      assert.equal(canRest(spotAt(oak(id, x, y))), false, `${id} ${kind}`);
      if (kind === undefined || kind === 'door') for (const [dx, dy] of [[.3, 0], [-.3, 0], [0, .3], [0, -.3]]) {
        const inside = (x === w || x === e) === (dx !== 0);
        if (inside) assert.equal(canRest(spotAt(oak(id, x + dx, y + dy))), false, `beside ${id}`);
      }
      doors++;
    }
  }
  assert.ok(doors > 90, String(doors));
  for (const [surface, y] of [['02', -HEART.neckEnd - .2], ['29', -HEART.neckEnd], ['29', -HEART.neckEnd + .3], ['31', -HEART.shaft]] as const) {
    assert.equal(canRest(spotAt(oak(surface, 0, y))), false, `${surface} ${y}`);
  }

  for (const o of OPENINGS) {
    const at = spotAt(ship(o.surface, (o.s0 + o.s1) / 2, (o.p0 + o.p1) / 2));
    // The way aloft is overhead: under it is open deck, and over it are the lookout's boards.
    if (o.id === 'aloft') assert.ok(canRest(at));
    else assert.equal(canRest(at), false, o.id);
  }
  for (const o of OPENINGS.filter(o => o.kind === 'grating' || o.kind === 'well')) for (const s of [o.s0 - .05, o.s0 + .1, o.s1 + .05]) {
    assert.equal(canRest(spotAt(ship(o.surface, s, (o.p0 + o.p1) / 2))), false, `${o.id} edge`);
  }
  for (const {s} of STEPS) for (const off of [-.1, .1]) assert.equal(canRest(spotAt(ship('weather', s + off, 0))), false, `step ${s}`);
});

test('the yard keeps things off the water, the cottage, the oak, the beds and everything else that stands in it', () => {
  const refused = (x: number, y: number, what: string) => assert.equal(canRest(spotAt(yard(x, y))), false, what);
  for (let x = -13; x < 39; x += 1.3) for (let y = -15; y < 23; y += .7) {
    const p = [x, y];
    if (shoreDistance(S, x, y) < .25 || S.colliders.some(c => inCollider(c, p))) refused(x, y, `${x}, ${y}`);
  }
  const {center, size, yaw} = S.cabin;
  for (const a of [-.5, 0, .5]) for (const b of [-.5, 0, .5]) {
    const u = a * size[0], v = b * size[1];
    refused(center[0] + u * Math.sin(yaw) + v * Math.cos(yaw), center[1] + u * Math.cos(yaw) - v * Math.sin(yaw), 'cottage');
  }
  const [doorX, doorY] = doorPosition(S, LAKESIDE_DRESSING);
  refused(doorX, doorY, 'front door');
  refused(S.oak.position[0], S.oak.position[1], 'trunk');
  for (const {position: [x, y]} of OAK_POSTS) refused(x + .2, y, 'stair post');
  for (const step of [2, 8]) { const [x, y] = oakPoint(step); refused(x, y, 'under the stair'); }
  for (const {foot: [x, y]} of pathLightPlan(S, LAKESIDE_DRESSING)) { refused(x + .1, y, 'path light'); assert.ok(canRest(spotAt(yard(x + .2, y)))); }
  // The dry stone wall is half a metre thick, about the line it follows.
  refused(39.7, 10, 'yard wall'); refused(20, 23.7, 'yard wall');
  assert.ok(canRest(spotAt(yard(39.6, 10))));
  assert.ok(canRest(spotAt(yard(20, 15))));
});

test('things stay clear of what stands out from the walls and the ends of stairs', () => {
  // Each found by looking in the built scenes for whatever is drawn within a hand's breadth of the floor there.
  for (const [at, what] of [[cabin(0, 10.35, 1.42), 'first step of the cottage stair'], [cabin(1, 10.35, 5.48), 'and its last'],
    [cabin(0, 1.05, 3.5), 'edge of the hearth stone'], [oak('02', 6.18, -2.4), 'foot of the hall stair'], [oak('02', 5.4, -2.35), 'its newel'], [oak('02', -2.72, .3), 'bark'], [oak('02', 3.3, 5.27), 'window post'],
    [oak('31', -1.8, -3.9), 'root'], [oak('29', .4, -1.3), 'spiral newel'], [ship('weather', 7.32, 1.6), 'hatch'], [ship('living', 10.25, 1.6), 'foot of the ship’s stair'],
    [ship('living', 1, -2.66), 'rib'], [ship('lookout', 15.5, 1.12), 'lookout rail'], [ship('weather', 17.8, .1), 'rope ladder']] as const) {
    assert.equal(canRest(spotAt(at)), false, what);
  }
});

test('in the Heartwood, things lie in an alcove and not across the treads that pass it', () => {
  for (const n of niches) {
    const at = (depth: number) => { const [x, y] = spiralPoint(n.step, depth); return spotAt(oak(n.id, x, y)); };
    assert.equal(canRest(at(2.3)), false, n.id);
    assert.equal(canRest(at(3)), true, n.id);
  }
});

test('it answers for any spot at all', () => {
  const good = spotAt(cabin(0, 9, 1.4));
  assert.ok(canRest(good));
  const bad: Spot[] = [{...good, floor: 2}, {...good, floor: undefined}, {...good, floor: NaN}, {...good, position: [NaN, 1]}, {...good, position: [9, Infinity]}, {...good, yaw: NaN},
    ...['constructor', '__proto__', 'nowhere', '', 'A', '30:1'].flatMap(surface => (['treehouse', 'ship'] as const).map(place => ({place, surface, position: [0, 0] as const, yaw: 0}))),
    {place: 'treehouse', position: [0, 0], yaw: 0}, {place: 'ship', position: [18, 0], yaw: 0}, {place: 'yard', surface: 'stair', position: [0, 0], yaw: 0},
    {place: 'yard', position: [NaN, 0], yaw: 0}];
  for (const spot of bad) {
    assert.equal(canRest(spot), false, JSON.stringify(spot));
    assert.equal(settle({found: ['bell'], where: {...untouched.where, bell: spot}}).where.bell, 'bag');
    const {place, floor, surface, position, yaw} = spot;
    assert.equal(typeof restHeight(spot), 'number');
    assert.equal(restTilt(spot).length, 3);
    const lands = restingPlace({place, floor, surface, position: [...position], yaw, pitch: 0}, [spot]);
    assert.ok(typeof lands === 'string' || canRest(lands), JSON.stringify(spot));
    if (Number.isFinite(yaw)) assert.equal(inReach(facing(cabin(0, 9, 1.4)), [{id: 'bell', spot}]), null, JSON.stringify(spot));
  }
});

test('it lands ahead, or beside when a wall is ahead', () => {
  const open = facing(cabin(0, 8.7, 3), .4), ahead = placed(restingPlace(open, []));
  near(gap(ahead.position, open.position), REST.ahead);
  near(heading(open.position, ahead.position), .4);
  near(ahead.yaw, .4);
  assert.equal(ahead.floor, 0);
  // The living room's back wall is at d = 7, and the visitor .3 m short of its face.
  const wall = facing(cabin(0, 6.4, 7 - I.wall / 2 - .3)), beside = placed(restingPlace(wall, []));
  assert.ok(beside.position[1] < 7 - I.wall / 2 - REST.radius + 1e-9);
  assert.ok(Math.abs(heading(wall.position, beside.position)) > .5);
  near(beside.yaw, heading(wall.position, beside.position));
  // A thin wall is not reached over, though the floor beyond it is free.
  const thin = facing(cabin(0, 12.4, 3.65)), beyond = spotAt(cabin(0, 12.4, 3.65 + REST.ahead));
  assert.ok(canRest(beyond));
  assert.ok(placed(restingPlace(thin, [])).position[1] < 4 - I.wall / 2);
  // Nor is a table: from its side the far floor is free, but the way is not.
  const seat = facing(cabin(0, 3.15, 3.5), -Math.PI / 2);
  assert.ok(placed(restingPlace(seat, [])).position[0] > 2.9);
});

test('what stands by the crown rail is set down inside it', () => {
  for (const [x, yaw] of [[-7.3, Math.PI / 2], [-14.6, -Math.PI / 2]] as const) {
    const spot = placed(restingPlace(facing(oak('28', x, 1), yaw), []));
    assert.ok(spot.position[0] > -15 && spot.position[0] < -7 && spot.surface === '28');
  }
});

test('objects never overlap', () => {
  for (const at of [facing(cabin(0, 8.7, 3)), facing(yard(-3, 5)), facing(oak('28', -12.5, -3), 2), facing(ship('weather', 14, 1), 1)]) {
    const down: Spot[] = [];
    let last: ReturnType<typeof restingPlace> | null = null;
    for (let i = 0; i < 12; i++) {
      last = restingPlace(at, down);
      if (typeof last === 'string') { assert.equal(last, 'full'); break; }
      down.push(last);
    }
    assert.ok(down.length >= 4, `${down.length} from ${JSON.stringify(at)}`);
    assert.equal(last, 'full', 'nine places at most, so twelve never fit from one pose');
    for (const [i, a] of down.entries()) for (const b of down.slice(i + 1)) assert.ok(gap(a.position, b.position) >= REST.apart, `${a.position} ${b.position}`);
  }
  // Something on the other floor is not in the way.
  const at = facing(cabin(1, 8.3, 3.5)), up = placed(restingPlace(at, []));
  assert.deepEqual(restingPlace(at, [{...up, floor: 0}]), up);
  assert.notDeepEqual(restingPlace(at, [up]), up);
});

test('a wall hides what is behind it', () => {
  const spot = spotAt(cabin(0, 3, 7.5));
  assert.equal(inReach(facing(cabin(0, 3, 6.7)), [{id: 'bell', spot}]), null);
  assert.equal(inReach(facing(cabin(0, 5, 6.7)), [{id: 'bell', spot: spotAt(cabin(0, 5, 7.5))}]), 'bell', 'but not in the doorway beside it');
  // The oak: across the wall of the Workshop, through its doorway, and round the Heartwood.
  assert.equal(inReach(facing(oak('02', 8.5, 1), Math.PI / 2), [{id: 'bell', spot: spotAt(oak('05', 9.4, 1))}]), null);
  assert.equal(inReach(facing(oak('02', 8.5, -3.25), Math.PI / 2), [{id: 'bell', spot: spotAt(oak('05', 9.4, -3.25))}]), 'bell');
  assert.equal(inReach(facing(oak('02', 0, -3.3)), [{id: 'bell', spot: spotAt(oak('29', 0, -1.9))}]), 'bell');
  assert.equal(inReach(facing(oak('02', 1.2, -2.9), -.7), [{id: 'bell', spot: spotAt(oak('29', 0, -1.7))}]), null);
  // Round the corner of the alcove that stands out into the hall.
  const by = (depth: number, side: number) => { const [x, y] = spiralPoint(8, depth, side); return oak('02', x, y); };
  const alcove = facing(by(4.2, 0)), aside = by(3.4, 1.2);
  assert.ok(validOakPose({...alcove, place: 'treehouse', surface: '02'}) && canRest(spotAt(aside)));
  assert.equal(inReach({...alcove, yaw: heading(alcove.position, aside.position)}, [{id: 'bell', spot: spotAt(aside)}]), null);
  // The cottage: round the chimney breast.
  const fire = facing(cabin(0, .8, 3.4)), recess = cabin(0, .35, 4.72);
  assert.ok(canRest(spotAt(recess)));
  assert.equal(inReach(fire, [{id: 'bell', spot: spotAt(recess)}]), null);
  // The ship: through a bulkhead, and through its door.
  assert.equal(inReach(facing(ship('living', 11.2, 2.6), Math.PI / 2), [{id: 'bell', spot: spotAt(ship('living', 12, 2.9))}]), null);
  assert.equal(inReach(facing(ship('living', 11.2, 0), Math.PI / 2), [{id: 'bell', spot: spotAt(ship('living', 12.2, 0))}]), 'bell');
  assert.equal(inReach(facing(ship('weather', 11.2, 2.6), Math.PI / 2), [{id: 'bell', spot: spotAt(ship('weather', 12, 2.9))}]), 'bell', 'the deck above has no bulkhead');
  // The yard: round the corner of the cottage.
  const {center: [x, y], size: [long, short], yaw} = S.cabin;
  const at = (a: number, b: number) => yard(x + a * Math.sin(yaw) + b * Math.cos(yaw), y + a * Math.cos(yaw) - b * Math.sin(yaw));
  const corner = facing(at(long / 2 + .5, short / 2 - .6)), round = at(long / 2 - .6, short / 2 + .5);
  assert.equal(inReach({...corner, yaw: heading(corner.position, round.position)}, [{id: 'bell', spot: spotAt(round)}]), null);
});

test('home is near only on this side of a wall', () => {
  // The bathroom is behind the study's cabinet.
  assert.equal(nearHome(facing(cabin(0, 13.6, 4.75)), memento('glasses').home), false);
  assert.equal(nearHome(facing(cabin(0, 13.6, 2.9)), memento('glasses').home), true);
  assert.equal(nearHome(facing(cabin(1, 5.8, 10.5)), memento('compass').home), true);
  assert.equal(nearHome(facing(cabin(0, 5.8, 10.5)), memento('compass').home), false);
  assert.equal(nearHome(facing({position: [.2, .2]}), memento('brush').home), true);
  assert.equal(nearHome(facing({position: [-1, .2]}), memento('brush').home), false);
});

test('the one nearest the middle of the view is offered', () => {
  const at = facing(cabin(0, 8.7, 3)), put = (turn: number, far: number) => spotAt(cabin(0, 8.7 + far * Math.sin(turn), 3 + far * Math.cos(turn)));
  const left = {id: 'bell' as const, spot: put(-.5, .5)}, middle = {id: 'rope' as const, spot: put(.1, 1.5)}, behind = {id: 'boat' as const, spot: put(3, .5)};
  assert.equal(inReach(at, [left, middle, behind]), 'rope');
  assert.equal(inReach(at, [left, behind]), 'bell');
  assert.equal(inReach(at, [behind]), null);
  assert.equal(inReach({...at, yaw: 3 - 4 * Math.PI}, [left, middle, behind]), 'boat');
  assert.equal(inReach(at, [{id: 'rope', spot: put(0, 1.59)}]), 'rope');
  assert.equal(inReach(at, [{id: 'rope', spot: put(0, 1.61)}]), null);
  assert.equal(inReach(at, [{id: 'rope', spot: put(REST.view - .01, 1)}]), 'rope');
  assert.equal(inReach(at, [{id: 'rope', spot: put(REST.view + .01, 1)}]), null);
  assert.equal(inReach(at, []), null);
});

test('things upstairs are out of reach from below', () => {
  const at = cabin(0, 8.3, 4), up = spotAt(cabin(1, 8.3, 4.6)), down = spotAt(cabin(0, 8.3, 4.6));
  assert.equal(inReach(facing(at), [{id: 'bell', spot: up}]), null);
  assert.equal(inReach(facing(at), [{id: 'bell', spot: down}]), 'bell');
  assert.equal(inReach(facing({...at, floor: 1}), [{id: 'bell', spot: down}]), null);
  assert.equal(inReach(facing(yard(8.3, 4)), [{id: 'bell', spot: down}]), null);
  // The Heartwood's landings lie over one another.
  const [x, y] = spiralPoint(24, 3), [u, v] = spiralPoint(24, 2.6);
  assert.equal(inReach(facing(oak('knothole', u, v), Math.PI), [{id: 'bell', spot: spotAt(oak('knothole', x, y))}]), 'bell');
  assert.equal(inReach(facing(oak('31', u, v), Math.PI), [{id: 'bell', spot: spotAt(oak('knothole', x, y))}]), null);
});

test('a spot inside furniture goes to the bag', () => {
  const table = required(I.furniture.find(e => e.id === 'low-table')?.at, 'low-table');
  const porch: Spot = {place: 'treehouse', surface: '11', position: [3.5, -18], yaw: 1};
  const held = MEMENTO_IDS.reduce((b, id) => pickUp(b, id), untouched);
  const b = setDown(setDown(held, 'bell', spotAt(cabin(0, table[0], table[1]))), 'boat', porch), settled = settle(b);
  assert.equal(settled.where.bell, 'bag');
  assert.deepEqual(settled.where.boat, porch);
  assert.deepEqual(settled.found, b.found);
  assert.deepEqual(Object.keys(settled.where).sort(), [...MEMENTO_IDS].sort());
  assert.ok(Object.isFrozen(settled) && Object.isFrozen(settled.where));
  assert.equal(settle(settled), settled);
  assert.equal(settle(untouched), untouched, 'the homes on furniture are not judged');
  assert.equal(settle(held), held);
});

test('the slope at the water’s edge is allowed', () => {
  const {home} = memento('stone');
  assert.ok(canRest(home));
  const [x, y, z] = restTilt(home);
  assert.ok(z < 1 && z > .9);
  near(Math.hypot(x, y, z), 1);
  // The bank falls away from the meadow, so the ground leans toward the water.
  const down = shoreDistance(S, home.position[0] + .5 * x / Math.hypot(x, y), home.position[1] + .5 * y / Math.hypot(x, y));
  assert.ok(down < shoreDistance(S, ...home.position));
  const bridge = spotAt(oak('24', 4, 9)), [bx, by, bz] = restTilt(bridge);
  assert.ok(canRest(bridge) && bz < 1 && bx < 0);
  near(by, 0);
  for (const at of [cabin(1, 8.3, 3.5), oak('28', -12.5, -3), oak('31', 1, -4), ship('weather', 14, 1)]) {
    assert.ok(canRest(spotAt(at)));
    assert.deepEqual([...restTilt(spotAt(at))], [0, 0, 1]);
  }
});

function* everyPose(): Generator<Facing> {
  for (const at of standable()) if (at.place !== 'yard') yield facing({...at, position: [...at.position]});
  for (let x = -14; x <= 40; x += 1.5) for (let y = -16; y <= 24; y += 1.5) if (oakValid(S, {position: [x, y]})) yield facing(yard(x, y));
  // Close about the cottage, the beds and the oak.
  for (let x = 2; x <= 26; x += .75) for (let y = 1; y <= 13; y += .75) if (oakValid(S, {position: [x, y]})) yield facing(yard(x, y));
}
/** Sets something down from each pose, facing four ways, and counts by area how often there is no room. */
function sweep() {
  const tally = new Map<string, {full: number; all: number}>();
  for (const at of everyPose()) for (let i = 0; i < 4; i++) {
    const from = {...at, yaw: i * Math.PI / 2 + .2}, spot = restingPlace(from, []), what = JSON.stringify(from);
    if (spot === 'stair') continue;
    const key = areaAt(from)?.id ?? '?', seen = tally.get(key) ?? {full: 0, all: 0};
    tally.set(key, seen);
    seen.all++;
    if (spot === 'full') { seen.full++; continue; }
    assert.ok(canRest(spot), what);
    assert.equal(spot.place, from.place, what);
    assert.equal(spot.floor, from.floor, what);
    if (from.place === 'ship') assert.equal(spot.surface, from.surface, what);
    assert.ok(Math.abs(restHeight(spot) - restHeight(spotAt(from))) <= .6, what);
    const turned = {...from, yaw: heading(from.position, spot.position)};
    near(spot.yaw, turned.yaw);
    assert.equal(inReach(turned, [{id: 'bell', spot}]), 'bell', what);
    const b = setDown(pickUp(untouched, 'bell'), 'bell', spot);
    assert.deepEqual(b.where.bell, spot, what);
    assert.equal(settle(b), b, what);
  }
  return tally;
}
test('wherever one can stand, what is set down lies soundly and can be picked up again', t => {
  const tally = sweep(), places = new Map<string, {full: number; all: number}>();
  for (const [area, {full, all}] of tally) {
    const place = area.split(':')[0], sum = places.get(place) ?? {full: 0, all: 0};
    places.set(place, {full: sum.full + full, all: sum.all + all});
  }
  for (const [place, {full, all}] of places) t.diagnostic(`${place}: ${(100 * full / all).toFixed(1)}% of ${all} full`);
  for (const [area, {full, all}] of tally) if (full / all > .25) t.diagnostic(`${area}: ${(100 * full / all).toFixed(0)}% of ${all} full`);
  assert.deepEqual([...places.keys()].sort(), ['cabin', 'oak', 'ship', 'yard']);
  // In the yard, not among the shrubs at the cottage's foot, about which there are more poses than elsewhere.
  for (const [place, {full, all}] of places) assert.ok(full / all < (place === 'yard' ? .03 : .02), `${place} has room almost everywhere`);
  // Every room was tried, and none is without a place for anything. A stair has no name.
  for (const [id, {name}] of AREAS) if (name) assert.ok(required(tally.get(id), id).full < required(tally.get(id), id).all, id);
});
