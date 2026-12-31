import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Board, START, moveText, nameOf, parseMove, square} from '../shared/chess/board.ts';
import {search} from '../shared/chess/search.ts';
import {WARN, warningFor, type Warning} from '../shared/chess/warnings.ts';
import {required} from '../shared/guards.ts';
import {isTrueWarning} from './chess-guide-oracle.ts';
import {open} from './chess-page.ts';
import {lineOf, played, sampled} from './chess-positions.ts';
import {browser, kept, stored, table} from './chess-table.ts';

const judged = (board: Board, move: string, nodes = WARN.nodes) => {
  const made = board.clone(); made.make(parseMove(move));
  const [before] = search(board, {nodes}).lines, [after] = search(made, {nodes}).lines; return after ? warningFor(board, parseMove(move), before, after) : null;
};
const from = (fen: string) => Board.fromFen(fen);
const strikes = ({strikes}: Warning) => strikes.map(({from, on}) => nameOf(from) + nameOf(on)).join(' ');

test('it sees a mate coming', () => {
  const found = required(judged(played('f2f3 e7e5'), 'g2g4'), 'a warning'); assert.ok(found.kind === 'mate'); assert.equal(found.in, 1); assert.equal(moveText(found.reply), 'd8h4'); assert.equal(strikes(found), 'd8h4'); assert.deepEqual(found.squares, [square('e1')]);
  assert.equal(found.title, 'Look again before you move that pawn.'); assert.equal(found.text, 'Their queen on d8 could then give checkmate on h4.');
  // Farther off, and only once it is proved.
  const far = required(judged(from('r5rk/p1Qbpp1p/7p/1R6/3qPK2/5P2/6PP/5B1R w - - 8 27'), 'b5a5'), 'a warning'); assert.ok(far.kind === 'mate' && far.in > 1); assert.equal(far.text, 'Their queen on d4 could then go to d2, and you couldn\'t stop checkmate.');
});

test('it sees a queen lost', () => {
  const found = required(judged(played('e2e4 e7e5 d1h5 b8c6'), 'h5f7'), 'a warning'); assert.ok(found.kind === 'loses'); assert.equal(found.piece, 5); assert.equal(moveText(found.reply), 'e8f7'); assert.equal(found.at, square('f7'));
  assert.equal(found.title, 'Look again before you take that pawn.'); assert.equal(found.text, 'It\'s guarded by their king. You\'d win a pawn and lose a queen.');
});

test('it says what the picture says', () => {
  const found = required(judged(played('e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 e8g8'), 'f3e5'), 'a warning');
  assert.equal(found.title, 'Look again before you take that pawn.'); assert.equal(found.text, 'It\'s guarded by the knight on c6 and the pawn on d6. You\'d win a pawn and lose a knight.'); assert.equal(strikes(found), 'c6e5 d6e5'); assert.equal(found.at, square('e5'));
});

test('the piece lost need not be the one that moves', () => {
  const found = required(judged(played('e2e4 e7e5 d1h5 g8f6'), 'a2a3'), 'a warning'); assert.equal(found.text, 'Their knight on f6 could then take your queen on h5. You\'d lose a queen.'); assert.equal(found.title, 'Look again before you move that pawn.'); assert.equal(strikes(found), 'f6h5');
  const moved = required(judged(played('e2e4 e7e5 g1f3 b8c6'), 'f3g5'), 'a warning'); assert.equal(moved.text, 'Their queen on d8 could then take it. You\'d lose a knight.', 'and it is not said to stand where it doesn\'t yet');
  const back = required(judged(played('e2e4 d7d5 b1c3 c8g4'), 'a2a3'), 'a warning'); assert.equal(back.text, 'Their bishop on g4 could then take your queen on d1. Even if you took back, you\'d have given a queen for a bishop.');
});

test('it sees what a reply begins, as well as what it takes', () => {
  const fork = says('r1bk1b1r/ppp2ppp/7n/4p3/Pn6/2N1P3/1PP1BPPP/R1B1K1NR w KQ - 2 8', 'c3a2'); assert.equal(fork.text, 'Their knight on b4 could then take your pawn on c2 and attack your king and your rook on a1 at once. You couldn\'t save everything.'); assert.equal(fork.strikes, 'b4c2 c2e1 c2a1'); assert.equal(fork.at, 'c2');
  assert.equal(says('r2qkb1r/1pp2ppp/p3bn2/3p4/8/2N1PQ2/PPP2PPP/R1B1KB1R w KQkq - 1 9', 'e1e2').text, 'Their bishop on e6 could then go to g4, and you couldn\'t save your queen on f3.');
  assert.equal(says('r1bq1rk1/pp1n1ppp/1bp5/3pp3/1P2PBn1/2PP1N1P/P2NBPP1/R2Q1RK1 w - - 0 11', 'd1e1').text, 'Their knight on g4 could then take your pawn on f2. You\'d lose more than a pawn.');
});

// What it says of a move, which has to be true.
const says = (fen: string, move: string) => {
  const board = from(fen), found = required(judged(board, move), `a warning about ${move}`); assert.ok(isTrueWarning(board, parseMove(move), found), `${move}: ${found.title} ${found.text}`);
  return {text: found.text, strikes: strikes(found), at: nameOf(found.at)};
};

test('it names the piece that is really lost', () => {
  // In each of these another piece could be taken, and taken back for as much.
  assert.deepEqual(says('rnbqk1nr/pppp1p1p/6p1/4b3/4P3/2N5/PPP2PPP/R1BQKBNR w KQkq - 0 5', 'c1g5'), {text: 'Their queen on d8 could then take it. You\'d lose a bishop.', strikes: 'd8g5', at: 'g5'});
  assert.equal(says('r2qkb1r/ppp3pp/2n2p2/4P3/3n4/3B1N2/PPP2PPP/R1BQK2R w KQkq - 3 10', 'd3h7').text, 'It\'s guarded by the rook on h8. You\'d win a pawn and lose a bishop.');
  assert.equal(says('2r2rk1/pp4b1/5p2/3p2pp/3Pb3/2P1BN1P/PP2R1P1/3R2K1 w - - 0 22', 'e3g5').text, 'Their bishop on e4 could then take your knight on f3. You\'d lose more than you could win back.', 'the knight would take back if the bishop went first');
  assert.equal(says('rnb1k2r/p1pp1ppp/4p3/1P6/1b1P4/2N2PP1/PP6/R1BQKBNq w Qkq - 0 9', 'e1d2').text, 'Their queen on h1 could then take your knight on g1. You\'d lose a knight.');
  for (const move of ['f1e2', 'f1h3']) assert.match(says('4k3/3b3p/1pp3n1/3pN3/1b1P2P1/4P3/r6P/3K1B1R w - - 1 23', move).text, /your rook on h1/, move);
  assert.match(says('2kr1r2/p1p3pp/2p1b3/3pP3/3Pn2b/2N4P/PPP2P2/R1B1KBR1 w Q - 0 16', 'a2a4').text, /^Their bishop on h4 could then take your pawn on f2 and attack your king, /);
});

test('the oracle knows a warning about the wrong piece', () => {
  // The swallow has said each of these.
  const F1 = 'Their bishop on e5 could then take your knight on c3. You\'d lose a knight.', E5 = 'Their knight on g6 could then take your knight on e5. You\'d lose a knight.', H1 = '4k3/3b3p/1pp3n1/3pN3/1b1P2P1/4P3/r6P/3K1B1R w - - 1 23';
  for (const [fen, move, reply, doing, text] of [
    ['rnbqk1nr/pppp1p1p/6p1/4b3/4P3/2N5/PPP2PPP/R1BQKBNR w KQkq - 0 5', 'c1g5', 'e5c3', 'move that bishop', F1],
    ['r2qkb1r/ppp3pp/2n2p2/4P3/3n4/3B1N2/PPP2PPP/R1BQK2R w KQkq - 3 10', 'd3h7', 'd4f3', 'take that pawn', 'Their knight on d4 could then take your knight on f3. You\'d win a pawn and lose a knight.'],
    ['2r2rk1/pp4b1/5p2/3p2pp/3Pb3/2P1BN1P/PP2R1P1/3R2K1 w - - 0 22', 'e3g5', 'e4f3', 'take that pawn', 'Their bishop on e4 could then take your knight on f3. You\'d win a pawn and lose a knight.'],
    [H1, 'f1e2', 'g6e5', 'move that bishop', E5], [H1, 'f1h3', 'g6e5', 'move that bishop', E5],
    ['rnb1k2r/p1pp1ppp/4p3/1P6/1b1P4/2N2PP1/PP6/R1BQKBNq w Qkq - 0 9', 'e1d2', 'b4c3', 'move your king', 'Their bishop on b4 could then take your knight on c3. You\'d lose a knight.'],
    ['2kr1r2/p1p3pp/2p1b3/3pP3/3Pn2b/2N4P/PPP2P2/R1B1KBR1 w Q - 0 16', 'a2a4', 'e4c3', 'move that pawn', 'Their knight on e4 could then take your knight on c3. You\'d lose a knight.'],
    ['2R2q2/2Q2pb1/p3pP2/2p3P1/P7/q2PK1p1/5P2/k1nN2B1 w - - 0 1', 'c7c5', 'f8c5', 'take that pawn', 'Their queen on f8 could then take it and attack your king, your rook on c8 and your pawn on g5 at once. You couldn\'t save everything.'],
    ['4kbQ1/p4p1p/3p2p1/8/8/P4q2/1PP1N1PP/R3R1K1 w - - 0 24', 'g8g6', 'f3e3', 'take that pawn', 'Their queen on f3 could then go to e3, and you couldn\'t save that queen.'],
    ['2k5/1pb2p1Q/p5p1/8/8/2Nn4/PP1r1PPP/5K2 w - - 1 29', 'h7f7', 'd2f2', 'take that pawn', 'Their rook on d2 could then take your pawn on f2 and attack your king, that queen and your pawn on b2 at once. You couldn\'t save everything.'],
    ['8/P3RP2/1b3P1k/5prp/p3P3/8/3p3B/1K6 w - - 0 1', 'a7a8q', 'd2d1q', 'move that pawn', 'Their pawn on d2 could then go to d1, and you couldn\'t stop checkmate.']
  ]) {
    const way = parseMove(reply), base = {reply: way, title: `Look again before you ${doing}.`, text, at: way.to, squares: [], strikes: [{from: way.from, on: way.to}]}, board = from(fen);
    assert.equal(isTrueWarning(board, parseMove(move), reply === 'd2d1q' ? {...base, kind: 'mate', in: 2} : {...base, kind: 'loses', piece: 2}), false, text);
  }
});

// In each of these a queen or a rook is simply taken. The swallow has told the lesser loss that comes last.
const GREATER: readonly [fen: string, move: string, told: string, reply: string, doing: string, lesser: string][] = [
  ['rnbq1bnr/ppppk3/5ppp/4p2Q/1P6/2N1P2N/P1PP1PPP/R1B1KB1R w KQ - 0 6', 'h3f4', 'Their pawn on g6 could then take your queen on h5.', 'e5f4', 'move that knight', 'Their pawn on e5 could then take it. Even if you took back, you\'d have given a knight for a pawn.'],
  ['1n2k1nr/1B5p/2p1b2b/2Pp4/6p1/4R3/2Q2P1P/1N2K1NR w Kk - 1 16', 'c2c4', 'Their pawn on d5 could then take it.', 'h6e3', 'move that queen', 'Their bishop on h6 could then take your rook on e3. Even if you took back, you\'d have given a rook for a bishop.'],
  ['r1r4Q/2pn1pp1/1p1kp3/6B1/8/P2B3P/P1P2PP1/1R3RK1 w - - 7 24', 'g5f6', 'Their rook on c8 could then take your queen on h8.', 'g7f6', 'move that bishop', 'Their pawn on g7 could then take it. You\'d lose a bishop.'],
  ['r1bqk2r/pp1p2pp/2n1p3/4Np2/1b1Pn3/1PN1P3/1BP2PPP/R2QKBR1 w Qkq - 3 10', 'a1a7', 'It\'s guarded by the knight on c6 and the rook on a8.', 'b4c3', 'take that pawn', 'Their bishop on b4 could then take your knight on c3. You\'d win a pawn and lose a knight.'],
  ['3rr1k1/1pp2pp1/1n1b2bp/1P1p4/3p4/p1N1PN1q/P1PBBP2/1RQ1R1K1 w - - 0 24', 'b1b2', 'Their pawn on a3 could then take it.', 'd4c3', 'move that rook', 'Their pawn on d4 could then take your knight on c3. Even if you took back, you\'d have given a knight for a pawn.'],
  ['r4rk1/p4ppp/1p1B1b2/P1pb4/4p3/1N2P3/P2P1PPP/R3KB1R w KQ - 1 19', 'b3c5', 'Their bishop on f6 could then take your rook on a1.', 'b6c5', 'take that pawn', 'It\'s guarded by the pawn on b6. Even if you took back, you\'d have given a knight for a pawn and a pawn.'],
  ['rnb1k1n1/1ppp2pr/4P3/p4p2/8/2N1b3/PPP2PP1/R1BQKBN1 w Qq - 0 9', 'd1d6', 'Their pawn on c7 could then take it.', 'e3f2', 'move that queen', 'Their bishop on e3 could then take your pawn on f2. You\'d lose more than a pawn.']
];

test('the greatest loss is the one told', () => {
  for (const [fen, move, told] of GREATER) assert.equal(says(fen, move).text.split(/(?<=\.) /)[0], told, move);
});

test('the oracle knows a greater loss that is passed over', () => {
  for (const [fen, move, , reply, doing, text] of GREATER) {
    const way = parseMove(reply); assert.equal(isTrueWarning(from(fen), parseMove(move), {kind: 'loses', piece: 3, reply: way, title: `Look again before you ${doing}.`, text, at: way.to, squares: [], strikes: [{from: way.from, on: way.to}]}), false, text);
  }
});

test('a queen is lost though a pawn is won back', () => {
  assert.equal(says('r2qkb1r/1p3ppp/1nn5/2p1P1P1/1p4N1/3P4/P1PNp2P/R1BQ1RK1 w kq - 0 15', 'g4e3').text, 'Their pawn on e2 could then take your queen on d1 and become a queen. You\'d lose a queen.');
  assert.equal(says('rnbqkbnr/p1pppppp/8/1p6/2P5/8/PP1PPPPP/RNBQKBNR w KQkq b6 0 2', 'd1a4').text, 'Their pawn on b5 could then take it. You\'d lose a queen.');
});

test('an attack on several pieces is not what matters if the attacker is simply taken', () => {
  assert.equal(says('rnbq1rk1/p1p2ppp/1p1ppn2/4N3/Pb6/2NPB3/1PP1PPPP/R2QKB1R w KQ - 0 7', 'h2h3').text, 'Their pawn on d6 could then take your knight on e5. You\'d lose a knight.', 'and not the bishop, by taking on c3');
});

test('the simplest of two equal losses is the one told', () => {
  // The knight could win a rook too, by attacking it and the king, and the search likes that better.
  assert.equal(says('1k1rr3/ppp2pp1/8/7p/3bnN1P/8/PP1B2P1/2RR3K w - - 0 21', 'c1c6').text, 'Their pawn on b7 could then take it. You\'d lose a rook.');
});

test('no word could mean another piece', () => {
  assert.match(says('2R2q2/2Q2pb1/p3pP2/2p3P1/P7/q2PK1p1/5P2/k1nN2B1 w - - 0 1', 'c7c5').text, /^Their queen on (f8|a3) could then take your queen/, 'after "that pawn", "it" would be the pawn');
  assert.equal(says('4kbQ1/p4p1p/3p2p1/8/8/P4q2/1PP1N1PP/R3R1K1 w - - 0 24', 'g8g6').text, 'Their queen on f3 could then go to e3, and you couldn\'t save your queen.');
  assert.match(says('2k5/1pb2p1Q/p5p1/8/8/2Nn4/PP1r1PPP/5K2 w - - 1 29', 'h7f7').text, /attack your king, your queen and your pawn on b2 at once/);
});

test('the rook that castles is named without a square, and shown where it still stands', () => {
  const board = from('5nk1/5pp1/5r1p/3n4/2Q2P2/4B2P/1P6/R3K2R w KQ - 0 1');
  for (const [move, home, goes] of [['e1g1', 'h1', 'e3f1'], ['e1c1', 'a1', 'e3d1']]) {
    const found = required(judged(board, move), move); assert.match(found.text, /attack your queen on c4 and your castled rook at once/); assert.deepEqual(found.squares.map(nameOf), ['c4', home]); assert.ok(strikes(found).includes(goes)); assert.ok(isTrueWarning(board, parseMove(move), found));
  }
});

test('it tells the reply that is expected, if that is enough', () => {
  // Here nothing the likely reply does can be proved. The pawn could take the knight, but would lose by it, so that is no danger.
  assert.equal(judged(from('r1bqkb1r/pp1n1ppp/2p5/3p4/2BQN2P/5N2/PPP2PP1/R1B1K2R w KQkq - 0 9'), 'c2c3'), null);
  // One that does harm is told, though the search would play something else.
  assert.equal(says('rn1qkb1r/pp2pppp/5n2/8/3pp1B1/2N5/PPPP1PPP/R1BQK2R w KQkq - 0 7', 'a2a4').text, 'Their pawn on d4 could then take your knight on c3. Even if you took back, you\'d have given a knight for a pawn.');
  assert.equal(says('8/P3RP2/1b3P1k/5prp/p3P3/8/3p3B/1K6 w - - 0 1', 'a7a8q').text, 'Their pawn on d2 could then go to d1 and become a queen, and you couldn\'t stop checkmate.');
});

test('a pawn alone is not worth a warning', () => {
  assert.equal(says('r1b1kb1r/pp3ppp/1qn1pn2/3p4/8/3P1NP1/PPP1PPBP/RN1QK2R w KQkq - 2 7', 'g3g4').text, 'Their knight on f6 could then take it. You\'d lose more than a pawn.');
});

test('it lets good moves pass', () => {
  assert.equal(judged(from(START), 'e2e4'), null);
  assert.equal(judged(played('d2d4 d7d6 e2e4 e7e5 d4e5 d6e5'), 'd1d8'), null, 'an even swap of queens');
  assert.equal(judged(from('5r1k/6pp/7N/8/8/1Q6/8/6K1 w - - 0 1'), 'b3g8'), null, 'a queen given up to mate');
  assert.equal(judged(played('e2e4 e7e5 g1f3 d7d6 f1c4 c8g4 b1c3 h7h6'), 'f3e5'), null, 'or left to be taken, where taking it loses');
  assert.equal(judged(from('4k3/8/8/3q4/8/1N6/8/r2qK3 w - - 0 1'), 'e1d1'), null, 'the only move there is');
  const hopeless = from('3qk3/8/8/2r5/8/1N6/8/4K3 w - - 0 1'); assert.ok(search(hopeless, {nodes: WARN.nodes}).lines[0].score < WARN.lost); assert.equal(judged(hopeless, 'b3a5'), null, 'there is nothing left to save');
  assert.equal(judged(from('k7/8/1K6/8/8/8/8/7R w - - 0 1'), 'h1h2'), null, 'a win that is only missed');
  // The lines are given here, so that these don't hang on how far a search gets.
  const won = from('3Bb3/7k/3Q2p1/5p2/3N1P2/4r2P/6KP/2R5 w - - 5 38'), rook = lineOf('e3e6 d4e6', {score: -1338}); assert.equal(warningFor(won, parseMove('d6e6'), lineOf('c1c7 h7g8', {score: 29989, mate: 6}), rook), null, 'a mate that is missed, with the game as much won as before');
  assert.equal(warningFor(won, parseMove('d6e6'), lineOf('d6f6', {score: 2200}), rook)?.kind, 'loses');
  const lost = from('5b1r/1p3kpp/4N3/3rnp2/4p3/P7/1PP2PPP/R2K3R w - - 1 16'), knight = lineOf('f7e6 a1d1', {score: 723}); assert.equal(warningFor(lost, parseMove('d1e1'), lineOf('d1e2 f7e6', {score: -678}), knight), null, 'a knight that is lost whatever is played');
  assert.equal(warningFor(lost, parseMove('d1e1'), lineOf('d1e2', {score: -300}), knight)?.kind, 'loses');
  assert.equal(judged(from('1r5k/8/8/8/8/8/r7/6K1 w - - 0 1'), 'g1f1'), null, 'a mate that every move allows');
  assert.equal(warningFor(from('1r5k/8/8/8/8/8/r7/6K1 w - - 0 1'), parseMove('g1f1'), lineOf('g1h1'), lineOf('b8b1', {score: 29999, mate: 1})), null, 'even if the search has missed it');
  const only = from('4k3/8/8/8/8/8/PN6/K6r w - - 0 1'); assert.equal(only.moves().length, 1); assert.equal(warningFor(only, parseMove('b2d1'), lineOf('b2d1', {score: 0}), lineOf('h1d1', {score: 800})), null, 'the only move, though it loses a knight');
});

test('every warning is true', () => {
  let seed = 41, warned = 0; const lot = (length: number) => { seed = seed * 48271 % 2147483647; return seed % length; }, wrong: string[] = [];
  const boards = sampled(640, 77).filter(({turn}) => !turn).slice(0, 300); assert.equal(boards.length, 300);
  for (const board of boards) {
    const moves = board.moves(), move = moves[lot(moves.length)], before = board.fen(), found = judged(board, moveText(move), 6000); assert.equal(board.fen(), before);
    if (!found) continue; warned++; if (!isTrueWarning(board, move, found)) wrong.push(`${board.fen()} ${moveText(move)}: ${found.title} ${found.text}`);
    assert.doesNotMatch(found.title + found.text, /mistake|blunder|bad|wrong|careful|oops|!/i);
  }
  assert.deepEqual(wrong, []); assert.ok(warned > 30, `${warned}`);
});

// ——— In a game ———

const FOOL = 'f2f3 e7e5', NUISANCE: Warning = {kind: 'loses', piece: 3, reply: parseMove('d8g5'), title: 'Look again.', text: 'It could be taken.', at: square('g5'), squares: [], strikes: [{from: square('d8'), on: square('g5')}]};
const begun = (moves = FOOL, over: Partial<Parameters<typeof kept>[1]> = {}, more: Partial<Parameters<typeof table>[0]> = {}) => {
  const it = table({storage: browser(kept(moves, {warnings: true, ...over})), slow: true, ...more}); it.play.carryOn(); it.said.length = 0; return it;
};
type Table = ReturnType<typeof begun>;
const warned = async (it: Table, move = 'g2g4') => { it.move(move); await it.crew.tell(); await it.wait(50); assert.equal(it.play.phase, 'warned'); return required(it.play.warning, 'a warning'); };

test('a serious mistake is held up until it is answered', async () => {
  const it = begun(), {play, crew} = it; it.move('g2g4'); assert.equal(play.phase, 'checking'); assert.deepEqual(crew.wondered, [{what: 'warn', moves: FOOL, move: 'g2g4'}]); assert.deepEqual(play.trying, {from: square('g2'), to: square('g4')}); assert.equal(it.moves, FOOL);
  await crew.tell(); await it.wait(50); assert.equal(play.phase, 'warned'); assert.equal(play.warning?.kind, 'mate'); assert.equal(play.trying, null); assert.deepEqual(it.cues, ['chirp']); assert.equal(play.saying?.label, 'Watching over you'); assert.equal(play.saying?.arrow && moveText(play.saying.arrow), 'g2g4'); assert.equal(stored(it.storage).game.moves.length, 2); assert.equal(crew.asked.length, 0);
  // Nothing on the board answers it.
  it.tap('e2', 'g4', null); it.move('e2e4'); play.playHint(); play.hush(); void play.ask('hint'); play.point(); await it.wait(3000); assert.equal(play.phase, 'warned'); assert.equal(it.moves, FOOL); assert.ok(play.saying);
  play.answerWarning('anyway'); assert.equal(it.moves, `${FOOL} g2g4`); assert.equal(play.phase, 'thinking'); assert.equal(play.warning, null); assert.equal(play.saying, null); assert.equal(crew.asked.length, 1); play.answerWarning('anyway'); play.answerWarning('back'); assert.equal(play.moves.length, 3);
});

test('it warns once per move', async () => {
  const it = begun(), {play, crew} = it; await warned(it); play.answerWarning('back'); assert.equal(play.phase, 'yours'); assert.equal(play.warning, null); assert.equal(play.saying, null); assert.equal(it.moves, FOOL); assert.deepEqual(it.said, ['Taken back. Your move.']);
  await warned(it); play.answerWarning('back'); it.move('e2e4'); assert.equal(crew.wondered.at(-1)?.move, 'e2e4'); await crew.tell(); await it.wait(50); assert.equal(it.moves, `${FOOL} e2e4`, 'another move is judged afresh'); assert.equal(crew.wondered.length, 3);
});

test('without warnings nothing is asked, and nothing waits', () => {
  const it = begun(FOOL, {warnings: false}); it.move('g2g4'); assert.equal(it.play.phase, 'thinking'); assert.equal(it.moves, `${FOOL} g2g4`); assert.equal(it.crew.wondered.length, 0); assert.deepEqual(it.phases.filter(phase => phase === 'checking'), []);
});

test('some moves are not looked over', async () => {
  // Shown by the swallow at that moment, whether played for them or by hand.
  for (const by of ['button', 'hand'] as const) {
    const it = begun(), {play, crew} = it, move = parseMove('g2g4'); void play.ask('hint'); await crew.tell({nudge: 'Look.', look: {square: move.from, reach: [move.to], text: 'Look.'}, move: {move, reason: 'A reason.', caution: null, next: [], attacks: []}});
    it.play.nextStep(); play.nextStep(); if (by === 'button') play.playHint(); else it.move('g2g4'); assert.equal(it.moves, `${FOOL} g2g4`, by); assert.equal(crew.wondered.length, 1);
    // Taken back, it isn't being shown any more.
    play.takeBack(); it.move('g2g4'); assert.equal(play.phase, 'checking');
  }
  const mate = begun('e2e4 e7e5 d1h5 b8c6 f1c4 g8f6'); mate.move('h5f7'); assert.equal(mate.play.phase, 'over', 'the game ends with it'); assert.equal(mate.crew.wondered.length, 0);
  const only = begun('c2c4 e7e5 f2f3 d8h4'); assert.equal(only.play.board.moves().length, 1); const [{from, to}] = only.play.board.moves(); only.play.tryMove(from, to); assert.equal(only.play.phase, 'thinking', 'there is no other');
});

test('a pawn says what it becomes, and then the move is looked over', async () => {
  const it = begun('a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 g7g6'), {play, crew} = it; it.move('b7a8'); assert.equal(play.phase, 'promoting'); assert.equal(crew.wondered.length, 0); play.promote(2); assert.equal(play.phase, 'checking'); assert.equal(crew.wondered.at(-1)?.move, 'b7a8n'); assert.deepEqual(play.trying, {from: square('b7'), to: square('a8')});
  await crew.tell(NUISANCE); await it.wait(50); play.answerWarning('anyway'); assert.equal(it.moves.slice(-5), 'b7a8n');
});

test('it never holds up the game', async () => {
  const it = begun('e2e4 e7e5', {}, {replies: 'b8c6'}), {play, crew} = it; let late = (_: unknown) => {}; crew.engine.warn = () => new Promise(resolve => { late = found => resolve(found as never); });
  it.move('g1f3'); await it.wait(950); assert.equal(play.phase, 'checking'); await it.wait(50); assert.equal(play.phase, 'thinking'); assert.equal(it.moves, 'e2e4 e7e5 g1f3'); assert.equal(crew.asked.length, 1); assert.equal(it.lost.length, 0);
  late(NUISANCE); await it.wait(100); assert.equal(play.phase, 'thinking'); assert.equal(play.warning, null); assert.equal(play.saying, null); assert.ok(crew.waiting, 'and the reply is still on its way'); crew.answer(); await it.wait(4000); assert.equal(it.moves, 'e2e4 e7e5 g1f3 b8c6'); assert.ok(!it.cues.includes('chirp'));
});

test('an engine that fails holds up nothing either', async () => {
  const it = begun('e2e4 e7e5', {}, {replies: 'b8c6'}), {play, crew} = it, error = new Error('the engine stopped working'); it.move('g1f3'); crew.fail(error); await it.wait(50); assert.equal(it.moves, 'e2e4 e7e5 g1f3'); assert.equal(play.phase, 'thinking'); assert.deepEqual(it.lost, [error]); assert.equal(it.failures.length, 0); crew.answer(); await it.wait(4000); assert.equal(it.moves, 'e2e4 e7e5 g1f3 b8c6');
});

test('nothing is played or shown on hold, and that time is not counted', async () => {
  for (const what of ['a warning', 'nothing', 'no answer'] as const) {
    const it = begun(), {play, crew} = it; it.move('g2g4'); await it.wait(400); play.hold('hidden', true); if (what !== 'no answer') await crew.tell(what === 'nothing' ? null : undefined); await it.wait(5000); it.sleep(60_000); assert.equal(play.phase, 'checking', what); assert.equal(play.warning, null); assert.equal(it.moves, FOOL); assert.deepEqual(it.cues, []);
    play.hold('hidden', false); await it.wait(50); if (what === 'no answer') { assert.equal(play.phase, 'checking'); await it.wait(500); assert.equal(play.phase, 'checking'); await it.wait(100); } assert.equal(play.phase, what === 'a warning' ? 'warned' : 'thinking', what);
  }
  const it = begun(); await warned(it); it.play.hold('page', true); it.play.answerWarning('anyway'); assert.equal(it.moves, FOOL); it.play.hold('page', false); it.play.answerWarning('anyway'); assert.equal(it.play.moves.length, 3);
});

test('reading a warning costs time and checking doesn\'t', async () => {
  const it = begun(FOOL, {minutes: 10, left: [600_000, 500_000]}), {play, crew} = it; await it.wait(1000); it.move('g2g4'); await it.wait(800); assert.deepEqual(play.kept?.left, [599_000, 500_000]); await crew.tell(); await it.wait(50); assert.equal(play.phase, 'warned'); assert.deepEqual(play.kept?.left, [599_000, 500_000]);
  await it.wait(2000); assert.deepEqual(play.kept?.left, [597_000, 500_000]); play.hold('page', true); await it.wait(2000); assert.deepEqual(play.kept?.left, [597_000, 500_000]); play.hold('page', false); play.answerWarning('back'); await it.wait(1000); assert.deepEqual(play.kept?.left, [596_000, 500_000]);
});

test('whatever ends the check or the warning ends it cleanly', async () => {
  const further = (it: Table) => { required(it.storage, 'storage').setItem('a-view:chess:celestial', required(browser(kept(`${FOOL} e2e4 b8c6`, {warnings: true}), 9).getItem('a-view:chess:celestial'), 'a record')); it.play.lookAgain(); };
  const ends: Record<string, [act: (it: Table) => void | Promise<void>, phase: string, moves?: string]> = {
    leaving: [it => it.play.leave(), 'setup'], 'taking back': [it => it.play.takeBack(), 'yours'], resigning: [it => it.play.resign(), 'over'], 'another tab': [further, 'yours', `${FOOL} e2e4 b8c6`], 'a new game': [it => it.play.begin({opponent: 'cook', minutes: 0, warnings: false}), 'yours', ''], 'the visit': [it => it.play.dispose(), '']
  };
  for (const when of ['checking', 'warned'] as const) for (const [name, [act, phase, moves = FOOL]] of Object.entries(ends)) {
    const it = begun(), {play, crew} = it, about = `${name} while ${when}`; if (when === 'warned') await warned(it); else it.move('g2g4'); await act(it);
    if (phase) assert.equal(play.phase, phase, about); assert.equal(play.trying, null, about); assert.equal(play.warning, null, about); assert.equal(play.saying, null, about); assert.equal(stored(it.storage).game.moves.map(moveText).join(' '), moves, about);
    if (when === 'checking') await crew.tell(); await it.wait(2000); if (name !== 'the visit') assert.equal(it.moves, moves, about); assert.equal(play.warning, null, about); assert.equal(it.lost.length, 0, about); assert.equal(it.failures.length, 0, about);
  }
  // The time that runs out can only be read away: none is taken for the check.
  const late = begun(FOOL, {minutes: 10, left: [1500, 600_000]}); await warned(late); await late.wait(2000); assert.equal(late.play.phase, 'over'); assert.equal(late.play.warning, null); assert.equal(late.play.saying, null); late.play.answerWarning('anyway'); assert.equal(late.moves, FOOL);
});

test('a reload while warned finds the game before the move', async () => {
  for (const when of ['checking', 'warned'] as const) { const it = begun(); if (when === 'warned') await warned(it); else it.move('g2g4'); const again = table({storage: it.storage, slow: true}); again.play.carryOn(); assert.equal(again.moves, FOOL); assert.equal(again.play.phase, 'yours'); assert.equal(again.play.warning, null); }
});

test('how much it speaks up can be changed at any time', async () => {
  const it = begun('e2e4 e7e5', {warnings: false}), {play} = it; play.setWarnings(true); assert.equal(stored(it.storage).warnings, true); it.move('g1f3'); assert.equal(play.phase, 'checking'); play.takeBack(); play.setWarnings(false); it.move('g1f3'); assert.equal(play.phase, 'thinking'); assert.equal(play.suggested.warnings, false);
  const other = begun(); await warned(other); other.play.setWarnings(false); assert.equal(other.play.phase, 'warned', 'the one that is there still has to be answered'); assert.equal(stored(other.storage).warnings, false); other.play.answerWarning('back'); other.move('g2g4'); assert.equal(other.play.phase, 'thinking');
  // In the middle of a reply it costs dark nothing it hasn't yet used.
  const timed = begun('e2e4 e7e5', {warnings: false, minutes: 10, left: [600_000, 600_000]}); timed.move('g1f3'); await timed.wait(1000); timed.play.setWarnings(true); assert.deepEqual(stored(timed.storage).left, [600_000, 600_000]);
});

test('a piece tapped while the move is looked over is chosen once dark has moved', async () => {
  const it = begun('e2e4 e7e5', {}, {replies: 'b8c6'}); it.move('g1f3'); it.tap('d2'); await it.crew.tell(null); await it.wait(50); assert.equal(it.play.phase, 'thinking'); it.crew.answer(); await it.wait(4000); assert.equal(it.play.selected, square('d2'));
  const back = begun(); back.move('g2g4'); back.tap('d2'); await back.crew.tell(); await back.wait(50); back.play.answerWarning('back'); assert.equal(back.play.selected, null);
});

// ——— The panel ———

const at = (p: ReturnType<typeof open>) => p.page.activeElement === p.surface ? 'the board' : p.page.activeElement?.textContent;
const page = (moves = FOOL, over: Partial<Parameters<typeof kept>[1]> = {}) => { const p = open(kept(moves, {warnings: true, ...over})); p.play.carryOn(); p.surface.focus(); return p; };
const warn = async (p: ReturnType<typeof open>) => { p.it.move('g2g4'); await p.it.crew.tell(); await p.it.wait(50); assert.equal(p.play.phase, 'warned'); };
const speaks = (p: ReturnType<typeof open>) => p.all(node => Reflect.get(node, 'type') === 'radio' && /speak/.test(String(Reflect.get(node, 'name'))));
const ticked = (p: ReturnType<typeof open>) => speaks(p).filter(node => Reflect.get(node, 'checked') === true).map(node => Reflect.get(node, 'value'));

test('the focus goes to the warning and back to the board', async () => {
  for (const [answer, moves] of [['Take it back', 2], ['Play it anyway', 3]] as const) {
    const p = page(); await warn(p); assert.equal(at(p), 'Take it back'); assert.deepEqual(p.buttons().slice(-2), ['Take it back', 'Play it anyway']); assert.match(p.text(), /Watching over you.*Look again before you move that pawn\..*could then give checkmate on h4\./);
    assert.ok(!p.buttons().includes('Ask the swallow')); p.press(answer, 0); assert.equal(at(p), 'the board'); assert.equal(p.play.moves.length, moves);
  }
  // The key that made the move is still down.
  const p = page(); await warn(p); const key = Object.assign(new Event('keydown', {cancelable: true}), {key: 'Enter', repeat: true}); p.find('Take it back').dispatchEvent(key); assert.equal(key.defaultPrevented, true);
  // Or somebody has clicked beside the panel, so that nothing has the focus.
  const away = page(); await warn(away); away.page.activeElement = null; assert.equal(away.panel.back(), true); assert.equal(at(away), 'the board');
  // Escape takes it back, whatever else is open.
  p.play.setWarnings(true); assert.equal(p.panel.back(), true); assert.equal(p.play.phase, 'yours'); assert.equal(p.play.moves.length, 2); assert.equal(at(p), 'the board'); p.it.move('g2g4'); assert.equal(p.panel.back(), true, 'and so it does while the move is looked over'); assert.equal(p.play.phase, 'yours'); assert.equal(p.panel.back(), false);
});

test('a double tap on what a pawn becomes does not answer the warning', async () => {
  const p = page('a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 g7g6'); p.it.move('b7a8'); p.press('Queen'); await p.it.crew.tell(NUISANCE); await p.it.wait(50); assert.equal(p.play.phase, 'warned');
  // A second tap of a finger counts as a first one in some browsers.
  p.press('Play it anyway', 2); p.press('Play it anyway', 1); p.press('Take it back', 1); assert.equal(p.play.phase, 'warned'); await new Promise(resolve => { setTimeout(resolve, 400); }); p.press('Play it anyway'); assert.equal(p.play.moves.length, 9);
});

test('a double tap on "Play it anyway" does not press what comes next there', async () => {
  // Without a clock, that may be "Take back".
  const p = page(); await warn(p); p.press('Play it anyway'); assert.equal(p.play.moves.length, 3); p.press('Take back'); assert.equal(p.play.moves.length, 3); await new Promise(resolve => { setTimeout(resolve, 400); });
  p.press('Take back'); assert.ok(p.play.moves.length < 3);
});

test('how much it should speak up is asked where it matters', async () => {
  const p = open(); assert.deepEqual(ticked(p), ['asked']); assert.match(p.text(), /How much should the swallow speak up\?.*Only when I ask.*Also before a serious mistake/); required(speaks(p)[1], 'a choice').dispatchEvent(new Event('change')); p.press('Begin'); assert.equal(p.play.kept?.warnings, true); assert.equal(speaks(p).length, 0, 'and not beside the game');
  p.press('Ask the swallow'); assert.match(p.text(), /How much should it speak up\?/); assert.deepEqual(ticked(p), ['warned']); speaks(p)[0].dispatchEvent(new Event('change')); assert.equal(p.play.kept?.warnings, false); assert.deepEqual(ticked(p), ['asked']); assert.ok(p.buttons().includes('What should I play?'), 'the list stays open');
  const q = page(); await warn(q); assert.deepEqual(ticked(q), ['warned']); speaks(q)[0].dispatchEvent(new Event('change')); assert.equal(q.play.phase, 'warned'); assert.deepEqual(ticked(q), ['asked']); q.press('Take it back'); assert.equal(q.play.suggested.warnings, false);
});

test('nothing flickers while a move is looked over', () => {
  const p = page(), before = p.buttons(), title = p.title(); p.it.move('g2g4'); assert.equal(p.play.phase, 'checking'); assert.deepEqual(p.buttons(), before); assert.equal(p.title(), title); assert.equal(Reflect.get(p.find('Ask the swallow'), 'disabled'), true); assert.equal(at(p), 'the board');
});
