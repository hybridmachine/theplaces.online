// The objects that lie in the cabin. Each is one of the cabin's own attachments, so it takes the light its spot takes, is hidden with
// its room, and goes flat with it.
import type * as THREE from 'three';
import type {InteriorPlan} from '../../../shared/interior-plan.ts';
import {roomAt} from '../../../shared/interior.ts';
import {MEMENTOS} from '../../../shared/lakeside-mementos.ts';
import type {Spot} from '../../../shared/mementos.ts';
import {restHeight} from '../../../shared/resting.ts';
import type {Finish} from '../interior/construction.ts';
import type {buildInterior} from '../interior/index.ts';
import {TUCK} from '../interior/furniture-kit.ts';
import {leastSum} from './night.ts';
import type {MementoVisit, Shelf} from './visit.ts';

type Inside = Pick<ReturnType<typeof buildInterior>, 'attach' | 'finishes' | 'furnished' | 'pending' | 'skipped'>;
/** The part of SpaceView it uses: `inside` is null until the cabin is built, and if it couldn't be. */
export interface CabinHost {readonly inside: Inside | null; readonly interior: InteriorPlan | null}

const HOMES = MEMENTOS.flatMap(({home}) => home.place === 'cabin' && home.on ? [home.on] : []);

// As far as any tag goes. With a rug's edge nearer than this a thing lies as high as the rug, or the tag would go under it.
const REACH = .25;

// The room's light falls much alike on every side of so small a thing. What turns from the ceiling is darkened as the undersides of
// the furniture are, so that it looks round, and stands on what is under it.
function tuck(body: THREE.BufferGeometry) {
  const colour = body.getAttribute('color'), normal = body.getAttribute('normal');
  for (let i = 0; i < colour.count; i++) {
    const k = TUCK + (1 - TUCK) * (.5 + .5 * normal.getY(i));
    colour.setXYZ(i, colour.getX(i) * k, colour.getY(i) * k, colour.getZ(i) * k);
  }
  return body;
}

export function cabinShelf(three: typeof THREE, {inside, interior, atlas}: {inside: Inside; interior: InteriorPlan; atlas: THREE.Texture}): Shelf & {warm(): void} {
  const roomOf = ({floor = 0, position}: Spot) => roomAt(interior, floor, position)?.id ?? '';
  // One of each for all of them, kept while there is a shelf: a program goes with the last material that uses it, and to make it again
  // takes longer than a frame has.
  const finishes = inside.finishes(), plain: Finish = {least: leastSum}, brass: Finish = {...finishes.metal, least: leastSum};
  const paper: Finish = {map: atlas, least: leastSum, transparent: true, depthWrite: false, side: three.DoubleSide, forceSinglePass: true,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1};
  for (const finish of [plain, brass, paper]) finishes.material(finish);
  return {
    seat: spot => ({height: restHeight(spot, REACH), normal: [0, 0, 1]}),
    ready: spot => !spot.on || !inside.pending.includes(roomOf(spot)),
    add(baked, spot) {
      const room = roomOf(spot);
      return inside.attach('memento-group', room, ({THREE, lit, material}) => {
        const group = new THREE.Group();
        const part = (name: string, geometry: THREE.BufferGeometry, finish: Finish) => {
          const mesh = Object.assign(new THREE.Mesh(lit(geometry, room), material(finish)), {name, raycast() {}});   // never in the way of a tap or a look
          group.add(mesh); return mesh;
        };
        part('memento', tuck(baked.body), baked.metal ? brass : plain);
        // Before the other things that let light through, whose shade, glass and glow then lie over it as they do over the floor.
        part('memento-paper', baked.paper, paper).renderOrder = -1;
        return group;
      }, finishes);
    },
    warm: () => finishes.warm(),
    dispose: () => finishes.dispose(),
  };
}

/** Keeps a visit's cabin in step with the view's: called first in every frame, and true when it has no time for an object, since part of
 * the cabin has been built since the last or their materials are being made ready. */
export function tendCabin(three: typeof THREE, visit: Pick<MementoVisit, 'shelf' | 'atlas'>, view: CabinHost): () => boolean {
  let inside: Inside | null = null, shelf: ReturnType<typeof cabinShelf> | null = null, pending = 0, skipped: readonly string[] | null = null, cold = false;
  return () => {
    const now = view.interior && view.inside, left = now?.pending.length ?? 0, built = now !== inside || left !== pending;
    pending = left;
    if (now !== inside || now?.skipped !== skipped) {
      if (now !== inside) { shelf = now && view.interior ? cabinShelf(three, {inside: now, interior: view.interior, atlas: visit.atlas}) : null; cold = !!shelf; }
      inside = now; skipped = now?.skipped ?? null;
      const there = new Set(now?.furnished ? view.interior?.furniture?.map(piece => piece.id) : []);
      for (const id of skipped ?? []) there.delete(id);
      visit.shelf('cabin', shelf, HOMES.filter(id => !there.has(id)));
    }
    if (built || !cold) return built;
    cold = false; shelf?.warm();
    return true;
  };
}
