// The page about the captain's chess box, for check-chess-browser.ts --page: held keys and hurried presses, panels, the bag and the map, and each way to do without it.
import {MEMENTOS_KEY} from '../public/space/mementos/visit.ts';
import {EXPLORED_KEY} from '../public/space/map/explorer.ts';
import {eyes, shot, type VisitPage} from './puzzle-visitor.ts';
import {BY_BOX, OPEN, SIZES, atBox, buttons, each, focus, fold, headed, heading, heard, inside, move, openBox, panel, pose, press, pressBox, reaches, save, settled, stage, tapPiece, trouble, turn, wait, words, type Kit} from './chess-visitor.ts';

const CHESS = /chess-visit|chess-page|space\/chess\//, GAME = {moves: 'e2e4 e7e5 g1f3 b8c6'};
/** Holds Escape as a keyboard would, repeating, with another key tapped meanwhile. Whether they are still aboard. */
async function holdEscape(page: VisitPage, also = 'KeyQ') {
  const send = (type: 'rawKeyDown' | 'keyUp', repeat = false) => keyboard.send('Input.dispatchKeyEvent', {type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, autoRepeat: repeat}), keyboard = await page.context().newCDPSession(page);
  await send('rawKeyDown'); await wait(80); await page.keyboard.press(also); for (let i = 0; i < 25; i++) { await send('rawKeyDown', true); await wait(35); } await send('keyUp'); await wait(300); await keyboard.detach();
  return page.evaluate(() => !!window.__space.shipPreview && !window.__space.openingShip && window.__space.state.place === 'ship');
}

export function pages(kit: Kit) {
  const {check, come, gone, browser} = kit;

  async function held() {
    const stages: Record<string, unknown> = {};
    const at = async (name: string, ready: (page: VisitPage) => Promise<unknown>, wants: string | null, game: typeof GAME | undefined = GAME, slow?: RegExp) => {
      const page = await come({...SIZES.laptop, game}), late = slow && await trouble(page, slow, 1500); await ready(page); const aboard = await holdEscape(page); late?.over(); await wait(500); if (wants === null) await reaches(page, null, 8000).catch(() => {});
      const now = await stage(page); stages[name] = aboard && now === wants && !!await focus(page) || {aboard, now, focus: await focus(page)}; await gone(page, `Escape held: ${name}`);
    };
    const enter = (page: VisitPage) => pressBox(page, 'keys');
    await each([
      () => at('nothing has come yet', async page => { await enter(page); await wait(150); }, null, GAME, CHESS), () => at('only the styles are missing', async page => { await enter(page); await wait(900); }, null, GAME, /chess\.css/),
      () => at('on the way in', async page => { await enter(page); await reaches(page, 'arriving'); }, 'inside'), () => at('a game waits', page => openBox(page, {how: 'keys'}), null)], go => go());
    await each([
      () => at('setting up', page => openBox(page, {how: 'keys'}), null, undefined), () => at('it is their move', async page => { await openBox(page, {how: 'keys'}); await press(page, 'Carry on'); await settled(); }, null),
      () => at('the computer thinks', async page => { await openBox(page, {how: 'keys'}); await press(page, 'Carry on'); await settled(); await move(page, 'f1c4', 'keys'); }, null), () => at('on the way out', async page => { await openBox(page, {how: 'keys'}); await press(page, 'Fold the box'); await reaches(page, 'leaving'); }, null)], go => go());
    check(59, 'Escape held at any stage, with a slow connection and another key tapped, never takes a visitor off the ship, and leaves the keyboard somewhere', Object.values(stages).every(v => v === true), stages);
  }

  async function hurried() {
    const found: Record<string, unknown> = {}; for (const [name, act] of [
      ['Enter twice', async (page: VisitPage) => { await page.focus(OPEN); await page.keyboard.press('Enter'); await wait(90); await page.keyboard.press('Enter'); }], ['a double click', async (page: VisitPage) => { const box = await page.locator(OPEN).boundingBox(); if (box) await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2, {delay: 30}); }]] as const) {
      for (const slow of [false, true]) { const page = await come({...SIZES.laptop}), late = slow ? await trouble(page, CHESS, 700) : null; await act(page); const opens = await inside(page, 15_000).then(() => true, () => false); late?.over(); await wait(500); found[`${name}${slow ? ', slowly' : ''}`] = opens && await heading(page) === 'Set up a game' && (await page.evaluate(() => document.querySelectorAll('#chess-board').length)) === 1 || {opens, at: await stage(page)}; await gone(page, name); }
    }
    check(60, 'Two quick presses open the box once and press nothing inside it', Object.values(found).every(v => v === true), found);
    const page = await come({...SIZES.portrait}), late = await trouble(page, CHESS, 2500), before = await pose(page); await pressBox(page); await wait(700); const told = await page.locator('#ship-button').textContent(); await page.tap('#ship-button'); await wait(300); const back = await stage(page), aboard = await page.locator(OPEN).isVisible(); late.over(); await wait(3000); const stays = await stage(page) === null && await pose(page) === before; await openBox(page);
    check(61, 'While it is being fetched it can be cancelled. Nothing opens later by itself, and it can be opened again', /Cancel/.test(told ?? '') && back === null && aboard && stays && await heading(page) === 'Set up a game', {told, back, aboard, stays}); await gone(page, 'cancelled');
    const twice = await come({...SIZES.laptop, game: GAME}); await openBox(twice); await press(twice, 'Carry on'); await settled(); const box = await panel(twice, 'Fold the box').boundingBox(); if (box) await twice.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2, {delay: 30}); await reaches(twice, null); await wait(600); const {pose: _pose, ...left} = {pose: 0, at: await stage(twice), aboard: await twice.locator(OPEN).isVisible(), mode: await twice.evaluate(() => window.__space.shipPreview?.controls.state.mode)};
    check(62, 'Folding it by two quick presses does nothing more aboard', left.at === null && left.aboard && left.mode === 'walking', left); await gone(twice, 'folded twice');
  }

  /** Stands in the great cabin with something in the bag and rooms explored, so that the bag and the map are there. */
  const laden = (page: VisitPage) => page.addInitScript(([bag, map]) => { if (sessionStorage.getItem('check:laden')) return; sessionStorage.setItem('check:laden', '1'); localStorage.setItem(bag, JSON.stringify({version: 1, found: ['acorn'], where: {acorn: 'bag'}})); localStorage.setItem(map, JSON.stringify({version: 1, reset: 0, areas: ['cottage.great', 'yard.path']})); }, [MEMENTOS_KEY, EXPLORED_KEY] as const);
  const shown = (page: VisitPage) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('button')].filter(b => b.checkVisibility({visibilityProperty: true, opacityProperty: true}) && !b.closest('#chess-panel, dialog') && b.getBoundingClientRect().width).map(b => b.id || (b.textContent ?? '').trim()));
  async function company() {
    const page = await come({...SIZES.laptop, tier: 'light', game: GAME, before: laden}); await page.locator('#bag-button').waitFor(); await page.locator('#map-button').waitFor(); const about = await shown(page); await openBox(page); await press(page, 'Carry on'); await settled(); const within = await shown(page), gone1 = about.filter(id => !within.includes(id)), away = ['bag-button', 'map-button', 'keep-button', 'ship-button'];
    check(63, 'Inside, the buttons that belong to the cabin are out of the way, and those of the page stay', away.every(id => about.includes(id) && !within.includes(id)) && ['about-button', 'notes-button', 'sound-button', 'pause-button', 'fullscreen-button'].every(id => within.includes(id)) && !within.some(id => /Sit at|Open the chess/.test(id)), {within, gone: gone1});
    for (const key of ['m', 'b', 'w', 'ArrowUp']) await page.keyboard.press(key); await wait(300); const dialogs = await page.locator('dialog[open]').count(), before = await pose(page); await fold(page); await wait(500); const after = await shown(page);
    check(64, 'They are all back once the box is folded, and nobody has been moved', dialogs === 0 && about.filter(id => id !== 'offer-go').every(id => after.includes(id)) && await pose(page) === before, {about, after}); await gone(page, 'bag and map');

    // A journey by one of the objects.
    const goes = await come({...SIZES.laptop, tier: 'light', before: laden}); await goes.locator('#bag-button').waitFor(); await settled(); await goes.click('#bag-button'); await settled(); await goes.click('#bag-acorn-does'); await goes.locator('#offer-go').waitFor({state: 'visible', timeout: 20_000}); await settled();
    const slow = await trouble(goes, /oak-|great-fork|treehouse/, 4000); await goes.click('#offer-go'); await wait(120); const readying = await goes.evaluate(() => window.__space.travel?.state ?? null); await openBox(goes); const ended = await goes.evaluate(() => window.__space.travel?.state ?? null); slow.over(); await wait(4500);
    const still = await stage(goes) === 'inside' && await goes.evaluate(() => window.__space.state.place) === 'ship'; const refused = await goes.evaluate(() => { window.__space.tellMementos((visit: {go(id: 'acorn'): void}) => { visit.go('acorn'); }); return window.__space.travel?.state ?? null; }); await wait(700); const place = await goes.evaluate(() => window.__space.state.place);
    check(65, 'Opening the box ends a journey that is being made ready, and none can begin while it is open', readying === 'preparing' && ended === null && still && refused === null && place === 'ship' && await stage(goes) === 'inside', {readying, ended, still, refused, place}); await gone(goes, 'journeys');
  }

  async function panels() {
    const eye = await eyes(browser), page = await come({...SIZES.laptop, tier: 'light', still: true, game: GAME}); await openBox(page); await press(page, 'Carry on'); await settled(); const clip = {x: 200, y: 200, width: 600, height: 300}, seen: Buffer[] = [];
    for (const light of ['day', 'dusk', 'night', 'rain']) { await page.click('#about-button'); await page.click(`[data-light="${light}"]`); await page.waitForFunction(light => document.querySelector(`[data-light="${light}"]`)?.getAttribute('aria-pressed') === 'true', light); if (await page.locator('#about-dialog[open]').count()) await page.keyboard.press('Escape'); await page.mouse.move(640, 5); await wait(900); seen.push(await shot(page, clip)); }
    const apart = await Promise.all([[0, 1], [0, 2], [0, 3], [1, 2]].map(async ([a, b]) => (await eye.compare(seen[a], seen[b])).mean)), open = await stage(page) === 'inside' && await heading(page) === 'Your move';
    check(66, 'The private light studies change the light over the board, and leave the game as it is', apart.every(mean => mean > 4) && open && (await save(page)).moves === GAME.moves, apart);
    const live = page.locator('#return-live'); if (await live.isVisible()) await live.click(); await settled(); await page.click('#notes-button'); await wait(300); await page.keyboard.press('Escape'); await wait(300); const kept = await stage(page), at = await focus(page);
    check(67, 'Escape closes a panel of the page and not the box', kept === 'inside' && !await page.locator('dialog[open]').count() && at !== '', {kept, at}); await eye.close(); await gone(page, 'panels');
    // Paused by the page's own button, nothing moves.
    const moves = await come({...SIZES.laptop, tier: 'light', light: 'rain', game: GAME}), look = await eyes(browser); await openBox(moves); await press(moves, 'Carry on'); await moves.mouse.move(640, 5); await wait(700); const water = {x: 20, y: 120, width: 820, height: 640}, pair = async () => { const one = await shot(moves, water); await wait(900); return (await look.compare(one, await shot(moves, water), {coarse: 1})).far; };
    const alive = await pair(); await moves.click('#pause-button'); await moves.mouse.move(640, 5); await wait(700); const quiet = await pair(); await turn(moves, 'f1c4'); const plays = (await save(moves)).count;
    check(68, 'The page\'s pause stills the sea, and one can go on playing', alive > .01 && quiet < .0005 && plays === 6, {alive, quiet, plays}); await look.close(); await gone(moves, 'paused');
  }

  async function without() {
    const asked: Record<string, unknown> = {};
    for (const [name, options] of [['chess=0', {without: true}], ['chess=0 and ship=1', {without: true, query: '&ship=1'}]] as const) {
      const requests: string[] = [], page = await come({...SIZES.laptop, ...options, ready: false, before: page => { page.on('request', r => { if (/chess/i.test(new URL(r.url()).pathname)) requests.push(new URL(r.url()).pathname); }); return Promise.resolve(); }}); await page.locator('#ship-actions button').first().waitFor({state: 'visible', timeout: 60_000}); await wait(1500);
      const offered = await page.locator('#ship-actions button:visible').allTextContents(); await page.click('#notes-button'); const says = await page.innerText('#visit-storage'); await page.keyboard.press('Escape'); await page.locator('#ship-actions button', {hasText: 'Sit at the windows'}).click(); await wait(900);
      asked[name] = !requests.length && !offered.some(text => /chess/i.test(text)) && offered.includes('Sit at the windows') && !/chess/i.test(says + await words(page)) && await page.evaluate(() => window.__space.shipPreview?.controls.state.mode) !== 'walking' || {requests, offered, says}; await gone(page, name);
    }
    check(69, 'With ?chess=0 there is no chess set aboard, nothing is fetched for it, and the window seat works as before', Object.values(asked).every(v => v === true), asked);
    const others: Record<string, unknown> = {}; for (const query of ['&ship=0', '&interior=0', '&space=0', '&bare=1', '&puzzle=0&mementos=0&map=0', '&chess=1&puzzle=1']) {
      const page = await come({...SIZES.laptop, query, ready: false}); await wait(5000); const {errors} = page, usable = await page.locator(OPEN).isVisible(); others[query] = !errors.length && usable === /puzzle/.test(query) || {errors, usable}; if (usable) { await openBox(page); if (await heading(page) !== 'Set up a game') others[query] = 'did not open'; } await gone(page, query);
    }
    check(70, 'It keeps to the page\'s other switches: gone with the ship, the cabin, the furniture or the 3D view, and there without the puzzles, the objects and the map, or by an older ?chess=1 link', Object.values(others).every(v => v === true), others);
  }

  async function announced() {
    const page = await come({...SIZES.laptop}), log = async () => (await heard(page)).filter(({what}) => what === 'said by scene-announcement').map(({text}) => text); await page.waitForFunction(() => /Great cabin/.test(document.querySelector('#scene-announcement')?.textContent ?? ''), null, {timeout: 20_000}); await log(); await openBox(page); await press(page, 'Begin'); await headed(page, 'Your move'); await settled(); await turn(page, 'e2e4'); await tapPiece(page, 'd2'); await wait(5000); const within = await log(), described = await words(page); await fold(page); await wait(2500); const out = await log(), cabin = await words(page);
    check(71, 'Going in is announced once, and coming out once, and the description is of what is seen', within.length === 1 && /chess box/.test(within[0]) && out.length === 1 && /Great cabin/.test(out[0]) && /^Inside the captain's chess box\./.test(described) && /the ship's boy's: /.test(described) && /Great cabin/.test(cabin), {within, out, described, cabin}); await gone(page, 'announcements');
    const other = await come({...SIZES.laptop, place: {...BY_BOX, position: [2.1, 1.6], yaw: 0}, ready: false}); await wait(3000); const far = await other.locator(OPEN).isVisible(); await gone(other, 'out of reach'); check(72, 'The box is offered only to somebody within reach of it', !far && await atBoxAgain(kit), far);
  }
  return [held, hurried, company, panels, without, announced];
}
/** Beside it, the offer is there. */
async function atBoxAgain({come, gone}: Kit) { const page = await come({...SIZES.landscape}); await atBox(page); const all = await buttons(page); await gone(page, 'within reach'); return all.length === 0; }
