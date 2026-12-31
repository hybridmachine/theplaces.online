/** What one player's results against another come to: 1 for a win, .5 for a draw, 0 for a loss. */
export interface Tally {games: number; points: number; share: number; margin: number}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const spreadOf = (results: readonly number[], mean: number) => sum(results.map(result => (result - mean) ** 2)) / results.length;

/** The points, their share of all there were, and that share's 95% margin. */
export const tally = (results: readonly number[]): Tally => {
  const games = results.length, points = sum(results), share = points / games;
  return {games, points, share, margin: 1.96 * Math.sqrt(spreadOf(results, share) / games)};
};

/** How many rating points ahead a player is who takes this share of the points. */
export const gap = (share: number) => 400 * Math.log10(share / (1 - share));

const expected = (rating: number, level: number) => 1 / (1 + 10 ** ((level - rating) / 400));

/**
 * The one rating that best explains results against players of several levels, with its 95% margin. It is infinite when
 * every game was won or every game lost, and its margin then means nothing.
 */
export const estimate = (levels: readonly {level: number; results: readonly number[]}[]): {rating: number; margin: number} => {
  const points = sum(levels.map(({results}) => sum(results))), games = sum(levels.map(({results}) => results.length));
  if (points === 0 || points === games) return {rating: points ? Infinity : -Infinity, margin: Infinity};
  // The likeliest rating is the one whose expected points are those taken, and they rise with it.
  let low = -2000, high = 6000;
  while (high - low > .01) {
    const middle = (low + high) / 2;
    if (sum(levels.map(({level, results}) => results.length * expected(middle, level))) < points) low = middle; else high = middle;
  }
  const slope = sum(levels.map(({level, results}) => results.length * expected(low, level) * (1 - expected(low, level)))) * Math.LN10 / 400;
  const spread = sum(levels.map(({results}) => results.length ? results.length * spreadOf(results, tally(results).share) : 0));
  return {rating: low, margin: 1.96 * Math.sqrt(spread) / slope};
};
