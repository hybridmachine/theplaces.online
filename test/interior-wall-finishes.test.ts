import {litShader} from './light-shader.ts';
import {meshOf} from './mesh.ts';
import {required, hasKey} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {LAKESIDE_SPACE} from '../shared/lakeside-space.ts';
import {LAKESIDE_DRESSING} from '../shared/lakeside-dressing.ts';
import {INTERIOR_ART} from '../shared/lakeside-interior-art.ts';
import {DEFAULT_WALL_FINISH, WALL_FINISHES, WALLPAPER_MESHES, WALLPAPER_SLOTS, wallFinishOf} from '../shared/lakeside-wall-finishes.ts';
import {viewOpenings} from '../shared/window-views.ts';
import {buildInterior} from '../public/space/interior/index.ts';
import {stubArt, stubInteriorArt} from './stub-art.ts';

const openings = viewOpenings(I, LAKESIDE_SPACE, LAKESIDE_DRESSING);
type Vertex = ReturnType<typeof vertexAt>;
const vertexAt = (g: THREE.BufferGeometry, i: number) => {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = g.getAttribute('uv'), c = g.getAttribute('color');
  return {
    p: [p.getX(i), -p.getZ(i), p.getY(i)],
    n: [n.getX(i), -n.getZ(i), n.getY(i)],
    uv: [uv.getX(i), uv.getY(i)],
    c: [c.getX(i), c.getY(i), c.getZ(i)],
  };
};

test('every room in LAKESIDE_INTERIOR has a valid frozen wall finish and unknown rooms return DEFAULT_WALL_FINISH', () => {
  assert.ok(Object.isFrozen(WALL_FINISHES) && Object.isFrozen(WALLPAPER_SLOTS) && Object.isFrozen(WALLPAPER_MESHES));
  const usedSlots = new Set();
  for (const r of I.rooms) {
    assert.ok(hasKey(WALL_FINISHES, r.id));
    const f = WALL_FINISHES[r.id];
    assert.ok(f, `missing finish for ${r.id}`);
    assert.ok(Object.isFrozen(f), `finish for ${r.id} should be frozen`);
    assert.ok(f.kind === 'paint' || f.kind === 'wallpaper', `${r.id} kind ${f.kind}`);
    assert.equal(f.tint.length, 3);
    assert.equal(f.ground.length, 3);
    assert.equal(f.legacy.length, 3);
    assert.ok(f.tint.every(v => Number.isFinite(v) && v > .2 && v <= 1.05), `${r.id} tint ${f.tint}`);
    if (f.kind === 'wallpaper') {
      assert.ok('slot' in f && f.slot);
      assert.ok(WALLPAPER_SLOTS.includes(f.slot), `${r.id} slot ${f.slot}`);
      assert.equal(f.mesh, WALLPAPER_MESHES[f.slot]);
      assert.ok(INTERIOR_ART.surfaces[f.slot], `INTERIOR_ART missing ${f.slot}`);
      usedSlots.add(f.slot);
    }
    assert.equal(wallFinishOf(r.id), f);
  }
  assert.deepEqual([...usedSlots].sort(), [...WALLPAPER_SLOTS].sort(), 'every wallpaper slot is used by at least one room');
  assert.equal(wallFinishOf('no-such-room'), DEFAULT_WALL_FINISH);
  assert.equal(wallFinishOf('constructor'), DEFAULT_WALL_FINISH);
  assert.equal(wallFinishOf('toString'), DEFAULT_WALL_FINISH);
  assert.equal(wallFinishOf('__proto__'), DEFAULT_WALL_FINISH);
  assert.equal(wallFinishOf(null), DEFAULT_WALL_FINISH);
});

test('with interiorArt, all four wallpaper meshes build with matte shared shader, valid room light weights, and planar sloped-wall UVs', () => {
  const interiorArt = stubInteriorArt();
  const {scene, dispose} = buildInterior(THREE, {interior: I, art: stubArt(), interiorArt, openings});
  const baseWalls = meshOf(scene.getObjectByName('walls'));
  assert.ok(baseWalls && baseWalls.material.map === interiorArt.surfaces.plaster);
  const baseKey = baseWalls.material.customProgramCacheKey();
  const baseShader = litShader(baseWalls.material);

  for (const slot of WALLPAPER_SLOTS) {
    const name = WALLPAPER_MESHES[slot];
    const m = meshOf(scene.getObjectByName(name));
    assert.ok(m, `missing shell mesh ${name}`);
    assert.equal(m.material.map, interiorArt.surfaces[slot], `${name} texture`);
    assert.equal(m.material.customProgramCacheKey(), baseKey, `${name} shares matte diffuse shader program`);

    const shader = litShader(m.material);
    assert.equal(shader.uniforms.lamps, baseShader.uniforms.lamps, `${name} shares light uniforms`);

    const g = m.geometry, pos = g.getAttribute('position'), light = g.getAttribute('light'), spill = g.getAttribute('spill');
    assert.ok(pos.count > 0 && [...pos.array].every(Number.isFinite), name);
    assert.equal(light.count, pos.count);
    assert.equal(spill.count, pos.count);
    const tile = INTERIOR_ART.surfaces[slot].metres;
    const [sa0, sa1] = I.stair.a, [sd0, sd1] = I.stair.d;
    for (let i = 0; i < pos.count; i++) {
      assert.notEqual(light.getW(i), -1, `${name} vertex ${i} has valid room index`);
      const v = vertexAt(g, i);
      // Every wallpaper face is plumb-vertical world-anchored in height: v = z / tile with zero sloped-roof shear.
      assert.ok(Math.abs(v.uv[1] - v.p[2] / tile) < 1e-4, `${name} v=${v.uv[1]} vs z/tile=${v.p[2] / tile}`);
      // Room walls use u = (a or d) / tile; the hall stair back wall and stairwell front band carry U around their fold corners.
      const onStairBack = slot === 'wallpaper-stripe' && Math.abs(v.n[1] - 1) < 1e-4 && Math.abs(v.p[1] - sd1) < 1e-4 && v.p[0] >= sa0 - 1e-4 && v.p[0] <= sa1 + 1e-4 && v.p[2] <= I.groundCeiling + 1e-4;
      const onWellFront = slot === 'wallpaper-stripe' && Math.abs(v.n[1] - 1) < 1e-4 && Math.abs(v.p[1] - sd0) < 1e-4 && v.p[0] >= sa0 - 1e-4 && v.p[0] <= sa1 + 1e-4 && v.p[2] >= I.groundCeiling - 1e-4 && v.p[2] <= I.floorRise + 1e-4;
      const wantU = onStairBack ? (sd1 + (v.p[0] - sa0)) / tile
        : onWellFront ? (sd0 + (v.p[0] - sa0)) / tile
        : (Math.abs(v.n[0]) > .5 ? v.p[1] : v.p[0]) / tile;
      assert.ok(Math.abs(v.uv[0] - wantU) < 1e-4, `${name} u=${v.uv[0]} vs wantU=${wantU} at p=${v.p}`);
    }
  }

  // Coincident vertices at projection corners agree in U modulo 1 tile and in V so diagonal rails and stripes never break at folds.
  const mod1 = (x: number) => ((x % 1) + 1) % 1;
  const uDist = (a: number, b: number) => { const d = Math.abs(mod1(a) - mod1(b)); return Math.min(d, 1 - d); };
  const vertsOf = (m: {geometry: THREE.BufferGeometry}) => Array.from({length: m.geometry.getAttribute('position').count}, (_, i) => vertexAt(m.geometry, i));
  const checkCorner = (label: string, listA: Vertex[], listB: Vertex[], a: number, d: number) => {
    const pick = (list: Vertex[]) => list.filter(v => Math.abs(v.p[0] - a) < 1e-4 && Math.abs(v.p[1] - d) < 1e-4);
    const as = pick(listA), bs = pick(listB);
    assert.ok(as.length > 0 && bs.length > 0, `${label} matched vertices (${as.length}, ${bs.length})`);
    for (const va of as) {
      const vb = bs.find(x => Math.abs(x.p[2] - va.p[2]) < 1e-4);
      if (!vb) continue;
      assert.ok(uDist(va.uv[0], vb.uv[0]) < 1e-4, `${label} U mismatch at z=${va.p[2]}: ${va.uv[0]} vs ${vb.uv[0]}`);
      assert.ok(Math.abs(va.uv[1] - vb.uv[1]) < 1e-4, `${label} V mismatch at z=${va.p[2]}: ${va.uv[1]} vs ${vb.uv[1]}`);
    }
  };

  // Bedroom 2's upper chimney breast wears bedroom-2's trellis wallpaper aligned around all four corners.
  const breastUpper = meshOf(scene.getObjectByName('breast-upper'));
  assert.ok(breastUpper);
  assert.equal(breastUpper.material.map, interiorArt.surfaces['wallpaper-trellis']);
  const uTile = INTERIOR_ART.surfaces['wallpaper-trellis'].metres;
  const breastVerts = vertsOf(breastUpper);
  for (const v of breastVerts) assert.ok(Math.abs(v.uv[1] - v.p[2] / uTile) < 1e-4, `breast-upper v at ${v.p}`);
  const breastFront = breastVerts.filter(v => v.n[0] > .9);
  const breastSouth = breastVerts.filter(v => v.n[1] < -.9);
  const breastNorth = breastVerts.filter(v => v.n[1] > .9);
  const trellisVerts = vertsOf(meshOf(scene.getObjectByName('walls-trellis')));
  const half = I.wall / 2, {fireplace: fp} = I, u0 = fp.d - fp.upper.width / 2, u1 = fp.d + fp.upper.width / 2;
  checkCorner('breast south outside fold', breastFront, breastSouth, fp.upper.depth, u0);
  checkCorner('breast north outside fold', breastFront, breastNorth, fp.upper.depth, u1);
  // Inside gable junctions sit at a = half (inside the breast return quad) and d = u0/u1 (inside the gable wall span):
  // verify linearly interpolated U on both surfaces agrees modulo 1 tile at the exact junction line.
  const interpU = (verts: Vertex[], axisIdx: number, coord: number) => {
    const lo = verts.reduce<Vertex | null>((b, v) => v.p[axisIdx] <= coord + 1e-6 && (!b || v.p[axisIdx] > b.p[axisIdx]) ? v : b, null);
    const hi = verts.reduce<Vertex | null>((b, v) => v.p[axisIdx] >= coord - 1e-6 && (!b || v.p[axisIdx] < b.p[axisIdx]) ? v : b, null);
    assert.ok(lo && hi, `bracket ${coord} on axis ${axisIdx}`);
    const span = hi.p[axisIdx] - lo.p[axisIdx];
    const t = span > 1e-6 ? (coord - lo.p[axisIdx]) / span : 0;
    return lo.uv[0] + (hi.uv[0] - lo.uv[0]) * t;
  };
  const gableVerts = trellisVerts.filter(v => Math.abs(v.p[0] - half) < 1e-4 && v.n[0] > .9);
  assert.ok(uDist(interpU(gableVerts, 1, u0), interpU(breastSouth, 0, half)) < 1e-4, 'breast south inside gable junction U');
  assert.ok(uDist(interpU(gableVerts, 1, u1), interpU(breastNorth, 0, half)) < 1e-4, 'breast north inside gable junction U');

  // Hall's stair plastered side lives on walls-stripe with level tread rows and continuous U across its fold corner.
  const stripeVerts = vertsOf(meshOf(scene.getObjectByName('walls-stripe')));
  const stairSide = stripeVerts.filter(v => Math.abs(v.p[0] - I.stair.a[0]) < 1e-5 && v.n[0] < -.9 && v.p[1] >= I.stair.d[0] - 1e-5 && v.p[1] <= I.stair.d[1] + 1e-5 && v.p[2] <= I.groundCeiling + 1e-5);
  const stairBack = stripeVerts.filter(v => Math.abs(v.p[1] - I.stair.d[1]) < 1e-5 && v.n[1] > .9 && v.p[0] >= I.stair.a[0] - 1e-5 && v.p[0] <= I.stair.a[1] + 1e-5 && v.p[2] <= I.groundCeiling + 1e-5);
  assert.ok(stairSide.length > 60, `expected hall stair side on walls-stripe, got ${stairSide.length}`);
  checkCorner('stair outside fold', stairSide, stairBack, I.stair.a[0], I.stair.d[1]);
  const wellSide = stripeVerts.filter(v => Math.abs(v.p[0] - I.stair.a[0]) < 1e-5 && v.n[0] > .9 && v.p[2] >= I.groundCeiling - 1e-5 && v.p[2] <= I.floorRise + 1e-5);
  const wellFront = stripeVerts.filter(v => Math.abs(v.p[1] - I.stair.d[0]) < 1e-5 && v.n[1] > .9 && v.p[2] >= I.groundCeiling - 1e-5 && v.p[2] <= I.floorRise + 1e-5);
  checkCorner('stairwell front corner', wellSide, wellFront, I.stair.a[0], I.stair.d[0]);
  dispose();
});

test('painted rooms take distinct calibrated colors while ceilings and internal doorway reveals stay warm cream', () => {
  const interiorArt = stubInteriorArt();
  const {scene, dispose} = buildInterior(THREE, {interior: I, art: stubArt(), interiorArt, openings});
  const wallsG = meshOf(scene.getObjectByName('walls')).geometry;
  const ceilG = meshOf(scene.getObjectByName('ceilings')).geometry;

  const meanRgb = (g: THREE.BufferGeometry, filter: (v: Vertex) => boolean) => {
    const sum = [0, 0, 0]; let n = 0;
    for (let i = 0; i < g.getAttribute('position').count; i++) {
      const v = vertexAt(g, i);
      if (!filter(v)) continue;
      sum[0] += v.c[0]; sum[1] += v.c[1]; sum[2] += v.c[2]; n++;
    }
    assert.ok(n > 0, 'matched zero vertices');
    return sum.map(x => x / n);
  };

  // Living room (Warm Buttered Parchment: warm yellow-ochre) vs study (Heritage Library Sage: green-dominant) vs ground bath (Dusty Blue-Grey: blue-dominant).
  const livingWall = meanRgb(wallsG, v => v.p[0] < .2 && v.p[1] > .5 && v.p[1] < 2.2 && v.p[2] > .5 && v.p[2] < 2.2);
  const studyWall  = meanRgb(wallsG, v => v.p[0] > 17.8 && v.p[1] > .5 && v.p[1] < 3.5 && v.p[2] > .5 && v.p[2] < 2.2);
  const bathWall   = meanRgb(wallsG, v => v.p[0] > 17.8 && v.p[1] > 4.5 && v.p[1] < 6.5 && v.p[2] > .5 && v.p[2] < 2.2);
  const ceiling    = meanRgb(ceilG,  v => v.p[2] < 2.8);

  assert.ok(livingWall[0] > livingWall[2] + .15, `living parchment warm: ${livingWall}`);
  assert.ok(studyWall[1] > studyWall[0] + .05 && studyWall[1] > studyWall[2] + .05, `study sage green: ${studyWall}`);
  assert.ok(bathWall[2] > bathWall[0] + .10, `bath-ground dusty blue: ${bathWall}`);
  // Ceilings stay neutral warm cream (~[.90, .88, .82]).
  assert.ok(Math.abs(ceiling[0] - .90) < .04 && Math.abs(ceiling[1] - .88) < .04 && Math.abs(ceiling[2] - .82) < .04, `ceiling cream: ${ceiling}`);

  // Internal doorway reveal (e.g. hall–study at a = 11, d ∈ [0.3, 1.3]) stays neutral warm cream plaster on `walls`.
  const reveal = meanRgb(wallsG, v => Math.abs(v.p[0] - 11) <= I.wall / 2 + 1e-4 && v.p[1] >= .29 && v.p[1] <= 1.31 && v.p[2] > .2 && v.p[2] < 2.0 && Math.abs(v.n[1]) > .5);
  assert.ok(Math.abs(reveal[0] - .90) < .04 && Math.abs(reveal[1] - .88) < .04 && Math.abs(reveal[2] - .82) < .04, `doorway reveal cream: ${reveal}`);

  // Study outer front-window reveal matches study's sage green paint.
  const studyWin = required(I.windows.find(w => w.id === 'study'), 'studyWin');
  const studyReveal = meanRgb(wallsG, v => v.p[1] <= I.wall / 2 + 1e-4 && Math.abs(v.p[0] - (studyWin.a - studyWin.width / 2)) < .02 && v.p[2] > 1.0 && v.p[2] < 2.0 && Math.abs(v.n[0]) > .5);
  assert.ok(studyReveal[1] > studyReveal[0] + .05 && studyReveal[1] > studyReveal[2] + .05, `study window reveal sage: ${studyReveal}`);
  dispose();
});

test('nothing solid stands in any doorway or front door across walls and all wallpaper shell meshes', () => {
  const interiorArt = stubInteriorArt();
  const {scene, dispose} = buildInterior(THREE, {interior: I, art: stubArt(), interiorArt, openings});
  const wallMeshes = ['walls', ...Object.values(WALLPAPER_MESHES)].map(n => scene.getObjectByName(n)).filter(m => m !== undefined);
  assert.equal(wallMeshes.length, 1 + WALLPAPER_SLOTS.length);
  for (const m of wallMeshes) meshOf(m).material.side = THREE.DoubleSide;

  const ray = new THREE.Raycaster();
  const hits = (from: readonly number[], to: readonly number[]) => {
    const a = new THREE.Vector3(from[0], from[2], -from[1]), b = new THREE.Vector3(to[0], to[2], -to[1]);
    ray.set(a, b.clone().sub(a).normalize()); ray.far = a.distanceTo(b);
    return ray.intersectObjects(wallMeshes).length;
  };
  for (const o of I.openings) {
    const mid = (o.span[0] + o.span[1]) / 2, z = o.floor * 3 + 1.6;
    assert.equal(hits(o.line === 'a' ? [o.at - .5, mid, z] : [mid, o.at - .5, z], o.line === 'a' ? [o.at + .5, mid, z] : [mid, o.at + .5, z]), 0, o.id);
  }
  assert.equal(hits([9, .5, 1.6], [9, -.5, 1.6]), 0, 'front doorway');
  dispose();
});

test('inside.fallBack() switches every wallpaper mesh and breast-upper to Lambert while keeping their maps, and interiorArt=null falls back onto walls', () => {
  const interiorArt = stubInteriorArt();
  const real = buildInterior(THREE, {interior: I, art: stubArt(), interiorArt, openings});
  real.fallBack();
  assert.equal(real.lit, false);
  for (const slot of WALLPAPER_SLOTS) {
    const m = meshOf(real.scene.getObjectByName(WALLPAPER_MESHES[slot]));
    assert.ok(m.material.isMeshLambertMaterial, `${slot} Lambert after fallBack`);
    assert.equal(m.material.map, interiorArt.surfaces[slot], `${slot} retains map after fallBack`);
  }
  const breastUpper = meshOf(real.scene.getObjectByName('breast-upper'));
  assert.ok(breastUpper.material.isMeshLambertMaterial);
  assert.equal(breastUpper.material.map, interiorArt.surfaces['wallpaper-trellis']);
  real.dispose();

  // Without interiorArt, wallpapered rooms degrade gracefully onto `walls` with zero empty wallpaper meshes.
  const legacy = buildInterior(THREE, {interior: I, art: stubArt(), openings});
  assert.ok(legacy.scene.getObjectByName('walls'));
  for (const name of Object.values(WALLPAPER_MESHES)) assert.equal(legacy.scene.getObjectByName(name), undefined, `${name} omitted when interiorArt=null`);
  legacy.fallBack();
  assert.ok(meshOf(legacy.scene.getObjectByName('walls')).material.isMeshLambertMaterial);
  assert.ok(meshOf(legacy.scene.getObjectByName('breast-upper')).material.isMeshLambertMaterial);
  legacy.dispose();
});
