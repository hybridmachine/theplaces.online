import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Board, DARK, KING, LIGHT, PAWN, START, moveText, parseMove} from '../shared/chess/board.ts';
import type {Move} from '../shared/chess/board.ts';
import {factsOf} from '../shared/chess/facts.ts';
import type {Fact} from '../shared/chess/facts.ts';
import {canEverWin} from '../shared/chess/game.ts';
import {OPPONENTS, consider} from '../shared/chess/opponents.ts';
import {cautionFor, reasonFor, sentence} from '../shared/chess/reasons.ts';
import {search} from '../shared/chess/search.ts';
import type {Line} from '../shared/chess/search.ts';
import {DEPTH, holds, isTrue, lead} from './chess-oracle.ts';

const NONE = 'This is the move I\'d choose, but I can\'t give you a simple reason.';

const lineOf = (moves: string, more: Partial<Line> = {}): Line => ({moves: moves.split(' ').map(parseMove), score: 0, mate: null, ...more});
const played = (moves: string) => {
  const board = Board.fromFen(START);
  for (const move of moves.split(' ')) board.make(parseMove(move));
  return board;
};
// The same from a position with one move played on, so that the board remembers it.
const next = (from: string, move: string) => {
  const board = Board.fromFen(from);
  board.make(parseMove(move));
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
    // A drawn or finished game has nothing left to explain.
    while (history.length < 200 && board.moves().length && board.halfmoves < 60 && history.filter(each => each === board.placement()).length < 2
      && (canEverWin(board, LIGHT) || canEverWin(board, DARK))) {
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
  for (const [index, board] of sampled(250, 20261227).entries()) {
    // Now and then the oracle looks further ahead than the facts do.
    const depth = index % 28 ? DEPTH : 5;
    const {lines} = search(board, {nodes: 3000, lines: 3}), before = board.fen(), hash = board.hash;
    for (const line of lines) {
      const facts = factsOf(board, line), caution = cautionFor(board, line);
      const says = facts.map(each => ({each, words: sentence(board, line, each)}));
      assert.equal(`${board.fen()} ${board.hash}`, `${before} ${hash}`, 'the board is left alone');
      if (line === lines[0]) {
        const {fact, text} = reasonFor(board, line);
        assert.deepEqual([fact, text], facts.length ? [facts[0], says[0].words] : [null, NONE]);
      }
      for (const {each, words} of says) {
        checked++;
        if (!holds(board, line, each, depth)) wrong.push(`${told(board, line)} | ${JSON.stringify(each)} | ${words}`);
        else if (!isTrue(board, line, words, depth)) wrong.push(`${told(board, line)} | ${words}`);
      }
      if (caution === null) continue;
      checked++;
      if (!isTrue(board, line, caution, depth)) wrong.push(`${told(board, line)} | caution | ${caution}`);
    }
  }
  assert.deepEqual(wrong, []);
  assert.ok(checked > 800, `${checked} sentences checked`);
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
  ['wins', '7k/8/8/2PpP3/8/8/8/4K3 w - d6 0 1', 'e5d6', 'This takes their pawn on d5 for free.'],
  ['takes', '7k/8/8/3n4/4P3/8/8/4K3 w - - 0 1', 'e4d5', 'This takes their knight on d5, and you lose nothing in return.'],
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
  ['only', '4k3/8/3p4/2B1N3/8/8/8/4K3 w - - 0 1', 'c5d6', 'Any other move lets them win something.'],
  ['loses-anyway', '7k/8/8/3p4/2N1N3/8/8/K7 w - - 0 1', 'c4d2 d5e4', 'You lose something whatever you play.'],
  ['swaps-well', '1r3k2/P2R1p2/4p3/7p/6p1/6P1/5PP1/6K1 w - - 0 33', 'd7f7 f8f7 a7b8q',
    'This starts a swap that leaves you better off: what you take in all is worth more than what you lose.'],
  ['swaps', played('d2d4 d7d6 e2e4 e7e5 d4e5 d6e5'), 'd1d8 e8d8', 'This swaps your queen for their queen, and each is worth the same.'],
  ['swaps', '4k3/2p5/3n4/8/5B2/8/8/4K3 w - - 0 1', 'f4d6 c7d6', 'This swaps your bishop for their knight, and each is worth the same.'],
  ['takes', played('e2e4 e7e6 e4e5 d7d5 e5d6'), 'f8d6', 'They have just taken your pawn on d5, and this takes back.'],
  ['takes', played('e2e4 e7e6 e4e5 d7d5 e5d6'), 'c7d6', 'They have just taken your pawn on d5, and this takes back.'],
  ['takes', played('e2e4 c7c5 c2c3 d7d5 e4e5 f7f5 e5f6'), 'g8f6', 'They have just taken your pawn on f5, and this takes back.'],
  ['takes', played('e2e4 d7d5 c2c4 b7b5 a2a3 d5e4'), 'c4b5', 'They have just taken your pawn on e4. This takes their pawn on b5 in return.'],
  // Taking back wins more than was lost. It is still taking back, and nothing is free.
  ['takes', played('e2e4 e7e5 d1h5 b8c6 h5e5'), 'c6e5', 'They have just taken your pawn on e5, and this takes back. Their queen is worth more than your pawn.'],
  ['takes', next('4k3/2p1r3/6N1/p1p1Np2/2P1PP2/8/P2P1KP1/R3R2r b - - 0 1', 'h1e1'), 'a1e1', 'They have just taken your rook on e1, and this takes back.'],
  ['takes', next('2k1r3/1pp5/p4p2/P3n1bP/2Np1pR1/1P1P4/2P1K3/8 w - - 0 1', 'c4e5'), 'e8e5', 'They have just taken your knight on e5, and this takes back.'],
  ['takes', next('rnb4r/pp2k1pp/5n2/2p5/8/1BP1P3/PBP3PP/3RKR2 w - - 0 1', 'f1f6'), 'g7f6',
    'They have just taken your knight on f6, and this takes back. Their rook is worth more than your knight.'],
  // A rook for a rook is only a swap, and still takes back. What is won besides comes from elsewhere.
  ['takes', next('8/8/2k1p1K1/8/4n3/3r2PR/1Q6/8 b - - 0 2', 'd3g3'), 'h3g3 e4g3 b2g2', 'They have just taken your pawn on g3, and this takes back.'],
  // Of the bishop, no more is kept than the pawn it took.
  ['takes', next('1k5b/2n5/3R4/8/3P4/1P1Kn1P1/7P/8 b - - 4 4', 'h8d4'), 'd3d4 e3f5 d4e5 f5d6', 'They have just taken your pawn on d4, and this takes back.'],
  ['takes', next('4k3/8/8/2r2b2/8/3P4/8/2R1K3 b - - 0 1', 'f5d3'), 'c1c5',
    'They have just taken your pawn on d3. This takes their rook on c5 in return. Their rook is worth more than your pawn.'],
  ['wins-soon', 'n6k/8/2K5/8/8/8/PPP5/8 w - - 0 1', 'c6b7 h8g7 b7a8',
    'Their knight on a8 can\'t get away. However they answer, you can win it with your next move.'],
  ['queens-soon', '8/8/P1Q5/8/1P1k4/7P/8/4K3 w - - 1 45', 'a6a7 d4e5 a7a8q',
    'However they answer, your pawn on a7 can become a queen on your next move.'],
  ['falls', '1r5k/8/8/8/8/8/r7/6K1 w - - 0 1', 'g1f1 b8b1', 'Whatever you play, they can give checkmate on their next move.', -1],
  ['falls', '7k/8/8/8/8/1r6/r7/5K2 w - - 0 1', 'f1g1 b3b1', 'Whatever you play, they can give checkmate within two moves.', -2],
  ['frees', START, 'g2g3', 'This opens the way for your bishop on f1, which had nowhere to go before.'],
  ['king-walks', '4k3/7p/8/8/8/8/P7/4K3 w - - 0 1', 'e1e2',
    'With so few pieces left, your king can come out and help. This brings it nearer the middle.']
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
  // The king steps to f6 or h1, and there is nothing to take.
  silent('a gain that comes later than the next move', 'wins-soon', '1q6/5K2/8/2P5/8/8/6k1/8 b - - 0 1', lineOf('b8b7 f7f6 b7c6'));
  silent('the same with much more on the board', 'wins-soon', '8/1p2B1pk/8/p3p2b/P4p2/2r5/3r4/5RK1 b - - 0 1', lineOf('c3g3'));
  silent('winning back what was just lost', 'wins-soon', played('d2d4 d7d5 c2c4 e7e6 c4d5'), lineOf('f8b4 c1d2 b4d2'));
  silent('a fork by a piece that is taken for nothing named', 'fork', 'rnb1kb1r/pp5p/8/2p3q1/2N2P2/4P3/PPPK2PP/R1B2B1R w - - 0 1',
    lineOf('c4d6 f8d6 f4g5'));
  silent('a fork that one move answers', 'fork', '3q2k1/6pp/4p3/p7/Pp3P2/1B1R1P1K/1P5P/2r5 b - - 0 1', lineOf('d8d3 b3e6 g8f8 e6g4'));
  silent('a swap that costs a pawn', 'swaps', '4k3/8/2pn4/8/5B2/8/3P4/4K3 w - - 0 1', lineOf('f4d6'));
  silent('a pawn that can be taken before it is a queen', 'queens-soon', '8/2p4P/4kpK1/2P5/5PP1/7r/8/2R5 w - - 3 45',
    lineOf('g6g7 e6e7 c1e1 e7d7 h7h8q'));
  // Four half-moves on something seems to be lost. One more, and there is a way to keep it all.
  silent('a loss that can still be made good', 'loses-anyway', '8/2p2k2/p3b3/1p4R1/1P2BP1r/P1P5/8/5K2 w - - 1 33', lineOf('f1e2 h4f4'));
  silent('two pawns attacked from somewhere else than before', 'fork', '7k/8/8/p2p4/8/8/3Q4/4K3 w - - 0 1', lineOf('d2a2 a5a4 a2d5'));
  silent('a piece that couldn\'t get away before either', 'wins-soon', 'n6k/1K6/8/8/8/8/PPP5/8 w - - 0 1', lineOf('a2a3 h8g8 b7a8'));
  silent('a swap while something else hangs', 'swaps', '4k3/2p3b1/3n4/8/5B2/8/8/R3K3 w - - 0 1', lineOf('f4d6 c7d6'));
  // Other moves here seem to lose something, until one looks two or three half-moves further.
  silent('another move that is as safe', 'only', '8/p6p/6p1/R7/1P1Nk3/P1K5/2P1Pn1P/8 b - - 10 34', lineOf('f2d1 c3c4 d1e3 c4c5 e3g4'));
  silent('the same, a half-move further off', 'only', '8/7k/8/4p1r1/4P1Pp/1B3P2/1P3KP1/5R2 b - - 2 40', lineOf('g5g6 f1h1 g6h6 b3d5 h7g7'));
  // The rook goes to d2, and the pawn on c6 falls two half-moves later than a shorter look would show.
  silent('a loss that only waits', 'stops-loss', '8/2R5/2p2ppk/4p2p/4P2P/5PPK/3r4/4R3 b - - 0 1', lineOf('d2f2'));
  silent('the last pieces but a king', 'king-walks', '8/8/3k4/8/1K6/8/8/8 w - - 0 1', lineOf('b4c3'));
  silent('a stalemate, which saves the loser but wins nothing', 'wins-soon', '6R1/8/8/2b5/7p/7k/r7/7K w - - 0 1', lineOf('g8g3 h3g3'));
  // Bishop takes knight, queen takes bishop, queen takes pawn: it was the pawn that they threatened to win.
  silent('a piece that could only be swapped', 'saves', 'r2q1rk1/5ppp/p4n2/1p1p1b2/3B1P2/1Q2P3/PP2B1PP/3RR1K1 b - - 1 17',
    lineOf('f6e4 d1c1 f5e6'));
  silent('a piece that can take the one holding it', 'pin', 'r3kb1r/pR2ppp1/2p5/3Pn2b/8/5N2/P1P2PBP/2BQK2R b Kkq - 2 15', lineOf('h5f3 g2f3 e5f3'));
  silent('a pin by a piece that is taken at once', 'pin', 'r1bk2nr/ppp2ppp/2n5/3qp3/1b5P/2NP1N2/PPPB1PP1/R2QKB1R b KQ - 4 7', lineOf('b4c3 b2c3'));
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

test('a piece is not said to guard what it guarded already', () => {
  const board = Board.fromFen('3r1rk1/ppQ2ppp/5n2/3p4/1B4b1/PB2P3/1P3PPP/R4RK1 b - - 0 1'), line = lineOf('d8c8');
  for (const fact of factsOf(board, line)) assert.doesNotMatch(sentence(board, line, fact), /now guards/);
  assert.ok(!isTrue(board, line, 'They were threatening to win your pawn on b7, so your rook now guards it.'));
  // The bishop does guard the queen now, but what helps is that it took the pawn that attacked her.
  const taker = Board.fromFen('r1bqkbnr/ppp1p2p/2np1pp1/7Q/5P2/3BP3/PPPP2PP/RNB1K1NR w KQkq - 0 5'), taking = lineOf('d3g6 h7g6 h5h8');
  assert.equal(reasonFor(taker, taking).text, 'They were threatening to win your queen on h5. After this, they can\'t take it.');
  assert.ok(!isTrue(taker, taking, 'They were threatening to win your queen on h5, so your bishop now guards it.'));
});

test('guarding a piece is not the whole story when an attacker is taken too', () => {
  const board = Board.fromFen('k3r3/8/5n2/3N4/4P3/8/8/4K3 w - - 0 1'), line = lineOf('d5f6');
  const said = factsOf(board, line).filter(({kind}) => kind === 'stops-loss').map(fact => sentence(board, line, fact));
  assert.deepEqual(said, ['They were threatening to win your pawn on e4. Taking it now would gain them nothing straight away.']);
  assert.ok(!isTrue(board, line, 'They were threatening to win your pawn on e4, so your knight now guards it.'));
});

test('a piece that has just taken something may only be taken in return', () => {
  const board = played('e2e4 d7d5 e4d5 g8f6'), said = (moves: string) => reasonFor(board, lineOf(moves)).text;
  assert.equal(said('c2c4'), 'They were ready to take your pawn on d5 in return for what it took, so your pawn now guards it.');
  assert.ok(isTrue(board, lineOf('c2c4'), said('c2c4')));
  assert.ok(!isTrue(board, lineOf('c2c4'), 'They were threatening to win your pawn on d5, so your pawn now guards it.'));
  // A queen for a pawn is more than a return, but it isn't free.
  const queen = played('e2e4 e7e5 d1h5 b8c6 h5e5'), step = lineOf('c6e5');
  assert.ok(!isTrue(queen, step, 'This takes their queen on e5 for free.'));
  assert.ok(!isTrue(queen, step, 'They have just taken your pawn on e5, and this takes back. Their pawn is worth more than your queen.'));
  const greedy = played('e2e4 e7e5 d1h5 b8c6 h5h7 g7g6'), back = lineOf('h7h8');
  assert.doesNotMatch(reasonFor(greedy, back).text, /in return/);
});

test('a piece that has just taken something may only be taken back', () => {
  const board = played('e2e4 f7f5 a2a3 f5e4'), line = lineOf('b1c3');
  assert.ok(!kinds(board, line).includes('threatens'), kinds(board, line).join());
  assert.ok(!isTrue(board, line, 'Your knight attacks their pawn on e4, and threatens to win it.'));
  // The knight took only a pawn, so it would be a gain.
  assert.ok(kinds(played('e2e4 g8f6 a2a3 f6e4'), lineOf('d2d3')).includes('threatens'));
});

test('losing nothing is not said just after a loss', () => {
  // The bishop has taken a pawn with check. Guarding against it loses nothing more, but the pawn is gone.
  const board = played('b2b4 f7f6 e2e4 e7e5 d2d3 f8b4'), line = lineOf('c2c3 b4a5 g1f3');
  const said = factsOf(board, line).filter(({kind}) => kind === 'saves').map(fact => sentence(board, line, fact));
  assert.deepEqual(said, ['Your king is attacked. This gets it out of danger.']);
  assert.ok(!isTrue(board, line, 'Your king is attacked. This gets it out of danger without losing anything.'));
});

test('what has just happened is told as it was', () => {
  const never = (moves: string, line: string, words: string) => {
    const board = played(moves), step = lineOf(line);
    assert.ok(!factsOf(board, step).some(fact => sentence(board, step, fact) === words), words);
    assert.ok(!isTrue(board, step, words), words);
  };
  // The pawn that took on e4 isn't the one this takes, and more is still to come back.
  never('f2f3 f7f6 e2e4 e7e5 d2d4 d7d5 b1c3 d5e4', 'd4e5 d8d1 e1d1 f6e5 c3e4', 'They have just taken your pawn on e4. This takes their pawn on e5 in return.');
  // The knight strayed to the edge, where the bishop takes it for more than a swap.
  never('d2d4 g8h6 e2e4 d7d5 e4e5 h6f5 f1e2 f5d4 d1d4 c7c5 d4c5 b8a6', 'e2a6 b7a6 c5c6 c8d7 c6a6', 'This swaps your bishop for their knight, and each is worth the same.');
  // The pawn would be won, but not all that has just been lost.
  never('g2g3 g8h6 d2d3 d7d5 g1f3 c8f5 b1c3 d5d4 c3e4 f5e4 d3e4 b8c6 f1h3 e7e5 e1g1 f8b4 c1h6 g7h6 a2a3 b4e7 d1d3 e8g8 c2c3 f8e8 c3d4 e5d4 h3f5 a7a6',
    'e4e5 e7c5 f5h7', 'Their pawn on h7 can\'t get away. However they answer, you can win it with your next move.');
});

test('a swap is even, and a piece safe, for longer than a glance', () => {
  // Each comes out otherwise five half-moves after the move, or after the capture.
  const swap = (from: string, moves: string, mine: string, piece: string) => {
    const board = Board.fromFen(from), line = lineOf(moves);
    assert.ok(!kinds(board, line).includes('swaps'), from);
    assert.ok(!isTrue(board, line, `This swaps your ${mine} for their ${piece}, and each is worth the same.`), from);
  };
  swap('r3k1nr/ppp1b1pp/2n1bp2/1Qqp4/3p4/4P1PN/PPPB1PBP/RN2K2R w KQkq - 0 1', 'b5c5', 'queen', 'queen');
  swap('rn2nbkr/1q1b2pp/p2pp3/2p3PP/R1BPP3/2P2Q2/1P3P2/1NB1K2R b K - 0 1', 'c5d4', 'pawn', 'pawn');
  swap('r3r1k1/2pq1ppp/1p3b2/8/p1bPRB1P/2P2QP1/2P2PB1/1R4K1 w - - 0 25', 'e4e8 a8e8 f3c6 d7e6 c6a4', 'rook', 'rook');
  swap('5kr1/2pb3p/2ppp2P/5p2/p1PP4/1P6/P2K1P2/2R5 b - - 0 33', 'a4b3 a2b3 g8g4 d2d3 g4h4', 'pawn', 'pawn');
  // This one loses.
  swap('r2qkbn1/1p1npb2/3p1p2/6p1/4p1BP/2p1B2P/P1P2P2/2KR2NR w q - 0 16', 'g4d7', 'bishop', 'knight');
  const danger = (from: string, moves: string, pawn: string) => {
    const board = Board.fromFen(from), line = lineOf(moves);
    for (const fact of factsOf(board, line)) assert.doesNotMatch(sentence(board, line, fact), /gain them nothing/, from);
    assert.ok(!isTrue(board, line, `They were threatening to win your pawn on ${pawn}. Taking it now would gain them nothing straight away.`), from);
  };
  danger('3k4/6p1/2P5/1N6/4K3/p7/8/8 b - - 1 5', 'd8e7 b5a3 e7d6 e4f3 d6c6', 'a3');
  danger('1n3b1r/2r1k1pp/3pp3/p3p3/8/1P5q/P3KP1P/R1B5 w - - 5 23', 'c1d2 c7c2 a1c1 c2a2 e2e1', 'h2');
  danger('8/8/2k5/2P5/p4P1p/4K3/8/8 w - - 0 1', 'e3f3', 'c5');
});

test('a threat is one that still holds a half-move later', () => {
  // The rook could take on c5, and four half-moves on it would seem to be a pawn up. One more, and the pawn is won back.
  const board = Board.fromFen('3r4/pp3pk1/7p/2p2R2/6P1/PPP5/6K1/4r3 b - - 0 1'), line = lineOf('d8d3');
  for (const fact of factsOf(board, line)) assert.doesNotMatch(sentence(board, line, fact), /threatening to win/);
  assert.ok(!isTrue(board, line, 'They were threatening to win your pawn on c5. Taking it now would gain them nothing straight away.'));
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
  // A queen out of danger before the pawn it takes on the way.
  assert.equal(first('3rr1k1/2bq3p/pn3p1B/np2p3/2pP2B1/P1N3PP/1PPQ1P2/3R3K b - - 0 1', 'd7d4 d2d4 d8d4'), 'saves');
  assert.equal(first('4k3/8/8/3q4/8/2N5/8/R3K2R w - - 0 1', 'c3d5'), 'wins');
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
    // The other half of an even swap is nothing to look out for.
    ['3rk3/8/8/8/8/8/3R1N2/4K3 w - - 0 1', 'd2d8 e8d8', null],
    ['rnbqkbnr/ppp2ppp/8/4p3/4P3/8/PPP2PPP/RNBQKBNR w KQkq - 0 4', 'd1d8 e8d8', null],
    ['4k3/8/8/8/8/7P/1p6/R3K3 w - - 0 1', 'h3h4 b2a1q', 'Their pawn on b2 can take your rook on a1 and become a queen.'],
    ['4k3/8/8/8/8/7P/1p6/R2QK3 w - - 0 1', 'h3h4 b2a1q', 'Their pawn on b2 can take your rook on a1 and become a queen, but you can take back.'],
    ['4k3/8/8/8/8/7P/1p6/4K3 w - - 0 1', 'h3h4 b2b1r', 'Their pawn on b2 can go to b1 and become a rook.'],
    ['4k3/2p5/3n4/8/8/8/3R4/3RK3 w - - 0 1', 'd2d6 c7d6', 'Their pawn on c7 can take your rook on d6, but you can take back.'],
    ['6k1/8/8/8/8/8/r4PPP/6K1 w - - 0 1', 'h2h3 a2a1', 'Their rook on a2 can go to a1 and attack your king.'],
    ['6k1/8/8/8/8/8/r4PPP/6K1 w - - 0 1', 'f2f4 a2a1', 'Their rook on a2 can go to a1 and attack your king.'],
    ['6k1/8/8/8/8/P7/r4PPP/6K1 w - - 0 1', 'a3a4 a2a1', 'Their rook on a2 can answer with checkmate on a1.'],
    ['1r5k/8/8/8/8/r7/8/4K3 w - - 0 1', 'e1e2 b8b2', 'Their rook on b8 can go to b2, and then you can\'t stop checkmate.', -2],
    ['4k3/8/8/8/8/8/p7/4K3 w - - 0 1', 'e1d2 a2a1q', 'Their pawn on a2 can go to a1 and become a queen.'],
    // Pawn for pawn. It costs nothing, and would only sound alarming.
    ['rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'b1c3 d5e4 c3e4', null],
    // The queen may take the pawn, but the rook then has her.
    ['4k3/8/8/8/1q6/8/PP6/1R2K3 w - - 0 1', 'e1d1 b4b2 b1b2', null],
    // The knight is saved, and the pawn it guarded is lost whether or not the line has it taken next.
    ['r3k3/8/8/8/3p4/2N5/P7/4K3 w - - 0 1', 'c3e4 d4d3', 'Their rook on a8 can take your pawn on a2.'],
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
  for (const board of sampled(60, 7)) {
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

test('the oracle knows what a last move took, what the next can take, and what was guarded before', () => {
  const FALSE: [from: string | Board, moves: string, says: string][] = [
    ['rnbqkbnr/ppp2ppp/8/4p3/4P3/8/PPP2PPP/RNBQKBNR w KQkq - 0 4', 'd1d8 e8d8', 'Their king on e8 can take your queen on d8.'],
    ['1q6/5K2/8/2P5/8/8/6k1/8 b - - 0 1', 'b8b7 f7f6', 'Their pawn on c5 can\'t get away. However they answer, you can win it with your next move.'],
    ['8/1p2B1pk/8/p3p2b/P4p2/2r5/3r4/5RK1 b - - 0 1', 'c3g3 g1h1',
      'Their rook on f1 can\'t get away. However they answer, you can win it with your next move.'],
    ['rnb1kb1r/pp5p/8/2p3q1/2N2P2/4P3/PPPK2PP/R1B2B1R w - - 0 1', 'c4d6 f8d6', 'Your knight attacks their king and their bishop on c8 at once. They can\'t save everything.'],
    ['3q2k1/6pp/4p3/p7/Pp3P2/1B1R1P1K/1P5P/2r5 b - - 0 1', 'd8d3 b3e6', 'Your queen attacks their pawn on f3 and their bishop on b3 at once. They can\'t save everything.'],
    [played('e2e4 e7e6 e4e5 d7d5 e5d6'), 'f8d6', 'This takes their pawn on d6 for free.'],
    [played('e2e4 c7c5 c2c3 d7d5 e4e5 f7f5 e5f6'), 'g8f6', 'This takes their pawn on f6 for free.'],
    ['5nk1/N4pp1/7p/8/6P1/PP2rP2/4p2K/4R3 w - - 0 1', 'a3a4', 'You lose something whatever you play, and no other move loses less.'],
    ['4k3/8/8/8/8/7P/1p6/R3K3 w - - 0 1', 'h3h4 b2a1q', 'Their pawn on b2 can take your rook on a1.']
  ];
  FALSE.push(
    // The rook that took back is taken in turn, so nothing was won by it.
    [next('8/8/2k1p1K1/8/4n3/3r2PR/1Q6/8 b - - 0 2', 'd3g3'), 'h3g3 e4g3', 'They have just taken your pawn on g3, and this takes back. Their rook is worth more than your pawn.'],
    [played('e2e4 d7d5'), 'b1c3 d5e4', 'Their pawn on d5 can take your pawn on e4, but you can take back.']);
  for (const [from, moves, says] of FALSE) {
    const position = typeof from === 'string' ? Board.fromFen(from) : from;
    assert.ok(!isTrue(position, lineOf(moves), says), `${position.fen()} ${moves}: ${says}`);
  }
});
