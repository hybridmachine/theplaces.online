import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {AMID, FAIR, blankLight, bright, chessLight, linear, toBoard, turnStars, windOver, type ChessLight, type Triple} from '../shared/chess-light.ts';
import {BOX} from '../shared/lakeside-chess.ts';
import {pathLightLevel} from '../shared/path-lights.ts';
import {skyBodies} from '../shared/sky.ts';
import {integratedWind} from '../shared/wind.ts';
import {WORLD_DAY, calendar, realTime, viewConditions, weather, type Weather} from '../shared/world.ts';
import {starCatalog} from '../shared/celestial.ts';
import {HOME, clampNest, nestEye, onScreen, slotOf} from '../public/space/chess/camera.ts';
import {LANTERNS, lampOnBoard} from '../public/space/chess/lanterns.ts';
import {PLAIN, paintTextures} from '../public/space/chess/finish.ts';
import {createPieces} from '../public/space/chess/pieces.ts';
import {createIsland} from '../public/space/chess/scene.ts';
import {createSwallow} from '../public/space/chess/swallow.ts';
import {createShine} from '../public/space/chess/weather.ts';
import {chessClouds, share, yardClouds} from './chess-clouds.ts';
import {seen} from './chess-seen.ts';

const at = (day: number, hour: number) => calendar(0, realTime(0, (day + hour / 24) * WORLD_DAY));
const SKIES: Record<string, Pick<Weather, 'cloud' | 'rain' | 'wind'>> = {
  clear: {cloud: 0, rain: 0, wind: .28}, fair: FAIR.weather, broken: {cloud: .45, rain: 0, wind: .1}, dull: {cloud: .62, rain: .02, wind: .4}, rain: {cloud: .79, rain: 1, wind: .53}, 'the rain study': {cloud: .9, rain: .8, wind: .28}
};
// Midsummer and midwinter, the equinoxes, and a whole month of nights, so that every moon has its turn.
const DAYS = [...Array.from({length: 30}, (_, i) => i), 80, 135, 172, 265, 300, 355], HOURS = Array.from({length: 96}, (_, i) => i / 4);
const near = (a: readonly number[], b: readonly number[], by: number, what = '') => { a.forEach((v, i) => { assert.ok(Math.abs(v - b[i]) <= by, `${what} ${a.join()} is not ${b.join()}`); }); };
const degrees = (radians: number) => radians * 180 / Math.PI;

test('a fair afternoon is the one the board was carved in', () => {
  const light = chessLight(at(FAIR.day, FAIR.hour), FAIR.weather), length = Math.hypot(-.6, .74, .36);
  for (const [name, hex] of [['top', 0x3576b0], ['middle', 0xffc07a], ['low', 0x4d9a9c], ['key', 0xffdcaa], ['above', 0xe9e6f2], ['below', 0xa07c58], ['deep', 0x074a60], ['shallow', 0x2ba59f]] as const) near(light[name], linear(hex), 1e-9, name);
  near(light.keyAt, [-.6 / length, .74 / length, .36 / length], .03, 'the light'); assert.ok(Math.abs(light.strength - 3.3) < 1e-9); assert.ok(Math.abs(light.fill - 1.1) < 1e-9); assert.ok(Math.abs(light.swell - 1) < 1e-9);
  assert.equal(light.lanterns, 0); assert.equal(light.rain, 0); assert.equal(light.haze, 330); assert.equal(light.sun, 1);
});

test('the board can be read at every hour, in every season and weather', t => {
  const into = blankLight(), worst: Record<string, {value: number; when: string}> = {}, note = (what: string, value: number, when: string) => { if (!(what in worst) || value < worst[what].value) worst[what] = {value, when}; };
  for (const day of DAYS) for (const hour of HOURS) for (const [sky, w] of Object.entries(SKIES)) {
    const light = chessLight(at(day, hour), w, {into}), when = `day ${day}, ${hour} h, ${sky}`;
    for (const [x, z] of [[-.5, .5], [3.5, 3.5], [-3.5, 1.5]]) {
      const [lightSquare, darkSquare, lightPiece, darkPiece] = (['lightSquare', 'darkSquare', 'lightPiece', 'darkPiece'] as const).map(what => seen(what, light, x, z));
      note('light and dark squares', lightSquare / darkSquare, when); note('light and dark pieces', lightPiece / darkPiece, when); note('a dark piece on a dark square', darkSquare / darkPiece, when);
      note('a light piece on a dark square', lightPiece / darkSquare, when); note('a dark piece on a light square', lightSquare / darkPiece, when); note('the darkest square', darkSquare, when); note('the lightest square, at its dimmest', lightSquare, when);
      assert.ok(lightSquare < .72, `${when}: washed out at ${lightSquare}`);
    }
  }
  for (const [what, {value, when}] of Object.entries(worst)) t.diagnostic(`${what}: at worst ${value.toFixed(3)}, on ${when}`);
  const least = (what: string, value: number) => { assert.ok(worst[what].value >= value, `${what}: ${worst[what].value} on ${worst[what].when}`); };
  for (const what of ['light and dark squares', 'light and dark pieces', 'a light piece on a dark square', 'a dark piece on a light square']) least(what, 3);
  // Navy on sea green, the one pair that darker squares bring together. At its worst it is a midsummer noon, when what is drawn is nearer to 2.9, since
  // a piece is round and catches the sun on its shoulders.
  least('a dark piece on a dark square', 3.4);
  assert.ok(worst['the darkest square'].value >= .07); assert.ok(worst['the lightest square, at its dimmest'].value >= .2);
  });

test('the sky is the one over the cottage', () => {
  const same = (a: Triple, b: Triple) => { near(a, b, 1e-9); };
  for (const [day, hour] of [[135, 15.5], [3, 23], [16, 1], [200, 5], [355, 17]] as const) {
    const c = at(day, hour), light = chessLight(c, SKIES.clear), bodies = skyBodies(c), turned = turnStars(light.sidereal, new Array<number>(9).fill(0));
    same(light.sunAt, toBoard(bodies.sun.direction)); same(light.moonAt, toBoard(bodies.moon.direction)); same(light.sunFrom, toBoard(bodies.sunDirection));
    for (const [i, {rightAscension: a, declination: d}] of starCatalog(617, 320).entries()) {
      const place = [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)], [x, y, z] = [0, 1, 2].map(row => place.reduce((sum, v, column) => sum + v * turned[column * 3 + row], 0));
      near([x, y, z], toBoard(bodies.stars[i].direction), 1e-9, `star ${i}`);
    }
  }
  // North is ahead of light, east at the right hand, and nothing is mirrored.
  assert.ok(toBoard([0, 1, 0])[2] < -.9); assert.ok(toBoard([1, 0, 0])[0] > .9); near(toBoard([0, 0, 1]), [0, 1, 0], 0);
  // While the sky is held for reduced motion it is told when from, and the light goes on.
  const c = at(135, 21), held = chessLight(c, SKIES.clear, {worldMs: at(135, 15.5).total}); same(held.sunAt, toBoard(skyBodies(at(135, 15.5)).sun.direction)); assert.equal(held.lanterns, 1);
});

test('as much of the sky is covered as over the cottage, and as thickly', () => {
  const shine = createShine(THREE), island = createIsland(THREE, {tier: 'light', textures: PLAIN, shine}), hours = Array.from({length: 10}, (_, i) => i * 1700);
  for (const cloud of [0, .1, .18, .28, .45, .62, .79, .9]) for (const rain of cloud > .7 ? [0, 1] : [0]) {
    const light = chessLight(at(135, 15), {cloud, rain, wind: .28}), yard = hours.flatMap(s => yardClouds(cloud, rain, s)), here = hours.flatMap(s => { island.light(light, integratedWind(s)); return chessClouds(shine.uniforms.clouds.value.toArray(), shine.uniforms.cloudDrift.value.toArray()); });
    assert.ok(Math.abs(share(here) - share(yard)) < .06, `at ${cloud}, ${share(here)} of it is covered and ${share(yard)} over the cottage`);
    const [thickest, there] = [here, yard].map(all => all.reduce((most, v) => Math.max(most, v), 0)); assert.ok(Math.abs(thickest - there) < .08, `at ${cloud} the thickest of it is ${thickest}, and ${there} over the cottage`);
  }
  island.dispose();
});

test('the moon glows no more than it is lit, and its disc is as bright as ever', () => {
  const shine = createShine(THREE), of = (hours: number) => { const c = at(0, hours), light = chessLight(c, SKIES.clear), {moon} = skyBodies(c); shine.set(light); return {...moon, disc: shine.uniforms.moonShown.value, glow: shine.uniforms.moonGlow.value}; };
  let least = 1, most = 0; for (let hours = 0; hours < 30 * 24; hours++) { const {illumination, disc, glow} = of(hours); assert.ok(Math.abs(glow - disc * illumination) < 1e-9); if (disc > .9) { least = Math.min(least, glow); most = Math.max(most, glow); } }
  assert.ok(least < .2 && most > .9, `${least} to ${most}`);
});

test('what casts the shadows is where the sun or the moon is, but never so low that a king\'s shadow crosses two squares', () => {
  for (const day of DAYS) for (const hour of HOURS) {
    const c = at(day, hour), light = chessLight(c, SKIES.clear), [x, y, z] = light.keyAt; assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-9);
    if (!light.strength) continue;
    assert.ok(1.5 * Math.hypot(x, z) / y < 2, `${day}, ${hour}`);
    const [sx, sy, sz] = c.light >= .5 ? light.sunAt : light.moonAt; assert.ok(Math.abs(Math.atan2(x * sz - z * sx, x * sx + z * sz)) < 1e-6, 'its bearing is kept'); assert.ok(degrees(Math.asin(y) - Math.asin(sy)) < 42);
  }
});

test('the lanterns are lit with those along the cottage path', () => {
  for (const day of [80, 172, 355]) for (const hour of HOURS) { const c = at(day, hour); assert.equal(chessLight(c, SKIES.fair).lanterns, pathLightLevel(c)); }
  assert.ok(Math.abs(lampOnBoard(0, 0) / Math.PI - AMID) < .02, `${lampOnBoard(0, 0) / Math.PI} falls on the middle`);
});

test('a private light study is seen here as everywhere', () => {
  const now = realTime(0, (140 + 3 / 24) * WORLD_DAY), of = (study: string | null) => { const {calendar: c, weather: w} = viewConditions(0, now, study); return chessLight(c, w); }, live = of(null);
  assert.equal(of('day').lanterns, 0); assert.equal(of('day').strength, 3.3); assert.equal(of('night').lanterns, 1); assert.equal(of('dusk').lanterns > .5, true); assert.equal(of('rain').rain, .8); assert.ok(of('rain').strength < 1.5);
  const [r, , b] = of('dusk').middle, [dr, , db] = of('dawn').middle; assert.ok(r > b * 2 && dr / db < r / b, 'the dawn is rosier and the dusk more golden'); assert.notDeepEqual(of('night'), of('day')); assert.deepEqual(of(null), live);
});

test('nothing jumps as the world goes round', () => {
  const into = blankLight(), keys = ['strength', 'fill', 'lanterns', 'swell', 'rain', 'haze', 'stain', 'cast', 'sun', 'moon', 'glow', 'stars'] as const;
  let last: ChessLight | null = null, most = 0;
  // Two days of the world, a second at a time.
  for (let seconds = 0; seconds < 2 * 86400 / (365 / 30); seconds++) {
    const now = seconds * 1000, {cloud, rain} = weather(0, now), light = structuredClone(chessLight(calendar(0, now), {cloud, rain, wind: windOver(seconds)}, {into}));
    if (last) {
      for (const key of keys) assert.ok(Math.abs(light[key] - last[key]) <= (key === 'haze' ? 2 : key === 'swell' ? .3 : .16), `${key} goes from ${last[key]} to ${light[key]} at ${seconds}`);
      for (const key of ['top', 'middle', 'low', 'lit', 'shade', 'deep', 'shallow', 'onBoard', 'mist'] as const) most = Math.max(most, Math.abs(bright(light[key]) - bright(last[key])));
      // The light may only come from elsewhere while there is none.
      if (Math.hypot(...light.keyAt.map((v, i) => v - (last?.keyAt[i] ?? 0))) > .02) assert.ok(light.strength < .05, `it swings about at ${light.strength}`);
    }
    last = light;
  }
  assert.ok(most < .02, `${most}`);
});

test('nothing that a shader reads jumps when the light passes from the sun to the moon or back', () => {
  const shine = createShine(THREE), island = createIsland(THREE, {tier: 'light', textures: PLAIN, shine}), step = 1 / 30, sun = island.scene.children.find(o => o instanceof THREE.DirectionalLight); assert.ok(sun instanceof THREE.DirectionalLight);
  /** All of it, with the strength of the one light in its direction, which three gives to the shaders itself. */
  const read = (seconds: number) => {
    const now = seconds * 1000, {cloud, rain} = weather(0, now); island.light(chessLight(calendar(0, now), {cloud, rain, wind: windOver(seconds)}), integratedWind(seconds));
    const values: Record<string, number[]> = {sun: sun.position.clone().normalize().multiplyScalar(sun.intensity).toArray()};
    for (const [name, {value}] of Object.entries(shine.uniforms)) values[name] = typeof value === 'number' ? [value] : [...'elements' in value ? value.elements : value.toArray()];
    return values;
  };
  // Mornings and evenings of days on some of which there is a moon to take over from the sun.
  let handovers = 0;
  for (const day of [3, 14, 16, 135, 150]) for (const [from, to] of [[1, 12], [12, 23]]) {
    let a = realTime(0, (day + from / 24) * WORLD_DAY) / 1000, b = realTime(0, (day + to / 24) * WORLD_DAY) / 1000;
    const light = (s: number) => calendar(0, s * 1000).light >= .5, first = light(a); assert.notEqual(first, light(b)); while (b - a > step / 4) { const m = (a + b) / 2; if (light(m) === first) a = m; else b = m; }
    handovers++; let last = read(a - 40 * step);
    for (let i = -39; i <= 40; i++) {
      const next = read(a + i * step);
      for (const [name, values] of Object.entries(next)) for (const [j, v] of values.entries()) { const off = Math.abs(v - last[name][j]), by = name === 'cloudDrift' ? Math.min(off, 1 - off) : off; assert.ok(by < (name === 'swell' ? .02 : .003), `${name} goes from ${last[name][j]} to ${v} on day ${day} at ${from < 12 ? 'dawn' : 'dusk'}`); }
      last = next;
    }
  }
  assert.equal(handovers, 10); island.dispose();
});

test('the wind raises the swell, which follows the gusts in the yard and never the clock', () => {
  const swell = (wind: number) => chessLight(at(135, 12), {...SKIES.clear, wind}).swell; assert.ok(swell(.03) < .6 && swell(.03) > .3); assert.ok(swell(.53) > 1.4 && swell(.53) < 2);
  let sum = 0; for (let s = 0; s < 4000; s++) { assert.ok(Math.abs(windOver(s + .1) - windOver(s)) < .02); sum += windOver(s); } assert.ok(Math.abs(sum / 4000 - .28) < .06, `${sum / 4000}`);
});

test('everything takes its light from the same place, and night costs no new shader', () => {
  const shine = createShine(THREE), textures = {...paintTextures(THREE), letters: new THREE.Texture()}, island = createIsland(THREE, {tier: 'full', textures, shine}), pieces = createPieces(THREE, {textures, shine}), swallow = createSwallow(THREE, {textures, shine});
  island.scene.add(pieces.group, swallow.group);
  const worn = new Set<THREE.Material>(), lights: THREE.Light[] = []; island.scene.traverse(o => { if (o instanceof THREE.Light) lights.push(o); if ((o instanceof THREE.Mesh || o instanceof THREE.Points) && o.material instanceof THREE.Material) worn.add(o.material); });
  let shared = 0;
  for (const material of worn) {
    const {vertexShader, fragmentShader} = THREE.ShaderLib.standard, shader = {uniforms: {} as Record<string, THREE.IUniform>, vertexShader, fragmentShader};
    if (material instanceof THREE.ShaderMaterial) shader.uniforms = material.uniforms; else material.onBeforeCompile(shader as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
    const names = Object.keys(shine.uniforms).filter(name => name in shader.uniforms); if (!names.length) continue;
    shared++; for (const name of names) assert.equal(shader.uniforms[name], (shine.uniforms as Record<string, THREE.IUniform>)[name], name);
  }
  assert.equal(shared, worn.size - 3, 'all but the marks, the arrow and the line of attack');
  assert.equal(lights.length, 2, 'the sun and the sky, and no light for a lantern');
  const state = () => [...worn].map(material => [material.version, material.customProgramCacheKey(), JSON.stringify(material.defines)]), was = state(), before = lights.map(({visible}) => visible);
  const {sky, sun} = {sky: lights.find(o => o instanceof THREE.HemisphereLight), sun: lights.find(o => o instanceof THREE.DirectionalLight)}, day = sun?.intensity;
  for (const [hour, w] of [[12, SKIES.clear], [19.5, SKIES.fair], [1, SKIES.rain]] as const) { const light = chessLight(at(135, hour), w); island.light(light); assert.deepEqual(lights.map(({visible}) => visible), before); assert.equal(sun?.intensity, light.strength); assert.equal(sky?.intensity, light.fill); assert.equal(shine.uniforms.lanterns.value, light.lanterns); }
  assert.notEqual(sun?.intensity, day); assert.equal(chessLight(at(135, 19.5), SKIES.fair).strength, 0, 'one of them had no sun at all'); assert.deepEqual(state(), was); assert.deepEqual(lights.map(({visible}) => visible), before); assert.equal(sun?.castShadow, true);
  swallow.dispose(); pieces.dispose(); island.dispose(); textures.dispose();
});

test('painted shadows lie away from the light, and only where none are cast', () => {
  const shine = createShine(THREE), island = createIsland(THREE, {tier: 'full', textures: PLAIN, shine}), {lean, contact} = shine.uniforms, morning = chessLight(at(135, 9), SKIES.clear), evening = chessLight(at(135, 17), SKIES.clear), dull = chessLight(at(135, 17), SKIES.rain);
  island.light(morning); assert.equal(lean.value.length(), 0); assert.equal(contact.value, .62);
  // Stepping down in the middle of a game takes them up at once.
  island.resize('light'); assert.ok(lean.value.x < -.3, 'to the left in the morning'); island.light(evening); const {x} = lean.value; assert.ok(x > .3); island.light(dull); assert.ok(lean.value.x > 0 && lean.value.x < x * .6, 'and shorter in the rain');
  island.resize('plain'); island.light(evening); assert.equal(lean.value.x, x); island.resize('full'); assert.equal(lean.value.length(), 0); island.dispose();
});

test('no lantern hides a square, a letter or a piece in its slot, nor catches a tap', () => {
  const tops = LANTERNS.flatMap(([x, y, z]) => [[-.1, 0], [.1, 0], [0, -.1], [0, .1]].map(([a, b]): Triple => [x + a, y + .15, z + b]));
  // What must stay in sight, as the corners of the squares, of the letters and of the feet of lost pieces.
  const round = ([x, y, z]: Triple, r: number) => [[-r, -r], [r, -r], [r, r], [-r, r]].map(([a, b]): Triple => [x + a, y, z + b]);
  const shapes = [round([0, 0, 0], 4), ...Array.from({length: 8}, (_, i) => round([i - 3.5, -.026, 4.27], .14)), ...Array.from({length: 8}, (_, i) => round([-4.17, -.026, i - 3.5], .14)), ...[0, 1].flatMap(side => Array.from({length: 16}, (_, i) => round(slotOf(side ? 1 : 0, i), .24)))];
  const inside = (shape: readonly (readonly [number, number])[], [x, y]: readonly [number, number]) => { let sign = 0; for (const [i, [ax, ay]] of shape.entries()) { const [bx, by] = shape[(i + 1) % shape.length], turn = Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax)); if (sign && turn !== sign) return false; sign = turn; } return true; };
  for (const aspect of [1.6, .46]) for (let turn = 0; turn < Math.PI * 2; turn += Math.PI / 12) for (const tilt of [HOME.tilt, 1.2, Math.PI]) {
    const eye = nestEye(clampNest({turn, tilt, zoom: 1}), aspect), drawn = shapes.map(shape => shape.map(point => onScreen(eye, aspect, point)));
    for (const top of tops) { const spot = onScreen(eye, aspect, top); assert.ok(!drawn.some(shape => inside(shape, spot)), `a lantern at ${top.join()} seen from ${degrees(turn)}°, ${tilt}`); }
  }
  const island = createIsland(THREE, {tier: 'light', textures: PLAIN}), ray = new THREE.Raycaster(); island.scene.updateMatrixWorld(true);
  for (const [x, y, z] of LANTERNS) { ray.set(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, y - 5, 0).normalize()); assert.ok(ray.intersectObject(island.scene, true).every(({object}) => !['lanterns', 'glows', 'stars'].includes(object.name))); assert.ok(Math.abs(x) > BOX.x || Math.abs(z) > BOX.z); }
  island.dispose();
});

test('the clouds blow on with the wind, without a seam however old the world is', () => {
  const shine = createShine(THREE), island = createIsland(THREE, {tier: 'light', textures: PLAIN, shine}), light = chessLight(at(135, 12), SKIES.fair), drift = (blown: number) => { island.light(light, blown); return shine.uniforms.cloudDrift.value.toArray(); };
  // The painting of the clouds repeats, so whole turns of it may be left out, and nothing else.
  const start = drift(0), pace = drift(1).map((v, i) => v - start[i]); assert.ok(pace.every(v => v > 0));
  for (const from of [0, 3e7]) for (let s = 0; s < 40000; s += 370) {
    const blown = integratedWind(from + s), told = drift(blown);
    for (const [i, v] of told.entries()) { const off = Math.abs(v - start[i] - pace[i] * blown) % 1; assert.ok(v >= 0 && v < 1); assert.ok(Math.min(off, 1 - off) < 1e-4, `${off} at ${from + s}`); }
  }
  island.dispose();
});
