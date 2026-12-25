import {meshOf} from './mesh.ts';
import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {LAKESIDE_SPACE as S} from '../shared/lakeside-space.ts';
import {LAKESIDE_DRESSING as D, oakPlan} from '../shared/lakeside-dressing.ts';
import {woodClearance, woodDistance, lifeLayout, birdPlace} from '../shared/lakeside-life.ts';
import {OAK_DOOR, OAK_OUT, OAK_BASE, oakPoint, oakLanding, oakValid, oakGlideClear, oakStep} from '../shared/treehouse.ts';
import {stepOak, oakEye} from '../shared/walker.ts';
import {oakPick, oakRoute} from '../public/space/oak-tap.ts';
import {tapInput} from '../public/space/tap-walk.ts';
import {buildTreehouse} from '../public/space/scene/treehouse.ts';
import {buildScene} from '../public/space/scene/index.ts';
import {terrainHeight} from '../shared/space.ts';
import {catmullRom} from '../shared/world.ts';
import {stubArt} from './stub-art.ts';

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < .00051, [a, b].join(' vs '));
const yard = (position: number[], surface?: string) => ({place: 'yard', position, surface, yaw: 0, pitch: -.2});
const foot = oakPoint(0), approach = foot.map((v, i) => v - .4 * OAK_OUT[i]);
test('A01 bearings, grade, run and rise are measured along the walking line', () => {
  const checks = [[OAK_DOOR, 3.433, 6.424], [oakPoint(20), 2.852, 7.474], [oakPoint(10), 3.497, 9.724], [foot, 5.747, 9.079]] as const;
  for (const [[x, y], a, b] of checks) { near(x, a); near(y, b); }
  near(oakEye(S, yard(foot))[2], OAK_BASE + 1.6);
  near(oakEye(S, yard(oakLanding(.5), 'landing'))[2], OAK_BASE + 5.2);
  let run = 0;
  for (let i = 0; i <= 200; i++) {
    const p = oakPoint(i / 10);
    near(oakStep(p), i / 10);
    near(oakEye(S, yard(p, 'stair'))[2], OAK_BASE + .018 * i + 1.6);
    if (i) run += Math.hypot(...oakPoint((i - 1) / 10).map((v, k) => v - p[k]));
  }
  near(run, 5.2);
});
test('both edges and the walking line have 2.20 m clear above the deck and graded foot', () => {
  const plan = oakPlan(S, D);
  for (const side of [-.6, 0, .6]) {
    const clear = (p: readonly number[], z: number) => assert.ok(woodClearance(plan, [...p, z], [...p, z + 2.2]) > .1, p.join(','));
    for (let i = 0; i <= 80; i++) clear(oakPoint(i / 4, side), OAK_BASE + Math.ceil(i / 4) * .18);
    for (let i = 0; i <= 12; i++) clear(oakLanding(i / 10, side), OAK_BASE + 3.6);
    const p = oakPoint(0, side);
    for (let i = 0; i <= 12; i++) clear(p.map((v, k) => v - OAK_OUT[k] * i / 10), OAK_BASE);
  }
});
test('grass stays usable beneath high treads but cannot connect directly to them or cross a support', () => {
  assert.ok(oakValid(S, yard(oakPoint(18))));
  assert.ok(oakValid(S, yard(oakPoint(18), 'stair')));
  assert.ok(!oakValid(S, yard(oakPoint(5))));
  assert.ok(!oakValid(S, yard(oakPoint(3), 'landing')));
  assert.ok(!oakGlideClear(S, approach, oakPoint(3)));
  const s = stepOak(S, yard(oakPoint(18)), {forward: 1, fast: true}, .1);
  assert.equal(Reflect.get(s, 'surface'), undefined);
  for (const sign of [-1, 1]) {
    const p = oakPoint(10, sign * .4), target = oakPoint(10, sign * 2);
    let state: ReturnType<typeof stepOak> = {...yard(p, 'stair'), yaw: Math.atan2(target[0] - p[0], target[1] - p[1])};
    for (let i = 0; i < 8; i++) state = stepOak(S, state, {forward: 1, fast: true}, .1);
    assert.ok(oakValid(S, state));
    assert.equal(Reflect.get(state, "surface"), 'stair');
  }
});

test('the rails and nosings leave all twenty treads pickable from both edges and the centre', () => {
  const art=stubArt(), house=buildTreehouse(THREE,{art});
  const {object}=house, treads=required(object.getObjectByName('oak-stair'), 'treads');
  assert.equal(required(meshOf(treads).geometry.index,'tread indices').count,20*4*3);
  assert.notEqual(meshOf(treads).material.map,meshOf(object.getObjectByName('oak-rails')).material.map);
  for(let i=0;i<20;i++) for(const offset of [-.44,0,.44]) {
    const [x,y]=oakPoint(i+.5,offset);
    const ray=new THREE.Raycaster(new THREE.Vector3(x,OAK_BASE+(i+1)*.18+1.6,-y),new THREE.Vector3(0,-1,0));
    const hit=ray.intersectObject(object)[0];
    assert.equal(hit.object,treads,'step '+i);
    assert.deepEqual(oakPick(hit),{point:oakPoint(i+.5),surface:'stair'});
  }
  house.dispose();
  art.dispose();
});
test('a tap follows every tread in either direction, including reversal and a fast, backwards descent', () => {
  const door = {point: oakLanding(.34), surface: 'landing'};
  const travel = (initial: import('../shared/walker.ts').Pose, to: import('../public/space/tap-walk.ts').Destination, backwards?: boolean) => {
    const points = oakRoute({state: initial, space: S}, to, (_s, _a, b) => [b]);
    assert.ok(points);
    let s = initial;
    const visited = new Set();
    for (let i = 0; i < 250; i++) {
      const input = tapInput({points}, s, .05);
      if (!input) break;
      if (backwards) {
        s.yaw += Math.atan2(required(input.strafe, 'input.strafe'), required(input.forward, 'input.forward')) + Math.PI;
        input.forward = -Math.min(.58, Math.hypot(required(input.forward, 'input.forward'), required(input.strafe, 'input.strafe')) * 1.4 / 2.4);
        Object.assign(input, {fast: true});
        input.strafe = 0;
      }
      s = stepOak(S, s, input, .05);
      assert.equal(s.pitch, -.2);
      assert.ok(oakValid(S, s));
      if (s.surface === 'stair') visited.add(Math.ceil(oakStep(s.position)));
    }
    assert.equal(s.surface, to.surface);
    assert.ok(Math.hypot(...s.position.map((v, k) => v - to.point[k])) < .04);
    return {s, visited};
  };
  const up = travel(yard(approach), door);
  const down = travel(up.s, {point: approach}, true);
  for (let i = 1; i <= 20; i++) assert.ok(up.visited.has(i) && down.visited.has(i), 'tread ' + i);
  const midway = travel(down.s, {point: oakPoint(10), surface: 'stair'});
  travel(midway.s, {point: approach});
});

test('A01 joinery clears living wood and the oak flights, with the folding door at every angle', () => {
  const plan = oakPlan(S, D), bird = lifeLayout().bird;
  const house = buildTreehouse(THREE, {art: stubArt()});
  const sweep = (node: THREE.Object3D) => {
    const m = meshOf(node);
    const a = m.geometry.getAttribute('position');
    for (let i = 0; i < a.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld);
      const p = [v.x, -v.z, v.y];
      assert.ok(woodDistance(plan, p) > .005, [m.name, ...p].join(', '));
      for (const {point} of Object.values<{point: number[]}>(bird.locations)) assert.ok(Math.hypot(...p.map((x, j) => x - point[j])) > 1);
    }
  };
  house.object.updateMatrixWorld(true);
  house.object.children.forEach(sweep);
  for (let i = 0; i <= 12; i++) {
    house.setDoor(i / 12);
    house.object.updateMatrixWorld(true);
    sweep(required(house.object.getObjectByName('oak-door'), 'scene object'));
  }
  // Each cubic Bézier is contained in its control polygon. Every control
  // point must remain south of the full exterior, with room for the wings.
  const south = -new THREE.Box3().setFromObject(house.object).max.z;
  for (const {points} of Object.values<{points: number[][]}>(bird.routes)) for (const [, y] of points) assert.ok(y + .25 < south);
  for (let j = 0; j <= 300; j++) for (const leg of [0, 4]) {
    assert.ok(catmullRom(bird.forage.points, leg + j / 100)[1] + .25 < south);
  }
  const treads = required(house.object.getObjectByName('oak-stair'), 'treads');
  for (let i = 0; i < 20; i++) {
    const p = oakPoint(i + .5);
    const ray = new THREE.Raycaster(new THREE.Vector3(p[0], 8, -p[1]), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(treads)[0];
    near(hit.point.y, OAK_BASE + (i + 1) * .18);
    assert.deepEqual(oakPick(hit), {point: p, surface: 'stair'});
  }
  assert.equal(oakPick({object: required(house.object.getObjectByName('oak-rails'), 'rails')}), null);
  house.dispose();
});

test('the built shoots clear all five Nest Hide views and both flight approaches', () => {
  const scene = buildScene(THREE, {space: S, dressing: D, art: stubArt(), treehouse: true});
  const wood=required(scene.parts.oak.getObjectByName('limbs'), 'wood'), g=meshOf(wood).geometry;
  const layout=lifeLayout(), [nx,ny,nz]=layout.bird.locations.nest.point;
  const rim=new THREE.Vector3(nx,nz+.1,-ny);
  for(const dx of [-.9,-.5,0,.5,.9]) {
    const from=new THREE.Vector3(nx+dx,nz+.55,-ny-1.5);
    const ray=new THREE.Raycaster(from,rim.clone().sub(from).normalize(),0,from.distanceTo(rim));
    assert.equal(ray.intersectObject(wood).length,0,'Nest Hide offset '+dx);
  }
  // The layout checks the authored limbs. Sample the decorative twigs
  // against the same 7 cm body height and 45 mm clearance as life-layout.
  const index=required(g.index,'twig indices');
  const vertex=(i: number)=>new THREE.Vector3().fromBufferAttribute(g.attributes.position,index.getX(i));
  const triangles=[], closest=new THREE.Vector3();
  for (const {first,count} of g.userData.twigs) {
    for (let i=first;i<first+count;i+=3) triangles.push(new THREE.Triangle(vertex(i),vertex(i+1),vertex(i+2)));
  }
  for(let i=0;i<=600;i++) {
    const u=i/600;
    for(const progress of [{kind:'forage',pick:3*u,t:.44*u,flying:true,carrying:false,wingPhase:0},
      {kind:'forage',pick:4+3*u,t:.57+.43*u,flying:true,carrying:true,wingPhase:0},
      {kind:'route',routeId:'nest:oak-perch',from:'nest',to:'oak-perch',u,t:u,wingPhase:0}] as const) {
      const {position:[x,y,z]}=required(birdPlace(progress,layout),progress.kind);
      const body=new THREE.Vector3(x,z+.07,-y);
      for(const tri of triangles) {
        assert.ok(tri.closestPointToPoint(body,closest).distanceToSquared(body)>=.045**2);
      }
    }
  }
  scene.dispose();
});

test('the optional exterior restores the original ground, removes taps and disposes its own resources once', () => {
  const scene = buildScene(THREE, {space: S, dressing: D, art: stubArt(), treehouse: true});
  const {treehouse, terrain, oak} = scene.parts;
  assert.ok(treehouse);
  // Walk the grass from below the landing towards the short limb which
  // supports the saddle. The stair and tree are separate render batches.
  for(let i=-11;i<=12;i++) for(const offset of [-.45,0,.45]) {
    const p=oakLanding(i/10,offset);
    if(!oakValid(S,yard(p))) continue;
    const from=new THREE.Vector3(p[0],terrainHeight(S,...p as [number, number])+.02,-p[1]);
    const ray=new THREE.Raycaster(from,new THREE.Vector3(0,1,0),0,2.18);
    assert.equal(ray.intersectObjects([required(oak.getObjectByName('limbs'),'limbs'),treehouse]).length,0,p.join(','));
  }
  const eye = ([x, y]: readonly number[], h: number) => new THREE.Vector3(x, OAK_BASE + h, -y);
  const first = (from: THREE.Vector3, to: THREE.Vector3) => new THREE.Raycaster(from, to.sub(from).normalize()).intersectObjects([oak, treehouse])[0].object.name;
  const leaves = required(meshOf(oak.getObjectByName('leaves')).geometry.index,'leaf indices').array;
  const trimmed = () => leaves.some((v, i) => i % 6 === 0 && v === leaves[i + 1]);
  assert.ok(trimmed());
  const headroom = (d: number, x: number) => new THREE.Raycaster(eye(oakLanding(d, x), 3.6), new THREE.Vector3(0, 1, 0), 0, 2.2)
    .intersectObject(required(oak.getObjectByName('limbs'), 'scene object')).length;
  assert.equal(headroom(.2, -.125), 0);
  for (let d = 0; d <= 24; d++) for (let x = -12; x <= 12; x++) assert.equal(headroom(d / 20, x / 20), 0);
  for (const i of [16, 17, 18.5, 19.5, 20]) {
    assert.equal(first(eye(oakPoint(i), 1.6 + i * .18), eye(oakLanding(.62), 3.6)), 'oak-landing');
  }
  for (const d of [.3, .6, .9, 1.2]) {
    assert.equal(first(eye(oakLanding(d), 5.2), eye(OAK_DOOR, 4.7)), 'oak-door');
  }
  scene.setOakDoor(1);
  assert.equal(first(eye(oakLanding(.6), 5.2), eye(OAK_DOOR, 4.7)), 'oak-jamb');
  const ray = new THREE.Raycaster(new THREE.Vector3(foot[0], 8, -foot[1]), new THREE.Vector3(0, -1, 0));
  near(ray.intersectObject(terrain)[0].point.y, OAK_BASE);
  const disposed = new Set();
  for (const mesh of treehouse.children) meshOf(mesh).geometry.addEventListener('dispose', () => {
    assert.ok(!disposed.has(mesh));
    disposed.add(mesh);
  });
  assert.equal(scene.setTreehouseShown(false), true);
  assert.equal(scene.setTreehouseShown(true), false);
  scene.removeTreehouse();
  assert.equal(disposed.size, treehouse.children.length);
  assert.ok(!trimmed());
  assert.ok(headroom(.2, -.125));
  assert.ok(!scene.parts.treehouse && !treehouse.parent);
  near(ray.intersectObject(terrain)[0].point.y, terrainHeight(S, ...foot as [number, number]));
  scene.dispose();
});
