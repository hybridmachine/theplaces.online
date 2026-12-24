import type * as THREE from 'three';

/** Release each mesh's buffers and each shared material once. Textures belong to the art bundle. */
export function disposeMeshes(engine: typeof THREE, object: THREE.Object3D) {
  const materials = new Set<THREE.Material>();
  object.traverse(mesh => {
    if (!(mesh instanceof engine.Mesh)) return;
    mesh.geometry.dispose();
    if (mesh instanceof engine.InstancedMesh) mesh.dispose();
    const material: THREE.Material | THREE.Material[] = mesh.material;
    for (const item of [material].flat()) materials.add(item);
  });
  for (const material of materials) material.dispose();
}