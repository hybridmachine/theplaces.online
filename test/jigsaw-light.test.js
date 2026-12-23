import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LAKESIDE_INTERIOR as I } from '../shared/lakeside-interior.js';
import { LAKESIDE_SPACE } from '../shared/lakeside-space.js';
import { LAKESIDE_DRESSING } from '../shared/lakeside-dressing.js';
import { DESK_AREA } from '../shared/lakeside-puzzles.js';
import { DIALS, createLightField, interiorDials } from '../shared/interior-light.js';
import { viewOpenings } from '../shared/window-views.js';
import { WORLD_DAY, calendar, realTime } from '../shared/world.js';
import { skyLighting } from '../shared/sky.js';
import { skyColours, weatherSky } from '../public/space/sky-dome.js';
import { FLOOR, NEUTRAL, ON_DESK, SettlingLight, luminance, tableLight } from '../public/space/jigsaw/table-light.js';
import { drawTable } from '../public/space/jigsaw/table-draw.js';
import { LAPTOP, context, page } from './jigsaw-page.js';

const STUDY = I.rooms.findIndex(r => r.id === 'study'), HALL = I.rooms.findIndex(r => r.id === 'hall');
const WEATHERS = {clear: {cloud: .1, rain: 0}, cloudy: {cloud: .6, rain: 0}, rain: {cloud: .95, rain: 1}};
const dialsAt = (hour, weather, lamp, day = 172) => {
  const c = calendar(0, realTime(0, day * WORLD_DAY + hour * 3_600_000)), sky = weatherSky(skyColours(c, skyLighting(c, weather).dusk), weather);
  return interiorDials({interior: I, calendar: c, weather, sky, cottage: null, pose: {main: lamp, second: lamp}, now: 0, seconds: 0, motion: false});
};
const every = [];
for (const day of [10, 172]) for (let hour = 0; hour < 24; hour += .5) for (const [name, weather] of Object.entries(WEATHERS)) for (const lamp of [0, .5, 1])
  every.push({what: `day ${day}, ${hour} h, ${name}, lamp ${lamp}`, light: tableLight(dialsAt(hour, weather, lamp, day), STUDY)});
const at = (hour, lamp, weather = WEATHERS.clear) => tableLight(dialsAt(hour, weather, lamp), STUDY);

test('at every hour, in any weather, lamp lit or not, the pieces can be told apart', () => {
  for (const {what, light: {tint, wash, desk}} of every) {
    const l = luminance(tint); assert.ok(l >= .72 - 1e-9 && l <= 1 && l >= FLOOR - 1e-9, `${what}: ${l}`);
    assert.ok(tint.every(v => v > 0 && v <= 1), what); assert.ok(wash >= 0 && wash <= 1, what); assert.ok(desk.every(v => v > 0 && v < 1.5), what);
  }
  assert.ok(Math.min(...every.map(({light}) => luminance(light.tint))) < FLOOR + .01, 'and the darkest is as dark as it may be');
});

test('lamplight is warm, but leaves blue its blue, and the window lights the table by day', () => {
  const warmth = ({tint}) => tint[0] / tint[2], [noon, lit, dark, dusk] = [at(12, 0), at(0, 1), at(0, 0), at(20.2, 0)];
  assert.ok(warmth(lit) > warmth(noon) + .1, `${warmth(lit)} against ${warmth(noon)}`); assert.ok(warmth(lit) < 1.3); assert.ok(warmth(dark) < 1, 'moonlight is cool');
  assert.ok(luminance(noon.tint) > .98); assert.ok(luminance(noon.tint) > luminance(dusk.tint) && luminance(dusk.tint) > luminance(dark.tint)); assert.ok(luminance(lit.tint) > luminance(dark.tint));
  assert.ok(noon.wash > .95 && noon.wash > dusk.wash && dusk.wash > dark.wash);
  assert.ok(luminance(at(12, 0, WEATHERS.rain).tint) < luminance(noon.tint));
});

test('what is said of the desk is what the room paints on it', () => {
  const field = createLightField(I, viewOpenings(I, LAKESIDE_SPACE, LAKESIDE_DRESSING)), sum = {day: 0, lamp: 0, fire: 0, spill: 0}, {centre, size, top} = DESK_AREA; let n = 0;
  for (let i = 0; i <= 12; i++) for (let j = 0; j <= 6; j++, n++) {
    const w = field.weigh(0, [centre[0] + size[0] * (i / 12 - .5), centre[1] + size[1] * (j / 6 - .5), top], [0, 0, 1]);
    assert.equal(w.room, STUDY); assert.ok(w.spillRoom === HALL || !w.spill); for (const k in sum) sum[k] += w[k];
  }
  for (const k in sum) assert.ok(Math.abs(sum[k] / n - ON_DESK[k]) < .002, `${k}: ${sum[k] / n}`);
  assert.equal(ON_DESK.spillRoom, HALL);
});

test('missing or broken dials leave the table as it was painted', () => {
  const good = dialsAt(12, WEATHERS.clear, 0);
  for (const bad of [null, undefined, {}, {...good, day: null}, {...good, day: [NaN, 1, 1]}, {...good, fill: [1, 1]}, {...good, lamps: []}, {...good, fire: Infinity}, {...good, day: [-9, -9, -9]}, {...good, day: [0, 0, 0], fill: [0, 0, 0]}])
    assert.deepEqual(tableLight(bad, STUDY), NEUTRAL);
  const {tint} = tableLight({...good, day: [0, 0, 0], fill: [0, 0, 0], lamps: good.lamps.map(() => DIALS.lamp)}, -1); assert.ok(luminance(tint) >= FLOOR - 1e-9, 'nor is an unknown room black');
});

// The lids stand over the table as elements of the page, words and all under the same light.
test('every word on a lid can be read at every light', () => {
  const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8'), rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lid = css.match(/\.puzzle-lid\{[^}]*\}/)[0], small = css.match(/\.puzzle-name small\{[^}]*color:(#\w{6})/)[1], title = lid.match(/[;{]color:(#\w{6})/)[1], card = lid.match(/linear-gradient\(168deg,[^)]*(#\w{6})\)/)[1];
  const bright = c => luminance(c.map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)), least = {};
  for (const {what, light: {tint}} of every) for (const [name, ink] of Object.entries({title, small})) {
    const [paper, print] = [card, ink].map(hex => bright(rgb(hex).map((v, i) => v * tint[i]))), ratio = (paper + .05) / (print + .05);
    if (!(ratio >= least[name]?.ratio)) least[name] = {ratio, what};
  }
  for (const [name, {ratio, what}] of Object.entries(least)) assert.ok(ratio >= 4.5, `${name}: ${ratio.toFixed(2)} at ${what}`);
});

// ——— Settling ———

const near = (a, b, by = 1e-6) => a.every((v, i) => Math.abs(v - b[i]) <= by);
const DAY = {tint: [1, 1, 1], wash: 1, desk: [1.1, 1.1, 1.1]}, NIGHT = {tint: [.68, .72, .84], wash: .15, desk: [.2, .22, .28]};

test('the light eases to a new one over about two seconds, however the frames fall', () => {
  for (const frame of [8, 16, 33, 90]) {
    const light = new SettlingLight; let now = 0; light.follow(DAY, now); assert.deepEqual(light.tint, DAY.tint, 'the first is simply there');
    let last = light.tint[0];
    const go = ms => { for (const end = now + ms; now < end;) { light.follow(NIGHT, now += frame); assert.ok(light.tint[0] <= last && last - light.tint[0] < .06); last = light.tint[0]; } };
    go(500); assert.ok(light.tint[0] > .75, 'still on the way'); go(2000); assert.ok(near(light.tint, NIGHT.tint, .01)); go(1500); assert.deepEqual(light.tint, NIGHT.tint); assert.equal(light.wash, NIGHT.wash);
  }
});

test('hours away are no more than one frame', () => {
  const light = new SettlingLight; light.follow(DAY, 0); light.follow(NIGHT, 9e6); assert.ok(light.tint[0] > .9 && light.tint[0] < 1);
});

test('it is the desk\'s own while the room shows through, and gets back to that exactly', () => {
  const light = new SettlingLight; light.follow(NIGHT, 0, 0); assert.deepEqual(light.tint, NIGHT.desk); light.follow(DAY, 10, 0); assert.deepEqual(light.tint, DAY.desk);
  light.follow(NIGHT, 20, 0); let now = 20, last = light.tint[0];
  for (let i = 1; i <= 300; i++) { light.follow(NIGHT, now += 16, Math.min(1, i / 20)); assert.ok(light.tint[0] >= last && light.tint[0] - last < .03); last = light.tint[0]; }
  assert.deepEqual(light.tint, NIGHT.tint);
  for (let i = 19; i >= 0; i--) { light.follow(NIGHT, now += 16, i / 20, true); assert.ok(light.tint[0] <= last && last - light.tint[0] < .06); last = light.tint[0]; }
  assert.deepEqual(light.tint, NIGHT.desk);
});

// ——— On the table ———

const COUNTED = ['drawImage', 'fillRect'];
// The same page, counting what each canvas is asked to draw and how it is laid over the rest.
async function lit(options = {}) {
  const it = page({reducedMotion: false, ...options}), open = await it.table.open('first'); assert.ok(open);
  let clock = performance.now() + 10; const now = performance.now; performance.now = () => clock;
  const calls = []; for (const canvas of it.made) spy(canvas);
  const {createElement} = it.document; it.document.createElement = tag => { const node = createElement(tag); if (tag === 'canvas') spy(node); return node; };
  function spy(canvas) { const ctx = canvas.getContext('2d'); for (const name of COUNTED) { const real = ctx[name]; ctx[name] = (...args) => { calls.push({canvas, name, how: ctx.globalCompositeOperation ?? 'source-over', fill: ctx.fillStyle}); return real(...args); }; } }
  const vars = {}; it.root.style.setProperty = (name, value) => { vars[name] = value; };
  const frame = (light, ms = 16) => { clock += ms; calls.length = 0; it.table.render(light); return [...calls]; };
  return {...it, frame, vars, restore: () => { performance.now = now; }};
}

test('a light that has not visibly changed draws nothing, and one that has draws no piece again', async t => {
  const {frame, canvas, vars, table, restore, at: where, clear} = await lit(); t.after(restore); await new Promise(done => setImmediate(done));
  assert.ok(frame(DAY).length > 200); for (let i = 0; i < 5; i++) assert.equal(frame(DAY).length, 0);
  assert.equal(frame({...DAY, tint: [1, .9995, 1]}, 5000).length, 0, 'less than a screen can show'); assert.equal(vars['--light'], 'rgb(255 255 255)');
  const still = {...DAY, tint: [.9, .85, .8]}; frame(still);   // everything on the table is laid by once
  let drew = 0;
  for (let i = 0; i < 400; i++) { const calls = frame(still); if (!calls.length) continue; drew++; assert.ok(calls.every(c => c.canvas === canvas)); assert.deepEqual(calls.map(c => c.name), ['drawImage', 'fillRect']); assert.equal(calls[1].how, 'multiply'); }
  assert.ok(drew > 10); assert.equal(frame(still).length, 0); assert.equal(vars['--light'], 'rgb(230 217 204)');
  // The same while a piece is in the hand: the held one, and what is lying still in one go.
  const [x, y] = where(clear()); canvas.fire('pointerdown', x, y); canvas.fire('pointermove', x + 20, y + 9); frame(still, 500); canvas.fire('pointermove', x + 30, y + 9); frame(still, 500);
  const night = {...DAY, tint: [.7, .72, .8], wash: .2}; for (let i = 0; i < 30; i++) { canvas.fire('pointermove', x + 31 + i, y + 9); assert.ok(frame(night).length <= 4, 'the pieces that lie still are not drawn again'); }
  canvas.fire('pointerup', x + 60, y + 9); assert.ok(frame(night, 500).length > 200); assert.equal(table.puzzle.id, 'first');
});

test('what lay still is laid by again once anything on the table has moved', async t => {
  const {frame, restore, table, canvas, at: where, clear} = await lit(); t.after(restore);
  frame(DAY); frame(NIGHT); frame(NIGHT); table.approach();
  const moves = [() => table.boxesButton && canvas.fire('wheel', 300, 300, {deltaY: -100}), () => { const [x, y] = where(clear()); canvas.fire('pointerdown', x, y); canvas.fire('pointermove', x + 40, y); canvas.fire('pointerup', x + 40, y); }];
  for (const move of moves) { for (let i = 0; i < 6; i++) frame(NIGHT, 100); move(); for (let i = 0; i < 30; i++) frame(NIGHT, 100); const calls = [...Array(8)].flatMap(() => frame(DAY)); assert.ok(calls.length > 200, 'the old table is not shown again'); }
});

test('the light is laid over what is drawn, and brighter than painted is possible', () => {
  const laid = tint => { const ctx = context(), how = []; ctx.fillRect = () => { how.push([ctx.globalCompositeOperation, ctx.fillStyle]); }; drawTable(ctx, {state: null, view: {x: 6e4, y: 3e4, scale: 1}, screen: LAPTOP, light: {tint, wash: 1}}); return how.filter(([op]) => typeof op === 'string' && op !== 'source-over'); };
  assert.deepEqual(laid([1, 1, 1]), []); assert.deepEqual(laid([.5, 1, 1]), [['multiply', 'rgb(128 255 255)']]);
  assert.deepEqual(laid([1.25, 1, .8]), [['multiply', 'rgb(255 255 204)'], ['color-dodge', 'rgb(51 0 0)']]);
});

test('with reduced motion there is no easing on the way in or out', async t => {
  const {frame, vars, table, restore} = await lit({reducedMotion: true}); t.after(restore);
  frame(NIGHT); assert.equal(vars['--light'], 'rgb(173 184 214)'); assert.equal(table.withdraw(), 0); assert.equal(frame(NIGHT).length, 0);
});
