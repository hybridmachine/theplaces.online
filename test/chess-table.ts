// A game of chess with everything round it made up: the clock, the opponent and the browser's storage.
import {Board, START, moveText, parseMove, square, type Move} from '../shared/chess/board.ts';
import {newGame, play as playMove} from '../shared/chess/game.ts';
import {hintFrom, threatFrom} from '../shared/chess/guide.ts';
import {closingOf, turningPoints} from '../shared/chess/look-back.ts';
import {pack, unpack, type Kept} from '../shared/chess/record.ts';
import {OPPONENTS, chooseMove} from '../shared/chess/opponents.ts';
import {search, type Line} from '../shared/chess/search.ts';
import {warningFor} from '../shared/chess/warnings.ts';
import {required} from '../shared/guards.ts';
import {Cancelled, type Engine} from '../public/space/chess/engine.ts';
import {CHESS_KEY, ChessMemory} from '../public/space/chess/memory.ts';
import {ChessPlay, type PlayOptions} from '../public/space/chess/play.ts';

export const played = (moves: string) => moves.split(' ').filter(Boolean).reduce((game, move) => playMove(game, parseMove(move)), newGame());
export const kept = (moves: string, over: Partial<Kept> = {}): Kept => ({opponent: 'cook', minutes: 0, warnings: false, game: played(moves), left: null, seed: 1234, intro: false, ...over});
export const browser = (game?: Kept, rev = 1) => {
  const texts = new Map<string, string>(); if (game) texts.set(CHESS_KEY, JSON.stringify(pack(game, rev)));
  return {texts, getItem: (key: string) => texts.get(key) ?? null, setItem: (key: string, text: string) => { texts.set(key, text); }, removeItem: (key: string) => { texts.delete(key); }};
};
export const stored = (storage: Pick<Storage, 'getItem'> | null | undefined) => required(unpack(JSON.parse(required(storage?.getItem(CHESS_KEY), 'a record'))), 'a game').kept;
export const text = (moves: readonly Move[]) => moves.map(moveText).join(' ');

export type Question = {fen: string; opponent: string; seed: number; history: string[]};
/** Something the swallow was asked: which, and after which moves. To look a move over, it is told that as well. */
export interface Wonder {what: 'hint' | 'threat' | 'warn' | 'look'; moves: string; move?: string}
// What is said of a game is worked out once for all the tests that look back at it.
const known = new Map<string, Awaited<ReturnType<Engine['look']>>>();
const lookAt: Engine['look'] = async (game, before, after) => {
  const key = JSON.stringify([game, before, after]), found = known.get(key); if (found) return found;
  const points = turningPoints(game, before, after), look = {points, end: points.length ? null : closingOf(game, before, after)}; known.set(key, look); return look;
};
/** Answers when told to: from a list, or as the real opponent would. */
export function opponent(replies = '') {
  const list = replies.split(' ').filter(Boolean), asked: Question[] = [], wondered: Wonder[] = [], searched: string[] = [];
  let waiting: {question: Question; resolve(move: Move): void; reject(error: unknown): void} | null = null, cancelled = 0, disposed = 0;
  // A question from the swallow. Without words of the test's own, it is answered as the worker would, only sooner.
  let wondering: {tell(found?: unknown): void; reject(error: unknown): void} | null = null;
  const cancel = () => { const was = waiting ?? wondering; waiting = wondering = null; if (was) { cancelled++; was.reject(new Cancelled()); } };
  const wonder = <T>(what: Wonder['what'], moves: readonly Move[], think: (board: Board) => T, more: Partial<Wonder> = {}) => new Promise<T>((resolve, reject) => {
    cancel(); wondered.push({what, moves: text(moves), ...more}); const board = Board.fromFen(START); for (const move of moves) board.make(move);
    wondering = {tell: found => { resolve(found === undefined ? think(board) : found as T); }, reject};
  });
  const best = (board: Board) => search(board, {nodes: 2000, lines: 1}).lines;
  const engine: Engine = {
    chooseMove: (fen, opponent, seed, history) => new Promise((resolve, reject) => { cancel(); const question = {fen, opponent, seed, history}; asked.push(question); waiting = {question, resolve, reject}; }),
    hint: moves => wonder('hint', moves, board => hintFrom(board, best(board))),
    threat: moves => wonder('threat', moves, board => { const passed = board.clone(); if (board.inCheck()) return threatFrom(board, []); passed.pass(); return threatFrom(board, best(passed)); }),
    warn: (moves, move) => wonder('warn', moves, board => { const made = board.clone(); made.make(move); return warningFor(board, move, best(board)[0], best(made)[0]); }, {move: moveText(move)}),
    // A look back asks for one position after another, and then what to say of them all.
    lines: (fen, {history}) => new Promise((resolve, reject) => { cancel(); searched.push(fen); wondering = {tell: found => { resolve(found === undefined ? search(Board.fromFen(fen), {nodes: 2000, history}).lines : found as Line[]); }, reject}; }),
    look: (game, before, after) => wonder('look', game.moves, () => lookAt(game, before, after)).then(look => look),
    cancel, dispose() { disposed++; cancel(); }
  };
  return {
    engine, asked, wondered, searched, get wondering() { return wondering !== null; },
    /** The swallow's answer comes. */
    async tell(found?: unknown) { const was = wondering; wondering = null; was?.tell(found); await settled(); },
    get waiting() { return waiting !== null; }, get cancelled() { return cancelled; }, get disposed() { return disposed; },
    fail(error: unknown) { const was = waiting ?? wondering; waiting = wondering = null; was?.reject(error); },
    answer(move = list.shift()) {
      const was = waiting; if (!was) return; waiting = null;
      const {fen, seed, history} = was.question; was.resolve(move ? parseMove(move) : chooseMove(Board.fromFen(fen), OPPONENTS[0], seed, history));
    }
  };
}
export const settled = () => new Promise<void>(resolve => { setImmediate(resolve); });

export function table({storage = browser(), replies = '', slow = false, ...over}: {storage?: ConstructorParameters<typeof ChessMemory>[0]['storage']; replies?: string; slow?: boolean} & Partial<PlayOptions> = {}) {
  const crew = opponent(replies), said: string[] = [], cues: string[] = [], phases: string[] = [], failures: unknown[] = [], lost: unknown[] = []; let time = 5000, changes = 0;
  const play: ChessPlay = new ChessPlay({
    engine: crew.engine, memory: new ChessMemory({storage}), now: () => time, random: () => .5, announce: line => { said.push(line); }, cue: name => { cues.push(name); }, failed: error => { failures.push(error); }, unanswered: error => { lost.push(error); },
    changed: () => { changes++; if (phases.at(-1) !== play.phase) phases.push(play.phase); }, ...over
  });
  return {
    play, crew, said, cues, phases, failures, lost, storage, get time() { return time; }, get changes() { return changes; },
    /** Lets this much time go by, a frame at a time. */
    async wait(ms: number, each = (_time: number) => {}) {
      for (const end = time + ms; time < end;) { time = Math.min(end, time + 50); if (crew.waiting && !slow) crew.answer(); await settled(); play.frame(time); each(time); }
    },
    /** The device sleeps, or the page is hidden: time goes by and no frame is drawn. */
    sleep(ms: number) { time += ms; },
    tap(...names: (string | null)[]) { for (const name of names) play.tap(name === null ? null : square(name)); },
    move(way: string) { play.tryMove(square(way.slice(0, 2)), square(way.slice(2, 4))); },
    get moves() { return text(play.moves); }
  };
}
