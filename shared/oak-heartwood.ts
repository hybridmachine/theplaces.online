import type {OakPoint, OakTarget} from './oak-rooms.ts';
// A06–08. An unwrapped step number increases clockwise from the south seam.
// The visible tread is discrete, but the visitor follows the continuous ramp.
const sector = Math.PI / 12;
/**
 * Where the walls stand, in metres, shared with the visitor's map: the ring from the newel to the shaft; the neck
 * out to the Great Fork; an alcove's half width and back; the Root Landing's half width and its near and far edges
 * south of the middle; and `end`, the steps of flat return beyond each end of the stair.
 */
export const HEART = Object.freeze({newel: 1, shaft: 2.4, neck: .7, neckEnd: 2.6, alcove: .75, back: 3.9,
  landing: 2, lip: 1.7, far: 4.7, end: 1.5, step: sector});
export function spiralPoint(step: number, radius = 1.7, offset = 0) {
  const sin = Math.sin(step * sector), cos = Math.cos(step * sector);
  return [-radius * sin - offset * cos, -radius * cos + offset * sin];
}
export const spiralHeight = (step: number) => 4.08 - step * .17;
export const niches = Object.freeze(([['green', 8], ['listening', 16], ['knothole', 24], ['keeper', 48]] as const)
  .map(([id, step]) => Object.freeze({id, step, z: spiralHeight(step)})));
export const heartNames = Object.freeze({
  '29': 'Heartwood Vestibule', '30:0': 'Spiral Staircase', '30:1': 'Spiral Staircase', '30:2': 'Spiral Staircase',
  green: 'Green Landing', listening: 'Listening Landing', knothole: 'Knothole', keeper: 'Keeper’s Landing', '31': 'Root Landing',
});
export const isHeart = (surface: string) => typeof surface === 'string' && Object.hasOwn(heartNames, surface);
const fixed = new Map([['29', 0], ['31', 72], ...niches.map(n => [n.id, n.step] as const)]);
const turns = ['30:0', '30:1', '30:2'];

// Recover the turn from the last accepted position, never from the picked
// floor height. At the seam, a tiny rounding error must not add a whole turn.
function nearestStep([x, y]: readonly number[], reference: number) {
  const local = Math.atan2(-x, -y) / sector;
  const step = local + 24 * Math.round((reference - local) / 24);
  return Math.abs(step - Math.round(step)) < 1e-9 ? Math.round(step) : step;
}
function stepOf({surface, position}: OakPoint) {
  const level = fixed.get(surface);
  if (level !== undefined) return level;
  const local = nearestStep(position, 12);
  return 24 * turns.indexOf(surface) + (local === 24 ? 0 : local);
}
function coordinates([x, y]: readonly number[], step: number) {
  const sin = Math.sin(step * sector), cos = Math.cos(step * sector);
  return [-x * sin - y * cos, -x * cos + y * sin];
}

// The top of Green protrudes above the hall floor, outside the shaft.
export function heartBlocks(p: readonly number[], r: number) {
  const [x, y] = p;
  if (Math.abs(x) <= HEART.neck - r && y < -HEART.neckEnd) return false;
  const [depth, side] = coordinates(p, 8);
  return Math.hypot(x, y) < HEART.shaft + r || (Math.abs(x) < .85 + r && y < 0 && y > -HEART.neckEnd - r)
    || (depth > 2.25 - r && depth < HEART.back + r && Math.abs(side) < HEART.alcove + r);
}

function surfaceAt(p: readonly number[], step: number, r: number) {
  const [x, y] = p, radius = Math.hypot(x, y);
  const {newel, shaft, neck, neckEnd, alcove, back, landing, lip, far} = HEART;
  if (radius < newel + r) return null;
  if (radius <= shaft - r) {
    // A short flat return behind each end lets a visitor turn both ways.
    const end = HEART.end - Math.asin(r / radius) / sector;
    if (step <= 0) return step >= -end ? '29' : null;
    if (step >= 72) return step <= 72 + end ? '31' : null;
    return turns[Math.floor(step / 24)];
  }
  if (Math.abs(step) < 2 && y >= -neckEnd && Math.abs(x) <= neck - r) return '29';
  if (step > 68 && y <= -lip && y >= -far + r && Math.abs(x) <= landing - r &&
      ((y <= -lip - r && radius >= shaft + r) || Math.abs(x) <= neck - r)) return '31';
  for (const n of niches) {
    if (Math.abs(n.step - step) > 2) continue;
    const [depth, side] = coordinates(p, n.step);
    if (depth <= back - r - (n.id === 'keeper' ? .18 : 0) && Math.abs(side) <= alcove - r) return n.id;
  }
  return null;
}
export function heartNext(state: OakPoint, p: readonly number[], r: number) {
  const [x, y] = p;
  if (state.surface === '02') {
    if (state.position[1] < -HEART.neckEnd && y >= -HEART.neckEnd && Math.abs(x) <= HEART.neck - r) return '29';
    return null;
  }
  if (state.surface === '29' && y < -HEART.neckEnd && Math.abs(x) <= HEART.neck - r) return '02';
  return surfaceAt(p, nearestStep(p, stepOf(state)), r);
}
export function validHeart(state: OakPoint, r: number) {
  return surfaceAt(state.position, nearestStep(state.position, stepOf(state)), r) === state.surface;
}
/**
 * Near a side landing the ramp feathers into a level floor. A ray striking
 * the tread itself still reports its unblended, discrete top face.
 */
export const heartTreadHeight = (state: OakPoint) => spiralHeight(Math.ceil(stepOf(state)));
export function heartHeight(state: OakPoint) {
  let step = stepOf(state);
  // Feather the outside edge into a level landing. The 1.70 m walking
  // line keeps the exact slope, including every south-seam crossing.
  if (!fixed.has(state.surface)) {
    const radius = Math.hypot(...state.position);
    for (const landing of fixed.values()) {
      const distance = Math.abs(step - landing);
      if (distance >= 1.4) continue;
      const blend = Math.max(0, (radius - 1.7) / .7) * Math.min(1, (1.4 - distance) * 2);
      step += blend * (landing - step);
    }
  }
  return spiralHeight(step);
}

// A visible run of steps needs short chords. Longer requests through the
// well or across a turn are rejected, even if their plan coordinates match.
export function heartArc(state: OakPoint, target: OakTarget) {
  const start = nearestStep(state.position, stepOf(state)), end = nearestStep(target.point, start);
  const from = Math.hypot(...state.position), to = Math.hypot(...target.point);
  if (from > 2.4 || to > 2.4 || Math.abs(end - start) < 1) return [target.point];
  if (Math.abs(end - start) > 6) return null;
  const count = Math.ceil(Math.abs(end - start) * 2);
  return Array.from({length: count}, (_, i) => {
    const t = (i + 1) / count;
    return spiralPoint(start + (end - start) * t, from + (to - from) * t);
  });
}
