import {meshOf} from './mesh.ts';
import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {ceilingHeight} from '../shared/interior.ts';
import {LAKESIDE_SPACE} from '../shared/lakeside-space.ts';
import {LAKESIDE_DRESSING} from '../shared/lakeside-dressing.ts';
import {viewOpenings} from '../shared/window-views.ts';
import {footprint} from '../shared/furniture.ts';
import {buildInterior} from '../public/space/interior/index.ts';
import {DOOR_FRAME, doorFrameSpecs} from '../public/space/interior/door-frames.ts';
import {TRIM, trimRuns} from '../public/space/interior/trim.ts';
import {stubArt} from './stub-art.ts';

const openings = viewOpenings(I, LAKESIDE_SPACE, LAKESIDE_DRESSING);
const build = (interior = I, extra = {}) => buildInterior(THREE, {interior, art: stubArt(), openings, ...extra});
const near = (a: number, b: number, eps: number = 1e-6) => Math.abs(a - b) < eps;

test('doorFrameSpecs covers all 17 internal openings (12 standard, 5 cased) plus the front door', () => {
  const specs = doorFrameSpecs(I);
  assert.equal(specs.length, I.openings.length + 1);
  const standard = specs.filter(s => s.kind === 'standard');
  const cased = specs.filter(s => s.kind === 'cased');
  const front = specs.filter(s => s.kind === 'front');
  assert.equal(standard.length, 12, '12 standard 1 m room doorways');
  assert.equal(cased.length, 5, '5 wide cased room passages');
  assert.equal(front.length, 1, '1 front entrance door');

  for (const s of standard) {
    assert.equal(s.sides.length, 2, `${s.id} framed on both room sides`);
    assert.equal(s.hasStop, true, `${s.id} has centered door-stop strip`);
    assert.ok(s.stopSpan && near(s.stopSpan[1] - s.stopSpan[0], DOOR_FRAME.stopWidth));
    const clearW = (s.span[1] - s.span[0]) - 2 * (s.jambThick + DOOR_FRAME.stopDepth);
    assert.ok(clearW >= .93, `${s.id} clear width ${clearW} >= 0.93 m`);
  }
  for (const s of cased) {
    assert.equal(s.sides.length, 2, `${s.id} cased on both room sides`);
    assert.equal(s.hasStop, false, `${s.id} has no door-stop strip`);
    assert.equal(s.stopSpan, null);
  }
  const f = front[0];
  assert.equal(f.sides.length, 1);
  assert.equal(required(f.sides[0], 'f.sides[0]').room, 'hall');
  assert.equal(f.hasStop, true);
  assert.ok(f.jambSpan[0] > -I.wall / 2 + 1e-4, 'front jamb clears pane-door at d = -wall/2');
  assert.ok(required(f.stopSpan, 'f.stopSpan')[1] <= -DOOR_FRAME.frontLeafClear + 1e-9, 'front door stop clears shut door leaf at d >= 0');
});

test('built door-frames mesh carries finite unit-normal lit wood geometry within ceiling and blueprint bounds', () => {
  const built = build(), {scene, dispose} = built;
  const df = meshOf(scene.getObjectByName('door-frames'));
  const frames = meshOf(scene.getObjectByName('frames'));
  const trim = meshOf(scene.getObjectByName('trim'));
  assert.ok(df && df.isMesh, 'door-frames mesh built');
  assert.equal(df.material, frames.material, 'door-frames shares made.wood with frames');
  assert.equal(df.material, trim.material, 'door-frames shares made.wood with trim');

  for (const attr of ['position', 'normal', 'uv', 'color', 'light', 'spill']) {
    const a = df.geometry.getAttribute(attr);
    assert.ok(a && a.count > 2000 && [...a.array].every(Number.isFinite), `finite ${attr}`);
  }
  const pos = df.geometry.getAttribute('position'), nrm = df.geometry.getAttribute('normal');
  const lightAttr = df.geometry.getAttribute('light');
  let clippedLinen = 0;
  for (let i = 0; i < pos.count; i++) {
    const a = pos.getX(i), d = -pos.getZ(i), z = pos.getY(i);
    assert.ok(a >= -.01 && a <= I.size[0] + .01 && d >= -I.wall / 2 && d <= I.size[1] + .01 && z >= -1e-6, `vertex ${i} in blueprint: [${a}, ${d}, ${z}]`);
    const floor = z >= I.floorRise - 1e-4 ? 1 : 0;
    const maxZ = floor * I.floorRise + ceilingHeight(I, floor, Math.max(0, Math.min(I.size[1], d)));
    assert.ok(z <= maxZ + 1e-5, `vertex ${i} z=${z} stays under floor-${floor} ceiling ${maxZ} at d=${d}`);
    if (floor === 1 && Math.abs(a - 15) <= .12 && d > 11.05 && z > 5.09) clippedLinen++;

    const len = Math.hypot(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
    assert.ok(Math.abs(len - 1) < 1e-3, `vertex ${i} has unit normal (len=${len})`);
    assert.notEqual(lightAttr.getW(i), -1, `vertex ${i} weighed in a valid room`);
  }
  assert.ok(clippedLinen >= 8, `bath-upper-linen high-d casing scribes cleanly under the sloped ceiling (${clippedLinen} vertices)`);

  // Flat-light fallback switches door-frames to Lambert matching frames and trim.
  built.fallBack();
  assert.ok(df.material.isMeshLambertMaterial, 'fallBack switches door-frames to Lambert');
  assert.equal(df.material, frames.material, 'fallBack keeps door-frames sharing flat.wood with frames');
  dispose();
});

test('door-frames leave every opening passage clear while framing jambs, casings, and standard door stops', () => {
  const {scene, dispose} = build();
  const df = meshOf(scene.getObjectByName('door-frames'));
  const ray = new THREE.Raycaster();
  const hits = (from: readonly number[], to: readonly number[]) => {
    const a = new THREE.Vector3(from[0], from[2], -from[1]), b = new THREE.Vector3(to[0], to[2], -to[1]);
    ray.set(a, b.clone().sub(a).normalize()); ray.far = a.distanceTo(b);
    return ray.intersectObject(df).length;
  };
  const savedSide = df.material.side;
  df.material.side = THREE.DoubleSide;

  for (const s of doorFrameSpecs(I)) {
    const mid = (s.span[0] + s.span[1]) / 2, zMid = s.z0 + 1.2;
    const pt = (ac: number, al: number, z: number) => s.line === 'a' ? [ac, al, z] : [al, ac, z];
    // Center passage is completely unobstructed at walking height and baseboard height.
    assert.equal(hits(pt(s.at - .4, mid, zMid), pt(s.at + .4, mid, zMid)), 0, `${s.id} center clear at mid height`);
    assert.equal(hits(pt(s.at - .4, mid, s.z0 + .05), pt(s.at + .4, mid, s.z0 + .05)), 0, `${s.id} center clear at floor`);

    // Jamb liner sits inside both vertical edges and head of the rough opening.
    assert.ok(hits(pt(s.at, mid, zMid), pt(s.at, s.span[0] - .02, zMid)) > 0, `${s.id} low jamb hit`);
    assert.ok(hits(pt(s.at, mid, zMid), pt(s.at, s.span[1] + .02, zMid)) > 0, `${s.id} high jamb hit`);
    assert.ok(hits(pt(s.at, mid, zMid), pt(s.at, mid, s.z1 + .02)) > 0, `${s.id} head jamb hit`);

    // Door-stop strip presence matches standard/front vs wide cased openings.
    const stopCheck = s.span[0] + s.jambThick + DOOR_FRAME.stopDepth * .5;
    const stopAcross = s.kind === 'front' ? (required(s.stopSpan, 's.stopSpan')[0] + required(s.stopSpan, 's.stopSpan')[1]) / 2 : s.at;
    const stopHits = hits(pt(stopAcross - .05, stopCheck, zMid), pt(stopAcross + .05, stopCheck, zMid));
    if (s.hasStop) assert.ok(stopHits > 0, `${s.id} has door-stop strip`);
    else assert.equal(stopHits, 0, `${s.id} wide cased opening has no door-stop strip`);

    // Mitered casing stands proud on every room side around both legs and the header.
    for (const side of s.sides) {
      const fromOut = required(side, 'side').wallOff + required(side, 'side').outwardSign * .2;
      const toWall = required(side, 'side').wallOff - required(side, 'side').outwardSign * .01;
      assert.ok(hits(pt(fromOut, s.span[0] - .04, zMid), pt(toWall, s.span[0] - .04, zMid)) > 0, `${s.id} (${required(side, 'side').room}) low casing hit`);
      assert.ok(hits(pt(fromOut, s.span[1] + .04, zMid), pt(toWall, s.span[1] + .04, zMid)) > 0, `${s.id} (${required(side, 'side').room}) high casing hit`);
      assert.ok(hits(pt(fromOut, mid, s.z1 + .04), pt(toWall, mid, s.z1 + .04)) > 0, `${s.id} (${required(side, 'side').room}) header casing hit`);
    }
  }
  df.material.side = savedSide;
  dispose();
});

test('door casings clear nearby wall-flush furniture and mate flush with floor-level baseboards', () => {
  const built = build(), {scene, dispose} = built;
  const pos = meshOf(scene.getObjectByName('door-frames')).geometry.getAttribute('position');
  const nearbyIds = ['dresser', 'nook-shelves-west', 'nook-shelves-east', 'sink-unit', 'umbrella-stand'];
  const boxes = nearbyIds.map(id => {
    const e = required(I.furniture.find(x => x.id === id), 'e');
    const f = required(footprint(e), 'f');
    const floor = required(I.rooms.find(r => r.id === e.room), 'rooms entry').floor;
    return {id, floor, a: f.a, d: f.d};
  });
  for (let i = 0; i < pos.count; i++) {
    const a = pos.getX(i), d = -pos.getZ(i), z = pos.getY(i);
    const floor = z >= I.floorRise - 1e-4 ? 1 : 0;
    for (const b of boxes) {
      if (b.floor !== floor) continue;
      const inside = a > b.a[0] + 1e-4 && a < b.a[1] - 1e-4 && d > b.d[0] + 1e-4 && d < b.d[1] - 1e-4;
      assert.ok(!inside, `door-frames vertex [${a}, ${d}, ${z}] must not intrude into ${b.id}`);
    }
  }

  // Baseboards sit strictly behind casing depth (TRIM.depth < casingDepth) and meet every casing outer edge flush.
  assert.ok(DOOR_FRAME.casingDepth - DOOR_FRAME.casingChamfer >= TRIM.depth - 1e-9,
    'casing flat outer side covers full baseboard depth with no overhang');
  const runs = trimRuns(I), half = I.wall / 2, cw = DOOR_FRAME.casingWidth;
  for (const o of I.openings) {
    for (const r of runs.filter(s => s.floor === o.floor && s.axis === o.line && near(Math.abs(s.wallOff - o.at), half))) {
      assert.ok(r.hi <= o.span[0] - cw + 1e-6 || r.lo >= o.span[1] + cw - 1e-6,
        `baseboard ${JSON.stringify(r)} stops outside ${o.id} casing`);
    }
  }
  dispose();
});

test('front door leaf never intersects door-frames (jambs, stop, or hall casing) throughout its full swing', () => {
  const {scene, setDoor, dispose} = build();
  const df = meshOf(scene.getObjectByName('door-frames'));
  const leaf = meshOf(scene.getObjectByName('door-leaf'));
  assert.ok(df && leaf);
  leaf.geometry.computeBoundingBox();
  const leafLocalBox = required(leaf.geometry.boundingBox, 'door leaf bounds').clone();
  const pos = df.geometry.getAttribute('position'), idx = required(df.geometry.index, 'frame indices');
  const tri = new THREE.Triangle(), inv = new THREE.Matrix4();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();

  // Collect all door-frames triangles near the front doorway once.
  const frontTris = [];
  for (let i = 0; i < idx.count; i += 3) {
    a.fromBufferAttribute(pos, idx.getX(i));
    b.fromBufferAttribute(pos, idx.getX(i + 1));
    c.fromBufferAttribute(pos, idx.getX(i + 2));
    if (Math.min(a.x, b.x, c.x) > 9.8 || Math.max(a.x, b.x, c.x) < 8.2) continue;
    if (Math.min(-a.z, -b.z, -c.z) > 1.2 || Math.min(a.y, b.y, c.y) > 2.5) continue;
    frontTris.push([a.clone(), b.clone(), c.clone()]);
  }
  assert.ok(frontTris.length > 50, `found front doorway triangles (${frontTris.length})`);

  for (let step = 0; step <= 20; step++) {
    const open = step / 20;
    setDoor(open);
    leaf.updateMatrixWorld(true);
    inv.copy(leaf.matrixWorld).invert();
    for (const [p0, p1, p2] of frontTris) {
      tri.set(p0.clone().applyMatrix4(inv), p1.clone().applyMatrix4(inv), p2.clone().applyMatrix4(inv));
      assert.equal(leafLocalBox.intersectsTriangle(tri), false, `front door leaf intersects door-frames at open=${open.toFixed(2)}`);
    }
  }
  dispose();
});

test('ridge-crossing and low-ceiling upper-floor openings clip cleanly without exceeding ceilingHeight', () => {
  const synthetic = {
    ...I,
    // Peak ceiling 2.15 m (< doorHead + casingWidth = 2.18 m) and 2.129 m at d = 5.5 / 6.5 (> doorHead = 2.10 m):
    // exercises both a ridge-crossing header clip and a fully-clipped top bevel (clippedHeaderBands returning []).
    eaveCeiling: 1.9,
    ridgeCeiling: 2.15,
    openings: [
      ...I.openings.filter(o => o.floor === 0),
      {id: 'landing-bedroom-2-ridge', floor: 1, rooms: ['landing', 'bedroom-2'], line: 'a' as const, at: 7, span: [5.5, 6.5]},
    ],
  };
  const {scene, dispose} = build(synthetic);
  const df = meshOf(scene.getObjectByName('door-frames'));
  const pos = df.geometry.getAttribute('position'), nrm = df.geometry.getAttribute('normal');
  let ridgeVerts = 0;
  for (let i = 0; i < pos.count; i++) {
    const a = pos.getX(i), d = -pos.getZ(i), z = pos.getY(i);
    assert.ok(Number.isFinite(a) && Number.isFinite(d) && Number.isFinite(z));
    const floor = z >= synthetic.floorRise - 1e-4 ? 1 : 0;
    const maxZ = floor * synthetic.floorRise + ceilingHeight(synthetic, floor, Math.max(0, Math.min(synthetic.size[1], d)));
    assert.ok(z <= maxZ + 1e-5, `synthetic vertex ${i} z=${z} exceeds floor-${floor} ceiling ${maxZ} at d=${d}`);
    const len = Math.hypot(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
    assert.ok(Math.abs(len - 1) < 1e-3, `synthetic vertex ${i} unit normal (${len})`);
    if (floor === 1 && Math.abs(a - 7) <= .12 && d >= 5.4 && d <= 6.6) ridgeVerts++;
  }
  assert.ok(ridgeVerts >= 20, `ridge-crossing opening built cleanly (${ridgeVerts} vertices)`);
  dispose();
});
