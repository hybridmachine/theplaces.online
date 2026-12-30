// What a visitor finds when something fails, is switched off or can't be kept, for check-mementos-browser.ts --faults. Each part goes by itself,
// and what is saved stays as it was, letter for letter. ?mementoFail=load|model|draw|map breaks one part of a page opened with ?check. The rest
// is broken from out here, as a bad connection, a full disk or a lost graphics card would.
import type {Page} from 'playwright';
import sharp from 'sharp';
import {AREAS} from '../shared/explored.ts';
import {LAKESIDE_INTERIOR} from '../shared/lakeside-interior.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import type {MementoId} from '../shared/mementos.ts';
import {EXPLORED_KEY} from '../public/space/map/explorer.ts';
import {MEMENTOS_KEY} from '../public/space/mementos/visit.ts';
import {DECKS, WHEEL, aboard, board, record} from './carry-ship-browser.ts';
import {comingLate, times, type Is} from './carry-late-browser.ts';
import {BOTTLE, BY_OAK, BY_STONE, GO, HALL, OPEN, TAKE, at, boardHere, button, carrying, facing, intoOak, kept, offer, lying, offered, open, rows, said, settled, spot, stand, things, type CarryVisit} from './carry-visitor.ts';
import {inRoom, press, wait, type VisitPage} from './puzzle-visitor.ts';
import type {TravelCheck} from './travel-browser.ts';

declare global {interface Window {badShader?: {has: string; lacks?: string} | null}}

const EVERYWHERE = [...AREAS.keys()];
// Lines that only these programs have: what is found in the cottage, in the oak and aboard, and the light those places are drawn with.
const LEAST = {has: 'vLight *= max( 1.0'}, LIGHT = {has: 'vLight = day * light.x', lacks: LEAST.has};
const named = (id: string) => { const found = MEMENTOS.find(m => m.id === id); if (!found) throw new Error(id); return found; };
const taking = (id: string) => `Pick up the ${named(id).name}`;

/** Lets a check spoil the shaders made from then on. */
const breakable = (page: Page, bad: Window['badShader'] = null) => page.addInitScript(bad => {
  window.badShader = bad;
  const source = WebGL2RenderingContext.prototype.shaderSource;
  WebGL2RenderingContext.prototype.shaderSource = function (shader, text) {
    const spoil = window.badShader, spoilt = spoil && text.includes(spoil.has) && !(spoil.lacks && text.includes(spoil.lacks));
    source.call(this, shader, spoilt ? `${text}\nspoilt` : text);
  };
}, bad);
const saved = (page: Page) => page.evaluate(keys => keys.map(key => localStorage.getItem(key)), [MEMENTOS_KEY, EXPLORED_KEY]);
/** How many of them there are, by their bodies, in all that is drawn. */
const drawn = (page: Page) => page.evaluate(() => {
  const s = window.__space, found = new Set<string>();
  for (const root of [s.scene, s.inside?.scene, s.inside?.overlay, s.oakInside?.scene, s.oakInside?.overlay, s.shipPreview?.decks.scene]) root?.traverse(o => { if (o.name.startsWith('memento')) found.add(o.uuid); });
  return found.size;
});
const shown = (page: Page, id: string) => page.evaluate(id => document.getElementById(id)?.checkVisibility({visibilityProperty: true}) === true, id);
/** Waits for the painting in the 3D view's place, and says what is there: `id` of what fills the window, and how many shades it has by
 * itself, with all that lies over it left out, since the page's own words have over a hundred. `blank` is how many there would be without
 * it. Without any WebGL it is the plate that is painted over. */
const painting = async (page: Page, id = 'painting') => {
  const there = await page.waitForFunction(id => {
    const node = document.querySelector<HTMLElement>(id === 'painting' ? '#painting.ready' : `#${id}`), box = node?.getBoundingClientRect();
    return !!box && node?.checkVisibility({opacityProperty: true, visibilityProperty: true}) && box.width >= innerWidth && box.height >= innerHeight && !document.querySelector('#space')?.checkVisibility();
  }, id, {timeout: 30000}).then(() => true, () => false);
  await wait(300);
  const count = async (style = '') => {
    // A sheet of its own, which the page's rules on what may be added let through.
    await page.evaluate(text => { const sheet = new CSSStyleSheet(); sheet.replaceSync(text); document.adoptedStyleSheets = [sheet]; }, `body * {visibility: hidden !important} #${id} {visibility: visible !important; ${style}}`);
    await wait(100); const {data} = await sharp(await page.screenshot()).greyscale().raw().toBuffer({resolveWithObject: true}); await page.evaluate(() => { document.adoptedStyleSheets = []; }); return new Set(data).size;
  };
  return {there, shades: await count(), blank: await count('filter: brightness(0) !important;')};
};
const isPainting = (is: (what: string, passed: unknown, detail?: unknown) => void, seen: Awaited<ReturnType<typeof painting>>) => is('there is the painting', seen.there && seen.shades > 60 && seen.blank < 5, seen);
/** The map opens on a page of it, says what `lists` it has, and closes. */
const mapOpens = async (page: VisitPage) => {
  await page.waitForSelector(`#map-button:not([hidden])`, {timeout: 60000}); await settled(); await press(page, button(page, 'map-button')); await page.waitForSelector('#map-picture svg', {timeout: 30000});
  const lists = await page.locator('#map-things section:not([hidden]) li').count(); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector<HTMLDialogElement>('#map-dialog')?.open); return lists;
};
/** How the sentence in Field notes on what is kept ends. */
const notesSay = async (page: VisitPage) => {
  await settled(); await press(page, button(page, 'notes-button')); await page.waitForSelector('#notes-dialog[open]'); const line = await page.innerText('#visit-storage'); await page.keyboard.press('Escape'); await settled(); return line.split('. ').at(-1);
};
const walks = async (page: Page) => {
  const before = await at(page); await page.keyboard.down('s'); await wait(500); await page.keyboard.up('s');
  const after = await at(page); return Math.hypot(after.position[0] - before.position[0], after.position[1] - before.position[1]) > .02;
};
const loseContext = (page: Page) => page.evaluate(() => { window.spaceFeature('renderer').getContext().getExtension('WEBGL_lose_context')?.loseContext(); });
// three says so itself when a program is spoilt, and what was asked to fail is warned of.
const others = (page: VisitPage) => page.errors.filter(text => !/THREE\.WebGLProgram|spoilt|Context Lost/i.test(text));

export async function faultChecks(tools: TravelCheck) {
  const {check, leave, shot, attempt, side, visit} = tools, kit = carrying(tools), {start} = kit;
  /** Runs the cases of one check beside each other and tells it by whatever went wrong in any. */
  const cases = async (number: number, name: string, all: Record<string, (is: (what: string, passed: unknown, detail?: unknown) => void) => Promise<unknown>>) => {
    const wrong: unknown[] = [];
    await Promise.all(Object.entries(all).map(([title, run]) => side(async () => {
      try { await run((what, passed, detail) => { if (!passed) wrong.push([title, what, detail]); }); } catch (error) { wrong.push([title, String(error).slice(0, 600)]); }
    })));
    check(number, name, !wrong.length, wrong);
  };
  const LEFT = {stone: spot(OPEN), bell: 'bag', acorn: {place: 'treehouse', surface: '28', position: [-14.5, -4.5], yaw: 0}};
  const begin = (options: CarryVisit = {}) => start({place: OPEN, where: LEFT, areas: EVERYWHERE, ...options});
  /** No objects, no bag and none of their buttons, while the visitor walks on and has a map with nothing listed on it. */
  const without = async (page: VisitPage, is: Is, was: unknown) => {
    // They have come, or failed to, before it means anything that they aren't there.
    if (!page.url().includes('mementos=0')) {
      const told = () => page.warnings.filter(text => text.startsWith('The things to find are unavailable.')).length; for (let i = 0; i < 300 && !told(); i++) await wait(100);
      await page.waitForFunction(() => !window.__space.mementos, null, {timeout: 30000}); is('warned of once', told() === 1, told());
    }
    await wait(400);
    is('nothing is offered', await offer(page) === '', await offer(page)); is('nothing of theirs is drawn', await drawn(page) === 0, await drawn(page));
    is('no panel of theirs is open', !await open(page, 'bag-dialog')); is('the map opens, with none on it', await mapOpens(page) === 0); is('they walk on', await walks(page));
    is('what was saved is as it was', JSON.stringify(await saved(page)) === JSON.stringify(was), [was, await saved(page)]); is('no errors', !others(page).length, others(page));
  };

  const load = async (is: Is, options: CarryVisit, file = '/mementos/host.js') => {
    const page = await begin(options), was = await saved(page); await page.waitForSelector('#map-button:not([hidden])', {timeout: 60000}); await wait(1500); await without(page, is, was);
    if (options.before) { for (let i = 0; i < 400 && times(page, file) < 5; i++) await wait(100); await wait(4000); }
    const asked = times(page, file); is(options.before ? 'five requests, and no more' : 'not asked for again', asked === (options.before ? 5 : 1), asked); is('and still none', await offer(page) === '', await offer(page));
    is('what was saved is as it was to the end', JSON.stringify(await saved(page)) === JSON.stringify(was)); await leave(page);
  };
  const running = async (is: Is, fail: (page: VisitPage) => Promise<unknown>, options: CarryVisit = {}, says = `${GO}|${TAKE}|Bag`) => {
    const page = await begin(options); await offered(page, says); const was = await saved(page); await fail(page); await without(page, is, was); await wait(2500); is('not asked for again', times(page, '/mementos/host.js') === 1, times(page, '/mementos/host.js')); await leave(page);
  };
  const throws = (page: Page) => page.evaluate(() => { const visit = window.requireValue(window.__space.mementos, 'mementos'); visit.look = () => { throw new Error('asked to fail'); }; });

  const parts: (() => Promise<unknown>)[] = [
    () => cases(77, 'When what draws the objects never loads there are none in this visit, no bag and no buttons, and it is asked for five times in all. What fails as it starts is asked for once. The map works, and what was saved is untouched', {
      'asked to fail': is => load(is, {query: '&mementoFail=load'}),
      'not sent': is => load(is, {before: page => page.route('**/space/mementos/host.js', route => route.abort())}),
      'a part not sent': is => load(is, {before: page => page.route('**/space/mementos/models.js', route => route.abort())}, '/mementos/models.js'),
    }),
    () => cases(78, 'So it is when they fail while running, in the yard and in the cottage, with the bag open or shut, and they are not asked for again. The cottage stays lit', {
      'an error': is => running(is, throws),
      'an error with the bag open': is => running(is, async page => { await settled(); await press(page, button(page, 'bag-button')); await page.waitForSelector('#bag-dialog[open]'); await settled(); await throws(page); }),
      'the sparks, asked to fail': async is => { const page = await begin({query: '&mementoFail=draw'}); await without(page, is, await saved(page)); await leave(page); },
      'their light in the yard': async is => { const page = await begin({before: page => breakable(page, {has: 'float least = mix('})}); await without(page, is, await saved(page)); await leave(page); },
      'their light in the cottage': async is => {
        const page = await begin({place: HALL, where: {...LEFT, stone: spot(HALL)}, before: page => breakable(page, LEAST)}); await without(page, is, await saved(page));
        is('the cottage is still lit', await page.evaluate(() => window.spaceFeature('inside').lit)); await leave(page);
      },
    }),
    () => cases(79, 'When one of them can\'t be drawn the others are, and that one can still be picked up, seen in the bag and on the map, and set down', {
      'the lake stone': async is => {
        const page = await begin({place: BY_STONE, where: {bell: spot(OPEN), acorn: 'bag'}, query: '&mementoFail=model'}); await offered(page, `${TAKE}|Bag`); await wait(1000);
        const has = async () => page.evaluate(() => { const s = window.__space; let bodies = 0; s.scene.traverse(o => { if (o.name === 'memento') bodies++; }); return [bodies, s.mementos?.describe()] as const; });
        const [bodies, told] = await has(); is('the others in the yard are drawn', bodies === MEMENTOS.filter(m => m.home.place === 'yard').length, bodies); is('it isn\'t told of as lying there', told === '', told);
        await settled(); await press(page, button(page, 'offer-take')); await offered(page, 'Bag'); is('it is taken', (await said(page)).toast === 'The lake stone is in your bag.', await said(page));
        await settled(); await press(page, button(page, 'bag-button')); await settled(); is('it is in the bag', (await rows(page)).some(row => row.startsWith('Lake stone')), await rows(page)); await page.keyboard.press('Escape');
        await stand(page, BY_OAK); await wait(300); await settled(); await press(page, button(page, 'bag-button')); await settled(); await press(page, button(page, 'bag-stone-does')); await offered(page, `${GO}|${TAKE}|Bag`);
        is('the map has both lists', await mapOpens(page) === 3, await mapOpens(page)); is('it is on the record', String(await kept(page)).includes('"stone":{"place":"yard"'), await kept(page));
        is('no errors', !page.errors.length, page.errors); await leave(page);
      },
    }),
    () => cases(80, 'When the map won\'t load they are told so and can try again, and the objects outlive it', {
      'asked to fail': async is => { await mapRetries(is, {query: '&mementoFail=map'}); },
      'not sent the first time': async is => { let once = true; await mapRetries(is, {before: page => page.route('**/map-page.js*', route => { const now = once; once = false; return now ? route.abort() : route.continue(); })}); },
      'its record not sent the first time': async is => {
        let once = true; const page = await begin({before: page => page.route('**/space/map/explorer.js', route => { const now = once; once = false; return now ? route.abort() : route.continue(); })}), was = await saved(page);
        await page.waitForSelector('#map-button:not([hidden])', {timeout: 15000}).catch(() => is('the Map button comes without a reload', false)); is('asked for twice', times(page, '/map/explorer.js') === 2, times(page, '/map/explorer.js'));
        is('the objects are there too', await offer(page) === `${GO}|${TAKE}|Bag`, await offer(page)); is('it opens with both lists', await mapOpens(page) === 3); is('saved as it was', JSON.stringify(await saved(page)) === JSON.stringify(was)); is('no errors', !page.errors.length, page.errors); await leave(page);
      },
      'its record never sent': async is => {
        const page = await begin({before: page => page.route('**/space/map/explorer.js', route => route.abort())}), was = await saved(page); await offered(page, `${GO}|${TAKE}|Bag`); for (let i = 0; i < 400 && times(page, '/map/explorer.js') < 5; i++) await wait(100); await wait(4000);
        is('five requests, and no more', times(page, '/map/explorer.js') === 5, times(page, '/map/explorer.js')); is('no Map button', !await shown(page, 'map-button')); is('Field notes don\'t speak of a map', await notesSay(page) === 'Puzzles, your bag and chess are kept separately.', await notesSay(page));
        is('saved as it was', JSON.stringify(await saved(page)) === JSON.stringify(was)); await settled(); await press(page, button(page, 'offer-take')); await offered(page, 'Bag'); is('no errors', !page.errors.length, page.errors); await leave(page);
      },
      'an error while running': async is => {
        const page = await begin(); await offered(page, `${GO}|${TAKE}|Bag`); await page.waitForSelector('#map-button:not([hidden])'); const was = await saved(page);
        await page.evaluate(() => { const s = window.__space, map = window.requireValue(s.explorer, 'explorer'); s.tellExplorer(() => { throw new Error('asked to fail'); }); return map.kept; });
        await page.waitForSelector('#map-button', {state: 'hidden'}); await wait(2500); is('not asked for again', times(page, '/map/explorer.js') === 1 && !await shown(page, 'map-button'), times(page, '/map/explorer.js')); is('saved as it was', JSON.stringify(await saved(page)) === JSON.stringify(was)); await settled(); await press(page, button(page, 'offer-take')); await offered(page, 'Bag');
        is('no errors', !page.errors.length, page.errors); await leave(page);
      },
    }),
    () => cases(81, 'When the 3D view is lost, or never comes, there is the painting with no Map and no Bag, and what was saved is untouched', {
      'lost': async is => { const page = await begin(); await offered(page, `${GO}|${TAKE}|Bag`); await page.waitForSelector('#map-button:not([hidden])'); const was = await saved(page); await loseContext(page); await paintingOnly(page, is, was); },
      'lost with the bag open': async is => { const page = await begin(); await offered(page, `${GO}|${TAKE}|Bag`); await settled(); await press(page, button(page, 'bag-button')); await page.waitForSelector('#bag-dialog[open]'); const was = await saved(page); await loseContext(page); await paintingOnly(page, is, was); },
      'lost with the map open': async is => { const page = await begin(); await offered(page, `${GO}|${TAKE}|Bag`); await page.waitForSelector('#map-button:not([hidden])'); await settled(); await press(page, button(page, 'map-button')); await page.waitForSelector('#map-picture svg'); const was = await saved(page); await loseContext(page); await paintingOnly(page, is, was); },
      'never there': async is => {
        const text = JSON.stringify({version: 1, found: Object.keys(LEFT), where: LEFT}), areas = JSON.stringify({version: 1, reset: 0, areas: EVERYWHERE});
        const page = await visit({tier: 'full', before: page => page.addInitScript(([[k, v], [l, w]]) => {
          localStorage.setItem(k, v); localStorage.setItem(l, w); const get = HTMLCanvasElement.prototype.getContext;
          Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {value(this: HTMLCanvasElement, kind: string, ...rest: unknown[]) { return kind.startsWith('webgl') ? null : Reflect.apply(get, this, [kind, ...rest]); }});
        }, [[MEMENTOS_KEY, text], [EXPLORED_KEY, areas]] as const)});
        isPainting(is, await painting(page, 'fallback')); await wait(4000); is('no Map or Bag', !await shown(page, 'map-button') && await offer(page) === '', await offer(page)); is('saved as it was', JSON.stringify(await saved(page)) === JSON.stringify([text, areas]));
        is('nothing of theirs is asked for', !page.asked.some(path => /\/mementos\/|bag-page|map-button/.test(path)), page.asked.filter(path => /\/mementos\/|bag-page|map-button/.test(path))); await leave(page);
      },
    }),
    () => cases(82, 'Where the furniture an object lies on at home isn\'t there it lies on the floor below, is drawn and is offered', {
      'no furniture at all': is => below(is, {query: '&bare=1'}, MEMENTOS.filter(m => m.below)),
      'pieces that failed': is => below(is, {before: page => page.route('**/space/interior/furniture.js', async route => {
        const answer = await route.fetch(), kinds = [...new Set(ON.map(m => LAKESIDE_INTERIOR.furniture.find(f => f.id === m.home.on)?.kind))];
        await route.fulfill({response: answer, body: `${await answer.text()}\nfor (const kind of ${JSON.stringify(kinds)}) RECIPES[kind] = () => { throw new Error('asked to fail'); };`});
      })}, ON),
    }),
    () => cases(83, 'With ?mementos=0 nothing of theirs is asked for, with ?map=0 nothing of the map, and each works without the other. What was saved is untouched', {
      'mementos=0': async is => { const page = await begin({query: '&mementos=0'}); await without(page, is, await saved(page)); const asked = page.asked.filter(path => /\/mementos\/|bag-/.test(path)); is('nothing asked for', !asked.length, asked); await leave(page); },
      'map=0': async is => {
        const page = await begin({query: '&map=0'}); await offered(page, `${GO}|${TAKE}|Bag`); await wait(500); const [, areas] = await saved(page); is('no Map button', !await shown(page, 'map-button'));
        await settled(); await press(page, button(page, 'offer-take')); await offered(page, 'Bag'); await stand(page, BY_OAK); await wait(500); const asked = page.asked.filter(path => /\/map\/|map-/.test(path));
        is('nothing asked for', !asked.length, asked); is('the map\'s record as it was', (await saved(page))[1] === areas); is('no errors', !page.errors.length, page.errors); await leave(page);
      },
    }),
    () => cases(84, 'With the ship, the oak or the cottage switched off, what lies there stays on the record as it was, and what leads there can be carried but not used', {
      'ship=0': is => switchedOff(is, 'ship', 'rope', DECKS.hold), 'oak=0': is => switchedOff(is, 'oak', 'bell', {place: 'treehouse', surface: '28', position: [-14.5, -4.5], yaw: 0, pitch: 0}),
      'interior=0': is => switchedOff(is, 'interior', 'candlestick', HALL),
      'ship=0, last seen aboard': async is => {
        const where = {stone: spot(DECKS.hold), bell: 'bag'}, page = await begin({place: record(DECKS.hold), where, query: '&ship=0'}), was = await saved(page); await offered(page, 'Bag'); await wait(500);
        is('in the cottage', (await at(page)).place === 'cabin', await at(page)); is('saved as it was', JSON.stringify(await saved(page)) === JSON.stringify(was)); is('no errors', !page.errors.length, page.errors); await leave(page);
      },
    }),
    () => cases(85, 'Where nothing can be saved the objects and the map work for the visit, and what was saved before stays', {
      'no storage': async is => {
        const page = await start({place: null, before: page => page.addInitScript(() => { Object.defineProperty(window, 'localStorage', {configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); }}); })});
        await stand(page, BY_STONE); await offered(page, TAKE); await carriesOn(page, is); await leave(page);
      },
      'nothing more to be written': async is => {
        const page = await begin({place: BY_STONE, where: {bell: 'bag'}, areas: ['yard'], before: page => page.addInitScript(keys => {
          const set = Storage.prototype.setItem; Storage.prototype.setItem = function (key, value) { if (keys.includes(key) && this.getItem(key) !== null) throw new DOMException('full', 'QuotaExceededError'); set.call(this, key, value); };
        }, [MEMENTOS_KEY, EXPLORED_KEY])});
        const was = await saved(page); await offered(page, `${TAKE}|Bag`); await carriesOn(page, is); is('saved as it was', JSON.stringify(await saved(page)) === JSON.stringify(was), await saved(page)); await leave(page);
      },
    }),
    () => cases(86, 'With reduced motion an object is there, and gone when it is picked up, from one picture to the next, and is told of without drifting', {
      'by the stone': async is => {
        const page = await begin({place: BY_STONE, where: {bell: 'bag'}, still: true}); await offered(page, `${TAKE}|Bag`); await wait(300); const told = await page.evaluate(() => window.__space.mementos?.describe()); is('told of', told === 'A lake stone lies here, with sparks round it.', told);
        const bodies = await page.evaluate(async () => {
          const s = window.__space, count = () => { let n = 0; s.scene.traverse(o => { if (o.name === 'memento') n++; }); return n; }, before = count(); s.mementos?.take('stone');
          await new Promise(done => requestAnimationFrame(done)); await new Promise(done => requestAnimationFrame(done)); return [before, count()];
        }); is('gone at once', bodies[0] - bodies[1] === 1, bodies); is('no errors', !page.errors.length, page.errors); await leave(page);
      },
    }),
    () => cases(87, 'Aboard, when the objects\' own light can\'t be made they go and the decks stay lit. When the decks\' own can\'t, the decks and the objects go flat together. What was saved is untouched', {
      'their own': async is => {
        const page = await begin({place: {...BOTTLE}, where: ABOARD, before: page => breakable(page)}); await offered(page, 'Bag'); const was = await saved(page); await page.evaluate(bad => { window.badShader = bad; }, {...LEAST});
        // What was made in the cottage serves there only, so those aboard are the next to be made.
        await boardHere(page); await page.waitForFunction(() => !window.__space.mementos, null, {timeout: 30000}); await wait(500); is('the decks are lit', await page.evaluate(() => window.__space.shipPreview?.decks.lit)); is('none drawn', await drawn(page) === 0, await drawn(page));
        is('nothing offered', await offer(page) === '', await offer(page)); is('saved as it was', JSON.stringify(await saved(page)) === JSON.stringify(was)); is('no errors', !others(page).length, others(page)); await leave(page);
      },
      'the decks\'': async is => {
        const page = await begin({place: {...BOTTLE}, where: ABOARD, before: page => breakable(page)}); await offered(page, 'Bag'); const was = await saved(page); await page.evaluate(bad => { window.badShader = bad; }, {...LIGHT});
        await boardHere(page); await stand(page, DECKS.hold); await offered(page, `${GO}|${TAKE}|Bag`); await wait(700); is('the decks are flat', await page.evaluate(() => window.__space.shipPreview?.decks.lit === false)); const flat = await page.evaluate(() => { const all: boolean[] = []; window.__space.shipPreview?.decks.scene.traverse(o => { if (o.name === 'memento' && window.isReviewMesh(o)) all.push(![o.material].flat().some(m => m.customProgramCacheKey().startsWith('interior-light-'))); }); return all; }), seen = await things(page);
        is('so are the objects', flat.length === 3 && flat.every(Boolean), flat); is('the stone and its light can be seen', seen.count >= 300 && seen.sparks >= 1000, seen);
        is('saved as it was', JSON.stringify(await saved(page)) === JSON.stringify(was)); await shot(page, 'faults-flat-decks'); await settled(); await press(page, button(page, 'offer-take')); await offered(page, 'Bag'); is('no errors', !others(page).length, others(page)); await leave(page);
      },
    }),
    () => cases(88, 'A crossing cut short with things already laid on deck leaves the record as it was, and they are there on the next', {
      'by Cancel': async is => {
        const page = await begin({place: BOTTLE, where: ABOARD}); await offered(page, 'Bag'); const was = await saved(page);
        const cut = page.evaluate(() => new Promise<number>(done => {
          const watch = () => {
            const s = window.__space, opening = s.openingShip; let laid = 0;
            if (opening?.stage === 'shrinking') opening.preview?.decks.scene.traverse(o => { if (o.name === 'memento-group') laid++; });
            if (!laid) { requestAnimationFrame(watch); return; }
            document.querySelector<HTMLElement>('#ship-button')?.click(); done(laid);
          };
          watch();
        }));
        await page.waitForSelector('#ship-button:not([hidden])', {timeout: 60000}); await settled(); await press(page, button(page, 'ship-button')); is('some were laid', await cut > 0);
        await page.waitForFunction(() => window.__space.shipStage === 'moored', null, {timeout: 30000}); await wait(400); is('in the cottage', (await at(page)).place === 'cabin', await at(page)); is('saved as it was', JSON.stringify(await saved(page)) === JSON.stringify(was), await saved(page));
        await boardHere(page); await stand(page, DECKS.hold); await offered(page, `${GO}|${TAKE}|Bag`); is('still as it was', JSON.stringify(await saved(page)) === JSON.stringify(was)); is('no errors', !page.errors.length, page.errors); await leave(page);
      },
    }),
    () => cases(89, 'When the 3D view is lost aboard there is the painting, and after a reload everything is where it was', {
      'in the hold': async is => {
        const page = await board(kit, DECKS.hold, {where: ABOARD, areas: EVERYWHERE}); await offered(page, `${GO}|${TAKE}|Bag`); const was = await saved(page); await loseContext(page); isPainting(is, await painting(page)); await wait(600);
        is('no Map or Bag', !await shown(page, 'map-button') && await offer(page) === '', await offer(page)); is('saved as it was', JSON.stringify(await saved(page)) === JSON.stringify(was)); page.errors.length = 0;
        await page.reload(); await inRoom(page); await aboard(page); await offered(page, `${GO}|${TAKE}|Bag`); is('still as it was', JSON.stringify(await saved(page)) === JSON.stringify(was)); is('no errors', !page.errors.length, page.errors); await leave(page);
      },
    }),
    () => cases(90, 'A damaged record is set aside and a new one begun. One from a later version is never touched: there are no objects, and the map works', {
      'damaged': async is => {
        const text = '{"version":1,"found":["stone"], oh'; const page = await begin({place: BY_STONE, where: undefined, before: page => page.addInitScript(([key, text]) => { if (!localStorage.getItem('check:damaged')) { localStorage.setItem('check:damaged', '1'); localStorage.setItem(key, text); } }, [MEMENTOS_KEY, text])});
        await offered(page, TAKE); is('set aside', await page.evaluate(key => localStorage.getItem(`${key}:unreadable`), MEMENTOS_KEY) === text); await settled(); await press(page, button(page, 'offer-take')); await offered(page, 'Bag');
        is('a new one', String(await kept(page)).includes('"stone":"bag"'), await kept(page)); is('no errors', !page.errors.length, page.errors); await leave(page);
      },
      'later': async is => {
        const text = '{"version":2,"found":["stone"],"where":{"stone":"in the lake"}}'; const page = await begin({place: BY_STONE, where: undefined, before: page => page.addInitScript(([key, text]) => { localStorage.setItem(key, text); }, [MEMENTOS_KEY, text])});
        await page.waitForSelector('#map-button:not([hidden])', {timeout: 60000}); await wait(1500); is('nothing offered', await offer(page) === '', await offer(page)); is('none drawn', await drawn(page) === 0 || await page.evaluate(() => window.__space.mementos?.describe() === '')); is('the map opens', await mapOpens(page) === 0);
        await mapCleared(page); is('never touched', await kept(page) === text, await kept(page)); is('no errors', !page.errors.length, page.errors); await leave(page);
      },
    }),
    () => cases(104, 'When the ways between places are not sent, Go to comes back without a reload. They are asked for again when something is offered or picked up, and not in between', {
      'dropped once': async is => {
        let once = true; const page = await begin({before: page => page.route(WAYS, route => { const now = once; once = false; return now ? route.abort() : route.continue(); })}); await page.waitForSelector('#offer-take:not([hidden])'); await wait(1500);
        await away(page); await offered(page, `${GO}|${TAKE}|Bag`); await goes(page, is); await leave(page);
      },
      'refused for a while': async is => {
        let down = true; const page = await begin({before: page => page.route(WAYS, route => down ? route.fulfill({status: 503, body: ''}) : route.continue())}), tries = () => page.asked.filter(path => path.endsWith('/travel.js')).length;
        await offered(page, `${TAKE}|Bag`); await wait(1000); const first = tries(); await wait(4000); is('once with the view, and once more at most for the offer', first >= 1 && first <= 2 && tries() === first, [first, tries()]);
        const counts: number[] = []; for (let n = 0; n < 2; n++) { await away(page); await offered(page, `${TAKE}|Bag`); await wait(600); counts.push(tries() - first); } is('once for each time it is offered', counts.join() === '1,2', counts);
        await settled(); await press(page, button(page, 'offer-take')); await offered(page, 'Bag'); await wait(2000); is('once when it is picked up', tries() === first + 3, tries() - first);
        down = false; await stand(page, BY_OAK); await wait(300); await settled(); await press(page, button(page, 'bag-button')); await settled(); await press(page, button(page, 'bag-stone-does')); await offered(page, `${GO}|${TAKE}|Bag`); is('and once more, which was enough', tries() === first + 4, tries() - first);
        await goes(page, is); is('never again', tries() === first + 4, tries() - first); await leave(page);
      },
    }),
    () => cases(106, 'When the first requests for the map and the objects fail, both come without a reload, wherever the visitor is by then. The map has where they were meanwhile, and what was saved is untouched', comingLate(kit)),
  ];

  const WAYS = '**/space/travel.js', ABOARD = {stone: spot(DECKS.hold), bell: 'bag', acorn: spot(WHEEL)}, ON = MEMENTOS.filter(m => m.home.place === 'cabin' && m.below);
  async function mapRetries(is: Is, options: CarryVisit) {
    const page = await begin(options); await offered(page, `${GO}|${TAKE}|Bag`); await page.waitForSelector('#map-button:not([hidden])'); const was = await saved(page); await settled(); await press(page, button(page, 'map-button'));
    await page.waitForFunction(() => document.querySelector('#toast.show')?.textContent === "The map won't open just now.", null, {timeout: 20000}).catch(() => is('told so', false)); is('no panel', !await open(page, 'map-dialog'));
    is('the objects are still there', await offer(page) === `${GO}|${TAKE}|Bag`, await offer(page)); is('the second time it opens', await mapOpens(page) === 3); is('saved as it was', JSON.stringify(await saved(page)) === JSON.stringify(was)); is('no errors', !page.errors.length, page.errors); await leave(page);
  }
  /** Out of reach of what lies there, and back. */
  async function away(page: VisitPage) { await stand(page, BY_OAK); await offered(page, 'Bag'); await wait(300); await stand(page, OPEN); }
  async function goes(page: VisitPage, is: Is) {
    await settled(); await press(page, button(page, 'offer-go')); await page.waitForFunction(() => window.__space.travel?.state, null, {timeout: 5000}); await page.waitForFunction(() => !window.__space.travel?.state, null, {timeout: 30000});
    const {position} = await at(page), {arrive} = named('stone'); is('they are taken there', Math.hypot(position[0] - arrive.position[0], position[1] - arrive.position[1]) < .5, position); is('no errors', !page.errors.length, page.errors);
  }
  async function mapCleared(page: VisitPage) {
    await settled(); await press(page, button(page, 'map-button')); await page.waitForSelector('#map-picture svg'); await press(page, button(page, 'map-restart')); await settled(); await press(page, button(page, 'map-clear'));
    await page.waitForFunction(() => document.querySelector('#map-said')?.textContent); await page.keyboard.press('Escape');
  }
  async function paintingOnly(page: VisitPage, is: Is, was: unknown) {
    isPainting(is, await painting(page)); await wait(600); is('no Map button', !await shown(page, 'map-button')); is('no Bag', await offer(page) === '', await offer(page)); is('Field notes speak of neither', await notesSay(page) === 'Puzzles are kept separately.', await notesSay(page)); is('no panel of theirs', !await open(page, 'bag-dialog') && !await open(page, 'map-dialog'));
    is('saved as it was', JSON.stringify(await saved(page)) === JSON.stringify(was)); is('no errors', !others(page).length, others(page)); await leave(page);
  }
  async function below(is: Is, options: CarryVisit, those: typeof MEMENTOS) {
    const page = await start({place: HALL, where: undefined, ...options});
    await page.waitForFunction(() => { const inside = window.__space.inside; return !!inside && !inside.pending.length; }, null, {timeout: 60000});
    for (const m of [...those].sort((a, b) => Number(a.home.place === 'treehouse') - Number(b.home.place === 'treehouse'))) {
      const {below} = m; if (!below) continue; const {place, floor = 0, surface, position: [x, y]} = below, from = {position: m.arrive.position}, far = Math.hypot(from.position[0] - x, from.position[1] - y), k = Math.min(1, 1.1 / far);
      const near = [x + (from.position[0] - x) * k, y + (from.position[1] - y) * k], pose = place === 'cabin' ? facing(floor, near, [x, y]) : {place, surface, position: near, yaw: Math.atan2(x - near[0], y - near[1]), pitch: -.8};
      if (place === 'treehouse' && (await at(page)).place !== 'treehouse') await intoOak(page, pose); else await stand(page, pose);
      await offered(page, taking(m.id)).then(() => lying(page)).catch(() => {}); await wait(300); const [told, lies] = await page.evaluate(id => { const v = window.__space.mementos; return [v?.describe(), v?.lying(id)] as const; }, m.id);
      is(`${m.id} is offered`, await offer(page) === taking(m.id), await offer(page)); is(`${m.id} is on the floor`, lies && !lies.on && lies.position.every((v, i) => v === below.position[i]), lies); is(`${m.id} is drawn`, told?.includes(m.name), told);
      if (options.query) await shot(page, `faults-below-${m.id}`);
    }
    is('no errors', !page.errors.length, page.errors); await leave(page);
  }
  async function switchedOff(is: Is, flag: string, leads: MementoId, left: Parameters<typeof spot>[0]) {
    const where = {[leads]: spot(OPEN), glasses: {...spot(left)}, feather: 'bag'}, page = await begin({where, query: `&${flag}=0`}); await offered(page, `${taking(leads)}|Bag`); const was = await saved(page);
    await wait(500); is('no way there', await offer(page) === `${taking(leads)}|Bag`, await offer(page)); is('saved as it was', JSON.stringify(await saved(page)) === JSON.stringify(was)); is('the map lists it', await mapOpens(page) === 3);
    await settled(); await press(page, button(page, 'offer-take')); await offered(page, 'Bag'); const after: {where: Record<string, unknown>} = JSON.parse(await kept(page) ?? '{}');
    is('what lies there is still there', JSON.stringify(after.where.glasses) === JSON.stringify(where.glasses), after); is('and the other is carried', after.where[leads] === 'bag', after); is('no errors', !page.errors.length, page.errors); await leave(page);
  }
  /** The stone is taken, set down elsewhere and used, and the map opens, all without a record. */
  async function carriesOn(page: VisitPage, is: Is) {
    await settled(); await press(page, button(page, 'offer-take')); await offered(page, 'Bag'); await stand(page, BY_OAK); await wait(300); await settled(); await press(page, button(page, 'bag-button')); await settled(); await press(page, button(page, 'bag-stone-does'));
    await offered(page, `${GO}|${TAKE}|Bag`); is('the map opens', await mapOpens(page) >= 1); await settled(); await press(page, button(page, 'offer-go')); await page.waitForFunction(() => !window.__space.travel?.state, null, {timeout: 30000}); await wait(300);
    const {position} = await at(page), {arrive} = named('stone'); is('back by the water', Math.hypot(position[0] - arrive.position[0], position[1] - arrive.position[1]) < .5, position); is('no errors', !page.errors.length, page.errors);
  }
  await Promise.all(parts.map((run, i) => attempt(async () => { await run(); }, `the faults of check ${[...Array.from({length: 14}, (_, n) => 77 + n), 104, 106][i]}`)));
}
