// Someone with the objects, for check-mementos-browser.ts: where they stand, what they press, and what is seen, said and saved.
import type {Page} from 'playwright';
import sharp from 'sharp';
import type {Pose} from '../shared/walker.ts';
import {LAKESIDE_DRESSING, doorPosition} from '../shared/lakeside-dressing.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import {LAKESIDE_SPACE} from '../shared/lakeside-space.ts';
import {restingPlace} from '../shared/resting.ts';
import {doorOutward} from '../shared/threshold.ts';
import {oakPoint} from '../shared/treehouse.ts';
import {EXPLORED_KEY} from '../public/space/map/explorer.ts';
import {MEMENTOS_KEY} from '../public/space/mementos/visit.ts';
import {focused, inRoom, press, wait, type VisitOptions, type VisitPage} from './puzzle-visitor.ts';
import type {TravelCheck} from './travel-browser.ts';

export const yard = (position: number[], yaw: number, pitch = -.8) => ({version: 1, place: 'yard', position, yaw, pitch});
export const arrival = (id: string, pitch = -.6) => { const m = MEMENTOS.find(m => m.id === id); if (!m) throw new Error(id); const [x, y] = m.arrive.position; return yard([x, y], Math.atan2(m.home.position[0] - x, m.home.position[1] - y), pitch); };
// Within a room of the Old Oak, looking at a point there.
export const oak = (surface: string, [x, y]: readonly number[], [a, d]: readonly number[], rise = 0) => ({version: 3, place: 'treehouse' as const, surface, position: [x, y], yaw: Math.atan2(a - x, d - y), pitch: -Math.atan2(1.6 - rise, Math.hypot(a - x, d - y))});
export const IN_FORK = oak('02', [-3, -4.6], [-4, -3.4]), ON_CROWN = oak('28', [-8.2, -1.2], [-8.1, 0]), ON_BRIDGE = oak('24', [-6.5, 9], [-5.3, 9.1]), BY_GLASS = {...oak('02', [4.4, 4.3], [4.5, 5.4]), pitch: -.4};
export const ON_STEPS = {place: 'yard' as const, surface: 'stair', position: [...oakPoint(6)], yaw: 0, pitch: -.4};
export const BY_STONE = arrival('stone'), BY_OAK = yard([4.5, 2.6], 0), OPEN = yard([2.2, -1.2], 2.6, -.85);
export const spot = (at: Pose, others: string[] = []) => { const found = restingPlace(at, MEMENTOS.filter(m => !others.includes(m.id)).map(m => m.home)); if (typeof found === 'string') throw new Error(`Nothing can lie there: ${found}`); return found; };
// In a room of the cottage, looking at a point there, and by the bottle.
export const facing = (floor: number, [x, y]: readonly number[], [a, d]: readonly number[], rise = 0) => ({version: 2, place: 'cabin' as const, floor, position: [x, y], yaw: Math.atan2(a - x, d - y), pitch: -Math.atan2(1.6 - rise, Math.hypot(a - x, d - y))});
export const HALL = facing(0, [9, 5], [9.4, 4.4]), BOTTLE = {...facing(1, [1.93, 10.32], [1, 10.6]), pitch: -.43};
declare global {interface Window {again?: (() => void) | null}}

export const GO = 'Go to the water\'s edge', TAKE = 'Pick up the lake stone';
export const PHONES = {portrait: {width: 390, height: 844, touch: true, density: 2}, landscape: {width: 844, height: 390, touch: true, density: 2}};

// Left out of a picture by its layer: whether it is visible is set anew in every one, with its room.
export interface Part {layers: {mask: number}}
export interface CarryVisit extends VisitOptions {where?: Record<string, unknown>; areas?: string[]}
export const button = (page: Page, id: string) => page.locator(`#${id}`);
export const offer = (page: Page) => page.evaluate(() => ['offer-go', 'offer-take', 'bag-button'].map(id => document.getElementById(id)).filter(b => b?.checkVisibility({visibilityProperty: true})).map(b => b?.textContent.trim()).join('|'));
export const offered = (page: Page, text: string) => page.waitForFunction(text => ['offer-go', 'offer-take', 'bag-button'].map(id => document.getElementById(id)).filter(b => b?.checkVisibility({visibilityProperty: true})).map(b => b?.textContent.trim()).join('|') === text, text, {timeout: 30000});
/** How long each visitor had to wait for what was offered to be drawn as well: no more than the asking takes, a frame or two, since
 * nothing is offered before. Check 103 times it within the page. */
export const drawnAfter: number[] = [];
export const lying = async (page: Page) => { const from = Date.now(); try { await page.waitForFunction(() => !!window.__space.mementos?.describe(), null, {timeout: 2500}); } finally { drawnAfter.push(Date.now() - from); } };
/** The programs that only these things are drawn with: their sparks, and a thing seen by at least so much light. The yard makes others of
 * its own while someone stands there, such as when the first far birds come by. */
export const theirPrograms = (page: Page) => page.evaluate(() => window.spaceFeature('renderer').info.programs?.filter(p => /memento-|-least-/.test(String(p.cacheKey))).map(p => `${p.name} ${String(p.cacheKey).slice(-400)}`) ?? []);
/** Lets the last picture be drawn over again, as often as is wanted. */
export const holds = (page: Page) => page.evaluate(async () => {
  const s = window.__space, render = s.render.bind(s);
  await new Promise<void>(done => { s.render = (...args) => { window.again = () => { render(...args); }; s.render = render; done(); return render(...args); }; });
});
/** Runs these a few at a time, in order. */
export const few = async (free: number, jobs: (() => Promise<unknown>)[]) => { const left = [...jobs]; await Promise.all(Array.from({length: free}, async () => { for (let job = left.shift(); job; job = left.shift()) await job(); })); };
export const settled = () => wait(500);   // until a button that has just come up may be pressed
export const said = (page: Page) => page.evaluate(() => ({toast: document.querySelector('#toast.show')?.textContent ?? '', aloud: document.querySelector('#visit-said')?.textContent ?? ''}));
export const kept = (page: Page) => page.evaluate(key => localStorage.getItem(key), MEMENTOS_KEY);
export const stand = async (page: Page, {place, floor, surface, position, yaw, pitch}: Pose & {floor?: number}) => { await page.evaluate(state => {
  const s = window.__space, ship = state.place === 'ship' ? s.shipPreview : null; if (!ship) { s.state = state; return; }
  const {surface = '', position, yaw, pitch} = state; ship.pose = {surface, position, yaw, pitch}; s.state = {...state, home: s.state.home};   // she keeps the pose herself
}, {place, ...floor !== undefined && {floor}, surface, position, yaw, pitch}); };
export const open = (page: Page, id: string) => page.evaluate(id => document.querySelector<HTMLDialogElement>(`#${id}`)?.open === true, id);
export const rows = (page: Page) => page.locator('#bag-list li').evaluateAll(all => all.map(row => [...row.querySelectorAll('h3, p:not([hidden]), button')].map(n => n.textContent).join(' / ')));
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
export const overSun = async (page: Page) => {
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
/** Sets the stone down and keeps every pitch there is until the view has come to rest and nothing turns it any more. `shifted` is true if
 * the caption has grown or shrunk meanwhile: with the clock's digits a button may go to the next line. With `long` it is watched for 2.4 s
 * from the press, so that a view which turns again later is found out. */
export const looking = async (page: VisitPage, {act, long = false}: {act?: () => Promise<unknown>; long?: boolean} = {}) => {
  await press(page, button(page, 'bag-button')); await settled(); const before = await at(page);
  await page.evaluate(() => {
    const s = window.__space, seen = window.pitches = [s.state.pitch]; window.pitchedAt = Infinity;
    const watch = () => {
      if (window.pitches !== seen) return;   // the next one is being watched
      const {pitch} = s.state; if (pitch !== seen[seen.length - 1]) { seen.push(pitch); window.pitchedAt = performance.now(); }
      requestAnimationFrame(watch);
    };
    watch();
  });
  const under = act && page.waitForFunction(() => window.__space.state.pitch < -.05).then(act);
  const from = Date.now(); await press(page, button(page, 'bag-stone-does')); await under; await page.waitForSelector('#offer-take:not([hidden])'); await wait(100);
  const top = () => page.locator('.eyebrow').evaluate(node => node.getBoundingClientRect().top), first = await top();
  await page.waitForFunction(() => !window.__space.turning && performance.now() - (window.pitchedAt ?? Infinity) > 700, null, {timeout: 10000}).catch(() => {});
  if (long) await wait(2400 - (Date.now() - from));
  return {shifted: await top() !== first, before, after: await at(page), pitches: await page.evaluate(() => window.pitches ?? [])};
};
export const turn = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
export const lost = async (page: Page) => !(await focused(page)).seen;
/** Up to the tree by its outside steps, where it is loaded, and then in. */
export const intoOak = async (page: Page, pose: Pose) => {
  await stand(page, ON_STEPS); await page.waitForFunction(() => window.__space.oakInside, null, {timeout: 60000}); await stand(page, pose);
  await page.waitForFunction(() => window.__space.oakInside?.finishes && window.__space.oakInside.scene.getObjectByName('warming') === undefined, null, {timeout: 60000});
};
/** Up to the front door, where the cottage is built, and then in, until all its rooms are there. */
export const intoCottage = async (page: Page, pose: Pose & {floor?: number}) => {
  const out = doorOutward(LAKESIDE_SPACE), door = doorPosition(LAKESIDE_SPACE, LAKESIDE_DRESSING); await stand(page, yard(door.map((v, i) => v + out[i] * 1.5), Math.atan2(-out[0], -out[1])));
  await page.waitForFunction(() => window.__space.inside, null, {timeout: 60000}); await stand(page, pose); await page.waitForFunction(() => !window.spaceFeature('inside').pending.length, null, {timeout: 60000});
};
/** Aboard from the Sky Room, as a visitor goes. */
export const boardHere = async (page: VisitPage) => {
  await page.waitForFunction(() => { const b = document.querySelector<HTMLElement>('#ship-button'); return b?.hidden === false && b.textContent === 'Step aboard'; }, null, {timeout: 60000});
  await settled(); await press(page, button(page, 'ship-button')); await page.waitForFunction(() => window.__space.shipStage === 'aboard', null, {timeout: 60000});
};

/** What each group makes its visits with. `where` is what they carry, or left where, and `areas` what they have explored. */
export function carrying(tools: TravelCheck) {
  const {visit, leave} = tools, errors: unknown[] = [];
  return {...tools, errors,
    async start({where, areas, before, ...options}: CarryVisit = {}) {
      const page = await visit({tier: 'full', place: BY_STONE, ...options, before: async (page, context) => {
        const seeds = [...where ? [[MEMENTOS_KEY, JSON.stringify({version: 1, found: Object.keys(where), where})]] : [], ...areas ? [[EXPLORED_KEY, JSON.stringify({version: 1, reset: 0, areas})]] : []];
        await page.addInitScript(seeds => { for (const [key, text] of seeds) if (localStorage.getItem(key) === null) localStorage.setItem(key, text); }, seeds);
        await before?.(page, context);
      }});
      await inRoom(page); return page;
    },
    async done(page: VisitPage, name: string) { if (page.errors.length) errors.push([name, page.errors]); await leave(page); },
  };
}
export type Kit = ReturnType<typeof carrying>;
