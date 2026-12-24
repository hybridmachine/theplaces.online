import {meshOf} from './mesh.ts';
import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {LAKESIDE_SPACE} from '../shared/lakeside-space.ts';
import {LAKESIDE_DRESSING} from '../shared/lakeside-dressing.ts';
import {viewOpenings} from '../shared/window-views.ts';
import {bareInterior, footprint} from '../shared/furniture.ts';
import {buildInterior} from '../public/space/interior/index.ts';
import {RECIPES} from '../public/space/interior/furniture.ts';
import {DOOR_FRAME} from '../public/space/interior/door-frames.ts';
import {TRIM, STRING, trimRuns, stairString} from '../public/space/interior/trim.ts';
import {stubArt} from './stub-art.ts';

const openings = viewOpenings(I, LAKESIDE_SPACE, LAKESIDE_DRESSING);
const build = (interior = I, extra = {}) => buildInterior(THREE, {interior, art: stubArt(), openings, ...extra});
const near = (a: number, b: number, eps: number = 1e-6) => Math.abs(a - b) < eps;
const overlaps = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 - 1e-6 && b0 < a1 - 1e-6;

test('trimRuns covers all 18 rooms with positive-length runs on their own floors', () => {
  const runs = trimRuns(I);
  assert.ok(runs.length >= 80, `expected runs across all 18 rooms, got ${runs.length}`);
  for (const r of I.rooms) {
    const mine = runs.filter(s => s.room === r.id);
    assert.ok(mine.length >= 4, `${r.id} has trim on its walls (${mine.length})`);
    for (const s of mine) {
      assert.equal(s.floor, r.floor, `${r.id} floor match`);
      assert.ok(s.hi - s.lo > .1, `${r.id} run length > 10 cm: ${JSON.stringify(s)}`);
    }
  }
});

test('trimRuns never crosses internal openings, door casings, front door, stair/stairwell, stone fireplace breast, or corner showers', () => {
  const runs = trimRuns(I), half = I.wall / 2, cw = DOOR_FRAME.casingWidth;
  for (const o of I.openings) {
    for (const r of runs.filter(s => s.floor === o.floor && s.axis === o.line && near(Math.abs(s.wallOff - o.at), half))) {
      assert.ok(!overlaps(r.lo, r.hi, o.span[0] - cw, o.span[1] + cw), `trim crosses opening/casing ${o.id}: ${JSON.stringify(r)}`);
    }
  }
  const d0 = I.door.a - I.door.width / 2 - cw, d1 = I.door.a + I.door.width / 2 + cw;
  for (const r of runs.filter(s => s.floor === 0 && s.axis === 'd' && near(s.wallOff, half))) {
    assert.ok(!overlaps(r.lo, r.hi, d0, d1), `trim crosses front door/casing: ${JSON.stringify(r)}`);
  }
  // Stair flight (floor 0) & stairwell void (floor 1) along east wall a = 11 - half
  for (const floor of [0, 1]) {
    for (const r of runs.filter(s => s.floor === floor && s.axis === 'a' && near(s.wallOff, I.stair.a[1] - half) && s.outwardSign === -1)) {
      assert.ok(!overlaps(r.lo, r.hi, I.stair.d[0], I.stair.d[1]), `floor ${floor} east wall trim enters stair/well: ${JSON.stringify(r)}`);
    }
  }
  // Stone fireplace breast (floor 0) on living west wall a = half: stopped cleanly, not wrapped over stone
  const fp = I.fireplace, fb0 = fp.d - fp.breast.width / 2, fb1 = fp.d + fp.breast.width / 2;
  for (const r of runs.filter(s => s.room === 'living' && s.axis === 'a' && near(s.wallOff, half))) {
    assert.ok(!overlaps(r.lo, r.hi, fb0, fb1), `living west wall trim enters stone breast: ${JSON.stringify(r)}`);
  }
  assert.equal(runs.filter(s => s.room === 'living' && near(s.wallOff, fp.a + fp.breast.depth)).length, 0, 'no trim on stone fireplace front');
  // Corner showers (bath-ground, bath-upper): neither wall touched by the shower tray has trim inside its footprint
  for (const e of I.furniture.filter(x => x.kind === 'shower')) {
    const f = required(footprint(e), 'f');
    for (const r of runs.filter(s => s.room === e.room)) {
      if (r.axis === 'a' && Math.abs((r.outwardSign > 0 ? f.a[0] : f.a[1]) - r.wallOff) <= .02) {
        assert.ok(!overlaps(r.lo, r.hi, f.d[0], f.d[1]), `trim enters ${e.id} along a: ${JSON.stringify(r)}`);
      }
      if (r.axis === 'd' && Math.abs((r.outwardSign > 0 ? f.d[0] : f.d[1]) - r.wallOff) <= .02) {
        assert.ok(!overlaps(r.lo, r.hi, f.a[0], f.a[1]), `trim enters ${e.id} along d: ${JSON.stringify(r)}`);
      }
    }
  }
});

test('trimRuns wraps the plastered hall stair enclosure and bedroom-2 upper chimney breast with exact miters', () => {
  const runs = trimRuns(I), half = I.wall / 2;
  const stairSide = runs.find(r => r.room === 'hall' && r.axis === 'a' && near(r.wallOff, I.stair.a[0]) && r.outwardSign === -1);
  const stairBack = runs.find(r => r.room === 'hall' && r.axis === 'd' && near(r.wallOff, I.stair.d[1]) && r.outwardSign === 1);
  assert.ok(stairSide, 'stair west plastered side trimmed');
  assert.deepEqual([stairSide.lo, stairSide.hi, stairSide.loEnd, stairSide.hiEnd], [required(stairString(I), 'stairString result').kink, I.stair.d[1], 'cap', 'out'], 'from where the cut string\'s lower edge meets the floor, so no wallpaper shows between them');
  assert.ok(stairBack, 'stair back plastered wall trimmed');
  assert.deepEqual([stairBack.lo, stairBack.hi, stairBack.loEnd, stairBack.hiEnd], [I.stair.a[0], I.stair.a[1] - half, 'out', 'in']);

  const fp = I.fireplace, u0 = fp.d - fp.upper.width / 2, u1 = fp.d + fp.upper.width / 2, front = fp.a + fp.upper.depth;
  const upSouth = runs.find(r => r.room === 'bedroom-2' && r.axis === 'd' && near(r.wallOff, u0) && r.outwardSign === -1);
  const upFront = runs.find(r => r.room === 'bedroom-2' && r.axis === 'a' && near(r.wallOff, front) && r.outwardSign === 1);
  const upNorth = runs.find(r => r.room === 'bedroom-2' && r.axis === 'd' && near(r.wallOff, u1) && r.outwardSign === 1);
  assert.ok(upSouth && upFront && upNorth, 'all three plastered faces of upper chimney breast trimmed');
  assert.deepEqual([upSouth.lo, upSouth.hi, upSouth.loEnd, upSouth.hiEnd], [half, front, 'in', 'out']);
  assert.deepEqual([upFront.lo, upFront.hi, upFront.loEnd, upFront.hiEnd], [u0, u1, 'out', 'out']);
  assert.deepEqual([upNorth.lo, upNorth.hi, upNorth.loEnd, upNorth.hiEnd], [half, front, 'in', 'out']);
});

test('every inside and outside miter corner pairs 1-to-1 with an orthogonal run meeting at the exact same front corner', () => {
  const runs = trimRuns(I), D = TRIM.depth;
  type Run = ReturnType<typeof trimRuns>[number];
  const corners = new Map<string, {run: Run; which: 'lo' | 'hi'; frontPt: number[]}[]>();
  const key = (room: string, floor: number, type: string, a: number, d: number) => `${room}|${floor}|${type}|${a.toFixed(4)}|${d.toFixed(4)}`;
  const record = (run: Run, which: 'lo' | 'hi') => {
    const type = which === 'lo' ? run.loEnd : run.hiEnd;
    if (type !== 'in' && type !== 'out') return;
    const x = which === 'lo' ? run.lo : run.hi;
    const wallPt = run.axis === 'a' ? [run.wallOff, x] : [x, run.wallOff];
    const shift = type === 'in' ? (which === 'lo' ? D : -D) : (which === 'lo' ? -D : D);
    const frontX = x + shift;
    const frontOff = run.wallOff + run.outwardSign * D;
    const frontPt = run.axis === 'a' ? [frontOff, frontX] : [frontX, frontOff];
    const k = key(run.room, run.floor, type, wallPt[0], wallPt[1]);
    if (!corners.has(k)) corners.set(k, []);
    required(corners.get(k), 'corner').push({run, which, frontPt});
  };
  for (const r of runs) { record(r, 'lo'); record(r, 'hi'); }
  assert.ok(corners.size >= 60, `expected many mitered corners, got ${corners.size}`);
  for (const [k, list] of corners) {
    assert.equal(list.length, 2, `corner ${k} must have exactly 2 meeting runs, got ${list.length}`);
    assert.notEqual(list[0].run.axis, list[1].run.axis, `corner ${k} must pair orthogonal axes`);
    assert.ok(near(list[0].frontPt[0], list[1].frontPt[0], 1e-9) && near(list[0].frontPt[1], list[1].frontPt[1], 1e-9),
      `corner ${k} mitered front edges must coincide: ${JSON.stringify(list.map(x => x.frontPt))}`);
  }
});

test('bareInterior removes shower cutouts cleanly and keeps every miter corner paired', () => {
  const bare = bareInterior(I), runs = trimRuns(bare), half = I.wall / 2;
  const bathEast = runs.find(r => r.room === 'bath-ground' && r.axis === 'a' && near(r.wallOff, 18 - half));
  assert.ok(bathEast && near(bathEast.lo, 4 + half) && bathEast.loEnd === 'in', 'bare bath-ground east wall reaches full corner');
  // Every miter still pairs cleanly in bare mode
  const counts = new Map();
  for (const r of runs) for (const w of ['lo', 'hi']) {
    const t = w === 'lo' ? r.loEnd : r.hiEnd;
    if (t !== 'in' && t !== 'out') continue;
    const x = w === 'lo' ? r.lo : r.hi, [a, d] = r.axis === 'a' ? [r.wallOff, x] : [x, r.wallOff];
    const k = `${r.room}|${r.floor}|${t}|${a.toFixed(4)}|${d.toFixed(4)}`;
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  for (const [k, n] of counts) assert.equal(n, 2, `bare corner ${k} paired (${n})`);
});

test('built trim mesh carries lit wood geometry within storey bounds, clears every opening, and switches material on fallBack()', () => {
  const built = build(), {scene, dispose} = built;
  const trim = meshOf(scene.getObjectByName('trim')), frames = meshOf(scene.getObjectByName('frames'));
  assert.ok(trim && trim.isMesh, 'trim mesh built');
  assert.equal(trim.material, frames.material, 'trim shares made.wood with frames');
  for (const attr of ['position', 'normal', 'uv', 'color', 'light', 'spill']) {
    const a = trim.geometry.getAttribute(attr);
    assert.ok(a && a.count > 1000 && [...a.array].every(Number.isFinite), `finite ${attr}`);
  }
  const pos = trim.geometry.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const on0 = y >= -1e-6 && y <= TRIM.height + 1e-6;
    const on1 = y >= I.floorRise - 1e-6 && y <= I.floorRise + TRIM.height + 1e-6;
    assert.ok(on0 || on1, `vertex ${i} height y=${y} must lie on floor 0 or floor 1 trim band`);
  }

  // Raycast clearance through every opening & front door at mid-trim height (z = floor * rise + 0.05)
  const ray = new THREE.Raycaster();
  const hits = (from: readonly number[], to: readonly number[]) => {
    const a = new THREE.Vector3(from[0], from[2], -from[1]), b = new THREE.Vector3(to[0], to[2], -to[1]);
    ray.set(a, b.clone().sub(a).normalize()); ray.far = a.distanceTo(b);
    return ray.intersectObject(trim).length;
  };
  const savedSide = trim.material.side;
  trim.material.side = THREE.DoubleSide;
  for (const o of I.openings) {
    const mid = (o.span[0] + o.span[1]) / 2, z = o.floor * I.floorRise + .05;
    const p0 = o.line === 'a' ? [o.at - .4, mid, z] : [mid, o.at - .4, z];
    const p1 = o.line === 'a' ? [o.at + .4, mid, z] : [mid, o.at + .4, z];
    assert.equal(hits(p0, p1), 0, `opening ${o.id} clear at floor trim height`);
  }
  assert.equal(hits([I.door.a, .4, .05], [I.door.a, -.4, .05]), 0, 'front door clear at floor trim height');
  // Solid wall, stair enclosure, and upper chimney breast hits at trim height
  assert.ok(hits([.5, 1.5, .05], [0, 1.5, .05]) > 0, 'living west wall trim hit');
  assert.ok(hits([9.2, 3.5, .05], [9.8, 3.5, .05]) > 0, 'hall stair enclosure trim hit');
  assert.ok(hits([.8, 3.5, 3.05], [.2, 3.5, 3.05]) > 0, 'bedroom-2 upper chimney breast front trim hit');
  // Stone fireplace front has no trim
  assert.equal(hits([.9, 3.5, .05], [.4, 3.5, .05]), 0, 'stone fireplace front has no trim');
  trim.material.side = savedSide;

  // Flat-light fallback switches trim to Lambert matching frames
  built.fallBack();
  assert.ok(trim.material.isMeshLambertMaterial, 'fallBack switches trim to Lambert');
  assert.equal(trim.material, frames.material, 'fallBack keeps trim sharing flat.wood with frames');
  dispose();
});

test('skipped corner showers restore the bathroom baseboard across both shower walls', () => {
  const warn = console.warn;
  console.warn = () => {};
  let built;
  try {
    built = build(I, {recipes: {...RECIPES, shower() { throw new Error('broken shower'); }}});
    built.buildRest();
  } finally {
    console.warn = warn;
  }
  const {scene, skipped, dispose} = built;
  assert.ok(skipped.includes('shower') && skipped.includes('bath-upper-shower'), `both showers skipped: ${skipped}`);

  const trim = meshOf(scene.getObjectByName('trim'));
  const ray = new THREE.Raycaster();
  const hits = (from: readonly number[], to: readonly number[]) => {
    const a = new THREE.Vector3(from[0], from[2], -from[1]), b = new THREE.Vector3(to[0], to[2], -to[1]);
    ray.set(a, b.clone().sub(a).normalize()); ray.far = a.distanceTo(b);
    return ray.intersectObject(trim).length;
  };
  const savedSide = trim.material.side;
  trim.material.side = THREE.DoubleSide;
  // Ground-floor bathroom east wall at d = 4.5 and front wall at a = 17.5, 5 cm above floor
  assert.ok(hits([17.2, 4.5, .05], [18.1, 4.5, .05]) > 0, 'bath-ground east wall trim restored behind skipped shower');
  assert.ok(hits([17.5, 4.8, .05], [17.5, 3.9, .05]) > 0, 'bath-ground front wall trim restored behind skipped shower');
  // Upstairs bathroom east wall at d = 7.5 and front wall at a = 14.5, 5 cm above floor 1
  assert.ok(hits([14.2, 7.5, 3.05], [15.1, 7.5, 3.05]) > 0, 'bath-upper east wall trim restored behind skipped shower');
  assert.ok(hits([14.5, 7.8, 3.05], [14.5, 6.9, 3.05]) > 0, 'bath-upper front wall trim restored behind skipped shower');
  trim.material.side = savedSide;
  dispose();
});

test('the flight\'s open side has a cut string: stepped to the treads, raked below, each tread\'s end over it, all under the hall ceiling', () => {
  const S = required(stairString(I, 15), 'S'), [d0, d1] = I.stair.d, lift = I.floorRise / 15, run = (d1 - d0) / 15;
  assert.ok(Math.abs(S.face - (I.stair.a[0] - STRING.proud)) < 1e-9 && S.end <= d1 && S.end > d0 + 3);
  // its top sits a tread end's thickness under each tread's top; its lower edge rakes parallel to the flight from the floor at `kink`
  for (let k = 0; k < S.treadsShown; k++) assert.ok(Math.abs(S.top(d0 + (k + .5) * run) - ((k + 1) * lift - STRING.cap)) < 1e-9, `tread ${k}`);
  assert.ok(S.bottom(S.kink) === 0 && S.bottom(S.kink + .01) > 0 && S.bottom(d0) === 0 && Math.abs(S.bottom(S.end) - I.groundCeiling) < 1e-9);
  assert.ok(STRING.proud > TRIM.depth, 'the string stands prouder than the baseboard behind it');
  for (let d = d0; d < S.end; d += .01) assert.ok(S.top(d) <= I.groundCeiling + 1e-9 && S.top(d) - S.bottom(d) >= -1e-9, `edges at d ${d}`);
  // built: its vertices stand on the open side, between its own edges, never above the hall ceiling nor into the flight
  const built = build(), stairGeo = meshOf(built.scene.getObjectByName('stair')).geometry, pos = stairGeo.getAttribute('position'), norm = stairGeo.getAttribute('normal'), idx = required(stairGeo.index, 'stair indices'), side = [];
  for (let i = 0; i < pos.count; i++) {
    const a = pos.getX(i), nl = Math.hypot(norm.getX(i), norm.getY(i), norm.getZ(i));
    assert.ok(Math.abs(nl - 1) < 1e-4, `stair vertex ${i} has unit normal (${nl})`);
    if (a < I.stair.a[0] - 1e-6) side.push({a, d: -pos.getZ(i), z: pos.getY(i)});
  }
  for (let t = 0; t < idx.count; t += 3) {
    const p = (i: number) => [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const [p0, p1, p2] = [p(idx.getX(t)), p(idx.getX(t + 1)), p(idx.getX(t + 2))];
    const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
    const area2 = Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]);
    assert.ok(area2 >= 1e-10, `stair triangle ${t / 3} is non-degenerate (${area2})`);
  }
  assert.ok(side.length > 100, `${side.length} cut string vertices`);
  for (const v of side) {
    assert.ok(v.a >= S.face - STRING.over - 1e-6 && v.d >= d0 - 1e-6 && v.d <= S.end + 1e-6 && v.z <= I.groundCeiling + 1e-6, `(${v.a}, ${v.d}, ${v.z})`);
    if (v.a > S.face - 1e-6) assert.ok(v.z >= S.bottom(v.d) - 1e-6, `string vertex under its raked edge: (${v.d}, ${v.z})`);
  }
  // a tread end for every tread below the hall ceiling, flush with the tread's top
  const ends = new Set(side.filter(v => v.a < S.face - 1e-6).map(v => Math.round(v.z / lift)));
  assert.ok(ends.size >= S.treadsShown, `${ends.size} tread ends for ${S.treadsShown} treads`);
  // edge cases: non-15 tread count where a tread clears groundCeiling by less than STRING.cap still caps to groundCeiling, and no stair returns null
  const S11 = required(stairString(I, 11), 'S11');
  assert.equal(S11.top(d0 + (S11.treadsShown + .5) * S11.run), I.groundCeiling, 'treads above treadsShown run flush to groundCeiling');
  assert.equal(stairString({...I, stair: null}), null);
  built.dispose();
});
