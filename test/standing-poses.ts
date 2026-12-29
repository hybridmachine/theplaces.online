// Poses that can really be stood in, for the tests that must cover every area of the map.
import type {Standing} from '../shared/explored.ts';
import {floorArea, onStair} from '../shared/interior.ts';
import {LAKESIDE_INTERIOR} from '../shared/lakeside-interior.ts';
import {heartNames} from '../shared/oak-heartwood.ts';
import {canopyRooms, crownRooms, oakFlights, oakRooms, stairPoint, upperRooms, validOakPose} from '../shared/oak-rooms.ts';
import {DECKS, FLIGHTS} from '../shared/ship-plan.ts';
import {validShipPose} from '../shared/ship-walk.ts';

export const cabin = (floor: number, a: number, d: number) => ({place: 'cabin', floor, position: [a, d]});
export const oak = (surface: string, x: number, y: number) => ({place: 'treehouse', surface, position: [x, y]});
export const ship = (surface: string, s: number, p: number) => ({place: 'ship', surface, position: [s, p]});

// Every half metre of the plan: inside each rectangle of the oak, each deck and flight, and both floors of the cabin.
function* grid([x0, x1, y0, y1]: readonly number[]) {
  for (let i = Math.ceil(x0 * 2); i <= x1 * 2; i++) for (let j = Math.ceil(y0 * 2); j <= y1 * 2; j++) yield [i / 2, j / 2];
}
/** Whether a pose can really be stood in. */
export function stands({place, floor = 0, surface = '', position}: Standing) {
  const pose = {surface, position: [...position], yaw: 0, pitch: 0}, I = LAKESIDE_INTERIOR;
  if (place === 'cabin') return !!floorArea(I, floor, position) || onStair(I, position);
  return place === 'treehouse' ? validOakPose({...pose, place}) : place === 'ship' ? validShipPose(pose) : true;
}
export function* standable(): Generator<Standing> {
  yield {place: 'yard', position: [0, 0]};
  const I = LAKESIDE_INTERIOR;
  for (const floor of [0, 1]) for (const p of grid([0, I.size[0], 0, I.size[1]])) {
    const at = cabin(floor, p[0], p[1]);
    if (stands(at)) yield at;
  }
  const valid = (surface: string, position: number[]) => stands({place: 'treehouse', surface, position});
  for (const room of [...oakRooms, ...upperRooms, ...canopyRooms, ...crownRooms]) {
    for (const p of grid(room.bounds)) if (valid(room.id, p)) yield oak(room.id, p[0], p[1]);
  }
  for (const f of oakFlights) for (let i = 0; i <= 20; i++) {
    const position = stairPoint(f, i / 20);
    if (valid(f.id, position)) yield {place: 'treehouse', surface: f.id, position};
  }
  for (const surface of Object.keys(heartNames)) {
    for (const p of grid([-5, 5, -5, 5])) if (valid(surface, p)) yield oak(surface, p[0], p[1]);
  }
  for (const surface of [...Object.keys(DECKS), ...FLIGHTS.map(f => f.id)]) {
    for (const p of grid([-1, 45, -6, 6])) {
      if (stands(ship(surface, p[0], p[1]))) yield ship(surface, p[0], p[1]);
    }
  }
}
