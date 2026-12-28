// Keeps the grass, reeds and flowers from hiding whatever lies among them. Each card of the ground cover is one instance: those
// about a spot are gone, and those further out are no taller than lets it be seen over them, until what lies there is taken.
import type * as THREE from 'three';
import {finish} from './finish.ts';

/** Metres: within `bare` of the spot there is none, and from there a card may stand `rise` for every metre it is beyond `from`. */
export interface Lie {bare: number; from: number; rise: number}
interface Cut {was: THREE.Matrix4; limits: Map<object, number>}

/** Makes room about a point of the yard, and returns what lets it all grow back exactly as it was. A card about two things
 * gives way to both, for as long as each is there. */
export function clearing(three: typeof THREE, cover: THREE.Object3D, {bare, from, rise}: Lie): (at: readonly number[]) => () => void {
  const kinds: {mesh: THREE.InstancedMesh; cut: Map<number, Cut>}[] = [];
  cover.traverse(o => { if (o instanceof three.InstancedMesh) kinds.push({mesh: o, cut: new Map()}); });
  const matrix = new three.Matrix4(), foot = new three.Vector3(), size = new three.Vector3();
  const tall = (m: THREE.Matrix4) => size.setFromMatrixScale(m).y;
  const trim = (mesh: THREE.InstancedMesh, i: number, {was, limits}: Cut) => {
    const k = Math.min(1, Math.min(...limits.values()) / tall(was));
    mesh.setMatrixAt(i, k < 1 ? matrix.copy(was).scale(size.setScalar(k)) : was);
    mesh.instanceMatrix.addUpdateRange(i * 16, 16); mesh.instanceMatrix.needsUpdate = true;
  };
  return ([x, y]) => {
    const thing = {};
    const regrow = () => finish(kinds.flatMap(({mesh, cut}) => [...cut].map(([i, card]) => () => {
      if (!card.limits.delete(thing)) return;
      if (!card.limits.size) cut.delete(i);
      trim(mesh, i, card);
    })));
    try { for (const {mesh, cut} of kinds) for (let i = 0; i < mesh.count; i++) {
      const already = cut.get(i);
      if (already) matrix.copy(already.was); else mesh.getMatrixAt(i, matrix);
      foot.setFromMatrixPosition(matrix);
      const far = Math.hypot(foot.x - x, -foot.z - y), limit = far < bare ? 0 : rise * (far - from);
      if (limit >= tall(matrix)) continue;
      const card = already ?? {was: matrix.clone(), limits: new Map<object, number>()};
      card.limits.set(thing, limit); cut.set(i, card); trim(mesh, i, card);
    } } catch (error) { try { regrow(); } catch {} throw error; }
    return regrow;
  };
}
