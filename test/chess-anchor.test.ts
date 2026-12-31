import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {KING, type Side} from '../shared/chess/board.ts';
import {mooring} from '../public/space/chess/anchor.ts';
import {centreOf} from '../public/space/chess/camera.ts';
import {PLAIN} from '../public/space/chess/finish.ts';
import {HEIGHTS, createPieces} from '../public/space/chess/pieces.ts';
import {browser, kept, table} from './chess-table.ts';

const MATE = 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7', FOOLS = 'f2f3 e7e5 g2g4 d8h4', STALEMATE = 'e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6 c8e6';
type Game = ReturnType<typeof table>;
const anchors = (it: Game, {reduced = false, rests = 0} = {}) => { const moored = mooring(); return () => moored(it.play, it.time, {reduced, rests}); };

test('whoever has lost has lowered it when a finished game is opened again, and in a draw both have', () => {
  for (const [moves, down] of [[MATE, [0, 1]], [FOOLS, [1, 0]], [STALEMATE, [1, 1]], ['e2e4 e7e5', [0, 0]]] as const) assert.deepEqual(anchors(table({storage: browser(kept(moves))}))(), down, moves);
});

test('it goes down when the game ends, after the last piece has come to rest, and Take back brings it up at once', async () => {
  const it = table({storage: browser(kept('e2e4 e7e5 d1h5 b8c6 f1c4 g8f6'))}), look = anchors(it); it.play.carryOn(); assert.deepEqual(look(), [0, 0]);
  it.move('h5f7'); const rests = it.time + 700, moored = mooring(); assert.deepEqual(it.play.phase, 'over');
  const seen = [look()[1]]; for (let i = 0; i < 40; i++) { await it.wait(50); seen.push(look()[1]); } assert.equal(seen[0], 0); assert.equal(seen.at(-1), 1); assert.ok(seen.every((v, i) => !i || v >= seen[i - 1])); assert.ok(seen.filter(v => v > 0 && v < 1).length > 5, 'it takes a moment'); assert.equal(look()[0], 0, 'and only the one who lost');
  it.play.takeBack(); assert.deepEqual(look(), [0, 0]);
  // With a piece still on its way, it waits.
  moored(it.play, it.time, {reduced: false, rests: 0}); it.move('h5f7'); for (; it.time < rests; await it.wait(50)); const later = it.time + 500; assert.deepEqual(moored(it.play, it.time, {reduced: false, rests: later}), [0, 0]); await it.wait(400); assert.deepEqual(moored(it.play, it.time, {reduced: false, rests: later}), [0, 0]); await it.wait(1500); assert.deepEqual(moored(it.play, it.time, {reduced: false, rests: 0}), [0, 1]);
});

test('resigning lowers yours, reduced motion does it at once, and a new game has both up', async () => {
  const it = table({storage: browser(kept('e2e4 e7e5'))}), look = anchors(it, {reduced: true}); it.play.carryOn(); look(); it.play.resign(); assert.deepEqual(look(), [1, 0]); it.play.begin({opponent: 'cook', minutes: 0, warnings: false}); assert.deepEqual(look(), [0, 0]);
  const late = table({storage: browser(kept('e2e4 e7e5', {minutes: 10, left: [300, 60_000]}))}), watch = anchors(late, {reduced: true}); late.play.carryOn(); watch(); await late.wait(2000); assert.equal(late.play.kept?.game.ending?.kind, 'time'); assert.deepEqual(watch(), [1, 0]);
});

test('a look back shows the game as it was, with both up, and then its end again', async () => {
  const it = table({slow: true, storage: browser(kept('e2e4 e7e5 d1h5 g8f6 a2a3 a7a6 h5e5 f8e7 e5e7 d8e7'))}), look = anchors(it); it.play.carryOn(); look(); it.play.resign(); look(); await it.wait(3000); assert.deepEqual(look(), [1, 0]);
  void it.play.lookBack(); while (it.crew.wondering) await it.crew.tell(); assert.ok(it.play.review?.points.length); assert.deepEqual(look(), [0, 0]); it.play.closeReview(); assert.deepEqual(look(), [1, 0], 'and it isn\'t lowered all over again');
});

test('a king holds his anchor up exactly as he always did, and lowered it stays on his own square', () => {
  const pieces = createPieces(THREE, {textures: PLAIN}), box = new THREE.Box3(), whole = (side: Side, anchor: number) => {
    pieces.place([{side, kind: KING, at: centreOf(4), lift: 0, opacity: 1, anchor}]); box.makeEmpty(); const matrix = new THREE.Matrix4(), v = new THREE.Vector3();
    pieces.group.traverse(mesh => { if (!(mesh instanceof THREE.InstancedMesh) || !mesh.count || mesh.name === 'contact') return; mesh.getMatrixAt(0, matrix); const p = mesh.geometry.getAttribute('position'); for (let i = 0; i < p.count; i++) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(matrix)); });
    return box.clone().translate(new THREE.Vector3(...centreOf(4)).negate());
  };
  for (const side of [0, 1] as const) {
    assert.ok(Math.abs(whole(side, 0).max.y - HEIGHTS[KING]) < 1e-6);
    for (let anchor = 0; anchor <= 1; anchor += .05) { const {min, max} = whole(side, anchor); for (const v of [min.x, max.x, min.z, max.z]) assert.ok(Math.abs(v) < .47, `${side} leaves his square at ${anchor}`); assert.ok(min.y > -1e-6 && max.y < HEIGHTS[KING] + .15, `${anchor}: ${min.y} to ${max.y}`); }
    const down = whole(side, 1); assert.ok(down.max.y < HEIGHTS[KING] - .2, 'his head is bare');
  }
  // What is tapped is the carving, and the anchor is part of it while it is up.
  const king = {side: 0, kind: KING, at: centreOf(4), lift: 0} as const, [x, , z] = centreOf(4); assert.ok(pieces.meets(king, [x, 1.35, z + 5], [0, 0, -1]) !== null); assert.equal(pieces.meets(king, [x + .25, 1.35, z + 5], [0, 0, -1]), null);
  pieces.dispose();
});

test('the rope and the ring that hangs from it meet, on the side that the visitor sees', () => {
  const pieces = createPieces(THREE, {textures: PLAIN}), matrix = new THREE.Matrix4();
  const points = (name: string) => { const mesh = pieces.group.getObjectByName(name); assert.ok(mesh instanceof THREE.InstancedMesh && mesh.count === 1, name); mesh.getMatrixAt(0, matrix); const p = mesh.geometry.getAttribute('position'); return Array.from({length: p.count}, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(matrix)); };
  for (const anchor of [1, .85, .71]) for (const side of [0, 1] as const) {
    pieces.place([{side, kind: KING, at: [0, 0, 0], lift: 0, opacity: 1, anchor}]); const [hung, rope] = ['anchor', 'post'].map(part => points(`${side ? 'dark' : 'light'}-${part}`)), name = `${side} at ${anchor}`;
    // The end of the rope is what lies furthest out, and the ring is the highest part of the anchor.
    const high = hung.reduce((most, {y}) => Math.max(most, y), 0), ring = hung.filter(({y}) => y > high - .11), far = rope.reduce((most, {z}) => Math.max(most, z), 0), end = rope.filter(({z}) => z > far - .05).reduce((low, v) => v.y < low.y ? v : low), gap = Math.min(...ring.map(v => v.distanceTo(end)));
    assert.ok(far > .3, `${name}: it hangs on the other side`); assert.ok(rope.every(({z}) => z > -.2), name); assert.ok(gap < .04, `${name}: the rope ends ${gap.toFixed(3)} short of the ring`);
  }
  pieces.dispose();
});
