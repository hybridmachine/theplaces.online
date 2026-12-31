import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LIGHT, DARK, moveText, parseMove} from '../shared/chess/board.ts';
import {newGame, play, resign, runOut, boardOf, taken} from '../shared/chess/game.ts';
import type {Game} from '../shared/chess/game.ts';
import {VERSION, isAhead, pack, unpack} from '../shared/chess/record.ts';
import type {Kept} from '../shared/chess/record.ts';
import {isRecord, required} from '../shared/guards.ts';

const played = (moves: string) => moves.split(' ').filter(Boolean).reduce((game, move) => play(game, parseMove(move)), newGame());
const kept = (game: Game, over: Partial<Kept> = {}): Kept =>
  ({opponent: 'cook', minutes: 0, warnings: true, game, left: null, seed: 1234, intro: false, ...over});
const timed = (game: Game, left: [number, number]) => kept(game, {minutes: 10, left});
const stored = (value: unknown): unknown => JSON.parse(JSON.stringify(value));
// Light takes everything but the king.
const BARED = 'e2e4 b7b5 f1b5 h7h5 b5d7 e8d7 d1h5 c8b7 h5h8 d7e8 h8g8 d8d4 g8g7 e8d8 g7f7 e7e6 f7e6 d4e4 e6e4 b7a6 e4a8 a6c4 a8b8 d8e7 b8a7 c4d3 a7c7 e7f6 c2d3 f8e7 c7e7';

test('a game comes back exactly', () => {
  const some = played('e2e4 e7e5 g1f3');
  const mate = played('f2f3 e7e5 g2g4 d8h4');
  const games: Record<string, Kept> = {
    untimed: kept(some, {opponent: 'captain', warnings: false, seed: -7, intro: true}),
    timed: timed(some, [542300, 561000.5]),
    resigned: kept(resign(some, LIGHT)),
    'resigned by dark': kept(resign(some, DARK)),
    'timed out': timed(runOut(some, DARK), [1200, 0]),
    'timed out against a lone king': timed(runOut(played(BARED), LIGHT), [0, 30000]),
    'a lone king timed out': timed(runOut(played(BARED), DARK), [30000, 0]),
    checkmated: kept(mate),
    'not yet begun': timed(newGame(), [600000, 600000]),
  };
  assert.equal(required(games['timed out against a lone king'].game.ending, 'ending').kind, 'time-draw');
  assert.equal(required(games['a lone king timed out'].game.ending, 'ending').kind, 'time');
  for (const [name, game] of Object.entries(games)) {
    assert.deepEqual(unpack(stored(pack(game, 5))), {kept: game, rev: 5}, name);
  }
});

test('the record holds what it says it does', () => {
  assert.deepEqual(pack(timed(resign(played('e2e4 e7e5'), DARK), [1, 2]), 3), {
    version: 1, rev: 3, opponent: 'cook', minutes: 10, warnings: true, moves: 'e2e4 e7e5', left: [1, 2], seed: 1234, intro: false,
    over: 'resigned', by: 1, waiting: false,
  });
  const picked = (game: Game, left: [number, number] | null = null) => {
    const record = pack(left ? timed(game, left) : kept(game), 1);
    assert.ok(isRecord(record));
    return [record.over, record.by, record.waiting];
  };
  assert.deepEqual(picked(newGame()), [null, null, false]);
  assert.deepEqual(picked(played('e2e4')), [null, null, true]);
  assert.deepEqual(picked(played('f2f3 e7e5 g2g4 d8h4')), [null, null, false]);
  assert.deepEqual(picked(runOut(played('e2e4'), LIGHT), [0, 1000]), ['time', 0, false]);
});

test('a game that could not be read back is not packed', () => {
  const game = played('e2e4');
  const wrong: Record<string, Kept> = {
    'no clocks in a timed game': kept(game, {minutes: 10}),
    'endless time': timed(game, [Infinity, 1]),
    'negative time': timed(game, [1, -1]),
    'no number': timed(game, [NaN, 1]),
    'a fractional seed': kept(game, {seed: 1.5}),
    'a clock that ran out in a game that goes on': timed(game, [0, 1]),
    'time left to the side that ran out': timed(runOut(game, DARK), [1, 1]),
    'more time than there was': timed(game, [600001, 1]),
    'time run out with no clock': kept(runOut(game, LIGHT)),
  };
  for (const [name, value] of Object.entries(wrong)) assert.throws(() => pack(value, 1), RangeError, name);
  for (const rev of [0, -1, 1.5, NaN]) assert.throws(() => pack(kept(game), rev), RangeError, `revision ${rev}`);
});

test('an untimed game is packed whatever clock it is handed', () => {
  for (const left of [null, [Infinity, Infinity], [-1, NaN]] as const) {
    const record = pack(kept(played('e2e4'), {left: left && [left[0], left[1]]}), 1);
    assert.ok(isRecord(record));
    assert.equal(record.left, null);
  }
});

test('waiting is not read', () => {
  const record = Object.assign({}, pack(kept(played('e2e4')), 2), {waiting: 'no'});
  assert.equal(required(unpack(record), 'record').kept.game.moves.length, 1);
});

test('a 200-move game is under 4 KB', () => {
  // Quiet moves where there are any, and a pawn move before the fifty-move rule can end it.
  const long = (seed: number) => {
    let game = newGame();
    while (!game.ending && game.moves.length < 400) {
      const board = boardOf(game), legal = board.moves(), quiet = legal.filter(move => !taken(board, move));
      const pawns = quiet.filter(move => board.at(move.from)?.kind === 1);
      const from = board.halfmoves >= 80 && pawns.length ? pawns : quiet.length ? quiet : legal;
      seed = seed * 48271 % 2147483647;
      game = play(game, from[seed % from.length]);
    }
    return game;
  };
  let game = long(1);
  for (let seed = 2; game.moves.length < 400 && seed < 60; seed++) game = long(seed);
  assert.equal(game.moves.length, 400);
  const record = pack(timed(game, [599999.999999, 599999.999999]), 9999);
  assert.ok(JSON.stringify(record).length < 4096, `${JSON.stringify(record).length}`);
  assert.equal(required(unpack(stored(record)), 'record').kept.game.moves.map(moveText).join(' '), game.moves.map(moveText).join(' '));
});

test('a damaged record is refused', () => {
  const good = Object.assign({}, pack(kept(played('e2e4 e7e5')), 2));
  const clocked = Object.assign({}, pack(timed(played('e2e4 e7e5'), [1000, 2000]), 2));
  assert.ok(unpack(good)); assert.ok(unpack(clocked));
  const bad: Record<string, unknown> = {
    'an illegal move': {...good, moves: 'e2e5'},
    'a move after mate': {...good, moves: 'f2f3 e7e5 g2g4 d8h4 a2a3'},
    'not a move': {...good, moves: 'e2e4 castle'},
    'a spare space': {...good, moves: 'e2e4  e7e5'},
    'moves in a list': {...good, moves: ['e2e4']},
    'an unknown opponent': {...good, opponent: 'parrot'},
    '12 minutes': {...clocked, minutes: 12},
    'negative time': {...clocked, left: [-1, 2000]},
    'endless time': {...clocked, left: [Infinity, 2000]},
    'one clock': {...clocked, left: [1000]},
    'no clocks in a timed game': {...clocked, left: null},
    'clocks in an untimed game': {...good, left: [1000, 2000]},
    'a fractional seed': {...good, seed: 1.5},
    'no seed': {...good, seed: undefined},
    'warnings as text': {...good, warnings: 'yes'},
    'no intro': {...good, intro: undefined},
    'revision zero': {...good, rev: 0},
    'a fractional revision': {...good, rev: 1.5},
    'another version': {...good, version: 0},
    'an unknown ending': {...good, over: 'checkmate', by: 0},
    'an ending by nobody': {...good, over: 'resigned', by: null},
    'an ending by a third side': {...good, over: 'resigned', by: 2},
    'a side with no ending': {...good, by: 0},
    'resigned after mate': {...good, moves: 'f2f3 e7e5 g2g4 d8h4', over: 'resigned', by: 0},
    'timed out with no clock': {...good, over: 'time', by: 0},
    'timed out with time left': {...clocked, over: 'time', by: 0},
    'timed out by the other clock': {...clocked, over: 'time', by: 0, left: [1000, 0]},
    'both clocks run out': {...clocked, over: 'time', by: 0, left: [0, 0]},
    'no time left in a game that goes on': {...clocked, left: [1000, 0]},
    'more time than there was': {...clocked, left: [1000, 600000.5]},
    'a list': [good], 'nothing': null, 'text': 'e2e4',
  };
  for (const [name, value] of Object.entries(bad)) assert.equal(unpack(value), null, name);
});

test('only a greater version is from a later one', () => {
  assert.equal(VERSION, 1);
  assert.equal(isAhead({version: 2}), true);
  for (const value of [{version: 1}, {version: 1.5}, {version: 2.5}, {version: Infinity}, {version: '2'}, {}, null, 'text']) assert.equal(isAhead(value), false);
});
