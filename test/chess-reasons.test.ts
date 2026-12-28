import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Board, KING, PAWN, START, moveText, parseMove} from '../shared/chess/board.ts';
import type {Move} from '../shared/chess/board.ts';
import {factsOf} from '../shared/chess/facts.ts';
import type {Fact} from '../shared/chess/facts.ts';
import {OPPONENTS, consider} from '../shared/chess/opponents.ts';
import {cautionFor, reasonFor, sentence} from '../shared/chess/reasons.ts';
import {search} from '../shared/chess/search.ts';
import type {Line} from '../shared/chess/search.ts';
import {holds, isTrue, lead} from './chess-oracle.ts';

const NONE = 'This is the move I\'d choose, but I can\'t give you a simple reason.';

const lineOf = (moves: string, more: Partial<Line> = {}): Line => ({moves: moves.split(' ').map(parseMove), score: 0, mate: null, ...more});
const played = (moves: string) => {
  const board = Board.fromFen(START);
  for (const move of moves.split(' ')) board.make(parseMove(move));
  return board;
};
const told = (board: Board, line: Line) => `${board.fen()} | ${line.moves.map(moveText).join(' ')}`;

const phaseOf = (board: Board, plies: number) => {
  const men = Array.from({length: 64}, (_, at) => board.at(at)).filter(piece => piece && piece.kind !== PAWN && piece.kind !== KING).length;
  return men <= 6 ? 'ending' : plies < 20 ? 'opening' : 'middle';
};

// Positions from games between all of the crew, strong against weak included, with as many from each part of the game.
const sampled = (count: number, seed: number) => {
  const found = {opening: [] as Board[], middle: [] as Board[], ending: [] as Board[]}, each = Math.ceil(count / 3);
  const lot = (length: number) => { seed = seed * 48271 % 2147483647; return seed % length; };
  while (Object.values(found).some(boards => boards.length < each)) {
    const board = Board.fromFen(START), history: string[] = [], number = lot(1 << 20);
    const players = [OPPONENTS[lot(5)], OPPONENTS[lot(5)]].map(player => ({...player, nodes: Math.min(player.nodes, 1500)}));
    while (history.length < 200 && board.moves().length && board.halfmoves < 60) {
      if (history.length && !lot(4)) found[phaseOf(board, history.length)].push(board.clone());
      const moves = board.moves(), move = history.length < 2 ? moves[lot(moves.length)] : consider(board, players[board.turn], number, history).move;
      history.push(board.placement());
      board.make(move);
    }
  }
  return Object.values(found).flatMap(boards => boards.slice(0, each)).slice(0, count);
};

test('every sentence is true', () => {
  const wrong: string[] = [];
  let checked = 0;
  for (const board of sampled(400, 20261227)) {
    const {lines} = search(board, {nodes: 4000, lines: 3}), before = board.fen(), hash = board.hash;
    for (const line of lines) {
      const facts = factsOf(board, line), {fact, text} = reasonFor(board, line), caution = cautionFor(board, line);
      const says = facts.map(each => ({each, words: sentence(board, line, each)}));
      assert.equal(`${board.fen()} ${board.hash}`, `${before} ${hash}`, 'the board is left alone');
      assert.deepEqual([fact, text], facts.length ? [facts[0], says[0].words] : [null, NONE]);
      for (const {each, words} of says) {
        checked++;
        if (!holds(board, line, each)) wrong.push(`${told(board, line)} | ${JSON.stringify(each)} | ${words}`);
        else if (!isTrue(board, line, words)) wrong.push(`${told(board, line)} | ${words}`);
      }
      if (caution === null) continue;
      checked++;
      if (!isTrue(board, line, caution)) wrong.push(`${told(board, line)} | caution | ${caution}`);
    }
  }
  assert.deepEqual(wrong, []);
  assert.ok(checked > 1200, `${checked} sentences checked`);
});

// A position, a line, the kind of reason to be found and what is said about it.
const FOUND: [kind: Fact['kind'], board: string | Board, line: string, says: string, mate?: number][] = [
  ['mate', '6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', 'a1a8', 'This is checkmate. Their king is attacked and has no way out.'],
  ['mate', 'kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1', 'a1a6 b7a6 b6b7', 'However they answer, you can give checkmate on your next move.', 2],
  ['mate', '7k/8/8/8/8/8/R7/1R2K3 w - - 0 1', 'a2a7 h8g8 b1b8', 'However they answer, you can give checkmate on your next move.', 2],
  ['mate', '8/8/8/6k1/1R6/8/R7/4K3 w - - 0 1', 'a2a5 g5f6 b4b6 f6e7 a5a7', 'However they answer, you can give checkmate within three more moves.', 4],
  ['stops-mate', 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', 'g7g6',
    'Their queen on h5 was ready to give checkmate on the next move. This stops that.'],
  ['promotes', 'k7/4P3/8/8/8/8/8/4K3 w - - 0 1', 'e7e8q', 'Your pawn reaches the far side of the board and becomes a queen.'],
  ['wins', '4k3/8/8/3q4/8/2N5/8/R3K2R w - - 0 1', 'c3d5', 'This takes their queen on d5 for free.'],
  ['wins', '3rr1k1/5ppp/8/8/B7/7P/5PP1/QQ4K1 w - - 0 1', 'a4e8', 'This takes their rook on e8. What you may lose in return is worth less.'],
  // En passant: the pawn taken isn't on the square moved to.
  ['wins', '4k3/8/8/2PpP3/8/8/8/4K3 w - d6 0 1', 'e5d6', 'This takes their pawn on d5 for free.'],
  ['takes', '4k3/8/8/3n4/4P3/8/8/4K3 w - - 0 1', 'e4d5', 'This takes their knight on d5, and you lose nothing in return.'],
  ['takes', played('e2e4 d7d5 e4d5'), 'd8d5', 'They have just taken your pawn on d5, and this takes back.'],
  ['saves', '4k3/8/8/8/3p4/2N5/8/4K3 w - - 0 1', 'c3e4', 'They were threatening to win your knight on c3. This moves it to safety.'],
  ['saves', '4r1k1/8/8/8/8/8/3Q4/4K3 w - - 0 1', 'e1f2', 'Your king is attacked. This gets it out of danger without losing anything.'],
  ['stops-loss', '4k3/8/5n2/8/4P3/8/8/1N2K3 w - - 0 1', 'b1c3', 'They were threatening to win your pawn on e4, so your knight now guards it.'],
  ['stops-loss', '4k3/7b/8/8/5PP1/3N4/8/6K1 w - - 0 1', 'f4f5', 'They were threatening to win your knight on d3. After this, they can\'t take it.'],
  ['fork', 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'b5c7 e8d7 c7a8', 'Your knight attacks their king and their rook on a8 at once. They can\'t save everything.'],
  ['skewer', '8/8/8/q2k4/8/8/8/6KR w - - 0 1', 'h1h5 d5c4 h5a5', 'Your rook attacks their king. When it moves away, you can take their queen on a5 behind it.'],
  ['pin', '3qk3/8/5n2/8/7P/8/3B2K1/8 w - - 0 1', 'd2g5',
    'Your bishop attacks their knight on f6. If it moves away, you can take their queen on d8 behind it.'],
  ['pin', '4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1', 'f1b5', 'Your bishop attacks their knight on c6, which can\'t move: their king is behind it.'],
  ['pin', '4k3/8/8/4r3/8/8/3K4/R7 w - - 0 1', 'a1e1', 'Your rook attacks their rook on e5, which can\'t leave that line: their king is behind it.'],
  ['discovers', '4q1k1/8/8/8/4B3/8/8/4R1K1 w - - 0 1', 'e4d5 g8h7 e1e8', 'This uncovers your rook on e1, which now attacks their queen on e8.'],
  ['threatens', '4k2r/7p/8/6B1/8/8/8/4K3 b - - 0 1', 'h7h6', 'Your pawn attacks their bishop on g5, and threatens to win it.'],
  ['castles', 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B5/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 5', 'e1g1',
    'Castling tucks your king behind its pawns and brings your rook towards the middle.'],
  ['castles', 'r3k3/p7/8/8/8/8/P7/4K2R w K - 0 1', 'e1g1', 'Castling takes your king away from the middle and brings your rook towards it.'],
  ['trades-ahead', '3rk3/8/8/8/8/8/3R1N2/4K3 w - - 0 1', 'd2d8 e8d8', 'You are ahead, so swapping rooks makes your lead count for more.'],
  ['trades-ahead', '3bk3/8/4N3/8/8/8/6P1/R3K3 w - - 0 1', 'e6d8 e8d8',
    'You are ahead, so swapping your knight for their bishop makes your lead count for more.'],
  ['passed-pawn', '4k3/8/8/8/3P4/8/8/4K3 w - - 0 1', 'd4d5',
    'No enemy pawn is ahead of your pawn on d5 or beside its path. It needs three more steps to become a queen.'],
  ['develops', START, 'g1f3', 'This brings your knight off its starting square, so it can reach more of the board.'],
  ['centre', START, 'e2e4', 'This puts your pawn in the middle of the board, where it guards d5 and f5.'],
  ['open-file', '4k3/pp3ppp/8/8/8/8/PP3PPP/R3K3 w Q - 0 1', 'a1d1', 'This puts your rook on the d-file, where no pawns stand in its way.'],
  ['open-file', '4k3/pp1p1ppp/8/8/8/8/PP3PPP/R3K3 w Q - 0 1', 'a1d1', 'This puts your rook on the d-file, where none of your own pawns is in its way.'],
  ['only', 'k7/8/8/8/8/8/r7/7K w - - 0 1', 'h1g1', 'This is the only move you have.'],
  ['only', '4k3/8/3p4/2B1N3/8/8/8/4K3 w - - 0 1', 'c5d6', 'Every other move would lose something.'],
  ['only', '7k/8/8/3p4/2N1N3/8/8/K7 w - - 0 1', 'c4d2', 'You lose something whatever you play, and no other move loses less.'],
  ['swaps-well', '1r3k2/P2R1p2/4p3/7p/6p1/6P1/5PP1/6K1 w - - 0 33', 'd7f7 f8f7 a7b8q',
    'This starts a swap that leaves you better off: what you take in all is worth more than what you lose.'],
  ['wins-soon', '8/8/P1Q5/8/1P1k4/7P/8/4K3 w - - 1 45', 'a6a7 d4e5 a7a8q', 'However they answer, you can win something with your next move.'],
  ['corners', '6k1/5p1p/6p1/8/8/8/8/R3K3 w - - 0 1', 'a1a8', 'This attacks their king and leaves them only one move.'],
  ['frees', START, 'g2g3', 'This opens the way for your bishop on f1, which had nowhere to go before.'],
  ['king-walks', '4k3/7p/8/8/8/8/P7/4K3 w - - 0 1', 'e1e2',
    'With so few pieces left, your king can come out and help. This brings it nearer the middle.'],
  ['room', '4k3/7p/8/8/8/8/P7/4K2N w - - 0 1', 'h1g3', 'This gives your knight more room. It reached two squares, and now it reaches six squares.']
];

test('each reason is found', () => {
  for (const [kind, from, moves, says, mate = null] of FOUND) {
    const board = typeof from === 'string' ? Board.fromFen(from) : from, line = lineOf(moves, {mate});
    const fact = factsOf(board, line).find(each => each.kind === kind);
    assert.ok(fact, `${kind}: ${told(board, line)} has ${JSON.stringify(factsOf(board, line))}`);
    assert.equal(sentence(board, line, fact), says);
    assert.ok(holds(board, line, fact), `${kind}: ${told(board, line)}`);
    assert.ok(isTrue(board, line, says), says);
  }
});

const kinds = (from: string | Board, line: Line) =>
  factsOf(typeof from === 'string' ? Board.fromFen(from) : from, line).map(({kind}) => kind);

test('near misses are silent', () => {
  const silent = (why: string, kind: Fact['kind'], from: string | Board, line: Line) =>
    assert.ok(!kinds(from, line).includes(kind), `${why}: ${JSON.stringify(kinds(from, line))}`);
  silent('a fork whose piece is simply taken', 'fork', 'r2qk3/8/8/1N6/8/8/8/4K3 w - - 0 1', lineOf('b5c7 d8c7'));
  silent('a fork of guarded pieces worth less', 'fork', '4k3/1p1p4/2n1n3/8/8/3Q4/8/4K3 w - - 0 1', lineOf('d3e4'));
  silent('a fork in a line that ends in being mated', 'fork', 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', lineOf('b5c7 e8d7 c7a8', {score: -29990, mate: -5}));
  silent('a pinned piece worth as much as the one behind', 'pin', '3nk3/6p1/5b2/8/7P/8/3B2K1/8 w - - 0 1', lineOf('d2g5'));
  silent('a pin by a piece that can be taken', 'pin', '3qk3/7p/5n1p/8/8/8/3B2K1/8 w - - 0 1', lineOf('d2g5 h6g5'));
  silent('a pin that was there already', 'pin', '4k3/8/2n5/1B6/8/8/8/4K3 w - - 0 1', lineOf('b5a4'));
  silent('a "free" piece that is guarded', 'wins', '4k3/2p5/3p4/8/8/8/3Q4/4K3 w - - 0 1', lineOf('d2d6 c7d6'));
  silent('a swap of equals', 'wins', '3rk3/8/8/8/8/8/3R1N2/4K3 w - - 0 1', lineOf('d2d8 e8d8'));
  silent('a swap when behind', 'trades-ahead', '3rk3/5n2/8/8/8/8/3R4/4K3 w - - 0 1', lineOf('d2d8 e8d8'));
  silent('a swap when level', 'trades-ahead', '3rk3/5n2/8/8/8/8/3R1N2/4K3 w - - 0 1', lineOf('d2d8 e8d8'));
  silent('taking back', 'wins', played('e2e4 d7d5 e4d5'), lineOf('d8d5'));
  silent('taking back, when nobody remembers what was lost', 'wins', played('e2e4 d7d5 e4d5').fen(), lineOf('d8d5'));
  silent('a threat that can\'t be carried out', 'threatens', '4k3/3p4/2n5/8/8/8/8/4KB2 w - - 0 1', lineOf('f1b5'));
  silent('a piece guarded that nobody threatened', 'stops-loss', '4k3/8/8/8/4P3/8/8/1N2K3 w - - 0 1', lineOf('b1c3'));
  silent('a piece moved from one danger to another', 'saves', '4k3/8/8/5p2/3p4/2N5/8/4K3 w - - 0 1', lineOf('c3e4 f5e4'));
  silent('mate stopped, but not for long', 'stops-mate', 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', lineOf('g7g6', {score: -29990, mate: -5}));
  silent('a piece that left its starting square before', 'develops', played('g1f3 g8f6'), lineOf('f3d4'));
  silent('a piece with less to do than before', 'develops', '4k3/8/8/8/8/8/8/2B1K3 w - - 0 1', lineOf('c1a3'));
  silent('a pawn in the middle that is lost there', 'centre', 'rnbqkbnr/ppp1pppp/8/3p4/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', lineOf('e2e4 d5e4'));
  silent('a pawn in the middle when hardly anything is left', 'centre', '4k3/7p/8/8/8/8/4P3/4K3 w - - 0 1', lineOf('e2e4'));
  silent('a piece brought out only to be swapped', 'develops', 'r1bqkbnr/pppp1ppp/8/4p3/3n4/2P5/PP1PPPPP/RNBQKBNR w KQkq - 0 3', lineOf('g1f3 d4f3 e2f3'));
  silent('a threat by a piece that can be swapped off', 'threatens', '5rk1/2pn1pp1/4pn2/2Np4/1q1P3p/1P2P2P/2P1QPP1/R3R1K1 w - - 0 1',
    lineOf('c5d7'));
  // The check holds the queen off for one move, and then the pawn on g6 falls all the same.
  silent('a loss put off by a check', 'stops-loss', '5k2/7Q/6p1/6Pp/5P2/1P4K1/8/8 b - - 0 1', lineOf('h5h4 g3h4'));
  silent('a rescue that gives up the rescuer', 'stops-loss', 'r2q1knr/2p2ppp/1p6/4P3/3P4/P1N5/1PP2PbP/R1B1K2R w KQ - 0 15', lineOf('c1g5 d8g5'));
  silent('a fork that wins only what was hanging already', 'fork', '4k3/1p1p4/8/8/r7/8/4B3/1Q2K3 w - - 0 1', lineOf('b1e4'));
  // The knight already attacks two loose pawns, whatever the king does.
  silent('a gain that needed no such move', 'wins-soon', '7k/8/8/3p4/p7/2N5/8/4K3 w - - 0 1', lineOf('e1f2 d5d4 c3a4'));
  silent('the last pieces but a king', 'king-walks', '8/8/3k4/8/1K6/8/8/8 w - - 0 1', lineOf('b4c3'));
  silent('a stalemate, which saves the loser but wins nothing', 'wins-soon', '6R1/8/8/2b5/7p/7k/r7/7K w - - 0 1', lineOf('g8g3 h3g3'));
  // Bishop takes knight, queen takes bishop, queen takes pawn: it was the pawn that they threatened to win.
  silent('a piece that could only be swapped', 'saves', 'r2q1rk1/5ppp/p4n2/1p1p1b2/3B1P2/1Q2P3/PP2B1PP/3RR1K1 b - - 1 17',
    lineOf('f6e4 d1c1 f5e6'));
  silent('a piece that can take the one holding it', 'pin', 'r3kb1r/pR2ppp1/2p5/3Pn2b/8/5N2/P1P2PBP/2BQK2R b Kkq - 2 15', lineOf('h5f3 g2f3 e5f3'));
  silent('a pin by a piece that is taken at once', 'pin', 'r1bk2nr/ppp2ppp/2n5/3qp3/1b5P/2NP1N2/PPPB1PP1/R2QKB1R b KQ - 4 7', lineOf('b4c3 b2c3'));
  silent('a check by a queen that is swapped off', 'corners', 'rnb1kbnr/pp2q2p/2p3p1/1B6/3pQ3/P7/1PPP1PPP/R1B1K1NR w KQkq - 1 10', lineOf('e4e7 g8e7'));
  silent('a file with a pawn on it', 'open-file', '4k3/pp3ppp/8/8/8/8/PP1P1PPP/R3K3 w - - 0 1', lineOf('a1d1'));
  silent('a pawn that another can stop', 'passed-pawn', '4k3/2p5/8/8/3P4/8/8/4K3 w - - 0 1', lineOf('d4d5'));
  silent('a pawn that can be taken in passing', 'passed-pawn', '4k3/8/8/8/3p4/8/4PP2/4K3 w - - 0 1', lineOf('e2e4'));
});

test('a gain counts only if the line keeps it', () => {
  const pawn = '4k3/3p4/8/3p4/8/2N5/8/4K3 w - - 0 1';
  assert.equal(kinds(pawn, lineOf('c3d5'))[0], 'wins');
  assert.equal(kinds(pawn, lineOf('c3d5 e8f7 e1e2'))[0], 'wins');
  // The same capture, but the knight is lost two moves later.
  assert.deepEqual(kinds(pawn, lineOf('c3d5 e8f7 d5c7 f7e7 c7e6 d7e6')), []);
  // The same capture again, in a line that ends in being mated.
  assert.deepEqual(kinds(pawn, lineOf('c3d5', {score: -29990, mate: -5})), []);
  const fork = 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1';
  assert.ok(kinds(fork, lineOf('b5c7 e8d7 c7a8')).includes('fork'));
  assert.ok(!kinds(fork, lineOf('b5c7 e8d7 c7d5 a8a1')).includes('fork'));
});

const flip = (text: string) => text.replace(/[a-z]/gi, letter => letter === letter.toLowerCase() ? letter.toUpperCase() : letter.toLowerCase());
const mirrored = (fen: string) => {
  const [placed, turn, castling, passed, ...counts] = fen.split(' ');
  const rights = [...'KQkq'].filter(right => flip(castling).includes(right)).join('') || '-';
  return [flip(placed.split('/').reverse().join('/')), turn === 'w' ? 'b' : 'w', rights, passed.replace(/\d/, rank => `${9 - Number(rank)}`), ...counts].join(' ');
};

test('dark is told the same as light', () => {
  const over = (move: Move): Move => ({...move, from: move.from ^ 56, to: move.to ^ 56});
  const across = (text: string) => text.replace(/\b([a-h])([1-8])\b/g, (_, file: string, rank: string) => `${file}${9 - Number(rank)}`);
  for (const [, from, moves, says, mate = null] of FOUND) {
    if (typeof from !== 'string') continue;
    const board = Board.fromFen(from), other = Board.fromFen(mirrored(from)), line = lineOf(moves, {mate});
    const facts = factsOf(board, line).map(fact => sentence(board, line, fact)), turned = {...line, moves: line.moves.map(over)};
    assert.deepEqual(factsOf(other, turned).map(fact => across(sentence(other, turned, fact))).sort(), facts.sort(), says);
  }
});

test('nothing is called free that costs a piece', () => {
  // The pawn will take the bishop. The queen is worth it, but isn't free.
  const says = (from: string, moves: string) => reasonFor(Board.fromFen(from), lineOf(moves)).text;
  const guarded = '4k3/2p5/3q4/8/5B2/8/8/R3K2R w - - 0 1';
  assert.equal(says(guarded, 'f4d6 c7d6'), 'This takes their queen on d6. What you may lose in return is worth less.');
  assert.equal(says('4k3/8/3q4/8/5B2/8/8/R3K2R w - - 0 1', 'f4d6'), 'This takes their queen on d6 for free.');
  // A rook for a pawn or two is no gain.
  assert.equal(says('4k3/2p5/3p4/8/8/3R4/3R4/3QK3 w - - 0 1', 'd3d6 c7d6'), NONE);
});

test('a line can be short', () => {
  const board = Board.fromFen(START);
  assert.deepEqual(factsOf(board, {moves: [], score: 0, mate: null}), []);
  assert.equal(cautionFor(board, {moves: [], score: 0, mate: null}), null);
});

test('the most important reason comes first', () => {
  const first = (from: string, moves: string) => reasonFor(Board.fromFen(from), lineOf(moves)).fact?.kind;
  // Mate before the rook it takes on the way.
  assert.equal(first('r5k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', 'a1a8'), 'mate');
  // What is taken at once comes before what the knight attacks from there.
  assert.equal(first('r3k3/2p5/8/1N6/8/8/8/4K2R w - - 0 1', 'b5c7'), 'wins');
  assert.equal(first(START, 'e2e4'), 'centre');
});

test('without a reason it says so', () => {
  const board = Board.fromFen(START), line = lineOf('a2a3');
  assert.deepEqual(factsOf(board, line), []);
  assert.deepEqual(reasonFor(board, line), {fact: null, text: NONE});
});

test('a caution is about the likely reply', () => {
  const cautions: [from: string, moves: string, says: string | null, mate?: number][] = [
    ['4k2r/7p/8/8/8/8/3B4/4K3 w - - 0 1', 'd2g5 h7h6', 'Their pawn on h7 can go to h6 and attack your bishop on g5.'],
    ['4k3/8/3p4/8/8/5N2/8/4K3 w - - 0 1', 'f3e5 d6e5', 'Their pawn on d6 can take your knight on e5.'],
    ['3rk3/8/8/8/8/8/3R1N2/4K3 w - - 0 1', 'd2d8 e8d8', 'Their king on e8 can take your rook on d8.'],
    ['4k3/2p5/3n4/8/8/8/3R4/3RK3 w - - 0 1', 'd2d6 c7d6', 'Their pawn on c7 can take your rook on d6, but you can take back.'],
    ['6k1/8/8/8/8/8/r4PPP/6K1 w - - 0 1', 'h2h3 a2a1', 'Their rook on a2 can go to a1 and attack your king.'],
    ['6k1/8/8/8/8/8/r4PPP/6K1 w - - 0 1', 'f2f4 a2a1', 'Their rook on a2 can go to a1 and attack your king.'],
    ['6k1/8/8/8/8/P7/r4PPP/6K1 w - - 0 1', 'a3a4 a2a1', 'Their rook on a2 can answer with checkmate on a1.'],
    ['1r5k/8/8/8/8/r7/8/4K3 w - - 0 1', 'e1e2 b8b2', 'Their rook on b8 can go to b2, and then you can\'t stop checkmate.', -2],
    ['4k3/8/8/8/8/8/p7/4K3 w - - 0 1', 'e1d2 a2a1q', 'Their pawn on a2 can go to a1 and become a queen.'],
    [START, 'e2e4 e7e5', null],
    [START, 'e2e4', null]
  ];
  for (const [from, moves, says, mate = null] of cautions) {
    const board = Board.fromFen(from), line = lineOf(moves, {score: 0, mate});
    assert.equal(cautionFor(board, line), says, told(board, line));
    assert.equal(board.fen(), from);
    if (says) assert.ok(isTrue(board, line, says), says);
  }
});

// A caution about a hopeless reply would be noise once the game is as good as won.
test('nothing is cautioned about a forced mate', () => {
  assert.equal(cautionFor(Board.fromFen('kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1'), lineOf('a1a6 b7a6 b6b7', {score: 29997, mate: 2})), null);
});

test('words are plain', () => {
  const heard = new Set<string>();
  for (const board of sampled(90, 7)) {
    for (const line of search(board, {nodes: 3000, lines: 3}).lines) {
      for (const text of [...factsOf(board, line).map(fact => sentence(board, line, fact)), cautionFor(board, line)]) if (text) heard.add(text);
    }
  }
  for (const [, , , says] of FOUND) heard.add(says);
  for (const text of [...heard, NONE]) {
    assert.ok(text.split(' ').length <= 25, text);
    assert.doesNotMatch(text, /\b(fork|pin|pinned|skewer|develop|passed|discovered|best|good|bad|great|mistake|blunder|score|engine|material|tempo)/i);
    assert.doesNotMatch(text, /undefined|null|NaN|\d\d|\s\s/);
    assert.match(text, /^[A-Z].*\.$/);
  }
});

test('the oracle knows a false sentence', () => {
  const board = Board.fromFen('4k3/2p5/3p4/8/8/8/3Q4/4K3 w - - 0 1'), line = lineOf('d2d6 c7d6');
  assert.equal(lead(board, 0), 7);
  assert.ok(!holds(board, line, {kind: 'wins', piece: PAWN, on: 43}));
  for (const text of [
    'This takes their pawn on d6 for free.', 'This takes their rook on d6 for free.', 'This is checkmate. Their king is attacked and has no way out.',
    'Castling takes your king away from the middle and brings your rook towards it.', 'Something else.', NONE
  ]) assert.ok(!isTrue(board, line, text), text);
  assert.ok(isTrue(board, line, 'Their pawn on c7 can take your queen on d6.'));
  assert.ok(!isTrue(board, line, 'Their pawn on c7 can take your queen on d6, but you can take back.'));
});
