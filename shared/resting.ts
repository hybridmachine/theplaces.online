// Where an object can lie, and which one a visitor can reach. Pure: no three.js. The floor is whatever the walkers of
// each place may stand on, asked for something much narrower than a visitor and further from doors and stairs.
import {freezeCopy} from './freeze.ts';
import {hasKey} from './guards.ts';
import {KINDS, footprint} from './furniture.ts';
import {floorArea, inSweep, indoorHeight, onStair, wallSegments} from './interior.ts';
import {LAKESIDE_DRESSING, pathLightPlan, shrubPlan} from './lakeside-dressing.ts';
import {LAKESIDE_INTERIOR} from './lakeside-interior.ts';
import {MEMENTOS} from './lakeside-mementos.ts';
import {LAKESIDE_SPACE} from './lakeside-space.ts';
import {MEMENTO_IDS, type Belongings, type MementoId, type Spot, type Where} from './mementos.ts';
import {HEART, heartBlocks, heartNext, isHeart, validHeart} from './oak-heartwood.ts';
import {canopyRooms, crownRooms, crownRose, entrance, highBridgeHeight, oakEye, oakFittings, oakFlights, oakNames, oakNext, oakRooms, outdoors, upperRooms, validOakPose,
  type Gaps, type OakRoom} from './oak-rooms.ts';
import {CARPET, DECKS, FLIGHTS, OBSTACLES, OPENINGS, STEPS, deckHeight, type ShipOpening} from './ship-plan.ts';
import {validShipPose} from './ship-walk.ts';
import {wallDistance} from './space.ts';
import {oakHeight, oakValid} from './treehouse.ts';
import type {Pose} from './walker.ts';

/** Metres, and radians either side of straight ahead: the room kept round an object; how far ahead it is set down; the
 * least between two; how far from the line of a doorway; and what is in reach, to pick up or to put back in its place. */
export const REST = Object.freeze({radius: .12, ahead: .7, apart: .25, doorway: .35, reach: 1.6, view: Math.PI / 3});
export type Facing = Pose & {floor?: number; surface?: string};
type Point = readonly number[];
type At = {place?: string; floor?: number; surface?: string; position: Point};
type Box = readonly [number, number, number, number];   // x0, x1, y0, y1

// Heights further apart than this are different floors: more than a step, less than any storey.
const SAME_FLOOR = .6;
// The way to a spot is tried this often, for something half as thin again: no wall or rail is passed between two tries.
const STEP = .05, SLIM = .05;
const I = LAKESIDE_INTERIOR, S = LAKESIDE_SPACE;
const degrees = (n: number) => n * Math.PI / 180;
const distance = (p: Point, q: Point) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const heading = (from: Point, to: Point) => Math.atan2(to[0] - from[0], to[1] - from[1]);
const finite = (p: unknown): p is Point => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const inBox = ([x, y]: Point, [x0, x1, y0, y1]: Box, r = 0) => x > x0 - r && x < x1 + r && y > y0 - r && y < y1 + r;
const rim = ([x, y]: Point) => Array.from({length: 8}, (_, i) => [x + REST.radius * Math.sin(i * Math.PI / 4), y + REST.radius * Math.cos(i * Math.PI / 4)]);

// Where a straight line from p to q crosses the line x = `at` (or y = `at`, on axis 1), as the other coordinate.
function crossing(p: Point, q: Point, axis: 0 | 1, at: number): number | null {
  if ((p[axis] < at) === (q[axis] < at)) return null;
  const other = 1 - axis;
  return p[other] + (q[other] - p[other]) * (at - p[axis]) / (q[axis] - p[axis]);
}
const crosses = (p: Point, q: Point, axis: 0 | 1, at: number, lo: number, hi: number) => {
  const along = crossing(p, q, axis, at);
  return along !== null && along >= lo && along <= hi;
};
/** How near the straight line from p to q comes to a point. */
function passes(p: Point, q: Point, at: Point) {
  const dx = q[0] - p[0], dy = q[1] - p[1], length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((at[0] - p[0]) * dx + (at[1] - p[1]) * dy) / length)) : 0;
  return distance([p[0] + t * dx, p[1] + t * dy], at);
}
const throughBox = (p: Point, q: Point, [x0, x1, y0, y1]: Box) =>
  crosses(p, q, 0, x0, y0, y1) || crosses(p, q, 0, x1, y0, y1) || crosses(p, q, 1, y0, x0, x1) || crosses(p, q, 1, y1, x0, x1);

// ── the yard ──
// The dry stone wall is drawn this far either side of its line, and a path light's stake about this thick.
const WALL_HALF = .25, STAKE = .015;
const stakes = pathLightPlan(S, LAKESIDE_DRESSING).map(light => light.foot);
const yardClear = (p: Point, r: number) => oakValid(S, {position: p}) && !stakes.some(foot => distance(foot, p) < STAKE + r);
// A shrub's leaves hide what lies under them, and what is just beyond them from where it was set down.
const LEAVES = 1, shrubs = shrubPlan(S, LAKESIDE_DRESSING);
const pastShrub = (p: Point, q: Point) => shrubs.some(({foot, size}) => passes(p, q, foot) < LEAVES * size);
const restsInYard = (p: Point, yaw: number) => wallDistance(S, p) >= WALL_HALF + REST.radius && yardClear(p, REST.radius) && rim(p).every(q => yardClear(q, 0))
  && !pastShrub(p, [p[0] - REST.ahead * Math.sin(yaw), p[1] - REST.ahead * Math.cos(yaw)]);
// The foot of the oak's trunk spreads this far.
const TRUNK = .9;
const [cottageLong, cottageWide] = S.cabin.size;
const inCottage = ([x, y]: Point) => {
  const dx = x - S.cabin.center[0], dy = y - S.cabin.center[1], s = Math.sin(S.cabin.yaw), c = Math.cos(S.cabin.yaw);
  return [dx * s + dy * c, dx * c - dy * s];
};

// ── the cottage ──
const isFloor = (floor: unknown): floor is 0 | 1 => floor === 0 || floor === 1;
const {fireplace, door} = I;
// The raised stone before the fire. Its edge would show half of anything laid across it.
const hearth: Box = [fireplace.breast.depth, fireplace.breast.depth + fireplace.slab, fireplace.d - fireplace.breast.width / 2, fireplace.d + fireplace.breast.width / 2];
const stairBox: Box = [I.stair.a[0], I.stair.a[1], I.stair.d[0], I.stair.d[1]];
const cottageDoors = [...I.openings.map(o => ({floor: o.floor, axis: o.line === 'a' ? 0 : 1, at: o.at, span: o.span})),
  {floor: 0, axis: 1, at: 0, span: [door.a - door.width / 2, door.a + door.width / 2]}];
const cottageWalls = [0, 1].map(floor => wallSegments(I, floor).filter(w => w.solid));
// What lies flat would be lost under a rug, so it goes on top. Rugs are drawn thinner than their kinds say.
const RUG = .012;
const rugs = I.furniture.flatMap(e => {
  const box = KINDS[e.kind].standing === 'walk-over' ? footprint(e) : null, room = I.rooms.find(r => r.id === e.room);
  return box && room ? [{floor: room.floor, box: [box.a[0], box.a[1], box.d[0], box.d[1]] as const}] : [];
});

function restsInCottage(floor: 0 | 1, p: Point) {
  const r = REST.radius;
  if (!floorArea(I, floor, p, r)) return false;
  if (cottageDoors.some(o => o.floor === floor && Math.abs(p[o.axis] - o.at) < REST.doorway && p[1 - o.axis] > o.span[0] - r && p[1 - o.axis] < o.span[1] + r)) return false;
  // The walker may stand against the first step; an object would lie across it.
  if (inBox(p, stairBox, r)) return false;
  return floor === 1 || !(inBox(p, hearth, r) || inSweep(I, {a: [p[0] - r, p[0] + r], d: [p[1] - r, p[1] + r]}));
}

// ── the Old Oak ──
const levels: readonly (readonly OakRoom[])[] = [oakRooms, upperRooms, canopyRooms, crownRooms];
const isOakStair = (surface: string) => surface.startsWith('30:') || oakFlights.some(f => f.id === surface);
// The oak's posts, skirting and roots stand out this far from the lines its walker keeps to, its newels this far beyond the
// ends of a flight, and the bark this far out from the Heartwood's shaft.
const POSTS = .15, NEWEL = .1, BARK = .3;
function atFlightEnd(surface: string, [x, y]: Point) {
  const r = REST.radius;
  return oakFlights.some(f => {
    if (surface !== f.from && surface !== f.to) return false;
    const [run, side] = f.ns ? [Math.abs(y - f.y), Math.abs(x - f.x)] : [Math.abs(x - f.x), Math.abs(y - f.y)];
    return run >= f.length / 2 && run < f.length / 2 + NEWEL + r && side < f.width / 2 + NEWEL + r;
  });
}
// The Entrance Hall has steps up to the hall, all across it.
const onEntranceSteps = (surface: string, y: number, r = 0) => surface === '01' && y > entrance.start - r && y < entrance.start + entrance.count * entrance.run + r;
const isWay = (kind: string | undefined) => kind === undefined || kind === 'door';
const sides = ({bounds: [w, e, s, n], west, east, south, north}: OakRoom): {axis: 0 | 1; at: number; lo: number; hi: number; gaps: Gaps}[] =>
  [{axis: 0, at: w, lo: s, hi: n, gaps: west ?? []}, {axis: 0, at: e, lo: s, hi: n, gaps: east ?? []},
    {axis: 1, at: s, lo: w, hi: e, gaps: south ?? []}, {axis: 1, at: n, lo: w, hi: e, gaps: north ?? []}];

// Out on the open decks there are only rails.
const oakWalls = levels.map(rooms => rooms.filter(r => !outdoors(r)).flatMap(sides));

function inOakDoorway(surface: string, p: Point) {
  const reach = REST.doorway, r = REST.radius, [x, y] = p;
  // The arch from the hall into the Heartwood, and the one from the foot of the spiral to the Root Landing.
  const arch = surface === '29' || surface === '02' ? -HEART.neckEnd : surface === '31' ? -HEART.shaft : NaN;
  if (Math.abs(y - arch) < reach && Math.abs(x) < HEART.neck + r) return true;
  return levels.some(rooms => rooms.some(room => room.id === surface && inBox(p, [room.bounds[0], room.bounds[1], room.bounds[2], room.bounds[3]], r)
    && sides(room).some(({axis, at, gaps}) => Math.abs(p[axis] - at) < reach
      && gaps.some(([middle, width, kind]) => isWay(kind) && Math.abs(p[1 - axis] - middle) < width / 2 + r))));
}

function restsInOak(surface: string, p: Point) {
  const r = REST.radius, position = [...p];
  if (isOakStair(surface) || onEntranceSteps(surface, p[1], r) || atFlightEnd(surface, p) || inOakDoorway(surface, p)) return false;
  if (!validOakPose({place: 'treehouse', surface, position, yaw: 0, pitch: 0}, [], r + POSTS) || (surface === '02' && heartBlocks(p, r + BARK))) return false;
  // The Heartwood's floors run into the treads beside them.
  return !isHeart(surface) || rim(p).every(q => validHeart({surface, position: q}, 0));
}

// ── the Celestial ──
const isFlight = (surface: string) => FLIGHTS.some(f => f.id === surface);
const isDeck = (surface: string) => hasKey(DECKS, surface);
// The narrow tread between each end of the main deck and the raised deck beyond.
const treads = [[STEPS[0].s, STEPS[1].s], [STEPS[2].s, STEPS[3].s]];
const onDeckSteps = (surface: string, s: number, r = 0) => surface === 'weather' && treads.some(([from, to]) => s > from - r && s < to + r);
const shipPose = (surface: string, position: Point) => ({surface, position: [...position], yaw: 0, pitch: 0});
const bulkheads = OBSTACLES.filter(o => o.kind === 'wall' || o.kind === 'sill')
  .map(({surface, s0, s1, p0, p1}): {surface: string; box: Box} => ({surface, box: [s0, s1, p0, p1]}));

function inShipOpening(o: ShipOpening, p: Point) {
  const r = REST.radius, box: Box = [o.s0, o.s1, o.p0, o.p1];
  if (o.kind === 'grating' || o.kind === 'well') return inBox(p, box, r);
  // The way aloft is a passage of no height, far overhead.
  if (o.kind !== 'door' && (o.kind !== 'passage' || !o.height)) return false;
  const [thin, wide] = o.s1 - o.s0 < o.p1 - o.p0 ? [0, 1] : [1, 0], middle = (box[2 * thin] + box[2 * thin + 1]) / 2;
  return Math.abs(p[thin] - middle) < REST.doorway && p[wide] > box[2 * wide] - r && p[wide] < box[2 * wide + 1] + r;
}
// Her ribs, rail posts and joinery stand out this far from the lines her walker keeps to.
const RIBS = .08;
// What stands on her decks that the walk plan does not keep a visitor from: the curved front of the window seat with its stars, the post of
// the bell in the bow, and the pail under the oilskin in the forward lobby. The watch hangs that up unseen, so room is always kept for it.
const STANDING: readonly {surface: string; box: Box}[] = [{surface: 'living', box: [.18, 1.03, -1.82, 1.82]}, {surface: 'weather', box: [35.42, 35.53, 1.4, 1.5]}, {surface: 'living', box: [26.25, 26.49, -3.04, -2.8]}];
function restsInShip(surface: string, p: Point) {
  const r = REST.radius;
  if (!isDeck(surface) || !validShipPose(shipPose(surface, p), r + RIBS) || onDeckSteps(surface, p[0], r)) return false;
  if (STANDING.some(o => o.surface === surface && inBox(p, o.box, r))) return false;
  if (FLIGHTS.some(f => (surface === f.top || surface === f.bottom) && inBox(p, [Math.min(f.s0, f.s1), Math.max(f.s0, f.s1), f.p0, f.p1], r))) return false;
  return !OPENINGS.some(o => o.surface === surface && inShipOpening(o, p));
}

// ── any place ──
// The height of what a visitor would stand on, or NaN where there is nothing.
function level({place = 'yard', floor, surface, position}: At) {
  if (!finite(position)) return NaN;
  if (place === 'yard') return surface === undefined || surface === 'stair' || surface === 'landing' ? oakHeight(S, {position, surface}) : NaN;
  if (place === 'cabin') return isFloor(floor) ? indoorHeight(I, floor, position) : NaN;
  if (surface === undefined) return NaN;
  if (place === 'treehouse') return hasKey(oakNames, surface) ? oakEye({surface, position: [...position]}, 0)[2] : NaN;
  return place === 'ship' && (isDeck(surface) || isFlight(surface)) ? deckHeight(surface, position[0]) : NaN;
}
const onOneFloor = (a: At, b: At) => (a.place ?? 'yard') === (b.place ?? 'yard') && Math.abs(level(a) - level(b)) <= SAME_FLOOR;

/** Whether an object can lie there: level floor (or a gentle slope), clear of walls, furniture, doorways, door swings and stairs. */
export function canRest({place, floor, surface, position, yaw}: Spot): boolean {
  if (!finite(position) || !Number.isFinite(yaw)) return false;
  if (place === 'yard') return surface === undefined && restsInYard(position, yaw);
  if (place === 'cabin') return isFloor(floor) && restsInCottage(floor, position);
  if (surface === undefined) return false;
  return place === 'treehouse' ? restsInOak(surface, position) : place === 'ship' && restsInShip(surface, position);
}

// How far the highest of the Crown's compass rose stands above the boards, no further off than `about`.
function onRose({place, surface, position}: Spot, about: number) {
  if (place !== 'treehouse' || surface !== '28') return 0;
  const {at, radius, bevel, points, star, peak} = crownRose, nearest = Math.max(0, distance(position, at) - about);
  return nearest < radius ? Math.max(bevel, star + (peak - star) * (1 - nearest / points)) : 0;
}

// The same for the great cabin's carpet, to the end of its fringe.
const onCarpet = ({place, surface, position}: Spot, about: number) =>
  place === 'ship' && surface === CARPET.surface && inBox(position, [CARPET.s0 - CARPET.fringe, CARPET.s1 + CARPET.fringe, CARPET.p0, CARPET.p1], about) ? CARPET.h - DECKS[surface].h : 0;

/** Height of the floor there, on top of any rug or carpet, or the Crown's compass rose, no further off than `about`, unless it lies `on` a
 * piece of furniture, which stands through it. In the metres of that place: the yard's above the lake, and each other place's own. NaN where
 * there is no floor. */
export function restHeight(spot: Spot & {on?: string}, about = 0): number {
  const onRug = !spot.on && spot.place === 'cabin' && finite(spot.position) && rugs.some(rug => rug.floor === spot.floor && inBox(spot.position, rug.box, about));
  return level(spot) + (onRug ? RUG : 0) + (finite(spot.position) ? onRose(spot, about) + onCarpet(spot, about) : 0);
}

/** Which way is up from the floor there, as a unit vector [x, y, up]. Only the yard and the High Bridge slope. */
export function restTilt(spot: Spot): readonly [number, number, number] {
  const {place, surface, position: [x, y]} = spot, r = REST.radius;
  const bridge = place === 'treehouse' && surface === '24';
  if (!finite(spot.position) || !(bridge || (place === 'yard' && surface === undefined))) return [0, 0, 1];
  const height = (p: Point) => bridge ? highBridgeHeight(p[0]) : oakHeight(S, {position: p});
  const dx = (height([x + r, y]) - height([x - r, y])) / (2 * r), dy = (height([x, y + r]) - height([x, y - r])) / (2 * r), l = Math.hypot(dx, dy, 1);
  return [-dx / l, -dy / l, 1 / l];
}

function onSteps({place, surface = '', position}: Facing) {
  if (place === 'cabin') return onStair(I, position);
  if (place === 'treehouse') return isOakStair(surface) || onEntranceSteps(surface, position[1]);
  return place === 'ship' ? isFlight(surface) || onDeckSteps(surface, position[0]) : surface === 'stair';
}

// The ground at the end of a straight line from the visitor's feet, or null when something solid is in the way or it
// leaves the floor. In the oak the rooms of one storey have a surface each.
function groundAt({place = 'yard', floor, surface = '', position}: Facing, to: Point): Omit<Spot, 'position' | 'yaw'> | null {
  const count = Math.max(1, Math.ceil(distance(position, to) / STEP));
  const points = Array.from({length: count}, (_, i) => [0, 1].map(k => position[k] + (to[k] - position[k]) * (i + 1) / count));
  if (place === 'yard') return surface === '' && points.every(p => yardClear(p, 0)) ? {place} : null;
  if (place === 'cabin') return isFloor(floor) && points.every(p => floorArea(I, floor, p, SLIM)) ? {place, floor} : null;
  if (place === 'ship') return points.every(p => validShipPose(shipPose(surface, p), SLIM)) ? {place, surface} : null;
  if (place !== 'treehouse') return null;
  let from = position;
  for (const p of points) {
    const next = oakNext({surface, position: from}, p, [], SLIM);
    if (!next || isOakStair(next)) return null;
    surface = next; from = p;
  }
  return {place, surface};
}

// How far to turn and how far off, in the order they are tried.
const TRIES: readonly (readonly [number, number])[] = [[0, REST.ahead], [0, .5], [0, .35],
  ...[35, 70].flatMap(turn => [[degrees(turn), .6], [degrees(-turn), .6]] as const), [degrees(90), .4], [degrees(-90), .4]];

/** Where an object set down from here would lie, clear of `others`: ahead if there is room, else beside. It faces away from
 * the visitor, as every object at home does from the one arriving. */
export function restingPlace(at: Facing, others: readonly Spot[]): Spot | 'stair' | 'full' {
  if (!finite(at.position) || !Number.isFinite(at.yaw)) return 'full';
  if (onSteps(at)) return 'stair';
  const [x, y] = at.position, near = others.filter(o => onOneFloor(at, o));
  for (const [turn, far] of TRIES) {
    const position = [x + far * Math.sin(at.yaw + turn), y + far * Math.cos(at.yaw + turn)] as const, ground = groundAt(at, position);
    if (!ground || near.some(o => distance(o.position, position) < REST.apart)) continue;
    const spot = {...ground, position, yaw: heading(at.position, position)};
    if (canRest(spot)) return spot;
  }
  return 'full';
}

// The Heartwood is solid but for its shaft, its alcoves and the ways into them, so follow the line through those.
function throughOakWall(from: Facing, {surface: end = '', position: to}: Spot) {
  const storey = Math.max(0, levels.findIndex(rooms => rooms.some(r => r.id === end))), walls = oakWalls[storey];
  const walled = (p: Point, q: Point) => walls.some(({axis, at, lo, hi, gaps}) => {
    const along = crossing(p, q, axis, at);
    return along !== null && along >= lo && along <= hi && !gaps.some(([middle, width, kind]) => kind === undefined && Math.abs(along - middle) <= width / 2);
  });
  let surface = from.surface ?? '';
  const start = from.position, count = Math.max(1, Math.ceil(distance(start, to) / STEP));
  if (storey) return walled(start, to);
  for (let i = 1, p = start; i <= count; i++) {
    const q = [0, 1].map(k => start[k] + (to[k] - start[k]) * i / count);
    const next = isHeart(surface) || surface === '02' ? heartNext({surface, position: p}, q, 0) : null;
    if (next) surface = next;
    else if (isHeart(surface) || walled(p, q) || heartBlocks(q, 0)) return true;
    p = q;
  }
  return isHeart(surface) !== isHeart(end);
}

// Only walls, floors and shut doors hide a thing. Objects lie on furniture, and rails are easily reached over.
function wallBetween(at: Facing, spot: Spot) {
  const p = at.position, q = spot.position;
  if (spot.place === 'yard') return passes(p, q, S.oak.position) < TRUNK || throughBox(inCottage(p), inCottage(q), [-cottageLong / 2, cottageLong / 2, -cottageWide / 2, cottageWide / 2]);
  if (spot.place === 'cabin') {
    const {floor = 0} = spot;
    return cottageWalls[floor].some(({from, to}) => from[0] === to[0] ? crosses(p, q, 0, from[0], from[1], to[1]) : crosses(p, q, 1, from[1], from[0], to[0]))
      || I.breasts.some(b => b.floor === floor && throughBox(p, q, [b.a[0], b.a[1], b.d[0], b.d[1]]));
  }
  return spot.place === 'ship' ? bulkheads.some(b => b.surface === spot.surface && throughBox(p, q, b.box)) : throughOakWall(at, spot);
}
const within = (at: Facing, spot: Spot, most: number) => onOneFloor(at, spot) && distance(at.position, spot.position) <= most && !wallBetween(at, spot);

// The trunk's two straps stand a little above its lid, this far either side of its middle. No top is drawn quite out to its size, and a
// bed's soil goes only as far as its boards.
const STRAPS = .223, LIP = .025, BOARD = LAKESIDE_DRESSING.garden.board + .01;
// How many times as far the light may go one way as it does the opposite one, and as it does the shortest. Right up against something it
// goes a little way out all the same, or nothing of it would show.
const UNEVEN = 1.5, LONG = 2, LEAST = .12;
// The top of a piece that something lies on at home: its middle, half the length and depth there is for light, and how far it is turned (anticlockwise).
function topOf(on: string): {middle: Point; half: Point; turn: number} | null {
  const bed = S.beds.find(b => b.id === on), piece = I.furniture.find(e => e.id === on);
  if (bed) return {middle: bed.center, half: [bed.size[0] / 2 - BOARD, bed.size[1] / 2 - BOARD], turn: Math.PI / 2 - bed.yaw};
  if (on === 'table') { const [x, y, w, d] = oakFittings.table; return {middle: [x, y], half: [w / 2 - LIP, d / 2 - LIP], turn: 0}; }
  if (!piece?.at) return null;
  const [w, d] = piece.size ?? KINDS[piece.kind].size;
  return {middle: piece.at, half: [piece.kind === 'explorer-trunk' ? STRAPS : w / 2 - LIP, d / 2 - LIP], turn: piece.turn ?? 0};
}

/** How far a light round a thing lying there spreads over what it lies on, up to `most` metres, in each of so many `ways`: clockwise
 * from north, evenly apart. It stops before a wall, a piece of furniture, a step or an edge, and draws in on the
 * other sides too, so that it lies round the thing and not to one side of it. */
export function lightReach(spot: Spot & {on?: string}, most: number, ways: number): number[] {
  const top = spot.on ? topOf(spot.on) : null, {position: [x, y]} = spot;
  // Of all there is in the cottage only what stands about the spot, and the newel that says the gallery is railed: it is asked for each
  // step of each way.
  const about = most + SLIM + .01, near = spot.place !== 'cabin' ? I : {...I, furniture: I.furniture.filter(({kind}) => kind === 'landing-newel'),
    obstacles: I.obstacles?.filter(({floor, a, d}) => floor === spot.floor && inBox(spot.position, [a[0], a[1], d[0], d[1]], about))};
  const all = Array.from({length: ways}, (_, i) => {
    const s = Math.sin(i / ways * 2 * Math.PI), c = Math.cos(i / ways * 2 * Math.PI);
    if (top) {
      const cos = Math.cos(top.turn), sin = Math.sin(top.turn), along = ([a, b]: Point) => [a * cos + b * sin, b * cos - a * sin];
      const at = along([x - top.middle[0], y - top.middle[1]]), way = along([s, c]);
      return Math.max(0, Math.min(most, ...[0, 1].map(k => (top.half[k] - Math.sign(way[k]) * at[k]) / Math.max(Math.abs(way[k]), 1e-9))));
    }
    // Out a step at a time, each from the last, and then shorter ones up to whatever is in the way.
    let far = 0, from: Facing = {...spot, position: [x, y], pitch: 0};
    for (let step = STEP; far < most && step > .004;) {
      const next = Math.min(most, far + step), position = [x + next * s, y + next * c], ground = lightGround(near, from, position);
      if (ground) { far = next; from = {...from, ...ground, position}; } else step /= 2;
    }
    return far;
  });
  const across = ways >> 1, shortest = Math.min(...all), even = all.map((far, i) => Math.min(far, Math.max(LEAST, Math.min(all[(i + across) % ways] * UNEVEN, shortest * LONG))));
  const beside = (list: number[], i: number) => [-1, 0, 1].map(k => list[(i + k + ways) % ways]), least = even.map((_, i) => Math.min(...beside(even, i)));
  return even.map((_, i) => beside(least, i).reduce((sum, far) => sum + far, 0) / 3);
}
// The floor there for light to lie on, clear of what is drawn standing out from the walls, or null.
function lightGround(cottage: typeof I, from: Facing, end: Point): {surface?: string | undefined} | null {
  const {floor} = from;
  if (from.place === 'cabin') return isFloor(floor) && floorArea(cottage, floor, end, SLIM) && (floor === 1 || !(inBox(end, hearth) || inBox(end, stairBox))) ? {} : null;
  const ground = groundAt(from, end);
  if (!ground) return null;
  const {place, surface = ''} = ground;
  const clear = place === 'yard' ? wallDistance(S, end) >= WALL_HALF && !pastShrub(end, end)
    : place === 'ship' ? validShipPose(shipPose(surface, end), RIBS) && !onDeckSteps(surface, end[0])
      : !onEntranceSteps(surface, end[1]) && validOakPose({place, surface, position: [...end], yaw: 0, pitch: 0}, [], POSTS);
  return clear ? {surface: ground.surface} : null;
}

/** Whether an object set down from here goes back to its own place instead. */
export function nearHome(at: Facing, id: MementoId): boolean {
  const home = MEMENTOS.find(m => m.id === id)?.home;
  return !!home && within(at, home, REST.reach);
}

/** The object that can be picked up or used from here: of those near and roughly ahead, the one nearest the middle of the view. */
export function inReach(at: Facing, lying: readonly {id: MementoId; spot: Spot}[]): MementoId | null {
  let best: {id: MementoId; aside: number; far: number} | null = null;
  for (const {id, spot} of lying) {
    if (!within(at, spot, REST.reach)) continue;
    const far = distance(at.position, spot.position), turn = heading(at.position, spot.position) - at.yaw;
    const aside = far < 1e-6 ? 0 : Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
    if (!(aside <= REST.view) || (best && (aside > best.aside || (aside === best.aside && far >= best.far)))) continue;
    best = {id, aside, far};
  }
  return best?.id ?? null;
}

/** Puts whatever lies where nothing can lie any more in the bag. */
export function settle(b: Belongings): Belongings {
  const lost = (where: Where) => typeof where === 'object' && !canRest(where), gone = MEMENTO_IDS.filter(id => lost(b.where[id]));
  if (!gone.length) return b;
  const where = {...b.where};
  for (const id of gone) where[id] = 'bag';
  return freezeCopy({found: b.found, where});
}
