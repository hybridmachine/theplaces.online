import {test} from 'node:test';
import assert from 'node:assert/strict';
import {moveText} from '../shared/chess/board.ts';
import {boardOf} from '../shared/chess/game.ts';
import {pack, unpack} from '../shared/chess/record.ts';
import {CHESS_KEY, ChessMemory} from '../public/space/chess/memory.ts';
import {required} from '../shared/guards.ts';

// VISITORS HAVE RECORDS LIKE THESE IN THEIR BROWSERS. Never change a key, a record or anything expected of them to suit new code.
// If one of these tests fails, the code is wrong: it would lose someone's game. A later format is read as well as this one, not
// in its place.
const UNTIMED = '{"version":1,"rev":7,"opponent":"boy","minutes":0,"warnings":true,"moves":"e2e4 e7e5 g1f3 b8c6 f1b5 a7a6","left":null,"seed":2718281828,"intro":true,"over":null,"by":null,"waiting":true}';
const TIMED = '{"version":1,"rev":12,"opponent":"cook","minutes":10,"warnings":false,"moves":"d2d4 d7d5 c2c4 e7e6 b1c3 g8f6","left":[542300,561000.5],"seed":31415,"intro":false,"over":null,"by":null,"waiting":true}';
const RESIGNED = '{"version":1,"rev":4,"opponent":"carpenter","minutes":30,"warnings":true,"moves":"e2e4 c7c5 g1f3","left":[1795000,1788250],"seed":1,"intro":false,"over":"resigned","by":0,"waiting":false}';
const TIMED_OUT = '{"version":1,"rev":90,"opponent":"naturalist","minutes":15,"warnings":false,"moves":"e2e4 e7e5","left":[0,880000],"seed":4294967295,"intro":false,"over":"time","by":0,"waiting":false}';
const MATE = '{"version":1,"rev":5,"opponent":"captain","minutes":0,"warnings":true,"moves":"f2f3 e7e5 g2g4 d8h4","left":null,"seed":99,"intro":false,"over":null,"by":null,"waiting":false}';
const PROMOTION = '{"version":1,"rev":15,"opponent":"captain","minutes":0,"warnings":false,"moves":"h2h4 g7g5 h4g5 g8f6 g5g6 a7a6 g6h7 f6g8 h7g8q","left":null,"seed":0,"intro":false,"over":null,"by":null,"waiting":true}';
const TIME_DRAWN = '{"version":1,"rev":63,"opponent":"boy","minutes":10,"warnings":true,"moves":"e2e4 b7b5 f1b5 h7h5 b5d7 e8d7 d1h5 c8b7 h5h8 d7e8 h8g8 d8d4 g8g7 e8d8 g7f7 e7e6 f7e6 d4e4 e6e4 b7a6 e4a8 a6c4 a8b8 d8e7 b8a7 c4d3 a7c7 e7f6 c2d3 f8e7 c7e7","left":[0,30000],"seed":8,"intro":false,"over":"time","by":0,"waiting":false}';

const read = (text: string) => {
  const {kept: {game, ...rest}, rev} = required(unpack(JSON.parse(text)), 'saved game');
  return {rev, ...rest, moves: game.moves.map(moveText).join(' '), ending: game.ending};
};

test('games kept by version 1 come back as they were left', () => {
  assert.deepEqual(read(UNTIMED), {rev: 7, opponent: 'boy', minutes: 0, warnings: true, left: null, seed: 2718281828, intro: true, moves: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6', ending: null});
  assert.deepEqual(read(TIMED), {rev: 12, opponent: 'cook', minutes: 10, warnings: false, left: [542300, 561000.5], seed: 31415, intro: false, moves: 'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6', ending: null});
  assert.deepEqual(read(RESIGNED), {rev: 4, opponent: 'carpenter', minutes: 30, warnings: true, left: [1795000, 1788250], seed: 1, intro: false, moves: 'e2e4 c7c5 g1f3', ending: {kind: 'resigned', winner: 1}});
  assert.deepEqual(read(TIMED_OUT), {rev: 90, opponent: 'naturalist', minutes: 15, warnings: false, left: [0, 880000], seed: 4294967295, intro: false, moves: 'e2e4 e7e5', ending: {kind: 'time', winner: 1}});
  assert.deepEqual(read(MATE), {rev: 5, opponent: 'captain', minutes: 0, warnings: true, left: null, seed: 99, intro: false, moves: 'f2f3 e7e5 g2g4 d8h4', ending: {kind: 'checkmate', winner: 1}});
  assert.deepEqual(read(PROMOTION), {rev: 15, opponent: 'captain', minutes: 0, warnings: false, left: null, seed: 0, intro: false, moves: 'h2h4 g7g5 h4g5 g8f6 g5g6 a7a6 g6h7 f6g8 h7g8q', ending: null});
  // `by` is the side that ran out, here light, against a king that could never have mated it.
  assert.deepEqual(read(TIME_DRAWN), {rev: 63, opponent: 'boy', minutes: 10, warnings: true, left: [0, 30000], seed: 8, intro: false, moves: 'e2e4 b7b5 f1b5 h7h5 b5d7 e8d7 d1h5 c8b7 h5h8 d7e8 h8g8 d8d4 g8g7 e8d8 g7f7 e7e6 f7e6 d4e4 e6e4 b7a6 e4a8 a6c4 a8b8 d8e7 b8a7 c4d3 a7c7 e7f6 c2d3 f8e7 c7e7', ending: {kind: 'time-draw', winner: null}});
  const {kept} = required(unpack(JSON.parse(PROMOTION)), 'promotion');
  assert.deepEqual(boardOf(kept.game).at(62), {side: 0, kind: 5}, 'a queen on g8');
});

test('the game is kept under the key that visitors already have, and written as ever', () => {
  for (const text of [UNTIMED, TIMED, RESIGNED, TIMED_OUT, MATE, PROMOTION, TIME_DRAWN]) {
    const {kept, rev} = required(unpack(JSON.parse(text)), 'saved game');
    assert.equal(JSON.stringify(pack(kept, rev)), text);
    const texts = new Map([['a-view:chess:celestial', text]]);
    const storage = {getItem: (key: string) => texts.get(key) ?? null, setItem: (key: string, value: string) => { texts.set(key, value); }, removeItem: (key: string) => { texts.delete(key); }};
    const memory = new ChessMemory({storage});
    assert.deepEqual(memory.load(), kept);
    assert.equal(memory.save(kept), 'saved');
    assert.deepEqual([...texts], [[CHESS_KEY, text]]);
  }
});
