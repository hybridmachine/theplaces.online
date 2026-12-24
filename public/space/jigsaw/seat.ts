import {DESK_AREA, FRAME_CENTRE} from '../../../shared/lakeside-puzzles.ts';
import {clamp01} from './table-light.ts';

// Sitting down at the study desk and leaning over it, and the same way back. Pure: given the time, it says where the eye is.
// A pose is {eye: [a, d, z], yaw, pitch, fov}: metres in the cabin, radians, and the upright angle of view in degrees.
export const PHASES = {sitting: 900, resting: 1000, leaning: 800, blending: 350};   // ms, in order
export const LOOKING = {turning: 1000, staying: 1600, fading: 320};   // ms, once back in the chair with a picture to hang. With reduced motion there is no turn, only a fade afterwards
const SEATED = PHASES.sitting, LEANING = SEATED + PHASES.resting, BLENDING = LEANING + PHASES.leaning, TABLE = BLENDING + PHASES.blending;
const ABOVE = 1.5;   // metres from the desk top to the eye leaning over it. The ceiling is 2.7 m up
const smooth = (t: number) => t * t * (3 - 2 * t);

/** In the chair, facing the window over the desk. */
export const seatPose = () => ({eye: [DESK_AREA.centre[0], 1.22, 1.3], yaw: Math.PI, pitch: -.36, fov: 68});
// Looking straight down with the window side uppermost. The view widens on a narrow screen, since the eye can go no
// higher, so that the working area lies just where the flat table is drawn when all of it is in view.
export function leanPose(aspect: number) {
  const [across, deep] = DESK_AREA.size, tall = Math.max(deep, across / aspect);
  return {eye: [...DESK_AREA.centre, DESK_AREA.top + ABOVE], yaw: Math.PI, pitch: -Math.PI / 2, fov: 2 * Math.atan(tall / 2 / ABOVE) * 180 / Math.PI};
}
// Turned from the chair to a frame hung over `wall`, its [from, to] along a on the window's own wall. The chair alone would show the
// far ones edge on, so the eye also comes up and along a little, on its way back to standing.
export function framePose([a0, a1]: readonly number[], aspect: number) {
  const [a, d, z] = seatPose().eye, middle = (a0 + a1) / 2, eye = [a + (middle - a) * .45, d + .65, z + .15];
  const [across, deep, up] = [middle - eye[0], -eye[1], FRAME_CENTRE - eye[2]], away = Math.hypot(across, deep);
  const tall = Math.max(.72, (a1 - a0) * 1.3 / aspect * (-deep / away));
  return {eye, yaw: Math.atan2(across, deep), pitch: Math.atan2(up, away), fov: Math.min(2 * Math.atan(tall / away) * 180 / Math.PI, 75)};
}
function between(from: SeatPose, to: SeatPose, t: number) {
  if (t <= 0) return from;
  const mix = (a: number, b: number) => a + (b - a) * t, turn = Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw));
  return {eye: from.eye.map((v, i) => mix(v, to.eye[i])), yaw: from.yaw + turn * t, pitch: mix(from.pitch, to.pitch), fov: mix(from.fov, to.fov)};
}

// One visit to the desk. `ready: false` keeps the visitor in the chair until open(), when the table is there to lean over.
// With reduced motion nothing moves. The table fades to the room as they stood in it. With a picture to hang it fades to a still view
// of that instead, and then the view fades to where they stood: `left` is the pose that is fading, and `ghost` how much of it still shows.
export type SeatPose = ReturnType<typeof seatPose>;

export class Seat {
  ready: boolean;
  still: boolean;
  declare from: SeatPose;

  leaving = false;
  #at = 0; #then = 0; #hurry = false; #wall: readonly number[] | null = null; #looked = 0;
  #wanted;   // whether reduced motion is asked for now. `still` follows as soon as it can
  constructor({reducedMotion = false, ready = true} = {}) { this.ready = ready; this.still = this.#wanted = reducedMotion; }
  get #first() { return this.still ? BLENDING : 0; }
  get #look() { return LOOKING.staying + (this.still ? LOOKING.fading : LOOKING.turning); }
  start(from: SeatPose, now: number) { this.from = from; this.#at = this.#first; this.#then = now; }
  open(now: number) {
    if (this.ready) return;
    this.#advance(now); this.ready = true;
    if (this.#hurry) this.#at = TABLE;
  }
  // `wait` is how long the table still needs to itself. With `wall` they look at the frame there before getting up.
  leave(now: number, wait: number = 0, wall: readonly number[] | null = null) {
    if (this.leaving) return;
    this.#advance(now); this.still = this.#wanted; this.leaving = true; this.#then = now + wait; this.#wall = wall;
    if (this.#at < LEANING) this.#at = Math.min(this.#at, SEATED);
  }
  // The visitor has asked for reduced motion, or no longer does. Asked for, the camera is at once where it was going to end, and only what
  // fades goes on. No longer asked for, a fade under way is let finish: the camera is not where a move would have it.
  settle(still: boolean, now: number) {
    this.#wanted = still;
    if (still === this.still) return;
    this.#advance(now);
    if (still) {
      const seen = this.#looked < this.#look;   // the frame, or as much of it as they had
      this.still = true; this.#at = Math.max(this.#at, BLENDING);
      this.#looked = seen ? Math.max(0, this.#looked - LOOKING.turning) : this.#look;
    } else if (!this.leaving && (this.#at <= BLENDING || this.#at >= TABLE)) {
      this.still = false;
      if (this.#at <= BLENDING) this.#at = 0;
    }
  }
  // On to the table, or as near as it will let them. Getting up, on to their feet.
  skip(now: number) {
    this.#advance(now);
    if (this.leaving) { this.#at = this.#first; this.#looked = this.#look; }
    else if (this.ready) this.#at = TABLE;
    else { this.#hurry = true; this.#at = this.#limit; }
  }
  get #limit() { return this.ready ? TABLE : Math.max(LEANING, this.#first); }
  #advance(now: number) {
    const passed = now - this.#then;
    if (passed <= 0) return;
    this.#then = now;
    if (!this.leaving) { this.#at = Math.min(this.#at + passed, this.#limit); return; }
    let at = this.#at - passed;
    if (this.still) {
      if (at < BLENDING && this.#wall) this.#looked = Math.min(this.#looked + BLENDING - at, this.#look);
    } else if (this.#at >= LEANING && at < LEANING) {   // back in the chair, where there is no rest this time, only the frame to look at
      const over = LEANING - at, look = Math.min(over, this.#wall ? this.#look - this.#looked : 0);
      this.#looked += look;
      at = over > look ? SEATED - (over - look) : LEANING;
    }
    this.#at = Math.max(at, this.#first);
  }
  // blend is how much of the flat table shows over the room.
  frame(now: number, aspect: number) {
    this.#advance(now);
    const at = this.#at, blend = clamp01((at - BLENDING) / PHASES.blending);
    const hanging = this.still && this.leaving && !!this.#wall;
    if (this.leaving && at <= this.#first && (!hanging || this.#looked >= this.#look)) return {phase: 'standing', pose: this.from, blend: 0};
    if (hanging && this.#wall) {
      const view = framePose(this.#wall, aspect), gone = (this.#looked - LOOKING.staying) / LOOKING.fading;
      return gone > 0 ? {phase: 'returning', pose: this.from, left: view, ghost: 1 - gone, blend} : {phase: at >= TABLE ? 'table' : blend ? 'blending' : 'looking', pose: view, blend};
    }
    if (this.#looked && this.#wall) {
      const turned = between(between(this.from, seatPose(), 1), framePose(this.#wall, aspect), smooth(clamp01(this.#looked / LOOKING.turning)));
      return at >= LEANING ? {phase: 'looking', pose: turned, blend} : {phase: 'sitting', pose: between(this.from, turned, smooth(clamp01(at / SEATED))), blend};
    }
    const phase = at >= TABLE ? 'table' : at >= BLENDING ? 'blending' : at > LEANING ? 'leaning' : at >= SEATED && !this.leaving ? 'resting' : at > SEATED ? 'leaning' : 'sitting';
    const seated = this.still ? this.from : between(this.from, seatPose(), smooth(clamp01(at / SEATED)));
    return {phase, blend, pose: this.still ? seated : between(seated, leanPose(aspect), smooth(clamp01((at - LEANING) / PHASES.leaning)))};
  }
}
