import type {Yard} from './space.ts';
import type {InteriorPlan} from './interior-plan.ts';

/** Eye orientation in radians and horizontal coordinates in metres. */
export interface Pose {
  position: number[];
  yaw: number;
  pitch: number;
  place?: string;
  surface?: string;
  floor?: number;
}
export interface WalkInput {
  look?: readonly number[];
  turn?: number;
  tilt?: number;
  forward?: number;
  strafe?: number;
  fast?: boolean;
}
export interface Ground {
  walkable(p: number[], from: number[]): boolean;
  edgeDistance(p: number[]): number;
  softMargin: number;
  moved?(from: number[], to: number[]): void;
}

import {oakHeight, oakNext} from './treehouse.ts';
import {edgeDistance, terrainHeight, walkable} from './space.ts';
import {canStep, floorAfter, indoorHeight} from './interior.ts';

export const WALK = Object.freeze({speed: 1.4, fast: 2.4, turn: 1.2, tilt: .8, pitchLimit: 1.2, maxStep: .1, glideSeconds: 2.5});

const TAU = Math.PI * 2, SUB = .1, PROBE = .01;
const SLIDES = [15, 30, 45, 60, 75, 85].flatMap(d => [d, -d]).map(d => d * Math.PI / 180);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const wrap = (a: number) => { const w = a % TAU; return w < 0 ? w + TAU : w; };

// One sub-step of `len` metres along unit direction (dx, dy); returns the new position (or the old one if boxed in).
// `ground` is {walkable(p, from), edgeDistance(p), softMargin, moved?(from, to)}; `moved` hears each accepted sub-step.
function advance(ground: Ground, [x, y]: readonly number[], dx: number, dy: number, len: number) {
  const edge = ground.edgeDistance([x, y]);
  const toward = ground.edgeDistance([x + dx * PROBE, y + dy * PROBE]) < edge;
  const scale = toward ? clamp(edge / ground.softMargin, 0, 1) : 1, step = len * scale;
  if (!(step > 0)) return [x, y];
  for (const a of [0, ...SLIDES]) {
    const c = Math.cos(a), s = Math.sin(a), l = step * c;
    const p = [x + (dx * c - dy * s) * l, y + (dx * s + dy * c) * l];
    if (ground.walkable(p, [x, y])) { if (ground.moved) ground.moved([x, y], p); return p; }
  }
  return [x, y];
}

export function stepOn(ground: Ground, state: Pose, input: WalkInput, dt: number) {
  const t = clamp(Number.isFinite(dt) ? dt : 0, 0, WALK.maxStep);
  const [lookYaw = 0, lookPitch = 0] = input.look || [];
  const yaw = wrap(state.yaw + (input.turn || 0) * WALK.turn * t + lookYaw);
  const pitch = clamp(state.pitch + (input.tilt || 0) * WALK.tilt * t + lookPitch, -WALK.pitchLimit, WALK.pitchLimit);
  let f = input.forward || 0, r = input.strafe || 0;
  const mag = Math.hypot(f, r);
  if (mag > 1) { f /= mag; r /= mag; }
  // Yaw is azimuth clockwise from north (x east, y north): heading [sin yaw, cos yaw], right-hand side [cos yaw, -sin yaw].
  let dx = f * Math.sin(yaw) + r * Math.cos(yaw), dy = f * Math.cos(yaw) - r * Math.sin(yaw);
  const speed = input.fast ? WALK.fast : WALK.speed, dir = Math.hypot(dx, dy);
  let position = [state.position[0], state.position[1]];
  const total = dir * speed * t;
  if (total > 0) {
    dx /= dir; dy /= dir;
    const n = Math.ceil(total / SUB - 1e-9), len = total / n;
    for (let i = 0; i < n; i++) position = advance(ground, position, dx, dy, len);
  }
  return {position, yaw, pitch};
}

export const stepWalker = (space: Yard, state: Pose, input: WalkInput, dt: number) => stepOn({
  walkable: p => walkable(space, p), edgeDistance: p => edgeDistance(space, p), softMargin: space.softMargin
}, state, input, dt);

// Indoors the position is [a, d], used as the yard's [x, y]; the floor is tracked sub-step by sub-step.
export function stepIndoors(interior: InteriorPlan, state: Pose, input: WalkInput, dt: number) {
  let floor = state.floor ?? 0;
  const next = stepOn({
    walkable: (p, from) => canStep(interior, {floor, position: from}, p),
    edgeDistance: () => Infinity,
    softMargin: 1,
    moved: (from, to) => { floor = floorAfter(interior, {floor, position: from}, to) ?? floor; }
  }, state, input, dt);
  return {place: 'cabin', floor, ...next};
}

export const indoorEye = (interior: InteriorPlan, state: Pick<Pose, 'position' | 'place' | 'floor' | 'surface'>, eyeHeight: number) =>
  [state.position[0], state.position[1], indoorHeight(interior, state.floor ?? 0, state.position) + eyeHeight];

export const eyePosition = (space: Yard, state: Pick<Pose, 'position' | 'place' | 'floor' | 'surface'>) =>
  [state.position[0], state.position[1], terrainHeight(space, state.position[0], state.position[1]) + space.eyeHeight];

// Whether the straight line a glide follows from `from` to `to` (two [x, y]) keeps to walkable ground all the way. A glide can be
// stopped anywhere along it, and a visitor left inside the cabin, the oak, a bed or the water could not walk out again.
export function glideClear(space: Yard, from: readonly number[], to: readonly number[]) {
  const n = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / SUB));
  for (let i = 0; i <= n; i++) if (!walkable(space, [from[0] + (to[0] - from[0]) * i / n, from[1] + (to[1] - from[1]) * i / n])) return false;
  return true;
}

export function glide(from: Pose, to: Pose, t: number) {
  if (t <= 0) return {position: [...from.position], yaw: from.yaw, pitch: from.pitch};
  if (t >= 1) return {position: [...to.position], yaw: to.yaw, pitch: to.pitch};
  const k = t * t * (3 - 2 * t), mix = (a: number, b: number) => a + (b - a) * k;
  let dYaw = (to.yaw - from.yaw) % TAU;
  if (dYaw > Math.PI) dYaw -= TAU; else if (dYaw < -Math.PI) dYaw += TAU;
  return {position: [mix(from.position[0], to.position[0]), mix(from.position[1], to.position[1])], yaw: wrap(from.yaw + dYaw * k), pitch: mix(from.pitch, to.pitch)};
}

export function stepOak(space: Yard, state: Pose, input: WalkInput, dt: number) {
  let surface = state.surface;
  let next: string | undefined | false;
  const pose = stepOn({
    walkable: (to, from) => {
      next = oakNext(space, surface, from, to);
      return next !== false;
    },
    moved: () => { if (next !== false) surface = next; },
    edgeDistance: p => edgeDistance(space, p), softMargin: space.softMargin
  }, state, input, dt);
  return surface ? {place: 'yard', surface, ...pose} : {place: 'yard', ...pose};
}

export const oakEye = (space: Yard, state: Pose) => [...state.position, oakHeight(space, state) + space.eyeHeight];
