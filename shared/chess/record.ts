import {LIGHT, DARK, moveText, parseMove} from './board.ts';
import type {Side} from './board.ts';
import {playAll, resign, runOut, boardOf, canEverWin} from './game.ts';
import type {Game} from './game.ts';
import {MINUTES} from './clock.ts';
import {OPPONENTS} from './opponents.ts';
import type {OpponentId} from './opponents.ts';
import {isRecord, safeInteger} from '../guards.ts';
import {CHESS_VERSION} from '../lakeside-chess.ts';

export interface Setup {opponent: OpponentId; minutes: 0 | 10 | 15 | 30; warnings: boolean}
/** A game as it is kept. `left` is null when untimed, and `intro` is true while the gentle start isn't finished. */
export interface Kept extends Setup {game: Game; left: [number, number] | null; seed: number; intro: boolean}

export const VERSION = CHESS_VERSION;

/** Whether something saved comes from a later version of this code. It isn't damaged, only not for us to read or touch. */
export const isAhead = (value: unknown) => isRecord(value) && safeInteger(value.version) && value.version > VERSION;

// What the moves can't show: a resignation or a clock running out, and `by` which side, the one that resigned or ran out
// (so the one that didn't win). Mate and the draws are worked out again by replaying.
const stopped = (game: Game): {over: 'resigned' | 'time' | null; by: Side | null} => {
  const {ending} = game;
  if (ending?.kind === 'resigned' || ending?.kind === 'time') return {over: ending.kind, by: ending.winner ? LIGHT : DARK};
  // A draw on time: the one who ran out is the one the other could never have mated, and so the one who could still win.
  if (ending?.kind === 'time-draw') return {over: 'time', by: canEverWin(boardOf(game), LIGHT) ? LIGHT : DARK};
  return {over: null, by: null};
};

// `out` is the side whose time ran out, or null. It has none left, and until then neither side is without.
const clocksOf = (left: unknown, minutes: number, out: unknown): {left: [number, number] | null} | null => {
  if (!minutes) return left === null && out === null ? {left: null} : null;
  if (!Array.isArray(left) || left.length !== 2) return null;
  const [light, dark]: unknown[] = left, isTime = (ms: unknown, side: Side): ms is number =>
    typeof ms === 'number' && (side === out ? ms === 0 : ms > 0 && ms <= minutes * 60_000);
  return isTime(light, LIGHT) && isTime(dark, DARK) ? {left: [light, dark]} : null;
};

/**
 * What the browser keeps: the moves as text, such as 'e2e4 e7e5'. `waiting` is only for the cabin: begun and not over.
 * @throws RangeError for clocks, a seed or a revision that `unpack` would refuse, which only a mistake here could hand it.
 */
export const pack = ({opponent, minutes, warnings, game, left, seed, intro}: Kept, rev: number): unknown => {
  const end = stopped(game), clocks = clocksOf(minutes ? left : null, minutes, end.over === 'time' ? end.by : null);
  if (!clocks || !safeInteger(seed) || !safeInteger(rev) || rev < 1) throw new RangeError('not a game that could be read back');
  return {
    version: VERSION, rev, opponent, minutes, warnings, moves: game.moves.map(moveText).join(' '),
    left: clocks.left, seed, intro, ...end, waiting: game.moves.length > 0 && !game.ending,
  };
};

// Every move is played again, so this throws at the first one that isn't legal or that follows the end.
const replay = (moves: string, over: unknown, by: unknown): Game | null => {
  const game = playAll((moves ? moves.split(' ') : []).map(parseMove));
  if (over === null) return by === null ? game : null;
  if (by !== LIGHT && by !== DARK) return null;
  if (over === 'resigned') return resign(game, by);
  return over === 'time' ? runOut(game, by) : null;
};

/**
 * The saved game, or null if any part of it is not to be trusted. An opponent that isn't in OPPONENTS makes it so, and so does a move after
 * the end. To rename or add an opponent, or to have a rule end games sooner, therefore takes a new version: see test/chess-saved.test.ts.
 */
export const unpack = (value: unknown): {kept: Kept; rev: number} | null => {
  if (!isRecord(value) || value.version !== VERSION) return null;
  const {rev, warnings, moves, seed, intro, over, by} = value;
  const opponent = OPPONENTS.find(({id}) => id === value.opponent)?.id;
  const minutes = MINUTES.find(each => each === value.minutes);
  if (!safeInteger(rev) || rev < 1 || !opponent || minutes === undefined || !safeInteger(seed)) return null;
  if (typeof warnings !== 'boolean' || typeof intro !== 'boolean' || typeof moves !== 'string') return null;
  const clocks = clocksOf(value.left, minutes, over === 'time' ? by : null);
  if (!clocks) return null;
  let game;
  try { game = replay(moves, over, by); } catch { return null; }
  return game ? {kept: {opponent, minutes, warnings, game, left: clocks.left, seed, intro}, rev} : null;
};
