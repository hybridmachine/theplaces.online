// Asks the worker what to play. A worker that dies is replaced once and asked again.
import type {Board, Move, Square} from '../../../shared/chess/board.ts';
import {taken, type Game} from '../../../shared/chess/game.ts';
import {MOST_ATTACKS, type Attack, type Hint, type Threat} from '../../../shared/chess/guide.ts';
import {LOOK, type TurningPoint} from '../../../shared/chess/look-back.ts';
import type {OpponentId} from '../../../shared/chess/opponents.ts';
import type {Limits, Line} from '../../../shared/chess/search.ts';
import type {Warning} from '../../../shared/chess/warnings.ts';
import {isRecord, safeInteger} from '../../../shared/guards.ts';
import type {Look, Question} from './engine-worker.ts';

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
  /** What to say of a finished game, from the best line before and after each of light's moves. */
  look(game: Game, before: readonly Line[], after: readonly Line[]): Promise<Look>;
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

interface Asked {id: number; question: Question; tries: number; settle(data: Record<string, unknown>): boolean; reject(error: unknown): void}

const startWorker = (): EngineWorker => new Worker(new URL('./engine-worker.js', import.meta.url), {type: 'module'});

export function createEngine(spawn: () => EngineWorker = startWorker): Engine {
  let worker: EngineWorker | null = null, asked: Asked | null = null, count = 0, closed = false;
  const stop = () => { worker?.terminate(); worker = null; };
  /** Rejects the question in hand. A search can't be interrupted, so the worker goes with it, and the next question starts another. */
  const cancel = () => { const dropped = asked; if (!dropped) return; asked = null; stop(); dropped.reject(new Cancelled()); };
  const died = (error: unknown) => {
    stop(); if (!asked) return;
    if (asked.tries < 2) { put(asked); return; }
    const {reject} = asked; asked = null; reject(error);
  };
  const start = () => {
    const mine = spawn(), current = () => mine === worker;
    mine.addEventListener('message', event => {
      const data: unknown = 'data' in event ? event.data : null;
      if (!current() || !asked || !isRecord(data) || data.id !== asked.id) return;
      const {settle, reject} = asked;
      if (typeof data.error === 'string') { asked = null; reject(new Error(data.error)); }
      else if (settle(data)) asked = null;
      else died(new Error('the engine\'s answer made no sense'));
    });
    for (const type of ['error', 'messageerror']) mine.addEventListener(type, event => { event.preventDefault(); if (current()) died(new Error('the engine stopped working')); });
    return mine;
  };
  const put = (question: Asked) => {
    question.tries++;
    try { worker ??= start(); worker.postMessage({...question.question, id: question.id}); } catch (error) { died(error); }
  };
  const ask = <T>(question: Question, read: (data: Record<string, unknown>) => T | null) => new Promise<T>((resolve, reject) => {
    cancel(); if (closed) { reject(new Cancelled()); return; }
    asked = {id: ++count, question, tries: 0, reject, settle: data => { const found = read(data); if (found === null) return false; resolve(found); return true; }};
    put(asked);
  });
  return {
    chooseMove: (fen, opponent, seed, history) => ask({ask: 'move', fen, opponent, seed, history}, ({move}) => isMove(move) ? move : null),
    lines: (fen, limits) => ask({ask: 'lines', fen, limits}, ({lines}) => areLines(lines) ? lines : null),
    hint: moves => ask({ask: 'hint', moves}, ({hint}) => isHint(hint) ? hint : null),
    threat: moves => ask({ask: 'threat', moves}, ({threat}) => isThreat(threat) ? threat : null),
    // Nothing to say is an answer too, so it comes wrapped.
    warn: async (moves, move) => (await ask({ask: 'warn', moves, move}, ({warning}) => warning === null || isWarning(warning) ? {warning} : null)).warning,
    look: (game, before, after) => ask({ask: 'look', game: {moves: game.moves, ending: game.ending}, before, after}, ({look}) => isLook(look) ? look : null),
    cancel, dispose() { closed = true; cancel(); stop(); }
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
