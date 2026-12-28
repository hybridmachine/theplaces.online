// Finding, carrying, setting down and using the objects in the yard, the cottage and the Old Oak, for check-mementos-browser.ts --carry. What is
// done aboard the Celestial is in carry-ship-browser.ts. Each visitor
// presses, taps or types, and is asked only what they see, what is said to them and what is saved. They are stood here and there by the
// state, and walk the last steps.
import {gzipSync} from 'node:zlib';
import type {Browser, Page} from 'playwright';
import sharp from 'sharp';
import type {Pose} from '../shared/walker.ts';
import {AREAS} from '../shared/explored.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import {canRest, inReach, restingPlace} from '../shared/resting.ts';
import {oakPoint} from '../shared/treehouse.ts';
import {OAK_PANES} from '../shared/window-views.ts';
import {EXPLORED_KEY} from '../public/space/map/explorer.ts';
import {MEMENTOS_KEY} from '../public/space/mementos/visit.ts';
import {arrive, focused, inRoom, lit, press, wait, type VisitOptions, type VisitPage} from './puzzle-visitor.ts';
import {shipChecks, shipLooks} from './carry-ship-browser.ts';
import type {TravelCheck} from './travel-browser.ts';

const yard = (position: number[], yaw: number, pitch = -.8) => ({version: 1, place: 'yard', position, yaw, pitch});
const arrival = (id: string, pitch = -.6) => { const m = MEMENTOS.find(m => m.id === id); if (!m) throw new Error(id); const [x, y] = m.arrive.position; return yard([x, y], Math.atan2(m.home.position[0] - x, m.home.position[1] - y), pitch); };
// Within a room of the Old Oak, looking at a point there.
const oak = (surface: string, [x, y]: readonly number[], [a, d]: readonly number[], rise = 0) => ({version: 3, place: 'treehouse' as const, surface, position: [x, y], yaw: Math.atan2(a - x, d - y), pitch: -Math.atan2(1.6 - rise, Math.hypot(a - x, d - y))});
const IN_FORK = oak('02', [-3, -4.6], [-4, -3.4]), ON_CROWN = oak('28', [-8.2, -1.2], [-8.1, 0]), ON_BRIDGE = oak('24', [-6.5, 9], [-5.3, 9.1]), BY_GLASS = {...oak('02', [4.4, 4.3], [4.5, 5.4]), pitch: -.4};
const ON_STEPS = {place: 'yard' as const, surface: 'stair', position: [...oakPoint(6)], yaw: 0, pitch: -.4};
const BY_STONE = arrival('stone'), BY_OAK = yard([4.5, 2.6], 0), OPEN = yard([2.2, -1.2], 2.6, -.85);
const spot = (at: Pose, others: string[] = []) => { const found = restingPlace(at, MEMENTOS.filter(m => !others.includes(m.id)).map(m => m.home)); if (typeof found === 'string') throw new Error(`Nothing can lie there: ${found}`); return found; };
const GO = 'Go to the water\'s edge', TAKE = 'Pick up the lake stone';
export const PHONES = {portrait: {width: 390, height: 844, touch: true, density: 2}, landscape: {width: 844, height: 390, touch: true, density: 2}};

// Left out of a picture by its layer: whether it is visible is set anew in every one, with its room.
interface Part {layers: {mask: number}}
export interface CarryVisit extends VisitOptions {where?: Record<string, unknown>; areas?: string[]}
export const button = (page: Page, id: string) => page.locator(`#${id}`);
export const offer = (page: Page) => page.evaluate(() => ['offer-go', 'offer-take', 'bag-button'].map(id => document.getElementById(id)).filter(b => b?.checkVisibility({visibilityProperty: true})).map(b => b?.textContent.trim()).join('|'));
export const offered = (page: Page, text: string) => page.waitForFunction(text => ['offer-go', 'offer-take', 'bag-button'].map(id => document.getElementById(id)).filter(b => b?.checkVisibility({visibilityProperty: true})).map(b => b?.textContent.trim()).join('|') === text, text, {timeout: 30000});
export const settled = () => wait(500);   // until a button that has just come up may be pressed
export const said = (page: Page) => page.evaluate(() => ({toast: document.querySelector('#toast.show')?.textContent ?? '', aloud: document.querySelector('#visit-said')?.textContent ?? ''}));
export const kept = (page: Page) => page.evaluate(key => localStorage.getItem(key), MEMENTOS_KEY);
export const stand = async (page: Page, {place, floor, surface, position, yaw, pitch}: Pose & {floor?: number}) => { await page.evaluate(state => {
  const s = window.__space, ship = state.place === 'ship' ? s.shipPreview : null; if (!ship) { s.state = state; return; }
  const {surface = '', position, yaw, pitch} = state; ship.pose = {surface, position, yaw, pitch}; s.state = {...state, home: s.state.home};   // she keeps the pose herself
}, {place, ...floor !== undefined && {floor}, surface, position, yaw, pitch}); };
const open = (page: Page, id: string) => page.evaluate(id => document.querySelector<HTMLDialogElement>(`#${id}`)?.open === true, id);
const rows = (page: Page) => page.locator('#bag-list li').evaluateAll(all => all.map(row => [...row.querySelectorAll('h3, p:not([hidden]), button')].map(n => n.textContent).join(' / ')));
export const at = (page: Page) => page.evaluate(() => ({...window.__space.state}));
/** The things that lie in the rooms in view, themselves, as the picture with them differs from the one without: how light, how large, and the
 * most draws any takes. `sparks` is how large the light and the motes are by themselves, with the things there in both pictures. */
export const things = (page: Page) => page.evaluate(async () => {
  const s = window.__space, ship = s.shipPreview, renderer = window.spaceFeature('renderer'), gl = renderer.getContext(), {width, height} = gl.canvas, things: Part[][] = [];
  // Each thing's sparks are drawn with the lamps' halos, in the order the things were laid.
  const tree = s.state.place === 'treehouse', inside = ship ? {scene: ship.decks.scene, overlay: null} : window.spaceFeature(tree ? 'oakInside' : 'inside'), windows = tree ? window.spaceFeature('oakWindows') : null, live = s.live.length, glows = new Set<Part>(); for (const from of [inside.scene, inside.overlay]) from?.traverse(o => { if (o.name === 'memento-group') things.push([...o.children]); if (o.name === 'memento-glow') glows.add(o); });
  [...glows].forEach((glow, i) => things[i].push(glow));
  // The ship is drawn again as she last was.
  const again = ship && await new Promise<() => unknown>(done => { const draw = ship.draw.bind(ship); ship.draw = frame => { ship.draw = draw; done(() => draw({...frame, paused: true})); return draw(frame); }; });
  const {info} = renderer, reset = info.autoReset; info.autoReset = false;
  const draw = (hidden: Part[]) => { for (const part of hidden) part.layers.mask = 0; info.reset(); if (again) again(); else if (windows) windows.render(renderer, s.camera, s.state, live); else s.drawIndoors(); const pixels = new Uint8Array(width * height * 4); gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels); for (const part of hidden) part.layers.mask = 1; return {pixels, calls: info.render.calls}; };
  const without = draw(things.map(parts => parts[0])), whole = draw([]), dull = draw(things.map(parts => parts[parts.length - 1])), draws = Math.max(...things.map(parts => whole.calls - draw(parts).calls)); info.autoReset = reset; let sum = 0, count = 0, sparks = 0;
  for (let i = 0; i < whole.pixels.length; i += 4) { const [a, b, c] = [whole, without, dull].map(({pixels: p}) => .2126 * p[i] + .7152 * p[i + 1] + .0722 * p[i + 2]); if (Math.abs(a - b) > 6) { sum += a; count++; } if (Math.abs(a - c) > 12) sparks++; }
  return {lum: Math.round(sum / Math.max(count, 1)), count, draws, sparks};
});
/** What the sparks alone do to the sunlit ground they are over, in the picture as it is shown, with the object there in both: how many dots
 * of it they make plainly lighter or darker, and how many a deeper gold, with less blue. Light alone is one more patch of sun. */
const overSun = async (page: Page) => {
  const picture = async (shown: boolean) => {
    await page.evaluate(shown => { const s = window.__space, tree = s.state.place === 'treehouse' ? window.spaceFeature('oakInside') : null; for (const from of tree ? [tree.scene, tree.overlay] : [s.scene]) from.traverse(o => { if (o.name === 'memento-glow') o.layers.mask = shown ? 1 : 0; }); }, shown);
    await wait(300); return sharp(await page.locator('#space').screenshot()).removeAlpha().raw().toBuffer();
  };
  const without = await picture(false), whole = await picture(true), lightness = (p: Buffer, i: number) => .2126 * p[i] + .7152 * p[i + 1] + .0722 * p[i + 2]; let changed = 0, deeper = 0;
  for (let i = 0; i < whole.length; i += 3) { const ground = lightness(without, i); if (ground <= 130) continue; if (Math.abs(lightness(whole, i) - ground) > 12) changed++; if (without[i + 2] - whole[i + 2] > 6) deeper++; }
  return {changed, deeper};
};
/** How much of the stone, and of the light round it, can be seen, clear of the page. */
export const inSight = (page: Page) => page.evaluate(() => {
  const s = window.__space, {place} = s.state, {camera} = s.shipPreview ?? s, inside = place === 'yard' || place === 'ship' ? null : window.spaceFeature(place === 'cabin' ? 'inside' : 'oakInside'), roots = inside ? [inside.scene, inside.overlay] : [s.shipPreview?.decks.scene ?? s.scene], lies = window.requireValue(s.mementos?.lying('stone'), 'the stone').position, range = document.createRange();
  const words = [...document.querySelectorAll('.eyebrow, .scene-footer h1, .conditions, #live-label')].filter(n => n.checkVisibility({visibilityProperty: true})).flatMap(n => { range.selectNodeContents(n); return [...range.getClientRects()]; });
  const boxes = [...words, ...[...document.querySelectorAll('.scene-footer button, .topbar button, #ship-actions button')].filter(b => b.checkVisibility({visibilityProperty: true})).map(b => b.getBoundingClientRect())];
  // How much of a mesh can be seen, by its corners. Of the sparks only what lies on the ground counts.
  const clear = ({geometry}: import('three').Mesh) => {
    const at = geometry.getAttribute('position'), kind = geometry.hasAttribute('shape') ? geometry.getAttribute('shape') : null, point = camera.position.clone(); let all = 0, seen = 0;
    for (let i = 0; i < at.count; i++) {
      if (kind && kind.getZ(i) !== 1) continue;
      point.fromBufferAttribute(at, i).project(camera); const x = (point.x + 1) / 2 * innerWidth, y = (1 - point.y) / 2 * innerHeight; all++;
      if (point.z < 1 && x > 0 && x < innerWidth && y > 0 && y < innerHeight && !boxes.some(b => x > b.left && x < b.right && y > b.top && y < b.bottom)) seen++;
    }
    return all ? seen / all : 0;
  };
  const nearest = (name: string) => {
    const found: import('three').Mesh[] = []; for (const root of roots) root.traverse(o => { if (o.name === name && window.isReviewMesh(o)) found.push(o); });
    const off = ({geometry}: import('three').Mesh) => { geometry.computeBoundingSphere(); const {x, z} = window.requireValue(geometry.boundingSphere, name).center; return Math.hypot(x - lies[0], -z - lies[1]); };
    return window.requireValue(found.sort((a, b) => off(a) - off(b))[0], name);
  };
  return {body: clear(nearest('memento')), light: clear(nearest('memento-glow'))};
});
/** Sets the stone down and keeps every pitch there is until the view has long come to rest. `shifted` is true if the caption has grown or
 * shrunk meanwhile: with the clock's digits a button may go to the next line. */
export const looking = async (page: Page, act?: () => Promise<unknown>) => {
  await button(page, 'bag-button').click(); await settled(); const before = await at(page);
  await page.evaluate(() => {
    const s = window.__space, seen = window.pitches = [s.state.pitch];
    const watch = () => { const {pitch} = s.state; if (pitch !== seen[seen.length - 1]) seen.push(pitch); requestAnimationFrame(watch); };
    watch();
  });
  const under = act && page.waitForFunction(() => window.__space.state.pitch < -.05).then(act);
  await button(page, 'bag-stone-does').click({noWaitAfter: true}); await under; await page.waitForSelector('#offer-take:not([hidden])'); await wait(100); const top = () => page.locator('.eyebrow').evaluate(node => node.getBoundingClientRect().top), first = await top(); await wait(2400);
  return {shifted: await top() !== first, before, after: await at(page), pitches: await page.evaluate(() => window.pitches ?? [])};
};
export const turn = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
const lost = async (page: Page) => !(await focused(page)).seen;

export async function carryChecks({visit, leave, check, shot, measured, browser, base}: TravelCheck & {browser: Browser; base: string}) {
  const start = async ({where, areas, before, ...options}: CarryVisit = {}) => {
    const page = await visit({tier: 'full', query: '&mementos=1', place: BY_STONE, ...options, before: async (page, context) => {
      const seeds = [...where ? [[MEMENTOS_KEY, JSON.stringify({version: 1, found: Object.keys(where), where})]] : [], ...areas ? [[EXPLORED_KEY, JSON.stringify({version: 1, reset: 0, areas})]] : []];
      await page.addInitScript(seeds => { for (const [key, text] of seeds) if (localStorage.getItem(key) === null) localStorage.setItem(key, text); }, seeds);
      await before?.(page, context);
    }});
    await inRoom(page); return page;
  };
  const errors: unknown[] = [], done = async (page: VisitPage, name: string) => { if (page.errors.length) errors.push([name, page.errors]); await leave(page); };

  // ——— Found, carried, set down by the oak, left, come back to and used, by each kind of hand ———
  const hands: Record<string, {options: CarryVisit; act: (page: VisitPage, id: string) => Promise<unknown>}> = {
    mouse: {options: {}, act: (page, id) => button(page, id).click()},
    touch: {options: PHONES.portrait, act: (page, id) => button(page, id).tap()},
    // With Tab to where it is, as someone without a mouse gets there.
    keys: {options: {}, act: async (page, id) => { for (let n = 0; n < 40 && await page.evaluate(() => document.activeElement?.id) !== id; n++) await page.keyboard.press('Tab'); await page.keyboard.press('Enter'); }},
  };
  const walked = await Promise.all(Object.entries(hands).map(async ([hand, {options, act}]) => {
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
  }));
  for (const [i, [hand, wrong]] of walked.entries()) check(46 + i, `By ${hand} the stone is found, carried over a reload, set down by the oak, left, come back to and used`, !wrong.length, wrong);

  // ——— A bad connection ———
  const PARTS = ['bag-page.js', 'map-button.js'], broken = async (mended: boolean) => {
    const tries: number[] = []; let off = true;
    const page = await start({where: {stone: 'bag'}, before: async page => { for (const part of PARTS) await page.route(`**/${part}`, route => { if (part === 'bag-page.js') tries.push(Date.now()); return off ? route.abort() : route.continue(); }); }});
    await wait(mended ? 1000 : 40000); off = !mended; const came = mended && await page.waitForFunction(() => ['bag-button', 'map-button'].every(id => document.getElementById(id)?.checkVisibility()), null, {timeout: 15000}).then(() => true, () => false);
    await leave(page); return {came, tries: tries.map(t => t - tries[0])};
  };
  const parts = Promise.all([broken(true), broken(false)]);

  // ——— Without the flag, and before the first view ———
  const [flagged, plain] = await Promise.all([start(), start({query: ''})]); await offered(flagged, TAKE); await wait(1500);
  const ours = (paths: string[]) => paths.filter(p => /bag|press-guard|\/mementos\//.test(p)), times = await flagged.evaluate(() => [window.shownAt ?? Infinity, performance.getEntriesByType('resource').filter(e => /bag|press-guard|\/mementos\//.test(e.name)).map(e => e.startTime)] as const);
  const unseen = await plain.evaluate(() => ['offer', 'bag-button', 'bag-dialog', 'visit-said'].every(id => { const box = document.getElementById(id)?.getBoundingClientRect(); return !!box && (id === 'visit-said' ? box.width <= 1 : !box.width && !box.height); }));
  check(49, 'Nothing is asked for before the first view. Without the flag nothing is asked for or shown at all', times[1].length > 0 && times[1].every(t => t >= times[0]) && !ours(plain.asked).length && unseen, [times, ours(plain.asked), unseen]);
  const files = Object.fromEntries(await Promise.all([...new Set(ours(flagged.asked))].map(async path => [path, gzipSync(await (await flagged.request.get(base + path)).body()).length] as const)));
  measured.bag = files; console.log(JSON.stringify(files)); await done(plain, 'without the flag');

  // ——— Presses that were not meant ———
  await button(flagged, 'offer-take').click({clickCount: 2, delay: 20}); await offered(flagged, 'Bag'); const twice = await open(flagged, 'bag-dialog'); await settled();
  await stand(flagged, BY_OAK); await wait(200); await button(flagged, 'bag-button').click(); await settled(); await button(flagged, 'bag-stone-does').click();
  await flagged.waitForSelector('#offer-take:not([hidden])'); await button(flagged, 'offer-take').click({noWaitAfter: true}); await wait(100); const tooSoon = await kept(flagged);
  // Space on the view, and a while later a click with nothing before it, as a screen reader sends. Then Space itself, held while the words change, and not.
  await settled(); await flagged.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); }); await flagged.keyboard.press(' '); await settled();
  await button(flagged, 'offer-take').evaluate(node => { if (node instanceof HTMLElement) node.click(); }); await offered(flagged, 'Bag'); const aided = await kept(flagged); await settled();
  await button(flagged, 'bag-button').focus(); await flagged.keyboard.down(' '); await flagged.evaluate(() => { const label = document.querySelector('#bag-button .tool-label'); if (label) label.textContent = 'Other'; }); await settled(); await flagged.keyboard.up(' '); await wait(100); const heldOpen = await open(flagged, 'bag-dialog');
  await flagged.keyboard.press(' '); await wait(100); const spaced = await open(flagged, 'bag-dialog');
  check(50, 'A second press in the same spot does nothing, nor does one on a button that has only just come up. A screen reader\'s press counts, whatever key came before', !twice && /"stone":\{/.test(tooSoon ?? '') && /"stone":"bag"/.test(aided ?? '') && !heldOpen && spaced, [twice, tooSoon, aided, heldOpen, spaced]); await done(flagged, 'presses');

  // ——— Making a place ready: Cancel, and a way that turns out to be closed ———
  const near = {bell: spot(OPEN)}; let release = () => {}; const held = new Promise<void>(go => { release = go; });
  const slow = await start({place: OPEN, where: near, before: page => page.route('**/space/oak-rooms.js', async route => { await held; await route.continue().catch(() => {}); })});
  await slow.waitForSelector('#offer-go:not([hidden])'); await settled(); await button(slow, 'offer-go').click(); await slow.waitForFunction(() => document.querySelector('#offer-go')?.textContent === 'Cancel'); await shot(slow, 'carry-cancel'); await settled();
  await button(slow, 'offer-go').click(); await slow.waitForFunction(() => document.querySelector('#offer-go')?.textContent === 'Go to the Great Fork'); release(); await wait(1500); const stayed = await at(slow);
  check(51, 'While a place is made ready the button reads Cancel, and that keeps the visitor where they are', Math.hypot(stayed.position[0] - OPEN.position[0], stayed.position[1] - OPEN.position[1]) < .01 && stayed.place === 'yard', stayed); await done(slow, 'cancel');
  const closed = await start({place: OPEN, where: near, before: page => page.route('**/space/oak-rooms.js', route => route.abort())});
  await closed.waitForSelector('#offer-go:not([hidden])'); await settled(); await button(closed, 'offer-go').click(); await closed.waitForFunction(() => /way there/.test(document.querySelector('#toast.show')?.textContent ?? '')); const told = await said(closed), now = await at(closed);
  check(52, 'A way that turns out to be closed is said to be, and the visitor and the bell stay', told.toast === 'The way there is closed just now.' && now.place === 'yard' && /"bell":\{"place":"yard"/.test(await kept(closed) ?? ''), [told, now]); await leave(closed);

  // ——— Where it can't be set down, and back in its place ———
  const carrying = await start({where: {stone: 'bag', bell: 'bag'}}); await offered(carrying, 'Bag'); await settled(); await button(carrying, 'bag-button').click(); const home = await rows(carrying); await settled();
  await shot(carrying, 'carry-put-back'); await button(carrying, 'bag-stone-does').click(); await offered(carrying, `${TAKE}|Bag`); const back = [await kept(carrying), (await said(carrying)).aloud];
  await stand(carrying, ON_STEPS);
  await wait(200); await button(carrying, 'bag-button').click(); const steps = await rows(carrying), reason = await carrying.evaluate(() => { const b = document.querySelector('#bag-bell-does'); return [b?.getAttribute('aria-disabled'), document.getElementById(b?.getAttribute('aria-describedby') ?? '')?.textContent]; });
  check(53, 'By its own place the row says Put it back, and on steps the button is off and says why', home[0]?.endsWith('/ Put it back') && home[1]?.endsWith('/ Set it down here') && !/"stone"/.test(JSON.stringify(JSON.parse(back[0] ?? '{}').where)) && back[1] === 'You put the lake stone back.' && reason.join() === 'true,Find level ground first.', [home, back, steps, reason]);
  await done(carrying, 'putting back');

  // ——— Two tabs ———
  const first = await start({where: {stone: 'bag'}}); await offered(first, 'Bag'); await stand(first, BY_OAK); await settled(); await button(first, 'bag-button').click();
  const second = await arrive(browser, base, {place: null, ready: false, light: null, tier: 'full', query: '&mementos=1', context: first.context()}); await inRoom(second); await stand(second, BY_OAK); await offered(second, 'Bag'); await settled(); await button(second, 'bag-button').click(); await settled(); await button(second, 'bag-stone-does').click();
  await first.waitForFunction(() => document.querySelector<HTMLElement>('#bag-empty')?.checkVisibility()); check(54, 'What another tab sets down leaves the open bag of this one', !(await rows(first)).length && await open(first, 'bag-dialog') && !await lost(first), await rows(first)); await done(first, 'two tabs');

  // ——— The map's two lists ———
  const mapped = await start({place: OPEN, where: {stone: {place: 'treehouse', surface: '28', position: [-14.5, -4.5], yaw: 0}, brush: 'bag', bell: spot(OPEN)}, areas: ['yard', 'oak:28']}); await mapped.waitForSelector('#bag-button:not([hidden])'); await mapped.waitForSelector('#map-button:not([hidden])'); await settled();
  await button(mapped, 'map-button').click(); await mapped.waitForSelector('#map-picture svg');
  const lists = await mapped.locator('#map-things section:not([hidden])').evaluateAll(all => all.map(s => [...s.querySelectorAll('h3, li')].map(n => n.textContent)));
  await shot(mapped, 'carry-map'); await button(mapped, 'map-left-stone').click(); const ring = await mapped.evaluate(() => [document.querySelector('#map-tabs [aria-selected=true]')?.id, document.querySelector('#map-picture [data-ringed]')?.getAttribute('data-id'), window.__space.state.place]); await shot(mapped, 'carry-map-ringed');
  check(55, 'The map lists what is carried and what was left where, and a line turns to its page and rings it', JSON.stringify(lists) === JSON.stringify([['In your bag', 'Paintbrush. Goes to the painting\'s view.'], ['Where you left things', 'Lake stone, up at the Crown. Goes to the water\'s edge.', 'Handbell, in the yard. Goes to the Great Fork.']]) && ring.join() === 'map-tab-oak-crown,stone,yard', [lists, ring]);
  await button(mapped, 'map-restart').click(); const question = await mapped.innerText('#map-question'); await shot(mapped, 'carry-map-question'); await button(mapped, 'map-clear').click(); await wait(300);
  const cleared = [await kept(mapped), await mapped.innerText('#map-said'), await mapped.locator('#map-things section:not([hidden])').count()]; await mapped.keyboard.press('Escape'); await settled();
  check(56, 'Start the map again asks first, puts everything back, and the bag goes', question === 'Clear your map and put everything back where you found it?' && !/bag|28/.test(String(cleared[0])) && /everything is back/.test(String(cleared[1])) && cleared[2] === 0 && await offer(mapped) === '', [question, cleared, await offer(mapped)]); await done(mapped, 'the lists');

  // ——— Laid out ———
  const bad: unknown[] = [];
  await Promise.all(Object.entries({laptop: {width: 1440, height: 810}, narrow: {width: 1280, height: 800}, tablet: {width: 1024, height: 768}, ...PHONES, small: {width: 320, height: 568, touch: true}}).map(async ([name, size]) => {
    const page = await start({...size, tier: 'light', place: OPEN, where: Object.fromEntries(MEMENTOS.map(m => [m.id, m.id === 'stone' ? spot(OPEN) : 'bag'])), areas: [...AREAS.keys()]}); await offered(page, `${GO}|${TAKE}|Bag`); await settled(); await shot(page, `carry-offer-${name}`);
    const boxes = await page.evaluate(() => { const box = (n: Element) => n.getBoundingClientRect(), all = [...document.querySelectorAll('.scene-footer button')].filter(b => b.checkVisibility({visibilityProperty: true})).map(b => ({id: b.id, box: box(b)})), wrong: string[] = [];
      for (const [i, {id, box: a}] of all.entries()) { if (a.left < 0 || a.right > innerWidth || a.bottom > innerHeight || a.height < 43.5) wrong.push(`${id} ${Math.round(a.left)} ${Math.round(a.right)} ${Math.round(a.bottom)}`); for (const {id: other, box: b} of all.slice(i + 1)) if (a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .5 && b.top < a.bottom - .5) wrong.push(`${id} over ${other}`); }
      const tops = new Set([...document.querySelectorAll('.tools button')].filter(b => b.checkVisibility()).map(b => Math.round(box(b).top))); if (tops.size > 1) wrong.push('the tools take two rows');
      for (const label of document.querySelectorAll('.tools .tool-label')) if (label.checkVisibility() && box(label).height > 24) wrong.push(`${label.textContent} is on more than one line`);
      const toast = document.querySelector('#toast'); if (toast) for (const {id, box: a} of all) { const b = box(toast); if (/^offer/.test(id) && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) wrong.push(`a message over ${id}`); } return wrong; });
    await press(page, button(page, 'bag-button')); await settled(); await shot(page, `carry-bag-${name}`);
    const list = await page.evaluate(() => { const body = document.querySelector('.bag-body'), last = document.querySelector('#bag-list li:last-child button'); if (!body || !last) return ['no list']; const wrong = [...body.querySelectorAll('h3, p, button')].filter(n => n.checkVisibility() && (n.scrollWidth > n.clientWidth + 1 || n.getBoundingClientRect().right > body.getBoundingClientRect().right)).map(n => n.id); last.scrollIntoView({block: 'end'}); if (last.getBoundingClientRect().bottom > Math.min(innerHeight, body.getBoundingClientRect().bottom) + 1) wrong.push('the end is out of reach'); return wrong; });
    if (boxes.length || list.length) bad.push([name, boxes, list]); await done(page, `laid out ${name}`);
  }));
  check(57, 'On every screen the buttons and tools keep clear of each other, and a full bag can be read to its end', !bad.length, bad);

  const [mended, never] = await parts;
  check(59, 'The Bag and Map buttons still come when their files fail at first, and one that never loads is asked for a few times only', mended.came && never.tries.length > 2 && never.tries.length <= 5, [mended, never]);

  // ——— In the cottage: the three that belong there, and one set down in the hall and the Sky Room, by day, by lamplight and with every lamp out ———
  const facing = (floor: number, [x, y]: readonly number[], [a, d]: readonly number[], rise = 0) => ({version: 2, place: 'cabin' as const, floor, position: [x, y], yaw: Math.atan2(a - x, d - y), pitch: -Math.atan2(1.6 - rise, Math.hypot(a - x, d - y))});
  const HALL = facing(0, [9, 5], [9.4, 4.4]), SKY = facing(1, [4.8, 9.2], [5.45, 9.45]), BOTTLE = {...facing(1, [1.93, 10.32], [1, 10.6]), pitch: -.43};
  const indoors = {...Object.fromEntries(MEMENTOS.filter(m => m.home.place === 'cabin').map(m => [m.id, {at: facing(m.arrive.floor ?? 0, (m.stand ?? m.arrive).position, m.home.position, m.home.height), where: {}, says: `Pick up the ${m.name}`}])),
    ...Object.fromEntries(Object.entries({hall: HALL, sky: SKY}).map(([name, at]) => { const there = spot(at); return [name, {at: facing(at.floor, at.position, there.position), where: {stone: there}, says: `${GO}|${TAKE}|Bag`}]; }))};
  const dim: unknown[] = [];
  await Promise.all(Object.entries(indoors).map(async ([name, {at, where, says}]) => {
    const page = await start({place: at, where}); await page.waitForFunction(() => { const inside = window.spaceFeature('inside'); return inside && !inside.pending.length; }, null, {timeout: 60000}); await offered(page, says);
    const seen: Awaited<ReturnType<typeof things>>[] = [];
    for (const [light, on] of [['day', 0], ['night', 1], ['night', 0]] as const) {
      await page.evaluate(on => { window.__space.fixture = {lamps: Array.from({length: 18}, () => on), hearth: {fire: on, embers: 0}}; }, on); await lit(page, light); await wait(900); await shot(page, `carry-cabin-${name}-${light}-${on ? 'lamps' : 'dark'}`);
      seen.push(await things(page));
    }
    const [day, lamps, dark] = seen;
    if (Math.min(day.count, lamps.count, dark.count) < 300 || dark.lum < 12 || dark.lum >= lamps.lum || dark.lum >= day.lum || seen.some(s => s.draws > 2 || s.sparks < 1000)) dim.push([name, seen]);
    measured[`cabin ${name}`] = seen; console.log(name, JSON.stringify(seen)); await done(page, `cabin ${name}`);
  }));
  check(60, 'In the cottage each, and the sparks round it, can be made out by day, by lamplight and with every lamp out, is darkest with them out, and takes two draws at most', !dim.length, dim);

  const bottled: unknown[] = [];
  // On what floor there is to the side of the pedestal, still in view.
  const beside = [.35, .5, .65, .8, 1].flatMap(far => [.4, -.4, .8, -.8].map(turn => { const yaw = BOTTLE.yaw + turn, [x, y] = BOTTLE.position; return {place: 'cabin' as const, floor: 1, position: [x + far * Math.sin(yaw), y + far * Math.cos(yaw)] as const, yaw}; }))
    .find(there => canRest(there) && inReach(BOTTLE, [{id: 'boat', spot: there}]));
  if (!beside) throw new Error('Nothing can lie by the bottle');
  await Promise.all(Object.entries({laptop: {width: 1280, height: 800}, ...PHONES}).map(async ([name, size]) => {
    const page = await start({...size, tier: 'light', place: BOTTLE, where: {boat: beside, stone: 'bag'}}); await offered(page, 'Go to the Water Porch|Pick up the toy boat|Bag'); await page.waitForSelector('#ship-button:not([hidden])', {timeout: 60000}); await page.waitForSelector('#scope-button:not([hidden])'); await settled(); await shot(page, `carry-bottle-${name}`);
    const over = await page.evaluate(() => { const all = [...document.querySelectorAll('.scene-footer button, .topbar button')].filter(b => b.checkVisibility({visibilityProperty: true})).map(b => ({id: b.id, box: b.getBoundingClientRect()})); return all.flatMap(({id, box: a}, i) => [...a.left < 0 || a.right > innerWidth || a.top < 0 || a.bottom > innerHeight ? [id] : [], ...all.slice(i + 1).filter(({box: b}) => a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .5 && b.top < a.bottom - .5).map(b => `${id} over ${b.id}`)]); });
    if (over.length) bottled.push([name, over]);
    if (name === 'laptop') { await button(page, 'ship-button').click(); await page.waitForFunction(() => window.__space.shipStage === 'aboard', null, {timeout: 60000}).catch(() => bottled.push('not aboard')); await shot(page, 'carry-aboard'); const left = await offer(page); if (left !== 'Bag') bottled.push(left); }
    await done(page, `bottle ${name}`);
  }));
  check(61, 'With a thing lying before the bottle the ship, the telescope and the thing are all offered, clear of each other, and the ship is still boarded', !bottled.length, bottled);

  // ——— In the Old Oak: the five that belong there, by day and at night ———
  const fork = MEMENTOS.filter(m => m.home.place === 'treehouse'), faint: unknown[] = [];
  const fiveHomes = async () => {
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
  };

  // ——— Back there from the yard, and then set down and picked up in the hall, on the open deck and on the bridge's slope ———
  const wrongThere: unknown[] = [];
  const thereAndDown = async () => {
    const page = await start({place: OPEN, where: {bell: spot(OPEN), stone: 'bag'}}), home = MEMENTOS.find(m => m.id === 'bell')?.arrive; await offered(page, 'Go to the Great Fork|Pick up the handbell|Bag'); await settled();
    await button(page, 'offer-go').click(); await page.waitForFunction(() => window.__space.state.place === 'treehouse' && !window.__space.travel?.state, null, {timeout: 60000}); await offered(page, 'Bag');
    const came = await at(page), left = JSON.parse(await kept(page) ?? '{}');
    if (came.surface !== '02' || !home || Math.hypot(came.position[0] - home.position[0], came.position[1] - home.position[1]) > .01 || left.where?.bell?.place !== 'yard') wrongThere.push(['the way there', came, left]);
    for (const from of [IN_FORK, ON_CROWN, ON_BRIDGE]) {
      await stand(page, from); await wait(900); const programs = () => page.evaluate(() => window.spaceFeature('renderer').info.programs?.length ?? 0), before = await programs();
      await button(page, 'bag-button').click(); await settled(); await button(page, 'bag-stone-does').click(); await offered(page, `${GO}|${TAKE}|Bag`); await settled();
      const lies = JSON.parse(await kept(page) ?? '{}').where?.stone, {body, light} = await inSight(page), added = await programs() - before, told = await page.evaluate(() => window.__space.mementos?.describe()); await shot(page, `carry-oak-down-${from.surface}`);
      await button(page, 'offer-take').click(); await offered(page, 'Bag'); await settled();
      if (lies?.place !== 'treehouse' || lies.surface !== from.surface || body < 1 || light < 1 || added || !told?.includes('A lake stone lies here') || !/"stone":"bag"/.test(await kept(page) ?? '')) wrongThere.push([from.surface, lies, body, light, added, told]);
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
  };
  const inTree = Promise.all([fiveHomes(), thereAndDown()]);

  // ——— In every light, on every tier ———
  for (const tier of ['full', 'light', 'plain']) await Promise.all(['day', 'dusk', 'night', 'rain'].map(async light => { const page = await start({tier, place: OPEN, where: {stone: spot(OPEN), acorn: 'bag'}}); await lit(page, light); await offered(page, `${GO}|${TAKE}|Bag`); await wait(1200); await shot(page, `carry-${tier}-${light}`); await done(page, `${tier} ${light}`); }));
  await inTree;
  check(68, 'In the Old Oak each, and the sparks round it, can be made out by day and at night, and takes two draws', !faint.length, faint);
  check(69, 'From the yard the bell leads to the Great Fork and stays behind. In the hall, on the Crown and on the slope of the High Bridge the stone is set down in sight and picked up again, and nothing is compiled. Before live glass its sparks show over the lake', !wrongThere.length, wrongThere);
  check(58, 'The offer comes up in every light on every tier, and there are no errors on any visit', !errors.length, errors);

  const kit = {start, leave, check, shot, measured};
  await shipChecks(kit);

  // ——— What setting down costs. Last and alone, since it is timed ———
  // All that belong in the cottage and the Old Oak are carried, so that none lying there has the materials in use.
  const carried = Object.fromEntries(MEMENTOS.filter(m => ['cabin', 'treehouse'].includes(m.home.place) || m.id === 'stone').map(m => [m.id, 'bag']));
  const costly = await start({place: {...HALL, pitch: -.8}, where: carried}); await offered(costly, 'Bag');
  await costly.waitForFunction(() => { const inside = window.spaceFeature('inside'); return !inside.pending.length && inside.scene.getObjectByName('warming') === undefined; }, null, {timeout: 60000}); await wait(1500);
  const costs = () => costly.evaluate(async () => {
    const s = window.__space, visit = window.requireValue(s.mementos, 'mementos'), frames = async (n: number) => { for (let i = 0; i < n; i++) await new Promise(done => requestAnimationFrame(done)); };
    const programs = () => window.spaceFeature('renderer').info.programs?.length ?? 0, puts: {id: string; ok: boolean; ms: number; added: number}[] = [];
    // The first of all, the first of brass, and each again after the last of its kind was taken.
    for (const id of ['stone', 'bell', 'stone', 'bell'] as const) {
      const before = programs(), t = performance.now(), ok = visit.setDown(id, s.state), ms = +(performance.now() - t).toFixed(1);
      await frames(5); const added = programs() - before; puts.push({id, ok: ok && visit.offer?.id === id && visit.take(id), ms, added}); await frames(30);
    }
    return puts;
  });
  const cost = await costs();
  // The tree is loaded by someone on its outside steps. Then up to the glass, since the light is drawn over what is seen through it.
  await stand(costly, ON_STEPS); await costly.waitForFunction(() => window.__space.oakInside, null, {timeout: 60000}); await stand(costly, BY_GLASS);
  await costly.waitForFunction(() => window.__space.oakInside?.finishes && window.__space.live.length && window.__space.oakInside.scene.getObjectByName('warming') === undefined, null, {timeout: 60000}); await wait(1500);
  cost.push(...await costs());
  // And aboard, by way of the bottle.
  await stand(costly, BOTTLE); await costly.waitForSelector('#ship-button:not([hidden])', {timeout: 60000}); await settled(); await button(costly, 'ship-button').click(); await costly.waitForFunction(() => window.__space.shipStage === 'aboard', null, {timeout: 60000});
  await stand(costly, {place: 'ship', surface: 'weather', position: [23.3, .3], yaw: 1.3, pitch: -.8}); await wait(1500);
  cost.push(...await costs());
  // The limit is 8 ms, and it takes 2 to 5 here. Three times the limit leaves room for a machine busy with something else.
  measured['setting down'] = cost; console.log(JSON.stringify(cost));
  check(62, 'Setting a thing down compiles nothing, not even after the last of its kind was picked up, and takes a moment, in the cottage, in the Old Oak and aboard', cost.length === 12 && cost.every(put => put.ok && !put.added && put.ms < 24) && !costly.errors.length, [cost, costly.errors]); await leave(costly);

  // ——— The sparks, as the picture with them differs from the one without ———
  // In the oak the light round a thing is the colour of the patches of sun it lies among, and has to be a deeper gold than they are to be
  // told from them. In the yard it reads without that, and is to stay as it was.
  const lostInSun: unknown[] = [], acorn = MEMENTOS.find(m => m.id === 'acorn')?.home.position ?? [0, 0], lies = (place: string, surface: string | undefined, position: number[]) => ({stone: {place, surface, position, yaw: .4}});
  const SUNNY = {stair: {at: {...oak('28', [-10, .6], acorn), pitch: -.4}, where: {}, least: 40}, crown: {at: oak('28', [-8.2, -2.6], [-8.2, -1]), where: lies('treehouse', '28', [-8.2, -1]), least: 200}, bridge: {at: oak('24', [-6.4, 9], [-5, 9.1]), where: lies('treehouse', '24', [-5, 9.1]), least: 1200},
    hall: {at: oak('02', [4.4, 2.6], [4.5, 5.2]), where: lies('treehouse', '02', [4.5, 5.2]), least: 800}, path: {at: yard([1.2, .3], Math.PI / 2, -.31), where: lies('yard', undefined, [6.2, .3]), least: 0, most: 130}};
  await Promise.all(Object.entries(SUNNY).map(async ([name, {at, where, least, ...rest}]) => {
    const page = await start({place: at, where, still: true, tier: 'full'}); await lit(page, 'day'); await wait(5000); const seen = [];
    // The leaves' shadows and the motes, at three moments.
    for (const moment of [400, 1234, 2017]) { await page.evaluate(moment => { window.__space.frozenMotion = moment; }, moment); await wait(300); seen.push(await overSun(page)); }
    measured[`sun ${name}`] = seen; console.log(`sun ${name}`, JSON.stringify(seen)); await shot(page, `carry-sun-${name}`);
    const most = 'most' in rest ? rest.most : Infinity;
    if (seen.some(({changed, deeper}) => changed < 150 || deeper < least || deeper > most) || page.errors.length) lostInSun.push([name, seen, page.errors]); await leave(page);
  }));
  check(70, 'By day the light and the motes, without the thing itself, are a deeper gold than the patches of sun on the Crown, from its stair and close by, on the bridge and in the hall, and five metres off on the path are light alone', !lostInSun.length, lostInSun);

  // A dot or two may differ when they are still, since the daylight behind them moves on.
  const sparks: unknown[] = [], IN_YARD = arrival('stone');
  await Promise.all([true, false].flatMap(moves => Object.entries({yard: {place: IN_YARD, says: TAKE}, cabin: {place: indoors.candlestick.at, says: indoors.candlestick.says}}).map(async ([name, {place, says}]) => {
    const page = await start({place, tier: 'plain', still: !moves, width: 1000, height: 660}); await offered(page, says); await wait(1500);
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
  })));
  check(63, 'The sparks drift from one second to the next, and with reduced motion hang where they are, still there', !sparks.length, sparks);

  // ——— Looking down at it ———
  // From a level gaze, by the thing and the light round it as they are drawn, and by the page as it then is.
  const level = (at: Pose) => ({...at, pitch: 0}), looks: Record<string, Pose> = {yard: level(OPEN), cabin: level(HALL), side: level(BOTTLE), fork: level(IN_FORK), crown: level(ON_CROWN), back: level(BY_STONE), askew: {...level(BY_STONE), yaw: BY_STONE.yaw + .44}};
  const wrongLooks: unknown[] = [], aside: unknown[] = [], inOak: unknown[] = [];
  const ways = Object.entries(looks).flatMap(([name, place]) => Object.entries({laptop: {}, ...PHONES}).flatMap(([screen, size]) => (['fork', 'crown'].includes(name) && screen !== 'laptop' ? [false] : [false, true]).map(still => ({name, place, screen, size, still}))));
  // Straight ahead all of the thing and its light must be clear. To one side the light may be cut short, since that is no reason to turn. By
  // the pedestal the thing lies close to their feet, and on a phone on its side three buttons may fill the row it comes up behind. Then they
  // cannot look far enough down to lift all of it clear, and half of it is as good as it gets.
  const least = (name: string, screen: string) => name === 'askew' ? [1, .5] : name !== 'side' ? [1, 1] : screen === 'landscape' ? [.5, 0] : [1, .5], short: string[] = [], percent = (n: number) => `${Math.floor(n * 100)}%`;
  const look = async (way: typeof ways[number], again = 2): Promise<void> => {
    const {name, place, screen, size, still} = way;
    const page = await start({...size, still, tier: 'light', place, where: {stone: 'bag'}}); await offered(page, 'Bag'); if (place.place === 'cabin') await page.waitForFunction(() => !window.spaceFeature('inside').pending.length, null, {timeout: 60000}); await wait(1000);
    const {shifted, before, after, pitches} = await looking(page); if (shifted && again) { await leave(page); return look(way, again - 1); }
    const seen = await inSight(page), says = await offer(page), key = `look ${name} ${screen}${still ? ' still' : ''}`, turned = turn(before.yaw, after.yaw); measured[key] = {...seen, pitch: +after.pitch.toFixed(3), turned: +turned.toFixed(3), pictures: pitches.length - 1}; console.log(key, JSON.stringify(measured[key]));
    const [body, light] = least(name, screen), right = seen.body >= body && seen.light >= light && Math.hypot(after.position[0] - before.position[0], after.position[1] - before.position[1]) < 1e-9 && says === (place.position === BY_STONE.position ? `${TAKE}|Bag` : `${GO}|${TAKE}|Bag`)
      && (still ? pitches.length === 2 : pitches.length > 4 && pitches.every((p, i) => !i || p <= pitches[i - 1])) && (name === 'side' ? turned > .1 : turned < 1e-6);
    if (!right || page.errors.length) (['fork', 'crown'].includes(name) ? inOak : ['yard', 'cabin'].includes(name) ? wrongLooks : aside).push([key, measured[key], says, page.errors]);
    else if (seen.body < 1 || seen.light < 1) short.push(`${key.slice(5)}, ${percent(seen.body)} of the thing and ${percent(seen.light)} of its light`);
    if (!still) await shot(page, key.replaceAll(' ', '-')); await leave(page);
  };
  // A few at a time: how many pictures the movement is drawn in is part of what is asked.
  for (let i = 0; i < ways.length; i += 3) await Promise.all(ways.slice(i, i + 3).map(way => look(way)));
  check(64, 'Set down from a level gaze, the thing and the light round it come into sight, clear of the page, at three sizes in the yard and the cottage. With reduced motion they are there at once', !wrongLooks.length, wrongLooks);
  check(65, `The view turns to the side only for a thing that can't be shown or offered without, never for its light, and what is put back is looked down at too. Let through without all of it clear: ${short.sort().join('; ') || 'none'}`, !aside.length, {aside, short});

  await shipLooks(kit);

  const ended: unknown[] = [];
  for (const act of ['key', 'drag']) {
    const page = await start({tier: 'light', place: level(OPEN), where: {stone: 'bag'}}); await offered(page, 'Bag'); await wait(1000);
    const {after, pitches} = await looking(page, async () => {
      if (act === 'key') { await page.keyboard.down('ArrowLeft'); await wait(80); await page.keyboard.up('ArrowLeft'); }
      else { await page.mouse.move(800, 300); await page.mouse.down(); await page.mouse.move(840, 300, {steps: 3}); await page.mouse.up(); }
    }), whole = -.7; await page.reload(); await inRoom(page); await wait(500); const again = await at(page);
    if (!(after.pitch < -.05 && after.pitch > whole) || Math.abs(again.pitch - after.pitch) > .01 || turn(again.yaw, after.yaw) > .01 || page.errors.length) ended.push([act, after, again, pitches, page.errors]);
    await leave(page);
  }
  check(66, 'A key or a press ends the movement where it has got to, and a reload finds the visitor looking there', !ended.length, ended);

  check(67, 'In the Great Fork and up on the Crown what is set down from a level gaze comes into sight, clear of the page, and nobody is turned for it', !inOak.length, inOak);
}
