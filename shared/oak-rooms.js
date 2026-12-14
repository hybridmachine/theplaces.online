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
// Gaps on each edge: centre, width, optional joinery. Only a bare gap connects rooms.
export const oakRooms = freeze([
  {id: '01', bounds: [-5, -1, -10.5, -6.5], base: 3.6, top: 6.7,
    south: [[-3, 1.2, 'door']], west: [[-7.65, 1.2, 'closed']], east: [[-7.65, 1.2, 'closed']], north: [[-3, 1.8]]},
  {id: '01', bounds: [-3.9, -2.1, -6.5, -5.5], base: FORK, top: 6.7,
    south: [[-3, 1.8]], north: [[-3, 1.8]]},
  {id: '02', bounds: [-7, 7, -5.5, 5.5], base: FORK, top: 13.08,
    south: [[-3, 1.8], [-.2, 1.2, 'closed'], [3.6, 3.6, 'lake']],
    west: [[-3.9, 1.2, 'closed'], [1, 1.2, 'closed']], east: [[1, 1.2, 'closed']], north: [[0, 1.2, 'closed']]},
]);

// Footprints as centre, width and depth, in metres.
export const oakFittings = freeze({
  table: [3.35, -2.25, 1.56, 1.1], chair: [-5.1, -.65, .65, .65], shelves: [-6.7, -1.3, .48, 2.4],
});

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
      for (const [id, bounds] of Object.entries(oakFittings)) {
        if (!skipped.includes(id) && blocked(p, bounds, r)) return null;
      }
    }
    return y === -5.5 ? '02' : room.id;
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
