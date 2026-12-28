// The objects aboard the Celestial, for check-mementos-browser.ts --carry: the rope found at the lookout, left by the cottage door and used,
// and what is set down on her three decks. It is the real ship, boarded as visitors board her or as a saved visit comes back to her.
import type {Page} from 'playwright';
import {required} from '../shared/guards.ts';
import {LAKESIDE_DRESSING, doorPosition} from '../shared/lakeside-dressing.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import {LAKESIDE_SPACE} from '../shared/lakeside-space.ts';
import {doorOutward} from '../shared/threshold.ts';
import type {Pose} from '../shared/walker.ts';
import {restingPlace} from '../shared/resting.ts';
import {canClimb} from '../shared/ship-walk.ts';
import {GO, PHONES, TAKE, at, button, inSight, kept, looking, offer, offered, said, settled, stand, theirPrograms, things, turn, type CarryVisit, type Kit} from './carry-visitor.ts';
import {lit, press as pressOn, wait, type VisitPage} from './puzzle-visitor.ts';

interface Point {readonly position: readonly number[]; readonly surface?: string}
interface Aboard extends Pose {place: 'ship'; surface: string}

const HOME = {place: 'cabin', floor: 1, position: [1.93, 10.32], yaw: Math.PI * 2 - 1.25, pitch: -.43};
export const face = (surface: string, [s, p]: readonly number[], [a, b]: readonly number[]): Aboard => ({place: 'ship', surface, position: [s, p], yaw: Math.atan2(a - s, b - p), pitch: -Math.atan2(1.6, Math.hypot(a - s, b - p))});
const rope = required(MEMENTOS.find(m => m.id === 'rope'), 'rope'), crown = required(MEMENTOS.find(m => m.id === 'acorn'), 'acorn').arrive;
// On the boards of the upper deck, on the carpet of the great cabin and among the stores in the hold.
export const DECKS = {deck: face('weather', [23.3, .3], [24, .5]), quarters: face('living', [4.6, .2], [3.9, .18]), hold: face('hold', [15, .4], [14.4, .8])};
// Close to the ladder's head on the lookout, and by the stencilled crates in the hold, with something set down before them.
const crowdedAt = (pose: Aboard) => { const spot = restingPlace(pose, []); if (typeof spot === 'string') throw new Error(spot); return {pose: face(pose.surface, pose.position, spot.position), spot}; };
const ALOFT = face('lookout', [15.25, -.75], [16, -.76]); if (!canClimb(ALOFT)) throw new Error('Descend is not offered there');
const TIGHT = {lookout: {...crowdedAt(ALOFT), says: 'Go to the Water Porch|Pick up the toy boat|Bag', own: ['Descend', 'Raise the spyglass']},
  hold: {...crowdedAt(DECKS.hold), says: 'Go to the foot of the Heartwood|Pick up the copper lantern|Bag', own: ['Slide the lantern hood']}};
const FOUND = face('lookout', rope.arrive.position, rope.home.position);
export const WHEEL = face('weather', [4.7, 0], [4, 0]);
const out = doorOutward(LAKESIDE_SPACE), DOOR = {place: 'yard', position: doorPosition(LAKESIDE_SPACE, LAKESIDE_DRESSING).map((v, i) => v + out[i] * 2), yaw: Math.atan2(out[0], out[1]) - .8, pitch: -.8};

export const record = (pose: Aboard) => Object.assign({version: 4, plan: 1, ...pose}, {home: HOME});
export const aboard = (page: Page) => page.waitForFunction(() => window.__space.shipPreview && !window.__space.openingShip && window.__space.state.place === 'ship', null, {timeout: 90000});
const arrived = (page: Page, place: string) => page.waitForFunction(place => window.__space.state.place === place && !window.__space.travel?.state && !window.__space.openingShip, place, {timeout: 90000});
const near = (a: Point, b: Point) => a.surface === b.surface && Math.hypot(a.position[0] - b.position[0], a.position[1] - b.position[1]) < .01;
const press = (page: VisitPage, id: string) => pressOn(page, button(page, id));
const fromBag = async (page: VisitPage, id: string) => { await press(page, 'bag-button'); await settled(); await press(page, `bag-${id}-does`); };
const where = async (page: Page): Promise<Record<string, Pose | 'bag' | undefined>> => JSON.parse(await kept(page) ?? '{}').where ?? {};

/** Someone whose last visit ended aboard. */
export const board = async ({start}: Pick<Kit, 'start'>, pose: Aboard, options: CarryVisit = {}) => { const page = await start({...options, place: record(pose)}); await aboard(page); return page; };

/** Which of the page's buttons and the ship's own lie over each other, or off the page. */
const overlaps = (page: Page) => page.evaluate(() => { const all = [...document.querySelectorAll('.scene-footer button, .topbar button, #ship-actions button, #ship-actions [role=status]')].filter(b => b.checkVisibility({visibilityProperty: true}) && b.textContent).map(b => ({name: b.id || b.textContent, box: b.getBoundingClientRect()})), aboard = document.querySelectorAll('#ship-actions button').length;
  return [...aboard ? [] : ['none of the ship\'s own'], ...all.flatMap(({name, box: a}, i) => [...a.left < 0 || a.right > innerWidth || a.top < 0 || a.bottom > innerHeight ? [name] : [], ...all.slice(i + 1).filter(({box: b}) => a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .5 && b.top < a.bottom - .5).map(b => `${name} over ${b.name}`)])];
});

export async function shipChecks(kit: Kit) {
  const {leave, check, shot, measured, side} = kit;

  // ——— The rope, there and back, and what was left in the hold meanwhile ———
  const wrong: unknown[] = [], is = (what: string, passed: boolean, detail?: unknown) => { if (!passed) wrong.push([what, detail]); };
  const journey = async () => {
    const page = await board(kit, FOUND, {where: {acorn: 'bag', stone: 'bag'}}); await offered(page, 'Pick up the knotted rope|Bag'); await settled(); await shot(page, 'carry-ship-rope');
    await press(page, 'offer-take'); await offered(page, 'Bag'); is('taken', (await said(page)).toast === 'The knotted rope is in your bag.', await said(page));
    await stand(page, DECKS.hold); await wait(300); await fromBag(page, 'stone'); await offered(page, `${GO}|${TAKE}|Bag`); await settled();
    await stand(page, {...DECKS.hold, yaw: DECKS.hold.yaw + 1.6}); await wait(300); await fromBag(page, 'acorn'); await offered(page, 'Go to the Crown|Pick up the carved acorn|Bag'); await settled();
    await press(page, 'offer-go'); await arrived(page, 'treehouse'); is('up at the Crown', near(await at(page), crown), await at(page));
    const {acorn, stone} = await where(page); is('both stay in the hold', [acorn, stone].every(there => typeof there === 'object' && there.surface === 'hold'), [acorn, stone]);
    await stand(page, DOOR); await wait(600); await fromBag(page, 'rope'); await offered(page, 'Go to the Celestial|Pick up the knotted rope|Bag'); await settled(); await shot(page, 'carry-ship-by-the-door');
    await press(page, 'offer-go'); await arrived(page, 'ship'); is('at the lookout', near(await at(page), rope.arrive), await at(page)); is('nothing lies there now', await offer(page) === 'Bag', await offer(page));
    // Her second boarding, and then a third after the way out by the bottle.
    for (const time of ['by the rope', 'by the bottle']) {
      await stand(page, DECKS.hold); await offered(page, `${GO}|${TAKE}|Bag`); await wait(300); const seen = await things(page), both = await inSight(page); is(`the stone is there again ${time}`, seen.count > 300 && seen.draws === 2 && both.body === 1, [seen, both]);
      if (time === 'by the bottle') break;
      await settled(); await press(page, 'ship-button'); await arrived(page, 'cabin'); await offered(page, 'Bag');   // nothing of hers in the Sky Room
      await page.waitForFunction(() => document.querySelector('#ship-button:not([hidden])')?.textContent === 'Step aboard', null, {timeout: 30000}); await settled(); await press(page, 'ship-button'); await aboard(page);
    }
    await press(page, 'offer-take'); await offered(page, 'Bag'); is('no errors', !page.errors.length, page.errors); await leave(page);
  };

  // ——— On each deck, by day and at night ———
  const faint: unknown[] = [];
  const decks = async () => {
    const page = await board(kit, DECKS.deck, {where: {stone: 'bag'}}); await offered(page, 'Bag');
    for (const [name, pose] of Object.entries(DECKS)) {
      await stand(page, pose); await wait(900); const before = await theirPrograms(page); await fromBag(page, 'stone'); await offered(page, `${GO}|${TAKE}|Bag`); await wait(700);
      const {stone} = await where(page), {body, light} = await inSight(page), added = (await theirPrograms(page)).filter(key => !before.includes(key)), told = await page.evaluate(() => window.__space.mementos?.describe()), seen = [];
      for (const light of ['day', 'night']) { await lit(page, light); await wait(500); seen.push(await things(page)); await shot(page, `carry-ship-${name}-${light}`); }
      await press(page, 'offer-take'); await offered(page, 'Bag'); await settled(); measured[`ship ${name}`] = seen; console.log(`ship ${name}`, JSON.stringify(seen));
      if (typeof stone !== 'object' || stone.surface !== pose.surface || body < 1 || light < 1 || !before.length || added.length || !told?.includes('A lake stone lies here') || (await where(page)).stone !== 'bag'
        || seen.some(s => s.count < 300 || s.lum < 12 || s.draws !== 2 || s.sparks < 1000)) faint.push([name, stone, body, light, added, told, seen]);
    }
    if (page.errors.length || !await page.evaluate(() => window.__space.shipPreview?.decks.lit)) faint.push(['errors, or gone flat', page.errors]); await leave(page);
  };

  // ——— Among the ship's own buttons ———
  const crowded: unknown[] = [], packed: unknown[] = [];
  const buttons = Object.entries({laptop: {width: 1280, height: 800}, ...PHONES}).map(([name, size]) => side(async () => {
    const page = await board(kit, WHEEL, {...size, tier: 'light', where: {stone: {place: 'ship', surface: 'weather', position: [4, 0], yaw: .4}, bell: 'bag', rope: 'bag', boat: TIGHT.lookout.spot, lantern: TIGHT.hold.spot}}); await offered(page, `${GO}|${TAKE}|Bag`); await settled(); await shot(page, `carry-ship-buttons-${name}`);
    const over = await overlaps(page), tight: unknown[] = [];
    // At the wheel nothing can be offered, set down or picked up, and the stone lies where it did.
    await page.evaluate(() => window.__space.shipPreview?.controls.activate('helm')); await page.waitForFunction(() => window.__space.shipPreview?.controls.state.mode === 'helm'); await wait(300); const at = await offer(page), still = JSON.stringify((await where(page)).stone); await shot(page, `carry-ship-helm-${name}`);
    await page.evaluate(() => window.__space.shipPreview?.controls.back()); await offered(page, `${GO}|${TAKE}|Bag`);
    if (over.length || at || !still.includes('weather') || page.errors.length) crowded.push([name, over, at, still, page.errors]);
    // Where the ship has most buttons of her own while something lies in reach.
    for (const [where, {pose, says, own}] of Object.entries(TIGHT)) {
      await stand(page, pose); await offered(page, says); await settled(); await wait(400); await shot(page, `carry-ship-buttons-${where}-${name}`);
      const there = await page.locator('#ship-actions button, #ship-climb').evaluateAll(all => all.filter(b => b.checkVisibility({visibilityProperty: true})).map(b => b.textContent)), wrong = await overlaps(page);
      if (wrong.length || own.some(label => !there.includes(label)) || page.errors.length) tight.push([where, name, wrong, there, page.errors]);
    }
    packed.push(...tight); await leave(page);
  }));

  await Promise.all([side(journey), side(decks), ...buttons]);
  check(71, 'The rope is found at the lookout, left by the cottage door and leads back aboard, the acorn leads from the hold to the Crown, and what was left in the hold is there on every boarding', !wrong.length, wrong);
  check(72, 'On the upper deck, in the great cabin and in the hold the stone is set down in sight and picked up again, by day and at night it and its sparks can be made out in two draws, and nothing is compiled', !faint.length, faint);
  check(73, 'At three sizes the buttons keep clear of the ship\'s own. At the wheel nothing is offered, not even the Bag, and it all comes back afterwards', !crowded.length, crowded);
  check(75, 'At the lookout beside Descend and Raise the spyglass, and in the hold beside the lantern hood, all of them keep clear of each other at three sizes', !packed.length, packed);
}

/** Looking down at it from a level gaze, as in the other places, for someone already aboard who carries the stone. How many pictures the
 * movement is drawn in is part of what is asked, so nothing that is heavy may run beside it. */
export async function lookAboard({shot, measured}: Kit, page: VisitPage, screen: string, still: boolean) {
  // On a phone on its side the ship's button for the lantern in the hold makes a third row, and nobody can look further down than they do.
  const wrong: unknown[] = [], enough = (name: string) => name === 'hold' && screen === 'landscape' ? .9 : 1;
  for (const [name, pose] of Object.entries(DECKS)) for (let again = 2; again >= 0; again--) {
    await stand(page, {...pose, pitch: 0}); await wait(600); const {shifted, before, after, pitches} = await looking(page, {long: screen === 'laptop' && !still}), seen = await inSight(page), says = await offer(page), key = `look ${name} ${screen}${still ? ' still' : ''}`;
    if (shifted && again) { await press(page, 'offer-take'); await offered(page, 'Bag'); await settled(); continue; }
    measured[key] = {...seen, pitch: +after.pitch.toFixed(3), pictures: pitches.length - 1}; console.log(key, JSON.stringify(measured[key])); if (!still) await shot(page, key.replaceAll(' ', '-'));
    const moved = still ? pitches.length === 2 : pitches.length > 4 && pitches.every((p, i) => !i || p <= pitches[i - 1]);
    if (seen.body < 1 || seen.light < enough(name) || turn(before.yaw, after.yaw) > 1e-6 || !near(before, after) || says !== `${GO}|${TAKE}|Bag` || !moved) wrong.push([key, measured[key], says, pitches]);
    await press(page, 'offer-take'); await offered(page, 'Bag'); await settled(); break;
  }
  if (page.errors.length) wrong.push([screen, page.errors]); return wrong;
}
export function aboardLooks({check}: Kit, moving: unknown[], still: unknown[]) {
  check(74, 'On her three decks what is set down from a level gaze comes into sight, clear of the page and of the ship\'s own buttons, at three sizes, all but a tenth of its light in the hold on a phone on its side, and nobody is turned for it', !moving.length, moving);
  check(76, 'With reduced motion it is in sight there at once, as clear of the page', !still.length, still);
}
