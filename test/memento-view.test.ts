// When SpaceView loads the things to find, and what it tells them. Apart from space-view.test.ts, which is at its length limit.
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';
import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {SpaceView} from '../public/space/space-view.ts';
import {tapInput} from '../public/space/tap-walk.ts';
import {MEMENTOS_KEY} from '../public/space/mementos/visit.ts';
import {openMementos} from '../public/space/mementos/host.ts';
import {required} from '../shared/guards.ts';
import {LAKESIDE_DRESSING as D} from '../shared/lakeside-dressing.ts';
import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import {LAKESIDE_SPACE as S} from '../shared/lakeside-space.ts';
import {restHeight} from '../shared/resting.ts';
import {buildScene} from '../public/space/scene/index.ts';
import {stubArt} from './stub-art.ts';
import {store} from './jigsaw-page.ts';

const quietWarnings = (t: TestContext) => { const warnings: unknown[][] = []; t.mock.method(console, 'warn', (...args: unknown[]) => warnings.push(args)); return warnings; };
const memento = (id: string) => required(MEMENTOS.find(m => m.id === id), id);
const {parts} = buildScene(THREE, {space: S, dressing: D, art: stubArt()});

// A view standing where a thing is arrived at, turned to it, with the yard built and nothing drawn.
const standing = (id: string, storage = store()) => {
  const {home, arrive} = memento(id), [x, y] = arrive.position, far = Math.hypot(home.position[0] - x, home.position[1] - y);
  const state = {place: 'yard', position: [x, y], yaw: Math.atan2(home.position[0] - x, home.position[1] - y), pitch: 0};
  const view = Object.create(SpaceView.prototype), camera = new THREE.PerspectiveCamera(50, 1, .1, 200);
  const eye = new THREE.Vector3(x, restHeight(arrive) + S.eyeHeight, -y), top = restHeight(home) + (home.height ?? 0);
  camera.position.copy(eye); camera.lookAt(home.position[0], top, -home.position[1]); camera.updateMatrixWorld();
  Object.assign(view, {space: S, dressing: D, interior: I, inside: null, state, shown: true, camera, scene: new THREE.Scene(), yard: {parts}, storage, travel: null, route: null, glideFrom: null, treehouse: false,
    canvas: {getBoundingClientRect: () => ({left: 0, top: 0, width: 100, height: 100})}, renderer: {}});
  Object.defineProperty(view, 'motion', {value: false, configurable: true});
  parts.terrain.parent?.updateMatrixWorld(true);
  view.mementos = openMementos(THREE, view);
  const tell = () => { view.tellMementos((visit: {look(at: unknown): void}) => visit.look(view.atLarge ? view.state : null)); return view.mementos?.offer ?? null; };
  /** Until all that lie in the yard are drawn, one in a frame. */
  const drawn = () => { for (let i = 0; i < 5; i++) tell(); };
  return {view, tell, drawn, state, far, storage};
};

test('nothing is offered during a crossing, at the telescope, desk, or a ship station', () => {
  const {view, tell, drawn} = standing('stone');
  assert.equal(tell(), null, 'not before it is drawn'); drawn(); assert.equal(tell()?.id, 'stone');
  const during = (name: string, change: Record<string, unknown>) => {
    const was = Object.fromEntries(Object.keys(change).map(key => [key, view[key]]));
    Object.assign(view, change); assert.equal(tell(), null, name); Object.assign(view, was); assert.equal(tell()?.id, 'stone', `after ${name}`);
  };
  during('a crossing', {passage: {busy: true}});
  during('going to the telescope', {openingScope: {}}); during('at the telescope', {observing: true, scope: {shaded: false}});
  during('sitting down', {openingJigsaw: {}}); during('at the desk', {seated: {phase: 'table'}});
  during('boarding', {openingShip: {stage: 'opening'}});
  for (const mode of ['log', 'signal']) during(`at the ship’s ${mode}`, {shipPreview: {controls: {state: {mode}}}});
  during('before the first view', {shown: false});
  for (const state of ['leaving', 'boarding']) during(`while ${state}`, {travel: {state, canGo: () => true}});
  view.travel = {state: 'preparing', canGo: () => true}; assert.equal(tell()?.id, 'stone', 'while a place is only being made ready, nothing has changed here');
});

test('a pick through an object reaches the floor behind it', () => {
  const {view, tell} = standing('stone'); tell(); tell(); tell();
  let meshes = 0; view.scene.traverse((o: THREE.Object3D) => { if (o.name.startsWith('memento')) meshes++; }); assert.ok(meshes >= 2);
  view.scene.add(...[parts.terrain].map(mesh => mesh.clone())); view.scene.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(0, 0), view.camera);
  assert.ok(ray.intersectObject(view.scene, true).length > 0); assert.ok(ray.intersectObject(view.scene, true).every(hit => !hit.object.name.startsWith('memento')));
  assert.equal(view.walkToScreen(50, 50), true);
  const [x, y] = required(view.route, 'route').points.at(-1), [hx, hy] = memento('stone').home.position; assert.ok(Math.hypot(x - hx, y - hy) < .3, 'to the ground under it');
});

test('what is set down is looked down at through the view, at once while nothing may move, and from the ship’s own camera aboard', () => {
  const page = {width: 1200, height: 800, covered: []}, at = {yaw: 0, pitch: 0}, setUp = (motion: boolean) => {
    const {view, tell, drawn} = standing('stone'); drawn(); assert.ok(view.mementos.take('stone')); assert.ok(view.mementos.setDown('stone', view.state)); for (let i = 0; i < 4; i++) tell();
    Object.defineProperty(view, 'motion', {value: motion, configurable: true}); at.yaw = view.state.yaw; view.mementos.show('stone', page); assert.ok(view.turning); return view;
  };
  const still = setUp(false), whole = still.turning(at)[1]; assert.ok(whole < -.2); assert.equal(still.turning(at), null);
  const moving = setUp(true); assert.ok(Math.abs(moving.turning(at)[1]) < .01, 'it only begins'); moving.shipPaused = true; assert.ok(Math.abs(moving.turning(at)[1] - whole) < 1e-9, 'a paused view is still too'); assert.equal(moving.turning(at), null);
  const gone = setUp(true); gone.mementos.take('stone'); assert.equal(gone.turning, null);
  // From higher up it lies further down.
  const aboard = setUp(false), camera = aboard.camera.clone(); camera.position.y += 1; aboard.shipPreview = {camera}; assert.ok(aboard.turning(at)[1] < whole - .1);
});

test('a tap on the seed packet walks to where it is reached from, and turns to it', () => {
  const {view, tell} = standing('seeds'), {home, arrive} = memento('seeds'); for (let i = 0; i < 4; i++) tell();
  // From two metres back.
  const [x, y] = arrive.position, away = Math.atan2(x - home.position[0], y - home.position[1]);
  view.state = {...view.state, position: [x + .8 * Math.sin(away), y + .8 * Math.cos(away)], yaw: view.state.yaw + 1};
  assert.equal(view.walkToScreen(50, 50), true);
  const route = required(view.route, 'route'); assert.deepEqual(route.points.at(-1), arrive.position);
  // There, it only turns.
  const pose = {place: 'yard', position: [x, y], yaw: view.state.yaw, pitch: 0}, to = Math.atan2(home.position[0] - x, home.position[1] - y); route.points = [[x, y]];
  for (let i = 0; i < 200; i++) { const input = tapInput(route, pose, .033); if (!input) break; assert.equal(input.forward, 0); pose.yaw += required(input.look, 'look')[0]; }
  assert.ok(Math.abs(Math.atan2(Math.sin(pose.yaw - to), Math.cos(pose.yaw - to))) < .03); assert.equal(tapInput(route, pose, .033), null);
});

test('one that throws is dropped whole with one warning, and what is saved stays', t => {
  const warnings = quietWarnings(t), storage = store(), {view, tell, drawn} = standing('stone', storage); drawn(); assert.ok(view.mementos.take('stone'));
  const kept = storage.getItem(MEMENTOS_KEY); assert.ok(kept); tell(); tell(); assert.ok(view.scene.children.length);
  view.turning = () => [0, 0]; view.mementos.look = () => { throw new Error('a broken thing'); };
  assert.equal(tell(), null); assert.equal(tell(), null);
  assert.equal(view.mementos, null); assert.equal(warnings.length, 1); assert.equal(view.scene.children.length, 0, 'none is left lying about'); assert.equal(view.turning, null, 'nor is anything waited for');
  assert.equal(storage.getItem(MEMENTOS_KEY), kept);
});

test('they are asked for unless switched off, and after the first view', async t => {
  const warnings = quietWarnings(t), make = (on: boolean) => { const {view} = standing('stone'); view.mementos = null; view.mementosOn = on; return view; };
  const off = make(false); off.loadMementos(); assert.equal(off.mementosRequest, undefined);
  const on = make(true); on.loadMementos(); assert.equal(on.mementos, null); await on.mementosRequest; assert.ok(on.mementos);
  const gone = make(true), blank = make(true); gone.loadMementos(); gone.disposed = true; await gone.mementosRequest; assert.equal(gone.mementos, null); assert.equal(warnings.length, 0);
  // Without its sparks nothing would mark an object: then there are none, however often they are asked for.
  Object.defineProperty(THREE.ShaderMaterial.prototype, 'customProgramCacheKey', {configurable: true, set() { throw new Error('no sparks'); }}); t.after(() => Reflect.deleteProperty(THREE.ShaderMaterial.prototype, 'customProgramCacheKey'));
  blank.loadMementos(); await blank.mementosRequest; blank.loadMementos(); await blank.mementosRequest; assert.equal(blank.mementos, null); assert.equal(warnings.length, 1);
});

test('objects that come late are there wherever the visitor is by then, and what threw while running is not asked for again', async t => {
  const warnings = quietWarnings(t), storage = store(), {view, tell, drawn} = standing('stone', storage); view.mementos.dispose(); view.mementos = null; view.mementosOn = true;
  const load = view.importMementos.bind(view); let down = true; view.importMementos = () => down ? Promise.reject(new Error('not sent')) : load();
  view.loadMementos(); await view.mementosRequest; assert.equal(view.mementos, null); assert.equal(view.mementosRequest, undefined); assert.equal(storage.getItem(MEMENTOS_KEY), null);
  down = false; view.loadMementos(); await view.mementosRequest; drawn(); assert.equal(tell()?.id, 'stone');
  view.mementos.look = () => { throw new Error('a broken thing'); }; tell(); assert.equal(view.mementos, null); const was = view.mementosRequest; view.loadMementos(); assert.equal(view.mementosRequest, was); assert.equal(warnings.length, 2);
});

test('when the ways between places did not come, they are asked for by the next offer, and Go to is there without a reload', async () => {
  const {view, tell, drawn} = standing('stone'); view.mementosOn = true; drawn(); assert.ok(view.travelRequest, 'by the first'); view.travelRequest = undefined;
  assert.ok(view.mementos.take('stone')); assert.ok(view.travelRequest, 'by picking up'); await view.travelRequest; assert.ok(view.travel);
  view.state = {place: 'yard', position: [6, 3], yaw: 0, pitch: 0}; tell(); assert.ok(view.mementos.setDown('stone', view.state)); assert.equal(tell()?.goTo, memento('stone').goTo);
  const {view: off, drawn: seen} = standing('stone'); off.mementosOn = false; seen(); assert.equal(off.travelRequest, undefined);
});

test('they go with the scene, and the grass grows back', t => {
  const {view, tell} = standing('stone'), cards = parts.cover.children.filter(o => o instanceof THREE.InstancedMesh);
  view.mementos.dispose(); const whole = cards.map(c => c.instanceMatrix.array.slice()), asBefore = () => cards.every((c, i) => c.instanceMatrix.array.every((v, k) => v === whole[i][k]));
  view.mementos = openMementos(THREE, view); for (let i = 0; i < 4; i++) tell();
  assert.ok(view.scene.children.length); assert.equal(asBefore(), false);
  const had = Object.getOwnPropertyDescriptor(globalThis, 'removeEventListener'); Object.defineProperty(globalThis, 'removeEventListener', {configurable: true, value() {}});
  t.after(() => { if (had) Object.defineProperty(globalThis, 'removeEventListener', had); else Reflect.deleteProperty(globalThis, 'removeEventListener'); });
  view.yard = null; view.releaseScene(null);
  assert.equal(view.mementos, null); assert.equal(view.scene.children.length, 0); assert.ok(asBefore());
});

test('one that can’t be put away does not keep the rest of the scene', t => {
  const warnings = quietWarnings(t), {view} = standing('stone'), gone: string[] = [], had = Object.getOwnPropertyDescriptor(globalThis, 'removeEventListener');
  Object.defineProperty(globalThis, 'removeEventListener', {configurable: true, value() {}});
  t.after(() => { if (had) Object.defineProperty(globalThis, 'removeEventListener', had); else Reflect.deleteProperty(globalThis, 'removeEventListener'); });
  view.mementos.dispose = () => { throw new Error('stuck'); };
  view.yard = {dispose() { gone.push('yard'); }}; view.art = {dispose() { gone.push('art'); }};
  assert.doesNotThrow(() => view.releaseScene({dispose() { gone.push('renderer'); }}));
  assert.deepEqual(gone, ['yard', 'art', 'renderer']); assert.equal(view.mementos, null); assert.equal(view.renderer, null); assert.equal(warnings.length, 1);
});

test('the page tells them what another tab has stored', () => {
  // The page's script needs a page, so its listener is run by itself.
  const line = required(readFileSync(new URL('../public/app.ts', import.meta.url), 'utf8').split('\n').find(text => text.startsWith("addEventListener('storage'")), 'the listener');
  const told: string[] = [], hear = (name: string) => (tell: (part: {storageChanged(key: string | null): void}) => void) => tell({storageChanged: key => told.push(`${name} ${key}`)});
  let listener: ((event: {key: string}) => void) | undefined;
  const painting: Record<string, unknown> = {tellExplorer: hear('map'), tellMementos: hear('things')};
  const page = {fieldNotes: {storageChanged() { told.push('notes'); }}, painter: painting, addEventListener(_: string, fn: typeof listener) { listener = fn; }};
  runInNewContext(stripTypeScriptTypes(line), page); required(listener, 'listener')({key: MEMENTOS_KEY});
  assert.deepEqual(told, ['notes', `map ${MEMENTOS_KEY}`, `things ${MEMENTOS_KEY}`]);
  page.painter = {}; assert.doesNotThrow(() => required(listener, 'listener')({key: 'a'}), 'the painting has neither');
});
