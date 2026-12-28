import test from 'node:test';
import assert from 'node:assert/strict';
import {isRecord} from '../shared/guards.ts';
import {KeptRecord} from '../public/kept-record.ts';

const KEY = 'a-view:test';
const store = (initial: Record<string,string> = {}) => { const m = new Map(Object.entries(initial)); let writes = 0;
  return {getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { writes++; m.set(k, v); }, removeItem: (k: string) => { m.delete(k); }, get writes() { return writes; }}; };
const keep = (storage: ReturnType<typeof store> | null) => new KeptRecord<string>({storage, key: KEY, version: 1,
  read: value => isRecord(value) && typeof value.name === 'string' ? value.name : null, write: name => ({name})});
const stored = (name: string) => JSON.stringify({version: 1, name});
const refuse = (): never => { throw new Error('refused'); };

test('a record round-trips with its version', () => {
  const storage = store(), record = keep(storage);
  assert.deepEqual(record.load(), {state: 'empty', value: null});
  assert.equal(record.save('brush'), 'saved');
  assert.deepEqual(JSON.parse(storage.getItem(KEY) ?? ''), {version: 1, name: 'brush'});
  assert.equal(record.save('stone'), 'saved');
  assert.deepEqual(keep(storage).load(), {state: 'kept', value: 'stone'});
  assert.equal(record.available, true);
});
test('a damaged record is set aside, not deleted', () => {
  const storage = store({[KEY]: '{oops'}), record = keep(storage);
  assert.deepEqual(record.load(), {state: 'damaged', value: null});
  assert.equal(storage.getItem(`${KEY}:unreadable`), '{oops');
  assert.equal(storage.getItem(KEY), null);
  assert.equal(record.save('brush'), 'saved');
});
test('anything else that cannot be read is damaged too', () => {
  for (const bad of ['', 'null', '7', '[]', '{}', '{"version":1}', '{"version":0,"name":"a"}', '{"version":1.5,"name":"a"}', '{"version":"2","name":"a"}']) {
    const storage = store({[KEY]: bad});
    assert.deepEqual(keep(storage).load(), {state: 'damaged', value: null}, bad);
    assert.equal(storage.getItem(`${KEY}:unreadable`), bad);
    assert.equal(storage.getItem(KEY), null, bad);
  }
});
test('a second damaged record takes the next spare key', () => {
  const storage = store({[KEY]: '{again', [`${KEY}:unreadable`]: '{oops'});
  keep(storage).load();
  assert.equal(storage.getItem(`${KEY}:unreadable`), '{oops');
  assert.equal(storage.getItem(`${KEY}:unreadable-2`), '{again');
});
test('a damaged record that cannot be set aside is not written over', () => {
  const storage = store({[KEY]: '{oops'}), get = storage.getItem;
  storage.getItem = k => k === KEY ? get(k) : refuse();
  const record = keep(storage);
  assert.equal(record.load().state, 'damaged');
  assert.equal(record.save('brush'), 'newer');
  assert.equal(storage.getItem(KEY), '{oops');
});
test('a later version is never touched', () => {
  const later = '{"version":2,"name":"a","more":true}', storage = store({[KEY]: later}), record = keep(storage);
  assert.deepEqual(record.load(), {state: 'ahead', value: null});
  assert.equal(record.save('brush'), 'unavailable');
  storage.removeItem(KEY);
  assert.equal(record.save('brush'), 'unavailable');
  assert.equal(storage.getItem(KEY), null);
  assert.equal(storage.writes, 0);
});
test('a later version written by another tab is never touched', () => {
  const later = '{"version":2}', storage = store(), record = keep(storage);
  record.load(); storage.setItem(KEY, later);
  assert.equal(record.ahead, false);
  assert.equal(record.save('brush'), 'unavailable');
  assert.equal(record.ahead, true, 'which tells it from storage that refuses');
  assert.equal(storage.getItem(KEY), later);
  const refused = store(), other = keep(refused); refused.setItem = refuse;
  assert.equal(other.save('brush'), 'unavailable'); assert.equal(other.ahead, false);
});
test('another tab’s write wins', () => {
  const storage = store({[KEY]: stored('home')}), a = keep(storage), b = keep(storage);
  a.load(); b.load();
  assert.equal(a.save('brush'), 'saved');
  const written = storage.getItem(KEY);
  assert.equal(b.save('stone'), 'newer');
  assert.equal(storage.getItem(KEY), written);
  assert.deepEqual(b.load(), {state: 'kept', value: 'brush'});
  assert.equal(b.save('stone'), 'saved');
});
test('a record this tab never read is not written over', () => {
  const storage = store({[KEY]: stored('home')}), record = keep(storage);
  assert.equal(record.save('brush'), 'newer');
  assert.equal(storage.getItem(KEY), stored('home'));
});
test('storage that throws is survived', () => {
  const storage = store();
  storage.getItem = refuse;
  const record = keep(storage);
  assert.deepEqual(record.load(), {state: 'empty', value: null});
  assert.equal(record.available, false);
  assert.equal(record.save('brush'), 'unavailable');
  assert.equal(storage.writes, 0);
});
test('after a write fails nothing more is written, though reading goes on', () => {
  const storage = store({[KEY]: stored('home')}), set = storage.setItem, record = keep(storage);
  record.load(); storage.setItem = refuse;
  assert.equal(record.save('brush'), 'unavailable');
  assert.equal(record.available, false);
  storage.setItem = set;
  assert.equal(record.save('brush'), 'unavailable');
  assert.equal(storage.writes, 0);
  assert.deepEqual(record.load(), {state: 'kept', value: 'home'});
});
test('without storage nothing is kept', () => {
  const record = keep(null);
  assert.deepEqual(record.load(), {state: 'empty', value: null});
  assert.equal(record.save('brush'), 'unavailable');
  assert.equal(record.available, false);
});
test('a damaged record stays where it is when storage refuses the spare copy', () => {
  const storage = store({[KEY]: '{oops'}), record = keep(storage);
  storage.setItem = refuse;
  assert.equal(record.load().state, 'damaged');
  assert.equal(storage.getItem(KEY), '{oops');
  assert.equal(storage.getItem(`${KEY}:unreadable`), null);
  assert.equal(record.save('brush'), 'unavailable');
  assert.equal(storage.getItem(KEY), '{oops');
});
test('a read that fails during a save writes nothing, and a later save succeeds', () => {
  const storage = store({[KEY]: stored('home')}), get = storage.getItem, record = keep(storage);
  record.load(); storage.getItem = refuse;
  assert.equal(record.save('brush'), 'unavailable');
  assert.equal(storage.writes, 0);
  assert.equal(record.available, true);
  storage.getItem = get;
  assert.equal(record.save('brush'), 'saved');
});
