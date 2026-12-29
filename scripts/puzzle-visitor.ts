import {installFeatureCheck} from './browser-assertions.ts';
import type {Page, Browser, BrowserContext, Locator} from 'playwright';
// Someone at the library desk, for check-puzzle-browser.ts: they press, touch and type, and are asked only what they see and what is saved.
import type {Pose} from '../shared/walker.ts';
import {COUNT, isComplete, pack, tipOut, unpack} from '../shared/jigsaw.ts';
import {LAKESIDE_DRESSING, doorPosition} from '../shared/lakeside-dressing.ts';
import {PUZZLES} from '../shared/lakeside-puzzles.ts';
import {LAKESIDE_SPACE} from '../shared/lakeside-space.ts';
import {doorOutward} from '../shared/threshold.ts';

/** Device settings for a browser visit. Slow is the CPU throttling factor. */
export interface Device {width: number; height: number; touch?: boolean; density?: number; slow?: number}

import type {PuzzleState} from '../shared/jigsaw.ts';
export type {PuzzleState};
export interface Save {
  rev: number;
  view: {x: number; y: number; scale: number} | null;
  done: number | null;
  state: PuzzleState;
}

export type VisitPage = Page & {touch: boolean; asked: string[]; errors: string[]; warnings: string[]; base: string};
export interface VisitOptions extends Partial<Device> {
  still?: boolean;
  tier?: string | null;
  query?: string;
  kept?: Record<string, string | (Partial<Save> & {state: PuzzleState})>;
  open?: string | null;
  place?: (Pose & {version?: number}) | null;
  light?: string | null;
  before?: (page: VisitPage, context: BrowserContext) => Promise<unknown>;
  ready?: boolean;
  greeting?: boolean;
  context?: BrowserContext;
}

export async function savedPuzzle(page: Page, id: string): Promise<Save> {
  const game = await saved(page, id);
  if (!game) throw new Error('No saved puzzle for ' + id);
  return game;
}

/** Use the same percentile convention for drag, load and rotation timings. */
export const spread = (list: number[]) => { const a = [...list].sort((x, y) => x - y), q = (k: number) => +a[Math.min(a.length - 1, Math.floor(a.length * k))].toFixed(2); return {median: q(.5), p95: q(.95), worst: +a[a.length - 1].toFixed(2), n: a.length}; };

export const KEY = 'a-view:jigsaw:lakeside-cottage', PLACE = 'a-view:place:lakeside-cottage';
export const AT_DESK = {version: 2, place: 'cabin', floor: 0, position: [14.4, 1.7], yaw: 3.4, pitch: -.2};
export const ids = PUZZLES.map(p => p.id);
export const wait = (ms: number) => new Promise(done => setTimeout(done, ms));

// ——— Puzzles made ready ———

const finished = (i: number) => ({x: 31500 + i % 20 * 3000, y: 17812 + Math.floor(i / 20) * 3375, turn: 0, group: 0});
export const whole = (): PuzzleState => ({order: [...Array(COUNT).keys()], pieces: Array.from({length: COUNT}, (_, i) => finished(i))});
// All joined but the last corner, which lies loose and turned to one side.
export const nearly = (piece = {x: 104000, y: 57000, turn: 1}) => { const state = whole(); state.pieces[199] = {...piece, group: 199}; return state; };
// The first 150 pieces, seven and a half rows, in one group, and the rest loose below and beside them.
export const mostly = () => {
  const loose = tipOut(4), state = whole();
  for (let i = 150; i < COUNT; i++) state.pieces[i] = {...loose.pieces[i], x: i % 2 ? 6000 + i % 5 * 4000 : 98000 + i % 5 * 4000, y: 6000 + (i - 150) * 1080, group: i};
  return state;
};
const KINDS: Record<string, () => PuzzleState> = {started: () => tipOut(9), nearly, whole, mostly};
export const record = (id: string, state: PuzzleState, {rev = 1, done = null, view = null}: Partial<Save> = {}) => JSON.stringify(pack(id, state, {rev, view, done}));
export const loose = (state: PuzzleState) => new Set(state.pieces.map(p => p.group)).size;
export const changed = (a: PuzzleState, b: PuzzleState) => a.pieces.flatMap((p, i) => p.x !== b.pieces[i].x || p.y !== b.pieces[i].y || p.turn !== b.pieces[i].turn ? [i] : []);
export {isComplete, tipOut};

// ——— The page ———

// `kept` is {id: 'started' | 'nearly' | 'whole' | 'hung' | 'mostly' | {state, view, done, rev} | any text}, and `open` the one left out. Seeds are written once, so a reload
// finds whatever the visitor has done since. `ready: false` does not wait for the desk.
export async function arrive(browser: Browser, base: string, {width = 1440, height = 900, touch = false, still = false, density = 1, tier = 'plain', query = '', kept = {}, open = null, place = AT_DESK, light = 'day', before = undefined, ready = true, greeting = false, context = undefined}: VisitOptions = {}) {
  context ??= await browser.newContext({viewport: {width, height}, deviceScaleFactor: density, hasTouch: touch, isMobile: touch, reducedMotion: still ? 'reduce' : 'no-preference'});
  const asked: string[] = [], errors: string[] = [], warnings: string[] = [];
  const page = Object.assign(await context.newPage(), {asked, errors, warnings, base, touch});
  page.on('request', request => asked.push(new URL(request.url()).pathname));
  page.on('pageerror', error => errors.push(error.message));
  // A part that fails is only warned of, since the page goes on without it.
  page.on('console', message => {
    const unsent = /Failed to load resource/.test(message.text());
    if (message.type() === 'error' && !unsent) errors.push(message.text());
    if (message.type() === 'warning' || unsent) warnings.push(unsent ? `${message.text()} ${message.location().url}` : message.text());
  });
  const seeds: Record<string,string> = {[PLACE]: place ? JSON.stringify(place) : ''};
  for (const [id, kind] of Object.entries(kept)) seeds[`${KEY}:${id}`] = kind === 'hung' ? record(id, whole(), {done: 1}) : typeof kind === 'string' && KINDS[kind] ? record(id, KINDS[kind]()) : typeof kind === 'string' ? kind : record(id, kind.state, kind);
  if (Object.keys(kept).length || open) seeds[KEY] = JSON.stringify({version: 1, open});
  await page.addInitScript(installFeatureCheck);
  await page.addInitScript(seeds => { try { if (localStorage.getItem('check:seeded')) return; localStorage.setItem('check:seeded', '1'); for (const [key, value] of Object.entries<string>(seeds)) if (value) localStorage.setItem(key, value); } catch { /* storage is what is being tried */ } }, seeds);
  if (!greeting) await page.addInitScript(() => addEventListener('DOMContentLoaded', () => { document.querySelector('#welcome')?.remove(); }));   // it lies over whatever is being compared
  await before?.(page, context);
  await page.goto(`${base}/?check${tier ? `&tier=${tier}` : ''}${query}`);
  if (ready) { await atDesk(page); if (light) await lit(page, light); }
  return page;
}
// For someone whose browser keeps no places: up to the front door, which has the cabin built, and then on into it.
export async function walkIn(page: Page) {
  await inRoom(page); const out = doorOutward(LAKESIDE_SPACE), door = doorPosition(LAKESIDE_SPACE, LAKESIDE_DRESSING);
  await page.evaluate(state => { window.__space.state = state; }, {place: 'yard', position: door.map((v, i) => v + out[i] * 1.5), yaw: Math.atan2(-out[0], -out[1]), pitch: 0});
  await page.waitForFunction(() => window.__space.inside, null, {timeout: 40000});
}
export const inRoom = (page: Page) => page.waitForFunction(() => window.__space?.shown && window.__space.lastStep, null, {timeout: 60000});
export async function atDesk(page: Page) { await inRoom(page); await page.waitForSelector('#seat-button:not([hidden])', {timeout: 60000}); }
// One of the page's own private light studies.
export const lit = (page: Page, light: string) => page.waitForFunction(light => { const b = document.querySelector<HTMLElement>(`[data-light="${light}"]`); if (!b) return false; if (b.getAttribute('aria-pressed') !== 'true') b.click(); return b.getAttribute('aria-pressed') === 'true'; }, light, {polling: 200});

// ——— What is seen and saved ———

export const saved = async (page: Page, id: string) => { const text = await page.evaluate(key => localStorage.getItem(key), `${KEY}:${id}`); return text ? unpack(JSON.parse(text), id) : null; };
export const texts = (page: Page) => page.evaluate(([key, ids]) => ids.map(id => localStorage.getItem(`${key}:${id}`)), [KEY, ids] as const);
export const leftOut = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? 'null')?.open ?? null, KEY);
export const pose = (page: Page) => page.evaluate(() => JSON.stringify(window.__space.state));
export const usable = (page: Page) => page.waitForFunction(() => window.__space.sitting === 'table' && document.querySelector<HTMLElement>('#puzzle-table')?.inert === false, null, {timeout: 20000});
export const standing = (page: Page) => page.waitForFunction(() => !window.__space.sitting && document.querySelector<HTMLElement>('#puzzle-table')?.hidden, null, {timeout: 20000});
export const focused = (page: Page) => page.evaluate(() => { const node = document.activeElement ?? document.body, box = node.getBoundingClientRect(); return {name: node.getAttribute('aria-label') || node.textContent?.trim().slice(0, 60) || node.tagName, tag: node.tagName, seen: node !== document.body && node.checkVisibility({opacityProperty: true, visibilityProperty: true}) && box.width > 0 && !node.closest('[inert]')}; });
export const line = (page: Page) => page.innerText('.puzzle-line');
export const button = (page: Page, name: string) => page.locator('.puzzle-tools button, .puzzle-actions button, .puzzle-turn').filter({hasText: new RegExp(`^${name}$`)});
export const box = (page: Page, id: string) => page.locator('.puzzle-box').nth(ids.indexOf(id));
// Where pieces lie in the window, from the pieces on the table and the view of it.
export const places = (page: Page) => page.evaluate(async () => {
  const {toScreen} = await import('/space/jigsaw/table-view.js'), table = window.spaceFeature('jigsawTable'), {width, height} = table.root.getBoundingClientRect(), {view} = table;
  if (!width || !height || !view) throw new Error('No visible puzzle table');
  const state = window.requireValue(table.state, 'puzzle state');
  const at = state.pieces.map((p): [number, number] => {
    const [x, y] = toScreen(view, {width, height}, [p.x, p.y]);
    return [x, y];
  });
  return {scale: view.scale, state, at};
});
export const where = async (page: Page, i: number) => (await places(page)).at[i];
// Pieces that lie well clear of each other, of the lid and of the buttons.
export async function clearPieces(page: Page, margin = 1) {
  const {at, state} = await places(page), {width, height} = page.viewportSize() ?? await page.evaluate(() => ({width: innerWidth, height: innerHeight})), wide = width > 600 && height > 500;
  return at.flatMap(([x, y], i) => {
    if (x < 60 || y < 90 || x > width - 60 || y > height - (wide ? 110 : 190) || wide && x > width - 300 && y < 240) return [];
    return state.pieces.some((q, k) => k !== i && Math.abs(q.x - state.pieces[i].x) < 3300 * margin && Math.abs(q.y - state.pieces[i].y) < 3700 * margin) ? [] : [i];
  });
}

// ——— Pixels ———

// Decodes screenshots in a page of its own, since the site's policy would not have them.
export async function eyes(browser: Browser) {
  const page = await browser.newPage();
  await page.evaluate(() => { window.read = async data => { const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), canvas = new OffscreenCanvas(bitmap.width, bitmap.height), ctx = canvas.getContext('2d'); if (!ctx) throw new Error('No canvas for shots'); ctx.drawImage(bitmap, 0, 0); return ctx.getImageData(0, 0, canvas.width, canvas.height); }; });
  return {
    // The mean difference of two shots of the same size, 0 to 255, and the share of places that differ by more than 24. Both are first
    // made `coarse` times smaller, and with `level` as light as each other, for when only what lies where matters.
    compare: (a: Buffer, b: Buffer, {coarse = 1, level = false} = {}) => page.evaluate(async ([a, b, coarse, level]) => {
      const [p, q] = (await Promise.all([read(a), read(b)])).map(({data, width, height}) => { const w = Math.floor(width / coarse), h = Math.floor(height / coarse), out = new Float32Array(w * h * 3); for (let y = 0; y < h * coarse; y++) for (let x = 0; x < w * coarse; x++) for (let k = 0; k < 3; k++) out[(Math.floor(y / coarse) * w + Math.floor(x / coarse)) * 3 + k] += data[(y * width + x) * 4 + k] / coarse ** 2; return out; });
      const total = (list: Float32Array, k: number) => { let sum = 0; for (let i = k; i < list.length; i += 3) sum += list[i]; return sum; }, gain = [0, 1, 2].map(k => level ? total(p, k) / total(q, k) : 1);
      let sum = 0, far = 0; for (let i = 0; i < p.length; i += 3) { const d = Math.max(...[0, 1, 2].map(k => Math.abs(p[i + k] - q[i + k] * gain[k]))); sum += d; if (d > 24) far++; } const n = p.length / 3; return {mean: +(sum / n).toFixed(2), far: +(far / n).toFixed(4), gain: gain.map(g => +g.toFixed(3))};
    }, [a.toString('base64'), b.toString('base64'), coarse, level] as const),
    // Mean colour and brightness, and how much it varies.
    tone: (shot: Buffer) => page.evaluate(async shot => { const {data} = await read(shot), n = data.length / 4, sum = [0, 0, 0]; let light = 0, square = 0; for (let i = 0; i < data.length; i += 4) { for (const k of [0, 1, 2]) sum[k] += data[i + k]; const l = .2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2]; light += l; square += l * l; } return {colour: sum.map(v => +(v / n).toFixed(1)), light: +(light / n).toFixed(1), spread: +Math.sqrt(Math.max(0, square / n - (light / n) ** 2)).toFixed(1)}; }, shot.toString('base64')),
    // How well what one shot has and the other has not stands out from what was there: its lightest or its darkest tone, whichever does better,
    // at the worst place and in the middle.
    standsOut: (without: Buffer, withIt: Buffer) => page.evaluate(async ([a, b]) => {
      const [p, q] = await Promise.all([read(a), read(b)]), linear = (v: number) => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, light = (d: Uint8ClampedArray, i: number) => .2126 * linear(d[i]) + .7152 * linear(d[i + 1]) + .0722 * linear(d[i + 2]), against = (a: number, b: number) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05), mask = [];
      for (let i = 0; i < p.data.length; i += 4) if ([0, 1, 2].reduce((sum, k) => sum + Math.abs(p.data[i + k] - q.data[i + k]), 0) > 12) mask.push([light(p.data, i), light(q.data, i)]);
      if (!mask.length) return null;
      const tones = mask.map(m => m[1]).sort((a, b) => a - b), dark = tones[Math.floor(tones.length * .1)], pale = tones[Math.floor(tones.length * .92)], found = mask.map(([was]) => Math.max(against(was, pale), against(was, dark))).sort((a, b) => a - b);
      return {least: +found[0].toFixed(1), median: +found[found.length >> 1].toFixed(1), places: mask.length};
    }, [without, withIt].map(s => s.toString('base64'))),
    close: () => page.close(),
  };
}
// The part of the window where points in the room [a, d, z] are drawn, as a clip, or null if any is out of sight.
export const outline = (page: Page, points: number[][]) => page.evaluate(points => {
  const {camera} = window.__space, all = points.map(([a, d, z]) => { const v = camera.position.clone().set(a, z, -d).project(camera); return v.z < 1 ? [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight] : null; });
  if (!all.every(p => p !== null)) return null;
  const xs = all.map(p => p[0]), ys = all.map(p => p[1]), x = Math.max(0, Math.min(...xs)), y = Math.max(0, Math.min(...ys)), clip = {x, y, width: Math.min(innerWidth, Math.max(...xs)) - x, height: Math.min(innerHeight, Math.max(...ys)) - y};
  return clip.width > 4 && clip.height > 4 ? clip : null;
}, points);
export const shot = (page: Page, clip?: NonNullable<Parameters<Page['screenshot']>[0]>['clip'] | null) => page.screenshot({animations: 'allow', ...(clip && {clip})});

// ——— Hands ———

export async function sit(page: VisitPage, how = page.touch ? 'touch' : 'mouse') {
  await page.waitForSelector('#seat-button:not([hidden])');
  if (how === 'keys') { await page.focus('#seat-button'); await page.keyboard.press('Enter'); } else if (how === 'touch') await page.tap('#seat-button'); else await page.click('#seat-button');
  await usable(page);
  await page.waitForFunction(() => window.__space.jigsawTable?.arrived);
}
export async function press(page: VisitPage, target: Locator) { if (page.touch) await target.tap(); else await target.click(); }
export async function drag(page: Page, from: readonly number[], to: readonly number[], {steps = 8, drop = true} = {}) { await page.mouse.move(from[0], from[1]); await page.mouse.down(); await page.mouse.move(to[0], to[1], {steps}); if (drop) await page.mouse.up(); }
// Real touches, with the size of a finger.
export async function fingers(page: Page) {
  const client = await page.context().newCDPSession(page), send = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', points: number[][], r: number) => client.send('Input.dispatchTouchEvent', {type, touchPoints: points.map(([x, y], id) => ({x, y, id, radiusX: r, radiusY: r}))});
  const hand = {
    down: (points: number[][], r = 12) => send('touchStart', points, r), move: (points: number[][], r = 12) => send('touchMove', points, r), up: (left: number[][] = []) => send('touchEnd', left, 12), cancel: () => send('touchCancel', [], 12),
    async tap(point: number[], r = 12, held = 40) { await hand.down([point], r); await wait(held); await hand.up(); },
    async drag(from: number[], to: number[], {steps = 8, drop = true} = {}) { await hand.down([from]); for (let k = 1; k <= steps; k++) { await hand.move([from.map((v, n) => v + (to[n] - v) * k / steps)]); await wait(16); } if (drop) await hand.up(); },
  };
  return hand;
}
// How far, on the table, piece i is from where it fits beside j, once it is turned the same way.
export function gap({pieces}: PuzzleState, i: number, j: number) {
  let [x, y] = [(i % 20 - j % 20) * 3000, (Math.floor(i / 20) - Math.floor(j / 20)) * 3375];
  for (let n = 0; n < pieces[j].turn; n++) [x, y] = [-y, x];
  return [pieces[j].x + x - pieces[i].x, pieces[j].y + y - pieces[i].y];
}
// Two neighbours that are both clear, with room to bring the first beside the second.
export async function neighbours(page: Page) {
  const free = new Set<number>(await clearPieces(page)), {state} = await places(page);
  for (const i of free) for (const j of [i + 1, i - 1, i + 20, i - 20]) if (free.has(j) && Math.abs(j % 20 - i % 20) <= 1) {
    const [dx, dy] = gap(state, i, j), [x, y] = [state.pieces[i].x + dx, state.pieces[i].y + dy];
    if (x > 6000 && x < 90000 && y > 6000 && y < 56000) return [i, j];
  }
  throw new Error('No two neighbours lie clear');
}
