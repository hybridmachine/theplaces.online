import {test} from 'node:test';
import assert from 'node:assert/strict';
import {moveText, parseMove, square} from '../shared/chess/board.ts';
import {resign, type Game} from '../shared/chess/game.ts';
import {closingOf, turningPoints, type TurningPoint} from '../shared/chess/look-back.ts';
import {required} from '../shared/guards.ts';
import {faultOf, faultsOf, isTrueEnd} from './chess-look-back-oracle.ts';
import {looked, searched} from './chess-looked.ts';
import {played} from './chess-table.ts';

// What must not be left out of a look back, nor told twice. Most of these games were played against the ship's company, and the first look back got them wrong.
const told = ({ply, played, better, kind}: TurningPoint) => `${ply} ${moveText(played)} ${moveText(better)} ${kind}`, SEEN = 'I didn\'t see anything go badly wrong.', CLEAN = 'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7';
const said = (game: Game) => looked(game).points.map(({ply, played, better, ledTo}) => `${ply} ${moveText(played)} ${moveText(better)} ${ledTo}`);
const AHEAD = 'e2e4 e7e6 d2d4 b8c6 g1f3 d7d5 e4e5 h7h6 c2c3 a8b8 a2a4 f8e7 b2b4 c6e5 d4e5 c8d7 f1d3 e7b4 c3b4 d7a4 d1a4 b7b5 d3b5 b8b5 a4b5 c7c6 b5c6 d8d7 c6c5 g8e7 a1a7 e8g8 a7d7 e7g6 c5c8 f8c8 e1g1 c8c2 d7d8 g6f8 b1d2 c2a2 d8f8 g8f8', AHEAD_TOO = 'e2e4 d7d6 d2d4 c8d7 g1f3 d7c6 b1c3 c6e4 c3e4 g8f6 e4f6 g7f6 c1d2 h8g8 g2g3 b8d7 f1g2 g8g3 h2g3 f8g7 h1h7 g7f8 h7h3 d7b8 f3g1 b8c6 g3g4 b7b5 g2c6 d8d7 c6d7 e8d7 h3h7 a7a5 g4g5 d6d5 a2a3 a5a4 g5g6 a8b8 d1g4 f6f5 g4f5 d7c6 f5f6 e7f6 g6f7 f8a3 a1a3 b8a8 f7f8q a8f8 h7h6 c6b6 c2c4 d5c4 d4d5 b6c5 d2e3 c5d5 e3d2 d5c6 e1f1 c4c3 a3c3 c6b6 f2f3 c7c5 d2f4 b5b4 c3e3 b6c6 e3e1 a4a3 b2b3 f8f7 g1e2 c5c4 b3c4 b4b3 e2d4 c6c5 d4b3 c5c4 b3d2 c4b4 e1b1 b4c5 d2e4 c5c6 f1g2 a3a2 b1c1 c6b6 h6g6 a2a1q f4e3 b6b5 c1a1 f7f8 g6h6 f6f5 h6b6 b5c4 a1a4 c4d3 a4a3 d3c4 e4d2 c4d5 a3a5';
test('a queen thrown away far ahead is told of, whoever wins', () => {
  assert.match(said(resign(played(AHEAD), 1))[0], /^34 c5c8 \w+ Their rook on f8 took it\. You lost a queen\.$/);
  const won = played(AHEAD_TOO); assert.equal(won.ending?.winner, 0); assert.deepEqual(said(won).map(line => line.replace(/ \w+ Their/, ' Their')), ['44 f5f6 Their pawn on e7 took it. You lost a queen.']);
  // Nor does the judge let the closing pass for either.
  for (const game of [won, resign(played(AHEAD), 1)]) assert.equal(isTrueEnd(game, {title: SEEN, text: ''}), false); assert.equal(isTrueEnd(played(CLEAN), {title: SEEN, text: ''}), true, 'a queen that gives mate is not thrown away');
});

const AROUND = 'h2h4 d7d5 h1h3 c8h3 e2e4 h3c8 e4e5 d5d4 d2d3 b8c6 g2g3 c6e5 d1h5 d8d5 b1c3 e5d3 c2d3 d5h5 c3a4 h5a5 e1d1 a5a4 b2b3 a4c6 c1d2 c6a4 d2c1 a4c6 c1d2 c6a4 d2a5 a4c6 a5d2';
test('the move offered is the best there was, and not one that only goes round again', () => {
  const game = played(AROUND), {points} = looked(game), last = required(points.at(-1), 'a point'); assert.equal(told(last), '30 d2a5 b3a4 chance'); assert.equal(last.ledTo, 'That let a chance go by.'); assert.equal(last.instead, 'Pawn takes a4. This takes their queen on a4 for free.');
  const wrong = {...last, better: parseMove('d2c1'), kind: 'mistake' as const, ledTo: 'Their queen on a4 could have taken it. You\'d have lost a bishop. But dark played something else.'};
  assert.match(faultOf(game, {...wrong, instead: 'Bishop to c1. This loses nothing.'}) ?? '', /goes back to where it was/); assert.match(faultOf(game, {...wrong, instead: 'Bishop to c1. This loses nothing. The same position would have come round again, towards a draw.'}) ?? '', /far better/);
  assert.match(faultOf(game, {...last, instead: `${last.instead} The same position would have come round again, towards a draw.`}) ?? '', /goes back to nothing/);
});

test('a game given up where the same position could have come round for the third time is not called lost', () => {
  const game = resign(played(AROUND.split(' ').slice(0, 30).join(' ')), 0), {before, after} = searched(game, 20_000); assert.doesNotMatch(closingOf(game, before, after).title, /lost/, 'bishop to c1 would have drawn it');
});

test('what wasn\'t taken back is told before anything smaller', () => {
  const games: [moves: string, ply: number, better: string, instead: string, wrong: string, at: string][] = [
    ['d2d4 g8f6 c2c4 d7d5 b1c3 d5c4 c1f4 b8c6 d1d2 d8d4 e1c1 d4d2 c1b1 c8f5', 12, 'f4d2', 'queen on d2', 'Their queen on d2 could have taken your bishop on f4. You\'d have lost a bishop. But dark played something else.', 'f4'],
    ['e2e4 g7g6 g1f3 d7d5 f1c4 d5c4 e1g1 f8g7 d2d3 h7h5 d3c4 c8e6 f1e1 d8d1 c1d2 d1c2', 14, 'e1d1', 'queen on d1', 'Their queen on d1 took your pawn on c2. You couldn\'t help losing more than a pawn.', 'c2'],
    // One that is worth as much as what is lost besides is the plainer thing to tell.
    ['g1f3 d7d6 b2b4 g8f6 c1b2 f6d5 e2e3 e7e5 b4b5 b8d7 e3e4 d5f4 g2g3 f4e6 d2d4 e6d4 f3d4 e5d4 b2d4 c7c5 b5c6 b7c6 b1d2 d7c5 f1c4 c5d7 c4f1 d7c5 c2c3 c5d7 f1h3 d7c5 h3f1 c5d7 f1h3 d7c5 d1g4 c8g4 d4e3 g4c8', 38, 'h3g4', 'queen on g4', 'Their bishop on g4 could have taken your bishop on h3. You\'d have lost a bishop. But dark played something else.', 'h3']
  ];
  for (const [moves, ply, better, lost, wrong, at] of games) {
    const game = resign(played(moves), 0), point = required(looked(game).points.find(one => one.ply === ply), 'a point'); assert.equal(moveText(point.better), better); assert.equal(point.ledTo, 'You didn\'t take back.'); assert.ok(point.instead.includes(`They have just taken your ${lost}, and this takes back.`), point.instead);
    assert.match(faultOf(game, {...point, ledTo: wrong, at: square(at)}) ?? '', /more was passed over/);
  }
});

test('the same slip in the same position is told once', () => {
  const game = played('g1f3 e7e6 b2b3 b8c6 c1b2 b7b5 e2e3 b5b4 c2c4 g7g5 b2h8 f8d6 h8b2 c8b7 h2h3 a7a5 f1d3 h7h5 a2a3 d6f8 d3h7 g5g4 h7g8 g4f3 d1f3 d8e7 f3d1 c6e5 d1f3 e5d3 e1e2 d3e5 e2e1 e5d3 e1e2 a8c8 f3d5 c8a8 d5f3 a8c8 f3d5 e7c5 h1h2 c5e7 h2h1'), {points} = looked(game); assert.equal(new Set(points.map(({played}) => moveText(played))).size, points.length); assert.ok(points.some(({ply}) => ply === 36)); assert.ok(faultsOf(game, [points[0], {...points[0], ply: 40}]).includes('the same slip twice'));
});

test('of a slip made again and again, the one that drew a won game is told', () => {
  const game = played('d2d4 d7d5 c2c4 c8f5 b1c3 e7e6 c1f4 f8b4 d1d2 g8f6 e1c1 f6e4 d2e3 e4c3 b2c3 b4a3 c1d2 b7b6 f2f3 d8h4 f4g5 h4h5 g2g4 h5g6 g4f5 g6f5 d2e1 f5d3 d1d3 d5c4 e3e5 c4d3 e5g7 h8f8 g7f6 f8h8 f6h8 a3f8 e2d3 a7a5 g5f6 b8d7 a2a4 a8c8 h2h4 d7f6 h8f6 c8a8 f6h8 c7c6 h4h5 h7h6 c3c4 e8d7 f1h3 b6b5 h8f6 f8b4 e1f2 b4c5 f6f7 d7c8 h3e6 c8b8 f7e8 b8b7 e8d7 b7b8 d7d8 b8b7 d8d7 b7a6 d7c6 a6a7 c6c7 a7a6 c7c6 a6a7 c6c7 a7a6 c7c6'); assert.equal(game.ending?.kind, 'repetition'); const last = required(looked(game).points.at(-1), 'a point'); assert.equal(last.ply, 80); assert.equal(last.ledTo, 'That brought up the same position for the third time, so the game was drawn.');
});

test('of a lost game that had nothing else in it, what was thrown away at the end is told', () => {
  // As if light had been hopelessly behind all along.
  const game = resign(played('e2e4 e7e5 d1h5 b8c6 h5f7 e8f7 a2a3 a7a6'), 0), {before, after} = searched(game), low = before.map(line => ({...line, score: line.score - 1500})), high = after.map(line => ({...line, score: line.score + 1500}));
  const points = turningPoints(game, low, high); assert.deepEqual(points.map(({ply}) => ply), [4]); assert.equal(points[0].ledTo, 'Their king took your queen. You won a pawn and lost a queen.');
});

test('a mate that dark could have given twice by one move is told once', () => {
  const points = looked(resign(played('e2e4 e7e5 a2a4 d7d5 d2d4 d5e4 g1e2 f8d6 b1c3 g8f6 c1e3 e8d7 d1d2 f6d5 e1c1 f7f6 c3d5 c7c6 d5c3 d8e7 h2h3 b7b5 d4e5 f6e5 c1b1 d7c7 c3e4 d6b4 c2c3 b4a5 e2g3 h8d8 d2e2 d8d1 e2d1 e7d7 d1c1 a7a6 f2f3 d7f7 e4c5 b8d7 c5d3 f7b3 c1e1 d7b6 e1f2 c7b7 g3f5 b7b8 d3f4 b3d5 e3d2 d5d7 f5d4 b8a7 h1h2 d7d5 d4f5 d5d7 f2e1 a5b4 b1a2 b4f8 f1e2 d7d8 f5e7 a8b8 e1h4 a7b7 e2d1 c8g4 e7f5 d8d3 f4h5 b8d8 f5h6 d8d4 d2f4 d3g6 h4d8 d4e4 d8g5 b6d7 d1c2 b7a8 c2d3 d7b8 d3c4 f8c5 h2h1 c5e7 c4d5 e7f8 h1f1 f8d6 g5h4 d6b4 h4f2 b4a5 d5e6 g6g5'), 0), 20_000).points.filter(({ledTo}) => ledTo.includes('Their rook on e4 could have gone to a4')); assert.equal(points.length, 1);
});

test('a pawn that never became a queen isn\'t told of as if it had', () => {
  const {points} = looked(resign(played('f2f4 d7d5 g1f3 b8c6 e2e3 c8d7 f1e2 e7e6 e1g1 b7b5 e2b5 a7a6 b5a4 f8e7 b2b3 g8f6 b1c3 e8g8 a2a3 f6e4 d1e2 e4c3 d2c3 h7h6 c3c4 e7f6 a1b1 d5c4 e3e4 c4b3 e4e5 c6e5 f4e5 d7a4 e5f6 d8d6 f6g7 b3c2 g7f8r d6f8 b1b7 f8c8 b7b4 c8d7 f3e5 a8d8 e5g4 d7d3 e2f2 g8h7 f2g3 d3d7 g3f2 d8f8 f2e2 d7d8 c1f4 a4d7 f4g5 h7g8 g1h1 d7b5 e2e1 d8d5 f1f2 f8b8 e1a1 d5f5 f2f1 b8a8 b4f4 f5e5 g5f6 a8e8 a1e1 e5b2 f1f3 b2a2 f6g5 a2b2 f3h3 b2g7 h3c3 g7g6 g4f2 g6f6 c3d3 f6b2 f2g4 g8f8 d3d6 b2f6 f4c4 e8a8 d6d7 b5c6 c4c5 c6d5 c5a5 f6g6 e1e3 f8e8 e3e5 g6e4 g5d8 a8c8'), 0), 20_000), point = required(points.find(({ledTo}) => ledTo.includes('checkmate on c1')), 'a point'); assert.match(point.ledTo, /could have given checkmate on c1, where it would have become a queen\. But dark /);
});
