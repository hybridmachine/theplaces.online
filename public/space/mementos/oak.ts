// The objects that lie in the Old Oak, indoors and out on its decks. Each is one of its own attachments, so it takes the light of the
// room its spot is in, is hidden with that room, and goes flat with the tree.
import type * as THREE from 'three';
import {MEMENTOS} from '../../../shared/lakeside-mementos.ts';
import type {OakPoint} from '../../../shared/oak-rooms.ts';
import {restHeight, restTilt} from '../../../shared/resting.ts';
import type {buildOakRooms} from '../oak-rooms.ts';
import {pieces} from './piece.ts';
import {SPARKS} from './sparks.ts';
import type {MementoVisit, Shelf, Tended} from './visit.ts';

type Tree = Pick<ReturnType<typeof buildOakRooms>, 'attach' | 'finishes' | 'built' | 'skipped'>;
/** The part of SpaceView it uses: `oakInside` is null until the tree is built, and if it couldn't be. */
export interface OakHost {readonly oakInside: Tree | null; readonly state: {readonly place?: string | undefined}}

const HOMES = MEMENTOS.flatMap(({home}) => home.place === 'treehouse' && home.on ? [home.on] : []);
// Where by day the leaves let through patches of sun of the light's own yellow: the hall, its high gallery, the garden, the bridge and the
// Crown. Those by the entrance are paler than the light, and those in the Nest Hide redder and on dark boards, so it is seen there without.
const SUNLIT: ReadonlySet<string> = new Set(['02', '21', '23', '24', '28']);

export function oakShelf(three: typeof THREE, {tree, sparks}: {tree: Tree; sparks: THREE.Material}): Shelf & {warm(): void} {
  const finishes = tree.finishes(), piece = pieces(three, finishes, sparks);
  let warmed = false;
  return {
    // With the edge of the Crown's compass rose within its light a thing lies as high as that, as it does by a rug.
    seat: spot => ({height: restHeight(spot, SPARKS.radius), normal: restTilt(spot)}),
    sunlit: ({surface = ''}) => SUNLIT.has(surface) ? 1 : 0,
    // Its room may take a frame or two to come after the visitor does.
    waits: true,
    ready: ({surface = ''}) => warmed && tree.built.has(surface),
    add(baked, {surface = '', position}) {
      const at: OakPoint = {surface, position: [...position]};
      return tree.attach('memento-group', surface, context => piece(baked, context, body => context.lit(body, at)), finishes);
    },
    warm() { warmed = true; finishes.warm([sparks]); },
    dispose: () => finishes.dispose(),
  };
}

/** Keeps a visit's tree in step with the view's. */
export function tendOak(three: typeof THREE, visit: Pick<MementoVisit, 'shelf' | 'sparks'>, view: OakHost): Tended {
  let tree: Tree | null = null, shelf: ReturnType<typeof oakShelf> | null = null, rooms = 0, cold = false;
  return {
    built() {
      const now = view.oakInside ?? null, there = now?.built.size ?? 0, built = now !== tree || there !== rooms;
      rooms = there;
      if (now !== tree) {
        tree = now; shelf = now && oakShelf(three, {tree: now, sparks: visit.sparks.material}); cold = !!shelf;
        visit.shelf('treehouse', shelf, HOMES.filter(id => now?.skipped.includes(id)));
      }
      return built;
    },
    // Only once the visitor is in the tree: a program is made when it is first drawn, and the first picture there builds rooms too.
    warm() {
      if (!cold || view.state.place !== 'treehouse') return false;
      cold = false; shelf?.warm();
      return true;
    },
  };
}
