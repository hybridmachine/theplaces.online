// How much of the daytime edge each light that is drawn carries, by the third number of its `drift`: sparks.ts.
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';

export function edgesIn(scene: THREE.Object3D) {
  const edges: number[] = [];
  scene.traverse(o => {
    if (!(o instanceof THREE.Mesh) || o.name !== 'memento-glow') return;
    const drift = o.geometry.getAttribute('drift'); assert.equal(drift.itemSize, 3);
    const all = new Set(Array.from({length: drift.count}, (_, i) => drift.getZ(i))); assert.equal(all.size, 1, 'one number for the whole of it');
    edges.push(...all);
  });
  return edges;
}
