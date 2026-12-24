import type {Pose} from '../../shared/walker.ts';
import type {Yard} from '../../shared/space.ts';
import type {Destination} from './tap-walk.ts';
import {oakApproach, oakGlideClear, oakLanding, OAK_OUT, oakPoint, oakStep, oakValid} from '../../shared/treehouse.ts';
import {LAKESIDE_TREEHOUSE} from '../../shared/lakeside-treehouse.ts';

const {rises, landing} = LAKESIDE_TREEHOUSE.exterior;

export function oakPick(hit: {object: {name: string}; faceIndex?: number | null}) {
  switch (hit.object.name) {
    case 'oak-door':
    case 'oak-jamb':
      return {point: oakLanding(.34), surface: 'landing', heading: Math.atan2(-OAK_OUT[0], -OAK_OUT[1])};
    case 'oak-stair':
      // Aim for the middle of a tread even if its riser was tapped.
      return {point: oakPoint(Math.floor((hit.faceIndex ?? 0) / 4) + .5), surface: 'stair'};
    case 'oak-landing':
      return {point: oakLanding(landing / 2), surface: 'landing'};
    default: return null;
  }
}

/**
 * Follow the centre line of the arc, never a chord through the rail. Approach from the grass
 * on the tangent, allowing the ordinary yard detour search on either side of a trip.
 */
export function oakRoute({space, state}: {space: Yard; state: Pose}, target: Destination, yardRoute: typeof import('./tap-walk.ts').yardRoute) {
  const {point, surface} = target;
  if (!oakValid(space, {position: point, surface})) return null;
  const ground = (a: readonly number[], b: readonly number[]) => yardRoute(space, a, b, oakGlideClear);
  if (!state.surface && !surface) return ground(state.position, point);
  if (state.surface === 'landing' && surface === 'landing') return [point];
  const approach = oakApproach(.35);
  const start = state.surface ? [] : ground(state.position, approach);
  const end = surface ? [] : ground(approach, point);
  if (!start || !end) return null;
  const at = (p: readonly number[], s: string | undefined) => s === 'stair' ? oakStep(p) : s === 'landing' ? rises : 0;
  const a = at(state.position, state.surface), b = at(point, surface);
  const count = Math.ceil(Math.abs(b - a));
  const points = [...start, oakPoint(a)];
  for (let i = 1; i <= count; i++) points.push(oakPoint(a + (b - a) * i / count));
  return surface ? [...points, point] : [...points, approach, ...end];
}
