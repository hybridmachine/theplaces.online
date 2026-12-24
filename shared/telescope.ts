import {required} from './guards.ts';
import {CELESTIAL_DAY, CELESTIAL_MODEL, DEG, TAU, dot, normalize, horizontalDirection} from './celestial.ts';
import {TELESCOPE} from './lakeside-interior.ts';
import {carryDirection} from './window-views.ts';

export const FIELD = 12 * DEG;
// JPL Table 1 (1800–2050), https://ssd.jpl.nasa.gov/planets/approx_pos.html
// a, e, inclination, mean longitude, longitude of perihelion, ascending node, then rates per century.
// Earth is the Earth–Moon barycentre. The cottage's zero day starts near January 2025.
const elements: Record<string, number[][]> = {
  Venus: [[0.72333566,0.00677672,3.39467605,181.9790995,131.60246718,76.67984255],
    [0.0000039,-0.00004107,-0.0007889,58517.81538729,0.00268329,-0.27769418]],
  Earth: [[1.00000261,0.01671123,-0.00001531,100.46457166,102.93768193,0],
    [0.00000562,-0.00004392,-0.01294668,35999.37244981,0.32327364,0]],
  Mars: [[1.52371034,0.0933941,1.84969142,-4.55343205,-23.94362959,49.55953891],
    [0.00001847,0.00007882,-0.00813131,19140.30268499,0.44441088,-0.29257343]],
  Jupiter: [[5.202887,0.04838624,1.30439695,34.39644051,14.72847983,100.47390909],
    [-0.00011607,-0.00013253,-0.00183714,3034.74612775,0.21252668,0.20469106]],
  Saturn: [[9.53667594,0.05386179,2.48599187,49.95424423,92.59887831,113.66242448],
    [-0.0012506,-0.00050991,0.00193609,1222.49362201,-0.41897216,-0.28867794]],
  Uranus: [[19.18916464,0.04725744,0.77263783,313.23810451,170.9542763,74.01692503],
    [-0.00196176,-0.00004397,-0.00242939,428.48202785,0.40805281,0.04240589]],
  Neptune: [[30.06992276,0.00859048,1.77004347,-55.12002969,44.96476227,131.78422574],
    [0.00026291,0.00005105,0.00035372,218.45945325,-0.32241464,-0.00508664]],
};
export const PLANETS = Object.freeze(Object.keys(elements).filter(name => name !== 'Earth'));

function heliocentric(name: string, t: number) {
  const [base, rates] = elements[name];
  // Outside the fit continue mean motion, holding the orbital shape at the nearest endpoint.
  const bounded = Math.max(-2, Math.min(.5, t));
  const [a, e, i, L, peri, node] = base.map((x, j) =>
    (x + rates[j] * (j === 3 ? t : bounded)) * (j < 2 ? 1 : DEG));
  const M = (L - peri) % TAU;
  let E = M;
  for (let k = 0; k < 5; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const w = peri - node, u = x * Math.cos(w) - y * Math.sin(w), v = x * Math.sin(w) + y * Math.cos(w);
  return [u * Math.cos(node) - v * Math.cos(i) * Math.sin(node),
    u * Math.sin(node) + v * Math.cos(i) * Math.cos(node), v * Math.sin(i)];
}

export function planetsAt(worldMs: number, sidereal: number, model = CELESTIAL_MODEL) {
  const t = .25 + (worldMs / CELESTIAL_DAY * 365.25 / model.yearDays - .5) / 36525;
  const earth = heliocentric('Earth', t), {obliquity, latitude} = model;
  return PLANETS.map(name => {
    const planet = heliocentric(name, t), relative = planet.map((x, j) => x - earth[j]);
    const [x, y, z] = normalize(relative);
    const b = y * Math.cos(obliquity) - z * Math.sin(obliquity);
    const h = y * Math.sin(obliquity) + z * Math.cos(obliquity);
    const m = x * Math.cos(sidereal) + b * Math.sin(sidereal);
    const direction = [b * Math.cos(sidereal) - x * Math.sin(sidereal),
      h * Math.cos(latitude) - m * Math.sin(latitude), h * Math.sin(latitude) + m * Math.cos(latitude)];
    const phaseCos = dot(normalize(planet), normalize(relative));
    return {name, direction, distance: Math.hypot(...relative), illumination: (1 + phaseCos) / 2};
  });
}

/**
 * Each edge and pivot define an inward-facing plane. A circular field clears the reveal when
 * its centre lies at least one angular radius inside all eight planes, even at a corner.
 */
export function telescopeMount(interior: import('./interior-plan.ts').InteriorPlan, opening: import('./window-views.ts').Pane) {
  const piece = required(interior.furniture?.find(e => e.id === 'telescope'), 'telescope');
  const at = required(piece.at, 'telescope position'), turn = piece.turn ?? 0;
  const pivot = [...at, interior.floorRise + TELESCOPE.pivot];
  const window = required(interior.windows.find(w => w.id === opening.id), opening.id);
  if (window.kind !== 'roof') throw new Error('The telescope needs a roof opening');
  const normals: number[][] = [];
  for (const dz of [0, -interior.roofReveal]) {
    const offset = opening.centre.map((x, i) => x - pivot[i] + (i === 2 ? dz : 0));
    const distance = dot(opening.outward, offset);
    const bounds = [[window.a - window.width / 2, window.a + window.width / 2], window.d];
    bounds.forEach((pair, axis) => pair.forEach((edge, side) => {
      const n = opening.outward.map((x, i) =>
        ((i === axis ? distance : 0) - (edge - pivot[axis]) * x) * (side ? -1 : 1));
      normals.push(carryDirection(opening, normalize(n)));
    }));
  }
  const axis = carryDirection(opening, horizontalDirection(Math.PI - turn, Math.PI / 2 - TELESCOPE.tilt));
  const clears = (dir: readonly number[]) => normals.every(n => dot(n, dir) >= Math.sin(FIELD / 2));
  if (!clears(axis)) throw new Error('The telescope no longer points through the skylight');
  return {axis, clears};
}

/** At a blocked corner, bisect each component separately so a drag can slide along the trim. */
export function aimWithin(mount: ReturnType<typeof telescopeMount>, from: readonly number[], yaw: number, pitch: number) {
  const at = (h: number, v: number) => horizontalDirection(h, Math.max(0, Math.min(Math.PI / 2 - .001, v)));
  const h = Math.atan2(from[0], from[1]), v = Math.asin(from[2]);
  const target = at(h + yaw, v + pitch);
  if (mount.clears(target)) return target;
  let dir = from;
  for (const [dh, dv] of [[yaw, 0], [0, pitch]]) {
    if (!dh && !dv) continue;
    const startH = Math.atan2(dir[0], dir[1]), startV = Math.asin(dir[2]);
    let low = 0, high = 1;
    for (let step = 0; step < 14; step++) {
      const k = (low + high) / 2, next = at(startH + dh * k, startV + dv * k);
      if (mount.clears(next)) { low = k; dir = next; } else high = k;
    }
  }
  return dir;
}
