import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {Board, KING, KNIGHT, QUEEN, START, square, type Kind, type Side} from '../shared/chess/board.ts';
import {BOX} from '../shared/lakeside-chess.ts';
import {HOME, blocking, centreOf, diveEye, nestEye, slotOf, type Eye} from '../public/space/chess/camera.ts';
import {HEIGHTS, carveInSteps, createPieces, type PieceAt} from '../public/space/chess/pieces.ts';
import {createSandglasses} from '../public/space/chess/sandglasses.ts';
import {createIsland, islandInSteps} from '../public/space/chess/scene.ts';
import {createSwallow} from '../public/space/chess/swallow.ts';
import {PLAIN, paintInSteps, paintTextures} from '../public/space/chess/finish.ts';

const KINDS: Kind[] = [1, 2, 3, 4, 5, 6], SIDES: Side[] = [0, 1];
const CROWDED = {
  'the start': START,
  'a knight behind a bishop': 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
  'a full middle game': 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10',
};
const SCREENS = [[1280, 800], [390, 844]] as const;

const standing = (board: Board, hidden: readonly number[] = []): PieceAt[] => Array.from({length: 64}, (_, at) => at).flatMap(at => {
  const piece = board.at(at);
  return piece && !hidden.includes(at) ? [{...piece, at: centreOf(at), lift: 0, opacity: 1}] : [];
});
const cameraAt = ({position, target, fov}: Eye, aspect: number) => {
  const camera = new THREE.PerspectiveCamera(fov, aspect, .05, 400);
  camera.position.set(...position); camera.lookAt(...target); camera.updateMatrixWorld();
  return camera;
};
const meshes = (root: THREE.Object3D) => {
  const found: THREE.Mesh<THREE.BufferGeometry>[] = [];
  root.traverse(o => { if (o instanceof THREE.Mesh && o.geometry instanceof THREE.BufferGeometry) found.push(o); });
  return found;
};
const carving = (group: THREE.Object3D, side: Side, kind: Kind) => {
  const mesh = group.getObjectByName(`${side ? 'dark' : 'light'}-${kind}`);
  assert.ok(mesh instanceof THREE.InstancedMesh, `no carving for ${side} ${kind}`);
  return mesh;
};
/** A king's anchor is a carving of its own, since he may lower it. */
const carvings = (group: THREE.Object3D, side: Side, kind: Kind) => { const anchor = group.getObjectByName(`${side ? 'dark' : 'light'}-anchor`); assert.ok(anchor instanceof THREE.InstancedMesh); return [carving(group, side, kind), ...kind === KING ? [anchor] : []]; };
const triangles = (mesh: THREE.Mesh<THREE.BufferGeometry>) => (mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3 * (mesh instanceof THREE.InstancedMesh ? mesh.count : 1);

// The head is the top two fifths of a piece, the same for every kind. Rays are cast over a grid across it as the camera sees it. Those that
// would meet the head if the piece stood alone are its size; those that still do among all the others are what shows.
function heads(group: THREE.Group, squares: readonly PieceAt[], camera: THREE.PerspectiveCamera, [width, height]: readonly [number, number], only: (index: number) => boolean = () => true) {
  group.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(), point = new THREE.Vector3(), GRID = 14, counted = new Map<object, number>();
  return squares.flatMap((piece, index) => {
    const parts = carvings(group, piece.side, piece.kind), [mesh] = parts, mine = counted.get(mesh) ?? 0; counted.set(mesh, mine + 1);
    if (!only(index)) return [];
    const from = piece.at[1] + HEIGHTS[piece.kind] * .6, box = new THREE.Box2();
    for (const position of parts.map(({geometry}) => geometry.getAttribute('position'))) for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).add(new THREE.Vector3(...piece.at));
      if (point.y < from) continue;
      point.project(camera); box.expandByPoint(new THREE.Vector2(point.x, point.y));
    }
    let whole = 0, seen = 0;
    for (let i = 0; i < GRID; i++) for (let j = 0; j < GRID; j++) {
      ray.setFromCamera(new THREE.Vector2(box.min.x + (box.max.x - box.min.x) * (i + .5) / GRID, box.min.y + (box.max.y - box.min.y) * (j + .5) / GRID), camera);
      const hits = ray.intersectObject(group, true), own = hits.find(hit => parts.some(part => part === hit.object) && hit.instanceId === mine);
      if (!own || own.point.y < from) continue;
      whole++; if (hits[0] === own) seen++;
    }
    assert.ok(whole > 20, 'the head was found');
    return [{index, piece, share: seen / whole, across: (box.max.x - box.min.x) / 2 * width, tall: (box.max.y - box.min.y) / 2 * height}];
  });
}

test('the colours of the squares are right', () => {
  const island = createIsland(THREE, {tier: 'full', textures: PLAIN}), box = meshes(island.scene).find(m => m.name === 'box');
  assert.ok(box); island.scene.updateMatrixWorld(true);
  const colour = box.geometry.getAttribute('color'), ray = new THREE.Raycaster();
  const brightness = (at: number) => {
    const [x, , z] = centreOf(at); ray.set(new THREE.Vector3(x, 3, z), new THREE.Vector3(0, -1, 0));
    const [hit] = ray.intersectObject(box); assert.ok(hit?.face && Math.abs(hit.point.y) < 1e-6, `square ${at} is level with 0`);
    return colour.getX(hit.face.a);
  };
  const light = brightness(square('h1')), dark = brightness(square('a1'));
  assert.ok(light > dark * 2, 'h1 is a light square');
  for (let at = 0; at < 64; at++) assert.ok(Math.abs(brightness(at) - ((at + (at >> 3)) % 2 ? light : dark)) < .15, `square ${at}`);
  assert.deepEqual(Board.fromFen(START).at(square('d8')), {side: 1, kind: QUEEN}); assert.ok(brightness(square('d8')) < light / 2, 'the dark queen stands on her own colour');
  island.dispose();
});

test('every head can be seen', async t => {
  const pieces = createPieces(THREE, {textures: PLAIN});
  for (const [name, fen] of Object.entries(CROWDED)) for (const size of SCREENS) {
    const squares = standing(Board.fromFen(fen)); pieces.place(squares);
    const found = heads(pieces.group, squares, cameraAt(nestEye(HOME, size[0] / size[1]), size[0] / size[1]), size);
    const worst = found.reduce((a, b) => b.share < a.share ? b : a), least = found.reduce((a, b) => b.across < a.across ? b : a);
    const say = ({piece, share, across}: typeof worst) => `${piece.side ? 'dark' : 'light'} ${piece.kind} at ${piece.at[0]},${piece.at[2]}: ${(share * 100).toFixed(0)}% shows, ${across.toFixed(1)} px across`;
    t.diagnostic(`${name}, ${size.join('x')}: least shown ${say(worst)}; smallest ${say(least)}`);
    assert.equal(found.length, squares.length);
    for (const head of found) assert.ok(head.share >= .6, `${name}: ${say(head)}`);
    if (size[0] === 390) for (const head of found) assert.ok(head.across >= 12, `${name}: ${say(head)}`);
  }
  pieces.dispose();
});

test('a dive shows its piece once what fills the lens is hidden', () => {
  const pieces = createPieces(THREE, {textures: PLAIN}), board = Board.fromFen(CROWDED['a full middle game']);
  for (const name of ['c6', 'c5', 'g4', 'e7', 'g1', 'f2', 'a8']) for (const yaw of [0, 2.2, 4.4]) {
    const at = square(name), piece = board.at(at); assert.ok(piece);
    const eye = diveEye(at, piece.kind, {yaw, pitch: 0}), squares = standing(board, blocking(eye, board)); pieces.place(squares);
    const [head] = heads(pieces.group, squares, cameraAt(eye, 1.6), [1280, 800], index => String(squares[index].at) === String(centreOf(at)));
    assert.ok(head.share >= .6, `${name} from ${yaw}: ${head.share}`);
  }
  pieces.dispose();
});

test('each carving stands on the board, inside its square, at its own height, facing the other side', () => {
  const {group, dispose} = createPieces(THREE, {textures: PLAIN});
  for (const side of SIDES) for (const kind of KINDS) {
    const cut = carvings(group, side, kind).map(({geometry}) => geometry), box = new THREE.Box3(), v = new THREE.Vector3(), name = `${side} ${kind}`;
    for (const points of cut.map(geometry => geometry.getAttribute('position'))) for (let i = 0; i < points.count; i++) box.expandByPoint(v.fromBufferAttribute(points, i));
    assert.ok(Math.abs(box.min.y) < 1e-6 && Math.abs(box.max.y - HEIGHTS[kind]) < 1e-6, `${name} is ${box.min.y} to ${box.max.y}`);
    for (const v of [box.min.x, box.max.x, box.min.z, box.max.z]) assert.ok(Math.abs(v) < .47, `${name} leaves its square`);
    for (const attribute of cut.flatMap(geometry => Object.keys(geometry.attributes).map(key => geometry.getAttribute(key)))) assert.ok(Array.from(attribute.array).every(Number.isFinite), name);
  }
  // The nose reaches further from the middle than any spine or fin of the head.
  const nose = (side: Side) => {
    const p = carving(group, side, KNIGHT).geometry.getAttribute('position'), found = {reach: 0, z: 0};
    for (let i = 0; i < p.count; i++) { const reach = Math.hypot(p.getX(i), p.getZ(i)); if (p.getY(i) > HEIGHTS[KNIGHT] * .7 && reach > found.reach) Object.assign(found, {reach, z: p.getZ(i)}); }
    return found.z;
  };
  assert.ok(nose(0) < -.12 && nose(1) > .12, 'the seahorses face each other');
  dispose();
});

test('the budget holds', t => {
  const island = createIsland(THREE, {tier: 'full', textures: PLAIN}), pieces = createPieces(THREE, {textures: PLAIN}), swallow = createSwallow(THREE, {textures: PLAIN}), glasses = createSandglasses(THREE, {material: island.material});
  // The most there ever is: a timed game that is drawn with everything still on the board, so that both kings have lowered their anchors.
  pieces.place(standing(Board.fromFen(START)).map(piece => piece.kind === KING ? {...piece, anchor: 1} : piece)); for (const name of ['light-post', 'dark-post', 'light-anchor', 'dark-anchor']) { const mesh = pieces.group.getObjectByName(name); assert.ok(mesh instanceof THREE.InstancedMesh && mesh.count === 1 && mesh.castShadow, name); }
  island.scene.add(pieces.group, swallow.group, glasses.group);
  // The full tier draws whatever casts a shadow twice. Far hills and ships are counted although the nest doesn't see them.
  let calls = 0, faces = 0, carved = 0;
  for (const mesh of meshes(island.scene)) { const passes = mesh.castShadow ? 2 : 1; calls += passes; faces += triangles(mesh) * passes; }
  pieces.group.traverse(o => { if (o instanceof THREE.InstancedMesh) carved += triangles(o); });
  t.diagnostic(`${calls} draw calls and ${faces} triangles with shadows; the pieces alone are ${pieces.triangles}`);
  assert.equal(pieces.triangles, carved);
  assert.ok(calls <= 80, `${calls} draw calls`); assert.ok(faces <= 199000, `${faces} triangles, of 200,000 with 1,000 left over`);
  const [bird, arrow, line] = ['swallow', 'arrow', 'attack'].map(name => { const mesh = swallow.group.getObjectByName(name); assert.ok(mesh instanceof THREE.Mesh); return triangles(mesh); });
  t.diagnostic(`the swallow is ${bird} triangles, its arrow ${arrow} and the line of attack ${line}`); assert.ok(bird * 2 <= 2500, `${bird} triangles, drawn twice`); assert.ok(arrow <= 500); assert.ok(line <= 200); assert.equal(swallow.triangles, bird + arrow + line);
  glasses.dispose(); swallow.dispose(); pieces.dispose(); island.dispose();
});

test('the sides differ without colour', () => {
  const {group, dispose} = createPieces(THREE, {textures: PLAIN});
  // Compared as outlines: the furthest the carving reaches at each height and bearing. Turning a piece about is not a difference.
  const outline = (side: Side, kind: Kind) => {
    const p = carving(group, side, kind).geometry.getAttribute('position'), reach = new Float32Array(60 * 24), turn = side ? -1 : 1;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) * turn, z = p.getZ(i) * turn, row = Math.min(59, Math.floor(p.getY(i) / HEIGHTS[kind] * 60)), column = Math.floor((Math.atan2(z, x) / Math.PI / 2 + .5) * 24) % 24;
      reach[row * 24 + column] = Math.max(reach[row * 24 + column], Math.hypot(x, z));
    }
    return reach;
  };
  for (const kind of KINDS) {
    const [light, dark] = SIDES.map(side => outline(side, kind)), differ = light.filter((v, i) => Math.abs(v - dark[i]) > .012).length;
    assert.ok(differ >= 24, `kind ${kind}: only ${differ} places differ`);
  }
  dispose();
});

test('pieces go where they are put, fade and leave', () => {
  const pieces = createPieces(THREE, {textures: PLAIN}), matrix = new THREE.Matrix4(), at = new THREE.Vector3();
  pieces.place([{side: 0, kind: 5, at: centreOf(3), lift: .5, opacity: 1}, {side: 1, kind: 1, at: slotOf(1, 2), lift: 0, opacity: .4}, {side: 1, kind: 1, at: centreOf(9), lift: 0, opacity: 0}]);
  const queen = carving(pieces.group, 0, 5), pawn = carving(pieces.group, 1, 1);
  queen.getMatrixAt(0, matrix); at.setFromMatrixPosition(matrix);
  assert.deepEqual(at.toArray(), [-.5, .5, 3.5]);
  assert.equal(queen.count, 1); assert.equal(pawn.count, 1, 'a piece that has faded right away is not drawn');
  assert.ok(Math.abs(pawn.geometry.getAttribute('fade').getX(0) - .4) < 1e-6);
  assert.ok(pieces.triangles > 0); pieces.place([]); assert.equal(pieces.triangles, 0);
  // Nine queens of one side, as promotions allow.
  pieces.place(Array.from({length: 9}, (_, i) => ({side: 0, kind: 5, at: centreOf(i), lift: 0, opacity: 1}) as const)); assert.equal(queen.count, 9);
  pieces.dispose();
});

test('the marks say which squares, and clear', () => {
  const island = createIsland(THREE, {tier: 'light', textures: PLAIN}), overlay = meshes(island.scene).find(m => m.name === 'marks');
  assert.ok(overlay && overlay.material instanceof THREE.ShaderMaterial);
  const data: unknown = overlay.material.uniforms.squares.value.image.data; assert.ok(data instanceof Uint8Array);
  const bits = (name: string) => data[square(name) * 4];
  const none = {from: null, quiet: [], captures: [], last: null, check: null, cursor: null};
  assert.equal(overlay.visible, false);
  island.mark({...none, from: square('e2'), quiet: [square('e3'), square('e4')], captures: [square('d3')], last: [square('g8'), square('f6')], check: square('e8'), cursor: square('e4')});
  assert.equal(overlay.visible, true);
  const kinds = [bits('e2'), bits('e3'), bits('d3'), bits('g8'), bits('e8')];
  assert.equal(new Set(kinds).size, 5, 'each means something different'); assert.ok(kinds.every(Boolean));
  assert.equal(bits('g8'), bits('f6')); assert.equal(bits('e4') & bits('e3'), bits('e3')); assert.notEqual(bits('e4'), bits('e3')); assert.equal(bits('a1'), 0);
  island.mark(none); assert.equal(overlay.visible, false); assert.ok(data.every((v, i) => i % 4 || v === 0));
  island.dispose();
});

test('every tier builds and changes in place, with its own water, and only the full one casts shadows', () => {
  const island = createIsland(THREE, {tier: 'plain', textures: PLAIN}), sea = meshes(island.scene).find(m => m.name === 'sea')?.material; assert.ok(sea instanceof THREE.ShaderMaterial);
  const suns: THREE.DirectionalLight[] = []; island.scene.traverse(o => { if (o instanceof THREE.DirectionalLight) suns.push(o); });
  assert.equal(suns.length, 1); const before = meshes(island.scene).length;
  for (const [tier, casts] of [['full', true], ['light', false], ['plain', false], ['full', true]] as const) { island.resize(tier); assert.equal(suns[0].castShadow, casts, tier); }
  const seen = new Set<unknown>(), detail = () => sea.defines.DETAIL;
  for (const tier of ['plain', 'light', 'full']) { const compiled = sea.version; island.resize(tier); assert.ok(sea.version > compiled, `the water for ${tier} is compiled afresh`); seen.add(detail()); }
  assert.equal(seen.size, 3, 'each tier has its own water');
  // The renderer makes the shadow map on the first full frame. It is large, so leaving that tier lets it go.
  const {shadow} = suns[0], map = new THREE.WebGLRenderTarget(4, 4); let freed = 0; map.addEventListener('dispose', () => freed++); shadow.map = map;
  island.resize('full'); assert.equal(freed, 0); island.resize('light'); assert.equal(freed, 1); assert.equal(shadow.map, null);
  assert.equal(meshes(island.scene).length, before); island.update(3); island.dispose();
});

test('the ships sail bow first, clear of the box and the shores', () => {
  const island = createIsland(THREE, {tier: 'light', textures: PLAIN}), shores = meshes(island.scene).find(m => m.name === 'shores'), ships = meshes(island.scene).filter(m => m.name.startsWith('ship-')); assert.ok(shores); assert.equal(ships.length, 2);
  const land = shores.geometry.getAttribute('position');
  for (const ship of ships) for (let seconds = 0; seconds < 3600; seconds += 180) {
    island.update(seconds); const {x, z} = ship.position, bow = new THREE.Vector3(0, 0, -1).applyQuaternion(ship.quaternion);
    let nearest = Infinity; for (let i = 0; i < land.count; i++) nearest = Math.min(nearest, Math.hypot(land.getX(i) - x, land.getZ(i) - z));
    assert.ok(Math.hypot(x, z) > 20 && nearest > 2, `${ship.name} is ${nearest} from land at ${seconds} s`);
    island.update(seconds + 5); assert.ok((ship.position.x - x) * bow.x + (ship.position.z - z) * bow.z > .3, `${ship.name} goes astern`);
  }
  island.dispose();
});

test('everything made is freed, and painted textures belong to whoever painted them', () => {
  const textures = paintTextures(THREE), kept: (THREE.Texture | null)[] = [textures.wood, textures.water];
  assert.ok(kept.every(Boolean), 'the painted grain and water need no browser'); assert.equal(textures.letters, null);
  let freed = 0; for (const texture of kept) texture?.addEventListener('dispose', () => freed++);
  const island = createIsland(THREE, {tier: 'full', textures}), pieces = createPieces(THREE, {textures}); island.scene.add(pieces.group);
  const alive = new Set<unknown>(), watch = (thing: {addEventListener(type: 'dispose', heard: () => void): void}) => { alive.add(thing); thing.addEventListener('dispose', () => alive.delete(thing)); };
  island.scene.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    watch(o.geometry); watch(o.material); if (o.customDepthMaterial) watch(o.customDepthMaterial);
    if (o instanceof THREE.InstancedMesh) watch(o);
    if (o.material instanceof THREE.ShaderMaterial) for (const {value} of Object.values(o.material.uniforms)) if (value instanceof THREE.Texture && !kept.includes(value)) watch(value);
  });
  assert.ok(alive.size > 20); pieces.dispose(); assert.equal(pieces.group.parent, null); island.dispose();
  assert.equal(alive.size, 0); assert.equal(freed, 0);
  textures.dispose(); assert.equal(freed, 2);
});

test('the paint is the same every time', () => {
  const [a, b] = [paintTextures(THREE), paintTextures(THREE)];
  for (const slot of ['wood', 'water'] as const) assert.deepEqual(a[slot]?.image.data, b[slot]?.image.data);
  a.dispose(); b.dispose();
});

test('a texture that can\'t be painted is done without, and the others are not', t => {
  const warn = t.mock.method(console, 'warn', () => {}), short = (nth: number) => ({...THREE, DataTexture: class extends THREE.DataTexture { constructor(...given: ConstructorParameters<typeof THREE.DataTexture>) { super(...given); if (!nth--) throw new Error('no room for it'); } }});
  for (const [nth, missing] of ['wood', 'water'].entries()) { const {dispose, ...painted} = paintTextures(short(nth) as unknown as typeof THREE); assert.deepEqual(Object.entries(painted).filter(([key, texture]) => key !== 'letters' && !texture).map(([key]) => key), [missing]); dispose(); }
  assert.equal(warn.mock.callCount(), 2);
});

test('building in steps makes the same set, and one given up is cleared away', () => {
  // The set is made while its visitor is still in the cabin, which has to go on being drawn in between.
  const textures = paintTextures(THREE), whole = createPieces(THREE, {textures}), many = <T>(steps: Iterator<void, T>) => { let count = 0; for (;;) { const {done, value} = steps.next(); if (done) return {count, value}; count++; } };
  const painted = many(paintInSteps(THREE)), carved = many(carveInSteps(THREE, {textures})), island = many(islandInSteps(THREE, {tier: 'full', textures}));
  for (const {count} of [painted, carved, island]) assert.ok(count > 100, `${count} steps`);
  const [one, two] = [whole, carved.value].map(({group}) => meshes(group)); assert.equal(one.length, two.length);
  one.forEach((mesh, i) => { assert.equal(mesh.name, two[i].name); assert.ok(mesh.geometry.getAttribute('position').count); for (const name of Object.keys(mesh.geometry.attributes)) assert.deepEqual(mesh.geometry.getAttribute(name).array, two[i].geometry.getAttribute(name).array, `${mesh.name}: ${name}`); });
  // Given up when all twelve carvings, the anchors and their posts are finished but not yet stood together, none of them is kept.
  const {dispose} = THREE.BufferGeometry.prototype, gone = new Set<number>(), steps: Iterator<void, unknown> = carveInSteps(THREE, {textures});
  THREE.BufferGeometry.prototype.dispose = function() { gone.add(this.id); dispose.call(this); };
  try { for (let i = 0; i < carved.count; i++) steps.next(); gone.clear(); steps.return?.(); } finally { THREE.BufferGeometry.prototype.dispose = dispose; }
  assert.equal(gone.size, 16);
  whole.dispose(); carved.value.dispose(); island.value.dispose();
});

test('the far hills are left open behind, where nobody at the board can see it', () => {
  const island = createIsland(THREE, {tier: 'light', textures: PLAIN}), hills = island.scene.getObjectByName('shores'); assert.ok(hills instanceof THREE.Mesh); hills.material = new THREE.MeshBasicMaterial({side: THREE.DoubleSide}); hills.updateMatrixWorld();
  const {position} = hills.geometry.attributes, index = hills.geometry.index, points = Array.from({length: position.count}, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i)), edges = new Map<string, {n: number; at: InstanceType<typeof THREE.Vector3>}>();
  const key = (v: InstanceType<typeof THREE.Vector3>) => v.toArray().map(n => n.toFixed(3)).join(), corner = (i: number) => points[index ? index.getX(i) : i] ?? assert.fail();
  for (let i = 0; i < (index?.count ?? position.count); i += 3) for (const [m, n] of [[0, 1], [1, 2], [2, 0]] as const) { const a = corner(i + m), b = corner(i + n), name = [key(a), key(b)].sort().join(' '), edge = edges.get(name) ?? {n: 0, at: a.clone().add(b).divideScalar(2)}; edge.n++; edges.set(name, edge); }
  // What belongs to one face alone is the edge of the opening, or the foot, which is under water or just above it.
  const open = [...edges.values()].filter(({n, at}) => n === 1 && at.y > BOX.sea + 1).map(({at}) => at), ray = new THREE.Raycaster(); assert.ok(open.length > 60);
  for (let turn = 0; turn < 12; turn++) for (const [far, high] of [[5, .3], [12, 17], [21, 7]] as const) { const eye = new THREE.Vector3(Math.sin(turn / 6 * Math.PI) * far, high, Math.cos(turn / 6 * Math.PI) * far);
    for (const at of open) { const way = at.clone().sub(eye), long = way.length(); ray.set(eye, way.normalize()); assert.ok((ray.intersectObject(hills)[0]?.distance ?? Infinity) < long - .05, `seen from ${key(eye)}: ${key(at)}`); } }
  island.dispose();
});
