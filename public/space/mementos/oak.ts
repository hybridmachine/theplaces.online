// The objects that lie in the Old Oak, indoors and out on its decks. Each is one of its own attachments, so it takes the light of the
// room its spot is in, is hidden with that room, and goes flat with the tree.
import type * as THREE from 'three';
import {MEMENTOS} from '../../../shared/lakeside-mementos.ts';
import type {OakPoint} from '../../../shared/oak-rooms.ts';
import {restHeight, restTilt} from '../../../shared/resting.ts';
import type {Finish} from '../interior/construction.ts';
import type {buildOakRooms} from '../oak-rooms.ts';
import {tuck} from './cabin.ts';
import {leastSum} from './night.ts';
import {SPARKS} from './sparks.ts';
import type {MementoVisit, Shelf, Tended} from './visit.ts';

type Tree = Pick<ReturnType<typeof buildOakRooms>, 'attach' | 'finishes' | 'built' | 'skipped'>;
/** The part of SpaceView it uses: `oakInside` is null until the tree is built, and if it couldn't be. */
export interface OakHost {readonly oakInside: Tree | null; readonly state: {readonly place?: string | undefined}}

const HOMES = MEMENTOS.flatMap(({home}) => home.place === 'treehouse' && home.on ? [home.on] : []);
// Where by day the leaves let through patches of sun of the light's own yellow: the hall, its high gallery, the garden, the bridge and the
// Crown. Those by the entrance are paler than the light, and those in the Nest Hide redder and on dark boards, so it is seen there without.
const SUNLIT: ReadonlySet<string> = new Set(['02', '21', '23', '24', '28']);
// After the gallery's glass floor, which lets light through as they do.
const ORDER = 3;

export function oakShelf(three: typeof THREE, {tree, sparks}: {tree: Tree; sparks: THREE.Material}): Shelf & {warm(): void} {
  // One of each for all of them, kept while there is a shelf, as in the cabin.
  const finishes = tree.finishes(), plain: Finish = {least: leastSum}, brass: Finish = {...finishes.metal, least: leastSum};
  for (const finish of [plain, brass]) finishes.material(finish);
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
      return tree.attach('memento-group', surface, ({lit, material, over}) => {
        const group = new three.Group();
        const part = (name: string, geometry: THREE.BufferGeometry, m: THREE.Material) => Object.assign(new three.Mesh(geometry, m), {name, raycast() {}});   // never in the way of a tap or a look
        group.add(part('memento', lit(tuck(baked.body), at), material(baked.metal ? brass : plain)));
        const glow = part('memento-glow', baked.glow, sparks), {boundingSphere} = baked.glow; glow.renderOrder = ORDER;
        if (boundingSphere) over(glow, boundingSphere);
        return group;
      }, finishes);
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
