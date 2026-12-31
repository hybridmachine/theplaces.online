import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Board, START, nameOf, parseMove, square} from '../shared/chess/board.ts';
import type {Square} from '../shared/chess/board.ts';
import {whyNot} from '../shared/chess/game.ts';
import {GENTLE_START, HINT_NODES, TERMS, explainPiece, explainRefusal, hintFrom, termsIn, threatFrom} from '../shared/chess/guide.ts';
import {PIECE_NAMES, inWords} from '../shared/chess/notation.ts';
import {NO_REASON, cautionFor, reasonFor} from '../shared/chess/reasons.ts';
import {search} from '../shared/chess/search.ts';
import {required} from '../shared/guards.ts';
import type {Line} from '../shared/chess/search.ts';
import {bears, isTrue} from './chess-oracle.ts';
import {canMateNow, isTrueNudge, isTruePiece, isTrueRefusal, isTrueThreat, threatened} from './chess-guide-oracle.ts';
import {FOUND, lineOf, played, sampled, told} from './chess-positions.ts';

const boardOf = (from: string | Board) => typeof from === 'string' ? Board.fromFen(from) : from;
// What dark would do if light passed.
const askDark = (board: Board) => {
  const {lines} = board.inCheck() ? {lines: []} : (() => { const passed = board.clone(); passed.pass(); return search(passed, {nodes: 3000, lines: 1}); })();
  return threatFrom(board, lines);
};
const heard = new Set<string>();
const hear = <T extends string | null>(text: T): T => { if (text) heard.add(text); return text; };

// The same kinds of fact in the same order as the reasons. Each is as true, but gives nothing away.
const NUDGES: Record<string, string | RegExp> = {
  'stops-mate': 'They are ready to give checkmate on their next move. Find the piece that would do it, and stop it.',
  promotes: 'One of your pawns is one step from the far side of the board, where it becomes a stronger piece.',
  fork: 'One of your moves attacks more than one of their pieces at once, and they can\'t save everything.',
  skewer: 'Two of their pieces stand in line, one behind the other. Look for a way to attack the one in front.',
  pin: 'Two of their pieces stand in line, one behind the other. Look for a way to attack the one in front.',
  discovers: 'Something of your own stands in the way of your rook on e1. What could it attack without that?',
  threatens: 'One of your moves would threaten to win something of theirs. What could you attack?',
  castles: 'Your king and one of your rooks are still where they started. There is something they can do together.',
  'trades-ahead': 'You are ahead, so an even swap helps you. Can you find one?',
  'passed-pawn': 'Look at your pawns. One of them can get to where no enemy pawn stands in its way.',
  centre: 'One of your pawns could stand in the middle of the board. Which one?',
  develops: 'Your knight on b1, your bishop on c1, your bishop on f1 and your knight on g1 are still on their starting squares. Which could do more elsewhere?',
  'open-file': 'One of your rooks shares its column with a pawn of your own. Is there a column without one?',
  'loses-anyway': 'You lose something whatever you play. What matters most to you?',
  'swaps-well': 'There is a swap here that leaves you better off. Count what each side would take.',
  swaps: 'You can make an even swap here: something of yours for something of theirs worth the same.',
  'wins-soon': 'You can make sure of winning something on your next move. Which of theirs has nowhere safe to go?',
  'queens-soon': 'You can make sure that a pawn becomes a queen on your next move. What does it need first?',
  frees: 'Your bishop on f1 has nowhere to go yet. What is in its way?',
  'king-walks': 'With so few pieces left, your king can come out and help. Where is it needed?',
  mate: /^You can give checkmate (right now|within (two|four) moves, however they answer)\. /, falls: /^Whatever you play, they can give checkmate /, only: /^(You have only one move|Be careful) here/,
  wins: /^Something of theirs can be taken, and /, takes: /^(Something of theirs can be taken, and |They have just taken your )/, saves: /^(They are (threatening|ready) to |Your king is attacked)/, 'stops-loss': /^They are (threatening|ready) to .* How could you look after it\?$/
};
const givesAway = (board: Board, {moves: [move]}: Line, nudge: string) =>
  nudge.includes(nameOf(move.to)) || nudge.includes(inWords(board, move)) || nudge.includes(nameOf(move.from)) && !/ are still on their starting squares/.test(nudge);

test('a nudge has words for every kind of fact, and gives nothing away', () => {
  const seen = new Set<string>();
  const more: typeof FOUND = [['loses-anyway', 'r5b1/1Q3k2/8/p7/8/P7/1PPP2PP/R1B3K1 b - - 0 28', 'f7g6 b7a8 g6g7 d2d3', ''],
    ['wins-soon', '8/6k1/R5P1/8/4P3/6K1/7p/8 w - - 0 41', 'g3g2 h2h1q g2h1 g7h6 h1g2', '']];
  for (const [kind, from, moves, , mate = null] of [...FOUND, ...more]) {
    const board = boardOf(from), line = lineOf(moves, {mate}), {fact} = reasonFor(board, line); assert.ok(fact);
    const {nudge} = hintFrom(board, [line]), wanted = NUDGES[fact.kind]; hear(nudge); seen.add(fact.kind);
    if (typeof wanted === 'string') assert.equal(nudge, wanted, `${kind}: ${told(board, line)}`); else assert.match(nudge, wanted, fact.kind);
    assert.ok(!givesAway(board, line, nudge), `${told(board, line)}: ${nudge}`);
    assert.ok(isTrueNudge(board, line, fact, nudge, 2), `${told(board, line)}: ${nudge}`);
  }
  // Each kind that can be the first thing said, and so has a nudge that can be heard.
  for (const kind of Object.keys(NUDGES)) assert.ok(seen.has(kind), `${kind} was never first`);
});

test('a nudge doesn\'t point at the only piece left at home', () => {
  const board = boardOf('4k3/pppppppp/8/8/8/8/PPPPPPPP/4K1N1 w - - 0 1'), {nudge} = hintFrom(board, [lineOf('g1f3')]);
  assert.equal(hear(nudge), 'You still have a knight on its starting square. Where could it do more?');
});

test('a whole hint is true, step by step', () => {
  const wrong: string[] = []; let light = 0, attacked = 0;
  for (const board of sampled(150, 311)) {
    const {lines} = search(board, {nodes: 3000, lines: 1}), [line] = lines, before = `${board.fen()} ${board.hash}`, {nudge, look, move} = hintFrom(board, lines);
    assert.equal(`${board.fen()} ${board.hash}`, before, 'the board is left alone');
    const {fact, text} = reasonFor(board, line), [made] = line.moves, name = told(board, line), goals = new Set(board.moves().filter(({from}) => from === made.from).map(({to}) => to));
    if (!isTrueNudge(board, line, fact, nudge, 2) || givesAway(board, line, nudge)) wrong.push(`${name} | ${nudge}`);
    assert.equal(look.square, made.from); assert.deepEqual(new Set(look.reach), goals); assert.equal(look.reach.length, goals.size, 'each square once');
    assert.ok(look.text.includes(board.kingOf(board.turn) === made.from ? 'your king.' : nameOf(made.from))); for (const on of look.text.match(/\b[a-h][1-8]\b/g) ?? []) assert.ok(square(on) === made.from || goals.has(square(on)), look.text);
    assert.deepEqual(move.move, made); assert.equal(move.reason, text); assert.equal(move.caution, cautionFor(board, line)); if (fact && !isTrue(board, line, move.reason)) wrong.push(`${name} | ${move.reason}`);
    // What follows is only offered as what they might do, but every move of it is one that can be made.
    const after = board.clone(); after.make(made); assert.ok(move.next.length <= 4 && move.next.length === Math.min(4, line.moves.length - 1));
    for (const [i, next] of move.next.entries()) {
      const way = line.moves[i + 1], words = inWords(after, way), what = PIECE_NAMES[required(after.at(way.from), 'a piece').kind], isCastling = /^Castles/.test(words), prey = after.moves().some(each => each.to === way.to && each.from === way.from) && / takes /.test(words);
      assert.match(next, new RegExp(`^${i % 2 ? 'You' : 'They'} ${isCastling ? 'castle on the' : prey ? `take on ${nameOf(way.to)} with (a|the|your|their) ${what}\\b` : `move (a|the|your|their) ${what}\\b.* to ${nameOf(way.to)}`}`), `${next} for ${words}`);
      assert.equal(/ from [a-h][1-8]/.test(next), / from [a-h][1-8]/.test(words)); assert.equal(/check(mate)?\.$/.exec(next)?.[0] ?? '', /, check(mate)?$/.exec(words)?.[0].replace(', ', '').concat('.') ?? '', next); after.make(way);
    }
    // A line of attack starts at a piece of the mover's, ends at one of theirs that it attacks or would but for the one between, and both are in the words.
    const there = board.clone(); there.make(made); assert.ok(move.attacks.length <= 3); if (move.attacks.length) attacked++;
    for (const {from, on} of move.attacks) {
      const front = fact?.kind === 'pin' || fact?.kind === 'skewer' ? fact.front : on, theirs = there.at(on), step = (a: number, b: number) => [Math.sign((b & 7) - (a & 7)), Math.sign((b >> 3) - (a >> 3))].join();
      if (there.at(from)?.side !== board.turn || theirs?.side === board.turn || !theirs || !bears(there, from, front) || step(from, front) !== step(front, on) && front !== on || !move.reason.includes(on === there.kingOf(there.turn) ? 'their king' : nameOf(on))) wrong.push(`${name} | ${nameOf(from)} to ${nameOf(on)} | ${move.reason}`);
    }
    for (const said of [nudge, look.text, move.caution, ...move.next]) hear(said); light++;
  }
  assert.deepEqual(wrong, []); assert.equal(light, 150); assert.ok(attacked > 5, `${attacked} lines of attack`);
});

test('a reason about an attack says where it goes from and to', () => {
  const lines: Record<string, string[]> = {
    fork: ['c7 e8', 'c7 a8'], skewer: ['h5 a5'], pin: ['b5 e8'], discovers: ['e1 e8'], threatens: ['h6 g5']};
  const seen = new Set<string>();
  for (const [kind, from, moves, , mate = null] of FOUND) {
    const board = boardOf(from), line = lineOf(moves, {mate}), {fact} = reasonFor(board, line), {attacks} = hintFrom(board, [line]).move, wanted = lines[kind], drawn = attacks.map(({from, on}) => `${nameOf(from)} ${nameOf(on)}`);
    if (fact?.kind !== kind) continue;
    if (!wanted) assert.deepEqual(drawn, [], kind); else if (!seen.has(kind)) { seen.add(kind); assert.deepEqual(drawn, wanted); }
  }
  assert.equal(seen.size, 5);
});

test('without a reason the first step says so, and still leads on', () => {
  const {nudge, look, move} = hintFrom(Board.fromFen(START), [lineOf('a2a3 e7e5 b2b3 d7d5 c2c3 g8f6')]);
  assert.equal(hear(nudge), 'I have no simple idea to give you here. I can show you which piece I would move.');
  assert.equal(look.text, 'Look at your pawn on a2. It can go to a3 or a4.'); assert.match(move.reason, /can't give you a simple reason/);
  assert.deepEqual(move.next, ['They move a pawn to e5.', 'You move a pawn to b3.', 'They move a pawn to d5.', 'You move a pawn to c3.']);
  const castling = hintFrom(boardOf('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), [lineOf('h1g1 e8c8')]); assert.deepEqual(castling.move.next, ['They castle on the queen\'s side.']);
  const follows = (fen: string, moves: string) => hintFrom(boardOf(fen), [lineOf(moves)]).move.next.map(hear);
  assert.deepEqual(follows('3k4/1n1p1p2/8/3P4/8/2N1Q3/P7/4K3 w - - 0 1', 'a2a3 d8c8 e3e8 c8c7 d5d6'), ['They move their king to c8.', 'You move your queen to e8, giving check.', 'They move their king to c7.', 'You move a pawn to d6, giving check.']);
  assert.deepEqual(follows('4k3/pp1p4/2B5/8/8/8/6P1/4K3 w - - 0 1', 'g2g3 d7c6 g3g4 a7a5'), ['They take on c6 with the pawn from d7.', 'You move your pawn to g4.', 'They move a pawn to a5.']);
  assert.deepEqual(follows('4k3/3p4/8/2p5/3N1p2/8/p5P1/4K3 w - - 0 1', 'g2g3 c5d4 g3f4 a2a1q'), ['They take on d4 with a pawn.', 'You take on f4 with your pawn.', 'They move a pawn to a1, where it becomes a queen, giving check.']);
  assert.throws(() => hintFrom(Board.fromFen(START), []), RangeError);
});

test('threats are real', () => {
  const wrong: string[] = []; let named = 0, quiet = 0, checks = 0;
  for (const board of [...sampled(330, 99)].filter(({turn}) => !turn).slice(0, 200).concat(...sampled(60, 5).filter(({turn}) => !turn))) {
    const before = `${board.fen()} ${board.hash}`, {text, squares} = askDark(board); hear(text); assert.equal(`${board.fen()} ${board.hash}`, before);
    if (text === 'I can\'t see anything they\'re threatening just now.') {
      quiet++; assert.deepEqual(squares, []); if (canMateNow(board) || threatened(board).length) wrong.push(`${board.fen()} | nothing, but ${threatened(board).map(nameOf).join()}`);
      continue;
    }
    if (board.inCheck()) checks++; else named++;
    if (!isTrueThreat(board, text)) wrong.push(`${board.fen()} | ${text}`);
    assert.ok(squares.length > 1 && squares.every(at => at >= 0 && at < 64)); for (const on of text.match(/\b[a-h][1-8]\b/g) ?? []) assert.ok(squares.includes(square(on)), `${text} leaves out ${on}`);
  }
  assert.deepEqual(wrong, []); assert.ok(named > 40 && quiet > 40 && checks > 3, `${named} named, ${quiet} quiet, ${checks} checks`);
});

test('a threat, a danger or a caution names the piece that would be lost', () => {
  const boardAt = (fen: string) => Board.fromFen(fen), threat = (fen: string, plan: string) => { const board = boardAt(fen), {text} = threatFrom(board, [lineOf(plan)]); assert.ok(isTrueThreat(board, text), text); return text; };
  // The bishop on f4 hangs to the rook, by way of b2. The pawn on e4 would only be swapped.
  assert.doesNotMatch(threat('1rbqkbnr/p1p2ppp/p3p3/3p4/3PPB2/2N5/PPP2PPP/R2QK1NR w KQk - 2 6', 'd5e4 c3e4 b8b2 g1f3'), /pawn on e4/);
  const hint = (fen: string, line: string) => { const board = boardAt(fen), found = lineOf(line), {move: {reason, caution}} = hintFrom(board, [found]); assert.ok(reason === NO_REASON || isTrue(board, found, reason), reason); assert.ok(!caution || isTrue(board, found, caution), caution ?? ''); return {reason, caution}; };
  // The knight on c3 is guarded, and they would only swap one for it. What they threatened was the pawn on f2.
  assert.doesNotMatch(hint('3r1rk1/1p3pp1/pqpR3p/4P3/P2nn3/1PN5/1BP1BPPP/2R3K1 w - - 7 22', 'c3e4 d4e2 g1f1 e2c1 b2c1').reason, /threatening to win your knight/);
  assert.doesNotMatch(hint('r1bqk2r/ppp2ppp/2n1p3/3pP3/1b1PnB2/2N2N2/PPP2PPP/R2QKB1R w KQkq - 3 7', 'f4d2 b4c3 d2c3 e8g8 f1d3').reason, /threatening to win your knight on c3/);
  assert.doesNotMatch(hint('3q1r1k/1p1bbpp1/p1rp1n1p/P7/B2QPB2/2N2P2/1PP3PP/R2R2K1 b - - 8 19', 'c6c8 a4d7 d8d7 f4d6 e7d6').caution ?? '', /bishop on d7/);
});

test('the most serious threat is the one named', () => {
  const says: [from: string, text: string, squares: string, line?: string, mate?: number][] = [
    [START, 'I can\'t see anything they\'re threatening just now.', ''],
    ['r3k3/8/8/8/8/8/N6P/4K3 w - - 0 1', 'Their rook on a8 could take your knight on a2.', 'a8 a2'],
    ['6k1/8/8/8/8/r7/5PPP/6K1 w - - 0 1', 'Their rook on a3 is ready to give checkmate on a1.', 'a3 a1'],
    ['4k3/8/8/8/8/2p5/8/1N1QK3 w - - 0 1', 'I can\'t see anything they\'re threatening just now.', ''],
    ['4k3/8/8/8/8/8/1p6/R3K3 w - - 0 1', 'Their pawn on b2 could take your rook on a1 and become a queen.', 'b2 a1'],
    ['4k3/8/8/8/8/8/p7/4K3 w - - 0 1', 'Their pawn on a2 could go to a1 and become a queen.', 'a2 a1', 'a2a1q'],
    ['4k3/2p5/3r4/8/8/8/3Q4/3RK3 w - - 0 1', 'Their rook on d6 could take your queen on d2. You could take back, but your queen is worth more than their rook.', 'd6 d2'],
    // Here the taker is worth more than the piece it takes. What the swap comes to is decided further on than anybody has proved.
    ['rnb1kb1r/ppp1qppp/3p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R w KQkq - 3 6', 'Their knight on f6 could take your pawn on e4. You could take back, so look carefully at what would follow.', 'f6 e4'],
    ['r1bqk2r/pppp1ppp/3b4/8/2QNP1n1/2N5/PPP2PPP/R1B1K2R w KQkq - 0 1', 'Their bishop on d6 could take your pawn on h2. You could take back, so look carefully at what would follow.', 'd6 h2'],
    ['rnbqk1nr/ppp2ppp/8/3pp3/1b6/2NPB3/PPP1PPPP/R2QKBNR w KQkq - 0 4', 'Their pawn on d5 could go to d4 and attack your knight on c3, threatening to win it.', 'd5 d4 c3', 'd5d4 e3d2 d4c3 b2c3'],
    ['8/ppp5/8/8/8/2k5/8/N6K w - - 0 1', 'Their king on c3 could go to b2, and then you couldn\'t save your knight on a1.', 'c3 b2 a1', 'c3b2 h1g2 b2a1'],
    ['4k3/8/8/8/1n6/8/8/R3K3 w Q - 0 1', 'Their knight on b4 could go to c2 and attack your king and your rook on a1 at once. You couldn\'t save everything.', 'b4 c2 e1 a1', 'b4c2 e1d2 c2a1'],
    ['k7/8/8/8/8/1r6/r7/5K2 w - - 0 1', 'Their rook on b3 is ready to give checkmate on b1.', 'b3 b1'],
    ['4k3/8/8/8/7b/8/8/4K2R w - - 0 1', 'Your king is attacked by their bishop on h4. That comes before anything else.', 'h4 e1'],
    ['4k3/8/8/8/7b/5n2/8/4K2R w - - 0 1', 'Your king is attacked by their knight on f3 and their bishop on h4. Only the king can get out of that, by moving.', 'f3 h4 e1']
  ];
  for (const [from, text, squares, moves] of says) {
    const board = Board.fromFen(from), passed = board.clone(); if (!board.inCheck()) passed.pass();
    const found = threatFrom(board, moves ? [lineOf(moves)] : board.inCheck() ? [] : search(passed, {nodes: 3000, lines: 1}).lines);
    assert.equal(hear(found.text), text, from); assert.equal(found.squares.map(nameOf).join(' '), squares, from);
  }
  // Four half-moves on it seems a pawn is lost, and one later it is won back. That is no threat.
  const fen = '3r4/pp3pk1/7p/2p2R2/6P1/PPP5/6K1/4r3 b - - 0 1', turned = Board.fromFen(fen.split(' ')[0].split('/').reverse().join('/').replace(/[a-z]/gi, letter => letter === letter.toLowerCase() ? letter.toUpperCase() : letter.toLowerCase()) + ' w - - 0 1');
  assert.doesNotMatch(askDark(turned).text, /c4/);
});

test('the first moves have their reasons', () => {
  // What somebody new is told after the commonest openings, as the worker finds it. The lines are long, and lose a pawn somewhere near their end.
  const told = (moves: string) => {
    const board = boardOf(START), history: string[] = []; for (const move of moves.split(' ')) { history.push(board.placement()); board.make(parseMove(move)); }
    const {nudge, look, move} = hintFrom(board, search(board, {nodes: HINT_NODES, lines: 1, history}).lines); return [nudge, look.text, move.reason].map(hear);
  };
  const centre = 'One of your pawns could stand in the middle of the board. Which one?', swap = 'You can make an even swap here: something of yours for something of theirs worth the same.';
  assert.deepEqual(told('e2e4 e7e5'), ['One of your moves would threaten to win something of theirs. What could you attack?', 'Look at your knight on g1. It can go to e2, f3 or h3.', 'Your knight attacks their pawn on e5, and threatens to win it.']);
  assert.deepEqual(told('e2e4 e7e5 g1f3 d7d6'), [centre, 'Look at your pawn on d2. It can go to d3 or d4.', 'This puts your pawn in the middle of the board, where it guards c5 and e5.']);
  assert.deepEqual(told('e2e4 c7c5 g1f3 d7d6'), ['Your knight on b1, your bishop on c1 and your bishop on f1 are still on their starting squares. Which could do more elsewhere?', 'Look at your bishop on f1. It can go to 5 squares.', 'This brings your bishop off its starting square, so it can reach more of the board.']);
  assert.deepEqual(told('e2e4 d7d5'), [swap, 'Look at your pawn on e4. It can go to d5 or e5.', 'This swaps your pawn for their pawn, and each is worth the same.']);
  assert.equal(told('e2e4 d7d5 e4d5 d8d5')[2], 'This brings your knight off its starting square, so it can reach more of the board.');
});

test('a piece still at home is a nudge of its own', () => {
  // There is nothing to prove about the bishop's move, which only makes room, but that it hasn't been out yet is plain.
  const board = boardOf('rnbqk2r/ppp2ppp/3p1n2/2b1p3/2P1P3/3P1N2/PP3PPP/RNBQKB1R w KQkq - 2 5'), hint = hintFrom(board, [lineOf('f1e2 e8g8 b1c3 b8c6 e1g1 c8d7')]);
  assert.equal(hear(hint.nudge), 'Your knight on b1, your bishop on c1 and your bishop on f1 are still on their starting squares. Which could do more elsewhere?'); assert.equal(hear(hint.move.reason), NO_REASON); assert.equal(hint.move.next.length, 4);
});

test('every refusal has its own sentence', () => {
  const REFUSED: [why: string, from: string, way: string, text: string][] = [
    ['not-yours', START, 'e4e5', 'There is nothing on e4 to move.'],
    ['not-yours', START, 'e7e5', 'That is their pawn. You move the light pieces.'],
    ['blocked', START, 'a1a4', 'Your pawn on a2 is in the way. Only a knight can jump over others.'],
    ['blocked', '4k3/8/8/8/4p3/8/8/4R1K1 w - - 0 1', 'e1e6', 'Their pawn on e4 is in the way. Only a knight can jump over others.'],
    ['blocked', START, 'g1e2', 'Your pawn on e2 is already there.'],
    ['blocked', '4k3/8/8/4p3/4P3/8/8/4K3 w - - 0 1', 'e4e5', 'Their pawn on e5 is in the way. A pawn can\'t take straight ahead, only diagonally.'],
    ['blocked', '4k3/8/8/8/8/4P3/4P3/4K3 w - - 0 1', 'e2e4', 'Your pawn on e3 is in the way.'],
    ['not-how-it-moves', START, 'e2d3', 'A pawn goes diagonally only to take something, and there is nothing to take on d3.'],
    ['not-how-it-moves', '4k3/8/8/8/8/4P3/8/4K3 w - - 0 1', 'e3e5', 'A pawn can go two squares only from where it starts.'],
    ['not-how-it-moves', START, 'b1b3', 'That isn\'t how it moves. A knight jumps two squares one way and one to the side, over anything in between.'],
    ['in-check', '4k3/8/8/8/7b/8/P7/4K3 w - - 0 1', 'a2a3', 'Your king is attacked by their bishop on h4, and this wouldn\'t stop it.'],
    ['in-check', '4k3/8/8/8/7b/8/P7/4K3 w - - 0 1', 'e1f2', 'Your king would be attacked there, by their bishop on h4.'],
    ['exposes-king', '4k3/8/8/8/7b/8/5P2/4K3 w - - 0 1', 'f2f4', 'That would leave your king open to their bishop on h4.'],
    ['exposes-king', '3rk3/8/8/8/8/8/8/4K3 w - - 0 1', 'e1d1', 'Your king would be attacked there, by their rook on d8.'],
    // Taking the knight, or stepping in on b1, would stop the check. But the piece that would do it is shielding the king from another.
    ['in-check', '4r1k1/8/8/8/8/3n4/4B3/4K3 w - - 0 1', 'e2d3', 'That would leave your king open to their rook on e8.'],
    ['in-check', '4k3/8/8/b7/8/8/3N4/r3K3 w - - 0 1', 'd2b1', 'That would leave your king open to their bishop on a5.'],
    ['castle-moved', '4k3/8/8/8/8/8/8/4K2R w - - 0 1', 'e1g1', 'To castle, the king and that rook must have stayed on their starting squares all game. One of them hasn\'t.'],
    ['castle-blocked', START, 'e1g1', 'To castle, the squares between the king and that rook must be empty. Your bishop on f1 is in the way.'],
    ['castle-blocked', '4k3/8/8/8/8/8/8/Rn2K3 w Q - 0 1', 'e1c1', 'To castle, the squares between the king and that rook must be empty. Their knight on b1 is in the way.'],
    ['castle-in-check', '4k3/8/8/8/7b/8/8/4K2R w K - 0 1', 'e1g1', 'You can\'t castle while your king is attacked. Their bishop on h4 is attacking it.'],
    ['castle-through-check', '4kr2/8/8/8/8/8/8/4K2R w K - 0 1', 'e1g1', 'When you castle, your king can\'t pass over an attacked square. Their rook on f8 attacks f1.'],
    ['exposes-king', '4k1r1/8/8/8/8/8/8/4K2R w K - 0 1', 'e1g1', 'Your king would be attacked there, by their rook on g8.']
  ], seen = new Set<string>();
  for (const [why, from, way, text] of REFUSED) {
    const board = Board.fromFen(from), {from: a, to: b} = parseMove(way), fen = board.fen(); assert.equal(whyNot(board, a, b), why, `${from} ${way}`); seen.add(why);
    assert.equal(hear(explainRefusal(board, a, b)), text); assert.ok(isTrueRefusal(board, a, b, text), text); assert.equal(board.fen(), fen);
  }
  assert.equal(seen.size, 9);
  // A rook that was taken on its corner hasn't moved, and nor has the king.
  const gone = played('g2g3 b7b6 f1h3 c8b7 g1f3 b7f3 a2a3 f3h1 a3a4 h1b7'); assert.equal(whyNot(gone, 4, 6), 'castle-moved'); assert.ok(isTrueRefusal(gone, 4, 6, explainRefusal(gone, 4, 6)));
  assert.equal(explainRefusal(Board.fromFen(START), square('e2'), square('e4')), 'It can go there.');
});

// Boards with two kings and a few pieces anywhere, light in check. A piece that could stop a check but is holding off another
// attacker hardly ever comes up in games, and here it does.
const checked = (count: number, seed: number) => {
  const lot = (length: number) => { seed = seed * 48271 % 2147483647; return seed % length; }, found: Board[] = [];
  while (found.length < count) {
    const squares: string[] = Array(64).fill('1'); for (const piece of 'KkqrbnQRBNPp') squares[lot(64)] = piece;
    let board: Board; try { board = Board.fromFen(`${squares.join('').replace(/.{8}(?!$)/g, '$&/')} w - - 0 1`); } catch { continue; /* Not a position that could stand. */ }
    if (board.inCheck()) found.push(board);
  }
  return found;
};

test('every refused move is explained truly', () => {
  const wrong: string[] = []; let count = 0;
  const some = sampled(90, 12).filter(({turn}) => !turn); let checks = 0;
  for (const board of [...some, ...checked(400, 13)]) for (let from = 0; from < 64; from++) for (let to = 0; to < 64; to++) {
    if (!some.includes(board) && board.at(from)?.side !== 0) break;
    if (!whyNot(board, from, to) || from === to) continue;
    const text = hear(explainRefusal(board, from, to)); count++; if (/^That would leave/.test(text) && board.inCheck()) checks++; if (!isTrueRefusal(board, from, to, text)) wrong.push(`${board.fen()} ${nameOf(from)}${nameOf(to)} ${whyNot(board, from, to)}: ${text}`);
  }
  assert.deepEqual(wrong.slice(0, 20), []); assert.ok(count > 100_000, `${count}`); assert.ok(checks > 5, `${checks} pinned pieces that could stop a check`);
});

test('what a piece does is told of either side\'s, as it stands', () => {
  const at = (board: Board, name: string) => hear(explainPiece(board, square(name))), start = Board.fromFen(START);
  assert.equal(at(start, 'b1'), 'A knight jumps two squares one way and one to the side, over anything in between. Yours can go to a3 or c3 just now.');
  assert.equal(at(start, 'a1'), 'A rook goes any distance along a row or a column, until something is in its way. Yours can\'t move just now.');
  assert.equal(at(start, 'd8'), 'A queen goes any distance in a straight line, diagonals too, until something is in its way. This one is theirs. It attacks nothing of yours just now.');
  assert.equal(at(played('e2e4 d7d5'), 'd5'), 'A pawn goes one square straight ahead, or two from where it starts, and takes one square diagonally ahead. This one is theirs, and it attacks your pawn on e4.');
  assert.equal(at(boardOf('4k3/8/8/8/7b/8/5R2/4K3 w - - 0 1'), 'f2'), 'A rook goes any distance along a row or a column, until something is in its way. Yours can\'t move just now: your king would be open to attack.');
  assert.equal(explainPiece(start, square('e4')), 'There is nothing on e4.');
  const wrong: string[] = [];
  for (const board of sampled(60, 77)) if (!board.turn) for (let square: Square = 0; square < 64; square++) if (board.at(square)) { const text = hear(explainPiece(board, square)); if (!isTruePiece(board, square, text)) wrong.push(`${board.fen()} ${nameOf(square)}: ${text}`); }
  assert.deepEqual(wrong, []);
});

test('words come up when they mean something here', () => {
  const after = (moves: string) => { const board = played(moves), list = moves.split(' '); return termsIn(board, parseMove(list[list.length - 1])); };
  assert.deepEqual(termsIn(Board.fromFen(START), null), []);
  assert.deepEqual(after('e2e4 d7d5 f1b5'), ['check']); assert.deepEqual(after('f2f3 e7e5 g2g4 d8h4'), ['checkmate', 'check']);
  assert.deepEqual(after('e2e4 e7e5 g1f3 b8c6 f1c4 g8f6'), ['castling'], 'it can be done now'); assert.ok(after('e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 e1g1 a7a6').every(term => term !== 'castling')); assert.deepEqual(after('e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 e1g1'), ['castling']);
  assert.deepEqual(after('e2e4 a7a6 e4e5 d7d5'), ['en-passant']); assert.deepEqual(after('e2e4 a7a6 e4e5 d7d5 e5d6'), ['en-passant']); assert.deepEqual(after('e2e4 a7a6 e4e5 d7d5 e5e6'), []);
  assert.deepEqual(termsIn(boardOf('7k/5Q2/8/8/8/8/8/K7 b - - 0 1'), null), ['stalemate']);
  assert.deepEqual(termsIn(boardOf('k7/4P3/8/8/8/8/8/4K3 w - - 0 1'), null), ['promotion']); assert.deepEqual(termsIn(boardOf('8/k3P3/8/8/8/8/8/K7 b - - 0 1'), null), []);
  assert.deepEqual(termsIn(boardOf('4k3/8/2n5/1B6/8/8/8/4K3 w - - 0 1'), null), ['pin']); assert.deepEqual(termsIn(boardOf('4k3/3p4/2n5/1B6/8/8/8/4K3 w - - 0 1'), null), []);
  assert.deepEqual(termsIn(boardOf('4k3/8/8/8/7b/8/5R2/4K3 w - - 0 1'), null), ['pin']);
});

test('the gentle start goes in the order it was given', () => {
  assert.equal(GENTLE_START.length, 4);
  for (const [i, about] of [/king.*checkmate/s, /light.*first/s, /[Tt]ap .*where it can go/s, /[Aa]sk me/].entries()) assert.match(GENTLE_START[i], about);
  // Whoever is told this has warnings on.
  assert.match(GENTLE_START[3], /If I see .*I'll speak up first\.$/, 'it doesn\'t promise to see everything'); assert.doesNotMatch(GENTLE_START.join(' '), /warn/i);
});

test('the swallow\'s words are plain', () => {
  const told = [...heard, ...Object.values(TERMS), ...GENTLE_START]; assert.ok(told.length > 150, 'it follows the other tests');
  for (const text of told) {
    for (const each of text.split(/(?<=[.?!]) /)) assert.ok(each.split(' ').length <= 26, each);
    assert.ok(text.split(' ').length <= 42, text);
    assert.doesNotMatch(text, /undefined|null|NaN|\s\s|\byour king on\b/); assert.match(text, /^[A-Z].*[.?]$/);
    assert.doesNotMatch(text, /\b(fork|skewer|develop|discovered|best|good|bad|great|well done|mistake|blunder|score|engine|material|tempo|easy|simply|just)\b(?! (now|taken))/i);
  }
  for (const [term, text] of Object.entries(TERMS)) assert.match(text, new RegExp(term.replace('-', ' ').replace(/^pin$/, 'pinned').replace(/^promotion$/, 'far side'), 'i'));
});
