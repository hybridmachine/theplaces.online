export type Switch = {on: boolean; at: number};
export interface LampOptions {
  dark: number; pose?: {main: number; second: number} | null;
  lights: Record<CottageRoom, Switch>; now: number; settled?: boolean;
}
export interface DialInputs {
  interior: InteriorPlan; calendar?: {hour?: number; light?: number; elevation?: number} | null;
  weather?: {cloud?: number} | null; sky?: {zenith?: readonly number[]; horizon?: readonly number[]} | null;
  cottage?: CottageState | null; pose?: LampOptions['pose']; now?: number;
  seconds?: number; motion: boolean; study?: string;
}
export type LightField = ReturnType<typeof createLightField>;
export type LightWeights = ReturnType<LightField['weigh']>;
export type LightDials = ReturnType<typeof interiorDials>;
import type {CottageState, CottageRoom} from './cottage.ts';
import type {CabinPane} from './window-views.ts';
import {required} from './guards.ts';
import type {InteriorPlan} from './interior-plan.ts';
// The light each point of the cabin's interior takes, worked out once from the blueprint: how much daylight, lamp light and firelight
// reaches a surface point. Painted into the surfaces' colours, so no light source exists in the scene. Pure: no three.js.
import {roomAt} from './interior.ts';
import {crossing, hidingRuns} from './window-views.ts';
import {cottageFixture, validCottageState} from './cottage.ts';
import {pathLightLevel} from './path-lights.ts';
import {overcast} from './sky.ts';

import {freezeCopy as deep} from './freeze.ts';
// Tuned by eye against browser captures. Reaches are metres at which a source's share has fallen to a tenth. By day `face` is the share
// of a pane's light a surface takes whichever way it faces (the rest as it faces the pane: the room's walls hand the light about);
// an opening hands a point that sees no pane the daylight on the neighbour's floor just inside it, times `borrow`, falling off over
// `through` metres from the opening and, as through a pane, weighed by how squarely the point faces it (`aside` whichever way), the
// light taken as coming down through the opening from `behind` metres past its head, and never more than `keep` of that floor's light;
// `cap` the most daylight any point takes, so that the light by the glass,
// strong enough to fill the room, clips only on the brightest brushwork. A lamp
// reaches the far walls of its own room (a wall 4 m off takes more than the floor), and `spill` of that through an opening into a
// joined room, never through a wall; the fire's `face` is the share of its light a
// surface takes whichever way it faces, so the wall beside the chimney breast, which sees the fire only edgewise, is warmed too; `door` the front door's strength against a window's; `floor` the least.
export const LIGHT = deep({day: {reach: 10, face: .4, borrow: 1.25, keep: .92, through: 14, aside: .2, door: .5, floor: .1, cap: .55, behind: 2}, lamp: {reach: 8, floor: .15, spill: .85}, fire: {reach: 6, face: .5}});

const UP = [0, 0, 1], OFF = .02, SHORT = .05;   // metres a sight line starts off the surface and stops short of its target
const falloff = (dist: number, reach: number) => 1 / (1 + (dist / reach * 3) ** 2);
const toward = (p: readonly number[], q: readonly number[]) => { const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], d = Math.hypot(dx, dy, dz); return {d, u: d > 1e-9 ? [dx / d, dy / d, dz / d] : [0, 0, 0]}; };
const along = (n: readonly number[], u: readonly number[]) => Math.max(0, n[0] * u[0] + n[1] * u[1] + n[2] * u[2]);

export function createLightField(interior: InteriorPlan, openings: readonly CabinPane[]) {
  const I = interior, ids = new Map<string, number>(I.rooms.map((r, i) => [r.id, i]));
  // What does not depend on the point, kept per floor: the runs that block light (the flight's open side does not), the panes with
  // their three targets (centre and quarter points across), the fittings by room, the fire's mouth, and each room's openings.
  const runs = [0, 1].map(f => hidingRuns(I, f).filter(r => !('flight' in r && r.flight)));
  // (Each target stands just inside the room, past the wall's thickness, so that no sight line slips to it through the outer wall
  // beside the end of an interior wall that meets it.)
  const inside = (o: CabinPane) => o.centre.map((c, i) => c - (I.wall + SHORT) * o.outward[i]);
  const panes = [0, 1].map(f => openings.filter(o => o.floor === f).map(o => ({o, targets: [-.5, 0, .5].map(s => inside(o).map((c, i) => c + s * o.half[0] * o.across[i]))})));
  const lamps = new Map(I.fittings.map(f => [f.room, f.at]));
  const {fireplace: fp} = I, mouth = [fp.breast.depth, fp.d, fp.mouth.height / 2];
  // Every opening of every room, as seen from that room: the neighbour beyond, its middle, a point just inside the neighbour and the
  // way across into it. (The front door lends its light to the hall alone, so a neighbour borrows only the hall's window light.)
  const gaps = I.rooms.map(r => I.openings.filter(op => op.floor === r.floor && op.rooms.includes(r.id)).map(op => {
    const m = (op.span[0] + op.span[1]) / 2, other = required(op.rooms.find(x => x !== r.id), 'adjoining room'), oth = I.rooms[required(ids.get(other), other)];
    const into = op.line === 'a' ? [op.at + (oth.a[0] >= op.at ? OFF : -OFF), m] : [m, op.at + (oth.d[0] >= op.at ? OFF : -OFF)];
    const across = op.line === 'a' ? [Math.sign(into[0] - op.at), 0, 0] : [0, Math.sign(into[1] - op.at), 0];
    return {floor: r.floor, room: r.id, other, mid: op.line === 'a' ? [op.at, m] : [m, op.at], into, across, up: 0, face: 0};
  }));

  // The rooms joined to each room by an opening (on its floor) that have a fitting, by index.
  const joined = I.rooms.map(r => [...new Set<string>(I.openings.filter(op => op.floor === r.floor && op.rooms.includes(r.id)).map(op => required(op.rooms.find(x => x !== r.id), 'adjoining room')))]
    .filter(x => lamps.has(x)).map(x => required(ids.get(x), x)));
  // A lamp's light at a point: by how squarely the surface faces it and its distance.
  const lampWeight = (point: readonly number[], normal: readonly number[], q: readonly number[]) => { const v = toward(point, q); return (along(normal, v.u) * .6 + .4) * falloff(v.d, LIGHT.lamp.reach); };
  // Whether the plan line from `p` to `q` on that floor crosses no solid interior wall run, stopping SHORT before q.
  const end = [0, 0];
  const clear = (floor: number, p: readonly number[], q: readonly number[]) => {
    const dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy), k = len > SHORT ? 1 - SHORT / len : 0;
    end[0] = p[0] + dx * k; end[1] = p[1] + dy * k;
    const rs = runs[floor];
    for (let i = 0; i < rs.length; i++) if (crossing(p, end, rs[i]) !== null) return false;
    return true;
  };
  // Whether the line from `p` to `q` (both with their heights) passes under the head of every opening it goes through: where it
  // crosses either face of an opening's wall within the opening's span, it is no higher than the door head. (`clear` is plan only,
  // and would let light over the lintel onto the ceiling beyond.)
  // Thousands of picture and furniture vertices see the same two faces of each lintel.
  // Cache the planes once. A segment below the head at both ends cannot hit a lintel.
  const heads = [0, 1].map(f => I.openings.filter(op => op.floor === f).flatMap(op => {
    const i = op.line === 'a' ? 0 : 1;
    return [op.at - I.wall / 2, op.at + I.wall / 2].map(x => ({i, j: 1 - i, x, lo: op.span[0], hi: op.span[1]}));
  }));
  const under = (floor: number, p: readonly number[], q: readonly number[]) => {
    const top = floor * I.floorRise + I.doorHead + 1e-6;
    if (p[2] <= top && q[2] <= top) return true;
    for (const {i, j, x, lo, hi} of heads[floor]) {
      if ((p[i] - x) * (q[i] - x) >= 0) continue;
      const t = (x - p[i]) / (q[i] - p[i]), c = p[j] + t * (q[j] - p[j]);
      if (c > lo && c < hi && p[2] + t * (q[2] - p[2]) > top) return false;
    }
    return true;
  };
  // Daylight from the panes alone (no borrowing, no floor).
  const direct = (floor: number, point: readonly number[], n: readonly number[], roomId: string | null) => {
    const from = [point[0] + n[0] * OFF, point[1] + n[1] * OFF];
    let sum = 0;
    for (const {o, targets} of panes[floor]) {
      if (o.kind === 'door' && roomId !== 'hall') continue;
      let best = null;
      for (const t of targets) if (clear(floor, from, t) && under(floor, point, t)) { const v = toward(point, t); if (!best || v.d < best.d) best = v; }
      if (!best) continue;
      sum += (along(n, best.u) * (1 - LIGHT.day.face) + LIGHT.day.face) * falloff(best.d, LIGHT.day.reach) * (o.kind === 'door' ? LIGHT.day.door : 1);
    }
    return Math.min(1, sum);
  };
  // What a point takes of an opening's share: by its distance from the opening's middle and, as through a pane, by how squarely it
  // faces the way the light comes, down through the opening from `behind` metres beyond its head (so the floor and the far wall take
  // it, and a jamb or head in the doorway, which looks across it, takes little; `aside` of it whichever way); never more than `keep`.
  const taken = (g: typeof gaps[number][number], point: readonly number[], normal: readonly number[]) => {
    const z = g.floor * I.floorRise, d = toward(point, [g.mid[0], g.mid[1], z + I.doorHead / 2]).d;
    const u = toward(point, [g.mid[0] + g.across[0] * LIGHT.day.behind, g.mid[1] + g.across[1] * LIGHT.day.behind, z + I.doorHead]).u;
    return Math.min(LIGHT.day.keep, LIGHT.day.borrow * (along(normal, u) * (1 - LIGHT.day.aside) + LIGHT.day.aside) * falloff(d, LIGHT.day.through));
  };
  // An opening's share is the daylight the neighbour takes just inside it, like for like: `up` on its floor, `face` 1.5 m up on a
  // surface looking on into the neighbour (as a wall beyond the opening, facing it, does), each from the panes or borrowed in its
  // turn through the neighbour's other openings, falling across the neighbour as it does for any point there. So no floor beyond an
  // opening is brighter than the floor the light crossed to reach it, and a room two or more rooms from any pane takes a little
  // less at each. The shares are settled together, once, until none grows (each pass hands on at most `keep` of the last, so this ends).
  const flat = gaps.flat(), foot = (g: typeof gaps[number][number]) => [g.into[0], g.into[1], g.floor * I.floorRise], chest = (g: typeof gaps[number][number]) => [g.into[0], g.into[1], g.floor * I.floorRise + 1.5];
  const share = (g: typeof gaps[number][number], normal: readonly number[]) => g.up + Math.max(0, g.face - g.up) * along(normal, g.across);
  for (const g of flat) { g.up = direct(g.floor, foot(g), UP, null); g.face = direct(g.floor, chest(g), g.across, null); }
  for (let grew = true, k = 0; grew && k < flat.length; k++) {
    grew = false;
    for (const g of flat) for (const h of gaps[required(ids.get(g.other), g.other)]) {
      if (h.other === g.room) continue;
      const up = share(h, UP) * taken(h, foot(g), UP), face = share(h, g.across) * taken(h, chest(g), g.across);
      if (up > g.up + 1e-12) { g.up = up; grew = true; }
      if (face > g.face + 1e-12) { g.face = face; grew = true; }
    }
  }

  function weigh(floor: number, point: readonly number[], normal: readonly number[]) {
    const at = roomAt(I, floor, [point[0] + normal[0] * SHORT, point[1] + normal[1] * SHORT]), index = at ? required(ids.get(at.id), at.id) : -1, id = at && at.id;
    // day: the panes in sight, or the share borrowed through the room's openings (each falling with distance from it) where the best
    // of those is more, as it is for a point that sees no pane or sees one only far off; and never less than the floor
    let dayW = direct(floor, point, normal, id);
    if (at) for (const g of gaps[index]) dayW = Math.max(dayW, share(g, normal) * taken(g, point, normal));
    // never less than the floor, which it nears softly, so that the little a far room takes still falls from its doorway to its far wall
    dayW = Math.hypot(LIGHT.day.floor, dayW);
    // lamp: the room's own fitting, never less than the floor; and the spill of the stronger of the neighbours' fittings in plain
    // sight through an opening (the line to it crosses no solid wall and passes under the opening's head) on a surface facing it, by the same rule times LIGHT.lamp.spill
    let lamp = 0, spill = 0, spillRoom = -1;
    const lampPosition = at && lamps.get(at.id);
    if (lampPosition) lamp = Math.max(LIGHT.lamp.floor, lampWeight(point, normal, lampPosition));
    if (at) {
      const from = [point[0] + normal[0] * OFF, point[1] + normal[1] * OFF];
      for (const k of joined[index]) {
        const q = lamps.get(I.rooms[k].id);
        if (!q || !clear(floor, from, q) || !under(floor, point, q)) continue;
        // (only on what faces the lamp, fading in as it turns toward it: a face looking away, as the far side of a wall beside the
        // opening does, takes none even where it sees the lamp past the jamb's corner)
        const facing = along(normal, toward(point, q).u), w = LIGHT.lamp.spill * Math.min(1, facing * 5) * lampWeight(point, normal, q);
        if (w > spill) { spill = w; spillRoom = k; }
      }
    }
    // fire: ground floor only, and only where the mouth is in sight
    let fire = 0;
    if (floor === 0 && clear(0, [point[0] + normal[0] * OFF, point[1] + normal[1] * OFF], mouth) && under(0, point, mouth)) {
      const v = toward(point, mouth);
      fire = (along(normal, v.u) * (1 - LIGHT.fire.face) + LIGHT.fire.face) * falloff(v.d, LIGHT.fire.reach);
    }
    return {day: Math.min(LIGHT.day.cap, dayW), lamp: Math.min(1, lamp), fire: Math.min(1, fire), room: index, spill: Math.min(1, spill), spillRoom};
  }
  return {weigh, roomIndex: (id: string) => ids.get(id) ?? -1};
}

// The dials: what a frame's light is made of, from the shared world's state and clock alone. Colours are linear; times are world milliseconds.
// `floor` is the least brightness any standable spot takes: at midnight with every lamp out, the night fill's blue channel alone provides it.
// Daylight's colour is the sky's, mixed `dayMix` of the way toward the warm white `dayWhite`, so plaster keeps its cream by day.
export const DIALS = deep({fill: [.12, .155, .26], warm: [1, .71, .38], fireWarm: [1, .55, .22], day: 2.3, dayMix: .6, dayWhite: [1, .91, .76], lamp: 1.1, fire: .9, night: .35, hallLow: .35,
  fade: 2000, delay: [5000, 90000], threshold: [.3, .9], fireRise: 20000, fireFall: 25000, emberFall: 1800000, flicker: .06, floor: .07});

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ramp = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
const smooth = (x: number, a: number, b: number) => { const t = ramp(x, a, b); return t * t * (3 - 2 * t); };
// A number in [0, 1) fixed by the seed, a room and a lane (integer hash, no state).
const seeded = (seed: number, index: number, lane: number) => { let h = Math.imul(seed | 0, 374761393) + Math.imul(index + 1, 668265263) + Math.imul(lane + 1, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const within = ([lo, hi]: readonly number[], t: number) => lo + (hi - lo) * t;
const NIGHT_LAMP = ['hall', 'landing'];

// Each of the world's two lights as {on, at}: whether it is lit and when it last changed. A light that is off and was never changed since the
// world began (its change time is the cottage's introduction) was never lit, so its time is -Infinity. An unreadable state is both off long ago.
export function houseLights(cottage: CottageState | null | undefined) {
  const off = {on: false, at: -Infinity};
  if (!cottage || !validCottageState(cottage)) return {main: off, second: off};
  const read = (k: CottageRoom) => { const on = cottage.rooms[k], at = cottage.lastLightAt[k]; return {on, at: !on && at === cottage.introducedAt ? -Infinity : at}; };
  return {main: read('main'), second: read('second')};
}

/** One level 0–1 per room, in `interior.rooms` order. `dark` is the path lights' level, `pose` the world's lights sampled, `lights` from houseLights. */
export function roomLamps(interior: InteriorPlan, {dark, pose, lights, now, settled = false}: LampOptions) {
  const seed = interior.lightSeed, low = DIALS.hallLow;
  // A room follows each light on its own, after its delay: up over the fade once the light is on, down once it is off. It takes the greater.
  // No follow is cut short, since the cottage never changes one light again inside the delay and fade (see the test on LIGHT_REST_MS).
  const follow = (l: Switch, delay: number) => { const k = settled ? 1 : smooth(now - l.at - delay, 0, DIALS.fade); return l.on ? k : 1 - k; };
  return interior.rooms.map((room, i) => {
    if (room.id === 'living') return pose ? pose.main : 0;
    if (room.id === 'study') return pose ? pose.second : 0;
    const delay = NIGHT_LAMP.includes(room.id) ? 0 : within(DIALS.delay, seeded(seed, i, 0));
    const wake = Math.max(follow(lights.main, delay), follow(lights.second, delay));
    if (NIGHT_LAMP.includes(room.id)) return clamp(dark) * (low + (1 - low) * wake);
    const at = within(DIALS.threshold, seeded(seed, i, 1));
    return smooth(dark, at, at + .1) * wake;
  });
}

// The fire rises linearly while it burns; once out it falls over DIALS.fireFall from the level it had reached, and its embers, which glow
// while it burns, die away over DIALS.emberFall. Both count from `hearth.since`, the moment it went out: the world clears `lastBurn` a
// minute after a burn ends, long before the embers are cold. A hearth out since the cottage's `introducedAt` never burned. Unreadable is cold.
export function fireLevel(hearth: Partial<CottageState['hearth']> | null | undefined, now: number, {settled = false, introducedAt = undefined}: {settled?: boolean; introducedAt?: number} = {}) {
  if (!hearth || typeof hearth.on !== 'boolean' || !Number.isFinite(now) || typeof hearth.since !== 'number' || !Number.isFinite(hearth.since)) return {fire: 0, embers: 0};
  if (hearth.on) return {fire: settled ? 1 : ramp(now - hearth.since, 0, DIALS.fireRise), embers: 1};
  if (hearth.since === introducedAt) return {fire: 0, embers: 0};
  // (the fall is over well inside the minute lastBurn is kept, so a burn the world has forgotten is long past its fall)
  const b = hearth.lastBurn, reached = b && Number.isFinite(b.start) ? ramp(hearth.since - b.start, 0, DIALS.fireRise) : 0;
  return {fire: reached * (1 - ramp(now - hearth.since, 0, DIALS.fireFall)), embers: 1 - ramp(now - hearth.since, 0, DIALS.emberFall)};
}

// Near 1: three slow sines of the world's seconds, so every visitor sees the same flame. Steady under reduced motion.
export const flicker = (seconds: number, motion: boolean) => motion ? 1 + DIALS.flicker * (Math.sin(seconds * 7.3) + Math.sin(seconds * 11.9 + 1.7) + Math.sin(seconds * 3.1 + 4.2)) / 3 : 1;

const finite = (v: unknown, or = 0) => typeof v === 'number' && Number.isFinite(v) ? v : or;
const toLinear = (rgb: readonly number[]) => rgb.map(v => Math.max(0, finite(v)) ** 2.2);
const colour = (c: readonly number[] | undefined, i: number) => finite(c?.[i]);

// The frame's dials; `fire` is the fire's light (its level with the flicker) and `flame` its level alone. A `study` fixes the lights to its fixture, every fade finished, and the fire lit in the night and dusk studies; the
// calendar and weather given are then the study's own. Anything missing or unreadable falls back to no daylight, no cloud, a dark sky and
// no fire, so a frame never throws and never carries a number that is not finite.
export function interiorDials({interior, calendar, weather, sky, cottage, pose, now = NaN, seconds, motion, study = undefined}: DialInputs) {
  const light = clamp(finite(calendar?.light)), dark = pathLightLevel(calendar), time = finite(now, 0);
  const mean = toLinear([0, 1, 2].map(i => (colour(sky?.zenith, i) + colour(sky?.horizon, i)) / 2)), top = Math.max(...mean) || 1;
  const mixed = mean.map((v, i) => v / top * (1 - DIALS.dayMix) + DIALS.dayWhite[i] * DIALS.dayMix), peak = Math.max(...mixed);
  const strength = DIALS.day * light * (1 - .35 * overcast({cloud: finite(weather?.cloud)}));
  const fill = DIALS.fill.map(v => v * DIALS.night * Math.max(1 - .7 * light, .3));
  let lit = pose, lights = houseLights(cottage), settled = false, flame = fireLevel(cottage?.hearth, now, {introducedAt: cottage?.introducedAt});
  if (study) {
    lit = cottageFixture(study); settled = true; lights = {main: {on: lit.main > 0, at: -Infinity}, second: {on: lit.second > 0, at: -Infinity}};
    flame = study === 'night' || study === 'dusk' ? {fire: 1, embers: 1} : {fire: 0, embers: 0};
  }
  const levels = roomLamps(interior, {dark, pose: lit, lights, now: time, settled});
  const hall = levels[interior.rooms.findIndex(r => r.id === 'hall')];
  return {day: mixed.map(v => v / peak * strength), fill, lamps: levels.map(v => v * DIALS.lamp),
    fire: flame.fire * DIALS.fire * flicker(finite(seconds), motion), flame: flame.fire, embers: flame.embers, doorway: hall};
}

// One channel `c` of the light a surface with weights `w` shows under `dials`: daylight, the night fill, its room's lamp and the spill of
// its neighbour's, and the fire. The one sum in JS (lightAt, and the lamps' glasses); light.js's shader line is pinned to it by a test.
export function lightSum(dials: Pick<LightDials, 'day' | 'fill' | 'fire'> & {lamps: ArrayLike<number>}, w: LightWeights, c: number) {
  const lamp = (w.room >= 0 ? dials.lamps[w.room] * w.lamp : 0) + (w.spillRoom >= 0 ? dials.lamps[w.spillRoom] * w.spill : 0);
  return dials.day[c] * w.day + dials.fill[c] + DIALS.warm[c] * lamp + DIALS.fireWarm[c] * dials.fire * w.fire;
}

// The light a point shows: the sum the shader computes from the same dials and weights.
export function lightAt(field: LightField, dials: Parameters<typeof lightSum>[0], floor: number, point: readonly number[], normal: readonly number[]) {
  const w = field.weigh(floor, point, normal);
  return [0, 1, 2].map(c => lightSum(dials, w, c));
}
