// The objects that lie aboard the Celestial. They have no part in her decks' batches, which are the same on every boarding: each is an
// attachment to the decks as they stand, takes the light of the boards beneath it, is hidden with its room, and goes flat with them.
// The ship's own modules are asked for only when she is boarded, so from here only their types may be named.
import type * as THREE from 'three';
import {roomAt} from '../../../shared/ship-plan.ts';
import {restHeight} from '../../../shared/resting.ts';
import {createAttachments} from '../interior/attachments.ts';
import type {Finish} from '../interior/construction.ts';
import type {createDecks} from '../ship/decks.ts';
import {tuck} from './cabin.ts';
import {leastSum} from './night.ts';
import {SPARKS} from './sparks.ts';
import type {MementoVisit, Shelf, Tended} from './visit.ts';

type Decks = Pick<ReturnType<typeof createDecks>, 'scene' | 'visible' | 'lit' | 'guest' | 'metal' | 'material' | 'litBy'>;
interface Preview {readonly decks: Decks}
/** The part of SpaceView it uses. The preview is there from the crossing on, before the visitor is aboard. */
export interface AboardHost {
  readonly shipPreview?: Preview | null;
  readonly openingShip?: {readonly stage: string; readonly preview?: Preview; readonly metrics?: {readonly build?: number}} | null;
}
type Light = readonly [day: number, lamp: number];

// After the glass of the stern windows, the glints and the sea, which are drawn with the ship and would else lie over the sparks.
const ORDER = 3;

/** The light the boards show at a point of a deck: `day` and `lamp`, as deck-batches.ts gave them to the corners of what is walked on there.
 * Those corners may be four metres apart and one of them twice as light as the middle, so it is taken from between them. */
export function lightOn(three: typeof THREE, decks: THREE.Object3D, surface: string, [s, p]: readonly number[]): Light {
  let top = -Infinity, found: Light | null = null;
  for (const mesh of decks.children) {
    if (mesh.userData.shipSurface !== surface || !(mesh instanceof three.Mesh)) continue;
    const {index, attributes: {position, light}} = mesh.geometry;
    if (!index) continue;
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
      const bs = position.getX(b) - position.getX(a), bp = position.getZ(a) - position.getZ(b), cs = position.getX(c) - position.getX(a), cp = position.getZ(a) - position.getZ(c);
      const area = bs * cp - cs * bp, ds = s - position.getX(a), dp = p + position.getZ(a);
      if (!area) continue;   // it stands on its edge
      const v = (ds * cp - cs * dp) / area, w = (bs * dp - ds * bp) / area, u = 1 - v - w;
      if (Math.min(u, v, w) < -1e-6) continue;
      const height = position.getY(a) * u + position.getY(b) * v + position.getY(c) * w;
      if (height <= top) continue;
      top = height; found = [light.getX(a) * u + light.getX(b) * v + light.getX(c) * w, light.getY(a) * u + light.getY(b) * v + light.getY(c) * w];
    }
  }
  if (!found) throw new Error(`There is no deck at ${surface} ${s}, ${p}.`);
  return found;
}

export function aboardShelf(three: typeof THREE, {decks, sparks}: {decks: Decks; sparks: THREE.Material}): Shelf & {warm(): void} {
  // Shaded as her own faces are, whose light is given for one that turns up.
  const lit = (body: THREE.BufferGeometry, surface: string, position: readonly number[]) => {
    const [day, lamp] = lightOn(three, decks.scene, surface, position), up = decks.litBy([0, 0, 1]), normal = body.getAttribute('normal'), n = normal.count, light = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const k = decks.litBy([normal.getX(i), -normal.getZ(i), normal.getY(i)]) / up; light[i * 4] = day * k; light[i * 4 + 1] = lamp * k; }
    body.setAttribute('light', new three.BufferAttribute(light, 4)); body.setAttribute('spill', new three.BufferAttribute(new Float32Array(n * 2), 2));
    return body;
  };
  const attached = createAttachments(three, {scene: decks.scene, metal: decks.metal, has: room => room !== '', tools: () => ({lit}), light: () => decks.lit ? decks : null, shell: () => ({}),
    // She has no lights in her scene, so this is all the colour there is.
    flatOf: () => new three.MeshBasicMaterial({vertexColors: true}),
    sees: room => decks.visible.includes(room)});
  decks.scene.add(attached.overlay);
  const guest = {show: () => attached.show(), fallBack: () => attached.fallBack({}, {})}; decks.guest = guest;
  // One of each for all of them, kept while there is a shelf, as in the cabin.
  const finishes = attached.finishes(), plain: Finish = {least: leastSum}, brass: Finish = {...finishes.metal, least: leastSum};
  for (const finish of [plain, brass]) finishes.material(finish);
  let warmed = false;
  return {
    // With the edge of the great cabin's carpet within its light a thing lies as high as that, as it does by a rug.
    seat: spot => ({height: restHeight(spot, SPARKS.radius), normal: [0, 0, 1]}),
    ready: () => warmed,
    add(baked, {surface = '', position}) {
      return attached.attach('memento-group', roomAt(surface, position) ?? '', ({lit, material, over}) => {
        const group = new three.Group();
        const part = (name: string, geometry: THREE.BufferGeometry, m: THREE.Material) => Object.assign(new three.Mesh(geometry, m), {name, raycast() {}});   // never in the way of a tap or a look
        group.add(part('memento', lit(tuck(baked.body), surface, position), material(baked.metal ? brass : plain)));
        const glow = part('memento-glow', baked.glow, sparks), {boundingSphere} = baked.glow; glow.renderOrder = ORDER;
        if (boundingSphere) over(glow, boundingSphere);
        return group;
      }, finishes);
    },
    warm() { warmed = true; finishes.warm([sparks]); },
    dispose() { finishes.dispose(); attached.overlay.removeFromParent(); attached.dispose(); if (decks.guest === guest) decks.guest = null; },
  };
}

/** Keeps a visit in step with the ship, which is built anew each time she is boarded. finishShip in ship-transition.ts takes the shelf away
 * before the decks go. */
export function tendShip(three: typeof THREE, visit: Pick<MementoVisit, 'shelf' | 'sparks'>, view: AboardHost): Tended {
  let decks: Decks | null = null, shelf: ReturnType<typeof aboardShelf> | null = null, cold = false;
  return {
    built() {
      const opening = view.openingShip, now = (view.shipPreview ?? opening?.preview)?.decks ?? null, built = now !== decks;
      if (built) {
        decks = now; shelf = now && aboardShelf(three, {decks: now, sparks: visit.sparks.material}); cold = !!shelf;
        visit.shelf('ship', shelf);
      }
      // She is put together between one frame and the next, and then drawn whole behind the visitor's view.
      return built || opening?.stage === 'preparing' && opening.metrics?.build !== undefined;
    },
    // In the crossing, which looks at the bottle first: what lies on deck is there when she comes into view.
    warm() {
      if (!cold) return false;
      cold = false; shelf?.warm();
      return true;
    },
  };
}
