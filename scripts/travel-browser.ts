// Going from place to place, for check-mementos-browser.ts --travel. The visitor's press is stood in for by view.travel; --carry presses the button.
import type {Page} from 'playwright';
import type {Pose} from '../shared/walker.ts';
import {required} from '../shared/guards.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import {areaAt} from '../shared/explored.ts';
import {inRoom, wait, type VisitOptions, type VisitPage} from './puzzle-visitor.ts';

export interface TravelCheck {
  visit(options?: VisitOptions): Promise<VisitPage>;
  leave(page: Page): Promise<void>;
  check(number: number, name: string, passed: unknown, detail?: unknown): void;
  shot(page: Page, name: string): Promise<void>;
  measured: Record<string, unknown>;
  /** Runs one part. If it stops, that is counted under its name, and the rest go on. */
  attempt(run: () => Promise<void>, name?: string): Promise<void>;
  /** Waits for its turn: only a few pages are open at once. */
  side<T>(run: () => Promise<T>): Promise<T>;
}
interface Seen {place?: string; floor?: number; opacity: number; at: number}
interface Trip {ms: number; seen: Seen[]; stages: string[]; keeping: boolean}

const HOME = {place: 'cabin', floor: 1, position: [1.93, 10.32], yaw: Math.PI * 2 - 1.25, pitch: -.43};
const at = (id: string) => { const {arrive} = required(MEMENTOS.find(m => m.id === id), id); return {...arrive, position: [...arrive.position]}; };
const PLACES = {yard: at('stone'), downstairs: at('candlestick'), upstairs: at('compass'), oak: at('bell'), ship: at('rope')};
type Name = keyof typeof PLACES;
const NAMES: Name[] = ['yard', 'downstairs', 'upstairs', 'oak', 'ship'];
const KNOT = {place: 'ship', surface: 'weather', position: [4.7, 0], yaw: Math.PI * 1.5, pitch: 0};
const record = (pose: Pose): Pose & {version: number} => pose.place === 'ship' ? Object.assign({version: 4, plan: 1, ...pose}, {home: HOME})
  : {version: pose.surface ? 3 : pose.place === 'cabin' ? 2 : 1, ...pose};
const TAU = Math.PI * 2, turn = (yaw: number) => (yaw % TAU + TAU) % TAU;
const same = (a: Pose, b: Pose) => a.place === b.place && a.floor === b.floor && a.surface === b.surface && Math.hypot(a.position[0] - b.position[0], a.position[1] - b.position[1]) < 1e-6
  && Math.abs(Math.sin((turn(a.yaw) - turn(b.yaw)) / 2)) < 1e-6 && Math.abs(a.pitch - b.pitch) < 1e-6;

const ready = async (page: Page, from: Pose) => {
  await inRoom(page);
  if (from.place === 'ship') await page.waitForFunction(() => window.__space.state.place === 'ship' && !window.__space.openingShip, null, {timeout: 90000});
  await page.waitForFunction(() => window.__space.travel, null, {timeout: 20000});
};
/** Goes, and says how long it was until the journey ended and what each frame showed on the way. */
const go = (page: Page, to: Pose, limit = 60000): Promise<Trip> => page.evaluate(async ([to, limit]) => {
  const view = window.__space, travel = window.requireValue(view.travel, 'travel'), canvas = window.reviewCanvas(), seen: Seen[] = [], stages: string[] = [], step = view.step, from = performance.now();
  const keep = document.querySelector<HTMLButtonElement>('#keep-button'); let keeping = false;
  view.step = () => {
    step.call(view);
    seen.push({place: view.state.place, floor: view.state.floor, opacity: Number(canvas.style.opacity || 1), at: performance.now() - from});
    if (travel.state && travel.state !== stages.at(-1)) stages.push(travel.state);
  };
  try {
    travel.go(to);
    while (travel.state) {
      await new Promise(requestAnimationFrame);
      if (view.passage?.busy && seen.length > 3 && travel.state === 'leaving' && Number(canvas.style.opacity) < .5 && keep && !keep.disabled) keeping = true;
      if (performance.now() - from > limit) throw new Error(`Still ${travel.state} after ${limit} ms`);
    }
    return {ms: performance.now() - from, seen, stages, keeping};
  } finally { view.step = step; }
}, [to, limit] as const);
const look = (page: Page) => page.evaluate(() => {
  const {state, aboard, captureKind, travel, resumeShip, explorer} = window.__space, focus = document.activeElement;
  return {state: {...state}, aboard, captureKind, journey: travel?.state ?? null, failed: travel?.failed ?? null, resuming: !!resumeShip, opacity: window.reviewCanvas().style.opacity, explored: [...explorer?.explored.areas ?? []],
    page: {aboard: document.body.classList.contains('aboard'), ship: document.querySelector<HTMLElement>('#ship-button')?.hidden === false && document.querySelector('#ship-button')?.textContent,
      stations: document.querySelector<HTMLElement>('#ship-actions')?.checkVisibility() ?? false, lost: !!focus && focus !== document.body && !focus.checkVisibility()}};
});
const toast = (page: Page) => page.evaluate(() => document.querySelector('#toast.show')?.textContent ?? '');
const saved = (page: Page) => page.evaluate(() => { const value: {place?: string; version?: number} | null = JSON.parse(localStorage.getItem('a-view:place:lakeside-cottage') ?? 'null'); return value; });

export async function travelChecks({visit, leave, check, shot, measured}: TravelCheck) {
  const start = (from: Pose | null, options: VisitOptions = {}) => visit({tier: 'full', query: '&mementos=1', place: from && record(from), ...options});
  const wrong: Record<'pose' | 'page' | 'glimpse' | 'errors' | 'slow', unknown[]> = {pose: [], page: [], glimpse: [], errors: [], slow: []}, times: Record<string, {cold: number; built: number}> = {};
  async function journey(page: VisitPage, from: Name, to: Name, when: string) {
    const trip = await go(page, PLACES[to]); await wait(120);
    const now = await look(page), where = `${from} to ${to}, ${when}`, area = areaAt(PLACES[to]);
    if (!same(now.state, PLACES[to]) || now.opacity !== '1' || now.journey || now.failed || now.resuming || !now.captureKind || !area || !now.explored.includes(area.id)) wrong.pose.push([where, now]);
    const aboard = to === 'ship';
    if (now.aboard !== aboard || now.page.aboard !== aboard || aboard !== (now.page.ship === 'Return to Sky Room') || now.page.stations && !aboard || now.page.lost || trip.keeping) wrong.page.push([where, now.page, trip.keeping]);
    // Nothing between the two places is seen, except the Sky Room on the way to the ship.
    const [, ...between] = trip.seen.filter((s, i, all) => s.opacity > 0 && (s.place !== all[i - 1]?.place || s.floor !== all[i - 1]?.floor)).map(s => `${s.place} ${s.floor ?? ''}`.trim());
    const others = between.filter(p => p !== `${PLACES[to].place} ${PLACES[to].floor ?? ''}`.trim());
    if (others.some(p => p !== 'cabin 1') || others.length && (from === 'ship' || to !== 'ship')) wrong.glimpse.push([where, between]);
    return Math.round(trip.ms);
  }
  for (const from of NAMES) for (const to of NAMES) if (from !== to) {
    const page = await start(PLACES[from]);
    try {
      await ready(page, PLACES[from]);
      const cold = await journey(page, from, to, 'cold'); await shot(page, `travel-${from}-${to}`);
      await journey(page, to, from, 'back'); const built = await journey(page, from, to, 'built');
      times[`${from} to ${to}`] = {cold, built};
      if (to !== 'ship' && cold > 3000) wrong.slow.push([from, to, cold]);
    } catch (error) { wrong.pose.push([from, to, error instanceof Error ? error.message : String(error), page.warnings]); }
    if (page.errors.length) wrong.errors.push([from, to, page.errors]);
    await leave(page);
  }
  measured.journeys = times; console.log(JSON.stringify(times));
  check(29, 'Between every two places, cold and once built, the visitor ends at the right pose, in full view and on the map', !wrong.pose.length, wrong.pose);
  check(30, 'The page is aboard only on the ship, loses no focus, and keeps no picture of a fade', !wrong.page.length, wrong.page);
  check(31, 'No third place is seen on the way, except the Sky Room on the way to the ship', !wrong.glimpse.length, wrong.glimpse);
  check(32, 'No errors on any journey', !wrong.errors.length, wrong.errors);
  check(33, 'A first journey to the yard, the cabin or the oak takes under 3 s', !wrong.slow.length, times);

  // ——— The fade in, after a first view that is slow to draw ———
  const fades: Record<string, {ms: number; partly: number; frames: string[]}> = {};
  for (const to of ['oak', 'downstairs'] as const) {
    const page = await start(PLACES.yard); await ready(page, PLACES.yard); const {ms, seen} = await go(page, PLACES[to]); await leave(page);
    const after = seen.slice(seen.findIndex(s => s.place === PLACES[to].place));
    fades[to] = {ms: Math.round(ms), partly: after.filter(s => s.opacity > 0 && s.opacity < 1).length, frames: after.slice(0, 5).map((s, i, all) => `${i ? `+${Math.round(s.at - all[i - 1].at)} ms ` : ''}${+s.opacity.toFixed(2)}`)};
  }
  measured.fades = fades; console.log(JSON.stringify(fades));
  check(45, 'A first arrival in the oak and in the cabin fades in', Object.values(fades).every(f => f.partly >= 2), fades);

  // ——— When it is asked for, and where it can't go ———
  const page = await start(null); await ready(page, PLACES.yard);
  const asked = await page.evaluate(() => [window.shownAt ?? Infinity, performance.getEntriesByType('resource').filter(e => /\/space\/travel\.js|ship-walk/.test(e.name)).map(e => e.startTime)] as const);
  const plain = await visit({query: '', place: null}); await inRoom(plain); await wait(1500);
  check(34, 'It is asked for only after the first view, and only with ?mementos=1', asked[1].length > 0 && asked[1].every(t => t >= asked[0]) && !plain.asked.some(p => /\/space\/travel\.js/.test(p)) && await plain.evaluate(() => window.__space.travel === null), asked);
  await leave(plain); await leave(page);
  const open = async (query: string) => { const page = await start(null, {query: `&mementos=1${query}`}); await ready(page, PLACES.yard); const out = await page.evaluate(places => places.filter(([, to]) => window.__space.travel?.canGo(to)).map(([name]) => name).join(), Object.entries(PLACES)); await leave(page); return out; };
  const offered = [await open(''), await open('&ship=0'), await open('&oak=0'), await open('&interior=0'), await open('&bare=1')];
  check(35, 'A place that is switched off is no destination', JSON.stringify(offered) === JSON.stringify([NAMES.join(), 'yard,downstairs,upstairs,oak', 'yard,downstairs,upstairs,ship', 'yard', 'yard,downstairs,upstairs,oak']), offered);

  // ——— On a phone, with reduced motion, and paused ———
  const aboard: unknown[] = [];
  for (const [name, size] of Object.entries({portrait: {width: 390, height: 844, touch: true, density: 2}, landscape: {width: 844, height: 390, touch: true, density: 2}, narrow: {width: 320, height: 700}})) {
    const page = await start(PLACES.oak, {...size, tier: 'light'}); await ready(page, PLACES.oak); await go(page, PLACES.ship); await wait(100); const now = await look(page); if (!same(now.state, PLACES.ship) || page.errors.length) aboard.push([name, now, await toast(page), page.errors]); await shot(page, `travel-rope-${name}`); await leave(page);
  }
  check(36, 'The rope finds the bottle in sight, and boards, on phones held either way', !aboard.length, aboard);
  const still = await start(PLACES.yard, {still: true}); await ready(still, PLACES.yard); const cuts = [await go(still, PLACES.oak), await go(still, PLACES.ship), await go(still, PLACES.downstairs)]; await wait(100);
  check(37, 'With reduced motion it is a cut', cuts.every(c => c.seen.every(s => s.opacity === 1)) && same((await look(still)).state, PLACES.downstairs) && !still.errors.length, [cuts.map(c => Math.min(...c.seen.map(s => s.opacity))), still.errors]); await leave(still);
  const paused = await start(PLACES.yard); await ready(paused, PLACES.yard); await paused.locator('#pause-button').click(); const ended: boolean[] = [];
  for (const to of [PLACES.oak, PLACES.ship, PLACES.yard]) { await go(paused, to); await wait(100); ended.push(same((await look(paused)).state, to)); }
  check(38, 'A paused view strands nobody', ended.every(Boolean) && await paused.locator('#pause-button').getAttribute('aria-pressed') === 'true' && !paused.errors.length, [ended, paused.errors]); await leave(paused);

  // ——— When something fails ———
  const oakless = await start(PLACES.downstairs, {before: page => page.route('**/space/oak-rooms.js', route => route.abort())}); await ready(oakless, PLACES.downstairs); await go(oakless, PLACES.oak);
  const refused = await look(oakless), told = await toast(oakless), again = await oakless.evaluate(() => window.__space.travel?.takeFailure());
  check(39, 'An oak that won’t load leaves the visitor where they were, and says so once', same(refused.state, PLACES.downstairs) && refused.opacity === '1' && told === 'The way there is closed just now.' && again === false && !oakless.errors.length, [refused, told, again, oakless.errors]); await leave(oakless);
  const shipless = await start(PLACES.yard, {before: page => page.route('**/space/ship/index.js', route => route.abort())}); await ready(shipless, PLACES.yard); await go(shipless, PLACES.ship); await wait(150);
  const left = await look(shipless), said = await toast(shipless);
  check(40, 'A ship that won’t load leaves them in the Sky Room, with the ship’s own message', same(left.state, HOME) && said === 'The Celestial is unavailable.' && !left.failed && left.opacity === '1' && !left.page.aboard, [left, said]); await leave(shipless);
  const artless = await start(PLACES.yard, {before: page => page.route('**/assets/lakeside-interior-v1/**', route => route.abort())}); await ready(artless, PLACES.yard); await go(artless, PLACES.upstairs); await wait(100);
  const bare = await look(artless); check(41, 'A cabin without its pictures can still be reached, in full view', same(bare.state, PLACES.upstairs) && bare.opacity === '1' && !artless.errors.length, [bare, artless.errors]); await leave(artless);

  // ——— The ship's own comings and goings ———
  const resumed = await start(KNOT); await ready(resumed, KNOT); const idle = await look(resumed); await resumed.locator('#ship-button').focus();
  await go(resumed, PLACES.yard); await wait(150); const ashore = await look(resumed), kept = await saved(resumed);
  check(42, 'A saved visit resumes with no journey under way. Going ashore from it saves the yard, and focus goes to something in sight', same({...idle.state}, KNOT) && !idle.journey && same(ashore.state, PLACES.yard) && kept?.version === 1 && !ashore.page.lost && !ashore.page.aboard, [idle, ashore, kept]);
  await go(resumed, PLACES.upstairs); await go(resumed, PLACES.ship); await wait(100);
  await resumed.locator('#ship-button').click(); await resumed.waitForFunction(() => window.__space.state.place === 'cabin' && !window.__space.aboard, null, {timeout: 20000}); await wait(100);
  check(43, 'Return to Sky Room still leaves the ship for the bottle after a journey to it', same((await look(resumed)).state, HOME) && !resumed.errors.length, [await look(resumed), resumed.errors]);
  await go(resumed, PLACES.oak); await resumed.locator('#arrival-button').click(); await resumed.waitForFunction(() => window.__space.state.place === 'yard' && !window.__space.passage?.busy, null, {timeout: 20000});
  await resumed.reload(); await ready(resumed, PLACES.yard); const home = await look(resumed);
  check(44, 'Return still leads to the arrival, and a reload begins no journey', home.state.place === 'yard' && !home.journey && !home.resuming, home); await leave(resumed);
}
