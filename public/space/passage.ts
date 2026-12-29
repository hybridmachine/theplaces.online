import type {InteriorPlan} from '../../shared/interior-plan.ts';
import type {Dressing} from '../../shared/lakeside-dressing.ts';
import type {Pose, WalkInput} from '../../shared/walker.ts';
import type {Yard} from '../../shared/space.ts';
// The way through the cabin's front door: the door's swing for this visitor, and the fade that carries them across.
// Pure: no DOM, no three.js. `seconds` is any monotonic clock; the first frame (and the first after a crossing is asked for)
// only starts the clock.
import {OAK_DOOR, OAK_OUT, oakLanding, oakValid} from '../../shared/treehouse.ts';
import {entrance, validOakPose} from '../../shared/oak-rooms.ts';
import {THRESHOLD, doorWanted, entering, insidePose, leaving, outsidePose} from '../../shared/threshold.ts';

// Indoors the door stands open while the visitor is this close to the hall's entry spot.
const NEAR_ENTRY = 2.5, ENTER_OPEN = .9;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const copy = (p: Pose) => ({...p, position: [...p.position]});

// Both leaves have their own swing. Only one fade can own the visitor.
const yawIn = Math.atan2(-OAK_OUT[0], -OAK_OUT[1]);
const wrap = (a: number) => (a % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
function oakApproach(state: Pose) {
  const [x,y] = state.position;
  if (state.place === 'treehouse' && state.surface === '01')
    return {offset:x - entrance.x, depth:y + 10.5, heading:Math.PI, entering:false};
  if (state.place !== 'yard' || state.surface !== 'landing') return null;
  const dx = x - OAK_DOOR[0], dy = y - OAK_DOOR[1], [u,v] = OAK_OUT;
  return {offset:dy*u - dx*v, depth:dx*u + dy*v, heading:yawIn, entering:true};
}

// `lit` is when the fade in began: as the visitor is moved, or the frame after.
interface Crossing {to: Pose; start: number | null; moved: boolean; lit: number | null; afterFirstDraw: boolean}

export function createPassage({space, dressing, interior, motion}: {space: Yard; dressing: Dressing; interior: InteriorPlan; motion: () => boolean}) {
  let door = 0, oakDoor = 0, last: number | null = null;
  let crossing: Crossing | null = null;
  const wanted = (state: Pose) => state.place === 'cabin'
    ? state.floor === 0 && Math.hypot(state.position[0] - interior.entry.position[0], state.position[1] - interior.entry.position[1]) <= NEAR_ENTRY
    : state.place !== 'treehouse' && state.place !== 'ship' && doorWanted(space, dressing, state);
  const passage = {
    get busy() { return crossing !== null; },
    // The first view of a place can take longer to draw than the fade in lasts. With afterFirstDraw the fade in waits for it.
    // Returns a hold on this one fade, and on no other that comes after it.
    send(pose: Pose, {afterFirstDraw = false} = {}) {
      const mine: Crossing = crossing = {to: copy(pose), start: null, moved: false, lit: null, afterFirstDraw};
      return {
        get over() { return crossing !== mine; },
        // Changes where it ends, the fade going on as it was. False once it has moved the visitor.
        divert(pose: Pose) {
          if (crossing !== mine || mine.moved) return false;
          mine.to = copy(pose);
          return true;
        }
      };
    },
    frame(state: Pose, input: WalkInput, seconds: number, {ready, oakReady = false}: {ready: boolean; oakReady?: boolean}) {
      const dt = last === null ? 0 : Math.max(0, seconds - last);
      last = seconds;
      door = clamp01(door + (wanted(state) ? 1 : -1) * dt / THRESHOLD.swingSeconds);
      const oak = oakReady && oakApproach(state);
      const near = oak && oak.depth < 1.3 && Math.abs(oak.offset) < .65;
      oakDoor = clamp01(oakDoor + (near ? 1 : -1) * dt / THRESHOLD.swingSeconds);
      if (!crossing && near && oakDoor >= ENTER_OPEN && (input.forward ?? 0) > 0 && oak.depth <= .43
          && Math.cos(state.yaw - oak.heading) >= Math.cos(THRESHOLD.facing)) {
        const to = oak.entering
          ? {place:'treehouse', surface:'01', position:[entrance.x + oak.offset, -10.03], yaw:wrap(state.yaw - yawIn), pitch:state.pitch}
          : {place:'yard', surface:'landing', position:oakLanding(.62, oak.offset), yaw:wrap(state.yaw + yawIn), pitch:state.pitch};
        if (oak.entering ? validOakPose(to) : oakValid(space,to)) passage.send(to);
      }
      if (!crossing) {
        if (state.place === 'cabin' ? leaving(interior, state, input) : state.place !== 'treehouse' && state.place !== 'ship' && ready && door >= ENTER_OPEN && entering(space, dressing, state, input))
          passage.send(state.place === 'cabin' ? outsidePose(space, dressing) : insidePose(interior));
        }
      if (!crossing) return {door, oakDoor, veil: 0, move: null};
      crossing.start ??= seconds;
      // Without motion the crossing is a cut: moved at once, no veil.
      // A crossing already moved (motion turned off while fading in) is not moved again.
      if (!motion()) { const move = crossing.moved ? null : crossing.to; crossing = null; return {door, oakDoor, veil: 0, move}; }
      const half = THRESHOLD.fadeSeconds / 2;
      if (!crossing.moved) {
        if (seconds - crossing.start < half) return {door, oakDoor, veil: (seconds - crossing.start) / half, move: null};
        crossing.moved = true;
        if (!crossing.afterFirstDraw) crossing.lit = seconds;
        return {door, oakDoor, veil: 1, move: crossing.to};
      }
      crossing.lit ??= seconds;
      const veil = 1 - (seconds - crossing.lit) / half;
      if (veil <= 0) { crossing = null; return {door, oakDoor, veil: 0, move: null}; }
      return {door, oakDoor, veil, move: null};
    }
  };
  return passage;
}
