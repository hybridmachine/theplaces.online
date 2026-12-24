import type {SceneOptions} from './types.ts';
import {terrainHeight} from '../../../shared/space.ts';
import {mergeGeometries, toThree, tube} from '../geometry.ts';
import {lin, noise} from './noise.ts';

const AXLE = -.62, FOOT = .29, RADIUS = .215, SKID = .23; // the axle and the skids along y, the wheel's radius, a skid's x
// Local metres: x across the tray, y toward the handles, z up. Rounded corners and a narrower nose
// give the pressed tray its shape. The last two rings turn the sheet over into a worn rolled lip.
function trayGeometry(THREE: typeof import('three')) {
  const rings = [ // half width, front, back, height, paint
    [.17, -.26, .22, .425, [105, 71, 53]],
    [.20, -.30, .25, .445, [132, 76, 56]],
    [.32, -.52, .38, .68, [158, 87, 66]],
    [.35, -.57, .40, .735, [168, 96, 72]],
    [.361, -.58, .41, .747, [177, 143, 112]],
    [.36, -.58, .41, .73, [122, 103, 86]],
  ] as const;
  const positions = [0, .425, 0], uv = [0, 0], colours = lin(rings[0][4]), indices = [], segments = 32;
  const rounded = (n: number) => Math.sign(n) * Math.abs(n) ** .57;
  for (const [width, front, back, height, paint] of rings) {
    const base = positions.length / 3, tint = lin(paint);
    for (let i = 0; i < segments; i++) {
      const a = 2 * Math.PI * i / segments;
      const length = rounded(Math.sin(a)), x = rounded(Math.cos(a)) * width * (.94 + .06 * length);
      const y = (front + back + length * (back - front)) / 2;
      const z = height + Math.max(0, -length) ** 2 * Math.max(0, height - .445) * .19;
      positions.push(...toThree([x, y, z]));
      uv.push(x / .54, y / .54);
      const shade = .87 + .2 * noise(x * 11, y * 12 + z, 81);
      colours.push(...tint.map(c => c * shade));
      const p = base + i, q = base + (i + 1) % segments;
      if (base === 1) indices.push(0, p, q);
      else indices.push(p - segments, p, q, p - segments, q, q - segments);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// Cross section of a rubber tyre and its dished steel hub, spun about the axle.
function wheelGeometry(THREE: typeof import('three')) {
  const profile = [[0, -.083, 0xb3a18a], [.034, -.083, 0x978473], [.042, -.05, 0x756858],
    [.112, -.029, 0x918474], [.143, -.045, 0xb0a593], [.151, -.042, 0x473f38],
    [.185, -.048, 0x514b45], [.207, -.034, 0x423e39], [RADIUS, 0, 0x383630]];
  const section = [...profile, ...profile.slice(0, -1).reverse().map(([r, x, c]) => [r, -x, c])];
  const geometry = new THREE.LatheGeometry(section.map(([r, x]) => new THREE.Vector2(r, x)), 28);
  const colours: number[] = [];
  for (let i = 0; i < geometry.attributes.position.count; i++) new THREE.Color(section[i % section.length][2]).toArray(colours, 3 * i);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  return geometry.rotateZ(-Math.PI / 2);
}

// The wheelbarrow parked where the space puts it (space.wheelbarrow: {center, yaw}); an empty group if the space has none.
// `terrain` is the drawn ground (ground.js), which the wheel and skids are set down on.
export function buildWheelbarrow(THREE: typeof import('three'), {space, art, terrain}: Pick<SceneOptions, 'space' | 'art'> & {terrain: import('three').Mesh}) {
  const object = new THREE.Group();
  object.name = 'wheelbarrow';
  if (!space.wheelbarrow) return object;
  const mesh = (name: string, geometry: import('three').BufferGeometry, material: import('three').Material) => {
    const part = new THREE.Mesh(geometry, material);
    part.name = name;
    object.add(part);
    return part;
  };
  const paint = new THREE.MeshLambertMaterial({map: art.surfaces.hills, color: new THREE.Color().setScalar(2.9), vertexColors: true, side: THREE.DoubleSide});
  mesh('tray', trayGeometry(THREE), paint);
  const wheel = mesh('wheel', wheelGeometry(THREE), new THREE.MeshLambertMaterial({vertexColors: true}));
  wheel.position.set(...toThree([0, AXLE, RADIUS]));

  const wood = [], iron = [];
  for (const side of [-1, 1]) {
    const shaft = (width: number, y: number, z: number, radius: number) => [side * width, y, z, radius];
    wood.push(tube(THREE, [shaft(.079, AXLE - .045, .20, .026), shaft(.165, -.25, .39, .035),
      shaft(.19, .25, .415, .036), shaft(.26, .71, .59, .032), shaft(.28, .94, .64, .025),
      shaft(.28, .946, .64, .001)], {tile: 1.2}));
    // Each bent iron stand has a short skid on the ground and bolts up to the shaft at both ends.
    iron.push(tube(THREE, [shaft(.155, -.17, .39, .016), shaft(SKID, FOOT - .05, .019, .019),
      shaft(SKID, FOOT + .05, .019, .019), shaft(.193, .34, .45, .016)]));
  }
  for (const y of [-.24, .21]) iron.push(tube(THREE, [[-.19, y, .414, .022], [.19, y, .414, .022]]));
  mesh('stands', mergeGeometries(THREE, iron), new THREE.MeshLambertMaterial({color: 0x61574c}));
  mesh('shafts', mergeGeometries(THREE, wood), new THREE.MeshLambertMaterial({map: art.surfaces.bark, color: new THREE.Color(2.6, 2, 1.45)}));

  // Settle the wheel and both skids onto the ground as it is drawn: the terrain is a 1 m grid, which cuts the corner where the
  // slope changes, so the mesh is asked for its height and terrainHeight only stands in where there is no mesh under a point.
  const {center: [cx, cy], yaw} = space.wheelbarrow;
  const sin = Math.sin(yaw), cos = Math.cos(yaw), ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
  const ground = (x: number, y: number) => {
    const e = cx + x * cos + y * sin, n = cy - x * sin + y * cos;
    if (terrain) { ray.set(new THREE.Vector3(e, 1e3, -n), down); const hit = ray.intersectObject(terrain)[0]; if (hit) return hit.point.y; }
    return terrainHeight(space, e, n);
  };
  const left = ground(-SKID, FOOT), right = ground(SKID, FOOT), front = ground(0, AXLE), back = (left + right) / 2;
  const pitch = Math.atan2(back - front, FOOT - AXLE), roll = Math.atan2(right - left, 2 * SKID);
  object.rotation.set(pitch, -yaw, roll, 'YXZ');
  object.position.set(...toThree([cx, cy, front - AXLE * Math.sin(pitch)]));
  return object;
}
