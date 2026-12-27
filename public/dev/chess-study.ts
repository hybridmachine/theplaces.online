import {required} from '../../shared/guards.ts';
// The chess world on its own, for building and judging. Nothing moves by the rules here. Any of these can be asked for together:
//   ?fen=…                     any position, as FEN
//   ?tier=full|light|plain     how much is drawn
//   ?turn=0&tilt=.9&zoom=1     where the crow's nest looks from
//   ?dive=c6&yaw=0&pitch=0     beside the piece on that square
//   ?way=.5                    stopped at this point of the way back up from that dive
//   ?marks=1, ?lost=1          every kind of mark, and pieces laid in all the slots
//   ?textures=0                as if no texture could be painted
//   ?still=1, ?bare=1          a sea held still, and no controls over the picture
import * as THREE from '../assets/vendor/three-0.170.0.module.js';
import {Board, START, nameOf, square, type Kind, type Side, type Square} from '../../shared/chess/board.ts';
import {HOME, between, blocking, centreOf, clampNest, diveEye, fillsLens, nestEye, slotOf, type Eye} from '../space/chess/camera.ts';
import {PLAIN, paintTextures} from '../space/chess/finish.ts';
import {createPieces, type PieceAt} from '../space/chess/pieces.ts';
import {createIsland, type Marks} from '../space/chess/scene.ts';

const asked = new URLSearchParams(location.search), number = (name: string, otherwise: number) => { const value = Number(asked.get(name) ?? otherwise); return Number.isFinite(value) ? value : otherwise; };
const find = <T extends Element>(selector: string) => required(document.querySelector<T>(selector), selector);
const canvas = find<HTMLCanvasElement>('#world'), status = find<HTMLElement>('#status'), tiers = find<HTMLSelectElement>('#tier'), positions = find<HTMLSelectElement>('#position'), marked = find<HTMLInputElement>('#marked'), lost = find<HTMLInputElement>('#lost');
const POSITIONS: Record<string, string> = {
  'The start': START,
  'A knight behind a bishop': 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
  'A full middle game': 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10',
  'The approved pictures': 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQ1RK1 w - - 0 1'
};
const fen = asked.get('fen'); if (fen) POSITIONS['As asked'] = fen;
for (const name of Object.keys(POSITIONS)) positions.add(new Option(name, name, false, fen !== null && name === 'As asked'));
document.body.classList.toggle('bare', asked.get('bare') === '1');
marked.checked = asked.get('marks') === '1'; lost.checked = asked.get('lost') === '1'; tiers.value = ['light', 'plain'].find(tier => tier === asked.get('tier')) ?? 'full';

const start = performance.now(), renderer = new THREE.WebGLRenderer({canvas, antialias: true, powerPreference: 'low-power'});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const textures = asked.get('textures') === '0' ? null : paintTextures(THREE), island = createIsland(THREE, {tier: tiers.value, textures: textures ?? PLAIN}), pieces = createPieces(THREE, {textures: textures ?? PLAIN});
island.scene.add(pieces.group);
const camera = new THREE.PerspectiveCamera(42, 1, .05, 600), built = performance.now() - start, still = asked.get('still') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches;

let board = Board.fromFen(START), nest = clampNest({turn: number('turn', HOME.turn), tilt: number('tilt', HOME.tilt), zoom: number('zoom', HOME.zoom)});
let dive: {at: Square; kind: Kind; look: {yaw: number; pitch: number}} | null = null, going: {from: Eye; since: number} | null = null, eye: Eye = nestEye(nest, 1);

const goal = () => dive ? diveEye(dive.at, dive.kind, dive.look) : nestEye(nest, camera.aspect);
const travel = (next: typeof dive) => { going = still ? null : {from: eye, since: performance.now()}; dive = next; };
const plunge = (at: Square) => { const piece = board.at(at); if (piece) travel({at, kind: piece.kind, look: {yaw: 0, pitch: 0}}); };

const NONE: Marks = {from: null, quiet: [], captures: [], last: null, check: null, cursor: null};
const EVERY: Marks = {from: square('c4'), quiet: ['b3', 'b5', 'a6', 'd5', 'e6'].map(square), captures: [square('f7')], last: [square('g8'), square('f6')], check: square('e8'), cursor: square('d5')};
// As many as a side can lose, the queen among them.
const LOST: Kind[] = [1, 1, 3, 2, 4, 5, 3, 2, 1, 4, 1, 1, 1, 1, 1];
function setOut() {
  board = Board.fromFen(POSITIONS[positions.value] ?? START); travel(null); going = null;
  island.mark(marked.checked ? EVERY : NONE);
}
function stand() {
  const standing: PieceAt[] = [], hidden = blocking(eye, board);
  for (let at = 0; at < 64; at++) { const piece = board.at(at); if (piece && !hidden.includes(at)) standing.push({...piece, at: centreOf(at), lift: 0, opacity: 1}); }
  if (lost.checked) for (const side of [0, 1] satisfies Side[]) LOST.forEach((kind, i) => { const at = slotOf(side, i); if (!fillsLens(eye, at, kind)) standing.push({side, kind, at, lift: 0, opacity: 1}); });
  pieces.place(standing);
}

const pointers = new Map<number, {x: number; y: number}>();
canvas.addEventListener('pointerdown', event => { canvas.setPointerCapture(event.pointerId); pointers.set(event.pointerId, {x: event.clientX, y: event.clientY}); });
canvas.addEventListener('pointermove', event => {
  const was = pointers.get(event.pointerId); if (!was || pointers.size > 1) return;
  const x = (event.clientX - was.x) * .006, y = (event.clientY - was.y) * .005; pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
  if (dive) dive.look = {yaw: dive.look.yaw - x, pitch: Math.min(1.3, Math.max(-.3, dive.look.pitch + y))};
  else nest = clampNest({turn: nest.turn - x, tilt: nest.tilt + y, zoom: nest.zoom});
});
for (const type of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(type, event => pointers.delete(event.pointerId));
canvas.addEventListener('wheel', event => { event.preventDefault(); nest = clampNest({...nest, zoom: nest.zoom * Math.exp(-event.deltaY * .001)}); }, {passive: false});
canvas.addEventListener('dblclick', event => {
  const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(event.clientX / innerWidth * 2 - 1, 1 - event.clientY / innerHeight * 2), camera);
  const [hit] = ray.intersectObject(pieces.group), at = new THREE.Vector3(), matrix = new THREE.Matrix4();
  if (!(hit?.object instanceof THREE.InstancedMesh) || hit.instanceId === undefined) return;
  hit.object.getMatrixAt(hit.instanceId, matrix); at.setFromMatrixPosition(matrix);
  if (Math.abs(at.x) < 4) plunge(Math.round(at.x + 3.5) + Math.round(3.5 - at.z) * 8);
});
find('#rise').addEventListener('click', () => { nest = HOME; travel(null); });
find('#down').addEventListener('click', () => { nest = clampNest({...HOME, tilt: Math.PI}); travel(null); });
document.addEventListener('keydown', event => { if (event.key === 'Escape') travel(null); });
positions.addEventListener('change', setOut); marked.addEventListener('change', () => island.mark(marked.checked ? EVERY : NONE)); tiers.addEventListener('change', () => island.resize(tiers.value));

const fit = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; };
addEventListener('resize', fit); fit(); setOut();
const first = asked.get('dive'); if (first) { plunge(square(first)); if (dive) Object.assign(dive, {look: {yaw: number('yaw', 0), pitch: number('pitch', 0)}}); going = null; }
const way = asked.has('way') ? number('way', 0) : null;

let frames = 0;
renderer.setAnimationLoop(now => {
  const t = going ? Math.min(1, Math.max(0, now - going.since) / 1400) : 1;
  eye = going ? between(going.from, goal(), t) : way === null ? goal() : between(goal(), nestEye(nest, camera.aspect), way); if (t === 1) going = null;
  camera.position.set(...eye.position); camera.lookAt(...eye.target); camera.fov = eye.fov; camera.updateProjectionMatrix();
  stand(); island.update(still ? 40 : now / 1000);
  renderer.render(island.scene, camera);
  if (frames++ % 30 === 2) {
    const {render: {calls, triangles}, memory} = renderer.info;
    status.textContent = `${dive ? `Beside ${nameOf(dive.at)}` : 'From the nest'} · ${calls} draw calls · ${triangles} triangles\nBuilt in ${built.toFixed(0)} ms · ${memory.geometries} geometries · ${memory.textures} textures`;
    document.body.dataset.ready = 'yes';
  }
});
