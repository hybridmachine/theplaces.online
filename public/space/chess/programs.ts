// Which materials the graphics card can't draw with. three draws nothing with a program that could not be made, complains of it in every frame, and
// says what is wrong only once something has been drawn with it.
import type {Material, Object3D, WebGLRenderer} from 'three';
import {isRecord} from '../../../shared/guards.ts';

type Three = typeof import('three');
const fails = (program: unknown) => isRecord(program) && isRecord(program.diagnostics) && program.diagnostics.runnable === false;

/** Those of the materials worn in a scene that have a program that won't run, the ones that shadows are cast with included. */
export function broken(THREE: Three, {properties}: Pick<WebGLRenderer, 'properties'>, scene: Object3D) {
  const worn = new Set<Material>(), lost = new Set<Material>();
  scene.traverse(part => { if (part instanceof THREE.Mesh || part instanceof THREE.Points) for (const material of [part.material, part.customDepthMaterial].flat()) if (material instanceof THREE.Material) worn.add(material); });
  // One material can have several: one for the pieces, which are drawn all at once, and another for whatever stands alone.
  for (const material of worn) { const known = properties.get(material); if (isRecord(known) && known.programs instanceof Map && [...known.programs.values()].some(fails)) lost.add(material); }
  return lost;
}
