// The objects that lie in the yard: ordinary meshes in its own scene, so its light, its painterly pass and every window that
// looks out on it take them in with the ground they lie on.
import type * as THREE from 'three';
import type {Spot} from '../../../shared/mementos.ts';
import {toThree, V} from '../geometry.ts';
import {drawnGround} from '../scene/ground.ts';
import {warmUp} from '../warming.ts';
import {clearing} from './clearing.ts';
import {finish} from './finish.ts';
import {catchLight} from './night.ts';
import {SPARKS} from './sparks.ts';
import type {Shelf, Tended} from './visit.ts';

// Bare a little further than the light goes, and lower for a little way round. From where a thing is picked up all of it shows over the grass,
// and from five metres off nearly always more than half: with a clearing alone, a quarter of the yard would hide most of it.
const LIE = {bare: .3, from: .1, rise: .45};
// None is drawn from further off than this: it is then two or three dots, and its sparks have faded.
const FAR = 40;
// The ground is felt for as far round a spot as its light goes. That lies 2 mm up, and is drawn a little nearer than it is, so so
// much of a hump can stay under it.
const SPAN = SPARKS.radius, HUMP = .002;
// After all else that lets light through but is not in the air: lamps' halos, and the pools of light under them.
const ORDER = 5;

/** The parts of the yard they lie among. */
export interface Ground {scene: THREE.Object3D; terrain: THREE.Mesh; cover: THREE.Object3D}

// The rules' ground is smoother than the drawn one, whose triangles are a metre across. This is the plane that best follows the
// drawn one about the spot, raised until nothing of it comes through.
function seat(terrain: THREE.Mesh, [x, y]: Spot['position']) {
  const ground = (dx: number, dy: number) => drawnGround(terrain, [x + dx, y + dy]).height;
  const {height} = drawnGround(terrain, [x, y]);
  const east = (ground(SPAN, 0) - ground(-SPAN, 0)) / (2 * SPAN), north = (ground(0, SPAN) - ground(0, -SPAN)) / (2 * SPAN);
  let hump = 0;
  for (let k = 0; k < 8; k++) for (const r of [SPAN / 2, SPAN]) {
    const dx = r * Math.sin(k * Math.PI / 4), dy = r * Math.cos(k * Math.PI / 4);
    hump = Math.max(hump, ground(dx, dy) - (height + east * dx + north * dy));
  }
  return {height: height + Math.max(0, hump - HUMP), normal: V.norm([-east, -north, 1])};
}

export function yardShelf(three: typeof THREE, {scene, terrain, cover}: Ground): Shelf & {warm(sparks: THREE.Material): void} {
  const solid = catchLight(new three.MeshLambertMaterial({vertexColors: true})), clear = clearing(three, cover, LIE);
  let cool = () => {};
  return {
    seat: spot => seat(terrain, spot.position),
    warm(sparks) { cool(); cool = warmUp(three, scene, [solid, sparks]); },
    add(baked, spot, sparks) {
      // Each eye that draws the yard, a window's too, leaves out what is far from it.
      const object = new three.LOD(), near = new three.Group(), [x, y] = spot.position, at = toThree([x, y, drawnGround(terrain, spot.position).height]);
      for (const [name, geometry, material, order] of [['memento', baked.body, solid, 0], ['memento-glow', baked.glow, sparks, ORDER]] as const) {
        const mesh = new three.Mesh(geometry, material);
        // A tap goes through to the ground it lies on.
        mesh.name = name; mesh.renderOrder = order; mesh.raycast = () => {};
        near.add(mesh);
      }
      object.position.set(...at); near.position.set(...at).negate();
      object.addLevel(near, 0).addLevel(new three.Object3D(), FAR);
      const regrow = clear(spot.position);
      const remove = () => finish([() => object.removeFromParent(), regrow]);
      try { scene.add(object); } catch (error) { remove(); throw error; }
      return remove;
    },
    dispose() { cool(); solid.dispose(); },
  };
}

/** The yard is there from the start, and only has its programs to make ready: once the visitor is out in it, since no picture but their own
 * of it makes them. Until then what is put there for that would be drawn through every window. */
export function tendYard(shelf: ReturnType<typeof yardShelf> | null, sparks: THREE.Material, view: {readonly state: {readonly place?: string | undefined}}): Tended {
  let cold = !!shelf;
  return {
    built: () => false,
    warm() {
      if (!cold || (view.state.place ?? 'yard') !== 'yard') return false;
      cold = false; shelf?.warm(sparks);
      return true;
    },
  };
}
