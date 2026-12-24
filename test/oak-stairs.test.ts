import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {
  straightStair, entranceSteps,
  CLIMB_SIDE, GUARD_SIDE, HEAD_NEWEL_SIDE, NEWEL_CAP_Z, GUARD_BALUSTER_PROFILE,
} from '../public/space/oak-stairs.ts';
import {acornFinial} from '../public/space/oak-lamps.ts';
import {buildOakRooms} from '../public/space/oak-rooms.ts';
import {oakFlights, oakRooms, entrance, FORK} from '../shared/oak-rooms.ts';
import {tube} from '../public/space/geometry.ts';

function captureKit(t: import('node:test').TestContext) {
  const rods: {points:number[][];colour:readonly number[];name:string;sides?:number}[] = [], faces: {origin:readonly number[]; u:readonly number[]; v:readonly number[]; outward:readonly number[]; colour:readonly number[]; name:string}[] = [], sheets: {g:THREE.BufferGeometry; colour:readonly number[];name:string}[] = [], boxes: {x:number;y:number;z:number;w:number;d:number;h:number;colour:readonly number[];name:string}[] = [], acorns: number[][] = [];
  const material = new THREE.MeshBasicMaterial();
  const meshes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  const lit = (g: THREE.BufferGeometry, colour: readonly number[], name: string = 'joinery') => {
    const mesh = new THREE.Mesh(g, material);
    mesh.name = name;
    mesh.userData.colour = colour;
    meshes.push(mesh);
    sheets.push({g, colour, name});
    return mesh;
  };
  const kit = {
    THREE,
    lit,
    face(origin: readonly number[], u: readonly number[], v: readonly number[], outward: readonly number[], colour: readonly number[], name: string = 'joinery') {
      faces.push({origin, u, v, outward, colour, name});
    },
    box(x: number, y: number, z: number, w: number, d: number, h: number, colour: readonly number[], name: string = 'joinery') {
      boxes.push({x, y, z, w, d, h, colour, name});
    },
    rod(points: number[][], colour: readonly number[], name: string = 'joinery', sides: number = 8) {
      const g = tube(THREE, points, {sides});
      lit(g, colour, name);
      rods.push({points, colour, name, sides});
    },
  };
  t.after(() => {
    meshes.forEach(m => m.geometry.dispose());
    material.dispose();
  });
  return {kit, rods, faces, sheets, boxes, acorns};
}

const straightFlights = oakFlights.filter(f => !f.turn);
const vertical = (pts: readonly (readonly number[])[]) => pts.every(p => p[0] === pts[0][0] && p[1] === pts[0][1]);

test('straightStair aligns 17 turned balusters per side to tread centers and clears headroom/apron', t => {
  for (const f of straightFlights) {
    const c = captureKit(t);
    straightStair(c.kit, f, {bare: false, acornFinial: c.acorns && ((k, pos) => { c.acorns.push([...pos]); acornFinial(k, pos); })});

    const steps = f.rises - 1;
    const run = f.length / steps;
    const top = f.base + f.rises * f.rise;

    // No solid stacked-box stair blocks anywhere.
    assert.equal(c.boxes.length, 0, `${f.id} uses carriage/soffit instead of stacked boxes`);

    // Exactly 17 climbing balusters per side (6-sided, vertical at +/-CLIMB_SIDE), centered on treads.
    const climbBalusters = c.rods.filter(r => {
      if (!vertical(r.points) || r.sides !== 6) return false;
      const across = f.ns ? Math.abs(r.points[0][0] - f.x) : Math.abs(r.points[0][1] - f.y);
      return Math.abs(across - CLIMB_SIDE) < 1e-5;
    });
    assert.equal(climbBalusters.length, 2 * steps, `${f.id} has 17 climbing balusters per side`);
    for (const b of climbBalusters) {
      const along = (f.ns ? b.points[0][1] - f.y : b.points[0][0] - f.x) + f.length / 2;
      const treadIdx = Math.round(along / run - .5);
      assert.ok(Math.abs(along - (treadIdx + .5) * run) < 1e-5, `${f.id} baluster centered on tread`);
      const pitch = f.base + (along / f.length) * (top - f.base);
      assert.ok(Math.abs(b.points[0][2] - (pitch + .18)) < 1e-5, `${f.id} baluster starts on stringer cap`);
      assert.ok(Math.abs(required(b.points.at(-1), 'at result')[2] - (pitch + .97)) < 1e-5, `${f.id} baluster reaches handrail`);
      for (const pt of b.points) {
        const inner = CLIMB_SIDE - pt[3];
        const outer = CLIMB_SIDE + pt[3];
        assert.ok(inner > .66, `${f.id} baluster clears +/-0.66 headroom`);
        assert.ok(outer < .75, `${f.id} baluster clears +/-0.75 stairwell apron`);
      }
    }

    // Flush oak nosings sit on 'oak-floor' with top exactly equal to tread height z,
    // and each riser stops 12 mm below z so the front quarter-round is exposed.
    const nosings = c.rods.filter(r => r.name === 'oak-floor');
    assert.equal(nosings.length, steps, `${f.id} has 17 flush oak nosings`);
    assert.equal(c.faces.length, steps, `${f.id} has 17 trimmed risers`);
    for (let i = 0; i < steps; i++) {
      const z = f.base + (i + 1) * f.rise;
      const topZ = nosings[i].points[0][2] + nosings[i].points[0][3];
      assert.ok(Math.abs(topZ - z) < 1e-5, `${f.id} tread ${i + 1} nosing flush with tread top`);
      assert.ok(Math.abs(c.faces[i].origin[2] - (z - .012)) < 1e-5, `${f.id} riser ${i + 1} trimmed for nosing`);
      assert.ok(Math.abs(c.faces[i].v[2] + (f.rise - .012)) < 1e-5, `${f.id} riser ${i + 1} reaches lower tread`);
    }

    // Upper guard balusters bury their full 24 mm rim inside the 0.038 m handrail at z = 1.00.
    const [topH, topR] = required(GUARD_BALUSTER_PROFILE.at(-1), 'top profile');
    assert.ok(topH > .975 && topH < 1.0 && topR <= .024, `${f.id} upper guard baluster seats into handrail`);

    // Climbing handrails stay strictly inside (0.66, 0.75) across.
    const climbRails = c.rods.filter(r => !vertical(r.points) && Math.abs(r.points[0][2] - required(r.points.at(-1), 'at result')[2]) > 2.5);
    assert.ok(climbRails.length >= 6, `${f.id} has moulded climbing rails on both sides`);
    for (const r of climbRails) {
      const across = f.ns ? Math.abs(r.points[0][0] - f.x) : Math.abs(r.points[0][1] - f.y);
      if (Math.abs(across - CLIMB_SIDE) < 1e-5) {
        assert.ok(across - r.points[0][3] > .66, `${f.id} climbing rail clears +/-0.66`);
        assert.ok(across + r.points[0][3] < .75, `${f.id} climbing rail clears +/-0.75 apron`);
      }
    }

    // Upper guard rails stay strictly outside 0.75 (clear of climbing rail) and inside 0.85 return ray.
    const upperSideRails = c.rods.filter(r =>
      !vertical(r.points) &&
      Math.abs(r.points[0][2] - required(r.points.at(-1), 'at result')[2]) < 1e-5 &&
      r.points[0][2] > top &&
      Math.abs((f.ns ? Math.abs(r.points[0][0] - f.x) : Math.abs(r.points[0][1] - f.y)) - GUARD_SIDE) < 1e-5
    );
    assert.equal(upperSideRails.length, 10, `${f.id} has 5-member upper guard stack on both sides`);
    for (const r of upperSideRails) {
      assert.ok(GUARD_SIDE - r.points[0][3] > .75, `${f.id} upper guard clears +/-0.75 climbing zone`);
      assert.ok(GUARD_SIDE - r.points[0][3] < .85, `${f.id} upper guard within 0.85 m return ray`);
    }

    // Acorn finials appear on B–G (4 per flight: 2 foot + 2 head) at exact NEWEL_CAP_Z, omitted on H.
    if (f.id === 'H') {
      assert.equal(c.acorns.length, 0, 'H omits acorn finials');
    } else {
      assert.equal(c.acorns.length, 4, `${f.id} mounts 4 acorn finials in furnished mode`);
      const heights = c.acorns.map(p => p[2]).sort((a, b) => a - b);
      assert.ok(Math.abs(heights[0] - (f.base + NEWEL_CAP_Z)) < 1e-5);
      assert.ok(Math.abs(heights[3] - (top + NEWEL_CAP_Z)) < 1e-5);
    }

    // Head newel block bridges both climbing rail (+/-CLIMB_SIDE) and upper guard (+/-GUARD_SIDE).
    assert.ok(HEAD_NEWEL_SIDE - .078 < CLIMB_SIDE && HEAD_NEWEL_SIDE + .078 > GUARD_SIDE);
  }
});

test('bare straightStair omits acorns and adds zero new material batches', t => {
  const f = straightFlights[0];
  const c = captureKit(t);
  straightStair(c.kit, f, {bare: true, acornFinial: () => { throw new Error('should not call acornFinial in bare mode'); }});
  const batches = new Set(c.sheets.map(s => s.name));
  assert.deepEqual([...batches].sort(), ['joinery', 'oak-floor']);
});

test('entranceSteps adds flush nosings, walnut risers, and wall handrail brackets with zero new batches', t => {
  const hall = required(oakRooms.find(r => r.id === '01'), 'hall');
  const c = captureKit(t);
  let floorCalls = 0;
  entranceSteps(c.kit, hall, entrance, {
    FORK,
    timber: [.74, .54, .39],
    floor() { floorCalls++; },
  });
  assert.equal(floorCalls, 3, 'lower floor plus two lower treads');
  const nosings = c.rods.filter(r => r.name === 'oak-floor');
  assert.equal(nosings.length, entrance.count, 'all three entrance steps have flush oak nosings');
  for (let i = 0; i < entrance.count; i++) {
    const h = entrance.floor + (i + 1) * entrance.rise;
    assert.ok(Math.abs(nosings[i].points[0][2] + nosings[i].points[0][3] - h) < 1e-5);
  }
  // 2 walls × (3 moulded rail rods + 3 rosettes + 3 bracket arms) + 3 gold under-beads + 3 nosings = 24 rods.
  assert.equal(c.rods.length, 24);
  assert.deepEqual([...new Set(c.sheets.map(s => s.name))].sort(), ['joinery', 'oak-floor']);
});

test('bare Old Oak straight stair rooms keep only joinery and oak-floor batches', t => {
  const bare = buildOakRooms(THREE, {bare: true});
  t.after(() => bare.dispose());
  for (const [id, pos] of [['05', [12, -1]], ['13', [-12, -1]], ['10', [5, -13.75]], ['17', [0, 7.9]], ['27', [-10, -2]]] as const) {
    bare.update({surface: id, position: [...pos]});
    const names = new Set(bare.scene.children.filter(m => m.userData.room === id).map(m => m.name));
    assert.ok(!names.has('bronze'), `bare room ${id} adds no bronze batch`);
    assert.ok(names.has('joinery') && names.has('oak-floor'), `bare room ${id} keeps joinery and oak-floor`);
  }
});
