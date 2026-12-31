import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Board, START, LIGHT, DARK, PAWN, KNIGHT, QUEEN, square, parseMove, moveText} from '../shared/chess/board.ts';
import {newGame, boardOf, play, playAll, takeBack, canTakeBack, resign, runOut, canEverWin, lost, whyNot} from '../shared/chess/game.ts';
import type {Game, Why} from '../shared/chess/game.ts';
import {PIECE_NAMES, inNotation, inWords, describeSquare, describeEnding} from '../shared/chess/notation.ts';

/** Knights wander for 99 half-moves after the last pawn move, then the queen mates. */
const MATE_ON_THE_HUNDREDTH = [
  'f2f3 b8c6 g2g4 e7e5 g1h3 g8e7 b1a3 e7f5 a3b1 f5g3 b1c3 c6b4 h3f4 g3f5 c3e4 f5d4 f4d3 d4c6 d3f2 c6e7',
  'f2h3 e7f5 e4g5 b4a6 g5e4 f5d6 e4g3 d6e4 h3f4 e4c3 f4d3 c3d5 d3c5 a6b8 g3h5 d5b6 h5f4 b8a6 f4e6 b6d5',
  'c5d3 d5f4 d3b4 a6c5 b4a6 f4h5 a6b4 c5a6 e6d4 h5g3 d4f5 a6c5 f5d4 c5e4 b4a6 e4g5 a6b8 g5e6 d4b5 e6d4',
  'b5a3 d4e6 b8a6 e6g5 a6b8 g5h3 b8a6 h3f4 a6b4 f4g6 b4d5 g6e7 d5e3 e7g6 e3f5 g3e4 f5h4 e4d6 h4g2 d6b5',
  'g2e3 g6e7 a3c4 b5a3 e3g2 e7f5 c4a5 f5e7 g2e3 a3b1 a5c6 b1c3 c6b4 e7d5 b4d3 d5f6 e3c4 f6g8 c4a3 c3a4',
  'd3c5 a4b6 c5a4 d8h4'
].join(' ');
/** A hundred half-moves of knights after e2e4 e7e5. */
const FIFTY_EACH = [
  'e2e4 e7e5 g1f3 g8f6 b1a3 f6g8 a3b1 b8c6 b1c3 g8h6 f3g1 h6f5 g1e2 c6b8 e2g3 b8a6 c3e2 f5e7 e2f4 e7f5',
  'f4h3 f5e7 g3e2 e7c6 e2f4 c6b8 h3g1 a6c5 f4d3 b8c6 d3b4 c5e6 b4d5 e6f4 d5b6 f4h5 g1h3 h5f4 b6d5 c6b8',
  'd5b4 f4g6 b4d5 g6h4 d5e7 h4f5 e7d5 b8c6 h3f4 c6e7 f4g6 f5d4 g6f4 e7c6 f4e6 d4b5 d5e7 b5a3 e7g6 c6e7',
  'g6h4 e7g8 e6f4 g8h6 h4g6 a3c4 f4e6 c4a5 g6h4 h6g8 e6d4 a5b3 d4e6 g8f6 e6d4 f6h5 d4f3 b3c5 f3g1 c5e6',
  'g1h3 e6g5 h3f4 g5h3 f4e6 h5f6 e6f4 f6g4 f4d5 h3g1 d5e7 g4e3 e7d5 g1e2 d5b4 e3f5 b4a6 e2c3 a6c5 f5d6',
  'c5a4 d6c4'
].join(' ');
/** Everything is taken. */
const BARE_KINGS = [
  'e2e4 d7d5 e4d5 d8d5 d1h5 d5a2 h5h7 a2b2 a1a7 b2b1 h7g7 h8h2 a7a8 h2h1 a8b8 h1g1 b8b7 g1g2 g7g8 b1c2',
  'b7c7 g2f2 g8f8 e8f8 c7e7 c2d2 c1d2 f2d2 e7f7 f8f7 f1h3 c8e6 h3e6 f7e6 e1d2'
].join(' ');
/** Light keeps one rook; dark keeps only the king. */
const KING_AND_ROOK = [
  'e2e4 d7d5 e4d5 d8d5 d1h5 d5a2 h5h7 a2b1 h7g8 b1b2 a1a7 h8h2 a7a8 h2g2 a8b8 g2g1 g8g7 g1f1 e1f1 b2c2',
  'g7f7 e8f7 b8c8 c2d2 c8c7 d2f2 f1f2 f8h6 c7b7 h6c1 b7e7 f7e7 h1c1'
].join(' ');
/** Dark keeps one rook; light keeps only the king. */
const ROOK_AND_KING = [
  'e2e4 d7d5 e4d5 d8d5 f1d3 d5a2 d3h7 a2b1 a1a7 b1c2 a7b7 c2c1 h7g8 h8h2 b7b8 a8b8 d1c1 b8b2 c1c7',
  'h2h1 g8f7 e8f7 c7c8 b2d2 c8f8 f7g6 f8e7 d2f2 e1f2 h1g1 e7g7 g6g7 g2g4 g1g4'
].join(' ');

const after = (moves: string, game: Game = newGame()) => moves.split(' ').reduce((g, m) => play(g, parseMove(m)), game);
const texts = (game: Game) => game.moves.map(moveText).join(' ');
const FOOLS_MATE = 'f2f3 e7e5 g2g4 d8h4';
/** Sam Loyd's ten-move stalemate. */
const STALEMATE = 'e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6 c8e6';

test('a game is its moves and never changes', () => {
  const start = newGame(), next = play(start, parseMove('e2e4'));
  assert.deepEqual(start, {moves: [], ending: null});
  assert.equal(texts(next), 'e2e4');
  assert.equal(boardOf(next).turn, DARK);
  assert.equal(boardOf(next, 0).fen(), START);
  takeBack(next);
  resign(next, DARK);
  runOut(next, DARK);
  assert.deepEqual(next, {moves: [parseMove('e2e4')], ending: null});
  assert.throws(() => play(next, parseMove('e2e4')), RangeError);
  for (const over of [after(FOOLS_MATE), resign(next, DARK)]) {
    assert.throws(() => play(over, parseMove('a2a3')), RangeError);
    assert.throws(() => resign(over, LIGHT), RangeError);
    assert.throws(() => runOut(over, LIGHT), RangeError);
  }
});

test('every ending is recognised', () => {
  assert.deepEqual(after(FOOLS_MATE).ending, {kind: 'checkmate', winner: DARK});

  const quiet = Board.fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.equal(quiet.moves().length, 0);
  assert.equal(quiet.inCheck(), false);
  assert.deepEqual(after(STALEMATE).ending, {kind: 'stalemate', winner: null});

  const round = 'g1f3 g8f6 f3g1 f6g8';
  assert.equal(after(round).ending, null); // the start position, twice
  assert.equal(after(`${round} g1f3 g8f6 f3g1`).ending, null);
  assert.deepEqual(after(`${round} ${round}`).ending, {kind: 'repetition', winner: null});

  const hundredth = after(MATE_ON_THE_HUNDREDTH);
  assert.equal(boardOf(hundredth).halfmoves, 100);
  assert.deepEqual(hundredth.ending, {kind: 'checkmate', winner: DARK});

  const fifty = after(FIFTY_EACH);
  assert.equal(boardOf(fifty).halfmoves, 100);
  assert.deepEqual(fifty.ending, {kind: 'fifty', winner: null});

  assert.deepEqual(after(BARE_KINGS).ending, {kind: 'material', winner: null});
  assert.deepEqual(resign(newGame(), LIGHT).ending, {kind: 'resigned', winner: DARK});
});

test('some pieces can never give mate', () => {
  const can = (placed: string, side: 0 | 1) => canEverWin(Board.fromFen(`${placed} w - - 0 1`), side);
  assert.equal(can('4k3/pppp4/8/8/8/8/8/4K3', LIGHT), false);
  assert.equal(can('4k3/8/8/8/8/8/8/1N2K3', LIGHT), false);
  assert.equal(can('4k3/8/8/8/8/8/8/2B1K3', LIGHT), false);
  assert.equal(can('3qk3/8/8/8/8/8/8/1N2K3', LIGHT), false);
  assert.equal(can('4k3/4p3/8/8/8/8/8/1N2K3', LIGHT), true);
  assert.equal(can('4k3/4p3/8/8/8/8/8/2B1K3', LIGHT), true);
  assert.equal(can('1n2k3/8/8/8/8/8/8/1N2K3', LIGHT), true);
  // c1 and f8 are both dark squares; c8 is a light one.
  assert.equal(can('4kb2/8/8/8/8/8/8/2B1K3', LIGHT), false);
  assert.equal(can('4kb2/8/8/8/8/8/8/2B1K3', DARK), false);
  assert.equal(can('2b1k3/8/8/8/8/8/8/2B1K3', LIGHT), true);
  assert.equal(can('4k3/8/8/8/8/B7/8/2B1K3', LIGHT), false);
  assert.equal(can('4k3/8/8/8/8/8/8/2BBK3', LIGHT), true);
  // Whatever blocks a way out for the king, if it is a rook or a queen, can also stop the bishop's check.
  assert.equal(can('3qk3/8/8/8/8/8/8/2B1K3', LIGHT), false); assert.equal(can('3qk3/8/8/8/8/8/8/2B1K3', DARK), true);
  assert.equal(can('3rk3/8/8/8/8/8/8/2B1K3', LIGHT), false); assert.equal(can('rrqkb3/8/8/8/8/B7/8/2B1K3', LIGHT), true);
  assert.equal(can('rrqk1b2/8/8/8/8/B7/8/2B1K3', LIGHT), false); assert.equal(can('3rk3/3n4/8/8/8/8/8/2B1K3', LIGHT), true); assert.equal(can('3rk3/3p4/8/8/8/8/8/2B1K3', LIGHT), true);
  assert.equal(can('3qk3/8/8/8/8/8/8/2BBK3', LIGHT), true);
  assert.equal(can('4k3/8/8/8/8/8/8/1NN1K3', LIGHT), true);
  assert.equal(can('4k3/8/8/8/8/8/4P3/4K3', LIGHT), true);
});

test('no mate by bishops of one colour is there to be found against rooks, queens and bishops of that colour', () => {
  // Every square for both kings, and every place beside dark's king for what blocks it: with the bishops wherever they like, no mate.
  const pieces = ['r', 'q', 'b'], at = (square: number) => [square & 7, square >> 3], near = (a: number, b: number) => { const [x, y] = at(a), [u, v] = at(b); return Math.max(Math.abs(x - u), Math.abs(y - v)) <= 1; };
  const fen = (men: Record<number, string>) => { let text = ''; for (let rank = 7; rank >= 0; rank--) { let gap = 0; for (let file = 0; file < 8; file++) { const man = men[rank * 8 + file]; if (man) { text += (gap || '') + man; gap = 0; } else gap++; } text += (gap || '') + (rank ? '/' : ''); } return `${text} b - - 0 1`; };
  let looked = 0; const mates = {barred: 0, open: 0};
  for (const dark of [56, 57, 59, 49, 35]) for (let light = 0; light < 64; light++) if (!near(dark, light)) {
    const beside = [-1, 1, -8, 8].map(step => dark + step).filter(to => to >= 0 && to < 64 && near(dark, to) && to !== light && !near(light, to));
    for (const kind of [...pieces, 'n']) for (let bishop = 0; bishop < 64; bishop++) {
      const [x, y] = at(bishop), [u, v] = at(dark); if (Math.abs(x - u) !== Math.abs(y - v) || bishop === dark || bishop === light || beside.includes(bishop)) continue;
      const men: Record<number, string> = {[dark]: 'k', [light]: 'K', [bishop]: 'B'}; for (const to of beside) men[to] = kind;
      let board; try { board = Board.fromFen(fen(men)); } catch { continue; }   // light's king would be in check too
      looked++; if (!board.inCheck() || board.moves().length) continue;
      if (canEverWin(board, LIGHT)) mates.open++; else mates.barred++;
    }
  }
  assert.ok(looked > 3000, `${looked}`); assert.ok(mates.open > 0, 'a knight, or a bishop of the other colour, is no help'); assert.equal(mates.barred, 0);
});

test('running out of time against a lone king is a draw', () => {
  const game = after(KING_AND_ROOK);
  assert.equal(game.ending, null);
  assert.deepEqual(runOut(game, LIGHT).ending, {kind: 'time-draw', winner: null});
  assert.deepEqual(runOut(game, DARK).ending, {kind: 'time', winner: LIGHT});
});

test('taking back returns your move', () => {
  assert.equal(canTakeBack(newGame()), false);
  assert.throws(() => takeBack(newGame()), RangeError);
  assert.equal(canTakeBack(after('e2e4')), true);
  assert.equal(texts(takeBack(after('e2e4'))), '');
  assert.equal(texts(takeBack(after('e2e4 e7e5'))), '');
  assert.equal(texts(takeBack(after('e2e4 e7e5 g1f3'))), 'e2e4 e7e5');
  const reopened = takeBack(after(FOOLS_MATE));
  assert.equal(texts(reopened), 'f2f3 e7e5');
  assert.equal(reopened.ending, null);
  const lightMates = after('e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7');
  assert.deepEqual(lightMates.ending, {kind: 'checkmate', winner: LIGHT});
  assert.equal(takeBack(lightMates).moves.length, lightMates.moves.length - 1);
  assert.equal(takeBack(lightMates).ending, null);
  assert.equal(takeBack(after(STALEMATE)).ending, null);
  for (const over of [resign(after('e2e4'), DARK), runOut(after('e2e4'), DARK), runOut(after(KING_AND_ROOK), LIGHT)]) {
    assert.equal(canTakeBack(over), false, over.ending?.kind);
    assert.throws(() => takeBack(over), RangeError);
  }
});

test('lost pieces are counted', () => {
  const passing = after('e2e4 a7a6 e4e5 d7d5 e5d6');
  assert.deepEqual(lost(passing, DARK), [PAWN]);
  assert.deepEqual(lost(passing, LIGHT), []);
  const queened = after('h2h4 g7g5 h4g5 h7h6 g5h6 a7a6 h6h7 a6a5 h7g8q h8g8');
  assert.deepEqual(lost(queened, LIGHT), [QUEEN]);
  assert.deepEqual(lost(queened, DARK), [PAWN, PAWN, KNIGHT]);
});

test('why a move is refused', () => {
  const why = (fen: string, move: string) => {
    const board = Board.fromFen(fen), {from, to} = parseMove(move), before = board.fen();
    const answer = whyNot(board, from, to);
    assert.equal(board.fen(), before);
    return answer;
  };
  const cases: readonly [string, string, Why | null][] = [
    [START, 'e2e4', null],
    [START, 'e7e5', 'not-yours'],
    [START, 'e4e5', 'not-yours'],
    [START, 'a1a3', 'blocked'],
    [START, 'd1d2', 'blocked'],
    [START, 'b1b3', 'not-how-it-moves'],
    [START, 'e2d3', 'not-how-it-moves'],
    [START, 'e2e5', 'not-how-it-moves'],
    ['4k3/8/8/8/8/4n3/4P3/4K3 w - - 0 1', 'e2e4', 'blocked'],
    ['4r1k1/8/8/8/8/8/8/4K2N w - - 0 1', 'h1g3', 'in-check'],
    ['4r1k1/8/8/8/8/8/8/4K3 w - - 0 1', 'e1e2', 'in-check'],
    ['4r1k1/8/8/8/8/8/4N3/4K3 w - - 0 1', 'e2c3', 'exposes-king'],
    ['3rk3/8/8/8/8/8/8/4K3 w - - 0 1', 'e1d1', 'exposes-king'],
    ['8/8/8/K2pP2r/8/8/8/4k3 w - d6 0 1', 'e5d6', 'exposes-king'],
    ['r3k2r/8/8/8/8/8/8/R3K2R w - - 0 1', 'e1g1', 'castle-moved'],
    [START, 'e1g1', 'castle-blocked'],
    ['4k3/8/8/8/8/4r3/8/4K2R w K - 0 1', 'e1g1', 'castle-in-check'],
    ['4k3/8/8/8/8/5r2/8/4K2R w K - 0 1', 'e1g1', 'castle-through-check'],
    ['4k3/8/8/8/8/6r1/8/4K2R w K - 0 1', 'e1g1', 'exposes-king'],
    ['1r2k3/8/8/8/8/8/8/R3K3 w Q - 0 1', 'e1c1', null],
    ['1n2k2r/8/8/8/8/8/8/4K3 b - - 0 1', 'e8g8', 'castle-moved'],
    // Away from home, two squares sideways is not castling.
    ['4k3/8/8/8/8/8/8/3K4 w - - 0 1', 'd1f1', 'not-how-it-moves']
  ];
  for (const [fen, move, expected] of cases) assert.equal(why(fen, move), expected, `${move} in ${fen}`);
});

test('moves read correctly', () => {
  const read = (fen: string, move: string) => {
    const board = Board.fromFen(fen), before = board.fen();
    const read = [inNotation(board, parseMove(move)), inWords(board, parseMove(move))];
    assert.equal(board.fen(), before);
    return read;
  };
  assert.deepEqual(read(START, 'g1f3'), ['Nf3', 'Knight to f3']);
  assert.deepEqual(read('4k3/8/8/8/8/8/4K3/R6R w - - 0 1', 'a1d1'), ['Rad1', 'Rook from a1 to d1']);
  assert.deepEqual(read('4k3/8/8/R7/8/8/4K3/R7 w - - 0 1', 'a1a3'), ['R1a3', 'Rook from a1 to a3']);
  assert.deepEqual(read('8/8/k7/8/4Q2Q/8/K7/7Q w - - 0 1', 'h4e1'), ['Qh4e1', 'Queen from h4 to e1']);
  const pawns = '4k3/8/8/3p4/2P1P3/8/8/4K3 w - - 0 1';
  assert.deepEqual(read(pawns, 'c4d5'), ['cxd5', 'Pawn from c4 takes d5']);
  assert.deepEqual(read(pawns, 'e4d5'), ['exd5', 'Pawn from e4 takes d5']);
  const passing = boardOf(after('e2e4 a7a6 e4e5 d7d5'));
  assert.equal(inNotation(passing, parseMove('e5d6')), 'exd6');
  assert.equal(inWords(passing, parseMove('e5d6')), 'Pawn takes d6');
  assert.deepEqual(read('7k/4P3/8/8/8/8/8/4K3 w - - 0 1', 'e7e8q'), ['e8=Q+', 'Pawn to e8, becomes a queen, check']);
  assert.deepEqual(read('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1g1'), ['O-O', 'Castles, king side']);
  assert.deepEqual(read('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1c1'), ['O-O-O', 'Castles, queen side']);
  assert.deepEqual(read(boardOf(after('f2f3 e7e5 g2g4')).fen(), 'd8h4'), ['Qh4#', 'Queen to h4, checkmate']);
});

test('squares and endings are told in plain words', () => {
  const board = Board.fromFen(START);
  assert.equal(describeSquare(board, square('g1')), 'light knight, g1');
  assert.equal(describeSquare(board, square('d8')), 'dark queen, d8');
  assert.equal(describeSquare(board, square('e5')), 'empty, e5');
  assert.deepEqual(Object.values(PIECE_NAMES), ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king']);

  const endings: readonly [Game, RegExp][] = [
    [after(FOOLS_MATE), /^Checkmate: dark wins\. The light king is in check and has no way out\.$/],
    [after(STALEMATE), /^Stalemate.*draw.*dark has no move.*not in check/i],
    [after(`g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8`), /draw.*same position.*three times/],
    [after(FIFTY_EACH), /draw.*fifty moves.*no piece.*no pawn/],
    [after(BARE_KINGS), /draw.*neither side.*checkmate/],
    [resign(newGame(), DARK), /^Dark resigned, so light wins\.$/],
    [runOut(after('e2e4'), DARK), /^Dark ran out of time, so light wins\.$/],
    [runOut(after(KING_AND_ROOK), LIGHT),
      /^Light ran out of time, but dark could never have given checkmate with its pieces, so the game is a draw\.$/],
    [runOut(after(ROOK_AND_KING), DARK),
      /^Dark ran out of time, but light could never have given checkmate with its pieces, so the game is a draw\.$/]
  ];
  for (const [game, expected] of endings) {
    const told = describeEnding(game);
    assert.match(told, expected);
    assert.doesNotMatch(told, /white|black/i);
  }
  assert.throws(() => describeEnding(newGame()), RangeError);
});

test('a whole game at once is the same as move by move', () => {
  const repeated = 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8', games = ['', 'e2e4', MATE_ON_THE_HUNDREDTH, FIFTY_EACH, BARE_KINGS, repeated];
  for (const text of games) {
    const moves = (text ? text.split(' ') : []).map(parseMove);
    assert.deepEqual(playAll(moves), moves.reduce(play, newGame()));
  }
  assert.throws(() => playAll(['e2e4', 'e2e4'].map(parseMove)), /not a legal move: e2e4/);
  assert.throws(() => playAll(`${repeated} e2e4`.split(' ').map(parseMove)), /the game is over/);
});
