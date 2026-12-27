import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Board, START, moveText, parseMove} from '../shared/chess/board.ts';
import {OPPONENTS, chooseMove} from '../shared/chess/opponents.ts';
import type {Opponent, OpponentId} from '../shared/chess/opponents.ts';

const crew = (id: OpponentId): Opponent => {
  const found = OPPONENTS.find(opponent => opponent.id === id);
  assert.ok(found);
  return found;
};

// A game in which the opponent answers moves drawn by lot, as far as `plies`.
const playOut = (opponent: Opponent, seed: number, lots: number, plies = 60) => {
  const board = Board.fromFen(START), history: string[] = [], moves: string[] = [], dark = lots & 1;
  while (moves.length < plies) {
    const legal = board.moves();
    if (!legal.length) break;
    lots = lots * 48271 % 2147483647;
    const fen = board.fen(), move = board.turn === dark ? chooseMove(board, opponent, seed, history) : legal[lots % legal.length];
    assert.equal(board.fen(), fen);
    assert.ok(legal.includes(move), `${opponent.id}: ${fen} ${moveText(move)}`);
    history.push(board.placement());
    moves.push(moveText(move));
    board.make(move);
  }
  return moves.join(' ');
};

const choices = (fen: string, opponent: Opponent, seeds: number) => {
  const counts = new Map<string, number>();
  for (let seed = 0; seed < seeds; seed++) {
    const move = moveText(chooseMove(Board.fromFen(fen), opponent, seed, []));
    counts.set(move, (counts.get(move) ?? 0) + 1);
  }
  return counts;
};

const FREE_QUEEN = '4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1', MATE = '6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1';
// Taking the pawn loses the queen to the other pawn.
const GUARDED = '4k3/2p5/3p4/8/8/8/PPP5/3QK3 w - - 0 1';

test('five opponents, weakest first', () => {
  assert.deepEqual(OPPONENTS.map(({name, label}) => [name, label]), [['The ship\'s boy', 'New to chess'], ['The cook', 'Casual'],
    ['The carpenter', 'Improving'], ['The naturalist', 'Experienced'], ['The captain', 'Strongest']]);
});

for (const opponent of OPPONENTS) test(`${opponent.name} always has a legal move`, () => {
  for (let game = 1; game <= 50; game++) playOut(opponent, game, game * 7919);
});

test('a seed repeats its game, and another plays differently', () => {
  for (const opponent of OPPONENTS) {
    const games = [1, 2, 3, 4, 5].map(seed => playOut(opponent, seed, 12));
    assert.equal(playOut(opponent, 3, 12), games[2], opponent.id);
    assert.ok(new Set(games).size > 1, opponent.id);
  }
});

test('the captain takes what is offered', () => {
  const captain = crew('captain');
  for (const seed of [1, 2, 3]) {
    assert.equal(moveText(chooseMove(Board.fromFen(FREE_QUEEN), captain, seed, [])), 'c3d5');
    assert.equal(moveText(chooseMove(Board.fromFen(MATE), captain, seed, [])), 'a1a8');
  }
});

test('an opponent who looks gives mate at once when it can', () => {
  // Many slower mates are open too, and in the second one of them takes a pawn.
  for (const fen of ['7k/8/5K2/8/8/8/8/6Q1 w - - 0 1', '7k/p7/5K2/8/8/8/8/6Q1 w - - 0 1']) {
    for (const opponent of OPPONENTS) {
      const slower = [...choices(fen, {...opponent, miss: 0}, 50)].filter(([text]) => {
        const board = Board.fromFen(fen);
        board.make(parseMove(text));
        return !board.inCheck() || board.moves().length;
      });
      assert.deepEqual(slower, [], `${opponent.id}: ${fen}`);
    }
  }
});

test('the captain varies only his openings', () => {
  // Only the number of moves played matters here, not what the earlier positions were.
  const elsewhere = 'k7/8/8/8/8/8/8/K7 w - -', opened = (played: number) => new Set(Array.from({length: 20}, (_, seed) =>
    moveText(chooseMove(Board.fromFen(START), crew('captain'), seed, Array<string>(played).fill(elsewhere)))));
  assert.ok(opened(7).size > 1);
  assert.equal(opened(8).size, 1);
});

test('the ship\'s boy sometimes misses a free queen', () => {
  const took = choices(FREE_QUEEN, crew('boy'), 200).get('c3d5') ?? 0;
  assert.ok(took > 120 && took < 195, `took it ${took} times in 200`);
});

test('the weaker the opponent, the more often a guarded pawn tempts it', () => {
  const fallen = (['boy', 'cook', 'carpenter', 'captain'] as const)
    .map(id => choices(GUARDED, crew(id), 200).get('d1d6') ?? 0);
  assert.ok(fallen[0] > fallen[1] && fallen[1] > fallen[2] && fallen[2] >= fallen[3], fallen.join());
  assert.equal(fallen[3], 0);
});

test('nobody gives up a lost game', () => {
  for (const opponent of OPPONENTS) {
    // A queen behind, and with mate to come next move.
    for (const fen of ['7k/8/8/8/8/5q2/8/6K1 w - - 0 1', '7K/8/6k1/8/8/8/8/r7 w - - 0 1']) {
      const board = Board.fromFen(fen);
      assert.ok(board.moves().includes(chooseMove(board, opponent, 1, [])), fen);
    }
  }
});

test('a finished game has nothing to choose', () => {
  assert.throws(() => chooseMove(Board.fromFen('R5k1/5ppp/8/8/8/8/8/4K3 b - - 0 1'), OPPONENTS[0], 1, []), RangeError);
});
