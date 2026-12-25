import {required} from '../shared/guards.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CUT, COUNT, PIECE, TABLE, isAhead, tipOut, move, turn, putDown, pack, unpack } from '../shared/jigsaw.ts';
import { JigsawMemory, JIGSAW_KEY } from '../public/space/jigsaw/memory.ts';

const store = (initial: Record<string, string> = {}) => { const m = new Map(Object.entries(initial)); let writes = 0;
  return {getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { writes++; m.set(k, v); }, removeItem: (k: string) => m.delete(k), get writes() { return writes; }, all: m}; };
const ids = ['first', 'second', 'third'], key = (id: string) => `${JIGSAW_KEY}:${id}`;
const memory = (storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null | undefined) => new JigsawMemory({storage, ids});
const fresh = () => ({state: tipOut(7), view: null, done: null});

// Brings piece `index` to its exact place beside `anchor` (both level with the table) and puts it down.
function join(state: ReturnType<typeof tipOut>, anchor: number, index: number) {
  while (state.pieces[index].turn !== state.pieces[anchor].turn) state = turn(state, index, 1);
  const a = state.pieces[anchor], p = state.pieces[index];
  state = move(state, index, a.x + (index % 20 - anchor % 20) * PIECE[0] - p.x,
    a.y + (Math.floor(index / 20) - Math.floor(anchor / 20)) * PIECE[1] - p.y);
  return putDown(state, index).state;
}
function played() {
  let state = tipOut(7);
  while (state.pieces[0].turn) state = turn(state, 0, 1);
  state = move(state, 0, 40000 - state.pieces[0].x, 20000 - state.pieces[0].y);
  for (const [anchor, index] of [[0, 1], [1, 2], [0, 20], [20, 21]]) state = join(state, anchor, index);
  assert.ok([1, 2, 20, 21].every(i => state.pieces[i].group === 0), 'the fixture really joined');
  return state;
}

test('a half-made puzzle comes back exactly', () => {
  const storage = store(), state = turn(played(), 0, 1), view = {x: 60000.5, y: 33000, scale: 1.75}, done = null;
  assert.equal(memory(storage).save('first', {state, view, done}), 'saved');
  assert.deepEqual(memory(storage).load('first'), {state, rev: 1, view, done});
  assert.ok(required(storage.getItem(key('first')), 'getItem result').length < 8192);
  const record = JSON.parse(required(storage.getItem(key('first')), 'getItem result'));
  assert.deepEqual([record.version, record.cut, record.id, record.rev], [1, CUT, 'first', 1]);
});

test('a record shares nothing with the live state', () => {
  const state = played(), view = {x: 1, y: 2, scale: 3}, record = pack('first', state, {rev: 1, view, done: 5});
  const back = required(unpack(record, 'first'), 'back');
  record.order.reverse(); record.pieces[0][0] = 0; required(record.view, 'record.view').x = 9;
  assert.deepEqual(back.state, state);
  assert.deepEqual(back.view, view);
  assert.equal(view.x, 1);
  assert.notEqual(state.order[0], record.order[0]);
  assert.notEqual(state.pieces[0].x, 0);
});

test('a damaged record is refused', () => {
  const good = () => pack('first', played(), {rev: 2, view: null, done: null});
  assert.ok(unpack(good(), 'first'));
  type Damaged = Omit<ReturnType<typeof good>, 'done' | 'rev'> & {done: string | number | null; rev?: number};
  const loose = 199, damage: Record<string, (record: Damaged) => void> = {
    '199 pieces': r => r.pieces.pop(),
    '199 in order': r => r.order.pop(),
    'a repeated order entry': r => r.order[0] = r.order[1],
    'an order entry out of range': r => r.order[r.order.indexOf(5)] = COUNT,
    'a turn of 4': r => r.pieces[loose][2] = 4,
    'a negative turn': r => r.pieces[loose][2] = -1,
    'a non-integer': r => r.pieces[loose][0] += .5,
    'a short piece': r => r.pieces[loose].pop(),
    'a missing piece': r => Object.assign(r.pieces, {[loose]: null}),
    'a centre off the table': r => r.pieces[loose][0] = -1,
    'a centre past the near edge': r => r.pieces[loose][1] = TABLE[1] + 1,
    'a wrong id': r => r.id = 'second',
    'a wrong cut': r => r.cut = CUT + 1,
    'a wrong version': r => r.version = 2,
    'no revision': r => delete r.rev,
    'a fractional revision': r => r.rev = 1.5,
    'a group naming the wrong smallest index': r => { for (const i of [0, 1, 2, 20, 21]) r.pieces[i][3] = 1; },
    'a group that is no piece': r => r.pieces[loose][3] = COUNT,
    'a group whose pieces do not adjoin': r => {
      // Piece 4 sits exactly where it belongs, but nothing connects it to the others.
      r.pieces[4] = [r.pieces[0][0] + 4 * PIECE[0], r.pieces[0][1], 0, 0];
    },
    'a group offset wrong by 1': r => r.pieces[21][0] += 1,
    'a group with mixed turns': r => r.pieces[21][2] = 1,
    'a joined cell off the table': r => { const dy = 1687 - r.pieces[0][1]; for (const i of [0, 1, 2, 20, 21]) r.pieces[i][1] += dy; },
    'a zero done': r => r.done = 0,
    'a done that is text': r => r.done = '5',
  };
  for (const [name, spoil] of Object.entries(damage)) {
    const record = good();
    spoil(record);
    assert.equal(unpack(record, 'first'), null, name);
  }
  for (const value of [null, undefined, 7, 'text', [], {}]) assert.equal(unpack(value, 'first'), null);
});

test('a bad view does not cost the pieces', () => {
  const record = pack('first', played(), {rev: 1, view: {x: 1, y: 2, scale: 3}, done: null});
  for (const view of [{x: 1, y: 2, scale: 0}, {x: 1, y: null, scale: 1}, {x: 1, y: 2}, 'near', 4, undefined]) {
    const back = required(unpack({...record, view}, 'first'), 'back');
    assert.equal(back.view, null, JSON.stringify(view));
    assert.deepEqual(back.state, played());
  }
});

test('an unreadable record is set aside', () => {
  const storage = store({[key('first')]: '{broken'});
  assert.equal(memory(storage).load('first'), null);
  assert.equal(storage.getItem(`${key('first')}:unreadable`), '{broken');
  assert.equal(storage.getItem(key('first')), null);
  // Later ones never replace it, whether met by load or by save.
  storage.setItem(key('first'), '{"version":-9}');
  assert.equal(memory(storage).load('first'), null);
  storage.setItem(key('first'), 'third');
  assert.equal(memory(storage).save('first', fresh()), 'saved');
  assert.deepEqual(['', '-2', '-3'].map(n => storage.getItem(`${key('first')}:unreadable${n}`)), ['{broken', '{"version":-9}', 'third']);
  assert.equal(required(memory(storage).load('first'), 'load result').rev, 1);
});

test('a record that cannot be set aside is left where it is', () => {
  for (const use of [(m: JigsawMemory) => m.load('first'), (m: JigsawMemory) => m.save('first', fresh())]) {
    const healthy = JSON.stringify(pack('second', played(), {rev: 1, view: null, done: null}));
    const storage = store({[key('first')]: '{broken', [key('second')]: healthy});
    storage.setItem = () => { throw new Error('quota'); };
    const m = memory(storage);
    use(m);
    assert.equal(m.available, false);
    assert.equal(memory(storage).load('first'), null);
    assert.equal(m.save('first', fresh()), 'unavailable');
    assert.equal(storage.getItem(key('first')), '{broken');
    assert.deepEqual(required(m.load('second'), 'load result').state, played());
  }
});

// What one tab has written can take a moment to reach another, which then finds the key as it was.
test('of two tabs that saved at the same moment, the one written over takes up the other’s pieces, even if it is only looked at', () => {
  for (const begun of [false, true]) {
    const storage = store(), late: ReturnType<typeof store> & {behind: {key:string; text:string | null} | null} = {...store(), behind: null, getItem(k: string) { return this.behind?.key === k ? this.behind.text : storage.getItem(k); }, setItem: (k: string, v: string) => storage.setItem(k, v), removeItem: (k: string) => storage.removeItem(k)};
    const lost = memory(storage), won = memory(late), view = {x: 60000, y: 33000, scale: 1};
    if (begun) { assert.equal(lost.save('first', {...fresh(), state: tipOut(50)}), 'saved'); lost.load('first'); won.load('first'); }
    late.behind = {key: key('first'), text: storage.getItem(key('first'))};
    assert.equal(lost.save('first', {...fresh(), state: tipOut(51)}), 'saved'); assert.equal(won.save('first', {...fresh(), state: tipOut(52)}), 'saved');
    late.behind = null; const text = storage.getItem(key('first'));
    assert.equal(lost.save('first', {...fresh(), state: tipOut(51), view}), 'newer'); assert.equal(storage.getItem(key('first')), text, 'theirs is not touched');
    assert.deepEqual(required(lost.load('first'), 'load result').state, tipOut(52)); assert.equal(lost.save('first', {...fresh(), state: tipOut(52), view}), 'saved'); assert.equal(won.save('first', {...fresh(), state: tipOut(53)}), 'saved');
  }
});

test('a newer tab wins', () => {
  const storage = store(), seed = memory(storage);
  for (let i = 0; i < 3; i++) assert.equal(seed.save('first', {...fresh(), state: tipOut(i)}), 'saved');
  const a = memory(storage), b = memory(storage);
  assert.equal(required(a.load('first'), 'load result').rev, 3);
  assert.equal(required(b.load('first'), 'load result').rev, 3);
  const state = played();
  assert.equal(a.save('first', {state, view: null, done: null}), 'saved');
  const text = storage.getItem(key('first')), writes = storage.writes;
  assert.equal(b.save('first', fresh()), 'newer');
  assert.equal(b.save('first', fresh()), 'newer', 'refusing does not count as having seen it');
  assert.equal(b.finished().length, 0);
  assert.equal(b.save('first', fresh()), 'newer', 'nor does looking at the wall');
  assert.equal(storage.getItem(key('first')), text);
  assert.equal(storage.writes, writes);
  const adopted = required(b.load('first'), 'adopted');
  assert.deepEqual([adopted.rev, adopted.state], [4, state]);
  assert.equal(b.save('first', {...adopted, state: tipOut(8)}), 'saved');
  assert.equal(required(b.load('first'), 'load result').rev, 5);
  // A tab that has never looked must not overwrite either.
  assert.equal(memory(storage).save('first', fresh()), 'newer');
});

test('seeing it differently is kept without a new revision, so it costs another tab nothing', () => {
  const storage = store(), a = memory(storage), b = memory(storage), state = played(), view = {x: 30000, y: 20000, scale: 2.5};
  assert.equal(a.save('first', {state, view: null, done: null}), 'saved'); b.load('first');
  assert.equal(a.save('first', {state, view, done: null}), 'saved');
  assert.deepEqual(memory(storage).load('first'), {state, rev: 1, view, done: null}, 'the view is there');
  const moved = move(state, 199, 900, 0);
  assert.equal(b.save('first', {state: moved, view: null, done: null}), 'saved', 'and the other tab goes on');
  assert.deepEqual([required(b.load('first'), 'load result').rev, required(b.load('first'), 'load result').state], [2, moved]);
  const text = storage.getItem(key('first'));
  assert.equal(a.save('first', {state, view, done: null}), 'newer', 'a view never takes a newer puzzle back'); assert.equal(storage.getItem(key('first')), text);
  // Anything else is a new revision: a piece, the order they lie in, or the day it was finished.
  b.load('first'); let rev = 2;
  for (const next of [{state: move(moved, 199, 0, 900), done: null}, {state: {...moved, order: [...moved.order].reverse()}, done: null}, {state: {...moved, order: [...moved.order].reverse()}, done: 5}]) {
    assert.equal(b.save('first', {view: null, ...next}), 'saved'); assert.equal(required(b.load('first'), 'load result').rev, ++rev);
  }
});

test('a revision never goes backwards', () => {
  const storage = store(), m = memory(storage);
  for (let i = 0; i < 3; i++) m.save('first', {...fresh(), state: tipOut(i)});
  storage.setItem(key('first'), JSON.stringify(pack('first', tipOut(1), {rev: 1, view: null, done: null})));
  assert.equal(m.save('first', fresh()), 'saved');
  assert.equal(required(m.load('first'), 'load result').rev, 4);
  storage.removeItem(key('first'));
  assert.equal(m.save('first', fresh()), 'saved');
  assert.equal(required(m.load('first'), 'load result').rev, 5);
});

test('finished puzzles stay on the wall', () => {
  const storage = store(), m = memory(storage);
  m.save('third', {...fresh(), done: 2000});
  m.save('first', {...fresh(), done: 1000});
  m.save('second', fresh());
  assert.deepEqual(m.finished(), ['first', 'third']);
  const {done} = required(m.load('first'), 'first record');
  assert.equal(m.save('first', {state: tipOut(99), view: null, done}), 'saved');
  assert.deepEqual(memory(storage).finished(), ['first', 'third']);
});

test('the open box is remembered', () => {
  const storage = store(), m = memory(storage);
  assert.equal(m.open, null);
  m.open = 'second';
  assert.deepEqual(JSON.parse(required(storage.getItem(JIGSAW_KEY), 'getItem result')), {version: 1, open: 'second'});
  assert.equal(memory(storage).open, 'second');
  m.open = null;
  assert.equal(memory(storage).open, null);
  for (const text of ['{broken', 'null', '{"version":2,"open":"first"}', '{"version":1,"open":"elsewhere"}']) {
    storage.setItem(JIGSAW_KEY, text);
    assert.equal(memory(storage).open, null, text);
  }
});

test('storage that fails partway is survived', () => {
  const storage = store(), set = storage.setItem;
  let calls = 0, sets = 0;
  const {getItem, removeItem} = storage;
  storage.getItem = key => { calls++; return getItem(key); };
  storage.removeItem = key => { calls++; return removeItem(key); };
  storage.setItem = (...args) => { calls++; if (++sets === 3) throw new Error('quota'); set(...args); };
  const m = memory(storage), last = {state: played(), view: null, done: null};
  assert.equal(m.save('first', {...fresh(), state: tipOut(1)}), 'saved');
  assert.equal(m.save('first', fresh()), 'saved');
  assert.equal(m.available, true);
  assert.equal(m.save('first', fresh()), 'unavailable');
  assert.equal(m.available, false);
  const after = calls;
  assert.equal(m.save('first', last), 'unavailable');
  m.open = 'first';
  assert.equal(calls, after, 'no further writing, nor reading in order to write');
  assert.equal(m.open, 'first');
  assert.deepEqual(required(m.load('first'), 'load result').state, last.state);
  assert.equal(required(memory(storage).load('first'), 'load result').rev, 2, 'what was saved is still there');
});

test('another saved box still loads after a write fails', () => {
  const storage = store(), seed = memory(storage), state = played();
  seed.save('second', {state, view: null, done: 500});
  seed.open = 'second';
  storage.setItem = () => { throw new Error('quota'); };
  const m = memory(storage);
  assert.equal(m.save('first', fresh()), 'unavailable');
  assert.equal(m.open, 'second');
  assert.deepEqual(m.load('second'), {state, rev: 1, view: null, done: 500});
  assert.deepEqual(m.finished(), ['second']);
});

test('a box put away comes back when nothing can be stored', () => {
  const full = store();
  full.setItem = () => { throw new Error('quota'); };
  for (const storage of [null, full]) {
    const m = memory(storage), state = played(), view = {x: 1, y: 2, scale: 3};
    m.open = 'first';
    assert.equal(m.save('first', {state, view, done: 700}), 'unavailable');
    const wanted = structuredClone({state, rev: 1, view, done: 700});
    state.order.reverse(); state.pieces[0].x = 0; view.x = 9;
    m.open = 'second';
    assert.equal(m.save('second', fresh()), 'unavailable');
    assert.equal(m.open, 'second');
    const back = m.load('first');
    assert.deepEqual(back, wanted);
    back.state.order.reverse(); back.state.pieces[0].x = 0; back.view.x = 9;
    assert.deepEqual(m.load('first'), wanted);
    assert.deepEqual(required(m.load('second'), 'load result').state, tipOut(7));
    assert.equal(m.load('third'), null);
    assert.deepEqual(m.finished(), ['first']);
    m.open = null;
    assert.equal(m.open, null);
  }
});

test('finished() keeps a picture finished after storage failed', () => {
  const storage = store(), m = memory(storage);
  m.save('first', {...fresh(), done: 1000});
  storage.setItem = () => { throw new Error('quota'); };
  assert.equal(m.save('second', {...fresh(), done: 2000}), 'unavailable');
  assert.deepEqual(m.finished(), ['first', 'second']);
});

// ——— From a later version than this ———

// What this code may meet after a later release, in an old tab or once the site has been put back.
const later = () => { const now = pack('first', played(), {rev: 40, view: null, done: 9}); return {
  'a later version': {...now, version: 2}, 'another cut': {...now, cut: CUT + 1}, 'both': {...now, version: 3, cut: CUT + 4},
  'a shape of its own': {version: 2, puzzle: 'first', pieces: 'elsewhere'}, 'a cut to come and nothing else known': {version: 1, cut: CUT + 1}}; };
const guarded = (initial: Record<string,string>) => {
  const storage = store(initial), touched: string[] = [], {setItem, removeItem} = storage;
  storage.setItem = (k, v) => { touched.push(k); setItem(k, v); };
  storage.removeItem = k => { touched.push(k); return removeItem(k); };
  return Object.assign(storage, {touched});
};

test('ahead is a greater number, and nothing else is', () => {
  for (const [name, value] of Object.entries(later())) assert.equal(isAhead(value), true, name);
  const now = pack('first', played(), {rev: 1, view: null, done: null});
  assert.equal(isAhead(now), false);
  for (const wrong of ['2', 'later', NaN, null, undefined, -1, 0, true, [2], {}]) for (const field of ['version', 'cut']) assert.equal(isAhead({...now, [field]: wrong}), false, `${field} ${String(wrong)}`);
  for (const value of [null, undefined, 7, 'text', [], {}]) assert.equal(isAhead(value), false);
});

test('a puzzle from a later version is never moved, removed or written over', () => {
  for (const [name, value] of Object.entries(later())) {
    const text = JSON.stringify(value), storage = guarded({[key('first')]: text}), m = memory(storage), state = played();
    const same = (what: string) => { assert.equal(storage.getItem(key('first')), text, `${name}: ${what}`); assert.ok(!storage.touched.some(k => k.startsWith(key('first'))), `${name}: ${what} touched it`); };
    assert.equal(m.load('first'), null, name); assert.equal(m.ahead('first'), true); assert.deepEqual(m.finished(), []); same('looking');
    assert.equal(m.save('first', {state, view: null, done: null}), 'unavailable', name); same('saving');
    assert.equal(m.ahead('first'), false, 'there is something to go on with'); assert.deepEqual(required(m.load('first'), 'load result').state, state, 'and it lasts for the visit');
    assert.equal(m.save('first', {state: tipOut(5), view: null, done: null}), 'unavailable'); same('starting again');
    assert.equal(m.save('first', {state: tipOut(6), view: null, done: 700}), 'unavailable'); same('finishing');
    assert.deepEqual(m.finished(), ['first']); assert.deepEqual(required(m.load('first'), 'load result').state, tipOut(6)); same('hanging');
    // Nothing else suffers for it.
    assert.equal(m.available, true); assert.equal(m.ahead('second'), false);
    assert.equal(m.save('second', fresh()), 'saved'); m.open = 'second'; assert.equal(memory(storage).open, 'second'); assert.deepEqual(required(memory(storage).load('second'), 'load result').state, tipOut(7));
    assert.equal(memory(storage).load('first'), null, 'and the next visit finds it as this one did'); same('all of it');
  }
});

test('a puzzle that another tab takes to a later version meanwhile is left alone too', () => {
  const storage = guarded({}), m = memory(storage), state = played();
  assert.equal(m.save('first', fresh()), 'saved');
  const text = JSON.stringify({...pack('first', tipOut(1), {rev: 2, view: null, done: null}), version: 2}); storage.setItem(key('first'), text); storage.touched.length = 0;
  assert.equal(m.save('first', {state, view: null, done: null}), 'unavailable'); assert.equal(storage.getItem(key('first')), text); assert.deepEqual(storage.touched, []);
  assert.deepEqual(required(m.load('first'), 'load result').state, state);
});

test('a version or a cut that makes no sense is damage, as ever', () => {
  const good = pack('first', played(), {rev: 3, view: null, done: null});
  for (const field of ['version', 'cut']) for (const wrong of ['"2"', '"later"', 'NaN', 'null', '-1', '0', 'true', '[2]']) {
    const text = JSON.stringify({...good, [field]: '?'}).replace('"?"', wrong), storage = store({[key('first')]: text}), m = memory(storage);
    assert.equal(m.load('first'), null); assert.equal(m.ahead('first'), false, `${field} ${wrong}`);
    assert.equal(storage.getItem(`${key('first')}:unreadable`), text, `${field} ${wrong}`); assert.equal(storage.getItem(key('first')), null);
    assert.equal(m.save('first', fresh()), 'saved');
  }
});

test('which box is open is kept for the visit where a later version has written it', () => {
  for (const text of ['{"version":2,"open":"first"}', '{"version":2,"tables":[{"open":"first"}]}', '{"version":1,"cut":9,"open":"first"}']) {
    const storage = store({[JIGSAW_KEY]: text}), m = memory(storage);
    assert.equal(m.open, null, text);
    for (const id of ['second', null, 'first']) { m.open = id; assert.equal(m.open, id); assert.equal(storage.getItem(JIGSAW_KEY), text); }
    assert.equal(m.available, true); assert.equal(m.save('second', fresh()), 'saved'); assert.equal(memory(storage).open, null);
  }
  for (const text of ['{"version":"2","open":"first"}', '{"version":-1}', '{"version":null}', '{broken']) {
    const storage = store({[JIGSAW_KEY]: text}), m = memory(storage); assert.equal(m.open, null); m.open = 'second'; assert.equal(memory(storage).open, 'second', text);
  }
});

test('which box is open is not written where it cannot first be read', () => {
  const text = '{"version":2,"open":"first"}', storage = store({[JIGSAW_KEY]: text}), get = storage.getItem, m = memory(storage);
  storage.getItem = () => { throw new Error('denied'); }; m.open = 'second'; storage.getItem = get;
  assert.equal(storage.getItem(JIGSAW_KEY), text); assert.equal(m.open, 'second');
});

test('a read that throws affects only that read', () => {
  const storage = store(), seed = memory(storage), state = played();
  for (const id of ids) seed.save(id, {state, view: null, done: 100});
  const get = storage.getItem, text = get(key('first'));
  let broken = true;
  storage.getItem = k => { if (broken && k === key('first')) throw new Error('denied'); return get(k); };
  const m = memory(storage), writes = storage.writes;
  assert.equal(m.load('first'), null);
  assert.deepEqual(required(m.load('second'), 'load result').state, state);
  assert.deepEqual(m.finished(), ['second', 'third']);
  assert.equal(m.save('first', fresh()), 'unavailable', 'an unseen record is not written over');
  assert.equal(storage.writes, writes);
  assert.equal(m.available, true);
  assert.equal(m.save('second', required(m.load('second'), 'load result')), 'saved');
  broken = false;
  assert.equal(get(key('first')), text);
  assert.equal(m.save('first', fresh()), 'newer');
  assert.deepEqual(required(m.load('first'), 'load result').state, state, 'the stored one replaces the copy that could not be stored');
});

test('a box that failed to load is not written over', () => {
  const storage = store(), m = memory(storage), state = played();
  assert.equal(m.save('first', {state, view: null, done: 500}), 'saved');
  const get = storage.getItem;
  storage.getItem = () => { throw new Error('denied'); };
  assert.equal(m.load('first'), null);
  storage.getItem = get;
  assert.equal(m.save('first', fresh()), 'newer');
  assert.deepEqual(m.load('first'), {state, rev: 1, view: null, done: 500});
  assert.deepEqual(m.finished(), ['first']);
});

test('a held copy that cannot be read back does not open the way to writing over the record', () => {
  const storage = store(), m = memory(storage), state = played();
  m.save('first', {state, view: null, done: 500});
  const get = storage.getItem;
  storage.getItem = () => { throw new Error('denied'); };
  assert.equal(m.save('first', {state, view: null, done: -1}), 'unavailable');
  storage.getItem = get;
  assert.equal(m.load('first'), null);
  assert.equal(m.save('first', fresh()), 'newer');
  assert.deepEqual(required(m.load('first'), 'load result').state, state);
});

test('missing or refusing storage never throws', () => {
  const deny = () => { throw new Error('denied'); };
  for (const storage of [undefined, {getItem: deny, setItem: deny, removeItem: deny}]) {
    const m = memory(storage);
    assert.equal(m.open, null);
    assert.equal(m.load('first'), null);
    assert.deepEqual(m.finished(), []);
    assert.doesNotThrow(() => { m.open = 'first'; });
    assert.equal(m.available, false);
    assert.equal(m.open, 'first');
    assert.equal(m.save('first', fresh()), 'unavailable');
    assert.deepEqual(required(m.load('first'), 'load result').state, tipOut(7));
  }
});
