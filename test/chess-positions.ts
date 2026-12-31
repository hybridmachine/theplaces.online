// Positions, lines and games for the tests of what the swallow says.
import {Board, DARK, KING, LIGHT, PAWN, START, moveText, parseMove} from '../shared/chess/board.ts';
import type {Fact} from '../shared/chess/facts.ts';
import {canEverWin} from '../shared/chess/game.ts';
import {OPPONENTS, consider} from '../shared/chess/opponents.ts';
import type {Line} from '../shared/chess/search.ts';

export const lineOf = (moves: string, more: Partial<Line> = {}): Line => ({moves: moves.split(' ').map(parseMove), score: 0, mate: null, ...more});
export const played = (moves: string) => {
  const board = Board.fromFen(START);
  for (const move of moves.split(' ')) board.make(parseMove(move));
  return board;
};
// The same from a position with one move played on, so that the board remembers it.
export const next = (from: string, move: string) => {
  const board = Board.fromFen(from);
  board.make(parseMove(move));
  return board;
};
export const told = (board: Board, line: Line) => `${board.fen()} | ${line.moves.map(moveText).join(' ')}`;

const phaseOf = (board: Board, plies: number) => {
  const men = Array.from({length: 64}, (_, at) => board.at(at)).filter(piece => piece && piece.kind !== PAWN && piece.kind !== KING).length;
  return men <= 6 ? 'ending' : plies < 20 ? 'opening' : 'middle';
};

// Positions from games between all of the crew, strong against weak included, with as many from each part of the game.
export const sampled = (count: number, seed: number) => {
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

// A position, a line, the kind of reason to be found and what is said about it.
export const FOUND: [kind: Fact['kind'], board: string | Board, line: string, says: string, mate?: number][] = [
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
  ['skewer', '8/8/8/q2k4/8/8/8/6KR w - - 0 1', 'h1h5 d5c4 h5a5', 'Your rook attacks their king. When their king moves away, you can take their queen on a5 behind it.'],
  ['pin', '3qk3/8/5n2/8/7P/8/3B2K1/8 w - - 0 1', 'd2g5',
    'Your bishop attacks their knight on f6. If their knight moves away, you can take their queen on d8 behind it.'],
  ['pin', '4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1', 'f1b5', 'Your bishop attacks their knight on c6, which can\'t move: their king is behind it.'],
  ['pin', '4k3/8/8/4r3/8/8/3K4/R7 w - - 0 1', 'a1e1', 'Your rook attacks their rook on e5, which can\'t leave that line: their king is behind it.'],
  ['discovers', '4q1k1/8/8/8/4B3/8/8/4R1K1 w - - 0 1', 'e4d5 g8h7 e1e8', 'This uncovers your rook on e1, which now attacks their queen on e8.'],
  ['threatens', '4k2r/7p/8/6B1/8/8/8/4K3 b - - 0 1', 'h7h6', 'Your pawn attacks their bishop on g5, and threatens to win it.'],
  ['castles', 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B5/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 5', 'e1g1',
    'Castling tucks your king behind its pawns and brings your rook towards the middle.'],
  ['castles', 'r3k3/p7/8/8/8/8/P7/4K2R w K - 0 1', 'e1g1', 'Castling takes your king to the side and brings your rook towards the middle.'],
  ['trades-ahead', '3rk3/8/8/8/8/8/3R1N2/4K3 w - - 0 1', 'd2d8 e8d8', 'You are ahead, so swapping rooks makes your lead count for more.'],
  ['trades-ahead', '3bk3/8/4N3/8/8/8/6P1/R3K3 w - - 0 1', 'e6d8 e8d8',
    'You are ahead, so swapping your knight for their bishop makes your lead count for more.'],
  ['passed-pawn', '4k3/8/8/8/3P4/3K4/8/8 w - - 0 1', 'd4d5',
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
