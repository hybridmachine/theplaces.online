import {DESK_AREA} from '../../../shared/lakeside-puzzles.js';

// Sitting down at the study desk and leaning over it, and the same way back. Pure: given the time, it says where the eye is.
// A pose is {eye: [a, d, z], yaw, pitch, fov}: metres in the cabin, radians, and the upright angle of view in degrees.
export const PHASES = {sitting: 900, resting: 1000, leaning: 800, blending: 350};   // ms, in order
const SEATED = PHASES.sitting, LEANING = SEATED + PHASES.resting, BLENDING = LEANING + PHASES.leaning, TABLE = BLENDING + PHASES.blending;
const ABOVE = 1.5;   // metres from the desk top to the eye leaning over it. The ceiling is 2.7 m up
const clamp01 = v => Math.min(Math.max(v, 0), 1), smooth = t => t * t * (3 - 2 * t);

// In the chair, facing the window over the desk.
export const seatPose = () => ({eye: [DESK_AREA.centre[0], 1.22, 1.3], yaw: Math.PI, pitch: -.36, fov: 68});
// Looking straight down with the window side uppermost. The view widens on a narrow screen, since the eye can go no
// higher, so that the working area lies just where the flat table is drawn when all of it is in view.
export function leanPose(aspect) {
  const [across, deep] = DESK_AREA.size, tall = Math.max(deep, across / aspect);
  return {eye: [...DESK_AREA.centre, DESK_AREA.top + ABOVE], yaw: Math.PI, pitch: -Math.PI / 2, fov: 2 * Math.atan(tall / 2 / ABOVE) * 180 / Math.PI};
}
function between(from, to, t) {
  if (t <= 0) return from;
  const mix = (a, b) => a + (b - a) * t, turn = Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw));
  return {eye: from.eye.map((v, i) => mix(v, to.eye[i])), yaw: from.yaw + turn * t, pitch: mix(from.pitch, to.pitch), fov: mix(from.fov, to.fov)};
}

// One visit to the desk. `ready: false` keeps the visitor in the chair until open(), when the table is there to lean over.
// With reduced motion the eye stays where they stood and only the blend is left.
export class Seat {
  leaving = false;
  #at = 0; #then = 0; #first; #hurry = false;
  constructor({reducedMotion = false, ready = true} = {}) { this.ready = ready; this.still = reducedMotion; this.#first = reducedMotion ? BLENDING : 0; }
  start(from, now) { this.from = from; this.#at = this.#first; this.#then = now; }
  open(now) {
    if (this.ready) return;
    this.#advance(now); this.ready = true;
    if (this.#hurry) this.#at = TABLE;
  }
  // `wait` is how long the table still needs to itself.
  leave(now, wait = 0) {
    if (this.leaving) return;
    this.#advance(now); this.leaving = true; this.#then = now + wait;
    if (this.#at < LEANING) this.#at = Math.min(this.#at, SEATED);
  }
  // On to the table, or as near as it will let them. Getting up, on to their feet.
  skip(now) {
    this.#advance(now);
    if (this.leaving) this.#at = this.#first;
    else if (this.ready) this.#at = TABLE;
    else { this.#hurry = true; this.#at = this.#limit; }
  }
  get #limit() { return this.ready ? TABLE : Math.max(LEANING, this.#first); }
  #advance(now) {
    const passed = now - this.#then;
    if (passed <= 0) return;
    this.#then = now;
    if (!this.leaving) { this.#at = Math.min(this.#at + passed, this.#limit); return; }
    const before = this.#at;
    this.#at -= passed;
    if (before >= LEANING && this.#at < LEANING) this.#at -= PHASES.resting;   // no rest on the way back
    this.#at = Math.max(this.#at, this.#first);
  }
  // blend is how much of the flat table shows over the room.
  frame(now, aspect) {
    this.#advance(now);
    const at = this.#at, blend = clamp01((at - BLENDING) / PHASES.blending);
    if (this.leaving && at <= this.#first) return {phase: 'standing', pose: this.from, blend: 0};
    const phase = at >= TABLE ? 'table' : at >= BLENDING ? 'blending' : at > LEANING ? 'leaning' : at >= SEATED && !this.leaving ? 'resting' : at > SEATED ? 'leaning' : 'sitting';
    const seated = this.still ? this.from : between(this.from, seatPose(), smooth(clamp01(at / SEATED)));
    return {phase, blend, pose: this.still ? seated : between(seated, leanPose(aspect), smooth(clamp01((at - LEANING) / PHASES.leaning)))};
  }
}
