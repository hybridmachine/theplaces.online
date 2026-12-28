// All twelve objects where they belong and in one other place each, by day, at dusk, at night and in rain, on each tier, for
// check-mementos-browser.ts --homes. What has to be judged by eye goes into contact sheets, one for each tier at home and away: whether each can
// be told for what it is by someone standing over it, and whether its light can be seen.
import sharp from 'sharp';
import type {Page} from 'playwright';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import {MEMENTO_IDS, type MementoId, type Spot} from '../shared/mementos.ts';
import type {Pose} from '../shared/walker.ts';
import {DECKS} from './carry-ship-browser.ts';
import {BOTTLE, BY_OAK, IN_FORK, ON_BRIDGE, ON_CROWN, OPEN, boardHere, carrying, facing, intoCottage, intoOak, lying, spot, stand, yard} from './carry-visitor.ts';
import {lit, wait, type VisitPage} from './puzzle-visitor.ts';
import type {TravelCheck} from './travel-browser.ts';

const LIGHTS = ['day', 'dusk', 'night', 'rain'], TIERS = ['full', 'light', 'plain'], PLACES = ['yard', 'cabin', 'treehouse', 'ship'];
// Every place has three that don't belong there, each on other ground: grass, the path and beneath the oak; a rug, and bare boards on
// both floors; the hall, the bridge and the Crown; and the three decks.
const AWAY: Record<MementoId, Spot> = {
  candlestick: spot(OPEN), compass: spot(yard([5.5, .3], Math.PI / 2)), acorn: spot(BY_OAK),
  stone: spot(facing(0, [2.6, 2.4], [2.6, 3])), boat: spot(facing(0, [4, 8], [4, 9])), seeds: spot(facing(1, [4.8, 9.2], [5.45, 9.45])),
  brush: spot(IN_FORK), rope: spot(ON_BRIDGE), glasses: spot(ON_CROWN), bell: spot(DECKS.hold), feather: spot(DECKS.deck), lantern: spot(DECKS.quarters),
};
const CELL = {width: 400, height: 280}, HEAD = 34, SIDE = 170;
interface Look {id: MementoId; at: Pose & {floor?: number}}

/** Where someone stands who looks at it, with it in the middle of their view. */
function before(from: readonly number[], {place, floor, surface, position, height = 0}: Spot & {height?: number}): Look['at'] {
  const [x, y] = [position[0] - from[0], position[1] - from[1]];
  return {place, ...floor !== undefined && {floor}, ...surface !== undefined && {surface}, position: [...from], yaw: Math.atan2(x, y), pitch: -Math.atan2(1.6 - height, Math.hypot(x, y))};
}
const HOME: Look[] = MEMENTOS.map(({id, home, stand, arrive}) => ({id, at: before((stand ?? arrive).position, home)}));
// As far off as it was when it was set down.
const OTHER: Look[] = MEMENTO_IDS.map(id => { const {position: [x, y], yaw} = AWAY[id]; return {id, at: before([x - .7 * Math.sin(yaw), y - .7 * Math.cos(yaw)], AWAY[id])}; });

/** The thing and its light by themselves, as the picture differs without either: how many dots of it, and how light the thing is and how
 * far from what is behind it. */
const seen = (page: Page, id: MementoId) => page.evaluate(id => {
  const s = window.__space, gl = window.spaceFeature('renderer').getContext(), {width, height} = gl.canvas, [x, y] = window.requireValue(s.mementos?.lying(id), id).position, parts = new Map<string, {off: number; mesh: import('three').Mesh}>();
  for (const root of new Set([s.scene, s.inside?.scene, s.inside?.overlay, s.oakInside?.scene, s.oakInside?.overlay, s.shipPreview?.decks.scene])) root?.traverse(o => {
    if (o.name !== 'memento' && o.name !== 'memento-glow' || !window.isReviewMesh(o)) return;
    o.geometry.computeBoundingSphere(); const {x: a, z: b} = window.requireValue(o.geometry.boundingSphere, id).center, off = Math.hypot(a - x, -b - y); if (off < (parts.get(o.name)?.off ?? 1)) parts.set(o.name, {off, mesh: o});
  });
  const [body, glow] = ['memento', 'memento-glow'].map(name => window.requireValue(parts.get(name), name).mesh);
  const draw = (hidden: import('three').Mesh | null) => { if (hidden) hidden.layers.mask = 0; window.again?.(); const pixels = new Uint8Array(width * height * 4); gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels); if (hidden) hidden.layers.mask = 1; return pixels; };
  const whole = draw(null), without = draw(body), dull = draw(glow); let dots = 0, light = 0, lum = 0, apart = 0;
  for (let i = 0; i < whole.length; i += 4) {
    const [a, c] = [whole, dull].map(p => .2126 * p[i] + .7152 * p[i + 1] + .0722 * p[i + 2]), far = Math.max(...[0, 1, 2].map(k => Math.abs(whole[i + k] - without[i + k])));
    if (far > 8) { dots++; lum += a; apart += far; } if (Math.abs(a - c) > 8) light++;
  }
  return {dots, lum: Math.round(lum / Math.max(1, dots)), apart: Math.round(apart / Math.max(1, dots)), light};
}, id);
/** Lets the picture before them be drawn again. */
const holds = (page: Page) => page.evaluate(async () => { const s = window.__space, render = s.render.bind(s); await new Promise<void>(done => { s.render = (...args) => { window.again = () => { render(...args); }; s.render = render; done(); return render(...args); }; }); });
const text = (words: string, width: number, height: number, size = 17): Buffer => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><text x="12" y="${height / 2 + size / 3}" font-family="Helvetica" font-size="${size}" fill="#f2ead8">${words}</text></svg>`);
const capital = (name: string) => name[0].toUpperCase() + name.slice(1);
/** One row for each object and one column for each light. */
async function sheet(path: string, pictures: Map<string, Buffer>, columns: readonly (readonly [string, string])[]) {
  const parts: {input: Buffer; left: number; top: number}[] = columns.map(([, title], i) => ({input: text(title, CELL.width, HEAD), left: SIDE + i * CELL.width, top: 0}));
  for (const [row, {id, name}] of MEMENTOS.entries()) {
    parts.push({input: text(capital(name), SIDE, CELL.height), left: 0, top: HEAD + row * CELL.height});
    for (const [i, [key]] of columns.entries()) { const input = pictures.get(`${id} ${key}`); if (input) parts.push({input, left: SIDE + i * CELL.width, top: HEAD + row * CELL.height}); }
  }
  await sharp({create: {width: SIDE + columns.length * CELL.width, height: HEAD + MEMENTOS.length * CELL.height, channels: 3, background: '#1d2723'}}).composite(parts).jpeg({quality: 78, mozjpeg: true}).toFile(path);
}

export async function homeChecks(tools: TravelCheck & {dir: string}) {
  const {check, leave, measured, attempt, side, dir} = tools, {start} = carrying(tools), faint: unknown[] = [], wrong: unknown[] = [], numbers: Record<string, unknown> = {}, all = new Map<string, Buffer>();
  const visit = async (tier: string, where: 'home' | 'away') => {
    const pictures = new Map<string, Buffer>(), looks = where === 'home' ? HOME : OTHER, page: VisitPage = await start({tier, place: OPEN, where: where === 'home' ? {} : AWAY});
    await page.evaluate(() => { const [sheet] = document.styleSheets; sheet.insertRule('body.bare :is(.chrome, .topbar, .scene-footer, #ship-actions, #toast) { visibility: hidden !important; }', sheet.cssRules.length); });
    for (const place of PLACES) for (const [i, {id, at}] of looks.filter(look => look.at.place === place).entries()) {
      if (i) await stand(page, at); else if (place === 'cabin') await intoCottage(page, at); else if (place === 'treehouse') await intoOak(page, at); else if (place === 'ship') { await stand(page, BOTTLE); await boardHere(page); }
      await stand(page, at); await page.waitForFunction(id => window.__space.mementos?.offer?.id === id, id, {timeout: 30000}); await lying(page); await wait(500);
      await page.evaluate(() => { document.body.classList.add('bare'); });
      for (const light of LIGHTS) {
        await lit(page, light); await wait(700); await holds(page); const found = await seen(page, id), key = `${id} ${light}`, {width, height} = page.viewportSize() ?? {width: 0, height: 0};
        pictures.set(key, await page.screenshot({clip: {x: (width - CELL.width) / 2, y: (height - CELL.height) / 2, ...CELL}, type: 'png'})); numbers[`${tier} ${where} ${key}`] = found;
        if (found.dots < 300 || found.apart < 40 || found.light < 2500) faint.push([tier, where, key, found]);
      }
      await page.evaluate(() => { document.body.classList.remove('bare'); });
    }
    if (page.errors.length) wrong.push([tier, where, page.errors]); await leave(page);
    await sheet(`${dir}/homes-${tier}-${where}.jpg`, pictures, LIGHTS.map(light => [light, capital(light)])); if (tier === 'full' && where === 'home') for (const [key, picture] of pictures) all.set(key, picture);
  };
  await Promise.all(TIERS.flatMap(tier => (['home', 'away'] as const).map(where => side(() => attempt(async function homes() { await visit(tier, where); })))));
  await sheet(`${dir}/homes-by-day-and-night.jpg`, all, [['day', 'By day'], ['night', 'At night']]); measured.homes = numbers;
  check(101, 'At home and away, by day, at dusk, at night and in rain, on every tier, each object stands out from what it lies on and its light can be seen', Object.keys(numbers).length === MEMENTOS.length * LIGHTS.length * TIERS.length * 2 && !faint.length, faint);
  check(102, 'No errors on the way round them', !wrong.length, wrong);
}
