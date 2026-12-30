// The visitor's map and the ways between places, tried as a visitor would. Start a server on a throwaway database first (see CLAUDE.md), then name a group:
//   --map      the visitor's map
//   --travel   between every two places
//   --carry    the objects in the yard, the cottage, the Old Oak and the Celestial: finding, carrying, setting down and using them
//   --faults   when a part of either fails, is switched off or can't be kept
//   --tabs     the same visitor with two pages open
//   --budgets  what the objects cost, by themselves on a quiet machine
//   --homes    contact sheets of the twelve at home and away, in four lights on three tiers
// Visits that measure nothing run side by side. The timings run last and alone, so keep the machine quiet for them.
import {mkdir, writeFile} from 'node:fs/promises';
import {cpus} from 'node:os';
import {gzipSync} from 'node:zlib';
import {chromium, type Browser, type Page} from 'playwright';
import {AREAS, PAGES, type PageId} from '../shared/explored.ts';
import {mapPlan} from '../shared/map-plan.ts';
import {EXPLORED_KEY} from '../public/space/map/explorer.ts';
import {arrive, focused, inRoom, pose, spread, wait, walkIn, type VisitOptions, type VisitPage} from './puzzle-visitor.ts';
import {carryChecks} from './carry-browser.ts';
import {drawnAfter} from './carry-visitor.ts';
import {budgetChecks} from './carry-budgets-browser.ts';
import {faultChecks} from './carry-faults-browser.ts';
import {homeChecks} from './carry-homes-browser.ts';
import {tabChecks} from './carry-tabs-browser.ts';
import {travelChecks, type TravelCheck} from './travel-browser.ts';

declare global {interface Window {shownAt?: number; pitches?: number[]; pitchedAt?: number}}

const base = process.env.SKY_PREVIEW_URL ?? 'http://127.0.0.1:4190', dir = process.env.MEMENTOS_VALIDATION_DIR ?? 'docs/mementos-validation';
const args = process.argv.slice(2), started = Date.now();
const results: {number: number; name: string; passed: boolean; detail: unknown}[] = [], stopped: string[] = [], measured: Record<string, unknown> = {};
const check = (number: number, name: string, passed: unknown, detail: unknown = '') => {
  results.push({number, name, passed: !!passed, detail});
  console.log(`${passed ? 'PASS' : 'FAIL'} ${number} ${name}${passed ? '' : ` ${JSON.stringify(detail)}`}`);
};
const GROUPS = ['--map', '--travel', '--carry', '--faults', '--tabs', '--budgets', '--homes'];
if (!args.length || args.some(a => !GROUPS.includes(a))) { console.error(`Name a group: ${GROUPS.join(', ')}`); process.exit(2); }
await mkdir(dir, {recursive: true});
const browser: Browser = await chromium.launch({headless: true, args: ['--use-gl=angle', ...process.env.SKY_GPU === 'metal' ? ['--use-angle=metal'] : []],
  ...(process.env.BROWSER_EXECUTABLE && {executablePath: process.env.BROWSER_EXECUTABLE})});

// ——— Visits ———

const LAPTOP = {width: 1280, height: 800}, PORTRAIT = {width: 390, height: 844, touch: true, density: 2}, LANDSCAPE = {width: 844, height: 390, touch: true, density: 2};
const oak = (surface: string, position: number[], yaw = 0) => ({version: 3, place: 'treehouse', surface, position, yaw, pitch: 0});
const cabin = (floor: number, position: number[], yaw = 0) => ({version: 2, place: 'cabin', floor, position, yaw, pitch: 0});
const FORK = oak('02', [4.7, 1.2]);
const every = [...AREAS.keys()];
// After a first visit or so: a room or two on every floor.
const early = ['yard', 'cabin:hall', 'cabin:living', 'cabin:stair', 'cabin:landing', 'oak:01', 'oak:02', 'oak:05', 'oak:05@8.9,-4', 'oak:A', 'oak:21', 'oak:F', 'oak:landing',
  'oak:27', 'oak:H', 'oak:28', 'oak:29', 'oak:30:0', 'oak:green', 'ship:01', 'ship:02', 'ship:A-upper', 'ship:lobby-a', 'ship:05', 'ship:A-lower', 'ship:11'];

interface MapVisit extends VisitOptions {explored?: string[] | string}
/** Someone with a map already begun, or with none. */
async function visit({explored, before, ...options}: MapVisit = {}) {
  const page = await arrive(browser, base, {place: null, ready: false, light: null, ...LAPTOP, ...options, before: async (page, context) => {
    const text = typeof explored === 'string' ? explored : explored && JSON.stringify({version: 1, reset: 0, areas: explored});
    if (text) await page.addInitScript(([key, text]) => { try { if (localStorage.getItem(key) === null) localStorage.setItem(key, text); } catch {} }, [EXPLORED_KEY, text]);
    // When the first view came up, to set against when each file was asked for.
    await page.addInitScript(() => {
      let space: unknown;
      Object.defineProperty(window, '__space', {configurable: true, get: () => space, set(view: object) {
        space = view;
        let shown = false;
        Object.defineProperty(view, 'shown', {configurable: true, get: () => shown, set(value: boolean) { if (value) window.shownAt ??= performance.now(); shown = value; }});
      }});
    });
    // Somebody is there. After twelve seconds without a movement the page's buttons fade and let a press through to the view.
    await page.addInitScript(() => { setInterval(() => dispatchEvent(new PointerEvent('pointermove')), 5000); });
    await before?.(page, context);
  }});
  visiting.add(page); return page;
}
/** Everyone still here. */
const visiting = new Set<VisitPage>();
const leave = (page: Page) => { for (const other of visiting) if (other.context() === page.context()) visiting.delete(other); return page.context().close(); };
// Eight cores draw this many pages at once with nobody waiting on a frame.
const turns = {free: 6, waiting: [] as (() => void)[]};
async function side<T>(run: () => Promise<T>) {
  if (turns.free) turns.free--; else await new Promise<void>(go => turns.waiting.push(go));
  try { return await run(); } finally { const next = turns.waiting.shift(); if (next) next(); else turns.free++; }
}
const offered = (page: Page) => page.waitForSelector('#map-button:not([hidden])', {timeout: 60000});
const isOpen = (page: Page) => page.evaluate(() => document.querySelector<HTMLDialogElement>('#map-dialog')?.open === true);
const openMap = async (page: VisitPage) => { await offered(page); await page.locator('#map-button')[page.touch ? 'tap' : 'click'](); await page.waitForSelector('#map-picture svg'); };
const kept = (page: Page) => page.evaluate(key => localStorage.getItem(key), EXPLORED_KEY);
const keptAreas = async (page: Page) => { const record: {areas: string[]} = JSON.parse(await kept(page) ?? '{"areas":[]}'); return record.areas.sort(); };
const tabs = (page: Page) => page.locator('#map-tabs [role=tab]').evaluateAll(nodes => nodes.map(n => n.firstChild?.textContent ?? ''));
const turned = (page: Page) => page.evaluate(() => document.querySelector('#map-tabs [aria-selected=true]')?.firstChild?.textContent);
const turnTo = (page: Page, id: PageId) => page.locator(`#map-tab-${id}`).click();
const names = (page: Page) => page.locator('#map-picture g[text-anchor] text').evaluateAll(nodes => nodes.map(n => [...n.querySelectorAll('tspan')].map(t => t.textContent).join(' ')).sort());
const words = (page: Page) => page.evaluate(() => document.querySelector('#map-words')?.textContent ?? '');
const settled = (page: Page) => page.evaluate(() => Promise.all(document.querySelector('#map-dialog')?.getAnimations().map(a => a.finished) ?? []).then(() => {}));
const shot = async (page: Page, name: string) => { await settled(page); await page.screenshot({path: `${dir}/${name}.jpg`, type: 'jpeg', quality: 86}); };

// ——— 1–6: a first visit ———

async function firstVisit() {
  const page = await visit(); await offered(page);
  const [shownAt, asked] = await page.evaluate(() => [window.shownAt ?? Infinity, performance.getEntriesByType('resource').map(e => [new URL(e.name).pathname, e.startTime] as const)] as const);
  const ours = asked.filter(([path]) => /\/map|explore[dr]\.js|kept-record/.test(path));
  check(1, 'Nothing of the map is asked for before the first view, and the panel not until it is pressed', ours.length > 0 && ours.every(([, at]) => at >= shownAt) && !ours.some(([path]) => /map-page|map-plan|drawing/.test(path)), {shownAt, ours});
  await openMap(page);
  check(2, 'On a first visit there is one page, the yard, with what can be seen from the start', (await tabs(page)).join() === 'Yard' && (await names(page)).join() === 'Stillwater,The Old Oak,The cottage' && /You are in the yard\.$/.test(await words(page)), [await tabs(page), await names(page), await words(page)]);
  await page.keyboard.press('Escape');
  await walkIn(page); await page.keyboard.down('w');
  await page.waitForFunction(() => window.__space.state.place === 'cabin' && !window.__space.passage?.busy, null, {timeout: 30000}); await wait(200); await page.keyboard.up('w');
  await openMap(page);
  const indoors = [await tabs(page), await turned(page), await names(page), await keptAreas(page)];
  check(3, 'Walking into the hall adds a page and one room', JSON.stringify(indoors) === JSON.stringify([['Yard', 'Downstairs'], 'Downstairs', ['Entry hall'], ['cabin:hall', 'yard']]), indoors);
  await page.keyboard.press('Escape'); await wait(3300);   // until the place is kept too
  await page.reload(); await openMap(page);
  check(4, 'A reload keeps it', JSON.stringify([await tabs(page), await turned(page), await names(page), await keptAreas(page)]) === JSON.stringify(indoors), await tabs(page));
  await page.locator('#map-dialog .close-panel').click();
  await page.locator('#notes-button').click();
  const line = await page.innerText('#visit-storage'), was = await kept(page); await page.locator('#forget-visits').click();
  check(5, 'Field notes says the map is kept separately, and forgetting visits leaves it', /Puzzles, your map and chess are kept separately\.$/.test(line) && await kept(page) === was, line);
  check(6, 'No errors on a first visit', !page.errors.length, page.errors); await leave(page);
}

// ——— 7–10: every page, early and full, at three sizes ———

interface Look {names: string[]; overlaps: string[]; crossed: string[]; outside: string[]; thin: number; sideways: number; small: number[]}
/** What is wrong with a drawn page, from where the letters and lines really are. */
const look = (page: Page): Promise<Look> => page.evaluate(() => {
  const svg = document.querySelector<SVGSVGElement>('#map-picture svg'), body = document.querySelector('.map-body');
  if (!svg || !body) throw new Error('No page');
  const frame = svg.getBoundingClientRect(), panel = document.querySelector('#map-dialog') ?? body;
  // Letters fill a little less than their box.
  const boxes = [...svg.querySelectorAll('text')].map(t => { const r = t.getBoundingClientRect(); return {name: t.textContent ?? '', l: r.left - frame.left + 2, t: r.top - frame.top + 2, r: r.right - frame.left - 2, b: r.bottom - frame.top - 2}; });
  const overlaps = boxes.flatMap((a, i) => boxes.slice(i + 1).filter(b => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b).map(b => `${a.name} / ${b.name}`));
  const crossed = new Set<string>();
  for (const path of svg.querySelectorAll<SVGPathElement>('g[fill=none] path')) for (let at = 0, all = path.getTotalLength(); at < all; at += 2) {
    const p = path.getPointAtLength(at), hit = boxes.find(b => p.x > b.l && p.x < b.r && p.y > b.t && p.y < b.b);
    if (hit) crossed.add(hit.name);
  }
  return {names: [...svg.querySelectorAll('g[text-anchor] text')].map(t => [...t.querySelectorAll('tspan')].map(s => s.textContent).join(' ')).sort(), overlaps, crossed: [...crossed],
    outside: boxes.filter(b => b.l < 0 || b.t < 0 || b.r > frame.width || b.b > frame.height).map(b => b.name),
    thin: Math.min(...[...svg.querySelectorAll('[stroke-width]')].map(n => Number(n.getAttribute('stroke-width')) * frame.width / svg.viewBox.baseVal.width)),
    sideways: Math.max(body.scrollWidth - body.clientWidth, panel.scrollWidth - panel.clientWidth, panel.scrollLeft, body.scrollLeft, document.documentElement.scrollWidth - innerWidth),
    small: [...document.querySelectorAll('#map-dialog button')].filter(b => b.getClientRects().length).map(b => b.getBoundingClientRect()).flatMap(r => Math.min(r.width, r.height) < 43.9 ? [Math.min(r.width, r.height)] : [])};
});
async function pages() {
  const wrong: Record<string, unknown[]> = {names: [], overlaps: [], sideways: [], small: [], presses: [], lost: [], moved: [], errors: []};
  const sizes = {laptop: [LAPTOP, FORK, FORK], portrait: [PORTRAIT, null, oak('30:1', [1.7, 0], .6)], landscape: [LANDSCAPE, cabin(1, [8, 2]), cabin(0, [3, 3], 2)]} as const;
  await Promise.all(Object.entries(sizes).flatMap(([size, [device, first, later]]) => ([['early', early, first], ['full', every, later]] as const).map(async ([when, explored, place]) => {
    const page = await visit({...device, place, explored: [...explored]}); await openMap(page);
    const seen = await page.evaluate(() => {
      const [you, tabs, body] = ['[data-kind=you]', '#map-tabs', '.map-body'].map(q => document.querySelector(`#map-dialog ${q}`)?.getBoundingClientRect());
      return !!you && !!tabs && !!body && tabs.top >= body.top - 1 && you.top >= tabs.bottom && you.bottom <= body.bottom;
    });
    if (!seen) wrong.lost.push([size, when]);
    const tops = new Set<number>();
    for (const {id} of PAGES) {
      await turnTo(page, id); tops.add(await page.evaluate(() => Math.round(document.querySelector('#map-tabs')?.getBoundingClientRect().top ?? 0)));
      const {names, overlaps, crossed, outside, thin, sideways, small} = await look(page), plan = mapPlan(id, {reset: 0, areas: new Set(explored)}), where = `${when} ${id} ${size}`;
      const wanted = [...plan.areas.flatMap(a => a.name && a.label ? [a.name] : []), ...plan.ground.flatMap(g => g.name ?? [])].sort();
      if (names.join() !== wanted.join()) wrong.names.push([where, wanted.filter(n => !names.includes(n)), names.filter(n => !wanted.includes(n))]);
      if (overlaps.length || crossed.length || outside.length || thin < .99) wrong.overlaps.push([where, overlaps, crossed, outside, thin]);
      if (sideways > 0) wrong.sideways.push([where, sideways]);
      if (small.length) wrong.small.push([where, small]);
      await shot(page, `${size}-${when}-${id}`);
    }
    if (tops.size > 1 && size !== 'landscape') wrong.moved.push([size, when, [...tops]]);
    // Two quick presses where Start the map again was.
    const link = page.locator('#map-restart'), before = await kept(page); await link.scrollIntoViewIfNeeded(); const at = await link.boundingBox();
    if (at) for (const across of [.05, .5, .95]) {
      const [x, y] = [at.x + at.width * across, at.y + at.height / 2];
      if (await page.locator('#map-ask').isVisible()) await page.locator('#map-keep').click();
      if (page.touch) { await page.touchscreen.tap(x, y); await page.touchscreen.tap(x, y); } else await page.mouse.dblclick(x, y);
      if (await kept(page) !== before) wrong.presses.push([size, when, across]);
      // Nor could they, wherever the panel moves to: Clear it is wholly to one side.
      if (await link.isVisible()) await link.click();
      const clear = await page.locator('#map-clear').boundingBox(); if (!clear || clear.x + clear.width > at.x) wrong.presses.push([size, when, 'Clear it lies under the link', clear, at]);
    } else wrong.presses.push([size, when, 'no link']);
    if (page.errors.length) wrong.errors.push([size, when, page.errors]);
    await leave(page);
  })));
  check(7, 'Every page, early and full at three sizes, names each room explored and no other', !wrong.names.length, wrong.names);
  check(8, 'No name covers another, a wall or a stair, or runs off the page, and no line is under a pixel', !wrong.overlaps.length, wrong.overlaps);
  check(9, 'No page scrolls sideways, and every button is at least 44 px', !wrong.sideways.length && !wrong.small.length, [wrong.sideways, wrong.small]);
  check(10, 'No errors on any page', !wrong.errors.length, wrong.errors);
  check(28, 'The tabs stay where they are as the pages are turned', !wrong.moved.length, wrong.moved);
  check(26, 'It opens with the visitor and the tabs in sight, however low the window', !wrong.lost.length, wrong.lost);
  check(25, 'Two quick presses on Start the map again clear nothing', !wrong.presses.length, wrong.presses);
}

// ——— 11–14: by keys, and starting again ———

async function byKeys() {
  const page = await visit({place: FORK, explored: early}), key = async (name: string) => { await page.keyboard.press(name); await wait(40); };
  await offered(page);
  const tabTo = async (name: RegExp) => { for (let n = 0; n < 30; n++) { if (name.test((await focused(page)).name)) return true; await key('Tab'); } return false; };
  const reached = await tabTo(/^Map$/); await key('Enter'); await page.waitForSelector('#map-picture svg');
  const first = await focused(page), here = await turned(page), order = await tabs(page);
  await key('ArrowRight'); const next = await turned(page); await key('End'); const last = await turned(page); await key('ArrowRight'); const round = await turned(page); await key('ArrowLeft'); await key('Home');
  check(11, 'By keys alone: open it on the visitor’s own page, turn the pages with the arrows, Home and End', reached && /^Lower rooms/.test(first.name) && here === 'Lower rooms' && next === 'Galleries' && last === order.at(-1) && round === 'Yard' && await turned(page) === 'Yard' && (await focused(page)).seen,
    {reached, first, here, next, last, round});
  const before = await pose(page); await page.keyboard.down('w'); await wait(500); await page.keyboard.up('w'); const stood = await pose(page) === before;
  await key('Escape'); await wait(100); const after = await focused(page);
  check(12, 'Walking keys do nothing behind it. Escape closes it, moves nobody, and gives the button back its focus', stood && !await isOpen(page) && after.name === 'Map' && after.seen && await pose(page) === before, {stood, after});
  await key('Enter'); await page.waitForSelector('#map-dialog[open]');
  const record = await kept(page), found = await tabTo(/^Start the map again$/); await key('Enter');
  const asked = [await page.innerText('#map-question'), (await focused(page)).name]; await key('Escape'); const untouched = await kept(page) === record;
  await key('Enter'); await tabTo(/^Start the map again$/); await key('Enter'); await key('Enter'); const refused = await kept(page) === record && (await focused(page)).name === 'Start the map again';
  check(13, 'Start the map again asks once, and neither Escape nor Keep it clears anything', found && asked.join() === 'Clear your map?,Keep it' && untouched && refused, {asked, untouched, refused});
  await key('Enter'); await tabTo(/^Clear it$/); await key('Enter');
  const cleared = {tabs: await tabs(page), names: await names(page), areas: await keptAreas(page), focus: (await focused(page)).name, said: await page.innerText('#map-said')};
  check(14, 'Cleared, it holds only where the visitor stands, and shows it at once', JSON.stringify(cleared) === JSON.stringify({tabs: ['Yard', 'Lower rooms'], names: ['Great Fork'], areas: ['oak:02'], focus: 'Start the map again', said: 'Your map is clear.'}) && !page.errors.length, {cleared, errors: page.errors});
  await leave(page);
}

// ——— 15–19: when things are off, or fail ———

const GOES = 'This browser isn\'t keeping your map. It lasts for this visit.';
async function withoutIt() {
  const tried = await Promise.all([['refused', () => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; }],
    ['blocked', () => { Object.defineProperty(window, 'localStorage', {get() { throw new DOMException('blocked', 'SecurityError'); }}); }]] .map(async ([name, block]) => {
    const page = await visit({before: page => page.addInitScript(block)}); await openMap(page);
    const said = await page.locator('#map-kept').isVisible() && await page.innerText('#map-kept'), drawn = await names(page), errors = [...page.errors]; await leave(page);
    return {name, said, drawn, errors};
  }));
  check(15, 'With storage refused or blocked the map still works, and says it lasts for this visit', tried.every(t => t.said === GOES && t.drawn.length === 3 && !t.errors.length), tried);
  const saved = JSON.stringify({version: 1, reset: 0, areas: early});
  const [off, painted] = await Promise.all(['&map=0', '&space=0'].map(async query => {
    const page = await visit({query, explored: saved});
    if (query === '&map=0') await inRoom(page); else await page.waitForSelector('#painting.ready', {timeout: 60000});
    await wait(1200);
    const out = {button: await page.locator('#map-button').isVisible(), asked: page.asked.filter(path => /\/map|explore[dr]\.js/.test(path)), same: await kept(page) === saved, errors: page.errors, notes: ''}; await page.locator('#notes-button').click(); out.notes = await page.innerText('#visit-storage'); await leave(page); return out;
  }));
  check(16, '?map=0 has no button, asks for nothing of the map and leaves the record alone', !off.button && !off.asked.length && off.same && !off.errors.length, off);
  check(17, 'So does the painting', !painted.button && !painted.asked.length && painted.same && !painted.errors.length, painted);
  check(107, 'Field notes speak of no map in either', / Puzzles and chess are kept separately\.$/.test(off.notes) && / Puzzles are kept separately\.$/.test(painted.notes), [off.notes, painted.notes]);
}
async function wontLoad() {
  const page = await visit(); await offered(page); let refusing = true;
  const bars: unknown[] = [];
  for (const width of [320, 360, 375, 390, 430]) {
    await page.setViewportSize({width, height: 700}); await wait(100);
    const bar = await page.locator('.topbar > *').evaluateAll(nodes => nodes.map(n => { const {left, right, height} = n.getBoundingClientRect(); return {left, right, height}; }));
    if (bar.some((b, i) => b.height > 50 || b.right > width - 16 || i && b.left < bar[i - 1].right)) bars.push([width, bar]);
  }
  check(27, 'The top bar has room for the button on a narrow phone', !bars.length, bars); await page.setViewportSize(LAPTOP);
  await page.route('**/space/map/drawing.js', route => refusing ? route.abort() : route.continue());
  await page.locator('#map-button').click(); await page.waitForFunction(() => /map/.test(document.querySelector('#toast.show')?.textContent ?? ''), null, {timeout: 5000}).catch(() => {});
  const said = await page.innerText('#toast'), open = await isOpen(page); refusing = false;
  await page.locator('#map-button').click(); const again = await page.waitForSelector('#map-picture svg', {timeout: 5000}).then(() => true, () => false);
  check(18, 'If it won’t load it says so, and the next press tries again', said === 'The map won\'t open just now.' && !open && again, {said, open, again}); await leave(page);
}
async function twoTabs() {
  const page = await visit({explored: early}), other = await visit({context: page.context()}); await openMap(page); await openMap(other);
  const before = await tabs(page);
  await other.locator('#map-restart').click(); await other.locator('#map-clear').click();
  await page.bringToFront(); await page.waitForFunction(() => document.querySelectorAll('#map-tabs [role=tab]').length === 1, null, {timeout: 5000}).catch(() => {});
  check(19, 'A map cleared in another tab is cleared in this one, even while it is open', before.length === PAGES.length && (await tabs(page)).join() === 'Yard' && !page.errors.length, [before, await tabs(page), page.errors]); await leave(page);
}

// ——— 20–22: where there is a button ———

async function telescope() {
  const page = await visit({place: {...cabin(1, [3.5, 8.2], 2 * Math.PI - 1.05), pitch: -.23}, explored: early}); await offered(page);
  await page.waitForSelector('#scope-button:not([hidden])', {timeout: 60000}); await page.locator('#scope-button').click();
  await page.waitForFunction(() => window.__space.observing, null, {timeout: 20000}); await wait(200);
  const at = await page.locator('#map-button').isVisible(); await page.locator('#scope-button').click(); await page.waitForFunction(() => !window.__space.observing);
  await offered(page); check(20, 'No button at the telescope, and it is back afterwards', !at && !page.errors.length, page.errors); await leave(page);
}
async function aboard() {
  const home = {place: 'cabin', floor: 1, position: [1.93, 10.32], yaw: Math.PI * 2 - 1.25, pitch: -.43};
  const page = await visit({place: Object.assign({version: 4, plan: 1, place: 'ship', surface: 'weather', position: [4.7, 0], yaw: Math.PI * 1.5, pitch: 0}, {home}), explored: every});
  await page.waitForFunction(() => window.__space?.shipPreview && !window.__space.openingShip, null, {timeout: 90000});
  await page.keyboard.down('w'); await wait(300); await page.locator('#map-button').click(); await page.waitForSelector('#map-picture svg');
  const was = await pose(page), page0 = await turned(page), said = await words(page); await wait(600); const still = await pose(page) === was; await page.keyboard.up('w');
  await page.keyboard.press('Escape'); await wait(200); const stayed = await page.evaluate(() => !!window.__space.shipPreview && !window.__space.openingShip);
  check(21, 'Aboard it opens at the deck, walking stops, and Escape leaves the ship alone', page0 === 'Upper deck' && /You are on the Quarterdeck\.$/.test(said) && still && stayed, {page0, said, still, stayed});
  await page.evaluate(() => { window.__space.shipPreview?.controls.activate('helm'); }); await wait(300);
  const [mode, close] = [await page.evaluate(() => window.__space.shipPreview?.controls.state.mode), await page.locator('#map-button').isVisible()];
  await page.keyboard.press('Escape'); await offered(page);
  check(22, 'No button in the ship’s close views, and it is back afterwards', mode === 'helm' && !close && !page.errors.length, {mode, close, errors: page.errors}); await leave(page);
}

// ——— 23 and 24: how quick and how large ———

async function timings() {
  const times: Record<string, unknown> = {};
  const press = (page: Page) => page.evaluate(async () => {
    const button = document.querySelector<HTMLElement>('#map-button'), dialog = document.querySelector<HTMLDialogElement>('#map-dialog'); if (!button || !dialog) throw new Error('No map');
    const frame = () => new Promise(done => requestAnimationFrame(done)), from = performance.now(); button.click();
    while (!dialog.open || !dialog.querySelector('svg')) await new Promise(done => setTimeout(done));
    await frame(); await new Promise(done => setTimeout(done));   // it has been painted
    const took = performance.now() - from; dialog.close(); await frame(); await frame(); return took;
  });
  let slowest = 0;
  for (const [name, place] of [['Lower rooms', FORK], ['Heartwood', oak('30:1', [1.7, 0])]] as const) {
    const page = await visit({place, explored: every}); await offered(page); await wait(2500);
    const first = await press(page), later: number[] = []; for (let n = 0; n < 9; n++) later.push(await press(page));
    times[name] = {first: Math.round(first), later: spread(later)}; slowest = Math.max(slowest, ...later); await leave(page);
  }
  // What a page with a map asks for that one without has no use for. Neither has the objects, or what they share with the map would count for neither.
  const [mapped, plain] = await Promise.all(['', '&map=0'].map(query => visit({place: FORK, explored: every, query: `&mementos=0${query}`}))); await offered(mapped); await inRoom(plain); await press(mapped); await wait(2500);
  const files = Object.fromEntries(await Promise.all([...new Set(mapped.asked)].filter(path => /\.js$/.test(path) && !plain.asked.includes(path)).map(async path => [path, gzipSync(await (await mapped.request.get(base + path)).body()).length] as const)));
  const compressed = Object.values(files).reduce((a, b) => a + b, 0); await leave(mapped); await leave(plain);
  measured.opening = times; measured.compressed = {total: compressed, files};
  check(23, 'After the first time it opens within 200 ms', slowest <= 200, times);
  check(24, 'Its own files are at most 30 KB compressed', compressed > 0 && compressed <= 30 * 1024, files);
  console.log(JSON.stringify(measured));
}

// ——— Running them ———

// With what the pages still open have warned of, since one of them is where it stopped.
const attempt = async (run: () => Promise<void>, name = run.name) => {
  try { await run(); } catch (error) {
    const warned = [...visiting].flatMap(page => page.warnings);
    stopped.push(`${name || 'a part without a name'}: ${error instanceof Error ? error.message : String(error)}${warned.length ? `\nwarned of: ${[...new Set(warned)].join('\n')}` : ''}`); console.log(`STOPPED ${stopped.at(-1)}`);
  }
};
if (args.includes('--map')) {
  await Promise.all([firstVisit, byKeys, withoutIt, wontLoad, twoTabs, telescope].map(run => attempt(run)));
  await Promise.all([pages, aboard].map(run => attempt(run)));
  await attempt(timings);
}
const tools: TravelCheck = {visit, leave, check, shot: async (page, name) => { await page.screenshot({path: `${dir}/${name}.jpg`, type: 'jpeg', quality: 86}); }, measured, attempt, side};
if (args.includes('--travel')) await attempt(async function travel() { await travelChecks(tools); });
if (args.includes('--carry')) await attempt(async function carry() { await carryChecks({...tools, browser, base}); });
if (args.includes('--faults')) await attempt(async function faults() { await faultChecks(tools); });
if (args.includes('--tabs')) await attempt(async function tabs() { await tabChecks(tools); });
if (args.includes('--homes')) await attempt(async function homes() { await homeChecks({...tools, dir}); });
if (args.includes('--budgets')) await attempt(async function budgets() { await budgetChecks(tools); });
if (drawnAfter.length) measured['ms from offered to drawn'] = spread(drawnAfter);
const version = browser.version(); await browser.close();
results.sort((a, b) => a.number - b.number); const failed = results.filter(r => !r.passed), seconds = Math.round((Date.now() - started) / 1000);
await writeFile(`${dir}/browser-results.json`, `${JSON.stringify({at: new Date(started).toISOString(), seconds, browser: version, machine: `${cpus()[0].model}, ${cpus().length} cores`, groups: args, measured, results, stopped}, null, 2)}\n`);
console.log(`${results.length - failed.length} passed, ${failed.length} failed, ${stopped.length} stopped in ${seconds} s`);
if (failed.length || stopped.length) process.exitCode = 1;
