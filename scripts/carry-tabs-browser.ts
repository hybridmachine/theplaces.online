// The same visitor with the view open twice, for check-mementos-browser.ts --tabs. An object is never in two places or in none, whichever
// page they act in, and a map cleared in one isn't brought back by the other.
import type {Page} from 'playwright';
import type {MementoId} from '../shared/mementos.ts';
import {EXPLORED_KEY} from '../public/space/map/explorer.ts';
import {BY_OAK, GO, HALL, OPEN, TAKE, at, button, carrying, kept, offer, offered, open, rows, settled, spot, stand, type CarryVisit} from './carry-visitor.ts';
import {press, wait, type VisitPage} from './puzzle-visitor.ts';
import type {TravelCheck} from './travel-browser.ts';

/** Where a page has one, and where the record has it. */
const places = async (page: Page, id: MementoId) => {
  const {where}: {where?: Record<string, unknown>} = JSON.parse(await kept(page) ?? '{}');
  return {here: JSON.stringify(await page.evaluate(id => window.__space.mementos?.belongings.where[id], id)), record: JSON.stringify(where?.[id] ?? 'home')};
};
const areas = async (page: Page): Promise<string[]> => (await page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '{"areas":[]}'), EXPLORED_KEY)).areas;
const known = (page: Page) => page.evaluate(() => [...window.requireValue(window.__space.explorer, 'explorer').explored.areas].sort());
const bagHas = async (page: VisitPage) => { await settled(); await press(page, button(page, 'bag-button')); await settled(); const all = await rows(page); await page.keyboard.press('Escape'); return all; };

// Without waiting for the button to hold still, which it may not after the other's press.
const pressNow = (page: Page, id: string) => page.evaluate(id => document.getElementById(id)?.click(), id);

export async function tabChecks(tools: TravelCheck) {
  const {check, leave, attempt, side} = tools, {start} = carrying(tools);
  const twice = async (options: CarryVisit = {}, {where: _, areas: __, ...again}: CarryVisit = options) => { const first = await start(options), second = await start({...again, context: first.context()}); return [first, second] as const; };
  const both = async ([a, b]: readonly VisitPage[], id: MementoId) => { const [x, y] = [await places(a, id), await places(b, id)]; return {agree: new Set([x.here, x.record, y.here, y.record]).size === 1, where: x.record, seen: [x, y]}; };
  const errors = (pages: readonly VisitPage[]) => pages.flatMap(page => page.errors);

  // ——— Taken in one while the other offers it ———
  const taken = async () => {
    const pages = await twice({where: {bell: 'bag'}}), [a, b] = pages, wrong: unknown[] = []; await Promise.all(pages.map(page => offered(page, `${TAKE}|Bag`))); await settled();
    await press(a, button(a, 'offer-take')); await offered(b, 'Bag'); let now = await both(pages, 'stone'); if (!now.agree || now.where !== '"bag"') wrong.push(['taken in one', now]);
    const row = (await bagHas(b)).find(text => text.startsWith('Lake stone')); if (!row) wrong.push(['not in the other\'s bag', row]);
    // Down in the second, and up again and used in the first.
    await stand(b, OPEN); await wait(300); await press(b, button(b, 'bag-button')); await settled(); await press(b, button(b, 'bag-stone-does')); await offered(b, `${GO}|${TAKE}|Bag`); now = await both(pages, 'stone'); if (!now.agree || !now.where?.includes('yard')) wrong.push(['set down in the other', now]);
    await stand(a, OPEN); await offered(a, `${GO}|${TAKE}|Bag`); await settled(); await press(a, button(a, 'offer-go')); await press(b, button(b, 'offer-take')); await offered(b, 'Bag'); await a.waitForFunction(() => !window.__space.travel?.state, null, {timeout: 30000}); await wait(300);
    now = await both(pages, 'stone'); if (!now.agree || now.where !== '"bag"') wrong.push(['taken in one on the way in the other', now]); if (errors(pages).length) wrong.push(errors(pages));
    check(91, 'An object picked up, set down or used in one of two pages is where it was put in both. What is in the bag of one is in the bag of the other', !wrong.length, wrong); await leave(a);
  };
  // ——— Both at once ———
  const together = async () => {
    const pages = await twice({where: {bell: 'bag'}}), [a, b] = pages, wrong: unknown[] = []; await Promise.all(pages.map(page => offered(page, `${TAKE}|Bag`))); await settled();
    await Promise.all(pages.map(page => pressNow(page, 'offer-take'))); await Promise.all(pages.map(page => offered(page, 'Bag'))); await wait(300); let now = await both(pages, 'stone'); if (!now.agree || now.where !== '"bag"') wrong.push(['picked up', now]);
    // Set down in two places at the same moment: it lies in one of them.
    await stand(a, OPEN); await stand(b, BY_OAK); await wait(300); await settled(); for (const page of pages) await press(page, button(page, 'bag-button')); await settled(); await Promise.all(pages.map(page => pressNow(page, 'bag-stone-does'))); await wait(800);
    now = await both(pages, 'stone'); if (!now.agree || !now.where?.includes('yard')) wrong.push(['set down', now]);
    for (const page of pages) if (await open(page, 'bag-dialog')) await page.keyboard.press('Escape'); await wait(300);
    const offers = await Promise.all(pages.map(offer)); if (offers.filter(text => text.includes(TAKE)).length !== 1) wrong.push(['offered in one only', offers]);
    // And a page that has not yet heard what the other did acts on nothing old.
    await stand(a, OPEN); await stand(b, OPEN); const spotted = spot(OPEN); const late = await b.evaluate(spotted => { const visit = window.requireValue(window.__space.mementos, 'mementos'), key = 'a-view:mementos:lakeside-cottage', text = localStorage.getItem(key) ?? '', record = JSON.parse(text);
      record.where.stone = {...spotted, yaw: 1}; localStorage.setItem(key, JSON.stringify(record)); const before = JSON.stringify(visit.belongings.where.bell); visit.setDown('bell', window.__space.state); return [before, JSON.stringify(JSON.parse(localStorage.getItem(key) ?? '{}').where)]; }, spotted);
    if (!late[1].includes('"yaw":1') || !late[1].includes('"bell":"bag"')) wrong.push(['a change unheard of is written over', late]);
    if (errors(pages).length) wrong.push(errors(pages));
    check(92, 'Picked up or set down in both at the same moment, it ends in one place and both pages know which', !wrong.length, wrong); await leave(a);
  };
  // ——— The map cleared in one while the other walks on ———
  const cleared = async () => {
    const before = ['yard', 'cabin:hall', 'cabin:living', 'oak:01', 'oak:02'], pages = await twice({place: OPEN, where: {stone: spot(BY_OAK), bell: 'bag'}, areas: before}), [a, b] = pages, wrong: unknown[] = [];
    await Promise.all(pages.map(page => page.waitForSelector('#map-button:not([hidden])', {timeout: 60000}))); await settled(); await press(a, button(a, 'map-button')); await a.waitForSelector('#map-picture svg'); await press(a, button(a, 'map-restart')); await settled(); await press(a, button(a, 'map-clear'));
    await a.waitForFunction(() => document.querySelector('#map-said')?.textContent); await wait(500);
    const {place} = await at(b); if (place !== 'yard') wrong.push(['the other was moved', place]); for (const id of ['stone', 'bell'] as const) { const now = await both(pages, id); if (!now.agree || now.where !== '"home"') wrong.push([id, now]); }
    if (await offer(b) !== '') wrong.push(['still offered', await offer(b)]);
    // The other goes on into the cottage, whose hall was on the old map and living room too.
    await stand(b, HALL); await b.waitForFunction(() => window.requireValue(window.__space.explorer, 'explorer').explored.areas.has('cabin:hall')); await wait(500); const now = [await areas(b), await known(b)], old = now.map(list => list.filter(id => id !== 'yard' && id !== 'cabin:hall'));
    if (old.flat().length) wrong.push(['old rooms are back', now]); await stand(a, {...OPEN, yaw: 1}); await a.waitForFunction(() => window.requireValue(window.__space.explorer, 'explorer').explored.areas.has('cabin:hall'), null, {timeout: 5000}).catch(() => wrong.push(['the first does not hear of the hall'])); if ((await known(a)).some(id => id !== 'yard' && id !== 'cabin:hall')) wrong.push(['old rooms in the first', await known(a)]);
    if (errors(pages).length) wrong.push(errors(pages));
    check(93, 'The map cleared in one page stays cleared while the visitor walks on in the other, and everything is at home in both', !wrong.length, wrong); await leave(a);
  };
  await Promise.all([taken, together, cleared].map(run => side(() => attempt(run))));
}
