// Asks the workers what to play. If one dies over a question, or never answers it, another is asked once more.
import type {Board, Move, Square} from '../../../shared/chess/board.ts';
import {taken, type Game} from '../../../shared/chess/game.ts';
import {MOST_ATTACKS, type Attack, type Hint, type Threat} from '../../../shared/chess/guide.ts';
import {LOOK, type TurningPoint} from '../../../shared/chess/look-back.ts';
import type {OpponentId} from '../../../shared/chess/opponents.ts';
import type {Limits, Line} from '../../../shared/chess/search.ts';
import type {Warning} from '../../../shared/chess/warnings.ts';
import {isRecord, safeInteger} from '../../../shared/guards.ts';
import type {Look, Question, Weighed} from './engine-worker.ts';

/** One question at a time: asking another, like `cancel`, rejects the first with `Cancelled`. The same question always has the same answer. */
export interface Engine {
  /** `history` holds the `placement()` of every earlier position of the game. */
  chooseMove(fen: string, opponent: OpponentId, seed: number, history: string[]): Promise<Move>;
  lines(fen: string, limits: Limits): Promise<Line[]>;
  /** What to say about the best move after these, from the start of the game, and about the worst the other side could do. */
  hint(moves: readonly Move[]): Promise<Hint>;
  threat(moves: readonly Move[]): Promise<Threat>;
  /** What to say before `move` is made after these, or null if it is no serious mistake. */
  warn(moves: readonly Move[], move: Move): Promise<Warning | null>;
  /**
   * What to say of a finished game, from the best line before and after each of light's moves. It is asked again and again, with all that has been
   * `weighed` so far, in order, until there is nothing more to weigh.
   */
  look(game: Game, before: readonly Line[], after: readonly Line[], weighed: readonly Weighed['weighed'][]): Promise<Look | Weighed>;
  cancel(): void;
  dispose(): void;
}
export class Cancelled extends Error { constructor() { super('the question was withdrawn'); this.name = 'Cancelled'; } }

/** What the engine needs of a worker. */
export interface EngineWorker extends EventTarget {postMessage(message: unknown): void; terminate(): void}

const isSquare = (value: unknown): value is Square => safeInteger(value) && value >= 0 && value < 64, isText = (value: unknown): value is string => typeof value === 'string';
const isMove = (value: unknown): value is Move => isRecord(value) && isSquare(value.from) && isSquare(value.to) && [0, 2, 3, 4, 5].some(kind => kind === value.promotion);
const isLine = (value: unknown): value is Line => isRecord(value) && Array.isArray(value.moves) && value.moves.every(isMove) && typeof value.score === 'number' && (value.mate === null || typeof value.mate === 'number');
const areLines = (value: unknown): value is Line[] => Array.isArray(value) && value.every(isLine);
const areSquares = (value: unknown): value is Square[] => Array.isArray(value) && value.every(isSquare);
const isThreat = (value: unknown): value is Threat => isRecord(value) && isText(value.text) && areSquares(value.squares);
const areAttacks = (value: unknown): value is Attack[] => Array.isArray(value) && value.length <= MOST_ATTACKS && value.every(each => isRecord(each) && isSquare(each.from) && isSquare(each.on));
const isHint = (value: unknown): value is Hint => {
  if (!isRecord(value) || !isRecord(value.look) || !isRecord(value.move)) return false;
  const {nudge, look, move} = value;
  return isText(nudge) && isSquare(look.square) && areSquares(look.reach) && isText(look.text)
    && isMove(move.move) && isText(move.reason) && (move.caution === null || isText(move.caution)) && Array.isArray(move.next) && move.next.every(isText) && areAttacks(move.attacks);
};
const isWarning = (value: unknown): value is Warning => isRecord(value) && isMove(value.reply) && isText(value.title) && isText(value.text) && isSquare(value.at) && areSquares(value.squares) && areAttacks(value.strikes)
  && (value.kind === 'mate' ? safeInteger(value.in) && value.in > 0 : value.kind === 'loses' && [1, 2, 3, 4, 5].some(kind => kind === value.piece));
const isPoint = (value: unknown): value is TurningPoint => isRecord(value) && safeInteger(value.ply) && value.ply >= 0 && value.ply % 2 === 0 && isMove(value.played) && isMove(value.better) && (value.kind === 'mistake' || value.kind === 'chance')
  && isText(value.title) && isText(value.ledTo) && isText(value.instead) && typeof value.sure === 'boolean' && isSquare(value.at) && areSquares(value.squares) && areAttacks(value.strikes);
const isLook = (value: unknown): value is Look => isRecord(value) && Array.isArray(value.points) && value.points.length <= LOOK.told && value.points.every(isPoint)
  && (value.points.length ? value.end === null : isRecord(value.end) && isText(value.end.title) && isText(value.end.text));

/** `waited` is for how many seconds, whoever it was waiting for. */
interface Asked {id: number; question: Question; tries: number; waited: number; settle(data: Record<string, unknown>): boolean; reject(error: unknown): void}

/** One of those who can think, with the question it was given. It goes on with that even if nobody wants the answer any more. */
interface Hand {readonly worker: EngineWorker; busy: Asked | null; waited: number; isAboard: boolean}

// Two, so that there is one to ask while the other finishes what was withdrawn, or in the place of one that has stopped. Both come with the
// opening, since neither could be had later without a connection.
const CREW = 2;
/**
 * For how many seconds a question may go unanswered. Then whoever has it is taken to have stopped. On an M1 the longest in 260 games was to weigh one
 * move of a look back, 1.2 s. The longest hint and threat took .4 s, a warning .12 and a move .01. So a phone may be more than twenty times slower.
 */
export const PATIENCE = 30;

// How often a question is put before it is given up. So nobody waits longer than twice as long for an answer that never comes.
const TRIES = 2;

/** `fail` stands for what can go wrong with a worker: see chessFault. */
export const workersThat = (fail: string | null = null) => {
  let count = 0;
  return (): EngineWorker => {
    const url = new URL('./engine-worker.js', import.meta.url), stops = fail === 'engine' ? 1 : fail === 'engine-twice' ? Infinity : 0;
    if (count++ < stops) url.search = '?fail=stop'; else if (fail === 'search') url.search = '?fail=search';
    return new Worker(url, {type: 'module'});
  };
};

export function createEngine(spawn: () => EngineWorker = workersThat()): Engine & {
  /** Sends for them before there is anything to ask, and resolves when the first has come. Rejects if it can't. */
  ready(): Promise<void>;
} {
  const crew: Hand[] = []; let asked: Asked | null = null, count = 0, closed = false, watch: ReturnType<typeof setInterval> | null = null, opening: {resolve(): void; reject(error: unknown): void} | null = null;
  /** Counts only the seconds in which the page is awake: a phone that sleeps stops its workers too. */
  const keepWatch = () => {
    if (!crew.some(({busy}) => busy)) { if (watch !== null) clearInterval(watch); watch = null; return; }
    watch ??= setInterval(() => {
      const error = new Error('the engine never answered'), question = asked, isLate = !!question && ++question.waited >= TRIES * PATIENCE;
      for (const hand of crew.filter(one => one.busy && ++one.waited >= PATIENCE)) lose(hand, error);
      // It may have had to wait for somebody else's turn to be over first, or for one who never came.
      if (isLate && question === asked) { asked = null; question.reject(error); }
    }, 1000);
  };
  const dismiss = (hand: Hand) => { crew.splice(crew.indexOf(hand), 1); hand.worker.terminate(); };
  const lose = (hand: Hand, error: unknown) => {
    if (!crew.includes(hand)) return;
    const {busy} = hand; dismiss(hand); if (opening) { opening.reject(error); opening = null; }
    if (busy && busy === asked) again(busy, error); else put();
    if (busy) reserve();
    keepWatch();
  };
  const hire = (): Hand => {
    const worker = spawn(), hand: Hand = {worker, busy: null, waited: 0, isAboard: false}; crew.push(hand);
    worker.addEventListener('message', event => { if (crew.includes(hand)) hear(hand, 'data' in event ? event.data : null); });
    for (const type of ['error', 'messageerror']) worker.addEventListener(type, event => { event.preventDefault(); lose(hand, new Error('the engine stopped working')); });
    return hand;
  };
  /** Another to turn to. Without a connection there is none to be had, so one that never comes is sent for again only with the next question. */
  const reserve = () => { while (!closed && crew.length < CREW) try { hire(); } catch { return; } };
  const hear = (hand: Hand, data: unknown) => {
    if (!isRecord(data)) return;
    if (data.ready === true) {
      hand.isAboard = true; if (opening) { opening.resolve(); opening = null; reserve(); }
      // One more than there should be came for one who is busy with what nobody wants. If there no longer is such a one, it isn't needed itself.
      if (crew.length > CREW) dismiss(crew.find(({busy}) => busy && busy !== asked) ?? hand);
      put(); keepWatch(); return;
    }
    const {busy} = hand; if (!busy || data.id !== busy.id) return;
    if (busy === asked) {
      if (typeof data.error === 'string') { asked = null; busy.reject(new Error(data.error)); }
      else if (busy.settle(data)) asked = null;
      else { lose(hand, new Error('the engine\'s answer made no sense')); return; }
    }
    hand.busy = null; put(); keepWatch();
  };
  const again = (question: Asked, error: unknown) => { if (question.tries < TRIES) put(); else { asked = null; question.reject(error); } };
  /** Gives the question in hand to somebody who is free. If nobody is, it waits for whoever is done first, or comes first. Only where nobody has come yet is it given to one on the way. */
  const put = () => {
    const question = asked; if (!question || crew.some(({busy}) => busy === question)) return;
    let hand = crew.find(({busy, isAboard}) => !busy && isAboard); if (!hand && crew.some(({isAboard}) => isAboard)) return;
    hand ??= crew.find(({busy}) => !busy); if (!hand && crew.length >= CREW) return;
    question.tries++;
    try { hand ??= hire(); hand.busy = question; hand.waited = 0; hand.worker.postMessage({...question.question, id: question.id}); } catch (error) { if (hand) lose(hand, error); else again(question, error); return; }
    keepWatch();
  };
  /** Rejects the question in hand. A search can't be interrupted, so whoever has it goes on to the end, unless it is replaced, and the other is asked next. */
  const cancel = () => { const dropped = asked; asked = null; dropped?.reject(new Cancelled()); };
  const ask = <T>(question: Question, read: (data: Record<string, unknown>) => T | null) => new Promise<T>((resolve, reject) => {
    cancel(); if (closed) { reject(new Cancelled()); return; }
    asked = {id: ++count, question, tries: 0, waited: 0, reject, settle: data => { const found = read(data); if (found === null) return false; resolve(found); return true; }};
    put(); if (!asked) return; reserve();
    // Nobody is free, as they are busy with what nobody wants. Another is sent for, and it is seen who is ready first: it, or one of them.
    if (crew.length === CREW && !crew.some(({busy}) => busy === asked)) { try { hire(); } catch { return; } put(); }
  });
  return {
    chooseMove: (fen, opponent, seed, history) => ask({ask: 'move', fen, opponent, seed, history}, ({move}) => isMove(move) ? move : null),
    lines: (fen, limits) => ask({ask: 'lines', fen, limits}, ({lines}) => areLines(lines) ? lines : null),
    hint: moves => ask({ask: 'hint', moves}, ({hint}) => isHint(hint) ? hint : null),
    threat: moves => ask({ask: 'threat', moves}, ({threat}) => isThreat(threat) ? threat : null),
    // Nothing to say is an answer too, so it comes wrapped.
    warn: async (moves, move) => (await ask({ask: 'warn', moves, move}, ({warning}) => warning === null || isWarning(warning) ? {warning} : null)).warning,
    look: (game, before, after, weighed) => ask({ask: 'look', game: {moves: game.moves, ending: game.ending}, before, after, weighed}, ({look, weighed: found}): Look | Weighed | null => isLook(look) ? look : found === null || isPoint(found) ? {weighed: found} : null),
    ready: () => new Promise((resolve, reject) => { if (closed) { reject(new Cancelled()); return; } opening = {resolve, reject}; try { hire(); } catch (error) { opening = null; reject(error); } }),
    cancel, dispose() { closed = true; cancel(); opening?.reject(new Cancelled()); opening = null; for (const hand of [...crew]) dismiss(hand); keepWatch(); }
  };
}

// The engine answers at once, which would feel careless. In ms, from the player's move to the reply.
const PAUSE = {quick: 1000, quickSpread: 400, least: 1300, spread: 1300, choice: 900};
/**
 * How long an opponent should seem to think before `reply`, from 1 to 3.5 seconds. `board` is the position it replies to, `last` the move
 * that led there if that took something, and `lot` a random number from 0 to 1. Taking straight back, or having no choice, is quick.
 */
export const pauseFor = (board: Board, last: Move | null, reply: Move, lot: number): number => {
  const choices = board.moves().length, back = last !== null && reply.to === last.to && taken(board, reply) !== null;
  if (choices === 1 || back) return PAUSE.quick + PAUSE.quickSpread * lot;
  return PAUSE.least + PAUSE.spread * lot + PAUSE.choice * Math.min(1, choices / 40);
};
