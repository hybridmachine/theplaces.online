// Thinks off the page's own thread, so that the sea keeps moving. It answers one question after another and remembers nothing between them.
import {Board, type Move} from '../../../shared/chess/board.ts';
import {OPPONENTS, chooseMove, type OpponentId} from '../../../shared/chess/opponents.ts';
import {search, type Limits, type Line} from '../../../shared/chess/search.ts';

export type Question = {ask: 'move'; fen: string; opponent: OpponentId; seed: number; history: string[]} | {ask: 'lines'; fen: string; limits: Limits};
/** `error` is for a question that has no answer. */
export type Answer = {id: number} & ({move: Move} | {lines: Line[]} | {error: string});

export const answer = (question: Question & {id: number}): Answer => {
  const {id} = question;
  try {
    const board = Board.fromFen(question.fen);
    if (question.ask === 'lines') return {id, lines: search(board, question.limits).lines};
    const opponent = OPPONENTS.find(one => one.id === question.opponent); if (!opponent) throw new RangeError(`nobody called ${question.opponent}`);
    return {id, move: chooseMove(board, opponent, question.seed, question.history)};
  } catch (error) { return {id, error: error instanceof Error ? error.message : String(error)}; }
};

// Only as a worker: the tests ask `answer` directly.
if ('WorkerGlobalScope' in globalThis) self.addEventListener('message', ({data}: MessageEvent<Question & {id: number}>) => self.postMessage(answer(data)));
