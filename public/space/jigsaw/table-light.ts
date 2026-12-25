import {isRecord} from '../../../shared/guards.ts';

import type {TableLight} from './types.ts';
import {lightSum} from '../../../shared/interior-light.ts';

// The study's light on the flat table. The room multiplies its surfaces by their light before turning it into what a screen shows. The
// table is a flat picture, so it is multiplied afterwards, by a tint that comes to the same. Two tints: `desk` is how light the desk
// really looks in the room, for the moment one gives way to the other, and `tint` is that kept bright enough to work by.

// The least a tint may be, as a luminance: 1 leaves the picture as it was painted. At .72 two fifths of The Sealed Sea's dark plinth is as
// good as black, and nine of its pieces are hard to tell apart.
export const FLOOR = .8;
const HUE = {warm: .6, cool: .35};                   // how much of the light's own colour the table takes: lamplight leaves a blue piece blue, and moonlight a white one white
const FULL = 1.12, DARK = .235;                      // how light the desk looks at noon, and at night with every lamp out
const MOON = .15;                                    // of the window's wash, left at night
// What the desk's top takes of each light (shared/interior-light.js's weigh), over the working area. The hall's lamp reaches it by the door.
export const ON_DESK = Object.freeze({day: .55, lamp: .458, fire: .004, spill: .039, spillRoom: 1});
const WOOD = .35, MATCH = [.97, 1, 1.01];             // the tone at which the two multiplications are made to agree, and what is left between the two woods
export const NEUTRAL = Object.freeze({tint: Object.freeze([1, 1, 1]), wash: 1, desk: Object.freeze([1, 1, 1])});

export const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);
const mix = (a: readonly number[], b: readonly number[], k: number) => a.map((v, i) => v + (b[i] - v) * k);
const shown = (v: number) => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055;
export const luminance = ([r, g, b]: readonly number[]) => .2126 * r + .7152 * g + .0722 * b;

const vector = (value: unknown): value is number[] => Array.isArray(value) && value.every(n => typeof n === 'number');

// {tint, wash, desk} from the frame's dials. wash, 0–1, is how much of the daylight from the window side is there. Anything missing or
// unreadable gives the table as it was painted, never a dark one.
export function tableLight(dials: unknown, roomIndex: number) {
  if (!isRecord(dials)) return NEUTRAL;
  const {day: daylight, fill, lamps, fire} = dials;
  if (!vector(daylight) || !vector(fill) || !vector(lamps) || typeof fire !== 'number') return NEUTRAL;
  const values = {day:daylight, fill, lamps, fire};
  try {
    const light = [0, 1, 2].map(c => lightSum(values, {...ON_DESK, room: roomIndex}, c)), day = luminance(daylight);
    if (![...light, day].every(v => Number.isFinite(v) && v >= 0)) return NEUTRAL;
    const look = light.map(v => shown(v * WOOD) / shown(WOOD)), seen = luminance(look);
    if (!(seen > 0)) return NEUTRAL;
    const hue = look[0] > look[2] ? HUE.warm : HUE.cool, level = FLOOR + (1 - FLOOR) * clamp01((seen - DARK) / (FULL - DARK));
    return {tint: look.map(v => Math.min(1, level * (1 + (v / seen - 1) * hue))), wash: MOON + (1 - MOON) * clamp01(day * ON_DESK.day), desk: look.map((v, i) => v * MATCH[i])};
  } catch { return NEUTRAL; }
}

const SETTLES = 600, LONGEST = 100;                  // ms: a change is all but over in three or four of the first, and no frame counts as longer than the second
// What is on the table at the moment, which follows the room's light over about two seconds. Time the page spent hidden does not count,
// so coming back to it is no different.
export class SettlingLight {
  tint: readonly number[] = NEUTRAL.tint; wash = 1;
  #first = true;
  #then = 0; #from: {tint: readonly number[]; near: number; desk: readonly number[]} | null = null;
  reset() { this.#first = true; this.#from = null; }
  // near is 0 while the table is just as the desk lies in the room, and 1 once the visitor has it to themselves. `back` is true on the
  // way to 0, which it must reach together with near.
  follow({tint, wash, desk}: TableLight, now: number, near: number = 1, back = false) {
    const k = 1 - Math.exp(-Math.min(Math.max(now - this.#then, 0), LONGEST) / SETTLES), first = this.#first;
    this.#first = false;
    this.#then = now;
    if (!back) this.#from = null;
    if (near === 0) this.tint = desk;
    else if (first) this.tint = tint;
    else if (back) {
      // From here to the desk's. A lamp that fades meanwhile is simply followed; from here again only if that has jumped since the last
      // frame, as when the room can no longer be lit.
      const previous = this.#from;
      const from = !previous || desk.some((v, i) => Math.abs(v - previous.desk[i]) > .1)
        ? {tint: this.tint, near, desk} : previous;
      from.desk = desk;
      this.#from = from;
      const t = clamp01(near / from.near); this.tint = mix(desk, from.tint, t * t * (3 - 2 * t));
    } else this.tint = this.tint.some((v, i) => Math.abs(tint[i] - v) > .002) ? mix(this.tint, tint, k) : tint;
    this.wash = first || Math.abs(wash - this.wash) < .002 ? wash : this.wash + (wash - this.wash) * k;
  }
}
