import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {Board, START, moveText, parseMove} from '../shared/chess/board.ts';
import {evaluate} from '../shared/chess/evaluate.ts';
import {search} from '../shared/chess/search.ts';
import type {Limits} from '../shared/chess/search.ts';

const NODES = 200_000;
const best = (fen: string, limits: Partial<Limits> = {}) => {
  const [line] = search(Board.fromFen(fen), {nodes: NODES, ...limits}).lines;
  return {move: moveText(line.moves[0]), score: line.score, mate: line.mate};
};

// Positions from seeded random games, so they hold every kind of trouble.
const wander = (count: number, seed: number) => {
  const pick = (length: number) => { seed = seed * 48271 % 2147483647; return seed % length; };
  return Array.from({length: count}, () => {
    let board = Board.fromFen(START);
    for (let plies = 4 + pick(100); plies > 0; plies--) {
      const moves = board.moves();
      if (!moves.length) board = Board.fromFen(START);
      else board.make(moves[pick(moves.length)]);
    }
    return board;
  });
};

const flipCase = (text: string) => text.replace(/[a-z]/gi, letter => letter === letter.toLowerCase() ? letter.toUpperCase() : letter.toLowerCase());
const mirror = (fen: string) => {
  const [placed, turn, castling, passed] = fen.split(' ');
  const rights = [...'KQkq'].filter(right => flipCase(castling).includes(right)).join('') || '-';
  return `${flipCase(placed.split('/').reverse().join('/'))} ${turn === 'w' ? 'b' : 'w'} ${rights} `
    + `${passed === '-' ? '-' : passed[0] + (9 - Number(passed[1]))} 0 1`;
};

test('it finds mates', () => {
  const {move, mate} = best('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1');
  assert.deepEqual([move, mate], ['a1a8', 1]);
  const second = best('kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1');
  assert.deepEqual([second.move, second.mate], ['a1a6', 2]);
});

test('it knows when it is being mated', () => {
  assert.deepEqual(best('7K/8/6k1/8/8/8/8/r7 w - - 0 1'), {move: 'h8g8', score: -29998, mate: -1});
  assert.equal(best('kbK5/pp6/RP6/8/8/8/8/8 b - - 0 1').mate, -1);
});

test('it takes a free queen', () => {
  assert.equal(best('4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1').move, 'c3d5');
});

const after = (fen: string, move: string) => {
  const board = Board.fromFen(fen), found = board.moves().find(legal => moveText(legal) === move);
  assert.ok(found);
  board.make(found);
  return board.placement();
};

test('it avoids a draw when winning and takes one when losing', () => {
  const winning = '7k/8/8/8/8/8/1R6/K7 w - - 10 40', first = best(winning), stood = after(winning, first.move);
  assert.ok(first.score > 300);
  const again = best(winning, {history: [stood, stood]});
  assert.notEqual(again.move, first.move);
  assert.ok(again.score > 300);
  const losing = '7k/8/8/8/8/8/1R6/K7 b - - 11 40', held = after(losing, 'h8g8');
  assert.ok(best(losing).score < -300);
  assert.deepEqual(best(losing, {history: [held, held]}), {move: 'h8g8', score: 0, mate: null});
  // Having stood once before, the position is not yet a draw.
  assert.ok(best(losing, {history: [held]}).score < -300);
});

test('it repeats to escape', () => {
  // Two rooks and a queen behind, dark can still check from e1 and h4 without end.
  const {move, score} = best('7k/RR4pp/1Q6/8/7q/8/6P1/6K1 b - - 0 1');
  assert.deepEqual([move, score], ['h4e1', 0]);
});

test('it minds the fifty-move rule', () => {
  assert.equal(best('6k1/5ppp/8/8/8/8/8/R3K3 w - - 99 60').mate, 1);
  const {move, score} = best('k7/8/8/8/8/5R2/P7/K7 w - - 99 80');
  assert.match(move, /^a2/);
  assert.ok(score > 300);
  assert.equal(best('k7/8/8/8/8/5R2/8/K7 w - - 99 80').score, 0);
});

test('one move deep it knows a stalemate, and what a pawn taken in passing is worth', () => {
  const scoreOf = (fen: string, text: string) => search(Board.fromFen(fen), {nodes: NODES, depth: 1, lines: 256}).lines.find(({moves: [move]}) => moveText(move) === text)?.score;
  assert.equal(scoreOf('7k/5K2/8/6Q1/8/8/8/8 w - - 0 1', 'g5g6'), 0); assert.ok((scoreOf('7k/5K2/8/6Q1/8/8/8/8 w - - 0 1', 'g5g4') ?? 0) > 500);
  // Dark's best answer is to take the pawn in passing, so this is worth no more than what that leaves light with. No capture of light's changes it.
  const before = 'r4k2/1b5p/4p3/qNP1npb1/1P1p1P1P/3P4/2R1PK2/5BNr w - - 2 45', after = Board.fromFen(before); for (const way of ['e2e4', 'd4e3']) after.make(parseMove(way));
  assert.ok((scoreOf(before, 'e2e4') ?? 0) <= evaluate(after), `${scoreOf(before, 'e2e4')} against ${evaluate(after)}`);
});

test('the first glance knows a draw', () => {
  const rook = '7k/8/8/8/8/8/1R6/K7 w - - 10 40', first = best(rook, {nodes: 0}), stood = after(rook, first.move);
  assert.ok(first.score > 300);
  assert.notEqual(best(rook, {nodes: 0, history: [stood, stood]}).move, first.move);
  const {lines} = search(Board.fromFen(rook), {nodes: 0, lines: 99, history: [stood, stood]});
  assert.equal(lines.find(line => moveText(line.moves[0]) === first.move)?.score, 0);
  const late = search(Board.fromFen('k7/8/8/8/8/5R2/8/K7 w - - 99 80'), {nodes: 0, lines: 99}).lines;
  assert.deepEqual([...new Set(late.map(line => line.score))], [0]);
  // Taking the last pawn leaves bare kings.
  assert.deepEqual(best('8/8/8/8/3k4/8/1p6/K7 w - - 0 1', {nodes: 0}), {move: 'a1b2', score: 0, mate: null});
  // Mate comes before the count.
  assert.equal(best('6k1/5ppp/8/8/8/8/8/R3K3 w - - 99 60', {nodes: 0}).mate, 1);
});

test('nothing rests on arithmetic that browsers may round differently', () => {
  const exact = new Set(['abs', 'ceil', 'clz32', 'floor', 'imul', 'max', 'min', 'round', 'sign', 'sqrt', 'trunc']);
  const folder = new URL('../shared/chess/', import.meta.url);
  for (const file of readdirSync(folder)) {
    const used = readFileSync(new URL(file, folder), 'utf8').matchAll(/\bMath\.(\w+)/g);
    assert.deepEqual([...used].map(([, name]) => name).filter(name => !exact.has(name)), [], file);
  }
});

test('it finishes a won ending', () => {
  for (const fen of ['8/8/8/3k4/8/8/8/R3K3 w - - 0 1', '8/8/8/3k4/8/8/8/2B1KB2 w - - 0 1']) {
    const board = Board.fromFen(fen), history: string[] = [];
    while (board.moves().length && board.halfmoves < 100) {
      const [line] = search(board, {nodes: 20_000, history}).lines;
      history.push(board.placement());
      board.make(line.moves[0]);
    }
    assert.ok(board.inCheck() && !board.moves().length, board.fen());
  }
});

test('dead positions are level', () => {
  for (const fen of ['4k3/8/8/8/8/8/8/2B1K3 w - - 0 1', '4k3/8/8/8/8/8/3n4/4K3 w - - 0 1']) assert.equal(best(fen).score, 0, fen);
});

test('every move in every line is legal', () => {
  for (const board of wander(200, 7)) {
    const fen = board.fen(), legal = board.moves().length, {lines} = search(board, {nodes: 5000, lines: 3});
    assert.equal(board.fen(), fen);
    assert.equal(lines.length, Math.min(3, legal), fen);
    assert.equal(new Set(lines.map(line => moveText(line.moves[0]))).size, lines.length, fen);
    assert.deepEqual(lines.map(line => line.score), lines.map(line => line.score).sort((a, b) => b - a), fen);
    for (const line of lines) {
      const copy = board.clone();
      assert.ok(line.moves.length, fen);
      for (const move of line.moves) {
        assert.ok(copy.moves().includes(move), `${fen} ${line.moves.map(moveText).join(' ')}`);
        copy.make(move);
      }
    }
  }
});

test('each line has its own score', () => {
  // Two mates, then moves that only win.
  const {lines} = search(Board.fromFen('6k1/5ppp/8/8/8/8/8/RR2K3 w - - 0 1'), {nodes: NODES, lines: 3, depth: 5});
  assert.deepEqual(lines.slice(0, 2).map(line => [moveText(line.moves[0]), line.mate]).sort(), [['a1a8', 1], ['b1b8', 1]]);
  assert.ok(lines[2].mate === null || lines[2].mate > 1);
  assert.ok(lines[2].score < lines[1].score);
});

test('a finished game has no lines', () => {
  for (const fen of ['R5k1/5ppp/8/8/8/8/8/4K3 b - - 0 1', '7k/5Q2/8/8/8/8/8/K7 b - - 0 1']) {
    assert.deepEqual(search(Board.fromFen(fen), {nodes: 1000, lines: 3}), {lines: [], depth: 0, nodes: 0});
  }
});

test('the same question gets the same answer', () => {
  const [board] = wander(1, 11), limits = {nodes: 60_000, lines: 2};
  const answer = search(board, limits);
  search(Board.fromFen(START), {nodes: 20_000});
  assert.deepEqual(search(board, limits), answer);
  // How the position was reached makes no difference either.
  assert.deepEqual(search(Board.fromFen(board.fen()), limits), answer);
});

test('limits hold', () => {
  for (const board of wander(20, 3)) {
    if (!board.moves().length) continue;
    for (const nodes of [0, 1, 30, 1000, 20_000]) {
      const found = search(board, {nodes});
      assert.ok(found.nodes <= nodes * 1.01, `${found.nodes} of ${nodes}`);
      assert.equal(found.lines.length, 1);
      assert.ok(board.moves().includes(found.lines[0].moves[0]));
    }
    assert.equal(search(board, {nodes: NODES, depth: 1}).depth, 1);
  }
  assert.equal(search(Board.fromFen(START), {nodes: NODES, depth: 4}).depth, 4);
});

test('both sides are judged alike', () => {
  for (const board of wander(100, 5)) {
    const fen = board.fen();
    assert.equal(evaluate(Board.fromFen(mirror(fen))), evaluate(board), fen);
  }
});

test('it knows what is worth having', () => {
  const better = (one: string, other: string, why: string) =>
    assert.ok(evaluate(Board.fromFen(one)) > evaluate(Board.fromFen(other)), why);
  better('4k3/7p/8/3P4/8/8/8/4K3 w - - 0 1', '4k3/3p4/8/3P4/8/8/8/4K3 w - - 0 1', 'a passed pawn over one an enemy pawn faces');
  better('8/5k2/8/3P4/8/8/8/3K4 w - - 0 1', '8/8/3k4/3P4/8/8/8/3K4 w - - 0 1', 'a passed pawn free to move over one blocked');
  better('r1bq1rk1/ppp2ppp/2n2n2/8/8/2N2N2/PPP2PPP/R1BQ1RK1 w - - 0 1',
    'r1bq1rk1/ppp2ppp/2n2n2/8/5PPP/2N2N2/PPP5/R1BQ1RK1 w - - 0 1', 'a king behind its pawns over one they have left');
  better('4k3/pppppppp/8/8/8/8/PPPPPPPP/2B1KB2 w - - 0 1', '4k3/pppppppp/8/8/8/8/PPPPPPPP/2B1K1N1 w - - 0 1', 'two bishops over bishop and knight');
});
