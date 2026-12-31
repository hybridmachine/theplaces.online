import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseMove} from '../shared/chess/board.ts';
import {newGame, play, takeBack} from '../shared/chess/game.ts';
import {pack, unpack} from '../shared/chess/record.ts';
import type {Kept} from '../shared/chess/record.ts';
import {CHESS_KEY, ChessMemory} from '../public/space/chess/memory.ts';
import {required} from '../shared/guards.ts';

const played = (moves: string) => moves.split(' ').filter(Boolean).reduce((game, move) => play(game, parseMove(move)), newGame());
const kept = (moves: string, over: Partial<Kept> = {}): Kept =>
  ({opponent: 'cook', minutes: 0, warnings: true, game: played(moves), left: null, seed: 1234, intro: false, ...over});
const browser = (entries: Record<string, string> = {}) => {
  const texts = new Map(Object.entries(entries));
  return {texts, getItem: (key: string) => texts.get(key) ?? null, setItem: (key: string, text: string) => { texts.set(key, text); }, removeItem: (key: string) => { texts.delete(key); }};
};
const revOf = (storage: ReturnType<typeof browser>) => required(unpack(JSON.parse(required(storage.getItem(CHESS_KEY), 'record'))), 'saved game').rev;
const text = (game: Kept, rev: number) => JSON.stringify(pack(game, rev));

test('a game saved is there on the next visit', () => {
  assert.equal(CHESS_KEY, 'a-view:chess:celestial');
  const storage = browser(), memory = new ChessMemory({storage});
  assert.equal(memory.load(), null);
  assert.equal(memory.save(kept('e2e4 e7e5')), 'saved');
  assert.equal(memory.save(kept('e2e4 e7e5 g1f3')), 'saved');
  assert.equal(revOf(storage), 2);
  assert.equal(memory.available, true); assert.equal(memory.locked, false);
  assert.deepEqual(new ChessMemory({storage}).load(), kept('e2e4 e7e5 g1f3'));
});

test('a take-back is an ordinary save', () => {
  const storage = browser(), memory = new ChessMemory({storage}), game = kept('e2e4 e7e5 g1f3 b8c6');
  memory.save(game);
  assert.equal(memory.save({...game, game: takeBack(game.game)}), 'saved');
  assert.equal(revOf(storage), 2);
  assert.equal(required(new ChessMemory({storage}).load(), 'game').game.moves.length, 2);
});

test('the same game seen another way is no new revision', () => {
  const storage = browser(), one = new ChessMemory({storage}), two = new ChessMemory({storage});
  const game = kept('e2e4', {minutes: 10, left: [5000, 6000]});
  one.save(game); two.load();
  assert.equal(two.save({...game, left: [4000, 6000], warnings: false}), 'saved');
  assert.equal(revOf(storage), 1);
  assert.equal(one.save(kept('e2e4 e7e5', {minutes: 10, left: [4000, 6000]})), 'saved');
});

test('a damaged record is set aside under a second key, and never over an earlier one', () => {
  const illegal = text(kept('e2e4'), 1).replace('e2e4', 'e2e5');
  for (const spoilt of [illegal, text(kept('e2e4'), 1).replace('"version":1', '"version":1.5'), '{"version":1,', 'null', '']) {
    const storage = browser({[CHESS_KEY]: spoilt}), memory = new ChessMemory({storage});
    assert.equal(memory.load(), null);
    assert.deepEqual(Object.fromEntries(storage.texts), {[`${CHESS_KEY}:unreadable`]: spoilt});
    assert.equal(memory.locked, false);
  }
  const storage = browser({[CHESS_KEY]: 'third', [`${CHESS_KEY}:unreadable`]: 'first', [`${CHESS_KEY}:unreadable-2`]: 'second'});
  assert.equal(new ChessMemory({storage}).save(kept('')), 'saved');
  assert.equal(storage.getItem(`${CHESS_KEY}:unreadable`), 'first');
  assert.equal(storage.getItem(`${CHESS_KEY}:unreadable-2`), 'second');
  assert.equal(storage.getItem(`${CHESS_KEY}:unreadable-3`), 'third');
});

test('a later version is left alone', () => {
  const later = '{"version":2,"rev":1,"moves":"e2e4","something":"new"}';
  const storage = browser({[CHESS_KEY]: later}), memory = new ChessMemory({storage});
  assert.equal(memory.locked, true);
  assert.equal(memory.load(), null);
  assert.equal(memory.save(kept('d2d4')), 'unavailable');
  assert.equal(memory.load(), null);
  assert.deepEqual(Object.fromEntries(storage.texts), {[CHESS_KEY]: later});
});

test('a later version that appears during a visit shuts the game', () => {
  const storage = browser(), memory = new ChessMemory({storage});
  memory.save(kept('e2e4'));
  storage.setItem(CHESS_KEY, '{"version":2}');
  assert.equal(memory.locked, true); assert.equal(memory.load(), null);
  assert.equal(memory.save(kept('e2e4 e7e5')), 'unavailable');
  assert.equal(storage.getItem(CHESS_KEY), '{"version":2}');
});

test('a newer tab wins', () => {
  const storage = browser(), one = new ChessMemory({storage}), two = new ChessMemory({storage});
  one.save(kept('e2e4')); two.load();
  two.save(kept('e2e4 e7e5')); two.save(kept('e2e4 e7e5 g1f3'));
  const theirs = storage.getItem(CHESS_KEY);
  assert.equal(one.save(kept('e2e4 c7c5')), 'newer');
  assert.equal(storage.getItem(CHESS_KEY), theirs);
  assert.deepEqual(one.load(), kept('e2e4 e7e5 g1f3'));
  assert.equal(one.save(kept('e2e4 e7e5 g1f3 b8c6')), 'saved');
});

test('a tab that has not read the game does not write over it', () => {
  const theirs = text(kept('e2e4'), 1), storage = browser({[CHESS_KEY]: theirs});
  assert.equal(new ChessMemory({storage}).save(kept('')), 'newer');
  assert.equal(storage.getItem(CHESS_KEY), theirs);
});

test('a different game at the same revision wins too', () => {
  // Each difference alone: the moves, the seed and the opponent.
  const first = kept(''), others = [kept('d2d4'), kept('', {seed: 9}), kept('', {opponent: 'boy'})];
  for (const other of others) {
    const storage = browser(), memory = new ChessMemory({storage});
    memory.save(first);
    storage.setItem(CHESS_KEY, text(other, 1));
    assert.equal(memory.save(kept('e2e4')), 'newer');
    assert.equal(storage.getItem(CHESS_KEY), text(other, 1));
    assert.deepEqual(memory.load(), other);
  }
});

test('failing storage is survived', () => {
  const full = {...browser(), setItem: () => { throw new Error('full'); }};
  const memory = new ChessMemory({storage: full});
  assert.equal(memory.load(), null);
  assert.equal(memory.save(kept('e2e4')), 'unavailable');
  assert.equal(memory.available, false);
  assert.deepEqual(memory.load(), kept('e2e4'));
  assert.equal(memory.save(kept('e2e4 e7e5')), 'unavailable');
  assert.deepEqual(memory.load(), kept('e2e4 e7e5'));
});

test('after a write fails a newer stored game still wins', () => {
  const storage = browser(), write = storage.setItem;
  const memory = new ChessMemory({storage});
  memory.save(kept('e2e4'));
  storage.setItem = () => { throw new Error('full'); };
  assert.equal(memory.save(kept('e2e4 e7e5')), 'unavailable');
  assert.deepEqual(memory.load(), kept('e2e4 e7e5'));
  write(CHESS_KEY, text(kept('e2e4 c7c5'), 2));
  assert.deepEqual(memory.load(), kept('e2e4 c7c5'));
  assert.equal(memory.save(kept('e2e4 c7c5 g1f3')), 'unavailable');
  write(CHESS_KEY, text(kept('e2e4 c7c5 b1c3'), 3));
  assert.equal(memory.save(kept('e2e4 c7c5 g1f3')), 'newer');
  assert.deepEqual(memory.load(), kept('e2e4 c7c5 b1c3'));
});

test('a game hidden by a failed read is not written over', () => {
  const storage = browser(), memory = new ChessMemory({storage}), read = storage.getItem;
  memory.save(kept('e2e4'));
  const theirs = read(CHESS_KEY);
  storage.getItem = () => { throw new Error('busy'); };
  assert.equal(memory.load(), null);
  storage.getItem = read;
  assert.equal(memory.save(kept('')), 'newer');
  assert.equal(storage.getItem(CHESS_KEY), theirs);
});

test('a held game outlasts a failed read, whether it is loaded or saved again', () => {
  for (const then of ['load', 'save'] as const) {
    const storage = browser(), memory = new ChessMemory({storage}), read = storage.getItem, longer = kept('e2e4 e7e5 g1f3');
    memory.save(kept('e2e4'));
    storage.getItem = () => { throw new Error('busy'); };
    assert.equal(memory.save(longer), 'unavailable');
    assert.deepEqual(memory.load(), longer);
    storage.getItem = read;
    if (then === 'save') assert.equal(memory.save(longer), 'saved');
    assert.deepEqual(memory.load(), longer, then);
  }
});

test('a game another tab took further while reads failed still wins over the held one', () => {
  const storage = browser(), memory = new ChessMemory({storage}), read = storage.getItem, theirs = kept('e2e4 c7c5');
  memory.save(kept('e2e4'));
  storage.getItem = () => { throw new Error('busy'); };
  memory.save(kept('e2e4 e7e5 g1f3')); memory.load();
  storage.setItem(CHESS_KEY, text(theirs, 2));
  storage.getItem = read;
  assert.equal(memory.save(kept('e2e4 e7e5 g1f3')), 'newer');
  assert.deepEqual(memory.load(), theirs);
});

const clocked = (left: [number, number], over: Partial<Kept> = {}) => kept('e2e4', {minutes: 10, left, ...over});
const inStorage = (storage: ReturnType<typeof browser>) => required(unpack(JSON.parse(required(storage.getItem(CHESS_KEY), 'record'))), 'saved game');

test('the same game saved again never gains time', () => {
  for (const [first, second] of [[[60000, 500000], [600000, 400000]], [[600000, 400000], [60000, 500000]]] as [number, number][][]) {
    const storage = browser(), one = new ChessMemory({storage}), two = new ChessMemory({storage});
    one.save(clocked([600000, 600000])); two.load();
    assert.equal(one.save(clocked(first)), 'saved');
    assert.equal(two.save(clocked(second)), 'saved');
    assert.deepEqual(inStorage(storage), {kept: clocked([60000, 400000]), rev: 1});
    assert.equal(one.save(clocked(first)), 'saved');
    assert.deepEqual(inStorage(storage).kept.left, [60000, 400000]);
  }
});

test('a setting this tab never changed is left as stored, and one it changed is written', () => {
  for (const name of ['warnings', 'intro'] as const) {
    const storage = browser(), one = new ChessMemory({storage}), two = new ChessMemory({storage}), start = clocked([600000, 600000]);
    const flipped = {...start, [name]: !start[name]};
    one.save(start); two.load();
    one.save(flipped);
    // The other tab only looked, however often it saves.
    two.save(start); two.save(start);
    assert.equal(inStorage(storage).kept[name], flipped[name], name);
    // The one that made the change goes on passing it in, then changes it back.
    one.save(flipped);
    assert.equal(inStorage(storage).kept[name], flipped[name], name);
    one.save(start);
    assert.equal(inStorage(storage).kept[name], start[name], name);
    two.save(flipped);
    assert.equal(inStorage(storage).kept[name], flipped[name], name);
    assert.equal(inStorage(storage).rev, 1);
  }
});

test('a setting changed while the game could not be read is written when it can be', () => {
  const storage = browser(), memory = new ChessMemory({storage}), read = storage.getItem;
  memory.save(kept('e2e4'));
  storage.getItem = () => { throw new Error('busy'); };
  assert.equal(memory.save(kept('e2e4', {warnings: false})), 'unavailable');
  storage.getItem = read;
  assert.equal(memory.save(kept('e2e4', {warnings: false})), 'saved');
  assert.equal(inStorage(storage).kept.warnings, false);
});

test('a game that could not be read back is refused, and nothing is written', () => {
  const storage = browser(), memory = new ChessMemory({storage});
  memory.save(clocked([1000, 2000]));
  const before = [...storage.texts];
  for (const wrong of [clocked([Infinity, 2000]), clocked([1000, -1]), kept('e2e4', {minutes: 10}), kept('e2e4', {seed: 0.5})]) {
    assert.throws(() => memory.save(wrong), RangeError);
  }
  assert.deepEqual([...storage.texts], before);
});

test('a record that could not be moved aside is not written over', () => {
  const storage = {...browser({[CHESS_KEY]: 'spoilt'}), setItem: () => { throw new Error('full'); }};
  const memory = new ChessMemory({storage});
  assert.equal(memory.load(), null);
  assert.equal(memory.save(kept('e2e4')), 'unavailable');
  assert.equal(storage.getItem(CHESS_KEY), 'spoilt');
});

test('storage that cannot be read, or is not there, keeps the game for the visit', () => {
  const shut = {getItem: () => { throw new Error('denied'); }, setItem: () => { assert.fail('wrote unread'); }, removeItem: () => { assert.fail('removed unread'); }};
  for (const storage of [shut, null, undefined]) {
    const memory = new ChessMemory({storage});
    assert.equal(memory.locked, false); assert.equal(memory.load(), null);
    assert.equal(memory.save(kept('e2e4')), 'unavailable');
    assert.equal(memory.available, false);
    assert.deepEqual(memory.load(), kept('e2e4'));
  }
});
