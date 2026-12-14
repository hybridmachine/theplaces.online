// Local plan metres relative to the oak's base. Each rectangle owns the solid
// parts of its perimeter. A passage is open only at matching cuts on both sides.
import {heartArc, heartBlocks, heartHeight, heartNames, heartNext, heartTreadHeight, isHeart, validHeart} from './oak-heartwood.js';
import {stepOn} from './walker.js';

function freeze(value) {
  if (value && typeof value === 'object') {
    for (const part of Object.values(value)) freeze(part);
    Object.freeze(value);
  }
  return value;
}

export const FORK = 4.08;
export const entrance = freeze({start: -9.55, run: .34, rise: .16, count: 3, floor: 3.6});
export const GALLERY = 7.32, CANOPY = 10.56, CROWN = 13.8;
// Flights ascend north or east. The long opening in the floor above runs
// from the first riser to the last, leaving both approaches at full height.
const flight = (id, from, to, x, y, ns, base = FORK) =>
  ({id, from, to, x, y, ns, base, width: 1.4, length: 4.25, rises: 18, rise: .18});
export const oakFlights = freeze([
  flight('A', '02', '21', 5.35, 1, true),
  flight('B', '13', '13b', -12, 1, true),
  flight('C', '05', '06', 12, 1, true),
  flight('D', '10', '12', 5, -9.25, false),
  flight('E', '17', '18', 0, 7.9, false),
  flight('F', '21', 'landing', -1, 4.3, false, GALLERY),
  flight('G', '20', '25', 10.5, 9, false, GALLERY),
  flight('H', '27', '28', -10, -2, true, CANOPY),
]);
export const flightA = oakFlights[0];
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
// A02 rectangles retain their authored centres. Short links share the destination's
// identity, so no additional surface number is needed to restore a walk in transit.
const room = (id, bounds, cuts, connector = false) => ({id, bounds, base: FORK, top: 7, connector, ...cuts});
const link = (id, bounds, cuts) => room(id, bounds, cuts, true);
const gap = (u, w = 1.2) => [[u, w]];
export const oakRooms = freeze([
  {id: '01', bounds: [-5, -1, -10.5, -6.5], base: 3.6, top: 6.7,
    south: [[-3, 1.2, 'door']], west: gap(-7.65), east: gap(-7.65), north: gap(-3, 1.8)},
  {id: '01', bounds: [-3.9, -2.1, -6.5, -5.5], base: FORK, top: 6.7, connector: true,
    south: gap(-3, 1.8), north: gap(-3, 1.8)},
  {id: '02', bounds: [-7, 7, -5.5, 5.5], base: FORK, top: GALLERY,
    south: [[-3, 1.8], [.8, 1.2], [3.6, 3.6, 'lake']],
    west: [[-3.8, 1.2], [1, 1.2]], east: gap(-3.25), north: gap(0)},
  // The Workshop entrance sits south of A's foot, never in the narrow strip beside its rail.
  link('05', [7, 10, -4, -2.5], {west: gap(-3.25), north: gap(8.85)}),
  room('05', [8, 14, -2.5, 4.5], {south: gap(8.85), east: gap(1)}),
  link('07', [14, 16, .25, 1.75], {west: gap(1), east: gap(1)}),
  room('07', [16, 20, -1, 3], {west: gap(1), south: gap(18), east: [[1, 2.4, 'lookout']]}),
  link('08', [17.25, 18.75, -3.5, -1], {north: gap(18), south: gap(18)}),
  room('08', [16.5, 19.5, -6.5, -3.5], {north: gap(18), west: gap(-5.25), south: [[18, 1.8, 'nest']]}),
  link('09', [11, 16.5, -6, -4.5], {east: gap(-5.25), south: gap(12)}),
  room('09', [11, 13, -11, -6], {north: gap(12), west: gap(-9)}),
  link('10', [9, 11, -9.75, -8.25], {east: gap(-9), west: gap(-9)}),
  room('10', [0, 9, -11.5, -7], {east: gap(-9), south: gap(4.5), west: gap(-7.65), north: gap(.8)}),
  link('10', [-1, 0, -8.4, -7], {east: gap(-7.65), west: gap(-7.65)}),
  link('10', [.05, 1.55, -7, -5.5], {north: gap(.8), south: gap(.8)}),
  link('11', [3.75, 5.25, -12, -11.5], {north: gap(4.5), south: gap(4.5)}),
  room('11', [2, 7, -14, -12], {north: gap(4.5), south: [[4.5, 4.4, 'water']]}),
  link('13', [-8.5, -7, .25, 1.75], {west: gap(1), east: gap(1)}),
  room('13', [-15.5, -8.5, -2.5, 4.5], {east: gap(1), west: [[-1.8, 1.2], [1, 1.2]]}),
  link('14', [-17, -15.5, .25, 1.75], {west: gap(1), east: gap(1)}),
  room('14', [-20, -17, -.5, 2.5], {east: gap(1)}),
  link('16', [-18, -15.5, -2.5, -1], {east: gap(-1.8), south: gap(-17)}),
  room('16', [-18, -16, -8.5, -2.5], {north: gap(-17), south: gap(-17)}),
  link('16', [-18, -15.5, -10, -8.5], {north: gap(-17), east: gap(-9.25)}),
  room('04', [-15.5, -10.5, -11.5, -7.5], {west: gap(-9.25), east: gap(-8.4)}),
  link('04', [-10.5, -7, -9.3, -7.5], {west: gap(-8.4), east: gap(-8.4), north: gap(-9)}),
  link('04', [-7, -5, -9.3, -6.9], {west: gap(-8.4), east: gap(-7.65)}),
  room('03', [-11, -7, -7.5, -4.5], {south: gap(-9), north: gap(-8)}),
  link('03', [-9, -7, -4.5, -3], {south: gap(-8), east: gap(-3.8)}),
  room('17', [-3.5, 3.5, 5.5, 10], {south: gap(0)}),
]);

// Footprints as centre, width and depth, in metres.
export const oakFittings = freeze({
  table: [3.35, -2.25, 1.56, 1.1], chair: [-5.1, -.65, .65, .65], shelves: [-6.7, -1.3, .48, 2.4],
  counter: [-10.68, -6, .56, 2.7], tea: [-13, -10.56, 1.3, .85], workbench: [10.36, -2.03, 1.6, .78],
  scope: [19.3, 2.15, .55, .55], sketchbook: [19.15, -4.35, .54, .95], ferns: [12.78, -8.1, .36, 2.8],
  display: [2, -11.16, 2.7, .55], bench: [2.37, -13, .62, 1.5], books: [-14.2, 4.2, 2.45, .52],
  armchair: [-19.43, 1, .85, .95], lantern: [-17.82, -5.5, .29, .4], antique: [-1.85, 9.6, 1.3, .72],
});

// A03. The Workshop and Study each gain 0.50 m at both ends so C has
// the same clear landings as B. The other room envelopes retain A03 sizes.
const upper = (id, bounds, cuts, connector = false) =>
  ({id, bounds, base: GALLERY, top: id === '21' ? 13.08 : id === '18' || id === '19' || (id === '20' && connector) ? 9.91 : 10.24, connector, ...cuts});
const bridge = (id, bounds, cuts) => upper(id, bounds, cuts, true);
export const upperRooms = freeze([
  // Overhang the hall by 60 cm to leave 1.45 m clear beside A once F opens.
  upper('21', [-7, 7.6, -5.5, 5.5], {west: gap(1), east: gap(3.8), north: gap(2.5), south: gap(3)}),
  bridge('06', [7.6, 9, 3, 4.5], {west: gap(3.8), east: gap(3.8)}),
  upper('06', [9, 15, -2.5, 4.5], {west: gap(3.8), north: gap(10.5)}),
  bridge('12', [2.25, 3.75, -6.5, -5.5], {north: gap(3), south: gap(3)}),
  upper('12', [1.5, 8.5, -11.5, -6.5], {north: gap(3)}),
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
  study: [14.6, .5, .6, 2.2], rain: [6, -11.15, 2, .5], highBooks: [-15.17, 2, .56, 3.9],
  desk: [-12, 9.5, 2, .8], roots: [-6, 8.85, 2.9, .24],
});

// A04–05. The southern crossing clears the living fork. Extend 22 to meet
// it and leave the Weather Loft's H landings 1.375 m beyond the last tread.
const deck = (id, bounds, cuts, connector = false) => ({id, bounds, base: CANOPY, top: 13.5, connector, ...cuts});
export const canopyRooms = freeze([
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
export const crownRooms = freeze([{id: '28', bounds: [-15, -7, -6, 2], base: CROWN, top: 17}]);
export const canopyFittings = freeze({
  bed: [13.2, 0, 1.25, 2.1], planter: [-15.9, 9, 1.2, 4], perch: [13.7, 10.8, .4, .8],
  telescope: [-19.4, -2, .95, .95], weather: [-13.5, -4, .7, 1.8],
});
export const crownFittings = freeze({crownBench: [-14.35, -2, .9, 2.6]});

// Static parabola, shared with the rails and boards. The 16 m chord
// touches both level landings and dips 40 cm at the midpoint.
export const highBridgeHeight = x => CANOPY - .4 * (1 - ((x + 1) / 8) ** 2);

const levels = new Map([[FORK, oakRooms], [GALLERY, upperRooms], [CANOPY, canopyRooms], [CROWN, crownRooms]]);
export const outdoors = room => (room.id === '16' && !room.connector)
  || (room.base >= CANOPY && (room.connector || !['22','27'].includes(room.id)));

const fittings = new Map([[FORK, oakFittings], [GALLERY, upperFittings], [CANOPY, canopyFittings], [CROWN, crownFittings]]);
const floorOf = new Map(), fittingsIn = new Map();
for (const [base, rooms] of levels) {
  const pieces = Object.entries(fittings.get(base));
  for (const room of rooms) {
    floorOf.set(room.id, base);
    const [w, e, s, n] = room.bounds;
    fittingsIn.set(room, pieces.filter(([, [x, y]]) => x > w && x < e && y > s && y < n));
  }
}

const blocked = ([x, y], [cx, cy, width, depth], r) =>
  Math.abs(x - cx) < width / 2 + r && Math.abs(y - cy) < depth / 2 + r;
const clear = (gaps, along, r) => gaps?.some(([c, w, kind]) => !kind && Math.abs(along - c) <= w / 2 - r);
const along = (f, [x, y]) => f.ns ? y - f.y : x - f.x;
const across = (f, [x, y]) => Math.abs(f.ns ? x - f.x : y - f.y);
const onFlight = (f, p, r) => Math.abs(along(f, p)) <= f.length / 2 && across(f, p) <= f.width / 2 - r;
const flights = new Map(oakFlights.map(f => [f.id, f]));

// The same projected rectangle is solid on the floor below, a fenced
// opening above, and walkable only while actually on its numbered stair.
function flightBlocks(f, p, r, room) {
  if (room !== f.from && room !== f.to) return false;
  const lane = across(f, p);
  if (lane >= f.width / 2 + .1 + r) return false;
  const run = along(f, p) * (room === f.from ? 1 : -1);
  if (run < -f.length / 2 && lane <= f.width / 2 - r) return false;
  return Math.abs(run) < f.length / 2 + r + .05;
}

export function oakSurface(p, skipped = [], r = .23, base = FORK) {
  const [x, y] = p;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  for (const room of levels.get(base) ?? []) {
    const [w, e, s, n] = room.bounds;
    if (x < w || x > e || y < s || y > n) continue;
    if ((x < w + r && !clear(room.west, y, r)) || (x > e - r && !clear(room.east, y, r)) ||
        (y < s + r && !clear(room.south, x, r)) || (y > n - r && !clear(room.north, x, r))) return null;
    if (room.id === '02' && heartBlocks(p, r)) return null;
    if (room.id === '21' && blocked(p, [0, 0, 8.1, 6.1], r)) return null;
    if (oakFlights.some(f => flightBlocks(f, p, r, room.id))) return null;
    for (const [id, bounds] of fittingsIn.get(room)) {
      if (!skipped.includes(id) && blocked(p, bounds, r)) return null;
    }
    return room.id === '01' && y === -5.5 ? '02' : room.id;
  }
  return null;
}

// Called at walker substep scale. A flight has exactly two legal seams.
export function oakNext(state, p, skipped = [], r = .23) {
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

export function validOakPose(state, skipped = [], r = .23) {
  if (state?.place !== 'treehouse' || !Array.isArray(state.position) || state.position.length !== 2 ||
      !state.position.every(Number.isFinite) || !Number.isFinite(state.yaw) || !Number.isFinite(state.pitch)) return false;
  if (isHeart(state.surface)) return validHeart(state, r);
  const f = flights.get(state.surface);
  if (f) return onFlight(f, state.position, r);
  return floorOf.has(state.surface) && state.surface === oakSurface(state.position, skipped, r, floorOf.get(state.surface));
}

export function oakEye({position, surface}, eyeHeight = 1.6) {
  const e = entrance, f = flights.get(surface);
  let floor = floorOf.get(surface);
  if (isHeart(surface)) floor = heartHeight({position, surface});
  if (surface === '01') floor = e.floor + e.rise * Math.max(0, Math.min(e.count, (position[1] - e.start) / e.run));
  if (surface === '24') floor = highBridgeHeight(position[0]);
  if (f) floor = f.base + f.rises * f.rise * (.5 + along(f, position) / f.length);
  return [...position, floor + eyeHeight];
}

export function stepOak(state, input, dt, skipped = []) {
  let surface = state.surface, nextSurface;
  const next = stepOn({
    walkable: (p, from) => !!(nextSurface = oakNext({surface, position: from}, p, skipped)),
    edgeDistance: () => Infinity, softMargin: 1,
    moved: () => { surface = nextSurface; },
  }, state, input, dt);
  return {place: 'treehouse', ...next, surface};
}

// A floor pick never tunnels through a rail or through to another storey.
export function oakRoute(state, target, skipped = []) {
  const points = isHeart(state.surface) ? heartArc(state, target) : [target.point];
  if (!points) return null;
  let pose = state;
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
  if (isHeart(pose.surface) && Math.abs(target.height - heartTreadHeight(pose)) < .001) return points;
  const height = oakEye(pose, 0)[2];
  return target.height === undefined || Math.abs(target.height - height) < .2 ? points : null;
}

export function onOakDeck({surface, position:[x,y]}) {
  return levels.get(floorOf.get(surface))?.some(room => {
    if (room.id !== surface || !outdoors(room)) return false;
    const [w,e,s,n] = room.bounds;
    return x >= w && x <= e && y >= s && y <= n;
  }) ?? false;
}
