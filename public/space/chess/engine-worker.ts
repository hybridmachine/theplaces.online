// Thinks off the page's own thread, so that the sea keeps moving. It says when it is there, answers one question after another
// and remembers nothing between them.
import {Board, START, moveText, type Move} from '../../../shared/chess/board.ts';
import type {Game} from '../../../shared/chess/game.ts';
import {HINT_NODES, hintFrom, threatFrom, type Hint, type Threat} from '../../../shared/chess/guide.ts';
import {closingOf, lookOn, type TurningPoint} from '../../../shared/chess/look-back.ts';
import {OPPONENTS, chooseMove, type OpponentId} from '../../../shared/chess/opponents.ts';
import {search, type Limits, type Line} from '../../../shared/chess/search.ts';
import {WARN, warningFor, type Warning} from '../../../shared/chess/warnings.ts';

/** The moves on which a game turned, or what to say if there were none. */
export interface Look {points: TurningPoint[]; end: {title: string; text: string} | null}
/** What was found of one more move that might be told of, on the way there. */
export interface Weighed {weighed: TurningPoint | null}
/** What the swallow says is worked out here too, from the moves of the game: only they tell taking back from taking for nothing. */
export type Question = {ask: 'move'; fen: string; opponent: OpponentId; seed: number; history: string[]} | {ask: 'lines'; fen: string; limits: Limits} | {ask: 'hint'; moves: readonly Move[]} | {ask: 'threat'; moves: readonly Move[]} | {ask: 'warn'; moves: readonly Move[]; move: Move}
  | {ask: 'look'; game: Game; before: readonly Line[]; after: readonly Line[]; weighed: readonly Weighed['weighed'][]};
/** `error` is for a question that has no answer. */
export type Answer = {id: number} & ({move: Move} | {lines: Line[]} | {hint: Hint} | {threat: Threat} | {warning: Warning | null} | {look: Look} | Weighed | {error: string});

/** The board after these moves, and every position before it. */
const replay = (moves: readonly Move[]) => {
  const board = Board.fromFen(START), history: string[] = [];
  for (const move of moves) { history.push(board.placement()); board.make(move); }
  return {board, history};
};
const guide = (ask: 'hint' | 'threat', moves: readonly Move[]) => {
  const {board, history} = replay(moves), best = (from: Board) => search(from, {nodes: HINT_NODES, lines: 1, history}).lines;
  if (ask === 'hint') return {hint: hintFrom(board, best(board))};
  if (board.inCheck()) return {threat: threatFrom(board, [])};
  // What dark would do if light did nothing.
  const passed = board.clone(); passed.pass(); return {threat: threatFrom(board, best(passed))};
};

/** Whether the move about to be made is a serious mistake. */
const lookOver = (moves: readonly Move[], move: Move): Warning | null => {
  const {board, history} = replay(moves), made = replay([...moves, move]), {nodes} = WARN, [before] = search(board, {nodes, history}).lines;
  // Nothing better can be seen, so there is nothing to say.
  if (!before || moveText(before.moves[0]) === moveText(move)) return null;
  const [after] = search(made.board, {nodes, history: made.history}).lines; return after ? warningFor(board, move, before, after) : null;
};

/** Weighs one more move after those that have been, or says what there is to say. The whole of it would be too long for one question. */
export const lookAgain = (game: Game, before: readonly Line[], after: readonly Line[], weighed: readonly Weighed['weighed'][]): Look | Weighed => {
  const said = lookOn(game, before, after, weighed); return 'points' in said ? {...said, end: said.points.length ? null : closingOf(game, before, after)} : said;
};

/** `blind` has whatever the swallow asks fail, and nothing else. */
export const answer = (question: Question & {id: number}, blind = false): Answer => {
  const {id} = question;
  try {
    if (blind && question.ask !== 'move') throw new Error('Asked to fail.');
    if (question.ask === 'hint' || question.ask === 'threat') return {id, ...guide(question.ask, question.moves)};
    if (question.ask === 'warn') return {id, warning: lookOver(question.moves, question.move)};
    if (question.ask === 'look') { const said = lookAgain(question.game, question.before, question.after, question.weighed); return 'weighed' in said ? {id, ...said} : {id, look: said}; }
    const board = Board.fromFen(question.fen);
    if (question.ask === 'lines') return {id, lines: search(board, question.limits).lines};
    const opponent = OPPONENTS.find(one => one.id === question.opponent); if (!opponent) throw new RangeError(`nobody called ${question.opponent}`);
    return {id, move: chooseMove(board, opponent, question.seed, question.history)};
  } catch (error) { return {id, error: error instanceof Error ? error.message : String(error)}; }
};

// Only as a worker: the tests ask `answer` directly.
if ('WorkerGlobalScope' in globalThis) {
  const fail = new URLSearchParams(self.location.search).get('fail');   // see workersThat
  self.addEventListener('message', ({data}: MessageEvent<Question & {id: number}>) => { const said = answer(data, fail === 'search'); if (fail === 'stop') throw new Error('Asked to fail.'); self.postMessage(said); });
  self.postMessage({ready: true});
}
