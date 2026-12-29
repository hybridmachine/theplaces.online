// The objects that lie in the cabin. Each is one of the cabin's own attachments, so it takes the light its spot takes, is hidden with
// its room, and goes flat with it.
import type * as THREE from 'three';
import type {InteriorPlan} from '../../../shared/interior-plan.ts';
import {roomAt} from '../../../shared/interior.ts';
import {MEMENTOS} from '../../../shared/lakeside-mementos.ts';
import type {Spot} from '../../../shared/mementos.ts';
import {restHeight} from '../../../shared/resting.ts';
import type {buildInterior} from '../interior/index.ts';
import {pieces} from './piece.ts';
import {SPARKS} from './sparks.ts';
import type {MementoVisit, Shelf, Tended} from './visit.ts';

export type Inside = Pick<ReturnType<typeof buildInterior>, 'attach' | 'finishes' | 'furnished' | 'pending' | 'skipped'>;
/** The part of SpaceView it uses: `inside` is null until the cabin is built, and if it couldn't be. */
export interface CabinHost {readonly inside: Inside | null; readonly interior: InteriorPlan | null}

const HOMES = MEMENTOS.flatMap(({home}) => home.place === 'cabin' && home.on ? [home.on] : []);

// With a rug's edge within its light a thing lies as high as the rug, or the edge would cut that off in a line.
const REACH = SPARKS.radius;

export function cabinShelf(three: typeof THREE, {inside, interior, sparks}: {inside: Inside; interior: InteriorPlan; sparks: THREE.Material}): Shelf & {warm(): void} {
  const roomOf = ({floor = 0, position}: Spot) => roomAt(interior, floor, position)?.id ?? '';
  const finishes = inside.finishes(), piece = pieces(three, finishes, sparks);
  return {
    seat: spot => ({height: restHeight(spot, REACH), normal: [0, 0, 1]}),
    ready: spot => !spot.on || !inside.pending.includes(roomOf(spot)),
    add(baked, spot) {
      const room = roomOf(spot);
      return inside.attach('memento-group', room, context => piece(baked, context, body => context.lit(body, room)), finishes);
    },
    warm: () => finishes.warm([sparks]),
    dispose: () => finishes.dispose(),
  };
}

/** Keeps a visit's cabin in step with the view's. */
export function tendCabin(three: typeof THREE, visit: Pick<MementoVisit, 'shelf' | 'sparks'>, view: CabinHost): Tended {
  let inside: Inside | null = null, shelf: ReturnType<typeof cabinShelf> | null = null, pending = 0, skipped: readonly string[] | null = null, cold = false;
  return {
    built() {
      const now = view.interior && view.inside, left = now?.pending.length ?? 0, built = now !== inside || left !== pending;
      pending = left;
      if (now !== inside || now?.skipped !== skipped) {
        if (now !== inside) { shelf = now && view.interior ? cabinShelf(three, {inside: now, interior: view.interior, sparks: visit.sparks.material}) : null; cold = !!shelf; }
        inside = now; skipped = now?.skipped ?? null;
        const there = new Set(now?.furnished ? view.interior?.furniture?.map(piece => piece.id) : []);
        for (const id of skipped ?? []) there.delete(id);
        visit.shelf('cabin', shelf, HOMES.filter(id => !there.has(id)));
      }
      return built;
    },
    warm() {
      if (!cold) return false;
      cold = false; shelf?.warm();
      return true;
    },
  };
}
