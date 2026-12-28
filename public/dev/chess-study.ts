import {required} from '../../shared/guards.ts';
// The chess world on its own, with a plain game in it: no clocks, and nothing kept. Any of these can be asked for together:
//   ?opponent=boy|cook|carpenter|naturalist|captain
//   ?moves=e2e4,e7e5           a game that has begun so
//   ?tier=full|light|plain     how much is drawn
//   ?turn=0&tilt=.9&zoom=1     where the crow's nest looks from
//   ?dive=c6&yaw=0&pitch=0     beside the piece on that square
//   ?fen=…                     any position, as FEN, to look at and not to play
//   ?marks=1, ?lost=1          with that, every kind of mark, and pieces laid in all the slots
//   ?textures=0                as if no texture could be painted
//   ?still=1, ?bare=1          a sea held still, and no controls over the picture
import * as THREE from '../assets/vendor/three-0.170.0.module.js';
import {Board, DARK, LIGHT, moveText, parseMove, square, type Kind, type Move, type Square} from '../../shared/chess/board.ts';
import {boardOf, lost, newGame, play, taken, type Game} from '../../shared/chess/game.ts';
import {PIECE_NAMES, describeEnding, describeSquare, inWords} from '../../shared/chess/notation.ts';
import {OPPONENTS} from '../../shared/chess/opponents.ts';
import {HOME, centreOf} from '../space/chess/camera.ts';
import {Cancelled, createEngine, pauseFor} from '../space/chess/engine.ts';
import {PLAIN, paintTextures} from '../space/chess/finish.ts';
import {BoardInput, type Intentions, type Point} from '../space/chess/input.ts';
import {BoardKeys} from '../space/chess/keys.ts';
import {animate, piecesAt, settle, type Held, type Moving} from '../space/chess/motion.ts';
import {HEIGHTS, createPieces} from '../space/chess/pieces.ts';
import {createIsland, type Marks} from '../space/chess/scene.ts';
import {BoardView} from '../space/chess/view.ts';

const asked = new URLSearchParams(location.search), number = (name: string, otherwise: number) => { const value = Number(asked.get(name) ?? otherwise); return Number.isFinite(value) ? value : otherwise; };
const find = <T extends Element>(selector: string) => required(document.querySelector<T>(selector), selector);
const canvas = find<HTMLCanvasElement>('#world'), surface = find<HTMLElement>('#chess-board'), say = find<HTMLElement>('#say'), status = find<HTMLElement>('#status'), lastSaid = find<HTMLElement>('#last'), spoken = find<HTMLElement>('#spoken');
const opponents = find<HTMLSelectElement>('#opponent'), fresh = find<HTMLButtonElement>('#new'), riser = find<HTMLButtonElement>('#rise'), whole = find<HTMLButtonElement>('#whole'), promotion = find<HTMLElement>('#promotion'), tools = find<HTMLElement>('#tools'), tiers = find<HTMLSelectElement>('#tier'), figures = find<HTMLElement>('#figures');
for (const {id, name, label} of OPPONENTS) opponents.add(new Option(`${name} · ${label}`, id, false, id === asked.get('opponent')));
document.body.classList.toggle('bare', asked.get('bare') === '1'); tiers.value = ['light', 'plain'].find(tier => tier === asked.get('tier')) ?? 'full';

// ——— The world ———

const start = performance.now(), renderer = new THREE.WebGLRenderer({canvas, antialias: true, powerPreference: 'low-power'});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const textures = asked.get('textures') === '0' ? null : paintTextures(THREE), island = createIsland(THREE, {tier: tiers.value, textures: textures ?? PLAIN}), pieces = createPieces(THREE, {textures: textures ?? PLAIN});
island.scene.add(pieces.group);
const camera = new THREE.PerspectiveCamera(42, 1, .05, 600), built = performance.now() - start, still = asked.get('still') === '1', calm = matchMedia('(prefers-reduced-motion: reduce)');
const view = new BoardView({reduced: still || calm.matches}), leaving = new AbortController(), {signal} = leaving;
calm.addEventListener('change', () => { view.reduced = still || calm.matches; }, {signal});

// ——— The game ———

const study = asked.get('fen'), engine = createEngine();
let game: Game = newGame(), board = boardOf(game), gone: [Kind[], Kind[]] = [[], []], seed = 0, rival = OPPONENTS[0];
let moving: Moving | null = null, thinking = false, failed = false, round = 0;
let selected: Square | null = null, choosing: {from: Square; to: Square} | null = null, wait: ReturnType<typeof setTimeout> | undefined, taking: ReturnType<typeof setTimeout> | undefined, aim: Square | null = null;
// The piece in the hand. `off` is how far it was from the pointer when picked up, which it makes good in the first moments.
let held: {square: Square; at: [number, number, number]; lift: number; off: [number, number]; since: number} | null = null;
let marker = false, note = '', hand: keyof typeof HAND = 'mouse', early = false, unsure = false;
const raised = new Map<Square, number>();

const HAND = {mouse: .3, touch: .6}, REST = .14, GATHER = 110, SECOND = 350;   // how high in the hand, where a finger would hide it lower down, and when chosen, in squares; and in ms, to come to the hand, and for a second tap to come
const now = () => performance.now(), gliding = () => moving !== null && now() < moving.until;
/** Whether a piece may be touched. Presses that come at any other time do nothing, then or later. */
const yours = () => !study && !game.ending && !thinking && !failed && !choosing && !gliding() && !view.diving && board.turn === LIGHT;
const ways = (from: Square | null) => from === null ? [] : board.moves().filter(move => move.from === from);
const mine = (at: Square | null) => at !== null && board.at(at)?.side === LIGHT;

function mark() {
  const legal = ways(selected), last = game.moves.at(-1), captures = legal.filter(move => taken(board, move)).map(({to}) => to);
  const marks: Marks = {from: selected, quiet: legal.map(({to}) => to).filter(to => !captures.includes(to)), captures, last: last ? [last.from, last.to] : null, check: board.inCheck() ? board.kingOf(board.turn) : null, cursor: aim ?? (marker ? keys.square : null)};
  island.mark(study && asked.get('marks') === '1' ? {from: square('c4'), quiet: ['b3', 'b5', 'a6', 'd5', 'e6'].map(square), captures: [square('f7')], last: [square('g8'), square('f6')], check: square('e8'), cursor: square('d5')} : marks);
}
const write = (element: Element, text: string) => { if (element.textContent !== text) element.textContent = text; };   // or it would be read out again
/** Only the buttons for the view, which change as it is turned. */
function offer() { riser.hidden = !view.diving; whole.hidden = view.diving || !view.changed; }
/** Puts everything on the page in words. */
function tell() {
  const {moves, ending} = game, check = !ending && board.inCheck(), last = moves.at(-1), who = moves.length % 2 ? 'You' : rival.name;
  write(status, study ? 'A position to look at' : ending ? describeEnding(game) : failed ? `${rival.name} can't go on. Start a new game.` : choosing ? 'What will your pawn become?'
    : board.turn === DARK ? `${check ? 'Check. ' : ''}${rival.name} is thinking…` : (check ? 'Check. Your king is attacked.' : 'Your move') + (view.diving ? (check ? ' Rise to play.' : '. Rise to play.') : ''));
  write(lastSaid, ending ? '' : note || (last ? `${who}: ${inWords(boardOf(game, moves.length - 1), last)}` : study ? '' : 'You play the light pieces. Tap one, or drag it.'));
  say.className = ending ? 'over' : check ? 'check' : '';
  promotion.hidden = !choosing; tools.hidden = !!choosing; offer();
  fresh.textContent = moves.length && !ending && opponents.value !== rival.id ? 'New game with this opponent' : 'New game';
  surface.dataset.moves = moves.map(moveText).join(' '); surface.dataset.state = ending ? 'over' : choosing ? 'choosing' : board.turn === DARK ? 'thinking' : 'yours';
}
const refresh = () => { mark(); tell(); };
function choose(at: Square | null) {
  clearTimeout(taking); aim = null; selected = at; note = '';
  const piece = at === null ? null : board.at(at); if (piece && !ways(at).length) note = `That ${PIECE_NAMES[piece.kind]} can't move just now.`;
  refresh();
}

function make(move: Move, from?: Held) {
  const before = board; raised.set(move.to, from ? 0 : raised.get(move.from) ?? 0); raised.delete(move.from);
  moving = animate(before, move, now(), view.reduced, from); game = play(game, move); board = boardOf(game); gone = [lost(game, 0), lost(game, 1)]; choosing = null; choose(null);
  if (!game.ending && board.turn === DARK) void reply(taken(before, move) ? move : null);
}
async function reply(last: Move | null) {
  const asking = ++round, since = now(), stood = boardOf(newGame()), history = game.moves.map(move => { const placement = stood.placement(); stood.make(move); return placement; }); thinking = true;
  try {
    const move = await engine.chooseMove(board.fen(), rival.id, seed, history), ready = Math.max(since + pauseFor(board, last, move, Math.random()), moving?.until ?? 0);
    wait = setTimeout(() => { if (asking === round) { thinking = false; make(move); } }, ready - now());
  } catch (error) {
    if (error instanceof Cancelled || asking !== round) return;
    console.error(error); thinking = false; failed = true; tell();
  }
}
/** Moves there, or asks first what a pawn is to become. */
function go(from: Square, to: Square, letGo?: Held) {
  const found = ways(from).filter(move => move.to === to), [move] = found;
  if (found.length === 1) { make(move, letGo); return; }
  // It waits above the square it is going to.
  const victim = board.at(to), [x, , z] = centreOf(to), at = letGo?.at ?? centreOf(from);
  held = {square: from, at: [x, 0, z], lift: victim ? HEIGHTS[victim.kind] + .04 : HAND.mouse, off: [at[0] - x, at[2] - z], since: now()}; choosing = {from, to}; choose(null); aim = to; mark();
  if (marker) promotion.querySelector('button')?.focus();
}
function begin(moves: readonly string[] = []) {
  engine.cancel(); round++; clearTimeout(wait); clearTimeout(taking); thinking = failed = false; moving = held = choosing = null; raised.clear(); view.rise(now());
  rival = OPPONENTS.find(({id}) => id === opponents.value) ?? OPPONENTS[0]; seed = Math.floor(Math.random() * 2 ** 32);
  game = moves.reduce((played, move) => play(played, parseMove(move)), newGame()); board = study ? Board.fromFen(study) : boardOf(game); gone = [lost(game, 0), lost(game, 1)];
  if (study && asked.get('lost') === '1') gone = [[1, 1, 3, 2, 4, 5, 3, 2, 1, 4, 1, 1, 1, 1, 1], [1, 1, 3, 2, 4, 5, 3, 2, 1, 4, 1, 1, 1, 1, 1]];
  choose(null); if (!study && !game.ending && board.turn === DARK) void reply(null);
}
/** Puts back what is in the hand. */
function putBack() {
  if (!held) return;
  moving = settle(held.square, {at: held.at, lift: held.lift}, now(), view.reduced); held = choosing = null; aim = null;
}

// ——— What the player does ———

function tap(at: Square | null, sure: boolean) {
  clearTimeout(taking);
  if (choosing) { putBack(); choose(null); return; }
  if (!yours()) return;
  const from = selected;
  if (from !== null && at !== null && ways(from).some(({to}) => to === at)) {
    // On a piece, this may be the first tap of two, and a double tap only dives. The square answers at once and the move waits to see.
    if (sure || !board.at(at)) go(from, at); else { aim = at; mark(); taking = setTimeout(() => { if (yours()) go(from, at); }, SECOND); }
  } else choose(mine(at) && at !== from ? at : null);
}
const on: Intentions = {
  tap: at => tap(at, false),
  dive(at) {
    const piece = board.at(at); clearTimeout(taking);
    // Twice on the square a piece has just been sent to is one tap too many, not a wish to dive.
    if (!piece || choosing || gliding() && game.moves.at(-1)?.to === at) return;
    choose(null); view.dive(at, piece.kind, now()); tell();
  },
  lift(at) {
    // Reaching for a piece while another still glides is only a little early. It lifts nothing, but nor should it swing the board.
    early = gliding() && !view.diving && mine(at); if (!yours() || !mine(at)) return false;
    choose(at); held = {square: at, at: centreOf(at), lift: raised.get(at) ?? 0, off: [0, 0], since: -1}; return true;
  },
  drag(point) {
    if (!held) return;
    const under = view.ground(point, now()); if (!under) return;
    const x = Math.min(5.3, Math.max(-5.3, under[0])), z = Math.min(4.6, Math.max(-4.6, under[1])), [fromX, , fromZ] = held.at;
    if (held.since < 0) Object.assign(held, {off: [fromX - x, fromZ - z], since: now()});
    held.at = [x, 0, z];
    const over = pick(point.x, point.y), next = over !== null && ways(held.square).some(({to}) => to === over) ? over : null; if (next !== aim) { aim = next; mark(); }
  },
  drop(at) {
    if (!held) return;
    const {square: from, at: where, lift} = held, legal = at !== null && ways(from).some(({to}) => to === at);
    if (legal) { held = null; go(from, at, {at: where, lift}); return; }
    // Put down where it was, it stays chosen, as after a tap.
    putBack(); choose(at === from ? from : null);
  },
  cancel() {
    if (held) { putBack(); choose(null); } else if (selected !== null) choose(null); else if (view.diving) { view.rise(now()); tell(); }
  },
  turn(dx, dy) { view.turn(dx, dy, now()); offer(); },
  zoom(factor, at, from) { view.zoom(factor, at ?? view.pointOf(keys.square, now()), from, now()); offer(); },
  cursor(at) { marker = true; view.show(at, now()); mark(); }
};
/** The square meant by a point. A piece is wherever it is seen. One in the hand goes to the square under it, or to the piece it is held against. */
function pick(x: number, y: number): Square | null {
  const point: Point = {x, y}, floor = view.squareAt(point, now()), piece = view.pieceAt(point, board, now());
  if (!held) return piece ?? floor;
  const {square: from} = held, legal = (at: Square | null) => at !== null && ways(from).some(({to}) => to === at);
  return !legal(floor) && piece !== from && legal(piece) ? piece : floor;
}
const input = new BoardInput(surface, {pick, on: {...on, turn: (dx, dy) => { if (!early) on.turn(dx, dy); }}});
const keys = new BoardKeys(surface, {
  on: {...on, tap: at => { marker = true; tap(at, true); }}, look: () => ({turn: view.turned, diving: view.diving}),
  speak(at) { spoken.textContent = describeSquare(board, at) + (selected === at ? ', picked up' : ways(selected).some(({to}) => to === at) ? ', you can move here' : ''); }
});
const press = (button: Element, act: () => void) => button.addEventListener('click', act, {signal});
surface.addEventListener('pointerdown', event => {
  marker = early = false; hand = event.pointerType === 'mouse' ? 'mouse' : 'touch'; const at = pick(event.offsetX, event.offsetY); if (at !== null) keys.square = at; mark();
  // A capture that is waiting for a second tap waits for this press to show what it is, however slow. If it was neither that nor anything else, on it goes.
  unsure = selected !== null && aim !== null && !choosing; if (unsure) clearTimeout(taking);
}, {signal});
surface.addEventListener('pointerup', () => { if (unsure && selected !== null && aim !== null && yours()) go(selected, aim); unsure = false; }, {signal});
surface.addEventListener('focus', () => { if (surface.matches(':focus-visible')) { marker = true; mark(); } }, {signal});
surface.addEventListener('blur', () => { marker = false; mark(); }, {signal});
surface.addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse' || event.buttons) return;
  const at = yours() ? pick(event.offsetX, event.offsetY) : null; surface.style.cursor = ways(selected).some(({to}) => to === at) ? 'pointer' : mine(at) ? 'grab' : '';
}, {signal});
press(riser, () => { view.rise(now()); tell(); surface.focus({preventScroll: true}); }); press(whole, () => { view.whole(now()); tell(); });
press(find('#down'), () => { view.place({...HOME, tilt: Math.PI}); tell(); });
press(fresh, () => begin());
for (const button of promotion.querySelectorAll('button')) press(button, () => {
  const move = choosing && ways(choosing.from).find(({to, promotion: kind}) => to === choosing?.to && kind === Number(button.value)); if (!move || !held) return;
  const {at, lift} = held; held = null; make(move, {at, lift}); surface.focus({preventScroll: true});
});
promotion.addEventListener('keydown', event => { if (event.key === 'Escape') { on.cancel(); surface.focus({preventScroll: true}); } }, {signal});
opponents.addEventListener('change', () => { if (game.moves.length) tell(); else begin(); }, {signal});
tiers.addEventListener('change', () => island.resize(tiers.value), {signal});

// ——— Drawing ———

function stand(time: number, passed: number) {
  const standing = piecesAt(board, gone, moving, time);
  for (const piece of standing) {
    if (held?.square === piece.id) {
      const [x, y, z] = held.at, k = held.since < 0 ? 0 : Math.max(0, 1 - (time - held.since) / GATHER), up = choosing ? held.lift : HAND[hand];
      piece.at = [x + held.off[0] * k * k, y, z + held.off[1] * k * k]; held.lift += (up - held.lift) * Math.min(1, passed / 40); piece.lift = held.lift; continue;
    }
    // One that has been chosen stands a little higher.
    const want = selected === piece.id ? REST : 0, was = raised.get(piece.id) ?? 0; if (!want && !was) continue;
    const lift = view.reduced ? want : was + (want - was) * Math.min(1, passed / 50); if (lift < .002) raised.delete(piece.id); else raised.set(piece.id, lift);
    piece.lift += lift;
  }
  pieces.place(view.fade(standing, time));
}
// The box fits between the words and the buttons, so neither covers a piece. A phone on its side has them beside it instead.
const fit = () => {
  const clear = innerHeight < 520 || document.body.classList.contains('bare') ? {top: 0, bottom: 0} : {top: 82, bottom: 66}, high = innerHeight - clear.top - clear.bottom;
  renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / high; camera.setViewOffset(innerWidth, high, 0, -clear.top, innerWidth, innerHeight); view.resize(innerWidth, innerHeight, now(), clear);
};
addEventListener('resize', fit, {signal}); fit();
if (['turn', 'tilt', 'zoom'].some(name => asked.has(name))) view.place({turn: number('turn', HOME.turn), tilt: number('tilt', HOME.tilt), zoom: number('zoom', HOME.zoom)});
begin(asked.get('moves')?.split(',').filter(Boolean));
const first = asked.get('dive'); if (first) {
  const piece = board.at(square(first)), {reduced} = view; view.reduced = true;
  if (piece) view.dive(square(first), piece.kind, now()); view.turn(-number('yaw', 0) / .006, number('pitch', 0) / .005, now()); view.reduced = reduced; tell();
}

let frames = 0, before = now();
function draw() {
  const time = now(), eye = view.eye(time);
  camera.position.set(...eye.position); camera.lookAt(...eye.target); camera.fov = eye.fov; camera.updateProjectionMatrix();
  stand(time, Math.min(100, time - before)); before = time; island.update(still || calm.matches ? 40 : time / 1000);
  renderer.render(island.scene, camera);
  if (frames++ % 30 === 2) {
    const {render: {calls, triangles}, memory} = renderer.info;
    figures.textContent = `${calls} draw calls · ${triangles} triangles · built in ${built.toFixed(0)} ms · ${memory.geometries} geometries · ${memory.textures} textures`; document.body.dataset.ready = 'yes';
  }
}
// The marks are drawn once out of the player's sight, or the first piece picked up would wait while the graphics card prepares them.
island.mark({from: 0, quiet: [1], captures: [2], last: [3, 4], check: 5, cursor: 6}); draw(); mark(); draw();
renderer.setAnimationLoop(draw);
addEventListener('pagehide', ({persisted}) => {
  if (persisted) return;
  leaving.abort(); round++; clearTimeout(wait); clearTimeout(taking); renderer.setAnimationLoop(null);
  input.dispose(); keys.dispose(); engine.dispose(); pieces.dispose(); island.dispose(); textures?.dispose(); renderer.dispose();
}, {signal});
