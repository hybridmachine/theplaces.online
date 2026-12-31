import {test} from 'node:test';
import assert from 'node:assert/strict';
import {OPPONENTS} from '../shared/chess/opponents.ts';
import {playFixture} from '../scripts/chess-games.ts';
import {estimate, gap, tally} from '../scripts/chess-rating.ts';

const near = (found: number, wanted: number, within: number) => assert.ok(Math.abs(found - wanted) <= within, `${found}, not ${wanted}`);
const results = (wins: number, draws: number, losses: number) =>
  [...Array<number>(wins).fill(1), ...Array<number>(draws).fill(.5), ...Array<number>(losses).fill(0)];

test('a tally counts draws as halves and has a margin', () => {
  const even = tally(results(50, 0, 50)), drawn = tally(results(25, 50, 25));
  assert.deepEqual([even.games, even.points, even.share], [100, 50, .5]);
  near(even.margin, .098, .001);
  // Draws say more about the players than wins and losses do.
  near(drawn.margin, .0696, .001);
});

test('a share of the points is a gap in rating', () => {
  assert.equal(gap(.5), 0);
  near(gap(.75), 191, 1);
  near(gap(.25), -191, 1);
});

test('one level gives the rating and margin of its share', () => {
  const {rating, margin} = estimate([{level: 1600, results: results(75, 0, 25)}]);
  near(rating, 1791, 1);
  near(margin, 78.6, 1);
});

test('levels are pooled, and more games narrow the margin', () => {
  const one = [{level: 1600, results: results(76, 0, 24)}, {level: 1800, results: results(50, 0, 50)}, {level: 2000, results: results(24, 0, 76)}];
  const pooled = estimate(one), alone = estimate([one[1]]);
  near(pooled.rating, 1800, 1);
  assert.ok(pooled.margin < alone.margin);
});

test('a clean sweep has no estimate', () => {
  assert.equal(estimate([{level: 1600, results: results(5, 0, 0)}]).rating, Infinity);
  assert.equal(estimate([{level: 1600, results: results(0, 0, 5)}]).rating, -Infinity);
});

test('a pair of games shares an opening, and the points go to whoever won them', async () => {
  const [boy] = OPPONENTS, captain = OPPONENTS[4];
  const pair = await Promise.all([6, 7].map(number => playFixture({number, first: captain, second: boy})));
  assert.deepEqual(pair.map(({points, ending}) => [points, ending]), [[1, 'checkmate'], [1, 'checkmate']]);
  assert.equal((await playFixture({number: 6, first: boy, second: captain})).points, 0);
  const [one, other] = pair.map(({moves}) => moves.split(' '));
  assert.deepEqual(one.slice(0, 4), other.slice(0, 4));
  // Light mates with an odd number of half-moves, dark with an even one.
  assert.deepEqual([one.length % 2, other.length % 2], [1, 0]);
  assert.deepEqual(await playFixture({number: 6, first: captain, second: boy}), pair[0]);
});
