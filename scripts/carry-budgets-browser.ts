// What the objects cost, for check-mementos-browser.ts --budgets: what is sent for them, what each adds to a picture, and how long a visitor
// waits. It takes about two minutes, by itself, on a machine with nothing else to do.
import {gzipSync} from 'node:zlib';
import {loadavg} from 'node:os';
import type {Page} from 'playwright';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import type {Spot} from '../shared/mementos.ts';
import {restingPlace, type Facing} from '../shared/resting.ts';
import {MEMENTOS_KEY} from '../public/space/mementos/visit.ts';
import {DECKS, board} from './carry-ship-browser.ts';
import {BOTTLE, GO, HALL, IN_FORK, OPEN, PHONES, TAKE, boardHere, button, carrying, holds, intoCottage, intoOak, oak, offered, settled, spot, stand, type CarryVisit} from './carry-visitor.ts';
import {lit, press, spread, wait, type VisitPage} from './puzzle-visitor.ts';
import type {TravelCheck} from './travel-browser.ts';

/** `ms` is what is done for them before the picture, and `drawing` the rest of that frame. */
interface Frame {place: string; ms: number; added: number; built: boolean; compiled: number; drawing: number}
declare global {interface Window {lookedAt?: Frame[]; pressedAt?: number; fadedAt?: number; longest?: number}}

const homes = MEMENTOS.map(m => m.home), CARRIED = Object.fromEntries(MEMENTOS.map(m => [m.id, 'bag']));
/** Room for all twelve, spread out before someone who stands there: nearest first. */
function dozen(at: Facing) {
  const taken: Spot[] = [];
  for (let far = 1.3; far < 4.2; far += .4) for (const aside of [0, .2, -.2, .4, -.4]) {
    const yaw = at.yaw + aside, spot = restingPlace({...at, position: [at.position[0] + Math.sin(yaw) * (far - .7), at.position[1] + Math.cos(yaw) * (far - .7)], yaw}, [...taken, ...homes]);
    if (typeof spot === 'string' || taken.length === MEMENTOS.length) continue;
    const [x, y] = [spot.position[0] - at.position[0], spot.position[1] - at.position[1]], off = Math.atan2(x, y) - at.yaw;
    if (Math.hypot(x, y) > 1 && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < .5) taken.push(spot);
  }
  if (taken.length < MEMENTOS.length) throw new Error(`No room for all of them at ${JSON.stringify(at)}`);
  return Object.fromEntries(MEMENTOS.map((m, i) => [m.id, taken[i]]));
}
const ahead = <T extends Facing>(at: T): T => ({...at, yaw: 0, pitch: -.5});
const ROOMS = {yard: ahead(OPEN), cottage: ahead(HALL), oak: ahead(IN_FORK), ship: ahead(DECKS.hold)};
/** The most draws any part of a thing takes in the picture, and what they take in all. */
const draws = (page: Page) => page.evaluate(() => {
  const s = window.__space, {info} = window.spaceFeature('renderer'), again = window.requireValue(window.again, 'again'), parts: import('three').Object3D[] = [];
  for (const root of new Set([s.scene, s.inside?.scene, s.inside?.overlay, s.oakInside?.scene, s.oakInside?.overlay, s.shipPreview?.decks.scene])) root?.traverse(o => { if (o.name === 'memento' || o.name === 'memento-glow') parts.push(o); });
  const count = () => { info.autoReset = false; info.reset(); again(); info.autoReset = true; return info.render.calls; }, all = count(), each = parts.map(part => { part.layers.mask = 0; const without = count(); part.layers.mask = 1; return all - without; });
  for (const part of parts) part.layers.mask = 0; const without = count(); for (const part of parts) part.layers.mask = 1; return {parts: parts.length, all, added: all - without, most: Math.max(0, ...each)};
});
/** With all twelve carried, how many draws there are that are gone once the objects are given up altogether. For the last look at a page. */
const leftOver = async (page: Page) => {
  await page.evaluate(([key, text]) => { localStorage.setItem(key, text); window.__space.mementos?.storageChanged(key); }, [MEMENTOS_KEY, JSON.stringify({version: 1, found: MEMENTOS.map(m => m.id), where: CARRIED})] as const); await wait(500);
  return page.evaluate(() => {
    const s = window.__space, {info} = window.spaceFeature('renderer'), again = window.requireValue(window.again, 'again'), count = () => { info.autoReset = false; info.reset(); again(); info.autoReset = true; return info.render.calls; };
    if (s.mementos?.found().bag.length !== 12) throw new Error('Not all are carried'); const none = count(); s.dropMementos('to see what is left'); return none - count();
  });
};
/** How much longer a picture takes with them in it, drawn to the end: with and without by turns, with, without, without, with, so that a
 * machine that speeds up or slows down counts for neither. It is given time to get up to speed first. */
const longer = (page: Page) => page.evaluate(() => {
  const s = window.__space, gl = window.spaceFeature('renderer').getContext(), again = window.requireValue(window.again, 'again'), parts: import('three').Object3D[] = [], pixel = new Uint8Array(4), without: number[] = [], more: number[] = [];
  for (const root of new Set([s.scene, s.inside?.scene, s.inside?.overlay, s.oakInside?.scene, s.oakInside?.overlay, s.shipPreview?.decks.scene])) root?.traverse(o => { if (o.name === 'memento' || o.name === 'memento-glow') parts.push(o); });
  const draw = () => { again(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); };
  const time = (shown: 0 | 1) => { for (const part of parts) part.layers.mask = shown; draw(); const from = performance.now(); for (let i = 0; i < 4; i++) draw(); return (performance.now() - from) / 4; };
  for (let turn = 0; turn < 60; turn++) { const [a, b, c, d] = [time(1), time(0), time(0), time(1)]; if (turn >= 10) { without.push((b + c) / 2); more.push((a + d - b - c) / 2); } }
  for (const part of parts) part.layers.mask = 1;
  const middle = (list: number[]) => +[...list].sort((a, b) => a - b)[list.length >> 1].toFixed(2); return {without: middle(without), longer: middle(more)};
});
/** Times what is done for them in each frame from the first on, and sees whether the same frame has built any of a place. */
const watched = (page: Page) => page.addInitScript(() => {
  const frames: Frame[] = window.lookedAt = []; let before = '';
  const bodies = () => {
    const s = window.__space; let n = 0;
    for (const root of new Set([s.scene, s.inside?.scene, s.oakInside?.scene, (s.shipPreview ?? s.openingShip?.preview)?.decks.scene])) root?.traverse(o => { if (o.name === 'memento') n++; });
    return n;
  };
  const rooms = () => { const s = window.__space; return [s.inside?.pending.length, s.oakInside?.built.size, !!(s.shipPreview ?? s.openingShip?.preview)].join(); };
  // Programs of theirs: for the sparks, and for a thing seen by at least so much light.
  const theirs = () => window.spaceFeature('renderer').info.programs?.filter(p => /memento-|-least-/.test(String(p.cacheKey))).length ?? 0;
  const watch = (visit: NonNullable<Window['__space']['mementos']>) => {
    const look = visit.look.bind(visit);
    visit.look = at => {
      const s = window.__space, was = bodies(), had = theirs(), from = performance.now(); look(at);
      const ms = performance.now() - from, there = rooms(), then = performance.now(), frame: Frame = {place: s.openingShip ? 'boarding' : s.state.place ?? 'yard', ms: +ms.toFixed(1), added: bodies() - was, built: there !== before, compiled: 0, drawing: 0};
      frames.push(frame); before = there; queueMicrotask(() => { frame.drawing = +(performance.now() - then).toFixed(1); frame.compiled = theirs() - had; });
    };
    return visit;
  };
  const begin = () => {
    const view = window.__space; if (!view) { requestAnimationFrame(begin); return; }
    let visit = view.mementos;
    Object.defineProperty(view, 'mementos', {configurable: true, get: () => visit, set(made: typeof visit) { visit = made && watch(made); }});
  };
  requestAnimationFrame(begin);
});

export async function budgetChecks(tools: TravelCheck) {
  const {check, leave, measured, visit, attempt} = tools, {start} = carrying(tools), load = () => +loadavg()[0].toFixed(1), loads: Record<string, number> = {};
  const errors: unknown[] = [], done = async (page: VisitPage) => { if (page.errors.length) errors.push(page.errors); await leave(page); };
  /** Someone in one of the four places, once it is all there. */
  const inPlace = async (name: string, options: CarryVisit) => {
    const at = ROOMS[name as keyof typeof ROOMS], page = name === 'ship' ? await board({start}, DECKS.hold, options) : await start({place: name === 'oak' ? OPEN : at, ...options});
    if (name === 'oak') await intoOak(page, at); else await stand(page, at);
    if (name === 'cottage') await page.waitForFunction(() => !window.spaceFeature('inside').pending.length, null, {timeout: 60000});
    return page;
  };

  // ——— What is sent ———
  async function sent() {
    loads.sent = load();
    const page = await start({place: OPEN, where: {stone: spot(OPEN), bell: 'bag'}}), plain = await visit({tier: 'full', query: '&mementos=0', place: OPEN}); await offered(page, `${GO}|${TAKE}|Bag`); await settled(); await press(page, button(page, 'bag-button')); await page.waitForSelector('#bag-dialog[open]'); await wait(1500);
    const early = await page.evaluate(() => { const shown = window.shownAt ?? Infinity; return performance.getEntriesByType('resource').filter(e => /\/mementos\/|bag-|press-guard|\/travel\.js/.test(e.name)).map(e => e.startTime - shown); }), theirs = [...new Set(page.asked)].filter(path => !plain.asked.includes(path));
    const files = Object.fromEntries(await Promise.all(theirs.map(async path => [path, gzipSync(await (await page.request.get(page.base + path)).body()).length] as const))), total = Object.values(files).reduce((a, b) => a + b, 0);
    measured.sent = {total, files}; console.log('sent', total, JSON.stringify(files)); check(94, 'Nothing of theirs is asked for before the first view, and all of it is at most 60 KB compressed', early.length > 0 && early.every(ms => ms >= 0) && total > 0 && total <= 60 * 1024, {early, total}); await done(page); await done(plain);
  }

  // ——— What each adds to a picture, and all twelve at once ———
  async function pictures() {
    const costs: Record<string, unknown> = {}, heavy: unknown[] = [], many: unknown[] = []; loads.pictures = load();
    for (const [name, at] of Object.entries(ROOMS)) {
      const page = await inPlace(name, {where: dozen(at)}); await page.waitForFunction(() => window.__space.mementos?.found().left.length === 12); await lit(page, 'day'); await wait(2500); await holds(page); await tools.shot(page, `budgets-twelve-${name}`);
      // Before live glass their light goes over the view through it, whose shape is then drawn twice more, however many they are.
      const time = await longer(page), took = await draws(page), left = await leftOver(page); costs[name] = {...took, ...time, left}; console.log(name, JSON.stringify(costs[name]));
      if (took.parts !== 24 || took.most !== 1 || took.added < 24 || took.added > 26 || left) many.push([name, costs[name]]); if (time.longer > 1) heavy.push([name, time]); await done(page);
    }
    measured.pictures = costs;
    check(95, 'Each object in view takes two draws at most, and where none is in view the picture takes no more than without any of this', !many.length, many);
    check(96, 'All twelve in one place at once take at most a millisecond more of every picture', !heavy.length, costs);
  }

  // ——— A slow phone ———
  async function phone() {
    loads.phone = load(); const phones: Record<string, unknown> = {}, tiers: string[] = [];
    for (const [name, where] of [['none', CARRIED], ['twelve', dozen(ROOMS.cottage)]] as const) {
      const phone = await start({...PHONES.portrait, tier: null, place: ROOMS.cottage, where}); await phone.waitForFunction(() => !window.spaceFeature('inside').pending.length, null, {timeout: 60000});
      await (await phone.context().newCDPSession(phone)).send('Emulation.setCPUThrottlingRate', {rate: 4}); await wait(500);
      const times = await phone.evaluate(async () => { const all: number[] = []; let last = performance.now(); for (const end = last + 5000; last < end;) { await new Promise(done => requestAnimationFrame(done)); const now = performance.now(); all.push(now - last); last = now; } return all; }), tier = await phone.evaluate(() => window.__space.tier);
      phones[name] = {tier, ...spread(times)}; tiers.push(tier); await done(phone);
    }
    measured.phone = phones; console.log('phone', JSON.stringify(phones)); check(97, 'A phone four times slower keeps the same tier with all twelve before it as with none', tiers[0] === tiers[1], phones);
  }

  // ——— Bringing a place's things in ———
  async function adding() {
    loads.adding = load(); const seen: Frame[] = [];
    for (let n = 0; n < 3; n++) {
      const page = await start({place: OPEN, where: {stone: spot(DECKS.hold), glasses: spot(DECKS.deck)}, before: watched}); await wait(1500); await intoCottage(page, HALL); await wait(800);
      // To each that belongs in the oak, since a thing there comes with its room.
      await intoOak(page, IN_FORK); await wait(1500);
      for (const {home, stand: from, arrive} of MEMENTOS.filter(m => m.home.place === 'treehouse')) { await stand(page, oak(home.surface ?? '', (from ?? arrive).position, home.position, home.height)); await page.waitForFunction(() => !!window.__space.mementos?.describe(), null, {timeout: 30000}); await wait(400); }
      await stand(page, BOTTLE); await boardHere(page); await stand(page, DECKS.hold); await wait(1000); seen.push(...await page.evaluate(() => window.lookedAt ?? [])); await done(page);
    }
    const added = seen.filter(f => f.added > 0), places = [...new Set(added.map(f => f.place))], byPlace = Object.fromEntries(places.map(place => [place, spread(added.filter(f => f.place === place).map(f => f.ms))])), rest = seen.filter(f => !f.added).map(f => f.ms), warming = seen.filter(f => f.compiled).map(f => `${f.place} ${f.compiled} in ${(f.ms + f.drawing).toFixed(1)}`);
    measured.adding = {...byPlace, things: added.length, warming, otherwise: spread(rest)}; console.log('adding', JSON.stringify(measured.adding));
    check(98, 'Bringing in a place\'s things takes under 8 ms of any frame, and never of one that has built part of a place', added.length === 3 * MEMENTOS.length && places.length === 4 && added.every(f => f.ms < 8 && !f.built), {byPlace, over: added.filter(f => f.ms >= 8 || f.built)});
  }

  // ——— The way there ———
  async function going() {
    loads.going = load(); const waits: Record<string, number[]> = {};
    const traveller = await start({place: OPEN, where: {bell: spot(OPEN), stone: spot(HALL), candlestick: spot({...OPEN, yaw: OPEN.yaw + 1.4})}}); await intoCottage(traveller, HALL); await intoOak(traveller, IN_FORK); await wait(1500);
    await traveller.evaluate(() => {
      const canvas = window.reviewCanvas(); document.querySelector('#offer-go')?.addEventListener('click', () => {
        window.pressedAt = performance.now(); window.fadedAt = undefined; const watch = () => { if (Number(canvas.style.opacity || 1) < 1) window.fadedAt = performance.now(); else requestAnimationFrame(watch); }; watch();
      }, true);
    });
    for (let n = 0; n < 3; n++) for (const [name, from, says] of [['to the oak', OPEN, 'Go to the Great Fork|Pick up the handbell'], ['to the cottage', {...OPEN, yaw: OPEN.yaw + 1.4}, 'Go to|Pick up the brass candlestick'], ['to the yard', HALL, `${GO}|${TAKE}`]] as const) {
      await stand(traveller, from); await traveller.waitForFunction(says => { const shown = ['offer-go', 'offer-take'].map(id => document.getElementById(id)).filter(b => b?.checkVisibility({visibilityProperty: true})).map(b => b?.textContent ?? ''), [go, take] = says.split('|'); return shown[0]?.startsWith(go) && shown[1] === take; }, says, {timeout: 30000});
      await settled(); await press(traveller, button(traveller, 'offer-go')); await traveller.waitForFunction(() => window.fadedAt && !window.__space.travel?.state, null, {timeout: 30000}); (waits[name] ??= []).push(await traveller.evaluate(() => Math.round((window.fadedAt ?? Infinity) - (window.pressedAt ?? 0)))); await wait(400);
    }
    measured.going = waits; console.log('going', JSON.stringify(waits)); check(99, 'The way to a place that is there already begins to fade within 100 ms of the press', Object.values(waits).length === 3 && Object.values(waits).flat().every(ms => ms <= 100), waits); await done(traveller);
  }

  // ——— The longest frames there are, with the objects and without ———
  async function longest() {
    loads.longest = load(); const long: Record<string, Record<string, number[]>> = {with: {yard: [], oak: []}, without: {yard: [], oak: []}};
    for (let n = 0; n < 3; n++) for (const [name, query] of [['with', ''], ['without', '&mementos=0']] as const) {
      const page = await start({place: OPEN, where: {}, query, before: page => page.addInitScript(() => {
        window.longest = 0; let last = 0; const watch = (now: number) => { if (last && window.shownAt) window.longest = Math.max(window.longest ?? 0, now - last); last = now; requestAnimationFrame(watch); }; requestAnimationFrame(watch);
      })}), took = () => page.evaluate(() => { const ms = Math.round(window.longest ?? 0); window.longest = 0; return ms; });
      await page.waitForFunction(() => window.shownAt); await wait(3000); long[name].yard.push(await took()); await intoOak(page, IN_FORK); await wait(2000); long[name].oak.push(await took()); await done(page);
    }
    measured.longest = long; console.log('longest', JSON.stringify(long));
  }

  for (const run of [sent, pictures, phone, adding, going, longest]) await attempt(run);
  measured.load = loads; console.log('load', JSON.stringify(loads)); check(100, 'No errors while any of it is measured', !errors.length, errors);
}
