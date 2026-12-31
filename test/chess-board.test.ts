import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Board, START, LIGHT, DARK, PAWN, KNIGHT, KING, square, nameOf, parseMove, moveText, pack, unpack} from '../shared/chess/board.ts';

const perft = (board: Board, depth: number): number => {
  const moves = board.moves();
  if (depth === 1) return moves.length;
  let count = 0;
  for (const move of moves) {
    board.make(move);
    count += perft(board, depth - 1);
    board.unmake();
  }
  return count;
};
const movesOf = (fen: string) => Board.fromFen(fen).moves().map(moveText);
const play = (board: Board, ...moves: string[]) => { for (const move of moves) board.make(parseMove(move)); return board; };

test('every position is counted', () => {
  const positions: readonly [string, number, number][] = [
    [START, 4, 197281],
    ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862],
    ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4, 43238],
    ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3, 9467],
    ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62379],
    ['r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', 3, 89890]
  ];
  for (const [fen, depth, count] of positions) assert.equal(perft(Board.fromFen(fen), depth), count, fen);
});

test('castling passes only through safe squares', () => {
  assert.ok(!movesOf('4k3/8/8/8/8/5r2/8/4K2R w K - 0 1').includes('e1g1'));
  assert.ok(movesOf('1r2k3/8/8/8/8/8/8/R3K3 w Q - 0 1').includes('e1c1'));
});

test('en passant can\'t uncover the king', () => {
  assert.ok(!movesOf('8/8/8/K2pP2r/8/8/8/4k3 w - d6 0 1').includes('e5d6'));
});

test('unmake restores everything', () => {
  let seed = 1;
  const pick = (length: number) => { seed = seed * 48271 % 2147483647; return seed % length; };
  const seen = (board: Board) => [board.fen(), board.placement(), board.hash];
  for (let game = 0; game < 200; game++) {
    const board = Board.fromFen(START);
    let plies = 0;
    for (; plies < 120; plies++) {
      const moves = board.moves();
      if (!moves.length) break;
      const move = moves[pick(moves.length)], before = seen(board);
      board.make(move);
      board.unmake();
      assert.deepEqual(seen(board), before, `${before[0]} ${moveText(move)}`);
      board.make(move);
      const fresh = Board.fromFen(board.fen());
      assert.equal(fresh.placement(), board.placement());
      assert.equal(fresh.hash, board.hash, board.fen());
    }
    while (plies--) board.unmake();
    assert.equal(board.fen(), START);
  }
});

test('placement ignores an en passant nobody can take', () => {
  const board = play(Board.fromFen(START), 'e2e4');
  assert.equal(board.fen(), 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
  const without = Board.fromFen('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
  assert.equal(board.placement(), without.placement());
  assert.equal(board.hash, without.hash);
});

test('placement names an en passant that can be taken', () => {
  const taken = Board.fromFen('4k3/8/8/8/3p4/8/4P3/4K3 w - - 0 1');
  play(taken, 'e2e4');
  assert.equal(taken.placement(), '4k3/8/8/8/3pP3/8/8/4K3 b - e3');
  assert.notEqual(taken.hash, Board.fromFen('4k3/8/8/8/3pP3/8/8/4K3 b - - 0 1').hash);
  // The same capture, pinned: the pawn may not leave the file.
  const pinned = Board.fromFen('3k4/8/8/8/3p4/8/4P3/3RK3 w - - 0 1');
  play(pinned, 'e2e4');
  assert.equal(pinned.enPassant, square('e3'));
  assert.equal(pinned.placement(), '3k4/8/8/8/3pP3/8/8/3RK3 b - -');
});

test('broken positions are refused', () => {
  for (const fen of [
    '4k3/8/8/8/8/8/8/8/4K3 w - - 0 1',   // nine ranks
    '4k3/8/8/8/8/8/8/3KK3 w - - 0 1',    // two light kings
    '8/8/8/8/8/8/8/4K3 w - - 0 1',       // no dark king
    '4k3/8/8/8/8/8/8/4R1K1 w - - 0 1',   // the waiting side in check
    '4k3/8/8/8/8/8/8/4K2 w - - 0 1',     // a short rank
    'P3k3/8/8/8/8/8/8/4K3 w - - 0 1',    // a pawn on the last rank
    '4k3/8/8/8/8/8/8/4K3 x - - 0 1',
    '4k3/8/8/8/8/8/8/4K3 w X - 0 1',
    '4k3/8/8/8/8/8/8/4K3 w - e4 0 1',
    '4k3/8/8/8/8/8/8/4K3 w - - x 1'
  ]) assert.throws(() => Board.fromFen(fen), RangeError, fen);
});

test('rights the pieces can no longer use are dropped', () => {
  const board = Board.fromFen('4k3/8/8/8/8/8/8/4K3 w KQkq d6 0 1');
  assert.equal(board.fen(), '4k3/8/8/8/8/8/8/4K3 w - - 0 1');
});

test('the board answers what stands and what attacks', () => {
  const board = Board.fromFen(START);
  assert.deepEqual(board.at(square('g1')), {side: LIGHT, kind: KNIGHT});
  assert.deepEqual(board.at(square('e8')), {side: DARK, kind: KING});
  assert.equal(board.at(square('e4')), null);
  assert.deepEqual(board.attackers(square('f3'), LIGHT).map(nameOf), ['g1', 'e2', 'g2']);
  assert.deepEqual(board.attackers(square('f3'), DARK), []);
  assert.equal(board.inCheck(), false);
  play(board, 'f2f3', 'e7e5', 'g2g4', 'd8h4');
  assert.deepEqual([board.inCheck(), board.inCheck(DARK), board.turn, board.halfmoves, board.moves().length], [true, false, LIGHT, 1, 0]);
});

test('a copy goes its own way', () => {
  const board = play(Board.fromFen(START), 'e2e4'), copy = board.clone();
  play(copy, 'e7e5');
  assert.equal(board.at(square('e7'))?.kind, PAWN);
  copy.unmake();
  copy.unmake();
  assert.equal(copy.fen(), START);
  assert.equal(board.enPassant, square('e3'));
  assert.throws(() => copy.unmake(), RangeError);
});

test('squares and moves are read and written', () => {
  assert.deepEqual(['a1', 'h1', 'e4', 'h8'].map(square), [0, 7, 28, 63]);
  assert.equal(nameOf(28), 'e4');
  assert.deepEqual(parseMove('e7e8q'), {from: square('e7'), to: square('e8'), promotion: 5});
  assert.deepEqual(['e2e4', 'a7a8n'].map(text => moveText(parseMove(text))), ['e2e4', 'a7a8n']);
  for (const bad of ['i1', 'a9', 'e44', '']) assert.throws(() => square(bad), RangeError);
  for (const bad of ['e2', 'e2e9', 'e7e8k', 'e2-e4']) assert.throws(() => parseMove(bad), RangeError);
});

test('a packed move is the same move', () => {
  for (const text of ['e2e4', 'a7a8n', 'h7g8q', 'a1h8']) assert.deepEqual(unpack(pack(parseMove(text))), parseMove(text));
  const [move] = Board.fromFen(START).moves();
  assert.equal(unpack(pack(move)), move);
});

test('the engine\'s lists and sets agree with the board', () => {
  let seed = 9;
  const pick = (length: number) => { seed = seed * 48271 % 2147483647; return seed % length; };
  const out = new Int32Array(256);
  for (let game = 0; game < 40; game++) {
    const board = Board.fromFen(START);
    for (let plies = 0; plies < 100; plies++) {
      const legal = board.moves();
      if (!legal.length) break;
      const checked = board.inCheck(), middle = board.captures(out, 3), end = board.quiets(out, middle, checked), fen = board.fen();
      const listed = Array.from(out.subarray(3, end)), sound = listed.filter(move => board.legal(move, checked)).map(unpack);
      assert.deepEqual(new Set(sound), new Set(legal), fen);
      assert.equal(sound.length, legal.length, fen);
      for (const [index, packed] of listed.entries()) {
        const {from, to, promotion} = unpack(packed);
        const takes = board.at(to) !== null || (board.at(from)?.kind === PAWN && (from & 7) !== (to & 7));
        assert.equal(index + 3 < middle, takes || promotion > 0, `${fen} ${moveText(unpack(packed))}`);
      }
      const fresh = Board.fromFen(fen);
      assert.deepEqual(board.codes, fresh.codes);
      assert.deepEqual(board.standing, fresh.standing);
      board.make(legal[pick(legal.length)]);
    }
  }
});

test('passing hands over the turn and is taken back', () => {
  const board = play(Board.fromFen(START), 'g1f3', 'g8f6', 'e2e4'), before = [board.fen(), board.hash];
  board.pass();
  assert.equal(board.fen(), 'rnbqkb1r/pppppppp/5n2/8/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3');
  assert.equal(board.hash, Board.fromFen(board.fen()).hash);
  play(board, 'e4e5');
  board.unmake();
  board.unmake();
  assert.deepEqual([board.fen(), board.hash], before);
});

test('an exchange is counted to its end', () => {
  const worth = [0, 100, 320, 330, 500, 900, 0];
  const cases: readonly [string, string, number][] = [
    ['4k3/8/8/3p4/8/8/8/3RK3 w - - 0 1', 'd1d5', 100],                 // nothing defends it
    ['4k3/8/2p5/3p4/8/8/8/3RK3 w - - 0 1', 'd1d5', -400],              // a pawn does
    ['4k3/8/2p5/3n4/4P3/8/8/4K3 w - - 0 1', 'e4d5', 220],              // pawn for knight, then a pawn back
    ['3rk3/8/8/3p4/8/8/3R4/3RK3 w - - 0 1', 'd2d5', 100],              // the second rook stands behind the first
    ['8/8/3k4/3p4/8/8/3R4/3RK3 w - - 0 1', 'd2d5', 100],               // the king may not take back
    ['8/8/3k4/3p4/8/8/3R4/4K3 w - - 0 1', 'd2d5', -400],               // now it may
    ['4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'e5d6', 100],                // en passant
    ['3rk3/2P5/8/8/8/8/8/4K3 w - - 0 1', 'c7d8q', 400],                // a rook and a queen, less the queen and the pawn
    ['4k3/8/2p5/8/8/8/8/3QK3 w - - 0 1', 'd1d5', -900]                 // a quiet move can lose material too
  ];
  for (const [fen, move, gain] of cases) {
    const board = Board.fromFen(fen);
    assert.equal(board.exchange(pack(parseMove(move)), worth), gain, `${fen} ${move}`);
    assert.equal(board.fen(), fen);
  }
});
