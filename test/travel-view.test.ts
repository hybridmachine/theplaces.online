// Journeys in SpaceView itself: its real step, walkers, passage, memory and ship crossing, with the drawing stood in for.
// Apart from space-view.test.ts, which is at its length limit.
import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {SpaceView} from '../public/space/space-view.ts';
import {createPassage} from '../public/space/passage.ts';
import {PLACE_KEY, PlaceMemory, shipHome, type ViewPose} from '../public/space/place-memory.ts';
import {Travel} from '../public/space/travel.ts';
import {createViewBudget} from '../public/space/view-budget.ts';
import {LAKESIDE_DRESSING as D} from '../shared/lakeside-dressing.ts';
import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import {LAKESIDE_SPACE as S} from '../shared/lakeside-space.ts';
import {SCENES} from '../shared/world.ts';
import {required} from '../shared/guards.ts';
import {store} from './jigsaw-page.ts';

const arrival = (id: string): ViewPose => { const {arrive} = required(MEMENTOS.find(m => m.id === id), id); return {...arrive, position: [...arrive.position]}; };
const WATER = arrival('stone'), HEARTH = arrival('candlestick'), FORK = arrival('bell'), LOOKOUT = arrival('rope');
const HOME = required(shipHome(I, null), 'Sky Room'), KNOT = {surface: 'weather', position: [4.7, 0], yaw: 4.7, pitch: 0};

function setUp(t: TestContext, {place = {place: 'yard', position: [...S.arrival.position], yaw: 0, pitch: 0}, motion = true}: {place?: ViewPose; motion?: boolean} = {}) {
  let clock = 1000; t.mock.method(performance, 'now', () => clock);
  const warnings: unknown[] = []; t.mock.method(console, 'warn', (text: unknown) => { warnings.push(text); });
  const drawn: string[] = [], places: string[] = [], explored: string[] = [], lamps: number[] = [], disposed: object[] = [], storage = store();
  const input = {forward: 0, strafe: 0, turn: 0, tilt: 0, fast: false};
  // What the ship is asked for, in place of the real one.
  const preview = (saved: ViewPose | null) => {
    const ship = {pose: {...saved ? {surface: saved.surface, position: [...saved.position], yaw: saved.yaw, pitch: saved.pitch} : KNOT}, path: {cut: !!saved, cabin: () => []}, nav: {walking: false, cancel() {}},
      controls: {state: {mode: 'walking'}, liveSettings: {lamp: true}, mooredLamp: .5}, steps: 0, looks: [] as unknown[], atLanding: () => true, warm() {}, step({look}: {look?: unknown} = {}) { ship.steps++; ship.looks.push(look); },
      draw() { drawn.push('ship'); if (failing.ship) throw new Error('the ship failed'); return []; }, dispose() { disposed.push(ship); }, pick: () => 'picked'};
    return ship;
  };
  const failing = {ship: false, boarding: false}, boarded: (ViewPose | null)[] = [], canvas = {style: {opacity: ''}};
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, .1, 4000);
  const nothing = () => {}, tones = {zenith: [.6, .7, .8], horizon: [.8, .8, .8]};
  const view = Object.create(SpaceView.prototype);
  Object.defineProperty(view, 'canPreviewShip', {get() { return !view.aboard && !view.passage.busy && view.state.place === 'cabin' && view.state.floor === 1 && view.bottle; }});
  Object.defineProperty(view, 'bottleGroup', {get: () => ({visible: false, userData: {celestial: {setLamp(level: number) { lamps.push(level); }}}})});
  Object.assign(view, {space: S, dressing: D, interior: I, arrival: {place: 'yard', ...S.arrival}, state: structuredClone(place), motion, placed: true, bottle: true, shown: true, failed: false, disposed: false,
    passage: createPassage({space: S, dressing: D, interior: I, motion: () => view.motion}), memory: new PlaceMemory({storage, space: S, interior: I, treehouse: true, ship: true, clock: () => clock}),
    shipEnabled: true, treehouse: true, shipPreview: null, openingShip: null, resumeShip: null, shipError: false, insideFailed: false, oakFailed: false,
    inside: {pending: [], furnished: true, skipped: [], buildRest: nothing, buildNext: nothing, setSky: nothing}, oakInside: {skipped: [], setDoor: nothing, update: nothing, dispose: nothing}, interiorArtFailed: true, explorerAtlasFailed: true,
    canvas, look: [0, 0], looked: false, lastStep: null, glideFrom: null, route: null, keys: {input: () => ({...input}), moving: () => input.forward !== 0, release() { input.forward = 0; }},
    explorer: {note(at: ViewPose) { explored.push(at.place ?? 'yard'); }}, camera, budget: createViewBudget(), meter: {tier: 'plain', locked: true, frame: () => 'plain'}, passMode: 'off', skyConfig: SCENES[0].sky,
    renderer: {getContext: () => ({isContextLost: () => false}), render() { drawn.push('yard'); }}, sky: {update: () => tones}, life: {update: nothing, status: {}},
    yard: {setDoor: nothing, setOakDoor: nothing, setSky: nothing, setGarden: nothing},
    applyLight: nothing, lightRooms: nothing, updateSight: nothing, checkFixture: () => null, loadOakPrints: nothing,
    drawIndoors() { drawn.push('cabin'); return []; }, drawOak() { drawn.push('treehouse'); return []; },
    previewShip(saved: ViewPose | null = null) {
      boarded.push(saved);
      if (failing.boarding) { view.shipError = true; return; }
      view.resumeShip = null; view.clearMotion();
      view.openingShip = {stage: 'preparing', saved, home: {...view.state}, metrics: {}, start: clock};
    }});
  view.travel = new Travel(view, {clock: () => clock});
  const board = (at: ViewPose = {place: 'ship', ...KNOT}) => { const ship = preview(at); view.shipPreview = ship; view.state = {...at, home: HOME}; return ship; };
  const snapshot = {world: {epoch: 0}};
  const frame = () => { clock += 33; view.render(snapshot, 1_000_000 + clock); places.push(view.state.place); };
  const frames = (n: number) => { for (let i = 0; i < n; i++) frame(); };
  const until = (done: () => unknown) => { for (let i = 0; !done(); i++) { assert.ok(i < 100, 'it never came'); frame(); } };
  const settle = () => until(() => !view.travel.state && !view.passage.busy);
  const saved = () => { const text = storage.getItem(PLACE_KEY); const value: unknown = text && JSON.parse(text); return value; };
  return {view, input, frame, frames, until, settle, drawn, places, explored, lamps, disposed, warnings, canvas, board, boarded, failing, saved, preview, wait: (ms: number) => { clock += ms; }};
}
const runs = (list: readonly string[]) => list.filter((p, i) => p !== list[i - 1]);
// The walkers keep a heading within one turn.
const standing = ({place, floor, surface, position, yaw, pitch}: ViewPose) => ({place, floor, surface, position, yaw: +((yaw + 4 * Math.PI) % (2 * Math.PI)).toFixed(9), pitch});

test('a journey goes to each kind of place, is seen to arrive, and is remembered once they have stood there', t => {
  for (const to of [WATER, HEARTH, FORK]) {
    const trip = setUp(t); trip.view.travel.go(to); trip.settle();
    assert.deepEqual(standing(trip.view.state), standing(to)); assert.equal(trip.canvas.style.opacity, '1');
    assert.equal(trip.explored.at(-1), to.place); assert.equal(trip.drawn.at(-1), to.place);
    trip.frame(); assert.equal(trip.view.memory.written, null, 'not until they have stood a while, as after a door');
    trip.wait(3000); trip.frame();
    const kept = trip.view.memory.written; assert.ok(kept, 'kept'); assert.deepEqual(standing(kept), standing(to));
    t.mock.restoreAll();
  }
});

test('leaving the ship for the yard never shows the Sky Room', t => {
  const trip = setUp(t), ship = trip.board(); trip.frame(); trip.view.travel.go(WATER); trip.settle(); trip.frame();
  assert.equal(trip.explored.at(-1), 'yard');
  assert.deepEqual(runs(trip.places), ['ship', 'yard']); assert.deepEqual(runs(trip.drawn), ['ship', 'yard']);
  assert.deepEqual(standing(trip.view.state), standing(WATER)); assert.equal(trip.canvas.style.opacity, '1');
  assert.deepEqual(trip.disposed, [ship]);
});

test('leaving by a journey leaves the ship as Return to Sky Room does', t => {
  const left = (how: (trip: ReturnType<typeof setUp>) => void) => {
    const trip = setUp(t, {motion: false}), ship = trip.board(); trip.frame(); trip.view.look = [.2, 0]; trip.view.shipGlint = .5; how(trip); trip.settle(); trip.frame();
    const {shipPreview, openingShip, shipControls, bottleCheck, shipGlint, shipError, aboard, shipStage, look, glideFrom, route} = trip.view, saved = trip.saved();
    const out = {shipPreview, openingShip, shipControls, bottleCheck, shipGlint, shipError, aboard, shipStage, look, glideFrom, route, lamps: trip.lamps, disposed: trip.disposed.length, first: trip.disposed[0] === ship, warnings: trip.warnings};
    t.mock.restoreAll(); return {out, saved, at: trip.view.state};
  };
  const gangway = left(({view}) => view.leaveShip()), journey = left(({view}) => view.travel.go(WATER));
  assert.deepEqual(journey.out, gangway.out);
  assert.equal(gangway.at.place, 'cabin'); assert.equal(journey.at.place, 'yard');
  // Both are saved at once, each where the visitor now stands. The yard's record names no place.
  assert.match(JSON.stringify(gangway.saved), /"place":"cabin"/);
  assert.match(JSON.stringify(journey.saved), new RegExp(`^\\{"version":1,"position":\\[${WATER.position.join()}\\]`));
});

test('the rope aboard moves only the pose', t => {
  const trip = setUp(t), ship = trip.board(); let finished = 0;
  trip.view.finishShip = () => { finished++; };
  trip.frame(); const {steps} = ship; trip.input.forward = 0; trip.view.travel.go(LOOKOUT); trip.frame();
  assert.equal(trip.view.captureKind, null, 'nothing to keep while it fades');
  trip.input.forward = 1; trip.frames(3); assert.equal(ship.steps, steps, 'nobody walks in a fade'); assert.equal(trip.view.walkToScreen(1, 1), true, 'nor by a tap'); trip.input.forward = 0;
  trip.settle();
  assert.equal(trip.view.shipPreview, ship); assert.equal(finished, 0); assert.deepEqual(trip.disposed, []); assert.deepEqual(trip.boarded, []);
  assert.deepEqual(ship.pose, {surface: 'lookout', position: LOOKOUT.position, yaw: LOOKOUT.yaw, pitch: LOOKOUT.pitch});
  assert.deepEqual(standing(trip.view.state), standing(LOOKOUT)); assert.deepEqual(trip.view.state.home, HOME);
  assert.deepEqual(runs(trip.places), ['ship']); assert.equal(trip.canvas.style.opacity, '1'); assert.equal(trip.view.captureKind, 'ship'); assert.equal(trip.explored.at(-1), 'ship');
});

test('the rope from the yard ends at the lookout', t => {
  const trip = setUp(t), {view} = trip; view.travel.go(LOOKOUT);
  trip.until(() => view.openingShip);
  assert.deepEqual(standing(view.state), standing(HOME)); assert.equal(view.passage.busy, false); assert.equal(trip.canvas.style.opacity, '1');
  trip.frames(20); assert.equal(view.travel.state, 'boarding'); assert.equal(view.captureKind, null);
  view.openingShip.preview = trip.preview(trip.boarded[0]); trip.frame(); trip.settle(); trip.frame();
  assert.deepEqual(trip.boarded, [LOOKOUT]); assert.deepEqual(runs(trip.places), ['yard', 'cabin', 'ship']);
  assert.deepEqual(standing(view.state), standing(LOOKOUT)); assert.deepEqual(standing(view.state.home), standing(HOME)); assert.equal(view.shipError, false);
  assert.equal(trip.explored.at(-1), 'ship');
});

test('resumeShip waits for the fade to end', t => {
  const trip = setUp(t), {view} = trip; view.travel.go(LOOKOUT); let waited = 0;
  trip.until(() => { if (view.passage.busy) { waited++; assert.deepEqual(view.resumeShip, LOOKOUT); assert.deepEqual(trip.boarded, []); } return trip.boarded.length; });
  assert.ok(waited > 5);
});

test('a ship that fails leaves the visitor in the Sky Room', t => {
  const failures: Record<string, (trip: ReturnType<typeof setUp>) => void> = {
    'before it has begun': ({view}) => { view.bottle = false; }, 'at once': ({failing}) => { failing.boarding = true; },
    'as it opens': trip => { trip.failing.ship = true; const {view} = trip; trip.until(() => view.openingShip); view.openingShip.preview = trip.preview(null); trip.wait(2000); },
  };
  for (const [when, fail] of Object.entries(failures)) {
    const trip = setUp(t), {view} = trip; view.travel.go(LOOKOUT); fail(trip); trip.settle();
    assert.deepEqual(standing(view.state), standing(HOME), when); assert.equal(view.aboard, false, when); assert.equal(view.resumeShip, null, when);
    assert.equal(view.shipError, true, `${when}: the page has the ship's own message to show`); assert.equal(view.travel.takeFailure(), false, when);
    t.mock.restoreAll();
  }
});

test('a saved visit that cannot be taken up is still let go without a word', t => {
  const {view, frame} = setUp(t, {place: HOME}); view.bottle = false; view.resumeShip = {...LOOKOUT, home: HOME}; frame();
  assert.equal(view.resumeShip, null); assert.equal(view.shipError, false);
});

test('a journey asked for in the middle of a door\'s fade does not replace it', t => {
  const trip = setUp(t), {view} = trip; view.passage.send(HEARTH); trip.frames(3); view.travel.go(WATER); assert.equal(view.travel.state, null); trip.frames(40);
  assert.deepEqual(standing(view.state), standing(HEARTH)); assert.deepEqual(runs(trip.places), ['yard', 'cabin']);
});

test('Return: a journey preparing gives way, a fade finishes first, and boarding is called off', t => {
  const preparing = setUp(t, {place: FORK}); preparing.view.inside.pending = ['study']; preparing.view.travel.go(HEARTH); preparing.frames(3); preparing.view.returnToArrival();
  assert.equal(preparing.view.travel.state, null); preparing.frames(40); assert.deepEqual(standing(preparing.view.state), standing({place: 'yard', ...S.arrival})); t.mock.restoreAll();

  const fading = setUp(t), ship = fading.board(); fading.frame(); fading.view.travel.go(WATER); fading.frames(4); fading.view.returnToArrival();
  assert.equal(fading.view.shipPreview, ship, 'the Sky Room is not shown under the fade'); fading.settle();
  assert.deepEqual(standing(fading.view.state), standing(WATER)); assert.deepEqual(runs(fading.drawn), ['ship', 'yard']); t.mock.restoreAll();

  const landing = setUp(t); landing.view.travel.go(LOOKOUT); landing.frames(4); landing.view.returnToArrival(); landing.settle(); landing.frames(5);
  assert.deepEqual(landing.boarded, []); assert.deepEqual(standing(landing.view.state), standing(HOME)); t.mock.restoreAll();

  const boarding = setUp(t); boarding.view.travel.go(LOOKOUT); boarding.until(() => boarding.view.travel.state === 'boarding'); boarding.view.returnToArrival();
  assert.equal(boarding.view.aboard, false); boarding.frames(40); assert.equal(boarding.view.state.place, 'yard'); assert.equal(boarding.view.travel.state, null); assert.equal(boarding.view.shipError, false);
});

// The moment the fade has ended and the next step has not begun, when a press on the page is handled.
const landed = (trip: ReturnType<typeof setUp>, to: ViewPose, at = to) => {
  trip.frame(); trip.view.travel.go(to);
  trip.until(() => !trip.view.passage.busy && JSON.stringify(standing(trip.view.state)) === JSON.stringify(standing(at)));
};
const ARRIVAL: ViewPose = {place: 'yard', ...S.arrival, position: [...S.arrival.position]};
for (const motion of [true, false]) {
  const how = motion ? '' : ', without motion';
  test(`Return just as a fade ends is its own fade${how}`, t => {
    for (const [name, to, at] of [['the rope aboard', LOOKOUT, LOOKOUT], ['the cabin', HEARTH, HEARTH], ['the oak', FORK, FORK], ['the ship', LOOKOUT, HOME]] as const) {
      const trip = setUp(t, {motion}), {view} = trip; if (name === 'the rope aboard') trip.board();
      landed(trip, to, at); view.returnToArrival(); trip.frames(40);
      assert.deepEqual(standing(view.state), standing(ARRIVAL), name); assert.equal(view.travel.failed, false, name); assert.equal(view.travel.state, null, name);
      assert.equal(view.aboard, false, name); assert.equal(view.shipError, false, name); assert.equal(trip.canvas.style.opacity, '1', name);
      t.mock.restoreAll();
    }
  });
  test(`cancelling just as a fade ends calls off boarding, and otherwise changes nothing${how}`, t => {
    const ship = setUp(t, {motion}); landed(ship, LOOKOUT, HOME); assert.ok(ship.view.openingShip, 'already opening'); ship.view.travel.cancel();
    assert.equal(ship.view.aboard, false); assert.equal(ship.view.travel.state, null); ship.frames(40); assert.deepEqual(standing(ship.view.state), standing(HOME)); assert.equal(ship.view.resumeShip, null); t.mock.restoreAll();
    const cabin = setUp(t, {motion}); landed(cabin, HEARTH); cabin.view.travel.cancel(); assert.equal(cabin.view.travel.state, null); cabin.frames(5); assert.deepEqual(standing(cabin.view.state), standing(HEARTH)); assert.equal(cabin.view.travel.failed, false);
  });
  test(`a door just as a fade ends has the visitor${how}`, t => {
    const trip = setUp(t, {motion}), {view} = trip; landed(trip, WATER); view.passage.send(HEARTH); trip.frame();
    assert.equal(view.travel.state, null, 'the journey is over'); trip.frames(40);
    assert.deepEqual(standing(view.state), standing(HEARTH)); assert.equal(view.travel.failed, false); t.mock.restoreAll();
    // Even one whose own place is lost meanwhile.
    const lost = setUp(t, {motion}); landed(lost, FORK); lost.view.passage.send(WATER); lost.view.oakFailed = true; lost.frames(40);
    assert.deepEqual(standing(lost.view.state), standing(WATER));
  });
  test(`another journey can begin just as one ends${how}`, t => {
    const trip = setUp(t, {motion}), {view} = trip; landed(trip, HEARTH); view.travel.go(WATER); assert.equal(view.travel.state, 'preparing'); trip.settle();
    assert.deepEqual(standing(view.state), standing(WATER)); assert.equal(view.travel.failed, false); t.mock.restoreAll();
    const ship = setUp(t, {motion}); landed(ship, LOOKOUT, HOME); ship.view.travel.go(WATER); ship.frame(); assert.equal(ship.view.travel.state, 'boarding', 'but not under one that is boarding'); assert.ok(ship.view.openingShip);
  });
}

test('a waiting saved visit is held while a journey prepares, and taken up if it never sets out', t => {
  const waiting = () => {
    const trip = setUp(t, {place: HOME}), {view} = trip, {oakInside} = view; view.inside.pending = ['study']; view.resumeShip = {...LOOKOUT, home: HOME};
    view.oakInside = null; view.loadOak = () => {}; view.bottle = false; trip.frame(); view.travel.go(FORK); trip.frames(2); view.bottle = true; view.inside.pending = []; trip.frames(3);
    assert.equal(view.travel.state, 'preparing'); assert.deepEqual(trip.boarded, [], 'not underneath the journey'); assert.ok(view.resumeShip);
    return {...trip, build: () => { view.oakInside = oakInside; }};
  };
  const cancelled = waiting(); cancelled.view.travel.cancel(); cancelled.frame(); assert.equal(cancelled.boarded.length, 1); assert.ok(cancelled.view.openingShip); t.mock.restoreAll();
  const failed = waiting(); failed.view.oakFailed = true; failed.frame(); assert.equal(failed.view.travel.takeFailure(), true); assert.equal(failed.boarded.length, 1); t.mock.restoreAll();
  const gone = waiting(); gone.build(); gone.frame(); assert.equal(gone.view.resumeShip, null, 'given up as they set out'); gone.settle(); gone.frames(5);
  assert.deepEqual(standing(gone.view.state), standing(FORK)); assert.deepEqual(gone.boarded, []);
});

test('the ship\'s own way back ends a journey still preparing, and waits for a fade under way', t => {
  const preparing = setUp(t); preparing.board(); const {oakInside} = preparing.view; preparing.view.oakInside = null; preparing.view.loadOak = () => {}; preparing.frame(); preparing.view.travel.go(FORK); preparing.frames(3);
  preparing.view.leaveShip(); preparing.wait(3000); preparing.frames(3);
  assert.equal(preparing.view.travel.state, null); assert.deepEqual(standing(preparing.view.state), standing(HOME));
  preparing.view.oakInside = oakInside; preparing.frames(40); assert.equal(preparing.view.state.place, 'cabin'); t.mock.restoreAll();

  const fading = setUp(t); fading.board(); fading.frame(); fading.view.travel.go(WATER); fading.frames(4); fading.view.leaveShip(); assert.equal(fading.view.openingShip, null); fading.settle();
  assert.deepEqual(standing(fading.view.state), standing(WATER)); assert.deepEqual(runs(fading.drawn), ['ship', 'yard']);
});

test('a ship that fails under the fade still lets the journey finish, or leaves them in the Sky Room if it was going there', t => {
  for (const [to, end] of [[WATER, WATER], [LOOKOUT, HOME]] as const) {
    const trip = setUp(t), {view} = trip; trip.board(); trip.frame(); view.travel.go(to); trip.frames(4); trip.failing.ship = true; trip.frame(); trip.settle(); trip.frames(3);
    assert.deepEqual(standing(view.state), standing(end)); assert.equal(view.aboard, false); assert.equal(view.shipError, true); assert.equal(trip.canvas.style.opacity, '1'); assert.equal(trip.disposed.length, 1);
    t.mock.restoreAll();
  }
});

test('an oak that fails under the fade leaves the visitor where they were', t => {
  const trip = setUp(t, {place: HEARTH}), {view} = trip; view.travel.go(FORK); trip.frames(4); view.dropOak(new Error('no oak')); trip.settle();
  assert.deepEqual(standing(view.state), standing(HEARTH)); assert.equal(view.travel.takeFailure(), true); assert.equal(trip.canvas.style.opacity, '1'); assert.deepEqual(runs(trip.places), ['cabin']);
});

test('an oak that fails once they are in it leaves them at its door, and says so', t => {
  const trip = setUp(t), {view} = trip; view.travel.go(FORK); trip.until(() => view.state.place === 'treehouse'); view.dropOak(new Error('no oak')); trip.settle();
  assert.equal(view.state.surface, 'landing'); assert.equal(view.travel.takeFailure(), true); assert.equal(trip.canvas.style.opacity, '1');
});

test('a fade to a deck that has gone moves nobody, even with no journey left to turn it back', t => {
  const trip = setUp(t), {view} = trip; trip.board(); trip.frame(); view.travel.go(LOOKOUT); trip.frames(3); view.travel = null; view.finishShip(); trip.frames(40);
  assert.deepEqual(standing(view.state), standing(HOME)); assert.equal(view.passage.busy, false);
});

test('a journey that throws is dropped with one warning, and walking goes on', t => {
  const trip = setUp(t), {view} = trip; view.travel.frame = () => { throw new Error('lost'); }; const before = [...view.state.position];
  trip.input.forward = 1; trip.frames(3);
  assert.equal(view.travel, null); assert.equal(trip.warnings.length, 1); assert.notDeepEqual(view.state.position, before);
});

// ——— When it is loaded ———

const shownView = (t: TestContext, search: string) => {
  const events = {addEventListener() {}, removeEventListener() {}};
  const browser = {window: events, document: events, ...events, matchMedia: () => events, innerWidth: 800, innerHeight: 600, location: {search}, localStorage: store()};
  for (const [name, value] of Object.entries(browser)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    t.after(() => previous ? Object.defineProperty(globalThis, name, previous) : Reflect.deleteProperty(globalThis, name));
    Object.defineProperty(globalThis, name, {configurable: true, value});
  }
  return new SpaceView({getContext: () => null});
};
// Read through calls, so that an earlier assertion does not narrow them.
const loaded = (view: SpaceView) => view.travel;
const request = (view: SpaceView) => view.travelRequest;

test('it is loaded unless switched off, with old links too, and not kept by a view that has gone', async t => {
  const off = shownView(t, '?mementos=0'); off.loadTravel(); assert.equal(off.travelRequest, undefined); assert.equal(loaded(off), null);
  for (const search of ['', '?mementos=1', '?mementos', '?map=0']) { const view = shownView(t, search); assert.equal(view.travelRequest, undefined, search); view.loadTravel(); assert.equal(loaded(view), null); await request(view); assert.ok(loaded(view) instanceof Travel, search); }
  const gone = shownView(t, ''); gone.loadTravel(); gone.disposed = true; await request(gone); assert.equal(loaded(gone), null);
});

test('a request that failed is made again when it is asked for, one at a time, and one that throws is not', async t => {
  const warnings: unknown[] = []; t.mock.method(console, 'warn', (...args: unknown[]) => { warnings.push(args[0]); });
  const cutOff = () => { const view = shownView(t, ''), load = view.importTravel.bind(view), net = {down: true, asked: 0}; view.importTravel = () => { net.asked++; return net.down ? Promise.reject(new Error('not sent')) : load(); }; return {view, net}; };
  const {view, net} = cutOff();
  view.loadTravel(); const first = request(view); view.loadTravel(); assert.equal(request(view), first, 'not while one is on its way'); await first;
  assert.equal(loaded(view), null); assert.equal(warnings.length, 1); assert.equal(request(view), undefined);
  view.loadTravel(); await request(view); assert.equal(warnings.length, 1, 'one warning for however many'); assert.equal(net.asked, 2);
  net.down = false; view.loadTravel(); await request(view); const travel = loaded(view); assert.ok(travel instanceof Travel);
  view.loadTravel(); await request(view); assert.equal(loaded(view), travel, 'nor once it is there');
  travel.frame = () => { throw new Error('a broken way'); }; view.tendTravel(); assert.equal(loaded(view), null); view.loadTravel(); await request(view); assert.equal(loaded(view), null); assert.equal(warnings.length, 2);
  // One that can't be made would fail again.
  const {view: broken, net: up} = cutOff(); up.down = false; Object.defineProperty(broken, 'travel', {configurable: true, get: () => null, set(travel) { if (travel) throw new Error('a broken way'); }});
  broken.loadTravel(); await request(broken); broken.loadTravel(); await request(broken); assert.equal(up.asked, 1); assert.equal(warnings.length, 3);
});

test('a saved visit resuming while it loads is not disturbed, nor taken for a journey', async t => {
  const trip = setUp(t, {place: HOME}), {view} = trip; view.travel = null; view.mementosOn = true; view.resumeShip = {...LOOKOUT, home: HOME};
  view.loadTravel(); trip.frame(); assert.equal(trip.boarded.length, 1); await view.travelRequest;
  assert.equal(view.travel.state, null); trip.frames(5); assert.ok(view.openingShip); view.travel.go(WATER); assert.equal(view.travel.state, null, 'not while the ship is opening');
  view.openingShip.preview = trip.preview(trip.boarded[0]); trip.frames(2);
  assert.deepEqual(standing(view.state), standing(LOOKOUT)); assert.equal(view.travel.state, null); assert.equal(view.travel.failed, false);
});

// ——— Something that turns the view for a moment, wherever the visitor is ———

const DOWN = () => [.01, -.02] as const;
const PLACES: ViewPose[] = [{place: 'yard', position: [...WATER.position], yaw: 1, pitch: 0}, HEARTH, FORK];
test('the view can be turned in every place, and only the view', t => {
  for (const place of PLACES) {
    const {view, frames, frame, saved, wait} = setUp(t, {place}), from = structuredClone(view.state); let left = 5; view.turning = () => left-- ? DOWN() : null;
    frames(3); assert.ok(Math.abs(view.state.pitch - from.pitch + .06) < 1e-9 && Math.abs(Math.sin(view.state.yaw - from.yaw - .03)) < 1e-9, place.place);
    // What is saved halfway is somewhere they could be.
    view.flushPlace(); const half = saved(); assert.ok(half && new PlaceMemory({storage: store({[PLACE_KEY]: JSON.stringify(half)}), space: S, interior: I, treehouse: true, ship: true}).load());
    frames(4); assert.equal(view.turning, null); assert.ok(Math.abs(view.state.pitch - from.pitch + .1) < 1e-9, 'and stays');
    assert.deepEqual(standing({...view.state, yaw: 0, pitch: 0}), standing({...from, yaw: 0, pitch: 0}), 'their feet have not moved');
    wait(3000); frame(); assert.equal(view.memory.written?.pitch, view.state.pitch, 'and it is remembered'); t.mock.restoreAll();
  }
  const trip = setUp(t), ship = trip.board(); trip.view.turning = DOWN; trip.frames(2); assert.deepEqual(ship.looks, [DOWN(), DOWN()]);
});

test('it never goes past how far down they can look themselves', t => {
  const {view, frames} = setUp(t, {place: HEARTH}); view.turning = () => [0, -.3]; frames(20); assert.equal(view.state.pitch, -1.2);
});

test('whatever the visitor does ends it at once, for good', t => {
  const acts: Record<string, (trip: ReturnType<typeof setUp>) => void> = {
    'a drag': ({view}) => view.lookBy(10, 0), 'a key': ({input}) => { input.forward = 1; }, 'a press on the view, or a panel': ({view}) => view.stopTapWalk(), 'Go': ({view}) => { view.travel.go(HEARTH); },
    'Return': ({view}) => view.returnToArrival(), 'a tap': ({view}) => view.walkToScreen(5, 5), 'the telescope, the desk, the ship': ({view}) => view.clearMotion(), 'a door': ({view}) => { view.passage.send(HEARTH); },
  };
  for (const [name, act] of Object.entries(acts)) {
    const trip = setUp(t), {view} = trip; let asked = 0; view.canvas.getBoundingClientRect = () => ({left: 0, top: 0, width: 0, height: 0});
    view.turning = () => { asked++; return DOWN(); }; trip.frames(2); assert.equal(asked, 2, name); act(trip); trip.frame(); trip.input.forward = 0; trip.frames(5);
    assert.equal(asked, 2, name); assert.equal(view.turning, null, name); t.mock.restoreAll();
  }
});
