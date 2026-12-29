import {test} from 'node:test';
import assert from 'node:assert/strict';
import {moveText, nameOf, parseMove, square} from '../shared/chess/board.ts';
import {canTakeBack, resign, runOut, type Game} from '../shared/chess/game.ts';
import {LOOK, OPINION, closingOf, positionsOf, turningPoints, type TurningPoint} from '../shared/chess/look-back.ts';
import {search, type Line} from '../shared/chess/search.ts';
import {required} from '../shared/guards.ts';
import {faultOf, faultsOf, isTrueEnd} from './chess-look-back-oracle.ts';
import {played} from './chess-table.ts';

/** The whole of it, as the page and the worker do it between them. */
const searched = (game: Game, nodes = LOOK.nodes) => {
  const found: {before: Line[]; after: Line[]} = {before: [], after: []};
  for (const {board, history} of positionsOf(game)) found[board.turn ? 'after' : 'before'].push(search(board, {nodes, history}).lines[0]);
  return found;
};
const looked = (game: Game, nodes = LOOK.nodes) => {
  const found = searched(game, nodes);
  const points = turningPoints(game, found.before, found.after); assert.deepEqual(faultsOf(game, points), []); return {...found, points, end: closingOf(game, found.before, found.after)};
};
const told = ({ply, played, better, kind}: TurningPoint) => `${ply} ${moveText(played)} ${moveText(better)} ${kind}`;
const QUEEN = 'e2e4 e7e5 d1h5 b8c6 h5f7 e8f7 g1f3 g8f6 b1c3 f8b4', CLEAN = 'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7', STALEMATE = 'e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6 c8e6';

test('a lost queen is the one thing told of', () => {
  const {points: [point, ...more]} = looked(resign(played(QUEEN), 0)); assert.equal(more.length, 0); assert.equal(point.ply, 4); assert.equal(point.kind, 'mistake'); assert.equal(point.sure, true);
  assert.equal(point.title, 'You took on f7 with your queen, giving check.'); assert.equal(point.ledTo, 'Their king took your queen. You won a pawn and lost a queen.'); assert.deepEqual(point.strikes, [{from: square('e8'), on: square('f7')}]); assert.equal(nameOf(point.at), 'f7');
});

const MISSED = 'e2e4 e7e5 d1h5 g8f6 a2a3 a7a6 h5e5 f8e7 e5e7 d8e7', UNGIVEN = 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5e2 f8c5';
test('what dark missed is told as what it could have done', () => {
  const {points} = looked(played(MISSED));
  assert.equal(points[0].title, 'You moved a pawn to a3.'); assert.equal(points[0].ledTo, 'Their knight on f6 could have taken your queen on h5. You\'d have lost a queen. But dark played something else.');
  assert.match(points[1].ledTo, /^Their queen on d8 took your queen\. You won a bishop and lost a queen\.$/);
});

test('a win with nothing amiss has nothing to tell', () => { const {points, end} = looked(played(CLEAN)); assert.deepEqual(points, []); assert.deepEqual(end, {title: 'I didn\'t see anything go badly wrong.', text: ''}); assert.ok(isTrueEnd(played(CLEAN), end)); });

test('a mate not given is a chance', () => {
  const {points: [point]} = looked(resign(played(UNGIVEN), 0));
  assert.equal(told(point), '6 h5e2 h5f7 chance'); assert.equal(point.ledTo, 'That let a checkmate go by.'); assert.equal(point.instead, 'Queen takes f7, checkmate. This is checkmate. Their king is attacked and has no way out.');
});

test('a won game that ends in stalemate says so', () => {
  const game = played(STALEMATE); assert.equal(game.ending?.kind, 'stalemate'); const {points} = looked(game), point = required(points.at(-1), 'a point');
  assert.equal(point.ply, 18); assert.equal(point.kind, 'mistake'); assert.equal(point.ledTo, 'That left them with no move to make, though their king wasn\'t attacked. This is stalemate, so the game was drawn.');
});

const SEEN = 'I didn\'t see anything go badly wrong.', SLIPPED = {title: 'I didn\'t see one move that lost it.', text: 'I think it slipped away a little at a time.'}, sound = (by: string) => `It didn't look lost to me when ${by}.`;
test('a game given up, or lost on time, that didn\'t look lost', () => {
  const even = 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6';
  for (const [game, by] of [[resign(played(even), 0), 'you resigned'], [resign(played(`${even} e1g1`), 0), 'you resigned'], [runOut(played(even), 0), 'your time ran out']] as const) {
    const {points, end} = looked(game); assert.equal(canTakeBack(game), false); assert.deepEqual(points, []); assert.deepEqual(end, {title: SEEN, text: sound(by)}); assert.ok(isTrueEnd(game, end));
  }
});

// Light has given a knight for two pawns, and either side is to move. The search thinks little of the difference.
const GIVEN = ['e2e4 e7e5 g1f3 g8f6 f3e5 d7d6 e5f7 e8f7', 'e2e4 e7e5 g1f3 g8f6 f3e5 d7d6 e5f7 e8f7 d2d4'], RETAKEN = 'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 c6d4';
test('nothing is said of how the end looked when the search and the pieces don\'t agree', () => {
  const end = (game: Game, score?: number) => { const {before, after} = searched(game), last = game.moves.length % 2 ? after : before; if (score !== undefined) last.push({...required(last.pop(), 'a line'), score}); const said = closingOf(game, before, after); assert.ok(isTrueEnd(game, said), JSON.stringify(said)); return said; };
  for (const moves of GIVEN) for (const game of [resign(played(moves), 0), runOut(played(moves), 0)]) {
    assert.deepEqual(end(game), {title: SEEN, text: ''}); for (const by of ['you resigned', 'your time ran out']) assert.equal(isTrueEnd(game, {title: SEEN, text: sound(by)}), false, 'nor does the judge believe it');
  }
  assert.deepEqual(end(resign(played(RETAKEN), 0)), {title: SEEN, text: sound('you resigned')}, 'a knight that can be taken back is not lost');
  // The first look and the longer one have to agree that it wasn't lost.
  assert.deepEqual(end(resign(played(RETAKEN), 0), -LOOK.loss), {title: SEEN, text: ''}); assert.deepEqual(end(resign(played(QUEEN), 0), 0), SLIPPED);
});

test('the judge sees through every kind of false word', () => {
  const caught = (game: Game, point: TurningPoint, wrong: Partial<TurningPoint>, why: RegExp) => { const fault = faultOf(game, {...point, ...wrong}); assert.match(fault ?? 'nothing', why, JSON.stringify(wrong)); };
  const LED = /^it led to/, taken = resign(played(QUEEN), 0), [lost] = looked(taken).points, missed = played(MISSED), [could, did] = looked(missed).points;
  // What dark did, told as something it could have done, and the other way round. What it did instead, and when.
  caught(taken, lost, {ledTo: 'Their king could have taken your queen. You\'d have won a pawn and lost a queen. But dark played something else.'}, LED); caught(missed, could, {ledTo: 'Their knight on f6 took your queen on h5. You lost a queen.'}, LED);
  for (const end of ['But dark took your pawn on a3 instead.', 'The game ended first.', 'But dark played something else first.', '']) caught(missed, could, {ledTo: could.ledTo.replace(/But .*$/, end).trim()}, LED);
  // More than was lost, less than was lost, and the wrong pieces.
  for (const ledTo of ['Their king took your queen. You lost a queen.', 'Their king took your queen. You won a pawn and lost a rook.', 'Their king took your queen. You could take back, but you\'d still have given a queen for a king.', 'Their queen on d8 took your queen. You won a pawn and lost a queen.', 'Their king took your queen, and you couldn\'t stop checkmate.']) caught(taken, lost, {ledTo}, LED);
  caught(missed, could, {ledTo: could.ledTo.replace('You\'d have lost a queen.', 'Even if you\'d taken back, you\'d have given a queen for a knight.')}, LED); caught(missed, did, {ledTo: 'Their queen on d8 took your queen. You lost a queen.'}, LED);
  // A better move that isn't one, or can't be played, or isn't what the words say.
  const better = (move: string, words: string) => ({better: parseMove(move), instead: `${words}. This is the move I'd choose, but I can't give you a simple reason.`});
  caught(taken, lost, better('h5e5', 'Queen takes e5, check'), /no better/); caught(taken, lost, better('h5f7', 'Queen takes f7, check'), /is none/); caught(taken, lost, better('h5h8', 'Queen to h8'), /is none/); caught(taken, lost, {better: parseMove('h5e2')}, /^instead/);
  caught(taken, lost, {better: parseMove('h5e5'), instead: 'Queen takes e5, check. This loses nothing.'}, /^instead/);
  // The move itself, an opinion, and a chance that was none.
  for (const title of ['You moved your queen to f7, giving check.', 'You took on f7 with your queen.', 'You took on f7 with a bishop, giving check.']) caught(taken, lost, {title}, /^the title/); caught(taken, lost, {ply: 2}, /not played/);
  caught(taken, lost, {sure: false}, /opinion/); caught(taken, lost, {ledTo: OPINION}, /opinion/); caught(taken, lost, {kind: 'chance'}, /not a chance/); caught(missed, did, {ledTo: 'That let a checkmate go by.', kind: 'chance'}, /no such chance/); caught(taken, lost, {ledTo: 'You didn\'t take back.'}, /no such chance/);
  const given = resign(played(UNGIVEN), 0), [mate] = looked(given).points; caught(given, mate, {ledTo: 'That let a checkmate go by. Their bishop on c5 took your pawn on f2. You lost a pawn.'}, LED); caught(given, mate, {kind: 'mistake'}, /not a mistake/);
  // How a game was drawn, and that it was.
  const drawn = played(STALEMATE), {points} = looked(drawn), last = required(points.at(-1), 'a point');
  for (const ledTo of ['That brought up the same position for the third time, so the game was drawn.', 'Dark\'s answer left neither side enough pieces to give checkmate, so the game was drawn.', 'That made it fifty moves each with no piece taken and no pawn moved, so the game was drawn.']) caught(drawn, last, {ledTo}, LED);
  assert.ok(faultsOf(drawn, points.slice(0, -1)).some(fault => /stalemate/.test(fault))); assert.ok(faultsOf(drawn, []).some(fault => /stalemate/.test(fault)));
  assert.ok(faultsOf(missed, [did, could]).includes('out of order')); assert.ok(faultsOf(missed, [could, did, did, did]).includes('more than three'));
  // What is said when there is nothing to show: never a fact, and nothing that doesn't fit the end of the game.
  const even = resign(played('e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6'), 0), won = played(CLEAN);
  for (const [game, title, text] of [
    [even, 'Nothing went badly wrong.', ''], [won, 'Nothing went badly wrong.', ''], [even, SEEN, 'Dark wasn\'t winning when you resigned.'], [even, SEEN, 'It wasn\'t lost when you resigned.'], [taken, 'No single move went badly wrong.', 'The game was lost a little at a time.'], [taken, SLIPPED.title, 'The game was lost a little at a time.'], [taken, 'No single move lost it.', SLIPPED.text],
    [taken, SEEN, sound('you resigned')], [taken, SEEN, ''], [even, SEEN, sound('your time ran out')], [won, SEEN, sound('you resigned')], [even, SLIPPED.title, SLIPPED.text], [won, SLIPPED.title, SLIPPED.text], [taken, SLIPPED.title, '']
  ] as const) assert.equal(isTrueEnd(game, {title, text}), false, `${title} ${text}`);
});

// ——— Of games that were played ———

const lines = (game: Game, nodes?: number) => looked(game, nodes).points.map(({ply, title, ledTo}) => `${ply} ${title} ${ledTo}`);
const MANY = 'e2e3 g8f6 b1c3 e7e5 e1e2 d7d6 e2f3 c8g4 f3g3 g4d1 c3d1 f6e4 g3h3 e4f2 d1f2 h7h5 g1f3 d8d7 h3g3 d7f5 f1d3 h5h4 f3h4 f5g5 f2g4 g5g4 g3g4 f8e7 h4f5 g7g6 f5e7 e8e7 d3g6 f7g6 g4g5 h8h2 h1h2 b8d7 h2h7 e7e6 g5g6 a8d8 d2d4 d7f8 g6h5 f8h7 c1d2 e5d4 e3d4 h7f6 h5h6 c7c5 a1e1 e6f7 e1e7 f7e7';
test('of many mistakes the three that cost most are told, in the order they were made', () => {
  assert.deepEqual(lines(resign(played(MANY), 0)), [
    '6 You moved your king to f3. Their bishop on c8 went to g4, and you couldn\'t save your queen on d1.',
    '32 You took on g6 with a bishop. Their pawn on f7 took the bishop you moved. You won a pawn and lost a bishop.',
    '54 You moved your rook to e7, giving check. Their king took it. You lost a rook.'
  ]);
});

test('what dark only began isn\'t told as if it had been done', () => {
  const start = 'e2e3 g8f6 b1c3 e7e5 e1e2 d7d6 e2f3 c8g4 f3g3', what = '6 You moved your king to f3. Their bishop on c8 went to g4, and you couldn\'t';
  const [begun, more] = lines(resign(played(`${start} h7h5 d1e1 a7a6 a2a3 b7b6`), 0)); assert.equal(begun, `${what} have saved your queen on d1. But dark let it go.`); assert.equal(more, '10 You moved your queen to e1. Their pawn on h5 could have given checkmate on h4. But dark played something else.');
  assert.deepEqual(lines(resign(played(start), 0)), [`${what} have saved your queen on d1. The game ended first.`]); assert.deepEqual(lines(resign(played(`${start} g4d1`), 0)), [`${what} save your queen on d1.`]);
  // The judge follows the rest of the game too.
  const game = resign(played(start), 0), [point] = looked(game).points; for (const end of [' save your queen on d1.', ' have saved your queen on d1.', ' have saved your queen on d1. But dark let it go.']) assert.match(faultOf(game, {...point, ledTo: point.ledTo.replace(/ have saved .*$/, end)}) ?? '', /^it led to/);
});

test('one danger is told once', () => {
  const queen = 'e2e4 e7e5 d1h5 g8f6 a2a3 a7a6 b2b3'; assert.deepEqual(lines(resign(played(`${queen} f6h5`), 0)), ['6 You moved a pawn to b3. Their knight on f6 took your queen on h5. You lost a queen.'], 'when it came to pass');
  const game = resign(played(`${queen} b7b6 g1f3 c8b7`), 0), {points} = looked(game); assert.deepEqual(points.map(({ply}) => ply), [4], 'or else when it was let in'); assert.ok(faultsOf(game, [points[0], {...points[0], ply: 6}]).some(fault => /same danger/.test(fault)));
});

test('a won game given away as a draw is told', () => {
  const game = played('e2e4 e7e5 g1f3 d8g5 f3g5 g8f6 g5f3 f6g8 f3g5 g8f6 g5f3 f6g8 f3g5'); assert.equal(game.ending?.kind, 'repetition');
  assert.deepEqual(lines(game), ['12 You moved a knight to g5. That brought up the same position for the third time, so the game was drawn.']);
});

const UNPROVED = 'e2e3 e7e6 d2d4 b8c6 b1c3 g8e7 g1f3 d7d5 c1d2 f7f6 f1d3 e6e5 d4e5 f6e5 f3e5 c6e5 e1g1 e5d3 c2d3 c7c5 d3d4 e7f5 d1c1 c5d4 e3d4 f8e7 f1e1 e8g8 e1e5 f5d4 c3d5 c8e6 d5c3 e7d6 d2g5 d8c7 g2g4 d6e5', SWAPPED = 'e2e3 d7d5 f1b5 c7c6 b5d3 e7e5 b1c3 f8e7 f2f3 e5e4 f3e4 g8f6 e4e5 f6g4 g1f3 b8d7 e1g1 e8g8 b2b3 d7e5 d3h7 g8h7 d2d4 e5f3 g2f3 g4f6 c1b2 h7h8 d1d3 c8h3 f1e1 d8c7 a2a4 a8e8 a1d1 e7b4 g1h1 b4d6 d3e2 c7d7 e1g1 h8g8 c3d5 f6d5';
test('a loss that can\'t be proved is told as an opinion, and never as nothing', () => {
  const game = resign(played(UNPROVED), 0), {points} = looked(game), opinions = points.filter(({sure}) => !sure); assert.ok(opinions.every(({ledTo, instead}) => ledTo === OPINION && instead)); assert.ok(points.some(({sure}) => sure));
  // Dark did take something next, but it could have been won back, or was. The judge isn't taken in.
  const guess = (from: Game, {points: all}: {points: TurningPoint[]}, ply: number, ledTo: string, at: string) => { const point = required(all.find(one => one.ply === ply), 'a point'); assert.equal(point.sure, false); assert.match(faultOf(from, {...point, sure: true, ledTo, at: square(at)}) ?? 'nothing', /^it led to/); };
  guess(game, {points}, 14, 'Their knight on c6 took the knight you moved. You won a pawn and lost a knight.', 'e5'); const other = resign(played(SWAPPED), 0); guess(other, looked(other), 22, 'Their knight on e5 took your knight on f3. You lost a knight.', 'f3');
});

test('a game that was lost with no one move to blame', () => {
  const game = resign(played(QUEEN), 0), {before, after} = looked(game), end = closingOf(game, before, after); assert.deepEqual(end, SLIPPED); assert.ok(isTrueEnd(game, end));
});

test('every sentence about these games is true', () => {
  // Between them they have swaps, forks, mates seen coming and mates let go by.
  const games = ['e2e3 g8f6 f1a6 b8a6 g1h3 d7d6 g2g3 c8g4 f2f3 g4h3 d1e2 d8d7 d2d4 a6b4 e2d1 e7e6 d4d5 f6d5 e3e4 d5b6 e1f2 d6d5 d1d5 e6d5 c2c3 b4c2 c3c4 f8c5 f2e2 d5e4 f3e4 h3g4 e2f1 d7d3 f1g2 d3f3', 'e2e3 g8f6 b1c3 d7d6 g1f3 e7e5 d2d4 e5e4 f3g5 d6d5 c3e4 f6e4 g5e4 d5e4 c1d2 c8e6 f2f3 b8c6 f3e4 d8h4 g2g3 h4e4 h1g1 c6b4 c2c3 b4c2 e1f2 e4f5 f2g2 e6d5 d1f3 f5f3 g2h3 f3h5', 'h2h4 b8c6 e2e3 e7e6 d2d4 d8h4 h1h4 f8e7 h4g4 c6d4 e3d4 e7f8 b1c3 d7d5 c1f4 b7b6 e1e2 g8f6 a2a4 f6g4 e2e1 g4f6 f4c7 f8e7 f1b5 e8f8 b5c6 c8a6 c6a8 h7h5 c7b8 a6c4 c3d5 f6d5 b8g3 f8g8 g3h4 e7f6 a8d5 c4d5 h4f6 g7f6 g1f3 g8f8 a4a5 d5f3 d1f3 f8g7 f3g3 g7h7 a5b6 a7b6 g3c7 h8a8 c7f7 h7h6 a1a8 h6g5 f7e6 h5h4 a8g8 g5h5 e6d7 h5h6 g8g6 h6g6 d7c6 g6g5 c6b5 g5h6 c2c4 h6g7 b5b6 h4h3 b6c7 g7f8 g2h3 f8e8 c7h2 e8d8 h3h4 d8d7 h4h5 d7e7 d4d5 e7f7 b2b4 f7e7 h2f4 e7f8 f4c7 f8e8 c7g3 e8f7 g3h4 f7e7 e1f1 e7f7 h4g3 f7e7 g3c7 e7f8 b4b5 f8e8 c7c5 f6f5 f2f3 f5f4 c5b6 e8e7 b6d8 e7d8 f1g1 d8e8 g1g2 e8e7 d5d6 e7e6 g2f2 e6d6 f2f1 d6e7 f1f2 e7e8 c4c5 e8e7 b5b6 e7e6 f2g2 e6d7 g2h2 d7c6 h2h3 c6b7 h3g4 b7c6 h5h6 c6d7 g4h4 d7c6 h4g4 c6b7 g4g5 b7c6 g5f5 c6b7 f5g5 b7c6 g5f4 c6b7'];
  for (const moves of games) { const all = played(moves), game = all.ending ? all : resign(all, 0); assert.ok(looked(game, 10_000).points.length); }
});
