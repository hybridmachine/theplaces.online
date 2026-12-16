import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {buildOakRooms} from '../public/space/oak-rooms.js';
import {buildTreehouse} from '../public/space/scene/treehouse.js';
import {oakRooms, upperRooms, canopyRooms, crownRooms} from '../shared/oak-rooms.js';
import {stubArt} from './stub-art.js';

// Project coplanar triangles onto their two strongest axes in counterclockwise
// order. A shared edge or a point of contact is a valid join. A positive
// overlap has no separating edge in either triangle. Allow for Float32 rounding.
const epsilon = .000005;
function separated(a, b) {
  for (let i = 0; i < 3; i++) {
    const [x,y] = a[i], [u,v] = a[(i+1)%3];
    const margin = epsilon * Math.hypot(u-x,v-y);
    if (b.every(([s,t]) => (u-x)*(t-y) - (v-y)*(s-x) <= margin)) return true;
  }
  return false;
}

function checkSurfaces(root, include = () => true) {
  const planes = new Map(), normal = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse(mesh => {
    if (!mesh.isMesh || !include(mesh)) return;
    const {attributes: {position}, index} = mesh.geometry;
    const points = Array.from({length: position.count}, (_,i) =>
      new THREE.Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld));
    for (let i = 0; i < (index?.count ?? points.length); i += 3) {
      const p = [0,1,2].map(j => points[index ? index.getX(i+j) : i+j]);
      THREE.Triangle.getNormal(...p,normal);
      const abs = normal.toArray().map(Math.abs), axis = abs.indexOf(Math.max(...abs));
      if (!abs[axis]) continue;
      const back = normal.getComponent(axis) < 0;
      if (back) {
        normal.negate();
        p.reverse();
      }
      // Bucket by plane, then check actual distances before comparing areas.
      const d = normal.dot(p[0]);
      const key = [...normal.toArray(),d].map(v=>Math.round(v*10000)).join(',');
      const face = {p, axis, back, mesh, i, d};
      if (!planes.has(key)) planes.set(key, []);
      planes.get(key).push(face);
    }
  });
  for (const faces of planes.values()) {
    if (faces.length < 2) continue;
    for (const f of faces) {
      f.xy = f.p.map(v => [v.getComponent((f.axis+1)%3), v.getComponent((f.axis+2)%3)]);
      f.left = Math.min(...f.xy.map(p=>p[0]));
      f.right = Math.max(...f.xy.map(p=>p[0]));
    }
    faces.sort((a,b)=>a.left-b.left);
    for (let i=0; i<faces.length; i++) {
      const a = faces[i];
      THREE.Triangle.getNormal(...a.p,normal);
      for (let j=i+1; j<faces.length && faces[j].left < a.right-epsilon; j++) {
        const b = faces[j];
        if (a.back !== b.back && a.mesh.material.side !== THREE.DoubleSide && b.mesh.material.side !== THREE.DoubleSide) continue;
        if (a.axis !== b.axis || b.p.some(v=>Math.abs(normal.dot(v)-a.d)>epsilon)) continue;
        if (separated(a.xy,b.xy) || separated(b.xy,a.xy)) continue;
        const label = f => `${f.mesh.userData.room ?? 'hall'}/${f.mesh.name} triangle ${f.i/3}`;
        assert.fail(`${label(a)} overlaps ${label(b)} near ${a.p[0].toArray()}`);
      }
    }
  }
}

test('the Old Oak has no overlapping coplanar faces, including deferred rooms and folding doors', t => {
  const art = stubArt(), inside = buildOakRooms(THREE,{art}), outside = buildTreehouse(THREE,{art});
  t.after(() => { inside.dispose(); outside.dispose(); art.dispose(); });
  for (const {id, bounds:[w,e,s,n]} of [...oakRooms,...upperRooms,...canopyRooms,...crownRooms])
    inside.update({surface:id, position:[(w+e)/2,(s+n)/2]});
  inside.update({surface:'30:2',position:[0,-1.7]});
  checkSurfaces(inside.scene);
  checkSurfaces(outside.object);
  for (const open of [.1,.5,1]) {
    inside.setDoor(open);
    outside.setDoor(open);
    checkSurfaces(inside.scene, m=>m.name.startsWith('oak-door'));
    checkSurfaces(outside.object);
  }
});
