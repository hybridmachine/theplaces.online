import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {bakeMemento, tagReach} from '../public/space/mementos/models.ts';
import {SHADOW_CELL, lettering, tagAtlas, tagCell, usualSide, type Side} from '../public/space/mementos/tags.ts';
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
const eachSide = (check: (id: MementoId, side: Side) => void) => each(id => { for (const side of ['left', 'right'] as const) check(id, side); });

test('every object is its size', () => each(id => {
  // Its own box, however it lies: the turn that makes it longest for its breadth.
  const boxes = Array.from({length: 90}, (_, i) => new THREE.Box3().setFromPoints(corners(bakeMemento(THREE, id, at(i * Math.PI / 90), 0, UP).body)).getSize(new THREE.Vector3()));
  const own = boxes.reduce((a, b) => a.x / a.z >= b.x / b.z ? a : b), longest = Math.max(own.x, own.y, own.z) * 100;
  assert.ok(Math.abs(longest - SIZES[id]) <= SIZES[id] * .1, `${id} is ${longest.toFixed(1)} cm`);
}));

test('every object rests on its floor', () => eachSide((id, side) => {
  for (const normal of [UP, slope]) {
    const {body, paper} = bakeMemento(THREE, id, at(2, [3, -5]), .4, normal, side), foot = world([3, -5, .4]), up = world(normal);
    const above = (g: THREE.BufferGeometry) => corners(g).map(p => p.sub(foot).dot(up));
    assert.ok(Math.abs(Math.min(...above(body))) < .003, `${id} body`);
    assert.ok(Math.min(...above(paper)) > .001 && Math.min(...above(paper)) < .005, `${id} paper`);
    // Beside where it was put down, not somewhere else.
    assert.ok(corners(paper).every(p => p.distanceTo(foot) < .35), `${id} reach`);
  }
}));

test('a slope tilts the object and its tag together', () => each(id => {
  const level = bakeMemento(THREE, id, at(), 0, UP), tilted = bakeMemento(THREE, id, at(), 0, slope);
  const turn = new THREE.Quaternion().setFromUnitVectors(world(UP), world(slope));
  for (const part of ['body', 'paper'] as const) for (const name of ['position', 'normal']) {
    const before = corners(level[part], name), after = corners(tilted[part], name);
    before.forEach((p, i) => assert.ok(p.applyQuaternion(turn).distanceTo(after[i]) < 1e-5, `${id} ${part} ${name}`));
  }
}));

test('models stay light', () => {
  let all = 0;
  each(id => {
    const {body, paper} = bakeMemento(THREE, id, at(), 0, UP);
    all += triangles(body);
    assert.ok(triangles(body) <= 900, `${id} body ${triangles(body)}`);
    assert.ok(triangles(paper) <= 12, `${id} paper ${triangles(paper)}`);
  });
  assert.ok(all <= 7000, `${all}`);
});

test('normals and colours are finite', () => each(id => {
  const {body, paper} = bakeMemento(THREE, id, at(1), 0, slope);
  for (const g of [body, paper]) {
    for (const name of ['position', 'normal', 'color', 'uv']) assert.ok(g.getAttribute(name).array.every(Number.isFinite), `${id} ${name}`);
    assert.ok(corners(g, 'normal').every(n => Math.abs(n.length() - 1) < 1e-4), `${id} unit normals`);
    assert.ok(g.getAttribute('color').array.every(c => c >= 0 && c <= 1), `${id} colours`);
  }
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

const inside = ([u0, v0, du, dv]: readonly number[], uv: Vec) => uv.x > u0 - 1e-6 && uv.x < u0 + du + 1e-6 && uv.y > v0 - 1e-6 && uv.y < v0 + dv + 1e-6;
const isTag = (id: MementoId, side: Side, uvs: Vec[]) => uvs.every(uv => inside(tagCell(id, side), uv));

test('a tag reads upright and the right way round from the arrival side', () => eachSide((id, side) => {
  for (const yaw of [0, 1.1, -2.6]) {
    const {paper} = bakeMemento(THREE, id, at(yaw), 0, UP, side), points = corners(paper), uvs = corners(paper, 'uv');
    const right = world([Math.cos(yaw), -Math.sin(yaw), 0]), ahead = world([Math.sin(yaw), Math.cos(yaw), 0]);
    let tags = 0;
    for (let i = 0; i < points.length; i += 3) {
      const uv = uvs.slice(i, i + 3);
      if (!isTag(id, side, uv)) continue;
      tags++;
      const [p, q, r] = points.slice(i, i + 3), [a, b, c] = uv, area = facing(a, b, c).z;
      assert.ok(facing(p, q, r).y > 0 && area > 0, `${id} mirrored or face down`);
      // How the plan changes along the text, and up it.
      const e1 = q.clone().sub(p), e2 = r.clone().sub(p), [d1, d2] = [b.clone().sub(a), c.clone().sub(a)];
      const along = e1.clone().multiplyScalar(d2.y).addScaledVector(e2, -d1.y).normalize(), up = e2.clone().multiplyScalar(d1.x).addScaledVector(e1, -d2.x).normalize();
      assert.ok(along.dot(right) > .9 && up.dot(ahead) > .9, `${id} text turned`);
    }
    assert.ok(tags >= 2, `${id} has no tag`);
  }
}));

test('the shadow is drawn before the paper that lies on it', () => eachSide((id, side) => {
  const {paper} = bakeMemento(THREE, id, at(), 0, UP, side), uvs = corners(paper, 'uv');
  assert.ok(uvs.slice(0, 6).every(uv => inside(SHADOW_CELL, uv)), id);
  assert.ok(!uvs.slice(6).some(uv => inside(SHADOW_CELL, uv)), id);
  assert.ok(isTag(id, side, uvs.slice(-6)), `${id} tag is last`);
}));

// How far a point is from a body's surface, and whether it is inside one of its solids: they are, when all the faces
// together fill the view from there.
function near(body: THREE.BufferGeometry, p: Vec) {
  const points = corners(body), closest = new THREE.Vector3();
  let distance = Infinity, view = 0;
  for (let i = 0; i < points.length; i += 3) {
    const [a, b, c] = points.slice(i, i + 3);
    distance = Math.min(distance, new THREE.Triangle(a, b, c).closestPointToPoint(p, closest).distanceTo(p));
    const [u, v, w] = [a, b, c].map(q => q.clone().sub(p)), [l, m, n] = [u, v, w].map(q => q.length());
    view += 2 * Math.atan2(u.dot(v.clone().cross(w)), l * m * n + u.dot(v) * n + v.dot(w) * l + w.dot(u) * m);
  }
  return {distance, inside: view > 2 * Math.PI};
}

test('a tag is tied to its object, and its string stays outside it', () => {
  const loose: string[] = [];
  eachSide((id, side) => {
    // The string comes after the shadow's four points.
    const {body, paper} = bakeMemento(THREE, id, at(), 0, UP, side), from = paper.getAttribute('position');
    for (const i of [4, 5]) {
      const {distance, inside} = near(body, new THREE.Vector3().fromBufferAttribute(from, i));
      if (distance > (inside ? .001 : .002)) loose.push(`${id} ${side}: ${(distance * 1000).toFixed(1)} mm ${inside ? 'inside' : 'off'}`);
    }
    const middle = (pair: number) => new THREE.Vector3().fromBufferAttribute(from, 4 + 2 * pair).lerp(new THREE.Vector3().fromBufferAttribute(from, 5 + 2 * pair), .5);
    for (let k = 0; k < 24; k++) {
      const {distance, inside} = near(body, middle(Math.floor(k / 8)).lerp(middle(Math.floor(k / 8) + 1), k % 8 / 8));
      if (inside && distance > .001) loose.push(`${id} ${side}: string ${(distance * 1000).toFixed(1)} mm inside`);
    }
  });
  assert.deepEqual(loose, []);
});

test('a tag lies on the side asked for, as far as it is said to reach', () => {
  eachSide((id, side) => {
    const {paper} = bakeMemento(THREE, id, at(), 0, UP, side), tag = corners(paper).slice(-12), way = side === 'right' ? 1 : -1;
    const xs = tag.map(p => p.x * way), reach = tagReach(id, side);
    assert.ok(Math.min(...xs) + Math.max(...xs) > .03, `${id} ${side} is in the middle`);
    // All the paper but the shadow, seen from above by the visitor.
    const all = corners(paper).slice(6);
    assert.ok(Math.abs(Math.max(...all.map(p => p.x * way)) - reach.aside) < 1e-6, `${id} ${side} aside`);
    assert.ok(Math.abs(Math.max(...all.map(p => p.z)) - reach.near) < 1e-6, `${id} ${side} near`);
    assert.ok(reach.aside < .24 && reach.near < .175, `${id} ${side} reaches ${reach.aside}, ${reach.near}`);
  });
  each(id => {
    const [usual, same] = [bakeMemento(THREE, id, at(), 0, UP), bakeMemento(THREE, id, at(), 0, UP, usualSide(id))];
    assert.deepEqual(usual.paper.getAttribute('position').array, same.paper.getAttribute('position').array);
  });
});

test('at home a tag lies on the furniture its object lies on', () => {
  for (const {id, home} of MEMENTOS) {
    const piece = LAKESIDE_INTERIOR.furniture.find(e => e.id === home.on);
    if (!piece) continue;
    const {body, paper} = bakeMemento(THREE, id, home, KINDS[piece.kind].height, UP), box = footprint(piece);
    assert.ok(box);
    const lowest = [...corners(body), ...corners(paper).slice(6)];
    assert.ok(lowest.every(p => p.x > box.a[0] && p.x < box.a[1] && -p.z > box.d[0] && -p.z < box.d[1]), `${id} hangs over the edge`);
  }
});

test('no two tags share a cell', () => {
  const cells = [...MEMENTO_IDS.flatMap(id => [tagCell(id, 'left'), tagCell(id, 'right')]), SHADOW_CELL];
  for (const [u, v, du, dv] of cells) assert.ok(u >= 0 && v >= 0 && u + du <= 1 && v + dv <= 1);
  assert.equal(new Set(cells.map(([u, v]) => `${u},${v}`)).size, cells.length);
});

test('a tag\'s letters are as large as its width allows', () => {
  // Every letter half as wide as it is tall, near enough to a serif's.
  const measure = (line: string) => line.length * .5;
  for (const {tag, id} of MEMENTOS) {
    const {lines, size} = lettering(tag, measure), wide = Math.max(...lines.map(measure)) * size;
    assert.equal(lines.join(' '), tag, id);
    assert.ok(wide >= .7 && wide <= .8, `${id} fills ${wide}`);
  }
  assert.ok(lettering('The painting\'s view', measure).lines.length > 1);
});

test('without a document the atlas is made but not drawn', () => {
  assert.equal(typeof document, 'undefined');
  assert.ok(tagAtlas(THREE).isCanvasTexture);
});

test('a canvas that cannot be drawn on is an error, not twelve blank tags', t => {
  Object.defineProperty(globalThis, 'document', {configurable: true, value: {createElement: () => ({getContext: () => null})}});
  t.after(() => Reflect.deleteProperty(globalThis, 'document'));
  assert.throws(() => tagAtlas(THREE), /tags/);
});
