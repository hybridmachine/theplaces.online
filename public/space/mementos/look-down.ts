// Tips the view down to what has just been set down, which lies below the picture of someone looking straight ahead. It only works
// out where to look, and how much of the way there each step goes: whoever has the visitor turns them, and drops this as soon as they
// do anything. Nothing here knows one place from another.
import type {Box3} from 'three';
import {REST} from '../../../shared/resting.ts';
import {WALK} from '../../../shared/walker.ts';

/** In three's own axes: x east, y up, z south. */
export type Point = readonly number[];
/** CSS pixels, as getBoundingClientRect gives them. */
export interface Box {readonly left: number; readonly top: number; readonly right: number; readonly bottom: number}
/** The window the view fills, and what of the page lies over it: something else while a certain point is in the picture, since a button may
 * come with what they look at. */
export interface Page {width: number; height: number; covered: readonly Box[]; instead?: {seeing: Point; covered: readonly Box[]} | null}
/** Where the visitor's eye is, in the space of the place they are in, and the camera's vertical field of view in degrees. */
export interface Sight {eye: Point; fov: number}
/** Points all over an object, and all over the light round it. */
export interface Thing {body: readonly Point[]; light: readonly Point[]}
export interface Heading {yaw: number; pitch: number}
/** Asked in each step: how much to add to the yaw and the pitch, or null when there is no more to come. */
export type Turning = (from: Heading) => readonly [number, number] | null;

/** The points to look for of something as it is drawn: the corners of its box, and rings of its light closer together than the
 * smallest part of the page is high. */
export function pointsOf({box: {min, max}, pool: {middle, rim}}: {box: Pick<Box3, 'min' | 'max'>; pool: {middle: Point; rim: readonly Point[]}}): Thing {
  const body = [min.x, max.x].flatMap(x => [min.y, max.y].flatMap(y => [min.z, max.z].map(z => [x, y, z])));
  return {body, light: [1 / 3, 2 / 3, 1].flatMap(k => rim.filter((_, i) => i % 2 === 0).map(p => p.map((v, i) => middle[i] + (v - middle[i]) * k)))};
}

/** How long it takes; the pixels kept clear round everything; and how far to one side a thing may be left, in radians: a little less than
 * the rules allow, so that it is offered. */
export const LOOK = Object.freeze({seconds: .5, margin: 12, aside: REST.view - .05});
const NEAR = .1, STEP = Math.PI / 180, SWEEP = 3 * STEP, TAU = 2 * Math.PI;
const around = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const within = (pitch: number) => Math.max(-WALK.pitchLimit, Math.min(WALK.pitchLimit, pitch));

// Counts the points that would be clear of the page, and of the picture's edge, from one heading.
function counter({eye, fov}: Sight, {width, height, covered, instead}: Page, {yaw, pitch}: Heading) {
  const focal = height / 2 / Math.tan(fov * Math.PI / 360), m = LOOK.margin, s = Math.sin(yaw), c = Math.cos(yaw), up = Math.sin(pitch), level = Math.cos(pitch);
  let x = 0, y = 0;
  // Where a point is on the page. False when it is out of the picture, or as near its edge as that.
  const project = (p: Point, edge: number) => {
    const east = p[0] - eye[0], north = eye[2] - p[2], rise = p[1] - eye[1], along = east * s + north * c, far = along * level + rise * up;
    x = width / 2 + (east * c - north * s) / far * focal; y = height / 2 - (rise * level - along * up) / far * focal;
    return far > NEAR && x >= edge && x <= width - edge && y >= edge && y <= height - edge;
  };
  const over = instead && project(instead.seeing, 0) ? instead.covered : covered;
  return (points: readonly Point[]) => {
    let clear = 0;
    for (const p of points) if (project(p, m) && !over.some(b => x > b.left - m && x < b.right + m && y > b.top - m && y < b.bottom + m)) clear++;
    return clear;
  };
}
/** How many points of a thing and of its light can be seen, clear of the page. */
export function shown({body, light}: Thing, sight: Sight, page: Page, heading: Heading) {
  const count = counter(sight, page, heading);
  return {body: count(body), light: count(light)};
}
// As one number: the thing itself counts for more than all its light.
const worth = (body: number, light: number, thing: Thing) => body * (thing.light.length + 1) + light;
const whole = (thing: Thing) => worth(thing.body.length, thing.light.length, thing);

// From one heading, the least tip that shows the most of it, and how much of the thing itself that is.
function tip(thing: Thing, sight: Sight, page: Page, {yaw, pitch}: Heading) {
  const all = whole(thing), limit = WALK.pitchLimit, from = within(pitch);
  let best = {pitch: from, body: 0, seen: -1};
  const look = (pitch: number) => {
    if (best.seen === all) return;
    const count = counter(sight, page, {yaw, pitch}), body = count(thing.body);
    if (worth(body, thing.light.length, thing) <= best.seen) return;   // whatever its light
    const seen = worth(body, count(thing.light), thing);
    if (seen > best.seen) best = {pitch, body, seen};
  };
  look(from);
  // Each way ends at the limit itself.
  for (let by = STEP; best.seen < all && by < limit + Math.abs(from) + STEP; by += STEP) {
    if (from - by > -limit - STEP) look(within(from - by));
    if (from + by < limit + STEP) look(within(from + by));
  }
  return best;
}

/** Where to look from `from` to see it, or null if no more of it could be seen than is already. */
export function aim(thing: Thing, sight: Sight, page: Page, from: Heading): Heading | null {
  const {body, light} = shown(thing, sight, page, from), now = worth(body, light, thing);
  if (now === whole(thing)) return null;
  const aside = toOneSide(thing, sight, from), far = Math.abs(aside), way = Math.sign(aside), at = (turn: number) => ({turn, ...tip(thing, sight, page, {yaw: from.yaw + way * turn, pitch: from.pitch})});
  // From as far round as it must be to be offered, towards facing it, but no further than shows as much of the thing itself as any of that
  // would. Its light alone is never worth a turn.
  const tried = [at(Math.max(0, far - LOOK.aside))];
  for (let last = tried[0]; last.body < thing.body.length && last.turn < far; tried.push(last)) last = at(Math.min(last.turn + SWEEP, far));
  const most = Math.max(...tried.map(t => t.body)), first = tried.findIndex(t => t.body === most);
  let best = tried[first];
  for (let i = 0, short = tried[first - 1]?.turn ?? best.turn; i < 4 && short < best.turn; i++) { const half = at((short + best.turn) / 2); if (half.body >= most) best = half; else short = half.turn; }
  if (!best.turn && best.seen <= now) return null;
  return {yaw: ((from.yaw + way * best.turn) % TAU + TAU) % TAU, pitch: best.pitch};
}
// How far round to the right its middle is.
function toOneSide({body}: Thing, {eye}: Sight, {yaw}: Heading) {
  const [x, z] = [0, 2].map(k => body.reduce((sum, p) => sum + p[k], 0) / body.length - eye[k]);
  return around(Math.atan2(x, -z) - yaw);
}

/** Looks down at a thing, a little further in each step. `thing` is undefined for as long as it is still to be drawn, and null if it
 * never will be; `still` is true when nothing may be seen to move, and it is then there at once. With `ahead`, a thing that isn't roughly
 * ahead is left out of sight. If any of it fails the view stays where it has got to. */
export function lookDown({thing, sight, page, still = () => false, clock = () => performance.now(), ahead = false}: {thing: () => Thing | null | undefined; sight: () => Sight; page: Page;
  still?: () => boolean; clock?: () => number; ahead?: boolean}): Turning {
  let way: {from: Heading; turn: number; tip: number; since: number} | null = null, over = false;
  const next = (now: Heading) => {
    if (!way) {
      const it = thing();
      if (it === undefined) return [0, 0] as const;
      const to = it && !(ahead && Math.abs(toOneSide(it, sight(), now)) > REST.view) && aim(it, sight(), page, now);
      if (!to) return null;
      way = {from: {yaw: now.yaw, pitch: now.pitch}, turn: around(to.yaw - now.yaw), tip: to.pitch - now.pitch, since: clock()};
    }
    const t = still() ? 1 : Math.min(1, (clock() - way.since) / 1000 / LOOK.seconds), k = t * t * (3 - 2 * t);
    over = t === 1;
    return [around(way.from.yaw + way.turn * k - now.yaw), way.from.pitch + way.tip * k - now.pitch] as const;
  };
  return now => {
    if (over) return null;
    try {
      const by = next(now);
      if (by?.every(Number.isFinite)) return by;
    } catch (error) { console.warn('The view stays where it is.', error); }
    over = true;
    return null;
  };
}
