// Finding, carrying, setting down and using the objects in the yard, the cottage and the Old Oak, for check-mementos-browser.ts --carry. What is
// done aboard the Celestial is in carry-ship-browser.ts. Each visitor
// presses, taps or types, and is asked only what they see, what is said to them and what is saved. They are stood here and there by the
// state, and walk the last steps.
import {gzipSync} from 'node:zlib';
import type {Browser} from 'playwright';
import type {Pose} from '../shared/walker.ts';
import {LAKESIDE_DRESSING, doorPosition} from '../shared/lakeside-dressing.ts';
import {LAKESIDE_SPACE} from '../shared/lakeside-space.ts';
import {doorOutward} from '../shared/threshold.ts';
import {AREAS} from '../shared/explored.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import {canRest, inReach} from '../shared/resting.ts';
import {OAK_PANES} from '../shared/window-views.ts';
import {BOTTLE, BY_GLASS, BY_OAK, BY_STONE, GO, HALL, IN_FORK, ON_BRIDGE, ON_CROWN, ON_STEPS, OPEN, PHONES, TAKE, arrival, at, boardHere, button, carrying, facing, few, inSight, intoOak, kept, looking, lost, oak, offer, lying, offered,
  open, overSun, rows, said, settled, spot, stand, theirPrograms, things, turn, yard, type CarryVisit, type Part} from './carry-visitor.ts';
import {aboardLooks, lookAboard, shipChecks} from './carry-ship-browser.ts';
import {arrive, focused, inRoom, lit, press, wait, type VisitPage} from './puzzle-visitor.ts';
import type {TravelCheck} from './travel-browser.ts';

declare global {interface Window {offeredAt?: number; drawnAt?: number}}

export async function carryChecks(tools: TravelCheck & {browser: Browser; base: string}) {
  const {leave, check, shot, measured, attempt, browser, base} = tools, kit = carrying(tools), {start, done, errors, side} = kit;
  const SKY = facing(1, [4.8, 9.2], [5.45, 9.45]);
  const indoors = {...Object.fromEntries(MEMENTOS.filter(m => m.home.place === 'cabin').map(m => [m.id, {at: facing(m.arrive.floor ?? 0, (m.stand ?? m.arrive).position, m.home.position, m.home.height), where: {}, says: `Pick up the ${m.name}`}])),
    ...Object.fromEntries(Object.entries({hall: HALL, sky: SKY}).map(([name, at]) => { const there = spot(at); return [name, {at: facing(at.floor, at.position, there.position), where: {stone: there}, says: `${GO}|${TAKE}|Bag`}]; }))};

  // ——— Found, carried, set down by the oak, left, come back to and used, by each kind of hand ———
  async function byHand() {
    const hands: Record<string, {options: CarryVisit; act: (page: VisitPage, id: string) => Promise<unknown>}> = {
      mouse: {options: {}, act: (page, id) => button(page, id).click()},
      touch: {options: PHONES.portrait, act: (page, id) => button(page, id).tap()},
      // With Tab to where it is, as someone without a mouse gets there.
      keys: {options: {}, act: async (page, id) => { for (let n = 0; n < 40 && await page.evaluate(() => document.activeElement?.id) !== id; n++) await page.keyboard.press('Tab'); await page.keyboard.press('Enter'); }},
    };
    const walked = await Promise.all(Object.entries(hands).map(([hand, {options, act}]) => side(async () => {
      const page = await start(options), wrong: unknown[] = [], is = (what: string, passed: boolean, detail?: unknown) => { if (!passed) wrong.push([what, detail]); };
      await offered(page, TAKE); await settled(); is('no bag before the first find', !await button(page, 'bag-button').isVisible());
      await act(page, 'offer-take'); await offered(page, 'Bag'); is('taken', (await said(page)).toast === 'The lake stone is in your bag.', await said(page)); is('focus after taking', hand !== 'keys' || !await lost(page), await focused(page));
      await wait(3300); await page.reload(); await inRoom(page); await offered(page, 'Bag'); await settled(); is('in the bag after a reload', /"stone":"bag"/.test(await kept(page) ?? ''));
      await stand(page, BY_OAK); await wait(300); await act(page, 'bag-button'); is('one row', JSON.stringify(await rows(page)) === JSON.stringify(['Lake stone / Goes to the water\'s edge. / Set it down here']), await rows(page));
      is('focus in the bag', (await focused(page)).name === 'Your bag', await focused(page)); await settled(); await act(page, 'bag-stone-does');
      await offered(page, `${GO}|${TAKE}|Bag`); is('the bag closes', !await open(page, 'bag-dialog')); is('focus after setting down', !await lost(page), await focused(page)); is('said', (await said(page)).aloud === 'You set the lake stone down.', await said(page));
      await shot(page, `carry-${hand}`);
      // Off a few steps backwards, and back again.
      await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
      await page.keyboard.down('s'); await offered(page, 'Bag'); await wait(200); await page.keyboard.up('s'); await page.keyboard.down('w'); await offered(page, `${GO}|${TAKE}|Bag`); await page.keyboard.up('w'); await settled();
      await wait(3300); await page.reload(); await inRoom(page); await offered(page, `${GO}|${TAKE}|Bag`); await settled();
      await act(page, 'offer-go'); await page.waitForFunction(([x, y]) => Math.hypot(window.__space.state.position[0] - x, window.__space.state.position[1] - y) < .01 && !window.__space.travel?.state, [...BY_STONE.position], {timeout: 30000}); await wait(300);
      is('there', (await said(page)).aloud === 'At the water\'s edge.', await said(page)); is('focus on arriving', !await lost(page) || hand !== 'keys', await focused(page));
      is('left where it was', /"stone":\{"place":"yard"/.test(await kept(page) ?? '') && await offer(page) === 'Bag', [await kept(page), await offer(page)]);
      await act(page, 'bag-button'); is('empty', await page.locator('#bag-empty').innerText() === 'Your bag is empty.' && !(await rows(page)).length); await page.keyboard.press('Escape');
      await done(page, hand); return [hand, wrong] as const;
    })));
    for (const [i, [hand, wrong]] of walked.entries()) check(46 + i, `By ${hand} the stone is found, carried over a reload, set down by the oak, left, come back to and used`, !wrong.length, wrong);
  }

  // ——— A bad connection ———
  async function badConnection() {
    const PARTS = ['bag-page.js', 'map-button.js'], broken = async (mended: boolean) => {
      const tries: number[] = []; let off = true;
      const page = await start({where: {stone: 'bag'}, before: async page => { for (const part of PARTS) await page.route(`**/${part}`, route => { if (part === 'bag-page.js') tries.push(Date.now()); return off ? route.abort() : route.continue(); }); }});
      await wait(mended ? 1000 : 40000); off = !mended; const came = mended && await page.waitForFunction(() => ['bag-button', 'map-button'].every(id => document.getElementById(id)?.checkVisibility()), null, {timeout: 15000}).then(() => true, () => false);
      await leave(page); return {came, tries: tries.map(t => t - tries[0])};
    };
    const [mended, never] = await Promise.all([broken(true), broken(false)]);   // they only wait, and take nobody's turn
    check(59, 'The Bag and Map buttons still come when their files fail at first, and one that never loads is asked for a few times only', mended.came && never.tries.length > 2 && never.tries.length <= 5, [mended, never]);
  }

  // ——— Without the flag, and before the first view ———
  async function switchedOff() {
    const [page, plain, older] = await Promise.all([start(), start({query: '&mementos=0'}), start({query: '&mementos=1'})]); await offered(page, TAKE); await offered(older, TAKE); await done(older, 'an older link'); await wait(1500);
    const ours = (paths: string[]) => paths.filter(p => /bag|press-guard|\/mementos\//.test(p)), times = await page.evaluate(() => [window.shownAt ?? Infinity, performance.getEntriesByType('resource').filter(e => /bag|press-guard|\/mementos\//.test(e.name)).map(e => e.startTime)] as const);
    const unseen = await plain.evaluate(() => ['offer', 'bag-button', 'bag-dialog', 'visit-said'].every(id => { const box = document.getElementById(id)?.getBoundingClientRect(); return !!box && (id === 'visit-said' ? box.width <= 1 : !box.width && !box.height); }));
    check(49, 'Nothing is asked for before the first view. With ?mementos=0 nothing is asked for or shown at all, and an older link with ?mementos=1 still has them', times[1].length > 0 && times[1].every(t => t >= times[0]) && !ours(plain.asked).length && unseen, [times, ours(plain.asked), unseen]);
    const files = Object.fromEntries(await Promise.all([...new Set(ours(page.asked))].map(async path => [path, gzipSync(await (await page.request.get(base + path)).body()).length] as const)));
    measured.bag = files; console.log(JSON.stringify(files)); await done(plain, 'switched off');

    // ——— Presses that were not meant ———
    await button(page, 'offer-take').click({clickCount: 2, delay: 20}); await offered(page, 'Bag'); const twice = await open(page, 'bag-dialog'); await settled();
    await stand(page, BY_OAK); await wait(200); await button(page, 'bag-button').click(); await settled(); await button(page, 'bag-stone-does').click();
    await page.waitForSelector('#offer-take:not([hidden])'); await button(page, 'offer-take').click({noWaitAfter: true}); await wait(100); const tooSoon = await kept(page);
    // Space on the view, and a while later a click with nothing before it, as a screen reader sends. Then Space itself, held while the words change, and not.
    await settled(); await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); }); await page.keyboard.press(' '); await settled();
    await button(page, 'offer-take').evaluate(node => { if (node instanceof HTMLElement) node.click(); }); await offered(page, 'Bag'); const aided = await kept(page); await settled();
    await button(page, 'bag-button').focus(); await page.keyboard.down(' '); await page.evaluate(() => { const label = document.querySelector('#bag-button .tool-label'); if (label) label.textContent = 'Other'; }); await settled(); await page.keyboard.up(' '); await wait(100); const heldOpen = await open(page, 'bag-dialog');
    await page.keyboard.press(' '); await wait(100); const spaced = await open(page, 'bag-dialog');
    check(50, 'A second press in the same spot does nothing, nor does one on a button that has only just come up. A screen reader\'s press counts, whatever key came before', !twice && /"stone":\{/.test(tooSoon ?? '') && /"stone":"bag"/.test(aided ?? '') && !heldOpen && spaced, [twice, tooSoon, aided, heldOpen, spaced]); await done(page, 'presses');
  }

  // ——— Making a place ready: Cancel, and a way that turns out to be closed ———
  const near = {bell: spot(OPEN)};
  async function cancelling() {
    let release = () => {}; const held = new Promise<void>(go => { release = go; });
    const slow = await start({place: OPEN, where: near, before: page => page.route('**/space/oak-rooms.js', async route => { await held; await route.continue().catch(() => {}); })});
    await slow.waitForSelector('#offer-go:not([hidden])'); await settled(); await button(slow, 'offer-go').click(); await slow.waitForFunction(() => document.querySelector('#offer-go')?.textContent === 'Cancel'); await shot(slow, 'carry-cancel'); await settled();
    await button(slow, 'offer-go').click(); await slow.waitForFunction(() => document.querySelector('#offer-go')?.textContent === 'Go to the Great Fork'); release(); await wait(1500); const stayed = await at(slow);
    check(51, 'While a place is made ready the button reads Cancel, and that keeps the visitor where they are', Math.hypot(stayed.position[0] - OPEN.position[0], stayed.position[1] - OPEN.position[1]) < .01 && stayed.place === 'yard', stayed); await done(slow, 'cancel');
  }
  async function closedWay() {
    const closed = await start({place: OPEN, where: near, before: page => page.route('**/space/oak-rooms.js', route => route.abort())});
    await closed.waitForSelector('#offer-go:not([hidden])'); await settled(); await button(closed, 'offer-go').click(); await closed.waitForFunction(() => /way there/.test(document.querySelector('#toast.show')?.textContent ?? '')); const told = await said(closed), now = await at(closed);
    check(52, 'A way that turns out to be closed is said to be, and the visitor and the bell stay', told.toast === 'The way there is closed just now.' && now.place === 'yard' && /"bell":\{"place":"yard"/.test(await kept(closed) ?? ''), [told, now]); await leave(closed);
  }

  // ——— Where it can't be set down, and back in its place ———
  async function puttingBack() {
    const carrying = await start({where: {stone: 'bag', bell: 'bag'}}); await offered(carrying, 'Bag'); await settled(); await button(carrying, 'bag-button').click(); const home = await rows(carrying); await settled();
    await shot(carrying, 'carry-put-back'); await button(carrying, 'bag-stone-does').click(); await offered(carrying, `${TAKE}|Bag`); const back = [await kept(carrying), (await said(carrying)).aloud];
    await stand(carrying, ON_STEPS);
    await wait(200); await button(carrying, 'bag-button').click(); const steps = await rows(carrying), reason = await carrying.evaluate(() => { const b = document.querySelector('#bag-bell-does'); return [b?.getAttribute('aria-disabled'), document.getElementById(b?.getAttribute('aria-describedby') ?? '')?.textContent]; });
    check(53, 'By its own place the row says Put it back, and on steps the button is off and says why', home[0]?.endsWith('/ Put it back') && home[1]?.endsWith('/ Set it down here') && !/"stone"/.test(JSON.stringify(JSON.parse(back[0] ?? '{}').where)) && back[1] === 'You put the lake stone back.' && reason.join() === 'true,Find level ground first.', [home, back, steps, reason]);
    await done(carrying, 'putting back');
  }

  // ——— Two tabs ———
  async function secondTab() {
    const first = await start({where: {stone: 'bag'}}); await offered(first, 'Bag'); await stand(first, BY_OAK); await settled(); await button(first, 'bag-button').click();
    const second = await arrive(browser, base, {place: null, ready: false, light: null, tier: 'full', context: first.context()}); await inRoom(second); await stand(second, BY_OAK); await offered(second, 'Bag'); await settled(); await button(second, 'bag-button').click(); await settled(); await button(second, 'bag-stone-does').click();
    await first.waitForFunction(() => document.querySelector<HTMLElement>('#bag-empty')?.checkVisibility()); check(54, 'What another tab sets down leaves the open bag of this one', !(await rows(first)).length && await open(first, 'bag-dialog') && !await lost(first), await rows(first)); await done(first, 'two tabs');
  }

  // ——— The map's two lists ———
  async function lists() {
    const mapped = await start({place: OPEN, where: {stone: {place: 'treehouse', surface: '28', position: [-14.5, -4.5], yaw: 0}, brush: 'bag', bell: spot(OPEN)}, areas: ['yard', 'oak:28']}); await mapped.waitForSelector('#bag-button:not([hidden])'); await mapped.waitForSelector('#map-button:not([hidden])'); await settled();
    await button(mapped, 'map-button').click(); await mapped.waitForSelector('#map-picture svg');
    const lists = await mapped.locator('#map-things section:not([hidden])').evaluateAll(all => all.map(s => [...s.querySelectorAll('h3, li')].map(n => n.textContent)));
    await shot(mapped, 'carry-map'); await button(mapped, 'map-left-stone').click(); const ring = await mapped.evaluate(() => [document.querySelector('#map-tabs [aria-selected=true]')?.id, document.querySelector('#map-picture [data-ringed]')?.getAttribute('data-id'), window.__space.state.place]); await shot(mapped, 'carry-map-ringed');
    check(55, 'The map lists what is carried and what was left where, and a line turns to its page and rings it', JSON.stringify(lists) === JSON.stringify([['In your bag', 'Paintbrush. Goes to the painting\'s view.'], ['Where you left things', 'Lake stone, up at the Crown. Goes to the water\'s edge.', 'Handbell, in the yard. Goes to the Great Fork.']]) && ring.join() === 'map-tab-oak-crown,stone,yard', [lists, ring]);
    const notes = async () => { await mapped.keyboard.press('Escape'); await mapped.waitForSelector('#map-dialog:not([open])', {state: 'attached'}); await settled(); await button(mapped, 'notes-button').click(); await mapped.waitForSelector('#notes-dialog[open]'); const line = await mapped.innerText('#visit-storage'); await mapped.keyboard.press('Escape'); await settled(); await button(mapped, 'map-button').click(); await mapped.waitForSelector('#map-picture svg'); return line; }, held = await notes();
    await button(mapped, 'map-restart').click(); const question = await mapped.innerText('#map-question'); await shot(mapped, 'carry-map-question'); await button(mapped, 'map-clear').click(); await wait(300);
    const cleared = [await kept(mapped), await mapped.innerText('#map-said'), await mapped.locator('#map-things section:not([hidden])').count()], after = await notes(); await button(mapped, 'map-restart').click(); const again = [await mapped.innerText('#map-question')]; await button(mapped, 'map-clear').click(); await wait(300); again.push(await mapped.innerText('#map-said')); await mapped.keyboard.press('Escape'); await settled();
    check(56, 'Start the map again asks first, puts everything back, and the bag goes', question === 'Clear your map and put everything back where you found it?' && !/bag|28/.test(String(cleared[0])) && /everything is back/.test(String(cleared[1])) && cleared[2] === 0 && await offer(mapped) === '', [question, cleared, await offer(mapped)]);
    check(105, 'Field notes speak of the bag once something has been found. After starting again neither they nor the map speak of things, as before the first find', / Puzzles, your map, your bag and chess are kept separately\.$/.test(held) && / Puzzles, your map and chess are kept separately\.$/.test(after) && again.join() === 'Clear your map?,Your map is clear.', [held, after, again]); await done(mapped, 'the lists');
  }

  // ——— Laid out ———
  async function laidOut() {
    const bad: unknown[] = [];
    await Promise.all(Object.entries({laptop: {width: 1440, height: 810}, narrow: {width: 1280, height: 800}, tablet: {width: 1024, height: 768}, ...PHONES, small: {width: 320, height: 568, touch: true}}).map(([name, size]) => side(async () => {
      const page = await start({...size, tier: 'light', place: OPEN, where: Object.fromEntries(MEMENTOS.map(m => [m.id, m.id === 'stone' ? spot(OPEN) : 'bag'])), areas: [...AREAS.keys()]}); await offered(page, `${GO}|${TAKE}|Bag`); await settled(); await shot(page, `carry-offer-${name}`);
      const boxes = await page.evaluate(() => { const box = (n: Element) => n.getBoundingClientRect(), all = [...document.querySelectorAll('.scene-footer button')].filter(b => b.checkVisibility({visibilityProperty: true})).map(b => ({id: b.id, box: box(b)})), wrong: string[] = [];
        for (const [i, {id, box: a}] of all.entries()) { if (a.left < 0 || a.right > innerWidth || a.bottom > innerHeight || a.height < 43.5) wrong.push(`${id} ${Math.round(a.left)} ${Math.round(a.right)} ${Math.round(a.bottom)}`); for (const {id: other, box: b} of all.slice(i + 1)) if (a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .5 && b.top < a.bottom - .5) wrong.push(`${id} over ${other}`); }
        const tops = new Set([...document.querySelectorAll('.tools button')].filter(b => b.checkVisibility()).map(b => Math.round(box(b).top))); if (tops.size > 1) wrong.push('the tools take two rows');
        for (const label of document.querySelectorAll('.tools .tool-label')) if (label.checkVisibility() && box(label).height > 24) wrong.push(`${label.textContent} is on more than one line`);
        const toast = document.querySelector('#toast'); if (toast) for (const {id, box: a} of all) { const b = box(toast); if (/^offer/.test(id) && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) wrong.push(`a message over ${id}`); } return wrong; });
      await press(page, button(page, 'bag-button')); await settled(); await shot(page, `carry-bag-${name}`);
      const list = await page.evaluate(() => { const body = document.querySelector('.bag-body'), last = document.querySelector('#bag-list li:last-child button'); if (!body || !last) return ['no list']; const wrong = [...body.querySelectorAll('h3, p, button')].filter(n => n.checkVisibility() && (n.scrollWidth > n.clientWidth + 1 || n.getBoundingClientRect().right > body.getBoundingClientRect().right)).map(n => n.id); last.scrollIntoView({block: 'end'}); if (last.getBoundingClientRect().bottom > Math.min(innerHeight, body.getBoundingClientRect().bottom) + 1) wrong.push('the end is out of reach'); return wrong; });
      if (boxes.length || list.length) bad.push([name, boxes, list]); await done(page, `laid out ${name}`);
    })));
    check(57, 'On every screen the buttons and tools keep clear of each other, and a full bag can be read to its end', !bad.length, bad);
  }

  // ——— In the cottage: the three that belong there, and one set down in the hall and the Sky Room, by day, by lamplight and with every lamp out ———
  async function inCottage() {
    const dim: unknown[] = [];
    await Promise.all(Object.entries(indoors).map(([name, {at, where, says}]) => side(async () => {
      const page = await start({place: at, where}); await page.waitForFunction(() => { const inside = window.spaceFeature('inside'); return inside && !inside.pending.length; }, null, {timeout: 60000}); await offered(page, says); await lying(page);
      const seen: Awaited<ReturnType<typeof things>>[] = [];
      for (const [light, on] of [['day', 0], ['night', 1], ['night', 0]] as const) {
        await page.evaluate(on => { window.__space.fixture = {lamps: Array.from({length: 18}, () => on), hearth: {fire: on, embers: 0}}; }, on); await lit(page, light); await wait(900); await shot(page, `carry-cabin-${name}-${light}-${on ? 'lamps' : 'dark'}`);
        seen.push(await things(page));
      }
      const [day, lamps, dark] = seen;
      if (Math.min(day.count, lamps.count, dark.count) < 300 || dark.lum < 12 || dark.lum >= lamps.lum || dark.lum >= day.lum || seen.some(s => s.draws > 2 || s.sparks < 1000)) dim.push([name, seen]);
      measured[`cabin ${name}`] = seen; console.log(name, JSON.stringify(seen)); await done(page, `cabin ${name}`);
    })));
    check(60, 'In the cottage each, and the sparks round it, can be made out by day, by lamplight and with every lamp out, is darkest with them out, and takes two draws at most', !dim.length, dim);
  }

  // ——— By the bottle, where the page has the most buttons ———
  async function byBottle() {
    const bottled: unknown[] = [];
    // On what floor there is to the side of the pedestal, still in view.
    const beside = [.35, .5, .65, .8, 1].flatMap(far => [.4, -.4, .8, -.8].map(turn => { const yaw = BOTTLE.yaw + turn, [x, y] = BOTTLE.position; return {place: 'cabin' as const, floor: 1, position: [x + far * Math.sin(yaw), y + far * Math.cos(yaw)] as const, yaw}; }))
      .find(there => canRest(there) && inReach(BOTTLE, [{id: 'boat', spot: there}]));
    if (!beside) throw new Error('Nothing can lie by the bottle');
    await Promise.all(Object.entries({laptop: {width: 1280, height: 800}, ...PHONES}).map(([name, size]) => side(async () => {
      const page = await start({...size, tier: 'light', place: BOTTLE, where: {boat: beside, stone: 'bag'}}); await offered(page, 'Go to the Water Porch|Pick up the toy boat|Bag'); await page.waitForSelector('#ship-button:not([hidden])', {timeout: 60000}); await page.waitForSelector('#scope-button:not([hidden])'); await settled(); await shot(page, `carry-bottle-${name}`);
      const over = await page.evaluate(() => { const all = [...document.querySelectorAll('.scene-footer button, .topbar button')].filter(b => b.checkVisibility({visibilityProperty: true})).map(b => ({id: b.id, box: b.getBoundingClientRect()})); return all.flatMap(({id, box: a}, i) => [...a.left < 0 || a.right > innerWidth || a.top < 0 || a.bottom > innerHeight ? [id] : [], ...all.slice(i + 1).filter(({box: b}) => a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .5 && b.top < a.bottom - .5).map(b => `${id} over ${b.id}`)]); });
      if (over.length) bottled.push([name, over]);
      if (name === 'laptop') { await button(page, 'ship-button').click(); await page.waitForFunction(() => window.__space.shipStage === 'aboard', null, {timeout: 60000}).catch(() => bottled.push('not aboard')); await shot(page, 'carry-aboard'); const left = await offer(page); if (left !== 'Bag') bottled.push(left); }
      await done(page, `bottle ${name}`);
    })));
    check(61, 'With a thing lying before the bottle the ship, the telescope and the thing are all offered, clear of each other, and the ship is still boarded', !bottled.length, bottled);
  }

  // ——— In the Old Oak: the five that belong there, by day and at night ———
  async function inOak() {
    const fork = MEMENTOS.filter(m => m.home.place === 'treehouse'), faint: unknown[] = [];
    const fiveHomes = () => side(async () => {
      const page = await start({place: oak('02', [4.12, -2.7], [4.5, -2], .8)}), seen: Record<string, Awaited<ReturnType<typeof things>>[]> = {};
      for (const light of ['day', 'night']) {
        await lit(page, light);
        for (const {id, name, home, stand: from, arrive} of fork) {
          await stand(page, oak(home.surface ?? '', (from ?? arrive).position, home.position, home.height)); await offered(page, `Pick up the ${name}`); await wait(400);
          (seen[id] ??= []).push(await things(page)); await shot(page, `carry-oak-${id}-${light}`);
        }
      }
      for (const [id, list] of Object.entries(seen)) { measured[`oak ${id}`] = list; console.log(id, JSON.stringify(list)); if (list.some(({lum, count, draws, sparks}) => count < 300 || lum < 12 || draws !== 2 || sparks < 1000)) faint.push([id, list]); }
      if (!await page.evaluate(() => window.spaceFeature('oakInside').lit)) faint.push('the oak has gone flat');
      if (page.errors.length) faint.push(page.errors); await leave(page);
    });

    // ——— Back there from the yard, and then set down and picked up in the hall, on the open deck and on the bridge's slope ———
    const wrongThere: unknown[] = [];
    const thereAndDown = () => side(async () => {
      const page = await start({place: OPEN, where: {bell: spot(OPEN), stone: 'bag'}}), home = MEMENTOS.find(m => m.id === 'bell')?.arrive; await offered(page, 'Go to the Great Fork|Pick up the handbell|Bag'); await settled();
      await button(page, 'offer-go').click(); await page.waitForFunction(() => window.__space.state.place === 'treehouse' && !window.__space.travel?.state, null, {timeout: 60000}); await offered(page, 'Bag');
      const came = await at(page), left = JSON.parse(await kept(page) ?? '{}');
      if (came.surface !== '02' || !home || Math.hypot(came.position[0] - home.position[0], came.position[1] - home.position[1]) > .01 || left.where?.bell?.place !== 'yard') wrongThere.push(['the way there', came, left]);
      for (const from of [IN_FORK, ON_CROWN, ON_BRIDGE]) {
        await stand(page, from); await wait(900); const before = await theirPrograms(page);
        await button(page, 'bag-button').click(); await settled(); await button(page, 'bag-stone-does').click(); await offered(page, `${GO}|${TAKE}|Bag`); await settled();
        const lies = JSON.parse(await kept(page) ?? '{}').where?.stone, {body, light} = await inSight(page), added = (await theirPrograms(page)).filter(key => !before.includes(key)), told = await page.evaluate(() => window.__space.mementos?.describe()); await shot(page, `carry-oak-down-${from.surface}`);
        await button(page, 'offer-take').click(); await offered(page, 'Bag'); await settled();
        if (lies?.place !== 'treehouse' || lies.surface !== from.surface || body < 1 || light < 1 || !before.length || added.length || !told?.includes('A lake stone lies here') || !/"stone":"bag"/.test(await kept(page) ?? '')) wrongThere.push([from.surface, lies, body, light, added, told]);
      }
      // Before the lake glass, and seen from further off: how many places above the bars at the foot of it the sparks change, and the yard is drawn there too.
      await stand(page, BY_GLASS); await wait(300); await button(page, 'bag-button').click(); await settled(); await button(page, 'bag-stone-does').click(); await page.waitForSelector('#offer-take:not([hidden])');
      await stand(page, {...BY_GLASS, position: [4.4, .2], pitch: -.2}); await wait(900);
      const [x, y, z] = OAK_PANES.lake.centre, glass = await page.evaluate(async sill => {
        const s = window.__space, renderer = window.spaceFeature('renderer'), gl = renderer.getContext(), {width, height} = gl.canvas, {scene, overlay} = window.spaceFeature('oakInside'), live = s.live.filter(id => id !== 'oak-canopy').length, glows: Part[] = [];
        for (const from of [scene, overlay]) from.traverse(o => { if (o.name === 'memento-glow') glows.push(o); });
        const draw = (mask: number) => { for (const glow of glows) glow.layers.mask = mask; window.spaceFeature('oakWindows').render(renderer, s.camera, s.state, s.live.length); const pixels = new Uint8Array(width * height * 4); gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels); return pixels; };
        const above = Math.ceil((s.camera.position.clone().set(sill[0], sill[2], -sill[1]).project(s.camera).y + 1) / 2 * height); let count = 0;
        // Few are so high up at once, so the most of several moments. It is 20 to 30 places, and none if the view is drawn over them.
        for (let n = 0; n < 10; n++) {
          const without = draw(0), whole = draw(1); let now = 0;
          for (let i = above * width * 4; i < whole.length; i += 4) if ([0, 1, 2].some(k => Math.abs(whole[i + k] - without[i + k]) > 12)) now++;
          count = Math.max(count, now); await new Promise(done => setTimeout(done, 300));
        }
        return {live, count};
      }, [x, y, z - OAK_PANES.lake.half[1] + .1]);
      measured['before live glass'] = glass; console.log('before live glass', JSON.stringify(glass)); await shot(page, 'carry-oak-glass'); if (!glass.live || glass.count < 5) wrongThere.push(['the sparks before live glass', glass]);
      if (page.errors.length) wrongThere.push(page.errors); await leave(page);
    });
    await Promise.all([fiveHomes(), thereAndDown()]);
    check(68, 'In the Old Oak each, and the sparks round it, can be made out by day and at night, and takes two draws', !faint.length, faint);
    check(69, 'From the yard the bell leads to the Great Fork and stays behind. In the hall, on the Crown and on the slope of the High Bridge the stone is set down in sight and picked up again, and nothing is compiled. Before live glass its sparks show over the lake', !wrongThere.length, wrongThere);
  }

  // ——— In every light, on every tier ———
  async function everyLight() {
    await Promise.all(['full', 'light', 'plain'].map(tier => side(async () => {
      const page = await start({tier, place: OPEN, where: {stone: spot(OPEN), acorn: 'bag'}});
      for (const light of ['day', 'dusk', 'night', 'rain']) { await lit(page, light); await offered(page, `${GO}|${TAKE}|Bag`); await wait(1200); await shot(page, `carry-${tier}-${light}`); }
      await done(page, `every light, ${tier}`);
    })));
  }

  // ——— The sparks, as the picture with them differs from the one without ———
  async function inSun() {
    // In the oak the light round a thing is the colour of the patches of sun it lies among, and has to be a deeper gold than they are to be
    // told from them. In the yard it reads without that, and is to stay as it was.
    const lostInSun: unknown[] = [], acorn = MEMENTOS.find(m => m.id === 'acorn')?.home.position ?? [0, 0], lies = (place: string, surface: string | undefined, position: number[]) => ({stone: {place, surface, position, yaw: .4}});
    const SUNNY = {stair: {at: {...oak('28', [-10, .6], acorn), pitch: -.4}, where: {}, least: 40}, crown: {at: oak('28', [-8.2, -2.6], [-8.2, -1]), where: lies('treehouse', '28', [-8.2, -1]), least: 200}, bridge: {at: oak('24', [-6.4, 9], [-5, 9.1]), where: lies('treehouse', '24', [-5, 9.1]), least: 1200},
      hall: {at: oak('02', [4.4, 2.6], [4.5, 5.2]), where: lies('treehouse', '02', [4.5, 5.2]), least: 800}, path: {at: yard([1.2, .3], Math.PI / 2, -.31), where: lies('yard', undefined, [6.2, .3]), least: 0, most: 130}};
    await Promise.all(Object.entries(SUNNY).map(([name, {at, where, least, ...rest}]) => side(async () => {
      const page = await start({place: at, where, still: true, tier: 'full'}); await lit(page, 'day'); await wait(5000); const seen = [];
      // The leaves' shadows and the motes, at three moments.
      for (const moment of [400, 1234, 2017]) { await page.evaluate(moment => { window.__space.frozenMotion = moment; }, moment); await wait(300); seen.push(await overSun(page)); }
      measured[`sun ${name}`] = seen; console.log(`sun ${name}`, JSON.stringify(seen)); await shot(page, `carry-sun-${name}`);
      const most = 'most' in rest ? rest.most : Infinity;
      if (seen.some(({changed, deeper}) => changed < 150 || deeper < least || deeper > most) || page.errors.length) lostInSun.push([name, seen, page.errors]); await leave(page);
    })));
    check(70, 'By day the light and the motes, without the thing itself, are a deeper gold than the patches of sun on the Crown, from its stair and close by, on the bridge and in the hall, and five metres off on the path are light alone', !lostInSun.length, lostInSun);
  }

  // ——— Whether they move ———
  async function drifting() {
    // A dot or two may differ when they are still, since the daylight behind them moves on.
    const sparks: unknown[] = [], IN_YARD = arrival('stone');
    await Promise.all([true, false].flatMap(moves => Object.entries({yard: {place: IN_YARD, says: TAKE}, cabin: {place: indoors.candlestick.at, says: indoors.candlestick.says}}).map(([name, {place, says}]) => side(async () => {
      const page = await start({place, tier: 'plain', still: !moves, width: 1000, height: 660}); await offered(page, says); await lying(page); await wait(1500);
      const seen = await page.evaluate(async () => {
        const s = window.__space, renderer = window.spaceFeature('renderer'), gl = renderer.getContext(), {width, height} = gl.canvas, indoors = s.state.place === 'cabin';
        const glows: Part[] = []; for (const from of indoors ? [window.spaceFeature('inside').scene, window.spaceFeature('inside').overlay] : [s.scene]) from.traverse(o => { if (o.name === 'memento-glow') glows.push(o); });
        const draw = (visible: boolean) => { for (const glow of glows) glow.layers.mask = visible ? 1 : 0; if (indoors) s.drawIndoors(); else renderer.render(s.scene, s.camera); const pixels = new Uint8Array(width * height * 4); gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels); return pixels; };
        const lit = () => { const without = draw(false), whole = draw(true); return Uint8Array.from({length: width * height}, (_, i) => [0, 1, 2].some(k => Math.abs(whole[i * 4 + k] - without[i * 4 + k]) > 12) ? 1 : 0); };
        const first = lit(); await new Promise(done => setTimeout(done, 1000)); const later = lit();
        return {first: first.reduce((sum, on) => sum + on, 0), later: later.reduce((sum, on) => sum + on, 0), changed: first.reduce((sum, on, i) => sum + (on === later[i] ? 0 : 1), 0)};
      });
      const key = `sparks ${name} ${moves ? 'moving' : 'still'}`; measured[key] = seen; console.log(key, JSON.stringify(seen)); await shot(page, key.replaceAll(' ', '-'));
      if (Math.min(seen.first, seen.later) < 300 || (moves ? seen.changed < 200 : seen.changed > 20) || page.errors.length) sparks.push([key, seen, page.errors]);
      await leave(page);
    }))));
    check(63, 'The sparks drift from one second to the next, and with reduced motion hang where they are, still there', !sparks.length, sparks);
  }

  // ——— Offered before it is there ———
  async function notBefore() {
    // Someone who comes back into a cottage that has yet to be built, and to something they left in the yard by its door: the rope,
    // since it is the last of all to be drawn. What the page is told to offer counts as well as the button, which may come up later.
    const early: unknown[] = [], [x, y] = doorPosition(LAKESIDE_SPACE, LAKESIDE_DRESSING), [east, north] = doorOutward(LAKESIDE_SPACE), DOOR = {...yard([x + east * 2, y + north * 2], Math.atan2(east, north) - .8)};
    const seen = Object.fromEntries(await Promise.all(Object.entries({cottage: {place: indoors.candlestick.at, where: {}, says: indoors.candlestick.says}, yard: {place: DOOR, where: {rope: spot(DOOR)}, says: 'Go to the Celestial|Pick up the knotted rope|Bag'}}).map(([name, {place, where, says}]) => side(async () => {
      const page = await start({place, where, before: page => page.addInitScript(() => {
        const watch = () => {
          const at = performance.now(), take = document.querySelector('#offer-take'); if (take?.checkVisibility() || window.__space?.mementos?.offer) window.offeredAt ??= at; if (window.__space?.mementos?.describe()) window.drawnAt ??= at;
          if (!window.offeredAt || !window.drawnAt) requestAnimationFrame(watch);
        };
        requestAnimationFrame(watch);
      })}); await offered(page, says); await lying(page); await wait(100);
      const times = await page.evaluate(() => ({offered: Math.round((window.offeredAt ?? 0) - (window.shownAt ?? 0)), drawn: Math.round((window.drawnAt ?? Infinity) - (window.shownAt ?? 0))})); if (times.offered < times.drawn) early.push([name, times]); await done(page, `not before, ${name}`); return [name, times] as const;
    }))));
    measured['offered and drawn'] = seen; console.log('offered and drawn', JSON.stringify(seen));
    check(103, 'In a cottage still to be built, and in the yard by its door, a thing is offered only once it is there to be seen', !early.length, early);
  }

  // ——— What setting down costs. Alone, since it is timed ———
  async function costs() {
    // All that belong in the cottage, in the Old Oak and aboard are carried, so that none lying there has the materials in use.
    const carried = Object.fromEntries(MEMENTOS.filter(m => m.home.place !== 'yard' || m.id === 'stone').map(m => [m.id, 'bag']));
    const costly = await start({place: {...HALL, pitch: -.8}, where: carried}); await offered(costly, 'Bag');
    await costly.waitForFunction(() => { const inside = window.spaceFeature('inside'); return !inside.pending.length && inside.scene.getObjectByName('warming') === undefined; }, null, {timeout: 60000}); await wait(1500);
    const costs = () => costly.evaluate(async () => {
      const s = window.__space, visit = window.requireValue(s.mementos, 'mementos'), frames = async (n: number) => { for (let i = 0; i < n; i++) await new Promise(done => requestAnimationFrame(done)); };
      const programs = () => window.spaceFeature('renderer').info.programs?.filter(p => /memento-|-least-/.test(String(p.cacheKey))).length ?? 0, puts: {id: string; ok: boolean; ms: number; added: number}[] = [];
      if (!programs()) throw new Error('None of their programs are made');
      // The first of all, the first of brass, and each again after the last of its kind was taken.
      for (const id of ['stone', 'bell', 'stone', 'bell'] as const) {
        const before = programs(), t = performance.now(), ok = visit.setDown(id, s.state), ms = +(performance.now() - t).toFixed(1);
        await frames(5); const added = programs() - before; puts.push({id, ok: ok && visit.offer?.id === id && visit.take(id), ms, added}); await frames(30);
      }
      return puts;
    });
    const cost = await costs();
    // The tree is loaded by someone on its outside steps. Then up to the glass, since the light is drawn over what is seen through it.
    await intoOak(costly, BY_GLASS);
    await costly.waitForFunction(() => window.__space.oakInside?.finishes && window.__space.live.length && window.__space.oakInside.scene.getObjectByName('warming') === undefined, null, {timeout: 60000}); await wait(1500);
    cost.push(...await costs());
    // And aboard, by way of the bottle.
    await stand(costly, BOTTLE); await boardHere(costly);
    await stand(costly, {place: 'ship', surface: 'weather', position: [23.3, .3], yaw: 1.3, pitch: -.8}); await wait(1500);
    cost.push(...await costs());
    // The limit is 8 ms, and it takes 2 to 5 here. Three times the limit leaves room for a machine busy with something else.
    measured['setting down'] = cost; console.log(JSON.stringify(cost));
    check(62, 'Setting a thing down compiles nothing, not even after the last of its kind was picked up, and takes a moment, in the cottage, in the Old Oak and aboard', cost.length === 12 && cost.every(put => put.ok && !put.added && put.ms < 24) && !costly.errors.length, [cost, costly.errors]); await leave(costly);
  }

  // ——— Looking down at it ———
  // From a level gaze, by the thing and the light round it as they are drawn, and by the page as it then is.
  async function lookingDown() {
    const level = (at: Pose) => ({...at, pitch: 0});
    const looks: Record<string, Pose> = {cabin: level(HALL), side: level(BOTTLE), yard: level(OPEN), back: level(BY_STONE), askew: {...level(BY_STONE), yaw: BY_STONE.yaw + .44}, fork: level(IN_FORK), crown: level(ON_CROWN)};
    const wrongLooks: unknown[] = [], aside: unknown[] = [], inOak: unknown[] = [], aboardMoving: unknown[] = [], aboardStill: unknown[] = [], ended: unknown[] = [], short: string[] = [];
    // Straight ahead all of the thing and its light must be clear. To one side the light may be cut short, since that is no reason to turn. By
    // the pedestal the thing lies close to their feet, and on a phone on its side three buttons may fill the row it comes up behind. Then they
    // cannot look far enough down to lift all of it clear, and half of it is as good as it gets.
    const least = (name: string, screen: string) => name === 'askew' ? [1, .5] : name !== 'side' ? [1, 1] : screen === 'landscape' ? [.5, 0] : [1, .5], percent = (n: number) => `${Math.floor(n * 100)}%`;
    const look = async (page: VisitPage, name: string, screen: string, still: boolean, again = 2): Promise<void> => {
      const place = looks[name]; await stand(page, place); await wait(600);
      const {shifted, before, after, pitches} = await looking(page, {long: screen === 'laptop' && !still}), seen = await inSight(page), says = await offer(page), errors = page.errors.splice(0);
      if (!still) await shot(page, `look-${name}-${screen}`);
      await press(page, button(page, 'offer-take')); await offered(page, 'Bag'); await settled(); if (shifted && again) return look(page, name, screen, still, again - 1);
      const key = `look ${name} ${screen}${still ? ' still' : ''}`, turned = turn(before.yaw, after.yaw); measured[key] = {...seen, pitch: +after.pitch.toFixed(3), turned: +turned.toFixed(3), pictures: pitches.length - 1}; console.log(key, JSON.stringify(measured[key]));
      const [body, light] = least(name, screen), right = seen.body >= body && seen.light >= light && Math.hypot(after.position[0] - before.position[0], after.position[1] - before.position[1]) < 1e-9 && says === (place.position === BY_STONE.position ? `${TAKE}|Bag` : `${GO}|${TAKE}|Bag`)
        && (still ? pitches.length === 2 : pitches.length > 4 && pitches.every((p, i) => !i || p <= pitches[i - 1])) && (name === 'side' ? turned > .1 : turned < 1e-6);
      if (!right || errors.length) (['fork', 'crown'].includes(name) ? inOak : ['yard', 'cabin'].includes(name) ? wrongLooks : aside).push([key, measured[key], says, errors]);
      else if (seen.body < 1 || seen.light < 1) short.push(`${key.slice(5)}, ${percent(seen.body)} of the thing and ${percent(seen.light)} of its light`);
    };
    // One visitor for each screen, and one with reduced motion, goes from place to place and then aboard.
    const round = async (screen: string, size: CarryVisit, still: boolean) => {
      const page = await start({...size, still, tier: 'light', place: looks.cabin, where: {stone: 'bag'}}); await offered(page, 'Bag');
      await page.waitForFunction(() => !window.spaceFeature('inside').pending.length, null, {timeout: 60000}); await wait(1000);
      for (const name of ['cabin', 'side', 'yard', 'back', 'askew']) await look(page, name, screen, still);
      if (screen === 'laptop' || !still) { await intoOak(page, looks.fork); for (const name of ['fork', 'crown']) await look(page, name, screen, still); }
      await stand(page, BOTTLE); await boardHere(page); (still ? aboardStill : aboardMoving).push(...await lookAboard(kit, page, screen, still)); await leave(page);
    };
    const ending = async (act: string) => {
      const page = await start({tier: 'light', place: level(OPEN), where: {stone: 'bag'}}); await offered(page, 'Bag'); await wait(1000);
      const {after, pitches} = await looking(page, {act: async () => {
        if (act === 'key') { await page.keyboard.down('ArrowLeft'); await wait(80); await page.keyboard.up('ArrowLeft'); }
        else { await page.mouse.move(800, 300); await page.mouse.down(); await page.mouse.move(840, 300, {steps: 3}); await page.mouse.up(); }
      }}), whole = -.7; await page.reload(); await inRoom(page); await wait(500); const again = await at(page);
      if (!(after.pitch < -.05 && after.pitch > whole) || Math.abs(again.pitch - after.pitch) > .01 || turn(again.yaw, after.yaw) > .01 || page.errors.length) ended.push([act, after, again, pitches, page.errors]);
      await leave(page);
    };
    // How many pictures the movement is drawn in is part of what is asked. Three pages at once leave each enough time to draw them, where eight
    // did not always, and nothing else runs meanwhile.
    await few(3, [...Object.entries({laptop: {}, ...PHONES}).flatMap(([screen, size]) => [false, true].map(still => () => round(screen, size, still))), () => ending('key'), () => ending('drag')]);
    check(64, 'Set down from a level gaze, the thing and the light round it come into sight, clear of the page, at three sizes in the yard and the cottage. With reduced motion they are there at once', !wrongLooks.length, wrongLooks);
    check(65, `The view turns to the side only for a thing that can't be shown or offered without, never for its light, and what is put back is looked down at too. Let through without all of it clear: ${short.sort().join('; ') || 'none'}`, !aside.length, {aside, short});
    check(66, 'A key or a press ends the movement where it has got to, and a reload finds the visitor looking there', !ended.length, ended);
    check(67, 'In the Great Fork and up on the Crown what is set down from a level gaze comes into sight, clear of the page, and nobody is turned for it', !inOak.length, inOak);
    aboardLooks(kit, aboardMoving, aboardStill);
  }

  // What isn't timed goes side by side, a few pages at once and the longest first.
  await Promise.all([attempt(() => shipChecks(kit), 'aboard'), ...[inOak, laidOut, byHand, badConnection, inCottage, byBottle, everyLight, inSun, drifting, notBefore].map(run => attempt(run)), ...[switchedOff, cancelling, closedWay, puttingBack, secondTab, lists].map(run => side(() => attempt(run)))]);
  check(58, 'The offer comes up in every light on every tier, and there are no errors on any visit', !errors.length, errors);
  await attempt(costs); await attempt(lookingDown);
}
