import type {Board, Move} from './board.ts';
import {taken} from './game.ts';
import {search} from './search.ts';
import type {Line} from './search.ts';

export type OpponentId = 'boy' | 'cook' | 'carpenter' | 'naturalist' | 'captain';
/**
 * How one of the crew plays. `nodes` and `depth` limit how far it looks. `miss` is the chance, from 0 to 1, that it moves
 * without looking at the reply, and then that any one move escapes its notice. `greed` is what a capture seems worth
 * beyond the truth, and `spread` how much worse than the best a move may look and still be played, both in hundredths
 * of a pawn.
 */
export interface Opponent {
  id: OpponentId; name: string; label: string; nodes: number; depth: number; miss: number; greed: number; spread: number
}

/** Weakest first. */
export const OPPONENTS: readonly Opponent[] = [
  {id: 'boy', name: 'The ship\'s boy', label: 'New to chess', nodes: 20_000, depth: 1, miss: .3, greed: 40, spread: 60},
  {id: 'cook', name: 'The cook', label: 'Casual', nodes: 20_000, depth: 2, miss: .1, greed: 40, spread: 40},
  {id: 'carpenter', name: 'The carpenter', label: 'Improving', nodes: 40_000, depth: 3, miss: .05, greed: 10, spread: 30},
  {id: 'naturalist', name: 'The naturalist', label: 'Experienced', nodes: 4000, depth: 60, miss: .005, greed: 0, spread: 10},
  {id: 'captain', name: 'The captain', label: 'Strongest', nodes: 4000, depth: 60, miss: 0, greed: 0, spread: 10}
];

// The captain plays his best move once this many half-moves have been made. Until then his `spread` varies his openings.
const OPENING = 8;
// How many moves are compared when one is to be picked from several, and enough for every legal move there could be.
const COMPARED = 6, EVERY = 256;

// Whole numbers from 0 to 2^32 - 1, the same for the same seed and turn.
const lots = (seed: number, turn: number) => {
  let state = Math.imul(seed ^ 0x2545f491, 0x9e3779b1) ^ Math.imul(turn + 1, 0x85ebca6b);
  return () => {
    state = state + 0x6d2b79f5 | 0;
    let drawn = Math.imul(state ^ state >>> 15, state | 1);
    drawn ^= drawn + Math.imul(drawn ^ drawn >>> 7, drawn | 61);
    return (drawn ^ drawn >>> 14) >>> 0;
  };
};

/**
 * The move the opponent makes, with how good it believes the move to be, in hundredths of a pawn for itself. See
 * `chooseMove`.
 */
export const consider = (board: Board, opponent: Opponent, seed: number, history: readonly string[]): {move: Move; score: number} => {
  const {id, nodes, depth, miss, greed} = opponent, draw = lots(seed, history.length), chance = (odds: number) => draw() < odds * 2 ** 32;
  const spread = id === 'captain' && history.length >= OPENING ? 0 : opponent.spread;
  let seen: Line[];
  if (chance(miss)) {
    // A glance judges each move by how things stand straight after it, so it overlooks the reply, and it takes in only
    // some of the moves.
    const glanced = search(board, {nodes: 0, lines: EVERY, history}).lines;
    seen = glanced.filter(() => !chance(miss));
    if (!seen.length) seen = glanced;
  } else seen = search(board, {nodes, depth, lines: spread || greed ? COMPARED : 1, history}).lines;
  if (!seen.length) throw new RangeError('the game is over');
  // Mates a few moves apart score almost alike, so picking among them would put a win off again and again.
  const [{moves: [quickest], score: sure, mate}] = seen;
  if (mate !== null && mate > 0) return {move: quickest, score: sure};

  const tempting = seen.map(({moves: [move], score}) => ({move, score, appeal: score + (greed && taken(board, move) ? greed : 0)}));
  const best = Math.max(...tempting.map(({appeal}) => appeal));
  const open = tempting.map(({appeal}) => Math.max(0, spread + 1 - (best - appeal)));
  let left = draw() % open.reduce((sum, weight) => sum + weight, 0);
  const picked = open.findIndex(weight => (left -= weight) < 0);
  return {move: tempting[picked].move, score: tempting[picked].score};
};

/**
 * The move the opponent makes in the position. `history` holds the `placement()` of every earlier position of the game,
 * from the first. The same four always give the same move, so a game taken up again goes on as it would have. The board
 * is left alone.
 * @throws RangeError when there is no legal move or `history` holds something that isn't a placement.
 */
export const chooseMove = (board: Board, opponent: Opponent, seed: number, history: readonly string[]): Move =>
  consider(board, opponent, seed, history).move;
