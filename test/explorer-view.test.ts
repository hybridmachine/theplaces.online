// What SpaceView tells the map, and when it loads it. Apart from space-view.test.ts, which is at its length limit.
import test from 'node:test';
import assert from 'node:assert/strict';
import {SpaceView} from '../public/space/space-view.ts';
import {createPassage} from '../public/space/passage.ts';
import {LAKESIDE_DRESSING as D, doorPosition} from '../shared/lakeside-dressing.ts';
import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {LAKESIDE_SPACE as S} from '../shared/lakeside-space.ts';
import {doorOutward} from '../shared/threshold.ts';
import {store} from './jigsaw-page.ts';

const quietWarnings = (t: import('node:test').TestContext) => { const warnings: unknown[][] = []; t.mock.method(console, 'warn', (...args: unknown[]) => warnings.push(args)); return warnings; };

// A SpaceView outside the front door with its own step, walker and passage, a cabin that counts as built, and nothing drawn.
const walker = (t: import('node:test').TestContext) => {
  let clock = 1000; t.mock.method(performance, 'now', () => clock);
  const out = doorOutward(S), [dx, dy] = doorPosition(S, D), input = {forward: 0, strafe: 0, turn: 0, tilt: 0, fast: false};
  const view = Object.create(SpaceView.prototype);
  Object.assign(view, {space: S, dressing: D, interior: I, passage: createPassage({space: S, dressing: D, interior: I, motion: () => true}),
    state: {place: 'yard', position: [dx + out[0] * .6, dy + out[1] * .6], yaw: Math.atan2(-out[0], -out[1]), pitch: 0},
    inside: {pending: [], furnished: true, skipped: [], buildRest() {}, buildNext() {}}, interiorArtFailed: true,
    canvas: {style: {opacity: '1'}}, yard: {setDoor() {}}, look: [0, 0], looked: false, lastStep: null, glideFrom: null, route: null,
    memory: {note() {}}, keys: {input: () => ({...input}), moving: () => input.forward !== 0}});
  const step = () => { clock += 33; view.step(); };
  return {view, input, step};
};

test('walking, arriving and being aboard are all noted, a crossing is not', t => {
  const {view, input, step} = walker(t);
  const noted: {place: string | undefined; busy: boolean}[] = [];
  view.explorer = {note(at: {place?: string}) { noted.push({place: at.place, busy: !!view.passage.busy}); }};
  step();
  assert.deepEqual(noted, [{place: 'yard', busy: false}], 'a new visitor, standing still');
  input.forward = 1;
  let busy = 0;
  for (let i = 0; i < 200 && !(view.state.place === 'cabin' && !view.passage.busy); i++) { step(); if (view.passage.busy) busy++; }
  input.forward = 0; step();
  assert.ok(busy > 1, 'crossed the door');
  assert.equal(noted.at(-1)?.place, 'cabin');
  assert.ok(noted.every(n => !n.busy), 'nothing noted in the middle of a crossing');

  noted.length = 0;
  view.state = {place: 'ship', surface: 'weather', position: [10, 0], yaw: 0, pitch: 0, home: {...view.state}};
  view.shipPreview = {step() {}, pose: {surface: 'weather', position: [10, 0], yaw: 0, pitch: 0}, nav: {walking: false}};
  view.openingShip = null;
  step();
  assert.deepEqual(noted.map(n => n.place), ['ship']);
  view.openingShip = {stage: 'returning'};
  step();
  assert.equal(noted.length, 1, 'not while the glass is closing');
});

test('a map that throws is dropped with one warning, and walking goes on', t => {
  const warnings = quietWarnings(t), {view, input, step} = walker(t);
  let calls = 0;
  view.explorer = {note() { calls++; throw new Error('a broken map'); }};
  step();
  const before = [...view.state.position];
  input.forward = 1; step();
  assert.equal(calls, 1); assert.equal(view.explorer, null);
  assert.equal(warnings.length, 1);
  assert.notDeepEqual(view.state.position, before);
});

test('a map that throws when another tab writes is dropped in the same way', t => {
  const warnings = quietWarnings(t), {view} = walker(t), keys: (string | null)[] = [];
  view.explorer = {storageChanged(key: string | null) { keys.push(key); if (key === null) throw new Error('a broken map'); }};
  const changed = (key: string | null) => view.tellExplorer((map: {storageChanged(key: string | null): void}) => map.storageChanged(key));
  changed('a'); assert.ok(view.explorer);
  changed(null); changed('b');
  assert.deepEqual(keys, ['a', null]);
  assert.equal(view.explorer, null);
  assert.equal(warnings.length, 1);
});

// A SpaceView on a stand-in page whose context answers enough for three's renderer, with the scene itself left unbuilt.
const shownView = (t: import('node:test').TestContext, search = '') => {
  const events = {addEventListener() {}, removeEventListener() {}};
  const browser = {window: events, document: events, ...events, matchMedia: () => events, innerWidth: 800, innerHeight: 600,
    location: {search}, localStorage: store()};
  for (const [name, value] of Object.entries(browser)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    t.after(() => previous ? Object.defineProperty(globalThis, name, previous) : Reflect.deleteProperty(globalThis, name));
    Object.defineProperty(globalThis, name, {configurable: true, value});
  }
  // Each constant answers to its own name, so that getParameter can tell the version string from the rest.
  const answers: Record<string, unknown> = {
    getParameter: (name: unknown) => name === 'VERSION' ? 'WebGL 2.0' : new Proxy([0, 0, 0, 0], {get: (a, key) => key === 'indexOf' ? () => 0 : Reflect.get(a, key)}),
    getShaderPrecisionFormat: () => ({precision: 1}), getContextAttributes: () => ({}), getExtension: () => null,
  };
  const gl = new Proxy({}, {get: (_, key) => typeof key === 'string' && /^[A-Z]/.test(key) ? key : answers[String(key)] ?? (() => ({}))});
  const view = new SpaceView({getContext: () => null});
  Object.assign(view, {canvas: {...events, getContext: () => gl}});
  view.build = async () => true;
  return view;
};
// Read through a call, so that an earlier assertion does not narrow what the type checker thinks is there.
const loaded = (view: SpaceView) => view.explorer;
const request = (view: SpaceView) => view.explorerRequest;

test('the explorer is loaded only after the first view', async t => {
  const view = shownView(t);
  let built = false;
  view.build = async () => { assert.equal(request(view), undefined, 'nothing is asked for while the view is built'); assert.equal(view.shown, false); return built = true; };
  assert.equal(await view.init(), true);
  assert.ok(built);
  assert.equal(loaded(view), null, 'init does not wait for it');
  await request(view);
  assert.equal(loaded(view)?.kept, true);
});

test('?map=0 never loads it', async t => {
  const view = shownView(t, '?map=0');
  assert.equal(await view.init(), true);
  assert.equal(request(view), undefined);
  assert.equal(loaded(view), null);
});

test('an explorer arriving after the view is gone is not kept, and one that cannot start is warned of once', async t => {
  const warnings = quietWarnings(t), gone = shownView(t);
  await gone.init(); gone.disposed = true;
  await request(gone);
  assert.equal(loaded(gone), null);
  const lost = shownView(t);
  await lost.init(); lost.failed = true;
  await request(lost);
  assert.equal(loaded(lost), null, 'nor after the painting has taken over');
  const broken = shownView(t);
  Object.defineProperty(broken, 'storage', {get() { throw new Error('no storage here'); }});
  assert.equal(await broken.init(), true);
  await request(broken);
  assert.equal(loaded(broken), null);
  // The objects have no storage or scene here either, and say so for themselves.
  assert.equal(warnings.filter(([text]) => text === 'The map is unavailable.').length, 1);
  // Asking again would not help it.
  const was = request(broken); assert.ok(was); broken.loadExplorer(); assert.equal(request(broken), was);
});

// ——— A request that fails ———

/** A view just shown whose requests for one part fail while `down`, with a clock of its own. */
const cutOff = async (t: import('node:test').TestContext, part: 'importExplorer' | 'importMementos') => {
  const warnings = quietWarnings(t); let clock = 1000; t.mock.method(performance, 'now', () => clock);
  const view = shownView(t), net = {down: true, asked: [] as number[]}, load = view[part].bind(view);
  Object.assign(view, {[part]: () => { net.asked.push((clock - 1000) / 1000); return net.down ? Promise.reject(new Error('not sent')) : load(); }});
  await view.init();
  const pass = async (seconds: number) => { for (let i = 0; i < seconds * 10; i++) { clock += 100; view.tendLate(); await new Promise(done => setImmediate(done)); } };
  await new Promise(done => setImmediate(done));
  return {view, net, pass, warned: (says: string) => warnings.filter(([text]) => text === says).length};
};
const PARTS = [['importExplorer', 'explorerRequest', 'The map is unavailable.'], ['importMementos', 'mementosRequest', 'The things to find are unavailable.']] as const;

for (const [part, key, says] of PARTS) test(`${part}: a request that failed is made again after 2, 4, 8 and 16 seconds, with one warning, and then no more`, async t => {
  const {view, net, pass, warned} = await cutOff(t, part);
  assert.deepEqual(net.asked, [0]); assert.equal(view[key], undefined);
  await pass(60); assert.deepEqual(net.asked, [0, 2, 6, 14, 30]); assert.equal(warned(says), 1);
  if (part === 'importExplorer') assert.equal(view.walked, null, 'nor is it kept where they walk any longer');
});
for (const [part,, says] of PARTS) test(`${part}: nothing more is asked for once the view has gone or fallen back`, async t => {
  for (const end of ['disposed', 'failed'] as const) {
    const {view, net, pass, warned} = await cutOff(t, part); view[end] = true; await pass(40); assert.deepEqual(net.asked, [0], end); assert.equal(warned(says), 1);
  }
});

test('the map that comes at the second try has every place the visitor was in meanwhile', async t => {
  const {view, net, pass} = await cutOff(t, 'importExplorer'), be = (state: Partial<SpaceView['state']>) => { view.state = {...view.state, yaw: 0, pitch: 0, ...state}; view.noteStanding(); };
  be({place: 'yard', position: [2.2, -1.2]}); be({place: 'cabin', floor: 0, position: [9, 5]}); be({place: 'cabin', floor: 0, position: [14.4, 1.7]});
  for (let i = 0; i < 1000; i++) be({place: 'treehouse', surface: '02', floor: undefined, position: [-3 + (i % 9) / 100, -4.6]});
  net.down = false; await pass(3); assert.deepEqual(net.asked, [0, 2]);
  assert.deepEqual([...loaded(view)?.explored.areas ?? []].sort(), ['cabin:hall', 'cabin:study', 'oak:02', 'yard']);
  be({place: 'treehouse', surface: '28', position: [-12.5, -2]}); assert.ok(loaded(view)?.explored.areas.has('oak:28'));
  assert.match(String(view.storage?.getItem('a-view:explored:lakeside-cottage')), /cabin:study/);
});

test('a map that throws once it has come is not asked for again', async t => {
  const {view, net, pass, warned} = await cutOff(t, 'importExplorer'); net.down = false; await pass(3); assert.ok(loaded(view));
  view.tellExplorer(() => { throw new Error('a broken map'); }); view.noteStanding(); await pass(60);
  assert.equal(loaded(view), null); assert.deepEqual(net.asked, [0, 2]); assert.equal(warned('The map is unavailable.'), 2, 'one for the request, one for the map');
});

test('the view tends to it in every frame it is shown, and in none before', t => {
  t.mock.method(performance, 'now', () => 1000); const view = shownView(t); let tended = 0;
  // As much of a view as lets a frame begin.
  Object.assign(view, {renderer: {getContext: () => ({isContextLost: () => false})}, sky: {}, life: {}, yard: {}, tendLate() { tended++; }, step() { throw new Error('far enough'); }});
  const frame = () => { try { Reflect.apply(view.render, view, [{world: {}}, 0]); } catch {} };
  frame(); assert.equal(tended, 0); view.shown = true; frame(); assert.equal(tended, 1); view.failed = true; frame(); assert.equal(tended, 1);
});
