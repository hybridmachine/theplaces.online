// Where the eye stands in the chess world. Pure: numbers in, numbers out, so the same poses serve drawing, picking and the tests.
// One square is 1 unit. The board's centre is the origin, y is up and light sits at +z, so a1 is at [-3.5, 0, 3.5]. The hinge is z = 0.
import {KING, type Board, type Kind, type Square} from '../../../shared/chess/board.ts';
import {BOX, slotOf} from '../../../shared/lakeside-chess.ts';
import {HEIGHTS} from './pieces.ts';

export type Point = [number, number, number];
export interface Eye {position: Point; target: Point; fov: number}
/** tilt is the eye's height as an angle, up to straight down. `at` is how far, as [x, z], the view has slid from the board's centre. A `timed` game has sandglasses to fit in as well. */
export interface Nest {turn: number; tilt: number; zoom: number; at?: readonly [number, number]; timed?: boolean}

export {BOX, slotOf};

const add = (a: Point, b: Point, k = 1): Point => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const ease = (t: number) => t * t * (3 - 2 * t);
const beside = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[2] - b[2]);

/** The marks for where a piece may go, from the middle of a square: a dot, and a ring broken at its four sides. The scene draws them and the hand feels for them. */
export const MARKS = {dot: .15, ring: .445, band: .058, gap: .1};
export const centreOf = (square: Square): Point => [(square & 7) - 3.5, 0, 3.5 - (square >> 3)];

/**
 * Tuned with HEIGHTS so that every head shows (see chess-scene.test.ts). Lower, and a tall piece hides the one behind it; higher, and the
 * carvings are only seen from above.
 */
export const HOME: Nest = Object.freeze({turn: 0, tilt: .84, zoom: 1});
// Straight down exactly would leave no way to tell which side of the view is up.
const TILT = [.42, Math.PI / 2 - .002], ZOOM = [1, 3.5];
// The eye keeps its distance on every screen and the lens fits the box, so the pieces hide each other no more on a phone than on a laptop.
// Nearer looks deeper but sees the far ranks at a lower angle, and makes them smaller.
const AWAY = 21, MARGIN = 1.025;
const EDGES: Point[] = [-1, 1].flatMap(x => [-1, 1].flatMap((z): Point[] => [
  [x * BOX.x, BOX.lip, z * BOX.z], [x * BOX.x, BOX.sea, z * BOX.z], [x * 3.8, HEIGHTS[KING], z * 3.6]
]));

/**
 * Where the pair of sandglasses stands: outside the middle of an edge of the box, one `aside` to either side of it and `out` from it, from `foot` up to `top`.
 * It is always the edge furthest from the eye. Whatever stands beyond that edge can only hide what is further out still, so it never hides a square,
 * a letter or a slot, and the lanterns are left room between.
 */
export const GLASS = {aside: 2.5, out: .42, foot: -.1, top: 1.2, wide: .4};
/** The four edges, each as the way out of the box, and how far out it is. */
export const SIDES = [{out: [0, -1], far: BOX.z}, {out: [-1, 0], far: BOX.x}, {out: [0, 1], far: BOX.z}, {out: [1, 0], far: BOX.x}] as const;
/** How squarely an edge lies on the far side, from 1 down to -1 for the nearest. `heading` is which way the eye is from what it looks at. */
export const farness = (edge: number, heading: number) => -SIDES[edge].out[0] * Math.sin(heading) - SIDES[edge].out[1] * Math.cos(heading);
// Near a corner either of two edges will do, and the one they stand on already is kept.
const KEEP = Math.cos(55 * Math.PI / 180);
export const farEdge = (heading: number, was: number | null): number =>
  was !== null && farness(was, heading) >= KEEP ? was : SIDES.reduce((best, _, edge) => farness(edge, heading) > farness(best, heading) ? edge : best, 0);
/** The tops of the glasses on every edge where they could stand now. One that is coming round rises little by little, so that turning never makes the view jump. */
const glassTops = (turn: number): Point[] => SIDES.flatMap(({out: [x, z], far}, edge) => {
  const k = ease(clamp((farness(edge, turn) - .1) / (KEEP - .1), 0, 1)), away = far + (GLASS.out + GLASS.wide) * k, aside = GLASS.aside + GLASS.wide; if (!k) return [];
  return [-aside, aside].map((side): Point => [x * away + z * side, GLASS.top * k, z * away + x * side]);
});

/** The view from above. At zoom 1 it holds the whole box, whatever the turn, the tilt or the shape of the screen. */
export const nestEye = ({turn, tilt, zoom, at: [x, z] = [0, 0], timed = false}: Nest, aspect: number): Eye => {
  const out: Point = [Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), Math.cos(turn) * Math.cos(tilt)];
  const position = add([0, 0, 0], out, AWAY), right: Point = [Math.cos(turn), 0, -Math.sin(turn)];
  let forward: Point = [-out[0], -out[1], -out[2]], up = cross(right, forward);
  const edges = timed ? [...EDGES, ...glassTops(turn)] : EDGES, across = () => edges.map(edge => { const to = add(edge, position, -1), depth = dot(to, forward); return [Math.abs(dot(to, right)) / depth, dot(to, up) / depth]; });
  // The near edge takes more of the view than the far one. Look a little lower, so that there is as much sea above the box as below it.
  const heights = across().map(([, y]) => Math.atan(y)), lean = (Math.max(...heights) + Math.min(...heights)) / 2;
  forward = add([forward[0] * Math.cos(lean), forward[1] * Math.cos(lean), forward[2] * Math.cos(lean)], up, Math.sin(lean)); up = cross(right, forward);
  const half = Math.max(...across().map(([x, y]) => Math.max(x / aspect, Math.abs(y)))) * MARGIN / zoom;
  // It slides without turning, so the pieces hide each other no more when it does.
  const eye = add(position, [x, 0, z]);
  return {position: eye, target: add(eye, forward, eye[1] / -forward[1]), fov: 2 * Math.atan(half) * 180 / Math.PI};
};

/** Close to, the view can slide until an edge of the box is at the edge of the screen. With all of it in view it stays in the middle. */
export const clampNest = ({turn, tilt, zoom, at = [0, 0], timed}: Nest): Nest => {
  const nest: Nest = {...timed && {timed}, turn: turn - 2 * Math.PI * Math.round(turn / (2 * Math.PI)), tilt: clamp(tilt, TILT[0], TILT[1]), zoom: clamp(zoom, ZOOM[0], ZOOM[1])}, free = 1 - 1 / nest.zoom;
  if (!free || !at[0] && !at[1]) return nest;
  // The middle of the screen isn't quite the middle of the board, since the near half takes more of the view.
  const {target: [x, , z]} = nestEye(nest, 1);
  return {...nest, at: [clamp(at[0], (-BOX.x - x) * free, (BOX.x - x) * free), clamp(at[1], (-BOX.z - z) * free, (BOX.z - z) * free)]};
};

// ——— Between the screen and the board. Points on the screen are [across, up], from -1 to 1. ———

export type Spot = readonly [number, number];
const lens = ({position, target, fov}: Eye) => {
  const to = add(target, position, -1), far = Math.hypot(...to), forward: Point = [to[0] / far, to[1] / far, to[2] / far], wide = Math.hypot(forward[0], forward[2]);
  const right: Point = [-forward[2] / wide, 0, forward[0] / wide];
  return {forward, right, up: cross(right, forward), half: Math.tan(fov * Math.PI / 360)};
};
export const onScreen = (eye: Eye, aspect: number, point: Point): Spot => {
  const {forward, right, up, half} = lens(eye), to = add(point, eye.position, -1), depth = dot(to, forward) * half;
  return [dot(to, right) / depth / aspect, dot(to, up) / depth];
};
/** The way from the eye through a point on the screen. */
export const wayThrough = (eye: Eye, aspect: number, [x, y]: Spot): Point => {
  const {forward, right, up, half} = lens(eye);
  return add(add(forward, right, x * half * aspect), up, y * half);
};
/** The [x, z] seen there at the height of the squares, or null in the sky. */
export const groundAt = (eye: Eye, aspect: number, spot: Spot): [number, number] | null => {
  const way = wayThrough(eye, aspect, spot), {position} = eye; if (way[1] > -1e-6) return null;
  const far = position[1] / -way[1]; return [position[0] + way[0] * far, position[2] + way[2] * far];
};
/** Zooms by `factor`, and slides so that what was seen at `from` is then at `to`, as nearly as the edges of the box allow. */
export const moveNest = (nest: Nest, aspect: number, factor: number, to: Spot, from: Spot = to): Nest => {
  const next = clampNest({...nest, zoom: nest.zoom * factor}), was = groundAt(nestEye(nest, aspect), aspect, from), is = groundAt(nestEye(next, aspect), aspect, to), [x, z] = next.at ?? [0, 0];
  return was && is ? clampNest({...next, at: [x + was[0] - is[0], z + was[1] - is[1]]}) : next;
};

// A dive begins behind the piece and to its left, as light sees it, which shows a seahorse's face from either side of the board.
const DIVE = {yaw: -.85, pitch: .1, low: -.12, high: 1.35, floor: .42, fov: 42};
/** Beside the piece on `square`, looking at it. `look` turns round it and up over it, from the best view at {yaw: 0, pitch: 0}. */
export const diveEye = (square: Square, kind: Kind, look: {yaw: number; pitch: number}): Eye => {
  const target = add(centreOf(square), [0, HEIGHTS[kind] * .54, 0]), away = 1.2 + HEIGHTS[kind] * .82;
  const yaw = DIVE.yaw + look.yaw, pitch = clamp(DIVE.pitch + look.pitch, DIVE.low, DIVE.high);
  const position = add(target, [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], away);
  position[1] = Math.max(position[1], DIVE.floor);
  return {position, target, fov: DIVE.fov};
};

// Higher than any piece, with room for the lens.
const OVER = HEIGHTS[KING] + .3;
const LENS = 1.05, BODY = .4, SUBJECT = .3;
/**
 * Whether a piece of this kind standing at `at`, on the board or in a slot, would fill the lens or come between it and what it looks at.
 * Such a piece is best left out. None is from the nest.
 */
export const fillsLens = ({position, target}: Eye, at: Point, kind: Kind): boolean => {
  const top = at[1] + HEIGHTS[kind], length = beside(position, target);
  if (position[1] > OVER || beside(at, target) < SUBJECT) return false;
  // How far along the line of sight the piece stands, and how far to one side of it.
  const along = length && ((at[0] - position[0]) * (target[0] - position[0]) + (at[2] - position[2]) * (target[2] - position[2])) / length;
  const aside = Math.sqrt(Math.max(0, beside(at, position) ** 2 - along ** 2)), height = position[1] + (target[1] - position[1]) * along / (length || 1);
  const near = beside(at, position) < LENS && position[1] < top + BODY, across = along > 0 && along < length && aside < BODY && height < top + .1;
  return near || across;
};
/** The squares whose pieces to leave out. Lost pieces lie on no square, so whoever draws those asks `fillsLens` about each. */
export const blocking = (eye: Eye, board: Board): Square[] => {
  const found: Square[] = [];
  for (let square = 0; square < 64; square++) { const piece = board.at(square); if (piece && fillsLens(eye, centreOf(square), piece.kind)) found.push(square); }
  return found;
};

// Where an eye is, as seen from what it looks at.
const around = ({position, target}: Eye) => {
  const [x, y, z] = add(position, target, -1), across = Math.hypot(x, z);
  return {heading: Math.atan2(x, z), pitch: Math.atan2(y, across), away: Math.hypot(across, y)};
};
// The climb over the pieces is spread over this much of the way across them, and so is the descent. `fillsLens` clears whatever stands
// close to the eye until it is above them.
const CLIMB = 1.6;
/**
 * Part of the way from one view to another, up and over the pieces. The eye goes round what it looks at, the shorter way, since a straight
 * line from the far side would pass over it and spin the view about.
 */
export const between = (a: Eye, b: Eye, t: number): Eye => {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const k = ease(t), mix = (from: number, to: number) => from + (to - from) * k;
  const from = around(a), to = around(b), turn = to.heading - from.heading, heading = from.heading + k * (turn - 2 * Math.PI * Math.round(turn / (2 * Math.PI)));
  // Distances are mixed as ratios, so that coming close is as gradual as leaving.
  const pitch = mix(from.pitch, to.pitch), away = Math.exp(mix(Math.log(from.away), Math.log(to.away)));
  const target: Point = [mix(a.target[0], b.target[0]), mix(a.target[1], b.target[1]), mix(a.target[2], b.target[2])];
  const position = add(target, [Math.sin(heading) * Math.cos(pitch), Math.sin(pitch), Math.cos(heading) * Math.cos(pitch)], away);
  const over = (end: Point) => end[1] >= OVER ? OVER : end[1] + (OVER - end[1]) * ease(clamp(beside(position, end) / CLIMB, 0, 1));
  position[1] = Math.max(position[1], Math.min(over(a.position), over(b.position)));
  return {position, target, fov: mix(a.fov, b.fov)};
};
