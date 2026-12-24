import type {LightField, LightWeights} from '../../../shared/interior-light.ts';
import type {InteriorPlan, Room} from '../../../shared/interior-plan.ts';
import type {Place} from './model.ts';
import {roomAt} from '../../../shared/interior.ts';
import {V} from '../geometry.ts';

// The furniture's light is weighed once a cell of this lattice (metres) and a facing rounded to this, so its many small faces cost no more
// to light than a few walls. The lattice is finer than the shell's own vertices (STEP, 0.4 m), between which a wall's or a floor's light is
// only interpolated. At 0.12 m and 0.25 the furniture added about 88 ms to a first build in the browser, against the 60 ms it has. Rounding a
// normal to 0.5 can turn it about 35° (the worst vertex is .29 off the exact field, on rail caps and the runner); a turn of 0.25 with this
// lattice drew the sofa's cushions and arm rolls no differently in the captures and cost about 8 ms more, so 0.5 stands, and the sofa's soft
// parts are pinned within 0.1 of the exact field (test/interior-furniture.test.js).
const WEIGH_GRID = .3, WEIGH_TURN = .5;

// The field's weights at the middle of the cell of a WEIGH_GRID lattice holding the point (kept inside the point's room), for the
// normal rounded to WEIGH_TURN, each worked out once: for the many small faces of the furniture, whose light varies over metres while
// its vertices lie centimetres apart.
export function coarseWeigh(I: InteriorPlan, field: LightField, into: (room: Room | null) => Place) {
  const roomIdx = new Map(I.rooms.map((room,i) => [room,i]));
  const known = new Map<number, LightWeights>();
  let lastR: Room | null = null;
  return (floor: number, p: readonly number[], n: readonly number[]) => {
    const r = lastR && lastR.floor === floor && p[0] > lastR.a[0] && p[0] < lastR.a[1] && p[1] > lastR.d[0] && p[1] < lastR.d[1]
      ? lastR : (lastR = roomAt(I, floor, p));
    const c0 = Math.floor(p[0] / WEIGH_GRID), c1 = Math.floor(p[1] / WEIGH_GRID), c2 = Math.floor(p[2] / WEIGH_GRID);
    const q0 = Math.round(n[0] / WEIGH_TURN), q1 = Math.round(n[1] / WEIGH_TURN), q2 = Math.round(n[2] / WEIGH_TURN);
    // (one number: the floor, the room, the cell (each index under 256 inside the cabin) and the facing (each −2 to 2, in nine slots))
    const key = ((((((floor * 64 + (r ? roomIdx.get(r) ?? -1 : -1) + 1) * 256 + c0) * 256 + c1) * 256 + c2) * 9 + q0 + 4) * 9 + q1 + 4) * 9 + q2 + 4;
    let w = known.get(key);
    if (!w) { w = field.weigh(floor, into(r)([(c0 + .5) * WEIGH_GRID, (c1 + .5) * WEIGH_GRID, (c2 + .5) * WEIGH_GRID]), V.norm([q0, q1, q2])); known.set(key, w); }
    return w;
  };
}
