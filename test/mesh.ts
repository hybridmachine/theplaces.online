import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';

interface SceneMaterial extends THREE.Material {
  map?: THREE.Texture | null;
  color?: THREE.Color;
  isMeshLambertMaterial?: boolean;
  isMeshBasicMaterial?: boolean;
}
type SingleMesh = THREE.Mesh<THREE.BufferGeometry, SceneMaterial>;

function singleMesh(node: THREE.Object3D | null | undefined): node is SingleMesh {
  return node instanceof THREE.Mesh && node.geometry instanceof THREE.BufferGeometry &&
    node.material instanceof THREE.Material &&
    (!('color' in node.material) || node.material.color instanceof THREE.Color) &&
    (!('map' in node.material) || node.material.map == null || node.material.map instanceof THREE.Texture) &&
    (!('isMeshLambertMaterial' in node.material) || typeof node.material.isMeshLambertMaterial === 'boolean') &&
    (!('isMeshBasicMaterial' in node.material) || typeof node.material.isMeshBasicMaterial === 'boolean');
}

/** Inspect the geometry and single material of a required scene fixture. */
export function meshOf(node: THREE.Object3D | null | undefined): SingleMesh {
  assert.ok(singleMesh(node), `expected a mesh with one material, got ${node?.name ?? 'no object'}`);
  return node;
}

function hasMaterial<M extends THREE.Material>(mesh: SingleMesh, Type: new () => M): mesh is THREE.Mesh<THREE.BufferGeometry, M> {
  return mesh.material instanceof Type;
}

/** Narrow material-specific assertions only after checking the real mesh. */
export function meshWith<M extends THREE.Material>(node: THREE.Object3D | null | undefined, Type: new () => M) {
  const mesh = meshOf(node);
  assert.ok(hasMaterial(mesh, Type), `expected ${Type.name} on ${mesh.name}, got ${mesh.material.type}`);
  return mesh;
}

/** A world-space triangle indexed for coplanar overlap checks. */
export interface Face {
  p: THREE.Vector3[];
  normal: THREE.Vector3;
  d: number;
  bounds: THREE.Box3;
  mesh: SingleMesh;
  i: number;
  last?: Face | null;
}
