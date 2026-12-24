import {CROWN, FORK, oakEye, type OakRoom, type OakFlight} from '../../shared/oak-rooms.ts';
import {required} from '../../shared/guards.ts';

type Link = {next: OakRoom; vertical: true}
  | {next: OakRoom; a: number[]; b: number[]; horizontal: boolean; fixed: number; vertical?: false};

export const contains = ({bounds: [w,e,s,n]}: OakRoom, [x,y]: readonly number[]) => w <= x && x <= e && s <= y && y <= n;


// Connect the actual rectangular cuts, including short throats sharing a room ID.
// Sight is conservative: ignore furniture, widen every opening, and carry the
// overlap of its horizontal angles through successive doors, in either direction.
export function sightLines(rooms: readonly OakRoom[], flights: readonly OakFlight[], highIds: ReadonlySet<string>) {
  const links = new Map<OakRoom, Link[]>(rooms.map(r => [r, []]));
  for (const room of rooms) {
    const [w,e,s,n] = room.bounds;
    for (const [edge, fixed, horizontal, sign] of [['west',w,false,-1], ['east',e,false,1], ['south',s,true,-1], ['north',n,true,1]] as const) {
      for (const [u,width,kind] of room[edge] ?? []) {
        if (kind) continue;
        const at = (offset: number, depth: number) => horizontal ? [u + offset, fixed + depth] : [fixed + depth, u + offset];
        const next = rooms.find(r => Math.max(FORK, r.base) === Math.max(FORK, room.base) && contains(r, at(0, sign * .01)));
        if (next) links.get(room)?.push({next, a: at(-width/2 - .1, 0), b: at(width/2 + .1, 0), fixed, horizontal});
      }
    }
  }
  // An opening in the floor also connects the views on either side. Its
  // horizontal angle can cover a full turn from directly above or below.
  for (const f of flights) {
    const lower = required(rooms.find(r => r.id === f.from && !r.connector), 'flight landing');
    const upper = required(rooms.find(r => r.id === f.to && !r.connector), 'flight landing');
    links.get(lower)?.push({next: upper, vertical: true});
    links.get(upper)?.push({next: lower, vertical: true});
  }
  return ([x,y]: readonly number[], surface: string) => {
    const visible = new Set<string>(), path = new Set<OakRoom>();
    const angle = (p: readonly number[]) => Math.atan2(p[1] - y, p[0] - x);
    const wrap = (d: number) => Math.atan2(Math.sin(d), Math.cos(d));
    function through(room: OakRoom, aperture?: {mid: number; half: number}, crossed = false) {
      path.add(room);
      visible.add(room.id);
      for (const link of links.get(room) ?? []) {
        const {next} = link;
        if (path.has(next)) continue;
        if (link.vertical) {
          if (!crossed) through(next, aperture, true);
          continue;
        }
        const {a,b,fixed,horizontal} = link;
        if (Math.abs(fixed - (horizontal ? y : x)) < .1) { through(next, aperture, crossed); continue; }
        const start = angle(a), turn = wrap(angle(b) - start);
        const mid = start + turn / 2, half = Math.abs(turn) / 2;
        if (!aperture) { through(next, {mid, half}, crossed); continue; }
        const delta = wrap(mid - aperture.mid);
        const lo = Math.max(-aperture.half, delta - half), hi = Math.min(aperture.half, delta + half);
        if (hi >= lo) through(next, {mid: aperture.mid + (lo + hi) / 2, half: (hi - lo) / 2}, crossed);
      }
      path.delete(room);
    }
    const stair = flights.find(f => f.id === surface);
    for (const room of rooms) {
      if ((room.id === surface || room.id === stair?.from || room.id === stair?.to) && contains(room, [x,y])) through(room);
    }
    // The Crown overlooks the actual cottage. Keep H and its connected decks
    // intact at the opening while the yard supplies the distant horizon.
    if (surface === '28' || (surface === 'H' && oakEye({position: [x,y], surface})[2] >= CROWN - .14))
      return new Set(['28','27','26']);
    if (highIds.has(surface) || ['F','G','H'].includes(surface)) {
      // A look over the parapet can see all the way down to a lower door.
      for (const room of rooms) if (!room.connector && ['02','21','20'].includes(room.id)) through(room);
      for (const id of highIds) visible.add(id);
      visible.add('16');
    }
    // One half owns the stair and the other owns the slab. Keep both
    // pieces when a line of sight has already crossed another opening.
    for (const f of flights) if (visible.has(f.from) || visible.has(f.to)) {
      visible.add(f.from);
      visible.add(f.to);
    }
    if (visible.has('21')) {
      visible.add('landing');
      visible.add('crossing');
    }
    return visible;
  };
}
