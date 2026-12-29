// A journey's own rules, with a stand-in for the view: when it sets out, what stops it and what it leaves behind.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Travel, type TravelHost} from '../public/space/travel.ts';
import {createPassage} from '../public/space/passage.ts';
import {shipHome} from '../public/space/place-memory.ts';
import {withoutPieces} from '../shared/furniture.ts';
import {LAKESIDE_DRESSING as D} from '../shared/lakeside-dressing.ts';
import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {MEMENTOS} from '../shared/lakeside-mementos.ts';
import {LAKESIDE_SPACE as S} from '../shared/lakeside-space.ts';
import {required} from '../shared/guards.ts';

const arrival = (id: string) => required(MEMENTOS.find(m => m.id === id), id).arrive;
const WATER = arrival('stone'), HEARTH = arrival('candlestick'), SKY = arrival('compass'), FORK = arrival('bell'), LOOKOUT = arrival('rope');
const START = {place: 'yard', position: [...S.arrival.position], yaw: 0, pitch: 0};
const HOME = required(shipHome(I, null), 'Sky Room');

const deck = (mode = 'walking') => ({pose: {surface: 'weather', position: [4.7, 0], yaw: 0, pitch: 0}, nav: {walking: false}, controls: {state: {mode}}});
type Host = {-readonly [K in keyof TravelHost]: TravelHost[K]};
function setOut(changes: Partial<Host> = {}, motion = true) {
  const passage = createPassage({space: S, dressing: D, interior: I, motion: () => motion}), calls: string[] = [], moves: object[] = [];
  let seconds = 0;
  const input = {forward: 0, strafe: 0};
  const view: Host = {
    state: START, space: S, passage, keys: {input: () => input}, route: null, glideFrom: null, sitting: null, observing: false, openingScope: null,
    openingShip: null, chessStage: null, shipPreview: null, shipEnabled: true, treehouse: true, walkPlan: I, inside: {pending: [], buildNext() { calls.push('buildNext'); }},
    insideFailed: false, interiorArtLoading: null, oakInside: {}, oakFailed: false, resumeShip: null,
    clearMotion() { calls.push('clearMotion'); view.glideFrom = null; }, prefetchInteriorArt() { calls.push('art'); }, prefetchExplorerAtlas() { calls.push('atlas'); },
    buildInside() { calls.push('buildInside'); }, loadOak() { calls.push('loadOak'); }, leaveShip() { calls.push('leaveShip'); view.openingShip = null; }, flushPlace() { calls.push('flushPlace'); },
    ...changes};
  const travel = new Travel(view, {clock: () => seconds * 1000});
  let veil = 0;
  // As a step of the view: the journey first, then the fade.
  const frame = (after = 1 / 30) => {
    seconds += after; travel.frame();
    const crossing = view.passage && passage.frame(view.state, {forward: 0}, seconds, {ready: true});
    if (crossing?.move) { moves.push(crossing.move); view.state = crossing.move; }
    veil = crossing?.veil ?? 0;
  };
  const frames = (n: number) => { for (let i = 0; i < n; i++) frame(); };
  return {view, travel, passage, input, calls, moves, frame, frames, get veil() { return veil; }};
}

test('a ready place starts its fade on the next frame', () => {
  for (const to of [WATER, HEARTH, FORK]) {
    const trip = setOut(); trip.travel.go(to);
    assert.equal(trip.travel.state, 'preparing'); assert.ok(!trip.passage.busy);
    trip.frame();
    assert.equal(trip.travel.state, 'leaving'); assert.ok(trip.passage.busy); assert.deepEqual(trip.moves, []);
    trip.frames(30);
    assert.deepEqual(trip.moves, [to]); assert.equal(trip.travel.state, null); assert.equal(trip.veil, 0);
    assert.equal(trip.travel.failed, false);
  }
});

test('the far place is made ready first, and nothing moves meanwhile', () => {
  const cabin = setOut({inside: null, interiorArtLoading: {}});
  cabin.travel.go(SKY); cabin.frames(3);
  assert.ok(cabin.calls.includes('art') && cabin.calls.includes('atlas')); assert.ok(!cabin.calls.includes('buildInside'), 'its pictures are still coming');
  cabin.view.interiorArtLoading = null; cabin.frame();
  assert.ok(cabin.calls.includes('buildInside'));
  const pending = ['kitchen', 'study']; cabin.view.inside = {pending, buildNext() { pending.pop(); }};
  cabin.frames(5);
  assert.equal(cabin.travel.state, 'preparing'); assert.equal(pending.length, 2, 'the yard builds its rooms itself');
  assert.equal(cabin.view.state, START); assert.deepEqual(cabin.moves, []);
  pending.length = 0; cabin.frames(30);
  assert.deepEqual(cabin.moves, [SKY]);

  const oak = setOut({oakInside: null}); oak.travel.go(FORK); oak.frames(5);
  assert.ok(oak.calls.includes('loadOak')); assert.equal(oak.travel.state, 'preparing'); assert.deepEqual(oak.moves, []);
  oak.view.oakInside = {}; oak.frames(30); assert.deepEqual(oak.moves, [FORK]);
});

test('aboard, where nothing else builds the cabin\'s last rooms, the journey does', () => {
  const pending = ['kitchen', 'study'];
  const {travel, view, frames} = setOut({shipPreview: deck(), state: {place: 'ship', ...deck().pose}, inside: {pending, buildNext() { pending.pop(); }}});
  travel.go(HEARTH); frames(4); assert.equal(pending.length, 0);
  assert.equal(travel.state, 'leaving'); assert.equal(view.state.place, 'ship');
});

test('walking, a door, sitting, the telescope or boarding cancels a journey still preparing', () => {
  const ways: Record<string, (trip: ReturnType<typeof setOut>) => void> = {
    walking: ({input}) => { input.forward = 1; }, sidling: ({input}) => { input.strafe = -1; }, 'a tapped route': ({view}) => { view.route = {}; }, gliding: ({view}) => { view.glideFrom = START; },
    'having moved': ({view}) => { view.state = {...START, position: [1, 0]}; }, 'another floor': ({view}) => { view.state = {...START, place: 'cabin', floor: 1}; },
    'a door': ({passage}) => passage.send(HOME), sitting: ({view}) => { view.sitting = 'arriving'; }, 'the telescope': ({view}) => { view.observing = true; },
    'its loading': ({view}) => { view.openingScope = {}; }, boarding: ({view}) => { view.openingShip = {stage: 'preparing'}; },
    'a walk on deck': ({view}) => { view.shipPreview = {...deck(), nav: {walking: true}}; }, 'a close view': ({view}) => { view.shipPreview = deck('helm'); },
  };
  for (const [way, happen] of Object.entries(ways)) {
    const trip = setOut({oakInside: null}); trip.travel.go(FORK); trip.frames(3); assert.equal(trip.travel.state, 'preparing', way);
    happen(trip); trip.frame();
    assert.equal(trip.travel.state, null, way); assert.equal(trip.travel.failed, false, way);
    trip.view.oakInside = {}; trip.input.forward = trip.input.strafe = 0; trip.frames(30);
    assert.ok(!trip.moves.includes(FORK), way);
  }
  const looking = setOut({oakInside: null}); looking.travel.go(FORK); looking.frame();
  looking.view.state = {...START, yaw: 2, pitch: .3}; looking.frame();
  assert.equal(looking.travel.state, 'preparing', 'looking about is not going anywhere');
});

test('ten seconds without the place is a failure, and the visitor has not moved', () => {
  const {travel, view, moves, frames} = setOut({oakInside: null}); travel.go(FORK);
  frames(299); assert.equal(travel.state, 'preparing'); frames(4);
  assert.equal(travel.state, null); assert.equal(travel.failed, true);
  assert.equal(view.state, START); assert.deepEqual(moves, []);
  assert.equal(travel.takeFailure(), true); assert.equal(travel.takeFailure(), false, 'told once'); assert.equal(travel.failed, false);
  view.oakInside = {}; frames(30); assert.deepEqual(moves, [], 'what comes later takes nobody');
});

test('time with the page hidden, when nothing can be built, is not held against the place', () => {
  const {travel, view, moves, frame, frames} = setOut({oakInside: null}); travel.go(FORK); frame(); frame(60);
  assert.equal(travel.state, 'preparing');
  view.oakInside = {}; frames(30); assert.deepEqual(moves, [FORK]);
});

test('a place that fails to build is a failure at once', () => {
  const oak = setOut({oakInside: null}); oak.travel.go(FORK); oak.frame(); oak.view.oakFailed = true; oak.frame();
  assert.equal(oak.travel.state, null); assert.equal(oak.travel.takeFailure(), true); assert.deepEqual(oak.moves, []);
  const cabin = setOut({inside: null}); cabin.view.buildInside = () => { cabin.view.insideFailed = true; };
  cabin.travel.go(HEARTH); cabin.frame();
  assert.equal(cabin.travel.state, null); assert.equal(cabin.travel.takeFailure(), true); assert.equal(cabin.view.state, START);
});

test('a place lost while the view fades leaves the visitor where they were', () => {
  const {travel, view, moves, frame, frames, passage} = setOut(); travel.go(FORK); frames(4); assert.ok(passage.busy);
  view.oakFailed = true; view.oakInside = null; frame();
  assert.equal(travel.takeFailure(), true); frames(30);
  assert.deepEqual(moves, [START]); assert.ok(!passage.busy);
});

test('go() twice makes one journey', () => {
  const {travel, moves, frames, frame} = setOut(); travel.go(WATER); travel.go(HEARTH); frame(); travel.go(FORK); frames(40);
  assert.deepEqual(moves, [WATER]); assert.equal(travel.state, null);
});

test('no journey begins in the middle of anything else', () => {
  for (const changes of [{sitting: 'table'}, {observing: true}, {openingScope: {}}, {openingShip: {stage: 'returning'}}, {shipPreview: deck('helm')}] satisfies Partial<Host>[]) {
    const {travel, frames, moves} = setOut(changes); travel.go(WATER); assert.equal(travel.state, null); frames(20);
    assert.deepEqual(moves, []); assert.equal(travel.failed, false);
  }
  const door = setOut(); door.passage.send(HEARTH_POSE); door.travel.go(WATER); door.frames(30);
  assert.deepEqual(door.moves, [HEARTH_POSE], 'the door has them'); assert.equal(door.travel.state, null);
});
const HEARTH_POSE = {...HEARTH, position: [...HEARTH.position]};

test('hiding the page during the fade still arrives once and leaves the veil at 0', () => {
  const trip = setOut(); trip.travel.go(WATER); trip.frames(3); assert.ok(trip.veil > 0);
  trip.frame(30); trip.frame(30); trip.frames(11);
  assert.deepEqual(trip.moves, [WATER]); assert.equal(trip.veil, 0); assert.equal(trip.travel.state, null);
});

test('cancelling before the fade stops it; during the fade it is completed', () => {
  const before = setOut(); before.travel.go(WATER); before.travel.cancel(); before.frames(30);
  assert.deepEqual(before.moves, []); assert.equal(before.travel.state, null);
  const during = setOut(); during.travel.go(WATER); during.frames(3); during.travel.cancel(); during.frames(30);
  assert.deepEqual(during.moves, [WATER]); assert.equal(during.travel.state, null); assert.equal(during.veil, 0);
});

test('a first view that is slow to draw is still faded in, wherever the journey goes', () => {
  for (const to of [WATER, HEARTH, FORK, LOOKOUT]) {
    const trip = setOut(); trip.travel.go(to); for (let i = 0; i < 40 && !trip.moves.length; i++) trip.frame();
    trip.frame(.5); const veils: number[] = []; for (let i = 0; i < 12; i++) { trip.frame(); veils.push(trip.veil); }
    assert.ok(veils.filter(v => v > 0 && v < 1).length > 5, `${to.place}: ${veils}`); assert.equal(trip.veil, 0);
  }
});

test('without motion it is a cut', () => {
  const trip = setOut({}, false); trip.travel.go(WATER); trip.frame();
  assert.deepEqual(trip.moves, [WATER]); assert.equal(trip.veil, 0); trip.frame(); assert.equal(trip.travel.state, null);
});

test('without a cabin there is no fade to be had, and the yard is reached by a cut', () => {
  const {travel, view, frame} = setOut({passage: null, inside: null, walkPlan: null, treehouse: false, shipEnabled: false});
  assert.ok([HEARTH, FORK, LOOKOUT].every(to => !travel.canGo(to)));
  travel.go(WATER); frame();
  assert.deepEqual(view.state, {...WATER}); assert.equal(travel.state, null);
});

test('the ship is boarded from the Sky Room once the fade has ended', () => {
  const {travel, view, moves, frame, frames} = setOut(); travel.go(LOOKOUT); frame();
  assert.deepEqual(view.resumeShip, {...LOOKOUT}); frames(25);
  assert.deepEqual(moves, [HOME]); assert.equal(travel.state, 'boarding');
  view.resumeShip = null; view.openingShip = {stage: 'preparing'}; frames(400); assert.equal(travel.state, 'boarding', 'the ship takes the time it needs');
  view.openingShip = null; view.shipPreview = deck(); view.state = {...LOOKOUT, position: [...LOOKOUT.position]}; frame();
  assert.equal(travel.state, null); assert.equal(travel.failed, false);
});

test('a ship that will not open ends the journey in the Sky Room, and has its own words for it', () => {
  const {travel, view, frame, frames} = setOut(); travel.go(LOOKOUT); frames(25); view.resumeShip = null; view.openingShip = {stage: 'preparing'}; frame();
  view.openingShip = null; frame();
  assert.equal(travel.state, null); assert.equal(travel.failed, false); assert.deepEqual(view.state, HOME);
});

test('cancelled on the way to the ship, nobody is taken aboard', () => {
  const fading = setOut(); fading.travel.go(LOOKOUT); fading.frames(3); fading.travel.cancel(); fading.frames(30);
  assert.deepEqual(fading.moves, [HOME]); assert.equal(fading.view.resumeShip, null); assert.equal(fading.travel.state, null);
  const boarding = setOut(); boarding.travel.go(LOOKOUT); boarding.frames(25); boarding.view.resumeShip = null; boarding.view.openingShip = {stage: 'preparing'};
  boarding.travel.cancel(); assert.ok(boarding.calls.includes('leaveShip')); assert.equal(boarding.travel.state, null);
});

test('elsewhere on the ship it is a plain fade, and a ship lost under it leaves them in the Sky Room', () => {
  const aboard = {place: 'ship', ...deck().pose};
  const plain = setOut({shipPreview: deck(), state: aboard}); plain.travel.go(LOOKOUT); plain.frames(30);
  assert.deepEqual(plain.moves, [LOOKOUT]); assert.equal(plain.view.resumeShip, null); assert.ok(!plain.calls.includes('flushPlace'));
  const lost = setOut({shipPreview: deck(), state: aboard}); lost.travel.go(LOOKOUT); lost.frames(3); lost.view.shipPreview = null; lost.view.state = HOME; lost.frames(30);
  assert.deepEqual(lost.moves, [HOME]); assert.equal(lost.travel.failed, false, 'the ship has said so'); assert.equal(lost.travel.state, null);
});

test('leaving the ship saves the new place when the fade ends, as leaving by the gangway does', () => {
  const {travel, view, calls, moves, frame} = setOut({shipPreview: deck(), state: {place: 'ship', ...deck().pose}}); travel.go(WATER);
  for (let i = 0; i < 40 && !moves.length; i++) frame();
  view.shipPreview = null; assert.ok(!calls.includes('flushPlace'));
  for (let i = 0; i < 20; i++) frame();
  assert.equal(calls.filter(c => c === 'flushPlace').length, 1);
});

test('a saved visit to the ship gives way to a journey as it sets out, and not before', () => {
  const {travel, view, frame, frames, moves} = setOut({resumeShip: {...LOOKOUT, position: [...LOOKOUT.position]}});
  travel.go(FORK); assert.ok(view.resumeShip); travel.cancel(); assert.ok(view.resumeShip); travel.go(WATER); frame(); assert.equal(view.resumeShip, null); frames(30); assert.deepEqual(moves, [WATER]);
});

test('every home can be reached, and none in a place switched off, failed or without its bottle', () => {
  const able = (changes: Partial<Host> = {}) => { const {travel} = setOut(changes); return MEMENTOS.filter(m => travel.canGo(m.arrive)).map(m => m.arrive.place); };
  const without = (...places: string[]) => MEMENTOS.map(m => m.arrive.place).filter(p => !places.includes(p));
  assert.deepEqual(able(), without());
  assert.deepEqual(able({inside: null, oakInside: null}), without(), 'what is not built yet can be');
  assert.deepEqual(able({shipEnabled: false}), without('ship'));
  assert.deepEqual(able({treehouse: false}), without('treehouse')); assert.deepEqual(able({oakFailed: true}), without('treehouse'));
  assert.deepEqual(able({insideFailed: true}), without('cabin', 'ship')); assert.deepEqual(able({walkPlan: null}), without('cabin', 'ship'));
  for (const id of ['sky-pedestal', 'sky-ship-bottle']) assert.deepEqual(able({walkPlan: withoutPieces(I, [id])}), without('ship'), id);
});

test('a pose nobody could stand in is no destination', () => {
  const {travel, frames, moves} = setOut();
  for (const to of [{...WATER, position: [400, 0]}, {...HEARTH, position: [-3, -3]}, {...HEARTH, floor: undefined}, {...FORK, surface: 'attic'}, {...LOOKOUT, position: [0, 9]},
    {...WATER, yaw: NaN}, {...WATER, place: 'moon'}, {...WATER, surface: 'roof'}]) assert.equal(travel.canGo(to), false, JSON.stringify(to));
  travel.go({...HEARTH, position: [-3, -3]}); assert.equal(travel.state, null); assert.equal(travel.takeFailure(), true); frames(20); assert.deepEqual(moves, []);
});
