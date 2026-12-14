import {LAKESIDE_TREEHOUSE} from '../../../shared/lakeside-treehouse.js';
import {OAK_BASE, OAK_OUT, OAK_POSTS, oakGrade, oakLanding, oakPoint} from '../../../shared/treehouse.js';
import {mergeGeometries, sheet, toThree, tube} from '../geometry.js';

// A01. The small weatherboard hood fits between the two living branches. No part
// of the larger hall is in the yard, even when both pairs of leaves fold back.
export function buildTreehouse(THREE, {art}) {
  const {rises, rise, rail, width, landing} = LAKESIDE_TREEHOUSE.exterior;
  const object = new THREE.Group();
  object.name = 'treehouse';
  const wood = new THREE.MeshLambertMaterial({map: art.surfaces.bark, side: THREE.DoubleSide, vertexColors: true});
  const mesh = (name, pieces, material = wood) => {
    const geometry = mergeGeometries(THREE, pieces);
    pieces.forEach(g => g.dispose());
    const m = new THREE.Mesh(geometry, material);
    m.name = name;
    object.add(m);
    return m;
  };
  const face = (fn, tint, settings) => sheet(THREE, fn, {colour: () => tint, tile: 1.75, ...settings});
  const pieces = [], steps = [], landingBoards = [];
  const rod = (points, radius, tint = [1, .83, .66]) => {
    const g = tube(THREE, points.map(p => [...p, radius]), {sides: 7, tile: 2});
    const a = g.getAttribute('color');
    for (let i = 0; i < a.count; i++) a.setXYZ(i, ...tint);
    pieces.push(g);
  };
  const warm = [1.65, 1.32, 1.01], shadow = [.58, .48, .4], honey = [2.5, 1.94, 1.23];
  const h = rises * rise, half = width / 2, post = half + .05;
  const stair = (step, side, z) => [...oakPoint(step, side), OAK_BASE + z];
  const atDoor = (x, d, z) => [...oakLanding(d, x), OAK_BASE + h + z];
  // Four triangles per tread (top then riser) give oakPick the exact tread number.
  for (let i = 0; i < rises; i++) {
    const top = (i + 1) * rise, board = i === 6 ? honey : i % 2 ? warm : [1.42, 1.17, .9];
    steps.push(face((u, v) => stair(i + v, (u - .5) * width, top), board),
      face((u, v) => stair(i, (u - .5) * width, top + (v - 1) * rise), shadow));
    pieces.push(face((u, v) => stair(i + v, (u - .5) * width, (i + v) * rise - .06), shadow));
    rod([stair(i + .01, -half, top), stair(i + .01, half, top)], .013, honey);
    for (const sign of [-1, 1]) {
      pieces.push(face((u, v) => stair(i + u, sign * half, top - (1 - v) * ((1 - u) * rise + .06)), shadow));
    }
  }
  mesh('oak-stair', steps);
  for (let i = 0; i < 6; i++) {
    landingBoards.push(face((u, v) => atDoor((u - .5) * width, (i + v) * landing / 6, 0), i % 2 ? warm : honey));
  }
  mesh('oak-landing', landingBoards);
  pieces.push(face((u, v) => atDoor((u - .5) * width, v * landing, -.12), shadow));
  for (const sign of [-1, 1]) {
    const x = sign * post;
    pieces.push(face((u, v) => atDoor(sign * half, u * landing, -.12 * v), shadow));
    const path = z => Array.from({length: rises + 1}, (_, i) => stair(i, x, i * rise + z)).concat([atDoor(x, .09, z)]);
    rod(path(rail), .042, honey);
    rod(path(.5), .023, warm);
    rod(path(.01), .05);
    for (let i = 0; i <= rises; i++) {
      rod([stair(i, x, i * rise), stair(i, x, i * rise + rail)], i % 4 ? .022 : .046);
    }
    for (const d of [.09, .56]) rod([atDoor(x, d, -.1), atDoor(x, d, rail)], .04);
  }
  for (const {step, position} of OAK_POSTS) {
    rod([[...position, OAK_BASE - .25], [...position, OAK_BASE + step * rise]], .09);
    for (const dir of [-1, 1]) {
      rod([[...position, OAK_BASE + step * rise - .65], stair(step + dir * 2, -.6, (step + dir * 2) * rise - .06)], .054);
    }
  }
  // The hood narrows around the fork. Inset posts and a transom frame the doorway.
  const front = [...OAK_OUT, 0], eave = 2.94;
  for (const sign of [-1, 1]) {
    rod([atDoor(sign * .66, .07, -.1), atDoor(sign * .66, .07, eave)], .061, warm);
    // Narrow behind the folded leaves, leaving the hinges and the jamb clear.
    for (let i = 0; i < 12; i++) {
      const z = v => -.12 + (eave + .12) * (i + v) / 12;
      const tint = i % 2 === 0 ? warm : [1.3, 1.04, .88];
      pieces.push(face((u, v) => atDoor(sign * (.68 - .06 * u), .08 - .4 * u, z(v)), tint),
        face((u, v) => atDoor(sign * (.62 - .29 * u), -.32 - .32 * u, z(v)), tint));
    }
    pieces.push(face((u, v) => atDoor(sign * .6, .08 - .4 * u, v * 2.2), shadow));
    pieces.push(face((u, v) => atDoor(sign * (.79 - .12 * u) * (1 - v), .25 - .57 * u, eave + .34 * v), warm),
      face((u, v) => atDoor(sign * (.67 - .35 * u) * (1 - v), -.32 - .38 * u, eave + .34 * v), warm));
    rod([atDoor(sign * .76, .23, eave), atDoor(0, .23, eave + .34)], .046, honey);
  }
  for (const z of [0, 2.2]) {
    pieces.push(face((u, v) => atDoor((u - .5) * width, .08 - .4 * v, z), shadow));
  }
  pieces.push(face((u, v) => atDoor((u - .5) * .66, -.64, -.12 + (eave + .12) * v), shadow),
    face((u, v) => atDoor((u - .5) * (1.36 - .7 * v), .08 - .72 * v, -.12), shadow),
    face((u, v) => atDoor((u - .5) * 1.36, .08, 2.2 + v * (eave - 2.2)), warm, {outward: front}));
  for (const [d, span] of [[.08, 1.36], [-.64, .66]]) {
    pieces.push(face((u, v) => atDoor((u - .5) * span * (1 - v), d, eave + v * .34), warm));
  }
  rod([atDoor(-.67, .09, 2.26), atDoor(.67, .09, 2.26)], .055, honey);
  const ring = Array.from({length: 25}, (_, i) => atDoor(.245 * Math.cos(i * Math.PI / 12), .124, 2.61 + .245 * Math.sin(i * Math.PI / 12)));
  rod(ring, .033, honey);
  rod([ring[0], ring[12]], .019);
  rod([ring[6], ring[18]], .019);
  mesh('oak-rails', pieces);

  // Light in the round window and on the sill is painted, with no new scene light.
  const glow = new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide});
  mesh('oak-jamb', [face((s, t) => atDoor((s - .5) * width, -.32, t * 2.2), warm,
    {ns: 8, nt: 8, colour: p => {
      const k = Math.max(.04, 1 - Math.abs(p[2] - OAK_BASE - h - 1.25) * .8);
      return [.26 * k, .11 * k, .045 * k];
    }}),
    face((s, t) => atDoor(.237 * t * Math.cos(2 * Math.PI * s), .1, 2.61 + .237 * t * Math.sin(2 * Math.PI * s)), [1, .65, .32], {ns: 24})], glow);
  const leaves = Array.from({length: 4}, (_, i) => face((s, t) => atDoor((i + s - 2) * .3, 0, t * 2.2), warm,
    {outward: front, uvAt: p => [(.6 + (atDoor(0, 0, 0)[0] - p[0]) / OAK_OUT[1]) / 1.2, (p[2] - OAK_BASE - h) / 2.2]}));
  const door = mesh('oak-door', leaves, new THREE.MeshLambertMaterial({map: art.panels.door, side: THREE.DoubleSide}));
  let last = 0;
  function setDoor(open) {
    if (open === last) return;
    last = open;
    const angle = open * 1.5, a = door.geometry.getAttribute('position');
    for (let i = 0; i < a.count; i++) {
      const k = Math.floor(i / 4) + i % 2, sign = i < 8 ? -1 : 1;
      const x = sign * (.6 - (2 - Math.abs(k - 2)) * .3 * Math.cos(angle));
      a.setXYZ(i, ...toThree(atDoor(x, k % 2 ? -.3 * Math.sin(angle) : 0, i % 4 < 2 ? 0 : 2.2)));
    }
    a.needsUpdate = true;
    door.geometry.computeVertexNormals();
    door.geometry.computeBoundingSphere();
  }
  return {object, setDoor, dispose() {
    object.children.forEach(m => m.geometry.dispose());
    for (const m of new Set(object.children.map(o => o.material))) m.dispose();
  }};
}

// Change only the vertices of the graded patch. Return a restorer for teardown.
export function gradeApproach(terrain) {
  const a = terrain.geometry.getAttribute('position'), original = [], [x] = oakPoint(0);
  for (let i = 0; i < a.count; i++) {
    if (Math.abs(a.getX(i) - x) > 3) continue;
    const z = a.getY(i), graded = oakGrade(a.getX(i), -a.getZ(i), z);
    if (z !== graded) { original.push([i, z]); a.setY(i, graded); }
  }
  a.needsUpdate = true;
  return () => {
    for (const [i, z] of original) a.setY(i, z);
    a.needsUpdate = true;
  };
}

// Prune only leaf cards intruding on the landing. Even the transparent parts of
// a card intercept a tap. Keep card indices stable for the oak's wind and clump data.
export function clearLanding(THREE, oak) {
  const {index, attributes: {position}} = oak.getObjectByName('leaves').geometry;
  const [x, y] = oakLanding(0), [u, v] = OAK_OUT, saved = [];
  for (let i = 0; i < position.count; i += 4) {
    let left = Infinity, right = -Infinity, near = Infinity, far = -Infinity, bottom = Infinity, top = -Infinity;
    for (let j = i; j < i + 4; j++) {
      const dx = position.getX(j) - x, dy = -position.getZ(j) - y;
      const lateral = dy * u - dx * v, d = dx * u + dy * v, z = position.getY(j) - OAK_BASE;
      left = Math.min(left, lateral); right = Math.max(right, lateral);
      near = Math.min(near, d); far = Math.max(far, d);
      bottom = Math.min(bottom, z); top = Math.max(top, z);
    }
    if (left > .78 || right < -.78 || near > 1.8 || far < -.35 || top < 3.45 || bottom > 6.55) continue;
    const k = i / 4 * 6;
    saved.push([k, index.array.slice(k, k + 6)]);
    index.array.fill(i, k, k + 6);
  }
  index.needsUpdate = true;
  // A decorative twig can cross the landing even when both ends are outside.
  // Test its triangles in door coordinates, never the branches used by the bird.
  const wood = oak.getObjectByName('limbs').geometry, pos = wood.attributes.position;
  const envelope = new THREE.Box3(new THREE.Vector3(-.62, -.32, 3.5), new THREE.Vector3(.62, 1.3, 5.85));
  const triangle = new THREE.Triangle(), cut = [];
  const local = (k, point) => {
    const i = wood.index.getX(k), dx = pos.getX(i) - x, dy = -pos.getZ(i) - y;
    point.set(dy * u - dx * v, dx * u + dy * v, pos.getY(i) - OAK_BASE);
  };
  for (const {first, count} of wood.userData.twigs) {
    for (let k = first; k < first + count; k += 3) {
      local(k, triangle.a); local(k + 1, triangle.b); local(k + 2, triangle.c);
      if (!envelope.intersectsTriangle(triangle)) continue;
      cut.push([first, wood.index.array.slice(first, first + count)]);
      wood.index.array.fill(wood.index.getX(first), first, first + count);
      break;
    }
  }
  wood.index.needsUpdate = true;
  return () => {
    for (const [k, twig] of cut) wood.index.array.set(twig, k);
    wood.index.needsUpdate = true;
    for (const [k, card] of saved) index.array.set(card, k);
    index.needsUpdate = true;
  };
}
