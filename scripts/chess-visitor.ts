// Someone with the captain's chess set, for check-chess-browser.ts: how they come aboard, what they press on the board and beside it, and what is
// seen, said, heard and kept. They are asked only what a visitor could tell, or what their browser keeps.
import type {Browser, BrowserContext, Page} from 'playwright';
import {moveText} from '../shared/chess/board.ts';
import {boardOf, newGame, play as playMove, playAll, resign, type Game} from '../shared/chess/game.ts';
import {pack, unpack, type Kept} from '../shared/chess/record.ts';
import {search} from '../shared/chess/search.ts';
import {parseMove} from '../shared/chess/board.ts';
import {required} from '../shared/guards.ts';
import {CHESS_KEY} from '../shared/lakeside-chess.ts';
import {arrive, wait, type VisitOptions, type VisitPage} from './puzzle-visitor.ts';

export {CHESS_KEY, wait};
export type {VisitPage};
/** In the great cabin, within reach of the window seat and facing it. */
export const HOME = {place: 'cabin', floor: 1, position: [1.93, 10.32], yaw: 2 * Math.PI - 1.25, pitch: -.43};
export const BY_BOX = Object.assign({version: 4, plan: 1, place: 'ship', surface: 'living', position: [2.1, -.2], yaw: -1.5, pitch: -.3}, {home: HOME});
export const SIZES = {laptop: {width: 1280, height: 800}, portrait: {width: 390, height: 844, touch: true, density: 2}, landscape: {width: 844, height: 390, touch: true, density: 2}} as const;

/** A game made ready: the moves so far, and whatever differs from an untimed one against the cook. */
export interface Ready extends Partial<Omit<Kept, 'game'>> {moves: string; resigned?: boolean; rev?: number}
export const gameOf = (moves: string): Game => playAll(moves.split(' ').filter(Boolean).map(parseMove));
export const record = ({moves, resigned = false, rev = 1, ...over}: Ready) => {
  const game = gameOf(moves); return JSON.stringify(pack({opponent: 'cook', minutes: 0, warnings: false, left: null, seed: 1234, intro: false, ...over, game: resigned ? resign(game, 0) : game}, rev));
};

export interface ChessVisitOptions extends Omit<VisitOptions, 'kept' | 'ready'> {
  /** What this browser keeps already: a game made ready, or any text. */
  game?: Ready | string;
  /** The part of the chess set that is to fail: see chessFault. */
  fail?: string;
  /** With ?chess=0, which leaves the set out. */
  without?: boolean;
  /** Whether to wait until the box can be opened. */
  ready?: boolean;
}

/** Comes aboard, or wherever `place` says, with nothing pressed yet. */
export async function visit(browser: Browser, base: string, {game, fail, without = false, ready = true, query = '', before, light = null, place = BY_BOX, ...options}: ChessVisitOptions = {}) {
  const page = await arrive(browser, base, {tier: 'plain', ...options, place, ready: false, query: `${without ? '&chess=0' : ''}${fail ? `&chessFail=${fail}` : ''}${query}`, before: async (page, context) => {
    await page.addInitScript(listen);
    if (game) await page.addInitScript(([key, text]) => { try { if (!localStorage.getItem('check:chess')) { localStorage.setItem('check:chess', '1'); localStorage.setItem(key, text); } } catch { /* storage is what is being tried */ } }, [CHESS_KEY, typeof game === 'string' ? game : record(game)] as const);
    await before?.(page, context);
  }});
  if (ready) await atBox(page);
  if (light) await study(page, light);
  return page;
}

/** Runs in the page: keeps every change of a live region and every sound that is started, with when. A tone is known by its pitch. */
function listen() {
  const log = window.chessLog = Array<{at: number; what: string; text: string}>(), note = (what: string, text: string) => { log.push({at: performance.now(), what, text}); };
  const {random} = Math; Math.random = () => window.chessLot ?? random();
  const {createOscillator} = AudioContext.prototype, {start} = OscillatorNode.prototype, noise = AudioBufferSourceNode.prototype.start, pitch = new WeakMap<OscillatorNode, number>();
  AudioContext.prototype.createOscillator = function () {
    const tone = createOscillator.call(this), {frequency} = tone, set = frequency.setValueAtTime.bind(frequency);
    frequency.setValueAtTime = (hz, time) => { if (!pitch.has(tone)) pitch.set(tone, hz); return set(hz, time); }; return tone;
  };
  OscillatorNode.prototype.start = function (...at) { note('sound', `tone ${Math.round(pitch.get(this) ?? this.frequency.value)}`); start.apply(this, at); };
  AudioBufferSourceNode.prototype.start = function (...at) { if (!this.loop) note('sound', 'noise'); noise.apply(this, at); };
  addEventListener('DOMContentLoaded', () => {
    new MutationObserver(changes => {
      const seen = new Set<Element>();
      for (const {target} of changes) {
        const from = target instanceof Element ? target : target.parentElement, region = from?.closest('[aria-live], [role=status], [role=alert]');
        if (!region || seen.has(region) || !region.textContent.trim()) continue;
        seen.add(region); note(`said by ${region.id || region.className}`, region.textContent.trim());
      }
    }).observe(document.body, {subtree: true, childList: true, characterData: true});
  });
}

// ——— In the cabin, and into the box ———

export const OPEN = '#ship-actions [data-ship-action="chess"]';
/** Until the box can be opened, as somebody would see by its button. */
export const atBox = (page: Page) => page.locator(OPEN).waitFor({state: 'visible', timeout: 60_000});
export const stage = (page: Page) => page.evaluate(() => window.__space.chessStage);
export const reaches = (page: Page, stage: string | null, timeout = 30_000) => page.waitForFunction(stage => window.__space.chessStage === stage, stage, {timeout, polling: 20});
/** The board can be used, and what is written beside it seen. */
export const inside = (page: Page, timeout = 30_000) => page.waitForFunction(() => window.__space.chessStage === 'inside' && document.querySelector('#chess-board')?.checkVisibility(), null, {timeout, polling: 20});
export async function pressBox(page: VisitPage, how: 'mouse' | 'touch' | 'keys' = page.touch ? 'touch' : 'mouse') {
  if (how === 'keys') { await page.focus(OPEN); await page.keyboard.press('Enter'); } else if (how === 'touch') await page.tap(OPEN); else await page.click(OPEN);
}
/** Opens the box and has the way in over with, by a tap or a key, unless it is to be watched. */
export async function openBox(page: VisitPage, {how, watch = false}: {how?: 'mouse' | 'touch' | 'keys'; watch?: boolean} = {}) {
  await atBox(page); await pressBox(page, how);
  if (!watch) {
    await page.waitForFunction(() => ['arriving', 'inside'].includes(window.__space.chessStage ?? ''), null, {timeout: 40_000, polling: 20});
    if (await stage(page) === 'arriving') { const {width, height} = required(page.viewportSize(), 'a window'); if (how === 'keys') await page.keyboard.press('KeyQ'); else if (page.touch) await page.touchscreen.tap(width / 2, height / 2); else await page.mouse.click(width / 2, height / 2); }
  }
  await inside(page); await settled();   // for a moment, whatever is pressed may still belong to the press that ended the way in
}
export async function fold(page: VisitPage) { await press(page, 'Fold the box'); await reaches(page, null); await atBox(page); }

// ——— What is written beside the board ———

export const panel = (page: Page, name: string | RegExp) => page.locator('#chess-panel').getByRole('button', {name, exact: typeof name === 'string'});
const pressedAt = new WeakMap<Page, number>();
/** Presses a button beside the board, no sooner than somebody would who had just pressed another: one that follows too fast is taken for part of the first. */
export async function press(page: VisitPage, name: string | RegExp) {
  await wait(Math.max(0, (pressedAt.get(page) ?? 0) + 420 - Date.now())); const button = panel(page, name); if (page.touch) await button.tap(); else await button.click(); pressedAt.set(page, Date.now());
}
export const choose = (page: VisitPage, name: RegExp) => { const label = page.locator('#chess-panel label').filter({hasText: name}).first(); return page.touch ? label.tap() : label.click(); };
export const heading = (page: Page) => page.evaluate(() => document.querySelector('#chess-panel h2')?.textContent ?? '');
export const card = (page: Page) => page.innerText('#chess-panel .chess-card');
export const buttons = (page: Page) => page.locator('#chess-panel button:visible').allTextContents();
/** Every button that can be pressed now, leaving out those that are greyed. */
export const usable = (page: Page) => page.locator('#chess-panel button:visible:enabled').allTextContents();
export const headed = (page: Page, text: string | RegExp, timeout = 20_000) => page.waitForFunction(([source, flags]) => new RegExp(source, flags).test(document.querySelector('#chess-panel h2')?.textContent ?? ''), typeof text === 'string' ? [`^${text.replace(/[?.…()]/g, '\\$&')}$`, ''] : [text.source, text.flags], {timeout, polling: 50});
export const words = (page: Page) => page.evaluate(() => document.querySelector('#scene-description')?.textContent ?? '');
/** The description is made new only now and then. */
export const described = (page: Page, pattern: RegExp, timeout = 8000) => page.waitForFunction(([source]) => new RegExp(source).test(document.querySelector('#scene-description')?.textContent ?? ''), [pattern.source], {timeout, polling: 100}).then(() => true, () => false);
export const toast = (page: Page) => page.evaluate(() => document.querySelector('#toast.show')?.textContent ?? '');
export const toasted = (page: Page, text: string, timeout = 40_000) => page.waitForFunction(text => document.querySelector('#toast.show')?.textContent?.includes(text), text, {timeout, polling: 50}).then(() => true, () => false);
export const focus = (page: Page) => page.evaluate(() => { const at = document.activeElement; return !at || at === document.body ? '' : at.getAttribute('aria-label') ?? at.closest('label')?.textContent ?? at.textContent?.trim() ?? ''; });
/** One of the page's own private light studies, which the page keeps within its About panel. */
export const study = (page: Page, light: string) => page.waitForFunction(light => { const b = document.querySelector<HTMLElement>(`[data-light="${light}"]`); if (!b) return false; if (b.getAttribute('aria-pressed') !== 'true') b.click(); return b.getAttribute('aria-pressed') === 'true'; }, light, {polling: 200});

/** Another hour and weather over the board, whatever they are in the world: only the drawing and the words are told of it. */
export const sky = (page: Page, hour: number, weather: {cloud?: number; rain?: number; wind?: number} = {}, day = 135) => page.evaluate(async ({hour, weather, day}) => {
  const {calendar, realTime, WORLD_DAY} = await import('/shared/world.js'), world = window.requireValue(window.__space.chess?.world, 'chess world'), {draw} = world, then = calendar(0, realTime(0, (day + hour / 24) * WORLD_DAY));
  Object.defineProperty(window.__space, 'lastCelestial', {get: () => then.total, set() { /* it stays as it is */ }, configurable: true});
  world.draw = (frame, shot) => { draw({...frame, calendar: then, weather: {...frame.weather, cloud: 0, rain: 0, wind: .4, ...weather}}, shot); };
}, {hour, weather, day});

// ——— What was heard ———

export interface Heard {at: number; what: string; text: string}
/** All that has been said and sounded since it was last asked. */
export const heard = (page: Page): Promise<Heard[]> => page.evaluate(() => window.chessLog.splice(0));
/** What the board itself has said, in order. */
export const spoken = (log: readonly Heard[]) => log.filter(({what}) => what === 'said by sr-only').map(({text}) => text);
const PITCHES = {knock: [690, 790], velvet: [120, 160], chirp: [2100, 2200], bell: [843, 846]} as const;
/** The sounds of the board by name. Sand is noise with no tone beside it. */
export const sounds = (log: readonly Heard[]) => {
  const all = log.filter(({what}) => what === 'sound'), tones = all.filter(({text}) => text.startsWith('tone'));
  const named = tones.flatMap(({at, text}) => { const hz = Number(text.slice(5)), name = Object.entries(PITCHES).find(([, [low, high]]) => hz >= low && hz <= high)?.[0]; return name ? [{at, name}] : []; });
  const sand = all.filter(({at, text}) => text === 'noise' && !tones.some(tone => Math.abs(tone.at - at) < 6)).map(({at}) => ({at, name: 'sand'}));
  return [...named, ...sand].sort((a, b) => a.at - b.at).filter(({at, name}, i, list) => !list.slice(0, i).some(other => other.name === name && at - other.at < 60));
};

// ——— The board ———

/** Where the middles of these squares are in the window, or with `pieces` the heads of whoever stands there, which is where one would reach for them. */
export const spots = (page: Page, squares: readonly string[], pieces = false) => page.evaluate(async ({squares, pieces}) => {
  const {centreOf, onScreen} = await import('/space/chess/camera.js'), {HEIGHTS} = await import('/space/chess/pieces.js'), {eye, play: {board}} = window.requireValue(window.__space.chess?.world, 'chess world');
  const {left, top, width, height} = window.requireValue(document.querySelector('.chess-room'), 'room').getBoundingClientRect();
  return squares.map(name => {
    const at = name.charCodeAt(0) - 97 + (Number(name[1]) - 1) * 8, piece = pieces ? board.at(at) : null, [x, y, z] = centreOf(at), [a, b] = onScreen(eye, width / height, [x, y + (piece ? HEIGHTS[piece.kind] * .8 : 0), z]);
    return {x: left + (a + 1) / 2 * width, y: top + (1 - b) / 2 * height};
  });
}, {squares, pieces});
export const spot = async (page: Page, square: string, piece = false) => (await spots(page, [square], piece))[0];
/** Where somebody would tap to go to a square: the head of whoever stands there, or else the clearest part of the floor, since a tall piece in front may hide its middle. */
export const reach = (page: Page, square: string) => page.evaluate(async square => {
  const {centreOf, onScreen} = await import('/space/chess/camera.js'), {HEIGHTS} = await import('/space/chess/pieces.js'), {eye, play: {board}} = window.requireValue(window.__space.chess?.world, 'chess world');
  const {left, top, width, height} = window.requireValue(document.querySelector('.chess-room'), 'room').getBoundingClientRect(), goal = square.charCodeAt(0) - 97 + (Number(square[1]) - 1) * 8, [x, , z] = centreOf(goal), stands = board.at(goal);
  const standing = [...Array(64).keys()].flatMap(at => { const piece = board.at(at); return piece ? [{at, high: HEIGHTS[piece.kind], foot: centreOf(at)}] : []; });
  /** How near the line of sight to a point comes to anybody else, in squares. */
  const room = (to: readonly number[]) => Math.min(9, ...standing.filter(({at}) => at !== goal).map(({high, foot}) => {
    let near = 9; for (let i = 0; i <= 200; i++) { const t = i / 200 * .4, [a, b, c] = to.map((v, k) => v + (eye.position[k] - v) * t); if (b <= high) near = Math.min(near, Math.hypot(a - foot[0], c - foot[2])); } return near;
  }));
  const tries = stands ? [.8, .9, .6, .4].map(part => [x, HEIGHTS[stands.kind] * part, z]) : [0, .1, .2, .3, .38].flatMap(far => [0, 1, 2, 3, 4, 5, 6, 7].map(i => [x + far * Math.cos(i * Math.PI / 4), 0, z + far * Math.sin(i * Math.PI / 4)]));
  const best = tries.find(to => room(to) > .42) ?? tries.reduce((a, b) => room(b) > room(a) + .01 ? b : a), [a, b] = onScreen(eye, width / height, [best[0], best[1], best[2]]);
  return {x: left + (a + 1) / 2 * width, y: top + (1 - b) / 2 * height};
}, square);
const tapAt = (page: VisitPage, {x, y}: {x: number; y: number}) => page.touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
export const tap = async (page: VisitPage, square: string) => tapAt(page, await reach(page, square));
export const tapPiece = async (page: VisitPage, square: string) => tapAt(page, await spot(page, square, true));
/** How long the slowest piece takes to come to rest, in ms. Until then nothing can be moved. */
const GLIDE = 900;
/** Puts the keyboard's marker on a square, by the arrows alone, going by what is read out. */
export async function markerTo(page: Page, square: string) {
  const said = () => page.evaluate(() => /\b([a-h][1-8])\b/.exec([...document.querySelectorAll('p.sr-only[role=status]')].map(node => node.textContent).join(' '))?.[1] ?? '');
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowDown'); let at = await said();
  for (let i = 0; i < 20 && at !== square; i++) {
    const across = square.charCodeAt(0) - at.charCodeAt(0), along = Number(square[1]) - Number(at[1]);
    await page.keyboard.press(across > 0 ? 'ArrowRight' : across < 0 ? 'ArrowLeft' : along > 0 ? 'ArrowUp' : 'ArrowDown'); at = await said();
  }
  if (at !== square) throw new Error(`The marker never came to ${square}, but to ${at}`);
}
/** Makes a move by hand, and nothing more: it may be warned of, or have to say what a pawn becomes. */
export async function move(page: VisitPage, way: string, how: 'tap' | 'drag' | 'keys' = 'tap') {
  const from = way.slice(0, 2), to = way.slice(2, 4);
  if (how === 'keys') { await markerTo(page, from); await page.keyboard.press('Enter'); await markerTo(page, to); await page.keyboard.press('Enter'); return; }
  if (how === 'drag') { const a = await spot(page, from, true), b = await reach(page, to); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, {steps: 8}); await page.mouse.up(); return; }
  await tapPiece(page, from); await settled(); await tap(page, to);   // sooner, two near each other might be a double tap
}
/** Until this many moves have been made, it is the player's turn again or the game is over, and the last piece has come to rest. */
export async function answered(page: Page, least: number, timeout = 20_000) {
  await page.waitForFunction(least => { const play = window.__space.chess?.world?.play; return !!play && (play.phase === 'over' || play.phase === 'yours' && play.moves.length >= least); }, least, {timeout, polling: 50});
  await wait(GLIDE);
}
/** Makes a move and waits for the answer to it. A pawn that reaches the far side becomes what the move says. */
export async function turn(page: VisitPage, way: string, how: 'tap' | 'drag' | 'keys' = 'tap') {
  const {count} = await save(page); await move(page, way, how);
  if (way.length > 4) { await headed(page, 'What will your pawn become?'); await settled(); await press(page, required({q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight'}[way[4]], 'a piece')); }
  await answered(page, count + 2);
}
/** A piece is gone down to by the button and a tap. */
export async function dive(page: VisitPage, square: string) { await press(page, 'Dive'); await tapPiece(page, square); await panel(page, 'Rise').waitFor(); await wait(1600); }
/** Goes on by Tab until this has the focus. */
export async function tabTo(page: Page, name: RegExp) {
  for (let i = 0; i < 60; i++) { if (name.test(await focus(page))) return; await page.keyboard.press('Tab'); }
  throw new Error(`Tab never came to ${name}`);
}

// ——— What is kept ———

export const kept = (page: Page) => page.evaluate(key => localStorage.getItem(key), CHESS_KEY);
export async function saved(page: Page) {
  const text = await kept(page), found = text ? unpack(JSON.parse(text)) : null; if (!found) return null;
  const {kept: {game, ...rest}, rev} = found; return {...rest, game, rev, moves: game.moves.map(moveText).join(' '), count: game.moves.length, ending: game.ending?.kind ?? null, winner: game.ending?.winner ?? null};
}
export const save = async (page: Page) => required(await saved(page), 'a game');
export const pose = (page: Page) => page.evaluate(() => { const {pose} = window.__space.shipPreview ?? {}; return JSON.stringify([pose?.surface, pose?.position, pose?.yaw, pose?.pitch]); });

/** What a good player would do now, worked out here from what is kept. */
export const wise = (game: Game, nodes = 12_000) => {
  let now = newGame(); const history: string[] = []; for (const move of game.moves) { history.push(boardOf(now).placement()); now = playMove(now, move); }
  return moveText(required(search(boardOf(game), {nodes, lines: 1, history}).lines[0], 'a move').moves[0]);
};

// ——— The network ———

/** Has every request for these fail, never be answered, or come late, until it is called off. */
export async function trouble(on: Page | BrowserContext, pattern: RegExp, what: 'blocked' | 'held' | number) {
  const asked: string[] = []; let off = false;
  await on.route(pattern, async route => {
    asked.push(new URL(route.request().url()).pathname);
    if (off) await route.fallback(); else if (what === 'blocked') await route.abort(); else if (typeof what === 'number') { await wait(what); await route.continue().catch(() => {}); }
  });
  return {asked, over() { off = true; }};
}
/** Lets what has come up settle, so that a second press isn't taken for part of the first. */
export const settled = () => wait(420);
/** Does this for each of them, two at a time: more than about four pages at once and all of them grow too slow to say anything about. */
export async function each<T>(list: Iterable<T>, act: (one: T) => Promise<unknown>) {
  const waiting = [...list], hand = async () => { for (let one = waiting.shift(); one !== undefined; one = waiting.shift()) await act(one); }; await Promise.all([hand(), hand()]);
}
export const leave = (page: Page) => page.context().close();

// ——— What every group is given ———

export interface Kit {
  browser: Browser; base: string; dir: string;
  check(number: number, name: string, passed: unknown, detail?: unknown): void;
  /** Another visitor, in a browser of their own. */
  come(options?: ChessVisitOptions): Promise<VisitPage>;
  /** They go, and anything that went wrong in their page is remembered under this name, and fails the run. `allowed` is what a failure planted in this very page causes. */
  gone(page: VisitPage, name: string, allowed?: RegExp): Promise<void>;
  /** What went wrong in anybody's page, though nothing was to: see check 113. */
  wrong: Record<string, string[]>;
  measured: Record<string, unknown>;
}
