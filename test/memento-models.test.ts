import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {bakeMemento} from '../public/space/mementos/models.ts';
import {KINDS, footprint} from '../shared/furniture.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import {LAKESIDE_INTERIOR} from '../shared/lakeside-interior.ts';
import {MEMENTO_IDS, type MementoId, type Spot} from '../shared/mementos.ts';

/** The spec's longest side, in cm. */
const SIZES: Record<MementoId, number> = {brush: 26, stone: 18, seeds: 14, candlestick: 24, glasses: 15, compass: 11, bell: 15, feather: 28, boat: 24, lantern: 20, acorn: 14, rope: 16};
const UP = [0, 0, 1];
const at = (yaw = 0, position: readonly [number, number] = [0, 0]): Spot => ({place: 'yard', position, yaw});
type Vec = THREE.Vector3;
// Plan [x, y, up] as three has it.
const world = ([x, y, z]: readonly number[]) => new THREE.Vector3(x, z, -y);
const corners = (g: THREE.BufferGeometry, name = 'position') => {
  const from = g.getAttribute(name), order = g.index;
  assert.ok(order);
  return Array.from(order.array, i => new THREE.Vector3(from.getX(i), from.getY(i), from.itemSize > 2 ? from.getZ(i) : 0));
};
const triangles = (g: THREE.BufferGeometry) => corners(g).length / 3;
const facing = (a: Vec, b: Vec, c: Vec) => b.clone().sub(a).cross(c.clone().sub(a));
const slope = [.18, -.12, Math.sqrt(1 - .18 ** 2 - .12 ** 2)];
const each = (check: (id: MementoId) => void) => { for (const id of MEMENTO_IDS) check(id); };

test('every object is its size', () => each(id => {
  // Its own box, however it lies: the turn that makes it longest for its breadth.
  const boxes = Array.from({length: 90}, (_, i) => new THREE.Box3().setFromPoints(corners(bakeMemento(THREE, id, at(i * Math.PI / 90), 0, UP).body)).getSize(new THREE.Vector3()));
  const own = boxes.reduce((a, b) => a.x / a.z >= b.x / b.z ? a : b), longest = Math.max(own.x, own.y, own.z) * 100;
  assert.ok(Math.abs(longest - SIZES[id]) <= SIZES[id] * .1, `${id} is ${longest.toFixed(1)} cm`);
}));

test('every object rests on its floor', () => each(id => {
  for (const normal of [UP, slope]) {
    const {body, box} = bakeMemento(THREE, id, at(2, [3, -5]), .4, normal), foot = world([3, -5, .4]), up = world(normal);
    const above = corners(body).map(p => p.sub(foot).dot(up));
    assert.ok(Math.abs(Math.min(...above)) < .003, `${id} body`);
    // Beside where it was put down, not somewhere else, and its shadow little further out than itself.
    const own = new THREE.Box3().setFromPoints(corners(body)); assert.ok(box.containsBox(own) && own.expandByScalar(.1).containsBox(box), `${id} box`);
    assert.ok(corners(body).every(p => p.distanceTo(foot) < .25), `${id} reach`);
  }
}));

test('a slope tilts the object', () => each(id => {
  const level = bakeMemento(THREE, id, at(), 0, UP), tilted = bakeMemento(THREE, id, at(), 0, slope);
  const turn = new THREE.Quaternion().setFromUnitVectors(world(UP), world(slope));
  for (const name of ['position', 'normal']) {
    const before = corners(level.body, name), after = corners(tilted.body, name);
    before.forEach((p, i) => assert.ok(p.applyQuaternion(turn).distanceTo(after[i]) < 1e-5, `${id} ${name}`));
  }
}));

test('models stay light', () => {
  let all = 0;
  each(id => {
    const {body} = bakeMemento(THREE, id, at(), 0, UP);
    all += triangles(body);
    assert.ok(triangles(body) <= 900, `${id} body ${triangles(body)}`);
  });
  assert.ok(all <= 7000, `${all}`);
});

test('normals and colours are finite', () => each(id => {
  const {body: g} = bakeMemento(THREE, id, at(1), 0, slope);
  for (const name of ['position', 'normal', 'color', 'uv']) assert.ok(g.getAttribute(name).array.every(Number.isFinite), `${id} ${name}`);
  assert.ok(corners(g, 'normal').every(n => Math.abs(n.length() - 1) < 1e-4), `${id} unit normals`);
  assert.ok(g.getAttribute('color').array.every(c => c >= 0 && c <= 1), `${id} colours`);
}));

test('every solid is closed and faces outward', () => each(id => {
  const points = corners(bakeMemento(THREE, id, at(), 0, UP).body), key = (p: Vec) => p.toArray().map(v => Math.round(v * 1e6)).join();
  const group = new Map<string, string>(), find = (k: string): string => { const up = group.get(k) ?? k; return up === k ? k : find(up); };
  const edges = new Map<string, number>(), volumes = new Map<string, number>();
  for (let i = 0; i < points.length; i += 3) {
    const [a, b, c] = points.slice(i, i + 3).map(key);
    group.set(find(b), find(a)); group.set(find(c), find(a));
    for (const [from, to] of [[a, b], [b, c], [c, a]]) { edges.set(`${from}|${to}`, (edges.get(`${from}|${to}`) ?? 0) + 1); }
  }
  for (const [edge, count] of edges) assert.equal(edges.get(edge.split('|').reverse().join('|')), count, `${id} has a gap at ${edge}`);
  for (let i = 0; i < points.length; i += 3) {
    const solid = find(key(points[i]));
    volumes.set(solid, (volumes.get(solid) ?? 0) + points[i].dot(points[i + 1].clone().cross(points[i + 2])) / 6);
  }
  for (const volume of volumes.values()) assert.ok(volume > 0, `${id} has a solid inside out`);
}));

test('normals agree with the faces they are on', () => each(id => {
  const {body} = bakeMemento(THREE, id, at(), 0, UP), points = corners(body), normals = corners(body, 'normal');
  for (let i = 0; i < points.length; i += 3) {
    const face = facing(points[i], points[i + 1], points[i + 2]).normalize();
    for (let k = 0; k < 3; k++) assert.ok(normals[i + k].dot(face) > .6, `${id} at triangle ${i / 3}`);
  }
}));

test('at home it lies wholly on the furniture it lies on', () => {
  for (const {id, home} of MEMENTOS) {
    const piece = LAKESIDE_INTERIOR.furniture.find(e => e.id === home.on);
    if (!piece) continue;
    const {body} = bakeMemento(THREE, id, home, KINDS[piece.kind].height, UP), box = footprint(piece);
    assert.ok(box);
    assert.ok(corners(body).every(p => p.x > box.a[0] && p.x < box.a[1] && -p.z > box.d[0] && -p.z < box.d[1]), `${id} hangs over the edge`);
  }
});
