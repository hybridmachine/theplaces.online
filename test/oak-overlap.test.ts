import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {buildOakRooms} from '../public/space/oak-rooms.ts';
import {buildTreehouse} from '../public/space/scene/treehouse.ts';
import {oakRooms, upperRooms, canopyRooms, crownRooms} from '../shared/oak-rooms.ts';
import {stubArt} from './stub-art.ts';
import {scanSurfaces} from '../scripts/mesh-overlap.ts';

function checkSurfaces(root: THREE.Object3D, include = (_mesh: THREE.Mesh) => true) {
  const label = (f: import('../scripts/mesh-overlap.ts').SurfaceFace) => `${f.mesh.userData.room ?? 'hall'}/${f.mesh.name} triangle ${f.i/3}`;
  scanSurfaces(root,include,(a,b)=>{
    assert.fail(`${label(a)} overlaps ${label(b)} near ${a.p[0].toArray()}`);
  });
}

test('overlap detection spans rounding boundaries in plane distance and normal', t => {
  for (const tilted of [false,true]) {
    const geometry = new THREE.BufferGeometry();
    const vertices = [.000049,.000051].flatMap(z => [0,0,tilted?0:z, 1,0,z, 0,1,tilted?0:z]);
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    const pair = new THREE.Mesh(geometry);
    t.after(() => { geometry.dispose(); (pair.material as THREE.Material).dispose(); });
    assert.throws(() => checkSurfaces(pair), /overlaps/);
  }
});

test('the Old Oak has no overlapping coplanar faces, including deferred rooms and folding doors', t => {
  const art = stubArt(), inside = buildOakRooms(THREE,{art, treeArt:art.cards}), outside = buildTreehouse(THREE,{art});
  t.after(() => { inside.dispose(); outside.dispose(); art.dispose(); });
  for (const {id, bounds:[w,e,s,n]} of [...oakRooms,...upperRooms,...canopyRooms,...crownRooms])
    inside.update({surface:id, position:[(w+e)/2,(s+n)/2]});
  inside.update({surface:'30:2',position:[0,-1.7]});
  checkSurfaces(inside.scene);
  checkSurfaces(outside.object);
  for (const open of [.1,.5,1]) {
    inside.setDoor(open);
    outside.setDoor(open);
    checkSurfaces(inside.scene, m=>m.userData.room === null);
    checkSurfaces(outside.object);
  }
});
