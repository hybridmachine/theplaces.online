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

function compare(a,b) {
  if (a.normal.dot(b.normal)<0 && a.mesh.material.side!==THREE.DoubleSide && b.mesh.material.side!==THREE.DoubleSide) return;
  const outside = (f,v) => Math.abs(f.normal.dot(v)-f.d)>epsilon;
  if (a.p.some(v=>outside(b,v)) || b.p.some(v=>outside(a,v))) return;
  const abs = a.normal.toArray().map(Math.abs), axis = abs.indexOf(Math.max(...abs));
  const project = f => {
    const xy = f.p.map(v => [v.getComponent((axis+1)%3), v.getComponent((axis+2)%3)]);
    return f.normal.getComponent(axis)<0 ? xy.reverse() : xy;
  };
  const u = project(a), v = project(b);
  if (separated(u,v) || separated(v,u)) return;
  const label = f => `${f.mesh.userData.room ?? 'hall'}/${f.mesh.name} triangle ${f.i/3}`;
  assert.fail(`${label(a)} overlaps ${label(b)} near ${a.p[0].toArray()}`);
}

function checkSurfaces(root, include = () => true) {
  // Index every spatial cell touched by the padded triangle bounds. Neither
  // the distance nor the normal needs to round to the same plane key.
  const cells = new Map(), cellSize = .25;
  root.updateMatrixWorld(true);
  root.traverse(mesh => {
    if (!mesh.isMesh || !include(mesh)) return;
    const {attributes: {position}, index} = mesh.geometry;
    const points = Array.from({length: position.count}, (_,i) =>
      new THREE.Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld));
    for (let i = 0; i < (index?.count ?? points.length); i += 3) {
      const p = [0,1,2].map(j => points[index ? index.getX(i+j) : i+j]);
      const normal = THREE.Triangle.getNormal(...p,new THREE.Vector3());
      if (!normal.lengthSq()) continue;
      const bounds = new THREE.Box3().setFromPoints(p).expandByScalar(epsilon);
      const face = {p, mesh, i, normal, bounds, d:normal.dot(p[0]), last:null};
      const lo = bounds.min.clone().divideScalar(cellSize).floor();
      const hi = bounds.max.clone().divideScalar(cellSize).floor();
      for (let x=lo.x; x<=hi.x; x++) for (let y=lo.y; y<=hi.y; y++) for (let z=lo.z; z<=hi.z; z++) {
        const key = `${x},${y},${z}`;
        let cell = cells.get(key);
        if (!cell) cells.set(key,cell=[]);
        for (const other of cell) {
          // Large triangles can meet in many cells. Test each pair once.
          if (other.last === face || !bounds.intersectsBox(other.bounds)) continue;
          other.last = face;
          compare(face,other);
        }
        cell.push(face);
      }
    }
  });
}

test('overlap detection spans rounding boundaries in plane distance and normal', t => {
  for (const tilted of [false,true]) {
    const geometry = new THREE.BufferGeometry();
    const vertices = [.000049,.000051].flatMap(z => [0,0,tilted?0:z, 1,0,z, 0,1,tilted?0:z]);
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    const pair = new THREE.Mesh(geometry);
    t.after(() => { geometry.dispose(); pair.material.dispose(); });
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
