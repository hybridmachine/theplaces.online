// A program is made when its material is first drawn, and that takes longer than a frame has. This has it made beforehand.
import type {Material, Object3D, WebGLRenderer} from 'three';

/** Draws each material once in the visitor's own next picture of `scene`, on nothing that can be seen, and then takes that away again.
 * Returns what takes it away sooner. */
export function warmUp(THREE: typeof import('three'), scene: Object3D, materials: Iterable<Material>): () => void {
  // One triangle with no size, with the attributes that lit geometry has: three makes a program for a material and those.
  const group = new THREE.Group(), speck = new THREE.BufferGeometry(), left = new Set(materials); group.name = 'warming';
  for (const [name, n] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2], ['light', 4], ['spill', 2]] as const) speck.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(3 * n), n));
  const cool = () => { group.removeFromParent(); speck.dispose(); };
  for (const m of left) {
    const mesh = Object.assign(new THREE.Mesh(speck, m), {frustumCulled: false, raycast() {}});
    mesh.onAfterRender = renderer => { if (own(renderer) && left.delete(m) && !left.size) cool(); };
    group.add(mesh);
  }
  scene.add(group);
  return cool;
}
// Not one that needs other programs: a target may have another colour space, though the painterly pass's has the canvas's, and what is
// seen through a window is cut off at its glass.
function own(renderer: WebGLRenderer) {
  const target = renderer.getRenderTarget();
  return (!target || 'isXRRenderTarget' in target && target.isXRRenderTarget === true) && !renderer.clippingPlanes.length;
}
