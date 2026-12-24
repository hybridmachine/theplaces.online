import {required} from '../shared/guards.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LAKESIDE_INTERIOR as I } from '../shared/lakeside-interior.ts';
import { LAKESIDE_SPACE } from '../shared/lakeside-space.ts';
import { LAKESIDE_DRESSING } from '../shared/lakeside-dressing.ts';
import { DESK_AREA } from '../shared/lakeside-puzzles.ts';
import { DIALS, createLightField, interiorDials, lightSum } from '../shared/interior-light.ts';
import { viewOpenings } from '../shared/window-views.ts';
import { WORLD_DAY, calendar, realTime } from '../shared/world.ts';
import { skyLighting } from '../shared/sky.ts';
import { skyColours, weatherSky } from '../public/space/sky-dome.ts';
import { FLOOR, NEUTRAL, ON_DESK, SettlingLight, luminance, tableLight } from '../public/space/jigsaw/table-light.ts';
import { drawTable } from '../public/space/jigsaw/table-draw.ts';
import { LAPTOP, context, page } from './jigsaw-page.ts';

const STUDY = I.rooms.findIndex(r => r.id === 'study'), HALL = I.rooms.findIndex(r => r.id === 'hall');
const WEATHERS = {clear: {cloud: .1, rain: 0}, cloudy: {cloud: .6, rain: 0}, rain: {cloud: .95, rain: 1}};
const dialsAt = (hour: number, weather: typeof WEATHERS.clear, lamp: number, day: number = 172) => {
  const c = calendar(0, realTime(0, day * WORLD_DAY + hour * 3_600_000)), sky = weatherSky(skyColours(c, skyLighting(c, weather).dusk), weather);
  return interiorDials({interior: I, calendar: c, weather, sky, cottage: null, pose: {main: lamp, second: lamp}, now: 0, seconds: 0, motion: false});
};
const every: {what:string; light:ReturnType<typeof tableLight>}[] = [];
for (const day of [10, 172]) for (let hour = 0; hour < 24; hour += .5) for (const [name, weather] of Object.entries(WEATHERS)) for (const lamp of [0, .5, 1])
  every.push({what: `day ${day}, ${hour} h, ${name}, lamp ${lamp}`, light: tableLight(dialsAt(hour, weather, lamp, day), STUDY)});
const at = (hour: number, lamp: number, weather = WEATHERS.clear) => tableLight(dialsAt(hour, weather, lamp), STUDY);

test('at every hour, in any weather, lamp lit or not, the pieces can be told apart', () => {
  for (const {what, light: {tint, wash, desk}} of every) {
    const l = luminance(tint); assert.ok(l >= .72 - 1e-9 && l <= 1 && l >= FLOOR - 1e-9, `${what}: ${l}`);
    assert.ok(tint.every(v => v > 0 && v <= 1), what); assert.ok(wash >= 0 && wash <= 1, what); assert.ok(desk.every(v => v > 0 && v < 1.5), what);
  }
  assert.ok(Math.min(...every.map(({light}) => luminance(light.tint))) < FLOOR + .01, 'and the darkest is as dark as it may be');
});

test('the least light was chosen by eye, on the darkest puzzle there is', () => {
  assert.equal(FLOOR, .8, "at .72 nine pieces of The Sealed Sea's dark plinth are hard to tell apart: look at them again before changing this");
});

test('by moonlight what is white still looks white', () => {
  const {tint} = at(0, 0); assert.ok(tint[2] > tint[0]); assert.ok(tint[2] / tint[0] < 1.25, `${tint}`);
});

test('lamplight is warm, but leaves blue its blue, and the window lights the table by day', () => {
  const warmth = ({tint}: {tint:readonly number[]}) => tint[0] / tint[2], [noon, lit, dark, dusk] = [at(12, 0), at(0, 1), at(0, 0), at(20.2, 0)] as const;
  assert.ok(warmth(lit) > warmth(noon) + .1, `${warmth(lit)} against ${warmth(noon)}`); assert.ok(warmth(lit) < 1.3); assert.ok(warmth(dark) < 1, 'moonlight is cool');
  assert.ok(luminance(noon.tint) > .98); assert.ok(luminance(noon.tint) > luminance(dusk.tint) && luminance(dusk.tint) > luminance(dark.tint)); assert.ok(luminance(lit.tint) > luminance(dark.tint));
  assert.ok(noon.wash > .95 && noon.wash > dusk.wash && dusk.wash > dark.wash);
  assert.ok(luminance(at(12, 0, WEATHERS.rain).tint) < luminance(noon.tint));
});

test('what is said of the desk is what the room paints on it', () => {
  const field = createLightField(I, viewOpenings(I, LAKESIDE_SPACE, LAKESIDE_DRESSING)), sum = {day: 0, lamp: 0, fire: 0, spill: 0}, {centre, size, top} = DESK_AREA; let n = 0;
  for (let i = 0; i <= 12; i++) for (let j = 0; j <= 6; j++, n++) {
    const w = field.weigh(0, [centre[0] + size[0] * (i / 12 - .5), centre[1] + size[1] * (j / 6 - .5), top], [0, 0, 1]);
    assert.equal(w.room, STUDY); assert.ok(w.spillRoom === HALL || !w.spill); for (const k of ['day', 'lamp', 'fire', 'spill'] as const) sum[k] += w[k];
  }
  for (const k of ['day', 'lamp', 'fire', 'spill'] as const) assert.ok(Math.abs(sum[k] / n - ON_DESK[k]) < .002, `${k}: ${sum[k] / n}`);
  assert.equal(ON_DESK.spillRoom, HALL);
});

test('the desk is said to be as light as the room shows it', () => {
  // The room multiplies wood by its light and only then turns it into what a screen shows; the table's is already that, and is then multiplied.
  const shown = (v: number) => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055, weights = {...ON_DESK, room: STUDY};
  for (const [hour, lamp] of [[12, 0], [20.2, 0], [0, 1], [0, 0]]) {
    const dials = dialsAt(hour, WEATHERS.clear, lamp), {desk} = tableLight(dials, STUDY);
    for (const wood of [.25, .35, .5]) for (const c of [0, 1, 2]) { const room = shown(wood * lightSum(dials, weights, c)) / shown(wood); assert.ok(Math.abs(desk[c] / room - 1) < .1, `${hour} h, lamp ${lamp}: ${desk[c]} for ${room}`); }
  }
});

test('missing or broken dials leave the table as it was painted', () => {
  const good = dialsAt(12, WEATHERS.clear, 0);
  for (const bad of [null, undefined, {}, {...good, day: null}, {...good, day: [NaN, 1, 1]}, {...good, fill: [1, 1]}, {...good, lamps: []}, {...good, fire: Infinity}, {...good, day: [-9, -9, -9]}, {...good, day: [0, 0, 0], fill: [0, 0, 0]}])
    assert.deepEqual(tableLight(bad, STUDY), NEUTRAL);
  const {tint} = tableLight({...good, day: [0, 0, 0], fill: [0, 0, 0], lamps: good.lamps.map(() => DIALS.lamp)}, -1); assert.ok(luminance(tint) >= FLOOR - 1e-9, 'nor is an unknown room black');
});

// The lids stand over the table as elements of the page, words and all under the same light.
test('every word on a lid can be read at every light', () => {
  const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8'), rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lid = required(css.match(/\.puzzle-lid\{[^}]*\}/), 'match')[0], small = required(css.match(/\.puzzle-name small\{[^}]*color:(#\w{6})/), 'match')[1], title = required(lid.match(/[;{]color:(#\w{6})/), 'match')[1], card = required(lid.match(/linear-gradient\(168deg,[^)]*(#\w{6})\)/), 'match')[1];
  const bright = (c: readonly number[]) => luminance(c.map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)), least: Record<string, {ratio: number; what: string}> = {};
  for (const {what, light: {tint}} of every) for (const [name, ink] of Object.entries({title, small})) {
    const [paper, print] = [card, ink].map(hex => bright(rgb(hex).map((v, i) => v * tint[i]))), ratio = (paper + .05) / (print + .05);
    if (!(ratio >= least[name]?.ratio)) least[name] = {ratio, what};
  }
  for (const [name, {ratio, what}] of Object.entries(least)) assert.ok(ratio >= 4.5, `${name}: ${ratio.toFixed(2)} at ${what}`);
});

// ——— Settling ———

const near = (a: readonly number[], b: readonly number[], by: number = 1e-6) => a.every((v, i) => Math.abs(v - b[i]) <= by);
const DAY = {tint: [1, 1, 1], wash: 1, desk: [1.1, 1.1, 1.1]}, NIGHT = {tint: [.68, .72, .84], wash: .15, desk: [.2, .22, .28]};

test('the light eases to a new one over about two seconds, however the frames fall', () => {
  for (const frame of [8, 16, 33, 90]) {
    const light = new SettlingLight; let now = 0; light.follow(DAY, now); assert.deepEqual(light.tint, DAY.tint, 'the first is simply there');
    let last = light.tint[0];
    const go = (ms: number) => { for (const end = now + ms; now < end;) { light.follow(NIGHT, now += frame); assert.ok(required(light.tint, 'light.tint')[0] <= last && last - required(light.tint, 'light.tint')[0] < .06); last = required(light.tint, 'light.tint')[0]; } };
    go(500); assert.ok(light.tint[0] > .75, 'still on the way'); go(2000); assert.ok(near(light.tint, NIGHT.tint, .01)); go(1500); assert.deepEqual(light.tint, NIGHT.tint); assert.equal(light.wash, NIGHT.wash);
  }
});

test('hours away are no more than one frame', () => {
  const light = new SettlingLight; light.follow(DAY, 0); light.follow(NIGHT, 9e6); assert.ok(required(light.tint, 'light.tint')[0] > .9 && required(light.tint, 'light.tint')[0] < 1);
});

test('it is the desk\'s own while the room shows through, and gets back to that exactly', () => {
  const light = new SettlingLight; light.follow(NIGHT, 0, 0); assert.deepEqual(light.tint, NIGHT.desk); light.follow(DAY, 10, 0); assert.deepEqual(light.tint, DAY.desk);
  light.follow(NIGHT, 20, 0); let now = 20, last = light.tint[0];
  for (let i = 1; i <= 300; i++) { light.follow(NIGHT, now += 16, Math.min(1, i / 20)); assert.ok(light.tint[0] >= last && light.tint[0] - last < .03); last = light.tint[0]; }
  assert.deepEqual(light.tint, NIGHT.tint);
  for (let i = 19; i >= 0; i--) { light.follow(NIGHT, now += 16, i / 20, true); assert.ok(light.tint[0] <= last && last - light.tint[0] < .06); last = light.tint[0]; }
  assert.deepEqual(light.tint, NIGHT.desk);
});

test('a lamp that fades while the visitor stands up is followed without a jump', () => {
  const lamp = [.95, .72, .5], dark = [.2, .22, .28], off = {tint: [.68, .72, .84], wash: .15}, lit = {tint: [1, .85, .7], wash: .15}, mix = (a: readonly number[], b: readonly number[], k: number) => a.map((v, i) => v + (b[i] - v) * k);
  // The lamp goes over 400 ms, starting before, with or during the 320 ms way back; .06 of a level is 15 of 255, a little more than the way back takes at its fastest.
  for (const [from, to, end] of [[lamp, dark, off], [dark, lamp, lit]] as const) for (const late of [-200, 0, 100]) for (const frame of [8, 16]) {
    const light = new SettlingLight, start = from === lamp ? lit : off; let now = 0; light.follow({...start, desk: from}, now);
    const desk = (at: number) => mix(from, to, Math.min(Math.max((at - late) / 400, 0), 1)); let last = light.tint;
    for (let t = frame; t <= 640; t += frame) {
      light.follow({...end, desk: desk(t)}, now += frame, Math.max(0, 1 - t / 320), true);
      const step = Math.max(...required(light.tint, 'light.tint').map((v, i) => Math.abs(v - required(last, 'last')[i]))); assert.ok(step < .06 * frame / 16 + .02, `${step} in one frame at ${t} ms, lamp ${late} ms later`); last = light.tint;
    }
    assert.ok(near(light.tint, to), 'and it arrives as light as the desk');
  }
});

// ——— On the table ———

const COUNTED = ['drawImage', 'fillRect'] as const;
// The same page, counting what each canvas is asked to draw and how it is laid over the rest.
async function lit(options = {}) {
  const it = page({reducedMotion: false, ...options}), open = await it.table.open('first'); assert.ok(open);
  let clock = performance.now() + 10; const now = performance.now; performance.now = () => clock;
  const calls: {canvas:ReturnType<typeof page>["canvas"];name:string;how:string;fill:CanvasRenderingContext2D["fillStyle"]}[] = []; for (const canvas of it.made) spy(canvas);
  const {createElement} = it.document; it.document.createElement = tag => { const node = createElement(tag); if (tag === 'canvas') spy(node); return node; };
  function spy(canvas: ReturnType<typeof page>["canvas"]) { const ctx = canvas.getContext('2d'); for (const name of COUNTED) { const real = ctx[name]; Object.assign(ctx, {[name]: new Proxy(real, {apply(target, receiver, args: unknown[]) { calls.push({canvas, name, how: ctx.globalCompositeOperation ?? 'source-over', fill: ctx.fillStyle}); return Reflect.apply(target, receiver, args); }})}); } }
  const vars: Record<string,string> = {}; it.root.style.setProperty = (name, value) => { vars[name] = value ?? ''; };
  const frame = (light: import('../public/space/jigsaw/types.ts').TableLight, ms: number = 16) => { clock += ms; calls.length = 0; it.table.render(light); return [...calls]; };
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
  canvas.fire('pointerup', x + 60, y + 9); assert.ok(frame(night, 500).length > 200); assert.equal(required(table.puzzle, 'table.puzzle').id, 'first');
});

test('what lay still is laid by again once anything on the table has moved', async t => {
  const {frame, restore, table, canvas, at: where, clear} = await lit(); t.after(restore);
  frame(DAY); frame(NIGHT); frame(NIGHT); table.approach();
  const moves = [() => table.boxesButton && canvas.fire('wheel', 300, 300, {deltaY: -100}), () => { const [x, y] = where(clear()); canvas.fire('pointerdown', x, y); canvas.fire('pointermove', x + 40, y); canvas.fire('pointerup', x + 40, y); }];
  for (const move of moves) { for (let i = 0; i < 6; i++) frame(NIGHT, 100); move(); for (let i = 0; i < 30; i++) frame(NIGHT, 100); const calls = [...Array(8)].flatMap(() => frame(DAY)); assert.ok(calls.length > 200, 'the old table is not shown again'); }
});

test('the light is laid over what is drawn, and brighter than painted is possible', () => {
  const laid = (tint: number[]) => { const ctx = context(), how: [string,CanvasRenderingContext2D["fillStyle"]][] = []; ctx.fillRect = () => { how.push([ctx.globalCompositeOperation, ctx.fillStyle]); }; drawTable(ctx, {state: null, view: {x: 6e4, y: 3e4, scale: 1}, screen: LAPTOP, light: {tint, wash: 1}}); return how.filter(([op]) => typeof op === 'string' && op !== 'source-over'); };
  assert.deepEqual(laid([1, 1, 1]), []); assert.deepEqual(laid([.5, 1, 1]), [['multiply', 'rgb(128 255 255)']]);
  assert.deepEqual(laid([1.25, 1, .8]), [['multiply', 'rgb(255 255 204)'], ['color-dodge', 'rgb(51 0 0)']]);
});

test('the window\'s wash is as strong as the light says', () => {
  const alphas = (wash: number) => { const ctx = context(), stops: string[] = []; ctx.createRadialGradient = () => ({addColorStop: (_, colour) => stops.push(colour)}); drawTable(ctx, {state: null, view: {x: 6e4, y: 3e4, scale: 1}, screen: LAPTOP, light: {tint: [1, 1, 1], wash}}); return stops.map(c => Number(c.match(/\/ ([\d.]+)\)/)?.[1])).filter(Number.isFinite); };
  const [day, night] = [alphas(1), alphas(.15)]; assert.ok(day.length >= 2 && day.every(a => a > 0)); day.forEach((a, i) => assert.ok(Math.abs(night[i] - a * .15) < 1e-6));
});

const multiplied = (calls: ReturnType<Awaited<ReturnType<typeof lit>>['frame']>, canvas: ReturnType<typeof page>["canvas"]) => calls.filter(c => c.canvas === canvas && c.how === 'multiply').map(c => {assert.equal(typeof c.fill, "string"); return String(c.fill);});
test('the table is drawn in the desk\'s light until it is approached, and again once it has been left', async t => {
  const {frame, table, canvas, restore, memory} = await lit(); t.after(restore); memory.open = 'first'; table.showBoxes(); memory.open = 'first'; await table.begin({whole: true});
  let calls = frame(NIGHT); for (let i = 0; i < 40; i++) { const next = frame(NIGHT, 50); if (next.length) calls = next; } assert.deepEqual(multiplied(calls, canvas), ['rgb(51 56 71)']);
  table.approach(); for (let i = 0; i < 150; i++) { const next = frame(NIGHT, 50); if (next.length) calls = next; } assert.deepEqual(multiplied(calls, canvas), ['rgb(173 184 214)']);
  table.withdraw(); const levels: number[] = []; for (let i = 0; i < 30; i++) { const next = frame(NIGHT); if (next.length) levels.push(+required(multiplied(next, canvas)[0].match(/\d+/), 'tint')[0]); }
  assert.equal(levels.at(-1), 51); assert.ok(levels.length > 15); assert.ok(levels.every((v, i) => !i || v <= levels[i - 1] && levels[i - 1] - v < 20), `${levels}`);
});

test('a piece in the hand is in the same light as the rest, which is lit only once', async t => {
  const {frame, canvas, restore, made, at: where, clear} = await lit(); t.after(restore); frame(NIGHT);
  const [x, y] = where(clear()); canvas.fire('pointerdown', x, y); canvas.fire('pointermove', x + 20, y + 9); const calls = frame(NIGHT), kept = required(calls.find(c => c.canvas !== canvas), 'calls entry').canvas;
  assert.ok(made.includes(kept)); assert.deepEqual(multiplied(calls, kept), []); assert.deepEqual(multiplied(calls, canvas), ['rgb(173 184 214)']); assert.equal(required(calls.at(-1), 'at result').how, 'multiply', 'over the piece as well');
});

test('what lay still is laid by again when the window\'s wash has changed', async t => {
  const {frame, restore} = await lit(); t.after(restore); await new Promise(done => setImmediate(done)); const tint = (v: number) => ({tint: [v, v, v], wash: 1, desk: [v, v, v]});
  frame(tint(1)); frame(tint(.9)); assert.ok(frame(tint(.9)).length <= 2);
  assert.ok(frame({...tint(.9), wash: .2}, 100).length > 200, 'the wash lies under the pieces');
  for (let i = 0; i < 60; i++) frame({...tint(.9), wash: .2}, 100);
  assert.ok(frame({...tint(.8), wash: .2}, 100).length > 200, 'and the table as it was before is not shown again');
});

test('the kept picture is noticed when it is wiped, and emptied when it is no longer wanted', async t => {
  const {frame, restore, canvas, document, table, made} = await lit(); t.after(restore); await new Promise(done => setImmediate(done));
  const lay = (tint: number) => { const calls = []; for (let i = 0; i < 20; i++) calls.push(...frame({...DAY, tint: [tint, tint, tint]}, 100)); return calls.find(c => c.canvas !== canvas && c.name === 'fillRect')?.canvas; };
  frame(DAY); const kept = required(lay(.9), 'kept'); assert.ok(kept?.width > 0); assert.equal(frame({...DAY, tint: [.9, .9, .9]}, 100).length, 0);
  kept.fire('contextlost', 0, 0); kept.fire('contextrestored', 0, 0); assert.ok(frame({...DAY, tint: [.9, .9, .9]}).length > 200, 'painted again'); assert.equal(kept.width, 0);
  frame({...DAY, tint: [.9, .9, .9]}); const again = lay(.8); assert.ok(again && again !== kept && again.width > 0);
  for (const hidden of [true, false]) { document.hidden = hidden; document.dispatchEvent(new Event('visibilitychange')); }
  assert.equal(again.width, 0, 'coming back to the page'); frame(DAY); lay(.7);
  table.close(); for (const node of made) assert.ok(!(node.width > 10), 'nothing large is left behind');
});

test('someone who comes back to the table finds the light as it is, not as it was', async t => {
  const {frame, vars, table, restore} = await lit(); t.after(restore); frame(DAY); table.close(); await table.open('first'); frame(NIGHT); assert.equal(vars['--light'], 'rgb(173 184 214)');
});

test('with reduced motion there is no easing on the way in or out', async t => {
  const {frame, vars, table, restore} = await lit({reducedMotion: true}); t.after(restore);
  frame(NIGHT); assert.equal(vars['--light'], 'rgb(173 184 214)'); assert.equal(table.withdraw(), 0); assert.equal(frame(NIGHT).length, 0);
});
// Taken away with display:none, it would begin again each time they got up.
test('the page does not greet someone again as they get up from the desk', () => {
  const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8'), rules = [...css.matchAll(/([^{}]*\.puzzling[^{}]*#welcome[^{}]*)\{([^}]*)\}/g)].map(m => m[2]);
  assert.deepEqual(rules, ['visibility:hidden']);
});
