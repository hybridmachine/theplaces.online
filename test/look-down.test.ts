// How the view tips down to what has just been set down: where it looks, and how it gets there.
import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {LOOK, aim, lookDown, shown, type Heading, type Page, type Sight, type Thing} from '../public/space/mementos/look-down.ts';
import {verticalFov} from '../public/space/view-settings.ts';
import {REST} from '../shared/resting.ts';
import {WALK} from '../shared/walker.ts';

const degrees = (n: number) => n * Math.PI / 180, EYE = [4, 1.6, -7];
const box = (left: number, top: number, right: number, bottom: number) => ({left, top, right, bottom});
// The page as it is with both offers up, measured in a browser: whatever is below a part of the caption counts as under it.
const over = (height: number, foot: number[][], head: number[][]) => [...foot.map(([left, top, right]) => box(left, top, right, height)), ...head.map(([left, right, bottom]) => box(left, 0, right, bottom))];
const PAGES = {
  laptop: {width: 1440, height: 900, covered: over(900, [[43, 757, 430], [266, 819, 621], [637, 819, 720], [816, 817, 1397]], [[43, 172, 82], [44, 251, 136], [1168, 1397, 80]])},
  portrait: {width: 390, height: 844, covered: over(844, [[22, 521, 250], [22, 543, 330], [22, 612, 368], [10, 775, 380]], [[22, 142, 70], [23, 224, 113], [215, 368, 68]])},
  landscape: {width: 844, height: 390, covered: over(390, [[43, 199, 330], [262, 243, 617], [629, 243, 712], [220, 307, 801]], [[43, 172, 82], [44, 251, 136], [572, 801, 80]])},
} satisfies Record<string, Page>;
const sizes = Object.entries(PAGES), sightOn = ({width, height}: Page): Sight => ({eye: EYE, fov: verticalFov(width / height)});
/** Something 12 cm across and 10 high, with its light, on the floor so far off and so far to the right of north. */
function lying(far: number, aside = 0, floor = 0): Thing {
  const [x, z] = [EYE[0] + far * Math.sin(aside), EYE[2] - far * Math.cos(aside)], ring = (r: number, y = 0) => Array.from({length: 32}, (_, i) => [x + r * Math.sin(i * Math.PI / 16), floor + y, z - r * Math.cos(i * Math.PI / 16)]);
  return {body: [...ring(.06), ...ring(.06, .1)], light: [...ring(.25), ...ring(.17), ...ring(.08)]};
}
const all = (thing: Thing) => ({body: thing.body.length, light: thing.light.length});
const LEVEL: Heading = {yaw: 0, pitch: 0};
const turned = (a: Heading, b: Heading) => Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));

test('what is shown is what three.js would draw clear of the page', () => {
  const page = PAGES.laptop, sight = sightOn(page), heading = {yaw: .3, pitch: -.7}, camera = new THREE.PerspectiveCamera(sight.fov, page.width / page.height, .1, 100);
  camera.rotation.set(heading.pitch, -heading.yaw, 0, 'YXZ'); camera.position.set(EYE[0], EYE[1], EYE[2]); camera.updateMatrixWorld();
  let some = 0;
  for (let i = 0; i < 400; i++) {
    const p = [EYE[0] + Math.sin(i * 1.7) * 2, i % 7 * .1, EYE[2] - Math.cos(i * 2.3) * 2], v = new THREE.Vector3(...p).project(camera), x = (v.x + 1) / 2 * page.width, y = (1 - v.y) / 2 * page.height;
    const front = new THREE.Vector3(...p).applyMatrix4(camera.matrixWorldInverse).z < -.1, m = LOOK.margin;
    const clear = front && x >= m && x <= page.width - m && y >= m && y <= page.height - m && !page.covered.some(b => x > b.left - m && x < b.right + m && y > b.top - m && y < b.bottom + m);
    assert.equal(shown({body: [p], light: []}, sight, page, heading).body, +clear, `${x} ${y}`); some += +clear;
  }
  assert.ok(some > 40 && some < 360);
});

test('from a level gaze it tips to where the thing and all its light are clear, on every screen', () => {
  for (const [name, page] of sizes) for (const far of [.7, .5]) {
    const thing = lying(far), sight = sightOn(page); assert.ok(shown(thing, sight, page, LEVEL).body < thing.body.length, `${name}: it is out of sight at first`);
    const to = aim(thing, sight, page, LEVEL); assert.ok(to, name); assert.equal(to.yaw, 0, 'and never to the side'); assert.ok(to.pitch < 0 && to.pitch >= -WALK.pitchLimit);
    if (far < .7 && name !== 'laptop') { assert.equal(to.pitch, -WALK.pitchLimit, `${name}: as far down as they can look`); assert.ok(shown(thing, sight, page, to).body > .9 * thing.body.length, name); continue; }
    assert.deepEqual(shown(thing, sight, page, to), all(thing), `${name} ${far}`);
    // No further than it has to.
    const less = shown(thing, sight, page, {...to, pitch: to.pitch + degrees(1.5)}); assert.ok(less.body + less.light < thing.body.length + thing.light.length, `${name}: ${to.pitch}`);
  }
});

test('nothing moves when all of it can already be seen', () => {
  for (const [name, page] of sizes) { const thing = lying(.7), to = aim(thing, sightOn(page), page, LEVEL); assert.ok(to); assert.equal(aim(thing, sightOn(page), page, to), null, name); }
});

test('nor when it can all be seen far to one side, on a very wide screen', () => {
  const page: Page = {width: 4000, height: 800, covered: []}, sight = {eye: EYE, fov: 70}, thing = lying(6, REST.view + .02); assert.deepEqual(shown(thing, sight, page, LEVEL), all(thing));
  assert.equal(aim(thing, sight, page, LEVEL), null);
});

test('it comes up as far as it must for someone looking too far down', () => {
  const page = PAGES.landscape, thing = lying(1.6), from = {yaw: 0, pitch: -1.2}; assert.ok(shown(thing, sightOn(page), page, from).light < thing.light.length);
  const to = aim(thing, sightOn(page), page, from); assert.ok(to && to.pitch > from.pitch); assert.deepEqual(shown(thing, sightOn(page), page, to), all(thing));
});

test('it turns to the side only for what is out of sight there, and no more than it must', () => {
  for (const [name, page] of sizes) for (const aside of [35, -35, 70, -70, 90].map(degrees)) {
    const thing = lying(aside > 1.5 ? .4 : .6, aside), sight = sightOn(page), to = aim(thing, sight, page, LEVEL); assert.ok(to);
    const turn = turned(LEVEL, to); assert.ok(turn * aside >= 0 && Math.abs(turn) < Math.abs(aside), `${name} ${aside}: ${turn}`);
    assert.ok(Math.abs(aside - turn) <= REST.view, `${name}: ahead enough to be offered`); assert.ok(shown(thing, sight, page, to).body === thing.body.length || to.pitch === -WALK.pitchLimit, `${name} ${aside}`);
    if (!turn) continue;
    const less = {...to, yaw: to.yaw - Math.sign(aside) * degrees(1)}, seen = shown(thing, sight, page, less);
    const now = shown(thing, sight, page, to); assert.ok(Math.abs(aside - turned(LEVEL, less)) > LOOK.aside || seen.body < now.body || seen.light < now.light, `${name} ${aside}: it need not turn ${turn}`);
  }
  const page = PAGES.laptop, to = aim(lying(.6, degrees(35)), sightOn(page), page, LEVEL); assert.equal(to?.yaw, 0, 'on a wide screen that is in sight as it is');
  // Across north, from either side of it.
  for (const yaw of [.1, 6.2]) { const to = aim(lying(.6, yaw > 1 ? degrees(60) : degrees(-60)), sightOn(PAGES.portrait), PAGES.portrait, {yaw, pitch: 0}); assert.ok(to && Math.abs(turned({yaw, pitch: 0}, to)) < 1.2 && to.yaw >= 0 && to.yaw < 2 * Math.PI); }
});

test('it never passes the visitor’s own limit, and where all of it won’t fit the thing itself comes first', () => {
  const tiny: Page = {width: 320, height: 240, covered: [box(0, 130, 320, 240), box(0, 0, 320, 50)]}, thing = lying(.7), sight = sightOn(tiny), to = aim(thing, sight, tiny, LEVEL);
  assert.ok(to && Math.abs(to.pitch) <= WALK.pitchLimit); assert.equal(to.yaw, 0, 'a turn would not help');
  const best = shown(thing, sight, tiny, to); assert.ok(best.light < thing.light.length);
  for (let pitch = -WALK.pitchLimit; pitch <= WALK.pitchLimit; pitch += .02) { const other = shown(thing, sight, tiny, {yaw: 0, pitch}); assert.ok(other.body <= best.body, `${pitch}`); }
  // As near their feet as a thing is ever set down, it is as far down as they can look.
  for (const page of [PAGES.portrait, PAGES.landscape]) assert.equal(aim(lying(.35), sightOn(page), page, LEVEL)?.pitch, -WALK.pitchLimit);
  // Hidden whatever they do, it stays as it is.
  assert.equal(aim(thing, sight, {...tiny, covered: [box(0, 0, 320, 240)]}, LEVEL), null);
});

test('a button that comes with what they look at is reckoned with only where they would see that', () => {
  const page = PAGES.laptop, thing = lying(.7), sight = sightOn(page), wide = [box(0, 560, 1440, 900)], plain = aim(thing, sight, page, LEVEL), low = [EYE[0], .9, EYE[2] - 1.2], behind = [EYE[0], .9, EYE[2] + 1.2]; assert.ok(plain);
  assert.deepEqual(aim(thing, sight, {...page, instead: {seeing: behind, covered: wide}}, LEVEL), plain);
  const further = aim(thing, sight, {...page, instead: {seeing: low, covered: wide}}, LEVEL); assert.ok(further && further.pitch < plain.pitch - .2); assert.deepEqual(shown(thing, sight, {...page, covered: wide}, further), all(thing));
});

const quietWarnings = (t: TestContext) => { const warnings: unknown[][] = []; t.mock.method(console, 'warn', (...args: unknown[]) => warnings.push(args)); return warnings; };
/** Someone looking, turned by it in frames of 33 ms. */
function looking({thing = () => lying(.7), page = PAGES.laptop, still = () => false, from = LEVEL, ahead = false}: {thing?: () => Thing | null | undefined; page?: Page; still?: () => boolean; from?: Heading; ahead?: boolean} = {}) {
  let clock = 5000; const at = {...from}, seen: number[] = [], turning = lookDown({thing, sight: () => sightOn(page), page, still, ahead, clock: () => clock});
  const frame = () => { const by = turning(at); clock += 33; if (!by) return false; at.yaw += by[0]; at.pitch += by[1]; seen.push(at.pitch); return true; };
  return {at, seen, frame, wait: (ms: number) => { clock += ms; }, end: () => { let n = 0; while (frame()) assert.ok(++n < 100); return n; }};
}

test('it takes about half a second, slow at both ends, and stays', () => {
  const it = looking(), n = it.end(), to = aim(lying(.7), sightOn(PAGES.laptop), PAGES.laptop, LEVEL); assert.ok(to);
  assert.ok(n * 33 >= 400 && n * 33 <= 650, `${n * 33} ms`); assert.ok(Math.abs(it.at.pitch - to.pitch) < 1e-9);
  const steps = it.seen.map((p, i) => (it.seen[i - 1] ?? 0) - p); assert.ok(steps.every(s => s >= -1e-12), 'never back'); const most = Math.max(...steps);
  assert.ok(steps[1] < most / 2 && steps[steps.length - 1] < most / 2); assert.ok(most < degrees(7), 'nor in a jump');
  assert.equal(it.frame(), false, 'nor again');
});

test('it is there at once with reduced motion or a paused view, also when that comes halfway', () => {
  const to = aim(lying(.7), sightOn(PAGES.laptop), PAGES.laptop, LEVEL); assert.ok(to);
  const still = looking({still: () => true}); assert.equal(still.end(), 1); assert.ok(Math.abs(still.at.pitch - to.pitch) < 1e-9);
  let paused = false; const it = looking({still: () => paused}); for (let i = 0; i < 6; i++) it.frame(); assert.ok(it.at.pitch < 0 && it.at.pitch > to.pitch);
  paused = true; assert.equal(it.end(), 1); assert.ok(Math.abs(it.at.pitch - to.pitch) < 1e-9);
});

test('it waits for the thing to be drawn, and gives up on one that can’t be', () => {
  let thing: Thing | null | undefined = undefined; const it = looking({thing: () => thing});
  for (let i = 0; i < 30; i++) assert.equal(it.frame(), true); assert.deepEqual(it.at, LEVEL); thing = lying(.7); it.end(); assert.ok(it.at.pitch < -.3); assert.ok(it.seen[30] > -.1, 'from the start of its half second');
  const lost = looking({thing: () => null}); assert.equal(lost.end(), 0); assert.deepEqual(lost.at, LEVEL);
});

test('what is put back is looked at only when it is roughly ahead', () => {
  const behind = looking({thing: () => lying(1.2, degrees(100)), ahead: true}); assert.equal(behind.end(), 0); assert.deepEqual(behind.at, LEVEL);
  const beside = looking({thing: () => lying(1.2, degrees(62)), ahead: true}); assert.equal(beside.end(), 0);
  const before = looking({thing: () => lying(1.2, degrees(20)), ahead: true}); before.end(); assert.ok(before.at.pitch < 0);
});

test('if it fails the view stays where it is, with one warning', t => {
  const warnings = quietWarnings(t), it = looking({thing: () => { throw new Error('a broken thing'); }}); assert.equal(it.end(), 0); assert.equal(it.frame(), false); assert.deepEqual(it.at, LEVEL); assert.equal(warnings.length, 1);
  const nowhere = looking({page: {width: NaN, height: 900, covered: []}}); nowhere.end(); assert.ok(Number.isFinite(nowhere.at.pitch) && Number.isFinite(nowhere.at.yaw));
});
