import {required} from './guards.ts';
export type Gaps = [number, number, string?][];
interface Cuts {north?: Gaps; south?: Gaps; east?: Gaps; west?: Gaps}
export interface OakRoom extends Cuts {id: string; bounds: number[]; base: number; top: number; connector?: boolean}
export interface OakPoint {surface: string; position: number[]}
export type OakPose = Pose & OakPoint;
export interface OakTarget {point: number[]; height?: number}
import type {WalkInput, Pose} from './walker.ts';
// Local plan metres relative to the oak's base. Each rectangle owns the solid
// parts of its perimeter. A passage is open only at matching cuts on both sides.
import {heartArc, heartBlocks, heartHeight, heartNames, heartNext, heartTreadHeight, isHeart, validHeart} from './oak-heartwood.ts';
import {stepOn} from './walker.ts';

function freeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const part of Object.values(value)) freeze(part);
    Object.freeze(value);
  }
  return value;
}

export const FORK = 4.08;
export const entrance = freeze({x: 4, width: 4.6, start: -9.55, run: .34, rise: .16, count: 3, floor: 3.6});
export const GALLERY = 7.32, CANOPY = 10.56, CROWN = 13.8;
/** Stair geometry shared by the walker, room openings and handrails. Dimensions are metres. */
export interface OakFlight {
  id: string;
  from: string;
  to: string;
  x: number;
  y: number;
  /** Northward when true, eastward otherwise. */
  ns: boolean;
  base: number;
  width: number;
  length: number;
  rises: number;
  rise: number;
  /** Rotation from the original axis in radians. */
  turn?: number;
}

// Flights ascend north or east. The long opening in the floor above runs
// from the first riser to the last, leaving both approaches at full height.
const flight = (id: string, from: string, to: string, x: number, y: number, ns: boolean, base = FORK): OakFlight =>
  ({id, from, to, x, y, ns, base, width: 1.4, length: 4.25, rises: 18, rise: .18});
export const oakFlights: OakFlight[] = freeze([
  {...flight('A', '02', '21', 6.18, -.15, true), turn: 42 * Math.PI / 180},
  flight('B', '13', '13b', -12, 1, true),
  flight('C', '05', '06', 12, 1, true),
  flight('D', '10', '12', 5, -13.75, false),
  flight('E', '17', '18', 0, 7.9, false),
  flight('F', '21', 'landing', -1, 4.3, false, GALLERY),
  flight('G', '20', '25', 10.5, 9, false, GALLERY),
  flight('H', '27', '28', -10, -2, true, CANOPY),
]);
export const flightA = oakFlights[0];
// A turns right, left through twice the angle, then right again. The
// centres are two radii apart at each join. Length is the plan depth,
// as on the other flights. Each quarter has the same walking distance.
const turn = required(flightA.turn, "stair A turn");
const {length: depth, x: jamb, y: mid} = flightA;
const radius = depth / (4 * Math.sin(turn));
const outerCentre = jamb + radius, middleCentre = outerCentre - 2 * radius * Math.cos(turn);
export function stairPoint(f: OakFlight, t: number, side = 0) {
  const d = (t - .5) * f.length;
  if (!f.turn || t <= 0 || t >= 1) return f.ns ? [f.x+side,f.y+d] : [f.x+d,f.y+side];
  const middle = t >= .25 && t <= .75;
  const angle = 4 * turn * (t - (middle ? .5 : t < .25 ? 0 : 1));
  const r = radius + (middle ? side : -side);
  const cx = middle ? middleCentre : outerCentre;
  const cy = middle ? mid : mid + Math.sign(d) * depth/2;
  return [cx + (middle ? r : -r)*Math.cos(angle), cy + r*Math.sin(angle)];
}

/**
 * Invert the radial tread lines. The common normal of adjacent arcs
 * chooses which centre to measure from, even at the inside handrail.
 */
export function stairCoordinates([x,y]: readonly number[]) {
  const dy = y-mid;
  if (Math.abs(dy) >= depth/2) return [.5+dy/depth, x-jamb];
  const middle = Math.abs(dy) <= (x-middleCentre) * Math.tan(turn);
  const dx = middle ? x-middleCentre : outerCentre-x;
  const v = middle ? dy : dy - (dy < 0 ? -1 : 1)*depth/2;
  const t = (middle ? .5 : dy < 0 ? 0 : 1) + Math.atan2(v,dx)/(4*turn);
  return [t, (Math.hypot(dx,v)-radius)*(middle ? 1 : -1)];
}

// The void extends to the inner newels. Between the landings the
// gallery stops at the outer rail, leaving the whole sweep open.
export const galleryVoid = freeze([-4, flightA.x-flightA.width/2-.05, -4.1, 3]);
const [west, east, south, north] = galleryVoid;
const galleryGuard = [(west+east)/2, (south+north)/2, east-west+.1, north-south+.1];
export const oakNames = freeze({
  ...heartNames,
  '01': 'Entrance Hall', '02': 'Great Fork', '03': 'Little Kitchen', '04': 'Tea Room',
  '05': 'Workshop', '07': 'Cottage Lookout', '08': 'Nest Hide', '09': 'Fern Passage',
  '10': 'Lake Gallery', '11': 'Water Porch', '13': 'Library', '14': 'Reading Nook',
  '16': 'Lantern Walk', '17': 'Old Gallery',
  '06': 'Naturalist’s Study', '12': 'Rain Room', '13b': 'Library high shelves', '15': 'Scriptorium',
  '18': 'Forgotten Hall', '19': 'Rootwork Passage', '20': 'Ancient Hollow', '21': 'Upper Gallery',
  '22': 'Sleeping Loft', '23': 'Canopy Garden', '24': 'High Bridge', '25': 'Aviary Walk',
  '26': 'Observatory Deck', '27': 'Weather Loft', '28': 'Crown',
  landing: 'Canopy Landing', crossing: 'Hall Crossing',
  F: 'Gallery stair', G: 'Ancient Hollow stair', H: 'Weather Loft stair',
  A: 'Great Fork stair', B: 'Library stair', C: 'Workshop stair', D: 'Lake Gallery stair', E: 'Old Gallery stair',
});

// Gaps on each edge: centre, width, optional joinery. Only a bare gap connects rooms.
// Short links share the destination's identity so a walk can resume in transit.
const room = (id: string, bounds: number[], cuts: Cuts, connector = false) => ({id, bounds, base: FORK, top: 7, connector, ...cuts});
const link = (id: string, bounds: number[], cuts: Cuts) => room(id, bounds, cuts, true);
const gap = (u: number, w = 1.2): Gaps => [[u, w]];
export const oakRooms = freeze<OakRoom[]>([
  // The entrance rises on the open side of Heartwood. The broad arch
  // centres the approach on the water between the trunk and stair A.
  {id: '01', bounds: [1.5, 6.5, -10.5, -5.5], base: entrance.floor, top: 7.1,
    south: [[entrance.x, 1.2, 'door']], west: gap(-7.65), east: gap(-7.65), north: gap(entrance.x, entrance.width)},
  {id: '02', bounds: [-7, 8.9, -5.5, 5.5], base: FORK, top: GALLERY,
    south: [[entrance.x, entrance.width], [7.25, 1.2]],
    west: [[-3.8, 1.2], [1, 1.2]], east: gap(-3.25), north: [[0,1.2], [4.5,7.2,'lake']]},
  // The Workshop entrance sits south of A's foot, never in the narrow strip beside its rail.
  link('05', [8.9, 11, -4, -2.5], {west: gap(-3.25), north: gap(10.25)}),
  room('05', [9, 14, -2.5, 4.5], {south: gap(10.25), east: gap(1)}),
  link('07', [14, 16, .25, 1.75], {west: gap(1), east: gap(1)}),
  room('07', [16, 20, -1, 3], {west: gap(1), south: gap(18), east: [[1, 2.4, 'lookout']]}),
  link('08', [17.25, 18.75, -3.5, -1], {north: gap(18), south: gap(18)}),
  room('08', [16.5, 19.5, -6.5, -3.5], {north: gap(18), west: gap(-5.25), south: [[18, 1.8, 'nest']]}),
  link('09', [11, 16.5, -6, -4.5], {east: gap(-5.25), south: gap(12)}),
  room('09', [11, 13, -15.5, -6], {north: gap(12), west: gap(-13.5)}),
  // Set the waterside rooms behind the entrance and keep the short cut
  // to the Great Fork along its east side.
  link('10', [9, 11, -14.25, -12.75], {east: gap(-13.5), west: gap(-13.5)}),
  room('10', [0, 9, -16, -11.5], {east: gap(-13.5), south: gap(4.5), north: gap(7.25)}),
  link('10', [6.5, 8, -11.5, -5.5], {north: gap(7.25), west: gap(-7.65), south: gap(7.25)}),
  link('11', [3.75, 5.25, -16.5, -16], {north: gap(4.5), south: gap(4.5)}),
  room('11', [2, 7, -18.5, -16.5], {north: gap(4.5), south: [[4.5, 4.4, 'water']]}),
  link('13', [-8.5, -7, .25, 1.75], {west: gap(1), east: gap(1)}),
  room('13', [-15.5, -8.5, -2.5, 4.5], {east: gap(1), west: [[-1.8, 1.2], [1, 1.2]]}),
  link('14', [-17, -15.5, .25, 1.75], {west: gap(1), east: gap(1)}),
  room('14', [-20, -17, -.5, 2.5], {east: gap(1)}),
  link('16', [-18, -15.5, -2.5, -1], {east: gap(-1.8), south: gap(-17)}),
  room('16', [-18, -16, -8.5, -2.5], {north: gap(-17), south: gap(-17)}),
  link('16', [-18, -15.5, -10, -8.5], {north: gap(-17), east: gap(-9.25)}),
  room('04', [-15.5, -10.5, -11.5, -7.5], {west: gap(-9.25), east: gap(-8.4)}),
  link('04', [-10.5, -7, -9.3, -7.5], {west: gap(-8.4), east: gap(-8.4), north: gap(-9)}),
  link('04', [-7, 1.5, -9.3, -6.9], {west: gap(-8.4), east: gap(-7.65)}),
  room('03', [-11, -7, -7.5, -4.5], {south: gap(-9), north: gap(-8)}),
  link('03', [-9, -7, -4.5, -3], {south: gap(-8), east: gap(-3.8)}),
  room('17', [-3.5, 3.5, 5.5, 10], {south: gap(0)}),
]);

/** The hall table's top above the hall floor, in metres. */
export const TABLE_HEIGHT = .76;
// Footprints as centre, width and depth, in metres.
export const oakFittings = freeze({
  table: [4.12, -1.56, 1.56, 1.1], chair: [-5.1, -.65, .65, .65], shelves: [-6.7, -1.3, .48, 2.4],
  counter: [-10.68, -6, .56, 2.7], tea: [-13, -10.56, 1.3, .85], workbench: [10.36, 4.03, 1.6, .78],
  scope: [19.3, 2.15, .55, .55], sketchbook: [19.15, -4.35, .54, .95], ferns: [12.78, -8.1, .36, 2.8],
  display: [2, -15.66, 2.7, .55], bench: [2.37, -17.5, .62, 1.5], books: [-14.2, 4.2, 2.45, .52],
  armchair: [-19.43, 1, .85, .95], lantern: [-17.82, -5.5, .29, .4], antique: [-1.85, 9.6, 1.3, .72],
});

// Match the north and south limits of the Study to the Workshop for C's landings.
const upper = (id: string, bounds: number[], cuts: Cuts, connector = false) =>
  ({id, bounds, base: GALLERY, top: id === '21' ? 13.08 : id === '18' || id === '19' || (id === '20' && connector) ? 9.91 : 10.24, connector, ...cuts});
const bridge = (id: string, bounds: number[], cuts: Cuts) => upper(id, bounds, cuts, true);
export const upperRooms = freeze<OakRoom[]>([
  // The east aisle runs past the new stair to the Study door.
  upper('21', [-7, 8.9, -5.5, 5.5], {west: gap(1), east: gap(3.8), north: gap(2.5), south: gap(3)}),
  upper('06', [8.9, 15, -2.5, 4.5], {west: gap(3.8), north: gap(10.5)}),
  bridge('12', [2.25, 3.75, -11, -5.5], {north: gap(3), south: gap(3)}),
  upper('12', [1.5, 8.5, -16, -11], {north: gap(3)}),
  bridge('13b', [-8.5, -7, .25, 1.75], {west: gap(1), east: gap(1)}),
  upper('13b', [-15.5, -8.5, -2.5, 4.5], {east: gap(1), north: gap(-10)}),
  bridge('15', [-10.75, -9.25, 4.5, 6], {south: gap(-10), north: gap(-10)}),
  upper('15', [-15, -9, 6, 10], {south: gap(-10), east: gap(8)}),
  bridge('19', [-9, -8, 7.25, 8.75], {east: gap(8), west: gap(8)}),
  upper('19', [-8, -4, 7, 9], {east: gap(8), west: gap(8)}),
  bridge('19', [-4, -3.5, 7.25, 8.75], {east: gap(8), west: gap(8)}),
  bridge('18', [1.75, 3.25, 5.5, 6], {south: gap(2.5), north: gap(2.5)}),
  upper('18', [-3.5, 3.5, 6, 11], {south: gap(2.5), west: gap(8), east: gap(9), north: [[0, 1.2, 'closed']]}),
  bridge('20', [3.5, 7, 8.25, 9.75], {west: gap(9), east: gap(9)}),
  upper('20', [7, 14, 6.5, 11.5], {west: gap(9), south: gap(10.5)}),
  bridge('20', [9.75, 11.25, 4.5, 6.5], {north: gap(10.5), south: gap(10.5)}),
]);

export const upperFittings = freeze({
  study: [14.6, .5, .6, 2.2], rain: [6, -15.65, 2, .5], highBooks: [-15.17, 2, .56, 3.9],
  desk: [-12, 9.5, 2, .8], roots: [-6, 8.85, 2.9, .24],
});

// A04–05. The southern crossing clears the living fork. Extend 22 to meet
// it and leave the Weather Loft's H landings 1.375 m beyond the last tread.
const deck = (id: string, bounds: number[], cuts: Cuts, connector = false) => ({id, bounds, base: CANOPY, top: 13.5, connector, ...cuts});
export const canopyRooms = freeze<OakRoom[]>([
  deck('landing', [-4.5, 4.2, 3.25, 5.4], {south: gap(3.4)}),
  deck('landing', [-12.75, 4.2, 1.75, 3.25], {north: [[-12, 1.2], [3.4, 1.2]], south: [[-12, 1.2], [3.4, 1.2]]}, true),
  deck('landing', [2.6, 4.2, -1.45, 1.75], {north: gap(3.4), south: gap(3.4)}, true),
  deck('crossing', [-8, 8, -3.05, -1.45], {west: gap(-2.25, 1.6), east: gap(-2.25, 1.6), north: gap(3.4)}),
  deck('22', [8, 14, -3.25, 3.25], {west: gap(-2.25, 1.6), north: gap(11)}),
  deck('25', [10.25, 11.75, 3.25, 6.5], {south: gap(11), north: gap(11)}, true),
  deck('25', [7, 14, 6.5, 11.5], {south: gap(11), west: gap(9, 1.6)}),
  deck('24', [-9, 7, 8.2, 9.8], {west: gap(9, 1.6), east: gap(9, 1.6)}),
  deck('23', [-17, -9, 6, 12], {south: gap(-12), east: gap(9, 1.6)}),
  deck('23', [-12.75, -11.25, 3.25, 6], {north: gap(-12), south: gap(-12)}, true),
  deck('27', [-12.75, -11.25, 1.5, 1.75], {north: gap(-12), south: gap(-12)}, true),
  deck('27', [-14, -8, -5.5, 1.5], {north: gap(-12), east: gap(-2.25, 1.6), west: gap(-2)}),
  deck('26', [-15.5, -14, -2.75, -1.25], {east: gap(-2), west: gap(-2)}, true),
  deck('26', [-20.5, -15.5, -4.5, .5], {east: gap(-2)}),
]);
export const crownRooms = freeze<OakRoom[]>([{id: '28', bounds: [-15, -7, -6, 2], base: CROWN, top: 17}]);
export const canopyFittings = freeze({
  bed: [13.2, 0, 1.25, 2.1], planter: [-15.9, 9, 1.2, 4], perch: [13.7, 10.8, .4, .8],
  telescope: [-19.4, -2, .95, .95], weather: [-13.5, -4, .7, 1.8],
});
export const crownFittings = freeze({crownBench: [-14.35, -2, .9, 2.6]});
/** The brass compass rose let into the Crown's boards, walked over like them: its middle, its rim, and how far it stands above them, at the
 * bevel round it and over the star inside, which is as high as `star` where its points begin and as `peak` in the middle. */
export const crownRose = freeze({at: [-8.2, -4.4], radius: .68, bevel: .014, points: .59, star: .0105, peak: .0195});

/**
 * Static parabola, shared with the rails and boards. The 16 m chord
 * touches both level landings and dips 40 cm at the midpoint.
 */
export const highBridgeHeight = (x: number) => CANOPY - .4 * (1 - ((x + 1) / 8) ** 2);

const levels = new Map([[FORK, oakRooms], [GALLERY, upperRooms], [CANOPY, canopyRooms], [CROWN, crownRooms]]);
export const outdoors = (room: OakRoom) => (room.id === '16' && !room.connector)
  || (room.base >= CANOPY && (room.connector || !['22','27'].includes(room.id)));

const fittings = new Map<number, Record<string, number[]>>([[FORK, oakFittings], [GALLERY, upperFittings], [CANOPY, canopyFittings], [CROWN, crownFittings]]);
const floorOf = new Map<string, number>(), fittingsIn = new Map<OakRoom, [string, number[]][]>();
for (const [base, rooms] of levels) {
  const pieces = Object.entries(fittings.get(base) ?? {});
  for (const room of rooms) {
    floorOf.set(room.id, base);
    const [w, e, s, n] = room.bounds;
    fittingsIn.set(room, pieces.filter(([, [x, y]]) => x > w && x < e && y > s && y < n));
  }
}

const blocked = ([x, y]: readonly number[], [cx, cy, width, depth]: readonly number[], r: number) =>
  Math.abs(x - cx) < width / 2 + r && Math.abs(y - cy) < depth / 2 + r;
const clear = (gaps: Gaps | undefined, along: number, r: number) => gaps?.some(([c, w, kind]) => !kind && Math.abs(along - c) <= w / 2 - r);
const along = (f: OakFlight, [x, y]: readonly number[]) => f.ns ? y - f.y : x - f.x;
const across = (f: OakFlight, p: readonly number[]) => Math.abs(f.turn ? stairCoordinates(p)[1] : f.ns ? p[0]-f.x : p[1]-f.y);
const onFlight = (f: OakFlight, p: readonly number[], r: number) => Math.abs(along(f, p)) <= f.length / 2 && across(f, p) <= f.width / 2 - r;
const flights = new Map(oakFlights.map(f => [f.id, f]));

// The same projected footprint is solid on the floor below, a fenced
// opening above, and walkable only while actually on its numbered stair.
function flightBlocks(f: OakFlight, p: readonly number[], r: number, room: string) {
  if (room !== f.from && room !== f.to) return false;
  if (f.turn && room === f.to && p[0] >= east && Math.abs(p[1]-mid) < depth/2)
    return stairCoordinates(p)[1] < f.width/2+.1+r;
  const lane = across(f, p);
  if (lane >= f.width / 2 + .1 + r) return false;
  const run = along(f, p) * (room === f.from ? 1 : -1);
  if (run < -f.length / 2 && lane <= f.width / 2 - r) return false;
  return Math.abs(run) < f.length / 2 + r + .05;
}

export function oakSurface(p: readonly number[], skipped: readonly string[] = [], r = .23, base = FORK) {
  const [x, y] = p;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  for (const room of levels.get(base) ?? []) {
    const [w, e, s, n] = room.bounds;
    if (x < w || x > e || y < s || y > n) continue;
    if ((x < w + r && !clear(room.west, y, r)) || (x > e - r && !clear(room.east, y, r)) ||
        (y < s + r && !clear(room.south, x, r)) || (y > n - r && !clear(room.north, x, r))) return null;
    if (room.id === '02' && heartBlocks(p, r)) return null;
    if (room.id === '21' && blocked(p, galleryGuard, r)) return null;
    if (oakFlights.some(f => flightBlocks(f, p, r, room.id))) return null;
    for (const [id, bounds] of fittingsIn.get(room) ?? []) {
      if (!skipped.includes(id) && blocked(p, bounds, r)) return null;
    }
    return room.id === '01' && y === -5.5 ? '02' : room.id;
  }
  return null;
}

/** Called at walker substep scale. A flight has exactly two legal seams. */
export function oakNext(state: OakPoint, p: readonly number[], skipped: readonly string[] = [], r = .23) {
  const {surface, position} = state;
  if (isHeart(surface)) return heartNext(state, p, r);
  if (surface === '02' && heartNext(state, p, r)) return '29';
  const active = flights.get(surface);
  if (active) {
    if (onFlight(active, p, r)) return surface;
    if (Math.abs(along(active, p)) <= active.length / 2) return null;
    const landing = along(active, p) > 0 ? active.to : active.from;
    return oakSurface(p, skipped, r, floorOf.get(landing)) === landing ? landing : null;
  }
  if (!floorOf.has(surface)) return null;
  for (const f of oakFlights) {
    if (surface !== f.from && surface !== f.to) continue;
    const direction = surface === f.from ? 1 : -1;
    if (direction * along(f, position) < -f.length / 2 && onFlight(f, p, r)) return f.id;
  }
  return oakSurface(p, skipped, r, floorOf.get(surface));
}

export function validOakPose(state: OakPose, skipped: readonly string[] = [], r = .23) {
  if (state?.place !== 'treehouse' || !Array.isArray(state.position) || state.position.length !== 2 ||
      !state.position.every(Number.isFinite) || !Number.isFinite(state.yaw) || !Number.isFinite(state.pitch)) return false;
  if (isHeart(state.surface)) return validHeart(state, r);
  const f = flights.get(state.surface);
  if (f) return onFlight(f, state.position, r);
  return floorOf.has(state.surface) && state.surface === oakSurface(state.position, skipped, r, floorOf.get(state.surface));
}

export function oakEye({position, surface}: OakPoint, eyeHeight = 1.6) {
  const e = entrance, f = flights.get(surface);
  let floor = floorOf.get(surface);
  if (isHeart(surface)) floor = heartHeight({position, surface});
  if (surface === '01') floor = e.floor + e.rise * Math.max(0, Math.min(e.count, (position[1] - e.start) / e.run));
  if (surface === '24') floor = highBridgeHeight(position[0]);
  if (f) floor = f.base + f.rises * f.rise * (f.turn ? stairCoordinates(position)[0] : .5 + along(f, position) / f.length);
  return [...position, required(floor, 'oak floor') + eyeHeight];
}

export function stepOak(state: OakPose, input: WalkInput, dt: number, skipped: readonly string[] = []) {
  let surface = state.surface, nextSurface: string | null = null;
  const next = stepOn({
    walkable: (p, from) => !!(nextSurface = oakNext({surface, position: from}, p, skipped)),
    edgeDistance: () => Infinity, softMargin: 1,
    moved: () => { surface = required(nextSurface, 'next oak surface'); },
  }, state, input, dt);
  return {place: 'treehouse', ...next, surface};
}

// A long chord can cut through the balusters. Join a landing to its
// open end, follow the fan of treads, then walk to the final floor pick.
function stairRoute(state: OakPoint, {point, height}: OakTarget) {
  const {surface,position} = state;
  const f = flightA, top = f.base + f.rise*f.rises;
  const below = surface === f.from || surface === '01';
  if (!below && surface !== f.id && surface !== f.to) return [point];
  const [t, side] = stairCoordinates(point);
  const on = t >= 0 && t <= 1 && Math.abs(side) <= f.width/2;
  const up = height !== undefined && Math.abs(height-top)<.001;
  const down = height !== undefined && Math.abs(height-f.base)<.001;
  if (surface !== f.id && !on && !(below ? up : down)) return [point];
  const start = surface === f.id ? stairCoordinates(position) : [below ? 0 : 1,0];
  const end = on ? [t,side] : [up ? 1 : 0,0];
  const steps = Math.max(1,Math.ceil(Math.abs(end[0]-start[0])*(f.rises-1)));
  const points = surface === f.id ? [] : [stairPoint(f,start[0])];
  // Square up before the newels when approaching diagonally from the entrance.
  if (surface === '01') points.unshift(stairPoint(f,-.15));
  for (let i=1; i<steps; i++) {
    const u = i/steps;
    points.push(stairPoint(f,start[0]+(end[0]-start[0])*u,start[1]+(end[1]-start[1])*u));
  }
  if (!on) points.push(stairPoint(f,end[0]));
  points.push(point);
  return points;
}

/** A floor pick never tunnels through a rail or through to another storey. */
export function oakRoute(state: OakPose, target: OakTarget, skipped: readonly string[] = []) {
  const points = isHeart(state.surface) ? heartArc(state, target) : stairRoute(state, target);
  if (!points) return null;
  let pose: OakPoint = state;
  for (const point of points) {
    const [x, y] = pose.position, dx = point[0] - x, dy = point[1] - y;
    const count = Math.max(1, Math.ceil(Math.hypot(dx, dy) / .07));
    for (let i = 1; i <= count; i++) {
      const position = [x + dx * i / count, y + dy * i / count];
      const surface = oakNext(pose, position, skipped);
      if (!surface) return null;
      pose = {surface, position};
    }
  }
  if (isHeart(pose.surface) && target.height !== undefined && Math.abs(target.height - heartTreadHeight(pose)) < .001) return points;
  const height = oakEye(pose, 0)[2];
  return target.height === undefined || Math.abs(target.height - height) < .2 ? points : null;
}

export function onOakDeck({surface, position:[x,y]}: {surface?: string; position: number[]}) {
  return levels.get(surface ? floorOf.get(surface) ?? NaN : NaN)?.some(room => {
    if (room.id !== surface || !outdoors(room)) return false;
    const [w,e,s,n] = room.bounds;
    return x >= w && x <= e && y >= s && y <= n;
  }) ?? false;
}
