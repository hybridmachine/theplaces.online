import {required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {LAKESIDE_SPACE as S} from '../shared/lakeside-space.ts';
import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {PlaceMemory, PLACE_KEY, STILL_MS} from '../public/space/place-memory.ts';

const store = (initial: Record<string,string> = {}) => { const m = new Map(Object.entries(initial)); let writes = 0;
  return {getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { writes++; m.set(k, v); }, removeItem: (k: string) => m.delete(k), get writes() { return writes; }}; };
const spot = {position: [10, 2], yaw: 1, pitch: -.2};
const saved = (record: unknown) => store({[PLACE_KEY]: JSON.stringify(record)});
const good = {version: 1, ...spot, savedAt: 5};

test('a first visit has no remembered place', () => {
  assert.equal(new PlaceMemory({storage: store(), space: S}).load(), null);
});
test('a place is written only after three still seconds, and only once', () => {
  let now = 0; const storage = store(), memory = new PlaceMemory({storage, space: S, clock: () => now});
  memory.note(spot, true); now = 1000; memory.note(spot, false); now = 1000 + STILL_MS - 1; memory.note(spot, false);
  assert.equal(storage.writes, 0);
  now = 1000 + STILL_MS; memory.note(spot, false); now += 60_000; memory.note(spot, false);
  assert.equal(storage.writes, 1);
  assert.deepEqual(new PlaceMemory({storage, space: S}).load(), {place: 'yard', ...spot});
});
test('flush writes immediately; forget removes it', () => {
  const storage = store(), memory = new PlaceMemory({storage, space: S});
  memory.flush(spot); assert.deepEqual(memory.load(), {place: 'yard', ...spot});
  memory.forget(); assert.equal(memory.load(), null); assert.equal(storage.getItem(PLACE_KEY), null);
});
test('anything invalid is ignored, so the visitor arrives at the painting view', () => {
  for (const bad of [{...good, version: 2}, {...good, position: [30, -12]}, {...good, position: S.cabin.center}, {...good, position: S.beds[0].center},
    {...good, position: [NaN, 0]}, {...good, yaw: 'east'}, {...good, pitch: 3}, {...good, position: [1]}, null, 7])
    assert.equal(new PlaceMemory({storage: saved(bad), space: S}).load(), null, JSON.stringify(bad));
  assert.equal(new PlaceMemory({storage: store({[PLACE_KEY]: '{not json'}), space: S}).load(), null);
  assert.equal(new PlaceMemory({storage: store({[PLACE_KEY]: 'x'.repeat(600)}), space: S}).load(), null);
});
test('storage that throws is survived and not retried', () => {
  let calls = 0; const storage = {getItem() { calls++; throw new Error('denied'); }, setItem() { calls++; throw new Error('quota'); }, removeItem() { calls++; throw new Error('denied'); }};
  const memory = new PlaceMemory({storage, space: S});
  assert.equal(memory.load(), null); memory.flush(spot); memory.note(spot, false); memory.forget();
  assert.equal(calls, 1);
  assert.doesNotThrow(() => new PlaceMemory({storage: undefined, space: S}).flush(spot));
});
test('forget stays forgotten while the visitor stands still, until they move', () => {
  let now = 0; const storage = store(), memory = new PlaceMemory({storage, space: S, clock: () => now});
  memory.note(spot, false); now = STILL_MS; memory.note(spot, false);
  assert.equal(storage.writes, 1);
  memory.forget();
  for (let i = 0; i < 5; i++) { now += 60_000; memory.note(spot, false); }
  memory.flush(spot);
  assert.equal(storage.getItem(PLACE_KEY), null); assert.equal(storage.writes, 1);
  const moved = {position: [12, 3], yaw: 2, pitch: 0};
  memory.note(moved, true); now += 1000; memory.note(moved, false); now += STILL_MS; memory.note(moved, false);
  assert.equal(storage.writes, 2);
  assert.deepEqual(new PlaceMemory({storage, space: S}).load(), {place: 'yard', ...moved});
});

test('an indoor place is stored as version 2 and restored with its floor', () => {
  const storage = store(), m = new PlaceMemory({storage, space: S, interior: I});
  m.flush({place: 'cabin', floor: 1, position: [3, 9], yaw: 1, pitch: .1});
  const r = JSON.parse(required(storage.getItem(PLACE_KEY), 'getItem result'));
  assert.equal(r.version, 2); assert.equal(r.place, 'cabin'); assert.equal(r.floor, 1);
  assert.deepEqual(new PlaceMemory({storage, space: S, interior: I}).load(), {place: 'cabin', floor: 1, position: [3, 9], yaw: 1, pitch: .1});
});
test('undo remembers a stop before autosave and respects a more recent saved spot', () => {
  const storage = store(), memory = new PlaceMemory({storage, space: S, interior: I});
  const cabin = {place: 'cabin', floor: 1, position: [3, 9], yaw: 1, pitch: .1};
  memory.note(spot, false);
  const restore = required(memory.forget(cabin), 'restore');
  memory.flush(cabin);
  assert.equal(storage.writes, 0, 'the pending stop stays in memory until Undo');
  assert.equal(storage.getItem(PLACE_KEY), null);
  assert.equal(restore(), true);
  assert.deepEqual(new PlaceMemory({storage, space: S, interior: I}).load(), cabin);
  const again = required(memory.forget(cabin), 'again');
  new PlaceMemory({storage, space: S}).flush(spot);
  assert.equal(again(), false);
  assert.deepEqual(new PlaceMemory({storage, space: S}).load(), {place: 'yard', ...spot});
});
test('without the interior an indoor record is ignored; a yard record still loads as version 1', () => {
  const storage = store(); new PlaceMemory({storage, space: S, interior: I}).flush({place: 'cabin', floor: 0, position: [9, 3], yaw: 0, pitch: 0});
  assert.equal(new PlaceMemory({storage, space: S}).load(), null);
  const yard = store(); new PlaceMemory({storage: yard, space: S, interior: I}).flush({place: 'yard', position: [1, 1], yaw: 2, pitch: 0});
  assert.equal(JSON.parse(required(yard.getItem(PLACE_KEY), 'getItem result')).version, 1);
  assert.deepEqual(new PlaceMemory({storage: yard, space: S}).load(), {place: 'yard', position: [1, 1], yaw: 2, pitch: 0});
});
test('a broken indoor record is ignored', () => {
  for (const bad of [{floor: 2}, {floor: '0'}, {place: 'attic'}, {position: [.1, .1]}, {position: [10.3, 3], floor: 1, yaw: NaN}, {pitch: 9}]) {
    const storage = store();
    storage.setItem(PLACE_KEY, JSON.stringify({version: 2, place: 'cabin', floor: 0, position: [9, 3], yaw: 0, pitch: 0, ...bad}));
    assert.equal(new PlaceMemory({storage, space: S, interior: I}).load(), null, JSON.stringify(bad));
  }
});
test('moving between floors at the same spot counts as a change', () => {
  const storage = store(), m = new PlaceMemory({storage, space: S, interior: I});
  m.flush({place: 'cabin', floor: 0, position: [3, 3], yaw: 0, pitch: 0}); m.flush({place: 'cabin', floor: 1, position: [3, 3], yaw: 0, pitch: 0});
  assert.equal(JSON.parse(required(storage.getItem(PLACE_KEY), 'getItem result')).floor, 1);
});

test('a remembered place inside the door leaf falls back to the arrival pose', () => {
  const at = (position: number[]) => { const storage = store(); storage.setItem(PLACE_KEY, JSON.stringify({version: 2, place: 'cabin', floor: 0, position, yaw: 0, pitch: 0})); return new PlaceMemory({storage, space: S, interior: I}).load(); };
  assert.equal(at([8.5, .5]), null);
  assert.deepEqual(required(at([9, .8]), 'at result').position, [9, .8]);
});

test('a remembered place in a chimney breast or against it falls back to the arrival pose', () => {
  const at = (floor: number, position: number[]) => { const storage = store(); storage.setItem(PLACE_KEY, JSON.stringify({version: 2, place: 'cabin', floor, position, yaw: 0, pitch: 0})); return new PlaceMemory({storage, space: S, interior: I}).load(); };
  // (just clear of each breast, within the eye's clearance of it but not of the gable wall: only the obstacle rule refuses these)
  assert.equal(at(0, [.6, 3.5]), null);
  assert.equal(at(1, [.5, 3.5]), null);
  assert.deepEqual(required(at(0, [3.5, 3.5]), 'at result').position, [3.5, 3.5]);   // (clear of the low table)
});

test('a remembered place inside the sofa falls back to the arrival pose; one on the hearth rug loads', () => {
  const at = (position: number[]) => { const storage = store(); storage.setItem(PLACE_KEY, JSON.stringify({version: 2, place: 'cabin', floor: 0, position, yaw: 0, pitch: 0})); return new PlaceMemory({storage, space: S, interior: I}).load(); };
  const sofa = required(I.obstacles.find(o => o.id === 'sofa'), 'sofa');
  assert.equal(at([(sofa.a[0] + sofa.a[1]) / 2, (sofa.d[0] + sofa.d[1]) / 2]), null);
  assert.deepEqual(required(at([...I.spots.hearth]), 'at result').position, [...I.spots.hearth]);
});

test('a remembered place inside the kitchen table falls back', () => {
  const storage = store();
  storage.setItem(PLACE_KEY, JSON.stringify({version: 2, place: 'cabin', floor: 0, position: [4.75, 9.5], yaw: 0, pitch: 0}));
  assert.equal(new PlaceMemory({storage, space: S, interior: I}).load(), null);
});

test('a remembered place inside the bed or a wardrobe falls back; one at spots.wardrobes is kept', () => {
  const at = (position: number[]) => { const storage = store(); storage.setItem(PLACE_KEY, JSON.stringify({version: 2, place: 'cabin', floor: 0, position, yaw: 0, pitch: 0})); return new PlaceMemory({storage, space: S, interior: I}).load(); };
  assert.equal(at([14.5, 10.9]), null, 'inside the bed');
  assert.equal(at([11.7, 4.4]), null, 'inside a passage wardrobe');
  assert.deepEqual(required(at([...I.spots.wardrobes]), 'at result').position, [...I.spots.wardrobes]);
});

test('a remembered place inside the bathtub falls back to the arrival pose; one at spots.bath is kept', () => {
  const at = (position: number[]) => { const storage = store(); storage.setItem(PLACE_KEY, JSON.stringify({version: 2, place: 'cabin', floor: 0, position, yaw: 0, pitch: 0})); return new PlaceMemory({storage, space: S, interior: I}).load(); };
  assert.equal(at([16.3, 6.55]), null, 'inside the bathtub');
  assert.deepEqual(required(at([...I.spots.bath]), 'at result').position, [...I.spots.bath]);
});

test('a remembered place inside or against a pantry shelf falls back to the arrival pose; one at spots.pantry is kept', () => {
  const at = (position: number[]) => { const storage = store(); storage.setItem(PLACE_KEY, JSON.stringify({version: 2, place: 'cabin', floor: 0, position, yaw: 0, pitch: 0})); return new PlaceMemory({storage, space: S, interior: I}).load(); };
  // d = 9.95 is 0.45 m off the d = 9.5 wall (standable when bare), yet blocked by pantry-shelf-1 (d = 9.575..9.925).
  assert.equal(at([1.1, 9.95]), null, 'against pantry-shelf-1');
  assert.deepEqual(required(at([...I.spots.pantry]), 'at result').position, [...I.spots.pantry]);
});

test('a floor-1 remembered place inside the daybed falls back to arrival; upperSpots.skyWindow is kept', () => {
  const at = (position: number[]) => { const storage = store(); storage.setItem(PLACE_KEY, JSON.stringify({version: 2, place: 'cabin', floor: 1, position, yaw: 0, pitch: 0})); return new PlaceMemory({storage, space: S, interior: I}).load(); };
  assert.equal(at([3.5, 10.7]), null, 'inside daybed');
  const loaded = required(at([...I.upperSpots.skyWindow]), 'loaded');
  assert.equal(loaded.floor, 1);
  assert.deepEqual(loaded.position, [...I.upperSpots.skyWindow]);
});

test('a floor-1 remembered place inside bed-2 falls back to arrival; upperSpots.bed2 is kept', () => {
  const at = (position: number[]) => { const storage = store(); storage.setItem(PLACE_KEY, JSON.stringify({version: 2, place: 'cabin', floor: 1, position, yaw: 0, pitch: 0})); return new PlaceMemory({storage, space: S, interior: I}).load(); };
  assert.equal(at([2.4, 1.075]), null, 'inside bed-2');
  assert.deepEqual(required(at([...I.upperSpots.bed2]), 'at result').position, [...I.upperSpots.bed2]);
});

test('a floor-1 remembered place inside nook-eave-shelves falls back to arrival; upperSpots.nookChair is kept', () => {
  const at = (position: number[]) => { const storage = store(); storage.setItem(PLACE_KEY, JSON.stringify({version: 2, place: 'cabin', floor: 1, position, yaw: 0, pitch: 0})); return new PlaceMemory({storage, space: S, interior: I}).load(); };
  assert.equal(at([9.0, 11.75]), null, 'inside nook-eave-shelves');
  assert.deepEqual(required(at([...I.upperSpots.nookChair]), 'at result').position, [...I.upperSpots.nookChair]);
});

test('a floor-1 remembered place inside bath-upper-tub falls back to arrival; upperSpots.bathTub is kept', () => {
  const at = (position: number[]) => { const storage = store(); storage.setItem(PLACE_KEY, JSON.stringify({version: 2, place: 'cabin', floor: 1, position, yaw: 0, pitch: 0})); return new PlaceMemory({storage, space: S, interior: I}).load(); };
  assert.equal(at([12.0, 11.55]), null, 'inside bath-upper-tub');
  assert.deepEqual(required(at([...I.upperSpots.bathTub]), 'at result').position, [...I.upperSpots.bathTub]);
});

test('a floor-1 remembered place inside linen-press or trunk-1 falls back to arrival; boxRoom and linenShelf are kept', () => {
  const at = (position: number[]) => { const storage = store(); storage.setItem(PLACE_KEY, JSON.stringify({version: 2, place: 'cabin', floor: 1, position, yaw: 0, pitch: 0})); return new PlaceMemory({storage, space: S, interior: I}).load(); };
  assert.equal(at([16.6, 9.8]), null, 'inside linen-press');
  assert.equal(at([15.6, 9.175]), null, 'inside trunk-1');
  assert.deepEqual(required(at([...I.upperSpots.boxRoom]), 'at result').position, [...I.upperSpots.boxRoom]);
  assert.deepEqual(required(at([...I.upperSpots.linenShelf]), 'at result').position, [...I.upperSpots.linenShelf]);
});

test('ship v4 starts in the cabin and only offers a standing pose to the loaded layout',()=>{
  const home={place:'cabin',floor:1,position:[1.93,10.32],yaw:5,pitch:-.43};
  const stance={place:'ship',surface:'A-upper',position:[8.78,1.61],yaw:0,pitch:-.2,home};
  const storage=store(), options={storage,space:S,interior:I,ship:true};
  const memory=new PlaceMemory(options);
  const inspecting={...stance,mode:'inspection',zoom:4};
  memory.flush(inspecting);
  const raw=required(storage.getItem(PLACE_KEY), 'raw'), v=JSON.parse(raw);
  assert.ok(raw.length<=512);
  assert.equal(v.version,4);
  assert.ok(!('mode' in v || 'zoom' in v));
  assert.deepEqual(memory.load(),home);
  assert.deepEqual(memory.pendingShip,stance);
  const undo=required(memory.forget(stance), 'undo');
  memory.flush(stance);
  assert.equal(storage.getItem(PLACE_KEY),null);
  assert.ok(undo());
  assert.deepEqual(memory.load(),home);
  assert.deepEqual(memory.pendingShip,stance);
  const disabled=new PlaceMemory({...options,ship:false});
  assert.deepEqual(disabled.load(),home);
  assert.equal(disabled.pendingShip,null);
  assert.equal(new PlaceMemory({...options,interior:null}).load(),null);
  for(const change of [{plan:0},{position:['8',2]},{surface:23},{pitch:9}]) {
    storage.setItem(PLACE_KEY,JSON.stringify({...v,...change}));
    assert.deepEqual(memory.load(),home);
    assert.equal(memory.pendingShip,null);
  }
  storage.setItem(PLACE_KEY,JSON.stringify({...v,home:{...home,position:[1.25,10.55]}}));
  assert.deepEqual(required(memory.load(), 'load result').position,home.position);
  const denied=new PlaceMemory({...options,storage:{getItem(){throw Error('denied');},setItem(){},removeItem(){}}});
  assert.equal(denied.load(),null);
  denied.flush(stance);
  assert.equal(denied.forget(stance),null);
});
