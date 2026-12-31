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
// The four draws that the moves alone bring about: nobody can move, the same position for the third time, fifty moves each, too few pieces.
const STALEMATE = '{"version":1,"rev":21,"opponent":"cook","minutes":0,"warnings":false,"moves":"e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6 c8e6","left":null,"seed":1884,"intro":false,"over":null,"by":null,"waiting":false}';
const REPETITION = '{"version":1,"rev":17,"opponent":"naturalist","minutes":30,"warnings":true,"moves":"e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8 g1f3","left":[1712400,1690000.25],"seed":52,"intro":false,"over":null,"by":null,"waiting":false}';
const FIFTY = '{"version":1,"rev":130,"opponent":"captain","minutes":0,"warnings":false,"moves":"e2e4 e7e5 g1f3 g8f6 b1a3 f6g8 a3b1 b8c6 b1c3 g8h6 f3g1 h6f5 g1e2 c6b8 e2g3 b8a6 c3e2 f5e7 e2f4 e7f5 f4h3 f5e7 g3e2 e7c6 e2f4 c6b8 h3g1 a6c5 f4d3 b8c6 d3b4 c5e6 b4d5 e6f4 d5b6 f4h5 g1h3 h5f4 b6d5 c6b8 d5b4 f4g6 b4d5 g6h4 d5e7 h4f5 e7d5 b8c6 h3f4 c6e7 f4g6 f5d4 g6f4 e7c6 f4e6 d4b5 d5e7 b5a3 e7g6 c6e7 g6h4 e7g8 e6f4 g8h6 h4g6 a3c4 f4e6 c4a5 g6h4 h6g8 e6d4 a5b3 d4e6 g8f6 e6d4 f6h5 d4f3 b3c5 f3g1 c5e6 g1h3 e6g5 h3f4 g5h3 f4e6 h5f6 e6f4 f6g4 f4d5 h3g1 d5e7 g4e3 e7d5 g1e2 d5b4 e3f5 b4a6 e2c3 a6c5 f5d6 c5a4 d6c4","left":null,"seed":4000000000,"intro":false,"over":null,"by":null,"waiting":false}';
const TOO_FEW = '{"version":1,"rev":57,"opponent":"carpenter","minutes":15,"warnings":false,"moves":"e2e4 d7d5 e4d5 d8d5 d1h5 d5a2 h5h7 a2b2 a1a7 b2b1 h7g7 h8h2 a7a8 h2h1 a8b8 h1g1 b8b7 g1g2 g7g8 b1c2 b7c7 g2f2 g8f8 e8f8 c7e7 c2d2 c1d2 f2d2 e7f7 f8f7 f1h3 c8e6 h3e6 f7e6 e1d2","left":[301000,412750],"seed":77,"intro":false,"over":null,"by":null,"waiting":false}';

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
  assert.deepEqual(read(STALEMATE), {rev: 21, opponent: 'cook', minutes: 0, warnings: false, left: null, seed: 1884, intro: false, moves: 'e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6 c8e6', ending: {kind: 'stalemate', winner: null}});
  assert.deepEqual(read(REPETITION), {rev: 17, opponent: 'naturalist', minutes: 30, warnings: true, left: [1712400, 1690000.25], seed: 52, intro: false, moves: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8 g1f3', ending: {kind: 'repetition', winner: null}});
  assert.deepEqual(read(FIFTY), {rev: 130, opponent: 'captain', minutes: 0, warnings: false, left: null, seed: 4000000000, intro: false, moves: 'e2e4 e7e5 g1f3 g8f6 b1a3 f6g8 a3b1 b8c6 b1c3 g8h6 f3g1 h6f5 g1e2 c6b8 e2g3 b8a6 c3e2 f5e7 e2f4 e7f5 f4h3 f5e7 g3e2 e7c6 e2f4 c6b8 h3g1 a6c5 f4d3 b8c6 d3b4 c5e6 b4d5 e6f4 d5b6 f4h5 g1h3 h5f4 b6d5 c6b8 d5b4 f4g6 b4d5 g6h4 d5e7 h4f5 e7d5 b8c6 h3f4 c6e7 f4g6 f5d4 g6f4 e7c6 f4e6 d4b5 d5e7 b5a3 e7g6 c6e7 g6h4 e7g8 e6f4 g8h6 h4g6 a3c4 f4e6 c4a5 g6h4 h6g8 e6d4 a5b3 d4e6 g8f6 e6d4 f6h5 d4f3 b3c5 f3g1 c5e6 g1h3 e6g5 h3f4 g5h3 f4e6 h5f6 e6f4 f6g4 f4d5 h3g1 d5e7 g4e3 e7d5 g1e2 d5b4 e3f5 b4a6 e2c3 a6c5 f5d6 c5a4 d6c4', ending: {kind: 'fifty', winner: null}});
  assert.deepEqual(read(TOO_FEW), {rev: 57, opponent: 'carpenter', minutes: 15, warnings: false, left: [301000, 412750], seed: 77, intro: false, moves: 'e2e4 d7d5 e4d5 d8d5 d1h5 d5a2 h5h7 a2b2 a1a7 b2b1 h7g7 h8h2 a7a8 h2h1 a8b8 h1g1 b8b7 g1g2 g7g8 b1c2 b7c7 g2f2 g8f8 e8f8 c7e7 c2d2 c1d2 f2d2 e7f7 f8f7 f1h3 c8e6 h3e6 f7e6 e1d2', ending: {kind: 'material', winner: null}});
  const {kept} = required(unpack(JSON.parse(PROMOTION)), 'promotion');
  assert.deepEqual(boardOf(kept.game).at(62), {side: 0, kind: 5}, 'a queen on g8');
});

test('the game is kept under the key that visitors already have, and written as ever', () => {
  for (const text of [UNTIMED, TIMED, RESIGNED, TIMED_OUT, MATE, PROMOTION, TIME_DRAWN, STALEMATE, REPETITION, FIFTY, TOO_FEW]) {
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
