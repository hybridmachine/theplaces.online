import {required} from './guards.ts';
import {BOTTLE_SCALE,SHIP_DIMS,SHIP_SCALE,SHIP_STATIONS,bottleRadiusAt} from './lakeside-ship.ts';
import {OPENINGS} from './ship-plan.ts';

export const well=required(OPENINGS.find(o=>o.kind==='well'), 'sounding well');
export const centre=(well.s0+well.s1)/2;
export const guide=Object.freeze([centre+.22,.08]);

// Same circular section and water floor as the sea mesh. Measure from
// the glass in the planks, not from the waterline or the ship's axis.
const unit=BOTTLE_SCALE*SHIP_SCALE;
const radius=unit*bottleRadiusAt(SHIP_STATIONS[0][0]+guide[0]/unit);
export const stopDepth=well.h-(SHIP_DIMS.axis-Math.sqrt(radius*radius-guide[1]**2));
export const maxDepth=stopDepth+9*1.8288;
