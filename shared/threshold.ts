import type {Pose, WalkInput} from './walker.ts';
import type {InteriorPlan} from './interior-plan.ts';
import type {Dressing} from './lakeside-dressing.ts';
import type {Yard} from './space.ts';
// When the cabin's front door opens for a visitor in the yard, and when a visitor is carried through it.
// Pure rules: yard axes are x east, y north, yaw is azimuth clockwise from north; indoors `[a, d]` is used as the yard's `[x, y]`.
import {cabinFront, doorPosition} from './lakeside-dressing.ts';

export const THRESHOLD = Object.freeze({openWithin: 1.5, enterWithin: .7, facing: Math.PI / 3, leaveBefore: .45, outside: .9, swingSeconds: .8, fadeSeconds: .6});

/** Unit vector pointing out of the front wall (the front face's outward side, as in the dressing's facePoint). */
export function doorOutward(space: Yard) {
  const {yaw} = space.cabin, front = cabinFront(space);
  return [front * Math.cos(yaw), -front * Math.sin(yaw)];
}

// The angle between a heading and a direction, however the yaw has wrapped.
const angleBetween = (yaw: number, [x, y]: readonly number[]) => Math.acos(Math.max(-1, Math.min(1, Math.sin(yaw) * x + Math.cos(yaw) * y)));

const toDoor = (space: Yard, dressing: Dressing, {position: [x, y]}: {position: readonly number[]}) => {
  const [dx, dy] = doorPosition(space, dressing);
  return [dx - x, dy - y];
};

export function doorWanted(space: Yard, dressing: Dressing, state: Pose) {
  const v = toDoor(space, dressing, state), distance = Math.hypot(...v);
  return distance <= THRESHOLD.openWithin && (distance === 0 || angleBetween(state.yaw, [v[0] / distance, v[1] / distance]) <= THRESHOLD.facing);
}

// As strict as leaving: close, in front of the doorway (off its centre line by at most half its width) and heading in.
export function entering(space: Yard, dressing: Dressing, state: Pose, input: WalkInput) {
  const v = toDoor(space, dressing, state), [ox, oy] = doorOutward(space);
  return doorWanted(space, dressing, state) && Math.hypot(...v) <= THRESHOLD.enterWithin
    && Math.abs(v[1] * ox - v[0] * oy) <= dressing.cabin.door.width / 2
    && angleBetween(state.yaw, [-ox, -oy]) <= THRESHOLD.facing && (input.forward ?? 0) > 0;
}

export function leaving(interior: InteriorPlan, state: Pose, input: WalkInput) {
  const {a, width} = interior.door, [sa, sd] = state.position;
  return state.floor === 0 && Math.abs(sa - a) <= width / 2 && sd < THRESHOLD.leaveBefore
    && angleBetween(state.yaw, [0, -1]) <= THRESHOLD.facing && (input.forward ?? 0) > 0;
}

export const insidePose = (interior: InteriorPlan) => ({place: 'cabin', floor: 0, position: [...interior.entry.position], yaw: interior.entry.yaw, pitch: interior.entry.pitch});

export function outsidePose(space: Yard, dressing: Dressing) {
  const out = doorOutward(space), [x, y] = doorPosition(space, dressing);
  return {place: 'yard', position: [x + out[0] * THRESHOLD.outside, y + out[1] * THRESHOLD.outside], yaw: Math.atan2(out[0], out[1]), pitch: 0};
}
