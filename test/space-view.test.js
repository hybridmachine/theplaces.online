import test from 'node:test';
import assert from 'node:assert/strict';
import {SpaceView, hidingSwitch, interiorSwitch, lightLevels, puzzleSwitch, PUZZLE_KEY, verticalFov} from '../public/space/space-view.js';
import {SHIP_PLAN} from '../public/space/place-memory.js';
import {LAKESIDE_SPACE as S} from '../shared/lakeside-space.js';
import {LAKESIDE_INTERIOR as I, SLICE_4C, SLICE_4D, SLICE_4E, SLICE_4F} from '../shared/lakeside-interior.js';
import {skyColours, weatherSky} from '../public/space/sky-dome.js';
import {PainterlyPass, canPaint} from '../public/space/painterly-pass.js';
import {DIALS, interiorDials} from '../shared/interior-light.js';
import {cottageFixture, createCottageState} from '../shared/cottage.js';
import {pathLightLevel} from '../shared/path-lights.js';
import {viewConditions} from '../shared/world.js';
import {WorldStore} from '../src/store.js';
import {sceneText, SceneDescriber} from '../public/scene-description.js';
import {stepIndoors} from '../shared/walker.js';
import {bareInterior, obstaclesOf, withoutRooms} from '../shared/furniture.js';
import {canStep, floorArea} from '../shared/interior.js';
import {pickDestination} from '../public/space/tap-walk.js';
import {PlaceMemory} from '../public/space/place-memory.js';
import {JIGSAW_KEY, JigsawMemory} from '../public/space/jigsaw/memory.js';
import {PHASES} from '../public/space/jigsaw/seat.js';
import {pack, tipOut, unpack} from '../shared/jigsaw.js';
import {NEUTRAL, luminance, tableLight} from '../public/space/jigsaw/table-light.js';
import {page, store} from './jigsaw-page.js';

const close = (actual, expected, tolerance = 1e-6) => actual.forEach((v, i) => assert.ok(Math.abs(v - expected[i]) <= tolerance, `${actual} ≉ ${expected}`));
const CLEAR = {cloud: .18, rain: 0}, RAIN = {cloud: .9, rain: .8};

test('the live lake description mentions only a furnished Great Fork table', () => {
  const view=Object.assign(Object.create(SpaceView.prototype),{
    state:{place:'treehouse',surface:'02'}, live:['oak-lake'], oakInside:{skipped:[]},
  });
  assert.match(view.oakDescription,/lake beyond the table/);
  view.oakInside.skipped.push('table');
  assert.doesNotMatch(view.oakDescription,/table/);
  assert.match(view.oakDescription,/lake beside the stair/);
});

test('the Great Fork and Nest Hide brighten only the window view and restore yard light on failure', () => {
  const hemisphere={intensity:1.7},direct={intensity:2.3};
  const levels=()=>[hemisphere.intensity,direct.intensity];
  const yard=levels();
  const view={
    hemisphere,direct,camera:{position:{y:5.68}},state:{position:[4,-5.93]},
    oakInside:{setSky(){},setLight({motionSeconds}){assert.equal(motionSeconds,117);return 1;},visible:()=>true},
    oakWindows:{render:levels},budget:{limit:()=>2},checkLight(){},
  };
  const draw=()=>SpaceView.prototype.drawOak.call(view,{light:1},{},CLEAR,117);
  assert.ok(draw().every((x,i)=>x>yard[i]));
  assert.deepEqual(levels(),yard);
  view.camera.position.y=1;
  assert.deepEqual(draw(),yard);
  view.camera.position.y=5.68;
  view.state.position=[18,-6];
  view.oakInside.visible=id=>id==='08';
  assert.ok(draw().every((x,i)=>x>yard[i]));
  assert.deepEqual(levels(),yard);
  view.oakWindows.render=()=>{throw Error('window fixture');};
  assert.throws(draw,/window fixture/);
  assert.deepEqual(levels(),yard);
});

test('the vertical field of view keeps 100° across and never opens past 75°', () => {
  assert.ok(Math.abs(verticalFov(16 / 9) - 67.67) <= .1, String(verticalFov(16 / 9)));
  assert.equal(verticalFov(390 / 844), 75);
  assert.equal(verticalFov(1), 75);
});

test('the clear sky is the day colours by day and the night scaling of them by night', () => {
  const day = [157, 179, 193].map(v => v / 255), horizon = [211, 211, 191].map(v => v / 255), night = [.22, .31, .43];
  const noon = skyColours({light: 1}, 0), midnight = skyColours({light: 0}, 0);
  close(noon.zenith, day); close(noon.horizon, horizon);
  close(midnight.zenith, day.map((v, i) => v * night[i])); close(midnight.horizon, horizon.map((v, i) => v * night[i]));
});

test('cloud dims the sky light as it dims the sun, and leaves the clear day as it was', () => {
  for (const light of [0, .3, .5, .7, 1]) {
    const clear = lightLevels({light}, CLEAR), rain = lightLevels({light}, RAIN);
    assert.ok(rain.hemisphere < clear.hemisphere, `hemisphere at light ${light}`);
    assert.ok(rain.direct < clear.direct || clear.direct === 0, `direct at light ${light}`);
    assert.equal(rain.blend, clear.blend);
  }
  // Clear skies keep today's light: day 1.7 and 2.3 less the thin cloud, night 1.1.
  assert.equal(lightLevels({light: 1}, CLEAR).hemisphere, 1.7);
  assert.equal(lightLevels({light: 0}, CLEAR).hemisphere, 1.1);
  assert.ok(Math.abs(lightLevels({light: 1}, CLEAR).direct - 2.3 * (1 - .18 * .65)) < 1e-9);
  // Cloud dims night and day by the same share, so night keeps its place against day.
  const ratio = light => lightLevels({light}, RAIN).hemisphere / lightLevels({light}, CLEAR).hemisphere;
  assert.ok(Math.abs(ratio(0) - ratio(1)) < 1e-9);
});

test('rain greys the sky colours the far ground fades toward, and clear skies keep them', () => {
  const clear = skyColours({light: 1}, 0);
  close(weatherSky(clear, CLEAR).horizon, clear.horizon); close(weatherSky(clear, CLEAR).zenith, clear.zenith);
  const wet = weatherSky(clear, RAIN);
  for (const key of ['zenith', 'horizon']) wet[key].forEach((v, i) => assert.ok(v < clear[key][i], `${key}[${i}]`));
});

test('thin cloud up to 0.2 lights the yard as clear skies do, and half cloud lies between clear and rain', () => {
  for (const light of [0, .3, .7, 1]) {
    const clear = lightLevels({light}, CLEAR), edge = lightLevels({light}, {cloud: .2, rain: 0}), half = lightLevels({light}, {cloud: .5, rain: 0}), rain = lightLevels({light}, RAIN);
    assert.equal(edge.hemisphere, clear.hemisphere);
    assert.ok(Math.abs(edge.direct - clear.direct) <= 2.3 * .02 * .65 + 1e-12, 'the sun keeps its own thin-cloud shade');
    assert.ok(half.hemisphere < clear.hemisphere && half.hemisphere > rain.hemisphere, `hemisphere at light ${light}`);
    assert.ok(half.direct < clear.direct && half.direct > rain.direct, `direct at light ${light}`);
  }
});

test('the painterly pass needs a context that can render to half-float colour', () => {
  const gl = names => ({getExtension: name => names.includes(name) ? {} : null});
  assert.equal(canPaint(gl(['EXT_color_buffer_float'])), true);
  assert.equal(canPaint(gl(['EXT_color_buffer_half_float'])), true);
  assert.equal(canPaint(gl(['EXT_color_buffer_float', 'EXT_color_buffer_half_float'])), true);
  assert.equal(canPaint(gl(['OES_texture_float_linear', 'WEBGL_lose_context'])), false);
  assert.equal(canPaint(gl([])), false);
  // A context that is already lost answers null for every extension, and one that throws must not break start-up.
  assert.equal(canPaint({getExtension() { throw new Error('lost'); }}), false);
  assert.equal(canPaint(null), false);
});

test('the painterly pass masks the lake in the yard and nothing indoors, where the downstairs floor lies at the water\'s height', async () => {
  const THREE = await import('../public/assets/vendor/three-0.170.0.module.js');
  const drawn = [], renderer = {setRenderTarget() {}, render(scene) { drawn.push(scene); }};
  const pass = new PainterlyPass(THREE, renderer), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const mask = () => pass.canvas.uniforms.waterMask.value;
  assert.match(pass.canvas.fragmentShader, /float water=max\(waterMask,through\)\*land\*/);
  pass.render(scene, camera); assert.equal(mask(), 1);
  pass.render(scene, camera, {water: false}); assert.equal(mask(), 0);
  pass.render(scene, camera, {water: true}); assert.equal(mask(), 1);
  pass.render(scene, camera, {water: false}); pass.render(scene, camera); assert.equal(mask(), 1, 'the yard is masked again by default');
  assert.equal(drawn.filter(x => x === scene).length, 5);
  pass.dispose();
});

test('the painterly pass draws the views after the scene and before the filter, and tells the filter where they lie', async () => {
  const THREE = await import('../public/assets/vendor/three-0.170.0.module.js');
  const order = [], renderer = {setRenderTarget(t) { order.push(['target', t]); }, render(scene) { order.push(['render', scene]); }};
  const pass = new PainterlyPass(THREE, renderer, {stencil: true}), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), u = pass.canvas.uniforms;
  assert.equal(pass.sceneTarget.stencilBuffer, true); assert.equal(pass.sceneTarget.resolveStencilBuffer, false);
  assert.deepEqual([pass.depth.format, pass.depth.type], [THREE.DepthStencilFormat, THREE.UnsignedInt248Type]);
  const eyes = [new THREE.Matrix4().makeTranslation(1, 2, 3), new THREE.Matrix4().makeTranslation(4, 5, 6)];
  const views = {prepared: [{rect: [.1, .2, .3, .4], eye: eyes[0]}, {rect: [0, 0, 1, 1], eye: eyes[1]}], draw(r) { assert.equal(r, renderer); order.push(['views']); }};
  pass.render(scene, camera, {water: false, views});
  assert.deepEqual(order.slice(0, 3), [['target', pass.sceneTarget], ['render', scene], ['views']]);
  assert.equal(order.filter(e => e[0] === 'views').length, 1);
  assert.equal(u.viewCount.value, 2); assert.deepEqual(u.viewRect.value[0].toArray(), [.1, .2, .3, .4]);
  assert.ok(u.viewEye.value[1].equals(eyes[1]));
  assert.match(pass.canvas.fragmentShader, /uniform int viewCount;uniform vec4 viewRect\[3\];uniform mat4 viewEye\[3\];/);
  // Where rectangles overlap, the tighter one is found first: the uniforms are filled smallest first.
  const wide = {rect: [0, 0, 1, 1], eye: eyes[0]}, mid = {rect: [.2, .2, .7, .8], eye: eyes[1]}, tight = {rect: [.4, .4, .5, .5], eye: new THREE.Matrix4()};
  pass.render(scene, camera, {views: {prepared: [wide, mid, tight], draw() {}}});
  assert.deepEqual(u.viewRect.value.map(r => r.toArray()), [tight.rect, mid.rect, wide.rect]);
  assert.ok(u.viewEye.value[2].equals(eyes[0]) && u.viewEye.value[1].equals(eyes[1]));
  // A draw that reports failure drew nothing: the filter is told of no views.
  pass.render(scene, camera, {views: {prepared: [wide], draw: () => false}});
  assert.equal(u.viewCount.value, 0);
  // Without views the filter is told of none, and the pass is as before.
  order.length = 0; pass.render(scene, camera);
  assert.equal(u.viewCount.value, 0); assert.ok(!order.some(e => e[0] === 'views'));
  pass.dispose();
});

test('with something drawn over the views, only that last draw into the scene target resolves its depth', async () => {
  const THREE = await import('../public/assets/vendor/three-0.170.0.module.js');
  const pass = {}, seen = [], renderer = {setRenderTarget() {}, render(scene) { seen.push([scene.name, pass.p.sceneTarget.resolveDepthBuffer]); }};
  pass.p = new PainterlyPass(THREE, renderer, {stencil: true});
  const scene = new THREE.Scene(), yard = new THREE.Scene(), top = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.name = 'rooms'; yard.name = 'yard'; top.name = 'over';
  const views = {prepared: [], draw(r) { r.render(yard); return true; }, over(r) { r.render(top); }};
  pass.p.render(scene, camera, {water: false, views});
  assert.deepEqual(seen.slice(0, 3), [['rooms', false], ['yard', false], ['over', true]]);
  assert.equal(pass.p.sceneTarget.resolveDepthBuffer, true);
  // without an `over`, every draw resolves its depth as before
  seen.length = 0; pass.p.render(scene, camera, {water: false, views: {prepared: [], draw(r) { r.render(yard); }}});
  assert.deepEqual(seen.slice(0, 2), [['rooms', true], ['yard', true]]);
  // a views draw that throws leaves the target resolving its depth
  assert.throws(() => pass.p.render(scene, camera, {views: {prepared: [], draw() { throw new Error('x'); }, over() {}}}));
  assert.equal(pass.p.sceneTarget.resolveDepthBuffer, true);
  pass.p.dispose();
});

test('the painterly pass builds its depth-stencil scene target only when asked; by default its target is the plain one', async () => {
  const THREE = await import('../public/assets/vendor/three-0.170.0.module.js'), renderer = {setRenderTarget() {}, render() {}};
  const plain = new PainterlyPass(THREE, renderer), want = new THREE.DepthTexture(1, 1);
  assert.equal(plain.sceneTarget.stencilBuffer, false); assert.equal(plain.sceneTarget.depthBuffer, true); assert.equal(plain.sceneTarget.samples, 4);
  assert.deepEqual([plain.depth.format, plain.depth.type], [want.format, want.type]);
  assert.equal(plain.sceneTarget.depthTexture, plain.depth);
  const marked = new PainterlyPass(THREE, renderer, {stencil: true});
  assert.equal(marked.sceneTarget.stencilBuffer, true); assert.equal(marked.sceneTarget.resolveStencilBuffer, false);
  assert.deepEqual([marked.depth.format, marked.depth.type], [THREE.DepthStencilFormat, THREE.UnsignedInt248Type]);
  plain.dispose(); marked.dispose();
});

test('the canvas asks for a stencil only with the interior switched on', async () => {
  const asked = [], canvas = {getContext(kind, attributes) { asked.push([kind, attributes]); return null; }};
  for (const interior of [null, I]) {
    const view = {disposed: false, memory: {load: () => null}, space: S, arrival: S.arrival, canvas, interior};
    assert.equal(await SpaceView.prototype.init.call(view), false);
  }
  assert.deepEqual(asked, [['webgl2', {alpha: false, antialias: true, stencil: false, powerPreference: 'low-power'}],
    ['webgl2', {alpha: false, antialias: true, stencil: true, powerPreference: 'low-power'}]]);
});

test('an interior that fails to build is warned of once, keeps the door shut and sets an indoor visitor down at arrival', t => {
  const warnings = []; t.mock.method(console, 'warn', (...args) => warnings.push(args));
  // No art: the build reads the brushwork texture from it and throws.
  const view = {interior: I, art: null, space: S, arrival: S.arrival, inside: null, insideFailed: false,
    state: {place: 'cabin', floor: 1, position: [3, 9], yaw: .4, pitch: .1}};
  SpaceView.prototype.buildInside.call(view);
  assert.equal(view.insideFailed, true); assert.equal(view.inside, null);
  assert.deepEqual(view.state, {place: 'yard', position: [...S.arrival.position], yaw: S.arrival.yaw, pitch: S.arrival.pitch});
  assert.equal(warnings.length, 1);
  assert.doesNotThrow(() => SpaceView.prototype.buildInside.call(view));
  assert.equal(warnings.length, 1, 'a second call stays quiet'); assert.equal(view.inside, null);
});

// ── Walking by the furnished blueprint, or the bare one when the furniture did not build ──
// Walks west along the sofa's line from the room's middle for long enough to reach whatever stops the visitor; returns where it stopped.
const walkWest = view => {
  let s = {place: 'cabin', floor: 0, position: [7, I.furniture.find(f => f.id === 'sofa').at[1]], yaw: 3 * Math.PI / 2, pitch: 0};
  for (let i = 0; i < 400; i++) s = stepIndoors(view.walkPlan, s, {forward: 1}, 1 / 30);
  return s.position[0];
};
test('a furnished view walks by the furnished blueprint, and one whose furniture did not build by the chimney breasts alone', async () => {
  const furnished = await rig(), bare = await rig();
  assert.equal(furnished.view.furnished, true); assert.equal(furnished.view.walkPlan, I);
  const sofa = I.furniture.find(f => f.id === 'sofa'), breast = I.breasts[0];
  assert.ok(walkWest(furnished.view) > sofa.at[0], 'stops at the sofa');
  bare.view.inside.furnished = false;
  assert.equal(bare.view.furnished, false);
  assert.equal(bare.view.walkPlan.furniture.length, 0); assert.equal(bare.view.walkPlan, bare.view.walkPlan, 'made once');
  assert.deepEqual(bare.view.walkPlan.obstacles, I.breasts); assert.equal(bare.view.interior, I, 'the place memory keeps the furnished blueprint');
  const x = walkWest(bare.view);
  assert.ok(x < sofa.at[0] && x >= breast.a[1] - 1e-6, `stops at the chimney breast, at ${x}`);
});

test('a view whose sofa could not be drawn walks through where the sofa stood, and is still stopped by the pieces drawn', async t => {
  const warnings = quietWarnings(t), {view} = await rig(), {buildInterior} = await import('../public/space/interior/index.js');
  const {RECIPES} = await import('../public/space/interior/furniture.js'), THREE = await import('../public/assets/vendor/three-0.170.0.module.js');
  view.inside.dispose();
  view.inside = buildInterior(THREE, {interior: I, art: view.art, openings: view.openings, recipes: {...RECIPES, sofa: () => { throw new Error('a broken sofa'); }}});
  assert.equal(warnings.length, 1); assert.equal(view.furnished, true);
  assert.equal(floorArea(view.walkPlan, 0, [4.95, 3.5]), true, 'the sofa\'s floor is walkable');
  assert.equal(view.walkPlan, view.walkPlan, 'made once');
  for (const id of ['console', 'armchair-front', 'armchair-back']) assert.equal(floorArea(view.walkPlan, 0, I.furniture.find(e => e.id === id).at), false, `${id} still stops the walker`);
  assert.equal(view.interior, I, 'the place memory keeps the furnished blueprint');
});

test('a blueprint from before the furniture (its breasts in its obstacles alone) keeps its chimneys solid in the walk plan', async t => {
  const {furniture, breasts, spots, stairRail, obstacles, ...old} = structuredClone(I), legacy = {...old, obstacles: breasts};
  assert.equal(floorArea(legacy, 0, [.4, 3.5]), false);
  assert.equal(floorArea(bareInterior(legacy), 0, [.4, 3.5]), false, 'bareInterior keeps them');
  quietWarnings(t);
  const {view} = await rig({interior: legacy});
  assert.equal(view.walkPlan, legacy, 'a blueprint that never had furniture is walked as it is');
  assert.equal(floorArea(view.walkPlan, 0, [.4, 3.5]), false, 'inside the living-room chimney');
});

test('a view built from the bare blueprint is not furnished, so its description carries no clause', async () => {
  const {view} = await rig({interior: bareInterior(I)});
  assert.equal(view.furnished, false);
  assert.doesNotMatch(sceneText({world: {epoch: 0, nest: {stage: 'built'}}}, 0, {room: view.room, furnished: view.furnished}).description, /sofa/);
});

// ── The cabin's windows, drawn through SpaceView.render with a recording renderer ──
// A SpaceView without a page: its own render, buildInside and window wiring, with the yard's sky, life and light stubbed, a
// real interior and a real painterly pass (or none, on plain) drawing into a renderer that records what it is asked.
const rig = async ({tier = 'full', stencil = true, extensions = [], interior = I, interiorArt = null, state = {place: 'cabin', floor: 0, position: [4.2, 3], yaw: Math.PI, pitch: 0}, yard = {}, hideUnseen = true} = {}) => {
  const THREE = await import('../public/assets/vendor/three-0.170.0.module.js');
  const {LAKESIDE_DRESSING: D} = await import('../shared/lakeside-dressing.js'), {SCENES} = await import('../shared/world.js');
  const {createViewBudget} = await import('../public/space/view-budget.js');
  const stubArt = () => ({surfaces: {hills: new THREE.Texture()}});   // the rooms paint with the hills' brushwork alone
  const log = [], failing = {yard: false}, stencilState = {locked: false, test: false, func: null};
  const renderer = {log, clippingPlanes: [], autoClear: true, extensions: {has: name => extensions.includes(name)},
    getContext: () => ({isContextLost: () => false, getContextAttributes: () => ({stencil})}),
    setRenderTarget(target) { log.push(['target', target]); },
    render(scene, camera) { log.push(['render', scene, camera, {...stencilState, autoClear: renderer.autoClear}]); if (failing.yard && scene === view.scene) throw new Error('lost'); },
    state: {buffers: {stencil: {setTest(on) { if (!stencilState.locked) stencilState.test = on; log.push(['setTest', on]); }, setMask() {},
      setFunc(f, ref) { stencilState.func = ref; log.push(['setFunc', f, ref]); }, setOp() {}, setLocked(lock) { stencilState.locked = lock; }}}}};
  const view = Object.create(SpaceView.prototype), camera = new THREE.PerspectiveCamera(verticalFov(16 / 9), 16 / 9, .1, 4000);
  camera.rotation.order = 'YXZ';
  const meter = {tier, locked: true, frames: [], frame(t, o) { this.frames.push(o); return tier; }};
  Object.assign(view, {space: S, dressing: D, interior, interiorArt, skyConfig: SCENES[0].sky, art: stubArt(), renderer, camera, check: false, fixture: null, hideUnseen,
    motion: true, frozenMotion: null, lastMotion: null, frozenCelestial: null, lastCelestial: null, celestialStudy: null, shown: true, passage: null,
    disposed: false, failed: false, state: structuredClone(state), door: 0, inside: null, insideFailed: false, views: null, viewsFailed: false, live: [],
    dials: null, dialsFailed: false, lightChecked: false,
    scene: new THREE.Scene(), meter, budget: createViewBudget(), passMode: tier === 'plain' ? 'off' : tier,
    pass: null,
    yard: {cottage: {main: 0, second: 0, open: .6}, shown: true, doorway: [], setSky() {}, setGarden() {}, setCabinShown(s) { this.shown = s; }, setDoorway(level) { this.doorway.push(level); }, ...yard},
    sky: {update: () => ({zenith: [.6, .7, .76], horizon: [.83, .83, .75]}), centreOn() {}},
    life: {frames: [], update(f) { this.frames.push(f); }, aim() {}}});
  view.step = () => {}; view.applyLight = () => {};
  if (tier !== 'plain') view.pass = view.makePass(renderer);   // as build makes it
  view.buildInside();
  // n frames 16 ms apart from `now`, of `snapshot` (by default a world with no cottage), under `study`.
  const frame = (n = 1, {snapshot = {world: {epoch: 0}}, now = 1_000_000, study = null} = {}) => { for (let i = 0; i < n; i++) view.render(snapshot, now + i * 16, study); };
  // The yard scene's draws, and the options the pass was last given.
  const yardDraws = () => log.filter(e => e[0] === 'render' && e[1] === view.scene);
  return {THREE, view, log, renderer, frame, yardDraws, meter, D, failing};
};
const quietWarnings = t => { const warnings = []; t.mock.method(console, 'warn', (...args) => warnings.push(args)); return warnings; };
// A picture an earlier test asked for may give up during this one, and warns too. These are the puzzle's own.
const ofPuzzles = warnings => warnings.filter(([text]) => /puzzle/i.test(text));

test('indoor taps reach the hall runner and doormat through light and shadow, while the sofa blocks the floor', async () => {
  const {THREE, view} = await rig();
  view.canvas = {getBoundingClientRect: () => ({left: 0, top: 0, width: 100, height: 100})};
  view.yard.parts = {};
  function pick(id) {
    const [x, depth] = I.furniture.find(piece => piece.id === id).at;
    view.camera.position.set(x, 1.8, -depth);
    view.camera.lookAt(x, 0, -depth);
    view.camera.updateMatrixWorld();
    view.inside.scene.updateMatrixWorld();
    return pickDestination(view, 50, 50);
  }
  for (const name of ['grounding', 'lamp-light', 'fire-light']) {
    const overlay = new THREE.Group();
    overlay.name = name;
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(35, 35), new THREE.MeshBasicMaterial());
    sheet.rotation.x = -Math.PI / 2;
    sheet.position.set(9, 1.5, -5);
    overlay.add(sheet);
    view.inside.scene.add(overlay);
    for (const id of ['doormat', 'runner']) {
      const hit = pick(id);
      assert.ok(hit?.height > 0 && hit.height < .03, id);
    }
    assert.equal(pick('sofa'), null);
    overlay.removeFromParent();
    sheet.geometry.dispose(); sheet.material.dispose();
  }
  view.canvas.getBoundingClientRect = () => ({width: 0, height: 100});
  assert.equal(pickDestination(view, 50, 50), null);
  view.inside.dispose(); view.inside = null;
  view.canvas.getBoundingClientRect = () => ({width: 100, height: 100});
  assert.equal(pickDestination(view, 50, 50), null);
});

test('outdoors nothing is live and the pass is given no views', async t => {
  const {view, log, frame, yardDraws} = await rig({state: {place: 'yard', position: [...S.arrival.position], yaw: S.arrival.yaw, pitch: S.arrival.pitch}});
  const given = []; const render = view.pass.render.bind(view.pass); view.pass.render = (scene, camera, options) => { given.push(options); render(scene, camera, options); };
  frame(3);
  assert.deepEqual(view.liveViews, []); assert.equal(view.views, null);
  assert.ok(given.every(o => o.water === true && o.views == null));
  assert.equal(yardDraws().length, 3, 'the yard, once a frame');
  assert.ok(!log.some(e => e[0] === 'setFunc'), 'no stencil use');
  assert.ok(view.life.frames.every(f => f.rainAt === null));
});

test('indoors facing the living room window, its pane is live and renders straight to the canvas without PainterlyPass', async () => {
  const {view, frame, yardDraws, log} = await rig();
  frame();
  assert.deepEqual(view.liveViews, ['living']); assert.equal(view.inside.stencilOf('living'), 1);
  const draws = yardDraws();
  assert.equal(draws.length, 1, 'the yard, through the one pane');
  assert.notEqual(draws[0][2], view.camera); assert.deepEqual([draws[0][3].locked, draws[0][3].test, draws[0][3].func], [true, true, 1]);
  // Indoors bypasses PainterlyPass completely: rooms and live window views draw straight to the canvas target (null).
  const roomsAt = log.findIndex(e => e[0] === 'render' && e[1] === view.inside.scene);
  assert.deepEqual(log[roomsAt - 1], ['target', null]);
  assert.ok(!log.some(e => e[0] === 'target' && e[1] === view.pass.sceneTarget), 'PainterlyPass is skipped indoors');
  assert.ok(roomsAt < log.indexOf(draws[0]));
  // The casement follows the world's, and on plain the same pane is live, drawn straight after the rooms.
  assert.ok(Math.abs(view.inside.scene.getObjectByName('casement').rotation.y) > .1);
  const plain = await rig({tier: 'plain'}); plain.frame();
  assert.deepEqual(plain.view.liveViews, ['living']); assert.equal(plain.yardDraws().length, 1);
  const plainLog = plain.log, at = plainLog.findIndex(e => e[0] === 'render' && e[1] === plain.view.inside.scene);
  assert.equal(plainLog.indexOf(plain.yardDraws()[0]), plainLog.findIndex((e, i) => i > at && e[0] === 'render'));
});

test('the rooms\' added light (halos, flames, the fire\'s glow) is drawn over the views straight to the canvas, with no stencil and no clear', async () => {
  const overlaid = ['halos', 'flames', 'fire-glow'];
  // at night (every lamp lit), from the back of the third bedroom looking up at its roof window, the lit lamp's halo in front of the live pane
  const past = {place: 'cabin', floor: 1, position: [14.5, 6.6], yaw: Math.PI, pitch: .3};
  for (const tier of ['full', 'plain']) {
    const {view, frame, log, yardDraws} = await rig({tier, state: past}), {overlay, scene} = view.inside, state = false;
    frame(1, {study: 'night'});
    for (const name of overlaid) { assert.ok(overlay.getObjectByName(name), `${name} in the overlay`); assert.equal(scene.getObjectByName(name), undefined, `${name} not in the rooms`); }
    const rooms = log.findIndex(e => e[0] === 'render' && e[1] === scene), over = log.findIndex(e => e[0] === 'render' && e[1] === overlay);
    const lastYard = yardDraws().length ? log.indexOf(yardDraws().at(-1)) : -1;
    const where = `${tier}, ${state ? 'facing away' : 'facing the window'}`;
    assert.equal(yardDraws().length, state ? 0 : 1, where);
    assert.ok(rooms >= 0 && over > rooms && over > lastYard, `${where}: rooms ${rooms}, last yard ${lastYard}, overlay ${over}`);
    assert.ok(!log.slice(rooms, over).some(e => e[0] === 'target' && e[1] !== null), `${where}: stays on canvas target`);
    assert.deepEqual([log[over][3].test, log[over][3].autoClear], [false, false], `${where}: no stencil test, no clear`);
    assert.equal(log[over][2], view.camera, `${where}: from the visitor's eye`);
    assert.equal(view.renderer.autoClear, true, `${where}: autoClear given back`);
  }
  // Where none of it lies over a live pane it is drawn with the rooms and the overlay is not drawn: facing the window with the lamp and
  // the fire behind, facing the lamp with no pane in sight, and by day with the lamp and the fire out.
  const away = {place: 'cabin', floor: 0, position: [3.8, 1.2], yaw: 0, pitch: .1};
  for (const [pose, study] of [[undefined, 'night'], [away, 'night'], [past, 'day']]) {
    const {view, frame, log} = await rig(pose ? {state: pose} : {}); frame(1, {study});
    assert.ok(!log.some(e => e[0] === 'render' && e[1] === view.inside.overlay), `${study} ${pose?.position}`);
    for (const name of overlaid) assert.ok(view.inside.scene.getObjectByName(name), `${name} with the rooms`);
  }
  // and back to the overlay when it lies over a pane again
  const {view, frame, log} = await rig({state: away}); frame(1, {study: 'night'}); view.state = structuredClone(past); frame(1, {study: 'night'});
  assert.ok(log.some(e => e[0] === 'render' && e[1] === view.inside.overlay)); assert.equal(view.inside.scene.getObjectByName('halos'), undefined);
});

test('render draws indoors through drawIndoors, the one indoor draw the browser checks call too, and its ids are the live ones', async () => {
  const {view, frame, yardDraws} = await rig(), calls = [], draw = view.drawIndoors;
  view.drawIndoors = function (...args) { const ids = draw.apply(this, args); calls.push(ids); return ids; };
  frame(2);
  assert.deepEqual(calls, [['living'], ['living']]); assert.deepEqual(view.liveViews, ['living']); assert.equal(yardDraws().length, 2);
  // With `flat` no pane is live and the yard is not drawn through any.
  assert.deepEqual(draw.call(view, {flat: true}), []); assert.equal(view.inside.stencilOf('living'), 0); assert.equal(yardDraws().length, 2);
});

test('with the door shut the doorway is not drawn through; opening it makes it live', async () => {
  const {view, frame} = await rig({state: {place: 'cabin', floor: 0, position: [9, 2.5], yaw: Math.PI, pitch: 0}});
  frame(); assert.ok(!view.liveViews.includes('door'));
  view.door = 1; frame();
  assert.ok(view.liveViews.includes('door'));
  assert.ok(Math.abs(view.inside.scene.getObjectByName('door-leaf').rotation.y) > 1, 'the leaf stands open');
});

test('no more openings are live than the tier\'s cap and the budget allow', async () => {
  // Just inside the open door, past its leaf, turned towards the stair and looking down: the doorway at the screen's edge, the study
  // window through the hall-study opening and the dining window through the hall-dining one, all on this floor and past its walls.
  // (The only pose with three on this floor on a 0.2 m grid of the hall clear of the open leaf. A roof pane up the well, as the
  // third bedroom's from [9, 6], passes the stairwell rule but stands behind the landing's walls, which that rule does not judge.)
  const hall = {place: 'cabin', floor: 0, position: [8.8, .6], yaw: .916, pitch: -.6};
  const full = await rig({state: hall}); full.view.door = 1; full.frame();
  assert.deepEqual([...full.view.liveViews].sort(), ['dining', 'door', 'study']); assert.equal(full.yardDraws().length, 3);
  const light = await rig({tier: 'light', state: hall}); light.view.door = 1; light.frame();
  assert.equal(light.view.liveViews.length, 2);
  const tight = await rig({state: hall}); tight.view.door = 1; tight.view.budget.limit = () => 1; tight.frame();
  assert.equal(tight.view.liveViews.length, 1); assert.equal(tight.yardDraws().length, 1);
});

test('a context without stencil leaves every pane flat, with one warning and no error per frame', async t => {
  const warnings = quietWarnings(t), {view, frame, yardDraws} = await rig({stencil: false});
  assert.doesNotThrow(() => frame(4));
  assert.equal(warnings.length, 1); assert.match(String(warnings[0][0]), /windows could not be opened/);
  assert.equal(view.viewsFailed, true); assert.deepEqual(view.liveViews, []); assert.equal(yardDraws().length, 0);
  assert.ok(I.windows.every(w => view.inside.stencilOf(w.id) === 0));
  assert.equal(view.pass.canvas.uniforms.viewCount.value, 0);
});

test('the pass only renders the yard and needs no stencil target even with the interior on', async () => {
  const on = await rig(), off = await rig({interior: null, state: {place: 'yard', position: [...S.arrival.position], yaw: S.arrival.yaw, pitch: S.arrival.pitch}});
  assert.equal(on.view.pass.sceneTarget.stencilBuffer, false);
  assert.equal(off.view.pass.sceneTarget.stencilBuffer, false); assert.equal(off.view.pass.depth.format, new on.THREE.DepthTexture(1, 1).format);
  off.frame(2); assert.deepEqual(off.view.liveViews, []);
});

test('a browser with multisampled render-to-texture still opens live panes indoors because indoors draws straight to the canvas', async t => {
  const warnings = quietWarnings(t), {view, frame, yardDraws} = await rig({extensions: ['WEBGL_multisampled_render_to_texture']});
  assert.equal(view.pass.sceneTarget.stencilBuffer, false);
  assert.equal(view.viewsBarred(), false);
  assert.doesNotThrow(() => frame(2));
  assert.equal(warnings.length, 0);
  assert.deepEqual(view.liveViews, ['living']); assert.equal(yardDraws().length, 2);
});

test('prefetchInteriorArt loads lazily, falls back cleanly on failure, and disposes with the view', async t => {
  const warnings = quietWarnings(t), {view, THREE} = await rig();
  let disposed = 0, calls = 0;
  view.interiorArt = null; view.interiorArtLoading = null; view.interiorArtFailed = false;
  view.loadInteriorArtFn = async () => { calls++; return {surfaces: {wood: new THREE.Texture()}, dispose() { disposed++; }}; };
  const loaded = await view.prefetchInteriorArt();
  assert.equal(calls, 1); assert.ok(loaded && view.interiorArt === loaded);
  await view.prefetchInteriorArt();
  assert.equal(calls, 1, 'cached once loaded');
  view.interiorArt.dispose(); view.interiorArt = null;
  assert.equal(disposed, 1);
  // Failure warns once and leaves interiorArtFailed true so the door never stays stuck.
  view.loadInteriorArtFn = async () => { throw new Error('offline'); };
  const failRes = await view.prefetchInteriorArt();
  assert.equal(failRes, null); assert.equal(view.interiorArtFailed, true); assert.equal(warnings.length, 1);
});

test('prefetchExplorerAtlas loads lazily, binds onto inside, falls back cleanly on failure, and disposes with the view', async t => {
  const warnings = quietWarnings(t), {view, THREE} = await rig();
  view.inside.buildRest(1);
  let calls = 0, disposed = 0;
  view.interiorArt = {surfaces: {wood: new THREE.Texture()}, dispose() {}};
  view.interiorArtFailed = false;
  view.explorerAtlas = null; view.explorerAtlasLoading = null; view.explorerAtlasFailed = false;
  view.loadInteriorSurfaceFn = async (_THREE, _renderer, slot) => {
    calls++;
    assert.equal(slot, 'explorer-atlas');
    const tex = new THREE.Texture();
    const origDispose = tex.dispose.bind(tex);
    tex.dispose = () => { disposed++; origDispose(); };
    return tex;
  };
  const tex = await view.prefetchExplorerAtlas();
  assert.equal(calls, 1);
  assert.ok(tex && view.explorerAtlas === tex);
  assert.equal(view.interiorArt.surfaces['explorer-atlas'], tex);
  assert.equal(view.inside.scene.getObjectByName('furniture-sky-room').getObjectByName('furniture-atlas').material.map, tex);
  await view.prefetchExplorerAtlas();
  assert.equal(calls, 1, 'cached once loaded');
  const prevRemove = globalThis.removeEventListener;
  globalThis.removeEventListener = () => {};
  t.after(() => { if (prevRemove === undefined) delete globalThis.removeEventListener; else globalThis.removeEventListener = prevRemove; });
  view.releaseScene(null);
  assert.equal(disposed, 1, 'disposed with releaseScene');
  assert.equal(view.explorerAtlas, null);
  // Failure warns once and leaves explorerAtlasFailed true so upstairs remains usable with flat parchment fallback.
  const {view: failView} = await rig();
  failView.interiorArtFailed = false;
  failView.loadInteriorSurfaceFn = async () => { throw new Error('offline'); };
  const failRes = await failView.prefetchExplorerAtlas();
  assert.equal(failRes, null); assert.equal(failView.explorerAtlasFailed, true); assert.equal(warnings.length, 1);
});

test('a view set-up that throws leaves every pane flat, with one warning', async t => {
  const warnings = quietWarnings(t), {view, frame, yardDraws} = await rig({yard: {setCabinShown: undefined}});
  assert.doesNotThrow(() => frame(3));
  assert.equal(warnings.length, 1); assert.equal(view.viewsFailed, true);
  assert.deepEqual(view.liveViews, []); assert.equal(yardDraws().length, 0);
  assert.ok(I.windows.every(w => view.inside.stencilOf(w.id) === 0));
});

test('more than one live opening holds the tier meter; one does not', async () => {
  const one = await rig(); one.frame();
  assert.deepEqual(one.meter.frames.at(-1), {indoors: true, hold: false});
  const many = await rig({state: {place: 'cabin', floor: 0, position: [9, 6], yaw: Math.PI, pitch: 0}}); many.view.door = 1; many.frame();
  assert.deepEqual(many.meter.frames.at(-1), {indoors: true, hold: true});
  const out = await rig({state: {place: 'yard', position: [...S.arrival.position], yaw: S.arrival.yaw, pitch: S.arrival.pitch}}); out.frame();
  assert.deepEqual(out.meter.frames.at(-1), {indoors: false, hold: false});
});

test('rain is centred on the cabin at its eaves while the visitor is indoors, so it reaches above the roof windows', async () => {
  const {view, frame, THREE, D} = await rig(), {cabinFrame} = await import('../shared/lakeside-dressing.js'), {toThree} = await import('../public/space/geometry.js');
  frame();
  const at = view.life.frames.at(-1).rainAt, want = new THREE.Vector3(...toThree([...S.cabin.center, cabinFrame(S, D).eave]));
  assert.ok(at?.isVector3 && at.distanceTo(want) < 1e-9, String(at?.toArray()));
});

test('a view draw that throws gives the views up for good, with one warning and no error, and the panes go flat', async t => {
  const warnings = quietWarnings(t), {view, frame, failing, yardDraws} = await rig();
  frame(); assert.deepEqual(view.liveViews, ['living']); assert.equal(warnings.length, 0);
  failing.yard = true;
  assert.doesNotThrow(() => frame());
  assert.equal(warnings.length, 1); assert.match(String(warnings[0][0]), /windows could not be opened/); assert.equal(view.viewsFailed, true);
  assert.equal(view.pass.canvas.uniforms.viewCount.value, 0, 'the filter is told of no views that frame');
  const before = yardDraws().length;
  assert.doesNotThrow(() => frame(2));
  assert.equal(warnings.length, 1); assert.deepEqual(view.liveViews, []); assert.equal(yardDraws().length, before);
  assert.ok(I.windows.every(w => view.inside.stencilOf(w.id) === 0) && view.inside.stencilOf('door') === 0);
  // On plain, the same.
  const plain = await rig({tier: 'plain'}); plain.failing.yard = true;
  assert.doesNotThrow(() => plain.frame(2));
  assert.equal(warnings.length, 2); assert.deepEqual(plain.view.liveViews, []);
});

test('a view prepare that throws gives the views up, with one warning, and leaves the panes flat that frame', async t => {
  const warnings = quietWarnings(t), {view, frame, yardDraws} = await rig();
  view.windowViews(); view.views.prepare = () => { throw new Error('bad'); };
  assert.doesNotThrow(() => frame(3));
  assert.equal(warnings.length, 1); assert.equal(view.viewsFailed, true);
  assert.deepEqual(view.liveViews, []); assert.equal(yardDraws().length, 0);
  assert.ok(I.windows.every(w => view.inside.stencilOf(w.id) === 0));
});

// ── The rooms' light, driven by the world each frame ──
const level = (lamps, id) => lamps[I.rooms.findIndex(r => r.id === id)];
// Spies on the rooms' setLight and setFire, passing each on.
const watchRooms = view => {
  const seen = {light: [], fire: []}, {setLight, setFire} = view.inside;
  view.inside.setLight = d => { seen.light.push(d); setLight(d); }; view.inside.setFire = f => { seen.fire.push(f); setFire(f); };
  return seen;
};
const EPOCH = 1_800_000_000_000;
// A world moment in the dead of night (no daylight, the path lights full), and a real world then whose cottage has `rooms` lit since
// long before and its hearth as given.
const midnight = (() => { for (let t = EPOCH; ; t += 600_000) { const {calendar} = viewConditions(EPOCH, t, null); if (calendar.light === 0 && pathLightLevel(calendar) === 1) return t; } })();
const worldAt = (t, rooms, hearth = {on: false, since: EPOCH, lastBurn: null}) => {
  const store = new WorldStore(':memory:', EPOCH);
  try { const snapshot = store.snapshot(t); snapshot.world.cottage = {...createCottageState(EPOCH, EPOCH), rooms, hearth}; return snapshot; } finally { store.close(); }
};

test('indoors each frame the rooms are given the dials and the fire its level', async () => {
  const {view, frame} = await rig(), seen = watchRooms(view), now = 1_000_000;
  frame(3, {now, study: 'night'});
  assert.equal(seen.light.length, 3); assert.equal(seen.fire.length, 3);
  // the dials are interiorDials' own for this frame's world, sky, pose and clock
  const at = now + 32, {calendar, weather} = viewConditions(0, at, 'night');
  const want = interiorDials({interior: I, calendar, weather, sky: {zenith: [.6, .7, .76], horizon: [.83, .83, .75]}, cottage: undefined, pose: cottageFixture('night'),
    now: at, seconds: at / 1000, motion: true, study: 'night'});
  assert.deepEqual(seen.light.at(-1), want); assert.equal(view.dials, seen.light.at(-1));
  assert.deepEqual(seen.fire.at(-1), {fire: want.fire / DIALS.fire, embers: want.embers, seconds: at / 1000, motion: true});
  assert.ok(level(want.lamps, 'living') > 0 && want.fire > 0, 'the night study lights the lamp and the fire');
  // the lit surfaces and the glasses take them
  const lit = view.inside.scene.getObjectByName('walls').material, shader = {uniforms: {}, vertexShader: '', fragmentShader: ''};
  lit.onBeforeCompile(shader); assert.ok(Math.abs(shader.uniforms.fire.value - want.fire) < 1e-12);
});

test('at night with the main room lit, the living room\'s lamp dial is up and the description says so', async () => {
  const snapshot = worldAt(midnight, {main: true, second: false}), {view, frame} = await rig();
  frame(1, {snapshot, now: midnight});
  assert.equal(level(view.dials.lamps, 'living'), DIALS.lamp);
  assert.equal(level(view.dials.lamps, 'study'), 0);
  assert.deepEqual(view.lit, {room: 'living room', lamp: true, fire: 'cold'});
  assert.match(sceneText(snapshot, midnight, {room: view.room, lit: view.lit}).description, /^Inside the cabin, in the living room\. The lamp is lit, and the hearth is cold\. /);
  // with the main room dark, the living room's lamp is out; with the fire lit an hour ago it burns
  const dark = worldAt(midnight, {main: false, second: false}, {on: true, since: midnight - 3_600_000, lastBurn: null}), other = await rig();
  other.frame(1, {snapshot: dark, now: midnight});
  assert.equal(level(other.view.dials.lamps, 'living'), 0);
  assert.deepEqual(other.view.lit, {room: 'living room', lamp: false, fire: 'burning'});
  assert.match(sceneText(dark, midnight, {room: other.view.room, lit: other.view.lit}).description, /The lamp is out, and the fire is burning\. /);
  // in another room nothing is said of the fire; in the yard nothing is lit
  other.view.state = {place: 'cabin', floor: 0, position: [14, 2], yaw: 0, pitch: 0}; other.frame(1, {snapshot: dark, now: midnight});
  assert.deepEqual(other.view.lit, {room: 'study', lamp: false, fire: null});
  other.view.state = {place: 'yard', position: [...S.arrival.position], yaw: 0, pitch: 0}; assert.equal(other.view.lit, null);
});

test('the doorway warms with the hall\'s lamp, and is never touched without the interior', async () => {
  const {view, frame} = await rig();
  frame(2, {study: 'night'});
  assert.equal(view.yard.doorway.length, 2); assert.equal(view.yard.doorway.at(-1), view.dials.doorway);
  assert.equal(view.yard.doorway.at(-1), level(view.dials.lamps, 'hall') / DIALS.lamp); assert.equal(view.yard.doorway.at(-1), 1);
  frame(1, {study: 'day'});
  assert.equal(view.yard.doorway.at(-1), 0, 'by day the hall\'s night lamp is out and the doorway dark');
  const off = await rig({interior: null, state: {place: 'yard', position: [...S.arrival.position], yaw: S.arrival.yaw, pitch: S.arrival.pitch}});
  off.frame(3, {study: 'night'});
  assert.deepEqual(off.view.yard.doorway, []); assert.equal(off.view.dials, null); assert.equal(off.view.lit, null);
});

test('a check fixture can set the hearth and the lamps', async () => {
  const {view, frame} = await rig(), hall = I.rooms.findIndex(r => r.id === 'hall');
  const fixture = {hearth: {fire: 0, embers: .6}, lamps: I.rooms.map((_, i) => i === hall ? 1 : 0)};
  view.fixture = fixture; frame(1, {study: 'night'});
  assert.ok(level(view.dials.lamps, 'living') > 0 && view.dials.fire > 0, 'without ?check a fixture is ignored');
  view.check = true; frame(1, {study: 'night'});
  assert.equal(view.dials.fire, 0); assert.equal(view.dials.embers, .6);
  assert.equal(level(view.dials.lamps, 'living'), 0); assert.equal(level(view.dials.lamps, 'hall'), DIALS.lamp);
  assert.equal(view.yard.doorway.at(-1), 1);
  assert.deepEqual(view.lit, {room: 'living room', lamp: false, fire: 'embers'});
  // each on its own: the hearth alone leaves the lamps to the world
  view.fixture = {hearth: {fire: 1, embers: 1}}; frame(1, {study: 'night'});
  assert.equal(view.dials.fire, DIALS.fire); assert.equal(level(view.dials.lamps, 'living'), DIALS.lamp);
  view.fixture = {hearth: {fire: 0, embers: 0}}; frame(1, {study: 'night'});
  assert.deepEqual(view.lit, {room: 'living room', lamp: true, fire: 'cold'});
});

test('a check fixture that sets the lamps sets the yard\'s cottage windows to the living room\'s and the study\'s levels', async () => {
  const {view, frame} = await rig(), at = id => I.rooms.findIndex(r => r.id === id), lamps = I.rooms.map((r, i) => i === at('living') ? .4 : 0);
  view.check = true; view.fixture = {lamps}; frame(1, {study: 'night'});
  const given = view.life.frames.at(-1).fixture;
  assert.deepEqual(given.cottagePose, {main: .4, second: 0, open: 0}, 'the night study\'s second room is lit, but the fixture has it out');
  assert.equal(given.lamps, lamps);
  // a fixture's own cottage pose is kept; without lamps none is made; without ?check none is given
  view.fixture = {lamps, cottagePose: {main: 1, second: 1, open: 1}}; frame(1, {study: 'night'}); assert.deepEqual(view.life.frames.at(-1).fixture.cottagePose, {main: 1, second: 1, open: 1});
  view.fixture = {hearth: {fire: 1, embers: 1}}; frame(1, {study: 'night'}); assert.equal(view.life.frames.at(-1).fixture.cottagePose, undefined);
  view.check = false; view.fixture = {lamps}; frame(1, {study: 'night'}); assert.equal(view.life.frames.at(-1).fixture, null);
});

test('under reduced motion the fire\'s dial does not change from frame to frame', async () => {
  const moving = await rig(), seenMoving = watchRooms(moving.view);
  moving.frame(6, {study: 'night'});
  assert.ok(new Set(seenMoving.fire.map(f => f.fire)).size > 1, 'with motion the fire flickers');
  const still = await rig(), seen = watchRooms(still.view); still.view.motion = false;
  still.frame(6, {study: 'night'});
  assert.equal(new Set(seen.fire.map(f => f.fire)).size, 1); assert.equal(new Set(seen.light.map(d => d.fire)).size, 1);
  assert.ok(seen.fire.every(f => f.motion === false && f.seconds === seen.fire[0].seconds));
});

test('a dial computation that throws warns once and leaves the rooms as they were', async t => {
  const warnings = quietWarnings(t), {view, frame} = await rig(), seen = watchRooms(view);
  frame(2, {study: 'night'});
  const last = view.dials, doorways = view.yard.doorway.length, lit = view.inside.scene.getObjectByName('walls').material, shader = {uniforms: {}, vertexShader: '', fragmentShader: ''};
  lit.onBeforeCompile(shader); const before = [...shader.uniforms.lamps.value];
  const broken = {world: {epoch: 0, get cottage() { throw new Error('unreadable'); }}};
  assert.doesNotThrow(() => frame(3, {snapshot: broken}));
  assert.equal(warnings.length, 1); assert.match(String(warnings[0][0]), /light could not be worked out/);
  assert.equal(seen.light.length, 2); assert.equal(seen.fire.length, 2); assert.equal(view.yard.doorway.length, doorways);
  assert.deepEqual([...shader.uniforms.lamps.value], before); assert.equal(view.dials, last);
  // given up for good: a readable world later changes nothing and warns no more
  assert.doesNotThrow(() => frame(2, {study: 'day'}));
  assert.equal(seen.light.length, 2); assert.equal(warnings.length, 1);
});

test('outdoors with the interior on, the rooms are not touched but the doorway is', async () => {
  const {view, frame} = await rig({state: {place: 'yard', position: [...S.arrival.position], yaw: S.arrival.yaw, pitch: S.arrival.pitch}});
  assert.ok(view.inside, 'the rooms are built');
  const seen = watchRooms(view);
  frame(3, {study: 'night'});
  assert.equal(seen.light.length, 0); assert.equal(seen.fire.length, 0);
  assert.deepEqual(view.yard.doorway, [1, 1, 1]);
  assert.equal(view.lit, null);
});

test('a lit program that fails to compile at the first indoor draw falls back to the flat light, with one warning', async t => {
  const warnings = quietWarnings(t), {view, frame, renderer} = await rig(), seen = watchRooms(view);
  // before any program is known nothing is decided
  frame(1, {study: 'night'}); assert.equal(view.inside.lit, true); assert.equal(view.lightChecked, false);
  renderer.info = {programs: [{cacheKey: 'basic,yard', diagnostics: {runnable: true}}, {cacheKey: `basic,x,interior-light-${I.rooms.length}`, diagnostics: {runnable: false, programLog: 'bad'}}]};
  frame(1, {study: 'night'});
  assert.equal(warnings.length, 1); assert.equal(warnings[0][0], "The cabin's light could not be set up; its rooms stay evenly lit.");
  assert.equal(view.inside.lit, false);
  let hemispheres = 0; view.inside.scene.traverse(o => { if (o.isHemisphereLight) hemispheres++; });
  assert.equal(hemispheres, 1);
  for (const name of ['floors', 'ceilings', 'walls', 'stair', 'frames', 'casement', 'door-leaf', 'breast', 'slab', 'mantel', 'breast-upper', 'ironwork'])
    assert.ok(view.inside.scene.getObjectByName(name).material.isMeshLambertMaterial, name);
  assert.ok(view.inside.scene.getObjectByName('casement').material.stencilWrite);
  // the glasses and the fire carry on, and nothing more is warned of
  assert.doesNotThrow(() => frame(3, {study: 'night'}));
  assert.equal(warnings.length, 1); assert.equal(seen.light.length, 5); assert.equal(seen.fire.length, 5);
  assert.ok((view.inside.overlay.getObjectByName('flames') ?? view.inside.scene.getObjectByName('flames')).visible);
  // a program that compiled keeps the rooms lit, while a newly compiled finish program that fails later still triggers fallback
  const good = await rig(); good.renderer.info = {programs: [{cacheKey: `basic,x,interior-light-${I.rooms.length}`}]}; good.frame(2);
  assert.equal(good.view.inside.lit, true); assert.equal(good.view.lightChecked, true); assert.equal(warnings.length, 1);
  good.renderer.info.programs.push({cacheKey: `basic,x,interior-light-${I.rooms.length}-sheen-0.380-48.0-0.00`, diagnostics: {runnable: false, programLog: 'porcelain bad'}});
  good.frame(1, {study: 'night'});
  assert.equal(good.view.inside.lit, false, 'late-compiling failing sheen finish must trigger fallback');
  assert.equal(warnings.length, 2);
  good.frame(2, {study: 'night'});
  assert.equal(warnings.length, 2, 'fallback warns only once');
});

test('a lamp counts as lit above 0.15 of full, so the hall\'s night lamp burning low is lit', async () => {
  const {view, frame} = await rig({state: {place: 'cabin', floor: 0, position: [9, 3], yaw: 0, pitch: 0}}), at = level => I.rooms.map(r => r.id === 'hall' ? level : 0);
  view.check = true;
  view.fixture = {lamps: at(DIALS.hallLow)}; frame(1, {study: 'night'}); assert.equal(view.lit.lamp, true);
  view.fixture = {lamps: at(.1)}; frame(1, {study: 'night'}); assert.equal(view.lit.lamp, false);
});

test('the fire\'s flicker does not flip the description between burning and embers', async () => {
  // a fire just lit, its level a hair above the burning mark and rising: with the flicker its light crosses the mark from frame to frame
  const snapshot = worldAt(midnight, {main: false, second: false}, {on: true, since: midnight - DIALS.fireRise * .051, lastBurn: null});
  const {view, frame} = await rig(), seen = new Set();
  // the same world moment each frame, the flicker's clock moved on by shifting the epoch it counts from
  for (let k = 0; k < 60; k++) { frame(1, {snapshot: {...snapshot, world: {...snapshot.world, epoch: EPOCH - k * 137}}, now: midnight}); seen.add(view.lit.fire); }
  assert.deepEqual([...seen], ['burning']);
});

// ── Furniture queue driven from SpaceView (Task 5) ──
const doorRig = async ({motion = true, interior = I, start = null} = {}) => {
  const {createPassage} = await import('../public/space/passage.js');
  const {doorPosition} = await import('../shared/lakeside-dressing.js');
  const {doorOutward} = await import('../shared/threshold.js');
  const out = doorOutward(S), [dx, dy] = doorPosition(S, (await import('../shared/lakeside-dressing.js')).LAKESIDE_DRESSING);
  const atDoor = start ?? {place: 'yard', position: [dx + out[0] * .6, dy + out[1] * .6], yaw: Math.atan2(-out[0], -out[1]), pitch: 0};
  const base = await rig({interior, state: atDoor});
  const {view, D} = base;
  // Reset inside so the test drives buildInside from step() (unless starting indoors).
  if (atDoor.place === 'yard') { view.inside?.dispose(); view.inside = null; }
  view.motion = motion;
  view.passage = createPassage({space: S, dressing: D, interior, motion: () => view.motion});
  view.canvas = {style: {opacity: '1'}};
  view.yard.setDoor = () => {};
  view.look = [0, 0]; view.looked = false; view.glideFrom = null; view.lastStep = null;
  view.memory = {note() {}};
  const input = {forward: 0, strafe: 0, turn: 0, tilt: 0, fast: false};
  view.keys = {input: () => ({...input}), moving: () => input.forward !== 0 || input.strafe !== 0};
  view.step = SpaceView.prototype.step;
  return {...base, input};
};

test('after the door is wanted, each later frame builds one queued room, the first frame none', async t => {
  let clock = 1000;
  t.mock.method(performance, 'now', () => clock);
  const {view, frame} = await doorRig();
  assert.equal(view.inside, null);
  const allQ = [...I.furnishLater, ...(I.furnishUpper ?? [])];
  frame(1); // frame 1: door wanted -> buildInside() runs, no queued room built on this frame
  assert.ok(view.inside);
  assert.deepEqual(view.inside.pending, allQ);
  assert.equal(view.inside.pieceBox('kitchen-table'), null);
  clock += 33;
  frame(1); // frame 2: builds kitchen
  assert.deepEqual(view.inside.pending, allQ.slice(1));
  assert.ok(view.inside.pieceBox('kitchen-table'));
  assert.equal(view.inside.pieceBox('dining-table'), null);
  for (let i = 1; i < allQ.length; i++) { clock += 33; frame(1); }
  assert.deepEqual(view.inside.pending, []);
  assert.ok(view.inside.pieceBox('dining-table'));
  view.inside.dispose();
});

test('the visitor handed indoors with rooms still queued finds every room built before that frame is drawn', async t => {
  let clock = 1000;
  t.mock.method(performance, 'now', () => clock);
  const {view, frame, input} = await doorRig({motion: true});
  const drawnPending = [];
  const origDraw = view.drawIndoors;
  view.drawIndoors = function (...args) {
    drawnPending.push({pending0: [...this.inside.pendingFor(0)], rooms: [...this.inside.furnishedRooms]});
    return origDraw.apply(this, args);
  };
  const allQ = [...I.furnishLater, ...(I.furnishUpper ?? [])];
  input.forward = 1;
  frame(1); // t=1000: buildInside(), pending=all queued rooms
  assert.deepEqual(view.inside.pending, allQ);
  clock = 2000; // slow frame: door swings fully open and fade starts; buildNext builds kitchen
  frame(1);
  assert.equal(view.state.place, 'yard');
  assert.deepEqual(view.inside.pending, allQ.slice(1));
  clock = 2500; // fade midpoint reached while rooms are still queued -> hands visitor indoors and drains floor 0 before drawIndoors
  frame(1);
  assert.equal(view.state.place, 'cabin');
  assert.equal(drawnPending.length, 1);
  assert.deepEqual(drawnPending[0].pending0, []);
  for (const r of I.furnishLater) assert.ok(drawnPending[0].rooms.includes(r), r);
  view.inside.dispose();
});

test('the same with reduced motion', async t => {
  let clock = 1000;
  t.mock.method(performance, 'now', () => clock);
  const {view, frame, input} = await doorRig({motion: false});
  const drawnPending = [];
  const origDraw = view.drawIndoors;
  view.drawIndoors = function (...args) {
    drawnPending.push({pending0: [...this.inside.pendingFor(0)], rooms: [...this.inside.furnishedRooms]});
    return origDraw.apply(this, args);
  };
  const allQ = [...I.furnishLater, ...(I.furnishUpper ?? [])];
  input.forward = 1;
  frame(1); // t=1000: buildInside(), pending=all queued rooms
  assert.deepEqual(view.inside.pending, allQ);
  clock = 2000; // door opens to 1 and reduced-motion cut moves visitor indoors immediately with rooms still queued
  frame(1);
  assert.equal(view.state.place, 'cabin');
  assert.equal(drawnPending.length, 1);
  assert.deepEqual(drawnPending[0].pending0, []);
  for (const r of I.furnishLater) assert.ok(drawnPending[0].rooms.includes(r), r);
  view.inside.dispose();
});

test('a view that starts in the cabin has every room built at once', async () => {
  const {view} = await rig({state: {place: 'cabin', floor: 0, position: [4.4, 10.9], yaw: 0, pitch: 0}});
  assert.deepEqual(view.inside.pendingFor(0), []);
  assert.ok(view.inside.pieceBox('kitchen-table'));
  assert.ok(view.inside.pieceBox('dining-table'));
  assert.equal(view.furnished, true);
  view.inside.dispose();
});

test('a queued room that fails is dropped from the walk plan, even after a walk plan was already read', async t => {
  const warnings = quietWarnings(t);
  const {view, THREE} = await rig({state: {place: 'yard', position: [...S.arrival.position], yaw: S.arrival.yaw, pitch: S.arrival.pitch}});
  const {buildInterior} = await import('../public/space/interior/index.js');
  const {RECIPES} = await import('../public/space/interior/furniture.js');
  view.inside.dispose();
  let failDining = false;
  const badRecipes = new Proxy({...RECIPES}, {
    getOwnPropertyDescriptor(target, prop) {
      if (failDining && prop === 'dining-table') throw new Error('dining table failed');
      return Object.getOwnPropertyDescriptor(target, prop);
    },
  });
  view.inside = buildInterior(THREE, {interior: I, art: view.art, openings: view.openings, recipes: badRecipes});
  // Read walkPlan before queued rooms build: dining-table blocks [9, 9.5].
  const before = view.walkPlan;
  assert.equal(canStep(before, {floor: 0, position: [9, 8.8]}, [9, 9.5]), false);
  view.inside.buildNext(); // kitchen builds fine
  failDining = true;
  view.inside.buildNext(); // dining throws -> dining pieces added to skipped
  assert.equal(warnings.length, 1);
  assert.ok(view.inside.skipped.includes('dining-table'));
  // walkPlan re-derives because skipped grew, so [9, 9.5] is now walkable.
  assert.notEqual(view.walkPlan, before);
  assert.equal(canStep(view.walkPlan, {floor: 0, position: [9, 9.2]}, [9, 9.5]), true);
  view.inside.dispose();
});

test('the Celestial is on by default and a saved visit waits for the furnished cabin', async t => {
  const home = {place: 'cabin', floor: 1, position: [1.93, 10.32], yaw: 5, pitch: -.43};
  const visit = {place: 'ship', surface: 'A-upper', position: [8.78, 1.61], yaw: 0, pitch: -.2, home};
  const saved = JSON.stringify({version: 4, plan: SHIP_PLAN, ...visit});
  const events = {addEventListener() {}};
  const browser = {window: events, document: events, ...events, matchMedia: () => events, innerWidth: 800, innerHeight: 600,
    location: {search: ''}, localStorage: {getItem: () => saved}};
  for (const [name, value] of Object.entries(browser)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    t.after(() => previous ? Object.defineProperty(globalThis, name, previous) : delete globalThis[name]);
    Object.defineProperty(globalThis, name, {configurable: true, value});
  }
  for (const [search, enabled, hasHome] of [
    ['', true, true], ['?ship=1', true, true], ['?ship=0', false, true],
    ['?interior=0&ship=1', false, false], ['?check&bare=1', true, false],
  ]) {
    browser.location.search = search;
    const view = new SpaceView({getContext: () => null});
    assert.equal(view.shipEnabled, enabled, search);
    assert.equal(await view.init(), false, 'no WebGL');
    if (hasHome) assert.deepEqual(view.state, home, search);
    else assert.equal(view.state.place, 'yard', search);
    assert.deepEqual(view.resumeShip, enabled && hasHome ? visit : null, search);
    assert.equal(view.aboard, false, search);
  }
});

test('interiorSwitch enables the interior by default, disables it with ?interior=0, and keeps ?interior=1 harmless', () => {
  assert.equal(interiorSwitch(''), I, 'default on');
  assert.equal(interiorSwitch('?space=1'), I, 'on with ?space=1');
  assert.equal(interiorSwitch('?interior=1'), I, 'legacy ?interior=1 stays harmless');
  assert.equal(interiorSwitch('?interior=0'), null, '?interior=0 disables the interior');
  assert.equal(interiorSwitch('?interior=0&check'), null, '?interior=0 stays off under ?check');
  assert.equal(interiorSwitch('?interior=0&check&bare=1'), null, '?interior=0 wins over &bare=1');
  assert.equal(interiorSwitch('?interior=0&check&furnish=first'), null, '?interior=0 wins over &furnish=');
  assert.equal(interiorSwitch('?bare=1'), I, '&bare=1 ignored without ?check');
  assert.equal(interiorSwitch('?check&bare=1').furniture.length, 0, '?check&bare=1 works without interior=1');
  assert.equal(interiorSwitch('?interior=1&check&bare=1').furniture.length, 0, 'legacy ?interior=1&check&bare=1 works');
});

test('&furnish=first with ?check furnishes only the first rooms and walks without the others\' pieces; without ?check it is ignored', async () => {
  const first = interiorSwitch('?check&furnish=first');
  assert.deepEqual(first.furnishLater, []);
  assert.equal(first.furniture.some(e => e.room === 'kitchen' || e.room === 'dining'), false);
  assert.equal(floorArea(first, 0, [4.75, 9.5]), true, 'kitchen table absent from walk plan');
  assert.equal(floorArea(first, 0, [9, 9.5]), true, 'dining table absent from walk plan');
  assert.equal(floorArea(first, 0, [4.95, 3.5]), false, 'living room sofa still blocks');
  assert.equal(interiorSwitch('?furnish=first'), I, 'ignored without ?check');
  assert.equal(interiorSwitch('?interior=1&furnish=first'), I, 'ignored without ?check (legacy param)');
  assert.deepEqual(interiorSwitch('?interior=1&check&furnish=first').furnishLater, [], 'legacy ?interior=1 still works');
  const bare = interiorSwitch('?check&bare=1&furnish=first');
  assert.equal(bare.furniture.length, 0, '&bare=1 wins over &furnish=first');
  const {view} = await rig({interior: first, state: {place: 'cabin', floor: 0, position: [4.4, 10.9], yaw: 0, pitch: 0}});
  assert.deepEqual(view.inside.pending, []);
  assert.equal(view.furnished, false, 'kitchen is bare under &furnish=first');
  view.inside.dispose();
});

test('furnished is false in a room still queued and true once it is built', async () => {
  const {view} = await rig({state: {place: 'yard', position: [...S.arrival.position], yaw: S.arrival.yaw, pitch: S.arrival.pitch}});
  assert.deepEqual(view.inside.pending, [...I.furnishLater, ...(I.furnishUpper ?? [])]);
  view.state = {place: 'cabin', floor: 0, position: [4.4, 10.9], yaw: 0, pitch: 0}; // in kitchen, still queued
  assert.equal(view.furnished, false);
  view.inside.buildNext(); // builds kitchen
  assert.equal(view.furnished, true);
  view.state = {place: 'cabin', floor: 0, position: [10, 11.4], yaw: 0, pitch: 0}; // in dining room, still queued
  assert.equal(view.furnished, false);
  view.inside.buildNext(); // builds dining
  assert.equal(view.furnished, true);
  view.inside.dispose();
});

test('&furnish=4b with ?check strips SLICE_4C, SLICE_4D, SLICE_4E and SLICE_4F rooms and keeps the kitchen and dining queue; without ?check it is ignored', () => {
  const b4 = interiorSwitch('?check&furnish=4b');
  assert.equal(b4.furniture.some(e => [...SLICE_4C, ...SLICE_4D, ...SLICE_4E, ...SLICE_4F].includes(e.room)), false, 'no 4c..4f pieces');
  assert.ok(b4.furniture.some(e => e.room === 'kitchen'), 'kitchen pieces kept');
  assert.deepEqual(b4.furnishLater, ['kitchen', 'dining']);
  assert.deepEqual(b4.furnishUpper ?? [], [], 'upper queue stripped');
  assert.equal(interiorSwitch('?furnish=4b'), I, 'ignored without ?check');
  const bare = interiorSwitch('?check&bare=1&furnish=4b');
  assert.equal(bare.furniture.length, 0, '&bare=1 wins over &furnish=4b');
});

test('&furnish=4c with ?check strips SLICE_4D, SLICE_4E and SLICE_4F rooms and keeps master queued; without ?check it is ignored', () => {
  const c4 = interiorSwitch('?check&furnish=4c');
  assert.equal(c4.furniture.some(e => [...SLICE_4D, ...SLICE_4E, ...SLICE_4F].includes(e.room)), false, 'no 4d..4f pieces');
  assert.ok(c4.furnishLater.includes('master'), 'master still queued');
  assert.equal(c4.furnishLater.some(r => SLICE_4D.includes(r)), false, 'no SLICE_4D room queued');
  assert.deepEqual(c4.furnishUpper ?? [], [], 'upper queue stripped');
  assert.equal(interiorSwitch('?furnish=4c'), I, 'ignored without ?check');
  const bare = interiorSwitch('?check&bare=1&furnish=4c');
  assert.equal(bare.furniture.length, 0, '&bare=1 wins over &furnish=4c');
});

test('&furnish=4d with ?check strips SLICE_4E and SLICE_4F rooms and keeps the ground-floor queue; without ?check it is ignored', () => {
  const f4d = interiorSwitch('?check&furnish=4d');
  assert.ok(!f4d.furniture.some(e => SLICE_4E.includes(e.room) || SLICE_4F.includes(e.room)), 'no SLICE_4E or SLICE_4F piece');
  assert.ok(f4d.furnishLater.includes('bath-ground') && f4d.furnishLater.includes('pantry'), 'ground-floor queue kept');
  assert.deepEqual(f4d.furnishUpper ?? [], [], 'upper queue stripped');
  assert.equal(interiorSwitch('?furnish=4d'), I, 'ignored without ?check');
});

test('&furnish=4e with ?check strips SLICE_4F rooms and keeps SLICE_4E queued; without ?check it is ignored', () => {
  const f4e = interiorSwitch('?check&furnish=4e');
  assert.ok(!f4e.furniture.some(e => SLICE_4F.includes(e.room)), 'no SLICE_4F piece');
  assert.ok(!(f4e.furnishUpper ?? []).some(r => SLICE_4F.includes(r)), 'no SLICE_4F room queued');
  assert.deepEqual(f4e.furnishUpper, ['landing', 'nook', 'bedroom-2', 'bedroom-3', 'sky-room']);
  assert.equal(interiorSwitch('?furnish=4e'), I, 'ignored without ?check');
  const bare = interiorSwitch('?check&bare=1&furnish=4e');
  assert.equal(bare.furniture.length, 0, '&bare=1 wins over &furnish=4e');
});

test('hidingSwitch is true unless ?check and hide=0', () => {
  assert.equal(hidingSwitch(''), true);
  assert.equal(hidingSwitch('?hide=0'), true, 'ignored without ?check');
  assert.equal(hidingSwitch('?check'), true);
  assert.equal(hidingSwitch('?check&hide=0'), false);
});

test('SpaceView hides unseen rooms indoors, shows all on the stair, in the yard, or with ?check&hide=0, and shows master on first frame from passage', async () => {
  const {view, frame} = await rig({state: {place: 'cabin', floor: 0, position: [5.2, 7.9], yaw: 0, pitch: 0}});
  frame(1);
  assert.equal(view.inside.shownRooms.includes('master'), false, 'master hidden in kitchen');
  // on the stair: everything shown
  view.state = {place: 'cabin', floor: 0, position: [10.3, 3.0], yaw: 0, pitch: 0};
  frame(1);
  assert.deepEqual(view.inside.shownRooms, view.inside.furnishedRooms, 'all shown on the stair');
  // in the yard: everything shown
  view.state = {place: 'yard', position: [...S.arrival.position], yaw: S.arrival.yaw, pitch: S.arrival.pitch};
  frame(1);
  assert.deepEqual(view.inside.shownRooms, view.inside.furnishedRooms, 'all shown in the yard');
  view.inside.dispose();

  // with hiding off (?check&hide=0), everything shown even in the kitchen
  const noHide = await rig({state: {place: 'cabin', floor: 0, position: [5.2, 7.9], yaw: 0, pitch: 0}, hideUnseen: false});
  noHide.frame(1);
  assert.deepEqual(noHide.view.inside.shownRooms, noHide.view.inside.furnishedRooms, 'hide=0 shows all in kitchen');
  noHide.view.inside.dispose();

  // started in the passage: floor 0 pending is empty and master is shown on the first frame
  const inPassage = await rig({state: {place: 'cabin', floor: 0, position: [...I.spots.wardrobes], yaw: 0, pitch: 0}});
  inPassage.frame(1);
  assert.deepEqual(inPassage.view.inside.pendingFor(0), []);
  assert.ok(inPassage.view.inside.shownRooms.includes('master'), 'master shown from passage on first frame');
  inPassage.view.inside.dispose();
});

test('SpaceView passes view planes to showFrom: hides rooms whose doors are out of view, updates on the same frame when paused, and falls back for a zero-size canvas', async () => {
  const spot = I.spots.speed[2];
  const yawTo = ([ta, td]) => Math.atan2(ta - spot[0], td - spot[1]);
  const {view, frame} = await rig({state: {place: 'cabin', floor: 0, position: [...spot], yaw: yawTo([10, 12]), pitch: 0}});
  frame(1, {now: 1_000_000});
  assert.equal(view.inside.shownRooms.includes('passage'), false, 'passage hidden facing dining window');
  assert.equal(view.inside.shownRooms.includes('study'), false, 'study hidden facing dining window');
  assert.ok(view.inside.shownRooms.includes('kitchen') && view.inside.shownRooms.includes('dining'));
  // Turn to face [0, 3.5] through the living opening and draw once with the world paused (same `now`): shownRooms updates on that draw.
  view.state = {...view.state, yaw: yawTo([0, 3.5]), pitch: 0};
  frame(1, {now: 1_000_000});
  assert.equal(view.inside.shownRooms.includes('dining'), false, 'dining hidden immediately on the turned draw');
  assert.ok(view.inside.shownRooms.includes('kitchen'), 'own room stays shown');
  // Zero-size canvas: viewPlanes returns null and nothing more is hidden beyond the sight table.
  view.canvas = {width: 0, height: 0};
  assert.equal(view.viewPlanes(), null);
  frame(1, {now: 1_000_000});
  assert.ok(view.inside.shownRooms.includes('dining') && view.inside.shownRooms.includes('study'), 'table alone when planes are null');
  // On the stair, in the yard, and with hideUnseen: false, every built room is shown.
  view.canvas = {width: 1440, height: 810};
  view.state = {place: 'cabin', floor: 0, position: [10.3, 3.0], yaw: 0, pitch: 0};
  frame(1, {now: 1_000_000});
  assert.deepEqual(view.inside.shownRooms, view.inside.furnishedRooms);
  view.state = {place: 'yard', position: [...S.arrival.position], yaw: S.arrival.yaw, pitch: S.arrival.pitch};
  frame(1, {now: 1_000_000});
  assert.deepEqual(view.inside.shownRooms, view.inside.furnishedRooms);
  view.inside.dispose();
});

test('sceneText includes the furnished clause for study, closet passage and master bedroom only when furnished', () => {
  const snap = {world: {epoch: 0, nest: {stage: 'built'}}};
  for (const [room, phrase] of [
    ['study', /desk stands at the window; a white cabinet with climbing ivy and moth orchids stands beside bookshelves holding a globe, a microscope and a sextant along the back wall/],
    ['closet passage', /Wardrobes stand along one wall/],
    ['master bedroom', /double bed stands against the back wall, a lamp at each side/],
    ['bathroom', /bathtub stands along one wall, a basin and mirror opposite/],
    ['laundry', /wash tub and a drying rack stand here/],
    ['pantry', /Shelves of jars line two walls/],
  ]) {
    assert.match(sceneText(snap, 0, {room, furnished: true}).description, phrase, `${room} furnished`);
    assert.doesNotMatch(sceneText(snap, 0, {room, furnished: false}).description, phrase, `${room} bare`);
  }
  assert.doesNotMatch(sceneText(snap, 0, {room: 'upstairs bathroom', furnished: true}).description, /bathtub stands/, 'upstairs bathroom never gets the clause');
  // Partial-build study descriptions omit skipped cabinet, plant, or bookshelf instrument pieces.
  const noCab = sceneText(snap, 0, {room: 'study', furnished: true, skippedPieces: ['study-cabinet', 'study-ivy', 'study-orchid-white', 'study-orchid-purple']}).description;
  assert.match(noCab, /desk stands at the window and bookshelves holding a globe, a microscope and a sextant stand along the back wall/);
  assert.doesNotMatch(noCab, /cabinet|ivy|orchid/);
  const noIvy = sceneText(snap, 0, {room: 'study', furnished: true, skippedPieces: ['study-ivy']}).description;
  assert.match(noIvy, /white cabinet with moth orchids/);
  assert.doesNotMatch(noIvy, /ivy/);
  const noOrchids = sceneText(snap, 0, {room: 'study', furnished: true, skippedPieces: ['study-orchid-white', 'study-orchid-purple']}).description;
  assert.match(noOrchids, /white cabinet with climbing ivy stands beside bookshelves holding a globe, a microscope and a sextant/);
  assert.doesNotMatch(noOrchids, /orchid/);
  const noSextant = sceneText(snap, 0, {room: 'study', furnished: true, skippedPieces: ['study-sextant']}).description;
  assert.match(noSextant, /bookshelves holding a globe and a microscope/);
  assert.doesNotMatch(noSextant, /sextant/);
  const noShelf = sceneText(snap, 0, {room: 'study', furnished: true, skippedPieces: ['bookshelf-study-2', 'study-globe', 'study-microscope', 'study-sextant']}).description;
  assert.doesNotMatch(noShelf, /bookshel|globe|microscope|sextant/);
});

test('started indoors at spots.bath or spots.pantry, the first frame has pending empty and the room clause in the description', async () => {
  const snap = {world: {epoch: 0, nest: {stage: 'built'}}};
  for (const [spot, room, phrase] of [
    [I.spots.bath, 'bathroom', /bathtub stands along one wall, a basin and mirror opposite/],
    [I.spots.pantry, 'pantry', /Shelves of jars line two walls/],
  ]) {
    const {view, frame} = await rig({state: {place: 'cabin', floor: 0, position: [...spot], yaw: Math.PI / 2, pitch: 0}});
    frame(1);
    assert.deepEqual(view.inside.pendingFor(0), []);
    assert.equal(view.furnished, true);
    assert.equal(view.room, room);
    assert.match(sceneText(snap, 0, {room: view.room, furnished: view.furnished}).description, phrase);
    view.inside.dispose();
  }
});

test('two-stage queue in SpaceView: floor 0 flushes at cabin entry, floor 1 flushes near the stair or when starting upstairs, and unbuilt rooms report furnished false', async t => {
  const c = structuredClone(withoutRooms(I, [...I.furnishLater, ...(I.furnishUpper ?? [])]));
  c.furnishLater = ['kitchen'];
  c.furnishUpper = ['landing', 'nook'];
  c.furniture.push(
    {id: 'sv-kt', kind: 'kitchen-table', room: 'kitchen', at: [4.75, 9.5], turn: 0},
    {id: 'sv-ls', kind: 'window-seat', room: 'landing', at: [9.8, .315], turn: Math.PI},
    {id: 'sv-nc', kind: 'armchair', room: 'nook', at: [8.45, 10.7], turn: .45},
  );
  c.obstacles = obstaclesOf(c);

  // Entering with reduced motion flushes floor 0 only and leaves floor 1 pending on the first indoor frame.
  let clock = 1000;
  t.mock.method(performance, 'now', () => clock);
  const entered = await doorRig({motion: false, interior: c});
  entered.input.forward = 1;
  entered.frame(1); // buildInside()
  clock = 2000;
  entered.frame(1); // reduced-motion cut into hall
  assert.equal(entered.view.state.place, 'cabin');
  assert.deepEqual(entered.view.inside.pendingFor(0), []);
  assert.deepEqual(entered.view.inside.pendingFor(1), ['landing', 'nook']);
  // Stepping within 1.0 m of the stair foot flushes floor 1 synchronously.
  entered.input.forward = 0;
  entered.view.state = {place: 'cabin', floor: 0, position: [10.0, 1.0], yaw: 0, pitch: 0};
  clock = 2033;
  entered.frame(1);
  assert.deepEqual(entered.view.inside.pendingFor(1), []);
  assert.ok(entered.view.inside.furnishedRooms.includes('landing') && entered.view.inside.furnishedRooms.includes('nook'));
  entered.view.inside.dispose();

  // Starting on floor 1 builds floor 1 on frame 1 while leaving floor 0 for background frames.
  const up = await rig({interior: c, state: {place: 'cabin', floor: 1, position: [8.4, 1.0], yaw: 0, pitch: 0}});
  assert.deepEqual(up.view.inside.pendingFor(1), []);
  assert.deepEqual(up.view.inside.pendingFor(0), ['kitchen']);
  assert.equal(up.view.furnished, true);
  // Before floor 0 drains, moving to kitchen (not yet built) reports furnished false.
  up.view.state = {place: 'cabin', floor: 0, position: [4.75, 8.0], yaw: 0, pitch: 0};
  assert.equal(up.view.furnished, false);
  up.view.inside.dispose();
});

test('started indoors in the sky room or landing builds floor 1 on frame 1 and emits the room clause', async () => {
  const snap = {world: {epoch: 0, nest: {stage: 'built'}}};
  for (const [spot, room, phrase] of [
    [I.upperSpots.landingSeat, 'landing', /cushioned seat stands against the front wall above the stair/],
    [I.upperSpots.skyWindow, 'sky room', /daybed and cushions lie under the roof window, a small telescope beside them\. A ship in a bottle stands on a display pedestal across the room\. A storm-at-sea sailing ship painting, a world map, star charts, a ship's wheel, a framed butterfly specimen case, a floor globe, a chart table with a brass armillary sphere, a map chest with a specimen bell jar and an expedition trunk furnish the room/],
    [I.upperSpots.bed2, 'second bedroom', /single bed stands under the slope, a lamp beside it and a chest opposite/],
    [I.upperSpots.bed3, 'third bedroom', /single bed stands under the slope and a desk catches the roof light/],
    [I.upperSpots.nookChair, 'library nook', /Shelves climb to the roof slope around a reading chair and lamp/],
  ]) {
    const {view, frame} = await rig({state: {place: 'cabin', floor: 1, position: [...spot], yaw: 0, pitch: 0}});
    frame(1);
    assert.deepEqual(view.inside.pendingFor(1), []);
    assert.equal(view.furnished, true);
    assert.equal(view.room, room);
    assert.match(sceneText(snap, 0, {room: view.room, furnished: view.furnished}).description, phrase);
    view.inside.dispose();
  }
});

test('started indoors in bath-upper, box-room or linen builds all eight floor-1 rooms on frame 1 and gates 4f clauses on build status', async t => {
  const snap = {world: {epoch: 0, nest: {stage: 'built'}}};
  for (const [spot, room, phrase] of [
    [I.upperSpots.bathTub, 'upstairs bathroom', /A bathtub lies under the eaves and a shower stands in the far corner\./],
    [I.upperSpots.boxRoom, 'box room', /Old trunks and crates are stored here\./],
    [I.upperSpots.linenShelf, 'linen cupboard', /Shelves of folded linen line the walls\./],
  ]) {
    assert.doesNotMatch(sceneText(snap, 0, {room, furnished: false}).description, phrase, `${room} bare has no clause`);
    const {view, frame} = await rig({state: {place: 'cabin', floor: 1, position: [...spot], yaw: 0, pitch: 0}});
    frame(1);
    assert.deepEqual(view.inside.pendingFor(1), []);
    assert.ok(I.furnishUpper.every(r => view.inside.furnishedRooms.includes(r)), `all 8 floor-1 rooms built when starting in ${room}`);
    assert.equal(view.furnished, true);
    assert.equal(view.room, room);
    assert.match(sceneText(snap, 0, {room: view.room, furnished: view.furnished}).description, phrase);
    view.inside.dispose();
  }
  // Entering by the front door still leaves pendingFor(0) empty and all 8 floor-1 rooms queued, reporting furnished false in an unbuilt 4f room.
  let clock = 1000;
  t.mock.method(performance, 'now', () => clock);
  const entered = await doorRig({motion: false, interior: I});
  entered.input.forward = 1;
  entered.frame(1);
  clock = 2000;
  entered.frame(1);
  assert.equal(entered.view.state.place, 'cabin');
  assert.deepEqual(entered.view.inside.pendingFor(0), []);
  assert.deepEqual(entered.view.inside.pendingFor(1), [...I.furnishUpper]);
  entered.view.state = {place: 'cabin', floor: 1, position: [...I.upperSpots.bathTub], yaw: 0, pitch: 0};
  assert.equal(entered.view.furnished, false, 'bath-upper reports furnished false before floor 1 is built');
  assert.doesNotMatch(sceneText(snap, 0, {room: entered.view.room, furnished: entered.view.furnished}).description, /bathtub lies/);
  entered.view.inside.dispose();
});

test('wall art binds after fallback, announces only built pieces and disposes once', async t => {
  const {view, THREE} = await rig();
  const texture = new THREE.Texture();
  let calls = 0, disposed = 0;
  texture.addEventListener('dispose', () => disposed++);
  view.loadInteriorSurfaceFn = async (_, renderer, slot) => {
    calls++;
    assert.equal(slot, 'wall-art');
    return texture;
  };
  const request = view.loadWallArt();
  assert.equal(view.loadWallArt(), request);
  assert.deepEqual(view.pictureTitles, []);
  view.inside.fallBack();
  await request;
  assert.equal(calls, 1);
  assert.equal(view.inside.scene.getObjectByName('furniture-pictures').material.map, texture);
  assert.deepEqual(view.pictureTitles, ['Lake George', 'Autumn Oaks', 'Camp Fire']);
  Object.defineProperty(view, 'skippedPieces', {value:['picture-2']});
  const snapshot = {world:{epoch:0,nest:{stage:'built'}}};
  const options = {room:view.room, furnished:true, pictureTitles:[...view.pictureTitles]};
  const descriptions = [];
  const scene = new SceneDescriber({describe: d => descriptions.push(d), announce: () => {}});
  scene.update(snapshot, 0, {...options, pictureTitles:[]});
  assert.equal(scene.rendered(snapshot, 0, options), true);
  assert.equal(scene.rendered(snapshot, 0, options), false);
  assert.equal(scene.rendered(snapshot, 0, {...options, pictureTitles:[...options.pictureTitles]}), false);
  assert.equal(descriptions.length, 2);
  options.pictureTitles.reverse();
  assert.equal(scene.rendered(snapshot, 0, options), true);
  assert.match(descriptions[2], /Camp Fire.*Lake George/);
  assert.doesNotMatch(descriptions[0], /Lake George/);
  const text = descriptions[1];
  assert.match(text, /Lake George/);
  assert.doesNotMatch(text, /Autumn Oaks/);
  assert.doesNotMatch(sceneText(snapshot, 0, {...options, furnished:false}).description, /Lake George/);
  view.state = {place:'cabin', floor:1, position:[3.5,4]};
  assert.deepEqual(view.pictureTitles, []);
  view.inside.buildRest(1);
  assert.equal(view.pictureTitles.length, 2);
  const prev = globalThis.removeEventListener;
  globalThis.removeEventListener = () => {};
  t.after(() => { if (prev === undefined) delete globalThis.removeEventListener; else globalThis.removeEventListener = prev; });
  view.releaseScene(null);
  assert.equal(disposed, 1);
});

test('an unfurnished cabin skips the wall atlas even when its blueprint has pictures', async () => {
  const view = Object.create(SpaceView.prototype);
  view.interior = I;
  view.inside = {furnished:false};
  let calls = 0;
  view.loadInteriorSurfaceFn = () => { calls++; };
  await view.loadWallArt();
  assert.equal(calls, 0);
});

test('preloaded pictures have titles and are released only by the interior bundle', async t => {
  const {Texture} = await import('../public/assets/vendor/three-0.170.0.module.js');
  const texture = new Texture();
  let calls = 0, disposed = 0;
  texture.addEventListener('dispose', () => disposed++);
  const {view} = await rig({interiorArt:{surfaces:{'wall-art':texture}, dispose:() => texture.dispose()}});
  view.loadInteriorSurfaceFn = () => { calls++; };
  await view.loadWallArt();
  assert.equal(calls, 0);
  assert.equal(view.inside.scene.getObjectByName('furniture-pictures').material.map, texture);
  assert.ok(view.pictureTitles.includes('Lake George'));
  const prev = globalThis.removeEventListener;
  globalThis.removeEventListener = () => {};
  t.after(() => { if (prev === undefined) delete globalThis.removeEventListener; else globalThis.removeEventListener = prev; });
  view.releaseScene(null);
  assert.equal(disposed, 1);
});

test('a loader returning no texture leaves the mounts alone, even after teardown', async t => {
  const warnings = quietWarnings(t);
  for (const discarded of [false, true]) {
    const view = Object.create(SpaceView.prototype);
    view.interior = I;
    let binds = 0;
    view.inside = {furnished:true, setWallArt() { binds++; }};
    view.loadInteriorSurfaceFn = async () => null;
    const pending = view.loadWallArt();
    if (discarded) view.inside = null;
    await pending;
    assert.equal(binds, 0);
  }
  assert.deepEqual(warnings, []);
});

test('a late picture texture is released if its cabin was discarded', async () => {
  const {view} = await rig();
  let disposed = 0;
  view.loadInteriorSurfaceFn = async () => ({dispose() { disposed++; }});
  const pending = view.loadWallArt();
  view.inside.dispose();
  view.inside = null;
  await pending;
  assert.equal(disposed, 1);
  assert.deepEqual(view.pictureTitles, []);
});

test('a late tree atlas cannot attach to a failed, replaced or disposed Old Oak', async () => {
  for (const reason of ['oakFailed', 'oakInside', 'disposed']) {
    let disposed = 0;
    const view = Object.assign(Object.create(SpaceView.prototype), {
      oakInside: {setTreeArt() { assert.fail('stale atlas installed'); }},
      loadInteriorSurfaceFn: async () => ({dispose() { disposed++; }}),
    });
    const pending = view.loadOakPrints();
    assert.equal(pending, view.loadOakPrints());
    view[reason] = reason === 'oakInside' ? {} : true;
    await pending;
    assert.equal(disposed, 1);
    assert.equal(view.oakTreeArt, undefined);
  }
});

test('a tier drop releases the full ship template even after returning to the cabin',async t=>{
  const {view,frame,meter}=await rig();
  t.after(()=>view.inside.dispose());
  view.shipDeckTemplate=[new Uint8Array(1)];
  frame();
  assert.ok(view.shipDeckTemplate);
  meter.frame=()=>meter.tier='light';
  frame();
  assert.equal(view.shipDeckTemplate,null);
});

// ── The study desk ──
const AT_DESK = {place: 'cabin', floor: 0, position: [14.6, 1.5], yaw: 3.6, pitch: -.2};
const ARRIVAL = PHASES.sitting + PHASES.resting + PHASES.leaning + PHASES.blending;
// A furnished cabin with the real table on a stand-in page, and a clock that only tick() moves. `picture(url)` answers for each picture.
const deskRig = async (t, {state = AT_DESK, kept = null, done = null, picture = async () => {}, motion = true, ...options} = {}) => {
  const made = await rig({state, ...options}), {view} = made, page_ = page(), {root, document} = page_, place = store();
  page_.table.dispose();
  let clock = 1000; t.mock.method(performance, 'now', () => clock);
  const before = {document: globalThis.document, Image: globalThis.Image};
  document.querySelector = () => root;
  globalThis.document = document;
  globalThis.Image = class { width = 1672; height = 941; decode() { return picture(this.src); } };
  t.after(() => { Object.assign(globalThis, before); view.disposed = true; view.studyDesk?.dispose(); view.inside?.dispose(); });
  const storage = store(kept ? {[`${JIGSAW_KEY}:cottage`]: JSON.stringify(pack('cottage', kept, {rev: 1, view: null, done})), [JIGSAW_KEY]: JSON.stringify({version: 1, open: 'cottage'})} : {});
  const walking = {on: false};
  delete view.step;
  Object.assign(view, {puzzles: true, jigsawFailed: false, jigsawTable: null, storage, motion, placed: true, arrival: S.arrival, treehouse: false, look: [0, 0], looked: false, lastStep: null, glideFrom: null, route: null,
    keys: {input: () => ({forward: +walking.on, strafe: 0, turn: 0, tilt: 0, fast: false}), moving: () => walking.on, release() { walking.on = false; }},
    memory: new PlaceMemory({storage: place, space: S, interior: I, clock: () => clock})});
  if (!motion) view.frozenMotion = 0;
  Object.assign(view, {puzzleMemory: null, studyDesk: null, layingDesk: null, deskFailed: false, deskReady: false, hung: null}); view.inside?.buildRest();
  await view.loadDesk();
  const settle = async () => { for (let i = 0; i < 4; i++) await new Promise(done => setImmediate(done)); };
  // Goes on for that many ms, a frame at a time.
  const tick = async (ms = 0) => { for (const end = clock + ms; ;) { made.frame(); view.drawTable(); await settle(); if (clock >= end) return; clock = Math.min(end, clock + 40); } };
  const sitDown = async () => { const sat = view.sit(); await settle(); await tick(ARRIVAL + 800); return sat; };
  const record = () => unpack(JSON.parse(storage.getItem(`${JIGSAW_KEY}:cottage`)), 'cottage');
  return {...made, root, document, storage, place, walking, tick, settle, sitDown, record};
};

test('the desk can be sat at from its chair side, in a furnished study and nowhere else', async t => {
  const {view} = await deskRig(t), {DESK_REACH} = view.desk;
  const at = (position, rest = {}) => { view.state = {...AT_DESK, position, ...rest}; return view.canSit; };
  assert.equal(at([13.8, .8 + DESK_REACH - .01]), true); assert.equal(at([13.8, .8 + DESK_REACH + .01]), false, 'out of reach');
  assert.equal(at([14.7 + DESK_REACH - .01, .8]), true, 'beside its end'); assert.equal(at([16.2, 3.2]), false);
  assert.equal(at([10.9, .8]), false, 'in the hall'); assert.equal(at([13.8, 1.5], {floor: 1}), false, 'in the room above');
  assert.equal(at([9, 9.2], {floor: 1}), false, 'in the nook'); assert.equal(at([13.8, 1.5], {place: 'yard'}), false, 'in the yard');
  assert.equal(at([13.8, 1.5]), true);
  for (const [name, value] of [['puzzles', false], ['desk', null], ['jigsawFailed', true], ['shown', false], ['failed', true], ['passage', {busy: true}]]) {
    const was = view[name]; view[name] = value; assert.equal(view.canSit, false, name); view[name] = was;
  }
  const {inside} = view, without = skipped => { view.inside = Object.create(inside, {skipped: {value: skipped}}); const can = view.canSit; view.inside = inside; return can; };
  assert.equal(without(['cup']), true); assert.equal(without(['desk']), false, 'the desk could not be drawn');
  assert.equal(puzzleSwitch('?puzzle=0'), false); assert.equal(puzzleSwitch(''), true); assert.equal(puzzleSwitch('?puzzle=1'), true);
});
test('a bare study has no desk to sit at', async t => {
  const {view} = await deskRig(t, {interior: bareInterior(I)});
  assert.equal(view.canSit, false); await view.sit(); assert.equal(view.sitting, null);
});
test('nothing of the puzzles is asked for before the visitor is in the study', async t => {
  const {view, tick} = await deskRig(t, {state: {...AT_DESK, position: [10, 1]}});
  view.desk = null; view.deskRequest = null;
  await tick(100); assert.equal(view.deskRequest, null);
  view.state = {...AT_DESK}; await tick(100); assert.ok(view.desk);
  view.desk = view.deskRequest = null; view.puzzles = false; await tick(100); assert.equal(view.deskRequest, null, 'nor with ?puzzle=0');
});

test('sitting down, leaning over and getting up again leave the walking pose and the place record alone', async t => {
  const {view, root, storage, place, walking, tick, sitDown, log} = await deskRig(t, {kept: tipOut(9)}), state = structuredClone(view.state);
  await tick(5000);
  const eye = () => [...view.camera.position.toArray(), view.camera.rotation.x, view.camera.rotation.y, view.camera.fov], stood = eye(), remembered = place.getItem('a-view:place:lakeside-cottage');
  assert.ok(remembered); assert.equal(view.captureKind, 'cabin'); assert.equal(view.sitting, null);
  await sitDown();
  assert.equal(view.sitting, 'table'); assert.equal(root.hidden, false); assert.equal(root.inert, false); assert.equal(root.style.opacity, '');
  assert.equal(view.captureKind, null); assert.notDeepEqual(eye(), stood); assert.equal(document.activeElement, view.jigsawTable.canvas);
  walking.on = true; view.lookBy(80, 40); assert.equal(view.walkToScreen(10, 10), false);
  await tick(6000);
  assert.deepEqual(view.state, state); view.flushPlace(); assert.equal(place.getItem('a-view:place:lakeside-cottage'), remembered);
  const lives = view.life.frames.length; log.length = 0; await tick(200);
  assert.equal(log.filter(e => e[0] === 'render').length, 0, 'the room is not drawn beneath the table'); assert.ok(view.life.frames.length > lives, 'but the world goes on'); assert.ok(view.dials);
  walking.on = false; view.stand(); assert.equal(view.sitting, 'leaving'); assert.equal(root.inert, true); assert.equal(view.captureKind, null);
  await tick(400); assert.ok(+root.style.opacity > 0 && +root.style.opacity < 1); assert.ok(log.some(e => e[0] === 'render'), 'the room is back under it');
  await tick(ARRIVAL);
  assert.equal(view.sitting, null); assert.equal(root.hidden, true); assert.deepEqual(eye(), stood, 'exactly'); assert.deepEqual(view.state, state);
  assert.equal(view.canSit, true); assert.equal(view.captureKind, 'cabin');
  assert.deepEqual(unpack(JSON.parse(storage.getItem(`${JIGSAW_KEY}:cottage`)), 'cottage').state, tipOut(9));
});
test('no quality is taken away while they sit, however slow the frames, and only while they sit', async t => {
  const {view, meter, tick} = await deskRig(t, {kept: tipOut(9)}), held = async ms => { meter.frames.length = 0; await tick(ms); return [...new Set(meter.frames.map(f => f.hold))]; };
  assert.deepEqual(await held(400), [false]);
  const phases = {}; view.sit(); await tick(40); for (let ms = 0; ms < ARRIVAL + 800; ms += 40) { const now = await held(40); (phases[view.seated.phase] ??= []).push(...now); }
  assert.ok(Object.keys(phases).length > 3, Object.keys(phases).join()); assert.ok(Object.values(phases).flat().every(Boolean), JSON.stringify(phases)); assert.equal(view.sitting, 'table'); assert.deepEqual(await held(3000), [true]);
  view.stand(); await tick(ARRIVAL); assert.equal(view.sitting, null); assert.deepEqual(await held(400), [false]);
});
test('the views through the window follow the eye in the chair', async t => {
  const {view, tick} = await deskRig(t, {state: {...AT_DESK, yaw: 0}});
  await tick(40); assert.ok(!view.liveViews.includes('study'), 'their back is to it');
  view.sit(); await tick(1300); assert.equal(view.seated.phase, 'resting'); assert.ok(view.liveViews.includes('study'));
});
test('no view is kept from the first press until they stand, and a return to the arrival gets them up at once', async t => {
  const {view, tick} = await deskRig(t);
  view.sit(); assert.equal(view.sitting, 'arriving'); assert.equal(view.captureKind, null, 'from the very press'); assert.equal(view.canSit, false);
  await tick(500); assert.equal(view.captureKind, null); view.returnToArrival.call(Object.assign(view, {passage: {busy: true, frame() {}}, finishShip() {}})); assert.equal(view.sitting, null);
});

test('getting up while the puzzle is still loading opens nothing, whatever arrives later', async t => {
  let arrive; const slow = url => /cottage.webp/.test(url) ? new Promise(done => { arrive = done; }) : Promise.resolve();
  const {view, root, tick, settle} = await deskRig(t, {kept: tipOut(9), picture: slow}), state = structuredClone(view.state);
  // While the code is on its way.
  const {loadJigsaw} = view; let land; view.loadJigsaw = () => new Promise(done => { land = () => done(loadJigsaw()); });
  view.sit(); await tick(300); view.stand(); await tick(1000); assert.equal(view.sitting, null);
  land(); await settle(); await tick(3000);
  assert.equal(view.jigsawTable, null); assert.equal(view.sitting, null); assert.equal(root.hidden, true);
  // While the picture is, and the visitor waits in the chair with a line to read.
  delete view.loadJigsaw; view.sit(); await tick(ARRIVAL); assert.equal(view.sitting, 'arriving'); assert.equal(view.seated.phase, 'resting');
  await new Promise(done => setTimeout(done, 450)); assert.equal(view.jigsawWaiting, 'Opening the box…');
  view.stand(); assert.equal(view.jigsawWaiting, ''); await tick(1000); assert.equal(view.sitting, null);
  arrive(); await settle(); await tick(3000);
  assert.equal(view.sitting, null); assert.equal(root.hidden, true); assert.equal(view.jigsawTable.state, null); assert.equal(view.jigsawFailed, false); assert.deepEqual(view.state, state);
  // And they can sit down again.
  view.sit(); await tick(1200); arrive(); await tick(ARRIVAL); assert.equal(view.sitting, 'table'); assert.deepEqual(view.jigsawTable.state, tipOut(9));
});
test('getting up before even the chair has loaded', async t => {
  const {view, tick, settle} = await deskRig(t);
  view.sit(); view.stand(); assert.equal(view.sitting, null); await settle(); await tick(2000); assert.equal(view.sitting, null); assert.equal(view.seat, null);
});

test('a skip goes straight to the table, and with reduced motion there is only a cross-fade', async t => {
  const one = await deskRig(t); one.view.sit(); await one.tick(200); one.view.skipSeat(); await one.tick(450); assert.equal(one.view.sitting, 'table'); assert.equal(one.root.inert, false);
  one.view.stand(); await one.tick(40); one.view.skipSeat(); await one.tick(); assert.equal(one.view.sitting, null); assert.equal(one.root.hidden, true);
});
test('nothing is said of the table until the visitor is at it', async t => {
  const {view, root, tick} = await deskRig(t), region = () => root.children.find(n => n.attributes.role === 'status').textContent, pass = ms => new Promise(done => setTimeout(done, ms));
  view.sit(); await tick(ARRIVAL - 200); assert.equal(view.jigsawTable.boxes.shown, true); assert.equal(root.inert, true); await pass(120); assert.equal(region(), '');
  await tick(1000); assert.equal(root.inert, false); assert.equal(region(), ''); await pass(400); assert.match(region(), /^Pick up/);
});
test('with reduced motion the camera never moves', async t => {
  const {view, root, tick} = await deskRig(t, {motion: false, kept: tipOut(9)});
  await tick(); const stood = view.camera.position.toArray();
  view.sit(); await tick(80); assert.deepEqual(view.camera.position.toArray(), stood); await tick(400);
  assert.equal(view.sitting, 'table'); assert.equal(root.inert, false); view.stand(); await tick(200); assert.deepEqual(view.camera.position.toArray(), stood); await tick(200); assert.equal(view.sitting, null);
});

// Where the camera has been, a frame at a time, until `done()`.
const cameraUntil = async ({view, tick}, done, most = 9000) => { const seen = []; for (let ms = 0; ; ms += 40) { const at = [...view.camera.position.toArray(), view.camera.rotation.x, view.camera.rotation.y, view.camera.fov].map(v => v.toFixed(4)).join(); if (seen.at(-1) !== at) seen.push(at); if (done()) return seen; assert.ok(ms < most, 'it never ends'); await tick(40); } };
test('reduced motion switched either way at any moment leaves the table usable, or the visitor on their feet, and what is under way still', async t => {
  const one = await deskRig(t, {kept: tipOut(9)}), {view, root, tick, settle} = one, set = on => view.setMotion(!on), usable = () => view.sitting === 'table' && !root.inert && view.jigsawTable.arrived;
  // At most a cut: under the table the camera stays where it last drew the room. `after` ms into sitting down, or once there, or into getting up.
  for (const on of [true, false]) for (let after = 0; after <= ARRIVAL + 500; after += 350) {
    const name = `${on ? 'on' : 'off'} after ${after}`; set(!on); view.sit(); await settle(); await tick(after); set(on);
    const there = await cameraUntil(one, usable); if (on) assert.ok(there.length <= 2, `${name}: the camera was in ${there.length} places`); assert.equal(root.style.opacity, '', name); assert.equal(view.jigsawTable.reducedMotion, on, `${name}: the table knows`); assert.equal(root.ownerDocument.activeElement, view.jigsawTable.canvas, name);
    view.stand(); const back = await cameraUntil(one, () => !view.sitting); if (on) assert.ok(back.length <= 2, `${name}: getting up, ${back.length} places`); else assert.ok(back.length > 10, `${name}: gets up as usual again`);
    set(!on); view.sit(); await settle(); await cameraUntil(one, usable); view.stand(); await tick(after); if (!view.sitting) continue; set(on);
    const rest = await cameraUntil(one, () => !view.sitting); if (on) assert.ok(rest.length <= 2, `${name} into getting up: ${rest.length} places`); assert.equal(root.hidden, true, name); assert.equal(view.canSit, true, name);
  }
  assert.equal(view.jigsawFailed, false);
});
test('the table takes the light of the study, in a private study of the light and in a fixture too, and is never dark without it', async t => {
  quietWarnings(t); const {view, tick, sitDown, frame} = await deskRig(t, {kept: tipOut(9)}), study = view.interior.rooms.findIndex(r => r.id === 'study'), taken = [];
  await sitDown(); await tick(4000);
  const {jigsawTable: table} = view, {render} = table; table.render = light => { taken.push(light); return render.call(table, light); };
  const lit = (name, lamp) => { view.check = lamp !== undefined; view.fixture = lamp === undefined ? null : {lamps: view.interior.rooms.map(() => lamp)}; frame(1, {study: name}); view.drawTable(); return taken.at(-1); };
  const [day, night, dark] = [lit('day'), lit('night'), lit('night', 0)];
  assert.deepEqual(dark, tableLight(view.dials, study)); assert.ok(day.tint[2] > night.tint[2] && night.tint[0] / night.tint[2] > dark.tint[0] / dark.tint[2]); assert.ok(luminance(dark.tint) < luminance(night.tint));
  view.dials = null; view.drawTable(); assert.deepEqual(taken.at(-1), NEUTRAL); view.dials = {day: 'no'}; view.drawTable(); assert.deepEqual(taken.at(-1), NEUTRAL); assert.equal(view.jigsawFailed, false);
});
// Every frame of the table: how much of it shows over the room, its light as the page is given it, and the desk's own at that moment.
const watchTable = ({view, root}) => {
  const frames = [], css = tint => tint.map(v => Math.round(Math.min(v, 1) * 255)), study = view.interior.rooms.findIndex(r => r.id === 'study'); let light = null;
  root.style.setProperty = (name, value) => { if (name === '--light') light = value.match(/\d+/g).map(Number); };
  view.drawTable = () => { SpaceView.prototype.drawTable.call(view); if (view.seat && view.jigsawTable && !root.hidden) frames.push({phase: view.seated.phase, blend: view.seated.blend, back: view.seat.leaving, light, desk: css(tableLight(view.dials, study).desk), work: css(tableLight(view.dials, study).tint)}); };
  const step = list => Math.max(0, ...list.slice(1).map((f, i) => Math.max(...f.light.map((v, c) => Math.abs(v - list[i].light[c])))));
  return {frames, step, blending: back => frames.filter(f => f.back === back && f.blend > 0 && f.blend < 1)};
};
// Night, with only these rooms' lamps lit.
const lamps = (view, on) => { view.render = (snapshot, now) => SpaceView.prototype.render.call(view, snapshot, now, 'night'); view.check = true; view.fixture = {lamps: view.interior.rooms.map(r => +on.includes(r.id))}; };
test('while the table gives way to the desk or the desk to the table, both are as light as each other', async t => {
  for (const on of [[], ['study']]) {
    quietWarnings(t); const made = await deskRig(t, {kept: tipOut(9)}), {view, tick, sitDown} = made, {frames, step, blending} = watchTable(made); lamps(view, on);
    await sitDown(); await tick(4000); const settled = frames.at(-1);
    assert.ok(blending(false).length > 4); for (const {light, desk} of blending(false)) assert.deepEqual(light, desk, 'going in');
    assert.deepEqual(settled.light, settled.work, 'and then it is light enough to work by'); assert.ok(luminance(settled.work) > luminance(settled.desk) + 20);
    view.stand(); await tick(ARRIVAL);
    assert.ok(blending(true).length > 4); for (const {light, desk} of blending(true)) assert.deepEqual(light, desk, 'coming back');
    assert.ok(step(frames) < 40, `it never jumps: ${step(frames)}`);
  }
});
test('the table is lit from the study, whatever is lit elsewhere', async t => {
  quietWarnings(t); const made = await deskRig(t, {kept: tipOut(9)}), {view, tick, sitDown} = made, {frames} = watchTable(made), warmth = ({light}) => light[0] / light[2];
  lamps(view, ['study']); await sitDown(); await tick(4000); const study = frames.at(-1);
  lamps(view, ['hall', 'living', 'dining', 'kitchen']); await tick(4000); const others = frames.at(-1);
  assert.ok(warmth(study) > 1.1 && warmth(others) < 1, `${study.light} and ${others.light}`);
});
test('once the room has fallen back to even light the table is evenly lit too, whenever that happens', async t => {
  const EVEN = [255, 255, 255], start = async () => { quietWarnings(t); const made = await deskRig(t, {kept: tipOut(9)}); lamps(made.view, []); return {...made, ...watchTable(made)}; };
  const even = (list, what) => { assert.ok(list.length > 4, what); for (const {light} of list) assert.deepEqual(light, EVEN, what); };
  const before = await start(); before.view.inside.fallBack(); await before.sitDown(); await before.tick(1000);
  even(before.blending(false), 'before sitting down'); assert.equal(before.step(before.frames), 0); before.view.stand(); await before.tick(ARRIVAL); even(before.blending(true), 'and on the way back');

  const during = await start(), sat = during.view.sit(); await during.settle(); await during.tick(PHASES.sitting + PHASES.resting + 300); assert.equal(during.view.seated.phase, 'leaning');
  during.view.inside.fallBack(); await during.tick(ARRIVAL); await sat; even(during.blending(false), 'while leaning over'); assert.deepEqual(during.frames.at(-1).light, EVEN);

  const seated = await start(); await seated.sitDown(); await seated.tick(4000); const dark = seated.frames.at(-1), n = seated.frames.length; assert.ok(luminance(dark.light) < 220);
  seated.view.inside.fallBack(); await seated.tick(200); assert.ok(luminance(seated.frames.at(-1).light) < 235, 'still on the way'); await seated.tick(4000); assert.deepEqual(seated.frames.at(-1).light, EVEN);
  assert.ok(seated.step(seated.frames.slice(n - 1)) < 8, 'it eases'); seated.view.stand(); await seated.tick(ARRIVAL); even(seated.blending(true), 'and the desk is as light');

  for (const after of [0, 120, 240]) {
    const leaving = await start(); await leaving.sitDown(); await leaving.tick(4000); const n = leaving.frames.length;
    leaving.view.stand(); await leaving.tick(after); leaving.view.inside.fallBack(); await leaving.tick(ARRIVAL);
    even(leaving.blending(true), `${after} ms into standing up`); assert.ok(leaving.step(leaving.frames.slice(n - 1)) < (after === 240 ? 110 : 60), `${after}: ${leaving.step(leaving.frames.slice(n - 1))}`);
  }
});
test('the table asks for its sounds, and a failure there does not reach it', async t => {
  quietWarnings(t); const {view, root, tick, sitDown} = await deskRig(t, {kept: tipOut(9)}), cues = []; view.puzzleCue = name => { cues.push(name); throw new Error('no sound'); };
  await sitDown(); root.size = {width: 1440, height: 900}; const table = view.jigsawTable; table.resize(); await tick(40);
  table.cue('join'); assert.deepEqual(cues, ['join']); await tick(40); assert.equal(view.jigsawFailed, false); view.puzzleCue = undefined; table.cue('rest'); assert.equal(view.sitting, 'table');
});

test('a failure at the desk saves the pieces, stands the visitor up and ends the offer for the visit', async t => {
  const warnings = quietWarnings(t), {view, root, tick, sitDown, record} = await deskRig(t, {kept: tipOut(9)}), state = structuredClone(view.state);
  await sitDown();
  const table = view.jigsawTable, canvas = root.children.find(n => n.tag === 'canvas'), piece = table.state.order.at(-1);
  root.size = {width: 1440, height: 900}; table.resize(); await tick(40);
  const p = table.state.pieces[piece], x = 720 + (p.x - table.view.x) * table.view.scale / 100, y = 450 + (p.y - table.view.y) * table.view.scale / 100;
  canvas.fire('pointerdown', x, y); canvas.fire('pointermove', x - 40, y + 30);   // still in the hand
  const held = structuredClone(table.state); assert.notDeepEqual(held.pieces, tipOut(9).pieces);
  table.render = () => { throw new Error('broken'); };
  await tick(40);
  assert.equal(view.jigsawFailed, true); assert.equal(view.jigsawTable, null); assert.equal(root.hidden, true); assert.equal(view.sitting, 'leaving'); assert.equal(ofPuzzles(warnings).length, 1);
  assert.deepEqual(record().state.pieces.map(q => [q.x, q.y]), held.pieces.map(q => [q.x, q.y]));
  await tick(ARRIVAL); assert.equal(view.sitting, null); assert.deepEqual(view.state, state); assert.equal(view.canSit, false);
});
test('code that will not load stands the visitor up again', async t => {
  const warnings = quietWarnings(t), {view, tick} = await deskRig(t);
  view.loadJigsaw = async () => { throw new Error('offline'); };
  view.sit(); await tick(2500); assert.equal(view.jigsawFailed, true); assert.equal(view.sitting, null); assert.equal(view.canSit, false); assert.equal(ofPuzzles(warnings).length, 1);
});
test('a picture that will not load is not a failure: the boxes are laid out', async t => {
  const {view, tick, sitDown} = await deskRig(t, {kept: tipOut(9), picture: async url => { if (/cottage.webp/.test(url)) throw new Error('404'); }});
  await sitDown(); assert.equal(view.sitting, 'table'); assert.equal(view.jigsawFailed, false); assert.equal(view.jigsawTable.boxes.shown, true); assert.equal(view.jigsawTable.line.textContent, "This box won't open just now.");
  view.jigsawTable.onLeave(); assert.equal(view.sitting, 'leaving'); assert.equal(view.jigsawFailed, false); await tick(ARRIVAL + 400); assert.equal(view.canSit, true);
});
test('a lost context saves and closes the table before the painting takes over', async t => {
  const {view, root, sitDown} = await deskRig(t, {kept: tipOut(9)}); await sitDown();
  let shown = null; view.onFailure = () => { shown = [root.hidden, view.sitting]; };
  view.loseContext({preventDefault() {}});
  assert.deepEqual(shown, [true, null]); assert.equal(view.failed, true);
});
test('at the table the description claims nothing of the room or the yard', () => {
  const say = options => sceneText({world: {epoch: 0, nest: {stage: 'built'}}}, 0, {room: 'study', furnished: true, ...options}).description;
  assert.match(say({}), /desk stands at the window/); assert.doesNotMatch(say({}), /cup|two books/);
  assert.match(say({puzzle: {atTable: true}}), /jigsaw table.*\. Press Step back to return to the room\.$/); assert.doesNotMatch(say({puzzle: {atTable: true}}), /Escape/, 'which first puts down a piece in the hand'); assert.doesNotMatch(say({puzzle: {atTable: true}}), /window|nest|cabinet|Inside the cabin/);
  const said = [], describer = new SceneDescriber({describe: text => said.push(text), announce() {}}), snapshot = {world: {epoch: 0, nest: {stage: 'built'}}};
  assert.doesNotMatch(say({puzzle: {atTable: true, boxes: 3, unfinished: 'The Lakeside Cottage', hung: ['The Sealed Sea']}}), /stacked|unfinished|frame/);
  describer.update(snapshot, 0, {}); assert.equal(describer.rendered(snapshot, 0, {}), false); assert.equal(describer.rendered(snapshot, 0, {puzzle: {atTable: true}}), true); assert.equal(describer.rendered(snapshot, 0, {puzzle: {atTable: true}}), false);
});
test('a load from an earlier visit to the desk does nothing to the one under way', async t => {
  const pictures = [], slow = url => /cottage.webp/.test(url) ? new Promise(done => pictures.push(done)) : Promise.resolve();
  const {view, root, tick, settle} = await deskRig(t, {kept: tipOut(9), picture: slow}), {loadJigsaw} = view, loads = [];
  view.loadJigsaw = () => new Promise(done => loads.push(() => done(loadJigsaw())));
  // The first visit's code lands while the second is in the chair, waiting for its own.
  view.sit(); await tick(300); view.stand(); await tick(1000); view.sit(); await tick(1300); assert.equal(view.seated.phase, 'resting'); assert.equal(loads.length, 2);
  loads[0](); await settle(); await tick(200); assert.equal(view.jigsawTable, null, 'laid out for a visit that is over'); assert.equal(pictures.length, 0);
  loads[1](); await settle(); await tick(100); assert.equal(pictures.length, 1); assert.equal(view.sitting, 'arriving');
  // And the second visit's picture while the third waits for its own.
  view.stand(); await tick(1000); assert.equal(view.sitting, null); view.sit(); await settle(); await tick(100); loads[2](); await settle(); await tick(1300); assert.equal(pictures.length, 2);
  pictures[0](); await settle(); await tick(ARRIVAL + 800); assert.equal(view.sitting, 'arriving', 'leaning over a table with nothing on it'); assert.equal(view.seat.ready, false); assert.equal(view.jigsawTable.state, null); assert.equal(root.inert, true);
  pictures[1](); await settle(); await tick(ARRIVAL + 800); assert.equal(view.sitting, 'table'); assert.deepEqual(view.jigsawTable.state, tipOut(9)); assert.equal(view.jigsawFailed, false);
});
test('a table that cannot be closed or put away still gives way to the painting', async t => {
  const warnings = quietWarnings(t), {view, root, sitDown} = await deskRig(t, {kept: tipOut(9)}); await sitDown();
  const {jigsawTable: table} = view; let shown = null, released = 0;
  table.close = () => { throw new Error('stuck'); }; table.dispose = () => { throw new Error('stuck fast'); };
  view.onFailure = () => { shown = [root.hidden, view.sitting]; };
  view.loseContext({preventDefault() {}}); assert.deepEqual(shown, [true, null]);
  Object.assign(view, {finishShip() {}, scope: null, keys: {dispose() {}}, media: {removeEventListener() {}}, canvas: {removeEventListener() {}, style: {}}, releaseScene() { released++; }, visibility: null, keyCancel: null, blur: null});
  const before = globalThis.removeEventListener; globalThis.removeEventListener = () => {}; document.removeEventListener ??= () => {};
  try { view.dispose(); } finally { globalThis.removeEventListener = before; }
  assert.equal(released, 1); assert.equal(view.jigsawTable, null); assert.equal(root.hidden, true); assert.ok(ofPuzzles(warnings).length >= 2);
});

// ── The puzzles in the room ──
const HALL = {...AT_DESK, position: [10, .8]};
const joined = (loose = false) => ({order: Array.from({length: 200}, (_, i) => i), pieces: Array.from({length: 200}, (_, i) => loose && i === 199 ? {x: 105000, y: 58000, turn: 0, group: 199}
  : {x: 31500 + i % 20 * 3000, y: 17800 + Math.floor(i / 20) * 3375, turn: 0, group: 0})});
const asking = () => { const asked = []; return {asked, picture: async url => { asked.push(url.replace(/.*\//, '').replace(/\?.*/, '')); }}; };
const inRoom = view => { const parts = {desk: false, boxes: false, frames: 0}; view.inside.scene.getObjectByName('puzzles')?.traverse(o => { if (!o.isMesh || !o.visible) return; const p = o.geometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const [a, z] = [p.getX(i), p.getY(i)]; if (z > 1.2) parts.frames = Math.max(parts.frames, a); else if (a < 13.18) parts.boxes = true; else parts.desk = true; } }); parts.frames = +parts.frames.toFixed(3); return parts; };

test('the key that tells a returning visitor is the one the puzzles are kept under', () => assert.equal(PUZZLE_KEY, JIGSAW_KEY));
test('a new visitor asks for nothing until they step into the study, and then the boxes are there', async t => {
  const {asked, picture} = asking(), {view, tick} = await deskRig(t, {state: HALL, picture});
  view.desk = view.deskRequest = null; await tick(400);
  assert.equal(view.deskRequest, null); assert.equal(view.layingDesk, null); assert.deepEqual(asked, []); assert.equal(view.inside.scene.getObjectByName('puzzles'), undefined);
  view.state = {...AT_DESK}; await tick(400); await view.layingDesk; await tick(80);
  assert.deepEqual(inRoom(view), {desk: false, boxes: true, frames: 0}); assert.deepEqual(asked, view.desk.available().map(p => `${p.id}-small.webp`), 'once, and only for a box that is there');
});
test("a returning visitor's own puzzle is on the desk before they come in, and nothing more is asked for", async t => {
  const {asked, picture} = asking(), {view, tick} = await deskRig(t, {state: HALL, kept: tipOut(9), picture});
  await tick(400); await view.layingDesk; assert.deepEqual(inRoom(view), {desk: true, boxes: true, frames: 0}); assert.deepEqual(asked, ['cottage-small.webp']);
});
test("a returning visitor's puzzles wait until every room is built", async t => {
  const {asked, picture} = asking(), {view, tick} = await deskRig(t, {state: HALL, kept: tipOut(9), picture}); let pending = ['bath'];
  Object.defineProperty(view.inside, 'pending', {get: () => pending});
  await tick(400); assert.ok(view.layingDesk === null); assert.deepEqual(asked, []);
  pending = []; await tick(400); assert.ok(view.layingDesk); await view.layingDesk; assert.deepEqual(asked, ['cottage-small.webp']);
});
test('a picture finished but never hung is on the wall, and the desk is clear', async t => {
  const {view, tick, sitDown} = await deskRig(t, {state: HALL, kept: joined(), done: 5});
  await tick(400); await view.layingDesk; assert.deepEqual(inRoom(view), {desk: false, boxes: true, frames: view.desk.PUZZLES[0].wall[1]});
  view.state = {...AT_DESK}; await sitDown(); assert.equal(view.jigsawTable.boxes.shown, true); assert.equal(view.jigsawTable.puzzle, null);
});
test('the description has of the puzzles just what is drawn, while the visitor is in the study', async t => {
  const told = view => sceneText({world: {epoch: 0, nest: {stage: 'built'}}}, 0, {room: view.room, furnished: view.furnished, skippedPieces: view.skippedPieces, puzzle: view.puzzlesShown}).description, puzzling = /puzzle|jigsaw/i;
  const pictures = [], {view, tick, settle} = await deskRig(t, {kept: tipOut(9), picture: () => new Promise((yes, no) => pictures.push({yes, no}))});
  assert.doesNotMatch(told(view), puzzling, 'before anything is there'); await tick(400); await settle(); assert.match(told(view), /puzzle box(es are stacked| lies) on the desk\. /); assert.doesNotMatch(told(view), /unfinished/, 'its picture is still loading');
  for (const {yes} of pictures) yes(); await settle(); await tick(100); await view.layingDesk; assert.match(told(view), /An unfinished jigsaw of “The Lakeside Cottage” lies beside (it|them)\. /); assert.doesNotMatch(told(view), /frame/);
  view.state = {...HALL}; assert.doesNotMatch(told(view), puzzling, 'from the hall'); view.state = {...AT_DESK}; assert.match(told(view), puzzling);
  quietWarnings(t); view.deskFailure(new Error('lost')); assert.doesNotMatch(told(view), puzzling, 'after a failure');
});
test('a hung picture is described once it can be seen, and not if it will not load', async t => {
  const told = view => sceneText({world: {epoch: 0, nest: {stage: 'built'}}}, 0, {room: view.room, furnished: view.furnished, puzzle: view.puzzlesShown}).description;
  for (const loads of [true, false]) { const {view, tick} = await deskRig(t, {kept: joined(), done: 5, picture: async () => { if (!loads) throw new Error('404'); }}); await tick(400); await view.layingDesk; await tick(100);
    if (loads) assert.match(told(view), /A finished jigsaw of “The Lakeside Cottage” hangs in a frame on the front wall\. /); else assert.doesNotMatch(told(view), /finished jigsaw/); view.disposed = true; view.inside.dispose(); t.mock.restoreAll(); }
});
test('a bare study, one without its desk, and ?puzzle=0 have none of it', async t => {
  for (const [name, options, spoil] of [['bare', {interior: bareInterior(I)}], ['no desk', {}, view => { view.inside = Object.create(view.inside, {skipped: {value: ['desk', 'desk-lamp']}}); }], ['off', {}, view => { view.puzzles = false; }]]) {
    const {view, tick} = await deskRig(t, {kept: tipOut(9), ...options}); spoil?.(view); await tick(400); await view.layingDesk;
    assert.equal(view.inside.scene.getObjectByName('puzzles'), undefined, name); assert.deepEqual(view.puzzlesShown, {boxes: 0, unfinished: null, hung: [], atTable: false}, name); view.disposed = true; view.inside.dispose(); t.mock.restoreAll();
  }
});
test('with no desk nothing of the puzzles is asked for, even in the study', async t => {
  for (const [name, options, skipped] of [['bare', {interior: bareInterior(I)}, []], ['an unfurnished study', {interior: withoutRooms(I, ['study'], {keepQueue: true})}, []], ['a desk that could not be built', {}, ['desk', 'desk-lamp']]]) {
    const {asked, picture} = asking(), {view, tick} = await deskRig(t, {kept: tipOut(9), picture, ...options}); view.desk = view.deskRequest = null; if (skipped.length) view.inside = Object.create(view.inside, {skipped: {value: skipped}});
    await tick(400); assert.equal(view.deskRequest, null, name); assert.equal(view.layingDesk, null, name); assert.deepEqual(asked, [], name); view.disposed = true; view.inside.dispose(); t.mock.restoreAll();
  }
});
test('getting up leaves on the desk just what was on the table, with a held piece put down', async t => {
  const {view, root, tick, sitDown, record} = await deskRig(t, {kept: tipOut(9)}); await tick(200); await view.layingDesk;
  const shown = []; const {show} = view.studyDesk; view.studyDesk.show = function(table) { shown.push(table); return show.call(this, table); };
  await sitDown(); root.size = {width: 1440, height: 900}; view.jigsawTable.resize(); await tick(40);
  const table = view.jigsawTable, piece = table.state.order.at(-1), p = table.state.pieces[piece], x = 720 + (p.x - table.view.x) * table.view.scale / 100, y = 450 + (p.y - table.view.y) * table.view.scale / 100;
  table.canvas.fire('pointerdown', x, y); table.canvas.fire('pointermove', x - 40, y + 30); view.stand();
  assert.equal(shown.at(-1).id, 'cottage'); assert.ok(shown.at(-1).sprites); assert.deepEqual(shown.at(-1).state, record().state); await tick(ARRIVAL); assert.equal(view.sitting, null); assert.equal(inRoom(view).desk, true);
});
test('a room laid out late, with the visitor already at the table, takes what is on the table and not what was saved', async t => {
  const {asked, picture} = asking(), {view, root, tick, sitDown, record} = await deskRig(t, {kept: tipOut(9), picture}), {layDesk} = view; view.layDesk = async () => {};
  await sitDown(); root.size = {width: 1440, height: 900}; view.jigsawTable.resize(); await tick(40); assert.equal(view.studyDesk, null);
  const table = view.jigsawTable, piece = table.state.order.at(-1), p = table.state.pieces[piece], x = 720 + (p.x - table.view.x) * table.view.scale / 100, y = 450 + (p.y - table.view.y) * table.view.scale / 100;
  table.canvas.fire('pointerdown', x, y); table.canvas.fire('pointermove', x - 40, y + 30); assert.notDeepEqual(table.state, record().state);
  const before = asked.length; await layDesk.call(view);
  assert.equal(inRoom(view).desk, true); assert.equal(asked.length, before, 'nothing more is asked for: the table has it all'); assert.equal(view.sitting, 'table');
});
test('a finished picture is hung on the way up: the chair, a turn to its frame, and then their feet', async t => {
  for (const press of ['Hang it on the wall', 'Step back', 'Escape']) {
    const {view, root, tick, sitDown, storage} = await deskRig(t, {kept: joined(), done: null}), state = structuredClone(view.state);   // whole, though nobody has been told
    await tick(200); await view.layingDesk; await sitDown(); assert.equal(view.jigsawTable.whole, 'cottage'); root.size = {width: 1440, height: 900}; view.jigsawTable.resize(); await tick(2600);
    const find = node => node.textContent === press ? node : node.children.map(find).find(Boolean); if (press === 'Escape') view.stand(); else { assert.equal(find(root).hidden, false); find(root).click(); }
    assert.equal(view.sitting, 'leaving'); assert.equal(view.hung, 'cottage'); assert.equal(JSON.parse(storage.getItem(JIGSAW_KEY)).open, null);
    assert.deepEqual(inRoom(view), {desk: false, boxes: true, frames: view.desk.PUZZLES[0].wall[1]});
    const phases = new Set; for (let ms = 0; view.sitting && ms < 9000; ms += 40) { await tick(40); if (view.seated) phases.add(view.seated.phase); }
    assert.ok(phases.has('looking')); assert.equal(view.sitting, null); assert.deepEqual(view.state, state); assert.equal(view.canSit, true); view.disposed = true; t.mock.restoreAll();
  }
});
test('without its boxes and frames the study is still a study and the table still a table', async t => {
  const warnings = quietWarnings(t), {view, tick, sitDown, record} = await deskRig(t, {kept: joined(true)}); view.inside.attach = () => { throw new Error('no'); };
  await tick(200); await view.layingDesk; assert.equal(view.deskFailed, true); assert.equal(ofPuzzles(warnings).length, 1);
  await sitDown(); assert.equal(view.sitting, 'table'); view.stand(); await tick(ARRIVAL); assert.equal(view.sitting, null); assert.equal(view.jigsawFailed, false); assert.equal(view.canSit, true); assert.ok(record());
});
test('a desk that fails while they are at the table does not keep them there', async t => {
  const warnings = quietWarnings(t), {view, tick, sitDown} = await deskRig(t, {kept: tipOut(9)}); await tick(200); await view.layingDesk; await sitDown();
  view.studyDesk.show = () => { throw new Error('no'); }; view.stand(); await tick(ARRIVAL); assert.equal(view.sitting, null); assert.equal(view.deskFailed, true); assert.equal(view.jigsawFailed, false); assert.equal(ofPuzzles(warnings).length, 1);
  assert.equal(view.inside.scene.getObjectByName('puzzles'), undefined);
});
test('a table that cannot be put down leaves nothing listening behind it, and the piece before is kept', async t => {
  for (const spoiled of ['putDown', 'close']) {
    const warnings = quietWarnings(t), {view, root, document, tick, sitDown, record} = await deskRig(t, {kept: tipOut(9)}); await sitDown();
    const table = view.jigsawTable; let heard = 0; table.resize = () => { heard++; }; table[spoiled] = () => { throw new Error('no'); };
    document.defaultView.dispatchEvent(new Event('resize')); assert.equal(heard, 1);
    view.jigsawFailure(new Error('lost')); await tick(ARRIVAL);
    document.defaultView.dispatchEvent(new Event('resize')); assert.equal(heard, 1, `${spoiled}: it still listens`); assert.equal(view.jigsawTable, null); assert.equal(root.hidden, true, spoiled); assert.equal(view.sitting, null);
    assert.ok(ofPuzzles(warnings).length >= 1); assert.deepEqual(record().state, tipOut(9)); view.disposed = true; t.mock.restoreAll();
  }
});
test('with reduced motion the frame is shown still, and fades to where they stood', async t => {
  const {view, tick, sitDown, document} = await deskRig(t, {kept: joined(), motion: false}); await tick(200); await view.layingDesk; await sitDown(); await tick(1400);
  const copies = []; view.canvas = {width: 1440, height: 900, after(node) { copies.push(node); node.remove = () => { node.gone = true; }; }};
  view.stand(); const eyes = new Set, ghosts = []; let ms = 0;
  for (; view.sitting && ms < 9000; ms += 40) { await tick(40); if (view.sitting) eyes.add([...view.camera.position.toArray(), view.camera.rotation.y].map(v => v.toFixed(4)).join()); if (copies[0] && !copies[0].gone) ghosts.push(+copies[0].style.opacity); }
  assert.equal(eyes.size, 2, 'the frame, and where they stood'); assert.ok(ms >= 1600 + 2 * 300 && ms <= 1600 + 2 * 350 + 120, `${ms} ms`);
  assert.equal(copies.length, 1); assert.equal(copies[0].gone, true); assert.equal(copies[0].width, 0, 'given back'); assert.equal(ghosts[0], 1); assert.ok(ghosts.length > 5 && ghosts.every((v, i) => !i || v <= ghosts[i - 1])); assert.ok(document);
});
test('a frame that cannot be copied is left without a fade, and a visit cut off takes its copy with it', async t => {
  for (const broken of [true, false]) {
    const {view, tick, sitDown} = await deskRig(t, {kept: joined(), motion: false}); await tick(200); await view.layingDesk; await sitDown(); await tick(1400); let copy = null;
    view.canvas = {width: 1440, height: 900, after(node) { if (broken) throw new Error('no'); copy = node; node.remove = () => { node.gone = true; }; }};
    view.stand(); if (broken) { await tick(2600); assert.equal(view.sitting, null); assert.equal(view.jigsawFailed, false); }
    else { for (let i = 0; !copy && i < 90; i++) await tick(40); assert.ok(copy); view.unseat(); assert.equal(copy.gone, true); }
    view.disposed = true; t.mock.restoreAll();
  }
});
test('started again elsewhere, a picture they go to hang is left on the desk in pieces', async t => {
  const {view, root, tick, sitDown, storage} = await deskRig(t, {kept: joined()}); await tick(200); await view.layingDesk; await sitDown(); root.size = {width: 1440, height: 900}; view.jigsawTable.resize(); await tick(2600);
  const other = new JigsawMemory({storage, ids: ['cottage']}), {done} = other.load('cottage'); other.save('cottage', {state: tipOut(3), view: null, done}); other.open = 'cottage';
  view.jigsawTable.hangButton.click(); assert.equal(JSON.parse(storage.getItem(JIGSAW_KEY)).open, 'cottage'); assert.equal(view.hung, 'cottage', 'the place of the button is still kept clear'); assert.equal(inRoom(view).desk, true);
  const phases = new Set; while (view.sitting) { await tick(40); if (view.seated) phases.add(view.seated.phase); } assert.ok(!phases.has('looking')); assert.equal(inRoom(view).desk, true);
});
test('someone who sits down before the room is finished still has their puzzles in it, and the turn to the frame', async t => {
  const {view, root, tick, sitDown} = await deskRig(t, {kept: joined()}); const {inside} = view; let left = 3;
  view.inside = Object.create(inside, {pending: {get: () => left ? ['study'] : []}, buildNext: {value: () => { left = Math.max(0, left - 1); return null; }}});
  await sitDown(); await view.layingDesk; assert.equal(left, 0, 'the room goes on being built'); assert.ok(view.studyDesk);
  root.size = {width: 1440, height: 900}; view.jigsawTable.resize(); await tick(2600); view.stand(); assert.equal(inRoom(view).frames, view.desk.PUZZLES[0].wall[1]);
  const phases = new Set; while (view.sitting) { await tick(40); if (view.seated) phases.add(view.seated.phase); } assert.ok(phases.has('looking'));
});
test('a returning visitor in the yard has nothing asked for, even with the cabin built', async t => {
  const {asked, picture} = asking(), {view, tick} = await deskRig(t, {state: {...S.arrival, place: 'yard'}, kept: tipOut(9), picture}); view.desk = view.deskRequest = null;
  const {drawTable} = view; await tick(400); assert.equal(view.layingDesk, null); assert.equal(view.deskRequest, null); assert.deepEqual(asked, []); assert.ok(drawTable);
  view.state = {...HALL}; await tick(400); await view.layingDesk; assert.deepEqual(asked, ['cottage-small.webp']);
});
