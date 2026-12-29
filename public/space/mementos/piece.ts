// What an object is in the places that take it as one of their own attachments: the cabin, the Old Oak and the Celestial. The yard draws
// it as one of its own meshes: see yard.ts.
import type * as THREE from 'three';
import type {Finishes} from '../interior/attachments.ts';
import type {Attaching, Finish} from '../interior/construction.ts';
import {TUCK} from '../interior/furniture-kit.ts';
import type {Baked} from './models.ts';
import {leastSum} from './night.ts';

// After whatever else lets light through in these places, or that would lie over the motes before it: the glass of a window that isn't
// live and the casement, the gallery's glass floor, and aboard the stern windows, the glints and the sea.
const ORDER = 3;

// The light of a room or a deck falls much alike on every side of so small a thing. What turns from the ceiling is darkened as the
// undersides of the furniture are, so that it looks round, and stands on what is under it.
function tuck(body: THREE.BufferGeometry) {
  const colour = body.getAttribute('color'), normal = body.getAttribute('normal');
  for (let i = 0; i < colour.count; i++) {
    const k = TUCK + (1 - TUCK) * (.5 + .5 * normal.getY(i));
    colour.setXYZ(i, colour.getX(i) * k, colour.getY(i) * k, colour.getZ(i) * k);
  }
  return body;
}

/** Makes one of them for `attach`: its body in the place's light, which `lit` gives it, and its sparks over the live windows. There is one
 * material for all of them and one for those of metal, made here and kept as long as `finishes` is: a program goes with the last material
 * that uses it, and to make it again takes longer than a frame has. */
export function pieces(three: typeof THREE, finishes: Finishes, sparks: THREE.Material) {
  const plain: Finish = {least: leastSum}, metal: Finish = {...finishes.metal, least: leastSum};
  for (const finish of [plain, metal]) finishes.material(finish);
  return (baked: Baked, {material, over}: Attaching, lit: (body: THREE.BufferGeometry) => THREE.BufferGeometry) => {
    // Never in the way of a tap or a look.
    const part = (name: string, geometry: THREE.BufferGeometry, m: THREE.Material) => Object.assign(new three.Mesh(geometry, m), {name, raycast() {}});
    const group = new three.Group().add(part('memento', lit(tuck(baked.body)), material(baked.metal ? metal : plain)));
    const glow = part('memento-glow', baked.glow, sparks), {boundingSphere} = baked.glow; glow.renderOrder = ORDER;
    if (boundingSphere) over(glow, boundingSphere);
    return group;
  };
}
