// Local plan metres relative to the oak's base. Each rectangle owns the solid
// parts of its perimeter. A passage is open only at matching cuts on both sides.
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
export const flightA = freeze({x: 5.35, y: 1, width: 1.4, length: 4.25, rises: 18, rise: .18});
export const oakNames = freeze({
  '01': 'Entrance Hall', '02': 'Great Fork', '03': 'Little Kitchen', '04': 'Tea Room',
  '05': 'Workshop', '07': 'Cottage Lookout', '08': 'Nest Hide', '09': 'Fern Passage',
  '10': 'Lake Gallery', '11': 'Water Porch', '13': 'Library', '14': 'Reading Nook',
  '16': 'Lantern Walk', '17': 'Old Gallery',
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
  {id: '02', bounds: [-7, 7, -5.5, 5.5], base: FORK, top: 13.08,
    south: [[-3, 1.8], [.8, 1.2], [3.6, 3.6, 'lake']],
    west: [[-3.8, 1.2], [1, 1.2]], east: gap(-2.75), north: gap(0)},
  // The Workshop entrance sits south of A's foot, never in the narrow strip beside its rail.
  link('05', [7, 10, -3.5, -2], {west: gap(-2.75), north: gap(8.85)}),
  room('05', [8, 14, -2, 4], {south: gap(8.85), east: gap(1)}),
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
  counter: [-10.68, -6, .56, 2.7], tea: [-13, -10.56, 1.3, .85], workbench: [10.36, -1.53, 1.6, .78],
  scope: [19.3, 2.15, .55, .55], sketchbook: [19.15, -4.35, .54, .95], ferns: [12.78, -8.1, .36, 2.8],
  display: [2, -11.16, 2.7, .55], bench: [2.37, -13, .62, 1.5], books: [-14.2, 4.2, 2.45, .52],
  armchair: [-19.43, 1, .85, .95], lantern: [-17.82, -5.5, .29, .4], antique: [-2.95, 6.35, .72, 1.3],
});

const fittingsIn = new Map(oakRooms.map(room => {
  const [w, e, s, n] = room.bounds;
  return [room, Object.entries(oakFittings).filter(([, [x, y]]) => x > w && x < e && y > s && y < n)];
}));

const blocked = ([x, y], [cx, cy, width, depth], r) =>
  Math.abs(x - cx) < width / 2 + r && Math.abs(y - cy) < depth / 2 + r;
const clear = (gaps, along, r) => gaps?.some(([c, w, kind]) => !kind && Math.abs(along - c) <= w / 2 - r);

export function oakSurface(p, skipped = [], r = .23) {
  const [x, y] = p;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  for (const room of oakRooms) {
    const [w, e, s, n] = room.bounds;
    if (x < w || x > e || y < s || y > n) continue;
    if ((x < w + r && !clear(room.west, y, r)) || (x > e - r && !clear(room.east, y, r)) ||
        (y < s + r && !clear(room.south, x, r)) || (y > n - r && !clear(room.north, x, r))) return null;
    if (room.id === '02') {
      const a = flightA;
      if (Math.hypot(x, y) < 2.4 + r || blocked(p, [0, -2.51, 1.46, .18], r) || blocked(p, [a.x, a.y, a.width + .16, a.length + .12], r)) return null;
    }
    for (const [id, bounds] of fittingsIn.get(room)) {
      if (!skipped.includes(id) && blocked(p, bounds, r)) return null;
    }
    return room.id === '01' && y === -5.5 ? '02' : room.id;
  }
  return null;
}

export function validOakPose(state, skipped = []) {
  return state?.place === 'treehouse' && Array.isArray(state.position) && state.position.length === 2 &&
    Number.isFinite(state.yaw) && Number.isFinite(state.pitch) &&
    typeof state.surface === 'string' && state.surface === oakSurface(state.position, skipped);
}

export function oakEye({position: [x, y], surface}, eyeHeight = 1.6) {
  const e = entrance;
  const floor = surface === '01' ? e.floor + e.rise * Math.max(0, Math.min(e.count, (y - e.start) / e.run)) : FORK;
  return [x, y, floor + eyeHeight];
}

export function stepOak(state, input, dt, skipped = []) {
  const next = stepOn({
    walkable: p => !!oakSurface(p, skipped), edgeDistance: () => Infinity, softMargin: 1,
  }, state, input, dt);
  return {place: 'treehouse', ...next, surface: oakSurface(next.position, skipped)};
}

// A floor pick never tunnels through a rail or through to another storey.
export function oakRoute(state, target, skipped = []) {
  const [x, y] = state.position, [dx, dy] = [target.point[0] - x, target.point[1] - y];
  const count = Math.max(1, Math.ceil(Math.hypot(dx, dy) / .07));
  let surface;
  for (let i = 1; i <= count; i++) {
    surface = oakSurface([x + dx * i / count, y + dy * i / count], skipped);
    if (!surface) return null;
  }
  const height = oakEye({position: target.point, surface}, 0)[2];
  return target.height === undefined || Math.abs(target.height - height) < .2 ? [target.point] : null;
}
