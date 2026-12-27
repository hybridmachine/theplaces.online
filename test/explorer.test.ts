import test from 'node:test';
import assert from 'node:assert/strict';
import {EXPLORED_KEY, Explorer} from '../public/space/map/explorer.ts';
import {cabin} from './standing-poses.ts';

const hall = cabin(0, 9, 3), library = cabin(0, 14, 3), yard = {place: 'yard', position: [0, 0]};
const store = (initial: Record<string,string> = {}) => { const m = new Map(Object.entries(initial)); let writes = 0;
  return {getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { writes++; m.set(k, v); }, removeItem: (k: string) => { m.delete(k); }, get writes() { return writes; }}; };
const stored = (storage: ReturnType<typeof store>): unknown => JSON.parse(storage.getItem(EXPLORED_KEY) ?? 'null');
const record = (reset: number, areas: string[]) => ({reset, areas, version: 1});
const areas = (explorer: Explorer) => [...explorer.explored.areas].sort();
const refuse = (): never => { throw new Error('refused'); };

test('a new area is saved at once, and an old one is not saved again', () => {
  const storage = store(), explorer = new Explorer({storage});
  for (let i = 0; i < 10; i++) explorer.note(hall);
  assert.equal(storage.writes, 1);
  assert.deepEqual(stored(storage), record(0, ['cabin:hall']));
  explorer.note(library);
  assert.equal(storage.writes, 2);
  assert.equal(explorer.kept, true);
  assert.deepEqual(areas(new Explorer({storage})), ['cabin:hall', 'cabin:study']);
});

test('a known area does not touch storage', () => {
  const storage = store(), explorer = new Explorer({storage});
  explorer.note(hall);
  storage.getItem = storage.setItem = refuse;
  explorer.note(hall);
  assert.equal(explorer.kept, true);
});

test('two tabs combine what they have seen', () => {
  const storage = store(), a = new Explorer({storage}), b = new Explorer({storage});
  a.note(hall); b.note(library);
  assert.deepEqual(areas(new Explorer({storage})), ['cabin:hall', 'cabin:study']);
  assert.deepEqual(areas(b), ['cabin:hall', 'cabin:study']);
  a.storageChanged(EXPLORED_KEY);
  assert.deepEqual(areas(a), ['cabin:hall', 'cabin:study']);
});

test('only its own key is read again, and a cleared site keeps the visit without writing', () => {
  const storage = store(), a = new Explorer({storage}), b = new Explorer({storage});
  a.note(hall); b.storageChanged('a-view:place:lakeside-cottage');
  assert.deepEqual(areas(b), []);
  storage.removeItem(EXPLORED_KEY);
  a.storageChanged(null);
  assert.deepEqual(areas(a), ['cabin:hall']);
  assert.equal(storage.writes, 1);
  a.note(library);   // the next new area puts the whole visit back
  assert.deepEqual(stored(storage), record(0, ['cabin:hall', 'cabin:study']));
});

test('a map cleared in one tab stays cleared in the other', () => {
  const storage = store(), a = new Explorer({storage}), b = new Explorer({storage});
  a.note(hall); b.note(library);
  // a has not heard of the library, and clears from the yard
  a.clear(yard);
  assert.deepEqual(stored(storage), record(1, ['yard']));
  // b has not heard of the clearing: what it saw before stays cleared, what it stands in now does not
  b.note(cabin(1, 9, 9.5));
  assert.deepEqual(stored(storage), record(1, ['yard', 'cabin:nook']));
  assert.equal(b.explored.reset, 1);
  assert.equal(areas(b).includes('cabin:hall'), false);
});

test('a clear wins over what another tab saved just before, and counts from the higher reset', () => {
  const storage = store(), a = new Explorer({storage}), b = new Explorer({storage});
  a.clear(yard); a.clear(yard);
  b.clear(hall);
  assert.equal(b.explored.reset, 3);
  assert.deepEqual(stored(storage), record(3, ['cabin:hall']));
});

test('a map from a later version is left alone, and this visit still has one', () => {
  const later = '{"version":2,"reset":4,"areas":["yard"]}', storage = store({[EXPLORED_KEY]: later}), explorer = new Explorer({storage});
  assert.equal(explorer.kept, false);
  explorer.note(hall); explorer.note(library);
  assert.deepEqual(areas(explorer), ['cabin:hall', 'cabin:study']);
  explorer.clear(yard);
  assert.deepEqual(areas(explorer), ['yard']);
  assert.equal(storage.getItem(EXPLORED_KEY), later);
  assert.equal(storage.writes, 0);
});

test('a later version written by another tab stops this one keeping its map', () => {
  const later = '{"version":2}', storage = store(), explorer = new Explorer({storage});
  storage.setItem(EXPLORED_KEY, later);
  explorer.storageChanged(EXPLORED_KEY);
  assert.equal(explorer.kept, false);
  explorer.note(hall);
  assert.equal(storage.getItem(EXPLORED_KEY), later);
});

test('without storage the visit still has a map, which is not kept', () => {
  for (const explorer of [new Explorer({storage: null}), new Explorer({})]) {
    explorer.note(hall);
    assert.equal(explorer.kept, false);
    assert.deepEqual(areas(explorer), ['cabin:hall']);
  }
});

test('a refused write loses nothing from the visit', () => {
  const storage = store(), explorer = new Explorer({storage});
  storage.setItem = refuse;
  explorer.note(hall); explorer.note(library);
  assert.equal(explorer.kept, false);
  assert.deepEqual(areas(explorer), ['cabin:hall', 'cabin:study']);
});

test('after a save that could not read, the next new area saves the whole set', () => {
  const storage = store(), explorer = new Explorer({storage}), get = storage.getItem;
  explorer.note(yard);
  storage.getItem = refuse;
  explorer.note(hall);
  assert.equal(explorer.kept, false);
  storage.getItem = get;
  explorer.note(library);
  assert.equal(explorer.kept, true);
  assert.deepEqual(stored(storage), record(0, ['yard', 'cabin:hall', 'cabin:study']));
});

test('a damaged record that cannot be set aside is tried once more and then left', () => {
  const storage = store({[EXPLORED_KEY]: '{oops'}), get = storage.getItem;
  let reads = 0;
  storage.getItem = k => { if (k !== EXPLORED_KEY) refuse(); reads++; return get(k); };
  const explorer = new Explorer({storage});
  reads = 0;
  explorer.note(hall);
  assert.equal(reads, 3, 'save, load, save');
  assert.equal(explorer.kept, false);
  assert.equal(get(EXPLORED_KEY), '{oops');
  assert.deepEqual(areas(explorer), ['cabin:hall']);
});
