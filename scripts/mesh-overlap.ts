import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';

export interface SurfaceFace {
  mesh: THREE.Mesh;
  p: THREE.Vector3[];
  normal: THREE.Vector3;
  bounds: THREE.Box3;
  i: number;
  d: number;
  last: SurfaceFace | null;
}
const singleSided = (mesh: THREE.Mesh) =>
  Array.isArray(mesh.material) || mesh.material.side !== THREE.DoubleSide;

// Project coplanar triangles onto their two strongest axes in counterclockwise
// order. A shared edge or a point of contact is a valid join. A positive
// overlap has no separating edge in either triangle. Allow for Float32 rounding.
const epsilon = .000005;
function separated(a: number[][], b: number[][]) {
  for (let i = 0; i < 3; i++) {
    const [x,y] = a[i], [u,v] = a[(i+1)%3];
    const margin = epsilon * Math.hypot(u-x,v-y);
    if (b.every(([s,t]) => (u-x)*(t-y) - (v-y)*(s-x) <= margin)) return true;
  }
  return false;
}

function overlaps(a: SurfaceFace,b: SurfaceFace,depth: number) {
  if (a.normal.dot(b.normal)<0 && singleSided(a.mesh) && singleSided(b.mesh)) return;
  const outside = (f: SurfaceFace,v: THREE.Vector3) => Math.abs(f.normal.dot(v)-f.d)>depth;
  if (a.p.some(v=>outside(b,v)) || b.p.some(v=>outside(a,v))) return;
  const abs = a.normal.toArray().map(Math.abs), axis = abs.indexOf(Math.max(...abs));
  const project = (f: SurfaceFace) => {
    const xy = f.p.map(v => [v.getComponent((axis+1)%3), v.getComponent((axis+2)%3)]);
    return f.normal.getComponent(axis)<0 ? xy.reverse() : xy;
  };
  const u = project(a), v = project(b);
  if (separated(u,v) || separated(v,u)) return;
  return true;
}

export function scanSurfaces(root: THREE.Object3D, include: (mesh: THREE.Mesh) => boolean, overlap: (a: SurfaceFace, b: SurfaceFace) => void, {depth=epsilon,drawRange=false}={}) {
  // Index every spatial cell touched by the padded triangle bounds. Neither
  // the distance nor the normal needs to round to the same plane key.
  const cells = new Map<string, SurfaceFace[]>(), cellSize = .25;
  let triangles=0;
  root.updateMatrixWorld(true);
  root.traverse(mesh => {
    if (!(mesh instanceof THREE.Mesh) || !include(mesh)) return;
    const {attributes: {position}, index} = mesh.geometry;
    const points = Array.from({length: position.count}, (_,i) =>
      new THREE.Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld));
    const {start,count}=drawRange ? mesh.geometry.drawRange : {start:0,count:Infinity};
    const end=Math.min(start+count,index?.count ?? points.length);
    for (let i = start; i < end; i += 3) {
      const p = [0,1,2].map(j => points[index ? index.getX(i+j) : i+j]);
      const normal = THREE.Triangle.getNormal(p[0], p[1], p[2],new THREE.Vector3());
      if (!normal.lengthSq()) continue;
      triangles++;
      const bounds = new THREE.Box3().setFromPoints(p).expandByScalar(depth);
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
          if (overlaps(face,other,depth)) overlap(face,other);
        }
        cell.push(face);
      }
    }
  });
  return {cells,cellSize,triangles};
}
