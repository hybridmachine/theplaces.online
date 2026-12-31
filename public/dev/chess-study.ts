import {required} from '../../shared/guards.ts';
// The chess world on its own, with the whole game in it. The game is kept in this browser as it will be for a visitor, unless one is asked for
// here, which is kept nowhere. Any of these can be asked for together:
//   ?opponent=boy|cook|carpenter|naturalist|captain
//   ?moves=e2e4,e7e5           a game that has begun so
//   ?warnings=1                with a word before a serious mistake
//   ?minutes=10&left=9,600     a timed one, with so many seconds left to light and dark
//   ?tier=full|light|plain     how much is drawn
//   ?turn=0&tilt=.9&zoom=1     where the crow's nest looks from
//   ?dive=c6&yaw=0&pitch=0     beside the piece on that square
//   ?fen=…                     any position, as FEN, to look at and not to play
//   ?marks=1, ?lost=1          with that, every kind of mark, and pieces laid in all the slots
//   ?textures=0                as if no texture could be painted
//   ?still=1, ?bare=1          a sea held still, and no controls over the picture
//   ?hour=21.5&day=135         the hour and the day of the year, with ?cloud=.2&rain=0&wind=.28 for the weather
//   ?at=86400000               a moment of the shared world instead, in ms since it began: its hour, its weather, and how far its wind has blown
//   ?study=dusk                a private light study: dawn, day, dusk, night or rain. Without any of these it is the fair afternoon
import * as THREE from '../assets/vendor/three-0.170.0.module.js';
import {Board, parseMove, square, type Kind} from '../../shared/chess/board.ts';
import {MINUTES} from '../../shared/chess/clock.ts';
import {newGame, play as playMove} from '../../shared/chess/game.ts';
import {FAIR, blankLight, chessLight, windOver} from '../../shared/chess-light.ts';
import {OPPONENTS} from '../../shared/chess/opponents.ts';
import {pack} from '../../shared/chess/record.ts';
import {integratedWind} from '../../shared/wind.ts';
import {WORLD_DAY, calendar, clockLabel, realTime, viewConditions} from '../../shared/world.ts';
import type {BrowserStorage} from '../visit-memory.ts';
import {HOME} from '../space/chess/camera.ts';
import {createEngine} from '../space/chess/engine.ts';
import {PLAIN, paintTextures} from '../space/chess/finish.ts';
import type {Playable} from '../space/chess/hand.ts';
import {CHESS_KEY, ChessMemory} from '../space/chess/memory.ts';
import {createPieces} from '../space/chess/pieces.ts';
import {ChessPlay} from '../space/chess/play.ts';
import {createIsland, type Marks} from '../space/chess/scene.ts';
import {createSandglasses} from '../space/chess/sandglasses.ts';
import {createSwallow} from '../space/chess/swallow.ts';
import {chessTable} from '../space/chess/table.ts';
import {BoardView} from '../space/chess/view.ts';
import {createShine} from '../space/chess/weather.ts';

const asked = new URLSearchParams(location.search), number = (name: string, otherwise: number) => { const value = Number(asked.get(name) ?? otherwise); return Number.isFinite(value) ? value : otherwise; };
const find = <T extends Element>(selector: string) => required(document.querySelector<T>(selector), selector);
const canvas = find<HTMLCanvasElement>('#world'), surface = find<HTMLElement>('#chess-board'), spoken = find<HTMLElement>('#spoken'), tiers = find<HTMLSelectElement>('#tier'), figures = find<HTMLElement>('#figures');
document.body.classList.toggle('bare', asked.get('bare') === '1'); tiers.value = ['light', 'plain'].find(tier => tier === asked.get('tier')) ?? 'full';

// ——— The world ———

const start = performance.now(), renderer = new THREE.WebGLRenderer({canvas, antialias: true, powerPreference: 'low-power'});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const textures = asked.get('textures') === '0' ? null : paintTextures(THREE), shine = createShine(THREE), worn = {textures: textures ?? PLAIN, shine}, island = createIsland(THREE, {tier: tiers.value, ...worn}), pieces = createPieces(THREE, worn), swallow = createSwallow(THREE, worn), glasses = createSandglasses(THREE, island);
island.scene.add(pieces.group, swallow.group, glasses.group);
const built = performance.now() - start, still = asked.get('still') === '1', calm = matchMedia('(prefers-reduced-motion: reduce)');
const view = new BoardView({reduced: still || calm.matches}), leaving = new AbortController(), {signal} = leaving;
calm.addEventListener('change', () => { view.reduced = still || calm.matches; }, {signal});

// ——— The hour and the weather ———

const hours = find<HTMLInputElement>('#hour'), skies = find<HTMLSelectElement>('#sky'), light = blankLight(), WEATHERS = {asked: {cloud: number('cloud', FAIR.weather.cloud), rain: number('rain', 0)}, clear: {cloud: 0, rain: 0}, cloudy: {cloud: .5, rain: 0}, rain: {cloud: .79, rain: 1}};
hours.value = String(number('hour', FAIR.hour));
const shone = () => {
  if (asked.has('at')) { const now = number('at', 0), {calendar: c, weather: w} = viewConditions(0, now, null); island.light(chessLight(c, {...w, wind: windOver(now / 1000)}, {into: light}), integratedWind(now / 1000)); find('#clock').textContent = clockLabel(c.hour); return; }
  const day = number('day', FAIR.day), now = realTime(0, (day + Number(hours.value) / 24) * WORLD_DAY), private_ = asked.get('study'), of = private_ ? viewConditions(0, now, private_) : null, sky = Object.entries(WEATHERS).find(([name]) => name === skies.value)?.[1] ?? WEATHERS.asked;
  island.light(chessLight(of?.calendar ?? calendar(0, now), {...of?.weather ?? sky, wind: number('wind', FAIR.weather.wind)}, {into: light})); find('#clock').textContent = clockLabel(of?.calendar.hour ?? Number(hours.value));
};
for (const control of [hours, skies]) control.addEventListener('input', shone, {signal}); shone();

// ——— The game ———

const now = () => performance.now(), study = asked.get('fen'), wanted = ['opponent', 'moves', 'minutes', 'left', 'warnings'].some(name => asked.has(name));
/** What was asked for in the address, as if this browser had kept it. */
const begun = (): BrowserStorage => {
  const kept = new Map<string, string>(), minutes = MINUTES.find(each => each === number('minutes', 0)) ?? 0, [light = minutes * 60, dark = light] = (asked.get('left') ?? '').split(',').filter(Boolean).map(Number);
  const game = (asked.get('moves') ?? '').split(',').filter(Boolean).reduce((so, move) => playMove(so, parseMove(move)), newGame()), opponent = OPPONENTS.find(({id}) => id === asked.get('opponent'))?.id ?? 'boy';
  kept.set(CHESS_KEY, JSON.stringify(pack({opponent, minutes, warnings: asked.get('warnings') === '1', game, left: minutes ? [light * 1000, dark * 1000] : null, seed: Math.floor(Math.random() * 2 ** 32), intro: false}, 1)));
  return {getItem: key => kept.get(key) ?? null, setItem: (key, text) => { kept.set(key, text); }, removeItem: key => { kept.delete(key); }};
};
let storage: BrowserStorage | null = null; try { storage = wanted ? begun() : localStorage; } catch {}
const say = (text: string) => { spoken.textContent = text; };
const play = new ChessPlay({
  engine: createEngine(), memory: new ChessMemory({storage}), now, random: Math.random, changed: () => table.follow(), announce: say, cue: name => { surface.dataset.cue = name; },
  unanswered(error) { console.error(error); },
  failed(error) { console.error(error); say('The computer can\'t go on just now. Your game is kept.'); }
});
// A position to look at stands in for a game: nothing in it can be moved.
const men: Kind[] = [1, 1, 3, 2, 4, 5, 3, 2, 1, 4, 1, 1, 1, 1, 1], picture: Playable = {
  phase: 'over', selected: null, board: Board.fromFen(study ?? play.board.fen()), moves: [], lost: asked.get('lost') === '1' ? [men, men] : [[], []], promoting: null, trying: null, kept: null, ways: () => [], pointing: false, tap() {}, tryMove() {}, refuse() {}
};
const all: Marks = {from: square('c4'), quiet: ['b3', 'b5', 'a6', 'd5', 'e6'].map(square), captures: [square('f7')], last: [square('g8'), square('f6')], check: square('e8'), cursor: square('d5'), told: [square('g5')], reach: [square('h6'), square('b5')]};
const everything = () => document.body.classList.contains('bare') || study ? {left: 0, top: 0, right: innerWidth, bottom: innerHeight} : null;
const table = chessTable(THREE, {
  play, view, surface, panel: find<HTMLElement>('#chess-panel'), island, pieces, swallow, glasses, now, say, shown: study ? picture : play, room: everything,
  // Here there is nowhere to go when the box is folded, so the game only stops.
  leave() { view.rise(now()); play.leave(); }, marks: own => study && asked.get('marks') === '1' ? all : own,
  changed() { surface.dataset.moves = play.moves.map(({from, to, promotion}) => `${from}-${to}-${promotion}`).join(' '); surface.dataset.state = play.phase; }
});
document.body.classList.toggle('study', !!study);

find('#chess-panel').addEventListener('keydown', event => { if (event instanceof KeyboardEvent && event.key === 'Escape') table.back(); }, {signal});
find('#down').addEventListener('click', () => { view.place({...HOME, tilt: Math.PI}); table.refresh(); }, {signal});
tiers.addEventListener('change', () => island.resize(tiers.value), {signal});
const hidden = () => play.hold('hidden', document.hidden);
document.addEventListener('visibilitychange', hidden, {signal}); addEventListener('pageshow', hidden, {signal}); hidden();
addEventListener('storage', event => { if (event.key === CHESS_KEY || event.key === null) play.lookAgain(); }, {signal});

// ——— Drawing ———

const fit = () => { renderer.setSize(innerWidth, innerHeight, false); table.fit(innerWidth, innerHeight); };
addEventListener('resize', fit, {signal}); fit();
if (['turn', 'tilt', 'zoom'].some(name => asked.has(name))) view.place({turn: number('turn', HOME.turn), tilt: number('tilt', HOME.tilt), zoom: number('zoom', HOME.zoom)});
if (wanted && !study) play.carryOn();
const first = asked.get('dive'); if (first) {
  const piece = (study ? picture : play).board.at(square(first)), {reduced} = view; view.reduced = true;
  if (piece) view.dive(square(first), piece.kind, now()); view.turn(-number('yaw', 0) / .006, number('pitch', 0) / .005, now()); view.reduced = reduced;
}

let frames = 0;
function draw() {
  table.draw(renderer, still || calm.matches ? 40 : now() / 1000);
  if (frames++ % 30 === 2) {
    const {render: {calls, triangles}, memory} = renderer.info;
    figures.textContent = `${calls} draw calls · ${triangles} triangles · built in ${built.toFixed(0)} ms · ${memory.geometries} geometries · ${memory.textures} textures`; document.body.dataset.ready = 'yes';
  }
}
// The marks are drawn once out of the player's sight, or the first piece picked up would wait while the graphics card prepares them.
island.mark({from: 0, quiet: [1], captures: [2], last: [3, 4], check: 5, cursor: 6, told: [7], reach: [8]}); swallow.warming = true; draw(); swallow.warming = false; table.refresh(); draw();
renderer.setAnimationLoop(draw);
addEventListener('pagehide', ({persisted}) => {
  // Kept whole for the Back button, the page only stops its clocks, which saves the game as well.
  if (persisted) { play.hold('hidden', true); return; }
  leaving.abort(); renderer.setAnimationLoop(null);
  play.dispose(); table.dispose(); glasses.dispose(); swallow.dispose(); pieces.dispose(); island.dispose(); textures?.dispose(); renderer.dispose();
});
