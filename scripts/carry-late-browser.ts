// The map and the objects when their first requests fail, for check-mementos-browser.ts --faults: they come without a reload, wherever the
// visitor is by then.
import type {Route} from 'playwright';
import {areaAt} from '../shared/explored.ts';
import {EXPLORED_KEY} from '../public/space/map/explorer.ts';
import {MEMENTOS_KEY} from '../public/space/mementos/visit.ts';
import {DECKS, aboard, record} from './carry-ship-browser.ts';
import {GO, HALL, IN_FORK, ON_STEPS, OPEN, TAKE, button, intoOak, kept, lying, offer, offered, settled, spot, stand, type CarryVisit, type Kit} from './carry-visitor.ts';
import {AT_DESK, press, sit, standing, usable, wait, walkIn, type VisitPage} from './puzzle-visitor.ts';

declare global {interface Window {cameDuring?: string[]}}

export type Is = (what: string, passed: unknown, detail?: unknown) => void;
const FIRST = /\/space\/(map\/explorer|mementos\/host)\.js/;
export const times = (page: VisitPage, file: string) => page.asked.filter(path => path.endsWith(file)).length;
const areas = async (page: VisitPage): Promise<string[]> => JSON.parse(await page.evaluate(key => localStorage.getItem(key), EXPLORED_KEY) ?? '{}').areas ?? [];

export function comingLate({start, leave}: Pick<Kit, 'start' | 'leave'>) {
  /** Both are refused until `there` has brought the visitor to where they are to come. It can have them held back from then on too. */
  const late = async (is: Is, options: CarryVisit, {there = async () => {}, seen = [], after = async () => {}, files = FIRST}: {there?: (page: VisitPage, open: (until?: Promise<unknown>) => void) => Promise<unknown>; seen?: (string | undefined)[]; after?: (page: VisitPage) => Promise<unknown>; files?: RegExp} = {}) => {
    let down = true, sent: Promise<unknown> = Promise.resolve(); const open = (until = sent) => { down = false; sent = until; };
    const page = await start({areas: ['yard'], ...options, before: page => page.route(files, async (route: Route) => { if (down) return route.abort(); await sent; return route.continue(); })}), was = await kept(page);
    await page.waitForFunction(() => window.__space.late); await wait(700); is('nothing yet', await offer(page) === '', await offer(page));
    await there(page, open); open();
    await page.waitForFunction(() => window.__space.explorer && window.__space.mementos, null, {timeout: 35000}); await after(page);
    await page.waitForSelector('#map-button:not([hidden])', {timeout: 15000}); await wait(300);
    const has = await areas(page); is('the map has where they were meanwhile', seen.every(id => id && has.includes(id)), {seen, has});
    is('what was carried and left is as it was', await kept(page) === was && !!was, [was, await kept(page)]);
    const asked = ['/map/explorer.js', '/mementos/host.js'].map(file => times(page, file)); is('asked for a few times', asked.every(n => n >= 1 && n <= 5), asked);
    is('warned of once each', ['The map', 'The things to find'].every(what => page.warnings.filter(text => text.startsWith(`${what} `) && text.includes('unavailable.')).length <= 1), page.warnings);
    is('no errors', !page.errors.length, page.errors); await leave(page);
  };
  /** What was left there is offered, and drawn. */
  const found = async (page: VisitPage) => { await offered(page, `${GO}|${TAKE}|Bag`); await lying(page); };
  const id = (pose: Parameters<typeof areaAt>[0]) => areaAt(pose)?.id;

  return {
    'in the yard': (is: Is) => late(is, {place: OPEN, where: {stone: spot(OPEN), bell: 'bag'}}, {after: found, seen: ['yard']}),
    'a part of theirs not sent': (is: Is) => late(is, {place: OPEN, where: {stone: spot(OPEN), bell: 'bag'}}, {after: found, files: /\/(shared\/explored|mementos\/models)\.js/}),
    'in the cottage': (is: Is) => late(is, {place: HALL, where: {stone: spot(HALL), bell: 'bag'}}, {after: found, seen: [id(HALL)]}),
    'in the Old Oak, by way of the yard and the steps': (is: Is) => late(is, {place: OPEN, where: {stone: spot(IN_FORK), bell: 'bag'}, areas: undefined}, {there: page => intoOak(page, IN_FORK), after: found, seen: ['yard', id(ON_STEPS), id(IN_FORK)]}),
    'aboard': (is: Is) => late(is, {place: record(DECKS.hold), where: {stone: spot(DECKS.hold), bell: 'bag'}}, {there: aboard, after: found, seen: [id(DECKS.hold)]}),
    'while boarding': (is: Is) => late(is, {place: record(DECKS.hold), where: {stone: spot(DECKS.hold), bell: 'bag'}}, {there: page => page.waitForFunction(() => window.__space.openingShip, null, {timeout: 60000}), after: async page => { await aboard(page); await found(page); }}),
    'at the desk': (is: Is) => late(is, {place: AT_DESK, where: {bell: 'bag'}}, {there: page => sit(page), after: async page => {
      await wait(1000); is('they sit on, and nothing is offered', await page.evaluate(() => window.__space.sitting) === 'table' && await offer(page) === '', await offer(page)); await usable(page);
      await page.keyboard.press('Escape'); await standing(page); await offered(page, 'Bag');
    }, seen: [id(AT_DESK)]}),
    'in the front doorway': (is: Is) => late(is, {place: OPEN, where: {stone: spot(HALL), bell: 'bag'}}, {there: async (page, open) => {
      await page.evaluate(() => {
        const came = window.cameDuring = [] as string[]; const watch = () => { const s = window.__space; for (const part of ['explorer', 'mementos'] as const) if (s[part] && !came.some(c => c.startsWith(part))) came.push(`${part} ${!!s.passage?.busy}`); if (came.length < 2) requestAnimationFrame(watch); }; watch();
      });
      await walkIn(page); let send = () => {}; open(new Promise<void>(done => { send = done; })); await page.waitForFunction(() => !!window.__space.explorerRequest && !!window.__space.mementosRequest, null, {timeout: 35000});
      await page.keyboard.down('w'); await page.waitForFunction(() => window.__space.passage?.busy, null, {timeout: 20000}); send(); await page.keyboard.up('w');
    }, after: async page => {
      const came = await page.evaluate(() => window.cameDuring); is('they came during the crossing', came?.every(c => c.endsWith('true')), came);
      await page.waitForFunction(() => window.__space.state.place === 'cabin' && !window.__space.passage?.busy, null, {timeout: 30000}); await stand(page, HALL); await found(page);
    }, seen: ['yard', id(HALL)]}),
    'set down and used afterwards': (is: Is) => late(is, {place: OPEN, where: {stone: 'bag'}}, {after: async page => {
      const text = await kept(page); await offered(page, 'Bag'); await settled(); await press(page, button(page, 'bag-button')); await settled(); await press(page, button(page, 'bag-stone-does')); await found(page);
      is('it is on the record', String(await kept(page)).includes('"stone":{"place":"yard"'), await kept(page)); await page.evaluate(([key, text]) => { localStorage.setItem(key, text ?? ''); }, [MEMENTOS_KEY, text] as const);
    }}),
  };
}
